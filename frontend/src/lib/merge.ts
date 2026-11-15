/* Gộp hàng G1 (DUYỆT WIREFRAME Gộp hàng, "đồng ý GH-1…GH-4"): máy khách đoán loại đích + dựng hồ sơ hàng đích; máy chủ kiểm lại (catalog/merge.py)
   và là gốc (chứng từ đang mở, tồn, vốn). Bản dữ liệu giả: gộp ngay trên danh mục mẫu. */
import { attrDefs, products } from '../data/mock';
import { costOf } from './pricing';
import { norm } from './search';
import type { Product } from './types';
import { vn } from './variant';

export type Kind = 'A' | 'B' | 'C';
export type Iss = ['chặn' | 'trùng', string];
export interface Row { pid: string; key: string; has: boolean; hasSt: number; neu: string[]; f: number | null; iss: Iss[] }

const nums = (s: string) => (norm(s).replace(/,/g, '.').match(/\d+(?:\.\d+)?/g) ?? []);
const same = (a: string, b: string) => a === b || (/^\d/.test(a) && /^\d/.test(b) && +a === +b);
/* đoán giá trị từng thuộc tính của loại đích từ Tên + Thông số + Kích thước: giá trị chữ (Inox) khớp theo chữ; số lấy lần lượt, ưu tiên giá trị đã có */
export function guess(src: Product, t: Product): string[] {
  const attrs = t.variants?.attrs ?? [], txt = norm(`${src.name} ${src.spec} ${src.alias}`), ns = [...nums(`${src.name} ${src.spec}`), ...(src.sz ?? []).map(String)], used = new Set<number>();
  return attrs.map((a) => {
    const vs = a.values.map(String), w = vs.find((v) => !/^\d/.test(v) && txt.includes(norm(v)));
    if (w) return w;
    let i = ns.findIndex((n, j) => !used.has(j) && vs.some((v) => same(v, n)));
    if (i < 0) i = ns.findIndex((_, j) => !used.has(j));
    if (i < 0) return '';
    used.add(i);
    const v = vs.find((x) => same(x, ns[i]));
    return v ?? (/^\d+$/.test(ns[i]) && vs.some((x) => /\.\d$/.test(x)) ? ns[i] + '.0' : ns[i]); /* "dày 2" → 2.0 khi thuộc tính viết 1.6, 1.8 */
  });
}
/* hệ số: 1 đơn vị gốc của hàng nguồn = f đơn vị gốc của hàng đích (như máy chủ) */
export const factor = (src: Product, dst: Product) => (dst.units[0]?.n === src.units[0]?.n ? 1 : dst.units.slice(1).find((u) => u.n === src.units[0]?.n && u.f)?.f ?? null);
/* phần chung đầu tên (B: gợi ý tên hàng mới) + phần riêng còn lại của từng hàng (giá trị loại) */
export function common(ps: Product[]) {
  const ws = ps.map((p) => p.name.split(/\s+/)), c: string[] = [];
  for (let i = 0; i < ws[0].length; i++) { if (ws.every((w) => w[i] === ws[0][i])) c.push(ws[0][i]); else break; }
  return { name: c.join(' '), rest: (p: Product) => p.name.split(/\s+/).slice(c.length).join(' ') || p.code };
}

/* bảng khớp (xem trước ở máy; chứng từ đang mở do máy chủ báo) */
export function plan(kind: Kind, src: Product[], t: Product | null, rows: Record<string, string>, keep: string): Row[] {
  const seen: Record<string, string> = {};
  return src.map((p) => {
    const iss: Iss[] = [], key = kind === 'C' ? '' : rows[p.id] ?? '', parts = key.split('-'), neu: string[] = [];
    if (p.variants) iss.push(['chặn', 'hàng nhiều loại không gộp làm nguồn được (rã trước)']);
    if (kind === 'A' && t) {
      const at = t.variants!.attrs;
      if (parts.length !== at.length || parts.some((x) => !x)) iss.push(['chặn', 'chưa đủ giá trị loại']);
      else at.forEach((a, i) => { if (!a.values.map(String).includes(parts[i])) neu.push(`${a.label} ${parts[i]}`); });
    }
    if (kind === 'B' && !key) iss.push(['chặn', 'chưa có giá trị loại']);
    const f = kind === 'C' ? (p.id === keep ? 1 : factor(p, products.find((x) => x.id === keep) ?? p)) : t ? factor(p, t) : 1;
    if (f == null) iss.push(['chặn', `đơn vị "${p.units[0].n}" khác "${(t ?? p).units[0].n}" của hàng đích, chưa có hệ số quy đổi`]);
    if (kind !== 'C' && key && seen[key]) iss.push(['trùng', `cùng loại với ${seen[key]}: gộp trùng, cộng tồn`]);
    if (key) seen[key] ??= p.name;
    const has = kind === 'A' && !!t && t.variants!.price[key] !== undefined;
    return { pid: p.id, key, has, hasSt: has ? t!.variants!.stock[key] ?? 0 : 0, neu, f, iss };
  });
}

/* hồ sơ hàng đích kiểu A: thêm giá trị mới vào thuộc tính, loại mới (giá = giá lẻ hàng nguồn), loại có sẵn chọn "lấy giá nguồn" thì đổi giá */
export function buildA(t: Product, src: Product[], rows: Record<string, string>, take: Record<string, boolean>): Product {
  const d = structuredClone(t), V = d.variants!;
  for (const p of src) {
    const k = rows[p.id]; if (!k) continue;
    k.split('-').forEach((x, i) => { const a = V.attrs[i]; if (a && !a.values.map(String).includes(x)) a.values = [...a.values, x]; });
    if (V.price[k] === undefined) { V.price[k] = p.base; V.stock[k] = 0; } else if (take[p.id]) V.price[k] = p.base;
  }
  return d;
}
/* hồ sơ hàng nhiều loại mới kiểu B: một thuộc tính, mỗi hàng nguồn một loại (giá lẻ của hàng đó); đơn vị, nhóm, bảo hành theo hàng đầu */
/* HH-9C4: thuộc tính dùng chung có sẵn (trùng tên, không phân biệt hoa thường) → dùng đúng khoá của nó (giá trị mới thêm vào thuộc tính khi gộp); chưa có → thuộc tính riêng của hàng */
export const attrOf = (label: string) => attrDefs.find((d) => !d.arch && norm(d.label) === norm(label.trim()));
export function buildB(src: Product[], name: string, label: string, vals: Record<string, string>, add = false): Product {
  const f = src[0], ad = attrOf(label), key = ad?.key ?? (norm(label).replace(/[^a-z0-9]+/g, '') || 'loai'), vs = src.map((p) => vals[p.id]).filter(Boolean);
  if (ad && add) for (const v of vs) if (!ad.values.includes(v)) ad.values.push(v); /* lúc gộp thật: thuộc tính dùng chung nhận giá trị mới */
  return { ...structuredClone(f), id: '', code: '', no: undefined, name, alias: '', barcode: '', bars: [], sz: null, stock: 0, costFix: null, st: 'ban', merged: undefined,
    variants: { attrs: [{ key, label: ad?.label ?? label, values: [...new Set(vs)] }], price: Object.fromEntries(src.map((p) => [vals[p.id], p.base])), stock: Object.fromEntries(src.map((p) => [vals[p.id], 0])) } } as Product;
}

/* ---------- bản dữ liệu giả: gộp ngay trên danh mục mẫu (hoàn tác bằng ảnh chụp) ---------- */
const MK: Record<string, { snap: Product[]; ids: string[] }> = {};
let mseq = 0;
export function mockMerge(kind: Kind, src: Product[], d: Product | null, rows: Record<string, string>, keep: string) {
  const no = 'GH-' + String(++mseq).padStart(4, '0'), ids = [...src.map((p) => p.id), ...(d?.id ? [d.id] : [])];
  MK[no] = { snap: structuredClone(products.filter((p) => ids.includes(p.id))), ids };
  let t: Product;
  if (kind === 'C') t = products.find((p) => p.id === keep)!;
  else if (kind === 'B') { t = { ...d!, id: 'gh' + mseq, code: 'GH' + mseq }; products.push(t); MK[no].ids.push(t.id); }
  else { t = products.find((p) => p.id === d!.id)!; Object.assign(t, structuredClone(d!)); }
  for (const p of src) {
    if (kind === 'C' && p.id === t.id) continue;
    const k = kind === 'C' ? '' : rows[p.id], f = factor(p, t) ?? 1, q = p.stock * f, c = costOf(p, null) / f;
    if (k) {
      const V = t.variants!, vq = V.stock[k] ?? 0, vc = V.cost?.[k] ?? (vq ? costOf(t, k) : c);
      (V.cost ??= {})[k] = vq + q > 0 ? (vc * vq + c * q) / (vq + q) : c; V.stock[k] = vq + q;
    } else { const vq = t.stock, vc = costOf(t, null); t.costFix = vq + q > 0 ? (vc * vq + c * q) / (vq + q) : c; t.stock = vq + q; }
    t.bars = [...(t.bars ?? []), ...(p.bars ?? []).filter((b) => b.src !== 'auto').map((b) => ({ ...b, k }))];
    p.bars = (p.bars ?? []).filter((b) => b.src === 'auto');
    Object.assign(p, { stock: 0, st: 'luu', merged: { pid: t.id, k, no } });
  }
  return { no, dst: t };
}
export function mockUndo(no: string) {
  const m = MK[no]; if (!m) return false;
  for (const id of m.ids) { const i = products.findIndex((p) => p.id === id), o = m.snap.find((p) => p.id === id); if (i < 0) continue; if (o) products[i] = o; else products.splice(i, 1); }
  delete MK[no]; return true;
}
export const nowTxt = (pid: string, vid?: string | null) => { const t = nowOf(pid, vid); return t ? t.p.name + (t.k ? ' ' + vn(t.p, t.k) : '') : undefined; };
/* chứng từ cũ: hàng / loại đích hiện nay (đi hết chuỗi gộp) → "→ nay là …"; chưa gộp = null */
export function nowOf(pid: string, vid?: string | null): { p: Product; k: string } | null {
  let p = products.find((x) => x.id === pid), k = vid ?? '', hop = 0;
  if (!p?.merged || k) return null;
  while (p?.merged && !k && hop++ < 9) { const m: { pid: string; k: string } = p.merged; k = m.k; p = products.find((x) => x.id === m.pid); }
  return p ? { p, k } : null;
}

/* ---------- G2 Gợi ý sắp xếp ("đồng ý GH2-1…GH2-4"): máy chủ tính (catalog/sug.py, cùng luật Nhập Excel I2); bản dữ liệu giả dùng luật rút gọn dưới đây ---------- */
export interface Sug { sig: string; t: Kind | 'ren'; ids: string[]; tgt?: string; tname?: string; keep?: string; name?: string; label?: string; vals?: Record<string, string>; names?: string[]; pct?: number; ren?: { id: string; old: string; new: string }[] }
const ABBR: Record<string, string> = { bm: 'binh minh', tp: 'tien phong', hs: 'hoa sen' };
export const fixName = (s: string) => s.replace(/(^|[^\p{L}\d])(?:phi|d)\s*(\d{2,3})(?![\d.,])/giu, '$1Ø$2').replace(/(\d),(\d)/g, '$1.$2').replace(/([Kk])hóa/g, '$1hoá');
const parts = (name: string) => {
  const ts = norm(fixName(name)).replace(/[^a-z0-9ø.]+/g, ' ').trim().split(' ').filter((t) => t && t !== 'x' && t !== 'day' && t !== 'phi').flatMap((t) => (ABBR[t] ?? t).split(' '));
  return { stem: ts.filter((t) => !/\d/.test(t)), vals: ts.filter((t) => /\d/.test(t)).map((t) => t.replace(/^ø/, '')) };
};
export const sugSkip = new Set<string>();
export function mockSug(ps: Product[]): { sug: Sug[]; skipped: number } {
  const live = ps.filter((p) => p.st !== 'luu' && !p.merged), lone = live.filter((p) => !p.variants), multi = live.filter((p) => p.variants).map((p) => ({ p, w: new Set(parts(p.name).stem) }));
  const out: Sug[] = [], used = new Set<string>(), dup = new Set<string>(), I = Object.fromEntries(lone.map((p) => [p.id, parts(p.name)]));
  const add = (s: Omit<Sug, 'sig'>) => out.push({ ...s, sig: s.t + ':' + [...s.ids].sort().join(',') });
  const groups: Record<string, Product[]> = {};
  for (const p of lone) if (I[p.id].stem.length) (groups[I[p.id].stem.join(' ')] ??= []).push(p);
  for (const [i, a] of lone.entries()) { /* nghi trùng: cùng số đo, tên trùng hoặc chứa trọn tên kia chỉ thừa 1 chữ */
    if (dup.has(a.id)) continue;
    const A = I[a.id], d = lone.slice(i + 1).filter((b) => { const B = I[b.id], [lo, hi] = A.stem.length <= B.stem.length ? [A.stem, B.stem] : [B.stem, A.stem];
      return !dup.has(b.id) && A.vals.join() === B.vals.join() && lo.length >= 2 && lo.every((w) => hi.includes(w)) && hi.length - lo.length <= 1; });
    if (d.length) { add({ t: 'C', ids: [a.id, ...d.map((b) => b.id)], keep: a.id, names: [a, ...d].map((p) => p.name), pct: d.every((b) => I[b.id].stem.join() === A.stem.join()) ? 100 : 90 }); [a, ...d].forEach((p) => dup.add(p.id)); }
  }
  for (const [stem, g0] of Object.entries(groups)) {
    const g = g0.filter((p) => I[p.id].vals.length); if (!g.length) continue;
    const w = stem.split(' '), tg = multi.filter((m) => w.length >= 2 && w.every((x) => m.w.has(x))).sort((a, b) => a.w.size - b.w.size)[0];
    if (tg) add({ t: 'A', ids: [tg.p.id, ...g.map((p) => p.id)], tgt: tg.p.id, tname: tg.p.name, names: g.map((p) => p.name) });
    else if (new Set(g.map((p) => I[p.id].vals.join('-'))).size >= 2) add({ t: 'B', ids: g.map((p) => p.id), name: common(g).name, label: 'Mã', vals: Object.fromEntries(g.map((p) => [p.id, I[p.id].vals.join('-')])), names: g.map((p) => p.name) });
    else continue;
    g.forEach((p) => used.add(p.id));
  }
  const ren = live.filter((p) => !used.has(p.id) && fixName(p.name) !== p.name).map((p) => ({ id: p.id, old: p.name, new: fixName(p.name) }));
  if (ren.length) add({ t: 'ren', ids: ren.map((r) => r.id), ren });
  const vis = out.filter((s) => !sugSkip.has(s.sig));
  return { sug: vis, skipped: out.length - vis.length };
}

/* ---------- G3 hỏi khi tạo hàng mới ("đồng ý G3-1…G3-5"): tên giống hàng nhiều loại có sẵn (cùng luật G2) + đoán đủ mọi thuộc tính (guess G1) ---------- */
export function askLoai(name: string): { p: Product; k: string; has: boolean } | null {
  const { stem, vals } = parts(name);
  if (stem.length < 2 || !vals.length) return null;
  const t = products.filter((p) => p.variants && p.st !== 'luu' && !p.merged).map((p) => ({ p, w: new Set(parts(p.name).stem) }))
    .filter((m) => stem.every((x) => m.w.has(x))).sort((a, b) => a.w.size - b.w.size)[0]?.p;
  if (!t) return null;
  const g = guess({ name, spec: '', alias: '', sz: null } as unknown as Product, t);
  if (g.some((x) => !x)) return null;
  const k = g.join('-');
  return { p: t, k, has: t.variants!.price[k] !== undefined };
}
/* thêm loại vào hàng nhiều loại (giá trị mới vào thuộc tính); giá 0 = chưa có giá (POS-11) */
export function addLoai(t: Product, k: string, price: number) {
  const V = t.variants!;
  k.split('-').forEach((x, i) => { const a = V.attrs[i]; if (a && !a.values.map(String).includes(x)) a.values = [...a.values, x]; });
  V.price[k] = price; V.stock[k] ??= 0;
}
/* Dòng hàng: phần chữ của tên đã bỏ hãng (cùng luật G2: BM = Bình Minh, không dấu, bỏ số đo) — "Co PPR Bình Minh" / "co ppr bm" → "co ppr" */
export const nameStem = (name: string, brand = '') => { const b = new Set(parts(brand).stem); return parts(name).stem.filter((w) => !b.has(w)).join(' '); };
