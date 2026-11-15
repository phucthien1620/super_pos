from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('svc', '0008_dv8')]
    operations = [migrations.AddField('scitem', 'kt', models.CharField(blank=True, max_length=200, default=''), preserve_default=False)]
