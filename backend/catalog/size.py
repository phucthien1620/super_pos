"""Kích thước (DUYỆT WIREFRAME Kích thước): dãy số, hiện trên ô, không in, tuỳ chọn. Cùng luật với frontend/src/lib/size.ts:
gõ 30x62x17 · 30*62*17 · 30 × 62 × 17 · 38,5x68x18x24; tối đa 6 số, mỗi số > 0, ≤ 99.999, tối đa 3 số lẻ.
Khuôn theo nhóm (Category.cfg.sz = {k: [tên từng số], need: số bắt buộc, u: đơn vị}); "cần xem lại" do máy tính, không lưu cờ."""
import re

from core.errors import ApiError

MAX = 6
_NUM = re.compile(r'^\d+(\.\d{1,3})?$')


def parse(v, field='sz'):
    """list số | chuỗi gõ → list số (int khi tròn) | None (trống = chưa có kích thước). Sai → ApiError."""
    if v is None or v == '' or v == []:
        return None
    parts = [str(x) for x in v] if isinstance(v, list) else re.split(r'\s*[x×*]\s*', str(v).strip().replace(',', '.'), flags=re.I)
    if any(p == '' for p in parts):
        raise ApiError('invalid', 'Kích thước: hai dấu x liền nhau hoặc thiếu số', {'field': field})
    if any(not _NUM.match(p) for p in parts):
        raise ApiError('invalid', 'Kích thước: chỉ gõ số (tối đa 3 số lẻ), cách nhau bằng x · VD 30x62x17', {'field': field})
    out = [float(p) for p in parts]
    if any(not 0 < n <= 99999 for n in out):
        raise ApiError('invalid', 'Kích thước: mỗi số phải lớn hơn 0 và không quá 99.999', {'field': field})
    if len(out) > MAX:
        raise ApiError('invalid', f'Kích thước: tối đa {MAX} số', {'field': field})
    return [int(n) if n == int(n) else n for n in out]


def text(v):
    """[38.5, 68] → '38,5x68' (ô Excel)"""
    return 'x'.join(str(n).replace('.', ',') for n in v) if v else ''


def khuon(v, field='cfg.sz'):
    """{k: ['d', 'D', 'B', 'B2'], need: 3, u: 'mm'} | None (bỏ khuôn)"""
    if not v:
        return None
    try:
        ks = [str(x).strip()[:12] for x in v.get('k') or [] if str(x).strip()]
        need = int(v.get('need') or len(ks))
    except (TypeError, ValueError, AttributeError):
        raise ApiError('invalid', 'Khuôn kích thước: tên từng số + số bắt buộc', {'field': field}) from None
    if not ks:
        return None
    if len(ks) > MAX or len(set(ks)) != len(ks):
        raise ApiError('invalid', f'Khuôn kích thước: tối đa {MAX} số, tên không trùng', {'field': field})
    return {'k': ks, 'need': max(1, min(need, len(ks))), 'u': str(v.get('u') or '').strip()[:10]}
