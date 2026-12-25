# TS-1 thông số kỹ thuật (2026-11-29)

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('catalog', '0026_qc1'),
    ]

    operations = [
        migrations.AddField(
            model_name='product',
            name='ts',
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
