/* Bán lượng nhỏ dưới đơn vị gốc (UOM-06..16) + sơn đong lẻ (VAR-10), chuyển từ docs/wireframes/_shared/logic.js (đã duyệt 2026-10-10).
   Hàng vẫn MỘT đơn vị gốc (kg / lít / m); quầy gõ lượng như khách nói (200g, 1 xị, 3 tấc). Mốc DƯỚI {at, pct, g?}: từ lượng at tính giá gốc +pct%
   (lưu %, không làm tròn — UOM-11), g = % riêng theo nhóm giá. Mỗi mốc = một nút lượng nhanh. */
import { cats as CATS } from '../data/mock';
import type { Anchor, Category, Product, Unit } from './types';

export type Fam = 'kg' | 'l' | 'm';
const r4 = (x: number) => Math.round(x * 10000) / 10000;
const nrm = (s: string) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase().trim();
/* chữ đo dùng chung cả cửa hàng: [họ, hệ số về đơn vị gốc, nhãn in]; 1 xị = 250 ml (người dùng chốt) */
const WORD: Record<string, [Fam, number, string]> = {
  g: ['kg', 0.001, 'g'], gam: ['kg', 0.001, 'g'], lang: ['kg', 0.1, 'lạng'], kg: ['kg', 1, 'kg'], ky: ['kg', 1, 'kg'],
  ml: ['l', 0.001, 'ml'], xi: ['l', 0.25, 'xị'], x: ['l', 0.25, 'xị'], l: ['l', 1, 'lít'], lit: ['l', 1, 'lít'],
  cm: ['m', 0.01, 'cm'], tac: ['m', 0.1, 'tấc'], t: ['m', 0.1, 'tấc'], m: ['m', 1, 'm'], met: ['m', 1, 'm'],
};
const FAM: Record<string, Fam> = { kg: 'kg', l: 'l', lit: 'l', m: 'm', met: 'm' };
export const FAMW: Record<Fam, string[]> = { kg: ['g', 'lạng', 'kg'], l: ['ml', 'xị', 'lít'], m: ['cm', 'tấc', 'm'] };
export const FAMN: Record<Fam, string> = { kg: 'kg', l: 'lít', m: 'm' };
/* đơn vị gốc để tính lượng: hàng sơn đong lẻ tính theo lít */
export const baseUnit = (p: Product) => (p.pour ? 'lít' : p.units[0].n);
export const famOf = (p: Product): Fam | undefined => FAM[nrm(baseUnit(p))];
type QP = Pick<Product, 'name' | 'units'>;
const qp = (p: Product): QP => (p.pour ? { name: p.name, units: [{ n: 'lít', f: 1 }] } : p);

/* "200g" · "1 xị" · "3 tấc" · "0,5" · "½ lít" · "2 can" → { qty (đơn vị gốc / đơn vị của hàng), unit, as: nhãn in } | { err } */
export function parseQty(p: Product, s: string): { qty: number; unit?: string; as?: string; err?: undefined } | { err: string } {
  /* PH-1: "1 xị × 7 phần" → 7 phần riêng · "2 lít 1 xị" / "1kg 50g" → lượng ghép */
  const ph = /^(.*?\S)\s*[×x*]\s*(\d+)\s*ph[aầ]n$/i.exec(String(s).trim());
  if (ph) { const r = parseQty(p, ph[1]), n = +ph[2]; if (r.err !== undefined) return r; if (!r.as || !(n >= 1)) return { err: `Gõ lượng một phần có chữ đo, VD 1 xị × ${n} phần` }; return { ...r, qty: r4(r.qty * n), as: phAs(r.as, n) }; }
  const g2 = /^(\d+(?:[.,]\d+)?\s*[^\d\s.,]+)\s*(\d+(?:[.,]\d+)?\s*[^\d\s.,]+)$/.exec(String(s).trim());
  if (g2 && famOf(p)) {
    const a = parseQty(p, g2[1]), b = parseQty(p, g2[2]);
    const wf = (x: string) => WORD[nrm(x.replace(/^[\d.,]+\s*/, ''))]?.[0];
    if (a.err === undefined && b.err === undefined && wf(g2[1]) && wf(g2[1]) === wf(g2[2])) { const q = r4(a.qty + b.qty); return { qty: q, as: qtyTxt(baseUnit(p), q), unit: baseUnit(p) }; }
  }
  const m = /^(\d+(?:[.,]\d+)?)\s*(.*)$/.exec(String(s).trim().replace(/^½/, '0,5'));
  if (!m) return { err: `Số lượng "${s}" không hiểu được` };
  const n = parseFloat(m[1].replace(',', '.')), w = nrm(m[2]), q = qp(p);
  if (!w) return { qty: n };
  const u = q.units.find((x) => nrm(x.n) === w);
  if (u) return { qty: n, unit: u.n, as: n < 1 && p.pour ? qtyTxt('lít', n) : undefined };
  const x = WORD[w], fam = famOf(p);
  if (!x) return { err: `Không hiểu "${m[2]}" (gõ: g, lạng, kg, ml, xị, lít, cm, tấc, m)` };
  if (x[0] !== fam) return { err: `${p.name} tính theo ${baseUnit(p)}, không gõ "${m[2].trim()}" được` };
  return { qty: Math.round(n * x[1] * 10000) / 10000, as: m[1].replace('.', ',') + ' ' + x[2], unit: baseUnit(p) };
}

/* số lượng để hiện / in: lẻ dưới 1 đơn vị gốc đổi sang chữ đo nhỏ (200 g, ½ lít, 1 xị, 3 tấc) */
export function qtyTxt(unit: string, q: number): string {
  const f = FAM[nrm(unit)], c = (x: number) => String(Math.round(x * 100) / 100).replace('.', ',');
  /* PH-1 B: từ 1 đơn vị gốc có phần lẻ → ghép "2 lít 1 xị" · "1 kg 350 g" · "2 m 3 tấc" (chỉ cách hiện) */
  const w = Math.floor(q + 1e-9), rest = Math.round((q - w) * 10000) / 10000;
  if (f && w >= 1 && rest > 1e-9) return `${w} ${unit} ${rest === 0.5 && f === 'l' ? '2 xị' : qtyTxt(unit, rest)}`;
  if (q < 1 && f === 'kg') return c(q * 1000) + ' g';
  if (q === 0.5 && f === 'l') return '½ lít';
  if (q < 1 && f === 'l') return Math.abs(q * 4 - Math.round(q * 4)) < 1e-9 ? c(q * 4) + ' xị' : c(q * 1000) + ' ml';
  if (q < 1 && f === 'm') return Math.abs(q * 10 - Math.round(q * 10)) < 1e-9 ? c(q * 10) + ' tấc' : c(q * 100) + ' cm';
  return c(q) + ' ' + unit;
}

/* dòng HĐ đã bán: chữ lượng như quầy gõ (200 g, 1 xị × 2 phần) khi đủ cả dòng, còn lại đổi số sang chữ đo (0,2 kg → 200 g) */
export const lnQ = (l: { qty: number; unit: string; as?: string | null }, q = l.qty) => (l.as && Math.abs(q - l.qty) < 1e-6 ? l.as : qtyTxt(l.unit, q));
export const lnAmt = (l: { qty: number; unit: string; as?: string | null }, tot: number) => (l.as ? amtTxt(l.as, tot) : `${qtyTxt(l.unit, l.qty)} × ${Math.round(tot / l.qty).toLocaleString('vi-VN')}`);

/* bảng mốc: riêng hàng (p.small, [] = tắt) → nhóm hàng gần nhất có cfg.small → không có */
export function smallOf(p: Product, cats: Category[] = CATS): Anchor[] {
  if (p.small != null) return p.small;
  let path: Category[] = [];
  const walk = (ns: Category[], pre: Category[]) => ns.forEach((c) => { const q = [...pre, c]; if (c.id === p.cat) path = q; else walk(c.children ?? [], q); });
  walk(cats, []);
  for (let i = path.length - 1; i >= 0; i--) if (path[i].cfg?.small) return path[i].cfg!.small!;
  return [];
}
export const anchors = (p: Product, cats?: Category[]) => smallOf(p, cats).filter((a) => a.at > 0 && a.at < 1).sort((a, b) => a.at - b.at);
export const up1000 = (n: number) => Math.ceil(n / 1000 - 1e-9) * 1000;
const pctOf = (a: Anchor, group?: string) => (group && a.g?.[group] != null ? a.g[group] : a.pct);
export const aTot = (a: Anchor, price: number, group?: string) => up1000(a.at * price * (1 + pctOf(a, group) / 100));
/* ô hàng có ◔: hàng kg / lít / m có mốc, hoặc hàng sơn có cỡ lon đong lẻ */
export const hasAmt = (p: Product) => (p.pour ? pourVids(p).length > 0 : !!famOf(p) && anchors(p).length > 0); /* LN-1: cả hàng nhiều loại (chọn loại trong khung ◔) */

/* giá một lượng q (đơn vị gốc) theo đơn giá gốc của nhóm khách; null = giá thường.
   3 luật: (1) không đắt hơn mốc kế trên; (2) dưới mốc nhỏ nhất dùng giá mốc nhỏ nhất nhân xuống; (3) từ 1 đơn vị gốc trở lên = giá thường */
export function smallCalc(p: Product, q: number, price: number, group?: string, cats?: Category[]) {
  const as = anchors(p, cats);
  if (!as.length || !price || !(q > 0) || q >= 1 - 1e-9) return null;
  let i = -1;
  as.forEach((a, k) => { if (a.at <= q + 1e-9) i = k; });
  const lo = as[Math.max(i, 0)], nx = as[i + 1], t = up1000(q * price * (1 + pctOf(lo, group) / 100)), cap = nx ? aTot(nx, price, group) : up1000(price); /* RLN-1: trần 1 đơn vị làm tròn như mkPrice (gõ tay = bấm nút) */
  const u = baseUnit(p), fam = famOf(p);
  return {
    total: Math.min(t, cap), pct: pctOf(lo, group),
    rule: 'Giá lượng nhỏ · theo giá ' + qtyTxt(u, lo.at) + (t > cap ? ` (bằng ${nx ? qtyTxt(u, nx.at) : '1 ' + (fam ? FAMN[fam] : u)})` : ''),
  };
}

/* UOM-10: giá hiện theo lượng khách mua. Chữ đếm (xị, lạng, tấc): "2 xị × 9.000"; lượng lẻ (200 g, ½ lít): giá cho cả lượng */
const COUNT: Record<string, 1> = { 'xị': 1, 'lạng': 1, 'tấc': 1 };
export function amtOf(as: string) {
  const m = /^(\d+(?:,\d+)?)\s+(.+)$/.exec(as);
  return m && COUNT[m[2]] ? { n: parseFloat(m[1].replace(',', '.')), per: m[2], count: true } : { n: 1, per: as, count: false };
}
/* ô giá dòng lượng nhỏ: theo chữ đếm (đ/xị) khi chia đều ra đồng chẵn, không thì giá cho cả lượng (đ cho 3 tấc) */
export function amShow(as: string, total: number) { const a = amtOf(as); return a.count && total / a.n === Math.round(total / a.n) ? a : { n: 1, per: as, count: false }; }
/* in bill: "2 xị × 9.000" khi chia đều ra đồng chẵn, không thì chỉ ghi lượng */
export function amtTxt(as: string, total: number) {
  const ph = phOf(as), vn = (x: number) => Math.round(x).toLocaleString('vi-VN');
  if (ph.n > 1) return `${as} × ${vn(total / ph.n)}`; /* PH-1: "1 xị × 2 phần × 10.000" */
  const g = asQty(as); if (g && g.q >= 1) return `${as} (${String(g.q).replace('.', ',')} ${g.u} × ${vn(total / g.q)})`; /* "2 lít 1 xị (2,25 lít × 40.000)" */
  const a = amtOf(as), each = total / a.n; return a.count && a.n > 1 && each === Math.round(each) ? `${as} × ${vn(each)}` : as;
}

/* PH-1 A ("đồng ý" 2026-11-22, wireframes/ph-1.html): dòng lượng nhỏ đếm theo phần — chữ lượng "1 xị × 2 phần" (máy chủ lưu nguyên chữ, qty = tổng lượng).
   Mỗi phần đong riêng, giá = số phần × giá một phần (pricing.calc). */
export const phOf = (as?: string | null) => { const m = /^(.*?\S)\s*×\s*(\d+)\s*phần$/.exec(as ?? ''); return m ? { per: m[1], n: +m[2] } : { per: as ?? '', n: 1 }; };
export const phAs = (per: string, n: number) => (n > 1 ? `${per} × ${n} phần` : per);
/* lượng ghép / chữ đo → { q đơn vị gốc, u nhãn } ("2 lít 1 xị" → 2,25 lít) */
/* DG-1: giá đơn vị dòng lượng nhỏ / ghép = thành tiền ÷ lượng (đơn vị gốc lít / kg / m), làm tròn đồng; apx = chia không chẵn (ghi "≈") */
export function unitPx(total: number, qtyBase: number) {
  const x = qtyBase > 0 ? total / qtyBase : 0, v = Math.round(x);
  return { v, apx: Math.abs(x - v) > 0.001 };
}
export function asQty(as: string) {
  let q = 0, f: Fam | null = null, n = 0;
  for (const m of as.matchAll(/(\d+(?:,\d+)?)\s*([^\d\s]+)/g)) { const w = WORD[nrm(m[2])]; if (!w || (f && w[0] !== f)) return null; f = w[0]; q += parseFloat(m[1].replace(',', '.')) * w[1]; n++; }
  return f && n ? { q: r4(q), u: FAMN[f] } : null;
}

/* VAR-10: sơn Màu × Cỡ lon; cỡ bật "đong lẻ" (pour.on) giữ một lon đang khui (pour.open: lít còn) */
const pourIx = (p: Product) => p.variants!.attrs.findIndex((a) => a.key === p.pour!.key);
export const pourSize = (p: Product, vid: string) => p.pour!.size[vid.split('-')[pourIx(p)]] ?? 0;
export const pourVids = (p: Product) => (p.pour && p.variants ? Object.keys(p.variants.stock).filter((k) => p.pour!.on.includes(k.split('-')[pourIx(p)]) && pourSize(p, k) > 0) : []);
export const pourOpen = (p: Product, vid: string) => p.pour?.open?.[vid] ?? 0;
export const canW = (size: number) => (size >= 10 ? 'thùng' : 'lon');
/* CL-4b ("đồng ý CL-4bC1…C4"): chip bán nguyên lon / thùng của cỡ đang chọn (dòng bán thường, không đong); hết → mờ */
export const wholeChip = (p: Product, vid: string) => {
  const size = pourSize(p, vid), w = canW(size), n = p.variants?.stock[vid] ?? 0;
  return { n, txt: n > 0 ? `Nguyên ${w} ${String(size).replace('.', ',')}L` : `Hết ${w} nguyên` };
};
/* hoàn tất bill: trừ lít ở lon đang khui; thiếu thì khui lon nguyên mới (tồn lon −1). Trả về các lần khui để báo.
   ponytail: lít đang khui giữ trong bộ nhớ như đoạn dở cắt lẻ; ghi sổ kho khi bán hàng lưu máy chủ (bước 3b) */
export function pourTake(p: Product, vid: string, liters: number) {
  const o = (p.pour!.open ??= {}), size = pourSize(p, vid), msg: string[] = [];
  while ((o[vid] ?? 0) < liters - 1e-9 && (p.variants!.stock[vid] ?? 0) > 0) {
    p.variants!.stock[vid]--; o[vid] = Math.round(((o[vid] ?? 0) + size) * 100) / 100; msg.push(`Đã khui ${canW(size)} mới ${vid.replace('-', '/')}`);
  }
  o[vid] = Math.round(((o[vid] ?? 0) - liters) * 100) / 100;
  return msg;
}

/* POS-3 (DUYỆT WIREFRAME POS-3): lượng nhỏ là một đơn vị — dòng chọn từ mốc (1 xị, 100 g, ½ lít) tính số mốc × giá một mốc (nhân thẳng, người dùng chốt
   2026-11-09: thường chỉ 1–2). Nhận mốc theo số đầu chữ lượng rồi theo step (bước ±) ("2 xị", "2 × ½ lít") → nháp / giỏ treo cũ tự chuyển; không khớp mốc = "Lượng khác", dòng cố định. */
export interface Mk { a: Anchor; n: number; per: string }
const word = (p: Product, a: Anchor) => { const t = qtyTxt(baseUnit(p), a.at), m = /^1 (\S+)$/.exec(t); return { t, w: m?.[1] }; };
export function mkOf(p: Product, l: { qty: number; as?: string | null; step?: { q: number } }): Mk | null {
  if (!l.as || !(l.qty > 0)) return null;
  const ph = phOf(l.as); if (ph.n > 1) return mkOf(p, { ...l, qty: r4(l.qty / ph.n), as: ph.per }); /* PH-1: mốc của một phần */
  /* POS-6: mốc ban đầu của dòng (step) trước → số đầu chữ lượng (phiếu / nháp cũ không có step) → mốc trùng đúng lượng.
     Trước: số đầu chữ trước, nên mốc "3 tấc" bị đọc thành 3 × mốc 1 tấc */
  const as = anchors(p), m = /^(\d+)\s*(?:×\s*)?\S/.exec(l.as), hit = (a: Anchor | undefined, n: number) => { if (!a) return null; const { t, w } = word(p, a); return { a, n, per: w ?? t }; };
  if (l.step) { const a = as.find((x) => Math.abs(x.at - l.step!.q) < 1e-6), n = a ? l.qty / a.at : 0; if (a && n >= 1 - 1e-6 && Math.abs(n - Math.round(n)) < 1e-6) return hit(a, Math.round(n)); }
  const n = m ? +m[1] : 0, byN = n >= 1 ? as.find((x) => Math.abs(x.at * n - l.qty) < 1e-6) : undefined; /* giá vẫn theo mốc trùng lượng (mkPrice) */
  return byN ? hit(byN, n) : hit(as.find((x) => Math.abs(x.at - l.qty) < 1e-6), 1);
}
/* chữ lượng của n mốc: "2 xị" · "100 g" · POS-6: mốc không phải chữ đếm ghi theo tổng lượng dưới 1 đơn vị gốc ("3 tấc" × 2 = "6 tấc", "100 g" × 3 = "300 g"), không thì "2 × ½ lít" */
export function mkAs(p: Product, a: Anchor, n: number) {
  const { t, w } = word(p, a);
  if (w) return `${n} ${w}`;
  if (n === 1) return t;
  return a.at * n < 1 - 1e-9 ? qtyTxt(baseUnit(p), Math.round(a.at * n * 10000) / 10000) : `${n} × ${t}`;
}
/* POS-6 (a): giá n mốc = giá mốc trùng đúng lượng; không trùng → n × giá mốc, không đắt hơn mốc kế trên / giá 1 đơn vị gốc */
export function mkPrice(p: Product, mk: Mk, per: number, group?: string) {
  const q = mk.a.at * mk.n, u = baseUnit(p), as = anchors(p), ex = as.find((x) => Math.abs(x.at - q) < 1e-6);
  if (ex) return { total: aTot(ex, per, group), rule: 'Giá lượng nhỏ · theo giá ' + qtyTxt(u, ex.at) };
  const t = mk.n * aTot(mk.a, per, group), nx = as.find((x) => x.at > q + 1e-9), cap = nx ? aTot(nx, per, group) : up1000(per);
  const base = 'Giá lượng nhỏ · theo giá ' + qtyTxt(u, mk.a.at) + ' × ' + mk.n;
  return t > cap ? { total: cap, rule: base + ` (bằng ${nx ? qtyTxt(u, nx.at) : '1 ' + u})` } : { total: t, rule: base };
}
/* ghi sau chữ lượng khi dòng tính theo giá đơn vị chính (bill in, hoá đơn lưu) */
export const mpSfx = (p: Product, l: { mp?: boolean; pour?: unknown }) => (l.mp ? ` (theo giá ${l.pour ? 'lít' : baseUnit(p)})` : '');

/* POS-3 · báo giá / đơn đặt giữ chữ lượng: phần của dòng (SL chốt, đợt giao) còn đúng số mốc → đổi số ("2 xị" → "1 xị"); không thì bỏ chữ, hiện theo đơn vị */
export function asPart(p: Product, l: { qty: number; as?: string | null; mp?: boolean }, q: number): { as?: string; mp?: boolean } {
  if (!l.as) return {};
  const mp = l.mp ? { mp: true } : {};
  if (Math.abs(q - l.qty) < 1e-6) return { as: l.as, ...mp };
  const mk = mkOf(p, l), n = mk ? q / mk.a.at : 0;
  return mk && n >= 1 && Math.abs(n - Math.round(n)) < 1e-6 ? { as: mkAs(p, mk.a, Math.round(n)), ...mp } : {};
}

/* RS-3: bỏ câu "Cần PIN Người nhà / Chủ…" khỏi lời nhắc khi Chủ / Người nhà tự duyệt */
export const noPin = (s: string) => s.replace(/\s*Cần (PIN )?(Người nhà|Chủ)[^.]*\.?/g, '').replace(/:?\s*(cần|xác nhận bằng) PIN.*$/i, '').trim();

/* GM-2 ("đồng ý" 2026-11-22, wireframes/gm-2.html): giỏ mẫu nhân số phần → làm tròn về bước đong nhỏ nhất của đơn vị gốc
   (lít 1 xị · kg 50 g · m 1 tấc · đơn vị đếm 1). Gần nhất, đúng giữa thì lên; SL > 0 ít nhất 1 bước. */
export const stepOf = (unit: string) => ({ l: 0.25, kg: 0.05, m: 0.1 } as Record<string, number>)[FAM[nrm(unit)] ?? ''] ?? 1;
/* → [mức tự làm tròn, mức kia (nút "lấy …") | null khi đúng bước / mức kia = 0] */
export function snap(q: number, st: number): [number, number | null] {
  const k = q / st, lo = Math.floor(k + 1e-9), hi = Math.ceil(k - 1e-9);
  if (lo === hi) return [r4(lo * st), null];
  const a = Math.max(1, k - lo >= 0.5 - 1e-9 ? hi : lo), b = a === hi ? lo : hi;
  return [r4(a * st), b >= 1 ? r4(b * st) : null];
}
/* chữ lượng giữ chữ đo của mẫu dưới 1 đơn vị gốc: mẫu "3 xị" → "3 xị"; còn lại như qtyTxt (450 g, 2 lít 3 xị, 1 kg 50 g) */
export function asLike(as0: string, unit: string, q: number) { return q < 1 - 1e-9 ? asCount(as0, q) ?? qtyTxt(unit, q) : qtyTxt(unit, q); } /* PH-1: từ 1 đơn vị gốc hiện ghép */
/* lượng theo chữ đếm của mẫu ("3 xị" → "10,5 xị"); mẫu không phải chữ đếm → null */
export function asCount(as0: string, q: number) {
  const w = WORD[nrm(/^[\d.,½]+\s*(.*)$/.exec(as0.trim())?.[1] ?? '')];
  return w && COUNT[w[2]] ? String(r4(q / w[1])).replace('.', ',') + ' ' + w[2] : null;
}

/* QD-1 ("duyệt QD-1 code thẳng" 2026-12-17): đơn vị phụ bật "hiện quy đổi ngược" (rv, Chủ / Người nhà bật ở hồ sơ hàng)
   → base (số đơn vị gốc, units[0]) đổi ra đơn vị đó: 1 kg, m = 1,667 kg → "≈ 0,6 m". Chỉ là chữ hiển thị: giá, kho không đổi */
export const rvOf = (p: { units: Unit[] }) => p.units.find((u, i) => i > 0 && u.rv && u.f > 0);
export const rvTxt = (base: number, u: Unit) => `≈ ${(Math.round((base / u.f) * 1000) / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 3 })} ${u.n}`;
