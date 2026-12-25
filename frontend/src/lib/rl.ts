/* RL-1 Ra lẻ ("đồng ý" 2026-12-01, wireframe ra-le.html): cỡ ra lẻ = hàng chia gói có tồn riêng (cb.rl / rls / rlv / rln), gom dưới nguồn.
   Nguồn phải đo được (đơn vị gốc kg / lít như lượng nhỏ), không đong lẻ sơn / cắt lẻ. Vốn cỡ theo vốn nguồn hiện tại; giá cỡ gợi ý giữ tỉ lệ khi nguồn đổi giá. */
import { catVer, products, shop } from '../data/mock';
import { baseOf, calc, costOf, holdOf, kidsOf, setHold, stockOf } from './pricing';
import { mixList, mixPlan } from './combo';
import { MOCK } from './api';
import { srvGet } from './sync';
import { famOf, parseQty, qtyTxt, up1000 } from './small';
import type { Product } from './types';

export const isRl = (p: Product) => p.cb?.rls != null;
/* cỡ ra lẻ của nguồn (mọi loại, bỏ Lưu trữ) */
/* bảng nguồn → cỡ, dựng lại khi danh mục đổi (ô POS / dòng Hàng hoá tra từng nguồn, 20.000 mã) */
let rc: { v: unknown; m: Map<string, Product[]> } = { v: null, m: new Map() };
const rlMap = () => { const v = catVer() + '|' + products.length; if (rc.v !== v) { const m = new Map<string, Product[]>(); for (const x of products) if (x.cb?.rls) { const a = m.get(x.cb.rls) ?? []; a.push(x); m.set(x.cb.rls, a); } rc = { v, m }; } return rc.m; };
export const rlOf = (src: Product, all = false) => (rlMap().get(src.id) ?? []).filter((x) => all || (x.st !== 'luu' && x.st !== 'ngung'));
export const rlSrc = (p: Product) => (p.cb?.rls ? products.find((x) => x.id === p.cb!.rls) : undefined);
/* nguồn ra lẻ được? '' = được, chữ = lý do */
/* CB-2: công thức làm khi bán có "1 bộ = … lít / kg" làm nguồn chai / can sẵn (trừ thẳng thành phần) */
export const isVsrc = (p: Product) => !!p.cb && !p.cb.pack && !!p.cb.lit && !kidsOf(p, true).some((x) => x.c.svc || x.c.cb?.pack);
/* nguồn quy ra lít / kg để gõ / hiện định mức: công thức → hàng ảo đơn vị lít (kg), 1 bộ = lit */
const meas = (src: Product): [Product, number] => (isVsrc(src) ? [{ ...src, pour: undefined, units: [{ n: src.cb!.lu ?? 'lít', f: 1 }] } as Product, src.cb!.lit!] : [src, 1]);
export function rlWhy(p: Product) {
  if (p.pour || p.cut) return 'Hàng đong lẻ sơn / cắt lẻ: chưa ra lẻ được';
  if (isVsrc(p)) return '';
  if (p.cb && !p.cb.pack && !isRl(p)) return 'Công thức làm khi bán: gõ "1 bộ = … lít / kg" ở khung Công thức để đóng sẵn chai / can';
  if (p.cb && (!p.cb.pack || isRl(p))) return 'Công thức làm khi bán / cỡ ra lẻ: không làm nguồn được';
  const f = famOf(p); if (f !== 'kg' && f !== 'l') return `Nguồn ra lẻ cần đơn vị gốc kg / lít (đang là "${p.units[0].n}"): sửa đơn vị trước`;
  return '';
}
/* định mức: "600g" · "1 xị" · "1,1kg" → số theo đơn vị gốc nguồn */
export function rlDm(src: Product, s: string): number | string {
  const [m, k] = meas(src), r = parseQty(m, s.trim()); if (r.err !== undefined) return r.err;
  return r.qty > 0 ? Math.round((r.qty / k) * 10000) / 10000 : 'Định mức phải > 0';
}
export const dmOf = (p: Product) => (p.cb?.rl != null ? p.cb.items[p.cb.rl]?.q ?? 0 : 0);
export const dmTxt = (src: Product, q: number) => { const [m, k] = meas(src); return qtyTxt(m.units[0].n, q * k); };
export const voOf = (p: Product) => (p.cb?.items ?? []).filter((_, i) => i !== p.cb?.rl);
/* vốn / cỡ theo vốn nguồn + vỏ hiện tại · đong cùng lượng (giá lượng nhỏ của nguồn) · lãi % */
export const rlCost = (p: Product) => Math.round(kidsOf(p).reduce((a, x) => a + costOf(x.c, x.v) * x.base, 0));
export function rlDong(src: Product, vid: string | null, q: number) { try { return calc({ pid: src.id, vid, unit: src.units[0].n, qty: q, override: null }, 'Lẻ').total; } catch { return 0; } }
export const rlLai = (p: Product) => { const b = p.base, c = rlCost(p); return b > 0 ? Math.round(((b - c) / b) * 100) : 0; };
export const rlMin = () => (shop as { rlLai?: number }).rlLai ?? 10; /* mức "lãi thấp" chung (Chủ đặt) */
/* giá vỏ (để so: chai rẻ hơn đong + vỏ) */
export const voGia = (p: Product) => voOf(p).reduce((a, x) => { const c = products.find((y) => y.id === x.pid); return a + (c ? (baseOf(c, x.vid || null) || 0) * x.q : 0); }, 0);
/* C4 gợi ý giá: giữ tỉ lệ cũ giá cỡ / giá nguồn (theo loại nguồn), tròn lên 1.000 */
export function rlSug(src0: Product, src1: Product) {
  return rlOf(src1).map((p) => {
    const v = p.cb!.rlv || null, o = baseOf(src0, v) || 0, n = baseOf(src1, v) || 0;
    return { p, old: p.base, sug: o > 0 && n > 0 && n !== o ? up1000((p.base * n) / o) : p.base };
  }).filter((x) => x.sug !== x.old);
}
/* tên tự sinh: bỏ phần bao bì nguồn ở cuối tên ("can 30kg", "bao 25kg", "bịch 1kg") + nhãn cỡ + loại */
export const rlName = (src: Product, rln: string, vn = '') =>
  [src.name.replace(/\s+(can|bao|bịch|bich|thùng|thung|phuy|lon|xô|xo|túi|tui|bình|binh)(\s+[\d.,]+\s*\S*)?\s*$/i, ''), rln, vn].filter(Boolean).join(' ');
/* C4: hồ sơ nguồn vừa lưu giá / tên mới → hộp gợi ý (Hàng hoá mở sau khi rời hồ sơ). "Để sau" nhớ trên máy này (nhắc tới khi xử lý) */
export const rlAsk: { v: { src0: Product; id: string } | null } = { v: null };
export function rlAskOn(orig: Product | null | undefined, cur: Product) {
  if (!orig || !rlOf(orig).length) return;
  const pv = (p: Product) => JSON.stringify([p.base, p.variants?.price]);
  if ((pv(orig) !== pv(cur) && rlSug(orig, cur).length) || orig.name !== cur.name) rlAsk.v = { src0: structuredClone(orig), id: cur.id };
}
const DUE = 'spos.rl.due.v1';
export const rlDue = (): Record<string, Record<string, number>> => { try { return JSON.parse(localStorage.getItem(DUE) || '{}'); } catch { return {}; } };
export function rlDueSet(src: string, m: Record<string, number> | null) {
  const d = rlDue(); if (m && Object.keys(m).length) d[src] = m; else delete d[src];
  try { localStorage.setItem(DUE, JSON.stringify(d)); } catch { /* riêng tư */ }
}

/* C6–C8 phiếu ra lẻ (máy chủ catalog/rl.py): đang giao giữ nguồn + vỏ (POS / đong tại chỗ trừ phần giữ) */
export interface RlJob { no: string; at: string; by: string; who: string; whoN: string; cong: { k: 'moi' | 'khoan'; x: number } | null; lines: { pid: string; n: number }[]; need: { pid: string; vid: string; q: number }[] }
export async function rlJobs(): Promise<RlJob[]> {
  if (MOCK) return [];
  const r = await srvGet<{ jobs: RlJob[]; hold: Record<string, number> }>('catalog/rl-jobs'); setHold(r.hold); return r.jobs;
}
/* Cần ra lẻ gom nguồn → loại: cỡ dưới tối thiểu, gợi ý số ra (theo mỗi mẻ), nguồn cần / còn (trừ đang giữ) */
export function rlGroups() {
  const g = new Map<string, { src: Product; vid: string | null; rows: { p: Product; want: number }[] }>();
  for (const p of mixList()) {
    const src = rlSrc(p); if (!src) continue;
    const vid = p.cb!.rlv || null, k = src.id + '|' + (vid ?? ''), x = g.get(k) ?? { src, vid, rows: [] };
    x.rows.push({ p, want: Math.max(1, Math.ceil(mixPlan(p).want)) }); g.set(k, x);
  }
  return [...g.values()].map((x) => ({ ...x, have: stockOf(x.src, x.vid) - holdOf(x.src.id, x.vid), need: x.rows.reduce((a, r) => a + dmOf(r.p) * r.want, 0) }));
}
/* lượng gốc cần cho các dòng (nguồn + vỏ), như máy chủ */
export function rlNeed(rows: { p: Product; n: number }[]) {
  const m = new Map<string, { c: Product; vid: string | null; q: number }>();
  for (const { p, n } of rows) for (const x of kidsOf(p)) { const k = x.c.id + '|' + (x.v ?? ''), o = m.get(k) ?? { c: x.c, vid: x.v, q: 0 }; o.q += x.base * n; m.set(k, o); }
  return [...m.entries()].map(([k, o]) => ({ k, ...o, have: stockOf(o.c, o.vid) - holdOf(o.c.id, o.vid) }));
}
