from rest_framework.response import Response
from rest_framework.views import APIView

from core.perm import Mgr

from . import photo as pt
from . import services as sv


class Scs(APIView):
    """DV-C1: GET danh sách (?q=) · POST tiếp nhận (mọi vai trò; đổi loại khác gợi ý cần mã duyệt PIN). NV-5 kt_ok: nhân viên kỹ thuật gọi được."""
    kt_ok = True

    def get(self, request):
        return Response(sv.rows(request.query_params.get('q'), request.user))

    def post(self, request):
        return Response(sv.create(request.data, request.user, request), status=201)


class Look(APIView):
    """GET tra bảo hành ?q= SĐT / tên (cả khách lẻ trên HĐ) / số HĐ / tên hàng."""
    kt_ok = True

    def get(self, request):
        return Response(sv.lookup(request.query_params.get('q')))


class Step(APIView):
    kt_ok = True  # NV-5: bước được phép kiểm trong services.step (KT_A)

    def post(self, request, no):
        return Response(sv.step(no, request.data, request.user, request))


class Tra(APIView):
    kt_ok = True  # chỉ món không tính tiền (services.tra)

    def post(self, request, no):
        return Response(sv.tra(no, request.data, request.user, request))


class Tem(APIView):
    kt_ok = True

    def post(self, request, no):
        return Response(sv.tem(no, request.data, request.user))


class Photo(APIView):
    """DV-3: POST tải ảnh (multipart: i, kind tt | nn, files) · mọi vai trò."""
    kt_ok = True

    def post(self, request, no):
        return Response(pt.add(no, request.data, request.FILES.getlist('files'), request.user), status=201)


class PhotoOne(APIView):
    """GET ảnh (phải đăng nhập; ảnh ẩn chỉ Chủ / Người nhà) · POST {hid} ẩn / hiện lại (Chủ / Người nhà)."""
    kt_ok = True

    def get(self, request, pid):
        return pt.serve(pid, request.user)

    def post(self, request, pid):
        return Response(pt.hide(pid, request.data, request.user, request))


class Keep(APIView):
    def post(self, request, no):
        return Response(pt.keep(no, request.data, request.user, request))


class PhotoCfg(APIView):
    """GET thời hạn + dung lượng ảnh · PUT {tt, nn} (Chủ / Người nhà)."""
    def get(self, request):
        return Response(pt.stats())

    def put(self, request):
        return Response(pt.set_cfg(request.data, request.user, request))


class DoiCho(APIView):
    """SN-1: GET món cũ đổi BH chờ NCC xử lý [{pid, vid, c}] — Mua hàng › Trả NCC cảnh báo (không trả qua phiếu nhập)."""
    permission_classes = [Mgr]

    def get(self, request):
        return Response(sv.doi_cho())


class Ext(APIView):
    """DV-C2: GET nơi gửi (NCC, đối tác thợ) + nhà xe. NV-5 Q4: chỉ Chủ / Người nhà."""
    permission_classes = [Mgr]

    def get(self, request):
        return Response(sv.ext_to())


class Doi(APIView):
    def post(self, request, no):
        return Response(sv.doi(no, request.data, request.user, request))


class Lh(APIView):
    kt_ok = True  # ghi liên hệ khách

    def post(self, request, no):
        return Response(sv.lh(no, request.data, request.user))


class Sdt(APIView):
    kt_ok = True  # DV-15: mọi vai trò sửa SĐT phiếu

    def post(self, request, no):
        return Response(sv.sdt(no, request.data, request.user, request))


class Bo(APIView):
    def post(self, request, no):
        return Response(sv.bo(no, request.data, request.user, request))


class Xl(APIView):
    def post(self, request, no):
        return Response(sv.xu_ly(no, request.data, request.user, request))


class Kiem(APIView):
    """DV-C2 kiểm kệ: GET món đang ở tiệm + lần kiểm trước · POST {seen}."""
    def get(self, request):
        return Response(sv.kiem_get())

    def post(self, request):
        return Response(sv.kiem_set(request.data, request.user, request))


class C6(APIView):
    """DV-10C6 chuyển bước gửi NCC (một món / cả lô)."""
    def post(self, request):
        from .services import c6
        return Response(c6(request.data, request.user, request))
