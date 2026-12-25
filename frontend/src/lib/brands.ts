/* GTH-1 (DUYỆT WIREFRAME gth-1.html, "đồng ý" 2026-11-24): gợi ý thương hiệu trùng · gộp nhiều cùng lúc · máy chủ đổi một lượt (catalog/brands.py).
   Bản dữ liệu giả: đổi thẳng trên máy. Thương hiệu = chữ trên hàng (không có bảng riêng). */
import { brNo, products } from '../data/mock';
import { api, MOCK } from './api';
import { normRaw } from './search';
import { brandSet, srvPost } from './sync';

/* khoá so trùng: bỏ dấu, hoa thường, khoảng trắng, gạch, chấm… ("Bình Minh" = "BINH-MINH" = "binh minh") */
export const brKey = (s: string) => normRaw(s).replace(/[^a-z0-9]/g, '');
export const grpSig = (ns: string[]) => [...ns].sort().join('|');

/* nhóm có thể trùng: ≥ 2 tên cùng khoá, chưa bấm "Không trùng"; tên nhiều hàng nhất đứng đầu (chọn sẵn giữ lại) */
export function dupGroups(cnt: Map<string, number>, no: readonly string[] = brNo): string[][] {
  const by = new Map<string, string[]>();
  for (const b of cnt.keys()) { const k = brKey(b); if (k) by.set(k, [...(by.get(k) ?? []), b]); }
  return [...by.values()].filter((g) => g.length > 1 && !no.includes(grpSig(g)))
    .map((g) => g.sort((a, b) => (cnt.get(b) ?? 0) - (cnt.get(a) ?? 0) || a.localeCompare(b, 'vi')));
}

export interface BrDone { n: number; to: string; undo: [string, string][] }
/* đổi tên / gộp (to có sẵn) / xoá (to = '') một lượt */
export async function brMerge(from: string[], to: string): Promise<BrDone> {
  if (MOCK) {
    const undo = products.filter((p) => from.includes(p.brand) && p.brand !== to).map((p) => [p.id, p.brand] as [string, string]);
    brandSet(undo.map(([id]) => [id, to]));
    return { n: undo.length, to, undo };
  }
  const r = await srvPost<BrDone>('catalog/brands/merge', { from, to });
  brandSet(r.undo.map(([id]) => [id, r.to]));
  return r;
}
export async function brUndo(d: BrDone) {
  if (!MOCK) await srvPost('catalog/brands/undo', { to: d.to, items: d.undo });
  const now = new Map(products.map((p) => [p.id, p.brand]));
  brandSet(d.undo.filter(([id]) => now.get(id) === d.to)); /* hàng đã sửa tay sau khi gộp: giữ */
}
export async function brIgnore(g: string[]) {
  const nx = [...brNo, grpSig(g)];
  if (!MOCK) await api.put('catalog/settings/brNo', nx);
  brNo.splice(0, brNo.length, ...nx);
}
