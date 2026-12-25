"""Hàng in Windows (giả): python3 test_agent.py — không cần Windows, playwright hay máy in."""
import sys
import types

for m in ('playwright', 'playwright.sync_api'):
    sys.modules.setdefault(m, types.ModuleType(m))
sys.modules['playwright.sync_api'].sync_playwright = None
import spos_agent as a  # noqa: E402

T = [0.0]
a.time = types.SimpleNamespace(monotonic=lambda: T[0], sleep=lambda s: T.__setitem__(0, T[0] + s), strftime=lambda f: '')
a.WIN, a.log = True, lambda *x: None


def fake(seq, old=(), attr=0, pst=0, enum_err=False):
    """seq(t) → trạng thái lệnh ở giây t; None = đã rời hàng in"""
    w = types.ModuleType('win32print')
    w.jobs, w.sent, w.gone = {k: {'JobId': k, 'pDocument': 'HD1', 'Status': 0} for k in old}, 0, []
    w.OpenPrinter, w.ClosePrinter = lambda n: 1, lambda h: None

    def start(h, lv, d):
        w.sent += 1
        w.jobs[9] = {'JobId': 9, 'pDocument': d[0], 'Status': 0}
    w.StartDocPrinter = start
    w.StartPagePrinter = w.EndPagePrinter = w.EndDocPrinter = lambda h: None
    w.WritePrinter = lambda h, r: None

    def enum(h, x, y, z):
        if enum_err:
            raise OSError('không có quyền')
        st = seq(T[0])
        return [dict(j, Status=st if j['JobId'] == 9 else j['Status']) for j in w.jobs.values() if j['JobId'] != 9 or st is not None]
    w.EnumJobs = enum
    w.GetPrinter = lambda h, lv: {'Attributes': attr, 'Status': pst}
    w.SetJob = lambda h, j, lv, i, c: w.gone.append((j, c))
    sys.modules['win32print'], T[0] = w, 0.0
    return w


def go(w, slow=False):
    try:
        if slow:
            b = a.queued('ZY')
            w.StartDocPrinter(1, 1, ('HD1',))
            a.settle('ZY', 'HD1', b, slow=True)
        else:
            a.print_k80('ZY', [], 1, 'HD1')
        return ''
    except RuntimeError as e:
        return str(e)


w = fake(lambda t: None); assert go(w) == '' and T[0] == 0                                   # in ngay: không chờ
w = fake(lambda t: 0x10 if t < 2 else None); assert go(w) == '' and not w.gone               # in bình thường
w = fake(lambda t: 0x20 if t < 4 else None); assert go(w) == '' and not w.gone               # lỗi thoáng qua rồi in được
w = fake(lambda t: 0x20); assert 'mất kết nối' in go(w) and w.gone == [(9, 5)] and T[0] < 8   # rút cáp: báo + gỡ đúng lệnh này
w = fake(lambda t: 0x40); assert 'hết giấy' in go(w)
w = fake(lambda t: 0x10); assert 'không nhận lệnh' in go(w) and w.gone                        # K80 "đang in" mãi = kẹt
w = fake(lambda t: 0, attr=0x400); assert 'ngoại tuyến' in go(w)
w = fake(lambda t: 0, old=(3, 4)); e = go(w); assert '2 lệnh cũ' in e and w.gone == [(9, 5)]  # không đụng lệnh cũ dù trùng tên
w = fake(lambda t: 0x80); assert go(w) == ''                                                  # máy in giữ lại lệnh đã in
w = fake(lambda t: 0x10); assert go(w, slow=True) == '' and not w.gone                        # A4 dài, đang in
w = fake(lambda t: 0x40); assert 'hết giấy' in go(w, slow=True)
w = fake(lambda t: 0, enum_err=True); assert go(w) == '' and w.sent == 1                      # không đọc được hàng in: như cũ
print('Agent: tất cả PASS')
