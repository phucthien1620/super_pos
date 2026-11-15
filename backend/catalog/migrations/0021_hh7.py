from django.db import migrations, models
import django.db.models.deletion


def clean(apps, schema_editor):
    """HH-7: imgs cũ là tên ảnh giả ("Ảnh 1") → bỏ; chỉ giữ {k, v}."""
    P = apps.get_model('catalog', 'Product')
    for p in P.objects.exclude(imgs=[]):
        p.imgs = [x for x in p.imgs or [] if isinstance(x, dict) and x.get('k')]
        p.save(update_fields=['imgs'])


class Migration(migrations.Migration):
    dependencies = [('catalog', '0020_hh6')]
    operations = [
        migrations.CreateModel(
            name='ProductLink',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('av', models.CharField(blank=True, max_length=80)),
                ('bv', models.CharField(blank=True, max_length=80)),
                ('la', models.CharField(blank=True, max_length=40)),
                ('lb', models.CharField(blank=True, max_length=40)),
                ('by', models.CharField(blank=True, max_length=80)),
                ('at', models.DateTimeField(auto_now_add=True)),
                ('a', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='+', to='catalog.product')),
                ('b', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='+', to='catalog.product')),
            ],
        ),
        migrations.RunPython(clean, migrations.RunPython.noop),
    ]
