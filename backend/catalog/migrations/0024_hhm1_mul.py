"""HHM-1 B1: đơn vị phụ trống giá = "chưa có giá" (trước: máy tự lấy giá chính × hệ số).
Hàng đang có: đơn vị phụ chưa có giá riêng / % giảm / giá nhóm → ghi rõ mul (= giá chính × hệ số) để giá đang bán không đổi."""
from django.db import migrations


def _priced(u):
    return bool(u.get('fixed') or u.get('disc') or any((u.get('gp') or {}).values()))


def mark(us):
    n = 0
    for i, u in enumerate(us or []):
        if i and u.get('f') not in (1, '1') and not u.get('w') and not u.get('mul') and not _priced(u):
            u['mul'] = True
            n += 1
    return n


def fwd(apps, schema_editor):
    Product, Variant = apps.get_model('catalog', 'Product'), apps.get_model('catalog', 'Variant')
    for p in Product.objects.exclude(units=[]).only('id', 'units').iterator(chunk_size=2000):
        if mark(p.units):
            p.save(update_fields=['units'])
    for v in Variant.objects.exclude(ov={}).only('id', 'ov').iterator(chunk_size=2000):
        us = (v.ov or {}).get('us')
        if us and mark([{}] + us):  # ov.us không có đơn vị chính ở đầu
            v.save(update_fields=['ov'])


class Migration(migrations.Migration):
    dependencies = [('catalog', '0023_dv13')]
    operations = [migrations.RunPython(fwd, migrations.RunPython.noop)]
