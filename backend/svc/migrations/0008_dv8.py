from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('svc', '0007_dv7')]
    operations = [migrations.AddField(model_name='scitem', name='bgs', field=models.JSONField(blank=True, default=list))]
