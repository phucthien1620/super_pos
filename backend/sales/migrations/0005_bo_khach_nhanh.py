# 2026-10-17: bỏ loại khách "mua nhanh (hồ sơ nhẹ)". Hồ sơ cũ → thân thiết, giữ hạn mức (thường 0 = ghi nợ phải có PIN duyệt).
from django.db import migrations, models


def up(apps, schema_editor):
    apps.get_model('sales', 'Customer').objects.filter(type='nhanh').update(type='than')


class Migration(migrations.Migration):
    dependencies = [('sales', '0004_alter_custmove_kind')]
    operations = [
        migrations.RunPython(up, migrations.RunPython.noop),
        migrations.AlterField('customer', 'type', models.CharField(choices=[('than', 'Thân thiết'), ('nv', 'Nhân viên')], max_length=5)),
    ]
