"""UT-1 C4b (DUYỆT WIREFRAME ut-1b.html): báo cáo hàng có cờ ưu tiên (bán từ ngày cắm vs cùng số ngày trước) + cột Excel "Ưu tiên bán (chỉ xem)"."""
from datetime import timedelta
from types import SimpleNamespace

from django.utils import timezone

from catalog.models import Product
from catalog.test_hh5 import bill, shop  # noqa: F401
from imports import flat, xlmap
from imports.services import export_rows
from sales.models import Invoice

R = '/api/v1/reports/prio'


def _sell(c, uid, pid, vid, q, pr, ago=0):
    r = c.post('/api/v1/sales/invoices', bill(uid, [{'pid': pid, 'vid': vid, 'unit': 'lon' if pid == 'keo' else 'cây', 'qty': q, 'total': q * pr}], q * pr), format='json')
    assert r.status_code == 201, r.json()
    if ago:
        Invoice.objects.filter(no=r.json()['no']).update(at=timezone.now() - timedelta(days=ago))


def test_bao_cao_va_excel(shop):  # noqa: F811
    chu, lan = shop
    t = timezone.localdate()
    assert lan.get(R).status_code == 403  # báo cáo: chỉ Chủ / Người nhà
    assert chu.get(R).json() == {'rows': []}
    Product.objects.filter(pk='keo').update(prio={'why': 'tồn lâu', 'until': (t + timedelta(days=3)).isoformat(), 'by': 'Chủ', 'at': (t - timedelta(days=4)).isoformat()})
    Product.objects.filter(pk='ong').update(prio={'vs': ['21-1.6'], 'by': 'Chủ', 'at': t.isoformat()})
    _sell(lan, 'k1', 'keo', None, 3, 24000)          # sau ngày cắm
    _sell(lan, 'k2', 'keo', None, 2, 24000, ago=7)   # 5 ngày trước ngày cắm: trong cửa sổ so sánh
    _sell(lan, 'k3', 'keo', None, 1, 24000, ago=20)  # ngoài cửa sổ
    _sell(lan, 'o1', 'ong', '21-1.6', 2, 38000)
    _sell(lan, 'o2', 'ong', '27-1.8', 1, 52000)      # loại không cắm cờ: không tính
    rs = {r['pid']: r for r in chu.get(R).json()['rows']}
    k, o = rs['keo'], rs['ong']
    assert (k['days'], k['q'], k['q0'], k['dt'], k['stock'], k['why'], k['unit']) == (5, 3, 2, 72000, 44, 'tồn lâu', 'lon')
    assert (o['days'], o['q'], o['q0'], o['dt'], o['stock'], o['vs']) == (1, 2, 0, 76000, 58, ['21-1.6'])
    assert list(rs) == ['ong', 'keo']  # cắm gần nhất trước
    Product.objects.filter(pk='keo').update(prio={'until': (t - timedelta(days=1)).isoformat(), 'by': 'Chủ', 'at': t.isoformat()})
    assert [r['pid'] for r in chu.get(R).json()['rows']] == ['ong']  # quá ngày tự gỡ
    Product.objects.filter(pk='keo').update(prio={'why': 'tồn lâu', 'until': '2099-01-31', 'by': 'Chủ', 'at': t.isoformat()})
    # Excel: cột chỉ xem, chỉ file của Chủ / Người nhà
    ut = {r['code']: r.get('ut') for r in export_rows('dm', True) if 'name' in r}
    assert ut['KEO-100'] == 'Có · tồn lâu · tự gỡ 31/01/2099' and ut['PVC-BM'] == 'Loại: 21 1.6'
    assert not any('ut' in r for r in export_rows('dm', False))
    cb = dict((n, (cs, rows)) for n, cs, rows in xlmap.dm_pages(SimpleNamespace(mgr=True), export_rows('dm', True)))[xlmap.CB]
    assert ('ut', 'Ưu tiên bán (chỉ xem)') in cb[0] and 'ut' in xlmap.LOCK and 'Ưu tiên bán (chỉ xem)' in xlmap.VIEW_H
    assert not any(k == 'ut' for k, _ in xlmap.dm_pages(SimpleNamespace(mgr=False), export_rows('dm', False))[0][1])
    assert ('ut', 'Ưu tiên bán (chỉ xem)') in flat.cols(True) and 'ut' not in dict(flat.cols(False))
