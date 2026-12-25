/* Hồ sơ v4 · T-1: hiển thị và tìm giá trị loại theo thuộc tính dùng chung.
   Hiển thị = tiền tố + giá trị + (khoảng) + hậu tố: Ø21 · 1.6mm · 5 Tấn. Giá trị lưu vẫn ngắn (21, 5) để tính / sắp xếp.
   Hậu tố, tên gọi khác lấy theo thuộc tính dùng chung (đổi một chỗ, mọi hàng theo); thuộc tính chưa có trong danh sách chung dùng của chính nó */
import { attrDefs } from '../data/mock';
import { norm } from './search';
import type { Attr, AttrDef } from './types';

type A = Pick<Attr, 'key' | 'pre' | 'suf' | 'sp'> & { syn?: string[] };
const dOf = (a?: A): AttrDef | undefined => (a?.key ? attrDefs.find((d) => d.key === a.key) : undefined);
export const sufOf = (a?: A) => { const d = dOf(a); return { suf: d?.suf ?? a?.suf ?? '', sp: d?.sp ?? a?.sp ?? false }; };
export const synOf = (a?: A) => (dOf(a)?.syn ?? a?.syn ?? []).map(norm).filter(Boolean);
/* TT-1 (DUYỆT WIREFRAME tt-1.html, "đồng ý"): tên hiển thị đặt riêng của giá trị (Thuộc tính dùng chung) thay cho tiền tố + giá trị + hậu tố ở mọi chỗ;
   labDef = tên mặc định (chữ mờ gợi ý ở ô Tên hiển thị) */
export const labDef = (a: A | undefined, v: string | null) => { const s = sufOf(a); return (a?.pre ?? '') + (v ?? '') + (s.suf ? (s.sp ? ' ' : '') + s.suf : ''); };
export const nameOf = (a: A | undefined, v: string | null) => (v != null ? dOf(a)?.names?.[v] ?? '' : '');
export const lab = (a: A | undefined, v: string | null) => nameOf(a, v) || labDef(a, v);
const ns = (x: string) => norm(x).replace(/\s+/g, '');
/* mọi cách gõ một giá trị (đã norm, không khoảng): 21 · ø21 · phi21 · d21 · 5tan · 5t */
export const forms = (a: A | undefined, v: string) => {
  const n = norm(v).replace(/\s+/g, ''), pre = norm(a?.pre ?? ''), suf = norm(sufOf(a).suf), syn = synOf(a), o = [n];
  if (pre) o.push(pre + n); if (suf) o.push(n + suf);
  for (const x of syn) { if (pre || !suf) o.push(x + n); if (suf || !pre) o.push(n + x); }
  const nm = ns(nameOf(a, v)); if (nm) o.push(nm); /* TT-1: tên hiển thị */
  for (const al of alForms(a, v)) if (al !== n) o.push(al); /* tên gọi khác của giá trị (số 43 = "12"; TT-1 nhiều tên) — gõ "ủng 12" ra số 43 */
  return o;
};
export const aliasOf = (a: A | undefined, v: string) => dOf(a)?.alias?.[v] ?? '';
/* TT-1: tên khác nhiều tên cách dấu phẩy / chấm phẩy */
export const alsOf = (a: A | undefined, v: string) => aliasOf(a, v).split(/\s*[,;]\s*/).filter(Boolean);
const alForms = (a: A | undefined, v: string) => { const pre = norm(a?.pre ?? ''); return alsOf(a, v).flatMap((x) => { const t = ns(x); return pre ? [t, pre + t] : [t]; }); };
/* TT-1: từ gõ khớp đúng một tên khác (không khớp tên chính / giá trị / mã) → tên khác đó, để ghi "tên khác = tên chính" */
export const alHit = (a: A | undefined, v: string, toks: string[]) => {
  if (!toks.length || !alsOf(a, v).length) return '';
  const main = new Set(forms(a, v).filter((x) => !alForms(a, v).includes(x)));
  const t = toks.find((x) => !main.has(x) && alForms(a, v).includes(x));
  return t ? alsOf(a, v).find((x) => { const y = ns(x), pre = norm(a?.pre ?? ''); return y === t || pre + y === t; }) ?? '' : '';
};
/* ký hiệu (tiền tố / hậu tố / tên gọi khác) của mọi thuộc tính: gõ tách rời "phi 21", "5 tấn" thì ghép lại với số bên cạnh */
const syms = () => new Set(attrDefs.flatMap((d) => [d.pre ?? '', d.suf ?? '', ...(d.syn ?? [])]).map((x) => norm(x).replace(/\s+/g, '')).filter(Boolean));
export function specToks(q: string) {
  const t = norm(q).split(/\s+/).map((x) => x.replace(',', '.')).filter(Boolean), S = syms(), out: string[] = [];
  for (let i = 0; i < t.length; i++) {
    if (S.has(t[i]) && /^\d/.test(t[i + 1] ?? '')) { out.push(t[i] + t[i + 1]); i++; }
    else if (S.has(t[i]) && out.length && /^[\d.]+$/.test(out[out.length - 1])) out[out.length - 1] += t[i];
    else out.push(t[i]);
  }
  return out;
}
/* TT-1: mọi tên gõ ra giá trị (giá trị · tên hiển thị · tên khác) và tên trùng trong cùng thuộc tính — bản máy quầy của name_clash (backend/catalog/codes.py) */
const low = (x: string) => x.replace(/\s+/g, '').toLowerCase();
export const valNames = (d: AttrDef, v: string) => [v, d.names?.[v] || labDef(d, v), ...(d.alias?.[v] ?? '').split(/\s*[,;]\s*/).filter(Boolean)]; /* đọc thẳng d (bản nháp chưa lưu cũng đúng) */
export function nameClash(d: AttrDef) {
  const m = new Map<string, string[]>();
  for (const v of d.values) for (const n of new Set(valNames(d, v).map(low))) m.set(n, [...(m.get(n) ?? []), v]);
  return [...m].filter(([, vs]) => vs.length > 1).map(([n, vs]) => ({ n, vs }));
}
