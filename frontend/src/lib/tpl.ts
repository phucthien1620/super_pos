/* GM-1 ("đồng ý GM-1" 2026-11-18): giỏ mẫu lưu máy chủ (core/tpl.py), dùng chung các máy; Xoá tất cả xoá luôn; dòng hàng đã xoá máy chủ tự bỏ.
   Bản dữ liệu giả: vẫn localStorage. Giỏ mẫu cũ còn ở localStorage máy này → lần đầu đọc thì gửi lên máy chủ (bỏ dòng hàng đã xoá) rồi xoá bản ở máy. */
import { products } from '../data/mock';
import { api, MOCK } from './api';
import type { Line } from './types';

export type TL = Pick<Line, 'pid' | 'vid' | 'unit' | 'qty' | 'as' | 'pour'>;
export interface Tpl { id: string; name: string; note: string; scope: 'chung' | 'khach' | 'rieng'; cust?: string; by: string; used: number; lines: TL[] }
export const TK = 'spos.tpl.v1';
const local = (): Tpl[] | null => { try { const x = localStorage.getItem(TK); return x ? JSON.parse(x) : null; } catch { return null; } };
const keepLocal = (t: Tpl[]) => { try { localStorage.setItem(TK, JSON.stringify(t)); } catch { /* riêng tư */ } };
export const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let moved = false;
async function moveLocal() {
  const old = local(); moved = true;
  if (!old) return;
  const have = new Set(products.map((p) => p.id));
  for (const t of old) {
    const lines = t.lines.filter((l) => have.has(l.pid));
    if (lines.length) await api.put(`pos/tpls/${encodeURIComponent(t.id)}`, { ...t, lines }).catch(() => {}); /* mẫu không có quyền (VD mẫu chung do nhân viên lưu): bỏ */
  }
  try { localStorage.removeItem(TK); } catch { /* riêng tư */ }
}

export async function list(tpl0: Tpl[]): Promise<Tpl[]> {
  if (MOCK) return local() ?? structuredClone(tpl0);
  if (!moved) await moveLocal();
  return api.get<Tpl[]>('pos/tpls');
}
/* bản dữ liệu giả: ghi cả danh sách; bản thật: ghi / xoá từng mẫu */
export async function save(t: Tpl, all: Tpl[]) {
  if (MOCK) { keepLocal([...all.filter((x) => x.id !== t.id), t]); return; }
  await api.put(`pos/tpls/${encodeURIComponent(t.id)}`, t);
}
export async function del(id: string, all: Tpl[]) {
  if (MOCK) { keepLocal(all.filter((x) => x.id !== id)); return; }
  await api.del(`pos/tpls/${encodeURIComponent(id)}`);
}
export async function used(id: string, all: Tpl[]) {
  if (MOCK) { keepLocal(all.map((x) => (x.id === id ? { ...x, used: x.used + 1 } : x))); return; }
  await api.post(`pos/tpls/${encodeURIComponent(id)}/used`, {}).catch(() => {}); /* chỉ là số lần dùng */
}
