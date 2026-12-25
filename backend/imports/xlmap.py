"""NX-2 (DUYỆT WIREFRAME NX-2 · docs/wireframes/nhap-xuat-2.html, "đồng ý NX-2C1…C5").
C1/C2 · file Danh mục hàng chia trang Cơ bản / Loại / Bổ sung: ghi ra (mẫu, xuất) và đọc vào. Đọc vào ghép 3 trang theo Mã SP thành đúng
dạng dòng của mẫu một trang cũ, nên kiểm tra / ghi / nghi trùng / gợi ý / hoàn tác lô dùng chung một đường (services._dm).
C3 · Ghép cột: file khác mẫu → máy tìm dòng tiêu đề + đoán cột (bảng từ đồng nghĩa ở máy chủ), nhớ cách ghép theo bộ tiêu đề (mọi máy dùng chung)."""
from core.xl import freeze
import csv
import io
import re

from django.utils import timezone
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Protection
from openpyxl.worksheet.datavalidation import DataValidation

from catalog.models import Product, Setting
from core.errors import ApiError

from . import services as S

CB, LO, BS = 'Cơ bản', 'Loại', 'Bổ sung'
NM_COL = ('_nm', 'Tên hàng (chỉ xem)')
VIEW_H = {S.FULL_COL[1], S.NOW_COL[1], NM_COL[1], S.DEBT_COL[1], S.PRIO_COL[1]}
LOCK = ('_full', '_nm', 'now', 'ut')  # cột chỉ xem: khoá (bảo vệ trang tính, không mật khẩu)
OFF = {LO: 100000, BS: 200000}  # số dòng của trang Loại / Bổ sung trong lô (lỗi ghi "Loại · dòng 5")
CBK = ['code', 'name', 'cat', 'brand', 'u1', 'base', 'cost', 'stock', 'barcode', 'no']
LOK = ['code', '_full', 'a1', 'v1', 'a2', 'v2', 'a3', 'v3', 'base', 'cost', 'stock', 'su', 'bu', 'qd', 'gr', 'nr', 'tr', 'tp', 'ts', 'kr', 'kz', 'kk', 'imgv']
BSK0 = ['old', 'line', 'spec', 'alias', 'u2', 'f2', 'p2', 'u3', 'f3', 'p3', 'su', 'bu', 'floor']
BSK1 = ['cm', 'min', 'shelf', 'sz', 'kg', 'war', 'wn', 'img']
UNLOCK = Protection(locked=False)
MAPK = ('dm', 'ton', 'kh', 'ncc')  # loại dữ liệu ghép cột được (Thuộc tính / Nhóm hàng / Khung & giá chỉ nhận đúng mẫu)
MEMN = 50


def label(k):
    return 'Đơn vị chính' if k == 'u1' else NM_COL[1] if k == '_nm' else dict(S.cols('dm') + [S.FULL_COL, S.NOW_COL, S.PRIO_COL])[k]


def pages(now=False):
    """[(trang, cột [(khoá, tiêu đề)])] theo thứ tự trong file. now = file xuất: thêm cột Tồn hiện tại (chỉ xem)."""
    gs = [k for k, _ in S.cols('dm') if k.startswith('g:')]
    tk = [k for k, _ in S.cols('dm') if k.startswith('t:')]  # TS-1 thông số: cuối trang Bổ sung
    tail = ['now'] if now else []
    return [(CB, [(k, label(k)) for k in CBK + tail + (['ut'] if now else [])]), (LO, [(k, label(k)) for k in LOK + tail]),
            (BS, [(k, label(k)) for k in ['code', '_nm'] + BSK0 + gs + BSK1 + tk])]


def is_split(raw, fname):
    if fname.lower().endswith('.csv'):
        return False
    try:
        return CB in load_workbook(io.BytesIO(raw), read_only=True).sheetnames
    except Exception:  # noqa: BLE001 — file hỏng: parse báo lỗi
        return False


def where(r):
    """số dòng trong lô → chữ cho người đọc"""
    return f'Loại · dòng {r - OFF[LO]}' if OFF[LO] <= r < OFF[BS] else f'Bổ sung · dòng {r - OFF[BS]}' if r >= OFF[BS] else f'dòng {r}'


# ---------------- C2 · đọc file chia trang ----------------
def parse_split(wb):
    got, ferr = {}, []
    alias = {S._hd(h): k for _, cs in pages() for k, h in cs} | {S._hd(h): k for k, h in S.cols('dm')}  # tiêu đề mẫu cũ (ĐV gốc…) vẫn nhận
    for name, cs in pages():
        if name not in wb.sheetnames:
            got[name] = []
            continue
        grid, fe = S.grid_of(wb[name])
        if fe:
            ferr += fe
            continue
        rows, fe = S.rows_of(grid, [(alias.get(S._hd(h), k), h) for k, h in cs] + [(k, h) for k, h in S.cols('dm')],
                             ['Tên hàng'] if name == CB else ['Mã SP'] if len(grid) > 1 else [], f'Trang "{name}": ')
        ferr += fe
        for r in rows:
            r['r'] += OFF.get(name, 0)
        got[name] = rows
    if ferr:
        return [], ferr
    return merge(got[CB], got[LO], got[BS]), []


def merge(cb, lo, bs):
    """Cơ bản (một dòng một hàng) + Loại (một dòng một loại) + Bổ sung (một dòng một hàng) → dòng dạng mẫu một trang:
    dòng đầu của hàng = Cơ bản + Bổ sung + loại đầu; các loại sau = dòng riêng. Loại / Bổ sung có Mã SP không ở Cơ bản: cờ _nocb
    (hàng đã có trong danh mục → cập nhật; chưa có → lỗi, quyết ở services._dm)."""
    full = lambda d, skip=('r', 'code'): {k: v for k, v in d.items() if k not in skip and S.txt(v)}  # noqa: E731
    out, bsb, lob = [], {}, {}
    for r in bs:
        c = S.txt(r.get('code'))
        if not c or c in bsb:  # dòng lỗi đứng riêng (không gắn vào hàng cùng mã)
            m = 'Trang Bổ sung: thiếu Mã SP' if not c else f'Trang Bổ sung: Mã SP {c} lặp lại ({where(bsb[c]["r"])})'
            out.append({**r, 'code': None, '_err': ('code', m)})
        else:
            bsb[c] = r
    for r in lo:
        c = S.txt(r.get('code'))
        if not c:
            out.append({**r, '_err': ('code', 'Trang Loại: thiếu Mã SP (nối với trang Cơ bản bằng Mã SP)')})
        else:
            lob.setdefault(c, []).append(r)
    cbs = {}
    for r in cb:
        c, h = S.txt(r.get('code')), dict(r)
        if c in cbs:  # trang Cơ bản một dòng một hàng: mã (kể cả mã tạm _…) lặp lại = lỗi, không gộp nhầm
            out.append({**r, 'code': None, '_err': ('code', f'Trang Cơ bản: Mã SP {c} lặp lại ({where(cbs[c])})')})
            continue
        if c:
            cbs[c] = r['r']
        ls = lob.pop(c, []) if c else []
        if c and c in bsb:
            h |= full(bsb.pop(c))
        if ls:
            h |= full(ls[0])
        out += [h, *ls[1:]]
    for c, ls in lob.items():
        out += [{**ls[0], **full(bsb.pop(c, {})), **full(ls[0]), '_nocb': True}, *({**x, '_nocb': True} for x in ls[1:])]
    out += [{**r, '_nocb': True} for r in bsb.values()]
    return out


# ---------------- C1 · ghi file chia trang ----------------
def split(data):
    """dòng dạng mẫu một trang (services.export_rows) → {trang: dòng}"""
    cb, lo, bs, head, own = [], [], [], {}, set()
    bk = [k for k, _ in pages()[2][1] if k not in ('code', '_nm')]
    for r in data:
        if 'name' in r:
            head, multi = r, bool(S.txt(r.get('v1')))
            cb.append({k: r.get(k) for k in CBK + ['now', 'ut']} | ({'base': None, 'cost': None, 'now': None} if multi else {}))
            if any(S.txt(r.get(k)) for k in bk):
                bs.append({'code': r.get('code'), **{k: r.get(k) for k in bk}})
        if S.txt(r.get('v1')):
            lo.append({k: r.get(k) for k in LOK + ['now']} | {a: head.get(a) for a in ('a1', 'a2', 'a3')})
            if 'name' not in r and 'su' in r:  # dòng loại sau có ĐV bán = hàng đặt đơn vị riêng từng loại
                own.add(r.get('code'))
    for x in lo:  # ĐV bán / ĐV nhập ở trang Loại chỉ khi hàng đặt đơn vị riêng từng loại
        if x.get('code') not in own:
            x['su'] = x['bu'] = None
    return {CB: cb, LO: lo, BS: bs}


EX = {CB: [{'code': '#VD-ONG', 'name': 'Ống PVC Ø21 (dòng ví dụ: bắt đầu bằng # nên được bỏ qua)', 'cat': 'Điện nước > Ống nhựa', 'brand': 'Bình Minh',
            'u1': 'cây',
            'base': 38000, 'cost': 26600, 'stock': 64, 'barcode': '0893100000001'},
           {'code': '#VD-CO', 'name': 'Co nối PVC 90° (ví dụ hàng nhiều loại: giá / tồn ghi ở trang Loại)', 'cat': 'Điện nước > Phụ kiện', 'u1': 'cái'}],
      LO: [{'code': '#VD-CO', 'a1': 'Đường kính (Ø)', 'v1': '21', 'base': 3000, 'cost': 2100, 'stock': 300},
           {'code': '#VD-CO', 'a1': 'Đường kính (Ø)', 'v1': '27', 'base': 4000, 'cost': 2900, 'stock': 150}],
      BS: [{'code': '#VD-ONG', 'line': 'Ống nước PVC', 'spec': 'dày 1.6 mm', 'alias': 'ống 21', 'u2': 'bó', 'f2': 10, 'min': 50, 'shelf': 'Kệ A1'}]}
GUIDE = [('Các trang', 'Cơ bản bắt buộc: mỗi hàng một dòng, điền mỗi trang này là bán được. Loại (hàng nhiều loại, mỗi loại một dòng) và Bổ sung '
          '(thông tin thêm, một dòng một hàng) không bắt buộc, nối với Cơ bản bằng Mã SP'),
         ('Hàng nhiều loại', 'Dòng Cơ bản để trống Giá lẻ / Vốn / Tồn đầu; mỗi loại một dòng ở trang Loại cùng Mã SP'),
         ('Hàng mới chưa có mã', 'Chỉ có ở Cơ bản: để trống Mã SP, máy tự tạo mã khi nhập. Có dòng ở Loại / Bổ sung: gõ mã tạm bắt đầu bằng _ '
          '(VD _1, _ongpvc) ở Cơ bản và gõ đúng mã đó ở Loại / Bổ sung; máy tạo mã thật khi nhập, xuất lại thì ra mã thật'),
         ('Loại / Bổ sung không có ở Cơ bản', 'Mã SP đã có trong danh mục (chế độ Thêm + cập nhật): cập nhật hàng đó. Chưa có: dòng lỗi'),
         ('Ô khoá', 'Cột "chỉ xem" bị khoá (bảo vệ trang tính, không mật khẩu): máy tự điền theo Mã SP, nhập lại thì bỏ qua. Bỏ một dòng: xoá ô Mã SP. '
          'Cần xoá cả dòng / sắp xếp: Xem lại (Review) › Bỏ bảo vệ trang tính')]
NOTE2 = {'code': 'Khoá nối 3 trang và để cập nhật (khi không có Mã số). Trống = máy tự tạo (không nối được Loại / Bổ sung). '
                 'Bắt đầu bằng _ (VD _1) = mã tạm: nối được 3 trang, máy tạo mã thật khi nhập',
         'name': 'Cột bắt buộc duy nhất (trang Cơ bản)', 'base': 'Theo ĐV gốc; 38.000 hay 38000 đều được. Hàng nhiều loại: ghi ở trang Loại',
         '_nm': 'Chỉ xem, khoá: tên hàng lấy từ trang Cơ bản theo Mã SP. Nhập lại thì bỏ qua cột này'}


def write_sheet(ws, cs, rows, link=None):
    """Một trang: tiêu đề đậm · dòng · cột mã dạng Chữ · cố định tiêu đề + 2 cột đầu · cột chỉ xem = công thức, khoá.
    link = cột tên trang Cơ bản (chữ cột) để công thức tra theo Mã SP."""
    ws.append([h for _, h in cs])
    for c in ws[1]:
        c.font = S.BOLD
    for r in rows:
        ws.append([r.get(k) for k, _ in cs])
    n = max(3000, len(rows) + 1000)
    L_ = {k: ws.cell(1, i + 1).column_letter for i, (k, _) in enumerate(cs)}
    if link:
        A = L_['code']
        nm = f"IFERROR(INDEX('{CB}'!${link}:${link},MATCH({A}{{r}},'{CB}'!$A:$A,0)),\"\")"
        vs = ''.join(f'&IF({L_[k]}{{r}}<>""," · "&{L_[k]}{{r}},"")' for k in ('v1', 'v2', 'v3') if k in L_)
        vk = '_full' if '_full' in L_ else '_nm'
        for r in range(2, n + 1):
            ws[f'{L_[vk]}{r}'] = f'=IF({A}{r}="","",TRIM({nm.format(r=r)}{vs.format(r=r)}))'
    for k in ('code', 'no', 'barcode', 'old', 'vno', 'vcode'):  # NX-3: Mã số / Mã SP của loại (file mỗi loại một dòng)
        if k in L_:
            for r in range(2, n + 1):
                ws[f'{L_[k]}{r}'].number_format = '@'
    for i, (k, h) in enumerate(cs):
        col = ws.cell(1, i + 1).column_letter
        ws.column_dimensions[col].width = 36 if k in ('name', 'cat', '_full', '_nm') else max(10, min(36, len(h) + 4))
        if k not in LOCK:
            ws.column_dimensions[col].protection = UNLOCK
    lk = {L_[k] for k in LOCK if k in L_}
    for c in list(ws._cells.values()):  # ô đã tạo (dòng dữ liệu, cột Chữ); ô chưa tạo theo kiểu của cột
        if c.column_letter not in lk:
            c.protection = UNLOCK
    freeze(ws, 'C2')
    if lk:
        p = ws.protection
        p.sheet = True
        # cho: sửa định dạng ô / cột / dòng, thêm dòng, lọc, sắp xếp, xoá dòng (Excel vẫn chặn khi vùng có ô khoá)
        p.formatCells = p.formatColumns = p.formatRows = p.insertRows = p.deleteRows = p.sort = p.autoFilter = False
    return L_, n


def dm_pages(user, data=None):
    """[(trang, cột, dòng)] của 3 trang chính: mẫu (data=None, dòng ví dụ #) / xuất. Một nguồn cho xem trước và file tải về."""
    sp = split(data) if data is not None else EX
    return [(name, [x for x in cs if user.mgr or x[0] not in ('cost', 'cm', 'ut')], sp[name]) for name, cs in pages(now=data is not None)]


def dm_book(user, data=None, extra=(), pg=None):
    """mẫu (data=None) / file xuất cùng mẫu: Cơ bản · Loại · Bổ sung · trang phụ (Thuộc tính, Khung & giá) · Hướng dẫn · Danh sách"""
    wb = Workbook()
    wb.remove(wb.active)
    letters = {}
    for name, cs, rows in pg or dm_pages(user, data):
        letters[name] = write_sheet(wb.create_sheet(name), cs, rows, None if name == CB else 'B')
    wb.worksheets[0].sheet_view.tabSelected = True
    S.extra_sheets(wb, extra)
    g = wb.create_sheet('Hướng dẫn')
    g['A1'] = S.MARK['dm']
    g['A1'].font = S.BOLD
    g.append([])
    seen, allc = set(), []
    for _, cs in pages(now=data is not None):
        allc += [x for x in cs if x[0] not in seen and not seen.add(x[0]) and (user.mgr or x[0] not in ('cost', 'cm', 'ut'))]
    for r in GUIDE + [(h, NOTE2.get(k, n)) for (k, _), (h, n) in zip(allc, S.guide('dm', allc), strict=False)] + S.KH_TAIL + S.TAIL:
        g.append(list(r))
    g.column_dimensions['A'].width, g.column_dimensions['B'].width = 30, 120
    lst = wb.create_sheet('Danh sách')
    cats, labels = S._leaf_paths(), [a['label'] for a in S.setting('attrDefs')]
    brands = sorted({b for b in Product.objects.exclude(brand='').values_list('brand', flat=True)}, key=str.lower)
    lst.append(['Nhóm hàng (nhóm cuối)', 'Thuộc tính', 'Cách tính vốn', 'Thương hiệu'])
    for i in range(max(len(cats), len(labels), len(brands), 2)):
        at = lambda xs, i=i: xs[i] if i < len(xs) else None  # noqa: E731
        lst.append([at(cats), at(labels), at(['BQ', 'CĐ']), at(brands)])
    for name, k, src, m in ((CB, 'cat', 'A', len(cats)), (CB, 'brand', 'D', len(brands)), (LO, 'a1', 'B', len(labels)), (LO, 'a2', 'B', len(labels)),
                            (LO, 'a3', 'B', len(labels)), (BS, 'cm', 'C', 2)):
        L_, n = letters[name]
        if m and k in L_:
            dv = DataValidation(type='list', formula1=f"='Danh sách'!${src}$2:${src}${m + 1}", allow_blank=True, showErrorMessage=False)
            wb[name].add_data_validation(dv)
            dv.add(f'{L_[k]}2:{L_[k]}{n}')
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


# ---------------- C3 · ghép cột ----------------
_W = lambda *a: {S._n(x) for x in a}  # noqa: E731
SYN = {
    'dm': {'code': _W('mã sp', 'mã hàng', 'mã sản phẩm', 'mã hh', 'mã vt', 'mã vật tư', 'sku', 'code', 'mã'),
           'name': _W('tên hàng', 'tên hàng hoá', 'tên hàng hóa', 'tên sản phẩm', 'tên sp', 'tên vật tư', 'mặt hàng', 'hàng hoá', 'hàng hóa', 'tên', 'sản phẩm',
                      'tên hh'),
           'cat': _W('nhóm hàng', 'nhóm', 'danh mục', 'loại hàng', 'ngành hàng', 'nhóm hh'),
           'brand': _W('thương hiệu', 'hãng', 'hãng sx', 'hãng sản xuất', 'nhãn hiệu', 'brand', 'nhà sản xuất'),
           'u1': _W('đvt', 'đơn vị', 'đơn vị tính', 'đv', 'đv tính', 'đv gốc', 'đơn vị chính'),
           'base': _W('giá lẻ', 'đơn giá', 'giá bán', 'giá bán lẻ', 'giá', 'price'), 'cost': _W('vốn', 'giá vốn', 'giá nhập', 'giá mua'),
           'stock': _W('tồn đầu', 'tồn', 'sl tồn', 'số lượng tồn', 'tồn kho', 'số lượng', 'sl'), 'barcode': _W('mã vạch', 'barcode', 'ean'), 'old': _W('mã cũ', 'mã hàng cũ'),
           'spec': _W('quy cách', 'thông số'), 'alias': _W('tên lóng', 'tên gọi khác', 'tên khác'), 'line': _W('dòng hàng'), 'floor': _W('giá sàn'),
           'min': _W('tồn tối thiểu'), 'shelf': _W('kệ', 'vị trí'), 'sz': _W('kích thước'), 'kg': _W('cân nặng', 'cân nặng tịnh', 'trọng lượng', 'khối lượng', 'kl tịnh'), 'war': _W('bảo hành', 'bh')},
    'ton': {'code': _W('mã sp', 'mã hàng', 'mã hh', 'mã'), 'qty': _W('số lượng', 'sl', 'tồn', 'sl tồn', 'tồn kho'), 'unit': _W('đvt', 'đơn vị'),
            'cost': _W('vốn', 'giá vốn', 'giá nhập', 'vốn đầu kỳ'), 'vals': _W('giá trị loại', 'loại'), 'shelf': _W('kệ', 'vị trí')},
    'kh': {'name': _W('tên khách', 'họ tên', 'tên', 'khách hàng', 'tên kh'), 'phone': _W('sđt', 'điện thoại', 'số điện thoại', 'đt', 'số đt', 'phone'),
           'addr': _W('địa chỉ'), 'grp': _W('nhóm giá', 'nhóm'), 'limit': _W('hạn mức', 'hạn mức nợ'), 'debt': _W('nợ đầu kỳ', 'còn nợ', 'nợ', 'công nợ'),
           'note': _W('ghi chú'), 'pts': _W('điểm')},
    'ncc': {'name': _W('tên ncc', 'tên công ty', 'nhà cung cấp', 'tên', 'công ty'), 'phone': _W('sđt', 'điện thoại', 'số điện thoại', 'đt'),
            'mst': _W('mst', 'mã số thuế'), 'addr': _W('địa chỉ'), 'contact': _W('người liên hệ', 'liên hệ'), 'ck': _W('chiết khấu', 'ck'),
            'debt': _W('nợ đầu kỳ', 'còn nợ', 'nợ', 'công nợ')},
}


def fields(kind, mgr):
    """trường để ghép: [{k, h, g (trang), req}] · nhân viên ngoài không có Vốn / Cách tính vốn"""
    if kind == 'dm':
        out, seen = [], set()
        for name, cs in pages():
            for k, h in cs:
                if k not in seen and not k.startswith('_'):
                    seen.add(k)
                    out.append({'k': k, 'h': h, 'g': name, 'req': h in S.REQ['dm']})
    else:
        out = [{'k': k, 'h': h, 'g': '', 'req': h in S.REQ[kind]} for k, h in S.cols(kind)]
    return [f for f in out if mgr or f['k'] not in ('cost', 'cm')]


def _cell(v):
    if v is None:
        return ''
    if hasattr(v, 'strftime'):
        return v.strftime('%d/%m/%Y')
    return S.txt(v)


def book(raw, fname):
    """{trang: lưới chữ} (giá trị đã tính của công thức); CSV = một trang"""
    if fname.lower().endswith('.csv'):
        try:
            text = raw.decode('utf-8-sig')
        except UnicodeDecodeError:
            return None
        dia = csv.Sniffer().sniff(text[:2000], delimiters=',;\t') if text.strip() else csv.excel
        return {'CSV': [[_cell(c) for c in r] for r in csv.reader(io.StringIO(text), dia)]}
    try:
        wb = load_workbook(io.BytesIO(raw), data_only=True, read_only=True)
    except Exception:  # noqa: BLE001
        return None
    return {n: [[_cell(c) for c in r] for r in wb[n].iter_rows(values_only=True)] for n in wb.sheetnames if n not in ('Hướng dẫn', 'Danh sách')}


def _key(h):
    return S._n(re.sub(r'\(.*?\)', ' ', h))


def _sig(heads):
    return '|'.join(heads)


def mem_all():
    s = Setting.objects.filter(key='xlmap').first()
    return s.value if s else {}


def guess(kind, heads, fs):
    """→ (khoá theo cột, cách: auto | mem | none, ngày nhớ)"""
    ok = {f['k'] for f in fs}
    m = mem_all().get(kind, {}).get(_sig(heads))
    if m and len(m['c']) == len(heads):
        cs = [k if k in ok else '' for k in m['c']]
        return cs, ['mem' if k else 'none' for k in cs], m['at']
    syn = SYN.get(kind, {})
    out, used = [], set()
    for h in heads:
        n = _key(h)
        k = next((f['k'] for f in fs if n and f['k'] not in used and (n == S._n(f['h']) or n in syn.get(f['k'], ()))), '')
        used.add(k)
        out.append(k)
    return out, ['auto' if k else 'none' for k in out], ''


def _width(g):
    return max((max((i + 1 for i, c in enumerate(r) if c), default=0) for r in g[:60]), default=0)


def probe(raw, fname, kind, user):
    """None = file theo mẫu (đọc thẳng như cũ). Khác mẫu → dữ liệu cho bước Ghép cột: mỗi trang tính 8 dòng đầu + đoán sẵn cho từng dòng tiêu đề (≤ 6)."""
    if kind not in MAPK:
        return None
    bk = book(raw, fname)
    if not bk:
        return None  # file hỏng / sai mã chữ: parse báo lỗi như cũ
    if not fname.lower().endswith('.csv'):
        names = load_workbook(io.BytesIO(raw), read_only=True).sheetnames
        if 'Hướng dẫn' in names or (kind == 'dm' and CB in names):
            return None
    main = bk.get(S.SHEET[kind]) if S.SHEET[kind] in bk else next(iter(bk.values()), [])
    known = {S._hd(f['h']) for f in fields(kind, True)} | {S._hd(h) for _, h in S.cols(kind)}  # mẫu nhiều trang + mẫu một trang (CSV cũ)
    heads = {S._hd(str(x).lstrip('\ufeff')) for x in (main[0] if main else []) if str(x or '').strip()}
    # L1: đọc thẳng chỉ khi mọi tiêu đề là tên cột của mẫu; có cột lạ (VD "ĐVT", "Mã hàng") → bước Ghép cột (trước đây có "Tên hàng" là bỏ qua, cột lạ mất)
    if main and all(S._hd(h) in heads for h in S.REQ[kind]) and heads <= known:
        return None
    fs = fields(kind, user.mgr)
    sheets = []
    for name, g in bk.items():
        w, n = _width(g), sum(1 for r in g if any(r))  # n = số dòng có chữ của cả trang (kể cả dòng tiêu đề)
        if not w:
            continue
        g = [(r + [''] * w)[:w] for r in g[:60]]
        cand = []
        for hr in range(min(6, len(g))):
            heads = g[hr]
            cs, how, at = guess(kind, heads, fs)
            cand.append({'cols': cs, 'how': how, 'at': at})
        filled = [i for i, r in enumerate(g[:6]) if sum(1 for c in r if c) * 2 >= w]
        hr = max(filled or [0], key=lambda i: (sum(1 for k in cand[i]['cols'] if k), -i)) if cand else 0
        sheets.append({'name': name, 'rows': g[:8], 'n': n, 'hr': hr, 'g': cand})
    if not sheets:
        return None
    return {'sheets': sheets, 'fields': fs, 'sheet': sheets[0]['name']}


def check_map(b, d, user):
    """POST ghép cột → kiểm ở máy chủ (không tin giao diện) → b.map; mem = nhớ cho file cùng bộ tiêu đề"""
    bk = book(bytes(b.file), b.fname) or {}
    sh, hr, cs = d.get('sheet'), d.get('hr'), d.get('cols')
    if sh not in bk or not isinstance(hr, int) or not 0 <= hr < min(6, len(bk[sh])) or not isinstance(cs, list):
        raise ApiError('invalid', 'Cách ghép cột sai dạng')
    w = _width(bk[sh])
    heads = (bk[sh][hr] + [''] * w)[:w]
    fs = {f['k']: f for f in fields(b.kind, user.mgr)}
    if len(cs) != w or any(not isinstance(k, str) or (k and k not in fs) for k in cs):
        raise ApiError('invalid', 'Cột của phần mềm không hợp lệ' + ('' if user.mgr or not {'cost', 'cm'} & set(cs) else ' (Vốn chỉ Chủ / Người nhà)'))
    dup = [k for k in fs if cs.count(k) > 1]
    if dup:
        raise ApiError('invalid', f'{fs[dup[0]]["h"]} đang ghép từ {cs.count(dup[0])} cột', {'field': dup[0]})
    miss = [f['h'] for f in fs.values() if f['req'] and f['k'] not in cs]
    if miss:
        raise ApiError('invalid', 'Chưa ghép cột bắt buộc: ' + ', '.join(miss), {'field': 'req'})
    b.map = {'sheet': sh, 'hr': hr, 'cols': cs, 'heads': heads}
    b.save(update_fields=['map'])
    if d.get('mem', True):
        s, _ = Setting.objects.get_or_create(key='xlmap', defaults={'value': {}})
        m = s.value.setdefault(b.kind, {})
        m.pop(_sig(heads), None)
        m[_sig(heads)] = {'c': cs, 'at': timezone.localdate().strftime('%d/%m/%Y')}
        while len(m) > MEMN:
            m.pop(next(iter(m)))
        s.save(update_fields=['value'])


def parse_mapped(raw, fname, mp):
    """đọc theo cách ghép: dòng sau dòng tiêu đề; dòng trống / bắt đầu bằng # bỏ qua. Số dòng = số dòng Excel."""
    bk = book(raw, fname) or {}
    g = bk.get(mp['sheet'])
    if g is None:
        return [], [f'Không còn trang tính "{mp["sheet"]}"']
    rows = []
    for i, vals in enumerate(g[mp['hr'] + 1:], start=mp['hr'] + 2):
        cells = [v for v in vals if v]
        if not cells or cells[0].startswith('#'):
            continue
        rows.append({'r': i, **{k: (vals[j] if j < len(vals) and vals[j] != '' else None) for j, k in enumerate(mp['cols']) if k}})
    if not rows:
        return [], ['Không có dòng dữ liệu dưới dòng tiêu đề']
    if len(rows) > S.MAX_ROWS:
        return [], [f'Quá {S.MAX_ROWS:,} dòng: chia nhỏ file'.replace(',', '.')]
    return rows, []
