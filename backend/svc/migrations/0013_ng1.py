from django.db import migrations, models


class Migration(migrations.Migration):
    """NG-1: nguồn hàng của món sửa chữa / bảo hành (cột JSON trống, không đổi dữ liệu cũ)."""
    dependencies = [('svc', '0012_nv5')]

    operations = [migrations.AddField(model_name='scitem', name='ng', field=models.JSONField(blank=True, default=dict))]
