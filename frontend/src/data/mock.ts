/* Dữ liệu giả để dựng UI trước khi có backend. Chuyển từ docs/wireframes/_shared/mock.js. KHÔNG phải dữ liệu thật. */
import type { Addr, AttrDef, Category, Customer, Invoice, KRow, Link, PinnedSet, Product, Unit } from '../lib/types';
import { freeze } from '../lib/codes';
import { issue } from '../lib/bars';
import type { Bank } from '../lib/vietqr';

export const store = { name: 'Cửa hàng ngũ kim ABC', quay: 'Quầy 1', ca: 'Ca sáng · mở 07:50', user: 'Lan', pin: '1234' };
export const groups = ['Lẻ', 'Thợ', 'Đại lý'];
/* B1 · V6: phí giao theo khu vực (Chủ đặt; bản thật lưu cấu hình cửa hàng ở máy chủ, catalog.zones) */
/* DV-4 Mẫu in › Dịch vụ (máy chủ catalog.svcPrint): quy định BH chung · phí kiểm tra (món Sửa chữa) · how mien = miễn khi khách đồng ý sửa / them = thu thêm ·
   kh = không sửa được vẫn thu · phí BH (món Bảo hành). 0 = không thu */
export const svcp = { war: 'Không bảo hành khi rơi vỡ, vào nước, tự tháo. Hàng đã sửa được bảo hành sửa chữa 30 ngày kể từ ngày trả.', ck: 0, how: 'mien' as 'mien' | 'them', kh: false, bh: 0,
  rule: [30, 90, 15], ask: 7, last: 15, bo: 30, kt: 4 /* SCX-1 hạn kiểm tra (giờ) ·  DV-10C3 bổ sung: nhắc lấy lần cuối / gợi ý khách bỏ (ngày) ·  DV-C2 quy định giữ hàng [nhắc, thông báo cuối, xử lý sau] + nhắc hỏi hãng (ngày) */ };
export const zones: { n: string; fee: number }[] = [{ n: 'Nội ô', fee: 20000 }, { n: 'Xã lân cận', fee: 35000 }, { n: 'Huyện khác', fee: 60000 }];
export const settings = { allowNegative: true, roundMode: 'near' as const, roundStep: 1000 };
export const pointRule = { earnPer: 10000, valuePerPoint: 100 };

/* Nhóm hàng tối đa 3 cấp; hàng chỉ gắn vào nhóm lá */
export const cats: Category[] = [
  { id: 'dn', name: 'Điện nước', children: [{ id: 'dn-ong', name: 'Ống nhựa', cfg: { pre: 'phi|Ống PVC hệ mét' } }, { id: 'dn-van', name: 'Van & phụ kiện' }] },
  { id: 'oc', name: 'Ốc vít', children: [{ id: 'oc-inox', name: 'Inox', cfg: { sz: { k: ['M', 'dài'], need: 2, u: 'mm' } } }] },
  { id: 'dien', name: 'Điện', children: [{ id: 'dien-day', name: 'Dây điện' }, { id: 'dien-tb', name: 'Thiết bị' }] },
  { id: 'son', name: 'Sơn & hoá chất', cfg: { cost: 'cd', small: [{ at: 0.1, pct: 40 }, { at: 0.3, pct: 25 }, { at: 0.5, pct: 10 }] } },
  { id: 'khac', name: 'Khác' },
];

/* Bộ ghim bán theo mùa; enabled=false thì ẩn tab. Mục: 'p:hàng' | 'v:hàng|loại' | 'c:nhóm lá' (ITM-10) */
const pin = (id: string, name: string, enabled: boolean, ids: string[]): PinnedSet => ({ id, name, enabled, items: ids.map((i) => 'p:' + i), from: '', to: '', lunar: false });
export const pinned: PinnedSet[] = [
  pin('mua', 'Mùa mưa', true, ['ong', 'keo', 'bang', 'van', 'co']),
  pin('cuoi', 'Cuối năm xây dựng', true, ['son', 'oc', 'bl', 'day', 'combo', 'khoa']),
  pin('dien', 'Điện gia dụng', false, ['den', 'day']),
];
/* cấu hình cửa hàng (gốc kế thừa CAT-05): cách tính vốn, bảo hành mặc định */
export const shop = {
  cost: 'bq' as 'bq' | 'cd', war: 'Không',
  /* P23 mã chữ giá vốn: 2 bảng 10 chữ ứng 1…9 0 (Chủ đổi được), bảng đang dùng, làm tròn; nv = nhân viên ngoài được xem vốn dạng chữ. Hạn đổi / trả (P22) */
  cc: { codes: ['UDTQCXSHNO', 'FLKBVREGPZ'], use: 0, round: 'k1', nv: false } as { codes: string[]; use: number; round: 'k1' | 'k0' | 'full'; nv: boolean; show?: 'so' /* VON-1 mặc định hiện số */ },
  retDays: 7,
  /* BGL-1 hạn báo giá mặc định (Chủ đổi): tel = báo giá ĐT (0 hôm nay · 1 hết ngày mai · 3) · le = khách lẻ có tên · quen = quen / thợ / thầu · off = nhãn "hết hạn" còn hiện trên lưới (ngày) */
  bg: undefined as { tel?: number; le?: number; quen?: number; off?: number } | undefined,
  /* Lát P · P-2: chip Thương hiệu ảo ở hộp chọn loại (Cả dòng hàng); Chủ bật / tắt ở Thiết lập chung (T-1: mặc định bật) */
  brandChips: true as boolean,
  /* L7 (bước 8): đầu / cuối phiếu in — Chủ nhập ở Hệ thống › Mẫu in; trống thì in chữ mẫu */
  store: { name: '', addr: '', phone: '', foot: '', banks: import.meta.env.VITE_MOCK === '1' ? [{ bank: 'Vietcombank', no: '0071 0012 34567', name: 'NGUYEN VAN MINH', def: true }] : [] } as
    { name?: string; addr?: string; phone?: string; foot?: string; banks?: Bank[]; logo?: string; logoW?: 's' | 'm' | 'l'; fz?: Partial<Record<'K80' | 'A5' | 'A4', number>>; font?: string /* IN-C4 phông phiếu in; chưa chọn = Lexend */; hi?: Record<string, string> /* BKH-1 dòng chào khách lẻ theo loại phiếu */ }, /* Mẫu in · cỡ chữ + logo: logo PNG (data URL), cỡ logo, cỡ chữ theo khổ */ /* Thanh toán · QR: tài khoản nhận chuyển khoản (chỉ Chủ sửa; chỉ bản dữ liệu giả có 1 TK mẫu — bản thật không bao giờ có TK mẫu, tránh QR chuyển tiền nhầm) */
  hh: 0 as number | undefined, /* KH-1C5 % hoa hồng người giới thiệu (0 = tắt), chỉ Chủ đổi */
  gopct: undefined as number | undefined, /* LV % vốn hàng gõ tay (theo giá bán), chỉ Chủ đổi; máy chủ không gửi cho nhân viên ngoài · trống = 70 */
  kgShow: undefined as import('../lib/kg').KgShow | undefined, /* CN-1 hiện tổng cân nặng (Cài đặt, Chủ / Người nhà, chung mọi máy) */
  prioUp: undefined as boolean | undefined, /* UT-1 tìm: hàng có cờ ưu tiên lên trước khi khớp ngang nhau (thiếu = bật; Cài đặt, chung mọi máy) */
  lsMay: undefined as 'tem' | 'k80' | undefined, /* LS-1 tem gói khách lấy sau: máy in tem 50×30 (mặc định) / K80 — chung mọi máy (Cài đặt › Máy in) */
  bot: 1000 as number | undefined, /* Bớt lẻ: tự bớt số lẻ dưới mức này (0 / 500 / 1.000) */
};

/* Lát P · P-3: bộ so giá (Chủ đặt; máy chủ giữ ở cấu hình cmpSets). T-1: chưa có bộ nào */
export const cmpSets: { n: string; lines: string[] }[] = [];
export const kmSets: import('../lib/types').KmSet[] = []; /* KM-1 đợt 2 */
export const udSets: import('../lib/ud').UdSet[] = []; /* UD-1: chỉ Chủ / Người nhà nhận từ máy chủ */
/* GTH-1: nhóm thương hiệu Chủ / Người nhà đã bấm "Không trùng" (khoá = tên trong nhóm xếp, nối |) */
export const brNo: string[] = [];
export const links: Link[] = []; /* HH-7 hàng đi kèm (máy chủ gửi trong catalog) */

/* H2: 'pid|loại' đổi giá lẻ → Cần in lại tem kệ (máy chủ giữ; in tem kệ xong thì bỏ) */
export const reprint: string[] = [];
export const rpWhy: Record<string, string> = {}; /* TKM-1: lý do Cần in lại tem kệ do KM ('pid|' → chữ) */

/* INV-14: danh mục thuộc tính dùng chung (khai một lần; hàng chọn từ đây). values tự gom từ hàng + bộ mẫu ở cuối file */
export const attrDefs: AttrDef[] = [
  { key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', syn: ['phi', 'D'], values: [], alias: { '21': 'DN15', '27': 'DN20', '34': 'DN25', '42': 'DN32', '49': 'DN40', '60': 'DN50', '90': 'DN80' },
    presets: [{ n: 'Ống PVC hệ mét', vals: ['16', '21', '27', '34', '42', '49', '60', '76', '90'] }, { n: 'Ống dẻo', vals: ['12', '14', '16', '18', '20', '25', '30', '35', '40'] }] },
  { key: 'day', label: 'Độ dày (mm)', values: [] },
  { key: 'ren', label: 'Cỡ ren', values: [], presets: [{ n: 'Bu lông thông dụng', vals: ['M6', 'M8', 'M10', 'M12'] }] },
  { key: 'dai', label: 'Dài (mm)', values: [] },
  { key: 'cl', label: 'Chất liệu', values: [], codes: { 'Inox': 'IN', 'Thép mạ': 'TM' } },
  { key: 'mau', label: 'Màu', values: [], codes: { 'Trắng': 'TR', 'Đỏ': 'DO', 'Xanh': 'XA' } },
  { key: 'co', label: 'Cỡ lon', values: [] },
  /* Hồ sơ v4 · T-3: thuộc tính để thử Khung & giá theo dải (dây cuaro, bạc đạn theo số…) */
  { key: 'loai', label: 'Loại', values: [], presets: [{ n: 'Trơn / Răng', vals: ['Trơn', 'Răng'] }] },
  { key: 'ban', label: 'Bản', values: [], presets: [{ n: 'Bản thông dụng', vals: ['A', 'B', 'C', 'M'] }] },
  { key: 'soin', label: 'Số (inch)', kind: 'so', unit: 'inch', step: 1, values: [] },
];

type P0 = Omit<Product, 'costAt' | 'lastAt' | 'lastNcc' | 'brand'>;
const PCT = (money: number, at: number, base: number) => (money / (at * base) - 1) * 100; /* UOM-11: gõ tiền → % không làm tròn */
const raw: P0[] = [
  {
    id: 'ong', code: 'PVC-BM', name: 'Ống PVC Bình Minh', alias: 'ống bm', spec: 'dài 4 m', cat: 'dn-ong', line: 'Ống nước PVC', barcode: '893100000001',
    units: [{ n: 'cây', f: 1 }, { n: 'bó', f: 10, disc: 10.5 }, { n: 'thùng', f: 60, disc: 14.5 }], saleUnit: 'cây', buyUnit: 'thùng', warranty: 'Không', min: 10, /* Lát V: hàng nhiều loại giá gói = giá loại × hệ số − % (trước: giá cố định chung mọi cỡ) */
    costR: 0.7, lastR: 0.72, quoteR: 0.68, quoteNcc: 'Bình Minh đại lý · 02/10', base: 0, floor: 0, stock: 0,
    variants: {
      attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: ['9', '10', '11', '21', '27', '34', '42', '49', '60', '90'] }, { key: 'day', label: 'Độ dày (mm)', values: ['1.6', '1.8', '2.1'] }],
      price: {
        '9-1.6': 22000, '9-1.8': 25500, '9-2.1': 28600, '10-1.6': 25000, '10-1.8': 28800, '10-2.1': 32500,
        '11-1.6': 28000, '11-1.8': 32200, '11-2.1': 36400, '21-1.6': 38000, '21-1.8': 43700, '21-2.1': 49400,
        '27-1.6': 52000, '27-1.8': 59800, '27-2.1': 67600,
      },
      /* thiếu khoá = chưa có SKU (JIT chưa sinh) */
      stock: { '9-1.6': 120, '10-1.6': 64, '10-1.8': 20, '11-1.6': 120, '11-1.8': 3, '21-1.6': 64, '21-1.8': 48, '27-1.6': 12, '27-1.8': 0 },
      min: { '21-1.6': 50, '21-1.8': 30 },
    },
  },
  /* VAR-05: hàng 3 thuộc tính (giá, tồn sinh ở dưới) */
  { id: 'bl', code: 'BL-LG', name: 'Bu lông lục giác', alias: 'bulong', spec: 'kèm đai ốc + long đền', cat: 'oc-inox', barcode: '893100000013', base: 0, floor: 0, stock: 0,
    units: [{ n: 'con', f: 1 }, { n: 'bịch', f: 50 }], saleUnit: 'con', buyUnit: 'bịch', warranty: 'Không', costR: 0.6, lastR: 0.62, quoteR: 0.58, quoteNcc: 'Inox Việt · 30/09',
    variants: { attrs: [{ key: 'ren', label: 'Cỡ ren', values: ['M6', 'M8', 'M10'] }, { key: 'dai', label: 'Dài (mm)', values: ['20', '30', '50'] }, { key: 'cl', label: 'Chất liệu', values: ['Inox', 'Thép mạ'], codes: { 'Inox': 'IN', 'Thép mạ': 'TM' } }], price: {}, stock: {} } },
  /* PRL: cùng dòng hàng "Ống nước PVC", thuộc tính dùng chung phi × độ dày; thương hiệu là trường của hàng (giá, tồn sinh ở dưới) */
  { id: 'ong-hs', code: 'PVC-HS', name: 'Ống PVC Hoa Sen', alias: 'ống hs', spec: 'dài 4 m', cat: 'dn-ong', line: 'Ống nước PVC', barcode: '893100000021', base: 0, floor: 0, stock: 0,
    units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', warranty: 'Không', costR: 0.72, lastR: 0.74, quoteR: 0.7, quoteNcc: 'Hoa Sen NPP · 01/10',
    variants: { attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: [] }, { key: 'day', label: 'Độ dày (mm)', values: ['1.5', '1.8', '2.5', '3.0'] }], price: {}, stock: {} } },
  { id: 'ong-dh', code: 'PVC-DH', name: 'Ống PVC Đạt Hoà', alias: 'ống đh', spec: 'dài 4 m', cat: 'dn-ong', line: 'Ống nước PVC', barcode: '893100000022', base: 0, floor: 0, stock: 0,
    units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', warranty: 'Không', costR: 0.72, lastR: 0.74, quoteR: 0.7, quoteNcc: 'Đạt Hoà · 29/09',
    variants: { attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: [] }, { key: 'day', label: 'Độ dày (mm)', values: ['1.5', '2.0', '2.5'] }], price: {}, stock: {} } },
  { id: 'ong-st', code: 'PVC-ST', name: 'Ống PVC Stoman', alias: 'ống stoman', spec: 'dài 4 m', cat: 'dn-ong', line: 'Ống nước PVC', barcode: '893100000023', base: 0, floor: 0, stock: 0,
    units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', warranty: 'Không', costR: 0.72, lastR: 0.74, quoteR: 0.7, quoteNcc: 'Stoman VN · 30/09',
    variants: { attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: [] }, { key: 'day', label: 'Độ dày (mm)', values: ['1.6', '2.0', '3.0'] }], price: {}, stock: {} } },
  { id: 'oc', code: 'OC-M6-30', name: 'Ốc vít inox M6', alias: 'ốc 6ly', spec: 'M6 × 30 mm', sz: [6, 30], cat: 'oc-inox', barcode: '893100000002', base: 700, floor: 550, stock: 840,
    units: [{ n: 'con', f: 1 }, { n: 'bịch', f: 100, fixed: 60000 }], saleUnit: 'con', buyUnit: 'bịch', warranty: 'Không', costR: 0.55, lastR: 0.57, quoteR: 0.52, quoteNcc: 'Inox Việt · 30/09' },
  { id: 'day', code: 'DD-CV15', name: 'Dây điện đơn 1.5', alias: 'dây 1.5', spec: 'cuộn 100 m · cắt lẻ', cat: 'dien-day', barcode: '893100000003', base: 9500, floor: 9000, stock: 332,
    units: [{ n: 'm', f: 1 }], saleUnit: 'm', buyUnit: 'm', warranty: 'Không', remnants: [{ id: '#R-0123', len: 3.2 }, { id: '#R-0131', len: 0.9 }], costR: 0.88, lastR: 0.9, quoteR: 0.86, quoteNcc: 'Cadivi đại lý · 01/10' },
  { id: 'keo', code: 'KEO-PVC100', name: 'Keo dán ống PVC', alias: 'keo ống', spec: 'lon 100 g', cat: 'dn-van', barcode: '893100000004', base: 24000, floor: 20000, stock: 36,
    units: [{ n: 'lon', f: 1 }], saleUnit: 'lon', buyUnit: 'lon', warranty: 'Không', costR: 0.72, lastR: 0.75, quoteR: 0.7, quoteNcc: 'Tiền Phong · 29/09' },
  { id: 'bang', code: 'BKN-10', name: 'Băng keo non', alias: 'keo non', spec: 'cuộn 10 m', cat: 'dn-van', barcode: '893100000005', base: 6000, floor: 4500, stock: 200,
    units: [{ n: 'cuộn', f: 1 }], saleUnit: 'cuộn', buyUnit: 'cuộn', warranty: 'Không', tiers: { 'Lẻ': { 'cuộn': [{ min: 10, v: 5500, t: 'đ' }] }, 'Thợ': { 'cuộn': [{ min: 10, v: 5000, t: 'đ' }] }, 'Đại lý': { 'cuộn': [{ min: 10, v: 4500, t: 'đ' }] } },
    costR: 0.62, lastR: 0.64, quoteR: 0.6, quoteNcc: 'Phụ kiện Nam · 28/09' },
  { id: 'co', code: 'CO-PVC21', name: 'Co nối PVC Ø21', alias: 'co 21', spec: 'góc 90°', cat: 'dn-van', barcode: '893100000006', base: 3000, floor: 2200, stock: 500,
    units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', costR: 0.65, lastR: 0.67, quoteR: 0.63, quoteNcc: 'Bình Minh đại lý · 02/10' },
  { id: 'son', code: 'SON-CT18', name: 'Sơn chống thấm', alias: 'sơn ct', spec: 'thùng 18 L · d=1.3', cat: 'son', barcode: '893100000007', base: 1450000, floor: 1300000, stock: 9,
    units: [{ n: 'thùng', f: 1 }], saleUnit: 'thùng', buyUnit: 'thùng', warranty: 'Không', costR: 0.82, lastR: 0.84, quoteR: 0.8, quoteNcc: 'Kova · 03/10' },
  { id: 'combo', code: 'VS-COMBO', name: 'Bộ vòi sen (combo)', alias: 'vòi sen', spec: 'BOM 4 linh kiện', cat: 'dn-van', barcode: '893100000008', base: 390000, floor: 330000, stock: 6,
    units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ', buyUnit: 'bộ', warranty: 'Bộ 12 tháng · van 24 tháng', costR: 0.7, lastR: 0.72, quoteR: 0.68, quoteNcc: 'Caesar · 01/10' },
  { id: 'van', code: 'VAN-D21', name: 'Van khoá nước Ø21', alias: 'van 21', spec: 'đồng · Ø21', cat: 'dn-van', barcode: '893100000009', base: 65000, floor: 52000, stock: 0,
    units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: '6 tháng', costR: 0.68, lastR: 0.7, quoteR: 0.66, quoteNcc: 'Minh Hoà · 02/10' },
  { id: 'den', code: 'LED-9W', name: 'Bóng đèn LED 9W', alias: 'led 9w', spec: 'ánh sáng trắng', cat: 'dien-tb', barcode: '893100000010', base: 28000, floor: 22000, stock: 120,
    units: [{ n: 'cái', f: 1 }, { n: 'hộp', f: 10, fixed: 250000 }], saleUnit: 'cái', buyUnit: 'hộp', warranty: '12 tháng', costR: 0.65, lastR: 0.68, quoteR: 0.62, quoteNcc: 'Điện Quang · 30/09' },
  { id: 'khoa', code: 'KHOA-VT', name: 'Ổ khoá Việt Tiệp', alias: 'khoá vt', spec: 'loại thường', cat: 'khac', barcode: '893100000011', base: 85000, floor: 70000, stock: 14,
    units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: '12 tháng', costR: 0.74, lastR: 0.76, quoteR: 0.72, quoteNcc: 'Việt Tiệp · 25/09' },
  { id: 'cua', code: 'CUA-300', name: 'Lưỡi cưa sắt', alias: 'cưa sắt', spec: '300 mm', cat: 'khac', barcode: '893100000012', base: 15000, floor: 11000, stock: 60,
    units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', costR: 0.6, lastR: 0.62, quoteR: 0.58, quoteNcc: 'Dụng cụ Hoà · 20/09' },
  /* A7: hàng nhân viên tạo tại POS, chờ duyệt, chưa có vốn */
  { id: 'p-cho1', code: 'OLD-20', name: 'Ống luồn điện Ø20', alias: 'ống luồn', spec: 'dài 2,9 m', cat: 'dn-ong', barcode: '2000000000017', base: 12000, floor: 10000, stock: 40,
    units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '—', st: 'cho', by: 'Hùng · 06/10' },
  /* UOM-06..16 bán lượng nhỏ (hàng một đơn vị gốc lít / kg / m): xăng khai mốc bằng tiền (1 xị 10.000, ½ lít 18.000 → % không làm tròn),
     Bóng / Cứng PU theo mốc % của nhóm Sơn & hoá chất, ống dẻo khai riêng. VAR-10: sơn Kova Màu × Cỡ lon, đong lẻ từ thùng 18L đang khui */
  { id: 'xang', code: 'XT-20', name: 'Xăng thơm pha sơn', alias: 'xang thom', spec: 'can 20 lít', cat: 'son', barcode: '893100000101', base: 27000, floor: 24000, stock: 38.5,
    units: [{ n: 'lít', f: 1 }, { n: 'can', f: 20 }], saleUnit: 'lít', buyUnit: 'can', warranty: 'Không', costR: 0.7, lastR: 0.72, quoteR: 0.69, quoteNcc: '—',
    small: [{ at: 0.25, pct: PCT(10000, 0.25, 27000) }, { at: 0.5, pct: PCT(18000, 0.5, 27000) }] },
  { id: 'pu', code: 'PU-BONG', name: 'Bóng PU', alias: 'bong pu', spec: 'thùng 5 kg', cat: 'son', barcode: '893100000102', base: 180000, floor: 160000, stock: 12.4,
    units: [{ n: 'kg', f: 1 }, { n: 'thùng', f: 5 }], saleUnit: 'kg', buyUnit: 'thùng', warranty: 'Không', costR: 0.7, lastR: 0.72, quoteR: 0.69, quoteNcc: '—' },
  { id: 'pucung', code: 'PU-CUNG', name: 'Cứng PU', alias: 'cung pu', spec: 'thùng 5 kg', cat: 'son', barcode: '893100000103', base: 160000, floor: 140000, stock: 8,
    units: [{ n: 'kg', f: 1 }, { n: 'thùng', f: 5 }], saleUnit: 'kg', buyUnit: 'thùng', warranty: 'Không', costR: 0.7, lastR: 0.72, quoteR: 0.69, quoteNcc: '—' },
  { id: 'ongdeo', code: 'OD-16', name: 'Ống dẻo Ø16', alias: 'ong deo', spec: 'cuộn 50 m', cat: 'dn-ong', barcode: '893100000104', base: 12000, floor: 10000, stock: 150,
    units: [{ n: 'm', f: 1 }, { n: 'cuộn', f: 50 }], saleUnit: 'm', buyUnit: 'cuộn', warranty: 'Không', costR: 0.7, lastR: 0.72, quoteR: 0.69, quoteNcc: '—', small: [{ at: 0.3, pct: 20 }, { at: 0.5, pct: 10 }] },
  { id: 'sonkova', code: 'KV-NT', name: 'Sơn nước nội thất Kova', alias: 'son kova', spec: 'lon 1L · 5L · thùng 18L', cat: 'son', barcode: '893100000105', base: 0, floor: 0, stock: 0,
    units: [{ n: 'lon', f: 1 }], saleUnit: 'lon', buyUnit: 'lon', warranty: 'Không', costR: 0.7, lastR: 0.72, quoteR: 0.69, quoteNcc: '—',
    variants: { attrs: [{ key: 'mau', label: 'Màu', values: ['Trắng', 'Đỏ', 'Xanh'], codes: { 'Trắng': 'TR', 'Đỏ': 'DO', 'Xanh': 'XA' } }, { key: 'co', label: 'Cỡ lon', values: ['1L', '5L', '18L'] }],
      price: { 'Trắng-1L': 95000, 'Trắng-5L': 420000, 'Trắng-18L': 1080000, 'Đỏ-1L': 105000, 'Đỏ-18L': 1188000, 'Xanh-1L': 105000 },
      stock: { 'Trắng-1L': 12, 'Trắng-5L': 4, 'Trắng-18L': 2, 'Đỏ-1L': 6, 'Đỏ-18L': 2, 'Xanh-1L': 5 } },
    pour: { key: 'co', size: { '1L': 1, '5L': 5, '18L': 18 }, on: ['18L'], open: { 'Trắng-18L': 5, 'Đỏ-18L': 12.5 } }, small: [{ at: 0.25, pct: 40 }, { at: 0.5, pct: 25 }] },
];
/* giá + tồn hàng 3 thuộc tính (bu lông) và ống PVC các hãng; thiếu khoá tồn = chưa có SKU */
{
  const v = (id: string) => raw.find((p) => p.id === id)!.variants!;
  const b = v('bl'), SZ: Record<string, number> = { M6: 1200, M8: 1800, M10: 2600 }, LN: Record<string, number> = { 20: 1, 30: 1.2, 50: 1.6 }, MT: Record<string, number> = { 'Inox': 1, 'Thép mạ': 0.6 };
  let n = 0;
  for (const s of ['M6', 'M8', 'M10']) for (const l of ['20', '30', '50']) for (const m of ['Inox', 'Thép mạ']) {
    const k = `${s}-${l}-${m}`; b.price[k] = Math.round((SZ[s] * LN[l] * MT[m]) / 100) * 100; n++;
    if (k !== 'M10-20-Thép mạ' && k !== 'M6-50-Inox') b.stock[k] = [240, 180, 60, 4, 0, 120][n % 6];
  }
  /* giá Lẻ 1 cây dày mỏng nhất theo phi × hệ số hãng; bỏ vài tổ hợp để mỗi hãng có số độ dày khác nhau */
  const PH: Record<string, number> = { 21: 30000, 27: 42000, 34: 55000, 42: 72000, 49: 90000, 60: 115000, 90: 230000 };
  n = 0;
  for (const [id, f, phs] of [['ong', 1.15, ['34', '42', '49', '60', '90']], ['ong-hs', 1.05, ['21', '27', '34', '42', '49', '60', '90']], ['ong-dh', 0.98, ['21', '34', '42', '49', '60']], ['ong-st', 1.08, ['21', '27', '34', '42', '60', '90']]] as const) {
    const x = v(id), A = x.attrs;
    if (!A[0].values.length) A[0].values = [...phs];
    for (const ph of phs) A[1].values.forEach((d, j) => {
      const k = `${ph}-${d}`; n++; if (j && n % 5 === 0) return;
      x.price[k] = Math.round((PH[ph] * Math.pow(+d / +A[1].values[0], 0.9) * f) / 500) * 500; x.stock[k] = [64, 120, 30, 8, 45, 0, 200][n % 7];
    });
  }  /* Lát P2: dòng 3 thuộc tính × 2 hãng (bu lông), dòng 1 hãng (sơn: tự tách cột), phụ kiện Co / Tê / Nối × 2 hãng. Hàng là ví dụ, không cố định */
  const bl = raw.find((p) => p.id === 'bl')!; bl.line = 'Bu lông lục giác';
  const b2: P0 = JSON.parse(JSON.stringify(bl)); Object.assign(b2, { id: 'bl-tn', code: 'BL-TN', name: 'Bu lông lục giác Thép Nam', barcode: '893100000314', quoteNcc: '—' });
  for (const k of Object.keys(b2.variants!.price)) b2.variants!.price[k] = Math.round((b2.variants!.price[k] * (/Inox/.test(k) ? 0.95 : 1.08)) / 100) * 100;
  raw.push(b2);
  raw.find((p) => p.id === 'sonkova')!.line = 'Sơn nước nội thất';
  const F = (id: string, line: string, name: string, vals: string[], base: number): P0 => ({ id, code: id.toUpperCase(), name, alias: '', spec: 'PVC', cat: 'dn-van', line, barcode: '8931000003' + String(raw.length).padStart(2, '0'),
    base: 0, floor: 0, stock: 0, units: [{ n: 'cái', f: 1 }, { n: 'túi', f: 50 }], saleUnit: 'cái', buyUnit: 'túi', warranty: 'Không', costR: 0.66, lastR: 0.68, quoteR: 0.64, quoteNcc: '—',
    variants: { attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: [...vals] }], price: Object.fromEntries(vals.map((v, i) => [v, Math.round((base * Math.pow(1.35, i)) / 100) * 100])), stock: Object.fromEntries(vals.map((v, i) => [v, [80, 45, 0, 12][i % 4]])) } });
  raw.push(F('co-bm', 'Co PVC', 'Co PVC Bình Minh', ['21', '27', '34', '42'], 3000), F('co-st', 'Co PVC', 'Co PVC Stoman', ['21', '27', '34'], 3200),
    F('te-bm', 'Tê PVC', 'Tê PVC Bình Minh', ['21', '27', '34'], 4000), F('te-st', 'Tê PVC', 'Tê PVC Stoman', ['21', '27', '34', '42'], 3800),
    F('noi-bm', 'Nối PVC', 'Nối PVC Bình Minh', ['21', '27', '34'], 2500), F('noi-st', 'Nối PVC', 'Nối PVC Stoman', ['21', '27'], 2400));
  /* POS đợt 3 · Đ3-2 bán theo dải: Dây cuaro Loại × Bản × Số (thuộc tính kiểu Số), giá sinh từ Khung & giá (như lib/khung.ts kPrice). Hàng là ví dụ */
  const KH: KRow[] = [{ b: 'Trơn|A', f: 20, t: 30, how: 'soi', amt: 25000 }, { b: 'Trơn|A', f: 31, t: 60, how: 'so', amt: 900 }, { b: 'Trơn|B', f: 20, t: 60, how: 'so', amt: 1100 },
    { b: 'Răng|B', f: 20, t: 29, how: 'soi', amt: 40000 }, { b: 'Răng|B', f: 30, t: 39, how: 'soi', amt: 45000 }, { b: 'Răng|B', f: 40, t: 60, how: 'so', amt: 1300 }];
  const cu: P0 = { id: 'cuaro', code: 'CR-BD', name: 'Dây cuaro Bando', alias: 'dây curoa', spec: 'dây đai thang', cat: 'khac', barcode: '893100000401', base: 0, floor: 0, stock: 0,
    units: [{ n: 'sợi', f: 1 }], saleUnit: 'sợi', buyUnit: 'sợi', warranty: 'Không', costR: 0.65, lastR: 0.67, quoteR: 0.63, quoteNcc: '—',
    variants: { attrs: [{ key: 'loai', label: 'Loại', values: ['Trơn', 'Răng'] }, { key: 'ban', label: 'Bản', values: ['A', 'B'] }, { key: 'soin', label: 'Số (inch)', kind: 'so', values: [], kh: { rnd: 1000, rows: KH } }], price: {}, stock: {} } };
  KH.forEach((r, j) => { for (let n = r.f; n <= r.t; n++) {
    const k = r.b.replace('|', '-') + '-' + n, V = cu.variants!; V.price[k] = r.how === 'soi' ? r.amt : Math.ceil((n * r.amt) / 1000) * 1000; V.stock[k] = [5, 0, 3, 8, 2, 12][(n + j) % 6];
    if (!V.attrs[2].values.includes(String(n))) V.attrs[2].values.push(String(n));
  } });
  Object.assign(cu.variants!.stock, { 'Răng-B-52': 0, 'Răng-B-51': 2, 'Răng-B-53': 4, 'Trơn-B-52': 5, 'Trơn-A-52': 3 });
  raw.push(cu);
}
/* ngày cập nhật giá vốn, ngày + NCC của lần nhập gần nhất · thương hiệu (trường của hàng) */
const D: Record<string, [string, string, string]> = {
  ong: ['02/10', '28/09', 'Bình Minh đại lý'], 'ong-hs': ['01/10', '27/09', 'Hoa Sen NPP'], 'ong-dh': ['29/09', '20/09', 'Đạt Hoà'], 'ong-st': ['30/09', '24/09', 'Stoman VN'], bl: ['30/09', '25/09', 'Inox Việt'], oc: ['30/09', '25/09', 'Inox Việt'], day: ['01/10', '27/09', 'Cadivi đại lý'], keo: ['29/09', '22/09', 'Tiền Phong'],
  bang: ['28/09', '22/09', 'Phụ kiện Nam'], co: ['02/10', '28/09', 'Bình Minh đại lý'], son: ['03/10', '30/09', 'Kova'], combo: ['01/10', '20/09', 'Caesar'],
  van: ['02/10', '18/09', 'Minh Hoà'], den: ['30/09', '26/09', 'Điện Quang'], khoa: ['25/09', '10/09', 'Việt Tiệp'], cua: ['20/09', '05/09', 'Dụng cụ Hoà'], 'p-cho1': ['—', '—', ''],
  xang: ['01/10', '28/09', 'Hoá chất Nam'], pu: ['01/10', '28/09', 'Hoá chất Nam'], pucung: ['01/10', '28/09', 'Hoá chất Nam'], ongdeo: ['01/10', '28/09', 'Bình Minh đại lý'], sonkova: ['03/10', '30/09', 'Kova'],
  'bl-tn': ['30/09', '25/09', 'Thép Nam'], 'co-bm': ['01/10', '28/09', '—'], 'co-st': ['01/10', '28/09', '—'], 'te-bm': ['01/10', '28/09', '—'], 'te-st': ['01/10', '28/09', '—'], 'noi-bm': ['01/10', '28/09', '—'], 'noi-st': ['01/10', '28/09', '—'], cuaro: ['01/10', '28/09', 'Bando NPP'],
};
const BRAND: Record<string, string> = { ong: 'Bình Minh', 'ong-hs': 'Hoa Sen', 'ong-dh': 'Đạt Hoà', 'ong-st': 'Stoman', bl: 'Inox Việt', oc: 'Inox Việt', day: 'Cadivi', keo: 'Tiền Phong', bang: 'Phụ kiện Nam',
  co: 'Bình Minh', son: 'Kova', combo: 'Caesar', van: 'Minh Hoà', den: 'Điện Quang', khoa: 'Việt Tiệp', cua: 'Dụng cụ Hoà', 'p-cho1': '', xang: '', pu: '', pucung: '', ongdeo: '', sonkova: 'Kova',
  'bl-tn': 'Thép Nam', 'co-bm': 'Bình Minh', 'co-st': 'Stoman', 'te-bm': 'Bình Minh', 'te-st': 'Stoman', 'noi-bm': 'Bình Minh', 'noi-st': 'Stoman', cuaro: 'Bando' };
const SHELF: Record<string, string> = { ong: 'Kệ A1 · dãy ống', 'ong-hs': 'Kệ A1 · dãy ống', 'ong-dh': 'Kệ A1 · dãy ống', 'ong-st': 'Sân sau · giá ống dài', oc: 'Kệ B2', bl: 'Kệ B3 · hộc bu lông', day: 'Kệ C1 · giá cuộn', keo: 'Kệ A3', bang: 'Kệ A3', co: 'Kệ A2', son: 'Kho sau · pallet 2', combo: 'Kệ A4', van: 'Kệ A2', den: 'Kệ C3', khoa: 'Kệ D1', cua: 'Kệ D2' };
const MIN: Record<string, number> = { keo: 40, van: 5, son: 10 };
/* ITM-17: dữ liệu cũ = mọi hàng có đủ nhóm Thợ / Đại lý / Nhân viên theo hệ số gợi ý ({}), giá POS giữ như trước */
export const products: Product[] = raw.map((p) => ({
  st: 'ban', min: MIN[p.id] ?? 0, shelf: SHELF[p.id] ?? '', costMode: '', imgs: [], warrantyOwn: p.warranty !== 'Không', ser: false,
  cut: p.remnants ? { roll: 100, keep: 1 } : null, gp: { 'Thợ': {}, 'Đại lý': {}, 'Nhân viên': {} },
  ...p, brand: BRAND[p.id], costAt: D[p.id][0], lastAt: D[p.id][1], lastNcc: D[p.id][2],
}));
/* HHM-1 B1: dữ liệu mẫu như sau bước chuyển — đơn vị phụ chưa có giá riêng / % giảm / giá nhóm → "= giá chính × hệ số" */
const markMul = (us?: Unit[]) => us?.forEach((u, i) => { if (i && u.f !== 1 && !u.w && !u.fixed && !u.disc && !Object.values(u.gp ?? {}).some(Boolean)) u.mul = true; });
for (const p of products) { markMul(p.units); for (const o of Object.values(p.variants?.ov ?? {})) markMul([p.units[0], ...(o.us ?? [])]); }
/* giá trị dùng chung = giá trị các hàng đang dùng + bộ mẫu */
for (const a of attrDefs) {
  const used = products.flatMap((p) => p.variants?.attrs.find((x) => x.key === a.key)?.values ?? []), pre = (a.presets ?? []).flatMap((x) => x.vals);
  a.values = [...new Set([...used, ...pre])].sort((x, y) => x.localeCompare(y, 'vi', { numeric: true }));
}
freeze(attrDefs, products.map((p) => p.variants?.attrs ?? [])); /* Lát 0 T-2: SKU dữ liệu mẫu giữ như cũ */
/* H7 / H8: Mã số theo thứ tự, mã vạch hãng của hàng một loại giữ (mã 20… máy cấp trước đây bỏ), Ống PVC có ví dụ mã hãng theo loại + đơn vị bó; rồi cấp mã tự sinh 828 */
for (const p of products) {
  p.bars = p.barcode && !p.variants && !/^20\d{11}$/.test(p.barcode) ? [{ c: p.barcode, u: p.units[0].n, k: '', src: 'hang' }] : [];
  if (p.id === 'ong') p.bars.push({ c: '8936012345671', u: 'cây', k: '21-1.6', src: 'hang' }, { c: '8936012345688', u: 'bó', k: '21-1.6', src: 'hang' });
  issue(p, products);
}
/* HH-6 (dữ liệu giả): mốc đổi giá / phiếu nhập / ngày tạo — vài hàng cũ chưa có mốc giá ("—") */
{ const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
  products.forEach((p, i) => { if (i % 5 !== 3) p.pAt = ago([400, 245, 95, 30, 5][i % 5]); p.inAt = ago([3, 12, 40, 60, 95][i % 5]); p.made = ago(100 + i * 30); }); }

const noOpts = { oldDebt: false, newDebt: false, curDebt: false, earn: false, curPts: false };
/* type: 'than' (thân thiết; member = khách thành viên) · 'nv' · 'walk' (khách mua nhanh, không lưu hồ sơ) */
export const customers: Customer[] = [
  { id: 'c1', name: 'Anh Tùng – thợ điện', type: 'than', member: true, group: 'Thợ', phone: '0903 *** 412', phoneLabel: 'Chủ thầu', phones: [{ n: '0903 *** 412', lb: 'Chủ thầu' }, { n: '0912 *** 588', lb: 'Kế toán', nm: 'Cô Hạnh' }, { n: '0938 *** 761', lb: 'Vợ' }], debt: 3800000, limit: 10000000, points: 340,
    notes: [{ pid: 'ong', level: 'warn', text: 'Lấy loại 2, giao kèm co nối.', by: 'Hùng · 12/09' }, { pid: 'oc', level: 'normal', text: 'Đếm đủ, không ra lẻ.', by: 'Lan · 03/09' },
      { pid: 'bl', vid: 'M8-30-Inox', level: 'warn', text: 'Chỉ lấy inox 304, không lấy 201.', by: 'Lan · 02/10' }, { pid: 'ong', at: { i: 0, v: '27' }, level: 'normal', text: 'Ø27: giao kèm măng sông.', by: 'Hùng · 20/09' }],
    /* Hỗ trợ giá v2: khung giá lúc bán (k), % giảm cả bill (bd), số HĐ, nhóm giá HĐ; lần bán không có k = hoá đơn cũ "chưa rõ khung" */
    pm: { 'ong|21-1.6|cây': [{ p: 35000, d: '01/10', at: '2026-10-01', q: 10, c: 25300, g: 'Thợ', k: { t: 'nhom', g: 'Thợ' }, bd: 3, hd: '25100107' },
      { p: 36100, d: '12/09', at: '2026-09-12', q: 5, c: 25300, g: 'Thợ', k: { t: 'tay', g: 'Thợ', lp: 37000 }, hd: '25091203' },
      { p: 34500, d: '25/08', at: '2026-08-25', q: 20, c: 24800, g: 'Thợ', k: { t: 'bac', g: 'Thợ', min: 20 }, hd: '25082511' }, { p: 36000, d: '28/05', at: '2026-05-28', q: 4, c: 24000, hd: '25052802' }],
      'oc||con': [{ p: 620, d: '12/09', at: '2026-09-12', q: 200, c: 380, g: 'Lẻ', k: { t: 'nhom', g: 'Lẻ' }, hd: '25091203' }, { p: 650, d: '03/09', q: 100, c: 370 }], 'bang||cuộn': [{ p: 5200, d: '01/10', q: 10, c: 3700 }],
      'keo||lon': [{ p: 22000, d: '20/09', at: '2026-09-20', q: 6, c: 16200, g: 'Thợ', k: { t: 'tay', g: 'Thợ', lp: 23100 }, hd: '25092004' }, { p: 23100, d: '06/08', at: '2026-08-06', q: 12, c: 16200, g: 'Thợ', k: { t: 'nhom', g: 'Thợ' }, hd: '25080609' }],
      'co||cái': [{ p: 2800, d: '28/09', q: 40, c: 1950 }], 'den||cái': [{ p: 26000, d: '15/09', q: 12, c: 18800 }], 'day||m': [{ p: 9000, d: '22/09', q: 50, c: 8400 }],
      'son||thùng': [{ p: 1380000, d: '10/09', q: 2, c: 1240000 }], 'van||cái': [{ p: 44000, d: '05/09', q: 3, c: 41000 }] },
    billOpts: { ...noOpts, earn: true, curPts: true } },
  { id: 'c2', name: 'Anh Tùng Nguyễn', type: 'than', member: false, group: 'Đại lý', phone: '0912 *** 077', phoneLabel: 'Kế toán', debt: 5000000, limit: 5000000, points: 0, notes: [], billOpts: noOpts },
  { id: 'c3', name: 'Hùng (nhân viên)', type: 'nv', member: false, group: 'Nhân viên', phone: '0977 *** 005', debt: 350000, limit: 2000000, points: 0, notes: [], billOpts: noOpts },
  { id: 'c4', name: 'Chú Ba', type: 'than', member: false, group: 'Lẻ', phone: '0933 *** 118', debt: 0, limit: 3000000, points: 0, notes: [],
    pm: { 'bang||cuộn': [{ p: 5500, d: '08/09', q: 4 }] }, billOpts: noOpts },
  { id: 'v1', name: 'Chị Hạnh · 0987 *** 321', type: 'than', member: false, group: 'Lẻ', phone: '0987 *** 321', debt: 0, limit: 0, points: 0, notes: [], billOpts: noOpts },
];
export const walk: Customer = { id: 'walk', name: 'Khách mua nhanh', type: 'walk', member: false, group: 'Lẻ', phone: '', debt: 0, limit: 0, points: 0, notes: [], billOpts: noOpts };

export const drivers = [{ id: 'd1', name: 'Hùng', kind: 'Nhân viên' }, { id: 'd2', name: 'Anh Sáu · 59A-123.45', kind: 'Xe ngoài' }];
/* last: dd/mm lần dùng cuối */
export const addrs: Record<string, Addr[]> = {
  c1: [
    { addr: 'Công trình 45 Nguyễn Thị Thập, Q.7', recv: 'Anh Tùng', phone: '0903 000 412', fee: 40000, last: '01/10' },
    { addr: '12 Lê Lợi, P.Bến Nghé, Q.1', recv: 'Chị Hoa (vợ)', phone: '0903 111 222', fee: 30000, last: '12/09' },
  ],
  c4: [{ addr: 'Quán cà phê Ba, 8 Trần Phú, Q.5', recv: 'Chú Ba', phone: '0933 000 118', fee: 25000, last: '20/09' }],
};

/* P10 hoá đơn mẫu (chỉ bản dữ liệu giả): hôm nay + các ngày trước, để thử tìm theo khách và đổi / trả */
export const hist0: Invoice[] = [
  { no: '25091512', day: 25, time: '15:20', cid: 'c1', name: 'Anh Tùng – thợ điện', group: 'Thợ', by: 'Hùng', pay: 'Ghi nợ 410.000', lines: [{ pid: 'ong', vid: '21-1.6', unit: 'cây', qty: 10, total: 342000 }, { pid: 'keo', vid: null, unit: 'lon', qty: 3, total: 68000 }] },
  { no: '25092804', day: 12, time: '10:05', cid: 'c4', name: 'Chú Ba', group: 'Lẻ', by: 'Lan', pay: 'Tiền mặt', lines: [{ pid: 'bang', vid: null, unit: 'cuộn', qty: 5, total: 27500 }] },
  { no: '25100503', day: 5, time: '16:40', cid: 'c2', name: 'Anh Tùng Nguyễn', group: 'Đại lý', by: 'Lan', pay: 'Chuyển khoản', lines: [{ pid: 'den', vid: null, unit: 'cái', qty: 10, total: 250000 }] },
  { no: '25100811', day: 2, time: '09:12', cid: 'walk', name: 'Khách mua nhanh', group: 'Lẻ', by: 'Lan', pay: 'Tiền mặt', given: { cash: 100000, notes: { 50000: 2 }, change: 52000 }, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 2, total: 48000 }] },
  { no: '25100608', day: 0, time: '08:12', cid: 'c4', name: 'Chú Ba', group: 'Lẻ', by: 'Lan', pay: 'Tiền mặt', lines: [{ pid: 'bang', vid: null, unit: 'cuộn', qty: 10, total: 55000 }] },
  { no: '25100609', day: 0, time: '08:40', cid: 'c1', name: 'Anh Tùng – thợ điện', group: 'Thợ', by: 'Lan', pay: 'Tiền mặt 150.000 · Ghi nợ 87.500', lines: [{ pid: 'ong', vid: '21-1.6', unit: 'cây', qty: 5, total: 180500 }, { pid: 'co', vid: null, unit: 'cái', qty: 20, total: 57000 }] },
];

/* PERF-1: số phiên bản danh mục — tăng khi hàng được sửa / nhận từ máy chủ (lib/sync.ts); bộ nhớ đệm chuỗi tìm (POS) theo số này */
let ver = 0;
export const catVer = () => ver, bumpCat = () => { ver++; };
/* PERF-1: chỉ mục mã → vị trí (20.000 mã: find từng lần quá chậm). Mảng products bị sửa tại chỗ (thêm / xoá / thay) → kiểm lại vị trí, lệch thì lập lại */
let IX = new Map<string, number>();
export const byId = (id: string): Product => {
  let i = IX.get(id);
  if (i === undefined || products[i]?.id !== id) { IX = new Map(products.map((x, j) => [x.id, j])); i = IX.get(id); }
  const p = i === undefined ? undefined : products[i];
  if (!p) throw new Error('Không có hàng ' + id);
  return p;
};

/* e2e bản dữ liệu giả (gop.mjs): đưa hàng mẫu vào danh mục; chỉ có khi VITE_MOCK=1 */
if (import.meta.env.VITE_MOCK === '1' && typeof window !== 'undefined') (window as unknown as { __spos: unknown }).__spos = { products, settings };

/* Người dùng 2026-11-28: màn đăng nhập / chép Zalo / phiếu thu nợ hiện "Cửa hàng ngũ kim ABC" (tên mẫu) → tên thật ở Mẫu in › Thông tin cửa hàng.
   Màn đăng nhập (chưa tải danh mục) dùng tên đã nhớ trên máy này lần trước; bản dữ liệu giả giữ tên mẫu. */
export const shopName = () => {
  if (import.meta.env.VITE_MOCK === '1') return store.name;
  let n = shop.store?.name ?? '';
  try { if (n) localStorage.setItem('spos.shopname', n); else n = localStorage.getItem('spos.shopname') ?? ''; } catch { /* máy chặn lưu */ }
  return n;
};
