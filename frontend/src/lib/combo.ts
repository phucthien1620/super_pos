/* HH-5a hàng combo ("đồng ý HH-C5a", wireframe combo.html). Tồn / vốn bộ bán kèm tính ở pricing.ts (stockOf / costOf); ở đây:
   thuộc combo, phần giỏ đang dùng thành phần, câu hỏi Đóng thêm / Rã bộ của POS, gợi ý hoàn khi trả lẻ. Máy chủ kiểm lại khi lưu HĐ. */
import { byId, products } from '../data/mock';
import { canMake, holdOf, kidsOf, pkey, stockOf, unitOf } from './pricing';
import type { Cut } from './cut';
import type { Kid, Line, Product } from './types';

export const isVirt = (p: Product) => !!p.cb && !p.cb.pack;
/* giá lẻ thành phần; hàng trộn sẵn không giá (trung gian) = tổng giá lẻ thành phần của nó (góp ý 2026-11-21) */
export const leOf = (p: Product): number => kidsOf(p, true).reduce((a, x) => a + ((x.v ? x.c.variants!.price[x.v] : x.c.base) || (!x.v && x.c.cb?.pack ? leOf(x.c) : 0)) * x.base, 0);
/* combo đang chứa hàng (loại) này */
export const inCombos = (pid: string, vid?: string | null) =>
  products.filter((p) => p.cb?.items.some((k) => k.pid === pid && (vid === undefined || (k.vid || null) === (vid ?? null))));
export const kidTxt = (k: { q: number; unit: string; pid: string; vid: string }, n = 1, name?: string) =>
  `${String(Math.round(k.q * n * 1000) / 1000).replace('.', ',')} ${k.unit} ${name ?? products.find((p) => p.id === k.pid)?.name ?? k.pid}${k.vid ? ' ' + k.vid.replace(/-/g, '/') : ''}`;

type L = Pick<Line, 'key' | 'pid' | 'vid' | 'unit' | 'qty' | 'mk' | 'rb' | 'cbNo' | 'mkk'>;
/* SX-1: tên việc của combo đóng sẵn [tên, động từ, chiều ngược] · đơn vị đếm */
export const JOB = { db: ['Đóng bộ', 'Đóng', 'Rã bộ'], tron: ['Trộn', 'Trộn', 'Hồi về'], chia: ['Chia gói', 'Chia', 'Hồi về'], lap: ['Lắp', 'Lắp', 'Tháo'] } as const;
export const jobOf = (p: Product) => JOB[p.cb?.job ?? 'db'];
export const cbUnit = (p: Product) => p.units[0]?.n ?? 'bộ';
/* W5: thành phần hiện ở đâu. Bill khách chỉ khi Hiện; giỏ / phiếu soạn trừ khi Ẩn (Ẩn: Chủ / Người nhà xem ở nút Công thức) */
export const showOf = (p: Product) => p.cb?.show ?? 'hien';
/* Q2: SL thành phần / 1 bộ của dòng (đã sửa hoặc theo công thức) */
export const kqOf = (l: Pick<Line, 'kq'>, p: Product, i: number) => l.kq?.[rj(p, i)] ?? p.cb!.items[i].q;
/* vị trí thật của thành phần i (nhân viên + Ẩn: máy chủ chỉ gửi thành phần cắt, kèm j) · số thành phần */
export const rj = (p: Product, i: number) => p.cb!.items[i].j ?? i;
export const nkOf = (p: Product) => p.cb!.nk ?? p.cb!.items.length;
/* SX-1 W4: thành phần cắt lẻ của dòng bán kèm = "dòng ảo" cho kế hoạch cắt (khoá l.key + (j+1)/100, đơn vị mét) */
export const kidKey = (key: number, j: number) => key + (j + 1) / 100;
/* hàng cắt lẻ của giỏ: dòng thường + thành phần của món lắp */
export const cutPids = (ls: Line[]) => [...new Set([...ls.map((l) => l.pid), ...ls.flatMap((l) => byId(l.pid)?.cb?.pack === false ? byId(l.pid).cb!.items.map((k) => k.pid) : [])])];
export function kidCuts(lines: Pick<Line, 'key' | 'pid' | 'qty' | 'kq' | 'kc'>[], pid: string) {
  const out: { key: number; qty: number; cut?: Cut }[] = [];
  for (const l of lines) {
    const p = P(l.pid); if (!p?.cb || p.cb.pack) continue;
    p.cb.items.forEach((k, i) => { if (k.pid !== pid) return; const c = P(pid); if (!c?.cut) return;
      out.push({ key: kidKey(l.key, rj(p, i)), qty: Math.round(kqOf(l, p, i) * l.qty * unitOf(c, k.unit, null).f * 100) / 100, cut: l.kc?.[rj(p, i)] }); });
  }
  return out;
}
const P = (id: string) => products.find((p) => p.id === id);
/* số đơn vị nhỏ nhất mỗi hàng|loại mà giỏ đang dùng (bỏ dòng skip): hàng lẻ, thành phần bộ bán kèm, bộ sẽ đóng thêm; rã bộ trả lại phần còn lại */
export function usedOf(lines: L[], skip?: number) {
  const u: Record<string, number> = {}, add = (k: string, n: number) => { u[k] = (u[k] ?? 0) + n; };
  for (const l of lines) {
    const p = P(l.pid); if (!p || l.key === skip) continue;
    const q = l.qty * unitOf(p, l.unit, l.vid).f;
    if (!p.cb) add(pkey(l.pid, l.vid), q);
    else if (!p.cb.pack || l.mk) for (const x of kidsOf(p)) add(pkey(x.c.id, x.v), x.base * (p.cb.pack ? l.mk! : q));
    if (l.mkk) { const b = P(l.mkk.id); if (b) for (const x of kidsOf(b)) add(pkey(x.c.id, x.v), x.base * l.mkk.n); add(pkey(l.mkk.id, null), -l.mkk.n); }
    if (l.rb) { const b = P(l.rb.id); if (b) for (const x of kidsOf(b)) if (pkey(x.c.id, x.v) !== pkey(l.pid, l.vid)) add(pkey(x.c.id, x.v), -x.base * l.rb.n); }
  }
  return u;
}
/* bộ đóng sẵn còn trên kệ sau phần giỏ đã bán / đã rã */
export const packLeft = (id: string, lines: L[]) => {
  const b = P(id)!;
  return b.stock - lines.reduce((a, l) => a + (l.pid === id ? Math.min(l.qty, b.stock) : 0) + (l.rb?.id === id ? l.rb.n : 0), 0);
};
export type CbAsk = { key: number; kind: 'mk' | 'rb' | 'mkk'; id: string; n: number };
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
    if (p.cb) { /* SX-1 W3: bán kèm chứa hàng trộn sẵn hết → hỏi làm thêm đúng phần thiếu (số lẻ được) */
      const u = usedOf(lines, l.key);
      for (const x of kidsOf(p)) {
        if (!x.c.cb?.pack || l.cbNo === 'mkk:' + l.qty) continue;
        const lack = Math.round((q * x.base - (x.c.stock - (u[pkey(x.c.id, null)] ?? 0)) - (l.mkk?.id === x.c.id ? l.mkk.n : 0)) * 1000) / 1000;
        if (lack > 0 && kidsOf(x.c).every((y) => stockOf(y.c, y.v) - holdOf(y.c.id, y.v) - (u[pkey(y.c.id, y.v)] ?? 0) >= y.base * lack))
          return { key: l.key, kind: 'mkk', id: x.c.id, n: Math.round(((l.mkk?.id === x.c.id ? l.mkk.n : 0) + lack) * 1000) / 1000 };
      }
      continue;
    }
    const u = usedOf(lines, l.key), gain = l.rb ? l.rb.n * (kidsOf(P(l.rb.id)!).find((x) => x.c.id === l.pid && x.v === (l.vid ?? null))?.base ?? 0) : 0;
    const lack = q - (stockOf(p, l.vid) - holdOf(l.pid, l.vid) - (u[pkey(l.pid, l.vid)] ?? 0)) - gain;
    if (lack <= 0 || l.cbNo === 'rb:' + l.qty) continue;
    for (const b of inCombos(l.pid, l.vid)) {
      if (!b.cb!.pack || b.cb!.back === false) continue; /* SX-1: không hồi về được → không hỏi rã */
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

/* ======= SX-2 Cần trộn (DUYỆT WIREFRAME sx-2.html): hàng có tồn riêng (trộn sẵn / chia gói / đóng bộ) dưới Tối thiểu → gợi ý trộn theo mẻ ======= */
export const needMix = (h: Product) => !!h.cb?.pack && h.st !== 'luu' && (h.min ?? 0) > 0 && h.stock < h.min!;
/* bán kèm có thành phần là hàng trộn sẵn đang dưới tối thiểu → nhãn "cần trộn" trên ô POS */
export const mixKids = (p: Product) => (p.cb && !p.cb.pack ? p.cb.items.map((k) => P(k.pid)).filter((c): c is Product => !!c?.cb?.pack) : []);
const r2 = (n: number) => Math.floor(n * 100 + 1e-6) / 100;
/* gợi ý: số mẻ ít nhất đưa lên trên tối thiểu (mẻ trống: tới tối thiểu × 2) · tối đa trộn được theo thành phần (số lẻ) · thành phần thiếu */
export function mixPlan(h: Product) {
  const min = h.min ?? 0, mb = h.cb?.mb, st = Math.max(0, h.stock);
  const want = mb ? Math.max(1, Math.ceil((min - st) / mb - 1e-9)) * mb : Math.max(0, min * 2 - st);
  let mx = Infinity, lack = '', lk: { pid: string; vid: string | null } | null = null;
  for (const x of kidsOf(h)) { const a = Math.max(0, stockOf(x.c, x.v) - holdOf(x.c.id, x.v)) / x.base; if (a < mx) { mx = a; lack = x.c.name + (x.v ? ' ' + x.v.replace(/-/g, '/') : ''); lk = { pid: x.c.id, vid: x.v }; } }
  const max = Number.isFinite(mx) ? r2(mx) : Infinity, q = r2(Math.min(want, max));
  return { want: r2(want), max, q, short: max < want, lack, lk };
}
/* danh sách Cần trộn: hết hẳn trước, rồi thiếu nhiều (tỉ lệ tồn / tối thiểu). Chỉ hàng có tồn riêng + tối thiểu (vài chục) */
export const mixList = () => products.filter(needMix).sort((a, b) => +(a.stock > 0) - +(b.stock > 0) || a.stock / a.min! - b.stock / b.min!);
