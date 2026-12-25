"""Nhập / xuất Excel danh mục + tồn đầu kỳ (brd.md IMP-01..12).
Kiểm tra = chạy đúng đường ghi thật (catalog.services.save_product / adjust) trong giao dịch rồi hoàn tác,
nên "kiểm tra đạt" và "nhập" không bao giờ lệch nhau, và mọi luật của Hàng hoá (nhóm lá, trùng mã vạch, đơn vị…) dùng chung một chỗ."""
from core.xl import freeze
import copy
import csv
import difflib
import functools
import io
import os
import re
import shlex
import subprocess
import unicodedata
from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db import connection, transaction
from django.db.models import Count, Sum
from django.utils import timezone
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

from catalog import khung, memo, size
from catalog.codes import code_of, code_sugs, norm_val, val_find, vlab
from catalog.models import Category, CostLog, Product, StockMove, Variant
from catalog.services import adjust, attr_defs, cat_tree, num, prio_live, save_product, setting, stock_map, to_front, unit_f, unit_of
from core.errors import ApiError
from core.models import audit

from . import lists as L
from . import purdoc
from .models import Batch
from .suggest import UNCAT, apply, suggest

MARK = {'dm': 'SPOS mẫu Danh mục hàng v1', 'ton': 'SPOS mẫu Tồn đầu kỳ v1', 'kh': 'SPOS mẫu Khách hàng v1', 'ncc': 'SPOS mẫu Nhà cung cấp v1',
        'tt': 'SPOS mẫu Thuộc tính v1', 'nhom': 'SPOS mẫu Nhóm hàng v1', 'pn': 'SPOS phiếu nhập', 'po': 'SPOS đơn mua NCC'}
SHEET = {'dm': 'Danh mục', 'ton': 'Tồn đầu kỳ', 'kh': 'Khách hàng', 'ncc': 'Nhà cung cấp', 'tt': 'Thuộc tính', 'nhom': 'Nhóm hàng', 'pn': 'Chi tiết', 'po': 'Đơn mua'}
LISTS, DOCS = ('tt', 'nhom'), ('pn', 'po')  # Excel từng danh mục (T-2, T-3): danh mục nhập được · chứng từ chỉ xuất
PEOPLE = ('kh', 'ncc')  # I1: khách / NCC + nợ đầu kỳ (imports/people.py)
DEBT_COL = ('now', 'Nợ hiện tại (chỉ xem)')
MAX_ROWS, MAX_BYTES, BIG = 20000, 10 * 1024 * 1024, 500
IMPORT_LOCK = 0x5350_4F53  # IMP-P1: số khoá PostgreSQL riêng của việc nhập ("SPOS")
NOW_COL = ('now', 'Tồn hiện tại (chỉ xem)')
PRIO_COL = ('ut', 'Ưu tiên bán (chỉ xem)')  # UT-1 C4b: chỉ file của Chủ / Người nhà
FULL_COL = ('_full', 'Hàng · loại (chỉ xem)')


def cols(kind):
    if kind == 'khg':
        return khung.COLS
    if kind in LISTS:
        return L.COLS[kind]
    if kind in DOCS:
        return purdoc.COLS[kind]
    if kind == 'kh':
        return [('name', 'Tên khách'), ('phone', 'SĐT'), ('lb1', 'Nhãn SĐT'), ('nm1', 'Tên người 1'), ('ph2', 'SĐT 2'), ('lb2', 'Nhãn 2'), ('nm2', 'Tên người 2'), ('ph3', 'SĐT 3'), ('lb3', 'Nhãn 3'), ('nm3', 'Tên người 3'), ('grp', 'Nhóm giá'), ('type', 'Loại khách'), ('addr', 'Địa chỉ'), ('limit', 'Hạn mức nợ'),
                ('debt', 'Nợ đầu kỳ'), ('pts', 'Điểm đầu kỳ'), ('note', 'Ghi chú'),
                ('nick', 'Tên gợi nhớ'), ('kind', 'Cá nhân / Tổ chức'), ('mst', 'MST'), ('org', 'Tên đơn vị'), ('orgaddr', 'Địa chỉ đơn vị')]  # KHG-1
    if kind == 'ncc':
        return [('name', 'Tên NCC'), ('phone', 'SĐT'), ('lb1', 'Nhãn SĐT'), ('nm1', 'Tên người 1'), ('ph2', 'SĐT 2'), ('lb2', 'Nhãn 2'), ('nm2', 'Tên người 2'), ('ph3', 'SĐT 3'), ('lb3', 'Nhãn 3'), ('nm3', 'Tên người 3'), ('mst', 'Mã số thuế'), ('addr', 'Địa chỉ'), ('contact', 'Người liên hệ'), ('ck', 'Chiết khấu mặc định'),
                ('debt', 'Nợ phải trả đầu kỳ')]
    if kind == 'ton':
        return [('code', 'Mã SP'), ('vals', 'Giá trị loại'), ('qty', 'Số lượng'), ('unit', 'Đơn vị'), ('cost', 'Vốn đầu kỳ'), ('shelf', 'Kệ')]
    gn = [g if isinstance(g, str) else g.get('n', '') for g in setting('groups')]
    gs = [('g:' + g, 'Giá ' + g) for g in gn if g and g != 'Lẻ']
    gs += ts_cols()  # TS-1: mỗi trường có trong mẫu thông số của nhóm một cột
    return [('code', 'Mã SP'), ('name', 'Tên hàng'), ('cat', 'Nhóm hàng'), ('brand', 'Thương hiệu'), ('line', 'Dòng hàng'), ('spec', 'Quy cách'), ('alias', 'Tên lóng'),
            ('a1', 'Thuộc tính 1'), ('v1', 'Giá trị 1'), ('a2', 'Thuộc tính 2'), ('v2', 'Giá trị 2'), ('a3', 'Thuộc tính 3'), ('v3', 'Giá trị 3'),
            ('barcode', 'Mã vạch'), ('old', 'Mã cũ'), ('u1', 'ĐV gốc'), ('u2', 'ĐV 2'), ('f2', 'Hệ số 2'), ('p2', 'Giá ĐV 2'), ('u3', 'ĐV 3'), ('f3', 'Hệ số 3'), ('p3', 'Giá ĐV 3'),
            ('qd', 'Quy đổi riêng'), ('gr', 'Giá nhóm riêng'), ('nr', 'Nhóm riêng'), ('tr', 'Bậc thang riêng'), ('tp', 'Tên phụ riêng'), ('ts', 'Thông số riêng'), ('kr', 'Kệ riêng'), ('kz', 'Kích thước riêng'), ('kk', 'Cân nặng riêng'),
            ('su', 'ĐV bán'), ('bu', 'ĐV nhập'), ('base', 'Giá lẻ'), ('floor', 'Giá sàn'), *gs, ('cm', 'Cách tính vốn'), ('cost', 'Vốn'), ('stock', 'Tồn đầu'),
            ('min', 'Tồn tối thiểu'), ('shelf', 'Kệ'), ('sz', 'Kích thước'), ('kg', 'Cân nặng tịnh'), ('war', 'Bảo hành'), ('wn', 'Điều kiện BH'), ('no', 'Mã số'),
            ('img', 'Ảnh'), ('imgv', 'Ảnh loại')]


def ts_cols():
    """TS-1: cột 't:khoá' cho mọi thuộc tính dùng chung có trong mẫu thông số của một nhóm nào đó (theo thứ tự khai thuộc tính)."""
    from catalog.models import Category
    used = {x['k'] for c in Category.objects.exclude(cfg={}) for x in (c.cfg or {}).get('ts') or []}
    return [('t:' + d['key'], 'TS ' + d['label']) for d in setting('attrDefs') if d.get('key') in used]


# I2: file chép từ sổ tay chỉ cần Tên hàng; nhóm / đơn vị máy gợi ý, không đoán được → Chưa phân nhóm / cái
REQ = {'khg': ['Mã SP', 'Từ số', 'Đến số', 'Số tiền'], 'dm': ['Tên hàng'], 'ton': ['Mã SP', 'Số lượng', 'Đơn vị', 'Vốn đầu kỳ'], 'kh': ['Tên khách'], 'ncc': ['Tên NCC'], **L.REQ}
# IMP-13: hướng dẫn mỗi cột một dòng, sinh từ cols() để luôn khớp file mẫu (cột không có ghi chú = không bắt buộc)
NOTE = {
    'dm': {'no': 'Máy cấp (H7), không sửa. Khi nhập lại: khớp theo Mã số trước, rồi mới theo Mã SP (đổi Mã SP trong file được). Thêm mới: để trống',
           'code': 'Khoá để cập nhật (khi không có Mã số). Hàng nhiều loại: các dòng dùng chung Mã SP, hoặc để trống Mã SP và Tên hàng ở các dòng loại sau dòng đầu. Trống = máy tự tạo (chỉ khi thêm mới)',
           'name': 'Cột bắt buộc duy nhất. Lấy ở dòng đầu của Mã SP; các dòng loại sau để trống',
           'cat': 'Đường dẫn đầy đủ, tối đa 3 cấp (Điện nước > Ống nhựa > PPR); hàng gắn nhóm cuối. Nhóm chưa có: máy tạo khi nhập (xem ở bước Kiểm tra). '
                  'Trống = máy gợi ý theo hàng tên giống; không đoán được → Chưa phân nhóm',
           'line': 'Không bắt buộc. Gom các hãng cùng loại hàng để so giá (vd Ống nước PVC)',
           'alias': 'Không bắt buộc. Tên gọi trong tiệm, gõ tìm được, không in cho khách',
           'a1': 'Chỉ hàng có loại. Chọn từ ô xổ (thuộc tính dùng chung). Mã loại máy tự tạo',
           'v1': 'Giá trị của Thuộc tính 1 (vd 21); giá trị mới tự thêm',
           'a2': 'Như Thuộc tính 1, khi hàng có từ 2 thuộc tính', 'v2': 'Giá trị của Thuộc tính 2',
           'a3': 'Như Thuộc tính 1, khi hàng có 3 thuộc tính', 'v3': 'Giá trị của Thuộc tính 3',
           'barcode': 'Cột đã định dạng Chữ để giữ số 0 đầu. Theo hàng (dòng đầu của Mã SP). Nhiều mã cách nhau dấu ; · mã của đơn vị khác ghi ĐV=mã '
                      '(VD 8931234567890; thùng=18931234567897). Nhập chỉ thêm mã chưa có, không xoá mã: bỏ mã ở Hàng hoá › hồ sơ hàng',
           'old': 'Mã của phần mềm cũ (chữ hoặc số): quét / gõ tìm vẫn ra hàng, không in lên tem. Ghi như cột Mã vạch',
           'u1': 'Đơn vị nhỏ nhất, tồn tính theo đơn vị này. Trống = máy đoán từ tên ("thùng 24 cuộn" → cuộn + thùng 24), không được thì cái',
           'u2': 'Đơn vị phụ (vd bó). Không bắt buộc', 'f2': 'Số ĐV gốc trong 1 ĐV 2, lớn hơn 0 (2,5 hoặc 2.5 như nhau)',
           'p2': 'Trống = tự tính theo hệ số. Hàng nhiều loại: để trống', 'u3': 'Như ĐV 2', 'f3': 'Như Hệ số 2', 'p3': 'Như Giá ĐV 2',
           'qd': 'Chỉ dòng loại: hệ số riêng của loại, VD hộp=20 · kg=4,8 · hộp=- (loại này không dùng hộp); nhiều đơn vị cách nhau dấu ;. Trống = theo Hệ số 2 / 3. Hàng đặt đơn vị riêng từng loại: ghi mọi đơn vị phụ của loại, VD kg=4,8; cuộn=50 -5% (−5% so với giá lẻ × hệ số); ĐV bán / ĐV nhập ghi ở dòng loại',
           'gr': 'Chỉ dòng loại: giá nhóm riêng của loại, VD Thợ=17000; Đại lý=16500 · Thợ=- (loại này không áp giá Thợ, khách Thợ mua giá lẻ). Trống = theo % ở cột Giá nhóm',
           'nr': 'Chỉ dòng loại: nhóm giá chỉ loại này có, VD Công trình (giá ghi ở cột Giá nhóm riêng: Công trình=232000). Trống = không có',
           'tp': 'Chỉ dòng loại: tên phụ riêng của loại. - = để trống. Trống = theo tên phụ của hàng',
           'ts': 'Chỉ dòng loại: thông số riêng của loại. - = để trống. Trống = theo thông số của hàng',
           'kr': 'Chỉ dòng loại: kệ riêng của loại. - = để trống. Trống = theo kệ của hàng',
           'kz': 'Chỉ dòng loại: kích thước riêng của loại, VD 30x62x17. Trống = theo kích thước của hàng',
           'kg': 'Không bắt buộc, chỉ để chở. Kg cho 1 ĐV gốc, không bì, VD 0,74. ĐV gốc kg / có đơn vị Cân / combo: máy tự tính, để trống. Cân cả bì gõ ở hồ sơ. - = xoá. Trống = giữ như cũ',
           'kk': 'Chỉ dòng loại: cân nặng tịnh riêng (kg / ĐV gốc). - = theo hàng. Trống = giữ như cũ',
           'sz': 'Không bắt buộc, không in. Dãy số cách nhau x, VD 30x62x17 · 38,5x68x18x24 (30*62*17 cũng được). - = xoá. Trống = giữ như cũ',
           'tr': 'Chỉ dòng loại: bậc thang riêng, mỗi bậc Nhóm/ĐV:từ SL:giá hoặc %, VD Thợ/bó:5:330000; Lẻ/cây:20:-5% (từ 20 cây giảm 5% giá Lẻ). - = loại này không có bậc. Trống = theo bậc chung của hàng',
           'su': 'Tên một đơn vị đã khai ở dòng này (ĐV gốc, ĐV 2 hoặc ĐV 3). Trống = ĐV gốc', 'bu': 'Như ĐV bán',
           'base': 'Theo ĐV gốc; 38.000 hay 38000 đều được. Trống = chưa có giá. Hàng nhiều loại: giá lẻ từng dòng loại',
           't:': 'Thông số kỹ thuật (TS-1), mỗi trường một cột. Số gõ 7,2 hoặc 7.2 (không cần đơn vị). Trống = giữ như cũ · - = xoá. Chỉ dòng hàng (thông số riêng của loại sửa ở Hàng hoá)',
           'g:': 'Mỗi nhóm giá một cột. Số = giá (hàng một loại); 5% = giảm 5% so với giá lẻ (hàng nhiều loại chỉ ghi %). Trống = nhóm đó mua giá lẻ',
           'cm': 'BQ (bình quân) hoặc CĐ (cố định). Trống = theo nhóm hàng, nhóm không đặt thì theo mặc định cửa hàng', 'cost': 'Theo ĐV gốc. Chỉ có trong file của Chủ / Người nhà',
           'stock': 'Chỉ cho hàng / loại mới, vào sổ kho bằng phiếu TĐ-…', 'min': 'Không bắt buộc. Dưới mức này hàng vào danh sách Cần mua',
           'war': 'Gõ như ở Hàng hoá: 7 ngày, 6 tháng, Không. Trống = theo nhóm hàng',
           'wn': 'Điều kiện bảo hành riêng của hàng, in dưới tên món (≤ 150 chữ). Trống = giữ nguyên · "-" = theo nhóm hàng',
           'img': 'Mã ảnh của hàng trên máy chủ (máy ghi khi xuất), cách nhau dấu phẩy, ảnh đầu = ảnh chính, tối đa 3. Trống = giữ ảnh đang có · - = bỏ hết ảnh. '
                  'Chỉ nhận mã ảnh còn trên máy chủ (không nhận đường dẫn / link)',
           'imgv': 'Chỉ dòng loại: mã ảnh riêng của loại, như cột Ảnh', 'now': 'Chỉ để xem, máy không đọc cột này',
           'ut': 'Chỉ để xem: cờ ưu tiên bán đang bật (cắm ở Hàng hoá / POS), máy không đọc cột này'},
    'ton': {'code': 'Hàng đã có trong danh mục, chưa có giao dịch (đã có thì dùng Kiểm kho)',
            'vals': 'Hàng có loại: giá trị theo thứ tự thuộc tính, cách nhau dấu gạch ngang (21-1.6). Hàng một loại: để trống',
            'qty': '2,5 hoặc 2.5 đều là hai phẩy năm', 'unit': 'Một đơn vị của hàng; máy đổi về ĐV gốc', 'cost': 'Theo đơn vị ở cột trước'},
    'kh': {'name': 'Tên gọi trong tiệm. Dòng không có SĐT: máy so tên với khách đã có (nghi trùng)',
           'phone': 'Số chính, khoá để cập nhật. Giữ số 0 đầu (cột đã định dạng Chữ). Nhiều số: dùng cột SĐT 2, SĐT 3 (file cũ ghi dấu / thì máy lấy số đầu)',
           **(PHN := {'lb1': 'Nhãn của số chính, tự đặt (Chủ thầu, Kế toán…). Trống = Chính', 'nm1': 'Người giữ số này. Không bắt buộc',
                      'ph2': 'Không bắt buộc (tối đa 3 số). Tìm khách / NCC khớp cả số này', 'lb2': 'Trống = Số 2', 'nm2': 'Không bắt buộc',
                      'ph3': 'Không bắt buộc', 'lb3': 'Trống = Số 3', 'nm3': 'Không bắt buộc'}),
           'grp': 'Lẻ hoặc tên nhóm giá đã có. Trống = Lẻ', 'type': 'Thân thiết (hoặc để trống). Khách thành viên: cột Thành viên', 'addr': 'Địa chỉ giao mặc định',
           'limit': 'Trống = 0 (không cho ghi nợ)', 'debt': 'Khách còn nợ tiệm tới ngày bắt đầu dùng. Chỉ khách chưa có giao dịch; vào sổ công nợ bằng phiếu NĐ-…',
           'pts': 'Số nguyên. Có điểm thì khách thành thành viên', 'note': 'Không in cho khách', 'now': 'Chỉ để xem, máy không đọc cột này',
           'nick': 'Tối đa 40 ký tự. Chỉ tiệm thấy, tìm được, không in / không gửi khách', 'kind': 'Cá nhân hoặc Tổ chức. Trống = Cá nhân',
           'mst': 'Khách tổ chức, không bắt buộc; có thì in trên bill', 'org': 'Khách tổ chức: tên đơn vị in trên bill / báo giá / phiếu giao', 'orgaddr': 'Khách tổ chức: địa chỉ in trên bill'},
    'ncc': {'name': 'Tên gọi trong tiệm', 'phone': 'Số chính, khoá để cập nhật. Giữ số 0 đầu', **PHN, 'ck': 'Tự áp khi lập phiếu nhập từ NCC này (PUR-23)',
            'debt': 'Tiệm còn nợ NCC tới ngày bắt đầu dùng. Chỉ NCC chưa có phiếu nhập; phiếu NĐ-…', 'now': 'Chỉ để xem, máy không đọc cột này'},
    **L.NOTE,
}
KH_TAIL = [('Trang "Khung & giá"', 'Hàng có thuộc tính kiểu Số: mỗi dòng một dải (Mã SP, Nhánh, Từ số, Đến số, Cách tính Giá sợi / Theo số, Số tiền, Vốn, Làm tròn lên). '
            'Có trang này thì khung trong file thay khung đang có của hàng đó'),
           ('Khung & giá: cột Vốn', 'Vốn theo dải, cùng cách tính với Số tiền. Ô trống = dải không có vốn. File cũ không có cột Vốn: giữ vốn đang có của dải cùng nhánh, cùng Từ số / Đến số. '
            'Chỉ Chủ / Người nhà')]
TAIL = [('Ô trống', 'Mỗi dòng trên là một cột riêng trong file. Cột không bắt buộc thì để trống ô'),
        ('Chế độ Thêm + cập nhật', 'Ô trống = giữ nguyên giá trị cũ. Không xoá hàng bằng file'),
        ('Dòng bắt đầu bằng #', 'Bỏ qua (dòng ví dụ). Không dùng ô gộp, công thức (trừ cột chỉ xem của mẫu)')]


def guide(kind, cs):
    note = {**NOTE[kind], '_full': 'Chỉ xem: tự ghép Tên hàng + giá trị loại (công thức, cả dòng gõ thêm). Nhập lại file thì cột này được bỏ qua'}
    return [(h + (' *' if h in REQ[kind] else ''), note.get(k[:2] if k[:2] in ('g:', 't:') else k, 'Không bắt buộc')) for k, h in cs if k != '_why'] + (KH_TAIL if kind == 'dm' else []) + TAIL



class RowErr(Exception):
    def __init__(self, col, m):
        self.col, self.m = col, m


def _n(s):
    return _n1(str(s or ''))


@functools.lru_cache(maxsize=100_000)  # IMP-P1: gợi ý / nghi trùng gọi lại cùng tên hàng triệu lần khi nhập 18.000 dòng
def _n1(s):
    s = unicodedata.normalize('NFD', s).replace('đ', 'd').replace('Đ', 'd')
    return re.sub(r'[^a-z0-9]+', ' ', ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower()).strip()


def _hd(s):
    return re.sub(r'\s+', ' ', str(s or '').replace('*', '')).strip().lower()


def txt(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v).strip()


def money(v, col):
    """Số tiền: 38.000 · 38,000 · 38000 như nhau (IMP-04/12)."""
    if v in (None, ''):
        return None
    if isinstance(v, (int, float)):
        d = Decimal(str(v))
    else:
        s = re.sub(r'[\sđ]', '', str(v)).strip()
        if not re.fullmatch(r'-?(\d{1,3}([.,]\d{3})+|\d+)', s):
            raise RowErr(col, f'"{v}" không phải số tiền')
        d = Decimal(s.replace('.', '').replace(',', ''))
    if d < 0:
        raise RowErr(col, 'Không được âm')
    return d


def qty(v, col, pos=False):
    """Số lượng / hệ số: dấu phẩy hoặc chấm là thập phân."""
    if v in (None, ''):
        return None
    try:
        d = Decimal(str(v).strip().replace(',', '.'))
    except InvalidOperation:
        raise RowErr(col, f'"{v}" không phải số') from None
    if d < 0 or (pos and d <= 0):
        raise RowErr(col, 'Phải lớn hơn 0' if pos else 'Không được âm')
    return d


def nat(s):
    return [int(x) if x.isdigit() else x for x in re.split(r'(\d+)', str(s))]


# ---------------- đọc file ----------------
def grid_of(ws):
    """→ (lưới [(số dòng, giá trị)], lỗi): ô gộp / công thức (trừ cột chỉ xem của mẫu) là lỗi cả file"""
    from .xlmap import VIEW_H
    ferr = []
    if ws.merged_cells.ranges:
        ferr.append(f'Sheet "{ws.title}" có ô gộp ở {", ".join(str(r) for r in list(ws.merged_cells.ranges)[:3])}: bỏ gộp ô rồi tải lại')
    vc = {i for i, c in enumerate(next(ws.iter_rows(max_row=1), ())) if txt(c.value) in VIEW_H}  # cột chỉ xem (công thức của mẫu): bỏ qua
    fs = [c.coordinate for row in ws.iter_rows() for i, c in enumerate(row) if c.data_type == 'f' and i not in vc][:3]
    if fs:
        ferr.append(f'Ô {", ".join(fs)} là công thức: dán dạng giá trị (Ctrl+Shift+V)')
    return [(i + 1, [None if j in vc else v for j, v in enumerate(r)]) for i, r in enumerate(ws.iter_rows(values_only=True))], ferr


def rows_of(grid, cs, req, at=''):
    """lưới → dòng {'r', khoá: giá trị} theo tiêu đề dòng 1. Dòng trống / bắt đầu bằng # bỏ qua."""
    if not grid:
        return [], [at + 'File trống']
    head = {_hd(h): i for i, h in enumerate(grid[0][1]) if txt(h)}
    miss = [h for h in req if _hd(h) not in head]
    if miss:
        return [], [at + 'Thiếu cột: ' + ', '.join(miss) + ' (dòng 1 là tiêu đề cột theo mẫu)']
    idx = {}
    for k, h in cs:
        if _hd(h) in head and k not in idx:
            idx[k] = head[_hd(h)]
    rows = []
    for r, vals in grid[1:]:
        cells = [v for v in vals if txt(v)]
        if not cells or txt(cells[0]).startswith('#'):
            continue
        rows.append({'r': r, **{k: (vals[i] if i < len(vals) else None) for k, i in idx.items()}})
    return rows, []


def parse(raw: bytes, fname: str, kind: str, sheet: str | None = None, mp: dict | None = None):
    """→ (rows, ferr). rows: [{'r': số dòng Excel, khoá cột: giá trị}]; ferr: lỗi cả file (IMP-05).
    NX-2: mp = cách ghép cột (file khác mẫu) · file Danh mục chia trang Cơ bản / Loại / Bổ sung → ghép về dòng dạng mẫu một trang."""
    from . import xlmap
    if len(raw) > MAX_BYTES:
        return [], ['File lớn hơn 10 MB']
    if mp:
        return ([], []) if sheet else xlmap.parse_mapped(raw, fname, mp)
    if fname.lower().endswith('.csv'):
        if sheet:
            return [], []
        try:
            text = raw.decode('utf-8-sig')
        except UnicodeDecodeError:
            return [], ['CSV phải lưu dạng UTF-8 (Excel: Lưu thành › CSV UTF-8)']
        dia = csv.Sniffer().sniff(text[:2000], delimiters=',;\t') if text.strip() else csv.excel
        grid = [(i + 1, r) for i, r in enumerate(csv.reader(io.StringIO(text), dia))]
    else:
        try:
            wb = load_workbook(io.BytesIO(raw), data_only=False)
        except Exception:  # noqa: BLE001 — file hỏng / không phải xlsx
            return [], ['Không đọc được file: cần .xlsx (Excel 2007 trở lên) hoặc .csv']
        if sheet:  # trang tính phụ (Thuộc tính · Khung & giá trong file Danh mục hàng): không có thì bỏ qua
            if sheet not in wb.sheetnames:
                return [], []
            kind = 'tt' if sheet == SHEET['tt'] else 'khg'
        elif 'Hướng dẫn' in wb.sheetnames and wb['Hướng dẫn']['A1'].value != MARK[kind]:
            v = wb['Hướng dẫn']['A1'].value
            return [], [f'File là "{v}", cần "{MARK[kind]}": tải mẫu mới rồi chép dữ liệu sang' if v else 'Sai mẫu: tải mẫu mới']
        from . import flat
        if kind == 'dm' and not sheet and flat.FL in wb.sheetnames:  # NX-3: file "mỗi loại một dòng"
            return flat.parse(wb)
        if kind == 'dm' and not sheet and xlmap.CB in wb.sheetnames:
            rows, ferr = xlmap.parse_split(wb)
            if len(rows) > MAX_ROWS:
                return [], [f'Quá {MAX_ROWS:,} dòng: chia nhỏ file'.replace(',', '.')]
            return rows, ferr
        names = [n for n in wb.sheetnames if n not in ('Hướng dẫn', 'Danh sách')]
        ws = wb[sheet] if sheet else wb[SHEET[kind]] if SHEET[kind] in wb.sheetnames else wb[names[0]] if names else None
        if ws is None:
            return [], [f'Không có sheet "{SHEET[kind]}"']
        grid, ferr = grid_of(ws)
        if ferr:
            return [], ferr
    rows, ferr = rows_of(grid, cols(kind), REQ[kind])
    if len(rows) > MAX_ROWS:
        return [], [f'Quá {MAX_ROWS:,} dòng: chia nhỏ file'.replace(',', '.')]
    return rows, ferr


# ---------------- dựng hàng từ dòng ----------------
def _paths():
    out = {}

    def walk(ns, pre):
        for n in ns:
            p = pre + [n['name']]
            out[_n(' > '.join(p))] = out[_n(n['id'])] = n['id']
            walk(n.get('children') or [], p)
    walk(cat_tree(), [])
    return out


class Cats:
    """IMP-14: nhóm theo đường dẫn trong file; chưa có thì tạo (tối đa 3 cấp), trừ nhóm người dùng bỏ ở khung Nhóm mới.
    ren = {đường dẫn gốc: tên mới} cho nhóm mới. Chạy trong giao dịch của lần kiểm tra / ghi (kiểm tra thì hoàn tác cả nhóm vừa tạo).
    HH-9C5: into = {đường dẫn mới: id nhóm có sẵn} = "Đưa vào nhóm có sẵn" (không tạo); tên nhóm mới trùng nhóm có sẵn cùng cấp (không phân biệt hoa thường) → chặn."""
    def __init__(self, ren=None, drop=None, into=None):
        self.paths, self.ren, self.drop, self.new = _paths(), ren or {}, list(drop or []), {}
        self.into = {k: v for k, v in (into or {}).items() if isinstance(v, str) and Category.objects.filter(pk=v).exists()}

    def _id(self, name):
        b = (_n(name).replace(' ', '-') or 'nhom')[:34]
        cid, i = b, 1
        while Category.objects.filter(pk=cid).exists():
            i += 1
            cid = f'{b}-{i}'
        return cid

    def get(self, text):
        parts = [p.strip() for p in re.split(r'\s*[>›/]\s*', str(text)) if p.strip()]
        key = ' > '.join(parts)
        if len(parts) > 3 and not self.paths.get(_n(key)):
            raise RowErr('cat', f'Nhóm "{key}" quá 3 cấp: tối đa 3 cấp (vd Điện nước > Ống nhựa > PPR)')
        parent = None
        for i in range(len(parts)):
            sub = ' > '.join(parts[:i + 1])
            cid = self.paths.get(_n(sub)) or self.into.get(sub)
            if not cid:
                d = next((d for d in self.drop if sub == d or sub.startswith(d + ' > ')), None)
                if d:
                    raise RowErr('cat', f'Nhóm mới "{d}" đã bỏ ở khung Nhóm mới: sửa nhóm trong file hoặc lấy lại nhóm')
                if parent and Product.objects.filter(cat_id=parent).exists():
                    raise RowErr('cat', f'Nhóm "{" > ".join(parts[:i])}" đang có hàng: không tạo nhóm con được (hàng chỉ gắn nhóm cuối)')
                name = str(self.ren.get(sub) or parts[i]).strip()[:80]
                if any(_n(c.name) == _n(name) for c in Category.objects.filter(parent_id=parent)):
                    raise RowErr('cat', f'Nhóm "{name}" đã có ở cùng cấp: chọn "Đưa vào nhóm có sẵn" hoặc đổi tên')
                cid = 'chua-phan-nhom' if sub == UNCAT and not Category.objects.filter(pk='chua-phan-nhom').exists() else self._id(name)
                Category.objects.create(id=cid, name=name, parent_id=parent, ord=Category.objects.filter(parent_id=parent).count())
                self.paths[_n(sub)] = cid
                self.new[sub] = {'id': cid, 'n': 0}
            parent = cid
        if key in self.new:
            self.new[key]['n'] += 1
        return parent


def _attr_defs():
    ds = attr_defs()
    return {(_n(a.get('label')) or _n(a.get('key'))): a for a in ds} | {_n(a.get('key')): a for a in ds}


def _units(first, old_units, single):
    u1 = txt(first.get('u1'))
    if not u1:
        return old_units
    keep = {u['n']: u for u in old_units or []}

    def rest(n):  # giữ phần mẫu Excel không có: giá nhóm, % giảm, ô "—" (no)
        return {k: v for k, v in keep.get(n, {}).items() if k not in ('n', 'f', 'fixed')}
    us = [rest(u1) | {'n': u1, 'f': 1}]
    for i in ('2', '3'):
        n = txt(first.get('u' + i))
        if not n:
            continue
        f = qty(first.get('f' + i), 'f' + i, pos=True)
        if f is None and not single:
            f = Decimal(0)  # Lát V: hàng nhiều loại để trống = mỗi loại tự đặt (cột Quy đổi riêng)
        if f is None:
            raise RowErr('f' + i, f'Thiếu hệ số của {n}')
        u = rest(n) | {'n': n, 'f': num(f)}
        p = money(first.get('p' + i), 'p' + i)
        if p is not None:
            if not single:
                raise RowErr('p' + i, 'Hàng nhiều loại: để trống giá ĐV phụ (tính theo giá từng loại × hệ số)')
            u['fixed'] = num(p)
            if 'Lẻ' in u.get('no', []):  # file có giá lẻ đơn vị phụ → bỏ ô "—" Lẻ của đơn vị đó
                u['no'] = [g for g in u['no'] if g != 'Lẻ']
                if not u['no']:
                    del u['no']
        us.append(u)
    names = {u['n'] for u in us}
    return us + [u for u in old_units or [] if u['n'] not in names and old_units.index(u) >= 3]  # đơn vị thứ 4+ không có trong mẫu: giữ


_codes = lambda o: '; '.join(b['c'] for b in o.get('bars') or [] if b.get('src') != 'auto')  # noqa: E731
DIFF = [('name', 'Tên'), ('cat', 'Nhóm'), ('base', 'Giá lẻ'), ('floor', 'Giá sàn'), ('costFix', 'Vốn'), ('barcode', 'Mã vạch'), ('units', 'Đơn vị'), ('gp', 'Giá nhóm'),
        ('brand', 'Thương hiệu'), ('line', 'Dòng hàng'), ('spec', 'Quy cách'), ('alias', 'Tên lóng'), ('warranty', 'Bảo hành'), ('warNote', 'Điều kiện BH'), ('shelf', 'Kệ'), ('sz', 'Kích thước'), ('min', 'Tồn tối thiểu'),
        ('costMode', 'Cách tính vốn'), ('saleUnit', 'ĐV bán'), ('buyUnit', 'ĐV nhập'), ('variants', 'Loại / giá loại'), ('ts', 'Thông số')]


def _pairs(s, k):
    """'hộp=20; kg=4,8' → [('hộp', '20'), ('kg', '4,8')]"""
    out = []
    for part in re.split(r'[;\n]+', txt(s)):
        if not part.strip():
            continue
        if '=' not in part and ':' not in part:
            raise RowErr(k, f'"{part.strip()}": ghi dạng tên=giá trị, cách nhau dấu ;')
        a, b = re.split(r'[=:]', part, maxsplit=1)
        out.append((a.strip(), b.strip()))
    return out


def _tiers_txt(s):
    """Hồ sơ v3 · cột Bậc thang riêng: 'Thợ/bó:5:330000; Lẻ/cây:20:-5%' = {nhóm: {ĐV: [{min, v, t}]}}.
    Kiểu cũ '10:-5%' (từ 10 ĐV gốc giảm 5% mọi nhóm) · '20:29000' (giá lẻ) vẫn đọc được (catalog.services.tiers_old đổi khi lưu)."""
    new, old = {}, []
    for part in re.split(r'[;\n]+', s):
        if not part.strip():
            continue
        bits = [b.strip() for b in part.split(':')]
        if len(bits) == 3 and '/' in bits[0]:
            g, u = (x.strip() for x in bits[0].split('/', 1))
            m, v = num(qty(bits[1], 'tr', pos=True)), bits[2]
            st = {'min': m, 'v': num(qty(v[:-1].strip().lstrip('-−'), 'tr')), 't': '%'} if v.endswith('%') else {'min': m, 'v': num(money(v, 'tr')), 't': 'đ'}
            new.setdefault(g, {}).setdefault(u, []).append(st)
        elif len(bits) == 2:
            m, v = num(qty(bits[0], 'tr', pos=True)), bits[1]
            old.append({'min': m, 'pct': num(qty(v[:-1].strip().lstrip('-−'), 'tr'))} if v.endswith('%') else {'min': m, 'price': {'Lẻ': num(money(v, 'tr'))}})
        else:
            raise RowErr('tr', f'"{part.strip()}": ghi dạng Nhóm/ĐV:từ SL:giá hoặc %, VD Thợ/bó:5:330000; Lẻ/cây:20:-5%')
    if new and old:
        raise RowErr('tr', 'Bậc thang riêng: không trộn kiểu cũ (10:-5%) với kiểu mới (Thợ/bó:5:330000)')
    return new or sorted(old, key=lambda t: t['min'])


def tiers_cell(ts):
    """{nhóm: {ĐV: [bậc]}} → 'Thợ/bó:5:330000; Lẻ/cây:20:-5%'; {} = '-' (không bậc)."""
    if ts is None:
        return None
    n2 = lambda x: str(x).replace('.', ',')  # noqa: E731
    out = [f'{g}/{u}:{n2(x["min"])}:' + (f'-{n2(x["v"])}%' if x['t'] == '%' else n2(x['v'])) for g, by in ts.items() for u, xs in by.items() for x in xs]
    return '; '.join(out) or '-'


def _ov_row(r, names, groups, old, own=False):
    """Phần riêng của một dòng loại từ các cột Quy đổi / Giá nhóm / Nhóm / Bậc thang / Tên phụ / Thông số / Kệ riêng (trống = theo chung).
    Phần riêng không có cột trong file (cờ ảnh, cách tính vốn, giá ĐV × nhóm) giữ nguyên như đang có."""
    o = {k: v for k, v in (old or {}).items() if k in ('img', 'cm', 'ugp', 'po', 'kg')}  # po: giá sửa tay so với Khung & giá (Hồ sơ v4 · T-3); kg: CN-1 cân nặng riêng
    if own:  # D-1: đơn vị riêng của loại "kg=4,8; cuộn=50 -5%" · D-2: ĐV bán / ĐV nhập của dòng loại
        us = []
        for n, v in _pairs(r.get('qd'), 'qd'):
            m = re.match(r'^\s*([\d.,]*)\s*(?:-\s*([\d.,]+)\s*%)?\s*$', v)
            if not m or n == names[0] or any(x['n'] == n for x in us):
                raise RowErr('qd', f'Quy đổi riêng: "{n}={v}" ghi dạng tên=hệ số (VD cuộn=50 -5%), tên không trùng đơn vị chính / đơn vị khác')
            x = {'n': n, 'f': num(qty(m.group(1), 'qd', pos=True)) if m.group(1) else 0}
            if m.group(2):
                x['disc'] = num(qty(m.group(2), 'qd'))
            if kb := next((y.get('kgb') for y in (old or {}).get('us') or [] if y.get('n') == n), None):  # CN-1 cân cả bì: mẫu không có cột → giữ
                x['kgb'] = kb
            us.append(x)
        o['us'] = us
        for c in ('su', 'bu'):
            if (x := txt(r.get(c))) and x != names[0]:
                if x not in [y['n'] for y in us]:
                    raise RowErr(c, f'{"ĐV bán" if c == "su" else "ĐV nhập"} "{x}" không có ở loại này (ghi đơn vị ở cột Quy đổi riêng)')
                o[c] = x
    u = {}
    for n, v in ([] if own else _pairs(r.get('qd'), 'qd')):
        if n not in names[1:]:
            raise RowErr('qd', f'Quy đổi riêng: "{n}" không phải ĐV 2 / ĐV 3 của hàng ({", ".join(names[1:]) or "chưa có"})')
        u[n] = 0 if v in ('-', '—') else num(qty(v, 'qd', pos=True))
    if u:
        o['u'] = u
    gx = [g.strip() for g in re.split(r'[;,]+', txt(r.get('nr'))) if g.strip()]
    if any(g not in groups for g in gx):
        raise RowErr('nr', f'Nhóm riêng: nhóm "{next(g for g in gx if g not in groups)}" không có (có: {", ".join(sorted(groups))})')
    if gx:
        o['gx'] = gx
    gp = {}
    for g, v in _pairs(r.get('gr'), 'gr'):
        if g not in groups:
            raise RowErr('gr', f'Giá nhóm riêng: nhóm "{g}" không có (có: {", ".join(sorted(groups))})')
        gp[g] = 0 if v in ('-', '—') else num(money(v, 'gr'))  # - = loại này không áp nhóm
    if gp:
        o['gp'] = gp
    for c, f in (('tp', 'alias'), ('ts', 'spec'), ('kr', 'shelf')):
        if (x := txt(r.get(c)).strip()):
            o[f] = '' if x in ('-', '—') else x
    if (x := txt(r.get('kz')).strip()) and x not in ('-', '—'):  # Kích thước riêng của loại; trống / - = theo hàng
        o['sz'] = _sz(x, 'kz')
    if (x := txt(r.get('kk')).strip()):  # CN-1 cân nặng tịnh riêng của loại; - = theo hàng
        o.pop('kg', None)
        if x not in ('-', '—'):
            o['kg'] = _kg(x, 'kk')
    tr = txt(r.get('tr')).strip()
    if tr in ('-', '—'):
        o['tiers'] = {}  # Hồ sơ v3: loại này không có bậc thang
    elif tr:
        o['tiers'] = _tiers_txt(tr)
    return o


def _kg(x, col):
    v = qty(x, col, pos=True)
    if v is None or v > 100000:
        raise RowErr(col, 'Cân nặng: số kg cho 1 đơn vị gốc, VD 0,74 (không quá 100.000)')
    return num(v)


def _sz(x, col):
    try:
        return size.parse(x, col)
    except ApiError as e:
        raise RowErr(col, e.message) from None


def _strip(v):  # so sánh loại: bỏ tồn (tồn không sửa qua đây) và mục rỗng (vốn / tối thiểu chưa có = {})
    return {k: x for k, x in v.items() if k not in ('stock', 'no') and x != {}} if isinstance(v, dict) and 'attrs' in v else v  # H7 số loại do máy cấp


def _build(rows, old, cats, adefs, sm, mgr):
    """Một nhóm dòng cùng Mã SP → (dict hàng dạng frontend, dòng tồn đầu [(row, vid, qty, cost)])."""
    f = rows[0]
    for r in rows:
        if r.get('_err'):  # gợi ý đã đồng ý nhưng sửa sai dạng (I2)
            raise RowErr(*r['_err'])
    d = to_front(old, True, sm) if old else {'code': '', 'name': '', 'cat': '', 'units': [], 'gp': {}, 'st': 'ban'}
    if old:
        d.pop('stock', None)
    for k, fld in (('name', 'name'), ('brand', 'brand'), ('line', 'line'), ('spec', 'spec'), ('alias', 'alias'), ('shelf', 'shelf')):
        if txt(f.get(k)):
            d[fld] = txt(f.get(k))
    if not d.get('name'):
        code = txt(f.get('code'))
        raise RowErr('name', f'Không dòng nào của Mã SP {code} ghi Tên hàng (dòng hàng cha)' if code else 'Thiếu tên hàng')
    if txt(f.get('cat')):
        d['cat'] = cats.get(txt(f['cat']))
    elif not d.get('cat'):
        d['cat'] = cats.get(UNCAT)  # I2: không đoán được nhóm → Chưa phân nhóm (cờ cần kiểm)
    if (x := txt(f.get('sz')).strip()):  # - = xoá kích thước
        d['sz'] = None if x in ('-', '—') else _sz(x, 'sz')
    if txt(f.get('war')):
        d['warranty'], d['warrantyOwn'] = txt(f['war']), True
    if (wn := txt(f.get('wn')).strip()):  # DV-4: trống = giữ như cũ (save_product chỉ đổi khi có warNote)
        d['warNote'], d['warNoteOwn'] = ('', False) if wn in ('-', '—') else (wn[:150], True)
    if txt(f.get('cm')):
        cm = _n(f['cm'])
        if cm not in ('bq', 'cd', 'theo nhom'):
            raise RowErr('cm', 'Cách tính vốn: BQ, CĐ hoặc để trống (theo nhóm)')
        d['costMode'] = '' if cm == 'theo nhom' else cm
    if (m := qty(f.get('min'), 'min')) is not None:
        d['min'] = num(m)
    # loại (thuộc tính)
    labels = [txt(f.get('a' + i)) for i in '123' if txt(f.get('a' + i))]
    has_vals = any(txt(r.get('v1')) for r in rows)
    attrs = (d.get('variants') or {}).get('attrs')
    if labels:
        new_attrs = []
        for lb in labels:
            a = adefs.get(_n(lb))
            if not a:
                raise RowErr('a1', f'Thuộc tính "{lb}" chưa có (khai ở Hàng hoá › Thuộc tính dùng chung)')
            ex = next((x for x in attrs or [] if x.get('key') == a['key']), None)
            new_attrs.append({'key': a['key'], 'label': a['label'], **({'pre': a['pre']} if a.get('pre') else {}), **({'codes': a['codes']} if a.get('codes') else {}),
                              **{k: a[k] for k in ('suf', 'sp', 'kind') if a.get(k)}, **({'kh': ex['kh']} if ex and ex.get('kh') else {}),  # Hồ sơ v4: giữ hậu tố, kiểu Số, Khung & giá
                              'values': list(ex['values']) if ex else []})
        if attrs and [a['key'] for a in attrs] != [a['key'] for a in new_attrs]:
            raise RowErr('a1', 'Thuộc tính khác hàng đang có: sửa ở Hàng hoá')
        attrs = new_attrs
    elif has_vals and not attrs:
        raise RowErr('a1', 'Có Giá trị loại nhưng thiếu Thuộc tính 1')
    single = not attrs
    d['units'] = _units(f, d.get('units'), single) or ([] if old else [{'n': 'cái', 'f': 1}])
    if not d['units']:
        raise RowErr('u1', 'Thiếu ĐV gốc')
    if (x := txt(f.get('kg')).strip()):  # CN-1 cân nặng tịnh / ĐV gốc; - = xoá, trống = giữ
        d['units'] = [{k: v for k, v in d['units'][0].items() if k != 'kg'} | ({} if x in ('-', '—') else {'kg': _kg(x, 'kg')}), *d['units'][1:]]  # danh sách mới: không đụng bản cũ để so khác
    names = [u['n'] for u in d['units']]
    own = bool(attrs) and (d.get('ch') or {}).get('u') is False  # Hồ sơ v3 U-1: đơn vị riêng từng loại → ĐV bán / ĐV nhập ghi ở từng dòng loại (D-2)
    for k, fld in (('su', 'saleUnit'), ('bu', 'buyUnit')):
        if txt(f.get(k)) and not own:
            if txt(f[k]) not in names:
                raise RowErr(k, f'{"ĐV bán" if k == "su" else "ĐV nhập"} "{txt(f[k])}" không có trong ĐV gốc / ĐV 2 / ĐV 3 của dòng này ({", ".join(names)})')
            d[fld] = txt(f[k])
    d['saleUnit'] = d.get('saleUnit') if d.get('saleUnit') in names else names[0]
    d['buyUnit'] = d.get('buyUnit') if d.get('buyUnit') in names else names[0]
    gp = dict(d.get('gp') or {})
    for k, v in f.items():
        if k.startswith('g:') and txt(v):
            s = txt(v)
            if s.endswith('%'):
                gp[k[2:]] = {'pct': num(qty(s[:-1], k))}
            elif not single:
                raise RowErr(k, 'Hàng nhiều loại: ghi % giảm so với giá lẻ (vd 5%)')
            else:
                gp[k[2:]] = {'p': num(money(v, k))}
    d['gp'] = gp
    ts, kinds = dict(d.get('ts') or {}), {a['key']: a.get('kind') for a in setting('attrDefs')}  # TS-1
    for k, v in f.items():
        if k.startswith('t:') and txt(v):
            x = txt(v).strip()
            if x in ('-', '—'):
                ts.pop(k[2:], None)
            elif kinds.get(k[2:]) == 'so':
                ts[k[2:]] = num(qty(re.sub(r'[^\d.,-]', '', x) or x, k))
            else:
                ts[k[2:]] = x[:80]
    if ts or d.get('ts'):
        d['ts'] = ts
    if (fl := money(f.get('floor'), 'floor')) is not None:
        d['floor'] = num(fl)
    opening = []
    if single:
        if len(rows) > 1:
            raise RowErr('code', f'Mã SP trùng dòng {rows[0]["r"]} (hàng một loại chỉ một dòng)')
        if (b := money(f.get('base'), 'base')) is not None:
            d['base'] = num(b)
        if (c := money(f.get('cost'), 'cost')) is not None and mgr:
            d['costFix'] = num(c)
        if (s := qty(f.get('stock'), 'stock')) is not None and s:
            if old and StockMove.objects.filter(product=old).exists():
                raise RowErr('stock', 'Tồn đầu chỉ cho hàng mới: hàng này đã có sổ kho (dùng Kiểm kho)')
            opening.append((f, '', s, money(f.get('cost'), 'cost')))
        d.pop('variants', None)
    else:
        v = d.get('variants') or {'attrs': attrs, 'price': {}, 'stock': {}}
        # tối thiểu từng loại (VAR-09) không có trong file Excel: giữ nguyên mức đang có, không xoá khi nhập lại
        old_ov = dict(v.get('ov') or {})
        v = {'attrs': attrs, 'price': dict(v.get('price') or {}), 'stock': dict(v.get('stock') or {}), 'cost': dict(v.get('cost') or {}), **({'min': dict(v['min'])} if v.get('min') else {})}
        ovs, gnames = {}, {g if isinstance(g, str) else g.get('n', '') for g in setting('groups')} - {''}
        seen = {}
        for r in rows:
            # Lát 0 · 0-5: 370w → 370W, 1.60 → 1.6 (giá trị hàng đang có viết khác vẫn khớp nguyên văn)
            # TT-1: ô giá trị ghi tên hiển thị / tên khác (vd "Phi 21 (DN15)", "DN15") → đúng giá trị của thuộc tính dùng chung
            vals = [x if x in a['values'] else (val_find(adefs.get(_n(a['key'])) or a, x) or norm_val(x))
                    for a, x in zip(attrs, (txt(r.get('v' + i)) for i in '123'), strict=False)]
            if not all(vals):
                raise RowErr('v1', f'Thiếu giá trị cho {", ".join(a["label"] for a, x in zip(attrs, vals, strict=False) if not x)}')
            if any('-' in x for x in vals):
                raise RowErr('v1', 'Giá trị loại không chứa dấu "-"')
            key = '-'.join(vals)
            if key in seen:
                raise RowErr('v1', f'Loại {" · ".join(vals)} lặp lại (dòng {seen[key]})')
            seen[key] = r['r']
            if (vno := r.get('_vno')) and old:  # NX-3: dòng có Mã số loại → đúng loại đó; đổi giá trị của loại đã có thì chặn (không tạo loại mới nhầm)
                was = next((x for x in old.vars.all() if not x.gone and x.no and f'{old.no}-{x.no:02d}' == vno), None)
                if was and was.key != key:
                    raise RowErr('v1', f'Mã số {vno} là loại {was.key.replace("-", " · ")}, file ghi {" · ".join(vals)}: đổi giá trị loại ở Hàng hoá, không sửa trong file')
            r['_key'] = key  # RST · C5: cột Ảnh loại gắn đúng loại
            for a, x in zip(attrs, vals, strict=False):
                if x not in a['values']:
                    pool = {**a, 'values': list(dict.fromkeys([*a['values'], *(adefs.get(_n(a['key'])) or {}).get('values', [])]))}
                    if hit := [y for y in pool['values'] if y != x and code_of(pool, y) == code_of(pool, x)]:
                        raise RowErr('v1', f'{a["label"]} {x} trùng mã trong SKU ({code_of(pool, x)}) với {hit[0]}: đặt mã khác ở Hàng hoá › Thuộc tính dùng chung')
                    a['values'] = sorted([*a['values'], x], key=nat)
            if (b := money(r.get('base'), 'base')) is not None:
                v['price'][key] = num(b)
            v['price'].setdefault(key, 0)
            v['stock'].setdefault(key, 0)
            if (c := money(r.get('cost'), 'cost')) is not None and mgr:
                v['cost'][key] = num(c)
            if o := _ov_row(r, names, gnames, old_ov.get(key), own):
                ovs[key] = o
            if own:
                kb = (o or {}).get('bu') or names[0]
                if kb != names[0] and not next((y['f'] for y in (o or {}).get('us') or [] if y['n'] == kb), 0):
                    raise RowErr('qd', f'Loại {" · ".join(vals)}: chưa có hệ số đơn vị mua "{kb}" (ghi ở cột Quy đổi riêng, VD {kb}=4,8)')
            else:
                bu = next(u for u in d['units'] if u['n'] == d['buyUnit'])
                if bu is not d['units'][0] and not ((o or {}).get('u') or {}).get(bu['n'], bu['f']):
                    raise RowErr('qd', f'Loại {" · ".join(vals)}: chưa có hệ số đơn vị mua "{bu["n"]}" (ghi ở cột Quy đổi riêng, VD {bu["n"]}=4,8)')
            if (s := qty(r.get('stock'), 'stock')) is not None and s:
                if old and StockMove.objects.filter(product=old, variant__key=key).exists():
                    raise RowErr('stock', 'Tồn đầu chỉ cho loại mới: loại này đã có sổ kho (dùng Kiểm kho)')
                opening.append((r, key, s, money(r.get('cost'), 'cost')))
        if not v['cost']:
            v.pop('cost')
        ovs.update({k: x for k, x in old_ov.items() if k not in seen})  # loại không có trong file: giữ phần riêng
        if ovs:
            v['ov'] = ovs
        d['variants'] = v
        d['base'] = 0
    _bars(d, f, rows, names)
    return d, opening


def _bar_cell(v, col):
    """MV: ô Mã vạch / Mã cũ → [(ĐV hoặc '', mã)]. Nhiều mã cách nhau ;, mã của đơn vị khác ghi ĐV=mã"""
    if isinstance(v, float) or re.search(r'e\+', txt(v), re.I):
        raise RowErr(col, f'Mã bị Excel đổi thành {txt(v)}: định dạng cột là Chữ rồi gõ lại')
    out = []
    for x in txt(v).split(';'):
        u, _, c = x.strip().rpartition('=')
        u, c = u.strip(), c.strip()
        if not x.strip():
            continue
        if not c or len(c) > 40 or re.search(r'\s', c):
            raise RowErr(col, f'Mã "{x.strip()}" sai dạng: không khoảng trắng, tối đa 40 ký tự; mã của đơn vị khác ghi ĐV=mã')
        out.append((u, c))
    return out


def _bars(d, f, rows, names):
    """MV: thêm mã vạch / mã cũ trong file vào danh sách mã của hàng (dòng hàng: mã của hàng · dòng loại file NX-3: mã của loại).
    Chỉ thêm mã chưa có, không xoá mã (ô trống = giữ). Mã trùng hàng khác: catalog/bars.save chặn → dòng lỗi."""
    have, add, ov = {b['c'] for b in d.get('bars') or []}, {}, (d.get('variants') or {}).get('ov') or {}
    for k, r, pre in [('', f, ''), *((r['_key'], r, '_v') for r in rows if r.get('_key'))]:
        us = names + [x['n'] for x in (ov.get(k) or {}).get('us') or []]
        for col, src in (('barcode', 'hang'), ('old', 'cu')):
            for u, c in _bar_cell(r.get(pre + col), col):
                if u and u not in us:
                    raise RowErr(col, f'Mã {c}: đơn vị "{u}" không có ở {"loại" if k else "hàng"} này ({", ".join(us)})')
                if c in add:
                    raise RowErr(col, f'Mã {c} ghi hai lần')
                if c not in have:
                    add[c] = {'c': c, 'u': u or names[0], 'k': k, 'src': src}
    if add:
        d['bars'] = [*(d.get('bars') or []), *add.values()]


def _similar(names_idx, name):
    n = _n(name)
    best = None
    for pid, pn in names_idx.get(n.split(' ')[0] if n else '', []):
        r = difflib.SequenceMatcher(None, n, pn).ratio()
        if r > 0.7 and (not best or r > best[1]):
            best = (pid, r)
    return best


FIELD_COL = {'code': 'code', 'name': 'name', 'cat': 'cat', 'barcode': 'barcode', 'units': 'u1', 'saleUnit': 'su', 'variants': 'v1', 'costFix': 'cost',
             'base': 'base', 'floor': 'floor', 'min': 'min', 'id': 'code', 'units.f': 'f2'}


def _show(r, kind):
    keys = ['code', 'vals', 'unit', 'qty', 'cost'] if kind == 'ton' else ['code', 'name', 'cat', 'u1', 'base', 'cost', 'stock', 'barcode']
    o = {k: txt(r.get(k)) for k in keys}
    if kind == 'dm':
        o['attrs'] = ' · '.join(x for x in (txt(r.get('v' + i)) for i in '123') if x)
    return o


def _sug_ctx(by_code):
    """Danh mục để gợi ý (I2): tên, mã, thương hiệu, dòng hàng, đường dẫn nhóm, mã loại."""
    path = {}

    def walk(ns, pre):
        for n in ns:
            p = pre + [n['name']]
            path[n['id']] = ' > '.join(p)
            walk(n.get('children') or [], p)
    walk(cat_tree(), [])
    ps = [{'name': p.name, 'code': p.code, 'brand': p.brand, 'line': p.line, 'cat': path.get(p.cat_id, ''), 'keys': [v.key for v in p.vars.all()]}
          for p in by_code.values() if p.st != 'luu']
    return {'products': ps, 'brands': sorted({p['brand'] for p in ps if p['brand']}), 'attrs': attr_defs()}


def _dm(rows, mode, user, picks, request, no, opts=None):
    opts = opts or {}
    sm, cats, adefs = stock_map(), Cats(opts.get('ren'), opts.get('drop'), opts.get('into')), _attr_defs()
    khs, khb = opts.get('kh') or ({}, {})
    by_code = {p.code: p for p in Product.objects.prefetch_related('vars', 'bars')}
    by_no = {p.no: p for p in by_code.values() if p.no}  # H7: Mã số là khoá khớp ưu tiên
    img_owner = {x['k']: p.id for p in by_code.values() for x in p.imgs or [] if isinstance(x, dict) and x.get('k')}
    sug = suggest(rows, _sug_ctx(by_code))
    orig = {r['r']: dict(r) for r in rows}
    rows, merged, used = apply(rows, sug, opts.get('sug') or {})
    names_idx = {}
    for p in by_code.values():
        n = _n(p.name)
        names_idx.setdefault(n.split(' ')[0] if n else '', []).append((p.id, n))
    groups, auto, last = {}, 0, None
    labels = lambda r: [_n(txt(r.get('a' + i))) for i in '123']  # noqa: E731
    for r in rows:
        code = txt(r.get('code'))
        if code.startswith('_') and code not in by_code:  # NX-2 mã tạm (_1…): nối các trang trong file, máy cấp mã thật như ô trống
            code = '#' + code
        if not code:
            head = groups[last][0] if last else None
            # Mã SP trống (máy tự cấp): dòng có Giá trị loại, liền sau một hàng, và hoặc để trống Tên hàng (dòng loại tiếp theo)
            # hoặc lặp đúng tên + thuộc tính của hàng đó → cùng một hàng nhiều loại, không tách thành hàng riêng
            if head and not r.get('_err') and txt(r.get('v1')) and (not txt(r.get('name')) or (_n(txt(r.get('name'))) == _n(txt(head.get('name'))) and labels(r) == labels(head) != ['', '', ''])):
                code = last
            else:
                auto += 1
                code = f'#auto{auto}'
        last = code
        groups.setdefault(code, []).append(r)
    for rs in groups.values():  # dòng hàng cha = dòng có Tên hàng, không phụ thuộc thứ tự trong file (Excel sắp xếp lại vẫn nhập được)
        rs.sort(key=lambda r: 0 if txt(r.get('name')) else 1)
    out, created, before, opening = [], [], {}, []
    out += [{'r': r, **_show(orig[r], 'dm'), 'k': 'skip', 'merged': into, 'sg': used.get(r, [])} for r, into in merged.items()]
    used_codes = set(by_code)
    for code, rs in groups.items():
        res = [{'r': r['r'], **_show(r, 'dm'), **({'sg': used[r['r']]} if r['r'] in used else {}),
                **({'role': 'cha' if i == 0 else 'con', 'grp': code, 'nloai': len(rs)} if len(rs) > 1 else {})} for i, r in enumerate(rs)]
        out.extend(res)
        hit = next((by_no[n] for r in rs if (n := txt(r.get('no')).strip().upper()) in by_no), None)
        old, pick = hit or by_code.get(code), (picks or {}).get(str(min(r['r'] for r in rs)))  # lựa chọn nghi trùng gắn với dòng nhỏ nhất của hàng
        if not old and any(r.get('_nocb') and not r.get('_err') for r in rs):  # NX-2: Loại / Bổ sung có Mã SP không ở Cơ bản, chưa có trong danh mục
            for x in res:
                x['k'], x['err'] = 'err', {'col': 'code', 'm': f'Mã SP {code.lstrip("#")} không có ở trang Cơ bản (và chưa có trong danh mục)'}
            continue
        if old and mode == 'add':
            for x in res:
                x['k'] = 'skip'
            continue
        if not old:
            sim = _similar(names_idx, txt(rs[0].get('name')))
            if sim:
                t = Product.objects.get(pk=sim[0])
                for x in res:
                    x['dup'] = {'pid': t.id, 'code': t.code, 'name': t.name}
                if not pick:
                    for x in res:
                        x['k'] = 'dup'
                    continue
                if pick == 'skip':
                    for x in res:
                        x['k'] = 'skip'
                    continue
                if pick == 'upd':
                    old = t
        try:
            d, op = _build(rs, old, cats, adefs, sm, user.mgr)
            imgs = _imgs(rs, d, old, img_owner)
            if code in khb:
                raise RowErr('code', khb[code])
            va = (d.get('variants') or {}).get('attrs') or []
            if code in khs and va and va[-1].get('kind') == 'so':
                va[-1]['kh'] = khung.keep_cv(copy.deepcopy(khs[code]), old.attrs if old else None, user.mgr)  # khung trong file thay khung đang có; giá theo khung (giá ● riêng giữ); KV: file cũ giữ vốn dải
            elif va:
                khung.mark_own(va, d['variants'])  # giá gõ trong file khác giá theo khung = giá sửa tay
        except RowErr as e:
            for x in res:
                x['k'], x['err'] = 'err', {'col': e.col, 'm': e.m} if x is res[0] else {'col': 'code', 'm': f'Cùng Mã SP với dòng {rs[0]["r"]} đang lỗi'}
            continue
        if old:
            d['code'] = code if hit and not code.startswith('#') else old.code  # khớp Mã số: Mã SP trong file là mã mới
            d['id'] = old.id
        else:
            if code.startswith('#'):  # trống trong file / gộp theo gợi ý (#sug…): máy cấp mã gợi nhớ ≤ 8 ký tự như màn Hàng hoá (Lát 0 · 0-4)
                code = (code_sugs(d.get('name'), d.get('brand') or '', used_codes) or [''])[0]
                i = len(used_codes)
                while not code or code in used_codes:
                    code, i = f'SP{i:05d}', i + 1
            used_codes.add(code)
            d['code'] = code
            d.pop('id', None)
        prev = to_front(old, True, sm) if old else None
        if prev:
            diff = {lb: [prev.get(k), d.get(k)] for k, lb in DIFF if _strip(prev.get(k)) != _strip(d.get(k)) and not (prev.get(k) in (None, '', {}, []) and d.get(k) in (None, '', {}, []))}
            if (bo := _codes(prev)) != (bn := _codes(d)):  # MV: mã thêm từ file
                diff['Mã vạch'] = [bo, bn]
            if imgs is not None:
                diff['Ảnh'] = [len(old.imgs or []), len(imgs)]
            if not diff and not op:
                for x in res:
                    x['k'] = 'same'
                continue
            for x in res:
                x['diff'] = {k: v for k, v in diff.items() if k in ('Tên', 'Nhóm', 'Giá lẻ', 'Giá sàn', 'Vốn', 'Mã vạch')}
                x['dkeys'] = list(diff)
        try:
            p = save_product(d, user, request, create=not old, src='Nhập Excel ' + no if no else 'Nhập Excel')
        except ApiError as e:
            col = FIELD_COL.get((e.details or {}).get('field'), 'code')
            tgt = next((x for x in res if (e.details or {}).get('key') and x['attrs'].replace(' · ', '-') == e.details['key']), res[0])
            for x in res:
                x['k'], x['err'] = 'err', {'col': col, 'm': e.message} if x is tgt else {'col': 'code', 'm': f'Cùng Mã SP với dòng {tgt["r"]} đang lỗi'}
            continue
        if imgs is not None:
            Product.objects.filter(pk=p.pk).update(imgs=imgs, updated=timezone.now())  # chống ghi đè: máy khác nhận ngay (since)
        for x in res:
            x['k'] = 'upd' if old else 'new'
        if old:
            before[p.id] = prev
        else:
            created.append(p.id)
        opening += [{'pid': p.id, 'vid': vid, 'v': str(q), 'cost': str(c) if c is not None else None} for _, vid, q, c in op]
    doc = adjust(opening, 'Tồn đầu kỳ · nhập Excel', user, kind='dau', batch=no, request=request) if opening else ''
    out.sort(key=lambda x: x['r'])
    extra = {'sug': sug, 'newcats': [{'path': k, 'n': v['n']} for k, v in cats.new.items()], 'cats': [v['id'] for v in cats.new.values()],
             'uncat': sum(1 for x in out if x['k'] == 'new' and x.get('name') and x.get('cat') in ('', UNCAT))}
    return out, created, before, doc, extra


def _ton(rows, user, request, no):
    out, lines, seen = [], [], {}
    prods = {p.code: p for p in Product.objects.prefetch_related('vars')}
    for r in rows:
        x = {'r': r['r'], **_show(r, 'ton')}
        out.append(x)
        try:
            p = prods.get(txt(r.get('code')))
            if not p:
                raise RowErr('code', f'Mã SP "{txt(r.get("code"))}" chưa có trong danh mục')
            vals = [s.strip() for s in re.split(r'[·\-]', txt(r.get('vals'))) if s.strip()]
            key = '-'.join(vals)
            var = None
            if p.attrs is not None:
                var = next((v for v in p.vars.all() if v.key == key), None)
                if not var:
                    raise RowErr('vals', f'{p.name}: không có loại "{txt(r.get("vals")) or "(trống)"}"')
            elif vals:
                raise RowErr('vals', f'{p.name} là hàng một loại: để trống Giá trị loại')
            u = unit_of(p, key if var else None, txt(r.get('unit')))
            if not u:
                raise RowErr('unit', f'Đơn vị "{txt(r.get("unit"))}" không có ở hàng này ({", ".join(u["n"] for u in p.units)})')
            q = qty(r.get('qty'), 'qty', pos=True)
            if q is None:
                raise RowErr('qty', 'Thiếu số lượng')
            c = money(r.get('cost'), 'cost')
            if c is None:
                raise RowErr('cost', 'Thiếu vốn đầu kỳ')
            k = (p.id, key)
            if k in seen:
                raise RowErr('code', f'Trùng dòng {seen[k]}')
            seen[k] = r['r']
            mv = StockMove.objects.filter(product=p, variant=var).aggregate(q=Sum('qty'), n=Count('id'))
            if mv['n']:
                raise RowErr('qty', f'Hàng đã có giao dịch (tồn hiện tại {num(mv["q"])} {p.units[0]["n"]}): không nhập tồn đầu được, dùng Kiểm kho')
            f = unit_f(p, key if var is not None else None, u['n'])
            if f is None:
                raise RowErr('unit', f'Loại này không dùng / chưa có hệ số đơn vị "{u["n"]}"')
            cb = (c / f).quantize(Decimal('0.01'))
            lines.append({'pid': p.id, 'vid': key, 'v': str(q * f), 'cost': str(cb)})
            if var is not None and var.cost is None:
                Variant.objects.filter(pk=var.pk).update(cost=cb)
                CostLog.objects.create(product=p, key=key, o=None, v=cb, by=user, src='Tồn đầu kỳ')
            elif var is None and p.cost_fix is None:
                Product.objects.filter(pk=p.pk).update(cost_fix=cb, updated=timezone.now())
                CostLog.objects.create(product=p, o=None, v=cb, by=user, src='Tồn đầu kỳ')
            if txt(r.get('shelf')):
                Product.objects.filter(pk=p.pk).update(shelf=txt(r['shelf']), updated=timezone.now())
            x['k'] = 'new'
        except RowErr as e:
            x['k'], x['err'] = 'err', {'col': e.col, 'm': e.m}
    doc = adjust(lines, 'Tồn đầu kỳ · nhập Excel', user, kind='dau', batch=no, request=request) if lines else ''
    return out, [], {}, doc, {}


def counts(rows):
    c = dict.fromkeys(('new', 'upd', 'same', 'skip', 'err', 'dup'), 0)
    for x in rows:
        c[x['k']] += 1
    return {'all': len(rows), **c}


def _backup(tag):
    """IMP-08: lô lớn tự sao lưu trước (lệnh sao lưu đặt ở BACKUP_CMD, xem deploy/). Chưa đặt thì báo, không chặn."""
    cmd = getattr(settings, 'BACKUP_CMD', '')
    if not cmd:
        return ''
    # WIN-1: shlex kiểu POSIX nuốt dấu \ của đường dẫn Windows → tách kiểu Windows rồi bỏ ngoặc kép
    args = shlex.split(cmd) if os.name != 'nt' else [a.strip('"') for a in shlex.split(cmd, posix=False)]
    r = subprocess.run([*args, tag], capture_output=True, text=True, timeout=600)
    if r.returncode:
        raise ApiError('backup_failed', 'Sao lưu trước khi nhập bị lỗi, chưa ghi gì', {'out': r.stderr[-300:]})
    return (r.stdout.strip().splitlines() or [tag])[-1]


def _one_at_a_time():
    """IMP-P1 C1 + C4: mỗi lúc một lần Kiểm tra / Nhập trên cả máy chủ. Lần bấm thêm báo bận ngay, không xếp hàng giữ chỗ xử lý
    (trước đây 10 lần kiểm tra file 18.000 dòng chờ nhau làm máy quầy không tải được danh mục). Khoá theo giao dịch của yêu cầu (ATOMIC_REQUESTS)."""
    if connection.vendor != 'postgresql':
        return  # SQLite (chạy thử / kiểm thử): ghi đã nối tiếp nhau sẵn
    with connection.cursor() as c:
        c.execute('SELECT pg_try_advisory_xact_lock(%s)', [IMPORT_LOCK])
        if not c.fetchone()[0]:
            raise ApiError('busy', 'Máy chủ đang kiểm tra / nhập một file khác (file lớn có thể mất vài phút). Chờ xong rồi bấm lại.', status_code=409)


def run(b: Batch, user, picks=None, write=False, only_ok=False, request=None, opts=None):
    """Kiểm tra (write=False) hoặc nhập. Luôn chạy cùng một đường ghi; không đạt điều kiện ghi thì hoàn tác toàn bộ.
    opts (danh mục): sug = {id gợi ý: {st, val}} (I2) · ren / drop = đổi tên / bỏ nhóm mới (IMP-14)."""
    _one_at_a_time()
    with memo.on():  # IMP-P1 C2: nghìn dòng đọc cài đặt / nhóm / Mã số một lần
        return _run(b, user, picks, write, only_ok, request, opts)


def _run(b, user, picks, write, only_ok, request, opts):
    from . import xlmap
    mp = b.map or None
    if not mp and (pr := xlmap.probe(bytes(b.file), b.fname, b.kind, user)):  # NX-2: file khác mẫu → bước Ghép cột trước
        b.res = {'need': pr, 'ferr': [], 'rows': [], 'counts': counts([])}
        b.save(update_fields=['res'])
        if write:
            raise ApiError('blocked', 'File khác mẫu: ghép cột trước khi nhập')
        return b.res
    rows, ferr = parse(bytes(b.file), b.fname, b.kind, mp=mp)
    tag = {'map': mp} if mp else {'split': True} if b.kind == 'dm' and xlmap.is_split(bytes(b.file), b.fname) else {}
    if ferr:
        b.res = {'ferr': ferr, 'rows': [], 'counts': counts([]), **tag}
        b.save(update_fields=['res'])
        return b.res
    no = f'NX-{Batch.objects.exclude(no="").count() + 1:04d}' if write else ''
    if write and len(rows) >= BIG:
        b.backup = _backup('truoc-' + no)
    with transaction.atomic():
        if b.kind in PEOPLE:
            from . import people
            out, created, before, doc, ex = people.run(rows, b.kind, b.mode, user, picks, request, no)
        elif b.kind in LISTS:
            out, created, before, doc, ex = (L.tt_run if b.kind == 'tt' else L.nhom_run)(rows, b.mode, user, request)
        elif b.kind == 'dm':
            # trang tính Thuộc tính (T-2): tạo thuộc tính / giá trị còn thiếu trước khi đọc hàng (xuất → xoá sạch → nhập lại không mất thuộc tính)
            ta, aerr = parse(bytes(b.file), b.fname, 'dm', sheet='Thuộc tính', mp=mp)
            tres = L.tt_run(ta, 'add', user, request)[4] if ta and not aerr else {'newattrs': []}
            kr, kerr = parse(bytes(b.file), b.fname, 'dm', sheet=khung.SHEET, mp=mp)  # Hồ sơ v4 · T-3: Khung & giá theo dải
            out, created, before, doc, ex = _dm(rows, b.mode, user, picks, request, no, {**(opts or {}), 'kh': khung.from_rows(kr) if kr and not kerr else ({}, {})})
            ex['newattrs'] = tres['newattrs']
        else:
            out, created, before, doc, ex = _ton(rows, user, request, no)
        memo.flush()
        c = counts(out)
        info = {k: ex[k] for k in ('sug', 'newcats', 'uncat', 'debt', 'newattrs') if k in ex}
        blocked = ('Còn dòng nghi trùng chưa chọn cách xử lý' if c['dup'] else 'Còn dòng lỗi (chọn "Chỉ nhập dòng đúng" hoặc sửa file)' if c['err'] and not only_ok
                   else 'Không có dòng nào để ghi' if not c['new'] + c['upd'] else '')
        if write and not blocked:
            b.no, b.st, b.done_at, b.created, b.before, b.doc, b.cats = no, 'done', timezone.now(), created, before, doc, ex.get('cats', [])
            b.res = {'rows': out, 'counts': c, 'ferr': [], **info, **tag}
            b.save()
            audit(request, 'import', no, None, {'kind': b.kind, 'file': b.fname, 'counts': c, 'doc': doc, **({'map': {'sheet': mp['sheet'], 'hr': mp['hr'] + 1,
                  'cols': {h: k for h, k in zip(mp.get('heads') or [], mp['cols'], strict=False) if k}}} if mp else {})})
            return b.res
        transaction.set_rollback(True)
    b.res = {'rows': out, 'counts': c, 'ferr': [], **info, **tag}
    b.save(update_fields=['res'])
    if write:
        raise ApiError('blocked', blocked, {'counts': c})
    return b.res


@transaction.atomic
def undo(b: Batch, user, request):
    """IMP-08 hoàn tác lô khi chưa có giao dịch dùng tới: hàng mới → lưu trữ, hàng cập nhật → trả lại như trước, tồn đầu → phiếu đảo (sổ kho không xoá)."""
    if b.st != 'done':
        raise ApiError('invalid', 'Lô này chưa nhập hoặc đã hoàn tác')
    if b.kind in LISTS:  # D-5: chưa hoàn tác lô Thuộc tính / Nhóm hàng (lô vẫn ghi nhật ký cũ → mới)
        raise ApiError('invalid', 'Lô Thuộc tính / Nhóm hàng chưa hoàn tác được: sửa lại ở màn Hàng hoá (nhật ký thao tác có giá trị cũ → mới)')
    if b.kind in PEOPLE:
        from . import people
        people.undo(b, user)
        b.st, b.undone_by, b.undone_at = 'undone', user, timezone.now()
        b.save(update_fields=['st', 'undone_by', 'undone_at'])
        audit(request, 'import_undo', b.no)
        return
    pids = b.created + list(b.before)
    used = StockMove.objects.filter(product_id__in=pids, doc__at__gt=b.done_at).exclude(doc__batch=b.no).values('product_id').distinct().count()
    if used:
        raise ApiError('in_use', f'Đã có giao dịch dùng {used} hàng trong lô: không hoàn tác được', {'used': used})
    edited = Product.objects.filter(pk__in=pids, updated__gt=b.done_at).count()
    if edited:
        raise ApiError('in_use', f'{edited} hàng trong lô đã được sửa sau khi nhập: hoàn tác sẽ mất phần sửa đó, sửa tay thay vì hoàn tác', {'edited': edited})
    if b.doc:
        sm = stock_map()
        lines = [{'pid': m['product_id'], 'vid': m['variant__key'] or '', 'v': str(sm.get((m['product_id'], m['variant__key'] or ''), 0) - m['q'])}
                 for m in StockMove.objects.filter(doc__batch=b.no).values('product_id', 'variant__key').annotate(q=Sum('qty'))]
        adjust(lines, f'Hoàn tác lô {b.no}', user, kind='dc', batch=b.no, request=request)
    Product.objects.filter(pk__in=b.created).update(st='luu')
    for snap in b.before.values():
        save_product(snap, user, request, src='Hoàn tác lô ' + b.no)
    # IMP-14: nhóm tạo trong lô → xoá nếu không có hàng ngoài lô (hàng của lô đã lưu trữ chuyển sang Chưa phân nhóm); con trước cha
    for cid in reversed(b.cats or []):
        c = Category.objects.filter(pk=cid).first()
        if not c or c.children.exists() or Product.objects.filter(cat=c).exclude(pk__in=b.created).exists():
            continue
        if Product.objects.filter(cat=c).exists():
            if cid == 'chua-phan-nhom':
                continue
            Product.objects.filter(cat=c).update(cat=Cats().get(UNCAT))
        c.delete()
    L.tt_undo((b.res or {}).get('newattrs'), user, request)  # thuộc tính / giá trị lô tạo từ trang tính Thuộc tính, nếu không hàng nào còn dùng
    b.st, b.undone_by, b.undone_at = 'undone', user, timezone.now()
    b.save(update_fields=['st', 'undone_by', 'undone_at'])
    audit(request, 'import_undo', b.no)


# ---------------- ghi file ----------------
BOLD, BAD = Font(bold=True), PatternFill('solid', fgColor='FFD966')


def _leaf_paths():
    out = []

    def walk(ns, pre):
        for n in ns:
            p = pre + [n['name']]
            if n.get('children'):
                walk(n['children'], p)
            else:
                out.append(' > '.join(p))
    walk(cat_tree(), [])
    return out


def _imgs_of(p, v):
    return ', '.join(x['k'] for x in p.imgs or [] if isinstance(x, dict) and x.get('k') and x.get('v', '') == v) or None


IMG_K = re.compile(r'[0-9a-f]{20}')


def _imgs(rs, d, old, owner):
    """RST · C5: cột Ảnh (hàng) / Ảnh loại → danh sách imgs mới, None = không đổi. Ô trống = giữ nhóm ảnh đó; - = bỏ; mã phải còn file trên máy chủ
    và không thuộc hàng khác (xoá ảnh ở hàng kia sẽ xoá file)."""
    from catalog.pics import MAX_N, _path
    cur = [x for x in (old.imgs if old else None) or [] if isinstance(x, dict) and x.get('k')]
    keys = set(((d.get('variants') or {}).get('price') or {}))
    cells = [('', rs[0].get('img'), 'img')] + [(r.get('_key', ''), r.get('imgv'), 'imgv') for r in rs if txt(r.get('imgv'))]
    new, seen = list(cur), set()
    for v, cell, col in cells:
        c = txt(cell)
        if not c:
            continue
        if col == 'imgv' and v not in keys:
            raise RowErr(col, 'Ảnh loại chỉ ghi ở dòng loại (hàng một loại: dùng cột Ảnh)')
        ks = [] if c in ('-', '—') else [k for k in re.split(r'[\s,;]+', c.lower()) if k]
        if len(ks) > MAX_N:
            raise RowErr(col, f'Tối đa {MAX_N} ảnh {"mỗi loại" if v else "mỗi hàng"}')
        for k in ks:
            if not IMG_K.fullmatch(k):
                raise RowErr(col, f'Mã ảnh "{k[:30]}" sai dạng (máy ghi khi xuất file, không nhận đường dẫn / link)')
            if k in seen:
                raise RowErr(col, f'Mã ảnh "{k}" ghi hai lần')
            if not os.path.exists(_path(k, 800)):
                raise RowErr(col, f'Mã ảnh "{k}" không còn trên máy chủ — xoá mã đó hoặc thêm ảnh sau ở Hồ sơ hàng')
            if owner.get(k) not in (None, old.id if old else None):
                raise RowErr(col, f'Mã ảnh "{k}" đang là ảnh của hàng {owner[k]}')
            seen.add(k)
        new = [x for x in new if x.get('v', '') != v] + [{'k': k, 'v': v} for k in ks]
    return None if new == cur else new


def _cells(bars, k, u0, auto, pre=''):
    """MV: mã của hàng (k '') / loại → ô Mã vạch + Mã cũ. Mã ĐV gốc ghi trơn, ĐV khác ĐV=mã. Chưa có mã hãng: ô Mã vạch = mã chính (thường là mã tự sinh)"""
    one = lambda b: b['c'] if b['u'] == u0 else f"{b['u']}={b['c']}"  # noqa: E731
    bs = [b for b in bars if b['k'] == k]
    return {pre + 'barcode': '; '.join(one(b) for b in bs if b['src'] == 'hang') or auto, pre + 'old': '; '.join(one(b) for b in bs if b['src'] == 'cu') or None}


def export_rows(kind, mgr, ids=None):
    """ids = chỉ những mã này (Excel từng danh mục: đã chọn / đang lọc); None = tất cả."""
    if kind in PEOPLE:
        from . import people
        return people.export_rows(kind, ids)
    if kind in LISTS:
        return L.tt_rows(ids) if kind == 'tt' else L.nhom_rows(ids)
    sm, out = stock_map(), []
    cat_path = {}

    def walk(ns, pre):
        for n in ns:
            cat_path[n['id']] = ' > '.join(pre + [n['name']])
            walk(n.get('children') or [], pre + [n['name']])
    walk(cat_tree(), [])
    gcols = [k for k, _ in cols('dm') if k[:2] in ('g:', 't:')]
    dd = {d['key']: d for d in setting('attrDefs')}
    dlab = {k: d.get('label') for k, d in dd.items()}
    qs = Product.objects.prefetch_related('vars', 'bars').exclude(st='luu')
    for p in (qs.filter(pk__in=ids) if ids is not None else qs).order_by('code'):
        o = to_front(p, mgr, sm)
        if kind == 'ton':
            for key in sorted(o['variants']['stock'], key=nat) if p.attrs is not None else ['']:
                st = o['variants']['stock'][key] if key else o['stock']
                c = (o['variants'].get('cost', {}).get(key) if key else o.get('costFix')) if mgr else None
                out.append({'code': p.code, 'vals': key.replace('-', ' · '), 'qty': st, 'unit': p.units[0]['n'], 'cost': c, 'shelf': p.shelf})
            continue
        us = p.units + [{}, {}]
        r = {'code': p.code, 'name': p.name, 'cat': cat_path.get(p.cat_id, p.cat_id), 'brand': p.brand, 'line': p.line, 'spec': p.spec, 'alias': p.alias,
             **_cells(o['bars'], '', p.units[0]['n'], o['barcode']), 'no': p.no, 'u1': us[0].get('n'), 'u2': us[1].get('n'), 'f2': us[1].get('f'), 'p2': us[1].get('fixed'),
             'u3': us[2].get('n'), 'f3': us[2].get('f'), 'p3': us[2].get('fixed'), 'su': p.sale_unit, 'bu': p.buy_unit, 'floor': num(p.floor),
             'cm': {'bq': 'BQ', 'cd': 'CĐ'}.get(p.cost_mode, ''), 'min': num(p.min), 'shelf': p.shelf, 'sz': size.text(p.sz), 'kg': p.units[0].get('kg'), 'war': p.warranty if p.warranty_own else '',
             'wn': p.war_note if p.war_note_own else '', 'img': _imgs_of(p, '')}
        if mgr and prio_live(p.prio):  # UT-1 C4b
            pr = p.prio
            vs = ', '.join(' '.join(vlab(a, v, dd.get(a.get('key'))) for a, v in zip(p.attrs or [], k.split('-'), strict=False)) for k in pr.get('vs') or [])
            r['ut'] = ' · '.join(x for x in ('Loại: ' + vs if vs else 'Có', pr.get('why'), pr.get('until') and 'tự gỡ ' + '/'.join(reversed(pr['until'].split('-')))) if x)
        for g in gcols:
            if g.startswith('t:'):  # TS-1
                r[g] = (p.ts or {}).get(g[2:])
                continue
            x = (p.gp or {}).get(g[2:]) or {}
            r[g] = f'{x["pct"]}%' if x.get('pct') is not None else x.get('p')
        if p.attrs is None:
            out.append(r | {'base': num(p.base), 'cost': o.get('costFix'), 'now': o['stock'], '_vno': p.no, '_vcode': p.code, **_cells(o['bars'], '', p.units[0]['n'], o['barcode'], '_v'), '_fname': p.name})
            continue
        vnos = o['variants'].get('no') or {}  # NX-3: khoá ẩn cho file "mỗi loại một dòng" (imports/flat.py); mẫu thường không có cột này
        for i, a in enumerate(p.attrs[:3]):  # tên thuộc tính dùng chung (theo mã): nhập lại / sau xoá sạch luôn khớp trang tính Thuộc tính
            r['a' + str(i + 1)] = (dlab.get(a.get('key')) or a['label'])
        for j, key in enumerate(sorted(o['variants']['price'], key=nat)):
            vals = key.split('-')
            # TT-1: xuất ghi tên hiển thị khi đã đặt (nhập lại vẫn ra đúng giá trị)
            row = (r if j == 0 else {'code': p.code}) | {'v' + str(i + 1): (((dd.get(a.get('key')) or {}).get('names') or {}).get(v) or v)
                                                         for i, (a, v) in enumerate(zip(p.attrs[:3], vals[:3], strict=False))}
            row |= {'base': o['variants']['price'][key], 'cost': o['variants'].get('cost', {}).get(key), 'now': o['variants']['stock'].get(key), 'imgv': _imgs_of(p, key)}
            row |= {'_vno': f'{p.no}-{vnos[key]:02d}' if p.no and vnos.get(key) else '', '_vcode': '-'.join([p.code, *(code_of(a, v) for a, v in zip(p.attrs, vals, strict=False))]),
                    **_cells(o['bars'], key, p.units[0]['n'], next((b['c'] for b in o['bars'] if b['k'] == key), ''), '_v'),
                    '_fname': ' '.join([p.name, *(vlab(a, v, dd.get(a.get('key'))) for a, v in zip(p.attrs, vals, strict=False))])}
            ov = (o['variants'].get('ov') or {}).get(key) or {}  # Lát V-9
            n2 = lambda x: str(x).replace('.', ',')  # noqa: E731
            own = (p.ch or {}).get('u') is False
            row |= {'qd': ('; '.join(f'{x["n"]}={n2(x["f"]) if x.get("f") else ""}' + (f' -{n2(x["disc"])}%' if x.get('disc') else '') for x in ov.get('us') or [])
                           if own else '; '.join(f'{n}={"-" if f == 0 else n2(f)}' for n, f in (ov.get('u') or {}).items())) or None,
                    **({'su': ov.get('su') or p.units[0]['n'], 'bu': ov.get('bu') or p.units[0]['n']} if own else {}),
                    'gr': '; '.join(f'{g}={"-" if p == 0 else n2(p)}' for g, p in (ov.get('gp') or {}).items()) or None,
                    'nr': ', '.join(ov.get('gx') or []) or None, 'tr': tiers_cell(ov.get('tiers')),
                    **{c: (ov[f] or '-') for c, f in (('tp', 'alias'), ('ts', 'spec'), ('kr', 'shelf')) if ov.get(f) is not None},
                    **({'kz': size.text(ov['sz'])} if ov.get('sz') else {}), **({'kk': ov['kg']} if ov.get('kg') else {})}
            out.append(row)
    return out


def sheets_of(kind, user, sc):
    """Excel từng danh mục (T-1): [(tên trang tính, cột [(khoá, tiêu đề)], dòng)] theo phạm vi sc = {sc: all|filt|sel|day, ids, per, from, to, sup}.
    Một nguồn cho cả xem trước lẫn file tải về (xem trước khớp file). Trang tính đầu = trang chính."""
    if kind in DOCS:
        return purdoc.rows(kind, sc)
    ids = sc.get('ids') if sc.get('sc') in ('sel', 'filt') else None
    data = export_rows(kind, user.mgr, ids)
    now = [NOW_COL] if kind == 'dm' else [DEBT_COL] if kind in PEOPLE else []
    if kind == 'dm' and sc.get('flat'):  # NX-3: một trang, mỗi loại một dòng
        from . import flat
        out = [(flat.FL, flat.cols(user.mgr), flat.rows(data))]
    elif kind == 'dm':  # NX-2: Cơ bản · Loại · Bổ sung (trang đầu = Cơ bản: số dòng = số hàng)
        from .xlmap import dm_pages
        out = dm_pages(user, data)
    else:
        out = [(SHEET[kind], cols(kind) + now, data)]
    if kind == 'dm':  # T-2: kèm định nghĩa thuộc tính các hàng trong file dùng
        keys = {a.get('key') for p in Product.objects.filter(pk__in=ids) if ids is not None for a in (p.attrs or []) if isinstance(a, dict)} if ids is not None else None
        out.append((SHEET['tt'], L.COLS['tt'], L.tt_rows(keys)))
        kr = khung.rows(ids, user.mgr)
        if kr:  # Hồ sơ v4 · T-3: khung giá theo dải của hàng có thuộc tính kiểu Số
            out.append((khung.SHEET, khung.COLS, kr))
    return out


def extra_sheets(wb, extra):
    for name, ecs, erows in extra:
        e = wb.create_sheet(name)
        e.append([h for _, h in ecs])
        for c in e[1]:
            c.font = BOLD
        for r in erows:
            e.append([r.get(k) for k, _ in ecs])
        for i, (k, h) in enumerate(ecs):
            e.column_dimensions[e.cell(1, i + 1).column_letter].width = max(10, min(36, len(h) + 4))
            if k in ('code', 'no', 'inv', 'id', 'val'):
                for row in range(2, max(e.max_row, 2) + 1):
                    e.cell(row, i + 1).number_format = '@'
        freeze(e, 'A2')


def workbook(kind, user, data=None, errors=None, extra=()):
    """Mẫu (data=None), file xuất cùng mẫu (data = dòng), hoặc file lỗi (errors = dòng kèm lý do, ô sai tô màu).
    extra = trang tính phụ [(tên, cột, dòng)] (Thuộc tính của file danh mục · Tổng phiếu của phiếu nhập).
    NX-2: Danh mục hàng (mẫu / xuất) = file chia trang Cơ bản / Loại / Bổ sung (xlmap.dm_book); file lỗi giữ dạng một trang (nhập lại được)."""
    if kind == 'dm' and errors is None:
        from .xlmap import dm_book
        return dm_book(user, data, extra)
    now = [NOW_COL] if kind == 'dm' else [DEBT_COL] if kind in PEOPLE else []
    cs = cols(kind) + (now if data is not None else []) + ([('_why', 'Lý do lỗi')] if errors is not None else [])
    view = kind == 'dm' and errors is None  # người dùng 2026-10-31: cuộn ngang vẫn thấy tên + loại → cột chỉ xem cạnh Tên hàng, cố định 3 cột đầu
    if view:  # công thức (không phải chữ cố định): dòng gõ thêm / sửa tên, loại trong Excel cũng tự hiện
        cs = cs[:2] + [FULL_COL] + cs[2:]
    wb = Workbook()
    ws = wb.active
    ws.title = SHEET[kind]
    ws.append([h for _, h in cs])
    for c in ws[1]:
        c.font = BOLD
    text_cols = [i + 1 for i, (k, _) in enumerate(cs) if k in ('code', 'no', 'barcode', 'old', 'vals', 'phone', 'ph2', 'ph3', 'mst', 'id', 'val', 'inv')]
    if errors is not None:
        for e in errors:
            ws.append([e.get(k) for k, _ in cs])
            for i, (k, _) in enumerate(cs):
                if k == e.get('_col') or k == '_why':
                    ws.cell(ws.max_row, i + 1).fill = BAD
    elif data is None:
        ex = {'dm': {'code': '#VD-ONG', 'name': 'Ống PVC Bình Minh (dòng ví dụ: bắt đầu bằng # nên được bỏ qua)', 'cat': 'Điện nước > Ống nhựa', 'a1': 'Đường kính (Ø)', 'v1': '21',
                     'barcode': '0893100000001', 'u1': 'cây', 'u2': 'bó', 'f2': 10, 'base': 38000, 'cost': 26600, 'stock': 64},
              'ton': {'code': '#VD-ONG', 'vals': '21 · 1.6', 'qty': 64, 'unit': 'cây', 'cost': 26600, 'shelf': 'Kệ A2'},
              'kh': {'name': '#Anh Tùng – thợ điện (dòng ví dụ: bắt đầu bằng # nên được bỏ qua)', 'phone': '0903 123 412', 'grp': 'Lẻ', 'type': 'Thân thiết',
                     'addr': '12 Lê Lợi, P.3', 'limit': 10000000, 'debt': 3800000, 'pts': 340},
              'tt': {'attr': '#Đường kính (Ø) (dòng ví dụ: bắt đầu bằng # nên được bỏ qua)', 'pre': 'Ø', 'val': '21', 'code': '21', 'alias': 'DN15'},
              'nhom': {'path': '#Điện nước > Ống nhựa > PPR (dòng ví dụ)', 'cm': 'BQ', 'war': '12'},
              'ncc': {'name': '#Hoa Sen NPP (dòng ví dụ)', 'phone': '0283 812 345', 'mst': '0301234567', 'addr': 'KCN Sóng Thần', 'contact': 'Chị Mai', 'ck': 3,
                      'debt': 12500000}}[kind]
        ws.append([ex.get(k) for k, _ in cs])
    else:
        for r in data:
            ws.append([r.get(k) for k, _ in cs])
    if view:
        L_ = {k: ws.cell(1, i + 1).column_letter for i, (k, _) in enumerate(cs)}
        A, B = L_['code'], L_['name']
        for row in range(2, max(ws.max_row, 2000) + 1):
            # tên: ô Tên hàng, trống thì lấy tên dòng trên gần nhất cùng Mã SP (dòng loại của cùng hàng)
            nm = f'IF({B}{row}<>"",{B}{row},IFERROR(LOOKUP(2,1/(({A}$2:{A}{row}={A}{row})*({B}$2:{B}{row}<>"")),{B}$2:{B}{row}),""))'
            vs = ''.join(f'&IF({L_[k]}{row}<>""," · "&{L_[k]}{row},"")' for k in ('v1', 'v2', 'v3') if k in L_)
            ws.cell(row, cs.index(FULL_COL) + 1).value = f'=IF({A}{row}&{B}{row}="","",TRIM({nm}{vs}))'
    for col in text_cols:  # giữ số 0 đầu: cột Chữ sẵn cho dòng sẽ gõ thêm
        for row in range(2, max(ws.max_row, 2000) + 1):
            ws.cell(row, col).number_format = '@'
    freeze(ws, 'D2' if view else 'C2' if kind == 'dm' else 'B2')
    for i, (k, h) in enumerate(cs):
        ws.column_dimensions[ws.cell(1, i + 1).column_letter].width = max(10, min(36, len(h) + 4)) if k not in ('name', 'cat', '_why', '_full') else 36
    extra_sheets(wb, extra)
    if kind in DOCS:  # chứng từ chỉ xuất: không có trang Hướng dẫn / Danh sách
        buf = io.BytesIO()
        wb.save(buf)
        return buf.getvalue()
    g = wb.create_sheet('Hướng dẫn')
    g['A1'] = MARK[kind]
    g['A1'].font = BOLD
    g.append([])
    for r in guide(kind, cs):
        g.append(list(r))
    g.column_dimensions['A'].width, g.column_dimensions['B'].width = 30, 120
    if kind == 'kh':  # ô xổ nhóm giá / loại khách (danh sách ngắn ghi thẳng trong ô kiểm)
        letter = {k: ws.cell(1, i + 1).column_letter for i, (k, _) in enumerate(cs)}
        gs = ['Lẻ'] + [g if isinstance(g, str) else g.get('n', '') for g in setting('groups') if g]
        for k, vals in (('grp', gs), ('type', ['Thân thiết']), ('kind', ['Cá nhân', 'Tổ chức'])):
            dv = DataValidation(type='list', formula1='"' + ','.join(v.replace(',', ' ') for v in vals)[:250] + '"', allow_blank=True, showErrorMessage=False)
            ws.add_data_validation(dv)
            dv.add(f'{letter[k]}2:{letter[k]}2000')
    if kind == 'dm':
        lst = wb.create_sheet('Danh sách')
        cats, labels = _leaf_paths(), [a['label'] for a in setting('attrDefs')]
        lst.append(['Nhóm hàng (nhóm cuối)', 'Thuộc tính', 'Cách tính vốn'])
        for i in range(max(len(cats), len(labels), 2)):
            lst.append([cats[i] if i < len(cats) else None, labels[i] if i < len(labels) else None, ['BQ', 'CĐ'][i] if i < 2 else None])
        letter = {k: ws.cell(1, i + 1).column_letter for i, (k, _) in enumerate(cs)}
        for k, src, n in (('cat', 'A', len(cats)), ('a1', 'B', len(labels)), ('a2', 'B', len(labels)), ('a3', 'B', len(labels)), ('cm', 'C', 2)):
            if n:
                dv = DataValidation(type='list', formula1=f"='Danh sách'!${src}$2:${src}${n + 1}", allow_blank=True, showErrorMessage=False)
                ws.add_data_validation(dv)
                dv.add(f'{letter[k]}2:{letter[k]}{max(ws.max_row, 2000)}')
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def template_csv(kind):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow([h for _, h in cols(kind)])
    w.writerow(['#VD-ONG', 'Dòng ví dụ (bắt đầu bằng # nên được bỏ qua)'])
    return ('﻿' + buf.getvalue()).encode('utf-8')  # UTF-8 có BOM: Excel mở không lỗi dấu (IMP-05)


def error_rows(b: Batch):
    from .xlmap import where
    rows, _ = parse(bytes(b.file), b.fname, b.kind, mp=b.map or None)
    bad = {x['r']: x['err'] for x in b.res.get('rows', []) if x.get('err')}
    return [{**r, '_why': f'{where(r["r"]).capitalize()}: {bad[r["r"]]["m"]}', '_col': bad[r['r']]['col']} for r in rows if r['r'] in bad]


def cleanup():
    Batch.objects.filter(st='draft', at__lt=timezone.now() - timedelta(days=1)).delete()

