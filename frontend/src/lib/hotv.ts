/* LCH-1 (DUYỆT WIREFRAME lch-1.html, "đồng ý" 2026-11-24): loại hay bán từng hàng (máy chủ sales/hotv: số lần bán 90 ngày) → chip trên ô hàng POS.
   Tải lúc mở POS + mỗi 30 phút. Chưa đủ chip (hàng mới, chưa bán) → bù loại còn tồn theo thứ tự tự nhiên (R2 a). */
import { api, MOCK } from './api';
import type { Product } from './types';
import { natural } from './variant';

export const hot: Record<string, string[]> = {};
let at = 0;
export async function hotLoad() {
  if (MOCK || Date.now() - at < 30 * 60e3) return false;
  at = Date.now();
  try { const r = await api.get<Record<string, string[]>>('sales/hotv'); for (const k of Object.keys(hot)) delete hot[k]; Object.assign(hot, r); return true; } catch { at = 0; return false; }
}
/* n chip: loại hay bán (còn khai) trước, rồi loại còn tồn */
export function chipKs(p: Product, n: number, h: Record<string, string[]> = hot): string[] {
  const st = p.variants?.stock ?? {}, on = (k: string) => !p.variants?.ov?.[k]?.st /* HHG-1: loại ngừng / chưa bán không có chip */, out = (h[p.id] ?? []).filter((k) => k in st && on(k)).slice(0, n);
  if (out.length < n) for (const k of natural(Object.keys(st).filter((x) => (st[x] ?? 0) > 0 && on(x) && !out.includes(x)))) { out.push(k); if (out.length >= n) break; }
  return out; /* thứ tự hay bán (chọn chip); ô POS hiện theo thứ tự loại (vsort) */
}
