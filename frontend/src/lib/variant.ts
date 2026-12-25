/* Hàng nhiều loại 1–4 thuộc tính (VAR-05), ghi chú đặc thù theo phạm vi loại (CNT-13), bảng giá theo dòng hàng (PRL-01..03).
   Wireframe duyệt: docs/wireframes/_shared/logic.js */
import { byId, cats, products } from '../data/mock';
import { aliasOf, alHit, forms, lab, specToks } from './attr';
import { GO, goName } from './go';
import { groupPrice, isNa, skuOf } from './pricing';
import { norm } from './search';
import type { Attr, Note, Product } from './types';

export const attrs = (p: Product): Attr[] => p.variants?.attrs ?? [];
export const vparts = (vid: string | null | undefined) => (vid ? vid.split('-') : []);
export const natural = (a: string[]) => [...a].sort((x, y) => x.localeCompare(y, 'vi', { numeric: true }));
/* tên ngắn của loại: giá trị theo thứ tự thuộc tính kèm tiền tố / hậu tố (Ø21/1.6mm, M8/30/Inox, 5 Tấn) */
export const vn = (p: Product, vid: string | null) => vparts(vid).map((v, i) => lab(attrs(p)[i], v)).join('/');
/* Hồ sơ v4 · T-1: chuỗi tìm của loại gồm mọi cách gõ (phi21, d21, 5tan, 5t) */
export const vSearch = (p: Product, vid: string | null) => vparts(vid).flatMap((v, i) => forms(attrs(p)[i], v)).join(' ');
/* TT-1: tên loại khi đang tìm: phần khớp theo tên khác ghi "tên khác = tên chính" (gõ DN15 → DN15 = Ø21); khớp tên chính / giá trị / mã → như vn */
export const labQ = (a: Attr | undefined, v: string, q: string) => { const h = q.trim() ? alHit(a, v, specToks(q)) : ''; return h ? h + ' = ' + lab(a, v) : lab(a, v); };
export const vnQ = (p: Product, vid: string | null, q: string) => vparts(vid).map((v, i) => labQ(attrs(p)[i], v, q)).join('/');
/* HH-2: tên gọi khác của giá trị (Thuộc tính dùng chung; nhiều tên thì lấy tên đầu) — chỉ hiện màn hình, KHÔNG dùng khi in (fullName / lineName giữ như cũ) */
export const alOf = (a: Attr | undefined, v: string) => aliasOf(a, v).split(/\s*[,;]\s*/)[0];
export const alTxt = (p: Product, vid: string | null) => vparts(vid).map((v, i) => alOf(attrs(p)[i], v)).filter(Boolean).join('/');
/* LV: dòng Hàng gõ tay = tên đã gõ (ghi chú dòng) */
export const fullName = (l: { pid: string; vid: string | null; note?: string }) => { if (l.pid === GO) return goName(l.note); const p = byId(l.pid); return p.name + (l.vid ? ' ' + vn(p, l.vid) : ''); };
/* từ gõ t (đã norm) khớp giá trị thuộc tính nào của loại k: "21", "ø21", từng chữ của "thép mạ".
   Giá trị có chữ đơn vị (4mm, M8, 370w): gõ số = đúng phần số (4 → 4mm, không ra 14mm); gõ dở số + chữ (4m) = đầu giá trị */
const numPart = (n: string) => /^[a-zø]{0,3}\s?(\d+(?:\.\d+)?)\s?[a-z"]{0,4}$/.exec(n)?.[1];
export const specHit = (p: Product, k: string, t: string) =>
  vparts(k).some((v, i) => {
    const n = norm(v), x = numPart(n);
    return n === t || norm(lab(attrs(p)[i], v)) === t || forms(attrs(p)[i], v).includes(t) || n.split(' ').includes(t)
      || (x != null && /^\d+(\.\d+)?$/.test(t) && +x === +t) || (/^\d/.test(t) && /[a-z]/.test(t) && n.startsWith(t));
  });
/* O-1 (DUYỆT WIREFRAME Hàng hoá · O-1…O-5, 2026-10-26): số đang gõ dở khớp ĐẦU giá trị số ("5" → 52, 5.5); không khớp giữa số (4 không ra 14) */
export const specPre = (_p: Product, k: string, t: string) => /^\d+$/.test(t) && vparts(k).some((v) => { const n = norm(v); return /^\d/.test(n) && n !== t && n.startsWith(t); });
export const PREMAX = 40;
/* lọc loại theo từ gõ: từ số nào chưa loại nào khớp đúng thì cho khớp đầu số. Khớp đúng xếp trên; khớp đầu số (pre) xếp dưới, tối đa PREMAX */
export function preFilter<T>(items: T[], toks: string[], hit: (x: T, t: string) => boolean, pre: (x: T, t: string) => boolean) {
  const loose = new Set(toks.filter((t) => /^\d+$/.test(t) && !items.some((x) => hit(x, t))));
  const ok = items.filter((x) => toks.every((t) => hit(x, t) || (loose.has(t) && pre(x, t))));
  const isPre = (x: T) => !toks.every((t) => hit(x, t));
  const ex = ok.filter((x) => !isPre(x)), pr = ok.filter(isPre).slice(0, PREMAX);
  return { list: [...ex, ...pr], pre: new Set(pr) };
}
/* mọi tổ hợp giá trị theo thứ tự (gồm cả tổ hợp chưa có SKU) */
export const combos = (p: Product) =>
  attrs(p).reduce<string[][]>((acc, a) => acc.flatMap((s) => natural(a.values).map((v) => [...s, v])), [[]]).map((x) => x.join('-'));

/* SCH-02 / VAR-05: gõ "bu long m8 30 inox" → các từ là thông số + các loại khớp đủ; mã loại gõ đúng thì ưu tiên */
export function specMatch(p: Product, code: string) {
  const keys = Object.keys(p.variants?.stock ?? {}), up = code.trim().toUpperCase();
  /* O-1: từ số chưa khớp đúng loại nào thì giữ lại nếu khớp đầu số ("b 5" → ô lọc hộp chọn loại nhận "b 5", không rơi mất "5"); chỉ khớp đúng mới thêm thẳng */
  const specs = specToks(code).filter((t) => keys.some((k) => specHit(p, k, t)) || keys.some((k) => specPre(p, k, t)));
  const exact = specs.every((t) => keys.some((k) => specHit(p, k, t)));
  let hits = keys.filter((k) => skuOf(p, k) === up);
  if (!hits.length && specs.length && exact) hits = keys.filter((k) => specs.every((t) => specHit(p, k, t)));
  return { specs, hits };
}

/* CNT-13 */
export const noteMatch = (n: Note, l: { pid: string; vid: string | null }) =>
  n.pid === l.pid && (n.vid ? n.vid === l.vid : n.at ? vparts(l.vid)[n.at.i] === n.at.v : true);
export const noteKey = (n: Pick<Note, 'pid' | 'vid' | 'at'>) => n.pid + '|' + (n.vid ?? (n.at ? `${n.at.i}=${n.at.v}` : '*'));
export const noteRank = (n: Note) => (n.vid ? 0 : n.at ? 1 : 2);
export function noteScope(n: Pick<Note, 'pid' | 'vid' | 'at'>) {
  const p = byId(n.pid);
  if (n.vid) return 'chỉ loại ' + vn(p, n.vid);
  if (n.at) { const a = attrs(p)[n.at.i]; return `mọi loại ${a.label} = ${lab(a, n.at.v)}`; }
  return 'mọi loại';
}

/* chỉ dòng hàng có ít nhất một hàng nhiều loại (có thuộc tính) mới lập được bảng giá */
const inTable = (p: Product) => !!p.variants && p.st !== 'luu' && attrs(p).length > 0;
export const priceLines = () => [...new Set(products.filter(inTable).map((p) => p.line).filter(Boolean) as string[])];
/* Lát P (DUYỆT WIREFRAME Bán hàng · Lát P, 2026-10-18): hàng cùng Dòng hàng CÓ CÙNG BỘ THUỘC TÍNH (so được) / khác bộ (không so được, phải báo).
   Thương hiệu là chip ảo lấy từ trường brand: dữ liệu mỗi hãng vẫn là một hàng riêng. Hộp chọn loại (Cả dòng hàng) và Bảng giá dùng chung các hàm này */
export const sigOf = (p: Product) => attrs(p).map((a) => a.key).join('|');
export const brandOf = (p: Product) => p.brand || p.name;
export const lineOf = (p: Product) => (p.line ? products.filter((x) => x.line === p.line && inTable(x)) : []);
export const mates = (p: Product) => lineOf(p).filter((x) => sigOf(x) === sigOf(p));
/* POS đợt 24/10 · cột / chip "Hàng" (Cả dòng hàng): chỉ chữ phân biệt giữa các hàng (bỏ chữ chung của cả dòng), khác hãng thì ghép hãng.
   C-1: chỉ khác hãng → tên hãng · C-2: trùng cả tên lẫn hãng → Mã SP · hangCut tối đa 18 ký tự (title = tên đầy đủ) */
export function hangLab(p: Product, ms: Product[]) {
  const w = (x: Product) => x.name.split(/\s+/).filter(Boolean), common = new Set(w(ms[0] ?? p).map(norm).filter((t) => ms.every((m) => w(m).map(norm).includes(t))));
  let rest = w(p).filter((t) => !common.has(norm(t))).join(' ');
  const cnt: Record<string, number> = {}; let top = '';
  for (const m of ms) { const b = m.brand || ''; cnt[b] = (cnt[b] ?? 0) + 1; if (!(top in cnt) || cnt[b] > cnt[top]) top = b; }
  if (p.brand && !norm(rest).includes(norm(p.brand)) && (p.brand !== top || !rest)) rest += (rest ? ' · ' : '') + p.brand;
  return !rest || ms.some((m) => m !== p && m.name === p.name && (m.brand || '') === (p.brand || '')) ? p.code : rest;
}
export const hangCut = (t: string) => (t.length > 18 ? t.slice(0, 17) + '…' : t);
export const mateWord = (ms: Product[]) => (ms.every((m) => norm(hangLab(m, ms)) === norm(m.brand || '')) ? 'hãng' : 'hàng');
export const misfits = (p: Product) => lineOf(p).filter((x) => sigOf(x) !== sigOf(p));
/* giá trị của loại k theo thứ tự thuộc tính của hàng gốc p0 (hàng cùng dòng có thể xếp thuộc tính khác thứ tự) */
export const valsAs = (p0: Product, p: Product, k: string) => { const A = attrs(p), ps = vparts(k); return attrs(p0).map((a) => ps[A.findIndex((x) => x.key === a.key)] ?? ''); };
/* ★: rẻ nhất trong các hãng có cùng thông số và cùng đơn vị bán (≥ 2 hãng); trả tập 'pid|k' */
export function stars(items: { p: Product; k: string; v: string[] }[], group: string) {
  const by: Record<string, { id: string; price: number }[]> = {};
  for (const it of items) (by[it.v.join('|') + '#' + it.p.saleUnit] ??= []).push({ id: it.p.id + '|' + it.k, price: groupPrice(it.p, it.k, group, 1).price });
  const out = new Set<string>();
  for (const a of Object.values(by)) if (new Set(a.map((x) => x.id.split('|')[0])).size > 1) { const mn = Math.min(...a.map((x) => x.price)); a.forEach((x) => { if (x.price === mn) out.add(x.id); }); }
  return out;
}

/* Lát P · P-3: bảng giá / bộ so giá. Mỗi thương hiệu (hàng cùng dòng) một cột, thuộc tính xếp theo hàng ngang.
   Dòng hàng: hàng của bảng = tổ hợp thuộc tính 1–2 (thuộc tính 3 = chip lọc f3); khối = thuộc tính ax (mặc định thuộc tính nhiều giá trị hơn).
   Bộ so giá: hàng = dòng hàng × giá trị thuộc tính chung (Co Ø21, Tê Ø21), khối = dòng hàng.
   ★ = rẻ nhất trong hàng, chỉ so hãng cùng đơn vị bán (B3). Ô nhóm "—" (chưa có giá nhóm đó) bỏ trống. Hàng khác bộ thuộc tính → bad (không ẩn im lặng)
   Lát P2 (DUYỆT WIREFRAME Bán hàng · Lát P2, 2026-10-19): thuộc tính 3 mặc định nằm trong hàng (f3 = null = Tất cả; chọn giá trị = lọc).
   sp = khoá thuộc tính tách cột con trong mỗi hãng ('' = không tách; undefined = tự: 1 hãng → tách thuộc tính cuối nếu vừa); chỉ khi số hãng × số giá trị ≤ SPMAX.
   ★ chỉ so trong cùng cột con. ord = thứ tự cột nhãn bên trái (khối trước). */
export const SPMAX = 8;
export type PCell = { pid: string; vid: string; price: number; stock: number; unit: string; star?: boolean; from?: boolean; sv?: string | null };
export type PRow = { vals: string[]; grp: string; cells: (PCell | null)[] };
export type PCol = { pid?: string; brand: string; name?: string; unit?: string; sv?: string | null; svl?: string };
export type PSrc = { line: string } | { set: { n: string; lines: string[] } };
export type PSp = { key: string; label: string; n: number; ok: boolean };
export type PTab = { kind: 'line' | 'set'; title: string; A: { key?: string; label: string; pre?: string }[]; ord: number[]; ax: number; third: Attr | null; f3s: string[]; f3: string | null; sps: PSp[]; sp: Attr | null;
  unit: string; cols: PCol[]; rows: PRow[]; mixed: boolean; bad: { name: string; why: string }[]; why: string; key?: Attr };
const nat2 = (a: string, b: string) => a.localeCompare(b, 'vi', { numeric: true });
const valOf = (p: Product, k: string, key?: string) => vparts(k)[attrs(p).findIndex((a) => a.key === key)];
const lineProds = (l: string) => products.filter((p) => p.line === l && inTable(p));
function starRows(rows: PRow[]) {
  for (const r of rows) {
    const by: Record<string, PCell[]> = {};
    r.cells.forEach((c) => { if (c) (by[c.unit + '|' + (c.sv ?? '')] ??= []).push(c); });
    for (const cs of Object.values(by)) if (cs.length > 1) { const mn = Math.min(...cs.map((c) => c.price)); cs.forEach((c) => { c.star = c.price === mn; }); }
  }
}
const cellOf = (p: Product, k: string, g: string): PCell | null => (isNa(p, 0, g) ? null : { pid: p.id, vid: k, price: groupPrice(p, k, g, 1).price, stock: p.variants!.stock[k], unit: p.saleUnit });
/* thuộc tính chung của các dòng (khoá, theo thứ tự ở dòng đầu); null = không có. Dòng chưa có hàng thì bỏ qua (T-3) */
/* O-5 (DUYỆT WIREFRAME Hàng hoá · O-1…O-5, 2026-10-26): Bộ so giá không bắt Chủ tự nhớ — gợi ý bộ (dòng chung thuộc tính + cùng nhóm hàng cấp 1),
   chặn trùng tập dòng, gộp khi bộ mới chứa trọn bộ cũ, tên tự gợi ý */
type CSet = { n: string; lines: string[] };
const catRoot = (id: string) => { const has = (c: { id: string; children?: typeof cats }): boolean => c.id === id || (c.children ?? []).some(has); return cats.find(has)?.id ?? ''; };
export const lineRoot = (l: string) => { const p = lineProds(l)[0]; return p ? catRoot(p.cat) : ''; };
export const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
export const setOf = (sets: CSet[], lines: string[]) => sets.find((x) => sameSet(x.lines, lines));
export const setIn = (sets: CSet[], lines: string[]) => sets.find((x) => x.lines.length < lines.length && x.lines.every((l) => lines.includes(l)));
export function sugName(lines: string[]) {
  const w = lines[0].split(/\s+/).filter((t) => !/^\d/.test(t) && lines.every((l) => norm(l).split(/\s+/).includes(norm(t)))), k = setKey(lines);
  return (w.join(' ') || lines[0]) + (k ? ' · ' + k.label.replace(/ \(.*\)$/, '') : '');
}
export const sugId = (lines: string[]) => [...lines].sort().join('|');
export function setSug(sets: CSet[], skip: string[] = []) {
  const ls = priceLines().filter((l) => lineProds(l).length), used = new Set<string>(), out: { lines: string[]; n: string; k: Attr; sub?: CSet }[] = [];
  for (const a of ls) {
    if (used.has(a)) continue;
    const g = [a, ...ls.filter((b) => b !== a && !used.has(b) && lineRoot(a) === lineRoot(b) && setKey([a, b]))], k = g.length > 1 ? setKey(g) : null;
    if (!k) continue;
    g.forEach((x) => used.add(x));
    if (setOf(sets, g) || skip.includes(sugId(g))) continue;
    out.push({ lines: g, n: sugName(g), k, sub: setIn(sets, g) });
  }
  return out;
}
export function setKey(lines: string[]) {
  const ps = lines.flatMap(lineProds); if (!ps.length) return null;
  return attrs(ps[0]).find((a) => ps.every((p) => attrs(p).some((x) => x.key === a.key))) ?? null;
}
export function prlTable(src: PSrc, g: string, o: { ax?: number | null; f3?: string | null; sp?: string } = {}): PTab | null {
  if ('set' in src) {
    const st = src.set, key = setKey(st.lines), brands: string[] = [], rows: PRow[] = [];
    const empty: PTab = { kind: 'set', title: st.n, A: [], ord: [0, 1], ax: 0, third: null, f3s: [], f3: null, sps: [], sp: null, unit: '', cols: [], rows: [], mixed: false, why: '', bad: st.lines.map((l) => ({ name: l, why: 'không có thuộc tính chung với các dòng khác' })) };
    if (!key) return empty;
    st.lines.forEach((l) => lineProds(l).forEach((p) => { if (!brands.includes(brandOf(p))) brands.push(brandOf(p)); }));
    for (const l of st.lines) {
      const ps = lineProds(l), vs = [...new Set(ps.flatMap((p) => Object.keys(p.variants?.stock ?? {}).map((k) => valOf(p, k, key.key))))].filter(Boolean).sort(nat2);
      for (const v of vs) rows.push({ grp: l, vals: [l, v], cells: brands.map((bn) => {
        const p = ps.find((x) => brandOf(x) === bn); if (!p) return null;
        const cs = Object.keys(p.variants?.stock ?? {}).filter((k) => valOf(p, k, key.key) === v).map((k) => cellOf(p, k, g)).filter((c): c is PCell => !!c).sort((a, b) => a.price - b.price);
        return cs[0] ? { ...cs[0], from: cs.length > 1 } : null;
      }) });
    }
    starRows(rows);
    const units = new Set(rows.flatMap((r) => r.cells.filter(Boolean).map((c) => c!.unit)));
    return { ...empty, A: [{ label: 'Dòng hàng' }, key], key, cols: brands.map((bn) => ({ brand: bn })), rows, bad: [], mixed: units.size > 1, unit: units.size === 1 ? [...units][0] : '' };
  }
  const ps = lineProds(src.line); if (!ps.length) return null;
  const cnt: Record<string, number> = {}; ps.forEach((p) => { cnt[sigOf(p)] = (cnt[sigOf(p)] ?? 0) + 1; });
  const sig = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0], ok = ps.filter((p) => sigOf(p) === sig);
  const A = attrs(ok[0]), vset = (a: Attr) => [...new Set(ok.flatMap((p) => Object.keys(p.variants!.stock).map((k) => valOf(p, k, a.key))))].sort(nat2);
  const sps: PSp[] = A.length > 1 ? A.map((a) => { const n = vset(a).length; return { key: a.key ?? '', label: a.label, n, ok: ok.length * n <= SPMAX }; }) : [];
  const spk = o.sp !== undefined ? o.sp : ok.length === 1 && sps.at(-1)?.ok ? sps.at(-1)!.key : '';
  const spA = A.find((a) => a.key === spk && sps.some((x) => x.key === spk && x.ok)) ?? null;
  const rest = A.filter((a) => a !== spA), RA = rest.slice(0, 2), third = rest[2] ?? null;
  const nv = RA.map((a) => vset(a).length);
  const ax = o.ax != null && o.ax < RA.length ? o.ax : RA.length > 1 && nv[1] > nv[0] ? 1 : 0;
  const f3s = third ? vset(third) : [], f3 = third && o.f3 && f3s.includes(o.f3) ? o.f3 : null;
  const RV = third && f3 == null ? [...RA, third] : RA, svs: (string | null)[] = spA ? vset(spA) : [null];
  const cols: PCol[] = [], cix: Record<string, number> = {}, by: Record<string, PRow> = {};
  ok.forEach((p) => svs.forEach((v) => {
    if (v != null && !Object.keys(p.variants!.stock).some((k) => valOf(p, k, spA!.key) === v)) return;
    cix[p.id + '|' + v] = cols.length; cols.push({ pid: p.id, brand: brandOf(p), name: p.name, unit: p.saleUnit, sv: v, svl: v == null ? '' : lab(spA!, v) });
  }));
  ok.forEach((p) => Object.keys(p.variants!.stock).forEach((k) => {
    if (third && f3 != null && valOf(p, k, third.key) !== f3) return;
    const vals = RV.map((a) => valOf(p, k, a.key)), rk = vals.join('|'), sv = spA ? valOf(p, k, spA.key) : null, c = cellOf(p, k, g);
    (by[rk] ??= { vals, grp: '', cells: cols.map(() => null) }).cells[cix[p.id + '|' + sv]] = c && { ...c, sv };
  }));
  const ord = RA.length > 1 ? [ax, 1 - ax] : [0]; if (RV.length > 2) ord.push(2);
  const rows = Object.values(by).filter((r) => r.cells.some(Boolean)).map((r) => ({ ...r, grp: r.vals[ax] }))
    .sort((a, b) => { for (const i of ord) { const d = nat2(a.vals[i], b.vals[i]); if (d) return d; } return 0; });
  starRows(rows);
  const mixed = ok.some((p) => p.saleUnit !== ok[0].saleUnit);
  return { kind: 'line', title: src.line, A: RV, ord, ax, third, f3s, f3, sps, sp: spA, unit: mixed ? '' : ok[0].saleUnit, mixed, cols, rows,
    bad: ps.filter((p) => sigOf(p) !== sig).map((p) => ({ name: p.name, why: attrs(p).map((a) => a.label).join(' × ') })), why: A.map((a) => a.label).join(' × ') };
}
