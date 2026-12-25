from rest_framework.permissions import BasePermission

# QNV ("đồng ý QNV-C1…C5", wireframe quyen-nv.html · t131): mã quyền Chủ tick được cho nhân viên. Không mã nào mở vốn / giá nhập / lãi
# (máy chủ vẫn lọc theo vai trò); việc chỉ Chủ / luôn PIN Chủ (use_appr chu=True / force=True) không có mã.
PERMS = ('gia_san', 'goi', 'tra_han', 'huy_don', 'hoan_thieu', 'no_vuot', 'thu_thieu', 'giam_no', 'chi', 'ck_ok',
         'hang_moi', 'doan_do', 'sx', 'xe_tho', 'bg_sc', 'bot_phi', 'tra_ko_phieu', 'doi_bh', 'doi_loai', 'coc', 'km')


class Ready(BasePermission):
    """Mặc định: đã đăng nhập và không còn PIN tạm (Chủ vừa đặt lại thì phải đổi PIN trước khi làm việc khác).
    P20: người chỉ soạn đơn chỉ gọi được view có soan_ok = True (core/sd.py); mọi lệnh khác (giá, vốn, nợ, bán, thu chi…) bị chặn."""
    message = 'Cần đổi PIN trước'

    def has_permission(self, request, view):
        u = request.user
        if u and u.is_authenticated and u.soan and not getattr(view, 'soan_ok', False):
            self.message = 'Người soạn đơn chỉ soạn và gửi đơn (không xem giá, không thu tiền)'
            return False
        if u and u.is_authenticated and u.kt and not (getattr(view, 'soan_ok', False) or getattr(view, 'kt_ok', False)):  # NV-5
            self.message = 'Nhân viên kỹ thuật chỉ soạn đơn và sửa chữa / bảo hành (không báo giá, không thu tiền)'
            return False
        return bool(u and u.is_authenticated and not u.must_change)


class Mgr(BasePermission):
    """Chủ / Người nhà."""
    def has_permission(self, request, view):
        return Ready().has_permission(request, view) and request.user.mgr


class Chu(BasePermission):
    def has_permission(self, request, view):
        return Ready().has_permission(request, view) and request.user.role == 'chu'
