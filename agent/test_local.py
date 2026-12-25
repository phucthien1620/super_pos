"""OFF-1 Đợt 3 · cổng in tại chỗ (127.0.0.1): python3 test_local.py — không cần Windows, playwright hay máy in.
Ghép đôi bằng 6 số, chỉ trang đã ghép (đúng khoá + đúng địa chỉ trang) mới in được, sai mã 5 lần là hết mã, mỗi 10 giây một mã."""
import json
import os
import sys
import tempfile
import threading
import types
import urllib.error
import urllib.request

for m in ('playwright', 'playwright.sync_api'):
    sys.modules.setdefault(m, types.ModuleType(m))
sys.modules['playwright.sync_api'].sync_playwright = None
os.environ['SPOS_LOCAL_PORT'] = '0'
import spos_agent as a  # noqa: E402

a.LFILE = os.path.join(tempfile.mkdtemp(), 'spos_local.json')
logs = []
a.log = lambda *x: logs.append(' '.join(map(str, x)))
a.printers = lambda: ['Máy in ảo']
srv = a.ThreadingHTTPServer(('127.0.0.1', 0), a.Local)
threading.Thread(target=srv.serve_forever, daemon=True).start()
U = 'http://127.0.0.1:%d/' % srv.server_address[1]
O1, O2 = 'https://192.168.1.10:8443', 'https://evil.example'
ran = []


def worker():  # luồng chính của Agent: in lệnh từ trang
    while True:
        j = a.LQ.get()
        ran.append(j)
        j['err'] = 'Hết giấy' if 'HETGIAY' in j['html'] else ''
        j['done'].set()


threading.Thread(target=worker, daemon=True).start()


def go(path, body=None, origin=O1, key='', method=None):
    rq = urllib.request.Request(U + path, data=None if body is None else json.dumps(body).encode(), method=method or ('GET' if body is None else 'POST'),
                                headers={'Origin': origin, 'x-pair': key, 'content-type': 'application/json'} if origin else {'x-pair': key})
    try:
        with urllib.request.urlopen(rq, timeout=5) as r:
            return r.status, json.loads(r.read() or b'{}'), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}'), dict(e.headers)


def code():
    return [x for x in logs if 'MA GHEP' in x][-1].split(': ')[1][:7].replace(' ', '')


st, _, h = go('print', method='OPTIONS', body={})
assert st == 204 and h['Access-Control-Allow-Origin'] == O1 and h['Access-Control-Allow-Private-Network'] == 'true' and 'x-pair' in h['Access-Control-Allow-Headers']
st, b, _ = go('ping'); assert st == 200 and b['ok'] and not b['paired'] and b['printers'] == ['Máy in ảo']
st, b, _ = go('print', {'dev': 'k80', 'html': '<p>x</p>'}); assert st == 403 and not ran                     # chưa ghép: không in
st, b, _ = go('pair/start', {}, origin=''); assert st == 403                                                # thiếu địa chỉ trang
st, _, _ = go('pair/start', {}); assert st == 200
c = code()
st, b, _ = go('pair/start', {}); assert st == 429                                                           # mỗi 10 giây một mã
bad = '000000' if c != '000000' else '111111'
for i in range(5):
    st, b, _ = go('pair', {'code': bad}); assert st == 403
st, b, _ = go('pair', {'code': c}); assert st == 403 and 'hết hạn' in b['err']                              # sai 5 lần → hết mã, kể cả mã đúng
a._pair['next'] = 0
go('pair/start', {}); c = code()
st, b, _ = go('pair', {'code': c[:3] + ' ' + c[3:]}); assert st == 200 and b['key']
k = b['key']
assert k not in open(a.LFILE, encoding='utf-8').read()                                                     # file chỉ giữ băm
st, b, _ = go('pair', {'code': c}); assert st == 403                                                        # mã chỉ dùng một lần
st, b, _ = go('ping', key=k); assert b['paired']
st, b, _ = go('ping', key=k, origin=O2); assert not b['paired']                                             # khoá đúng, trang khác: không
st, b, _ = go('print', {'dev': 'k80', 'html': '<p>x</p>'}, key=k, origin=O2); assert st == 403 and not ran
st, b, _ = go('print', {'dev': 'xx', 'html': '<p>x</p>'}, key=k); assert st == 400
a.remember({'k80': 'XP-80', 'a4': '', 'bad': 'x'})
st, b, _ = go('print', {'dev': 'k80', 'html': '<p>bill</p>', 'title': 'HĐ T2-0007', 'copies': 9}, key=k)
assert st == 200 and b['ok'] and ran[-1]['printer'] == 'XP-80' and ran[-1]['copies'] == 5 and ran[-1]['title'] == 'HĐ T2-0007'
st, b, _ = go('print', {'dev': 'k80', 'html': 'HETGIAY'}, key=k); assert st == 200 and not b['ok'] and b['err'] == 'Hết giấy'
st, b, _ = go('ping', key=k); assert b['map'] == {'k80': 'XP-80'}
st, b, _ = go('unpair', {}, key=k); assert st == 200
st, b, _ = go('print', {'dev': 'k80', 'html': '<p>x</p>'}, key=k); assert st == 403                         # bỏ ghép: hết in
n = len(ran)
st, b, _ = go('nope', {}, key=k); assert st == 403 and len(ran) == n
print('Agent cổng in tại chỗ: tất cả PASS')
