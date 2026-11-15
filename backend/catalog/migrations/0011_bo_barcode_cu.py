"""H8: mã vạch đã chuyển sang bảng Barcode (0010). Tách migration riêng: PostgreSQL không sửa bảng khi còn ràng buộc chờ kiểm trong cùng giao dịch."""
from django.db import migrations


def no_cu(apps, schema_editor):  # 2026-10-20: bỏ hẳn "mã cũ" (máy đã chạy bản 0010 trước đó có dòng src=cu)
    apps.get_model('catalog', 'Barcode').objects.filter(src='cu').delete()


class Migration(migrations.Migration):
    dependencies = [('catalog', '0010_h7_h8_ma_so_ma_vach')]
    operations = [migrations.RunPython(no_cu, migrations.RunPython.noop), migrations.RemoveField('product', 'barcode')]
