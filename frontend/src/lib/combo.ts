/* HH-5a hàng combo ("đồng ý HH-C5a", wireframe combo.html). Tồn / vốn bộ bán kèm tính ở pricing.ts (stockOf / costOf); ở đây:
   thuộc combo, phần giỏ đang dùng thành phần, câu hỏi Đóng thêm / Rã bộ của POS, gợi ý hoàn khi trả lẻ. Máy chủ kiểm lại khi lưu HĐ. */
import { products } from '../data/mock';
import { canMake, holdOf, kidsOf, pkey, stockOf, unitOf } from './pricing';
import type { Kid, Line, Product } from './types';

export const isVirt = (p: Product) => !!p.cb && !p.cb.pack;
export const leOf = (p: Product) => kidsOf(p, true).reduce((a, x) => a + (x.v ? x.c.variants!.price[x.v] : x.c.base) * x.base, 0);
/* combo đang chứa hàng (loại) này */
export const inCombos = (pid: string, vid?: string | null) =>
  products.filter((p) => p.cb?.items.some((k) => k.pid === pid && (vid === undefined || (k.vid || null) === (vid ?? null))));
export const kidTxt = (k: { q: number; unit: string; pid: string; vid: string }, n = 1, name?: string) =>
  `${String(Math.round(k.q * n * 1000) / 1000).replace('.', ',')} ${k.unit} ${name ?? products.find((p) => p.id === k.pid)?.name ?? k.pid}${k.vid ? ' ' + k.vid.replace(/-/g, '/') : ''}`;

type L = Pick<Line, 'key' | 'pid' | 'vid' | 'unit' | 'qty' | 'mk' | 'rb' | 'cbNo'>;
const P = (id: string) => products.find((p) => p.id === id);
/* số đơn vị nhỏ nhất mỗi hàng|loại mà giỏ đang dùng (bỏ dòng skip): hàng lẻ, thành phần bộ bán kèm, bộ sẽ đóng thêm; rã bộ trả lại phần còn lại */
export function usedOf(lines: L[], skip?: number) {
  const u: Record<string, number> = {}, add = (k: string, n: number) => { u[k] = (u[k] ?? 0) + n; };
  for (const l of lines) {
    const p = P(l.pid); if (!p || l.key === skip) continue;
    const q = l.qty * unitOf(p, l.unit, l.vid).f;
    if (!p.cb) add(pkey(l.pid, l.vid), q);
    else if (!p.cb.pack || l.mk) for (const x of kidsOf(p)) add(pkey(x.c.id, x.v), x.base * (p.cb.pack ? l.mk! : q));
    if (l.rb) { const b = P(l.rb.id); if (b) for (const x of kidsOf(b)) if (pkey(x.c.id, x.v) !== pkey(l.pid, l.vid)) add(pkey(x.c.id, x.v), -x.base * l.rb.n); }
  }
  return u;
}
/* bộ đóng sẵn còn trên kệ sau phần giỏ đã bán / đã rã */
export const packLeft = (id: string, lines: L[]) => {
  const b = P(id)!;
  return b.stock - lines.reduce((a, l) => a + (l.pid === id ? Math.min(l.qty, b.stock) : 0) + (l.rb?.id === id ? l.rb.n : 0), 0);
};
export type CbAsk = { key: number; kind: 'mk' | 'rb'; id: string; n: number };
/* POS (DUYỆT WIREFRAME HH-5a): bộ đóng sẵn hết bộ mà đủ hàng lẻ → hỏi Đóng thêm; hàng lẻ thiếu mà còn bộ → hỏi Rã n bộ. Mỗi lần một câu. */
export function cbAsk(lines: L[]): CbAsk | null {
  for (const l of lines) {
    const p = P(l.pid); if (!p) continue;
    const q = l.qty * unitOf(p, l.unit, l.vid).f;
    if (p.cb?.pack) {
      const other = lines.filter((y) => y.pid === l.pid && y.key !== l.key).reduce((a, y) => a + y.qty, 0);
      const need = Math.ceil(q - Math.max(0, p.stock - other));
      if (need > (l.mk ?? 0) && l.cbNo !== 'mk:' + l.qty && canMake(p, usedOf(lines, l.key)).n >= need) return { key: l.key, kind: 'mk', id: p.id, n: need };
      continue;
    }
    if (p.cb) continue;
    const u = usedOf(lines, l.key), gain = l.rb ? l.rb.n * (kidsOf(P(l.rb.id)!).find((x) => x.c.id === l.pid && x.v === (l.vid ?? null))?.base ?? 0) : 0;
    const lack = q - (stockOf(p, l.vid) - holdOf(l.pid, l.vid) - (u[pkey(l.pid, l.vid)] ?? 0)) - gain;
    if (lack <= 0 || l.cbNo === 'rb:' + l.qty) continue;
    for (const b of inCombos(l.pid, l.vid)) {
      if (!b.cb!.pack) continue;
      const n = Math.ceil(lack / kidsOf(b).find((x) => x.c.id === l.pid && x.v === (l.vid ?? null))!.base);
      if (packLeft(b.id, lines) >= n) return { key: l.key, kind: 'rb', id: b.id, n };
    }
  }
  return null;
}
/* đóng thêm thừa (giảm SL bộ) → tự bớt, không hỏi */
export const mkFix = (lines: L[], l: L) => {
  const p = P(l.pid); if (!p?.cb?.pack || !l.mk) return l.mk;
  const other = lines.filter((y) => y.pid === l.pid && y.key !== l.key).reduce((a, y) => a + y.qty, 0);
  return Math.max(0, Math.min(l.mk, Math.ceil(l.qty - Math.max(0, p.stock - other))));
};
/* LT-1C1: bớt SL hàng lẻ → số bộ rã giảm theo (chỉ rã đủ phần thiếu), không hỏi; về 0 thì bỏ rã */
export const rbFix = (lines: L[], l: L) => {
  const p = P(l.pid), b = l.rb && P(l.rb.id); if (!p || !b || !l.rb) return l.rb?.n;
  const per = kidsOf(b).find((x) => x.c.id === l.pid && x.v === (l.vid ?? null))?.base ?? 0; if (!per) return l.rb.n;
  const lack = l.qty * unitOf(p, l.unit, l.vid).f - (stockOf(p, l.vid) - holdOf(l.pid, l.vid) - (usedOf(lines, l.key)[pkey(l.pid, l.vid)] ?? 0));
  return Math.max(0, Math.min(l.rb.n, Math.ceil(lack / per)));
};
/* trả lẻ thành phần: gợi ý hoàn = giá combo × giá lẻ món đó ÷ tổng giá lẻ (theo bản chụp lúc bán) */
export const kidRefund = (total: number, qty: number, kids: { le: number; q: number }[], k: number, n: number) => {
  const le = kids.reduce((a, x) => a + x.le, 0) || 1;
  return Math.round((total * kids[k].le) / le * n / kids[k].q / qty);
};
/* bản chụp thành phần lúc bán (như máy chủ lưu ở dòng HĐ) — sổ hoá đơn trên máy vừa bán dùng để trả lẻ */
export const snapOf = (p: Product): Kid[] | undefined => (p.cb ? kidsOf(p, true).map((x) => ({ pid: x.c.id, vid: x.k.vid, unit: x.k.unit, q: x.k.q, base: x.base,
  le: (x.v ? x.c.variants!.price[x.v] : x.c.base) * x.base, name: x.c.name + (x.v ? ' ' + x.v.replace(/-/g, '/') : ''), ...(x.c.svc ? { svc: 1 } : {}) })) : undefined);
