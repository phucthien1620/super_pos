from django.http import HttpResponse
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from django.utils import timezone

from core.auth import use_appr
from core.errors import ApiError
from core.models import audit
from core.perm import Mgr

from . import services as sv
from . import flat, xlmap
from .models import Batch

XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'


IMP = ('dm', 'ton', 'kh', 'ncc', 'tt', 'nhom')  # nhập được; pn / po (phiếu nhập, đơn mua) chỉ xuất (E-1)
FNAME = {'dm': 'danh-muc', 'ton': 'ton-kho', 'kh': 'khach-hang', 'ncc': 'nha-cung-cap', 'tt': 'thuoc-tinh', 'nhom': 'nhom-hang',
         'pn': 'phieu-nhap', 'po': 'don-mua'}


def _kind(k, out=False):
    if k not in IMP + (sv.DOCS if out else ()):
        raise ApiError('not_found', 'Không có loại dữ liệu này', status_code=404)
    return k


def _file(data, name, ctype=XLSX):
    r = HttpResponse(data, content_type=ctype)
    r['Content-Disposition'] = f"attachment; filename*=UTF-8''{name}"
    return r


def _lot(b):
    return {'id': b.id, 'no': b.no, 'kind': b.kind, 'mode': b.mode, 'st': b.st, 'by': b.by.name, 'at': b.done_at, 'file': b.fname,
            'counts': b.res.get('counts'), 'doc': b.doc, 'backup': b.backup, 'undone_by': b.undone_by.name if b.undone_by else '', 'undone_at': b.undone_at,
            'ncats': len(b.cats or [])}


class Template(APIView):
    """IMP-01: mẫu .xlsx (sheet Hướng dẫn, Danh sách cho ô xổ, cột mã vạch dạng Chữ) hoặc .csv UTF-8 có BOM."""
    permission_classes = [Mgr]

    def get(self, request, kind):
        _kind(kind)
        name = {'dm': 'mau-danh-muc-v1', 'ton': 'mau-ton-dau-v1', 'kh': 'mau-khach-no-dau-ky-v1', 'ncc': 'mau-ncc-no-dau-ky-v1', 'tt': 'mau-thuoc-tinh-v1',
                'nhom': 'mau-nhom-hang-v1'}[kind]
        if request.query_params.get('fmt') == 'csv':
            return _file(sv.template_csv(kind), name + '.csv', 'text/csv; charset=utf-8')
        # T-2: mẫu danh mục có trang tính Thuộc tính trống · KV: và Khung & giá (có cột Vốn)
        extra = [(sv.SHEET['tt'], sv.L.COLS['tt'], []), (sv.khung.SHEET, sv.khung.COLS, [])] if kind == 'dm' else []
        return _file(sv.workbook(kind, request.user, extra=extra), name + '.xlsx')


class Export(APIView):
    """IMP-09/10 + Excel từng danh mục (T-1): xuất cùng mẫu nhập theo phạm vi. Body {sc: all|filt|sel|day, ids, per, from, to, sup, fn, preview, appr}.
    fn = tên hàng gồm tên loại (phiếu nhập / đơn mua).
    preview = 6 dòng đầu mỗi trang tính + số dòng (cùng nguồn với file). Quyền C: Chủ xuất thẳng; Người nhà cần mã duyệt do Chủ ký (PIN Chủ);
    nhân viên ngoài bị chặn (Mgr). Mỗi lần tải file ghi nhật ký: loại, phạm vi, số dòng, người duyệt."""
    permission_classes = [Mgr]
    parser_classes = [JSONParser]

    def post(self, request, kind):
        _kind(kind, out=True)
        d = request.data or {}
        sc = {k: d.get(k) for k in ('sc', 'ids', 'per', 'from', 'to', 'sup', 'fn')}
        sc['flat'] = kind == 'dm' and d.get('flat') is True  # NX-3
        if sc['ids'] is not None and not (isinstance(sc['ids'], list) and all(isinstance(x, str) for x in sc['ids']) and len(sc['ids']) <= 20000):
            raise ApiError('invalid', 'Danh sách dòng cần xuất sai dạng', {'field': 'ids'})
        try:
            sheets = sv.sheets_of(kind, request.user, sc)
        except ValueError:
            raise ApiError('invalid', 'Ngày không hợp lệ (YYYY-MM-DD)', {'field': 'from'}) from None
        n = len(sheets[0][2])
        cnt = sv.purdoc.count_txt(kind, sheets) if kind in sv.DOCS else f'{n} dòng'
        if d.get('preview'):
            pv = [{'name': nm, 'cols': [h for _, h in cs], 'n': len(rs), 'rows': [[r.get(k) for k, _ in cs] for r in rs[:6]]} for nm, cs, rs in sheets]
            return Response({'count': cnt, 'n': n, 'sheets': pv, **({'warn': flat.clash(sheets[0][2])} if sc['flat'] else {})})
        if not n:
            raise ApiError('invalid', 'Không có dòng nào trong phạm vi này')
        by = use_appr(d.get('appr'), request.user, 'Người nhà xuất file Excel', chu=True)
        audit(request, 'export', kind, None, {'sc': sc['sc'] or 'all', 'n': n, 'count': cnt, 'appr': by.name if by != request.user else '',
                                              **({'flat': True} if sc['flat'] else {})})
        if sc['flat']:
            data = flat.book(request.user, sheets)
        else:
            data = (xlmap.dm_book(request.user, extra=sheets[3:], pg=sheets[:3]) if kind == 'dm'
                    else sv.workbook(kind, request.user, sheets[0][2], extra=sheets[1:]))
        return _file(data, f'{FNAME[kind]}-{timezone.localdate():%Y-%m-%d}.xlsx')


class Lots(APIView):
    """GET lịch sử lô (IMP-08) · POST tải file lên + kiểm tra (không ghi gì)."""
    permission_classes = [Mgr]
    parser_classes = [MultiPartParser]

    def get(self, request):
        return Response([_lot(b) for b in Batch.objects.exclude(st='draft').select_related('by', 'undone_by').order_by('-done_at')[:100]])

    def post(self, request):
        f = request.FILES.get('file')
        if not f:
            raise ApiError('invalid', 'Chưa chọn file', {'field': 'file'})
        if f.size > sv.MAX_BYTES:
            raise ApiError('invalid', 'File lớn hơn 10 MB', {'field': 'file'})
        sv.cleanup()
        mode = request.data.get('mode') if request.data.get('mode') in ('add', 'upsert') else 'upsert'
        b = Batch.objects.create(kind=_kind(request.data.get('kind', 'dm')), mode=mode, by=request.user, fname=f.name[:200], file=f.read())
        return Response({'id': b.id, **sv.run(b, request.user)})


def _get(pk, request, st=None):
    b = Batch.objects.filter(pk=pk).first()
    if not b or (b.st == 'draft' and b.by_id != request.user.id) or (st and b.st != st):
        raise ApiError('not_found', 'Không có lô này (hoặc đã quá hạn kiểm tra)', status_code=404)
    return b


class Commit(APIView):
    """IMP-03: ghi. Body {all: true = tất cả hoặc không | false = chỉ dòng đúng, picks: {dòng: new|upd|skip}}.
    Máy kiểm tra lại từ file gốc, không tin kết quả kiểm tra cũ."""
    permission_classes = [Mgr]
    parser_classes = [JSONParser]

    def post(self, request, pk):
        b = _get(pk, request, 'draft')
        res = sv.run(b, request.user, picks=request.data.get('picks') or {}, write=True, only_ok=request.data.get('all') is False,
                     request=request, opts=_opts(request))
        return Response({**_lot(b), 'counts': res['counts']})


def _opts(request):
    d = request.data
    return {'sug': d.get('sug') or {}, 'ren': d.get('ren') or {}, 'drop': d.get('drop') or [], 'into': d.get('into') or {}}  # HH-9C5 into


class Recheck(APIView):
    """I2 / IMP-14: kiểm tra lại (không ghi) theo quyết định ở bước 3: gợi ý đồng ý / sửa, nhóm mới đổi tên / bỏ, nghi trùng."""
    permission_classes = [Mgr]
    parser_classes = [JSONParser]

    def post(self, request, pk):
        b = _get(pk, request, 'draft')
        return Response({'id': b.id, **sv.run(b, request.user, picks=request.data.get('picks') or {}, opts=_opts(request))})


class Map(APIView):
    """NX-2 · Ghép cột (file khác mẫu): body {sheet, hr, cols: [khoá | ''], mem}. Máy chủ kiểm (thiếu cột bắt buộc, trùng, Vốn chỉ Chủ / Người nhà),
    lưu vào lô (Kiểm tra lại / Nhập dùng lại), nhớ theo bộ tiêu đề rồi kiểm tra (không ghi)."""
    permission_classes = [Mgr]
    parser_classes = [JSONParser]

    def post(self, request, pk):
        b = _get(pk, request, 'draft')
        xlmap.check_map(b, request.data or {}, request.user)
        return Response({'id': b.id, **sv.run(b, request.user)})


class Undo(APIView):
    permission_classes = [Mgr]

    def post(self, request, pk):
        b = _get(pk, request, 'done')
        sv.undo(b, request.user, request)
        return Response(_lot(b))


class Original(APIView):
    permission_classes = [Mgr]

    def get(self, request, pk):
        b = _get(pk, request)
        return _file(bytes(b.file), b.fname, 'text/csv' if b.fname.lower().endswith('.csv') else XLSX)


class Errors(APIView):
    """IMP-03: file lỗi = các dòng lỗi + cột "Lý do lỗi", ô sai tô màu; sửa xong tải lên lại."""
    permission_classes = [Mgr]

    def get(self, request, pk):
        b = _get(pk, request)
        return _file(sv.workbook(b.kind, request.user, errors=sv.error_rows(b)), b.fname.rsplit('.', 1)[0] + '-loi.xlsx')
