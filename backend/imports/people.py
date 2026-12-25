"""I1 nhập khách / NCC + nợ đầu kỳ (wireframe he-thong-nhap-xuat.html đã duyệt; người dùng "đồng ý M1–M6", bước 7b).
Khớp theo SĐT (9 số cuối); dòng không SĐT: so tên với người đã có (nghi trùng, chọn tay). Nợ đầu kỳ chỉ cho người chưa có giao dịch,
vào sổ công nợ (CustMove / SupMove kind dau) bằng một phiếu NĐ-… cho cả lô. Chạy cùng đường kiểm tra / ghi / hoàn tác của services.run."""
import difflib
import re
from decimal import Decimal

from catalog.services import num, setting
from core import phones as ph
from core.errors import ApiError
from purchase.models import Pn, Po, Supplier, SupMove
from purchase.services import debts
from sales.models import Customer, CustMove, Invoice
from sales.services import balances

from .models import Batch
from .services import RowErr, _n, money, qty, txt

Z = Decimal(0)
TYPE = {'': None, 'than thiet': 'than', 'mua nhanh': 'than'}
KIND = {'': None, 'ca nhan': 'cn', 'to chuc': 'tc', 'cong ty': 'tc'}  # KHG-1  # file cũ ghi "Mua nhanh" vẫn nhập được (thành thân thiết)
SNAP = {'kh': ('name', 'group', 'type', 'limit', 'addrs', 'memo', 'member', 'phones', 'phone_label',
               'nick', 'kind', 'mst', 'org_name', 'org_addr'), 'ncc': ('name', 'mst', 'addr', 'contact', 'ck', 'phones')}
PHK = ('lb1', 'nm1', 'ph2', 'lb2', 'nm2', 'ph3', 'lb3', 'nm3')  # Lát D: cột số 2, 3 + nhãn + tên người


def _key(phone):
    return re.sub(r'\D', '', phone)[-9:]


def show(r, kind):
    keys = ('name', 'phone', 'grp', 'addr', 'debt', 'pts') if kind == 'kh' else ('name', 'phone', 'mst', 'addr', 'debt', 'ck')
    return {k: txt(r.get(k)) for k in keys}


def _groups():
    return ['Lẻ'] + [g if isinstance(g, str) else g.get('n', '') for g in setting('groups') if g]


def _used(obj, kh):
    """Đã có giao dịch thì không nhận nợ đầu kỳ (M5: sửa nợ bằng phiếu điều chỉnh công nợ, có lý do, ghi nhật ký)."""
    n = Invoice.objects.filter(customer=obj).count() if kh else Pn.objects.filter(supplier=obj).count()
    if n:
        what = f'Khách đã có giao dịch ({n} hoá đơn)' if kh else f'NCC đã có phiếu nhập ({n} phiếu)'
        return what + ': không nhập nợ đầu kỳ được, dùng phiếu điều chỉnh công nợ'
    if (CustMove.objects.filter(customer=obj) if kh else SupMove.objects.filter(supplier=obj)).exists():
        return 'Đã có nợ / điểm trong sổ công nợ: không nhập nợ đầu kỳ lần hai, dùng phiếu điều chỉnh công nợ'
    return ''


def _sim(a, b):
    """Tên giống: tên ngắn (từ 2 chữ) là phần đầu tên dài ("Anh Tùng Ng." ~ "Anh Tùng Nguyễn"), hoặc giống ≥ 80%."""
    s, t = sorted((a, b), key=len)
    return 1 if len(s.split()) >= 2 and t.startswith(s) else difflib.SequenceMatcher(None, a, b).ratio()


def _new_id(M, pre):
    i = M.objects.count() + 1
    while M.objects.filter(pk=f'{pre}{i}').exists():
        i += 1
    return f'{pre}{i}'


def _snap(o, kind):
    return {k: (str(getattr(o, k)) if isinstance(getattr(o, k), Decimal) else getattr(o, k)) for k in SNAP[kind]}


def run(rows, kind, mode, user, picks, request, no):
    kh = kind == 'kh'
    M = Customer if kh else Supplier
    alive = list(M.objects.filter(arch=False))
    by_ph = {}
    for o in alive:
        if _key(o.phone):
            by_ph.setdefault(_key(o.phone), o)
    groups, seen, out, created, before, opening = _groups(), {}, [], [], {}, []
    for r in rows:
        x = {'r': r['r'], **show(r, kind)}
        out.append(x)
        try:
            name = txt(r.get('name'))
            if not name:
                raise RowErr('name', 'Thiếu tên')
            raw = txt(r.get('phone')).split('/')[0].strip()
            d = re.sub(r'\D', '', raw)
            if len(d) == 9 and not d.startswith('0'):
                raise RowErr('phone', 'SĐT 9 số: Excel làm mất số 0 đầu. Định dạng cột SĐT là Chữ rồi gõ lại')
            if d and len(d) < 8:
                raise RowErr('phone', f'SĐT "{raw}" thiếu số')
            k = d[-9:]
            if k and k in seen:
                raise RowErr('phone', f'Trùng SĐT với dòng {seen[k]}')
            if k:
                seen[k] = r['r']
            more_ph = any(txt(r.get(c)) for c in PHK)
            plist = [{'n': raw, 'lb': txt(r.get('lb1')), 'nm': txt(r.get('nm1'))}]
            plist += [{'n': txt(r.get(f'ph{i}')), 'lb': txt(r.get(f'lb{i}')), 'nm': txt(r.get(f'nm{i}'))} for i in (2, 3)]
            for i in (2, 3):
                if not txt(r.get(f'ph{i}')) and (txt(r.get(f'lb{i}')) or txt(r.get(f'nm{i}'))):
                    raise RowErr(f'ph{i}', f'Có nhãn / tên người {i} nhưng thiếu SĐT {i}')
            try:
                plist = ph.clean(plist)
            except ApiError as e:
                raise RowErr('phone', e.message) from None
            debt = money(r.get('debt'), 'debt') or Z
            new = {'name': name[:120]}
            pts = 0
            if kh:
                grp = txt(r.get('grp'))
                if grp and grp not in groups:
                    raise RowErr('grp', f'Nhóm giá "{grp}" không có (có: {", ".join(groups)})')
                typ = TYPE.get(_n(r.get('type')), 'x')
                if typ == 'x':
                    raise RowErr('type', 'Loại khách: Thân thiết (hoặc để trống)')
                p = qty(r.get('pts'), 'pts') or Z
                if p != int(p):
                    raise RowErr('pts', 'Điểm là số nguyên')
                pts = int(p)
                lim = money(r.get('limit'), 'limit')
                new |= {k: v for k, v in (('group', grp), ('type', typ), ('limit', lim), ('memo', txt(r.get('note'))[:300])) if v not in (None, '')}
                kd = KIND.get(_n(r.get('kind')), 'x')
                if kd == 'x':
                    raise RowErr('kind', 'Cá nhân / Tổ chức: ghi "Cá nhân", "Tổ chức" (hoặc để trống)')
                more = (('nick', txt(r.get('nick'))[:40]), ('kind', kd), ('mst', txt(r.get('mst'))[:20]),
                        ('org_name', txt(r.get('org'))[:200]), ('org_addr', txt(r.get('orgaddr'))[:300]))
                new |= {k: v for k, v in more if v not in (None, '')}  # KHG-1
            else:
                try:
                    ck = qty(r.get('ck'), 'ck')
                except RowErr:
                    raise RowErr('ck', f'Chiết khấu "{txt(r.get("ck"))}" không phải số (vd 5 hoặc 3,5)') from None
                if ck is not None and ck > 100:
                    raise RowErr('ck', 'Chiết khấu tối đa 100%')
                more = (('mst', txt(r.get('mst'))[:20]), ('addr', txt(r.get('addr'))[:200]), ('contact', txt(r.get('contact'))[:60]), ('ck', ck))
                new |= {k: v for k, v in more
                        if v not in (None, '')}
            old = by_ph.get(k) if k else None
            if not old and not k:  # không SĐT: so tên (nghi trùng, chọn tay như danh mục)
                nm = _n(name)
                sim = max(((o, _sim(nm, _n(o.name))) for o in alive), key=lambda t: t[1], default=(None, 0))
                if sim[1] >= 0.8:
                    t = sim[0]
                    x['dup'] = {'pid': t.id, 'code': t.phone or t.id, 'name': t.name}
                    pick = (picks or {}).get(str(r['r']))
                    if pick in (None, 'skip'):
                        x['k'] = 'skip' if pick else 'dup'
                        continue
                    if pick == 'upd':
                        old = t
            if old and mode == 'add':
                x['k'] = 'skip'
                continue
            if old and (debt or pts):
                why = _used(old, kh)
                if why:
                    raise RowErr('debt', why)
            addr = txt(r.get('addr'))[:200] if kh else ''
            if old:
                snap = _snap(old, kind)
                for f, v in new.items():
                    setattr(old, f, v)
                if more_ph:  # ô trống = giữ nguyên: chỉ ghi lại số khi file có cột số 2 / 3 / nhãn / tên người
                    ph.put(old, [{**plist[0], 'n': old.phone or plist[0]['n']}, *plist[1:]] if plist else ph.of(old))
                if addr and not any(a.get('addr', '').lower() == addr.lower() for a in old.addrs):
                    old.addrs = [*old.addrs, {'addr': addr, 'recv': old.name, 'phone': old.phone, 'fee': 0, 'last': ''}]
                if kh and pts:
                    old.member = True
                if _snap(old, kind) == snap and not debt and not pts:
                    x['k'] = 'same'
                    continue
                old.save()
                before.setdefault(old.id, snap)
                x['k'], obj = 'upd', old
            else:
                obj = M(id=_new_id(M, 'k' if kh else 's'), by=user.name, **new)
                ph.put(obj, plist)
                if kh:
                    obj.type, obj.member = new.get('type') or 'than', bool(pts)
                    obj.addrs = [{'addr': addr, 'recv': name, 'phone': raw, 'fee': 0, 'last': ''}] if addr else []
                obj.save()
                alive.append(obj)
                if k:
                    by_ph[k] = obj
                created.append(obj.id)
                x['k'] = 'new'
            if debt or pts:
                opening.append((obj, debt, pts))
        except RowErr as e:
            x['k'], x['err'] = 'err', {'col': e.col, 'm': e.m}
    doc = ''
    if opening:
        doc = f'NĐ-{Batch.objects.filter(kind__in=("kh", "ncc")).exclude(doc="").count() + 1:04d}'
        for obj, debt, pts in opening:
            if kh:
                CustMove.objects.create(customer=obj, kind='dau', ref=doc, amt=debt, pts=pts, by=user)
            else:
                SupMove.objects.create(supplier=obj, kind='dau', ref=doc, amt=debt, by=user)
    total = sum((dbt for _, dbt, _ in opening), Z)
    return out, created, before, doc, {'debt': num(total)}


def undo(b, user):
    """Hoàn tác lô khách / NCC khi chưa có giao dịch mới: người mới → lưu trữ, người được cập nhật → như trước lô, nợ đầu kỳ → phiếu đảo (sổ không xoá dòng)."""
    from core.errors import ApiError
    kh = b.kind == 'kh'
    ids = b.created + list(b.before)
    if kh:
        used = (Invoice.objects.filter(customer_id__in=ids, at__gt=b.done_at).count()
                + CustMove.objects.filter(customer_id__in=ids, at__gt=b.done_at).exclude(ref=b.doc).count())
    else:
        used = sum(q.filter(supplier_id__in=ids, at__gt=b.done_at).count() for q in (Pn.objects, Po.objects, SupMove.objects.exclude(ref=b.doc)))
    if used:
        raise ApiError('in_use', f'Đã có {used} giao dịch của {"khách" if kh else "NCC"} trong lô: không hoàn tác được', {'used': used})
    ref = f'HT-{b.no}'
    if kh:
        for m in CustMove.objects.filter(ref=b.doc) if b.doc else []:
            CustMove.objects.create(customer_id=m.customer_id, kind='dau', ref=ref, amt=-m.amt, pts=-m.pts, by=user)
    else:
        for m in SupMove.objects.filter(ref=b.doc) if b.doc else []:
            SupMove.objects.create(supplier_id=m.supplier_id, kind='dau', ref=ref, amt=-m.amt, by=user)
    M = Customer if kh else Supplier
    M.objects.filter(pk__in=b.created).update(arch=True)
    for pk, snap in b.before.items():
        M.objects.filter(pk=pk).update(**snap)


def _phs(o):
    ps = ph.of(o)
    out = {'lb1': ps[0]['lb'], 'nm1': ps[0].get('nm', '')} if ps else {}
    for i, p in enumerate(ps[1:3], 2):
        out |= {f'ph{i}': p['n'], f'lb{i}': p['lb'], f'nm{i}': p.get('nm', '')}
    return out


def export_rows(kind, ids=None):
    """Xuất cùng mẫu; nợ hiện tại ở cột chỉ xem (nhập lại không ghi nợ đầu kỳ lần hai).
    ids = chỉ những người này (Excel từng danh mục: đang lọc)."""
    only = (lambda q: q.filter(pk__in=ids)) if ids is not None else (lambda q: q)  # noqa: E731
    if kind == 'kh':
        bal = balances()
        return [{'name': c.name, 'phone': c.phone, **_phs(c), 'grp': c.group, 'type': 'Thân thiết',
                 'addr': (c.addrs or [{}])[0].get('addr'),
                 'limit': num(c.limit), 'note': c.memo, 'now': num(bal.get(c.id, (Z, 0))[0]),
                 'nick': c.nick, 'kind': 'Tổ chức' if c.kind == 'tc' else 'Cá nhân', 'mst': c.mst, 'org': c.org_name, 'orgaddr': c.org_addr}
                for c in only(Customer.objects.filter(arch=False)).order_by('name')]
    dbt = debts()
    return [{'name': s.name, 'phone': s.phone, **_phs(s), 'mst': s.mst, 'addr': s.addr, 'contact': s.contact, 'ck': num(s.ck), 'now': num(dbt.get(s.id, Z))}
            for s in only(Supplier.objects.filter(arch=False)).order_by('name')]
