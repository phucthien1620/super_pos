/* TS-2 ("đồng ý" 2026-12-06, wireframe ts-2.html): ô tìm POS đọc thông số kỹ thuật (mẫu + ngoài mẫu "+Nhãn", chung + riêng loại) và quy cách.
   tsHay: chữ thêm vào chuỗi tìm (nhãn + giá trị, số cả "7,2" và "7.2") · tsHit: dòng khớp trên ô (chỉ khi chữ gõ không ở tên / mã)
   tsKids: thông số / quy cách riêng loại khớp → các loại cần tách ô · tsMain: trường Chính (tuỳ chọn Hiển thị) */
import { norm, tokens } from './search';
import { catVer } from '../data/mock';
import { fLabel, ordKeys, tplOf, tsKeys, tsOf, tsTxt } from './ts';
import { natural } from './variant';
import type { Product, TsV } from './types';

const dot = (s: string) => s.replace(/(\d),(\d)/g, '$1.$2');
const both = (s: string) => (dot(s) === s ? s : `${s} ${dot(s)}`);
const rows = (p: Product, t: TsV | undefined): [string, string, string][] => (t ? ordKeys(p, Object.keys(t)).map((k) => [k, fLabel(k), tsTxt(k, t[k])] as [string, string, string]).filter((x) => x[2]) : []);
const own = (p: Product, k: string) => p.variants?.ov?.[k];

export const tsHay = (p: Product) => [p.ts, ...Object.keys(p.variants?.stock ?? {}).map((k) => own(p, k)?.ts)].flatMap((t) => rows(p, t).map(([, l, v]) => `${l} ${both(v)}`)).join(' ');

export interface TsHit { kind: 'ts' | 'ngoai' | 'qc'; lb: string; a: string; b: string; c: string }
/* dòng khớp nhiều chữ nhất; chữ khớp đầu tiên tô đậm. vid: chỉ dòng riêng của loại (ô loại) */
export function tsHit(p: Product, q: string, vid?: string): TsHit | null {
  const base = norm(`${p.name} ${p.alias} ${p.code} ${p.no ?? ''} ${p.brand}`), toks = tokens(q).filter((t) => !base.includes(t));
  if (!toks.length) return null;
  const o = vid ? own(p, vid) : undefined, sp = vid ? o?.spec ?? '' : p.spec;
  const cs: [TsHit['kind'], string, string][] = [...rows(p, vid ? o?.ts : p.ts).map(([k, l, v]) => [k.startsWith('+') ? 'ngoai' : 'ts', l, v] as [TsHit['kind'], string, string]), ...(sp ? [['qc', 'Quy cách', sp] as [TsHit['kind'], string, string]] : [])];
  let best: [TsHit['kind'], string, string] | null = null, bs = 0;
  for (const c of cs) { const h = norm(`${c[1]} ${both(c[2])}`), s = toks.filter((t) => h.includes(t)).length; if (s > bs) { best = c; bs = s; } }
  if (!best) return null;
  const [kind, lb, v] = best, nv = dot(norm(v));
  for (const t of [toks.join(' '), ...toks]) { const i = nv.indexOf(dot(t)); if (i >= 0 && nv.length === v.length) return { kind, lb, a: v.slice(0, i), b: v.slice(i, i + t.length), c: v.slice(i + t.length) }; }
  return { kind, lb, a: v, b: '', c: '' }; /* chữ khớp ở nhãn */
}

/* từ gõ khớp thông số / quy cách riêng của ít nhất một loại = từ phân loại; loại nào khớp đủ các từ đó. Số khớp đúng cả số (2 ≠ 12). Không lọc bớt được loại nào → null */
const words = (s: string) => norm(both(s)).split(/[\s:·;/()]+/).map((w) => w.replace(/[.,]+$/, '')).filter(Boolean);
const hitW = (ws: string[], t: string) => (/^\d/.test(t) ? ws.includes(t) || ws.includes(dot(t)) : ws.some((w) => w.includes(t)));
export function tsKids(p: Product, q: string): string[] | null {
  const ks = Object.keys(p.variants?.stock ?? {}), toks = tokens(q);
  if (ks.length < 2 || !toks.length) return null;
  const vs = ks.map((k) => [k, words(`${own(p, k)?.spec ?? ''} ${rows(p, own(p, k)?.ts).map(([, l, v]) => `${l} ${v}`).join(' ')}`)] as const);
  const vt = toks.filter((t) => vs.some(([, ws]) => hitW(ws, t)));
  if (!vt.length) return null;
  const hit = vs.filter(([, ws]) => vt.every((t) => hitW(ws, t))).map(([k]) => k);
  return hit.length && hit.length < ks.length ? hit : null;
}

/* trường Chính của mẫu nhóm (tối đa n); vid: chỉ trường riêng của loại khác thông số chung */
export function tsMain(p: Product, vid?: string, n = 3) {
  const t = vid ? own(p, vid)?.ts ?? {} : p.ts ?? {}, ms = tplOf(p.cat || 'khac').filter((f) => f.main).map((f) => f.k);
  return ms.filter((k) => tsTxt(k, t[k]) && (!vid || String(t[k]) !== String(p.ts?.[k] ?? ''))).slice(0, n).map((k) => tsTxt(k, t[k])).join(' · ');
}

/* POS-16 ("đồng ý" 2026-12-07, wireframe pos-16.html): toàn bộ thông số trên ô — Quy cách → trường mẫu nhóm → ngoài mẫu; vid: chung + riêng loại (riêng đè chung).
   Nhớ theo hàng + catVer (chỉ ô đang vẽ mới gọi) */
type Kv = [string, string];
const CA = new WeakMap<Product, [number, Map<string, Kv[]>]>();
const memo = (p: Product, key: string, f: () => Kv[]) => {
  let c = CA.get(p); if (!c || c[0] !== catVer()) CA.set(p, (c = [catVer(), new Map()]));
  let v = c[1].get(key); if (!v) c[1].set(key, (v = f())); return v;
};
export const tsAll = (p: Product, vid?: string): Kv[] => memo(p, 'a' + (vid ?? ''), () => {
  const t = tsOf(p, vid), sp = (vid ? own(p, vid)?.spec : '') || p.spec;
  return [...(sp ? [['Quy cách', sp] as Kv] : []), ...tsKeys(p, Object.keys(own(p, vid ?? '')?.ts ?? {})).map((k) => [fLabel(k), tsTxt(k, t[k])] as Kv).filter((x) => x[1])];
});
/* hàng nhiều loại: [mã loại, phần khác thông số chung "Nhãn giá trị · …"], loại không có gì riêng bỏ */
export const tsOwn = (p: Product): Kv[] => (p.variants ? memo(p, 'o', () => natural(Object.keys(p.variants!.stock)).map((k) => {
  const o = own(p, k), sp = o?.spec && o.spec !== p.spec ? [o.spec] : [];
  return [k, [...sp, ...rows(p, o?.ts).filter(([kk, , v]) => v !== tsTxt(kk, p.ts?.[kk])).map(([, l, v]) => `${l} ${v}`)].join(' · ')] as Kv;
}).filter((x) => x[1])) : []);
