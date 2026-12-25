# TS-1 thứ tự dòng thông số của từng hàng (2026-11-30)

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('catalog', '0027_ts1'),
    ]

    operations = [
        migrations.AddField(
            model_name='product',
            name='tso',
            field=models.JSONField(blank=True, null=True),
        ),
    ]
