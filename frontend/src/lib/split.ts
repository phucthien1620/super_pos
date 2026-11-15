/* Hồ sơ v3 · GĐ4 (DUYỆT WIREFRAME Hàng hoá · Hồ sơ v3; H-2…H-5): rã / tách loại ra hàng thường, chuyển hàng thường thành nhiều loại.
   Hồ sơ hàng mới dựng ở đây bằng đúng hàm giá của POS (giữ nguyên giá đang bán); máy chủ kiểm như thêm hàng và tự chuyển tồn / vốn
   bằng phiếu "Rã hàng" / "Chuyển loại", chặn chứng từ đang mở, chỉ Chủ, sao lưu trước. Bản dữ liệu giả: làm ngay trên máy. */
import { products } from '../data/mock';
import { MOCK } from './api';
import { issue } from './bars';
import { GR, vkeys, vnE } from './items';
import { buOf, gpOf, skuOf, suOf, tiersOf, unitFixed, unitsOf } from './pricing';
import { srvProducts, srvPost, srvGet } from './sync';
import type { Product, Tiers, Unit } from './types';
import { vparts } from './variant';

const r100 = (n: number) => Math.round(n / 100) * 100;
const own = (p: Product, f: 'alias' | 'spec' | 'shelf') => (k: string) => p.variants?.ov?.[k]?.[f] ?? (p.ch?.[f] === false ? '' : p[f] ?? '');

/* một loại → hồ sơ hàng thường (giá như POS đang tính cho loại đó) */
export function toPlain(p: Product, k: string): Product {
  const V = p.variants!, o = V.ov?.[k] ?? {}, us = unitsOf(p, k), gs = GR().filter((g) => gpOf(p, k, g) != null);
  const units: Unit[] = us.map((u, i) => {
    if (!i) return { n: u.n, f: 1 };
    const x: Unit = { n: u.n, f: u.f }, le = unitFixed(p, u, 'Lẻ', k);
    if (le) x.fixed = le;
    const gp = Object.fromEntries(gs.map((g) => [g, unitFixed(p, u, g, k)]).filter(([, v]) => v));
    if (Object.keys(gp).length) x.gp = gp;
    if (u.no?.length) x.no = [...u.no];
    return x;
  });
  const names = units.map((u) => u.n), t: Tiers = {};
  for (const [g, by] of Object.entries(tiersOf(p, k))) for (const [u, xs] of Object.entries(by)) if (names.includes(u) && (g === 'Lẻ' || gs.includes(g))) (t[g] ??= {})[u] = xs;
  return {
    ...structuredClone(p), id: '', code: skuOf(p, k), name: p.name + ' ' + vnE(p, k), barcode: '', no: undefined, bars: [], variants: undefined, ch: undefined,
    alias: own(p, 'alias')(k), spec: own(p, 'spec')(k), shelf: own(p, 'shelf')(k),
    base: V.price[k] ?? 0, floor: 0, stock: V.stock[k] ?? 0, units, saleUnit: suOf(p, k), buyUnit: buOf(p, k),
    gp: Object.fromEntries(gs.map((g) => [g, { p: gpOf(p, k, g)! }])), tiers: t,
    min: V.min?.[k] ?? (p.ch?.min === false ? 0 : p.min ?? 0), costMode: o.cm ?? p.costMode, costFix: V.cost?.[k] ?? null, imgs: o.img ? [] : (p.imgs ?? []).filter((x) => !x.v), st: 'ban', cut: null,
  };
}

/* hàng thường → hàng nhiều loại, 1 loại = giá trị `v` của thuộc tính (giá nhóm, giá đơn vị phụ đổi sang %: đúng cách hàng nhiều loại tính) */
export function toMulti(p: Product, a: { key: string; label: string; pre?: string; codes?: Record<string, string> }, v: string): Product {
  const b = p.base || 0, q = structuredClone(p), pc = (x: number, ref: number) => (ref ? Math.round((1 - x / ref) * 1000) / 10 : 0);
  q.gp = Object.fromEntries(Object.entries(p.gp ?? {}).map(([g, x]) => [g, x.p != null ? { pct: pc(x.p, b) } : x]));
  q.units = p.units.map((u, i) => {
    if (!i) return { n: u.n, f: 1 };
    const x: Unit = { n: u.n, f: u.f }, le = u.fixed ?? (u.disc != null ? r100(b * u.f * (1 - u.disc / 100)) : 0);
    if (le) x.disc = pc(le, b * u.f);
    const gd = Object.fromEntries(Object.entries(u.gp ?? {}).map(([g, m]) => [g, pc(m, b * u.f)]));
    if (Object.keys(gd).length) x.gd = gd;
    if (u.no?.length) x.no = [...u.no];
    return x;
  });
  q.variants = { attrs: [{ key: a.key, label: a.label, pre: a.pre, codes: a.codes, values: [v] }], price: { [v]: b }, stock: { [v]: p.stock }, ...(p.costFix != null ? { cost: { [v]: p.costFix } } : {}) };
  q.ch = {}; q.stock = 0;
  return q;
}

export type SplitRes = { no: string; all: boolean; backup?: string; news: Product[] };
/* H-2: chứng từ đang mở chặn rã / tách (máy chủ quét; dữ liệu giả: không có) */
export const splitRefs = async (pid: string, keys: string[]) => (MOCK ? [] : (await srvGet<{ refs: string[] }>(`catalog/products/${encodeURIComponent(pid)}/split?keys=${keys.map(encodeURIComponent).join(',')}`)).refs);

const undoMock: Record<string, () => void> = {};
export async function doSplit(p: Product, keys: string[]): Promise<SplitRes> {
  const news = Object.fromEntries(keys.map((k) => [k, toPlain(p, k)])), all = keys.length === vkeys(p).length;
  if (!MOCK) {
    const r = await srvPost<SplitRes & { src: Product }>(`catalog/products/${encodeURIComponent(p.id)}/split`, { keys, news });
    srvProducts([r.src, ...r.news]);
    return r;
  }
  const src = products.find((x) => x.id === p.id)!, keep = structuredClone(src), made = keys.map((k, i) => ({ ...news[k], id: 'p' + Date.now() + i }));
  products.push(...made);
  /* H8 (như máy chủ): mã hãng của loại theo sang hàng mới; mã tự sinh của loại ở lại */
  made.forEach((m, i) => { m.bars = (src.bars ?? []).filter((b) => b.k === keys[i] && b.src !== 'auto').map((b) => ({ ...b, k: '' })); issue(m, products); });
  src.bars = (src.bars ?? []).filter((b) => !keys.includes(b.k) || b.src === 'auto');
  if (all) { src.st = 'luu'; for (const k of keys) src.variants!.stock[k] = 0; }
  else {
    for (const k of keys) { delete src.variants!.stock[k]; delete src.variants!.price[k]; delete src.variants!.ov?.[k]; delete src.variants!.min?.[k]; delete src.variants!.cost?.[k]; }
    src.variants!.attrs.forEach((a, i) => { a.values = a.values.filter((x) => Object.keys(src.variants!.stock).some((k) => vparts(k)[i] === x)); });
  }
  const no = 'RH-' + String(Object.keys(undoMock).length + 1).padStart(4, '0');
  undoMock[no] = () => { Object.assign(src, keep); for (const m of made) products.splice(products.indexOf(m), 1); };
  return { no, all, news: made };
}
export async function undoSplit(no: string) {
  if (MOCK) { undoMock[no]?.(); delete undoMock[no]; return; }
  const r = await srvPost<{ src: Product; news: Product[] }>(`catalog/split/${encodeURIComponent(no)}/undo`, {});
  srvProducts([r.src, ...r.news]);
}
export async function doToMulti(p: Product, a: Parameters<typeof toMulti>[1], v: string): Promise<{ no: string }> {
  const d = toMulti(p, a, v);
  if (!MOCK) { const r = await srvPost<{ no: string; src: Product }>(`catalog/products/${encodeURIComponent(p.id)}/to-multi`, { product: d, key: v }); srvProducts([r.src]); return r; }
  Object.assign(products.find((x) => x.id === p.id)!, d);
  return { no: '' };
}
