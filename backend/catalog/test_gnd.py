"""Lỗi 2026-12-05 (giá lẻ đổi mà không có dòng nhật ký): hai lần lưu cùng hàng chồng nhau cùng đọc bản cũ → lần sau tưởng giá không đổi.
save_product khoá dòng hàng: lần sau chờ lần trước xong rồi mới đọc "giá cũ"."""
import threading

import pytest
from django.db import connection

from catalog.models import PriceLog, Product
from catalog.test_hh5 import P, shop  # noqa: F401 (fixture)
from catalog.tests import KEO


@pytest.mark.skipif(connection.vendor != 'postgresql', reason='khoá dòng chỉ có nghĩa trên PostgreSQL')
@pytest.mark.django_db(transaction=True)
def test_luu_chong_nhau_van_ghi_nhat_ky(shop):  # noqa: F811
    import psycopg
    chu, _ = shop
    d, t = connection.settings_dict, Product._meta.db_table
    with psycopg.connect(host=d['HOST'], port=d['PORT'], dbname=d['NAME'], user=d['USER'], password=d['PASSWORD']) as c2:
        c2.execute(f'UPDATE {t} SET base = 26000 WHERE id = %s', ['keo'])  # lần lưu khác đang dở (giữ khoá dòng, chưa xong)
        threading.Timer(0.5, c2.commit).start()
        r = chu.put(f'{P}/keo', {**KEO, 'base': 30000}, format='json')
    assert r.status_code == 200
    last = PriceLog.objects.filter(product_id='keo').order_by('-id').first()
    assert (last.o, last.v) == (26000, 30000)  # trước: đọc 24.000 trước khi lần kia xong → nhật ký sai giá cũ
