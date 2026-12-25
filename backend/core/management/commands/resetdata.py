"""Đưa dữ liệu về như mới (R1–R6 2026-10-12 · RST "đồng ý RSTC1…C6" 2026-11-10). CHỈ chạy ở dòng lệnh trên máy chủ, không có nút trong phần mềm.
  python manage.py resetdata   mức 1: xoá giao dịch (hoá đơn, phiếu, sổ kho / quỹ / nợ, sửa chữa + ảnh, giao, kiểm kho, nhật ký, nháp, lệnh in…);
                               GIỮ hàng, nhóm, ảnh hàng, khách, NCC, nhà xe / thợ, tài khoản, cấu hình
  python manage.py resetall    mức 2: như mức 1, rồi xoá cả danh mục (hàng, nhóm, thuộc tính, khách, NCC, nhà xe / thợ) + tài khoản Nhân viên;
                               GIỮ tài khoản Chủ / Người nhà, máy quầy, cấu hình cửa hàng + máy in, khoá Print Agent, số Mã số đã cấp, FILE ảnh hàng
                               (nhập lại file Excel có cột Ảnh là gắn lại; --xoa-anh-hang để xoá luôn)
  --xem-truoc   chỉ in số lượng sẽ xoá · --giu-so   số bill / phiếu chạy tiếp (mặc định về 1)
Nên chạy qua deploy/resetdata.sh: sao lưu PostgreSQL trước rồi mới gọi lệnh này (--da-sao-luu <file>), ghi backups/reset.log.
An toàn: phải gõ đúng "XOA TAT CA"; máy bán thật (SPOS_PROD=1) bắt buộc có sao lưu và gõ "XOA DU LIEU BAN THAT";
xoá trong một giao dịch (lỗi giữa chừng thì không xoá gì), file ảnh xoá sau khi giao dịch xong. Ghi một dòng nhật ký "reset" sau khi xoá.
Mọi bảng phải nằm trong đúng một nhóm TX / CAT / KEEP (core/test_reset.py kiểm: bảng mới chưa xếp → test đỏ)."""
import os
import shutil

from django.apps import apps
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction

CONFIRM, CONFIRM_PROD = 'XOA TAT CA', 'XOA DU LIEU BAN THAT'
KEEP_SETTINGS = {'shop', 'printers', 'codes'}  # mức 2 giữ: thông tin cửa hàng + cách tính vốn, máy in, tiền tố + số Mã số đã cấp (H7: không dùng lại)
TX = {  # giao dịch: xoá ở cả hai mức
    'core': ['AuditLog', 'UsedApproval', 'Seq', 'Draft', 'MmOrder', 'ApprReq', 'Moved'],
    'catalog': ['StockDoc', 'StockMove', 'CostLog', 'PriceLog', 'Split', 'Merge'],
    'imports': ['Batch'],
    'sales': ['Invoice', 'InvoiceLine', 'CustMove', 'Return', 'Receipt', 'DebtAdj', 'Work', 'Ship', 'Short', 'HhPay', 'HhAdd', 'CostSup', 'Voucher', 'OffSale'],
    'purchase': ['SupMove', 'Pn', 'Po', 'Pay', 'Adj', 'Tn', 'Board', 'Count', 'Ask', 'AskEv', 'CkProg', 'CkClose'],
    'quotes': ['Doc', 'Dep'], 'cash': ['Cash'], 'printing': ['Job'], 'books': ['Recon'], 'stock': ['Audit', 'Turn'],
    'svc': ['Sc', 'ScItem', 'ScLog', 'ScPhoto'],
}
CAT = {  # danh mục: chỉ xoá ở mức 2 (Setting: trừ KEEP_SETTINGS)
    'catalog': ['Setting', 'Category', 'Product', 'Variant', 'ProductLink', 'Barcode'],
    'sales': ['Customer', 'Driver', 'FreeItem'],  # LV-2 danh sách món ngoài danh mục
    'purchase': ['Supplier'], 'core': ['Tpl'],  # GM-1 giỏ mẫu theo danh mục
}
KEEP = {'core': ['User', 'Seat', 'Ver', 'OffCfg', 'OffMay'], 'printing': ['Agent']}  # tài khoản, máy quầy, khoá Print Agent
STAFF = 'nv'  # mức 2 xoá tài khoản Nhân viên (người dùng 2026-11-17: "xoá tất cả cần xoá luôn nhân viên"); giữ Chủ (để còn đăng nhập) + Người nhà
SKIP_APPS = {'admin', 'auth', 'contenttypes', 'sessions'}
LABELS = [  # nhóm hiển thị (thẻ trên màn Dữ liệu & sao lưu + bản in ở dòng lệnh); bảng còn lại gộp "Khác"
    ('Hoá đơn bán', ['sales.Invoice']), ('Phiếu nhập · đơn mua', ['purchase.Pn', 'purchase.Po']), ('Báo giá · đơn đặt', ['quotes.Doc']),
    ('Phiếu sửa chữa · bảo hành', ['svc.Sc']), ('Ảnh phiếu sửa', ['svc.ScPhoto']), ('Phiếu giao', ['sales.Ship']),
    ('Kiểm kho', ['stock.Audit']), ('Sổ kho · quỹ · công nợ', ['catalog.StockMove', 'cash.Cash', 'sales.CustMove', 'purchase.SupMove']),
    ('Nhật ký thao tác', ['core.AuditLog']),
]
LABELS2 = [('Hàng hoá', ['catalog.Product']), ('Nhóm hàng', ['catalog.Category']), ('Khách hàng', ['sales.Customer']),
           ('Nhà cung cấp', ['purchase.Supplier']), ('Nhà xe · thợ', ['sales.Driver']), ('Giỏ mẫu', ['core.Tpl'])]


def labels(groups):
    return {f'{app}.{n}' for app, ns in groups.items() for n in ns}


def unlisted():
    """Bảng chưa xếp nhóm (test dùng) và tên trong nhóm không còn là bảng."""
    have = {m._meta.label for m in apps.get_models() if m._meta.app_label not in SKIP_APPS}
    listed = labels(TX) | labels(CAT) | labels(KEEP)
    return sorted(have - listed), sorted(listed - have)


def _order(names):
    """Thứ tự xoá: bảng được bảng khác (trong danh sách) trỏ tới thì xoá sau (khoá ngoại PROTECT)."""
    ms = [apps.get_model(x) for x in names]
    left, out = set(ms), []
    while left:
        ok = [m for m in left if not any(o is not m and o in left and any(f.is_relation and f.related_model is m for f in o._meta.fields) for o in left)]
        if not ok:
            raise RuntimeError('vòng khoá ngoại: ' + ', '.join(m._meta.label for m in left))
        for m in sorted(ok, key=lambda m: m._meta.label):
            out.append(m)
            left.discard(m)
    return out


def _qs(m, keep_seq):
    from catalog.models import Setting
    from core.models import Seq
    if m is Setting:
        return m.objects.exclude(key__in=KEEP_SETTINGS)  # thuộc tính, bộ ghim, nhóm giá, phí giao, cần in lại tem về mặc định
    if m is Seq and keep_seq:
        return m.objects.none()
    return m.objects.all()


def counts(all_):
    """Số dòng sẽ xoá theo nhóm hiển thị: [[nhãn, số]]; mức 2 thêm danh mục. Ảnh hàng: số ảnh (giữ file trừ khi --xoa-anh-hang)."""
    n = lambda xs: sum(apps.get_model(x).objects.count() for x in xs)  # noqa: E731
    shown = {x for _, xs in LABELS for x in xs}
    rest = sum(m.objects.count() for m in _order(labels(TX)) if m._meta.label not in shown)
    out = [[k, n(xs)] for k, xs in LABELS] + [['Khác (nháp, lệnh in, hỏi giá, duyệt…)', rest]]
    if all_:
        from catalog.models import Product
        from core.models import User
        out += [[k, n(xs)] for k, xs in LABELS2] + [['Tài khoản Nhân viên', User.objects.filter(role=STAFF).count()],
                                                     ['Ảnh hàng (file giữ lại)', sum(len(p.imgs or []) for p in Product.objects.only('imgs'))]]
    return out


def restore_costs():
    """Vốn đã bị phiếu nhập thử đổi → hoàn về giá trị trước phiếu nhập đầu tiên của từng hàng / loại (vốn nhập tay giữ nguyên). Trả số mã được hoàn."""
    from catalog.models import CostLog, Product, Variant
    first = {}
    for c in CostLog.objects.filter(src__startswith='Phiếu nhập').order_by('id'):
        first.setdefault((c.product_id, c.key), c.o)
    for (pid, key), o in first.items():
        if key:
            Variant.objects.filter(product_id=pid, key=key).update(cost=o)
        else:
            Product.objects.filter(pk=pid).update(cost_fix=o)
    return len(first)


def _rm(sub):
    d = os.path.join(settings.MEDIA_ROOT, sub)
    if os.path.isdir(d):
        shutil.rmtree(d, ignore_errors=True)


def _del(m, qs):
    me = [f for f in m._meta.fields if f.is_relation and f.related_model is m]  # cây tự trỏ (nhóm hàng, cha PROTECT con): xoá lá trước
    if not me:
        return qs.delete()[1].get(m._meta.label, 0)
    n, f = 0, me[0]
    while qs.exists():
        n += qs.exclude(pk__in=m.objects.exclude(**{f.name: None}).values(f.attname)).delete()[1].get(m._meta.label, 0)
    return n


def reset(all_, backup='', keep_seq=False, rm_pics=False):
    """Xoá trong một giao dịch; trả {tên bảng: số dòng đã xoá} để in / ghi nhật ký. File ảnh xoá sau khi giao dịch thành công."""
    from catalog.models import Product, Setting
    out = {}
    with transaction.atomic():
        out['vốn hoàn về trước phiếu nhập'] = restore_costs()
        for m in _order(labels(TX) | (labels(CAT) if all_ else set())):
            out[m.__name__] = _del(m, _qs(m, keep_seq))
        if all_:  # sau khi mọi phiếu / hoá đơn trỏ tới người dùng đã xoá (khoá ngoại PROTECT); máy quầy của họ xoá theo (CASCADE)
            from core.models import User
            out['Tài khoản Nhân viên'] = User.objects.filter(role=STAFF).delete()[1].get('core.User', 0)
        if not all_:
            Product.objects.update(cut=None)  # đoạn dở hàng cắt lẻ
            for p in Product.objects.exclude(pour=None):  # lít lon đang khui (đong lẻ)
                if (p.pour or {}).pop('open', None) is not None:
                    p.save(update_fields=['pour'])
            Setting.objects.filter(key='reprint').update(value=[])  # Cần in lại tem kệ
        from core.off import new_gen
        new_gen()  # OFF-1: máy giữ bản sao phải chép lại từ đầu
        from core.models import AuditLog
        AuditLog.objects.create(user=None, ip=None, action='resetall' if all_ else 'resetdata', obj=backup[:120], after=out)
    _rm('sc')  # ảnh phiếu sửa: phiếu đã xoá hết
    if all_ and rm_pics:
        _rm('sp')
        out['ảnh hàng'] = 'đã xoá file'
    return out


class Command(BaseCommand):
    help = 'Xoá giao dịch (resetdata) hoặc cả danh mục (resetall) đưa dữ liệu về như mới. Xem docstring / deploy/resetdata.sh'

    def __init__(self, *a, all_=False, **k):
        super().__init__(*a, **k)
        self.all_ = all_

    def add_arguments(self, p):
        p.add_argument('--da-sao-luu', default='', help='tên file sao lưu đã tạo (deploy/resetdata.sh); ghi vào nhật ký')
        p.add_argument('--khong-sao-luu', action='store_true', help='bỏ qua sao lưu (chỉ máy dùng thử, khi chắc chắn không cần khôi phục)')
        p.add_argument('--xac-nhan', default='', help=f'gõ "{CONFIRM}" (máy bán thật: "{CONFIRM_PROD}") để khỏi bị hỏi')
        p.add_argument('--xem-truoc', action='store_true', help='chỉ in số lượng sẽ xoá, không xoá gì')
        p.add_argument('--giu-so', action='store_true', help='số bill / phiếu chạy tiếp (mặc định về 1)')
        if self.all_:
            p.add_argument('--xoa-anh-hang', action='store_true', help='xoá luôn file ảnh hàng (mặc định giữ để nhập lại file Excel có cột Ảnh)')

    def handle(self, da_sao_luu, khong_sao_luu, xac_nhan, xem_truoc, giu_so, xoa_anh_hang=False, **_):
        prod = os.environ.get('SPOS_PROD') == '1'
        what = ('GIAO DỊCH + DANH MỤC (hàng, nhóm, thuộc tính, khách, NCC, nhà xe / thợ) + TÀI KHOẢN NHÂN VIÊN' if self.all_
                else 'GIAO DỊCH (hoá đơn, phiếu, sổ kho / quỹ / nợ, sửa chữa + ảnh, giao, kiểm kho, nhật ký, nháp, lệnh in)')
        keep = ('tài khoản Chủ / Người nhà, máy quầy, thông tin cửa hàng, máy in, khoá Print Agent' + ('' if xoa_anh_hang else ', file ảnh hàng') if self.all_
                else 'hàng, nhóm, ảnh hàng, khách, NCC, nhà xe / thợ, tài khoản, máy quầy, thông tin cửa hàng, máy in')
        self.stdout.write(('MÁY ĐANG BÁN THẬT (SPOS_PROD=1).\n' if prod else '') + f'Sắp xoá {what}:')
        for k, v in counts(self.all_):
            self.stdout.write(f'  {k}: {v}')
        self.stdout.write(f'Giữ: {keep}.\nSố bill / phiếu: ' + ('chạy tiếp (--giu-so).' if giu_so else 'về 1 (giữ số: --giu-so).'))
        if xem_truoc:
            self.stdout.write('Xem trước: không xoá gì.')
            return
        if prod and (khong_sao_luu or not da_sao_luu):
            raise CommandError('Máy bán thật: bắt buộc sao lưu trước — chạy qua deploy/resetdata.sh (không nhận --khong-sao-luu).')
        if not (da_sao_luu or khong_sao_luu):
            raise CommandError('Chưa sao lưu: chạy qua deploy/resetdata.sh (tự sao lưu rồi mới xoá), hoặc thêm --khong-sao-luu nếu chắc chắn.')
        if connection.vendor != 'postgresql' and not khong_sao_luu:
            self.stderr.write('Cảnh báo: không phải PostgreSQL, không có sao lưu tự động.')
        need = CONFIRM_PROD if prod else CONFIRM
        if (xac_nhan or input(f'Gõ đúng "{need}" để tiếp tục: ').strip()) != need:
            raise CommandError('Không đúng chữ xác nhận: không xoá gì.')
        out = reset(self.all_, da_sao_luu, giu_so, xoa_anh_hang)
        self.stdout.write(self.style.SUCCESS('Đã xoá xong:'))
        for k, v in out.items():
            self.stdout.write(f'  {k}: {v}')
        self.stdout.write('Các máy quầy: tải lại trang (Ctrl+Shift+R), xoá dữ liệu trang web để bỏ nháp cũ trong trình duyệt.')
