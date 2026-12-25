from rest_framework.response import Response
from rest_framework.views import APIView

from core.errors import ApiError
from core.perm import Chu, Mgr

from . import services as sv
from . import combo as cbm
from . import hh6
from . import merge as mg
from . import split as spl
from . import sug
from . import prio as pri
from . import ttval


class Catalog(APIView):
    """GET toàn bộ danh mục cho POS + Hàng hoá (nhân viên ngoài không nhận trường vốn)."""
    def get(self, request):
        return Response(sv.catalog(request.user))


class RlJobs(APIView):
    """RL-1: GET phiếu ra lẻ đang giao · POST giao việc."""
    def get(self, request):
        from .rl import secret  # CB-2: công thức Bí mật → nhân viên không thấy lượng thành phần nguồn
        js = sv.setting('rlJobs') if request.user.mgr else [{**secret(j, request.user), 'cong': None} for j in sv.setting('rlJobs')]  # nhân viên không thấy tiền công
        return Response({'jobs': js, 'hold': sv.hold_front()})

    def post(self, request):
        from .rl import create
        return Response(create(request.data, request.user, request), status=201)


class RlJobOne(APIView):
    """RL-1: POST …/done nhận kết quả · POST …/cancel huỷ phiếu."""
    def post(self, request, no, act):
        from . import rl
        if act == 'done':
            return Response(rl.done(no, request.data, request.user, request))
        if act == 'cancel':
            return Response(rl.cancel(no, request.user, request))
        return Response({'code': 'not_found', 'message': 'Không có thao tác này'}, status=404)


class KmSets(APIView):
    """TKM-1 K7: GET bộ KM mới nhất + Cần in lại tem kệ (trước khi in tem)."""
    def get(self, request):
        return Response(sv.kmsets_front())


class Products(APIView):
    """GET ?ids=a,b: hàng mới nhất theo mã (In tem lấy giá trước khi in: máy khác có thể vừa đổi giá) · POST thêm hàng (nhân viên ngoài: thành 'chờ duyệt')."""
    def get(self, request):
        if request.GET.get('since'):  # CN-1: hàng sửa / có biến động kho từ lúc này (máy khác tự tải lại tồn, giá)
            return Response(sv.products_since(request.GET['since'], request.user))
        return Response(sv.products_by_ids(request.GET.get('ids', '').split(','), request.user))

    def post(self, request):
        p = sv.save_product(request.data, request.user, request, create=True)
        return Response(sv.products_by_ids([p.id], request.user)[0], status=201)  # L2: kèm ngày tạo / nhập NCC


class ProductOne(APIView):
    permission_classes = [Mgr]

    def put(self, request, pid):
        why = request.query_params.get('pos')  # GP-1: sửa giá / vốn ở hộp Thông tin hàng POS → nhật ký giá / vốn ghi nguồn "POS: lý do"
        src = ('POS: ' + ' '.join(why.split()) if why.strip() else 'POS')[:40] if why is not None else 'Sửa tay'
        cu = ' '.join((request.query_params.get('cu') or '').split())  # VDV-1: vốn gõ theo đơn vị mua / bán ("310.000/thùng")
        p, lost = sv.put_product(pid, request.data, request.user, request, src=src, cnote=cu)
        r = sv.products_by_ids([p.id], request.user)[0]
        return Response({**r, 'lost': lost} if lost else r)  # chống ghi đè: ô trùng đã giữ bản máy khác → máy báo người dùng


class Cats(APIView):
    permission_classes = [Mgr]

    def put(self, request):
        return Response(sv.put_cats(request.data, request.user, request))


class SettingOne(APIView):
    """shop / attrDefs / pinned: Chủ + Người nhà; groups (nhóm giá): chỉ Chủ (ITM-11)."""
    def get_permissions(self):
        return [Chu()] if self.kwargs.get('key') in ('groups', 'cmpSets', 'codes') else [Mgr()]  # Lát P · A2: bộ so giá chỉ Chủ · H7 tiền tố

    def put(self, request, key):
        return Response(sv.put_setting(key, request.data, request.user, request))


class Rem(APIView):
    """POST đoạn dở tìm thấy trên kệ {pid, len, appr} (CUT · 7d)."""
    def post(self, request):
        return Response(sv.add_rem(request.data, request.user, request), status=201)


class RemSet(APIView):
    """CL-2: POST {pid, rem: [{id?, len}], rolls, why} sửa đoạn dở + cuộn nguyên (Chủ + Người nhà)."""
    permission_classes = [Mgr]

    def post(self, request):
        return Response(sv.rem_set(request.data, request.user, request))


class Adjust(APIView):
    """Phiếu điều chỉnh tồn (ITM-13: Chủ + Người nhà). Body {why, lines: [{pid, vid, v}], kind?} — v = tồn mới.
    kind 'dau' = phiếu tồn đầu TĐ của hàng / loại chưa có tồn (Hồ sơ v4 · T-4); đã có tồn thì phải là phiếu điều chỉnh có lý do."""
    permission_classes = [Mgr]

    def post(self, request):
        lines, kind = request.data.get('lines') or [], 'dau' if request.data.get('kind') == 'dau' else 'dc'
        if kind == 'dau':
            sm = sv.stock_map()
            for i, ln in enumerate(lines):
                if sm.get((ln.get('pid'), ln.get('vid') or ''), 0):
                    raise ApiError('invalid', 'Loại đã có tồn: dùng phiếu điều chỉnh có lý do', {'row': i, 'field': 'kind'})
        no = sv.adjust(lines, request.data.get('why', ''), request.user, kind=kind, request=request)
        return Response({'no': no})



class Split(APIView):
    """Hồ sơ v3 · GĐ4 (chỉ Chủ, kiểm ở split._need_chu): POST {keys, news} rã / tách loại ra hàng thường; GET ?keys= chứng từ đang mở chặn."""
    permission_classes = [Chu]

    def get(self, request, pid):
        keys = [k for k in request.GET.get('keys', '').split(',') if k] or ['']
        return Response({'refs': spl.open_refs(pid, set(keys))})

    def post(self, request, pid):
        return Response(spl.split(pid, request.data.get('keys'), request.data.get('news') or {}, request.user, request))


class Tron(APIView):
    """SX-2 W3: GET → {pid: [lần trộn tại chỗ 7 ngày, 30 ngày]} của hàng có tồn riêng (danh sách Cần trộn)."""

    def get(self, request):
        return Response(cbm.tron_tai_cho())


class Pack(APIView):
    """HH-5a: POST {mode: d | r, n} Đóng / Rã bộ đóng sẵn (Chủ + Người nhà; SX-1: nhân viên có quyền sx đóng / trộn / chia — combo.pack_api kiểm)
    → số phiếu + hàng mới (combo + thành phần)."""

    def post(self, request, pid):
        no = cbm.pack_api(pid, request.data, request.user, request)
        p = sv.Product.objects.get(pk=pid)
        return Response({'no': no, 'products': sv.products_by_ids([pid] + [k['pid'] for k in p.cb['items']], request.user)})


class SplitUndo(APIView):
    permission_classes = [Chu]

    def post(self, request, no):
        return Response(spl.undo(no, request.user, request))


class MergeCheck(APIView):
    """Gộp hàng · xem trước (không ghi): POST {kind, src, rows, product | keep}"""
    permission_classes = [Chu]

    def post(self, request):
        return Response(mg.check(request.data))


class MergeDo(APIView):
    """Gộp hàng · ghi: POST {kind, src, rows, product | keep, appr (PIN Chủ)}"""
    permission_classes = [Chu]

    def post(self, request):
        return Response(mg.merge(request.data, request.user, request))


class ValMerge(APIView):
    """TT-1 C4 gộp giá trị thuộc tính: POST {src | srcs (TT-2), to, backup} → máy chủ đổi mã loại mọi chỗ trong một lần (chỉ Chủ)"""
    permission_classes = [Chu]

    def post(self, request, key):
        d, bk = request.data, request.data.get('backup', True) is not False
        if isinstance(d.get('srcs'), list):  # TT-2: nhiều giá trị một lần
            return Response(ttval.merge_many(key, d['srcs'], d.get('to'), request.user, request, backup=bk))
        return Response(ttval.merge_val(key, d.get('src'), d.get('to'), request.user, request, backup=bk))


class MergeSug(APIView):
    """Gợi ý sắp xếp (G2): GET → {sug, skipped} · POST {skip: chữ ký} | {reset: true} | {} (hiện lại gợi ý đã bỏ qua)"""
    permission_classes = [Chu]

    def get(self, request):
        return Response(sug.suggest())

    def post(self, request):
        if request.data.get('skip') or request.data.get('reset'):  # {} = chỉ đọc lại (sau khi gửi xong phần sửa hàng trên máy)
            sug.skip(request.data.get('skip'), bool(request.data.get('reset')))
        return Response(sug.suggest())


class MergeUndo(APIView):
    permission_classes = [Chu]

    def post(self, request, no):
        return Response(mg.undo(no, request.data, request.user, request))


class ToMulti(APIView):
    """POST {product, key}: hàng thường → nhiều loại (tồn, vốn, giá vào loại đầu tiên · phiếu Chuyển loại)."""
    permission_classes = [Chu]

    def post(self, request, pid):
        return Response(spl.to_multi(pid, request.data.get('product') or {}, str(request.data.get('key') or ''), request.user, request))


class Prices(APIView):
    """HH-6: GET lịch sử giá bán (Chủ + Người nhà)."""
    permission_classes = [Mgr]

    def get(self, request, pid):
        return Response(hh6.prices(pid))


class PriceOk(APIView):
    """HHG-1: POST {items: [{pid, key?}]} → "Đã duyệt giá" (Chủ + Người nhà)."""
    permission_classes = [Mgr]

    def post(self, request):
        return Response(hh6.approve(request.data.get('items'), request.user, request))


class Promote(APIView):
    """HH-6: POST hồ sơ hàng → hàng tạm thành hàng bán (mã SP mới, mã số + mã vạch chuẩn)."""
    permission_classes = [Mgr]

    def post(self, request, pid):
        return Response(hh6.promote(pid, request.data, request.user, request))


class TemSkip(APIView):
    """HH-6: POST {keys: ['pid|loại']} bỏ khỏi Cần in lại tem (Chủ + Người nhà)."""
    permission_classes = [Mgr]

    def post(self, request):
        return Response(hh6.tem_skip(request.data.get('keys'), request))


class ShelfMove(APIView):
    """HH-6: POST {ids, shelf} chuyển kệ (mọi vai trò)."""
    def post(self, request):
        return Response(hh6.shelf_move(request.data.get('ids'), request.data.get('shelf'), request.user, request))


class ShelfRename(APIView):
    """HH-6: POST {old, new} đổi tên / gộp kệ (Chủ + Người nhà)."""
    permission_classes = [Mgr]

    def post(self, request):
        return Response(hh6.shelf_rename(request.data.get('old'), request.data.get('new'), request.user, request))


class Imgs(APIView):
    """HH-7: POST tải ảnh (multipart v, files) mọi vai trò · PUT {main} đặt ảnh chính."""
    def post(self, request, pid):
        from . import pics
        return Response(pics.add(pid, request.data, request.FILES.getlist('files'), request.user, request), status=201)

    def put(self, request, pid):
        from . import pics
        return Response(pics.main(pid, request.data, request.user, request))


class PicsTodo(APIView):
    """ANH-1: GET danh sách Thêm ảnh nhanh (phân trang, mọi vai trò; kỹ thuật bị cổng chặn)."""
    def get(self, request):
        from . import pics
        return Response(pics.todo(request.query_params, request.user))


class ImgOne(APIView):
    """HH-7: DELETE xoá ảnh (Chủ / Người nhà)."""
    def delete(self, request, pid, k):
        from . import pics
        return Response(pics.delete(pid, k, request.user, request))


class Img(APIView):
    """HH-7: GET ảnh ?s=200 | 800 (phải đăng nhập)."""
    def get(self, request, k):
        from . import pics
        return pics.serve(k, request.GET.get('s'))


class Links(APIView):
    """HH-7 hàng đi kèm: POST thêm (Chủ / Người nhà)."""
    def post(self, request):
        from . import pics
        return Response(pics.link_add(request.data, request.user, request), status=201)


class LinkOne(APIView):
    def put(self, request, lid):
        from . import pics
        return Response(pics.link_save(lid, request.data, request.user, request))

    def delete(self, request, lid):
        from . import pics
        return Response(pics.link_del(lid, request.user, request))


class BrandMerge(APIView):
    """GTH-1: POST {from: [tên…], to} đổi tên / gộp / xoá thương hiệu một lượt (Chủ + Người nhà)."""
    permission_classes = [Mgr]

    def post(self, request):
        from . import brands
        return Response(brands.merge(request.data, request))


class BrandUndo(APIView):
    """GTH-1: POST {to, items: [[pid, tên cũ]…]} hoàn tác gộp thương hiệu."""
    permission_classes = [Mgr]

    def post(self, request):
        from . import brands
        return Response(brands.undo(request.data, request))


class Prio(APIView):
    """UT-1 cờ ưu tiên bán: POST {ids, on, vs?, why?, until?} (Chủ / Người nhà)"""
    permission_classes = [Mgr]

    def post(self, request):
        return Response(pri.set_prio(request.data, request.user, request))
