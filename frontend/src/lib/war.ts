/* ITM-14 / WAR-02 ô bảo hành: gõ tự do, ngày hoặc tháng (wireframe duyệt: docs/wireframes/_shared/logic.js warParse…).
   Số không kèm đơn vị = tháng; "năm" quy ra tháng; k / 0 / không = không bảo hành; trống = theo nhóm */
import { norm } from './search';

export type War = { k: 'inh' | 'none'; text: string; short: string } | { k: 'val'; n: number; u: 'd' | 'm'; text: string; short: string } | { k: 'err'; err: string };

export function warParse(s: string | null | undefined): War {
  const t = norm(String(s ?? '')).replace(/\s+/g, ' ').trim();
  if (!t || /^(theo nhom|nhom|theo san pham|theo sp)$/.test(t)) return { k: 'inh', text: '', short: 'nhóm' };
  if (/^(0|k|ko|khong|khong bao hanh|khong bh|-)$/.test(t)) return { k: 'none', text: 'Không', short: 'không' };
  const m = /^(\d+)\s*([a-z]*)\.?$/.exec(t);
  if (!m) return { k: 'err', err: `Không hiểu "${String(s).trim()}": gõ VD 12, 7n, 6 tháng, 1 năm, k` };
  let n = +m[1], u: 'd' | 'm';
  const w = m[2];
  if (!n) return { k: 'none', text: 'Không', short: 'không' };
  if (!w || /^(t|th|thg|thang|m|mo|month|months)$/.test(w)) u = 'm';
  else if (/^(n|ng|ngay|d|day|days)$/.test(w)) u = 'd';
  else if (/^(nam|y|yr|year|years)$/.test(w)) { u = 'm'; n *= 12; }
  else return { k: 'err', err: `Không hiểu đơn vị "${w}": dùng n (ngày), t (tháng), năm` };
  if (u === 'd' && n > 365) return { k: 'err', err: `Quá 365 ngày: gõ theo tháng (VD ${Math.round(n / 30)})` };
  if (u === 'm' && n > 120) return { k: 'err', err: 'Tối đa 120 tháng' };
  return { k: 'val', n, u, text: n + (u === 'd' ? ' ngày' : ' tháng'), short: n + (u === 'd' ? 'n' : 'th') };
}
/* nút ngày | tháng: giữ số, đổi đơn vị */
export function warUnit(s: string, u: 'd' | 'm') {
  const r = warParse(s);
  if (r.k !== 'val') return s;
  return warParse(r.n + (u === 'd' ? 'n' : 't')).k === 'val' ? r.n + (u === 'd' ? ' ngày' : ' tháng') : s;
}
/* WAR-02: theo ngày = cộng N ngày; theo tháng = cùng ngày N tháng sau, tháng đích thiếu ngày thì lấy ngày cuối tháng */
export function warEnd(r: { n: number; u: 'd' | 'm' }, from = new Date()) {
  const d = new Date(from.getTime());
  if (r.u === 'd') { d.setDate(d.getDate() + r.n); return d; }
  const day = d.getDate(), y = d.getFullYear(), mo = d.getMonth() + r.n, last = new Date(y, mo + 1, 0).getDate();
  return new Date(y, mo, Math.min(day, last));
}
export const fmtDate = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
/* chữ ngắn trong bảng: 7n · 12th · không · nhóm; chuỗi cũ không đọc được (BH riêng linh kiện) = "riêng" */
export function warShort(s: string | null | undefined) {
  if (s == null || s === '') return 'nhóm';
  const r = warParse(s);
  return r.k === 'err' ? 'riêng' : r.short;
}
/* "7 ngày (đến 14/10/2026)" */
export function warBill(s: string, from?: Date) {
  const r = warParse(s);
  return r.k === 'val' ? `${r.text} (đến ${fmtDate(warEnd(r, from))})` : r.k === 'none' ? 'Không bảo hành' : String(s || '');
}
export const sameWar = (a: string, b: string) => { const x = warParse(a), y = warParse(b); return x.k === y.k && (x.k !== 'val' || (y.k === 'val' && x.text === y.text)); };
/* BHI-1 phiếu BH: thời hạn · từ ngày (ngày bán) → đến ngày · hết hạn (đến ngày trước hôm nay, như máy chủ khi tiếp nhận BH) */
export function warSpan(w: string, from: Date, today = new Date()) {
  const r = warParse(w);
  if (r.k !== 'val') return null;
  const f = new Date(from.getFullYear(), from.getMonth(), from.getDate()), to = warEnd(r, f), t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return { text: r.text, from: fmtDate(f), to: fmtDate(to), exp: to < t0 };
}
