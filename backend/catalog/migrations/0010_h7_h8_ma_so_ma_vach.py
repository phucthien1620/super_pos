"""H7 Mã số + H8 danh sách mã vạch ("đồng ý T-1…T-6").
Hàng đang có được cấp Mã số theo thứ tự tạo (nhật ký thao tác; không có thì theo mã SP), loại theo thứ tự khai.
Mã vạch cũ: mã 20 + 11 số do máy cấp trước đây bỏ hẳn (2026-10-20: dữ liệu còn thử nghiệm, không cần "mã cũ"), còn lại → mã hãng. Rồi cấp mã tự sinh 828…"""
import re

import django.db.models.deletion
from django.db import migrations, models


def ean(s12):
    t = sum(int(c) * (3 if i % 2 else 1) for i, c in enumerate(s12))
    return s12 + str((10 - t % 10) % 10)


def fill(apps, schema_editor):
    Product, Variant, Barcode, Setting = (apps.get_model('catalog', m) for m in ('Product', 'Variant', 'Barcode', 'Setting'))
    AuditLog = apps.get_model('core', 'AuditLog')
    first = {}
    for obj, at in AuditLog.objects.filter(action='product_create').order_by('at').values_list('obj', 'at'):
        first.setdefault(obj, at)
    ps = sorted(Product.objects.all(), key=lambda p: (p.id not in first, first.get(p.id) or 0, p.code))
    st = Setting.objects.filter(key='codes').first()
    c = {'noPre': 'HH', 'barPre': '20', 'seq': 0, **(st.value if st else {})}  # GH-PUB: máy mới mặc định 20; máy đã chạy migration này giữ giá trị đã lưu
    taken = set(Barcode.objects.values_list('code', flat=True))
    for p in ps:
        c['seq'] += 1
        p.no = c['noPre'] + str(c['seq']).zfill(5)
        u0 = (p.units or [{'n': 'cái'}])[0]['n']
        if p.barcode and p.barcode not in taken and not re.fullmatch(r'20\d{11}', p.barcode):
            Barcode.objects.create(code=p.barcode, product=p, unit=u0, src='hang')
            taken.add(p.barcode)
        vs = list(Variant.objects.filter(product=p).order_by('pk')) if p.attrs is not None else []
        for i, v in enumerate(vs, 1):
            v.no = i
            v.save(update_fields=['no'])
        p.vseq = len(vs)
        p.save(update_fields=['no', 'vseq'])
        for v in [v for v in vs if not v.gone] or ([None] if p.attrs is None else []):
            s = (c['barPre'] + p.no[-5:].zfill(5) + str(v.no if v else 0).zfill(3)).ljust(12, '0')[:12]
            code = ean(s)
            if code not in taken:
                Barcode.objects.create(code=code, product=p, variant=v, unit=u0, src='auto')
                taken.add(code)
    Setting.objects.update_or_create(key='codes', defaults={'value': c})


class Migration(migrations.Migration):
    dependencies = [('catalog', '0009_lat0_giu_ma'), ('core', '0001_initial')]
    operations = [
        migrations.AddField('product', 'no', models.CharField(blank=True, max_length=20, null=True, unique=True)),
        migrations.AddField('product', 'vseq', models.PositiveIntegerField(default=0)),
        migrations.AddField('variant', 'no', models.PositiveIntegerField(default=0)),
        migrations.CreateModel('Barcode', [
            ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
            ('code', models.CharField(max_length=40, unique=True)),
            ('unit', models.CharField(max_length=20)),
            ('src', models.CharField(default='hang', max_length=4)),
            ('product', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='bars', to='catalog.product')),
            ('variant', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name='bars', to='catalog.variant')),
        ]),
        migrations.RunPython(fill, migrations.RunPython.noop),
    ]
