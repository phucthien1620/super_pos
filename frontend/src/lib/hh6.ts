/* HH-6 (DUYỆT WIREFRAME HH-6 · docs/wireframes/hang-hoa-6.html, "đồng ý HH-6C1…C5"): lịch sử giá, Bỏ qua tem, chuyển / đổi tên / gộp kệ, hàng tạm thành hàng bán.
   Bản thật gọi máy chủ (catalog/hh6.py) rồi nhận lại hàng + danh sách Cần in lại tem; bản dữ liệu giả sửa thẳng trên máy. Kệ = chữ trên hàng (không có bảng kệ). */
import { products, reprint } from '../data/mock';
import { MOCK } from './api';
import { srvGet, srvPost, srvProducts } from './sync';
import type { Product } from './types';

export interface PLog { at: string; key: string; o: number | null; v: number; what: string; by: string; src: string }
const rpSet = (l: string[]) => reprint.splice(0, reprint.length, ...l);
export const rpKeys = (p: Product) => (p.variants ? Object.keys(p.variants.price).map((k) => p.id + '|' + k) : [p.id + '|']);
const rpAdd = (ks: string[]) => { for (const k of ks) if (!reprint.includes(k)) reprint.push(k); };

/* kệ đang có + số hàng (không tính Lưu trữ, hàng tạm), xếp tự nhiên */
export function shelves(): [string, number][] {
  const m = new Map<string, number>();
  for (const p of products) {
    if (p.st === 'luu' || p.st === 'tam') continue;
    const ks = new Set([p.shelf ?? '', ...Object.values(p.variants?.ov ?? {}).map((o) => o.shelf ?? '')].filter(Boolean));
    for (const k of ks) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m].sort((a, b) => a[0].localeCompare(b[0], 'vi', { numeric: true }));
}

export async function prices(p: Product): Promise<PLog[]> {
  if (MOCK) return p.pAt ? [{ at: p.pAt, key: '', o: null, v: p.base, what: '', by: 'Chủ', src: 'Sửa tay' }] : [];
  return srvGet<PLog[]>('catalog/products/' + encodeURIComponent(p.id) + '/prices');
}

export async function temSkip(keys: string[]) {
  if (MOCK) { rpSet(reprint.filter((k) => !keys.includes(k))); return; }
  rpSet((await srvPost<{ reprint: string[] }>('catalog/tem-skip', { keys })).reprint);
}

export async function shelfMove(ids: string[], shelf: string) {
  if (MOCK) {
    for (const p of products.filter((x) => ids.includes(x.id))) {
      p.shelf = shelf;
      for (const o of Object.values(p.variants?.ov ?? {})) delete o.shelf;
      rpAdd(rpKeys(p));
    }
    return;
  }
  const r = await srvPost<{ products: Product[]; reprint: string[] }>('catalog/shelf/move', { ids, shelf });
  srvProducts(r.products); rpSet(r.reprint);
}

/* đổi tên kệ; trùng kệ có sẵn = gộp. Trả số hàng đổi */
export async function shelfRename(old: string, nw: string) {
  if (MOCK) {
    const ps = products.filter((p) => p.shelf === old || Object.values(p.variants?.ov ?? {}).some((o) => o.shelf === old));
    for (const p of ps) { if (p.shelf === old) p.shelf = nw; for (const o of Object.values(p.variants?.ov ?? {})) if (o.shelf === old) o.shelf = nw; rpAdd(rpKeys(p)); }
    return ps.length;
  }
  const r = await srvPost<{ n: number; products: Product[]; reprint: string[] }>('catalog/shelf/rename', { old, new: nw });
  srvProducts(r.products); rpSet(r.reprint);
  return r.n;
}

/* hàng tạm → hàng bán: giữ nguyên hàng (lịch sử, sổ kho), đổi mã SP, máy chủ cấp mã số + mã vạch */
export async function promote(p: Product, d: Pick<Product, 'name' | 'code' | 'cat' | 'base'>) {
  if (MOCK) { Object.assign(p, d, { st: 'ban', pAt: new Date().toISOString() }); return p; }
  const s = await srvPost<Product>('catalog/products/' + encodeURIComponent(p.id) + '/promote', { ...p, ...d, st: 'ban' });
  srvProducts([s]);
  return s;
}

/* HHG-1 W1 ("đồng ý" 2026-12-05): "Đã duyệt giá" — không đổi giá, ghi nhật ký giá; key bỏ trống ở hàng nhiều loại = mọi loại */
export async function priceOk(items: { pid: string; key?: string }[]) {
  if (MOCK) {
    const now = new Date().toISOString();
    for (const x of items) { const p = products.find((y) => y.id === x.pid); if (!p) continue;
      for (const k of p.variants ? (x.key ? [x.key] : Object.keys(p.variants.price)) : ['']) { p.tA ??= {}; const t = p.tA[k] ?? ['', '']; p.tA[k] = [t[0], t[1], now]; }
      if (!p.variants || Object.keys(p.variants.price).every((k) => p.tA?.[k]?.[2])) p.pAt = now; }
    return items.length;
  }
  const r = await srvPost<{ n: number; products: Product[] }>('catalog/price-ok', { items });
  srvProducts(r.products);
  return r.n;
}
