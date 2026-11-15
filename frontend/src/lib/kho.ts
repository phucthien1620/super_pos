/* Kho K1 ("đồng ý K1-1…K1-4", wireframe kho.html): logic thuần của ô phạm vi đợt kiểm + quét mã khi đếm.
   Phạm vi: NCC (máy chủ trả các món đã nhập trong m tháng) · Kệ · Nhóm (gồm nhóm con) · Hàng (mọi loại) — các cách CỘNG lại; máy chủ tính lại khi tạo đợt.
   Danh sách xổ: Tìm theo một loại = đủ danh sách, mục đã chọn nổi lên đầu + dòng "Chọn tất cả"; Tất cả = mỗi loại tối đa 5, ô trống = dùng gần đây. */
import { byId, products } from '../data/mock';
import { flat, nat, pathOf, uniq, vkeys } from './items';
import { unitsOf } from './pricing';
import { match } from './search';
import type { Product } from './types';

export type ST = 'ncc' | 'shelf' | 'cat' | 'item';
export type Key = [string, string]; /* [pid, vid] — vid '' = hàng một loại */
export interface Sc { ncc: string[]; shelves: string[]; cats: string[]; picks: Key[]; m: number }
export interface Opt { t: ST; v: string; lb: string; n: number; d?: number; s?: string; g?: string; all?: boolean }
export const TN: Record<ST, string> = { ncc: 'NCC', shelf: 'Kệ', cat: 'Nhóm', item: 'Hàng' };
export const ARR = { ncc: 'ncc', shelf: 'shelves', cat: 'cats', item: 'picks' } as const;
export const MS: [number, string][] = [[3, '3 tháng'], [6, '6 tháng'], [12, '12 tháng'], [0, 'mọi lúc']];
export const PER = 5;
export const emptySc = (): Sc => ({ ncc: [], shelves: [], cats: [], picks: [], m: 6 });
export const kk = (pid: string, vid?: string | null) => pid + '|' + (vid ?? '');
const cmp = (a: string, b: string) => a.localeCompare(b, 'vi', { numeric: true });
const live = () => products.filter((p) => p.st !== 'luu');
export const keysOf = (p: Product) => (p.variants ? vkeys(p) : ['']);
export const shelfOf = (p: Product, vid?: string | null) => (vid && p.variants?.ov?.[vid]?.shelf) || p.shelf || '';
export const sortKeys = (ks: Key[]) => [...ks].sort((a, b) => { const p = byId(a[0]), q = byId(b[0]); return cmp(shelfOf(p, a[1]), shelfOf(q, b[1])) || cmp(p.name, q.name) || cmp(a[1], b[1]); });

/* nhóm đã chọn + mọi nhóm con */
export function desc(ids: string[]) {
  const s = new Set(ids), F = flat();
  for (let add = true; add;) { add = false; for (const x of F) if (x.par && s.has(x.par.id) && !s.has(x.c.id)) { s.add(x.c.id); add = true; } }
  return s;
}
/* món trong phạm vi (cộng các cách); nccKeys = {mã NCC: [[pid, vid]]} từ máy chủ */
export function scopeKeys(sc: Sc, nccKeys: Record<string, Key[]>): Key[] {
  const cs = desc(sc.cats), sh = new Set(sc.shelves), pk = new Set(sc.picks.map((x) => kk(x[0], x[1]))), nk = new Set(sc.ncc.flatMap((s) => (nccKeys[s] ?? []).map((k) => kk(k[0], k[1]))));
  const out: Key[] = [];
  for (const p of live()) for (const v of keysOf(p)) if (cs.has(p.cat) || sh.has(shelfOf(p, v)) || pk.has(kk(p.id, v)) || pk.has(kk(p.id, '')) || nk.has(kk(p.id, v))) out.push([p.id, v]);
  return sortKeys(out);
}
const count = (sc: Partial<Sc>) => scopeKeys({ ...emptySc(), ...sc }, {}).length;

/* nguồn của danh sách xổ; nhóm dạng cây (d = độ sâu) */
export function sources(nccs: { id: string; name: string; n: number }[]): Record<ST, Opt[]> {
  const shelves = nat(uniq(live().flatMap((p) => keysOf(p).map((k) => shelfOf(p, k))).filter(Boolean)));
  return {
    ncc: [...nccs].sort((a, b) => cmp(a.name, b.name)).map((s) => ({ t: 'ncc', v: s.id, lb: s.name, n: s.n })),
    shelf: shelves.map((v) => ({ t: 'shelf', v, lb: v, n: count({ shelves: [v] }) })),
    cat: flat().map((x) => ({ t: 'cat', v: x.c.id, lb: x.c.name, n: count({ cats: [x.c.id] }), d: x.d - 1, s: x.par ? pathOf(x.par.id) : '' })),
    item: live().sort((a, b) => cmp(a.name, b.name)).map((p) => ({ t: 'item', v: p.id, lb: p.name + (p.variants ? ` (${keysOf(p).length} loại)` : ''), n: keysOf(p).length, s: [p.code, p.barcode, ...(p.bars ?? []).map((b) => b.c)].join(' ') })),
  };
}
export const label = (o: Opt) => (o.t === 'cat' && o.s ? o.s + ' › ' + o.lb : o.lb);

export const isOn = (sc: Sc, t: ST, v: string) => (t === 'item' ? sc.picks.some((x) => x[0] === v && !x[1]) : (sc[ARR[t]] as string[]).includes(v));
export function setOn(sc: Sc, t: ST, v: string, on: boolean): Sc {
  if (t === 'item') return { ...sc, picks: on ? [...sc.picks.filter((x) => x[0] !== v), [v, '']] : sc.picks.filter((x) => x[0] !== v) };
  const a = sc[ARR[t]] as string[];
  return { ...sc, [ARR[t]]: on ? (a.includes(v) ? a : [...a, v]) : a.filter((x) => x !== v) };
}
export const valsOf = (sc: Sc, t: ST): string[] => (t === 'item' ? sc.picks.map((x) => x[0]) : (sc[ARR[t]] as string[]));

/* danh sách xổ: q chữ gõ, by = loại đang "Tìm theo" ('' = tất cả), recent = mục dùng gần đây */
export function opts(src: Record<ST, Opt[]>, q: string, by: ST | '', sc: Sc, recent: { t: ST; v: string }[]): { L: Opt[]; more: number } {
  const find = (t: ST, v: string) => src[t].find((o) => o.v === v);
  if (!q.trim() && !by) return { L: recent.map((r) => find(r.t, r.v)).filter((o): o is Opt => !!o).slice(0, PER).map((o) => ({ ...o, g: 'Dùng gần đây', d: 0, lb: TN[o.t] + ': ' + label(o) })), more: 0 };
  const L: Opt[] = []; let more = 0;
  for (const t of (['ncc', 'shelf', 'cat', 'item'] as ST[]).filter((x) => !by || x === by)) {
    let m = src[t].filter((o) => !q.trim() || match(q, (by ? '' : TN[t] + ' ') + label(o) + ' ' + (o.s ?? '')));
    if (by) m = [...m.filter((o) => isOn(sc, t, o.v)), ...m.filter((o) => !isOn(sc, t, o.v))];
    const cap = by ? m.length : PER;
    more += Math.max(0, m.length - cap);
    L.push(...m.slice(0, cap).map((o) => { const d = by && !q.trim() && !isOn(sc, t, o.v) ? o.d ?? 0 : 0; return { ...o, g: by ? '' : TN[t], d, lb: d ? o.lb : label(o) }; }));
  }
  if (by && L.length > 1) L.unshift({ t: by, v: '', lb: '', n: L.length, all: true });
  return { L, more };
}

/* quét mã khi đếm: mã vạch hàng / loại → [pid, vid, hệ số đơn vị của mã] (mã thùng = cộng theo hệ số) */
export function scan(code: string): { pid: string; vid: string; f: number } | null {
  const c = code.trim(); if (!c) return null;
  for (const p of live()) {
    const b = (p.bars ?? []).find((x) => x.c === c) ?? (p.barcode === c ? { c, u: p.units[0].n, k: '' } : undefined);
    if (b) return { pid: p.id, vid: b.k || '', f: unitsOf(p, b.k || null).find((u) => u.n === b.u)?.f ?? 1 };
  }
  return null;
}
