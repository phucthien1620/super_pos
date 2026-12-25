/* GP-1 ("DUYỆT WIREFRAME GP-1" + "đồng ý" 2026-11-19, wireframes/gp-1.html): sửa mọi giá / vốn tại hộp Thông tin hàng POS + gợi ý giá theo báo giá NCC.
   Ô giá = (nhóm 'Lẻ' | tên nhóm) × đơn vị. Ghi vào phần RIÊNG mà hàm đọc giá ưu tiên (gpOf / unitFixed), để giá vừa gõ chắc chắn được dùng:
   hàng một loại: giá lẻ base · nhóm gp[g].p · ĐV phụ Lẻ units.fixed · ĐV phụ nhóm units.gp[g]; hàng nhiều loại: variants.price · ov.gp · ov.ugp.
   Ô không có phần riêng (tự tính: theo hệ số / % giảm / theo giá gốc) → gợi ý bỏ qua vì đã tự theo giá gốc. */
import { GRA } from './items';
import { baseOf, costOf, gpOf, isNa, r100, tiersOf, unitFixed, unitsOf } from './pricing';
import type { Product, Tiers, Unit } from './types';

export type GCell = { g: string; u: string };
const ovw = (p: Product, vid: string) => ((p.variants!.ov ??= {})[vid] ??= {});
const uIdx = (p: Product, un: string) => p.units.findIndex((x) => x.n === un);
/* nhóm hiện ở bảng: Lẻ + nhóm có giá ở hàng này (như dòng giá nhóm của hộp Thông tin) */
export const groupsOf = (p: Product, vid: string | null) => GRA().filter((g) => g === 'Lẻ' || gpOf(p, vid, g) != null);
export const na = (p: Product, g: string, un: string) => { const i = uIdx(p, un); return i >= 0 && isNa(p, i, g); };
/* giá đang bán của ô (1 đơn vị, chưa tính bậc thang) */
export function shown(p: Product, vid: string | null, g: string, u: Unit): number {
  const b = gpOf(p, vid, g) ?? (baseOf(p, vid) || 0);
  if (u.f === 1 && u.n === p.units[0].n) return b;
  return unitFixed(p, u, g, vid) || r100(b * u.f);
}
/* phần riêng của ô (undefined = ô tự tính) */
export function own(p: Product, vid: string | null, g: string, u: Unit): number | undefined {
  const main = u.n === p.units[0].n;
  if (main && g === 'Lẻ') return baseOf(p, vid) || undefined;
  if (vid) {
    const o = p.variants?.ov?.[vid], v = main ? o?.gp?.[g] : o?.ugp?.[u.n]?.[g];
    return v || undefined;
  }
  const pu = p.units[uIdx(p, u.n)];
  if (main) return p.gp?.[g]?.p ?? undefined;
  return (g === 'Lẻ' ? pu?.fixed : pu?.gp?.[g]) || undefined;
}
/* ghi giá ô (v > 0); trả lại giá đang bán trước khi ghi */
export function setCell(p: Product, vid: string | null, g: string, un: string, v: number) {
  const main = un === p.units[0].n;
  if (main && g === 'Lẻ') { if (vid) p.variants!.price[vid] = v; else p.base = v; return; }
  if (vid) {
    const o = ovw(p, vid);
    if (main) (o.gp ??= {})[g] = v; else ((o.ugp ??= {})[un] ??= {})[g] = v;
    return;
  }
  if (main) {
    if (!p.gp) { /* chưa khai gp = hệ số gợi ý: chốt giá các nhóm khác như đang bán (khai gp rồi thì nhóm thiếu = giá lẻ) */
      const gp: NonNullable<Product['gp']> = {};
      for (const n of GRA()) { const x = n === 'Lẻ' ? null : gpOf(p, null, n); if (x != null) gp[n] = { p: x }; }
      p.gp = gp;
    }
    p.gp[g] = { p: v };
    return;
  }
  const pu = p.units[uIdx(p, un)];
  if (!pu) return;
  if (g === 'Lẻ') { pu.fixed = v; delete pu.disc; } else (pu.gp ??= {})[g] = v;
}

/* bậc thang kiểu 'đ' của (nhóm, đơn vị); '%' tự theo giá nhóm nên không sửa / không gợi ý */
export type TRow = { g: string; u: string; i: number; min: number; v: number; t: 'đ' | '%' };
export const tierRows = (p: Product, vid: string | null): TRow[] =>
  Object.entries(tiersOf(p, vid)).flatMap(([g, by]) => Object.entries(by).flatMap(([u, xs]) => xs.map((x, i) => ({ g, u, i, min: x.min, v: x.v, t: x.t }))));
export function setTier(p: Product, vid: string | null, r: Pick<TRow, 'g' | 'u' | 'i'>, v: number) {
  let t: Tiers;
  if (vid) { const o = ovw(p, vid); t = o.tiers ??= structuredClone(tiersOf(p, vid)); } else t = p.tiers ??= {};
  const s = t[r.g]?.[r.u]?.[r.i];
  if (s) s.v = v;
}

/* Gợi ý theo báo giá (Q5): k = giá báo (về đơn vị gốc) ÷ vốn đang; mọi ô có phần riêng + bậc 'đ' + giá sàn (hàng một loại) × k, làm tròn 100đ */
export type SRow = { id: string; label: string; old: number; nw: number; cost: number; set: (p: Product, v: number) => void };
export function suggest(p: Product, vid: string | null, k: number): SRow[] {
  const c0 = costOf(p, vid), out: SRow[] = [];
  for (const u of unitsOf(p, vid)) for (const g of groupsOf(p, vid)) {
    const o = own(p, vid, g, u);
    if (o == null || na(p, g, u.n)) continue;
    out.push({ id: `c|${g}|${u.n}`, label: `${g} / ${u.n}`, old: o, nw: r100(o * k), cost: c0 * u.f, set: (q, v) => setCell(q, vid, g, u.n, v) });
  }
  for (const r of tierRows(p, vid)) if (r.t === 'đ') {
    const f = unitsOf(p, vid).find((u) => u.n === r.u)?.f ?? 1;
    out.push({ id: `t|${r.g}|${r.u}|${r.i}`, label: `Bậc ${r.g} ≥ ${String(r.min).replace('.', ',')} ${r.u}`, old: r.v, nw: r100(r.v * k), cost: c0 * f, set: (q, v) => setTier(q, vid, r, v) });
  }
  if (!vid && p.floor) out.push({ id: 'floor', label: 'Giá sàn', old: p.floor, nw: r100(p.floor * k), cost: 0, set: (q, v) => { q.floor = v; } });
  return out;
}
/* Q6: các loại khác cùng mức tăng: giá lẻ + giá nhóm / ĐV riêng + bậc 'đ' riêng của loại × k (vốn không đổi, Q2) */
export function scaleVar(p: Product, vid: string, k: number) {
  const o = baseOf(p, vid);
  p.variants!.price[vid] = r100(o * k);
  const ov = p.variants!.ov?.[vid];
  if (ov?.gp) for (const g of Object.keys(ov.gp)) if (ov.gp[g]) ov.gp[g] = r100(ov.gp[g] * k);
  if (ov?.ugp) for (const m of Object.values(ov.ugp)) for (const g of Object.keys(m)) if (m[g]) m[g] = r100(m[g] * k);
  if (ov?.tiers) for (const by of Object.values(ov.tiers)) for (const xs of Object.values(by)) for (const x of xs) if (x.t === 'đ') x.v = r100(x.v * k);
}
/* lãi % trên giá bán (như hộp Thông tin: (giá − vốn) ÷ giá) */
export const marg = (price: number, cost: number) => (price ? Math.round(((price - cost) * 1000) / price) / 10 : 0);
