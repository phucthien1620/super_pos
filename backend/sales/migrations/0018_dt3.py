from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('sales', '0017_dvc2')]
    operations = [migrations.AddField(model_name='driver', name='note', field=models.CharField(blank=True, max_length=200))]
