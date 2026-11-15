"""Hồ sơ v3 · GĐ4: rã / tách loại ra hàng thường, chuyển hàng thường thành nhiều loại (phiếu kho Rã hàng / Chuyển loại)."""
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('catalog', '0007_ho_so_v3'), migrations.swappable_dependency(settings.AUTH_USER_MODEL)]
    operations = [
        migrations.AddField(model_name='variant', name='gone', field=models.BooleanField(default=False)),
        migrations.AlterField(model_name='stockdoc', name='kind', field=models.CharField(choices=[
            ('dau', 'Tồn đầu kỳ'), ('dc', 'Điều chỉnh'), ('bh', 'Bán hàng'), ('th', 'Trả hàng'), ('nh', 'Nhập hàng'), ('tn', 'Trả NCC'),
            ('ra', 'Rã hàng'), ('cl', 'Chuyển loại')], max_length=3)),
        migrations.CreateModel(name='Split', fields=[
            ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
            ('no', models.CharField(max_length=20, unique=True)),
            ('news', models.JSONField(default=dict)),
            ('all', models.BooleanField(default=False)),
            ('st_old', models.CharField(blank=True, max_length=5)),
            ('at', models.DateTimeField(auto_now_add=True)),
            ('undone', models.CharField(blank=True, max_length=20)),
            ('by', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to=settings.AUTH_USER_MODEL)),
            ('product', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='splits', to='catalog.product')),
        ]),
    ]
