"""Hồ sơ v3 (DUYỆT WIREFRAME Hàng hoá · Hồ sơ v3, 2026-10-18): bộ chung / riêng (ch), bậc thang theo nhóm × đơn vị, bỏ công tắc V5 (ug).
Bậc cũ [{min, pct | price}] (min theo ĐV chính) đổi sang {nhóm: {ĐV chính: [{min, v, t}]}}: bậc % → Lẻ + mọi nhóm của hàng; bậc giá → đúng nhóm."""
from django.db import migrations, models


def conv(ts, gs, mu):
    if not isinstance(ts, list):
        return ts or {}
    out = {}
    for t in ts:
        if t.get('pct') is not None:
            for g in ['Lẻ', *gs]:
                out.setdefault(g, {}).setdefault(mu, []).append({'min': t['min'], 'v': t['pct'], 't': '%'})
        else:
            for g, x in (t.get('price') or {}).items():
                out.setdefault(g, {}).setdefault(mu, []).append({'min': t['min'], 'v': x, 't': 'đ'})
    return out


def fwd(apps, schema_editor):
    Product = apps.get_model('catalog', 'Product')
    for p in Product.objects.prefetch_related('vars'):
        gs, mu = list(p.gp or {}), (p.units or [{'n': ''}])[0]['n']
        p.tiers = conv(p.tiers, gs, mu)
        p.save(update_fields=['tiers'])
        for v in p.vars.all():
            if isinstance((v.ov or {}).get('tiers'), list):
                v.ov['tiers'] = conv(v.ov['tiers'], gs, mu)
                v.save(update_fields=['ov'])


class Migration(migrations.Migration):
    dependencies = [('catalog', '0006_loai_rieng')]
    operations = [
        migrations.AddField(model_name='product', name='ch', field=models.JSONField(blank=True, default=dict)),
        migrations.RemoveField(model_name='product', name='ug'),
        migrations.AlterField(model_name='product', name='tiers', field=models.JSONField(blank=True, default=dict)),
        migrations.RunPython(fwd, migrations.RunPython.noop),
    ]
