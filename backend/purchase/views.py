from rest_framework.response import Response
from rest_framework.views import APIView

from core.perm import Mgr

from . import asks as ak
from . import ck
from . import needadd as na
from . import services as sv
from . import src as ng


class State(APIView):
    """GET trạng thái mua hàng (nhân viên ngoài: không giá nhập, nợ NCC, tài khoản NCC)."""
    def get(self, request):
        return Response(sv.state(request.user))


class Suppliers(APIView):
    def post(self, request):
        return Response(sv.save_supplier(request.data, request.user, request, create=True), status=201)


class SupplierOne(APIView):
    def put(self, request, sid):
        return Response(sv.save_supplier({**request.data, 'id': sid}, request.user, request))


class Ledger(APIView):
    """GET sổ nợ NCC theo ngày chứng từ ?from=&to= (yyyy-mm-dd; to trống = hôm nay) · Chủ / Người nhà."""
    def get(self, request, sid):
        return Response(sv.ledger(sid, request.query_params.get('from'), request.query_params.get('to'), request.user))


class Receipts(APIView):
    def post(self, request):
        return Response(sv.receive(request.data, request.user, request), status=201)


class Assign(APIView):
    def put(self, request, no):
        return Response(sv.assign(no, request.data, request.user, request))


class NeedAdd(APIView):  # CM-1
    def post(self, request):
        return Response(na.add(request.data, request.user, request))


class NeedHint(APIView):  # CM-1
    def get(self, request):
        return Response(na.hint(request.query_params))


class NeedDrop(APIView):
    def post(self, request):
        return Response(sv.need_drop(request.data, request.user, request))


class Dcn(APIView):
    def post(self, request, no):
        return Response(sv.pn_adjust(no, request.data, request.user, request), status=201)


class Collect(APIView):  # NCT-1 thu tiền NCC
    def post(self, request):
        return Response(sv.collect(request.data, request.user, request), status=201)


class Gh(APIView):  # NCT-1 NCC giảm giá HĐ
    def post(self, request, no):
        return Response(sv.pn_disc(no, request.data, request.user, request), status=201)


class Pays(APIView):
    def post(self, request):
        return Response(sv.pay_debt(request.data, request.user, request), status=201)


class Prepay(APIView):
    """PTT-1: POST trả trước NCC gắn đơn mua (máy chủ kiểm Chủ / Người nhà)."""
    def post(self, request):
        return Response(sv.prepay(request.data, request.user, request), status=201)


class Adjs(APIView):
    """POST phiếu điều chỉnh nợ NCC (Lát D): Chủ; Người nhà cần mã duyệt PIN Chủ."""
    def post(self, request):
        return Response(sv.adj_debt(request.data, request.user, request), status=201)


class Returns(APIView):
    def post(self, request):
        return Response(sv.return_to(request.data, request.user, request), status=201)


class Tns(APIView):
    """MH-2: GET phiếu trả dừng quá 7 ngày (Việc cần làm)
    POST lưu phiếu Đang gom {no?, sid, items, why, now?} (nhân viên được gom; now = Trả ngay, Chủ / Người nhà)."""
    def get(self, request):  # ?away=1 → MH-15 đợt 2 Đang ở NCC
        return Response(sv.tn_away(request.user) if request.query_params.get('away') else sv.tn_stale(request.user))

    def post(self, request):
        return Response(sv.tn_plan(request.data, request.user, request), status=201)


class TnOne(APIView):
    """MH-2: POST chuyển bước {do: goi | gom | giao | xong | huy, …}; giao / xong chỉ Chủ / Người nhà (máy chủ kiểm)."""
    def post(self, request, no):
        return Response(sv.tn_step(no, request.data, request.user, request))


class Orders(APIView):
    def post(self, request):
        return Response(sv.orders(request.data, request.user, request), status=201)


class OrderOne(APIView):
    def put(self, request, no):
        return Response(sv.po_status(no, request.data, request.user, request))


class OrderShort(APIView):
    """MH-11: POST xử lý phần thiếu đơn mua {lines [{i, a: need | bo}], why} · {undo: k} hoàn tác lần xử lý k."""
    def post(self, request, no):
        return Response(sv.po_short(no, request.data, request.user, request))


class OrderXe(APIView):
    """MH-7: POST NCC đã gửi nhà xe / bỏ gửi xe; no = moi → đơn rỗng (máy chủ kiểm Chủ / Người nhà)."""
    def post(self, request, no):
        return Response(sv.po_xe(no, request.data, request.user, request))


class Counts(APIView):
    """POST phiếu báo kho (mọi vai trò) · 7d."""
    def post(self, request):
        return Response(sv.send_count(request.data, request.user, request), status=201)


class CountAct(APIView):
    """POST xử lý món lệch {a: duyet | bo | lai | sua, ids, why, cnt} · Chủ / Người nhà (máy chủ kiểm)."""
    def post(self, request):
        return Response(sv.count_act(request.data, request.user, request))


class QuoteOne(APIView):
    def post(self, request):
        return Response(sv.quote_one(request.data, request.user))


class BoardOne(APIView):
    def put(self, request, key):
        return Response(sv.put_board(key, request.data, request.user, request))


# ---------- KH khách hỏi · chưa có ----------


class Asks(APIView):
    """GET danh sách (days 7 | 30 | all) · POST ghi +1 lần hỏi (mọi người đứng quầy)"""
    def get(self, request):
        return Response(ak.rows(request.query_params, request.user))

    def post(self, request):
        return Response(ak.add(request.data, request.user), status=201)


class AskOne(APIView):
    def get(self, request, aid):
        return Response(ak.history(aid))


class AskAct(APIView):
    """bo (lý do) · link (hàng mới): Chủ / Người nhà"""
    permission_classes = [Mgr]

    def post(self, request, aid):
        return Response(ak.act(aid, request.data, request.user))


class AskEvOne(APIView):
    """sửa chi tiết / hoàn tác lần vừa ghi (người ghi, 10 phút)"""
    def patch(self, request, eid):
        return Response(ak.ev_edit(eid, request.data, request.user))

    def delete(self, request, eid):
        return Response(ak.ev_undo(eid, request.user))


class AskRemind(APIView):
    """Việc cần làm · Báo khách có hàng; POST {id} = đã báo"""
    def get(self, request):
        return Response(ak.remind(request.user))

    def post(self, request):
        return Response(ak.told(request.data.get('id'), request.user))


class Cks(APIView):
    """MH-5: POST chương trình chiết khấu NCC theo kỳ (Chủ)."""
    def post(self, request):
        return Response(ck.save(request.data, request.user, request), status=201)


class CkOne(APIView):
    """MH-5: PUT sửa / ngừng / mức kỳ này (Chủ)."""
    def put(self, request, pid):
        return Response(ck.save(request.data, request.user, request, pid))


class CkClose(APIView):
    """MH-5: POST chốt kỳ (Chủ; Người nhà cần mã duyệt PIN Chủ)."""
    def post(self, request, pid):
        return Response(ck.close(pid, request.data, request.user, request), status=201)


class Src(APIView):  # NG-1 tra nguồn hàng (mọi vai trò; giá nhập chỉ Chủ / Người nhà)
    def get(self, request):
        return Response(ng.find(request.query_params, request.user))


class SrcLast(APIView):  # NG-1 tem: mã lô phiếu nhập gần nhất
    def get(self, request):
        return Response(ng.last(request.query_params.get('ids')))
