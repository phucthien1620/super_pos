"""Chống ghi đè ("đồng ý" 2026-12-06): ghép ba bản (bản gốc máy đã sửa · bản máy gửi · hồ sơ thật trong cơ sở dữ liệu). Dùng chung hàng hoá + khách."""
_NO = object()


def _set3(b, m, c):
    """Danh sách ghép theo mục: mục máy này xoá → xoá, mục máy này thêm → thêm, mục máy khác thêm → giữ (thứ tự bản máy chủ, mục mới nối cuối)."""
    out = [x for x in c if not (x in b and x not in m)]
    return out + [x for x in m if x not in b and x not in out]


def merge3(base, mine, cur, own=frozenset(), sets=frozenset(), mine_wins=frozenset(), path=(), lost=None):
    """Ô chỉ máy này sửa → của máy này · ô máy khác đã đổi → giữ · cả hai đổi khác nhau → giữ máy khác, ghi vào lost.
    own: ô máy chủ tự ghi (luôn bản máy chủ) · sets: danh sách ghép theo mục · mine_wins: ô bản mới nhất thắng, không báo.
    Hồ sơ con ghép theo từng khoá; danh sách khác = một ô. Trả (bản ghép, [đường dẫn ô trùng])."""
    lost = [] if lost is None else lost
    if path in own or mine == base:
        return cur, lost
    if path in mine_wins or cur == base or cur == mine:
        return mine, lost
    if path in sets and all(isinstance(x, list) for x in (base, mine, cur)):
        return _set3(base, mine, cur), lost
    if isinstance(base, dict) and isinstance(mine, dict) and isinstance(cur, dict):
        out = {}
        for k in dict.fromkeys([*cur, *mine]):
            v, _ = merge3(base.get(k, _NO), mine.get(k, _NO), cur.get(k, _NO), own, sets, mine_wins, (*path, k), lost)
            if v is not _NO:
                out[k] = v
        return out, lost
    lost.append(list(path))
    return cur, lost


def stale(request):
    """Trình duyệt (có đầu Sec-Fetch-Mode) gửi hồ sơ thiếu bản gốc = máy chưa F5 (mã cũ gửi bản cũ đè). Script / test: không có đầu này → lưu như cũ.
    ponytail: trình duyệt quá cũ (Safari < 16.4) không gửi đầu này → không chặn được."""
    from core.errors import ApiError
    if request is not None and request.headers.get('Sec-Fetch-Mode'):
        raise ApiError('stale_client', 'Máy này đang chạy bản cũ — tải lại trang (F5) rồi sửa lại', status_code=409)
