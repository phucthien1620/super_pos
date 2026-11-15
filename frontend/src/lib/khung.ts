/* Hồ sơ v4 · T-3 Khung & giá theo dải (DUYỆT WIREFRAME Hàng hoá · Hồ sơ v4, hang-hoa-ho-so-v4.html rKhung): thuộc tính kiểu Số (phải là thuộc tính cuối)
   có khung { rnd, rows } — mỗi dòng một dải số của một nhánh (b = giá trị các thuộc tính trước nối "|", '' khi chỉ có thuộc tính Số).
   Giá sợi = cả dải một giá · Theo số = số × đơn giá rồi làm tròn lên rnd. Mỗi số trong dải là một loại thật; giá ● riêng (ov.po) không bị đè.
   Máy chủ tính lại y như vậy khi lưu (backend/catalog/khung.py). */
import type { KRow, Product } from './types';
import { norm } from './search';
import { cmOf, money } from './items';
import { vparts } from './variant';

export const KMAX = 1000; /* tối đa số mỗi dải */
export const soIdx = (E: Product) => { const A = E.variants?.attrs ?? [], i = A.findIndex((a) => a.kind === 'so'); return i === A.length - 1 ? i : -1; };
export const khOf = (E: Product) => { const i = soIdx(E); return i < 0 ? null : (E.variants!.attrs[i].kh ??= { rnd: 500, rows: [] }); };
export const kKey = (b: string, n: number) => [...(b ? b.split('|') : []), String(n)].join('-');
export const kSplitKey = (E: Product, k: string) => { const i = soIdx(E), p = vparts(k); return { b: p.slice(0, i).join('|'), n: +p[i] }; };
export const kRowOf = (rows: KRow[], b: string, n: number) => rows.find((r) => r.b === b && n >= r.f && n <= r.t);
export function kPrice(rows: KRow[], rnd: number, b: string, n: number): number | null {
  const r = kRowOf(rows, b, n); if (!r || !r.amt) return null;
  return r.how === 'soi' ? r.amt : Math.ceil((n * r.amt) / rnd) * rnd;
}
/* O-2 (DUYỆT WIREFRAME Hàng hoá · O-1…O-5, 2026-10-26): vốn theo dải · loại lệch khung (giá khác khung khi không phải giá ● riêng, hoặc vốn chưa theo khung) */
export function kCost(rows: KRow[], rnd: number, b: string, n: number): number | null {
  const r = kRowOf(rows, b, n); if (!r || !r.cv) return null;
  return r.how === 'soi' ? r.cv : Math.ceil((n * r.cv) / rnd) * rnd;
}
const cdK = (E: Product, k: string) => (E.variants!.ov?.[k]?.cm ?? cmOf(E)) === 'cd';
export function kOff(E: Product, k: string) {
  const kh = khOf(E), V = E.variants!; if (!kh) return false;
  const { b, n } = kSplitKey(E, k), p = kPrice(kh.rows, kh.rnd, b, n), c = kCost(kh.rows, kh.rnd, b, n);
  return (p != null && !V.ov?.[k]?.po && V.price[k] !== p) || (c != null && (cdK(E, k) ? V.cost?.[k] !== c : V.cost?.[k] == null));
}
/* loại của dải chưa theo khung (gồm số trong dải chưa có loại) · tất cả loại lệch khung */
export function kRowOff(E: Product, r: KRow) {
  const V = E.variants!; let n = 0;
  for (let x = r.f; x <= r.t && x - r.f < KMAX; x++) { const k = kKey(r.b, x); if (V.stock[k] === undefined || kOff(E, k)) n++; }
  return n;
}
export const kOffAll = (E: Product) => { const kh = khOf(E); return kh ? kh.rows.reduce((s, r) => s + (r.f > 0 && r.t >= r.f ? kRowOff(E, r) : 0), 0) : 0; };
export const kHow = (r: KRow | undefined, n: number) => (!r ? '' : r.how === 'soi' ? `giá sợi dải ${r.f}–${r.t}` : `${n} × ${r.amt.toLocaleString('vi-VN')} → làm tròn`);
export const bLab = (b: string) => b.replace(/\|/g, ' ');
/* lỗi dải: từ > đến, chưa gõ, chồng nhau, bỏ trống số giữa hai dải cùng nhánh */
export function kErr(rows: KRow[]): string[] {
  const out: string[] = [], by: Record<string, [KRow, number][]> = {};
  rows.forEach((r, i) => {
    if (!(r.f > 0) || !(r.t > 0) || !r.amt) out.push(`Dòng ${i + 1}: chưa gõ đủ dải số / số tiền`);
    else if (r.f > r.t) out.push(`Dòng ${i + 1}: từ số lớn hơn đến số`);
    else if (r.t - r.f + 1 > KMAX) out.push(`Dòng ${i + 1}: một dải tối đa ${KMAX} số`);
    (by[r.b] ??= []).push([r, i]);
  });
  for (const l of Object.values(by)) {
    l.sort((x, y) => x[0].f - y[0].f);
    for (let j = 1; j < l.length; j++) {
      const [a, ia] = l[j - 1], [c, ic] = l[j];
      if (!(a.t > 0) || !(c.f > 0)) continue;
      if (c.f <= a.t) out.push(`${bLab(c.b) || 'Dải'}: dòng ${ia + 1} và ${ic + 1} chồng nhau (${c.f}–${Math.min(a.t, c.t)})`);
      else if (c.f > a.t + 1) out.push(`${bLab(c.b) || 'Dải'}: bỏ trống số ${a.t + 1}–${c.f - 1} giữa dòng ${ia + 1} và ${ic + 1}`);
    }
  }
  return out;
}
export const kNums = (rows: KRow[], b: string) => [...new Set(rows.filter((r) => r.b === b && r.f > 0 && r.t >= r.f).flatMap((r) => Array.from({ length: Math.min(r.t - r.f + 1, KMAX) }, (_, i) => r.f + i)))].sort((a, b) => a - b);
/* xem trước / áp: loại mới · đổi giá · giữ nguyên · giá riêng (không đè trừ khi ownToo) */
export function kPlan(E: Product) {
  const kh = khOf(E), V = E.variants!, nw: string[] = [], ch: string[] = [], own: string[] = [], cv: string[] = [];
  let same = 0;
  if (!kh) return { nw, ch, own, same, cv };
  for (const b of [...new Set(kh.rows.map((r) => r.b))]) for (const n of kNums(kh.rows, b)) {
    const k = kKey(b, n), p = kPrice(kh.rows, kh.rnd, b, n), c = kCost(kh.rows, kh.rnd, b, n); if (p == null) continue;
    if (V.stock[k] === undefined) nw.push(k); else if (V.ov?.[k]?.po) own.push(k); else if (V.price[k] !== p) ch.push(k); else same++;
    if (c != null && (V.stock[k] === undefined || (cdK(E, k) ? V.cost?.[k] !== c : V.cost?.[k] == null))) cv.push(k); /* vốn cố định: ghi đè · bình quân: chỉ loại chưa có vốn */
  }
  return { nw, ch, own, same, cv };
}
export function kApply(E: Product, ownToo: boolean) {
  const kh = khOf(E)!, V = E.variants!, P = kPlan(E);
  for (const k of [...P.nw, ...P.ch, ...(ownToo ? P.own : [])]) {
    const { b, n } = kSplitKey(E, k);
    V.stock[k] ??= 0; V.price[k] = kPrice(kh.rows, kh.rnd, b, n)!;
    if (ownToo && V.ov?.[k]?.po) delete V.ov[k].po;
  }
  for (const k of P.cv) { const { b, n } = kSplitKey(E, k); (V.cost ??= {})[k] = kCost(kh.rows, kh.rnd, b, n)!; }
  delete kh.pend; /* đã áp: máy chủ tính lại theo khung khi lưu */
  return P;
}
/* xếp nhánh ("đồng ý KX-1…KX-4"): theo thứ tự giá trị từng thuộc tính nhánh ở Khai loại (lạ → cuối) rồi Từ số; giữ thứ tự cũ khi ngang nhau.
   Xếp tại chỗ, trả vị trí mới của từng dòng cũ (null khi không đổi). Máy chủ xếp y vậy khi lưu (backend/catalog/khung.py clean). */
export function kSort(E: Product): number[] | null {
  const i = soIdx(E), kh = i < 0 ? null : E.variants!.attrs[i].kh; /* không dùng khOf: mở hồ sơ không được tạo khung rỗng */
  if (!kh || kh.rows.length < 2) return null;
  const A = E.variants!.attrs, at = (r: KRow) => (r.b ? r.b.split('|') : []).slice(0, i).map((v, j) => { const x = A[j].values.indexOf(v); return x < 0 ? 1e9 : x; });
  const old = [...kh.rows], s = old.map((r, n) => ({ r, n, k: at(r) })).sort((x, y) => { for (let j = 0; j < i; j++) if (x.k[j] !== y.k[j]) return (x.k[j] ?? 1e9) - (y.k[j] ?? 1e9); return x.r.f - y.r.f || x.n - y.n; });
  if (s.every((x, n) => x.n === n)) return null;
  kh.rows.splice(0, kh.rows.length, ...s.map((x) => x.r));
  return old.map((r) => kh.rows.indexOf(r));
}
/* "Chia mỗi 10": 31–58 → 31–39 · 40–49 · 50–58 (giá sợi, gõ tiền từng dòng) */
export function kSplit(r: KRow): KRow[] {
  const out: KRow[] = [];
  for (let a = r.f; a <= r.t; a = (Math.floor(a / 10) + 1) * 10) out.push({ b: r.b, f: a, t: Math.min(r.t, (Math.floor(a / 10) + 1) * 10 - 1), how: 'soi', amt: r.how === 'soi' ? r.amt : 0 });
  return out;
}
export const kPct = (amt: number, p: number) => Math.round((amt * (1 + p / 100)) / 100) * 100;
/* dán bảng giá NCC: mỗi dòng "<nhánh…> từ-đến số tiền[/số]" — VD "Răng B 20-29 40000" (giá sợi) · "Trơn A 31-120 900/số" (theo số) */
export function kParse(E: Product, text: string, brs: string[]): { ok: KRow[]; bad: string[] } {
  const ok: KRow[] = [], bad: string[] = [], nb = soIdx(E), A = E.variants!.attrs;
  text.split('\n').forEach((l, i) => {
    const s = l.trim(); if (!s) return;
    const m = /^(.*?)\s*(\d+)\s*[-–]\s*(\d+)\s+([\d.,]+)\s*(?:đ|d)?\s*(\/\s*số)?$/i.exec(s);
    const ps = m ? m[1].trim().split(/\s+/).filter(Boolean) : [];
    const b = m && ps.length === nb ? ps.map((t, j) => A[j].values.find((v) => norm(v) === norm(t)) ?? brs.map((x) => x.split('|')[j]).find((v) => norm(v) === norm(t)) ?? '').join('|') : null;
    if (!m || b == null || (nb && !brs.includes(b))) { bad.push(`Dòng ${i + 1}: "${s}" chưa hiểu (cần: ${A.slice(0, nb).map((a) => a.label).join(' ')} từ-đến số tiền[/số])`); return; }
    ok.push({ b, f: +m[2], t: +m[3], how: m[5] ? 'so' : 'soi', amt: money(m[4]) });
  });
  return { ok, bad };
}
