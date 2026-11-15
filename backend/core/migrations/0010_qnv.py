"""QNV: quyền từng nhân viên — thêm perms (danh sách mã quyền), ô cũ "Được áp giá gói" (apk) thành mã 'goi' (giữ ai đang có), bỏ cột apk."""
from django.db import migrations, models


def fwd(apps, schema_editor):
    U = apps.get_model('core', 'User')
    U.objects.filter(apk=True, role='nv').update(perms=['goi'])


def back(apps, schema_editor):
    U = apps.get_model('core', 'User')
    for u in U.objects.all():
        if 'goi' in (u.perms or []):
            u.apk = True
            u.save(update_fields=['apk'])


class Migration(migrations.Migration):
    dependencies = [('core', '0009_apk')]
    operations = [
        migrations.AddField(model_name='user', name='perms', field=models.JSONField(blank=True, default=list)),
        migrations.RunPython(fwd, back),
        migrations.RemoveField(model_name='user', name='apk'),
    ]
