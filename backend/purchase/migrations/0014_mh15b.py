from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('purchase', '0013_vc2'),
    ]

    operations = [
        migrations.AddField(model_name='tn', name='kind', field=models.CharField(default='tra', max_length=3)),
        migrations.AddField(model_name='tn', name='fee', field=models.DecimalField(decimal_places=2, default=0, max_digits=14)),
        migrations.AddField(model_name='tn', name='fee_how', field=models.CharField(blank=True, max_length=4)),
    ]
