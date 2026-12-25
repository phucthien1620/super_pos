/* TGC-1 ("đồng ý" 2026-11-24, wireframe tgc-1.html): thời gian cập nhật vốn / giá bán / NCC báo — chỉ Chủ / Người nhà (máy chủ chỉ gửi mốc cho họ).
   "cũ" = từ 90 ngày (R1 a); luôn kèm chữ "cũ", không chỉ màu. NCC báo mới nhất (kể cả hết hạn) quy về đơn vị chính, % lệch so với vốn. */
import { costOf, QS, unitOf } from './pricing';
import type { Product } from './types';

export const OLD = 90;
const daysAgo = (iso?: string) => (iso ? Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 864e5)) : null);
/* báo giá theo hàng: lập một lần cho mỗi danh sách báo giá (lọc 20.000 mã không quét lại cả danh sách từng hàng) */
let QI: { l: unknown; m: Map<string, typeof QS.list> } = { l: null, m: new Map() };
const qOf = (pid: string) => { if (QI.l !== QS.list) { const m = new Map<string, typeof QS.list>(); for (const q of QS.list) (m.get(q.pid) ?? m.set(q.pid, []).get(q.pid)!).push(q); QI = { l: QS.list, m }; } return QI.m.get(pid) ?? []; };
const dm = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
export type Age = { d: number; dm: string; old: boolean; full: string; short: string } | null;
/* mốc ISO → "02/11 · 22 ngày" (full) / "22n" (short) */
export function age(iso?: string): Age {
  const d = daysAgo(iso);
  if (d == null || !iso) return null;
  return { d, dm: dm(iso), old: d >= OLD, full: `${dm(iso)} · ${d ? d + ' ngày' : 'hôm nay'}`, short: d ? d + 'n' : 'nay' };
}
const k0 = (vid: string | null) => vid ?? '';
/* giá lẻ đổi / giá bán (gồm giá nhóm) đổi / vốn đổi của hàng hoặc loại; loại chưa có mốc riêng → mốc của hàng */
export const priceAt = (p: Product, vid: string | null) => p.tA?.[k0(vid)]?.[0] || p.tA?.['']?.[0] || '';
export const groupAt = (p: Product, vid: string | null) => p.tA?.[k0(vid)]?.[1] || p.tA?.['']?.[1] || '';
/* HHG-1: ngày "Đã duyệt giá" của hàng / loại (không kế thừa của hàng) */
export const okAt = (p: Product, vid: string | null) => p.tA?.[k0(vid)]?.[2] || '';
export const costAt = (p: Product, vid: string | null) => p.cA?.[k0(vid)] ?? p.cA?.[''] ?? null;
/* NCC báo mới nhất (off = ngày báo so với hôm nay, ≤ 0: lớn nhất = gần nhất), giá quy về 1 đơn vị chính; exp < 0 = hết hạn */
export function quoteNew(p: Product, vid: string | null) {
  const xs = qOf(p.id).filter((q) => (q.vid ?? null) === (vid ?? null));
  if (!xs.length) return null;
  const q = xs.reduce((a, b) => (b.off > a.off ? b : a)), at = new Date(Date.now() + q.off * 864e5).toISOString();
  const per = Math.round(q.price / (unitOf(p, q.unit, vid).f || 1)), c = costOf(p, vid);
  return { per, age: age(at)!, exp: q.exp, ncc: QS.sup[q.sid] ?? q.sid, pct: c > 0 ? Math.round(((per - c) / c) * 1000) / 10 : null };
}
/* nhãn chênh lệch NCC so với vốn: hiện khi lệch ≥ 3% */
export const gapTxt = (pct: number | null) => (pct == null || Math.abs(pct) < 3 ? '' : `${pct > 0 ? '▲' : '▼'}${String(Math.abs(pct)).replace('.', ',')}%`);
/* chip "Vốn cũ hơn giá báo NCC": NCC báo SAU lần đổi vốn cuối (hoặc vốn chưa có nhật ký) và lệch vốn ≥ 3% — hàng / bất kỳ loại nào */
export function nccNewer(p: Product) {
  for (const k of p.variants ? Object.keys(p.variants.price) : [null]) {
    const q = quoteNew(p, k);
    if (!q || q.pct == null || Math.abs(q.pct) < 3) continue;
    const c = age(costAt(p, k)?.[0]);
    if (!c || q.age.d <= c.d) return true; /* báo giá chỉ có ngày: cùng ngày coi như sau */
  }
  return false;
}

