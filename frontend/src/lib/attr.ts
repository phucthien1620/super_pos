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
export const lab = (a: A | undefined, v: string | null) => { const s = sufOf(a); return (a?.pre ?? '') + (v ?? '') + (s.suf ? (s.sp ? ' ' : '') + s.suf : ''); };
/* mọi cách gõ một giá trị (đã norm, không khoảng): 21 · ø21 · phi21 · d21 · 5tan · 5t */
export const forms = (a: A | undefined, v: string) => {
  const n = norm(v).replace(/\s+/g, ''), pre = norm(a?.pre ?? ''), suf = norm(sufOf(a).suf), syn = synOf(a), o = [n];
  if (pre) o.push(pre + n); if (suf) o.push(n + suf);
  for (const x of syn) { if (pre || !suf) o.push(x + n); if (suf || !pre) o.push(n + x); }
  const al = norm(aliasOf(a, v)).replace(/\s+/g, ''); /* tên gọi khác của giá trị (Thuộc tính dùng chung: số 43 = "12") — gõ "ủng 12" ra số 43 */
  if (al && al !== n) { o.push(al); if (pre) o.push(pre + al); }
  return o;
};
export const aliasOf = (a: A | undefined, v: string) => dOf(a)?.alias?.[v] ?? '';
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
