from django.db import migrations, models


class Migration(migrations.Migration):
    """NCT-1: sổ nợ NCC thêm loại thu (NCC trả tiền) và gh (NCC giảm giá HĐ). Chỉ đổi danh sách lựa chọn, không đổi dữ liệu."""

    dependencies = [('purchase', '0011_mh9')]

    operations = [
        migrations.AlterField(
            model_name='supmove', name='kind',
            field=models.CharField(choices=[('pn', 'Phiếu nhập'), ('tt', 'Trả nợ'), ('tn', 'Trả hàng'), ('dau', 'Nợ đầu kỳ'), ('dc', 'Điều chỉnh'),
                                            ('dn', 'Điều chỉnh phiếu nhập'), ('thu', 'NCC trả tiền'), ('gh', 'NCC giảm giá HĐ')], max_length=3),
        ),
    ]
