"""NL-1 (DUYỆT WIREFRAME nl-1.html; "đồng ý NL-1C1…C3"): người được lấy hàng thay khách / công ty.
Customer.pick = {only: chỉ người trong danh sách được ghi nợ, ls: [{id, n, p, g, q tra | no, hm hạn mức mỗi lần, hh hết hạn, off, by, at}]}.
C1 sửa: Chủ / Người nhà (nhật ký) · C2 kiểm khi bán (máy chủ là gốc; POS chỉ báo trước) · C3 HĐ ghi info.pick (in "Người nhận", lọc ở hồ sơ)."""
from datetime import date
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from catalog.services import dec, num
from core import phones as ph
from core.auth import use_appr
from core.errors import ApiError
from core.models import audit

from .models import Customer


def _ls(c):
    return list((c.pick or {}).get('ls') or [])


def dead(x, today=None):
    return bool(x.get('off')) or bool(x.get('hh') and x['hh'] < (today or timezone.localdate()).isoformat())


def _new(d, user, q='tra'):
    n, p = str(d.get('n') or '').strip()[:60], str(d.get('p') or '').strip()[:20]
    if not n:
        raise ApiError('invalid', 'Gõ tên người lấy', {'field': 'n'})
    if len(ph.digits(p)) < 9:
        raise ApiError('invalid', 'SĐT chưa đúng', {'field': 'p'})
    hh = str(d.get('hh') or '')[:10]
    if hh:
        try:
            date.fromisoformat(hh)
        except ValueError:
            raise ApiError('invalid', 'Ngày hết hạn không đúng', {'field': 'hh'}) from None
    return {'n': n, 'p': p, 'g': str(d.get('g') or '').strip()[:60], 'q': 'no' if (d.get('q') or q) == 'no' else 'tra',
            'hm': num(dec(d.get('hm') or 0, 'hm')), 'hh': hh, 'off': False, 'by': user.name, 'at': timezone.now().isoformat()}


@transaction.atomic
def edit(cid, d, user, request):
    """POST {op: add {n, p, g, q, hm, hh} | off {id} | on {id} | only {v}}."""
    from .services import balances, cust_front
    if not user.mgr:
        raise ApiError('forbidden', 'Danh sách người lấy hàng: Chủ / Người nhà sửa', status_code=403)
    c = Customer.objects.select_for_update().filter(pk=cid).first()
    if not c:
        raise ApiError('not_found', 'Không có khách', status_code=404)
    pk, ls, op = dict(c.pick or {}), _ls(c), d.get('op')
    if op == 'add':
        x = _new(d, user)
        if any(ph.digits(y['p'])[-9:] == ph.digits(x['p'])[-9:] for y in ls):
            raise ApiError('invalid', 'SĐT này đã có trong danh sách', {'field': 'p'})
        x['id'] = f'p{max([int(y["id"][1:]) for y in ls] or [0]) + 1}'
        ls.append(x)
        txt = f'thêm người lấy {x["n"]}'
    elif op in ('off', 'on'):
        x = next((y for y in ls if y['id'] == d.get('id')), None)
        if not x:
            raise ApiError('invalid', 'Không có người này (tải lại)')
        x['off'] = op == 'off'
        txt = ('ngưng ' if op == 'off' else 'dùng lại ') + x['n']
    elif op == 'po':  # NL-1C4 bắt buộc Số đơn khách (PO / phiếu đề nghị) khi bán cho khách này
        pk['po'] = bool(d.get('v'))
        txt = ('bật' if pk['po'] else 'tắt') + ' "bắt buộc Số đơn khách"'
    elif op == 'only':
        pk['only'] = bool(d.get('v'))
        txt = ('bật' if pk['only'] else 'tắt') + ' "chỉ người trong danh sách được ghi nợ"'
    else:
        raise ApiError('invalid', 'Thao tác không hợp lệ')
    pk['ls'] = ls
    pk.setdefault('only', c.limit > 0)
    c.pick = pk
    c.save(update_fields=['pick'])
    audit(request, 'cust_pick', c.id, None, {'op': op, 'txt': txt})
    return cust_front(c, balances([c.id]))


def po_of(c, d):
    """NL-1C4 Số đơn khách (in lên bill, tìm được); khách bật bắt buộc → thiếu thì không lưu."""
    po = str(d.get('po') or '').strip()[:40]
    if c and (c.pick or {}).get('po') and not po:
        raise ApiError('invalid', 'Khách này bắt buộc Số đơn khách (PO / phiếu đề nghị)', {'field': 'po'})
    return po


def check(c, d, debt, user):
    """Kiểm người lấy của bill; trả dict ghi vào HĐ (info.pick) hoặc None. Khách không có danh sách: không hỏi.
    d = {k: cc | ls | new, id, n, p, how goi | pin, w, add}; appr = mã duyệt PIN (pickAppr)."""
    pk, x = (c.pick or {}) if c else {}, d.get('pick') or None
    ls = _ls(c) if c else []
    if not x:
        if debt and ls:
            raise ApiError('invalid', 'Ghi nợ: chọn người lấy hàng', {'field': 'pick'})
        return None
    k = x.get('k')
    if k == 'cc':
        return {'k': 'cc', 'n': 'Chính chủ'}
    if k == 'ls':
        y = next((z for z in ls if z['id'] == x.get('id')), None)
        if not y or dead(y):
            raise ApiError('invalid', 'Người lấy đã ngưng / hết hạn: chọn người khác', {'field': 'pick'})
        out = {'k': 'ls', 'id': y['id'], 'n': y['n'], 'p': y['p']}
        if debt and y['q'] == 'tra':
            out['by'] = use_appr(d.get('pickAppr'), user, f'{y["n"]} chỉ lấy hàng đã trả: ghi nợ', perm=None).name
        elif debt and y.get('hm') and Decimal(str(debt)) > Decimal(str(y['hm'])):
            out['by'] = use_appr(d.get('pickAppr'), user, f'Vượt hạn mức mỗi lần của {y["n"]}').name
        return out
    if k != 'new':
        raise ApiError('invalid', 'Chọn người lấy hàng', {'field': 'pick'})
    y = _new(x, user)
    how = 'pin' if x.get('how') == 'pin' else 'goi'
    out = {'k': 'new', 'n': y['n'], 'p': y['p']}
    if how == 'goi':
        w = str(x.get('w') or '').strip()[:60]
        if not w:
            raise ApiError('invalid', 'Ghi tên người bên khách đã xác nhận', {'field': 'w'})
        out['how'] = f'xác nhận: {w} (gọi)'
    if how == 'pin' or (debt and pk.get('only')):
        out['by'] = use_appr(d.get('pickAppr'), user, f'Người lấy {y["n"]} chưa có trong danh sách' + (': ghi nợ' if debt else '')).name
        out.setdefault('how', f'xác nhận: PIN {out["by"]}')
    if x.get('add') and c:
        if not any(ph.digits(z['p'])[-9:] == ph.digits(y['p'])[-9:] for z in ls):
            y['id'] = f'p{max([int(z["id"][1:]) for z in ls] or [0]) + 1}'
            c.pick = {'only': pk.get('only', c.limit > 0), 'ls': [*ls, y]}
            c.save(update_fields=['pick'])
    return out
