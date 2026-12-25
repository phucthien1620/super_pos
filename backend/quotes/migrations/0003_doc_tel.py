import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('quotes', '0002_dep_mat'), ('sales', '0003_alter_custmove_kind')]

    operations = [
        migrations.AlterField(model_name='doc', name='customer', field=models.ForeignKey(
            blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='docs', to='sales.customer')),
    ]
