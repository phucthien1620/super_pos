"""P20 Soạn đơn (DUYỆT WIREFRAME soan-don.html, 2026-10-11; "đồng ý SD-1…SD-5", 2026-10-25).
Người được Chủ tick "Chỉ soạn đơn, không thu tiền" chỉ gọi được các lệnh ở đây (soan_ok) + đăng nhập / đổi PIN (core/perm.Ready chặn mọi lệnh khác).
Danh mục không có giá, vốn, số tồn (tồn chỉ còn con / sap / het); "Được xem giá bán" (pv) thì thêm giá niêm yết. Khách chỉ tên + SĐT (không nợ, nhóm giá, điểm).
Đơn gửi về quầy (MmOrder kind 'soan'): quầy nhận → giá tự tính theo nhóm giá khách; người soạn thấy trạng thái."""
import json
from datetime import timedelta
from decimal import Decimal

from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from .errors import ApiError
from .models import Draft, MmOrder, audit
from .mm import ONLINE, Seat


def _st3(q, mn):
    return 'het' if q <= 0 else 'sap' if mn is not None and q <= mn else 'con'


def _prod(p, sm, pv):
    from catalog import bars as bars_
    from catalog.services import num
    vs = [v for v in p.vars.all() if not v.gone]
    bs, head = bars_.front(p)
    o = {'id': p.id, 'code': p.code, 'name': p.name, 'alias': p.alias, 'spec': p.spec, 'cat': p.cat_id, 'barcode': head, 'bars': bs, 'brand': p.brand,
         'units': [{'n': u.get('n'), 'f': u.get('f', 1)} for u in p.units or []], 'saleUnit': p.sale_unit, 'small': p.small,
         'pour': p.pour and {k: p.pour.get(k) for k in ('key', 'size', 'on')},
         'st3': _st3(sm.get((p.id, ''), Decimal(0)), p.min)}
    if p.attrs is not None:
        st = {v.key: _st3(sm.get((p.id, v.key), Decimal(0)), v.min if v.min is not None else p.min) for v in vs}
        o['variants'] = {'attrs': p.attrs, 'keys': [v.key for v in vs], 'st3': st}
        o['st3'] = 'con' if 'con' in o['variants']['st3'].values() else 'sap' if 'sap' in o['variants']['st3'].values() else 'het'
        if pv:
            o['variants']['price'] = {v.key: num(v.price) for v in vs}
    if pv:
        o['base'] = num(p.base)
    return o


class Cat(APIView):
    """GET danh mục cho người soạn: hàng đang bán, không giá / vốn / số tồn; nhóm hàng (mốc lượng nhỏ); khách chỉ tên + SĐT."""
    soan_ok = True

    def get(self, request):
        from catalog.models import Product
        from catalog.services import cat_tree, stock_map
        from sales.models import Customer

        from . import phones as ph
        sm, pv = stock_map(), request.user.pv or request.user.mgr
        ps = Product.objects.filter(st='ban').prefetch_related('vars', 'bars').order_by('code')
        return Response({'cats': cat_tree(), 'pv': pv, 'products': [_prod(p, sm, pv) for p in ps],
                         'custs': [{'id': c.id, 'name': c.name, 'phone': c.phone, 'phones': ph.of(c)}
                                   for c in Customer.objects.filter(arch=False).order_by('name')]})


def _cust(c):
    if not isinstance(c, dict):
        return None
    if c.get('id'):
        from sales.models import Customer
        if not Customer.objects.filter(pk=c['id'], arch=False).exists():
            raise ApiError('invalid', 'Không có khách này', {'field': 'cust'})
        return {'id': str(c['id'])}
    if c.get('isNew'):
        name = str(c.get('name') or '').strip()[:60]
        if not name:
            raise ApiError('invalid', 'Gõ tên khách mới', {'field': 'cust'})
        return {'isNew': True, 'name': name, 'phone': str(c.get('phone') or '').strip()[:20]}
    return {'label': str(c.get('label') or '').strip()[:60]}


def _lines(ls):
    """kiểm từng dòng: hàng đang bán, loại có thật, đơn vị của hàng, SL > 0. Chỉ giữ trường cần (không nhận giá từ máy người soạn)."""
    from catalog.models import Product
    if not isinstance(ls, list) or not ls or len(ls) > 200:
        raise ApiError('invalid', 'Đơn cần từ 1 đến 200 dòng', {'field': 'lines'})
    ps = {p.id: p for p in Product.objects.filter(pk__in=[str(x.get('pid')) for x in ls if isinstance(x, dict)], st='ban').prefetch_related('vars')}
    out = []
    for i, x in enumerate(ls):
        p = ps.get(str(x.get('pid'))) if isinstance(x, dict) else None
        if not p:
            raise ApiError('invalid', 'Hàng không còn bán', {'row': i, 'field': 'pid'})
        vid = x.get('vid') or None
        if (p.attrs is not None) != bool(vid) or (vid and not any(v.key == vid and not v.gone for v in p.vars.all())):
            raise ApiError('invalid', f'{p.name}: chọn loại', {'row': i, 'field': 'vid'})
        unit = str(x.get('unit') or '')
        if unit not in [u.get('n') for u in p.units or []] + (['lít'] if p.pour else []):
            raise ApiError('invalid', f'{p.name}: đơn vị không đúng', {'row': i, 'field': 'unit'})
        try:
            q = float(x.get('qty'))
        except (TypeError, ValueError):
            q = 0
        if not 0 < q <= 1_000_000:
            raise ApiError('invalid', f'{p.name}: số lượng không hợp lệ', {'row': i, 'field': 'qty'})
        out.append({'pid': p.id, 'vid': vid, 'unit': unit, 'qty': q, 'as': str(x.get('as') or '')[:30] or None, 'note': str(x.get('note') or '').strip()[:200]})
    return out


def _mine(o):
    return {'id': o.id, 'cust': o.data.get('cust'), 'lines': o.data.get('lines'), 'msg': o.msg, 'to': o.to, 'st': o.st, 'at': int(o.at.timestamp() * 1000),
            'by': f'{o.taker.name} · {o.tk_quay}' if o.taker else '', 'back': o.back, 'hd': o.hd}


class Orders(APIView):
    """GET đơn đã gửi của tôi + quầy đang mở · POST {may, quay, cust, lines, msg, to ('' = quầy nào rảnh), edit?: id đơn bị trả lại}."""
    soan_ok = True

    def get(self, request):
        MmOrder.objects.filter(kind='soan', st='xong', upd__lt=timezone.now() - timedelta(days=2)).delete()
        seats = Seat.objects.filter(at__gte=timezone.now() - timedelta(seconds=ONLINE), user__soan=False).select_related('user').order_by('quay')
        return Response({'orders': [_mine(o) for o in MmOrder.objects.filter(kind='soan', by=request.user).select_related('taker').order_by('-at')[:50]],
                         'quays': [{'may': s.may, 'quay': s.quay, 'user': s.user.name} for s in seats]})

    def post(self, request):
        d = request.data
        may = str(d.get('may') or '')[:20]
        if not may:
            raise ApiError('invalid', 'Thiếu mã máy')
        data = {'cust': _cust(d.get('cust')), 'lines': _lines(d.get('lines'))}
        f = {'src': may, 'src_quay': str(d.get('quay') or may)[:60], 'to': str(d.get('to') or '')[:20],
             'msg': str(d.get('msg') or '').strip()[:200], 'data': data}
        if d.get('edit'):
            o = MmOrder.objects.filter(pk=d['edit'], kind='soan', by=request.user, st='tra').first()
            if not o:
                raise ApiError('gone', 'Đơn không còn ở trạng thái trả lại sửa', status_code=409)
            for k, v in {**f, 'st': 'cho', 'back': '', 'taker': None, 'tk_quay': '', 'at': timezone.now()}.items():
                setattr(o, k, v)
            o.save()
        else:
            o = MmOrder.objects.create(kind='soan', by=request.user, **f)
        audit(request, 'sd_send', o.id, after={'to': o.to or '*', 'n': len(data['lines'])})
        return Response(_mine(o), status=201)


class DraftMine(APIView):
    """Đơn đang soạn tự lưu ở máy chủ (đổi máy / tải lại vẫn còn); mỗi người một nháp, quầy không thấy."""
    soan_ok = True

    def get(self, request):
        d = Draft.objects.filter(pk=f'sd-{request.user.id}').first()
        return Response(d.data if d else None)

    def put(self, request):
        if len(json.dumps(request.data)) > 100_000:
            raise ApiError('invalid', 'Nháp quá lớn')
        Draft.objects.update_or_create(pk=f'sd-{request.user.id}',
                                       defaults={'kind': 'sd', 'title': 'Đơn đang soạn', 'data': request.data, 'by': request.user.name, 'at': timezone.now()})
        return Response(status=204)
