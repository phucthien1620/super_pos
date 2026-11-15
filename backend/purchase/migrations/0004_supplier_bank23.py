from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('purchase', '0003_supmove_d')]
    operations = [
        migrations.AddField(model_name='supplier', name='bank2', field=models.CharField(blank=True, max_length=160)),
        migrations.AddField(model_name='supplier', name='bank3', field=models.CharField(blank=True, max_length=160)),
        migrations.AddField(model_name='supplier', name='note', field=models.CharField(blank=True, max_length=300)),
    ]
