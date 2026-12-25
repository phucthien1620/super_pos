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
from . import ud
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
        r, lost = sv.put_customer(cid, request.data, request.user, request)
        return Response({**r, 'lost': lost} if lost else r)  # chống ghi đè: ô trùng đã giữ bản máy khác → máy báo người dùng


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


class InvoiceSn(APIView):
    """BH-5 W5 ghi model / serial sau khi bán {i, m, sn}."""
    def post(self, request, no):
        return Response(sv.set_sn(no, request.data, request.user, request))


class InvoiceCust(APIView):
    """HD-DK1 đổi khách của HĐ {cid, why, appr}."""
    def post(self, request, no):
        return Response(sv.set_cust(no, request.data, request.user, request))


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
        if request.query_params.get('no'):  # LS-1 quét tem chờ lấy
            return Response(sh.one(request.query_params['no']))
        if request.query_params.get('hd'):  # DTR-1 hộp Đổi / Trả: HĐ còn chưa giao / chưa thu?
            return Response(sh.cho_tra(request.query_params['hd']))
        if request.query_params.get('ph'):  # POS-1 A1 địa chỉ đã giao theo SĐT
            return Response(sh.by_phone(request.query_params['ph']))
        return Response(sh.state(request.query_params.get('days') or 7))

    def post(self, request):
        if request.data.get('do') == 'luot':  # GN-8 giao theo lượt
            return Response(sh.luot(request.data, request.user, request))
        if request.data.get('do') == 've':  # GN-9 người giao về: quét nhiều phiếu, một lần ghi
            return Response(sh.ve(request.data, request.user, request))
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
        return Response(hh.roles(cid, request.user, request.query_params))


class Hhr(APIView):
    """MHH-1 B1 mức hưởng (Chủ / Người nhà)."""
    permission_classes = [Mgr]

    def put(self, request, cid):
        from .hhr import save
        return Response(save(cid, request.data, request.user, request))


class HhQuote(APIView):
    """MHH-1 B2 POS xem hưởng bill đang bán."""
    def post(self, request):
        from .hhr import quote
        return Response(quote(request.data, request.user))


class HhLines(APIView):
    """MHH-1 B3 bậc dòng (Chủ / Người nhà)."""
    permission_classes = [Mgr]

    def get(self, request):
        return Response(hh.lines(request.query_params.get('cid'), request.query_params.get('no'), request.user))


class HhAdd(APIView):
    """MHH-1 B3 hưởng thêm (Chủ / Người nhà)."""
    permission_classes = [Mgr]

    def post(self, request):
        return Response(hh.add(request.data, request.user, request), status=201)


class CustHd(APIView):
    """MHH-1 A2 tab Hoá đơn lọc người mua hộ."""
    def get(self, request, cid):
        return Response(pt.hd(cid, request.query_params))


class RolesInv(APIView):
    """MHH-1 A1 HĐ của một dòng (tự mua / mua hộ / giới thiệu một khách), 50 HĐ mỗi lần."""
    def get(self, request, cid):
        return Response(hh.roles_inv(cid, request.user, request.query_params))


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


class Free(APIView):
    """LV-2 món ngoài danh mục: GET ?q=&w= (mọi người; nhân viên không nhận vốn) · POST thêm (Chủ / Người nhà)."""
    def get(self, request):
        from . import free
        q = request.query_params
        return Response(free.listing(request.user, q.get('q', ''), q.get('w', '')))

    def post(self, request):
        from . import free
        if not request.user.mgr:
            raise ApiError('forbidden', 'Chỉ Chủ / Người nhà thêm vào danh sách', status_code=403)
        return Response(free.add(request.data, request.user, request), status=201)


class FreeOne(APIView):
    """LV-2: PUT sửa · DELETE xoá (Chủ / Người nhà; bill cũ giữ nguyên)."""
    permission_classes = [Mgr]

    def put(self, request, fid):
        from . import free
        return Response(free.edit(fid, request.data, request.user, request))

    def delete(self, request, fid):
        from . import free
        return Response(free.drop(fid, request.user, request))


class FreeHist(APIView):
    """LV-2: khách này mua cùng tên lần trước (3 lần) + giá chung gần nhất."""
    def get(self, request):
        from . import free
        q = request.query_params
        return Response(free.hist(q.get('cid', ''), q.get('name', ''), request.user))


class Names(APIView):
    """BDH-1 C4: lịch sử đổi tên · ?k=kh|ncc&id=…"""
    def get(self, request):
        return Response(sv.names(request.query_params.get('k', 'kh'), request.query_params.get('id', '')))


class HotV(APIView):
    """LCH-1: GET loại hay bán {pid: [khoá loại…]} (mọi vai trò: chỉ là thứ tự, không có giá / vốn)."""
    def get(self, request):
        from .hotv import hotv
        return Response(hotv())


class Ud(APIView):
    """UD-1 POST {lines} → ưu đãi đơn này {id, n, giao, next} (không có lãi / % / quỹ — nhân viên cũng gọi được)"""
    def post(self, request):
        return Response(ud.quote(request.data))


class Vc(APIView):
    """UD-1 đợt 2 phiếu mua hàng. GET ?code=&cid=&sub= → một phiếu + why (lý do không dùng được) · ?cid= → phiếu của khách · không tham số → sổ (mới nhất, ≤ 500, ?st=)
    POST {code} → ghi một lần in (in lại ghi "IN LẠI lần n")"""
    def get(self, request):
        from decimal import Decimal
        from .models import Customer, Voucher
        p, qs = request.query_params, Voucher.objects.select_related('inv', 'used', 'customer').order_by('-id')
        if p.get('soon'):  # UD-1 đợt 3 Việc cần làm "Phiếu sắp hết hạn" (Chủ / Người nhà)
            if not request.user.mgr:
                raise ApiError('forbidden', 'Chỉ Chủ / Người nhà', status_code=403)
            return Response({'vouchers': ud.soon()})
        if p.get('code'):
            v = qs.filter(code=p['code'].strip().upper()[:12]).first()
            if not v:
                raise ApiError('not_found', f'Không có phiếu mua hàng {p["code"].strip().upper()[:12]}', status_code=404)
            c = Customer.objects.filter(pk=p.get('cid')).first() if p.get('cid') not in (None, '', 'walk') else None
            try:
                sub = Decimal(p.get('sub') or 0)
            except Exception:  # noqa: BLE001
                sub = Decimal(0)
            return Response({**ud.vc_out(ud.ready(v)), 'why': ud.why_not(v, c, sub)})
        if p.get('cid'):
            qs = qs.filter(customer_id=p['cid'])
        if p.get('st') in ('cho', 'con', 'dung', 'huy'):
            qs = qs.filter(st=p['st'])
        return Response({'vouchers': [ud.vc_out(ud.ready(v)) for v in qs[:500]]})

    def post(self, request):
        from django.db.models import F
        from .models import Voucher
        k = str(request.data.get('code') or '').strip().upper()[:12]
        if request.data.get('bao'):  # UD-1 đợt 3: đã báo khách phiếu sắp hết hạn → ẩn nhắc
            from django.utils import timezone
            if not request.user.mgr:
                raise ApiError('forbidden', 'Chỉ Chủ / Người nhà', status_code=403)
            if not Voucher.objects.filter(code=k).update(bao=timezone.now()):
                raise ApiError('not_found', f'Không có phiếu mua hàng {k}', status_code=404)
            return Response({'ok': True})
        if not Voucher.objects.filter(code=k).update(prn=F('prn') + 1):
            raise ApiError('not_found', f'Không có phiếu mua hàng {k}', status_code=404)
        return Response(ud.vc_out(Voucher.objects.select_related('inv', 'used', 'customer').get(code=k)))


class OffSales(APIView):
    """OFF-1 Đợt 2: GET bill cần xem · POST gửi bù một bill bán lúc mất kết nối (kèm X-Off-Key)."""
    def get(self, request):
        from . import offline
        return Response(offline.xem(request))

    def post(self, request):
        from . import offline
        return Response(offline.put(request.data, request), status=201)


class OffSaleOne(APIView):
    def post(self, request, oid):
        from . import offline
        return Response(offline.act(oid, request.data, request))
