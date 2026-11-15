"""HM-1C4 Bổ sung vốn (wireframe hm-lt-dt.html, chỉ Chủ): mọi dòng HĐ đã bán thiếu vốn (mọi kỳ), gộp theo hàng + loại + đơn vị;
lưu = một dòng CostSup cho từng dòng HĐ (HĐ không sửa, vốn ở Hàng hoá không đổi), nhật ký.
Dòng dịch vụ lấy vốn ở sổ công; riêng "Công ngoài danh mục" (LT-1C3) chưa có vốn thì vào đây, mỗi lần bán một dòng."""
from collections import defaultdict
from decimal import Decimal

from django.db import transaction

from catalog.services import dec, num
from core.errors import ApiError
from core.models import audit
from sales.models import CostSup, InvoiceLine, Work

Z = Decimal(0)


def _miss():
    return (InvoiceLine.objects.filter(cost__isnull=True, sup__isnull=True)  # dịch vụ: chỉ dòng Công ngoài danh mục chưa có vốn (LT-1C3)
            .select_related('product', 'variant', 'inv').order_by('inv__at', 'id'))


def _key(ln):
    """Hàng thường gộp theo hàng + loại + đơn vị; công ngoài danh mục mỗi lần bán một dòng."""
    return f'L{ln.id}' if ln.product.svc else f'{ln.product_id}|{ln.variant.key if ln.variant else ""}|{ln.unit}'


def missing():
    """GET reports/sup: [{k, pid, name, unit, n, q, rev, cur (vốn hiện tại / đơn vị bán, None = chưa có), nos}]."""
    from sales.work import _names, tm_cost
    g, ls, wk = {}, list(_miss()), {}
    sv = {ln.inv_id for ln in ls if ln.product.svc}
    if sv:  # DV-12C4 dòng công: thời gian + người làm + vốn gợi ý (phút × lương / giờ hiện tại)
        nm, pos, ids = _names(), {}, defaultdict(list)
        for inv_id, lid in InvoiceLine.objects.filter(inv_id__in=sv).order_by('id').values_list('inv_id', 'id'):
            pos[lid] = len(ids[inv_id])
            ids[inv_id].append(lid)
        ws = {(w.inv_id, w.i): w for w in Work.objects.filter(inv_id__in=sv, k='', back=False)}
        wk = {ln.id: ws.get((ln.inv_id, pos.get(ln.id))) for ln in ls if ln.product.svc}
    for ln in ls:
        x = g.setdefault(_key(ln), {'k': _key(ln), 'pid': ln.product_id, 'name': ('Công ngoài DM: ' + (ln.note or ln.product.name)) if ln.product.svc
                                    else ln.product.name + (f' · {ln.variant.key}' if ln.variant else ''),
                                    'unit': ln.unit, 'n': 0, 'q': Z, 'b': Z, 'rev': Z, 'nos': [], '_c': ln.variant.cost if ln.variant else ln.product.cost_fix})
        w = wk.get(ln.id)
        if w:
            sg = tm_cost(w.tm, w.who)
            x.update(tm=w.tm, whoName=nm.get(w.who, ''), **({'_c': sg / ln.base} if sg is not None and ln.base else {}))
        x['n'] += 1
        x['q'] += ln.qty
        x['b'] += ln.base
        x['rev'] += ln.total
        if ln.inv.no not in x['nos'] and len(x['nos']) < 5:
            x['nos'].append(ln.inv.no)
    out = []
    for x in g.values():
        c, f = x.pop('_c'), (x['b'] / x['q'] if x['q'] else Decimal(1))
        x.pop('b')
        out.append({**x, 'q': num(x['q']), 'rev': num(x['rev']), 'cur': num(c * f) if c else None})
    return {'rows': out}


@transaction.atomic
def save(d, user, request):
    """POST reports/sup {rows: [{k, cost}]} — cost = vốn / đơn vị bán; trống / None = bỏ qua hàng đó."""
    if not user.mgr:
        raise ApiError('forbidden', 'Bổ sung vốn: Chủ / Người nhà', status_code=403)
    want = {}
    for r in d.get('rows') or []:
        if r.get('cost') in (None, ''):
            continue
        want[str(r.get('k'))] = dec(r['cost'], 'cost')
    if not want:
        raise ApiError('invalid', 'Chưa điền vốn hàng nào', {'field': 'rows'})
    if user.role != 'chu' and any(not k.startswith('L') for k in want):  # DV-12C4: Người nhà chốt vốn dòng công; vốn hàng: chỉ Chủ
        raise ApiError('forbidden', 'Bổ sung vốn hàng: chỉ Chủ (Người nhà chốt được dòng công)', status_code=403)
    done, log = 0, []
    for ln in _miss().select_for_update(of=('self',)):
        k = _key(ln)
        if k not in want or not ln.qty:
            continue
        CostSup.objects.create(line=ln, cost=want[k] * ln.qty / ln.base, by=user)
        if ln.product.svc:  # công ngoài danh mục: tiền phải trả thợ ngoài / chưa giao = vốn vừa bổ sung (nhân viên làm: không đổi)
            i = list(InvoiceLine.objects.filter(inv_id=ln.inv_id).order_by('id').values_list('id', flat=True)).index(ln.id)
            ws = Work.objects.filter(inv_id=ln.inv_id, i=i, k='', back=False)
            ws.exclude(who__startswith='u:').update(pay=want[k] * ln.qty)
            ws.exclude(who__startswith='x:').update(von=want[k] * ln.qty)  # DV-12 vốn công nhân viên / để sau
        done += 1
        log.append({'k': k, 'no': ln.inv.no, 'cost': num(want[k])})
    if not done:
        raise ApiError('invalid', 'Không còn dòng thiếu vốn khớp (máy khác vừa bổ sung?)', {'field': 'rows'})
    audit(request, 'cost_sup', 'HM-1C4', None, {'n': done, 'rows': log[:200]})
    return {'n': done, **missing()}
