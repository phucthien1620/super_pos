"""Lát C · B7: ngày chứng từ cho sổ nợ NCC. Dữ liệu cũ: phiếu nhập lấy ngày HĐ NCC (inv_date ISO) nếu có, còn lại lấy ngày ghi sổ; nợ đầu kỳ để trống (= trước mọi chứng từ).
Sổ chỉ ghi thêm: điền một lần bằng update() khi nâng cấp (không đổi số tiền)."""
from datetime import date

from django.db import migrations, models
from django.utils import timezone


def fill(apps, schema_editor):
    SupMove, Pn = apps.get_model('purchase', 'SupMove'), apps.get_model('purchase', 'Pn')
    inv = {}
    for no, v in Pn.objects.exclude(inv_date='').values_list('no', 'inv_date'):
        try:
            inv[no] = date.fromisoformat(v[:10])
        except ValueError:
            pass
    for m in SupMove.objects.filter(d__isnull=True).exclude(kind='dau'):  # nợ đầu kỳ: không ngày = trước mọi chứng từ
        SupMove.objects.filter(pk=m.pk).update(d=inv.get(m.ref) if m.kind == 'pn' and m.ref in inv else timezone.localtime(m.at).date())


class Migration(migrations.Migration):
    dependencies = [('purchase', '0002_count')]
    operations = [
        migrations.AddField(model_name='supmove', name='d', field=models.DateField(blank=True, db_index=True, null=True)),
        migrations.RunPython(fill, migrations.RunPython.noop),
    ]
