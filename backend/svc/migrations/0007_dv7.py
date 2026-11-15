from django.db import migrations, models
from django.utils import timezone


def old_done(apps, schema_editor):
    """DV-7: món đã xong trước nâng cấp không bật nhắc "gọi khách" (tránh dồn cả loạt)."""
    apps.get_model('svc', 'ScItem').objects.filter(st__in=('xong', 'tu', 'kh', 'lv')).update(goi=timezone.now())


class Migration(migrations.Migration):
    dependencies = [('svc', '0006_dv6')]
    operations = [
        migrations.AddField('scitem', 'de', models.JSONField(blank=True, default=dict)),
        migrations.AddField('scitem', 'goi', models.DateTimeField(blank=True, null=True)),
        migrations.RunPython(old_done, migrations.RunPython.noop),
    ]
