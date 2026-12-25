/* TS-1 đợt 1 ("đồng ý" 2026-11-29, ts-1.html): thông số kỹ thuật — mẫu theo nhóm (kế thừa nhóm cha), giá trị theo hàng / loại,
   Dán thông số (đọc chữ dán từ trang hãng / catalogue), ô tốt hơn khi so sánh, giá / 1 đơn vị trường Chính. */
import { attrDefs } from '../data/mock';
import { catOf } from './items';
import { norm } from './search';
import type { AttrDef, Product, TsF, TsV } from './types';

export const defOf = (k: string): AttrDef | undefined => attrDefs.find((a) => a.key === k);
export const fLabel = (k: string) => (k.startsWith('+') ? k.slice(1) : defOf(k)?.label ?? k);
export const fUnit = (k: string) => (defOf(k)?.kind === 'so' ? defOf(k)?.unit ?? '' : '');

/* mẫu của nhóm: nhóm gốc trước → nhóm lá; from = tên nhóm cha khi kế thừa (hiện mờ) */
export function tplOf(catId: string): (TsF & { from?: string })[] {
  const chain: { id: string; name: string; ts?: TsF[] }[] = [];
  let x = catOf(catId);
  while (x) { chain.unshift({ id: x.c.id, name: x.c.name, ts: x.c.cfg?.ts }); x = x.par ? catOf(x.par.id) : undefined; }
  const out = new Map<string, TsF & { from?: string }>();
  for (const c of chain) for (const f of c.ts ?? []) out.set(f.k, { ...f, ...(c.id !== catId ? { from: c.name } : {}) });
  return [...out.values()];
}
/* thứ tự dòng: tso của hàng trước, khoá chưa có trong tso giữ thứ tự mặc định (mẫu nhóm → dòng ngoài) ở cuối */
export const ordKeys = (p: Product | undefined, ks: string[]) => { const o = p?.tso ?? [], i = (k: string) => { const x = o.indexOf(k); return x < 0 ? 1e4 + ks.indexOf(k) : x; }; return [...ks].sort((a, b) => i(a) - i(b)); };
/* các dòng hồ sơ: mẫu nhóm + mọi khoá đang có (kể cả chép từ hàng khác nhóm), theo thứ tự của hàng */
export const tsKeys = (p: Product, extra: string[] = []) => { const t = tplOf(p.cat || 'khac').map((f) => f.k); return ordKeys(p, [...new Set([...t, ...Object.keys(p.ts ?? {}), ...extra])]); };
export const tsOf = (p: Product, vid?: string | null): TsV => ({ ...(p.ts ?? {}), ...(vid ? p.variants?.ov?.[vid]?.ts ?? {} : {}) });

/* số kiểu Việt (7,2 · 1.000) hoặc chấm (7.2): một dấu chấm + ≠ 3 chữ số sau = thập phân */
export function numOf(s: string): number | null {
  const m = /-?\d[\d.,]*/.exec(s.replace(/\s+(?=\d{3}\b)/g, ''));
  if (!m) return null;
  let t = m[0].replace(/[.,]$/, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
const vn = (n: number) => String(Math.round(n * 1e6) / 1e6).replace('.', ',');
export const tsTxt = (k: string, v: number | string | undefined) => (v === undefined || v === '' ? '' : typeof v === 'number' ? `${vn(v)}${fUnit(k) ? ' ' + fUnit(k) : ''}` : v);

/* Dán thông số: tách theo dòng / · / ; / | → "Tên: giá trị" hoặc "Tên giá trị"; khớp tên trường + tên khác (al) không dấu, tên dài khớp trước */
export function parsePaste(text: string, tpl: TsF[]): { hit: TsV; miss: [string, string][] } {
  const names = tpl.flatMap((f) => [fLabel(f.k), ...(f.al ?? '').split(',')].map((n) => [norm(n.trim()), f.k] as const)).filter(([n]) => n).sort((a, b) => b[0].length - a[0].length);
  const hit: TsV = {}, miss: [string, string][] = [];
  for (const raw of text.split(/\n|·|;|\||•/)) {
    const s = raw.trim(); if (!s) continue;
    const ns = norm(s), m = names.find(([n]) => ns.startsWith(n));
    if (!m) { const [a, ...b] = s.split(':'); miss.push(b.length ? [a.trim(), b.join(':').trim()] : ['', s]); continue; }
    const k = m[1], val = s.slice(m[0].length).replace(/^[\s:=\-–]+/, '').trim(), d = defOf(k);
    if (!val) continue;
    if (d?.kind === 'so') { const n = numOf(val); if (n != null) hit[k] = n; else miss.push([fLabel(k), val]); continue; }
    hit[k] = d?.values.find((x) => norm(x) === norm(val)) ?? d?.values.find((x) => norm(val).includes(norm(x))) ?? val;
  }
  return { hit, miss };
}

/* ô tốt hơn: true ở hàng có giá trị tốt nhất (cần ≥ 2 hàng có giá trị và không bằng nhau hết) */
export function best(f: TsF, vals: (number | string | undefined)[]): boolean[] {
  const d = defOf(f.k), sc = (v: number | string | undefined): number | null => {
    if (v === undefined || v === '') return null;
    if (f.good === 'hi' || f.good === 'lo') { const n = typeof v === 'number' ? v : numOf(v); return n == null ? null : f.good === 'hi' ? n : -n; }
    if (f.good === 'ord') { const i = (f.o ?? d?.values ?? []).indexOf(String(v)); return i < 0 ? null : -i; }
    return null;
  };
  const s = vals.map(sc), ok = s.filter((x): x is number => x != null);
  if (ok.length < 2 || ok.every((x) => x === ok[0])) return vals.map(() => false);
  const mx = Math.max(...ok);
  return s.map((x) => x === mx);
}
/* giá / 1 đơn vị của trường Chính đầu tiên kiểu Số (VD giá / 1 L/phút) */
export const perUnit = (price: number, v: number | string | undefined) => { const n = typeof v === 'number' ? v : v ? numOf(v) : null; return n && n > 0 && price > 0 ? Math.round(price / n) : null; };
