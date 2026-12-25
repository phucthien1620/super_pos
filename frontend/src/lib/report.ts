/* R1 Báo cáo (DUYỆT WIREFRAME R1 bao-cao.html, "đồng ý R-C1"): kỳ dùng chung + kiểu dữ liệu máy chủ reports/*. */
import { canChi, lunarYear, lunarYearOf } from './lunar';
import { offIso } from './pur';

export type Ky = 'hn' | 'hq' | '7n' | '30n' | 'tn' | 'tt' | 'nn' | 'nt' | 'tc';
export const KYS: [Ky, string][] = [['hn', 'Hôm nay'], ['hq', 'Hôm qua'], ['7n', '7 ngày'], ['30n', '30 ngày'] /* AVG-1 */, ['tn', 'Tháng này'], ['tt', 'Tháng trước'], ['nn', 'Năm nay'], ['nt', 'Năm trước'], ['tc', 'Tuỳ chọn']];
const p2 = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
/* kỳ → [từ, đến] (yyyy-mm-dd, giờ máy) */
export function kyRange(k: Ky, cf = '', ct = '', now = new Date()): [string, string] {
  const t = iso(now), y = now.getFullYear(), m = now.getMonth();
  if (k === 'hq') { const d = new Date(y, m, now.getDate() - 1); return [iso(d), iso(d)]; }
  if (k === '7n') return [iso(new Date(y, m, now.getDate() - 6)), t];
  if (k === '30n') return [iso(new Date(y, m, now.getDate() - 29)), t];
  if (k === 'tn') return [iso(new Date(y, m, 1)), t];
  if (k === 'tt') return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
  if (k === 'tc') return [cf || iso(new Date(y, m, 1)), ct || t];
  if (k === 'nn' || k === 'nt') { const r = kyYear(k, false, now); return [r.from, r.to]; }
  return [t, t];
}
/* GY-C2 kỳ năm: dương lịch 01/01 – 31/12 (12 cột tháng) · âm lịch mùng 1 Tết – trước Tết năm sau (12 / 13 cột tháng âm, có tháng nhuận).
   cuts = ngày đầu từng tháng gửi máy chủ gộp cột; lab = nhãn cột cùng thứ tự; to có thể sau hôm nay (tháng chưa tới để trống). */
export function kyYear(k: 'nn' | 'nt', al: boolean, now = new Date()) {
  if (!al) {
    const y = now.getFullYear() - (k === 'nt' ? 1 : 0), cuts = Array.from({ length: 12 }, (_, i) => iso(new Date(y, i, 1)));
    return { from: cuts[0], to: `${y}-12-31`, cuts, lab: cuts.map((_, i) => 'Th.' + (i + 1)), name: `Năm ${y}` };
  }
  const y = lunarYearOf(now) - (k === 'nt' ? 1 : 0), L = lunarYear(y), nx = lunarYear(y + 1)[0].s, cuts = L.map((x) => iso(x.s));
  const to = iso(new Date(nx.getFullYear(), nx.getMonth(), nx.getDate() - 1));
  return { from: cuts[0], to, cuts, lab: L.map((x) => `Th.${x.m}${x.leap ? 'N' : ''} ÂL`), name: `Năm ${canChi(y)} ${y}` };
}
/* "Năm Bính Ngọ 2026 (17/02/2026 – 05/02/2027) · số liệu tới 04/11/2026" */
const dmy4 = (v: string) => `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;
export const yearTxt = (r: ReturnType<typeof kyYear>, t = today()) => `${r.name} (${dmy4(r.from)} – ${dmy4(r.to)})${r.to > t ? ' · số liệu tới ' + dmy4(t) : ''}`;
export const today = () => offIso(0);
/* % lãi trên doanh thu, một chữ số lẻ (18,8%) */
export const pct = (dt: number, lai: number) => (dt ? (lai / dt * 100).toFixed(1).replace('.', ',') + '%' : '—');

export interface Sales {
  from: string; to: string; week: boolean; cuts?: boolean; by: 'ngay' | 'nhom' | 'th' | 'nguoi' | 'tt' | 'khach' | 'nhomk';
  cards: { dt: number; lai: number; hd: number; avg: number; per?: Per /* AVG-1 */; giam: number; km?: number /* KM-1 */; no: number; ret: number };
  days: { d: string; dt: number; lai: number }[];
  /* khach: cid, grp, ph, no (khách mua nhanh: walk) · nhomk: n (số khách), walk · miss = có dòng chưa có vốn (lãi chỉ cộng phần đã có vốn) */
  rows: { k: string; dt: number; lai: number; hd: number; cid?: string; grp?: string; ph?: string; no?: number; n?: number; walk?: boolean; miss?: boolean }[];
  miss: { no: string; name: string; pid: string }[]; nMiss: number;
  prev?: Prev; hours?: Hour[]; /* R3 */
}
export interface Items { n?: number /* R3 đợt 2: tổng số hàng có bán (Xem thêm) */; brands: string[] /* R2 */; rows: { pid: string; name: string; cat: string; br: string; q: number; unit: string; dt: number; lai: number; miss?: boolean /* có dòng chưa có vốn */ }[]; cats: string[] }
export interface Slow { days: number; rows: { pid: string; name: string; br: string; q: number; unit: string; val: number; last: string | null; days: number | null }[]; val: number; n: number }
export interface Debts {
  kh: { total: number; age: number[]; top: { cid: string; name: string; debt: number; age: number }[]; n: number };
  ncc: { total: number; over: number; due7: number; top: { sid: string; name: string; debt: number; over: number; due7: number; next: string | null }[]; n: number };
}
export interface Over { from: string; to: string; cash: { tm: number; nh: number }; thu: number; chi: number; stock: number; low: number; neg: number }
/* GY-C2 tab Mua hàng: rows theo NCC (sid, ph, paid, no; Mua lẻ: le) hoặc theo nhóm hàng (by nhom) */
export interface Buy {
  from: string; to: string; week: boolean; by: 'ncc' | 'nhom' | 'th';
  cards: { mua: number; tra: number; paid: number; no: number; pn: number };
  days: { d: string; mua: number }[];
  rows: { k: string; pn: number; mua: number; tra: number; thuan: number; sid?: string; ph?: string; paid?: number; no?: number; le?: boolean }[];
}

/* R3 ("đồng ý" 2026-11-29, r3.html): kỳ trước để so — Hôm nay ↔ hôm qua · 7 ngày ↔ 7 ngày trước đó · Tháng này ↔ tháng trước cùng số ngày đã qua ·
   Tháng trước ↔ tháng trước nữa · Năm ↔ năm trước (dương / âm lịch) · Tuỳ chọn ↔ cùng số ngày ngay trước. */
const dOf = (v: string) => new Date(+v.slice(0, 4), +v.slice(5, 7) - 1, +v.slice(8, 10));
const addD = (v: string, n: number) => { const d = dOf(v); d.setDate(d.getDate() + n); return iso(d); };
export function prevRange(k: Ky, from: string, to: string, al = false, now = new Date()): [string, string] {
  if (k === 'nn' || k === 'nt') { const y = new Date(now); y.setFullYear(y.getFullYear() - 1); const r = kyYear(k, al, y); return [r.from, r.to]; }
  if (k === 'tn' || k === 'tt') {
    const a = dOf(from), b = dOf(to), pa = new Date(a.getFullYear(), a.getMonth() - 1, 1), end = new Date(a.getFullYear(), a.getMonth(), 0);
    const pb = k === 'tt' ? end : new Date(pa.getFullYear(), pa.getMonth(), Math.min(b.getDate(), end.getDate()));
    return [iso(pa), iso(pb)];
  }
  const n = Math.round((dOf(to).getTime() - dOf(from).getTime()) / 864e5) + 1;
  return [addD(from, -n), addD(from, -1)];
}
export const prevTxt = (k: Ky, a: string, b: string) => (k === 'hn' ? 'hôm qua' : k === 'tn' ? 'cùng kỳ tháng trước' : k === 'nn' || k === 'nt' ? 'năm trước' : a === b ? dmy4(a).slice(0, 5) : `${dmy4(a).slice(0, 5)} – ${dmy4(b).slice(0, 5)}`);
/* % thay đổi so với kỳ trước (null = kỳ trước 0 → không so được) */
export const chg = (now: number, pv?: number) => (pv == null || !pv ? null : Math.round((now - pv) / Math.abs(pv) * 100));
/* AVG-1 trung bình: / ngày lịch tới hôm nay (nd) · ns ngày có bán · kỳ năm: / tháng (nm tháng, tháng đang chạy tính phần đã qua) */
export interface Per { nd: number; ns: number; sdt?: number /* doanh thu / ngày có bán */; dt: number; lai: number; hd: number; nm?: number; mdt?: number; mlai?: number }
export interface Prev { from: string; to: string; cards: { dt: number; lai: number; hd: number; avg: number; per?: Per }; rows: Record<string, number> }
export type Hour = { h: number; dt: number; lai: number; hd: number };
export interface PinRow { id: string; name: string; n: number; nh: number; dt: number; lai: number; hd: number; miss?: boolean; pv?: number }
export interface Pins { rows: PinRow[]; tot: Omit<PinRow, 'id' | 'name' | 'n'>; all: number; nMulti: number }
export interface Detail {
  kind: string; k: string; name?: string; week: boolean;
  sum: { dt: number; lai: number; hd: number; nh: number; miss?: boolean };
  items: { pid: string; vid: string; name: string; unit: string; q: number; dt: number; lai: number; miss?: boolean }[];
  invs: { no: string; d: string; h: number; who: string; ret: boolean; n: number; cust: string; dt: number }[]; nInv: number;
  days: { d: string; dt: number; lai: number }[]; hours?: Hour[];
  none?: { pid: string; vid: string; name: string; unit: string; q: number; val: number; last: string | null }[];
  custs?: { cid: string; name: string; n: number; dt: number }[]; /* R3 đợt 2 */
}
