"""Xoá giao dịch + cả danh mục (hàng, nhóm, thuộc tính, khách, NCC) + tài khoản Nhân viên;
giữ tài khoản Chủ / Người nhà, thông tin cửa hàng, máy in, khoá Print Agent. Xem resetdata.py."""
from .resetdata import Command as Base


class Command(Base):
    help = 'Xoá giao dịch và cả danh mục, đưa dữ liệu về như mới (giữ tài khoản + cấu hình cửa hàng / máy in)'

    def __init__(self, *a, **k):
        super().__init__(*a, all_=True, **k)
