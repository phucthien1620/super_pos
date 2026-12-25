"""IMP-P1 ("đồng ý IMP-P1" 2026-11-16): file lớn không làm treo máy chủ · mỗi lúc một lần Kiểm tra / Nhập
· nhớ tạm cài đặt / nhóm / Mã số trong một lần nhập."""
import pytest
from django.db import connection

from catalog import memo
from catalog.models import Category, Product, Setting
from catalog.services import _leaf, setting
from imports.tests import ROWS, book, chu, up  # noqa: F401 (fixture)


def test_ma_so_cap_lien_tiep_va_ghi_mot_lan(chu):  # noqa: F811
    s0 = Setting.objects.filter(key='codes').first()
    n0 = (s0.value if s0 else {}).get('seq', 0)
    r = up(chu, book(chu, 'dm', ROWS))
    s1 = Setting.objects.filter(key='codes').first()
    assert (s1.value if s1 else {}).get('seq', 0) == n0  # kiểm tra: không giữ số
    ok = chu.post(f'/api/v1/imports/{r["id"]}/commit', {'all': False}, format='json').json()
    assert ok['counts']['new'] == 3  # 3 dòng = 2 hàng (CO-T hai loại)
    nos = sorted(int(p.no[-5:]) for p in Product.objects.all())
    assert nos == [n0 + 1, n0 + 2] and Setting.objects.get(key='codes').value['seq'] == n0 + 2  # số cuối ghi xuống khi xong lô
    d = {'code': 'SAU', 'name': 'Hàng tạo sau lô', 'cat': Product.objects.first().cat_id, 'base': 1000, 'units': [{'n': 'cái', 'f': 1}]}
    p = chu.post('/api/v1/catalog/products', d, format='json')
    assert p.status_code in (200, 201) and Product.objects.get(code='SAU').no.endswith(str(n0 + 3).zfill(5))  # ngoài lô: cấp tiếp, không trùng


def test_nho_tam_bo_khi_ghi(chu):  # noqa: F811
    with memo.on():
        g = setting('groups')
        Setting.objects.update_or_create(key='groups', defaults={'value': [*g, {'n': 'Đại lý', 'k': 0.9}]})
        assert [x['n'] for x in setting('groups')][-1] == 'Đại lý'  # ghi cài đặt → đọc lại giá trị mới
        leaf = Category.objects.filter(children__isnull=True).first()
        assert _leaf(leaf.id) == leaf
        Category.objects.create(id='con-moi', name='Con mới', parent=leaf)
        with pytest.raises(Exception, match='nhóm lá'):
            _leaf(leaf.id)  # thêm nhóm con → không còn là nhóm lá (không đọc nhớ cũ)
    assert memo.get() is None


@pytest.mark.skipif(connection.vendor != 'postgresql', reason='khoá chỉ dùng trên PostgreSQL (SQLite ghi nối tiếp sẵn)')
@pytest.mark.django_db(transaction=True)
def test_lan_thu_hai_bao_ban_ngay(chu):  # noqa: F811
    import psycopg

    from imports.services import IMPORT_LOCK
    r = up(chu, book(chu, 'dm', ROWS))
    d = connection.settings_dict
    with psycopg.connect(host=d['HOST'], port=d['PORT'], dbname=d['NAME'], user=d['USER'], password=d['PASSWORD'], autocommit=True) as c2:
        c2.execute('SELECT pg_advisory_lock(%s)', [IMPORT_LOCK])  # như một lần kiểm tra khác đang chạy
        busy = chu.post(f'/api/v1/imports/{r["id"]}/check', {}, format='json')
        c2.execute('SELECT pg_advisory_unlock(%s)', [IMPORT_LOCK])
    assert busy.status_code == 409 and busy.json()['code'] == 'busy' and 'đang kiểm tra' in busy.json()['message']
    assert chu.post(f'/api/v1/imports/{r["id"]}/check', {}, format='json').status_code == 200
