"""AVG-1 trung bình theo kỳ: / ngày lịch tính tới hôm nay (ngày chưa tới không chia), ngày có bán, kỳ năm / tháng
(tháng đang chạy tính phần đã qua), kỳ trước cũng có, Excel thêm dòng trung bình."""
import io
from datetime import date, timedelta

from openpyxl import load_workbook

from catalog.test_hh5 import shop  # noqa: F401 (fixture)
from reports.test_r1 import R, inv


def test_trung_binh(shop):  # noqa: F811
    chu, _ = shop
    inv(chu, 'a1', [{'pid': 'keo', 'vid': None, 'unit': 'lon', 'qty': 2, 'total': 48000}], 48000, {'cash': 48000})
    t = date.today()
    f = (t - timedelta(days=9)).isoformat()
    # 10 ngày tới hôm nay + 5 ngày tương lai: chỉ chia 10
    p = chu.get(R + 'sales', {'from': f, 'to': (t + timedelta(days=5)).isoformat(), 'pf': (t - timedelta(days=19)).isoformat(), 'pt': (t - timedelta(days=10)).isoformat()}).json()
    pe = p['cards']['per']
    assert (pe['nd'], pe['ns'], pe['dt'], pe['hd'], pe['sdt']) == (10, 1, 4800, 0.1, 48000) and pe['lai'] == round((48000 - 2 * 17300) / 10)
    assert 'nm' not in pe and p['prev']['cards']['per']['dt'] == 0
    # kỳ năm dương lịch (mốc tháng): / tháng = doanh thu / (số tháng đã qua + phần tháng này)
    y = t.year
    cuts = ','.join(date(y, m, 1).isoformat() for m in range(1, 13))
    n = chu.get(R + 'sales', {'from': f'{y}-01-01', 'to': f'{y}-12-31', 'cuts': cuts}).json()['cards']['per']
    nx = date(y + 1, 1, 1) if t.month == 12 else date(y, t.month + 1, 1)
    nm = (t.month - 1) + t.day / (nx - date(y, t.month, 1)).days
    assert n['nd'] == (t - date(y, 1, 1)).days + 1 and abs(n['nm'] - nm) < 0.01 and abs(n['mdt'] - 48000 / nm) <= 1
    # Excel: dòng Trung bình / ngày (+ / tháng)
    x = chu.post(R + 'xlsx', {'tab': 'sales', 'from': f'{y}-01-01', 'to': f'{y}-12-31', 'cuts': cuts}, format='json')
    rows = [r for r in load_workbook(io.BytesIO(x.content)).active.iter_rows(values_only=True)]
    assert any(str(r[0]).startswith('Trung bình / ngày') for r in rows) and any(str(r[0]).startswith('Trung bình / tháng') for r in rows) and any(str(r[0]).startswith('Doanh thu / ngày có bán') for r in rows)
