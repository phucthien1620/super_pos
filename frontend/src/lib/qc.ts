/* QC-1 ("đồng ý" 2026-11-29, wireframe qc-1.html): quy cách đóng gói NCC — chỉ hiện ở mua hàng (phiếu nhập, đơn mua, Cần mua, Trả NCC, kiểm đếm).
   Bậc nhỏ → lớn; bậc đầu tính theo đơn vị chính. Loại có quy cách riêng (ov.qc) thì theo loại. */
import { unitOf } from './pricing';
import type { Product, Qc } from './types';

const n3 = (v: number) => String(Math.round(v * 1000) / 1000).replace('.', ',');
export const qcOf = (p: Product, vid?: string | null): Qc[] => (vid && p.variants?.ov?.[vid]?.qc) || p.qc || [];
/* "20 cái/hộp · 20 hộp/thùng" (+ " (400 cái/thùng)" khi ≥ 2 bậc) */
export function qcTxt(p: Product, vid?: string | null, sum = true) {
  const l = qcOf(p, vid); if (!l.length) return '';
  const mu = p.units[0].n, t = l.map((x, i) => `${n3(x.q)} ${i ? l[i - 1].n : mu}/${x.n}`).join(' · ');
  return l.length > 1 && sum ? `${t} (${n3(l.reduce((a, x) => a * x.q, 1))} ${mu}/${l.at(-1)!.n})` : t;
}
/* số đơn vị chính trong 1 "unit": bậc quy cách trùng tên → tích các bậc; không thì hệ số đơn vị của hàng */
export function qcBase(p: Product, vid: string | null | undefined, unit: string) {
  const l = qcOf(p, vid), i = l.findIndex((x) => x.n.toLowerCase() === unit.toLowerCase());
  if (i >= 0) return l.slice(0, i + 1).reduce((a, x) => a * x.q, 1);
  try { return unitOf(p, unit, vid ?? null).f || 1; } catch { return 1; }
}
/* "= 2 hộp = 40 cái" khi SL theo đơn vị khác đơn vị chính */
export function qcConv(p: Product, vid: string | null | undefined, unit: string, qty: number) {
  const mu = p.units[0].n; if (!qty || unit === mu) return '';
  const f = qcBase(p, vid, unit); if (f === 1) return '';
  const l = qcOf(p, vid), i = l.findIndex((x) => x.n.toLowerCase() === unit.toLowerCase());
  const mid = i > 0 ? l.slice(0, i).reverse().map((x, j) => { const k = l.slice(0, i - j).reduce((a, y) => a * y.q, 1); return `${n3(qty * f / k)} ${x.n}`; }) : [];
  return '= ' + [...mid, `${n3(qty * f)} ${mu}`].join(' = ');
}
/* đơn vị mua từ quy cách: thêm bậc chưa có (hệ số cộng dồn), đơn vị mua mặc định = bậc lớn nhất; không ghi đè đơn vị đã có */
export function qcUnits(p: Product) {
  const l = qcOf(p); let f = 1; const add: string[] = [];
  for (const x of l) { f *= x.q; if (!p.units.some((u) => u.n.toLowerCase() === x.n.toLowerCase())) { p.units.push({ n: x.n, f, mul: true }); add.push(x.n); } }
  if (l.length) p.buyUnit = p.units.find((u) => u.n.toLowerCase() === l.at(-1)!.n.toLowerCase())!.n;
  return add;
}
