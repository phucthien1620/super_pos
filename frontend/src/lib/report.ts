/* R1 Báo cáo (DUYỆT WIREFRAME R1 bao-cao.html, "đồng ý R-C1"): kỳ dùng chung + kiểu dữ liệu máy chủ reports/*. */
import { canChi, lunarYear, lunarYearOf } from './lunar';
import { offIso } from './pur';

export type Ky = 'hn' | 'hq' | '7n' | 'tn' | 'tt' | 'nn' | 'nt' | 'tc';
export const KYS: [Ky, string][] = [['hn', 'Hôm nay'], ['hq', 'Hôm qua'], ['7n', '7 ngày'], ['tn', 'Tháng này'], ['tt', 'Tháng trước'], ['nn', 'Năm nay'], ['nt', 'Năm trước'], ['tc', 'Tuỳ chọn']];
const p2 = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
/* kỳ → [từ, đến] (yyyy-mm-dd, giờ máy) */
export function kyRange(k: Ky, cf = '', ct = '', now = new Date()): [string, string] {
  const t = iso(now), y = now.getFullYear(), m = now.getMonth();
  if (k === 'hq') { const d = new Date(y, m, now.getDate() - 1); return [iso(d), iso(d)]; }
  if (k === '7n') return [iso(new Date(y, m, now.getDate() - 6)), t];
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
  cards: { dt: number; lai: number; hd: number; avg: number; giam: number; no: number; ret: number };
  days: { d: string; dt: number; lai: number }[];
  /* khach: cid, grp, ph, no (khách mua nhanh: walk) · nhomk: n (số khách), walk · miss = có dòng chưa có vốn (lãi chỉ cộng phần đã có vốn) */
  rows: { k: string; dt: number; lai: number; hd: number; cid?: string; grp?: string; ph?: string; no?: number; n?: number; walk?: boolean; miss?: boolean }[];
  miss: { no: string; name: string; pid: string }[]; nMiss: number;
}
export interface Items { brands: string[] /* R2 */; rows: { pid: string; name: string; cat: string; br: string; q: number; unit: string; dt: number; lai: number; miss?: boolean /* có dòng chưa có vốn */ }[]; cats: string[] }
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
