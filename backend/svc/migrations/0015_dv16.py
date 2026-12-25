from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('svc', '0014_bh5'),
    ]

    operations = [
        migrations.AddField(
            model_name='scitem',
            name='tv',
            field=models.BooleanField(default=False),
        ),
    ]
