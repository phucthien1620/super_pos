/* POS đợt 3 · Đ3-2 bán theo dải (DUYỆT WIREFRAME POS đợt 24/10, pos.html bandHits…; "đồng ý Đ3-1…Đ3-5", 2026-10-25).
   Hàng có thuộc tính kiểu Số (Khung & giá): gõ "b52", "2*b52", "rang b52", "52b" ở ô tìm = chữ của một thuộc tính khác + đúng số.
   Chữ gợi ý phía trước (t / r, tron / rang) lọc thêm. Trùng nhiều loại → chọn nhanh bằng chữ đầu; loại hết → số gần còn hàng. */
import type { Product } from './types';
import { norm } from './search';
import { fmt } from './pricing';
import { vn, vparts } from './variant';
import { kHow, kRowOf, kSplitKey, soIdx } from './khung';

export type Hit = { p: Product; k: string; pre?: boolean }; /* pre: chỉ khớp đầu số (O-1) */
export function bandHits(code: string, list: Product[]): Hit[] {
  const w = norm(code).trim().replace(/\s+/g, ' '), m = /^(?:([a-z]+) ?)??(?:([a-z])\s*-?\s*(\d+)|(\d+)\s*([a-z]))$/.exec(w);
  if (!m) return [];
  const hint = m[1] ?? '', letter = m[2] ?? m[5], num = String(+(m[3] ?? m[4])), out: Hit[] = [];
  for (const p of list) {
    const si = p.variants && p.st !== 'luu' ? soIdx(p) : -1; if (si < 0) continue;
    for (const k of Object.keys(p.variants!.stock)) {
      const ps = vparts(k), o = ps.filter((_, i) => i !== si).map(norm);
      if (ps[si] === num && o.includes(letter) && (!hint || o.some((v) => v.startsWith(hint)))) out.push({ p, k });
    }
  }
  /* O-1: chưa có số đúng → các số bắt đầu bằng số đang gõ ("b 5" → B50…B59), số nhỏ trước, tối đa 40 */
  if (!out.length) for (const p of list) {
    const si = p.variants && p.st !== 'luu' ? soIdx(p) : -1; if (si < 0) continue;
    for (const k of Object.keys(p.variants!.stock)) {
      const ps = vparts(k), o = ps.filter((_, i) => i !== si).map(norm);
      if (ps[si] !== num && ps[si].startsWith(num) && o.includes(letter) && (!hint || o.some((v) => v.startsWith(hint)))) out.push({ p, k, pre: true });
    }
  }
  return out.sort((a, b) => (a.pre ? +vparts(a.k)[soIdx(a.p)] - +vparts(b.k)[soIdx(b.p)] : 0)).slice(0, 40);
}
/* số gần còn hàng: cùng nhánh (các thuộc tính khác giữ nguyên), gần nhất phía dưới + phía trên (tối đa cách 10 số) */
export function bandNear(p: Product, k: string) {
  const si = soIdx(p), ps = vparts(k), n = +ps[si], st = p.variants!.stock, o: string[] = [];
  for (const dir of [-1, 1]) for (let d = 1; d <= 10; d++) { const k2 = [...ps.slice(0, si), String(n + dir * d)].join('-'); if ((st[k2] ?? 0) > 0) { o.push(k2); break; } }
  return o;
}
/* phím chọn nhanh: chữ đầu của giá trị đầu tiên khác nhau giữa các loại trùng (T Trơn · R Răng) */
export function bandKey(hits: Hit[], h: Hit) {
  const si = soIdx(h.p), ps = vparts(h.k);
  for (let i = 0; i < ps.length; i++) if (i !== si && hits.some((x) => vparts(x.k)[i] !== ps[i])) return norm(ps[i])[0].toUpperCase();
  return '';
}
/* ⓘ dòng giỏ: cách tính giá theo Khung & giá (chỉ xem, không in bill); giá ● riêng thì báo là giá riêng */
export function khTxt(p: Product, k: string | null) {
  const si = k ? soIdx(p) : -1; if (si < 0) return '';
  const kh = p.variants!.attrs[si].kh, { b, n } = kSplitKey(p, k!), r = kh && kRowOf(kh.rows, b, n);
  if (!r) return '';
  if (p.variants!.ov?.[k!]?.po) return `${vn(p, k!)}: giá riêng (sửa tay), không theo khung`;
  return `${vn(p, k!)}: ${r.how === 'soi' ? `${kHow(r, n)} = ${fmt(r.amt)}` : `${n} × ${fmt(r.amt)} = ${fmt(n * r.amt)} → làm tròn ${fmt(Math.ceil((n * r.amt) / kh!.rnd) * kh!.rnd)}`} (Khung & giá · chỉ xem, không in bill)`;
}
