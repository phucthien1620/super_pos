/* UT-1 (DUYỆT WIREFRAME ut-1.html): cờ ưu tiên bán (kín) — dấu tam giác nhỏ góc ô, không chữ; lời gợi ý chỉ ở hộp thông tin hàng (Alt+I) */
import { shop } from '../data/mock';
import type { Product } from './types';
import { srvPost, prioSet } from './sync';
import { MOCK } from './api';

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
/* còn hiệu lực (máy chủ đã lọc quá hạn khi tải; máy mở qua đêm thì lọc lại ở đây) */
export const prioLive = (p: Product) => !!p.prio && (!p.prio.until || p.prio.until >= today());
/* có cờ: k = khoá loại (ô loại) · không k = ô hàng (có cờ ở bất kỳ loại nào) */
export const prioOn = (p: Product, k?: string | null) => prioLive(p) && (!k || !p.prio!.vs?.length || p.prio!.vs.includes(k));
/* C3: tìm ra nhiều hàng khớp ngang nhau → hàng có cờ lên trước (Cài đặt tắt được: shop.prioUp === false) */
export const prioUp = () => shop.prioUp !== false;
export const PRIO_TIP = 'Xem ghi chú: Alt+I';
export async function prioSave(ids: string[], on: boolean, x: { vs?: string[]; why?: string; until?: string } = {}) {
  const r = MOCK ? { ids, prio: on ? { ...x, by: 'Chủ', at: today() } : null } : await srvPost<{ ids: string[]; prio: Product['prio'] | null }>('catalog/prio', { ids, on, ...x });
  prioSet(r.ids, r.prio);
  return r;
}
/* YYYY-MM-DD → dd/mm */
export const fmtD = (d: string) => (d.length >= 10 ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : d);
