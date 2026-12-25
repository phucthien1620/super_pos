/* LV-2 mẫu chung "Món ngoài danh mục" ("DUYỆT WIREFRAME LV-2" bản 3 + "đồng ý" 2026-11-19, wireframes/lv-2.html).
   Một danh sách cho Hàng gõ tay (go) · Linh kiện mua ngoài (lk) · Hàng tự do (td): máy chủ sales/free (bán tự thêm; Chủ / Người nhà thêm / sửa / xoá).
   Mạng chập chờn: dùng bản lưu tạm trên máy (lần tải gần nhất). Bản dữ liệu giả: danh sách trong bộ nhớ. */
import { MOCK, api } from './api';

export type FreeW = 'go' | 'lk' | 'td';
export const FW: Record<FreeW, string> = { go: 'Gõ tay', lk: 'Linh kiện', td: 'Hàng tự do' };
export interface FreeRow { id: number; name: string; unit: string; price: number; cost?: number | null; n: number; at: string | null; w: FreeW[]; tmp: string }
export interface FreeRes { rows: FreeRow[]; total: number; wn: number; off?: boolean }
export interface FreeHist { rows: { no: string; at: string; q: number; unit: string; price: number }[]; last: { price: number; unit: string; at: string | null } | null }

/* khoá so trùng: bỏ dấu, đ → d, chữ thường, gộp khoảng trắng — giống backend sales/free.py fkey */
export const fkey = (s: string) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().split(/\s+/).filter(Boolean).join(' ');

const CK = 'spos.free';
const cache = (): FreeRow[] => { try { const v = JSON.parse(localStorage.getItem(CK) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
let mem: FreeRow[] = []; /* bản giả */
const local = (src: FreeRow[], q: string, w: FreeW | ''): FreeRes => {
  const k = fkey(q), m = src.filter((r) => !k || fkey(r.name).includes(k)).sort((a, b) => b.n - a.n), h = m.filter((r) => !w || r.w.includes(w));
  return { rows: k ? h : h.slice(0, 50), total: src.length, wn: m.length };
};

export async function freeList(q: string, w: FreeW | ''): Promise<FreeRes> {
  if (MOCK) return local(mem, q, w);
  try {
    const r = await api.get<FreeRes>(`sales/free?q=${encodeURIComponent(q)}&w=${w}`);
    if (!q && !w) try { localStorage.setItem(CK, JSON.stringify(r.rows)); } catch { /* đầy / bị chặn: bỏ qua */ }
    return r;
  } catch { return { ...local(cache(), q, w), off: true }; }
}

type Body = Partial<Omit<FreeRow, 'id' | 'cost'>> & { cost?: number | null };
const mk = (b: Body, id = Date.now()): FreeRow => ({ id, name: (b.name ?? '').trim(), unit: b.unit || 'cái', price: b.price ?? 0, cost: b.cost ?? null, n: b.n ?? 0, at: b.at ?? null, w: b.w?.length ? b.w : ['go'], tmp: b.tmp ?? '' });
const dupErr = (r: FreeRow) => Object.assign(new Error(`"${r.name}" đã có trong danh sách`), { details: { id: r.id } });
export const freeAdd = async (b: Body): Promise<FreeRow> => {
  if (!MOCK) return api.post<FreeRow>('sales/free', b);
  const d = mem.find((x) => fkey(x.name) === fkey(b.name ?? '')); if (d) throw dupErr(d);
  const r = mk(b); mem = [...mem, r]; return r;
};
export const freeEdit = async (id: number, b: Body): Promise<FreeRow> => {
  if (!MOCK) return api.put<FreeRow>(`sales/free/${id}`, b);
  const d = mem.find((x) => x.id !== id && fkey(x.name) === fkey(b.name ?? '')); if (d) throw dupErr(d);
  const o = mem.find((x) => x.id === id)!, r = { ...o, ...mk({ ...o, ...b }, id) }; mem = mem.map((x) => (x.id === id ? r : x)); return r;
};
export const freeDel = async (id: number): Promise<FreeRow> => {
  if (!MOCK) return api.del<FreeRow>(`sales/free/${id}`);
  const o = mem.find((x) => x.id === id)!; mem = mem.filter((x) => x.id !== id); return o;
};
export const freeHist = (cid: string, name: string): Promise<FreeHist> =>
  MOCK ? Promise.resolve({ rows: [], last: null }) : api.get<FreeHist>(`sales/free/hist?cid=${encodeURIComponent(cid)}&name=${encodeURIComponent(name)}`);
/* bản giả: bán xong tự thêm (máy chủ thật tự làm khi lưu HĐ) */
export const freeUseMock = (name: string, unit: string, price: number, cost: number | null, w: FreeW) => {
  if (!MOCK || !fkey(name)) return;
  const o = mem.find((x) => fkey(x.name) === fkey(name));
  if (o) Object.assign(o, { n: o.n + 1, unit, price, at: new Date().toISOString(), ...(cost != null ? { cost } : {}), w: o.w.includes(w) ? o.w : [...o.w, w] });
  else mem = [...mem, mk({ name: name.trim(), unit, price, cost, n: 1, at: new Date().toISOString(), w: [w] })];
};
