/* QM-1b ("đồng ý QM-1b" 2026-11-16): camera đọc được mã → tìm như súng quét (mã vạch, Mã số, Mã SP, mã của loại, UPC có / không số 0 đầu);
   không khớp hẳn → gợi ý "Có thể là" (tối đa 5) thay vì báo không có ngay. Không gắn mã vào hàng (người dùng: không cần dạy máy nhớ mã). */
import { barsOf, noOf } from './bars';
import { byRank, match } from './search';
import type { Product } from './types';
import { vn } from './variant';

export interface ScanItem { id: string; k: string | null; name: string; codes: string[]; text?: string; key?: string /* chữ gõ vào ô quét khi chọn món này (Mã số / Mã SP) */ }
export interface ScanHit { it: ScanItem; why: string; near?: boolean }

const up = (s: string) => s.trim().toUpperCase();
/* UPC-A 12 số đọc ra có / không số 0 đầu tuỳ máy */
export const alts = (c: string) => [c, ...(/^\d{12}$/.test(c) ? ['0' + c] : []), ...(/^0\d{12}$/.test(c) ? [c.slice(1)] : [])];

/* khớp đúng một mã của món (không phân biệt hoa thường) */
export function exact(items: ScanItem[], c: string) {
  const want = new Set(alts(up(c)));
  return items.filter((it) => it.codes.some((x) => want.has(up(x))));
}

/* mã Excel làm hỏng: "8,93E+12" / "8.9310001E+12" → [phần số đầu, tổng số chữ số] */
const sci = (s: string) => { const m = /^(\d)[.,](\d+)E\+?(\d+)$/i.exec(s.trim()); return m ? { head: m[1] + m[2], len: +m[3] + 1 } : null; };
const tail = (a: string, b: string) => { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; return n; };
const noZ = (s: string) => s.replace(/^0+/, '');

/* điểm giống của một mã đã lưu với mã quét (0 = không giống); why = lý do hiện cho người dùng */
function score(x0: string, c: string): [number, string] {
  const x = up(x0); if (!x) return [0, ''];
  const s = sci(x);
  if (s) return /^\d+$/.test(c) && c.length === s.len && c.startsWith(s.head.slice(0, Math.max(3, s.head.length))) ? [80, `mã ${x0} (Excel làm mất số)`] : [0, ''];
  if (!/\d/.test(x)) return [0, ''];
  if (noZ(x) === noZ(c)) return [95, `mã ${x0}`];
  if (/^\d+$/.test(c) && c.length >= 8 && (x === c.slice(0, -1) || c === x.slice(0, -1))) return [90, `mã ${x0} (khác số kiểm cuối)`];
  const t = tail(x, c);
  if (t >= 6) return [60 + t, `mã ${x0} (trùng ${t} số cuối)`];
  if (x.length >= 6 && c.length >= 6 && (x.includes(c) || c.includes(x))) return [55, `mã ${x0}`];
  return [0, ''];
}

/* gợi ý cho mã không khớp hẳn: theo mã trước, sau đó tên / quy cách có chứa dãy số (ghi "gần giống", xếp cuối) */
export function similar(items: ScanItem[], c0: string, max = 5): ScanHit[] {
  const c = up(c0); if (c.length < 4) return [];
  const out: (ScanHit & { s: number })[] = [];
  for (const it of items) {
    let best: [number, string] = [0, ''];
    for (const x of it.codes) { const r = score(x, c); if (r[0] > best[0]) best = r; }
    if (best[0]) out.push({ it, why: best[1], s: best[0] });
    else if (c.length >= 6 && it.text && up(it.text).includes(c)) out.push({ it, why: 'tên / quy cách có ' + c0, near: true, s: 10 });
  }
  return out.sort((a, b) => b.s - a.s).slice(0, max).map(({ s: _s, ...h }) => h); // eslint-disable-line @typescript-eslint/no-unused-vars
}

/* ô "gõ tên để tìm" trong khung quét */
export const byName = (items: ScanItem[], q: string, max = 8) =>
  q.trim() ? byRank(q, items.filter((it) => match(q, `${it.name} ${it.text ?? ''} ${it.codes.join(' ')}`)), (it) => it.name, (it) => `${it.name} ${it.text ?? ''}`).slice(0, max) : [];

/* danh mục đầy đủ (POS, Nhập hàng, Kiểm kho, Hàng hoá) → món để tìm: cả hàng (Mã SP, Mã số, mã vạch chung) + từng loại (Mã số loại, mã vạch loại) */
export function catItems(ps: Product[]): ScanItem[] {
  const out: ScanItem[] = [];
  for (const p of ps) {
    const text = [p.alias, p.spec].filter(Boolean).join(' ');
    out.push({ id: p.id, k: null, name: p.name, text, key: p.no || p.code, codes: [p.code, p.no ?? '', p.variants ? '' : p.barcode /* mã chính có thể là mã của loại */, ...barsOf(p, '').map((b) => b.c)].filter(Boolean) });
    for (const k of Object.keys(p.variants?.stock ?? {})) {
      const no = noOf(p, k);
      out.push({ id: p.id, k, name: p.name + ' ' + vn(p, k), text, key: no || p.code, codes: [no, ...barsOf(p, k).map((b) => b.c)].filter(Boolean) });
    }
  }
  return out;
}

/* QS-1 C2 (người dùng 2026-12-14): mã quét / gõ → khoá "pid|loại" khớp đúng ('pid|' = mã của cả hàng). Không phải mã (có dấu cách, < 3 ký tự) → rỗng */
export function codeKeys(items: ScanItem[], q: string) {
  const c = q.trim();
  return new Set(c.length < 3 || /\s/.test(c) ? [] : exact(items, c).map((x) => x.id + '|' + (x.k ?? '')));
}
/* dòng hàng (pid, vid) có khớp các khoá trên không */
export const keyHit = (ks: Set<string>, pid: string, vid?: string | null) => ks.has(pid + '|') || ks.has(pid + '|' + (vid ?? ''));

/* QS-1b (quét liên tục 20.000 mã): bảng mã → id dựng một lần theo phiên bản danh mục (v), tra thẳng thay vì dò cả danh mục mỗi lần quét.
   Kiểm lại trên hàng tìm được (mã vừa đổi mà v chưa đổi không tick nhầm); không ra thì dò cả danh mục như cũ. */
let ix: { v: string; m: Map<string, string[]>; at: Map<string, number> } | null = null;
export function exactFast(ps: Product[], v: string, c: string): ScanItem[] {
  if (ix?.v !== v) {
    const m = new Map<string, string[]>();
    for (const it of catItems(ps)) for (const x of it.codes) { const k = up(x ?? ''); if (!k) continue; const a = m.get(k); if (!a) m.set(k, [it.id]); else if (!a.includes(it.id)) a.push(it.id); }
    ix = { v, m, at: new Map(ps.map((p, i) => [p.id, i])) };
  }
  const ids = new Set(alts(up(c)).flatMap((a) => ix!.m.get(a) ?? []));
  const hit = ids.size ? exact(catItems([...ids].map((id) => ix!.at.get(id)).filter((i): i is number => i != null && ids.has(ps[i]?.id)).sort((a, b) => a - b).map((i) => ps[i])), c) : []; /* vị trí lệch → rơi về quét đủ ở dưới */ /* 20k: không lọc cả kho mỗi lần quét */
  return hit.length ? hit : exact(catItems(ps), c);
}
