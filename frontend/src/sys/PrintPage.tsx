/* Hệ thống › Mẫu in · máy in (PRT-11..13, wireframe duyệt: docs/wireframes/mau-in.html): mọi mẫu × 3 khổ, khổ mặc định, khối hiển thị áp chung.
   Bước 8: nhóm Thiết lập chung (Thông tin cửa hàng · Máy in) đứng đầu cột trái, nhân viên ngoài không thấy (sys/PrintSetup.tsx). */
import { KeysBtn } from '../ui/Keys';
import { Menu, Printer, ShoppingCart } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { shop } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import { priceLines, prlTable } from '../lib/variant';
import { prlDoc } from '../pos/PriceListModal';
import { docDM, docPC, docPN, docRecon, pur0 } from '../lib/pur';
import { products } from '../data/mock';
import { totals } from '../lib/pricing';
import type { Customer, Invoice } from '../lib/types';
import type { Receipt } from '../pos/PayModal';
import { billDoc, debtDoc, depDoc, invDoc, pickDoc, shipDoc, tmpDoc, warDoc } from '../pos/prdocs';
import { carry, sampleBill } from '../pos/usePos';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { agentChip, PrinterPanel, PRN0, ShopPanel, type PrnState } from './PrintSetup';
import { SvcPanel } from './SvcPanel';
import { DEF, FZS, loadCfg, OPT, optsOf, PrintModal, saveCfg, Sheet, SIZES, type Col, type PrintDoc, type Size } from '../ui/Print';

const D0 = '07/10/2026 09:30';
/* hàng mẫu cố định: bản máy chủ thật có danh mục của tiệm, không có hàng mẫu (co, van…) → không đọc danh mục (trước đây trang trắng "Không có hàng co") */
const S: Record<string, [string, string, string]> = { ong: ['Ống PVC Bình Minh', 'dài 4 m', 'cây'], co: ['Co nối PVC Ø21', 'góc 90°', 'cái'], keo: ['Keo dán ống PVC', 'lon 100 g', 'lon'],
  bang: ['Băng keo non', 'cuộn 10 m', 'cuộn'], van: ['Van khoá nước Ø21', 'đồng · Ø21', 'cái'] };
const ln = (pid: string, vid: string | null, qty: number, unit: string, price: number, ex: Record<string, string | number> = {}) =>
  ({ name: S[pid][0] + (vid ? ' Ø' + vid.replace('-', '/') : ''), sub: S[pid][1], q: `${qty} ${unit}`, price, amt: Math.round(qty * price), l80: `${qty} ${unit} × ${fmt(price)}`, ...ex });
/* mẫu dựng từ dữ liệu giả Mua hàng / Bảng giá: thiếu hàng mẫu thì hiện bản giữ chỗ, không làm sập trang */
const safe = (f: () => PrintDoc, type: string, title: string, def: Size): PrintDoc => {
  try { return f(); } catch { return { type, title, def, opts: ['notes', 'store'], notes: 'Xem trước mẫu này cần hàng mẫu (chỉ có ở bản dữ liệu giả). Phiếu thật vẫn in đúng mẫu.' }; }
};
/* người dùng 2026-10-31 "xem trước cho khớp": phiếu bán hàng / giao / thu nợ / cọc dựng bằng ĐÚNG hàm in thật (pos/prdocs.ts) từ một bill mẫu,
   hàng lấy từ danh mục của tiệm; danh mục trống thì dùng phiếu giữ chỗ (safe) */
const CUST = { id: 'mau', name: 'Anh Tùng – thợ điện', type: 'than', member: true, group: 'Thợ', phone: '0903 412 555', debt: 3800000, limit: 10000000, points: 340, notes: [],
  billOpts: { oldDebt: true, newDebt: true, curDebt: true, earn: true, curPts: true } } as unknown as Customer;
const rcpt = (ship = false, dl = ship): Receipt => { /* dl: bill có giao trả tiền mặt (mẫu Bill khách, IN-2) */
  const ok = products.filter((p) => !p.variants && p.units?.length), w = products.find((p) => p.units?.length && p.warranty && p.warranty !== 'Không'); /* có món bảo hành: xem trước dòng BH */
  const ps = [...ok.filter((p) => p !== w).slice(0, 2), ...(w ? [w] : ok.slice(2, 3))];
  if (!ps.length) throw new Error('chưa có hàng');
  const b = sampleBill(); b.cust = CUST; b.group = 'Thợ';
  b.lines = ps.map((p, i) => carry({ pid: p.id, vid: p.variants ? Object.keys(p.variants.stock)[0] ?? null : null, unit: p.saleUnit, qty: [10, 20, 2][i] }));
  b.note = 'Giao trước 17h.';
  if (dl) b.delivery = { on: true, name: 'Anh Tùng', phone: '0903 412 555', addr: 'Công trình 45 Nguyễn Thị Thập, P. Tân Phú, Q.7', note: 'Gọi trước khi giao.', driver: '', fee: 30000, feeBy: 'Khách', cod: ship, when: new Date().toLocaleDateString('sv') + ' 14:30', drvName: 'Anh Sáu · 0908 111 222' };
  const need = totals(b).grand, cod = ship ? need : 0, cash = ship ? 0 : Math.ceil(need / 100000) * 100000;
  return { no: 'HD000712', bill: b, need, diff: 0, pay: { cash, ck: 0, card: 0, salary: 0, debt: 0, cod } as Receipt['pay'], change: cash - need + cod, earn: 45, ptsUsed: 0,
    opts: { oldDebt: true, newDebt: true, curDebt: true, earn: true, curPts: true }, docs: '', notes: {}, given: !ship } as Receipt;
};
const invOf = (): Invoice => { const r = rcpt(); return { no: r.no, day: 0, time: '09:30', cid: 'mau', name: CUST.name, group: 'Thợ', by: 'Lan', pay: 'Tiền mặt ' + r.need.toLocaleString('vi-VN'), pays: r.pay, given: r.pay.cash ? { cash: r.pay.cash, notes: {}, change: r.change } : null,
  lines: r.bill.lines.map((l) => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, total: Math.round(r.need / r.bill.lines.length) })), note: r.bill.note } as Invoice; };
const SALE = [ln('ong', '21-1.6', 10, 'cây', 36100), ln('co', null, 20, 'cái', 2850), ln('keo', null, 2, 'lon', 22800)];
const cSale: Col[] = [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'price', t: 'Đơn giá', m: true }, { k: 'amt', t: 'Thành tiền', m: true, tot: true }];
const sum = SALE.reduce((s, l) => s + l.amt, 0);
const KH: NonNullable<PrintDoc['parties']> = [['Khách', 'Anh Tùng – thợ điện'], ['SĐT', '0903 *** 412', 'ph'], ['Thu ngân', 'Lan · Quầy 1']];
const debt = { id: 'debt' as const, title: 'Công nợ · điểm (theo ý khách, PRT-01..03)', kv: [['Nợ cũ', 3800000], ['Nợ hiện tại', 3800000], ['Điểm bill này', 45], ['Điểm hiện tại', 385]] as [string, number][] };
const bill: PrintDoc = { type: 'Bill khách', title: 'HOÁ ĐƠN BÁN HÀNG', no: '25100712', date: D0, def: 'K80', opts: ['sub', 'notes', 'debt', 'store', 'warl', 'ph', 'pv'], war: ['BH Bóng LED bulb 9W: 12 tháng'], parties: KH, cols: cSale, lines: SALE, totals: [['Tạm tính', sum], ['Giảm giá', -6000], ['TỔNG', sum - 6000, 'big'], ['Tiền mặt (đưa 500.000)', sum - 6000], ['Thối lại', 500000 - sum + 6000]], blocks: [debt], notes: 'Giao trước 17h.', get foot() { return shop.store?.foot || 'Cảm ơn quý khách! Đổi trả trong 7 ngày kèm hoá đơn.'; } };

/* [nhóm, tên, mẫu] · khổ mặc định theo bảng PRT-12 trong brd.md */
const T: [string, string, () => PrintDoc][] = [
  ['Bán hàng', 'Bill khách', () => safe(() => billDoc(rcpt(false, true)), 'Bill khách', 'HOÁ ĐƠN BÁN HÀNG', 'K80')],
  ['Bán hàng', 'Bill tạm (phiếu tạm tính)', () => safe(() => tmpDoc(rcpt().bill), 'Bill tạm', 'TẠM TÍNH – CHƯA THANH TOÁN', 'K80')],
  ['Bán hàng', 'Bản in lại', () => safe(() => ({ ...invDoc(invOf()), foot: '*** BẢN IN LẠI lần 2 · 07/10 10:02 · Lan ***' }), 'Bản in lại', 'HOÁ ĐƠN BÁN HÀNG', 'K80')],
  ['Bán hàng', 'Phiếu đổi/trả hàng', () => ({ type: 'Phiếu đổi/trả', title: 'PHIẾU TRẢ HÀNG', no: 'TH-0004', date: D0, def: 'K80', opts: ['sub', 'notes', 'sign', 'store'], parties: [['Theo hoá đơn', '25100609'], ['Khách', 'Anh Tùng – thợ điện'], ['Lý do', 'Dư hàng']], cols: cSale, lines: [ln('co', null, 5, 'cái', 3000, { l80: '5 cái × 3.000 (giá tính lại theo bậc)' })], totals: [['Giá trị trả', 15000], ['Phần giữ lại tính lại giá (CRM-05)', -1500], ['HOÀN KHÁCH', 13500, 'big']], signs: ['Khách', 'Thu ngân'] })],
  ['Bán hàng', 'Phiếu thu nợ', () => debtDoc({ no: 'PT000010', at: D0, how: 'Tiền mặt 1.500.000', alloc: [{ no: 'HD000301', amt: 1200000, left: 0 }, { no: 'HD000405', amt: 300000, left: 600000 }], disc: 0, rest: 0, over: 'credit', before: 3800000 }, { ...CUST, debt: 2300000 })],
  ['Bán hàng', 'Bảng giá tư vấn (theo dòng hàng)', () => safe(() => prlDoc(prlTable({ line: priceLines()[0] }, 'Lẻ')!, { group: 'Lẻ' }) /* xem trước: dòng hàng đầu tiên có bảng giá (không ghi cứng hàng ví dụ) */, 'Bảng giá tư vấn', 'BẢNG GIÁ', 'A4')],
  ['Bán hàng', 'Phiếu kết ca (khi bật ca)', () => ({ type: 'Phiếu kết ca', title: 'PHIẾU KẾT CA', no: 'Ca sáng 07/10', date: '07:50 → 14:05', def: 'K80', opts: ['notes', 'sign', 'store'], parties: [['Thu ngân', 'Lan · Quầy 1'], ['Tiền đầu ca', '1.000.000']], cols: [{ k: 'name', t: 'Khoản', main: true }, { k: 'n', t: 'Số phiếu', r: true }, { k: 'amt', t: 'Số tiền', m: true, tot: true }], lines: [{ name: 'Bán · tiền mặt', n: 18, amt: 6420000, l80: '18 phiếu' }, { name: 'Bán · chuyển khoản', n: 7, amt: 3150000, l80: '7 phiếu' }, { name: 'Thu nợ', n: 2, amt: 1500000, l80: '2 phiếu' }, { name: 'Chi (trả NCC, phí xe)', n: 2, amt: -1050000, l80: '2 phiếu' }], totals: [['Tiền mặt phải có', 7870000], ['Tiền đếm thực', 7850000], ['CHÊNH LỆCH', -20000, 'big'], ['Để lại két', 1000000], ['Nộp về quỹ Chủ', 6850000]], notes: 'Chênh lệch: thối nhầm 20.000 (đã ghi lý do).', signs: ['Người giao ca', 'Người nhận'] })],
  ['Báo giá · Đặt hàng', 'Báo giá', () => ({ type: 'Báo giá', title: 'BÁO GIÁ', no: 'BG-0008', date: '07/10/2026 · hiệu lực đến 14/10', def: 'A4', opts: ['sub', 'notes', 'sign', 'img', 'store'], parties: [['Kính gửi', 'Anh Tùng – thợ điện · 0903 *** 412'], ['Người báo giá', 'Lan']], cols: cSale, lines: SALE, totals: [['TỔNG BÁO GIÁ', sum, 'big']], notes: 'Giá chưa gồm công lắp. Giao trong 3 ngày.', signs: ['Người báo giá'] })],
  ['Báo giá · Đặt hàng', 'Phiếu đặt hàng', () => ({ type: 'Phiếu đặt hàng', title: 'PHIẾU ĐẶT HÀNG', no: 'DH-0003', date: D0, def: 'A5', opts: ['sub', 'notes', 'sign', 'store'], parties: [['Khách', 'Anh Tùng – thợ điện'], ['Nhận hàng', 'Giao tận nơi · Công trình 45 Nguyễn Thị Thập'], ['Hẹn', '10/10']], cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'Đặt' }, { k: 'dq', t: 'Đã giao', p80: 'đã giao' }, { k: 'price', t: 'Đơn giá', m: true }, { k: 'amt', t: 'Thành tiền', m: true, tot: true }], lines: [ln('ong', '21-1.6', 6, 'cây', 36000, { dq: 2, l80: '6 cây × 36.000 · đã giao 2' }), ln('co', null, 20, 'cái', 2800, { dq: 0 })], totals: [['TỔNG ĐƠN', 272000, 'big'], ['Đã cọc', 500000], ['Cọc đã trừ', 72000]], notes: 'Khách lấy dần theo tiến độ công trình.', signs: ['Khách', 'Cửa hàng'] })],
  ['Báo giá · Đặt hàng', 'Biên nhận cọc / hoàn cọc', () => depDoc({ tc: 'TC000011', doc: 'DH000003', who: CUST.name, amt: 500000, m: 'Tiền mặt', total: 2720000, left: 500000 })],
  ['Giao nhận', 'Phiếu soạn hàng', () => safe(() => { const r = rcpt(true); r.cuts = { [r.bill.lines.at(-1)!.key]: 'Cắt 20 m từ đoạn D-03 (đoạn 25 m) → dư 5 m' }; /* IN-6: xem trước dòng cách cắt (ví dụ) */ return pickDoc(r); }, 'Phiếu soạn', 'PHIẾU SOẠN HÀNG', 'K80')],
  ['Giao nhận', 'Phiếu giao hàng', () => safe(() => shipDoc(rcpt(true)), 'Phiếu giao', 'PHIẾU GIAO HÀNG', 'K80')],
  ['Giao nhận', 'Biên bản nộp tiền COD', () => ({ type: 'Nộp COD', title: 'BIÊN BẢN NỘP TIỀN THU HỘ', no: 'PT-0012', date: D0, def: 'K80', opts: ['sign', 'store'], parties: [['Người giao', 'Anh Sáu · xe ngoài']], cols: [{ k: 'name', t: 'Phiếu giao', main: true }, { k: 'amt', t: 'COD', m: true, tot: true }], lines: [{ name: 'PG-0021', amt: 286000, l80: '' }, { name: 'PG-0022', amt: 154000, l80: '' }], totals: [['Tổng thu hộ', 440000], ['Trừ phí xe', -60000], ['NỘP', 380000, 'big']], signs: ['Người nộp', 'Thu ngân'] })],
  ['Mua hàng', 'Đơn mua NCC', () => safe(() => docDM(pur0, 'DM-0004'), 'Đơn mua NCC', 'ĐƠN MUA HÀNG', 'A5')],
  ['Mua hàng', 'Phiếu nhập', () => safe(() => docPN(pur0, 'PN-0010'), 'Phiếu nhập', 'PHIẾU NHẬP HÀNG', 'A5')],
  ['Mua hàng', 'Phiếu trả NCC', () => ({ type: 'Phiếu trả NCC', title: 'PHIẾU TRẢ HÀNG NHÀ CUNG CẤP', no: 'TN-0001', date: D0, def: 'A5', opts: ['sub', 'notes', 'sign', 'store'], parties: [['Nhà cung cấp', 'Bình Minh đại lý'], ['Theo phiếu nhập', 'PN-0010'], ['Lý do', 'Hàng lỗi']], cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'price', t: 'Giá nhập thực', m: true }, { k: 'amt', t: 'Thành tiền', m: true, tot: true }], lines: [ln('co', null, 20, 'cái', 1820)], totals: [['GIÁ TRỊ TRẢ', 36400, 'big'], ['Trừ vào nợ NCC', 36400]], signs: ['Bên NCC', 'Cửa hàng'] })],
  ['Mua hàng', 'Phiếu hỏi giá NCC', () => ({ type: 'Hỏi giá NCC', title: 'ĐỀ NGHỊ BÁO GIÁ', no: 'HG-0002', date: D0, def: 'A4', opts: ['sub', 'notes', 'store'], parties: [['Gửi', 'Bình Minh đại lý · Minh Hoà']], cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL cần', tot: true }, { k: 'gia', t: 'Đơn giá NCC (điền)' }], lines: [{ name: 'Van khoá nước Ø21', sub: 'đồng', q: '10 cái', gia: '……………', l80: 'giá: ……………' }, { name: 'Ống PVC Bình Minh Ø27/1.8', sub: 'dài 4 m', q: '2 thùng', gia: '……………', l80: 'giá: ……………' }], notes: 'Vui lòng báo giá, số lượng tối thiểu, thời gian giao.' })],
  ['Kho', 'Tờ đếm kiểm kho', () => ({ type: 'Tờ đếm', title: 'TỜ ĐẾM KIỂM KHO', no: 'KK-0003', date: 'Kệ A1–A3 · đếm mù', def: 'A4', opts: ['sub', 'sign'], cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'shelf', t: 'Kệ' }, { k: 'u', t: 'ĐV' }, { k: 'c', t: 'Đếm được', tot: true }], lines: ['keo', 'bang', 'co', 'van'].map((id) => ({ name: S[id][0], sub: S[id][1], shelf: 'Kệ A3', u: S[id][2], c: '……' })), signs: ['Người đếm', 'Người kiểm'] })],
  ['Kho', 'Phiếu kiểm kho', () => ({ type: 'Phiếu kiểm kho', title: 'PHIẾU KIỂM KHO', no: 'KK-0003', date: D0, def: 'A4', opts: ['sub', 'notes', 'sign', 'store'], cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'so', t: 'Sổ', r: true, p80: 'sổ' }, { k: 'tt', t: 'Thực', r: true, p80: 'thực' }, { k: 'cl', t: 'Chênh', r: true, tot: true }], lines: [{ name: 'Keo dán ống PVC', so: 36, tt: 34, cl: -2 }, { name: 'Băng keo non', so: 200, tt: 200, cl: 0 }, { name: 'Co nối PVC Ø21', so: 500, tt: 505, cl: '+5' }], totals: [['Giá trị chênh lệch (vốn)', -23590, 'big']], notes: 'Keo: 2 lon hỏng nắp. Duyệt PIN: Chủ.', signs: ['Người kiểm', 'Chủ duyệt'] })],
  ['Kho', 'Phiếu xuất huỷ', () => ({ type: 'Xuất huỷ', title: 'PHIẾU XUẤT HUỶ / HAO HỤT', no: 'XH-0002', date: D0, def: 'A4', opts: ['sub', 'notes', 'sign', 'store'], cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'why', t: 'Lý do' }, { k: 'amt', t: 'Giá vốn', m: true, tot: true }], lines: [{ name: 'Keo dán ống PVC', q: '2 lon', why: 'Hỏng nắp, khô keo', amt: 34560 }], totals: [['TỔNG GIÁ VỐN', 34560, 'big']], signs: ['Người lập', 'Chủ duyệt'] })],
  ['Kho', 'Phiếu nhập/xuất khác', () => ({ type: 'Nhập/xuất khác', title: 'PHIẾU XUẤT DÙNG NỘI BỘ', no: 'XK-0001', date: D0, def: 'A4', opts: ['sub', 'notes', 'sign', 'store'], cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'amt', t: 'Giá vốn', m: true, tot: true }], lines: [{ name: 'Bóng đèn LED 9W', q: '2 cái', amt: 36400 }], totals: [['TỔNG', 36400, 'big']], notes: 'Thay đèn cửa hàng.', signs: ['Người lập', 'Người nhận'] })],
  ['Tài chính', 'Phiếu thu / chi', () => safe(() => docPC(pur0, 'PC-0020'), 'Phiếu chi', 'PHIẾU CHI', 'A5')],
  ['Tài chính', 'Đối chiếu công nợ khách', () => ({ type: 'Đối chiếu công nợ', title: 'BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ', date: 'đến 07/10/2026', def: 'A5', opts: ['notes', 'sign', 'store'], parties: [['Khách', 'Anh Tùng – thợ điện']], cols: [{ k: 'name', t: 'Hoá đơn', main: true }, { k: 'd', t: 'Ngày' }, { k: 'tot', t: 'Tổng', m: true }, { k: 'amt', t: 'Còn nợ', m: true, tot: true }], lines: [{ name: '25090301', d: '03/09', tot: 1200000, amt: 1200000, l80: '03/09' }, { name: '25092005', d: '20/09', tot: 1500000, amt: 900000, l80: '20/09 · tổng 1.500.000' }, { name: '25092811', d: '28/09', tot: 1100000, amt: 1100000, l80: '28/09' }, { name: '25100104', d: '01/10', tot: 600000, amt: 600000, l80: '01/10' }], totals: [['TỔNG CÒN NỢ', 3800000, 'big']], signs: ['Khách', 'Cửa hàng'] })],
  ['Tài chính', 'Đối chiếu công nợ NCC', () => safe(() => docRecon(pur0, 's1'), 'Đối chiếu công nợ NCC', 'BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ', 'A5')],
  ['Dịch vụ', 'Phiếu bảo hành', () => { try { const d = warDoc(rcpt()); if (d.lines?.length) return d; } catch { /* danh mục chưa có hàng bảo hành: mẫu dưới */ } return ({ type: 'Phiếu bảo hành', title: 'PHIẾU BẢO HÀNH', no: 'BH-25100712-1', date: D0, def: 'A5', opts: ['sub', 'notes', 'store'], parties: [['Khách', 'Anh Tùng – thợ điện'], ['Hoá đơn', '25100712']], cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'sr', t: 'Serial' }, { k: 'bh', t: 'Bảo hành', tot: true }], lines: [{ name: 'Bộ vòi sen (combo)', sub: 'thân vòi', sr: 'VS-88812', bh: '12 tháng → 07/10/2027', l80: 'serial VS-88812' }, { name: '· Bát sen', sr: '', bh: '6 tháng', l80: '' }], notes: 'Không bảo hành khi rơi vỡ, tự ý tháo lắp.' }); }],
  ['Dịch vụ', 'Phiếu tiếp nhận BH/SC', () => ({ type: 'Phiếu tiếp nhận', title: 'PHIẾU TIẾP NHẬN', no: 'SC-0011', date: D0 + ' · hẹn trả 10/10', def: 'K80', opts: ['notes', 'sign', 'store'], parties: [['Khách', 'Chú Ba · 0933 *** 118']], cols: [{ k: 'name', t: 'Món', main: true }, { k: 'loai', t: 'Loại' }, { k: 'tt', t: 'Tình trạng', tot: true }], lines: [{ name: 'Máy khoan Bosch', loai: 'Sửa chữa (tính phí)', tt: 'không chạy', l80: 'Sửa chữa' }, { name: 'Ổ khoá Việt Tiệp', loai: 'Bảo hành', tt: 'kẹt chìa', l80: 'Bảo hành' }], signs: ['Khách', 'Người nhận'] })],
  ['Dịch vụ', 'Phiếu trả hàng sửa', () => ({ type: 'Phiếu trả', title: 'PHIẾU TRẢ HÀNG SỬA', no: 'SC-0011', date: D0, def: 'K80', opts: ['notes', 'sign', 'store'], parties: [['Khách', 'Chú Ba']], cols: [{ k: 'name', t: 'Món', main: true }, { k: 'kq', t: 'Kết quả' }, { k: 'amt', t: 'Phí', m: true, tot: true }], lines: [{ name: 'Máy khoan Bosch', kq: 'Thay chổi than', amt: 120000 }, { name: 'Ổ khoá Việt Tiệp', kq: 'Đổi mới (bảo hành)', amt: 0 }], totals: [['THANH TOÁN', 120000, 'big']], notes: 'Sửa có tính phí được bảo hành 30 ngày.', signs: ['Khách', 'Người trả'] })],
  ['Dịch vụ', 'Phiếu chạy hàng · biên nhận cọc', () => ({ type: 'Chạy hàng', title: 'PHIẾU CHẠY HÀNG', no: 'CH-0004', date: D0, def: 'A5', opts: ['sub', 'notes', 'sign', 'store'], parties: [['Khách', 'Chú Ba'], ['Cách tính', 'Giá chốt trước']], cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'amt', t: 'Giá chốt', m: true, tot: true }], lines: [{ name: 'Máy bơm 1HP Panasonic', sub: 'mua ngoài cho khách', q: '1 cái', amt: 2450000 }], totals: [['TỔNG', 2450000, 'big'], ['Đã cọc', 500000], ['Còn lại', 1950000]], notes: 'Không có bảo hành của cửa hàng; bảo hành theo nhà bán gốc.', signs: ['Khách', 'Cửa hàng'] })],
  ['Nhân sự', 'Phiếu lương', () => ({ type: 'Phiếu lương', title: 'PHIẾU LƯƠNG', no: 'Kỳ 06/08 → 05/09 âm', date: D0, def: 'A5', opts: ['notes', 'sign', 'store'], parties: [['Nhân viên', 'Hùng']], cols: [{ k: 'name', t: 'Khoản', main: true }, { k: 'amt', t: 'Số tiền', m: true, tot: true }], lines: [{ name: 'Lương cứng (30 công)', amt: 7000000, l80: '' }, { name: 'Phụ cấp xăng', amt: 300000, l80: '' }, { name: 'Thưởng chuyên cần', amt: 500000, l80: '' }, { name: 'Đã ứng / chi lương ngày', amt: -2000000, l80: '' }, { name: 'Trừ mua hàng nội bộ', amt: -350000, l80: '' }], totals: [['THỰC LĨNH', 5450000, 'big']], signs: ['Người nhận', 'Chủ'] })],
  ['Nhân sự', 'Phôi tạm ứng', () => ({ type: 'Phôi ứng', title: 'PHIẾU TẠM ỨNG', no: 'TU-0005', date: D0, def: 'K80', opts: ['notes', 'sign', 'store'], parties: [['Nhân viên', 'Hùng'], ['Trừ vào kỳ', 'đang mở']], totals: [['SỐ TIỀN ỨNG', 1000000, 'big']], notes: 'Chụp ảnh phiếu có chữ ký lưu hồ sơ (HR-10).', signs: ['Người ứng', 'Chủ'] })],
];
const ZOOM: Record<Size, number> = { K80: 0.85, A5: 0.6, A4: 0.46 };

export function PrintPage() {
  const pos = usePos();
  const [sel, setSel] = useState<number | 'shop' | 'prn' | 'svc'>(0), [cfg, setCfg] = useState(loadCfg), [drawer, setDrawer] = useState(false), [test, setTest] = useState(false);
  const mgr = pos.role !== 'nv', ti = typeof sel === 'number' ? sel : 0;
  /* trạng thái máy in: hỏi lại mỗi 3 giây khi đang mở mục Máy in (cột trái luôn hiện chạy / mất kết nối) */
  const prn = useQuery({ queryKey: ['print'], queryFn: () => api.get<PrnState>('print/jobs'), enabled: mgr && !MOCK, refetchInterval: sel === 'prn' ? 3000 : 20000 });
  const ps = prn.data ?? PRN0;
  const d = T[ti][2](), c = cfg[d.type] ?? {}, def = c.def ?? d.def, show = c.show ?? {};
  const put = (x: typeof c) => { const n = { ...cfg, [d.type]: { ...c, ...x } }; setCfg(n); saveCfg(n); };
  let g = '';
  return (
    <div className="flex flex-col h-dvh">
      <header className="flex items-center gap-2 h-12 px-2.5 bg-surface border-b border-line flex-none">
        <button className="btn ghost ib" onClick={() => setDrawer(true)} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
        <span className="grid place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold">SP</span>
        <b className="text-[13px]">Hệ thống · Mẫu in</b><span className="flex-1" />
        <a className="btn" href="#/"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a>
      </header>
      <main className="flex-1 min-h-0 grid md:grid-cols-[250px_minmax(0,1fr)]">
        <nav className="overflow-auto border-r border-line p-2 max-md:max-h-48" aria-label="Danh sách mẫu in">
          {<><div className="text-[11px] font-semibold text-muted uppercase mt-1 mb-0.5 px-1">Thiết lập chung</div>
            {(mgr ? [['shop', 'Thông tin cửa hàng'], ['prn', 'Máy in'], ['svc', 'Dịch vụ (quy định BH, phí)']] as const : [['svc', 'Dịch vụ (quy định BH, phí)']] as const).map(([k, name]) => <button key={k} aria-current={sel === k} data-t={k} onClick={() => setSel(k)}
              className={`flex w-full items-center gap-2 h-8 touch-44 px-2 rounded-md text-left text-[12.5px] cursor-pointer ${sel === k ? 'bg-primary/12 font-semibold' : 'hover:bg-surface-2'}`}>
              <span className="flex-1 truncate">{name}</span>{k === 'prn' && <span className={`tag ${ps.agent.on ? 'ok' : ''}`} data-testid="ag-chip">{agentChip(ps)}</span>}</button>)}</>}
          {T.map(([grp, name, mk], i) => {
            const head = grp !== g ? <div className="text-[11px] font-semibold text-muted uppercase mt-2 mb-0.5 px-1">{grp}</div> : null; g = grp;
            return <div key={name}>{head}<button aria-current={i === sel} data-t={name} onClick={() => setSel(i)}
              className={`flex w-full items-center gap-2 h-8 touch-44 px-2 rounded-md text-left text-[12.5px] cursor-pointer ${i === sel ? 'bg-primary/12 font-semibold' : 'hover:bg-surface-2'}`}>
              <span className="flex-1 truncate">{name}</span><span className="tag">{cfg[mk().type]?.def ?? mk().def}</span></button></div>;
          })}
        </nav>
        {sel === 'svc' ? <SvcPanel mgr={mgr} toast={pos.toast} /> : sel === 'shop' ? <ShopPanel key="shop" bill={bill} quote={T.find((t) => t[1] === 'Báo giá')![2]()} /> : sel === 'prn' ? <PrinterPanel s={ps} reload={() => void prn.refetch()} /> :
        <section className="overflow-auto p-3 flex flex-col gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[16px] font-bold m-0 flex-1">{T[ti][1]}</h1>
            <span className="text-[11.5px] text-muted">Khổ mặc định</span>
            <div className="flex gap-1" role="radiogroup" aria-label="Khổ mặc định">{SIZES.map((s) => <button key={s} role="radio" aria-checked={def === s} className={`btn sm ${def === s ? 'pri' : ''}`} onClick={() => put({ def: s })}>{s}</button>)}</div>
            <button className="btn pri" onClick={() => setTest(true)}><Printer />In thử</button>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted">Khối hiển thị (áp chung 3 khổ, PRT-13):
            {optsOf(d).map((o) => <label key={o} className="flex items-center gap-1"><input type="checkbox" checked={show[o] ?? DEF[o]} onChange={(e) => put({ show: { ...show, [o]: e.target.checked } })} />{OPT[o]}</label>)}</div>
          <p className="text-[11.5px] text-muted m-0" data-testid="fz-note">Cỡ chữ: {SIZES.map((s) => `${s} ${FZS.find(([v]) => v === (shop.store?.fz?.[s] ?? 1))?.[1] ?? Math.round((shop.store?.fz?.[s] ?? 1) * 100) + '%'}`).join(' · ')} · logo: {shop.store?.logo ? 'có' : 'chưa có'}
            {mgr && <> — đổi ở <button className="underline cursor-pointer" onClick={() => setSel('shop')}>Thông tin cửa hàng</button></>}</p>
          <div className="flex gap-3 items-start overflow-x-auto p-2 bg-surface-2 border border-line rounded-lg" data-testid="previews">
            {SIZES.map((s) => (
              <div key={s} className="flex-none">
                <p className="text-center font-semibold text-[12px] m-0 mb-1">{s} · {{ K80: '72 mm, cuộn', A5: '148 × 210 mm', A4: '210 × 297 mm' }[s]}{s === def && ' ★ mặc định'}</p>
                <div style={{ zoom: ZOOM[s] }}><Sheet d={d} size={s} opt={show} /></div>
              </div>
            ))}
          </div>
          <p className="text-[11.5px] text-muted m-0">Xem trước thu nhỏ để so 3 khổ cạnh nhau; "In thử" xem đúng tỉ lệ. Máy in: K80 → máy in Bill K80; A5/A4 → máy in Chứng từ (chọn ở Thiết lập chung › Máy in).</p>
        </section>}
      </main>
      <Drawer open={drawer} onClose={() => setDrawer(false)} />
      {test && <PrintModal d={d} onClose={() => setTest(false)} onPrint={pos.toast} />}
    </div>
  );
}
