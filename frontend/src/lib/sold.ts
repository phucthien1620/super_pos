/* GB-1 ("đồng ý" 2026-11-29, wireframe gb-1.html): từ sổ hoá đơn đã tải (90 ngày, mọi quầy) →
   giá vừa bán (HĐ gần nhất trong 30 ngày, giá / 1 đơn vị gốc) theo hàng + loại: khách mua nhanh / theo nhóm giá
   · bán hôm nay theo hàng + loại: SL, số HĐ, trả trong ngày, các mức giá (gộp nhóm giá, người bán, khách). */
import { byId } from '../data/mock';
import { groupPrice, unitOf } from './pricing';
import type { Invoice } from './types';

export type Last = { pb: number; day: number; time: string; no: string; by: string; q: number; unit: string; vid: string | null };
export type Lv = { vid: string | null; grp: string; pb: number; q: number; n: number; time: string; nos: string[]; by: Record<string, number>; cust: string[]; k: 'le' | 'nhom' | 'sua' };
export type Today = { pid: string; q: number; nos: string[]; ret: number; time: string; lv: Lv[] };
export type RetT = { hd: string; day?: number; rows?: { i: number; qty: number }[] };
export interface Sold { walk: Map<string, Last>; grp: Map<string, Last>; today: Map<string, Today> }

const fOf = (pid: string, unit: string, vid: string | null) => { try { return unitOf(byId(pid), unit, vid).f || 1; } catch { return 1; } };
const later = (a: { day: number; time: string }, b: { day: number; time: string }) => a.day < b.day || (a.day === b.day && a.time >= b.time);
export const sk = (pid: string, vid: string | null) => pid + '|' + (vid ?? '');

export function soldOf(hist: Invoice[], rets: RetT[] = []): Sold {
  const walk = new Map<string, Last>(), grp = new Map<string, Last>(), today = new Map<string, Today>(), inv = new Map(hist.map((h) => [h.no, h]));
  for (const h of hist) {
    if (h.day > 30) continue;
    h.lines.forEach((l) => {
      if (!l.qty || !byId(l.pid)) return;
      const f = fOf(l.pid, l.unit, l.vid), qb = l.qty * f, pb = Math.round((l.total + (l.km?.v ?? 0)) / qb); /* KM-1: giá bán, không phải sau KM */
      const x: Last = { pb, day: h.day, time: h.time, no: h.no, by: h.by, q: l.qty, unit: l.unit, vid: l.vid };
      const put = (m: Map<string, Last>, k: string) => { const o = m.get(k); if (!o || later(x, o)) m.set(k, x); };
      if (h.cid === 'walk') { put(walk, l.pid); put(walk, sk(l.pid, l.vid)); }
      put(grp, l.pid + '#' + h.group); put(grp, sk(l.pid, l.vid) + '#' + h.group);
      if (h.day !== 0) return;
      const k = sk(l.pid, l.vid), t = today.get(k) ?? { pid: l.pid, q: 0, nos: [], ret: 0, time: '', lv: [] };
      t.q += qb; if (!t.nos.includes(h.no)) t.nos.push(h.no); if (h.time > t.time) t.time = h.time;
      let v = t.lv.find((y) => y.vid === l.vid && y.grp === h.group && y.pb === pb);
      if (!v) {
        let cur = 0; try { cur = Math.round(groupPrice(byId(l.pid), l.vid, h.group, 1).price); } catch { /* hàng đã xoá */ }
        /* ponytail: so với giá hiện tại — đổi giá lẻ giữa ngày thì dòng giá cũ ghi "sửa giá"; cần chính xác → máy chủ gửi khung giá lúc bán (kh) */
        v = { vid: l.vid, grp: h.group, pb, q: 0, n: 0, time: '', nos: [], by: {}, cust: [], k: pb === cur ? (h.group === 'Lẻ' ? 'le' : 'nhom') : 'sua' }; t.lv.push(v);
      }
      v.q += qb; v.n++; if (h.time > v.time) v.time = h.time; if (!v.nos.includes(h.no)) v.nos.push(h.no);
      v.by[h.by] = (v.by[h.by] ?? 0) + 1; const cn = h.cid === 'walk' ? 'Khách mua nhanh' : h.name; if (!v.cust.includes(cn)) v.cust.push(cn);
      today.set(k, t);
    });
  }
  for (const r of rets) {
    if (r.day !== 0 || !r.rows) continue;
    const h = inv.get(r.hd); if (!h) continue;
    for (const y of r.rows) { const l = h.lines[y.i], t = l && today.get(sk(l.pid, l.vid)); if (t) t.ret += y.qty * fOf(l.pid, l.unit, l.vid); }
  }
  for (const t of today.values()) t.lv.sort((a, b) => (a.grp === b.grp ? b.time.localeCompare(a.time) : a.grp === 'Lẻ' ? -1 : b.grp === 'Lẻ' ? 1 : a.grp.localeCompare(b.grp)));
  return { walk, grp, today };
}

/* có loại nào bán ≥ 2 mức giá trong ngày (khác loại khác giá là thường, không tính) */
export const manyLv = (t?: Today) => !!t && t.lv.some((a, i) => t.lv.some((b, j) => j !== i && b.vid === a.vid));
/* gộp các loại của một hàng (ô hàng nhiều loại) */
export function todayOf(s: Sold, pid: string): Today | undefined {
  const ts = [...s.today.values()].filter((t) => t.pid === pid);
  if (ts.length <= 1) return ts[0];
  return { pid, q: ts.reduce((a, t) => a + t.q, 0), nos: [...new Set(ts.flatMap((t) => t.nos))], ret: ts.reduce((a, t) => a + t.ret, 0),
    time: ts.reduce((a, t) => (t.time > a ? t.time : a), ''), lv: ts.flatMap((t) => t.lv) };
}
export const whenTxt = (x: { day: number; time: string }) => {
  if (!x.day) return x.time;
  const d = new Date(Date.now() - x.day * 864e5);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${x.time}`;
};
/* VL-1: lưới POS và hộp chọn loại dùng chung một lần tính (chỉ tính lại khi sổ hoá đơn / phiếu trả đổi) */
let sm: { h: Invoice[]; r: RetT[] | undefined; s: Sold } | null = null;
export const soldMemo = (h: Invoice[], r?: RetT[]) => (sm && sm.h === h && sm.r === r ? sm.s : (sm = { h, r, s: soldOf(h, r) }).s);
