# POS-5b: quyền "Được áp giá gói" của nhân viên

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0008_gn2'),
    ]

    operations = [
        migrations.AddField(
            model_name='user',
            name='apk',
            field=models.BooleanField(default=False),
        ),
    ]
