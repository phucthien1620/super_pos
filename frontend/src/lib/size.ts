/* Kích thước (DUYỆT WIREFRAME Kích thước, kich-thuoc.html): dãy số, hiện trên ô, không in. Tuỳ chọn: hàng chưa có vẫn bán / tìm như cũ.
   Gõ 30x62x17 · 30*62*17 · 30 × 62 × 17 · 38,5x68x18x24 (dấu phẩy thập phân). Máy chủ kiểm lại cùng luật (catalog/size.py). */
import type { Product } from './types';

export type Sz = number[];
/* khuôn theo nhóm: tên từng số, số bắt buộc, đơn vị (VD Bạc đạn d, D, B, B2 · 3 · mm) */
export interface Khuon { k: string[]; need: number; u: string }
export const SZ_MAX = 6;

/* gõ → {v} | {err}; trống = null (chưa có kích thước) */
export function parseSz(s: string): { v: Sz | null; err?: undefined } | { v?: undefined; err: string } {
  const t = String(s ?? '').trim().replace(/,/g, '.');
  if (!t) return { v: null };
  const p = t.split(/\s*[x×*]\s*/i);
  if (p.some((x) => x === '')) return { err: 'Hai dấu x liền nhau hoặc thiếu số' };
  if (p.some((x) => !/^\d+(\.\d{1,3})?$/.test(x))) return { err: 'Chỉ gõ số (tối đa 3 số lẻ), cách nhau bằng x · VD 30x62x17' };
  const v = p.map(Number);
  if (v.some((n) => !(n > 0) || n > 99999)) return { err: 'Mỗi số phải lớn hơn 0 và không quá 99.999' };
  if (v.length > SZ_MAX) return { err: `Tối đa ${SZ_MAX} số` };
  return { v };
}
export const fmtSz = (v?: Sz | null) => (v?.length ? v.map((n) => String(n).replace('.', ',')).join(' × ') : '');

/* mẫu tìm: mỗi vị trí = * / trống (bất kỳ) · số (=) · >=30 <70 > < <= = · 60-65 (khoảng); phải có chữ x (gõ "6206" vẫn tìm chữ như cũ) */
export type Cond = { op: '=' | '>' | '<' | '>=' | '<='; n: number } | { op: '..'; n: number; m: number } | null;
export function parseQ(t: string): Cond[] | null {
  if (!/[x×]/i.test(t) || !/^[\d.,<>=*\-x×]+$/i.test(t) || !/[\d*]/.test(t)) return null;
  const out: Cond[] = [];
  for (const s of t.replace(/,/g, '.').split(/[x×]/i)) {
    let m: RegExpExecArray | null;
    if (s === '' || s === '*') out.push(null);
    else if ((m = /^(>=|<=|>|<|=)?(\d+(?:\.\d+)?)$/.exec(s))) out.push({ op: (m[1] || '=') as '=', n: +m[2] });
    else if ((m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(s))) out.push({ op: '..', n: Math.min(+m[1], +m[2]), m: Math.max(+m[1], +m[2]) });
    else return null;
  }
  return out.some(Boolean) ? out : null;
}
const cmp = (x: number, c: NonNullable<Cond>) => (c.op === '=' ? x === c.n : c.op === '>' ? x > c.n : c.op === '<' ? x < c.n : c.op === '>=' ? x >= c.n : c.op === '<=' ? x <= c.n : x >= c.n && x <= (c as { m: number }).m);
/* thiếu số ở vị trí có điều kiện = không khớp */
export const szOk = (v: Sz | null | undefined, q: Cond[]) => !!v?.length && q.every((c, i) => !c || (v[i] != null && cmp(v[i], c)));
/* sắp xếp theo số thứ nhất rồi thứ hai…; chưa có kích thước luôn xuống cuối (dir không đảo phần này) */
export function szSort(a: Sz | null | undefined, b: Sz | null | undefined, dir: 1 | -1 = 1) {
  if (!a?.length || !b?.length) return (a?.length ? 0 : 1) - (b?.length ? 0 : 1);
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] ?? -1) - (b[i] ?? -1); if (d) return d * dir; }
  return 0;
}
/* thiếu / thừa số so với khuôn → "thiếu B" / "thừa số" (vẫn lưu được) */
export function miss(v: Sz | null | undefined, k: Khuon | null) {
  if (!k?.k.length || !v?.length) return '';
  if (v.length < k.need) return 'thiếu ' + k.k.slice(v.length, k.need).join(', ');
  return v.length > k.k.length ? 'thừa số' : '';
}
/* cần xem lại: số lượng số khác khuôn (máy tự tính, không lưu cờ) */
export const review = (v: Sz | null | undefined, k: Khuon | null) => !!miss(v, k);
export const qTxt = (q: Cond[], names: string[] = []) => q.map((c, i) => (c ? `${names[i] || 'số ' + (i + 1)} ${c.op === '..' ? `từ ${c.n} đến ${c.m}` : c.op.replace('>=', '≥').replace('<=', '≤') + ' ' + c.n}` : null))
  .filter(Boolean).join(', ').replace(/\./g, ',');

/* kích thước của hàng / loại (loại để trống = theo hàng) */
export const szOf = (p: Product, k?: string | null): Sz | null => (k ? p.variants?.ov?.[k]?.sz ?? p.sz ?? null : p.sz ?? null);

/* ô tìm: tách mẫu kích thước khỏi chữ ("bac dan 30x62" → chữ "bac dan" + mẫu 30x62) */
export function splitQ(q: string) {
  const sz: { t: string; q: Cond[] }[] = [], tx: string[] = [];
  for (const t0 of q.trim().split(/\s+/).filter(Boolean)) {
    const t = STAR.test(t0) ? t0.replace(/\*/g, 'x') : t0; /* TK-1: 10*30*6 = 10x30x6 (chỉ toàn số; "*" trong mẫu có x vẫn là "bất kỳ") */
    const c = parseQ(t); if (c) sz.push({ t, q: c }); else tx.push(t0);
  }
  return { sz, text: tx.join(' ') };
}
export const STAR = /^\d+(?:[.,]\d+)?(?:\*\d+(?:[.,]\d+)?)+$/;
/* TK-1: mọi cụm kích thước trong chữ ("Phớt TC 10x30x6", "10 x 30 x 6", "10*30*6") */
export const szIn = (s: string): Sz[] => [...(s || '').matchAll(new RegExp(RX.source, 'gi'))].map((m) => parseSz(m[0]).v).filter((v): v is Sz => !!v?.length);
/* một hàng / loại có khớp các mẫu kích thước không; chưa khai kích thước thì đọc cụm kích thước trong tên / thông số (TK-1: đủ toán tử như hàng đã khai) */
export const szHit = (v: Sz | null, sz: { t: string; q: Cond[] }[], hay: () => string) => {
  if (v?.length) return sz.every((s) => szOk(v, s.q));
  const h = hay(), all = szIn(h);
  return sz.every((s) => all.some((x) => szOk(x, s.q)) || h.toLowerCase().replace(/\s+/g, '').includes(s.t.toLowerCase()));
};

/* công cụ tách: cụm 30x62x17 đầu tiên trong chữ */
export const RX = /(\d+(?:[.,]\d+)?)(?:\s*[x×*]\s*\d+(?:[.,]\d+)?){1,5}/i;
export function grab(s: string): { hit: string; v: Sz } | null {
  const m = RX.exec(s || ''); if (!m) return null;
  const r = parseSz(m[0]); return r.v ? { hit: m[0], v: r.v } : null;
}
