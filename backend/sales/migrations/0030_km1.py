from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('sales', '0029_bh5')]
    operations = [migrations.AddField('invoiceline', 'km', models.JSONField(null=True, blank=True))]
