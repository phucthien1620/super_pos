"""Lát D · D-1 (DUYỆT WIREFRAME Đối tác · SĐT & điều chỉnh nợ · Lát D): NCC / khách tối đa 3 SĐT, mỗi số {n, lb (nhãn tự đặt), nm (tên người giữ số)}.
Số 1 = số chính, chép vào cột phone (+ phone_label của khách) để chỗ cũ (in phiếu, khớp nhập Excel) vẫn chạy."""
import re

from .errors import ApiError

MAX = 3


def digits(n):
    return re.sub(r'\D', '', str(n or ''))


def of(o):
    """Danh sách số của hồ sơ; hồ sơ cũ chỉ có phone → một số."""
    if o.phones:
        return o.phones
    return [{'n': o.phone, 'lb': getattr(o, 'phone_label', '') or 'Chính'}] if o.phone else []


def clean(v):
    if not isinstance(v, list):
        raise ApiError('invalid', 'SĐT: danh sách không hợp lệ', {'field': 'phones'})
    out = []
    for i, p in enumerate(x for x in v if isinstance(x, dict) and str(x.get('n') or '').strip()):
        n = str(p['n']).strip()[:20]
        if not digits(n):
            raise ApiError('invalid', f'SĐT {i + 1} "{n}" không có số', {'field': 'phones', 'row': i})
        o = {'n': n, 'lb': str(p.get('lb') or '').strip()[:40] or ('Chính' if i == 0 else f'Số {i + 1}')}
        nm = str(p.get('nm') or '').strip()[:60]
        if nm:
            o['nm'] = nm
        out.append(o)
    if len(out) > MAX:
        raise ApiError('invalid', f'Tối đa {MAX} SĐT', {'field': 'phones'})
    return out


def put(o, lst):
    o.phones, o.phone = lst, lst[0]['n'] if lst else ''
    if hasattr(o, 'phone_label'):
        o.phone_label = lst[0]['lb'] if lst else ''


def take(o, d):
    """Ghi số từ dữ liệu gửi lên: phones (Lát D) hoặc phone / phoneLabel kiểu cũ (giữ số 2, 3 đang có)."""
    if 'phones' in d:
        put(o, clean(d.get('phones') or []))
    elif 'phone' in d:
        n, ps = str(d.get('phone') or '').strip()[:20], of(o)
        first = dict(ps[0]) if ps else {}
        if 'phoneLabel' in d:
            first['lb'] = str(d.get('phoneLabel') or '').strip()[:40]
        put(o, ([{**first, 'n': n, 'lb': first.get('lb') or 'Chính'}] if n else []) + ps[1:])
