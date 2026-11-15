from rest_framework.response import Response
from rest_framework.views import APIView

from core.errors import ApiError

from core.perm import Mgr

from . import hh
from . import merge as mg
from . import party as pt
from . import services as sv
from . import ship as sh
from . import short as bt
from . import work as wk
from .models import Customer


class Customers(APIView):
    """GET khách (kèm nợ, điểm, giá cũ theo khách; nhân viên ngoài không nhận vốn; ?arch=1 khách lưu trữ) · POST thêm khách (nhân viên ngoài: chỉ mua nhanh)."""
    def get(self, request):
        return Response(sv.customers(request.user, arch=request.query_params.get('arch') == '1'))

    def post(self, request):
        return Response(sv.save_customer(request.data, request.user, request, create=True), status=201)


class CustomerOne(APIView):
    def get(self, request, cid):
        return Response(sv.customer_one(cid))

    def put(self, request, cid):
        return Response(sv.save_customer({**request.data, 'id': cid}, request.user, request))


class Card(APIView):
    """DT-1 hồ sơ khách đầy đủ."""
    def get(self, request, cid):
        return Response(pt.card(cid, request.user))


class Offset(APIView):
    """DT-1 cấn trừ khách ↔ NCC liên kết."""
    def post(self, request):
        return Response(pt.offset(request.data, request.user, request), status=201)


class DriverOne(APIView):
    """DT-1 sửa / lưu trữ xe ngoài · nhà xe · thợ ngoài."""
    def put(self, request, did):
        return Response(pt.save_driver(did, request.data, request.user, request))

    def delete(self, request, did):
        return Response(pt.del_driver(did, request.user, request))


class Owed(APIView):
    def get(self, request, cid):
        c = Customer.objects.filter(pk=cid).first()
        if not c:
            raise ApiError('not_found', 'Không có khách', status_code=404)
        return Response(sv.owed(c))


class Invoices(APIView):
    """GET sổ hoá đơn ?days= (P10) · POST hoàn tất bill (S1 kiểm giá sàn, hạn mức, tổng tiền)."""
    def get(self, request):
        q = request.query_params
        return Response(sv.invoices(request.user, min(int(q.get('days') or 90), 400), str(q.get('no') or '')[:20], q.get('since') or ''))

    def post(self, request):
        return Response(sv.sell(request.data, request.user, request), status=201)


class Returns(APIView):
    def post(self, request):
        return Response(sv.give_back(request.data, request.user, request), status=201)


class Receipts(APIView):
    def post(self, request):
        return Response(sv.collect(request.data, request.user, request), status=201)


class Adjs(APIView):
    """POST phiếu điều chỉnh nợ khách (Lát D): Chủ; Người nhà cần mã duyệt PIN Chủ."""
    def post(self, request):
        return Response(sv.adj_debt(request.data, request.user, request), status=201)


class Ships(APIView):
    """Giao nhận: GET phiếu giao (chưa xong + xong trong ?days ngày) + người giao · POST {no, do: start | done | fail, …}."""
    def get(self, request):
        return Response(sh.state(request.query_params.get('days') or 7))

    def post(self, request):
        return Response(sh.act(str(request.data.get('no') or ''), request.data, request.user, request))


class ShipNop(APIView):
    """Nộp tiền COD / phí xe của một người giao → Sổ quỹ (Chủ / Người nhà)."""
    permission_classes = [Mgr]

    def post(self, request):
        return Response(sh.settle(request.data, request.user, request))


class Drivers(APIView):
    """GET (DT-1) xe ngoài · nhà xe · thợ ngoài · POST thêm xe ngoài (tên, SĐT, biển số) — ngay trong phiếu giao."""
    def get(self, request):
        return Response(pt.drivers(request.user))

    def post(self, request):  # DT-3: ?dt=1 Đối tác thêm đủ 3 loại (+ ghi chú, khách liên kết); không có: hộp Giao hàng / Trả NCC như cũ
        if request.query_params.get('dt'):
            return Response(pt.add_drv(request.data, request.user, request), status=201)
        return Response(sh.add_driver(request.data), status=201)


class Shorts(APIView):
    """BH-1: GET báo thiếu (đang kiểm + đã xử lý 30 ngày) · POST ghi nhận {hd, rows [{i, qty}], note}."""
    def get(self, request):
        return Response(bt.listing())

    def post(self, request):
        return Response(bt.create(request.data, request.user, request), status=201)


class ShortOne(APIView):
    """BH-1: POST xử lý {how: bu | tra | khong, …}; hoàn tiền: nhân viên cần mã duyệt (máy chủ kiểm)."""
    def post(self, request, sid):
        return Response(bt.act(sid, request.data, request.user, request))


class Works(APIView):
    """HH-5b GET sổ công ?from=&to= (+ người làm) · nhân viên ngoài không nhận tiền trả thợ."""
    def get(self, request):
        q = request.query_params
        return Response(wk.rows(request.user, q.get('from'), q.get('to')))


class WorkOne(APIView):
    def post(self, request, wid):
        return Response(wk.assign(wid, request.data, request.user, request))


class WorkPay(APIView):
    def post(self, request):
        return Response(wk.pay(request.data, request.user, request))


class Partners(APIView):
    """HH-5b người làm: nhân viên + đối tác ngoài · POST thêm thợ ngoài (mọi vai trò, như thêm xe ngoài)."""
    def get(self, request):
        return Response(wk.partners(request.user))

    def post(self, request):
        return Response(wk.add_partner(request.data, request.user, request), status=201)


class Pick(APIView):
    """NL-1C1 danh sách người lấy hàng của khách: Chủ / Người nhà."""
    def post(self, request, cid):
        from .pick import edit
        return Response(edit(cid, request.data, request.user, request))


class Roles(APIView):
    """KH-1C6 tab "Mua hộ / Giới thiệu" của hồ sơ khách (nhân viên ngoài: không có hoa hồng)."""
    def get(self, request, cid):
        return Response(hh.roles(cid, request.user))


class Hh(APIView):
    """KH-1C6 Báo cáo › Hoa hồng giới thiệu (Chủ / Người nhà)."""
    permission_classes = [Mgr]

    def get(self, request):
        from datetime import date
        q = request.query_params
        try:
            d0, d1 = date.fromisoformat(q.get('from') or '2000-01-01'), date.fromisoformat(q.get('to') or '2999-12-31')
        except ValueError:
            raise ApiError('invalid', 'Ngày không hợp lệ') from None
        return Response(hh.report(d0, d1))


class HhPay(APIView):
    """KH-1C5 trả hoa hồng (chỉ Chủ, kiểm trong hh.pay)."""
    def post(self, request):
        return Response(hh.pay(request.data, request.user, request), status=201)


class Merge(APIView):
    """DT-2C1 gộp hồ sơ khách: POST {src, dst, appr, preview?} (chỉ Chủ, kiểm trong merge)."""
    def post(self, request):
        if request.data.get('preview'):
            return Response(mg.preview(request.data, request.user))
        return Response(mg.merge(request.data, request.user, request))
