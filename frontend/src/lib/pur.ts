/* PUR (brd.md 4.23) · Mua hàng · Nhập hàng từ NCC. Chuyển từ docs/wireframes/_shared/pur.js (đã duyệt). Bản thật do backend xử lý. */
import type { CkProg } from './ck';
import { byId, shop } from '../data/mock';
import { kgRow } from './kg';
import { dm, remain, isOpen, type Doc } from './docs';
import { baseOf, buOf, costOf, fmt, gpOf, lastOf, over, pkey, r100, specV, stockOf, unitOf } from './pricing';
import type { PrintDoc } from '../ui/Print';
import { alTxt, fullName } from './variant';
import { adjStock, cmOf, HH, inherit, lowKs, lowOf, scaleUnits } from './items';
import type { Product } from './types';
import type { Phone } from './party';
import * as Drafts from './drafts';
/* NHK-1 ("đồng ý" 2026-12-02, wireframe nhk-1.html): mỗi đơn mua một phiếu tạm nhận hàng · dòng chưa đếm = có SL đặt, SL nhận 0, chưa bấm / gõ */
export const chua = (l: { ord?: number; qty: number; cnt?: boolean }) => l.ord != null && !l.qty && !l.cnt;
export const poDraft = (no: string) => Drafts.list<Draft>('pn').find((d) => d.data.from === no && !d.data.no);
export const ckN = (ls: PLine[]) => { const o = ls.filter((l) => l.ord != null); return { n: o.filter((l) => !chua(l)).length, t: o.length }; };

/* lim: hạn mức nợ NCC (PUR-19) · ck: chiết khấu mặc định % (PUR-23, nhập Excel I1) */
export interface Sup { id: string; name: string; phone: string; phones?: Phone[] /* Lát D: tối đa 3 số (nhãn + tên người) */; bank: string; bank2?: string; bank3?: string; note?: string; term: number; lim?: number; ck?: number; mst?: string; addr?: string; contact?: string; cid?: string /* DT-1: NCC đồng thời là khách */;
  /* MH-9: C1 mã số + tên gợi nhớ · C2 tài khoản 3 ô · C3 cho nợ không tính hạn · C5 nhớ VAT + CK phiếu lần trước */
  code?: string; alias?: string; banks?: Bank[]; nodue?: boolean; mem?: { vat: Vat | null; dT: Dt; dV: number } }
export interface Bank { n: string; t: string; b: string }
export type Vat = { m: 'hd' | 'dong'; r: number };
/* MH-9C1: chữ để tìm NCC (mã số · tên · tên gợi nhớ · SĐT) và nhãn "NCC002 · Tên (tên gợi nhớ)" */
export const supTxt = (x: Sup, ph = '') => `${x.code ?? ''} ${x.name} ${x.alias ?? ''} ${ph}`;
export const supLab = (x: Sup) => `${x.code ? x.code + ' · ' : ''}${x.name}${x.alias ? ` (${x.alias})` : ''}`;
export const termTxt = (x: Sup) => (x.nodue ? 'không tính hạn' : `hạn TT ${x.term} ngày`);
/* MH-9C5: NCC đã nhập trước → điền sẵn VAT (cách tính + %) và CK cả phiếu như lần trước; chưa có thì không VAT, CK phiếu 0 */
export const memOf = (x?: Sup): Pick<Draft, 'vat' | 'dT' | 'dV'> => (x?.mem ? { vat: x.mem.vat, dT: x.mem.dT, dV: x.mem.dV } : { vat: null, dT: '%', dV: 0 });
export type Dt = '%' | 'đ';
const p2 = (n: number) => String(n).padStart(2, '0');
export const offIso = (off: number) => { const d = new Date(); d.setDate(d.getDate() + off); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }; /* Lát C: độ lệch ngày → yyyy-mm-dd */
export interface PLine { pid: string; vid: string | null; unit: string; qty: number; price: number; dT: Dt; dV: number; upd: boolean; ord?: number; net?: number; real?: number; ret?: number; cd?: boolean /* PUR-18 BQ → CĐ khi lưu */; pE?: boolean /* giá / CK đã gõ tay: đổi NCC không ghi đè */; km?: string /* MH-5: hàng tặng (giá 0) ghi chương trình / ghi chú KM */; ra?: boolean /* HH-5a combo: rã lẻ khi nhập */; vr?: number /* MH-9C4 VAT dòng % */; cnt?: boolean /* NHK-1: dòng đơn mua đã đếm (kể cả bấm Không giao / gõ 0) */; otg?: number /* NCT-1 tặng theo đơn mua */; tg?: number /* NCT-1 9a: SL tặng kèm (tồn + SL + tặng, tiền chỉ SL mua) */; tt?: number /* TTN-1: thành tiền chốt (gõ theo HĐ NCC) */; kg?: number; pk?: number /* NKG-1: NCC tính tiền theo kg — số kg cân · giá/kg (thành tiền = kg × giá/kg) */ }
export interface Rc {
  no: string; sid: string | null; place?: string; /* PUR-14: sid null = mua lẻ / không NCC, place = nơi mua */
  off: number; at?: string /* lúc lưu phiếu (ISO) · gợi ý "đã nhập" ở Cần mua */; inv: string; invD?: string /* Lát C · B7: ngày HĐ của NCC (yyyy-mm-dd) */; pre?: boolean /* dữ liệu giả: đã trả lúc nhập, không phiếu chi */; st: 'Đã nhập' | 'Chờ nhập giá'; by: string; from?: string; note?: string; ph?: number;
  dT: Dt; dV: number; fee: number; feeTo: 'ncc' | 'other'; feeBy: 'value' | 'qty'; goods: number; od: number; payable: number; paid: number; dueOff?: number; lines: PLine[];
  vat?: Vat & { amt: number }; dcn?: { no: string; why: string; by: string; dn: number; off: number }[] /* MH-9C4 · C6 */;
  gh?: { no: string; amt: number; why: string; by: string; off: number }[] /* NCT-1 NCC giảm giá HĐ */; late?: string /* NCT-1 phiếu nhận hàng tặng đến sau (chương trình) */
}
/* MH-7: xe = NCC đã gửi nhà xe (cuoc / cuocBy chỉ Chủ / Người nhà; lay = đã lấy, chờ nhập giá) */
export interface PoXe { xe: string; xeName: string; xePhone?: string; ben?: string; d: string; k: number; bn?: string; cuoc?: number; cuocBy?: 'ch' | 'ncc'; prev?: string; lay?: boolean;
  hen?: string /* PTT-1 hẹn tới bến */; layBy?: string; layK?: number; layAt?: string /* PTT-1 đã nhận ở nhà xe */ }
/* MH-11: x = SL đã xử lý (chuyển Cần mua / bỏ mua), xs = nhật ký từng lần (k = mã lần, để hoàn tác) */
export type PoLine = { pid: string; vid: string | null; unit: string; qty: number; rec: number; price: number; tg?: number; rtg?: number /* NCT-1 tặng đặt / đã nhận */; x?: number; xs?: { k: string; a: 'need' | 'bo'; q: number; by: string; at: string; why?: string }[] };
export const poLeft = (l: PoLine) => Math.max(0, l.qty - l.rec - (l.x ?? 0));
export interface Po { no: string; sid: string; off: number; expOff: number; st: string; forDoc?: string; recs?: string[]; xe?: PoXe | null; lines: PoLine[];
  pre?: [number, number] /* PTT-1 [đã trả trước, đã trừ vào phiếu nhập] (Chủ / Người nhà) */ }
export interface Need { at?: string /* mốc thêm dòng (máy chủ giữ, ISO) */; tg?: number /* NCT-1 SL tặng kèm khi đặt (đơn vị mua) */; pid: string; vid: string | null; qty: number; src: string; asks: number; by: string; note?: string; sid?: string; price?: number; buy?: number /* SRC-09: NCC, giá, SL dự kiến chọn tay */; sig?: string /* POS đợt 24/10 · C11: dấu tồn lúc Báo hết */; osid?: string /* MH-12: NCC cũ đã giao thiếu */;
  typed?: { v: number; at: string; by?: string } /* MH-4: tồn đã gõ ở Cần mua + lúc gõ (ISO); CM-3: by = người đếm, có mốc thì ô Tồn khoá */ }
/* SRC-04 báo giá NCC theo đơn vị mua; off = ngày ghi, exp = hạn tính từ hôm nay (âm = hết hạn) */
export interface Quote { sid: string; pid: string; vid: string | null; unit: string; price: number; off: number; exp: number; by: string }
/* SRC-11 phiếu báo kho / INV-15 duyệt tồn: sys = tồn máy lúc đếm */
export type BkSrc = 'het' | 'sap' | 'hoi' | 'hu';
export interface Count { id?: number; no: string; by: string; at: string; shelf: string; pid: string; vid: string | null; sys: number; cnt: number; need: number; src: BkSrc; note: string; st: 'cho' | 'khop' | 'duyet' | 'bo' | 'lai' | 'thay'; why?: string; adj?: string }
export interface BkItem { pid: string; vid: string | null; cnt: number | null; need: number | null; src: BkSrc; note: string }
export interface Voucher { no: string; sid: string | null; off: number; d?: number /* B7: ngày trên phiếu (độ lệch) */; amt: number; m: string; why: string; al?: PayAl[] /* TN-4: gạch nợ từng phiếu */ }
/* TN-1: trả nợ theo phiếu — no = số phiếu nhập | '' (nợ chung: đầu kỳ, điều chỉnh tăng) */
export interface PayAl { no: string; amt: number }
/* MH-2 (DUYỆT WIREFRAME 2026-11-01): st gom → goi (giữ hàng) → giao (trừ kho, chờ NCC xác nhận) → xong · huy; thiếu st = phiếu cũ (xong).
   items = hàng đang gom; lines chốt lúc giao (src = phiếu nhập, acc = SL NCC nhận). Nhân viên: không có val / price */
export type TnSt = 'gom' | 'goi' | 'giao' | 'xong' | 'huy';
export interface TnItem { pid: string; vid: string | null; unit: string; qty: number; np?: number /* MH-15: giá trả phần chưa có phiếu nhập (Chủ / Người nhà sửa; trống = giá vốn hiện tại) */ }
export interface Tn { no: string; sid: string | null; off: number; d?: number; from: string; val: number; how: 'debt' | 'cash' | 'none' | ''; why: string;
  kind?: TnKind /* MH-15 đợt 2 (thiếu = tra) */; fee?: number; feeHow?: 'debt' | 'cash'; log?: { st: string; at: string; by: string; got?: number; fee?: number; rest?: string }[];
  lines: (TnItem & { price: number; src?: string; acc?: number; back?: number /* MH-15 đợt 2: SL đã nhận về */ })[]; st?: TnSt; stOff?: number; items?: TnItem[]; gBy?: string; rej?: string;
  ship?: { how?: 'lay' | 'mang' | 'xe'; xe?: number; xeName?: string; xePhone?: string; ben?: string; bn?: string; cuoc?: number; cuocBy?: 'ch' | 'ncc'; lay?: boolean } /* MH-6 cách giao */ }
export const tnSt = (t: Tn): TnSt => t.st ?? 'xong';
/* MH-15 đợt 2 (DUYỆT WIREFRAME mh-15b.html): cách xử lý Trả / NCC đổi / NCC sửa */
export type TnKind = 'tra' | 'doi' | 'sua';
export const tnKind = (t: Tn): TnKind => t.kind ?? 'tra';
export const TN_KIND: [TnKind, string, string][] = [['tra', 'Trả hàng', 'NCC nhận lại → trừ nợ / hoàn tiền'], ['doi', 'NCC đổi', 'NCC đưa hàng mới về, không tính tiền'], ['sua', 'NCC sửa', 'Sửa xong mang về bán tiếp']];
export const tnLeft = (t: Tn) => t.lines.reduce((a, l) => a + l.qty - (l.back ?? 0), 0);
/* Lát D · D-2: phiếu điều chỉnh nợ NCC (d: độ lệch ngày trên phiếu, null = nợ đầu kỳ) */
export interface SupAdj { no: string; sid: string; off: number; d: number | null; amt: number; why: string; by: string }
/* MH-8: st sau (mặc định, chưa làm gì) | ap (bấm Áp / sửa giá) | giu (giữ giá cũ) · nbm = giá lẻ gõ tay · gs = giá nhóm gõ tay · below = đồng ý dưới vốn */
export interface Sug { k: string; pid: string; vid: string | null; nm: string; oc: number; nc: number; ob: number; nb: number; on?: boolean; no: string; st?: 'sau' | 'ap' | 'giu'; nbm?: boolean; gs?: Record<string, number>; below?: boolean; at?: string /* MHG-1 A3: ngày nhập */; rep?: string /* MHG-1 A2: thay dòng của phiếu này */ }
export interface PurState {
  n: Record<string, number>; sup: Sup[]; open: Record<string, number>; credit: Record<string, number>; debt?: Record<string, number> /* NCT-1 sổ nợ máy chủ (âm = NCC nợ cửa hàng) */;
  pre?: { w: Record<string, number>; h: Record<string, number> } /* PTT-1 trả trước chờ hàng · NCC đang giữ tiền */; open0?: Record<string, number> /* dữ liệu giả: nợ đầu kỳ gốc */;
  rc: Rc[]; po: Po[]; need: Need[]; pc: Voucher[]; pt: Voucher[]; tn: Tn[]; adj?: SupAdj[]; last: Record<string, { price: number; dT: Dt; dV: number; d: string }>; sug: Sug[];
  quotes: Quote[]; counts: Count[]; recount: { pid: string; vid: string | null; note: string; by: string; from: string }[]; bk: { shelf: string; items: BkItem[] } | null;
  ck?: CkProg[]; /* MH-5 chương trình CK NCC theo kỳ (chỉ Chủ / Người nhà, bản thật) */
  needLog?: { act: 'bo' | 'undo'; n: number; names: string; why: string; by: string; at: string }[]; /* MH-10 nhật ký bỏ dòng Cần mua */
}
/* phiếu đang lập trong hộp Nhập hàng */
export interface Draft {
  no: string | null; from: string | null; sid: string | null; noSup?: boolean; place?: string; inv: string; invD: string; ph: number; note: string; lines: PLine[];
  dT: Dt; dV: number; fee: number; feeTo: 'ncc' | 'other'; feeBy: 'value' | 'qty'; pay: number; payM: 'Tiền mặt' | 'Chuyển khoản'; short: 'open' | 'close' | 'need' /* need: đóng đơn, phần thiếu vào Cần mua */;
  odBack?: { dT: Dt; dV: number; at: number }; /* PUR-20 */
  dAppr?: string; /* Lát C · C-2: mã duyệt PIN Chủ khi ngày HĐ lùi quá 7 ngày */
  vat?: Vat | null; /* MH-9C4: VAT cả HĐ (r) hoặc từng dòng (PLine.vr) */
  late?: string; /* NCT-1: nhận hàng tặng đến sau (phiếu 0đ, chương trình) → vốn tồn hiện có chia lại */
}

/* HH-9C1: hàng sắp hết → Cần mua: SL gợi ý = tối thiểu × 2 − tồn (đơn vị nhỏ nhất), SL dự kiến làm tròn lên theo ĐV nhập; hàng / loại đã có trong Cần mua không thêm */
export function lowToNeed(need: Need[], ps: Product[], by: string) {
  const out = [...need];
  let n = 0, had = 0;
  for (const p of ps) for (const k of p.variants ? lowKs(p) : lowOf(p) ? [null] : []) {
    if (out.some((x) => x.pid === p.id && x.vid === k)) { had++; continue; }
    const min = (k ? p.variants!.min?.[k] : undefined) ?? p.min ?? 0, q = Math.max(1, min * 2 - Math.max(0, stockOf(p, k))), f = unitOf(p, buOf(p, k), k).f;
    out.push({ pid: p.id, vid: k, qty: q, buy: Math.ceil(q / f), src: 'Sắp hết (dưới tối thiểu)', asks: 0, by });
    n++;
  }
  return { need: out, n, had };
}
/* phương pháp giá vốn: một nguồn duy nhất = cài đặt ở Hàng hoá (hàng → nhóm → cửa hàng, ITM-19 · PUR-15) */
export const method = (pid: string) => (cmOf(byId(pid)) === 'cd' ? 'fixed' : 'avg');
export const nameOf = (l: { pid: string; vid: string | null }) => fullName(l);
/* MHG-1 C2: dòng phiếu nhập / đơn mua / Cần mua / tin gửi NCC = tên + thông số (thông số riêng của loại nếu có), không tên phụ */
export const nameSp = (l: { pid: string; vid: string | null }) => { const p = byId(l.pid), sp = p ? specV(p, l.vid) : ''; return nameOf(l) + (sp ? ' · ' + sp : ''); };
/* MHG-1 C1: tên phụ của loại (riêng) hoặc của hàng */
export const aliasV = (p: Product, vid: string | null) => (vid && p.variants?.ov?.[vid]?.alias) || p.alias || '';
const f = (pid: string, u: string, vid?: string | null) => unitOf(byId(pid), u, vid).f; /* Lát V: hệ số theo loại (1 kg = ? m) */

/* PUR-13: phiếu nhập cũ (đã trả đủ) làm lịch sử "hàng từng mua của NCC" (dữ liệu giả) */
function oldRc(no: string, sid: string, off: number, ls: [string, string | null, string, number, number, number?][]): Rc {
  const lines = ls.map(([pid, vid, unit, qty, price, dV = 0]): PLine => ({ pid, vid, unit, qty, price, dT: '%', dV, net: Math.round(price * (1 - dV / 100)), upd: true }));
  const g = lines.reduce((a, l) => a + l.net! * l.qty, 0);
  return { no, sid, off, inv: '', pre: true, st: 'Đã nhập', by: 'Lan', dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', goods: g, od: 0, payable: g, paid: g, dueOff: off + 30, lines };
}
export const pur0: PurState = {
  n: { PN: 12, DM: 4, TN: 0, PC: 20, PT: 9, BK: 1 },
  sup: [
    { id: 's1', name: 'Bình Minh đại lý', phone: '0283 *** 100', phones: [{ n: '0283 *** 100', lb: 'Chính' }, { n: '0909 *** 101', lb: 'Kế toán', nm: 'Chị Thảo' }, { n: '0938 *** 102', lb: 'Giao hàng', nm: 'Anh Tâm' }], bank: 'Vietcombank · 0071 000 123 456 · CTY BINH MINH', bank2: 'Agribank · 6100 205 111 · CTY BINH MINH', term: 30, lim: 15000000, contact: 'Chị Thảo (kế toán)', addr: '12 Hậu Giang, Q.6', mst: '0301234567', note: 'Giao thứ 3, thứ 6. Gọi chị Thảo.' },
    { id: 's2', name: 'Inox Việt', phone: '0909 *** 220', bank: 'ACB · 1234 5678 · INOX VIET', term: 15 },
    { id: 's3', name: 'Cadivi đại lý', phone: '0283 *** 330', bank: 'BIDV · 3100 222 333 · CADIVI DL', term: 30 },
    { id: 's4', name: 'Tiền Phong', phone: '0225 *** 440', bank: 'Vietinbank · 1010 5555 · TIEN PHONG', term: 30 },
    { id: 's5', name: 'Điện Quang', phone: '0283 *** 550', bank: 'Techcombank · 1903 666 · DIEN QUANG', term: 15 },
    { id: 's6', name: 'Minh Hoà', phone: '0912 *** 660', bank: 'MB · 0912 660 660 · MINH HOA', term: 7 },
    { id: 's7', name: 'Kova', phone: '0283 *** 770', bank: 'Sacombank · 0600 777 · KOVA', term: 30 },
  ],
  open: { s1: 9000000, s5: 2400000 }, open0: { s1: 9000000, s5: 2400000 }, credit: {},
  rc: [
    { no: 'PN-0010', sid: 's1', off: -9, inv: '0001234', invD: offIso(-11), st: 'Đã nhập', by: 'Lan', dT: 'đ', dV: 20000, fee: 50000, feeTo: 'other', feeBy: 'value', goods: 3403800, od: 20000, payable: 3383800, paid: 1000000, dueOff: 21,
      lines: [{ pid: 'ong', vid: '21-1.6', unit: 'thùng', qty: 1, price: 1640000, dT: '%', dV: 3, net: 1590800, real: 1597000, upd: true }, { pid: 'co', vid: null, unit: 'cái', qty: 1000, price: 1850, dT: '%', dV: 2, net: 1813, real: 1820, upd: true }] },
    { no: 'PN-0011', sid: 's3', off: -4, inv: 'CD-889', pre: true, st: 'Đã nhập', by: 'Lan', dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', goods: 4067000, od: 0, payable: 4067000, paid: 4067000, dueOff: 26,
      lines: [{ pid: 'day', vid: null, unit: 'm', qty: 500, price: 8300, dT: '%', dV: 2, net: 8134, real: 8134, upd: true }] },
    oldRc('PN-0009', 's6', -18, [['van', null, 'cái', 10, 43000], ['co', null, 'cái', 200, 1750]]),
    oldRc('PN-0008', 's5', -20, [['den', null, 'hộp', 10, 180000, 5]]),
    oldRc('PN-0007', 's1', -25, [['ong', '10-1.6', 'thùng', 1, 1050000, 3], ['ong', '27-1.8', 'thùng', 1, 2300000, 3]]),
    oldRc('PN-0006', 's4', -30, [['keo', null, 'lon', 48, 17000]]),
    oldRc('PN-0005', 's1', -40, [['ong', '21-1.6', 'thùng', 1, 1600000, 3], ['co', null, 'cái', 500, 1800, 2], ['ong', '11-1.6', 'thùng', 1, 1180000, 3]]),
    { no: 'PN-0012', sid: 's2', off: 0, inv: '', st: 'Chờ nhập giá', by: 'Hùng', dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', goods: 0, od: 0, payable: 0, paid: 0,
      lines: [{ pid: 'oc', vid: null, unit: 'bịch', qty: 5, price: 0, dT: '%', dV: 0, upd: true }, { pid: 'cua', vid: null, unit: 'cái', qty: 24, price: 0, dT: '%', dV: 0, upd: true }] },
  ],
  po: [
    { no: 'DM-0003', sid: 's1', off: -6, expOff: 1, st: 'Nhận một phần', lines: [{ pid: 'ong', vid: '21-1.8', unit: 'thùng', qty: 2, rec: 1, price: 1880000 }, { pid: 'co', vid: null, unit: 'cái', qty: 300, rec: 300, price: 1850 }] },
    { no: 'DM-0004', sid: 's6', off: -1, expOff: 2, st: 'Đã gửi', forDoc: 'DH-0002', lines: [{ pid: 'van', vid: null, unit: 'cái', qty: 10, rec: 0, price: 41000 }] },
  ],
  need: [
    { pid: 'van', vid: null, qty: 3, src: 'Từ đơn đặt thiếu hàng · DH-0002', asks: 2, by: 'Hùng' },
    { pid: 'son', vid: null, qty: 3, src: 'Sắp hết (tồn 9 < tối thiểu 12)', asks: 0, by: 'Tồn tối thiểu' },
    { pid: 'keo', vid: null, qty: 12, src: 'Khách hỏi không có (lon 200 g)', asks: 3, by: 'Lan' },
    { pid: 'khoa', vid: null, qty: 10, src: 'Sắp hết (tồn 14 < tối thiểu 15)', asks: 0, by: 'Tồn tối thiểu' },
  ],
  pc: [{ no: 'PC-0020', sid: 's1', off: -9, amt: 1000000, m: 'Tiền mặt', why: 'Trả NCC · PN-0010' }], pt: [], tn: [], last: {}, sug: [],
  quotes: [
    { sid: 's2', pid: 'van', vid: null, unit: 'cái', price: 39500, off: -3, exp: 7, by: 'Chủ' },
    { sid: 's7', pid: 'son', vid: null, unit: byId('son').buyUnit, price: 1350000, off: -2, exp: 12, by: 'Chủ' },
    { sid: 's1', pid: 'keo', vid: null, unit: byId('keo').buyUnit, price: 18500, off: -40, exp: -10, by: 'Lan' },
  ],
  /* phiếu báo kho mẫu của Hùng: ổ khoá lệch −3 (sau lúc đếm đã bán 1), băng keo khớp, co nối hỏng 120 (lệch lớn) */
  counts: ((b) => [
    { ...b, pid: 'khoa', sys: byId('khoa').stock + 1, cnt: 12, need: 10, src: 'sap', st: 'cho' },
    { ...b, pid: 'bang', sys: byId('bang').stock, cnt: byId('bang').stock, need: 0, src: 'sap', st: 'khop' },
    { ...b, pid: 'co', sys: byId('co').stock, cnt: byId('co').stock - 120, need: 0, src: 'hu', note: 'thùng bị ướt, 120 cái hỏng', st: 'cho' },
  ] as Count[])({ no: 'BK-0001', by: 'Hùng', at: dm(0) + ' 08:40', shelf: 'Kệ B2', vid: null, note: '' }),
  recount: [], bk: null,
};

export const sup = (s: PurState, id: string | null) => s.sup.find((x) => x.id === id);
export const supName = (s: PurState, r: { sid: string | null; place?: string }) => (r.sid ? sup(s, r.sid)!.name : 'Mua lẻ' + (r.place ? ' · ' + r.place : ''));
/* PUR-13: hàng từng mua theo NCC, rút từ các phiếu đã nhập (mới nhất trước) */
export type Bought = { pid: string; vid: string | null; unit: string; price: number; dT: Dt; dV: number; qty: number; d: string; n: number };
export function bought(s: PurState, sid: string) {
  const m = new Map<string, Bought>();
  for (const r of s.rc.filter((x) => x.sid === sid && x.st === 'Đã nhập').sort((a, b) => b.off - a.off))
    for (const l of r.lines) {
      const k = `${pkey(l.pid, l.vid)}|${l.unit}`, x = m.get(k);
      if (x) x.n++; else m.set(k, { pid: l.pid, vid: l.vid, unit: l.unit, price: l.price, dT: l.dT, dV: l.dV, qty: l.qty, d: dm(r.off), n: 1 });
    }
  return [...m.values()];
}
/* NCC khác (hoặc mua lẻ) vừa nhập cùng hàng + đơn vị rẻ hơn ≥ 1% trong 60 ngày */
export function cheaper(s: PurState, sid: string, pid: string, vid: string | null, unit: string, net: number) {
  let best: { net: number; d: string; name: string } | null = null;
  for (const r of s.rc) {
    if (r.sid === sid || r.st !== 'Đã nhập' || r.off < -60) continue;
    for (const l of r.lines) if (l.pid === pid && l.vid === vid && l.unit === unit && l.net && (!best || l.net < best.net)) best = { net: l.net, d: dm(r.off), name: supName(s, r) };
  }
  return best && net && best.net < net * 0.99 ? { ...best, pct: Math.round((1 - best.net / net) * 100) } : null;
}
export const nextNo = (s: PurState, pf: string) => { const n = (s.n[pf] ?? 0) + 1; return { n: { ...s.n, [pf]: n }, no: `${pf}-${String(n).padStart(4, '0')}` }; };
/* ===================== Lát C · B7 (DUYỆT WIREFRAME Mua hàng · Sổ chứng từ · Lát C, 2026-10-19): nợ NCC theo NGÀY CHỨNG TỪ =====================
   Phiếu nhập = ngày HĐ của NCC (invD), trả nợ / trả hàng = ngày trên phiếu (d), cũ thì ngày nhập máy (off). Bản thật: máy chủ trả sổ (GET purchase/suppliers/:id/ledger);
   bản giả tính ở đây từ trạng thái mua hàng. C-1 hạn trả từ ngày HĐ; C-2 không sau hôm nay, lùi quá 7 ngày cần Chủ. */
export const isoOff = (v?: string | null) => { if (!v) return null; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v); if (!m) return null; const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((new Date(+m[1], +m[2] - 1, +m[3]).getTime() - t.getTime()) / 864e5); };
/* dd/mm, năm khác thì dd/mm/yyyy */
export const dmy = (v?: string | null) => { if (!v) return '—'; const y = String(new Date().getFullYear()); return v.slice(8, 10) + '/' + v.slice(5, 7) + (v.slice(0, 4) !== y ? '/' + v.slice(0, 4) : ''); };
export const invOff = (r: Rc) => isoOff(r.invD) ?? r.off;
/* '' = được · 'pin' = cần PIN Chủ · còn lại = lỗi */
export function dateChk(v: string, role: string) { const o = isoOff(v); return o == null ? 'Ngày không đúng dạng' : o > 0 ? 'Không chọn ngày sau hôm nay' : o < -7 && role !== 'chu' ? 'pin' : ''; }
export type LedRow = { d: string | null; k: 'dau' | 'dc' | 'pn' | 'tt' | 'tn' | 'thu' | 'gh' | 'dn'; ref: string; inv?: string; inD?: string; inc: number; dec: number; bal: number; why?: string };
export type Led = { from: string | null; to: string; head: number; rows: LedRow[]; end: number };
const KR: Record<string, number> = { dau: 0, pn: 1, tn: 2, tt: 3, dc: 4 };
export function ledgerMock(s: PurState, sid: string, from?: string | null, to?: string | null): Led {
  const rc = s.rc.filter((r) => r.sid === sid && r.st === 'Đã nhập'), e: Omit<LedRow, 'bal'>[] = [];
  const o0 = s.open0?.[sid] ?? s.open[sid] ?? 0;
  if (o0) e.push({ d: null, k: 'dau', ref: 'Nợ đầu kỳ', inc: o0, dec: 0 });
  rc.forEach((r) => { const d = offIso(invOff(r)); e.push({ d, k: 'pn', ref: r.no, inv: r.inv, ...(invOff(r) !== r.off ? { inD: offIso(r.off) } : {}), inc: r.payable, dec: 0 }); if (r.pre && r.paid) e.push({ d, k: 'tt', ref: r.no, inc: 0, dec: r.paid, why: 'Đã trả khi nhập' }); });
  s.pc.filter((v) => v.sid === sid).forEach((v) => e.push({ d: offIso(v.d ?? v.off), k: 'tt', ref: v.no, inc: 0, dec: v.amt, why: v.why }));
  s.tn.filter((t) => t.sid === sid && t.how === 'debt').forEach((t) => e.push({ d: offIso(t.d ?? t.off), k: 'tn', ref: t.no, inc: 0, dec: t.val, why: t.why }));
  (s.adj ?? []).filter((x) => x.sid === sid).forEach((x) => e.push({ d: x.d == null ? null : offIso(x.d), k: 'dc', ref: x.no, inc: Math.max(0, x.amt), dec: Math.max(0, -x.amt), why: x.why }));
  e.sort((a, b) => (a.d ?? '').localeCompare(b.d ?? '') || KR[a.k] - KR[b.k]);
  const t = to || offIso(0), lo = (x: { d: string | null }) => !!from && (x.d ?? '') < from;
  const all = e.filter((x) => (x.d ?? '') <= t), head = all.filter(lo).reduce((a, x) => a + x.inc - x.dec, 0);
  let bal = head; const rows = all.filter((x) => !lo(x)).map((x) => ({ ...x, bal: (bal += x.inc - x.dec) }));
  return { from: from || null, to: t, head, rows, end: bal };
}
/* PTT-1: tiền trả trước chưa trừ vào phiếu nhập (chờ hàng + NCC đang giữ) — giảm nợ như máy chủ (sổ nợ đã ghi phiếu chi) */
export const preW = (s: PurState, sid: string) => s.pre?.w[sid] ?? 0;
export const preH = (s: PurState, sid: string) => s.pre?.h[sid] ?? 0;
export const preLeft = (o: Po) => (o.pre ? o.pre[0] - o.pre[1] : 0);
export const debtOf = (s: PurState, sid: string) => s.debt ? s.debt[sid] ?? 0 :
  (s.open[sid] ?? 0) - (s.credit[sid] ?? 0) - preW(s, sid) - preH(s, sid) + s.rc.filter((r) => r.sid === sid && r.st === 'Đã nhập').reduce((a, r) => a + r.payable - r.paid, 0);
export const overdue = (s: PurState, sid: string) => s.rc.filter((r) => r.sid === sid && r.st === 'Đã nhập' && r.payable > r.paid && (r.dueOff ?? 0) < 0).length;
const OPEN_PO = ['Đã gửi', 'NCC xác nhận', 'Nhận một phần', 'Hàng ở nhà xe'];
export const poOpen = (o: Po) => OPEN_PO.includes(o.st);
/* MH-7: hàng đang nằm ở nhà xe (chưa lấy) · số ngày từ ngày gửi · nhắc khi ≥ 1 ngày (Việc cần làm, Giao nhận) */
export const xeDays = (x: PoXe) => Math.round((Date.parse(new Date().toLocaleDateString('sv')) - Date.parse(x.d)) / 864e5);
export const xeWaits = (S: PurState) => S.po.filter((o) => o.xe && !o.xe.lay && poOpen(o)).sort((a, b) => a.xe!.d.localeCompare(b.xe!.d));
/* hàng đã đặt NCC chưa nhận ("đang về", đơn vị gốc) */
export function incoming(s: PurState, pid: string, vid: string | null) {
  let q = 0, po: Po | null = null;
  for (const o of s.po.filter(poOpen)) for (const l of o.lines) if (l.pid === pid && l.vid === vid && poLeft(l) > 0) { q += poLeft(l) * f(pid, l.unit, vid); po = o; }
  return po ? { q, po } : null;
}
/* đơn đặt khách đang mở thiếu hàng này (ORD-05): chỉ khi tồn không đủ cho các đơn */
export function waitingOrders(docs: Doc[], pid: string, vid: string | null) {
  const out = docs.filter((d) => d.kind === 'order' && isOpen(d)).map((d) => ({ no: d.no, q: d.lines.filter((l) => l.pid === pid && l.vid === vid).reduce((a, l) => a + remain(l) * f(pid, l.unit, vid), 0) })).filter((x) => x.q > 0);
  return stockOf(byId(pid), vid) < out.reduce((a, x) => a + x.q, 0) ? out : [];
}
/* giá + CK lần trước của cùng NCC; chưa có thì giá nhập gần nhất (NCC khác) */
/* PUR-21: giá + CK lần trước điền sẵn: (1) đúng NCC + đơn vị; (2) cùng NCC, đơn vị khác (quy đổi hệ số);
   (3) lần mua gần nhất của NCC khác (giá TRÊN HOÁ ĐƠN + CK, ghi nguồn, không phải giá nhập thực đã trừ CK tổng); (4) chưa từng mua: giá nhập gần nhất.
   PUR-23: NCC có CK mặc định và chưa từng mua NCC này (3, 4) thì CK dòng = CK mặc định */
/* NKG-1 ("duyệt cả 2 và code thẳng" 2026-12-17): hàng "NCC tính tiền theo kg" (cờ units[0].nkg) — dòng phiếu nhập gõ SL · kg · giá/kg,
   thành tiền = kg × giá/kg (làm tròn đồng), đơn giá = thành tiền ÷ SL, CK dòng 0 (= máy chủ purchase._pline) */
export const nkgOf = (pid: string) => !!byId(pid)?.units[0]?.nkg;
export const kgFix = (l: Pick<PLine, 'qty' | 'kg' | 'pk'>): Partial<PLine> => { const tt = Math.round((l.kg ?? 0) * (l.pk ?? 0)); return l.qty > 0 && tt > 0 ? { price: Math.round(tt / l.qty), dT: 'đ', dV: 0, tt, pE: true } : {}; };
/* lần nhập theo cân gần nhất của hàng / loại (cùng NCC trước): giá/kg, kg / 1 đơn vị gốc, ngày */
export function lastKg(s: PurState, sid: string | null, pid: string, vid: string | null) {
  let mine: { pk: number; kpb: number; d: string } | undefined, any: typeof mine;
  for (const r of s.rc.filter((y) => y.st === 'Đã nhập').sort((a, b) => b.off - a.off))
    for (const l of r.lines) {
      if (l.pid !== pid || l.vid !== vid || !l.pk || !l.kg || !l.qty) continue;
      const v = { pk: l.pk, kpb: l.kg / (l.qty * f(pid, l.unit, vid)), d: dm(r.off) };
      if (sid && r.sid === sid) mine ??= v;
      any ??= v;
    }
  return mine ?? any ?? null;
}
export function lastBuy(s: PurState, sid: string | null, pid: string, vid: string | null, unit: string) {
  const x = sid ? s.last[`${sid}|${pkey(pid, vid)}|${unit}`] : undefined, p = byId(pid);
  if (x) return { price: x.price, dT: x.dT, dV: x.dV, d: x.d };
  let same: [Rc, PLine] | undefined, mine: [Rc, PLine] | undefined, any: [Rc, PLine] | undefined;
  for (const r of s.rc.filter((y) => y.st === 'Đã nhập').sort((a, b) => b.off - a.off))
    for (const l of r.lines) {
      if (l.pid !== pid || l.vid !== vid || !l.price) continue;
      if (sid && r.sid === sid) { mine ??= [r, l]; if (l.unit === unit) same ??= [r, l]; }
      any ??= [r, l];
    }
  const h = same ?? mine ?? any, dck = sid ? sup(s, sid)?.ck : undefined, ck = dck ? { dT: '%' as Dt, dV: dck } : null;
  if (h) {
    const [r, l] = h, k = f(pid, unit, vid) / f(pid, l.unit, vid);
    return { price: Math.round(l.price * k), dT: l.dT, dV: l.dT === '%' ? l.dV : Math.round(l.dV * k), d: dm(r.off), ...(r.sid === sid ? { vr: l.vr } : { other: supName(s, r), ...ck }) };
  }
  return { price: r100(lastOf(p, vid) * f(pid, unit, vid)), dT: '%' as Dt, dV: 0, d: p.lastAt, other: p.lastNcc, ...ck };
}
/* PUR-20: đổi đ ↔ % của CK tổng đơn giữ nguyên số tiền chiết khấu (% giữ 4 chữ số thập phân).
   Đổi qua rồi đổi lại mà chưa sửa số thì trả đúng số đã gõ (tránh lệch vài đồng do làm tròn %) */
export function odSwap(e: Pick<Draft, 'dT' | 'dV' | 'odBack'>, goods: number): Pick<Draft, 'dT' | 'dV' | 'odBack'> {
  const dT: Dt = e.dT === '%' ? 'đ' : '%';
  let dV = dT === 'đ' ? Math.round((goods * e.dV) / 100) : goods ? Math.round((e.dV / goods) * 1e6) / 1e4 : 0;
  if (e.odBack?.dT === dT && e.odBack.at === e.dV) dV = e.odBack.dV;
  return { dT, dV, odBack: { dT: e.dT, dV: e.dV, at: dV } };
}
export const newLine = (s: PurState, sid: string | null, pid: string, vid: string | null, unit = buOf(byId(pid), vid), qty = 1): PLine => {
  const b = lastBuy(s, sid, pid, vid, unit);
  return { pid, vid, unit, qty, price: b.price, dT: b.dT, dV: b.dV, upd: true, ...('vr' in b && b.vr != null ? { vr: b.vr } : {}) };
};

/* ---- tính phiếu: CK dòng → giá sau CK → CK tổng đơn + phí phân bổ → giá nhập thực → giá vốn mới ---- */
export const netOf = (l: Pick<PLine, 'price' | 'dT' | 'dV'>) => (l.dT === '%' ? l.price * (1 - l.dV / 100) : Math.max(0, l.price - l.dV));
/* gõ thẳng giá sau CK thì tính ngược CK dòng */
export const discFromNet = (l: Pick<PLine, 'price' | 'dT'>, net: number) => (l.dT === '%' ? (l.price ? Math.round((1 - net / l.price) * 10000) / 100 : 0) : Math.max(0, l.price - net));
/* TTN-1 (= máy chủ purchase.calc): thành tiền chốt chỉ nhận khi khớp đơn giá × SL trong phần làm tròn */
export const ttOk = (l: PLine) => !!l.tt && l.qty > 0 && Math.abs(netOf(l) * l.qty - l.tt) <= l.qty / 2 + 1;
/* TTN-1: gõ thành tiền dòng → có đơn giá NCC (≥ thành tiền ÷ SL) thì tính CK dòng (đ); chưa có / thấp hơn → đơn giá = thành tiền ÷ SL, CK 0. Hàng tặng không chia */
export const fromTt = (l: PLine, tt: number): Partial<PLine> => { const per = tt / l.qty;
  return l.price > 0 && per <= l.price ? { dT: 'đ', dV: l.price - per, tt, pE: true } : { price: per, dT: 'đ', dV: 0, tt, pE: true }; };
/* MH-9C4 (= máy chủ purchase.calc): VAT tính trên giá trị dòng sau CK phiếu (chia CK phiếu theo giá trị), cộng vào giá nhập thực và phải trả */
export function calc(e: Pick<Draft, 'lines' | 'dT' | 'dV' | 'fee' | 'feeTo' | 'feeBy' | 'vat' | 'late'>) {
  const rows = e.lines.map((l) => { const net = Math.round(netOf(l)), qb = (l.qty + (l.tg ?? 0)) * f(l.pid, l.unit, l.vid), bq = method(l.pid) === 'avg';
    return { net, amt: ttOk(l) ? l.tt! : Math.round(net * l.qty), qb, real: 0, realBase: 0, realUnit: 0, odU: 0, feeU: 0, vat: 0, vatU: 0, old: 0, neu: 0, chg: 0, bq, m: (l.cd || !bq ? 'fixed' : 'avg') as 'fixed' | 'avg' }; });
  const goods = rows.reduce((a, r) => a + r.amt, 0), tq = rows.reduce((a, r) => a + r.qb, 0);
  const od = Math.round(e.dT === '%' ? (goods * e.dV) / 100 : Math.min(goods, e.dV));
  rows.forEach((r, i) => {
    const l = e.lines[i], p = byId(l.pid), sh = e.feeBy === 'qty' ? (tq ? r.qb / tq : 0) : goods ? r.amt / goods : 0;
    r.vat = e.vat ? ((r.amt - od * (goods ? r.amt / goods : 0)) * (e.vat.m === 'dong' ? l.vr ?? 0 : e.vat.r)) / 100 : 0; r.vatU = l.qty ? r.vat / l.qty : 0;
    r.real = r.amt - od * sh + e.fee * sh + r.vat; r.realBase = r.qb ? r.real / r.qb : 0; r.realUnit = l.qty ? r.real / l.qty : 0;
    r.odU = l.qty ? (od * sh) / l.qty : 0; r.feeU = l.qty ? (e.fee * sh) / l.qty : 0; /* PUR-17: phần CK tổng / phí của 1 đơn vị mua */
    r.old = costOf(p, l.vid);
    const st = Math.max(0, stockOf(p, l.vid));
    r.neu = !l.upd || !l.price ? r.old : r.m === 'fixed' ? r.realBase : (r.old * st + r.realBase * r.qb) / (st + r.qb || 1);
    r.chg = r.old ? r.neu / r.old - 1 : 0;
  });
  /* NH-1 (= backend _grp / _use): dòng cùng món tính vốn chung; hàng tặng (0đ) cùng món chia vào vốn khi phiếu có dòng mua món đó */
  const g = new Map<string, number[]>();
  e.lines.forEach((l, i) => { const k = pkey(l.pid, l.vid); g.set(k, [...(g.get(k) ?? []), i]); });
  for (const is of g.values()) {
    const paid = is.filter((i) => e.lines[i].upd && e.lines[i].price);
    if (!paid.length) { /* NCT-1 9a tặng đến sau (= máy chủ): vốn bình quân tồn hiện có chia lại cho cả phần tặng */
      if (e.late && is.every((i) => rows[i].m === 'avg')) { const r1 = rows[is[0]], st = Math.max(0, stockOf(byId(e.lines[is[0]].pid), e.lines[is[0]].vid)), q = is.reduce((a, i) => a + rows[i].qb, 0);
        for (const i of is) { rows[i].neu = (r1.old * st) / (st + q || 1); rows[i].chg = rows[i].old ? rows[i].neu / rows[i].old - 1 : 0; } }
      continue;
    }
    const use = is.filter((i) => paid.includes(i) || !e.lines[i].price), r1 = rows[use[0]], p = byId(e.lines[use[0]].pid), st = Math.max(0, stockOf(p, e.lines[use[0]].vid));
    const q = use.reduce((a, i) => a + rows[i].qb, 0), v = use.reduce((a, i) => a + rows[i].real, 0);
    const neu = use.some((i) => rows[i].m === 'fixed') ? (q ? v / q : r1.old) : (r1.old * st + v) / (st + q || 1);
    for (const i of use) { rows[i].neu = neu; rows[i].chg = rows[i].old ? neu / rows[i].old - 1 : 0; }
  }
  const vat = Math.round(rows.reduce((a, r) => a + r.vat, 0));
  return { rows, goods, od, fee: e.fee, vat, payable: goods - od + (e.feeTo === 'ncc' ? e.fee : 0) + vat };
}

/* hiệu ứng lên dữ liệu hàng (tồn, giá vốn, giá nhập gần nhất). ponytail: sửa thẳng dữ liệu giả trong bộ nhớ; backend làm khi có API */
export interface Eff { pid: string; vid: string | null; qb: number; cost?: number; last?: number; ncc?: string; by?: string; toCd?: boolean }
/* PUR-15: vốn lưu MỘT chỗ (costFix / variants.cost, cùng chỗ Hàng hoá sửa), phiếu nhập ghi nhật ký vốn như sửa tay */
export function applyEff(effs: Eff[], today = dm(0)) {
  for (const e of effs) {
    const p = byId(e.pid), k = pkey(e.pid, e.vid);
    if (e.vid) p.variants!.stock[e.vid] = (p.variants!.stock[e.vid] ?? 0) + e.qb; else p.stock += e.qb;
    if (e.cost != null) {
      const o = costOf(p, e.vid), v = Math.round(e.cost);
      if (e.vid) (p.variants!.cost ??= {})[e.vid] = v; else p.costFix = v;
      if (o !== v) HH.clog.push({ pid: p.id, k: e.vid, o, v, by: e.by ?? 'Phiếu nhập', at: today });
      if (e.toCd) p.costMode = inherit(p.cat || 'khac', 'cost').v === 'cd' ? '' : 'cd'; /* PUR-18 */
      p.costAt = today;
    }
    if (e.last != null) { over.last[k] = e.last; delete over.buy[k]; /* GN-1: bản giả chỉ có một giá */ p.lastAt = today; p.lastNcc = e.ncc ?? p.lastNcc; }
  }
}

/* xác nhận nhập kho (Chủ/Người nhà): trả về trạng thái mới, hiệu ứng lên hàng, kết quả cho bước 2 */
export function confirm(s: PurState, e: Draft, docs: Doc[], by = 'Lan') {
  /* PUR-14: mua lẻ không NCC: trả đủ ngay, không ghi nợ; nguồn giá nhập ghi "Mua lẻ · nơi mua" */
  const c = calc(e), sp: Pick<Sup, 'name' | 'term' | 'nodue'> & { id: string | null } = e.sid ? sup(s, e.sid)! : { id: null, name: supName(s, { sid: null, place: e.place }), term: 0 }, today = dm(0);
  if (!e.sid) e = { ...e, pay: c.payable };
  let n = s.n, no = e.no;
  if (!no) ({ n, no } = nextNo({ ...s, n }, 'PN'));
  const holds: string[] = [], sug: Sug[] = [], effs: Eff[] = [], last = { ...s.last }, cds: string[] = [];
  e.lines.forEach((l, i) => {
    const r = c.rows[i], p = byId(l.pid);
    waitingOrders(docs, l.pid, l.vid).forEach((w) => holds.push(`Giữ ${Math.min(w.q, r.qb)} ${p.units[0].n} ${nameOf(l)} cho ${w.no}`));
    const eff: Eff = { pid: l.pid, vid: l.vid, qb: r.qb, by: `${by} · ${no}` };
    if (l.upd && l.price > 0) {
      eff.cost = r.neu;
      if (l.cd && r.bq) { eff.toCd = true; cds.push(nameOf(l)); }
      if (Math.abs(r.chg) > 0.05 && baseOf(p, l.vid) && !sug.some((g) => g.k === pkey(l.pid, l.vid))) { /* NH-1: món nhiều dòng → một gợi ý */ const ob = baseOf(p, l.vid); sug.push({ k: pkey(l.pid, l.vid), pid: l.pid, vid: l.vid, nm: nameOf(l), oc: r.old, nc: r.neu, ob, nb: r100((ob * r.neu) / r.old), st: 'sau', no: no!, at: offIso(0) }); }
    }
    /* L4: hàng chưa có giá lẻ → luôn vào bảng đặt giá (giá gợi ý = vốn mới + NEW_PCT%, làm tròn theo bảng; sửa được) */
    if (l.price > 0 && !baseOf(p, l.vid) && !sug.some((g) => g.k === pkey(l.pid, l.vid))) sug.push({ k: pkey(l.pid, l.vid), pid: l.pid, vid: l.vid, nm: nameOf(l), oc: r.old, nc: r.neu || r.realBase, ob: 0, nb: rnd((r.neu || r.realBase) * (1 + NEW_PCT / 100), sugCfg()), st: 'sau', no: no!, at: offIso(0) });
    if (l.price > 0) { eff.last = r.realBase; eff.ncc = sp.name; if (e.sid) last[`${e.sid}|${pkey(l.pid, l.vid)}|${l.unit}`] = { price: l.price, dT: l.dT, dV: l.dV, d: today }; }
    effs.push(eff);
  });
  const rec: Rc = {
    no: no!, sid: e.sid, place: e.sid ? undefined : e.place ?? '', off: 0, inv: e.inv, st: 'Đã nhập', by, from: e.from ?? undefined, note: e.note, ph: e.ph, dT: e.dT, dV: e.dV, fee: e.fee, feeTo: e.feeTo, feeBy: e.feeBy,
    goods: c.goods, od: c.od, payable: c.payable, paid: e.pay, invD: e.invD || offIso(0), dueOff: sp.nodue ? undefined : (isoOff(e.invD) ?? 0) + sp.term /* C-1: hạn từ ngày HĐ NCC · MH-9C3 */,
    ...(e.vat ? { vat: { ...e.vat, amt: c.vat } } : {}),
    lines: e.lines.map((l, i) => ({ ...l, net: c.rows[i].net, real: Math.round(c.rows[i].realUnit) })),
  };
  const pc = [...s.pc];
  if (e.pay > 0) { const x = nextNo({ ...s, n }, 'PC'); n = x.n; pc.unshift({ no: x.no, sid: e.sid, off: 0, amt: e.pay, m: e.payM, why: (e.sid ? 'Trả NCC · ' : sp.name + ' · ') + no }); }
  if (e.fee > 0 && e.feeTo === 'other') { const x = nextNo({ ...s, n }, 'PC'); n = x.n; pc.unshift({ no: x.no, sid: null, off: 0, amt: e.fee, m: 'Tiền mặt', why: 'Phí vận chuyển nhập · ' + no }); }
  const po = s.po.map((o) => {
    if (o.no !== e.from) return o;
    const lines = o.lines.map((pl) => ({ ...pl, rec: pl.rec + e.lines.filter((l) => l.pid === pl.pid && l.vid === pl.vid && l.unit === pl.unit).reduce((a, l) => a + l.qty, 0) }));
    const done = lines.every((x) => poLeft(x) <= 0);
    return { ...o, lines, st: done ? 'Hoàn tất' : e.short === 'open' ? 'Nhận một phần' : 'Hoàn tất (thiếu)', recs: [...(o.recs ?? []), no!] };
  });
  const st: PurState = {
    ...s, n, pc, po, last, sup: e.sid ? s.sup.map((x) => (x.id === e.sid ? { ...x, mem: { vat: e.vat ?? null, dT: e.dT, dV: e.dV } } : x)) : s.sup, /* MH-9C5 bản giả */
    rc: e.no ? s.rc.map((x) => (x.no === e.no ? rec : x)) : [rec, ...s.rc],
    need: s.need.filter((x) => !e.lines.some((l) => l.pid === x.pid && l.vid === x.vid)),
  };
  /* PUR-19: công nợ NCC trước → sau phiếu này */
  return { st, effs, res: { no: no!, sup: sp.name, payable: c.payable, pay: e.pay, n: e.lines.length, holds, sug, cds, d0: e.sid ? debtOf(s, e.sid) : 0, d1: e.sid ? debtOf(st, e.sid) : 0 } };
}
/* nhân viên: chỉ SL, gửi Chủ nhập giá (PUR-10); kho chưa cộng */
export function submit(s: PurState, e: Draft, by = 'Hùng') {
  let n = s.n, no = e.no;
  if (!no) ({ n, no } = nextNo(s, 'PN'));
  const rec: Rc = { no: no!, sid: e.sid, place: e.sid ? undefined : e.place ?? '', off: 0, inv: e.inv, st: 'Chờ nhập giá', by, from: e.from ?? undefined, note: e.note, dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', goods: 0, od: 0, payable: 0, paid: 0,
    lines: e.lines.map((l) => ({ ...l, price: 0, dT: '%', dV: 0 })) };
  return { st: { ...s, n, rc: e.no ? s.rc.map((x) => (x.no === e.no ? rec : x)) : [rec, ...s.rc] }, no: no! };
}
/* PUR-14: gán NCC sau cho phiếu mua lẻ: chỉ đổi trường NCC, không đổi số liệu */
export const assignSup = (s: PurState, no: string, sid: string): PurState => ({ ...s, rc: s.rc.map((r) => (r.no === no ? { ...r, sid, place: undefined } : r)) });
/* MHG-1 A1: gợi ý giá theo vốn cũ → mới máy chủ trả khi nhập kho (máy có thể chưa tải hồ sơ vừa sửa ở máy khác).
   Giữ dòng hàng chưa có giá lẻ (L4); dòng có giá lẻ: lệch > 5% theo số máy chủ mới gợi ý */
export type SrvCost = { pid: string; vid: string | null; oc: number; nc: number };
export function sugSrv(loc: Sug[], cs: SrvCost[], no: string): Sug[] {
  const at = offIso(0), out = loc.filter((g) => !g.ob).map((g) => ({ ...g, no }));
  for (const c of cs) {
    const k = pkey(c.pid, c.vid), p = byId(c.pid), ob = p ? baseOf(p, c.vid) : 0;
    if (out.some((g) => g.k === k) || !ob || !c.oc || Math.abs(c.nc / c.oc - 1) <= 0.05) continue;
    out.push({ k, pid: c.pid, vid: c.vid, nm: nameOf(c), oc: c.oc, nc: c.nc, ob, nb: r100((ob * c.nc) / c.oc), st: 'sau', no, at });
  }
  return out;
}
/* MH-8 gợi ý giá bán (PUR-06): giá lẻ giữ biên lãi rồi làm tròn; giá nhóm theo nhóm đang khai (% mặc định của nhóm | giữ chênh lệch cũ); giá sàn đổi cùng tỉ lệ */
export interface SugCfg { step: number; up: boolean; keep: boolean }
export const NEW_PCT = 30; /* L4: % lãi gợi ý cho hàng chưa có giá bán (ponytail: cố định; đưa vào Cài đặt / theo nhóm khi cần) */
const SUGK = 'spos.sug.v1';
export const sugCfg = (): SugCfg => { try { return { step: 1000, up: true, keep: false, ...JSON.parse(localStorage.getItem(SUGK) || '{}') }; } catch { return { step: 1000, up: true, keep: false }; } };
export const setSugCfg = (c: SugCfg) => { try { localStorage.setItem(SUGK, JSON.stringify(c)); } catch { /* máy không cho lưu: dùng mặc định */ } };
export const rnd = (v: number, c: SugCfg) => (!c.step ? Math.round(v) : (c.up ? Math.ceil(v / c.step - 1e-9) : Math.round(v / c.step)) * c.step);
export type SugG = { n: string; na?: boolean; o?: number; v?: number; ro?: string; bad?: boolean };
export function sugCalc(g: Sug, c: SugCfg) {
  const p = byId(g.pid), nb = g.nbm || !g.ob ? g.nb : rnd((g.ob * g.nc) / g.oc, c); /* L4: chưa có giá cũ → giá gợi ý lúc nhập */
  const gs: SugG[] = HH.groups.map(({ n, k }) => {
    const o = gpOf(p, g.vid, n);
    if (o == null) return { n, na: true };
    const x = g.vid ? undefined : p.gp?.[n];
    if (x?.pct != null) return { n, o, v: r100(nb * (1 - x.pct / 100)), ro: `giảm ${x.pct}% riêng` };
    const v = g.gs?.[n] ?? rnd(c.keep && g.ob ? (o * nb) / g.ob : nb * k, c);
    return { n, o, v, bad: v < g.nc };
  });
  return { nb, gs, bad: gs.some((x) => x.bad), pct: nb ? Math.round((1 - g.nc / nb) * 100) : 0 };
}
/* áp các dòng "Áp": giá lẻ (+ giá sàn), giá nhóm chỉ ghi khi khác giá tự suy ra theo giá lẻ mới. Trả về mã hàng đã đổi (để gửi máy chủ). ponytail: sửa thẳng danh mục ở máy rồi đồng bộ */
/* giá lẻ riêng của đơn vị phụ (hộp, thùng…) sẽ đổi theo khi Áp (cùng tỷ lệ với giá lẻ, làm tròn như giá lẻ) */
export function sugUnits(g: Sug, c = sugCfg()): { n: string; o: number; v: number }[] {
  const p = byId(g.pid), ob = (g.vid ? p.variants!.price[g.vid] : p.base) || 0, nb = sugCalc(g, c).nb;
  if (!ob || ob === nb) return [];
  const us = g.vid ? Object.entries(p.variants!.ov?.[g.vid]?.ugp ?? {}).map(([n, m]) => [n, m['Lẻ']] as const) : p.units.slice(1).map((u) => [u.n, u.fixed] as const);
  return us.filter(([, o]) => !!o).map(([n, o]) => ({ n, o: o!, v: rnd((o! * nb) / ob, c) }));
}
export function applySug(list: Sug[], c = sugCfg()) {
  const ids = new Set<string>();
  for (const g of list.filter((x) => x.st === 'ap')) {
    const p = byId(g.pid), r = sugCalc(g, c), ob = (g.vid ? p.variants!.price[g.vid] : p.base) || 0;
    /* lỗi 2026-12-03: Áp chỉ đổi đơn vị chính → đơn vị phụ có giá riêng (hộp, thùng…) giữ giá cũ. Giá riêng đơn vị phụ (lẻ + nhóm) đổi cùng tỷ lệ, làm tròn như giá lẻ */
    scaleUnits(p, g.vid, ob, r.nb, (v) => rnd(v, c));
    if (g.vid) p.variants!.price[g.vid] = r.nb; else { p.floor = p.base ? r100((p.floor * r.nb) / p.base) : p.floor; p.base = r.nb; } /* L4: hàng chưa có giá: giữ giá sàn */
    for (const x of r.gs) {
      if (x.na || x.ro || x.v == null || x.v === gpOf(p, g.vid, x.n)) continue;
      if (g.vid) { const ov = (p.variants!.ov ??= {}); ov[g.vid] = { ...ov[g.vid], gp: { ...ov[g.vid]?.gp, [x.n]: x.v } }; }
      else { p.gp ??= Object.fromEntries(HH.groups.map((y) => [y.n, {}])); p.gp[x.n] = { p: x.v }; }
    }
    ids.add(g.pid);
  }
  return [...ids];
}

/* trả nợ NCC: gạch nợ đầu kỳ rồi phiếu nhập cũ trước */
export function payDebt(s: PurState, sid: string, amt: number, m: string, d?: string) {
  let left = amt;
  const o = Math.min(s.open[sid] ?? 0, left); left -= o;
  const rc = [...s.rc].sort((a, b) => a.off - b.off).map((r) => { if (r.sid !== sid || r.st !== 'Đã nhập') return r; const y = Math.min(r.payable - r.paid, left); left -= y; return { ...r, paid: r.paid + y }; });
  const x = nextNo(s, 'PC'), pc: Voucher = { no: x.no, sid, off: 0, ...(d ? { d: isoOff(d) ?? 0 } : {}), amt: amt - left, m, why: 'Trả nợ NCC' };
  return { st: { ...s, n: x.n, open: { ...s.open, [sid]: (s.open[sid] ?? 0) - o }, rc: s.rc.map((r) => rc.find((y) => y.no === r.no)!), pc: [pc, ...s.pc] }, pc };
}
/* TN-1 (bản giả; bản thật máy chủ POST purchase/pays {docs}): gạch đúng các phiếu chọn, mỗi phiếu không quá còn nợ (P-2) */
export const payRows = (s: PurState, sid: string) => [
  ...((s.open[sid] ?? 0) > 0 ? [{ no: '', name: 'Nợ chung', sub: 'đầu kỳ · điều chỉnh tăng', inv: '', due: null as number | null, left: s.open[sid] }] : []),
  ...s.rc.filter((r) => r.sid === sid && r.st === 'Đã nhập' && r.payable > r.paid).sort((a, b) => a.off - b.off)
    .map((r) => ({ no: r.no, name: r.no, sub: r.inv ? 'HĐ ' + r.inv : '', inv: r.invD ?? '', due: r.dueOff ?? null, left: r.payable - r.paid })),
];
export function payByDoc(s: PurState, sid: string, al: PayAl[], m: string, d?: string) {
  const rows = payRows(s, sid), bad = al.find((x) => { const r = rows.find((y) => y.no === x.no); return !r || !(x.amt > 0) || x.amt > r.left; });
  if (!al.length || bad) throw new Error(bad ? `${bad.no || 'Nợ chung'}: trả từ 1đ đến số còn nợ` : 'Chọn ít nhất một phiếu cần trả');
  const amt = al.reduce((a, x) => a + x.amt, 0), o = al.find((x) => !x.no)?.amt ?? 0, x = nextNo(s, 'PC');
  const pc: Voucher = { no: x.no, sid, off: 0, ...(d ? { d: isoOff(d) ?? 0 } : {}), amt, m, why: 'Trả nợ NCC theo phiếu: ' + al.map((y) => y.no || 'nợ chung').join(', '), al };
  const rc = s.rc.map((r) => { const y = al.find((z) => z.no && z.no === r.no); return y ? { ...r, paid: r.paid + y.amt } : r; });
  return { st: { ...s, n: x.n, open: { ...s.open, [sid]: (s.open[sid] ?? 0) - o }, rc, pc: [pc, ...s.pc] }, pc };
}
/* TN-4: nội dung chuyển khoản ghi số phiếu (tối đa 3 rồi "+n") */
export const payMemo = (al: PayAl[] | null, supName: string) => (al?.length ? 'TRA ' + al.slice(0, 3).map((x) => x.no || 'NO CHUNG').join(' ') + (al.length > 3 ? ` +${al.length - 3}` : '') : 'TRA NO ' + supName.toUpperCase());
/* Lát D · D-2 (bản giả; bản thật máy chủ POST purchase/adjs): tăng → nợ chung (trả nợ gạch trước); giảm → gạch nợ chung rồi phiếu nhập cũ trước,
   không phiếu chi, không đụng quỹ. d = yyyy-mm-dd, null = nợ đầu kỳ (trước mọi chứng từ) */
export function adjDebt(s: PurState, sid: string, amt: number, d: string | null, why: string, by: string) {
  const open0 = { ...(s.open0 ?? {}) }; if (open0[sid] == null) open0[sid] = s.open[sid] ?? 0;
  let open = s.open[sid] ?? 0, rc = s.rc;
  if (amt > 0) open += amt;
  else {
    let left = -amt; const o = Math.min(open, left); open -= o; left -= o;
    const upd = [...s.rc].sort((a, b) => a.off - b.off).map((r) => { if (r.sid !== sid || r.st !== 'Đã nhập') return r; const y = Math.min(r.payable - r.paid, left); left -= y; return { ...r, paid: r.paid + y }; });
    rc = s.rc.map((r) => upd.find((y) => y.no === r.no)!);
  }
  const x = nextNo(s, 'DC'), dc: SupAdj = { no: x.no, sid, off: 0, d: d ? isoOff(d) : null, amt, why, by };
  return { st: { ...s, n: x.n, open: { ...s.open, [sid]: open }, open0, rc, adj: [dc, ...(s.adj ?? [])] }, dc };
}
export function docDC(s: PurState, no: string): PrintDoc {
  const x = (s.adj ?? []).find((y) => y.no === no)!, sp = sup(s, x.sid)!;
  return {
    type: 'Phiếu điều chỉnh nợ NCC', title: 'PHIẾU ĐIỀU CHỈNH CÔNG NỢ', no: x.no, date: x.d == null ? 'nợ đầu kỳ' : D(x.d), def: 'A5', opts: ['notes', 'sign', 'store'],
    parties: [['Nhà cung cấp', `${sp.name} · ${sp.phone}`], ['Lý do', x.why], ['Người lập', x.by]],
    totals: [[x.amt > 0 ? 'TĂNG NỢ' : 'GIẢM NỢ', Math.abs(x.amt), 'big']], notes: 'Không phát sinh thu / chi tiền.', signs: ['Người lập', 'Chủ cửa hàng'],
  };
}
/* trả hàng NCC (PUR-09): theo giá nhập thực của phiếu gốc; trừ nợ hoặc NCC hoàn tiền */
export function returnTo(s: PurState, no: string, qtys: number[], how: 'debt' | 'cash', why: string) {
  const r = s.rc.find((x) => x.no === no)!, lines: Tn['lines'] = [], effs: Eff[] = [];
  let val = 0;
  const rl = r.lines.map((l, i) => {
    const q = qtys[i] ?? 0; if (!q) return l;
    const pr = Math.round(l.real ?? l.net ?? l.price);
    val += q * pr; lines.push({ pid: l.pid, vid: l.vid, unit: l.unit, qty: q, price: pr }); effs.push({ pid: l.pid, vid: l.vid, qb: -q * f(l.pid, l.unit, l.vid) });
    return { ...l, ret: (l.ret ?? 0) + q };
  });
  if (!r.sid) how = 'cash'; /* mua lẻ không có công nợ để trừ */
  let x = nextNo(s, 'TN'); const tn: Tn = { no: x.no, sid: r.sid, off: 0, from: no, val, how, why, lines };
  let st: PurState = { ...s, n: x.n, tn: [tn, ...s.tn], rc: s.rc.map((y) => (y.no === no ? { ...y, lines: rl } : y)) };
  if (how === 'debt' && r.sid) st = { ...st, credit: { ...st.credit, [r.sid]: (st.credit[r.sid] ?? 0) + val } };
  else { x = nextNo(st, 'PT'); st = { ...st, n: x.n, pt: [{ no: x.no, sid: r.sid, off: 0, amt: val, m: 'Tiền mặt', why: 'NCC hoàn tiền · ' + tn.no }, ...st.pt] }; }
  return { st, tn, effs };
}

/* ---- mẫu in (PRT-11) ---- */
const ckTxt = (l: PLine) => (l.dV ? (l.dT === '%' ? String(l.dV).replace('.', ',') + '%' : fmt(l.dV) + 'đ') : '');
const rows = (ls: PLine[]) => ls.map((l) => { const net = l.net ?? Math.round(netOf(l)), ck = ckTxt(l); return { name: nameOf(l), al: l.vid ? alTxt(byId(l.pid), l.vid) : '', sub: byId(l.pid).spec, q: `${l.qty} ${l.unit}`, price: l.price, ck, net, amt: Math.round(net * l.qty), l80: `${l.qty} ${l.unit} × ${fmt(net)}${ck ? ` (CK ${ck})` : ''}` }; });
const D = (off: number) => dm(off) + '/2026';
export function docPN(s: PurState, no: string, old?: number /* B7: nợ cũ trước ngày HĐ (máy chủ / sổ giả) */): PrintDoc {
  const r = s.rc.find((x) => x.no === no)!, sp = sup(s, r.sid);
  const o = old ?? (sp ? ledgerMock(s, sp.id, null, offIso(invOff(r) - 1)).end : 0);
  return {
    type: 'Phiếu nhập', title: 'PHIẾU NHẬP HÀNG', no: r.no, date: D(r.off), def: 'A5', opts: ['sub', 'al', 'notes', 'sign', 'store'],
    parties: [['Nhà cung cấp', sp ? `${sp.name} · ${sp.phone}` : supName(s, r)], ['Số HĐ NCC', (r.inv || '—') + (r.invD ? ' · ' + dmy(r.invD) : '')], ['Người nhập', r.by], ...(r.from ? [['Theo đơn mua', r.from] as [string, string]] : [])],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, ...(r.lines.some((l) => l.tg) ? [{ k: 'tg', t: 'Tặng' }] : []), { k: 'price', t: 'Đơn giá', m: true }, { k: 'ck', t: 'CK', r: true }, { k: 'net', t: 'Giá sau CK', m: true }, { k: 'amt', t: 'Thành tiền', m: true, tot: true }],
    lines: rows(r.lines).map((x, i) => { const l = r.lines[i], kg = l.kg && l.pk ? `Cân ${String(l.kg).replace('.', ',')} kg × ${fmt(l.pk)}đ/kg` : ''; /* NKG-1: đối chiếu HĐ NCC tính theo kg */
      return { ...x, tg: l.tg ? `${l.tg} ${l.unit}` : '', ...(l.tg ? { l80: x.l80 + ` + tặng ${l.tg}` } : {}), ...(kg ? { sub: x.sub ? x.sub + ' · ' + kg : kg } : {}) }; }),
    totals: [['Tiền hàng (sau CK dòng)', r.goods], ['CK tổng đơn', r.od ? -r.od : 0], ...(r.feeTo === 'ncc' && r.fee ? [['Phí vận chuyển (NCC)', r.fee] as [string, number]] : []), [sp ? 'PHẢI TRẢ NCC' : 'PHẢI TRẢ (mua lẻ)', r.payable, 'big'], ['Đã trả', r.paid], ['Còn nợ', r.payable - r.paid],
      ...(sp ? [[`Nợ cũ (trước ${dmy(r.invD ?? offIso(r.off))})`, o], ['Phát sinh', r.payable], ['NỢ SAU HĐ', o + r.payable, 'big']] as NonNullable<PrintDoc['totals']> : []),
      ...kgRow(shop.kgShow, 'pn', r.lines.map((l) => ({ pid: l.pid, vid: l.vid || null, unit: l.unit, qty: l.qty })))], /* CN-1: đối chiếu cước xe */
    notes: r.note || (r.fee && r.feeTo !== 'ncc' ? `Phí vận chuyển ${fmt(r.fee)}đ trả xe ngoài, đã phân bổ vào giá vốn.` : ''), signs: ['Người giao hàng', 'Người nhận hàng'],
  };
}
export function docDM(s: PurState, no: string): PrintDoc {
  const o = s.po.find((x) => x.no === no)!, sp = sup(s, o.sid)!;
  return {
    type: 'Đơn mua NCC', title: 'ĐƠN MUA HÀNG', no: o.no, date: D(o.off), def: 'A5', opts: ['sub', 'al', 'notes', 'sign', 'store'],
    parties: [['Gửi', `${sp.name} · ${sp.phone}`], ['Ngày cần hàng', dm(o.expOff)]],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'price', t: 'Đơn giá dự kiến', m: true }, { k: 'amt', t: 'Thành tiền', m: true, tot: true }],
    lines: o.lines.map((l) => ({ name: nameOf(l), al: l.vid ? alTxt(byId(l.pid), l.vid) : '', sub: byId(l.pid).spec, q: `${l.qty} ${l.unit}${l.tg ? ` + tặng ${l.tg}` : ''}`, price: l.price, amt: l.qty * l.price, l80: `${l.qty} ${l.unit} × ${fmt(l.price)}` })),
    totals: [['TỔNG DỰ KIẾN', o.lines.reduce((a, l) => a + l.qty * l.price, 0), 'big'], ...kgRow(shop.kgShow, 'pn', o.lines.map((l) => ({ pid: l.pid, vid: l.vid || null, unit: l.unit, qty: l.qty })))], notes: 'Vui lòng xác nhận số lượng và ngày giao qua Zalo/điện thoại.', signs: ['Người lập đơn'],
  };
}
export function docTN(s: PurState, no: string): PrintDoc {
  const t = s.tn.find((x) => x.no === no)!;
  return {
    type: 'Phiếu trả NCC', title: ({ tra: 'PHIẾU TRẢ HÀNG NHÀ CUNG CẤP', doi: 'PHIẾU GỬI NCC ĐỔI HÀNG', sua: 'PHIẾU GỬI NCC SỬA HÀNG' } as const)[tnKind(t)], no: t.no, date: D(t.off), def: 'A5', opts: ['sub', 'notes', 'sign', 'store'],
    parties: [['Nhà cung cấp', supName(s, t)], ['Theo phiếu nhập', t.from || '—'], ['Lý do', t.why]],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'price', t: 'Giá nhập thực', m: true }, { k: 'amt', t: 'Thành tiền', m: true, tot: true }],
    lines: (t.lines.length ? t.lines : (t.items ?? []).map((x) => ({ ...x, price: 0 }))).map((l) => ({ name: nameOf(l), q: `${l.qty} ${l.unit}`, price: l.price, amt: l.qty * l.price, l80: `${l.qty} ${l.unit}${l.price ? ' × ' + fmt(l.price) : ''}` })),
    totals: [tnKind(t) === 'tra' ? ['GIÁ TRỊ TRẢ', t.val ?? 0, 'big'] : ['GIÁ TRỊ HÀNG GỬI', t.lines.reduce((a, l) => a + l.qty * l.price, 0), 'big'], [tnSt(t) !== 'xong' ? (tnKind(t) === 'tra' ? 'Chờ NCC xác nhận' : 'Chờ NCC ' + (tnKind(t) === 'doi' ? 'đổi' : 'sửa') + ' · nhận về không tính tiền') : t.how === 'debt' ? 'Trừ vào nợ NCC' : t.how === 'none' ? 'Đổi hàng / không tính tiền' : 'NCC hoàn tiền', t.val ?? 0]], signs: ['Bên NCC', 'Cửa hàng'],
  };
}
/* NCT-1 7a phiếu thu NCC trả tiền (NCC nợ cửa hàng) */
export function docPT(s: PurState, x: { no: string; sid: string; amt: number; m: string; d: number; note: string; left: number; by: string }): PrintDoc {
  const sp = sup(s, x.sid)!;
  return { type: 'Phiếu thu', title: 'PHIẾU THU', no: x.no, date: D(x.d), def: 'A5', opts: ['notes', 'sign', 'store'],
    parties: [['Người nộp', `${sp.name} · ${sp.phone}`], ['Nội dung', 'Thu NCC trả tiền (NCC nợ cửa hàng)' + (x.note ? ' · ' + x.note : '')], ['Hình thức', x.m], ['Người lập', x.by]],
    totals: [['SỐ TIỀN', x.amt, 'big'], ['NCC còn nợ cửa hàng', x.left]], signs: ['Người lập', 'Người nộp'] };
}
/* NCT-1 8a phiếu NCC giảm giá HĐ: phần giảm chia theo tiền từng dòng (vốn chỉ in cho Chủ / Người nhà — chỉ họ lập được phiếu này) */
export type GhRes = { no: string; pn: string; amt: number; hd: number; debt: number; ls: { i: number; s: number; o?: number; n?: number; x?: string }[] };
export function docGH(s: PurState, r: GhRes, why: string): PrintDoc {
  const pn = s.rc.find((x) => x.no === r.pn)!, sp = sup(s, pn.sid);
  return { type: 'Phiếu giảm giá HĐ', title: 'PHIẾU NCC GIẢM GIÁ HOÁ ĐƠN', no: r.no, date: D(0), def: 'A5', opts: ['notes', 'sign', 'store'],
    parties: [['Nhà cung cấp', sp ? `${sp.name} · ${sp.phone}` : supName(s, pn)], ['Phiếu nhập', pn.no + (pn.inv ? ` · HĐ ${pn.inv}` : '')], ['Lý do', why]],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'amt', t: 'Phần giảm', m: true, tot: true }, { k: 'q', t: 'Vốn / đv cũ → mới' }],
    lines: r.ls.map((x) => { const l = pn.lines[x.i]; return { name: l ? nameOf(l) : '—', amt: x.s, q: x.o != null && x.n != null ? `${fmt(x.o)} → ${fmt(x.n)}${x.x ? ' · ' + x.x : ''}` : x.x ?? '', l80: fmt(x.s) + (x.x ? ' · ' + x.x : '') }; }),
    totals: [['TỔNG GIẢM', r.amt, 'big'], ['Trừ vào nợ HĐ', r.hd], ...(r.amt > r.hd ? [['Trừ nợ khác / NCC nợ cửa hàng', r.amt - r.hd] as [string, number]] : []), [r.debt < 0 ? 'NCC NỢ CỬA HÀNG' : 'CÒN NỢ NCC', Math.abs(r.debt), 'big']],
    notes: 'Không phát sinh thu / chi tiền. Phần giảm tính vào giá vốn hàng còn tồn.', signs: ['Người lập', 'Chủ cửa hàng'] };
}
export function docPC(s: PurState, no: string): PrintDoc {
  const v = [...s.pc, ...s.pt].find((x) => x.no === no)!, sp = sup(s, v.sid), thu = no.startsWith('PT');
  return {
    type: thu ? 'Phiếu thu' : 'Phiếu chi', title: thu ? 'PHIẾU THU' : 'PHIẾU CHI', no: v.no, date: D(v.off), def: 'A5', opts: ['notes', 'sign', 'store'],
    parties: [[thu ? 'Người nộp' : 'Người nhận', sp?.name ?? 'Xe ngoài'], ['Nội dung', v.why], ['Hình thức', v.m], ...(sp && !thu && v.m === 'Chuyển khoản' ? [['Tài khoản', sp.bank] as [string, string]] : [])],
    ...(v.al?.length ? { cols: [{ k: 'name', t: 'Gạch nợ', main: true }, { k: 'amt', t: 'Số tiền', m: true, tot: true }] as PrintDoc['cols'], lines: v.al.map((x) => ({ name: x.no || 'Nợ chung (đầu kỳ, điều chỉnh)', amt: x.amt, l80: '' })) } : {}),
    totals: [['SỐ TIỀN', v.amt, 'big']], signs: ['Người lập', thu ? 'Người nộp' : 'Người nhận'],
  };
}
/* B7: đối chiếu công nợ theo kỳ, theo ngày chứng từ (sổ từ máy chủ hoặc sổ giả) */
const KN: Record<string, string> = { dau: 'Nợ đầu kỳ', dc: 'Điều chỉnh', pn: 'Phiếu nhập', tt: 'Đã trả', tn: 'Trả hàng', thu: 'NCC trả tiền', gh: 'NCC giảm giá HĐ', dn: 'Điều chỉnh phiếu nhập' };
export const ledName = (x: LedRow) => (x.k === 'dau' ? KN.dau : KN[x.k] + ' · ' + x.ref);
export function docRecon(s: PurState, sid: string, led: Led = ledgerMock(s, sid)): PrintDoc {
  const sp = sup(s, sid)!;
  return {
    type: 'Đối chiếu công nợ NCC', title: 'BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ', date: (led.from ? `từ ${dmy(led.from)} ` : '') + 'đến ' + dmy(led.to) + (dmy(led.to).length === 5 ? '/' + new Date().getFullYear() : ''), def: 'A5', opts: ['notes', 'sign', 'store'],
    parties: [['Nhà cung cấp', `${sp.name} · ${sp.phone}`], ['Theo', 'ngày chứng từ (ngày HĐ của NCC)']],
    cols: [{ k: 'd', t: 'Ngày' }, { k: 'name', t: 'Chứng từ', main: true }, { k: 'inc', t: 'Tăng', m: true }, { k: 'dec', t: 'Giảm', m: true }, { k: 'amt', t: 'Còn nợ', m: true }],
    lines: led.rows.map((x) => ({ d: x.d ? dmy(x.d) : 'đầu kỳ', name: ledName(x), sub: x.inv ? 'HĐ ' + x.inv : x.why ?? '', inc: x.inc || '', dec: x.dec || '', amt: x.bal, l80: `${x.d ? dmy(x.d) : 'đầu kỳ'} · ${ledName(x)}${x.inc ? ' +' + fmt(x.inc) : ''}${x.dec ? ' −' + fmt(x.dec) : ''}` })),
    totals: [['Nợ đầu kỳ', led.head], ['NỢ CUỐI KỲ', led.end, 'big']], notes: 'Hai bên thống nhất số liệu trên.', signs: ['Đại diện NCC', 'Đại diện cửa hàng'],
  };
}

/* ===================== SRC-09 Cần mua: so giá NCC → chọn NCC → SL dự kiến → lập đơn ===================== */
export type Offer = { sid: string; n: number; last?: { off: number; qty: number; unit: string; price: number; dT: Dt; dV: number; net: number; real: number }; q?: { price: number; off: number; exp: number; by: string }; ok: boolean; cmp: number | null };
/* mọi NCC từng bán (lần mua gần nhất, quy về đơn vị mua) + báo giá mới; rẻ nhất trước. Giá so sánh = báo giá còn hạn, không thì giá sau CK lần mua gần nhất */
export function offers(s: PurState, x: { pid: string; vid: string | null }): Offer[] {
  const p = byId(x.pid), fb = f(x.pid, buOf(p, x.vid), x.vid), m = new Map<string, Offer>();
  const get = (sid: string) => m.get(sid) ?? (m.set(sid, { sid, n: 0, ok: false, cmp: null }), m.get(sid)!);
  for (const r of s.rc.filter((y) => y.st === 'Đã nhập' && y.sid).sort((a, b) => b.off - a.off))
    for (const l of r.lines) {
      if (l.pid !== x.pid || l.vid !== x.vid || !l.price) continue;
      const o = get(r.sid!); o.n++;
      if (!o.last) { const k = fb / f(l.pid, l.unit, l.vid), net = l.net ?? netOf(l); o.last = { off: r.off, qty: l.qty, unit: l.unit, price: l.price * k, dT: l.dT, dV: l.dT === '%' ? l.dV : l.dV * k, net: net * k, real: (l.real ?? net) * k }; }
    }
  for (const q of s.quotes) {
    if (q.pid !== x.pid || q.vid !== x.vid) continue;
    const o = get(q.sid);
    if (!o.q || q.off >= o.q.off) o.q = { price: (q.price * fb) / f(q.pid, q.unit, q.vid), off: q.off, exp: q.exp, by: q.by };
  }
  const out = [...m.values()];
  for (const o of out) { o.ok = !!o.q && o.q.exp >= 0; o.cmp = o.ok ? o.q!.price : o.last ? o.last.net : null; }
  return out.sort((a, b) => +(a.cmp == null) - +(b.cmp == null) || (a.cmp ?? 0) - (b.cmp ?? 0));
}
/* SL dự kiến gợi ý (đơn vị mua) = cần − đang về; đang về đủ = 0 */
export const needSug = (s: PurState, x: Need) => { const inc = incoming(s, x.pid, x.vid); return Math.ceil(Math.max(0, x.qty - (inc?.q ?? 0)) / f(x.pid, buOf(byId(x.pid), x.vid), x.vid)); };
/* NCC chọn: chọn tay → rẻ nhất có giá → không có; giá dự kiến theo NCC đó (gõ tay thì theo ô) */
export function needPick(s: PurState, x: Need) {
  const of = offers(s, x), o0 = of.find((y) => y.cmp != null && y.sid !== x.osid) /* MH-12: NCC cũ giao thiếu không gợi ý trước */, sid = x.sid ?? o0?.sid ?? '', o = of.find((y) => y.sid === sid);
  const src = x.price != null ? { price: x.price, dT: '%' as Dt, dV: 0 } : o?.ok ? { price: o.q!.price, dT: '%' as Dt, dV: 0 } : o?.last ? { price: o.last.price, dT: o.last.dT, dV: o.last.dV } : { price: 0, dT: '%' as Dt, dV: 0 };
  return { sid, of, src, net: netOf(src), buy: x.buy ?? needSug(s, x) };
}
/* lập đơn mua: mỗi NCC một đơn; hàng đã đặt rời Cần mua (hiện "đang về") */
export function orderNeeds(s: PurState, xs: Need[]) {
  const g = new Map<string, Need[]>();
  for (const x of xs) { const k = needPick(s, x); if (k.sid && k.buy > 0) g.set(k.sid, [...(g.get(k.sid) ?? []), x]); }
  let st = s; const nos: string[] = [];
  for (const [sid, ls] of g) {
    const x = nextNo(st, 'DM');
    st = { ...st, n: x.n, po: [{ no: x.no, sid, off: 0, expOff: 3, st: 'Đã gửi', lines: ls.map((n) => { const k = needPick(s, n); return { pid: n.pid, vid: n.vid, unit: buOf(byId(n.pid), n.vid), qty: k.buy, rec: 0, price: Math.round(k.net), ...(n.tg ? { tg: n.tg } : {}) }; }) }, ...st.po] };
    nos.push(`${x.no} (${sup(s, sid)!.name})`);
  }
  const done = new Set([...g.values()].flat());
  return { st: { ...st, need: st.need.filter((x) => !done.has(x)) }, nos };
}

/* ===================== SRC-11 phiếu báo kho · INV-15 chờ duyệt tồn ===================== */
export const BK_SRC: Record<BkSrc, string> = { het: 'Hết hàng', sap: 'Sắp hết', hoi: 'Khách hỏi không có', hu: 'Hàng hư hỏng' };
/* gửi phiếu: món khớp tự ghi kiểm, món lệch chờ duyệt, SL cần mua vào Cần mua ngay (gộp nếu có, khách hỏi +1) */
export function sendCount(s: PurState, d: { shelf: string; items: BkItem[] }, by: string, at: string) {
  const x = nextNo(s, 'BK'); let kh = 0, ch = 0, nd = 0;
  const need = s.need.map((n) => ({ ...n })), counts = [...s.counts];
  for (const it of d.items) {
    const sys = stockOf(byId(it.pid), it.vid), cnt = it.cnt ?? 0, q = it.need ?? 0, ok = cnt === sys;
    counts.push({ no: x.no, by, at, shelf: d.shelf, pid: it.pid, vid: it.vid, sys, cnt, need: q, src: it.src, note: it.note, st: ok ? 'khop' : 'cho' });
    if (ok) kh++; else ch++;
    if (q > 0) {
      nd++; const n = need.find((y) => y.pid === it.pid && y.vid === it.vid);
      if (n) { n.qty = Math.max(n.qty, q); if (it.src === 'hoi') n.asks++; }
      else need.push({ pid: it.pid, vid: it.vid, qty: q, src: `${BK_SRC[it.src]} · ${x.no}`, asks: it.src === 'hoi' ? 1 : 0, by, note: it.note || undefined });
    }
  }
  const rc = s.recount.filter((r) => !d.items.some((it) => it.pid === r.pid && it.vid === r.vid));
  return { st: { ...s, n: x.n, counts, need, recount: rc, bk: null }, no: x.no, kh, ch, nd };
}
/* lệch lớn (theo vốn) chỉ Chủ duyệt; ponytail: ngưỡng cố định 200.000đ, đưa vào Cài đặt khi có trang Cài đặt */
export const BIG = 200000;
/* tồn sau duyệt = đếm được + biến động từ lúc đếm đến bây giờ (bán / nhập / điều chỉnh), không ghi đè bằng số đếm */
export function tCalc(c: Count) {
  const p = byId(c.pid), cur = stockOf(p, c.vid), d = c.cnt - c.sys, mv = cur - c.sys, val = Math.round(d * costOf(p, c.vid));
  /* bán sau lúc đếm nhiều hơn số đếm (hàng rời kệ trước lúc đếm, bill ghi sau) → tồn sau duyệt không âm; neg = có chặn (= máy chủ count_act) */
  return { cur, d, mv, neu: Math.max(0, c.cnt + mv), neg: c.cnt + mv < 0, val, big: Math.abs(val) >= BIG };
}
/* duyệt: một phiếu điều chỉnh gộp (người đếm + người duyệt); lần báo cũ hơn cùng món ghi "thay" */
export function approveCounts(s: PurState, idx: number[], by: string) {
  const cs = idx.map((i) => s.counts[i]);
  const who = [...new Set(cs.map((c) => c.by))].join(', '), nos = [...new Set(cs.map((c) => c.no))].join(', ');
  const neu = cs.map((c) => tCalc(c).neu), adj = adjStock(cs.map((c, j) => ({ pid: c.pid, vid: c.vid, v: neu[j] })), 'Kiểm kho · ' + nos, `${who} (duyệt: ${by})`);
  const counts = s.counts.map((c, i) => (idx.includes(i) ? { ...c, st: 'duyet' as const, adj } : c.st === 'cho' && cs.some((y) => y.pid === c.pid && y.vid === c.vid) ? { ...c, st: 'thay' as const } : c));
  const at = new Date().toISOString(), need = s.need.map((x) => { const j = cs.findIndex((y) => y.pid === x.pid && (y.vid ?? null) === (x.vid ?? null)); return j >= 0 ? { ...x, typed: { v: neu[j], at, by: cs[j].by } } : x; }); /* đã duyệt tồn → ô Tồn ở Cần mua khoá */
  return { st: { ...s, counts, need }, adj };
}
/* người dùng 2026-12-08: món Cần mua đã có phiếu nhập (đã nhập / chờ nhập giá) sau lúc thêm dòng — nhập thẳng không qua Cần mua dễ mua thêm nhầm.
   Dòng chưa có mốc (cũ): phiếu 14 ngày gần đây. rc mới nhất trước → phiếu gần nhất; q = tổng SL các dòng của món trên phiếu đó */
export function gotAfter(s: PurState, x: Need) {
  const t = x.at ? Date.parse(x.at) : NaN, same = (l: PLine) => l.pid === x.pid && (l.vid ?? null) === (x.vid ?? null);
  /* rã lẻ khi nhập (HH-5a): dòng là bộ, món thành phần trong cb.items cũng đã nhập */
  const kid = (l: PLine) => !!l.ra && !!byId(l.pid)?.cb?.items.some((k) => k.pid === x.pid && (k.vid || null) === (x.vid ?? null));
  const r = s.rc.find((r) => (Number.isNaN(t) || !r.at ? r.off >= -14 : Date.parse(r.at) > t) && r.lines.some((l) => same(l) || kid(l)));
  if (!r) return null;
  const ls = r.lines.filter(same), l = ls[0] ?? r.lines.find(kid)!;
  return { r, q: ls.length ? ls.reduce((a, y) => a + y.qty, 0) : l.qty, unit: l.unit, ra: ls.length ? undefined : nameOf(l) };
}
/* bỏ qua (giữ tồn máy) / yêu cầu đếm lại (về đầu phiếu báo kho của nhân viên) */
export function markCounts(s: PurState, idx: number[], st: 'bo' | 'lai', why: string, by: string) {
  const cs = idx.map((i) => s.counts[i]);
  const counts = s.counts.map((c, i) => (idx.includes(i) || (c.st === 'cho' && cs.some((y) => y.pid === c.pid && y.vid === c.vid)) ? { ...c, st, why } : c));
  return { ...s, counts, recount: st === 'lai' ? [...s.recount, ...cs.map((c) => ({ pid: c.pid, vid: c.vid, note: why, by, from: c.no }))] : s.recount };
}

/* CM-1 gợi ý SL dự tính (đơn vị nhỏ nhất) = bán 30 ngày − tồn − đang về (≥ 0); có tồn tối thiểu → lấy số lớn hơn với (tối thiểu − tồn); làm tròn lên theo
   đơn vị mua (f). null = không đủ dữ liệu (chưa bán, không có tối thiểu) */
export function cmSug(x: { sold30: number | null; stock: number; inc: number; min: number; f: number }) {
  const a = x.sold30 != null && x.sold30 > 0 ? x.sold30 - Math.max(0, x.stock) - x.inc : null, b = x.min > 0 ? x.min - Math.max(0, x.stock) - x.inc : null;
  if (a == null && b == null) return null;
  const q = Math.max(0, a ?? 0, b ?? 0), f = x.f > 0 ? x.f : 1;
  return Math.ceil(q / f - 1e-9) * f || 0; /* -0 → 0 */
}

/* NG-1: mã lô in trên tem = L + số phiếu nhập (≥ 4 số) + ngày nhập yymmdd (= máy chủ purchase/src.py lot_of) */
/* TEM-2 ("đồng ý" 2026-11-28): In tem từ phiếu nhập — SL tem theo đơn vị đã nhập (pid:loại*SL@đơn vị), mã lô của phiếu; in lại phiếu cũ: d = ngày nhập */
export const temOf = (no: string, lines: { pid: string; vid: string | null; qty: number; unit: string; free?: boolean }[], d?: Date) => {
  const rows = lines.filter((l) => l.pid && l.qty > 0 && !l.free).map((l) => ({ pid: l.pid, k: l.vid, n: l.qty, u: l.unit }));
  return rows.length ? { rows, lot: lotCode(no, d), from: no } : null; /* mở hộp In tem ngay tại chỗ (người dùng 2026-11-28: không chuyển sang Hàng hoá) */
};
export const lotCode = (no: string, d = new Date()) => `L${String(+no.replace(/\D/g, '') || 0).padStart(4, '0')}·${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
