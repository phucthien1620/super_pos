"""NX-3 ("đồng ý NX-3" 2026-11-16): Danh mục hàng "Một trang, mỗi loại một dòng" — xuất cho phần mềm khác / xem lọc bằng Excel, và nhập lại được.
Mỗi dòng = một món bán được: hàng một loại 1 dòng; hàng nhiều loại mỗi loại 1 dòng, thông tin chung của hàng chép xuống từng dòng.
Khoá: Mã số (không đổi, không trùng) · Mã SP (loại) để đọc / gõ tìm · Mã SP chung + Tên hàng gốc để gộp lại thành hàng nhiều loại khi nhập.
Nhập lại: đổi về dòng dạng mẫu một trang (services._dm) → kiểm tra / nghi trùng / ghi / hoàn tác lô dùng chung một đường."""
import io
import re

from openpyxl import Workbook

from . import services as S

FL = 'Mỗi loại một dòng'
VAR = ('v1', 'v2', 'v3', 'base', 'cost', 'now', 'imgv', 'qd', 'gr', 'nr', 'tr', 'tp', 'ts', 'kr', 'kz')  # riêng của loại (dòng loại)
HEAD = {'vno': 'Mã số', 'vcode': 'Mã SP', 'fname': 'Tên hàng', 'code': 'Mã SP chung', 'name': 'Tên hàng gốc', 'now': S.NOW_COL[1], 'ut': S.PRIO_COL[1]}


def cols(mgr):
    lab = dict(S.cols('dm'))
    gs = [k for k in lab if k[:2] in ('g:', 't:')]  # TS-1 cột thông số theo sau cột giá nhóm
    ks = ['vno', 'vcode', 'fname', 'code', 'name', 'a1', 'v1', 'a2', 'v2', 'a3', 'v3', 'cat', 'brand', 'line', 'spec', 'alias', 'barcode', 'old',
          'u1', 'u2', 'f2', 'p2', 'u3', 'f3', 'p3', 'su', 'bu', 'base', 'floor', *gs, 'cm', 'cost', 'now', 'ut', 'stock', 'min', 'shelf', 'sz', 'war', 'wn',
          'qd', 'gr', 'nr', 'tr', 'tp', 'ts', 'kr', 'kz', 'img', 'imgv']
    return [(k, HEAD.get(k) or lab[k]) for k in ks if mgr or k not in ('cost', 'cm', 'ut')]


def rows(data):
    """dòng dạng mẫu một trang (services.export_rows: dòng hàng + dòng loại) → mỗi loại một dòng đủ thông tin"""
    out, head = [], {}
    for r in data:
        if 'name' in r:
            head = r
        own = {k: r[k] for k in ('su', 'bu') if r.get(k)}  # ĐV bán / nhập riêng từng loại
        x = ({k: v for k, v in head.items() if k not in VAR} | {k: r.get(k) for k in VAR} | own) if S.txt(r.get('v1')) else dict(r)
        out.append(x | {'vno': r.get('_vno') or '', 'vcode': r.get('_vcode') or r.get('code'), 'fname': r.get('_fname') or head.get('name'),
                        'barcode': r.get('_vbarcode') or '', 'old': r.get('_vold')})
    return out


def clash(rs):
    """Mã SP (loại) trùng nhau → báo trước khi đưa sang phần mềm khác (Mã số không bao giờ trùng)"""
    seen, out = {}, []
    for r in rs:
        c = S.txt(r.get('vcode')).upper()
        if c and c in seen:
            out.append(f'Mã SP {r.get("vcode")}: "{seen[c]}" và "{r.get("fname")}"')
        seen.setdefault(c, r.get('fname'))
    return out


GUIDE = [('File này', 'Danh mục hàng một trang: mỗi dòng là một món bán được. '
          'Hàng nhiều loại: mỗi loại một dòng, thông tin chung của hàng chép xuống từng dòng'),
         ('Đưa sang phần mềm khác', 'Dùng cột Mã số làm "Mã hàng" nếu sẽ chuyển dữ liệu nhiều lần (Mã số không đổi, không trùng). '
          'Cột Mã SP dễ đọc nhưng đổi khi sửa Mã SP chung / mã viết tắt của thuộc tính'),
         ('Nhập lại vào Super POS', 'Được: các dòng cùng Mã SP chung gộp thành một hàng nhiều loại. Hàng khớp theo Mã số, rồi Mã SP chung. '
          'Thông tin chung (tên gốc, nhóm, thương hiệu, đơn vị…) lấy ở dòng đầu của hàng'),
         ('Mã số', 'Máy cấp, không sửa. Loại mới thêm trong file: để trống Mã số, '
          'ghi Mã SP chung + Tên hàng gốc + Thuộc tính / Giá trị như các dòng loại khác'),
         ('Mã SP', 'Chỉ để đọc / đưa sang phần mềm khác. Nhập lại: hàng một loại không có Mã SP chung thì lấy cột này'),
         ('Tên hàng', 'Tên đầy đủ gồm tên loại, chỉ để đọc. Sửa tên ở cột Tên hàng gốc'),
         ('Mã vạch', 'Mã của riêng món ở dòng đó (hàng một loại: của hàng · dòng loại: của loại). Nhiều mã cách nhau dấu ; · mã của đơn vị khác ghi ĐV=mã '
          '(VD 8931234567890; thùng=18931234567897). Nhập chỉ thêm mã chưa có, không xoá mã: bỏ mã ở Hàng hoá › hồ sơ hàng. Chưa có mã hãng: máy ghi mã tự sinh'),
         ('Mã cũ', 'Mã của phần mềm cũ (chữ hoặc số), ghi như cột Mã vạch (VD SP000123; Cuộn=SP000123C): quét / gõ tìm vẫn ra đúng món và đơn vị, không in lên tem'),
         ('Giá trị loại', 'Không đổi giá trị của loại đã có Mã số trong file (máy chặn): đổi tên loại ở Hàng hoá'),
         ('Mã chữ', 'Cột mã định dạng Chữ để giữ số 0 đầu; đừng đổi sang Số (Excel sẽ đổi mã dài thành 8,93E+12)')]


def book(user, sheets):
    from .xlmap import write_sheet
    wb = Workbook()
    wb.remove(wb.active)
    name, cs, rs = sheets[0]
    write_sheet(wb.create_sheet(name), cs, rs)
    S.extra_sheets(wb, sheets[1:])
    g = wb.create_sheet('Hướng dẫn')
    g['A1'] = S.MARK['dm']
    g['A1'].font = S.BOLD
    g.append([])
    rest = [x for x in cs if x[0] in dict(S.cols('dm')) and x[0] not in ('code', 'name', 'barcode', 'old', 'no')]  # cột riêng của file này đã ghi ở GUIDE
    for r in GUIDE + list(S.guide('dm', rest)) + S.TAIL:
        g.append(list(r))
    g.column_dimensions['A'].width, g.column_dimensions['B'].width = 30, 120
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


VNO = re.compile(r'(.+)-(\d{2,})')


def parse(wb):
    """trang "Mỗi loại một dòng" → dòng dạng mẫu một trang. _vno = Mã số loại (services._build chặn đổi giá trị của loại đã có)."""
    grid, fe = S.grid_of(wb[FL])
    if fe:
        return [], fe
    rs, fe = S.rows_of(grid, cols(True), [HEAD['name']], f'Trang "{FL}": ')
    if fe:
        return [], fe
    for r in rs:
        vno, vcode = S.txt(r.pop('vno', None)).strip().upper(), S.txt(r.pop('vcode', None)).strip()
        r.pop('fname', None)
        r.pop('now', None)
        r.pop('ut', None)
        if S.txt(r.get('v1')):
            m = VNO.fullmatch(vno)
            r['no'] = m.group(1) if m else ''
            if m:
                r['_vno'] = vno
            r['_vbarcode'], r['_vold'] = r.pop('barcode', None), r.pop('old', None)  # MV: mã của loại (services._bars)
        else:
            r['no'] = vno
            if not S.txt(r.get('code')):
                r['code'] = vcode or None
    if len(rs) > S.MAX_ROWS:
        return [], [f'Quá {S.MAX_ROWS:,} dòng: chia nhỏ file'.replace(',', '.')]
    return rs, []
