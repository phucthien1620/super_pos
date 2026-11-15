"""Lát 0 · T-2: mã trong SKU đổi sang quy tắc gọn (370W → 370). Giá trị hàng đang dùng giữ mã cũ (ghi thành mã đặt tay) để SKU đã in tem không đổi."""
from django.db import migrations


def keep(apps, schema_editor):
    from catalog.codes import freeze
    Setting, Product = apps.get_model('catalog', 'Setting'), apps.get_model('catalog', 'Product')
    st = Setting.objects.filter(key='attrDefs').first()
    defs = st.value if st and isinstance(st.value, list) else []
    ps = [p for p in Product.objects.exclude(attrs=None) if isinstance(p.attrs, list)]
    if not freeze(defs, [p.attrs for p in ps]):
        return
    if st:
        st.save(update_fields=['value'])
    for p in ps:
        p.save(update_fields=['attrs'])


class Migration(migrations.Migration):
    dependencies = [('catalog', '0008_ra_tach')]
    operations = [migrations.RunPython(keep, migrations.RunPython.noop)]
