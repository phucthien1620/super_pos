/* Hàng hoá (ITM-01..22, VAR-08, INV-05/14, CAT-01..06, PNS): logic không phụ thuộc giao diện.
   Wireframe duyệt 2026-10-08: docs/wireframes/hang-hoa.html. Dữ liệu là kho hàng dùng chung với POS (data/mock.ts):
   sửa ở đây là sửa thẳng đối tượng hàng, POS thấy ngay. Bản thật lưu ở backend (kiểm quyền ở backend). */
import { parseMoney } from '../ui/NumInput';
import { attrDefs, catVer, cats, pinned, products, reprint, shop } from '../data/mock';
import { GO } from './go';
import { cf, ccPct } from './cc';
import { codeOf, codeSugs, normVal } from './codes';
import { barsOf, codeHit, noBare, noOf, noStarts } from './bars';
import { baseOf, costOf, fmt, GM, isNa, kidsOf, r100, r3, skuOf } from './pricing';
import { match, norm, tokens, viCmp } from './search';
import type { AttrDef, Category, PinnedSet, Product, Role, Xe } from './types';
import { lunarYear, lunarYearOf } from './lunar';
import { prioLive } from './prio';
import { vparts } from './variant';
import { sameWar } from './war';
import { fmtSz, parseSz, review, splitQ, szHit, szOf, szOk, type Cond, type Khuon } from './size';
import { lab } from './attr';
import { needMix } from './combo';
import { nccNewer } from './tgc';
import { kgMiss, kgParse, kgTxt } from './kg';

export const ROLES: Record<Role, string> = { chu: 'Chủ', nha: 'Người nhà', nv: 'Nhân viên' };
export const ST = { ban: 'Đang bán', cho: 'Chờ duyệt', ngung: 'Ngừng bán', luu: 'Lưu trữ', tam: 'Mua ngoài (tạm)', ncc: 'Chưa bán (NCC có)' } as const; /* BH-4 · HHD-1 */
export type St = keyof typeof ST;
export const UNITS = ['cái', 'con', 'cây', 'bịch', 'hộp', 'thùng', 'bó', 'cuộn', 'mét', 'kg', 'lon', 'bộ', 'tấm', 'lít', 'gói', 'vỉ', 'chục'];
export const uniq = <T,>(a: T[]) => [...new Set(a)];
export const nat = (a: string[]) => [...a].sort(viCmp);
export const money = (v: string) => parseMoney(String(v)) || 0; /* SO-1: hiểu cả 70k / 1,2tr */
const clone = <T,>(x: T): T => structuredClone(x);

/* phần dữ liệu riêng của Hàng hoá (bản thật ở backend): nhóm giá, dòng hàng rỗng, phiếu điều chỉnh tồn, nhật ký vốn cố định */
export const HH = {
  /* ITM-17: danh sách nhóm giá của cửa hàng + hệ số GỢI Ý (không tự áp) */
  groups: Object.entries(GM).filter(([g]) => g !== 'Lẻ').map(([n, k]) => ({ n, k })),
  lines: [] as string[],
  adj: [] as { no: string; at: string; by: string; why: string; lines: { n: string; o: number; v: number }[] }[],
  clog: [] as { pid: string; k?: string | null; o: number; v: number; by: string; at: string }[],
};
export const GR = () => HH.groups.map((g) => g.n);
/* POS: nhóm giá của cửa hàng (Lẻ là giá gốc, luôn đứng đầu) */
export const GRA = () => ['Lẻ', ...GR().filter((n) => n !== 'Lẻ')];
export const grK = (g: string) => HH.groups.find((x) => x.n === g)?.k ?? 1;
export const P = (id: string) => products.find((p) => p.id === id);
export const def = (k?: string) => attrDefs.find((a) => a.key === k);
/* thuộc tính của hàng chưa khai ở "Thuộc tính dùng chung" (hàng tạo qua file / API): dùng tên + giá trị ngay trên hàng, không trắng màn hồ sơ */
export const defOf = (a: { key?: string; label: string; pre?: string; values: string[]; codes?: Record<string, string> }): AttrDef => def(a.key) ?? { key: a.key ?? a.label, label: a.label, pre: a.pre, codes: a.codes, values: [...a.values] };

/* ---------- loại (VAR-08): loại có thật = khoá trong variants.stock ---------- */
export const vsort = (ks: string[]) => [...ks].sort((a, b) => {
  const x = vparts(a), y = vparts(b);
  for (let i = 0; i < x.length; i++) { const c = viCmp(String(x[i]), String(y[i])); if (c) return c; }
  return 0;
});
export const vkeys = (p: Product) => vsort(Object.keys(p.variants?.stock ?? {}));
export function syncVals(p: Product) { p.variants?.attrs.forEach((a, i) => { a.values = nat(uniq(Object.keys(p.variants!.stock).map((k) => vparts(k)[i]))); }); }
export const emptyKs = (p: Product) => (p.variants ? Object.keys(p.variants.stock).filter((k) => !p.variants!.stock[k] && !p.variants!.price[k]) : []);
export const stockSum = (p: Product) => (p.variants ? Object.values(p.variants.stock).reduce((a, b) => a + b, 0) : p.stock);
export const vnE = (p: Product, k: string) => vparts(k).map((v, i) => lab(p.variants?.attrs[i], v)).join('/');
export const skuE = (p: Product, k: string) => [p.code, ...vparts(k).map((v, i) => codeOf(p.variants?.attrs[i] ?? { values: [] }, v))].join('-');
export const priced = (p: Product) => Object.keys(p.variants!.price).filter((k) => p.variants!.price[k] && p.variants!.stock[k] !== undefined);
export function priceTxt(p: Product) {
  if (!p.variants) return p.base ? fmt(p.base) + 'đ' : '—';
  const v = Object.keys(p.variants.stock).map((k) => p.variants!.price[k]).filter(Boolean);
  return v.length ? fmt(Math.min(...v)) + '–' + fmt(Math.max(...v)) + 'đ' : 'chưa đặt giá';
}

/* ---------- nhóm hàng (CAT): cây tối đa 3 cấp, hàng chỉ ở nhóm lá ---------- */
export type Flat = { c: Category; d: number; par: Category | null };
export function flat(list: Category[] = cats, d = 1, par: Category | null = null, out: Flat[] = []) {
  for (const c of list) { out.push({ c, d, par }); flat(c.children ?? [], d + 1, c, out); }
  return out;
}
const find = (id: string, list: Category[], d: number, par: Category | null): Flat | undefined => {
  for (const c of list) { if (c.id === id) return { c, d, par }; const r = c.children?.length ? find(id, c.children, d + 1, c) : undefined; if (r) return r; }
};
export const catOf = (id: string) => find(id, cats, 1, null); /* tìm thẳng trên cây, không dựng mảng flat() mỗi lần (gọi nhiều lần mỗi dòng bảng) */
export const isLeaf = (c: Category) => !c.children?.length;
/* A6: hàng mới mặc định vào nhóm "Chưa phân loại" (mã khac, máy chủ luôn giữ nhóm này) nếu nhóm còn là nhóm lá */
export const defCat = () => { const c = catOf('khac'); return c && isLeaf(c.c) ? 'khac' : ''; };
export const branch = (c: Category): string[] => [c.id, ...(c.children ?? []).flatMap(branch)];
export const pathOf = (id: string) => { const a: string[] = []; let x = catOf(id); while (x) { a.unshift(x.c.name); x = x.par ? catOf(x.par.id) : undefined; } return a.join(' › '); };
export const lastOf = (id: string) => pathOf(id).split(' › ').pop() ?? '';
export const inCat = (id: string, all: boolean) => { const c = catOf(id)?.c; if (!c) return []; const ids = all ? branch(c) : [id]; return products.filter((p) => p.st !== 'luu' && ids.includes(p.cat)); };
/* lỗi 2026-11-19 (màn Nhóm hàng vào / ra trễ ~3 s, 525 nhóm × 13.000 hàng): đếm hàng theo nhóm MỘT lượt; số của nhánh = cộng các nhóm trong branch */
export const catCount = (ok: (p: Product) => boolean = () => true) => { const m = new Map<string, number>(); for (const p of products) if (p.st !== 'luu' && ok(p)) m.set(p.cat, (m.get(p.cat) ?? 0) + 1); return m; };
export const nOf = (m: Map<string, number>, c: Category, all = true) => (all ? branch(c) : [c.id]).reduce((a, id) => a + (m.get(id) ?? 0), 0);
export const height = (c: Category): number => 1 + Math.max(0, ...(c.children ?? []).map(height));
/* CAT-05 kế thừa: hàng → nhóm gần nhất đi lên → cửa hàng */
export function inherit(catId: string, k: 'cost' | 'war' | 'pre' | 'warN'): { v: string; from: string } {
  let x = catOf(catId);
  while (x) { const v = x.c.cfg?.[k]; if (v) return { v, from: x.c.name }; x = x.par ? catOf(x.par.id) : undefined; }
  return { v: k === 'pre' || k === 'warN' ? '' : shop[k], from: 'cửa hàng' };
}
/* Kích thước: khuôn của nhóm gần nhất đi lên (nhóm con không đặt riêng = theo nhóm cha); không có = lọc theo vị trí số */
export function khuonOf(catId: string): { k: Khuon | null; from: string } {
  let x = catOf(catId);
  while (x) { const v = x.c.cfg?.sz; if (v?.k?.length) return { k: v, from: x.c.name }; x = x.par ? catOf(x.par.id) : undefined; }
  return { k: null, from: '' };
}
/* lỗi 2026-11-19: pathOf từng nhóm dựng lại cả cây (400 nhóm lá × 525 nhóm) cho MỖI ô Nhóm trong bảng → cuộn Hàng hoá treo vài giây. Dựng cây một lần, tra bảng */
const catRows = () => {
  const f = flat(), m = new Map(f.map((x) => [x.c.id, x]));
  const pa = (id: string) => { const a: string[] = []; for (let x = m.get(id); x; x = x.par ? m.get(x.par.id) : undefined) a.unshift(x.c.name); return a.join(' › '); };
  return { f, pa };
};
export const leafItems = () => { const { f, pa } = catRows(); return f.filter((x) => isLeaf(x.c)).map((x) => ({ v: x.c.id, t: x.c.name, s: x.par ? pa(x.par.id) : '' })); };
export const catItems = () => { const { f, pa } = catRows(); return f.map((x) => ({ v: x.c.id, t: x.c.name, s: x.par ? pa(x.par.id) : 'cấp 1' })); };
export function detach(id: string, list: Category[] = cats): Category | null {
  for (let i = 0; i < list.length; i++) { if (list[i].id === id) return list.splice(i, 1)[0]; const r = detach(id, list[i].children ?? []); if (r) return r; }
  return null;
}
export const brands = () => nat(uniq(products.map((p) => p.brand).filter(Boolean)));
export const allLines = () => nat(uniq([...products.map((p) => p.line).filter(Boolean) as string[], ...HH.lines]));
export const lineProds = (l: string) => products.filter((p) => p.line === l && p.st !== 'luu');
/* người dùng 2026-11-28: "Cái" / "cái" hiện hai dòng → gộp không phân biệt hoa thường, giữ cách viết nhiều hàng dùng nhất (bằng nhau: chữ thường) */
export const unitItems = () => {
  const c = new Map<string, Map<string, number>>();
  for (const n of [...UNITS, ...products.flatMap((p) => p.units.map((u) => u.n))]) { const t = n.trim(), k = t.toLowerCase(); if (!k) continue; const m = c.get(k) ?? new Map<string, number>(); m.set(t, (m.get(t) ?? 0) + 1); c.set(k, m); }
  return [...c.entries()].map(([k, m]) => { const n = [...m.entries()].sort((a, b) => b[1] - a[1] || +(a[0] !== k) - +(b[0] !== k))[0][0]; return { v: n, t: n }; });
};

/* ITM-03 chống trùng: tên giống > 70% (bigram Dice; bản thật dùng pg_trgm) */
export function sim(a: string, b: string) {
  const g = (s: string) => { s = ' ' + norm(s).replace(/\s+/g, ' ') + ' '; const o: string[] = []; for (let i = 0; i < s.length - 1; i++) o.push(s.slice(i, i + 2)); return o; };
  const x = g(a), yy = g(b), ny = yy.length;
  let n = 0;
  for (const t of x) { const i = yy.indexOf(t); if (i > -1) { n++; yy.splice(i, 1); } }
  return (2 * n) / (x.length + ny || 1);
}
export const dupOf = (name: string, self = '') => products.filter((p) => p.id !== self && name.trim() && sim(p.name, name) > 0.7)
  .map((p) => ({ p, s: sim(p.name, name) })).sort((a, b) => b.s - a.s)[0];
/* Lát 0 · 0-4: Mã SP gợi nhớ ≤ 8 ký tự từ tên (+ thương hiệu), bỏ mã hàng khác đã dùng (self = hàng đang sửa) */
export const usedCodes = (self = '') => products.filter((p) => p.id !== self).map((p) => p.code);
export const codeSugsOf = (n: string, brand?: string, self = '') => codeSugs(n, brand, usedCodes(self));
export const autoCode = (n: string, brand?: string, self = '') => codeSugsOf(n, brand, self)[0] || 'tự sinh';

/* ---------- vốn (ITM-19): BQ / CĐ; giá nhóm (ITM-17); bảng giá đơn vị × nhóm (ITM-18) ---------- */
export const cmOf = (p: Product) => (p.costMode || inherit(p.cat || 'khac', 'cost').v) as 'bq' | 'cd';
/* combo (bán kèm, hoặc trộn sẵn chưa có vốn riêng) lấy vốn từ thành phần → chỉ "chưa có vốn" khi có thành phần chưa có vốn */
/* CB-2 C4: thành phần chưa có vốn của công thức (để ghi tên + mở hồ sơ) */
export const noCostKids = (p: Product): Product[] => (p.cb && (!p.cb.pack || p.costFix == null) ? kidsOf(p).filter((x) => x.c && noCost(x.c)).map((x) => x.c) : []);
export const noCost = (p: Product): boolean => {
  const ks = p.cb && (!p.cb.pack || p.costFix == null) ? kidsOf(p) : [];
  return ks.length ? ks.some((x) => !x.c || noCost(x.c)) : p.costR === 0 && p.costFix == null && !(p.variants?.cost && Object.keys(p.variants.cost).length);
};
export const noPrice = (p: Product) => (p.variants ? !Object.keys(p.variants.price).some((k) => p.variants!.price[k] && p.variants!.stock[k] !== undefined) : !p.base);
export const laiOf = (p: Product, k: string | null) => { const b = baseOf(p, k), c = costOf(p, k); return b && c ? Math.round(((b - c) * 100) / c) : null; };
export function rangeTxt(a: (number | null)[], f: (x: number) => string) {
  const b = a.filter((x): x is number => x != null);
  if (!b.length) return '—';
  const lo = Math.min(...b), hi = Math.max(...b);
  return lo === hi ? f(lo) : f(lo) + '–' + f(hi);
}
/* P23 (bước 5): vốn, lãi ở Hàng hoá hiện mã chữ; Alt+V hiện số 30 giây */
export const vonTxt = (p: Product) => (noCost(p) ? '—' : !p.variants ? cf(costOf(p, null)) : rangeTxt(priced(p).map((k) => costOf(p, k)), cf));
export const laiTxt = (p: Product, k: string | null = null) => (noCost(p) ? '—' : !p.variants || k ? (laiOf(p, k) == null ? '—' : ccPct(laiOf(p, k)!)) : rangeTxt(priced(p).map((x) => laiOf(p, x)), ccPct));
export const pGroups = (p: Product) => GR().filter((g) => p.gp?.[g]);
/* giá nhóm ở đơn vị chính (theo hệ số gợi ý của danh sách nhóm, không phải GM cố định) */
export function gpMain(p: Product, g: string, k: string | null) {
  const b = baseOf(p, k) || 0;
  if (g === 'Lẻ') return b;
  const x = p.gp?.[g];
  if (!x) return null;
  if (!p.variants && x.p != null) return x.p;
  if (x.pct != null) return r100(b * (1 - x.pct / 100));
  return r100(b * grK(g));
}
export const gpSet = (p: Product, g: string) => { const x = p.gp?.[g]; return !!x && (p.variants ? x.pct != null : x.p != null); };
export const gpTxt = (p: Product, g: string) => { const x = p.gp?.[g]; if (!x) return '—'; return p.variants ? (x.pct != null ? '−' + x.pct + '%' : 'theo hệ số') : fmt(gpMain(p, g, null) ?? 0); };
/* ITM-18 giá một đơn vị theo nhóm: v, auto (ô trống, máy tính), fb (hàng không có nhóm → giá lẻ) */
/* ô "—" (isNa): v = giá POS tính (giá lẻ của đơn vị), na = true */
export function unitPx(p: Product, i: number, g: string, k: string | null): { v: number; auto?: boolean; fb?: boolean; na?: boolean } {
  const u = p.units[i], b = baseOf(p, k) || 0;
  if (isNa(p, i, g)) return { v: g === 'Lẻ' ? (p.variants ? r100(b * u.f) : Math.round(b * u.f)) : unitPx(p, i, 'Lẻ', k).v, na: true };
  if (!i) { const m = gpMain(p, g, k); return { v: m ?? b, auto: g !== 'Lẻ' && !gpSet(p, g), fb: m == null }; }
  const le = p.variants ? r100(b * u.f * (1 - (u.disc ?? 0) / 100)) : u.fixed || Math.round(b * u.f), leAuto = p.variants ? u.disc == null : !u.fixed;
  if (g === 'Lẻ') return { v: le, auto: leAuto };
  if (!p.gp?.[g]) return { v: le, auto: leAuto, fb: true };
  if (!p.variants && u.gp?.[g]) return { v: u.gp[g] };
  if (p.variants && u.gd?.[g] != null) return { v: r100(b * u.f * (1 - u.gd[g] / 100)) };
  if (isNa(p, 0, g)) return { v: le, auto: leAuto, fb: true }; /* đơn vị chính "—": đơn vị khác tự tính theo giá lẻ */
  const m = gpMain(p, g, k);
  return { v: r100(le * (b && m != null ? m / b : 1)), auto: true };
}
/* chuyển sang CĐ: lấy vốn hiện tại làm giá khởi đầu; chọn đúng giá trị nhóm = theo nhóm (ITM-22) */
export function toCd(p: Product) {
  if (p.variants) { const c = (p.variants.cost ??= {}); for (const k of Object.keys(p.variants.price)) if (c[k] == null && p.variants.price[k] && p.costR) c[k] = r100(p.variants.price[k] * p.costR); }
  else if (p.costFix == null && !noCost(p)) p.costFix = costOf(p, null);
  p.costMode = inherit(p.cat || 'khac', 'cost').v === 'cd' ? '' : 'cd';
}
/* DV-4 điều kiện BH riêng đang áp (giống máy chủ catalog.eff_wn): ghi riêng của hàng → nhóm gần nhất đi lên → '' */
export const effWn = (p: Product) => (p.warNoteOwn ? p.warNote ?? '' : inherit(p.cat || 'khac', 'warN').v);
/* BH-5 phí xe gửi NCC: riêng hàng → nhóm gần nhất đi lên (cfg.xe) → không thu */
export function xeInh(catId: string): { v: Xe; from: string } {
  let x = catOf(catId);
  while (x) { const v = x.c.cfg?.xe; if (v) return { v, from: x.c.name }; x = x.par ? catOf(x.par.id) : undefined; }
  return { v: {}, from: '' };
}
export const effXe = (p: Product): Xe => (p.xe != null ? p.xe : xeInh(p.cat || 'khac').v);
export const xeTxt = (v: Xe, long = false) => (v.d || v.s ? `${long ? 'phí xe NCC đổi ' : 'đổi '}${fmt(v.d ?? 0)} / ${long ? 'NCC sửa ' : 'sửa '}${fmt(v.s ?? 0)}` : 'không thu');
export const effWar = (p: Product) => (p.warrantyOwn ? p.warranty : inherit(p.cat || 'khac', 'war').v);
export function flagsOf(p: Product) {
  const a: string[] = [], rz = emptyKs(p).length;
  if (p.st === 'cho') a.push('Chờ duyệt' + (p.by ? ` (${p.by})` : '')); else if (p.st && p.st !== 'ban') a.push(ST[p.st]);
  if (noCost(p)) { const ks = noCostKids(p); a.push('chưa có vốn' + (ks.length ? ': ' + ks.map((c) => c.name).join(', ') : '')); } /* CB-2 C4 */
  if (noPrice(p)) a.push('chưa có giá');
  /* HHM-1 B4: đơn vị phụ chưa có giá (không giá riêng / % giảm / giá nhóm / "= giá × hệ số") — hàng nhiều loại có đơn vị riêng từng loại: xem ở loại */
  const nu = p.variants && p.ch?.u === false ? [] : p.units.slice(1).filter((u) => u.f && u.f !== 1 && !u.w && !u.fixed && !u.disc && !u.mul && !Object.values(u.gp ?? {}).some(Boolean)).map((u) => u.n);
  if (nu.length) a.push('chưa có giá ' + nu.join(', '));
  if (rz) a.push(rz + ' loại rỗng');
  return a;
}

/* ---------- danh sách + lọc (ITM-01) ---------- */
/* av: lọc theo thuộc tính dùng chung (H6 "Dùng ở" → Sản phẩm), v = null là mọi giá trị */
export type Filt = { st: 'all' | 'cho' | 'low' | 'tron' | 'rl' /* RL-1 nguồn có cỡ ra lẻ */ | 'tem' | 'nocost' | 'noprice' | 'ngung' | 'luu' | 'tam' | 'cb' | 'incb' | 'gia' | 'nopos' | 'ncc' /* TGC-1 */ | 'nokg' /* CN-1 chưa có cân nặng */ | 'nb' /* HHD-1 đợt 2: Chưa bán (NCC có) */ | 'prio' /* UT-1 C4a có cờ ưu tiên còn hiệu lực */; gm?: number /* HH-6 Giá chưa đổi quá gm tháng */; cat: string; brand: string; line: string; ke?: string; av?: { key: string; v: string | null };
  sz?: Cond[]; szNo?: boolean; szRv?: boolean }; /* Kích thước: lọc so sánh từng số · chỉ hàng chưa có · cần xem lại */
/* Kích thước của hàng + từng loại (loại để trống = theo hàng) */
export const szAll = (p: Product) => (p.variants ? vkeys(p).map((k) => szOf(p, k)) : [p.sz ?? null]);
export const szNoP = (p: Product) => szAll(p).some((v) => !v?.length);
export const szRvP = (p: Product) => { const k = khuonOf(p.cat).k; return szAll(p).some((v) => review(v, k)); };
/* VAR-09 (quy ước B, duyệt 2026-10-11): tối thiểu riêng loại; loại để trống = mức chung của hàng; 0 = loại đó không theo dõi */
export const lowV = (p: Product, k: string) => { if (p.variants?.ov?.[k]?.st) return false; /* HHG-1: loại ngừng / chưa bán không vào Sắp hết */ const m = p.variants?.min?.[k] ?? p.min; return !!m && (p.variants?.stock[k] ?? 0) < m; };
export const lowKs = (p: Product) => (p.variants ? vkeys(p).filter((k) => lowV(p, k)) : []);
export const lowOf = (p: Product) => (p.st === 'ncc' ? false /* HHD-1: chưa bán */ : p.variants ? lowKs(p).length > 0 : !!p.min && p.stock < p.min);
export const avHas = (p: Product, av: NonNullable<Filt['av']>) => { const i = p.variants?.attrs.findIndex((a) => a.key === av.key) ?? -1; return i > -1 && (av.v == null || Object.keys(p.variants!.stock).some((k) => vparts(k)[i] === av.v)); };
/* H2: hàng có dòng Cần in lại tem kệ (đổi giá lẻ) */
/* lỗi 2026-11-19: quét cả danh sách tem cho từng hàng = 13.000 × 13.000 sau nhập file → Hàng hoá treo 3–20 s. Đếm cả danh mục thì dựng temSet() một lần */
export const temSet = () => new Set(reprint.map((x) => x.split('|')[0]));
export const temOf = (p: Product, s?: Set<string>) => p.st !== 'luu' && (s ? s.has(p.id) : reprint.some((x) => x.split('|')[0] === p.id));
export const temAll = () => reprint.map((x) => { const [pid, k] = x.split('|'); return { pid, k: k || null }; }).filter((r) => { const p = P(r.pid); return p && p.st !== 'luu'; });
/* HH-6: số ngày từ mốc ISO tới hôm nay · chữ "8 tháng" / "1 năm 2 tháng" */
export const daysAgo = (iso?: string) => (iso ? Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 864e5)) : null);
export function agoTxt(iso?: string) {
  const n = daysAgo(iso); if (n == null) return '—'; if (n < 1) return 'hôm nay'; if (n < 31) return n + ' ngày';
  const m = Math.floor(n / 30.4); return m < 12 ? m + ' tháng' : Math.floor(m / 12) + ' năm' + (m % 12 ? ' ' + (m % 12) + ' tháng' : '');
}
const DMY = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }); /* VL-1: một bộ định dạng dùng lại (toLocaleDateString tạo mới mỗi lần, chậm khi gọi trăm lần) */
export const dmyOf = (iso?: string) => (iso ? DMY.format(new Date(iso)) : '—');
/* HHG-1 W3: loại đang bán (không Ngừng bán / Chưa bán riêng) — POS, Sắp hết, Cần mua chỉ dùng loại này */
export const vOn = (p: Product, k: string) => !p.variants?.ov?.[k]?.st;
export const vSt = (p: Product, k: string) => p.variants?.ov?.[k]?.st;
export const gdTxt = (p: Product) => (p.pAt ? dmyOf(p.pAt) + ' · ' + agoTxt(p.pAt) + (p.tA?.['']?.[2] && p.tA[''][2] >= p.pAt ? ' · duyệt' : '') : '—'); /* HHG-1: mốc là ngày Đã duyệt giá */
/* HH-6 Xếp theo (máy nhớ): Tên · Mới nhập từ NCC · Mới tạo · Giá lâu chưa đổi (chưa có mốc luôn cuối) */
export type Srt = 'ten' | 'nhap' | 'tao' | 'gia';
export const SRT: [Srt, string][] = [['ten', 'Tên'], ['nhap', 'Mới nhập từ NCC'], ['tao', 'Mới tạo'], ['gia', 'Giá lâu chưa đổi']];
const tOf = (iso?: string) => (iso ? Date.parse(iso) : NaN);
const KC = new WeakMap<Product, [Srt, number]>();
export function sortBy(l: Product[], s: Srt) {
  if (s === 'ten') return l;
  /* HHM-1 A0: mặc định Mới tạo → sắp mỗi lần lọc (20.000 mã): tính khoá một lần mỗi hàng (trước: Date.parse trong hàm so sánh ~ 600.000 lần) */
  const k = s === 'gia' ? (p: Product) => tOf(p.pAt) : s === 'nhap' ? (p: Product) => -tOf(p.inAt) : (p: Product) => -(tOf(p.made) || +(p.no ?? '').replace(/\D/g, '') || 0);
  const d = l.map((p, i) => { let c = KC.get(p); if (!c || c[0] !== s) KC.set(p, (c = [s, k(p)])); return { p, i, x: c[1] }; }); /* nhớ khoá theo hồ sơ (sửa hàng = hồ sơ mới → tính lại) */
  d.sort((a, b) => (Number.isNaN(a.x) ? (Number.isNaN(b.x) ? a.i - b.i : 1) : Number.isNaN(b.x) ? -1 : a.x - b.x || a.i - b.i));
  return d.map((o) => o.p);
}
/* PERF-1: mã hàng là thành phần combo — lập một lần cho cả lượt lọc (trước: mỗi hàng quét lại cả danh mục, 20.000 mã = 400 triệu lần) */
export const cbParts = () => new Set(products.flatMap((b) => b.cb?.items.map((k) => k.pid) ?? []));
/* RL-1 lọc "Có ra lẻ": nguồn của cỡ ra lẻ đang dùng — dựng một lần mỗi phiên bản danh mục (trước dò cả danh mục cho từng hàng: 20.000 mã ≈ 10 giây treo mỗi lần thêm / sửa hàng) */
let RLS: [number, Set<string>] | null = null;
const rlSrc = () => { const v = catVer(); if (!RLS || RLS[0] !== v) RLS = [v, new Set(products.filter((x) => x.cb?.rls && x.st !== 'luu' && x.st !== 'ngung').map((x) => x.cb!.rls!))]; return RLS[1]; };
export function stMatch(p: Product, st: Filt['st'], gm = 6, cbs?: Set<string>, rps?: Set<string>) {
  if (p.svc || p.id === GO) return false; /* DV-12C1: dịch vụ ở tab riêng → không vào danh sách / số đếm chip Sản phẩm (L3) · LV: Hàng gõ tay là món hệ thống */
  return st === 'prio' ? p.st !== 'luu' && prioLive(p) : st === 'nb' ? p.st === 'ncc' : st === 'all' ? p.st !== 'luu' && p.st !== 'tam' && p.st !== 'ngung' && p.st !== 'ncc' /* BH-4: mã tạm ở lọc riêng · HH-6: Đang bán = đang bán + chờ duyệt */
    : st === 'gia' ? (p.st === 'ban' || p.st === 'cho') && !p.svc && ((daysAgo(p.pAt) ?? 1e9) > gm * 30.4) : st === 'nopos' ? !!p.nopos && p.st !== 'luu'
    : st === 'cb' ? !!p.cb && p.st !== 'luu' : st === 'incb' ? !p.cb && p.st !== 'luu' && (cbs ?? cbParts()).has(p.id) /* HH-5a */
    : st === 'low' ? lowOf(p) && !p.cb?.pack /* SX-2: hàng có tồn riêng dưới tối thiểu → Cần trộn (không phải Cần mua) */ : st === 'tron' ? needMix(p) : st === 'rl' ? p.st !== 'luu' && rlSrc().has(p.id) : st === 'tem' ? temOf(p, rps) : st === 'nocost' ? noCost(p) : st === 'ncc' ? p.st !== 'luu' && nccNewer(p) : st === 'noprice' ? noPrice(p) && p.st !== 'luu' : st === 'nokg' ? p.st !== 'luu' && kgMiss(p) : p.st === st;
}
/* H7 / H8: Mã số + mã vạch tìm riêng (bars.codeHit, vHits: đủ mã của loại) */
export const pText = (p: Product) => `${p.name} ${p.alias} ${p.code} ${p.brand} ${p.spec} ${p.line ?? ''}`;
/* vHits: số không phải giá trị loại vẫn khớp mã của cả hàng (như mã vạch cũ trước H8) */
const pCode = (p: Product) => `${pText(p)} ${p.no ?? ''} ${barsOf(p, '').map((b) => b.c).join(' ')}`;
/* A1: tìm cả loại (giá trị thuộc tính, mã SP loại). null = khớp ngay ở hàng cha; mảng = chỉ các loại này khớp (VD "khoan 8", "ống 21 1.6") */
/* từ gõ trùng ĐÚNG một giá trị thuộc tính: 4 ≠ 44 ≠ 14; số khớp giá trị có đơn vị (5 = "5mm"); 1.6 = "1,6" */
const num = (s: string) => s.replace(/[^\d.,]/g, '').replace(',', '.');
const vEq = (t: string, v: string) => { const a = norm(v); return a === t || (/^\d+([.,]\d+)?$/.test(t) && num(a) === num(t)); };
/* 2026-11-23 (gõ tìm Hàng hoá giật): chuỗi gộp mọi chữ / mã của hàng + các loại, nhớ theo phiên bản danh mục + chuỗi tìm hàng (sửa tại chỗ không qua sync vẫn đúng tên).
   Từ gõ không nằm trong chuỗi này → không loại nào khớp: bỏ qua phần dò từng loại (hàng nhiều loại × mỗi phím) */
const VA = new WeakMap<Product, [string, string]>();
const vAll = (p: Product) => {
  const k = catVer() + '|' + pText(p), c = VA.get(p); if (c && c[0] === k) return c[1];
  const h = norm(`${pCode(p)} ${vkeys(p).map((x) => `${vnE(p, x)} ${vparts(x).join(' ')} ${skuOf(p, x)} ${noOf(p, x)} ${barsOf(p, x).map((b) => b.c).join(' ')}`).join(' ')} ${(p.bars ?? []).map((b) => b.c).join(' ')}`);
  const v = `${h} ${h.replace(/,/g, '.')} ${h.replace(/\D/g, '')}`; VA.set(p, [k, v]); return v;
};
/* dựng sẵn chuỗi gộp lúc rảnh (mỗi lượt 1.000 mã, không treo) → phím gõ đầu tiên không phải dựng 20.000 chuỗi */
export const warmSearch = () => { let i = 0; const step = () => { const e = Math.min(products.length, i + 1000); for (; i < e; i++) vAll(products[i]); if (i < products.length) setTimeout(step, 16); }; setTimeout(step, 300); };
export function vHits(q: string, p: Product) {
  if (!q.trim() || !p.variants) return null;
  /* lỗi 2026-12-05: gõ Mã số loại (HH00012-03) bị chặn ở bước dưới (mã không nằm trong chữ loại) → so mã đủ của loại trước; gõ dở "HH00012-0" khớp đầu mã */
  const ks = vkeys(p), qt = q.trim().toUpperCase(), ex = ks.filter((k) => noOf(p, k) === qt || barsOf(p, k).some((b) => b.c.toUpperCase() === qt)); /* quét / gõ đủ mã vạch, Mã số của loại */
  if (ex.length) return ex;
  if (!/\s/.test(qt) && [p.code, p.no, noBare(p.no ?? '')].some((b) => b && qt.startsWith(b.toUpperCase()) && qt.length > b.length)) { const pre = ks.filter((k) => [noOf(p, k), skuE(p, k)].some((c) => noStarts(c, qt))); if (pre.length) return pre; } /* gõ dở mã loại: HH00012-0, 30820-0 */
  { const a = vAll(p); if (!tokens(q).every((t) => a.includes(t))) return []; }
  const toks = tokens(q), has = (k: string, t: string) => vparts(k).some((v) => vEq(t, String(v)));
  /* lỗi 2026-10-17: "day xich 4" khớp chữ số 4 trong mã vạch hàng cha → không mở loại; phải gõ "44" (chữ số loại ghép thành 444) */
  const vt = toks.filter((t) => ks.some((k) => has(k, t)));
  if (vt.length) { const rest = toks.filter((t) => !vt.includes(t)).join(' '); return ks.filter((k) => vt.every((t) => has(k, t)) && match(rest, `${pText(p)} ${vnE(p, k)} ${skuOf(p, k)}`)); }
  /* số không phải giá trị loại: chỉ khớp mã / mã vạch hàng cha hoặc mã SP loại (không ghép chữ số các giá trị loại: "44" ≠ Ø4) */
  const hit = (k: string, t: string) => (/^\d+([.,]\d+)?$/.test(t) ? match(t, pCode(p)) || norm(skuOf(p, k)).includes(t) : match(t, `${pText(p)} ${vnE(p, k)} ${skuOf(p, k)}`));
  return match(q, pCode(p)) ? null : ks.filter((k) => toks.every((t) => hit(k, t)));
}
/* người dùng 2026-11-23 "gõ tìm hơi chậm, giật": so Collator tiếng Việt khi xếp ~20.000 kết quả mỗi phím ~0,5 s → thứ tự tên lập một lần mỗi lần danh mục đổi,
   khi xếp chỉ so số. Tên chưa có trong bảng (vừa sửa) → so Collator như cũ */
let oK = -1, oM = new Map<string, number>();
const nameOrd = () => { if (oK !== catVer()) { oK = catVer(); oM = new Map([...new Set(products.map((p) => p.name))].sort(viCmp).map((n, i) => [n, i])); } return oM; };
const nameCmp = (o: Map<string, number>) => (a: Product, b: Product) => { const x = o.get(a.name), y = o.get(b.name); return x !== undefined && y !== undefined ? x - y : viCmp(a.name, b.name); };
/* chỉ lọc (không xếp): đếm số khớp */
export function spHit(q: string, f: Filt) {
  const sq = splitQ(q); /* ô tìm hiểu cả mẫu kích thước (30x62, >=30x<70) như POS */
  const dash = sq.sz.length > 0 && sq.sz.every((s) => s.t.includes('-'));
  const cbs = f.st === 'incb' ? cbParts() : undefined, rps = f.st === 'tem' ? temSet() : undefined;
  const tk = tokens(q), may = (p: Product) => { if (!tk.length) return true; const a = vAll(p); return tk.every((t) => a.includes(t)); }; /* loại nhanh: từ gõ không có trong chuỗi gộp (nhớ sẵn) */
  const l = products.filter((p) => stMatch(p, f.st, f.gm, cbs, rps) && (!f.cat || branch(catOf(f.cat)!.c).includes(p.cat)) && (!f.brand || p.brand === f.brand) && (!f.line || p.line === f.line) && (!f.ke || (p.shelf ?? '') === f.ke) && (!f.av || avHas(p, f.av))
    && (!f.sz?.some(Boolean) || szAll(p).some((v) => szOk(v, f.sz!))) && (!f.szNo || szNoP(p)) && (!f.szRv || szRvP(p))
    && ((sq.sz.length && (!sq.text || match(sq.text, pText(p))) && szAll(p).some((v) => szHit(v, sq.sz, () => pText(p))))
      || ((!sq.sz.length || dash) && may(p) && (match(q, pText(p)) || codeHit(p, q, pText(p)) || !!vHits(q, p)?.length)))); /* "30820-02" là mã, không chỉ khoảng kích thước (lỗi 2026-12-06) */
  return l;
}
export function spList(q: string, f: Filt) {
  const l = spHit(q, f), c = nameCmp(nameOrd()), t = norm(q).trim(), t0 = t.split(/\s+/)[0];
  const r = new Map(l.map((p) => { const n = norm(p.name); return [p, t ? (n.startsWith(t) ? 0 : n.startsWith(t0) ? 1 : 2) : p.st === 'cho' ? 0 : 1]; }));
  return l.sort((a, b) => r.get(a)! - r.get(b)! || c(a, b));
}

/* ---------- ITM-13 sửa nhanh trong bảng: thay đổi chờ lưu, lưu một lượt; sửa tồn → phiếu điều chỉnh (INV-05) ---------- */
export type Fld = 'name' | 'alias' | 'cat' | 'base' | 'stock' | 'min' | 'shelf' | 'war' | 'cost' | 'sz' | 'kg' | `g:${string}`;
export type Ch = { pid: string; k: string | null; f: Fld; o: string | number; v: string | number; bad?: boolean; msg?: string /* VDV-1: lỗi riêng của ô (vốn gõ sai đơn vị) */ };
export const chKey = (pid: string, k: string | null, f: Fld) => `${pid}|${k ?? ''}|${f}`;
export const FL: Record<string, string> = { name: 'tên', alias: 'tên phụ', cat: 'nhóm', base: 'giá lẻ', stock: 'tồn', min: 'tối thiểu', shelf: 'kệ', war: 'bảo hành', cost: 'vốn', sz: 'kích thước', kg: 'cân nặng' };
export const flab = (f: string) => (f.startsWith('g:') ? 'giá ' + f.slice(2) : FL[f]);
export function origOf(p: Product, k: string | null, f: Fld): string | number {
  if (k && f === 'min') return p.variants!.min?.[k] ?? ''; /* '' = theo mức chung */
  if (f === 'sz') return fmtSz(k ? p.variants!.ov?.[k]?.sz : p.sz); /* loại: chỉ phần riêng ('' = theo hàng) */
  if (f === 'kg') { const x = k ? p.variants!.ov?.[k]?.kg : p.units[0].kg; return x ? (x < 1 ? kgTxt(x) : String(x).replace('.', ',')) : ''; } /* CN-1 tịnh (dưới 1 kg: "500 g"); loại: chỉ phần riêng */
  if (k) return f === 'base' ? p.variants!.price[k] || 0 : f === 'cost' ? p.variants!.cost?.[k] ?? (noCost(p) ? 0 : costOf(p, k)) : p.variants!.stock[k];
  if (f === 'base') return p.base;
  if (f === 'stock') return p.stock;
  if (f === 'min') return p.min ?? 0;
  if (f === 'war') return p.warrantyOwn ? p.warranty : '';
  if (f === 'cost') return noCost(p) ? 0 : costOf(p, null);
  if (f.startsWith('g:')) return p.gp?.[f.slice(2)]?.p ?? 0;
  return (p[f as 'name' | 'cat' | 'shelf'] ?? '') as string;
}
/* mục 4 · Kho (bước 5 bổ sung): gõ tồn theo đơn vị — "60" · "2 thùng 5" · "1,5 thùng" · "1.385" (chấm + 3 số = ngăn nghìn) → lượng theo đơn vị chính.
   ponytail: tên đơn vị một từ; đơn vị nhiều từ ("cuộn 100m") thì tách theo danh sách đơn vị của hàng */
export function parseStk(p: Product, s?: string): { v: number } | { err: string } | null {
  const t = String(s ?? '').trim().replace(/\.(?=\d{3}(\D|$))/g, '');
  if (!t) return null;
  const re = /(\d+(?:[.,]\d+)?)\s*([^\d\s.,]*)/g;
  if (t.replace(re, '').trim()) return { err: 'gõ số, VD 60' + (p.units[1]?.n ? ` hoặc 2 ${p.units[1].n} 5` : '') };
  let v = 0;
  for (const m of t.matchAll(re)) {
    const w = norm(m[2]), pre = w ? p.units.filter((x) => norm(x.n).startsWith(w)) : [];
    const u = w ? p.units.find((x) => norm(x.n) === w) ?? (pre.length === 1 ? pre[0] : undefined) : p.units[0]; /* T-4: 2b5 = 2 bó 5 cây (chữ đầu đơn vị) */
    if (!u) return { err: `không có đơn vị "${m[2]}" (có: ${p.units.map((x) => x.n).join(', ')})` };
    v += +m[1].replace(',', '.') * u.f;
  }
  return { v: r3(v) };
}
export const qf = (n: number) => (n % 1 ? String(r3(n)).replace('.', ',') : fmt(n));
/* 1385 cây → "= 23 thùng 5 cây" theo đơn vị lớn nhất; chưa đủ 1 đơn vị lớn → '' */
export function qConv(p: Product, v: number) {
  const big = p.units.slice(1).filter((u) => u.f > 1).sort((a, b) => b.f - a.f)[0], q = big ? Math.floor(v / big.f + 1e-9) : 0, rr = q ? r3(v - q * big.f) : 0;
  return q > 0 ? `= ${q} ${big.n}${rr ? ` ${qf(rr)} ${p.units[0].n}` : ''}` : '';
}
export const REASONS = ['Kiểm kê thực tế', 'Hàng hư hỏng', 'Mất / thất thoát', 'Nhập tồn đầu kỳ', 'Đổi trả ngoài phiếu'];
export function chErrors(chs: Ch[]) {
  const e: string[] = [];
  for (const c of chs) {
    if (c.f === 'name' && !String(c.v).trim()) e.push('tên trống');
    if ((c.f === 'base' || c.f === 'cost') && +c.v < 0) e.push(flab(c.f) + ' không được âm');
    if ((c.f === 'stock' || c.f === 'min') && (Number.isNaN(+c.v) || +c.v < 0)) e.push(flab(c.f) + ' không hợp lệ');
    if (c.bad) e.push(c.msg ?? 'bảo hành gõ sai (VD 12, 7n, 1 năm, k)');
    if (c.f === 'sz') { const r = parseSz(String(c.v)); if (r.err) e.push('kích thước: ' + r.err); }
    if (c.f === 'kg') { const x = kgParse(String(c.v)); if (Number.isNaN(x)) e.push('cân nặng: gõ số kg, VD 0,74 · 740g'); else if (x! > 1000) e.push('cân nặng trên 1.000 kg / đơn vị: gõ ở hồ sơ hàng nếu đúng'); }
  }
  return uniq(e);
}
const today = () => new Date().toLocaleDateString('vi-VN');
/* áp các thay đổi; trả số phiếu điều chỉnh (nếu có sửa tồn) */
/* INV-05 phiếu điều chỉnh tồn (một phiếu nhiều dòng): dùng chung cho Hàng hoá (sửa tồn), Cần mua, duyệt tồn từ phiếu báo kho (INV-15) */
/* bản thật: lib/sync gắn hàm ghi phiếu lên máy chủ (sổ kho chỉ ghi thêm); bản dữ liệu giả để trống */
export const onAdj: { f: ((ls: { pid: string; vid: string | null; v: number }[], why: string) => void) | null } = { f: null };
export function adjStock(ls: { pid: string; vid: string | null; v: number }[], why: string, by: string) {
  const lines: { n: string; o: number; v: number }[] = [], ch: typeof ls = [];
  for (const a of ls) {
    const p = P(a.pid)!, o = a.vid ? p.variants!.stock[a.vid] ?? 0 : p.stock;
    if (o === a.v) continue;
    ch.push(a);
    lines.push({ n: p.name + (a.vid ? ' ' + vnE(p, a.vid) : ''), o, v: a.v });
    if (a.vid) p.variants!.stock[a.vid] = a.v; else p.stock = a.v;
  }
  if (!lines.length) return '';
  const no = 'ĐC-' + String(HH.adj.length + 1).padStart(4, '0');
  HH.adj.push({ no, at: new Date().toISOString(), by, why, lines });
  onAdj.f?.(ch, why);
  return no;
}
/* Kích thước: hàng (k null) hoặc phần riêng của loại; null = chưa có / theo hàng */
export function setSz(p: Product, k: string | null, v: number[] | null) {
  if (!k) { p.sz = v; return; }
  const ov = (p.variants!.ov ??= {}), o = (ov[k] ??= {});
  if (v?.length) o.sz = v; else { delete o.sz; if (!Object.keys(o).length) delete ov[k]; }
}
/* CN-1 cân nặng tịnh: hàng (đơn vị chính) hoặc phần riêng của loại; null = chưa có / theo hàng */
export function setKg(p: Product, k: string | null, v: number | null) {
  if (!k) { if (v) p.units[0].kg = v; else delete p.units[0].kg; return; }
  const ov = (p.variants!.ov ??= {}), o = (ov[k] ??= {});
  if (v) o.kg = v; else { delete o.kg; if (!Object.keys(o).length) delete ov[k]; }
}
export function applyCh(chs: Ch[], why: string, by: string) {
  const st: { pid: string; vid: string | null; v: number }[] = [];
  for (const c of chs) {
    const p = P(c.pid)!, v = c.v;
    if (c.f === 'stock') st.push({ pid: c.pid, vid: c.k, v: +v });
    else if (c.f === 'sz') setSz(p, c.k, parseSz(String(v)).v ?? null);
    else if (c.f === 'kg') setKg(p, c.k, kgParse(String(v)));
    else if (c.f === 'cost') { HH.clog.push({ pid: p.id, k: c.k, o: +c.o, v: +v, by, at: today() }); if (c.k) (p.variants!.cost ??= {})[c.k] = +v; else p.costFix = +v; }
    else if (c.f.startsWith('g:')) { const g = c.f.slice(2); p.gp ??= {}; if (+v) p.gp[g] = { p: +v }; else delete p.gp[g]; }
    else if (c.f === 'war') { p.warrantyOwn = v !== ''; if (v) p.warranty = String(v); }
    else if (c.f === 'min' && c.k) { const m = (p.variants!.min ??= {}); if (v === '') delete m[c.k]; else m[c.k] = +v; }
    else if (c.k) p.variants!.price[c.k] = +v;
    else if (c.f === 'name' || c.f === 'alias' || c.f === 'shelf' || c.f === 'cat') (p[c.f] as string) = String(v).trim();
    else (p[c.f as 'base' | 'min'] as number) = +v;
  }
  return adjStock(st, why, by);
}

/* ---------- ITM-11 hàng loạt ---------- */
export type Bk = { how: 'pct' | 'vnd' | 'mg'; val: string; rnd: number };
export function bkRows(ids: string[]) {
  return ids.map(P).filter((p): p is Product => !!p && p.st !== 'luu')
    .flatMap((p) => (p.variants ? vkeys(p).filter((k) => p.variants!.price[k]).map((k) => ({ p, k: k as string | null, n: p.name + ' ' + vnE(p, k) })) : [{ p, k: null as string | null, n: p.name }]));
}
export function bkNew(r: { p: Product; k: string | null }, bk: Bk) {
  const o = baseOf(r.p, r.k), v = +String(bk.val).replace(',', '.'), c = costOf(r.p, r.k);
  if (!bk.val || Number.isNaN(v)) return o;
  const x = bk.how === 'pct' ? o * (1 + v / 100) : bk.how === 'vnd' ? o + v : c / (1 - v / 100);
  const n = Math.max(0, Math.round(x / bk.rnd) * bk.rnd);
  /* lỗi (người dùng 2026-12-05 "đổi giá hàng loạt có hàng không đổi"): hàng giá nhỏ (2.000 +5% = 2.100) làm tròn 500 về lại giá cũ → làm tròn 100 */
  return n === o && Math.abs(x - o) >= 50 ? Math.max(0, Math.round(x / 100) * 100) : n;
}
/* giá riêng đơn vị phụ (hộp, thùng… lẻ + nhóm; loại: ugp) đổi cùng tỷ lệ khi giá lẻ o → n. Trả tên các đơn vị đã đổi */
export function scaleUnits(p: Product, k: string | null, o: number, n: number, rd: (v: number) => number, go = true) {
  const sc = (v: number) => (o && v ? rd((v * n) / o) : v), us: string[] = [];
  if (!o || o === n) return us;
  if (!k) for (const u of p.units.slice(1)) { const x = [u.fixed, ...Object.values(u.gp ?? {})].some(Boolean); if (!x) continue; us.push(u.n); if (!go) continue; if (u.fixed) u.fixed = sc(u.fixed); for (const g of Object.keys(u.gp ?? {})) if (u.gp![g]) u.gp![g] = sc(u.gp![g]); }
  else for (const [un, m] of Object.entries(p.variants!.ov?.[k]?.ugp ?? {})) { if (!Object.values(m).some(Boolean)) continue; us.push(un); if (go) for (const g of Object.keys(m)) if (m[g]) m[g] = sc(m[g]); }
  return us;
}
export type Bg = { g: string; how: 'le' | 'von' | 'rm'; val: string; rnd: number };
export function bgNew(p: Product, bg: Bg): { x: { p?: number; pct?: number } | null; t?: string; same?: boolean; skip?: string } {
  const v = +String(bg.val).replace(',', '.'), cur = p.gp?.[bg.g] ? clone(p.gp[bg.g]) : null;
  if (bg.how === 'rm') return { x: null, t: 'bỏ (giá lẻ)' };
  if (!bg.val || Number.isNaN(v)) return { x: cur, same: true };
  if (p.variants) return bg.how === 'le' ? { x: { pct: v }, t: '−' + v + '% từng loại' } : { x: cur, skip: 'hàng nhiều loại: chỉ đặt theo % giá lẻ' };
  if (bg.how === 'le' && !p.base) return { x: cur, skip: 'chưa có giá lẻ' };
  if (bg.how === 'von' && noCost(p)) return { x: cur, skip: 'chưa có vốn' };
  const n = Math.round((bg.how === 'le' ? p.base * (1 - v / 100) : costOf(p, null) * (1 + v / 100)) / bg.rnd) * bg.rnd;
  return { x: { p: n }, t: fmt(n) };
}

/* ---------- ITM-20 giá trị loại: "110" · "16-90" (mọi giá trị danh mục trong dải) · "12 14 16" · "Ø21" · "1,6" ---------- */
export function parseVals(d: AttrDef, text: string): { vals: string[]; range?: [number, number] } {
  let t = String(text || '').trim();
  if (d.pre) t = t.split(d.pre).join('').trim();
  if (!t) return { vals: [] };
  const m = /^(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)$/.exec(t);
  if (m) { const a = +m[1].replace(',', '.'), b = +m[2].replace(',', '.'), lo = Math.min(a, b), hi = Math.max(a, b); return { range: [lo, hi], vals: d.values.filter((v) => /^[\d.]+$/.test(v) && +v >= lo && +v <= hi) }; }
  /* "; " hoặc dấu phẩy không nằm giữa số = ngăn giá trị · trong mỗi phần: từ có chữ số đứng riêng ("21 27 34"), giá trị đã có (kể cả nhiều chữ) nhận đúng,
     các chữ mới liền nhau gộp thành một ("Lục Giác" không tách thành Lục + Giác) */
  let parts = t.split(/;|,(?!\d)|(?<!\d),/);
  if (parts.length === 1 && !/\s/.test(t) && (t.match(/,/g) ?? []).length > 1) parts = t.split(',');
  const known = (s: string) => d.values.find((v) => norm(v) === norm(s)) ?? Object.keys(d.alias ?? {}).find((v) => norm(d.alias![v]) === norm(s));
  const tk: string[] = [];
  for (const part of parts) {
    const w = part.trim().split(/\s+/).filter(Boolean);
    for (let i = 0; i < w.length;) {
      let len = Math.min(3, w.length - i), hit: string | undefined;
      for (; len > 1 && !(hit = known(w.slice(i, i + len).join(' '))); len--);
      if (hit) { tk.push(hit); i += len; continue; }
      if (/\d/.test(w[i]) || known(w[i])) { tk.push(w[i++]); continue; }
      let j = i + 1;
      while (j < w.length && !/\d/.test(w[j]) && !known(w[j])) j++;
      tk.push(w.slice(i, j).join(' ')); i = j;
    }
  }
  return { vals: uniq(tk.map(normVal).filter(Boolean)) }; /* Lát 0 · 0-5: 370w → 370W, 1,60 → 1.6 */
}
export const presetItems = () => attrDefs.flatMap((d) => (d.presets ?? []).map((x) => ({ v: d.key + '|' + x.n, t: d.label + ': ' + x.n, s: x.vals.map((v) => lab(d, v)).join(' ') })));
export function presetOf(v: string) { if (!v) return null; const [k, n] = v.split('|'), d = def(k), x = d?.presets?.find((y) => y.n === n); return d && x ? { d, x } : null; }

/* VAR-08 dán bảng: nhận Ø / DN15 / 1,6 / "Thép mạ" (nhiều chữ); giá trị lạ = giá trị mới vào danh mục */
export type PasteRow = { n: number; line: string; err?: string; k?: string; vals?: string[]; price?: number; st?: string; neu?: string[]; has?: boolean };
function matchVal(p: Product, key: string | undefined, tk: string[], pos: number) {
  const d = def(key)!, cand = [...d.values, ...(p.variants!.attrs.find((a) => a.key === key)?.values ?? [])];
  const clean = (s: string) => { s = s.trim(); if (d.pre && s.startsWith(d.pre)) s = s.slice(d.pre.length); return /^\d+,\d+$/.test(s) ? s.replace(',', '.') : s; };
  for (let len = Math.min(3, tk.length - pos); len >= 1; len--) {
    const s = clean(tk.slice(pos, pos + len).join(' '));
    let hit = cand.find((v) => norm(v) === norm(s) || (/^[\d.]+$/.test(v) && /^[\d.]+$/.test(s) && +v === +s));
    hit ??= Object.keys(d.alias ?? {}).find((v) => norm(d.alias![v]) === norm(s));
    if (hit) return { v: hit, len };
  }
  return { v: clean(tk[pos]), len: 1, neu: true };
}
export function pasteParse(p: Product, text: string): PasteRow[] {
  const A = p.variants!.attrs, out: PasteRow[] = [];
  text.split('\n').forEach((raw, n) => {
    const line = raw.trim();
    if (!line) return;
    const tk = (/\t|;|\|/.test(line) ? line.split(/\t|;|\|/) : line.split(/\s+/)).map((x) => x.trim()).filter(Boolean), vals: string[] = [], neu: string[] = [];
    let pos = 0;
    for (const a of A) {
      if (pos >= tk.length) { out.push({ n: n + 1, line, err: 'thiếu ' + a.label }); return; }
      const r = matchVal(p, a.key, tk, pos);
      vals.push(r.v); if (r.neu) neu.push(lab(a, r.v)); pos += r.len;
    }
    const k = vals.join('-');
    /* T-4: sau giá có thể thêm cột tồn ("21 1.6 41000 25"); "-" ở giá = bỏ qua giá ("21 1.6 - 25") */
    const st = tk.slice(pos + 1).join(' ');
    if (st && parseStk(p, st) && 'err' in parseStk(p, st)!) { out.push({ n: n + 1, line, err: 'tồn ' + (parseStk(p, st) as { err: string }).err }); return; }
    out.push({ n: n + 1, line, k, vals, price: pos < tk.length && !/^[-—]$/.test(tk[pos]) ? money(tk[pos]) : 0, ...(st ? { st } : {}), neu, has: p.variants!.stock[k] !== undefined });
  });
  return out;
}
/* áp bảng dán vào hàng đang sửa: giá trị mới vào danh mục dùng chung; trả số loại mới */
export function applyPaste(p: Product, rows: PasteRow[]) {
  const V = p.variants!;
  let nw = 0;
  for (const r of rows) {
    if (r.err) continue;
    r.vals!.forEach((v, i) => { const a = V.attrs[i], d = defOf(a); if (!d.values.includes(v)) d.values = nat([...d.values, v]); if (!a.values.includes(v)) a.values = nat([...a.values, v]); });
    if (V.stock[r.k!] === undefined) { V.stock[r.k!] = 0; nw++; }
    if (r.price) V.price[r.k!] = r.price;
  }
  return nw;
}

/* ---------- thuộc tính dùng chung (ITM-07) ---------- */
export const usage = (k: string) => products.flatMap((p) => { const i = p.variants?.attrs.findIndex((a) => a.key === k) ?? -1; return i > -1 ? [{ p, i }] : []; });
export function valUse(k: string, v: string) {
  let n = 0, ps = 0;
  for (const u of usage(k)) { const c = Object.keys(u.p.variants!.stock).filter((x) => vparts(x)[u.i] === v).length; if (c) ps++; n += c; }
  return { sku: n, ps };
}
export const syncAttr = (a: AttrDef) => { for (const u of usage(a.key)) { const x = u.p.variants!.attrs[u.i]; x.label = a.label; x.pre = a.pre; x.suf = a.suf; x.sp = a.sp; x.kind = a.kind; x.codes = a.codes; } };
/* ---------- bộ ghim (ITM-10 · PNS): mục → hàng hiện trên POS theo đúng thứ tự ---------- */
export const setOf = (id: string) => pinned.find((s) => s.id === id);
/* BG-1 ("đồng ý" 2026-11-21, wireframe bg-1.html): mục bộ ghim gộp theo hàng — 'v:' cùng hàng thành một ô (vị trí = loại đầu tiên); 'p:' = mọi loại; 'c:' = cả nhóm */
export type PinG = { pid?: string; cat?: string; vids: string[] | null; its: string[] };
export function pinGroups(items: string[]): PinG[] {
  const out: PinG[] = [], at = new Map<string, number>();
  for (const it of items) {
    const t = it[0], id = it.slice(2);
    if (t === 'c') { out.push({ cat: id, vids: null, its: [it] }); continue; }
    const [pid, vid] = id.split('|'), i = at.get(pid);
    if (i != null) { const g = out[i]; g.its.push(it); if (t === 'p') g.vids = null; else if (g.vids) g.vids.push(vid); continue; }
    at.set(pid, out.length); out.push({ pid, vids: t === 'v' ? [vid] : null, its: [it] });
  }
  return out;
}
/* lý do mục không hiện trên POS ('' = hiện) · loại đã bỏ = mã loại không còn trong hàng */
export function pinOff(g: PinG): string {
  if (g.cat) return cats.length && !catOf(g.cat) ? 'nhóm đã xoá' : '';
  const p = P(g.pid!);
  if (!p) return 'đã xoá';
  if (p.st === 'luu') return 'lưu trữ';
  if (p.st === 'ngung') return 'ngừng bán';
  if (p.st === 'tam') return 'hàng tạm';
  if (p.nopos) return 'không bán POS';
  if (g.vids && !g.vids.some((v) => p.variants && v in p.variants.stock)) return 'loại đã bỏ';
  return '';
}
/* mục cần dọn: cả ô không hiện, hoặc từng loại đã bỏ trong ô còn hiện */
export const pinStale = (items: string[]) => pinGroups(items).flatMap((g) => (pinOff(g) ? g.its : g.vids ? g.its.filter((it) => { const [pid, vid] = it.slice(2).split('|'); return it[0] === 'v' && !(vid in (P(pid)?.variants?.stock ?? {})); }) : []));
/* lịch tự động (PNS-09): "dd/mm" (20/1, 20/01) dương hoặc âm → đợt đang chạy / sắp tới [từ, đến] (ngày dương, cả hai đầu); null = không lịch; 'bad' = gõ sai */
const dmP = (t: string) => { const m = /^\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*$/.exec(t); return m && +m[1] >= 1 && +m[2] >= 1 && +m[2] <= 12 ? [+m[1], +m[2]] as const : null; };
const sol = (d: number, m: number, y: number) => { const x = new Date(y, m - 1, d); return x.getMonth() === m - 1 ? x : null; };
const lun = (d: number, m: number, y: number) => { if (d > 30) return null; const s = lunarYear(y).find((x) => x.m === m && !x.leap)?.s; return s ? new Date(s.getFullYear(), s.getMonth(), s.getDate() + d - 1) : null; };
export function pinSched(s: Pick<PinnedSet, 'from' | 'to' | 'lunar'>, now = new Date()): null | 'bad' | [Date, Date] {
  if (!s.from?.trim() && !s.to?.trim()) return null;
  const a = dmP(s.from ?? ''), b = dmP(s.to ?? ''); if (!a || !b) return 'bad';
  const cv = s.lunar ? lun : sol, today = new Date(now.getFullYear(), now.getMonth(), now.getDate()), y0 = s.lunar ? lunarYearOf(today) : today.getFullYear();
  const wrap = b[1] < a[1] || (b[1] === a[1] && b[0] < a[0]);
  if (!cv(a[0], a[1], y0) || !cv(b[0], b[1], y0 + (wrap ? 1 : 0))) return 'bad';
  for (const y of [y0 - 1, y0, y0 + 1]) { const f = cv(a[0], a[1], y), t = cv(b[0], b[1], y + (wrap ? 1 : 0)); if (f && t && t >= today) return [f, t]; }
  return 'bad';
}
/* bộ hiện trên POS: có lịch đúng → trong lịch (tự bật / tắt); không lịch hoặc gõ sai → nút Bật */
export const pinShown = (s: PinnedSet, now = new Date()) => { const c = pinSched(s, now); if (!c || c === 'bad') return s.enabled; const d = new Date(now.getFullYear(), now.getMonth(), now.getDate()); return d >= c[0] && d <= c[1]; };
/* POS: hàng theo thứ tự + loại đã ghim (null = mọi loại); hàng có 'p:' ở bất kỳ bộ nào → mọi loại */
export function pinTiles(items: string[]) {
  const ids: string[] = [], vk = new Map<string, string[] | null>();
  for (const g of pinGroups(items)) {
    if (g.cat) { for (const p of inCat(g.cat, false)) if (!vk.has(p.id)) { ids.push(p.id); vk.set(p.id, null); } continue; }
    const p = P(g.pid!), vs = g.vids && p?.variants ? g.vids.filter((v) => v in p.variants!.stock) : null;
    if (!vk.has(g.pid!)) { ids.push(g.pid!); vk.set(g.pid!, vs); continue; }
    const o = vk.get(g.pid!); vk.set(g.pid!, o && vs ? [...new Set([...o, ...vs])] : null);
  }
  return { ids, vk };
}
export function itemTxt(it: string) {
  const t = it.slice(0, 1), id = it.slice(2);
  if (t === 'c') return { n: 'Cả nhóm: ' + pathOf(id), k: 'nhóm (tự cập nhật)', p: inCat(id, false).length + ' hàng', st: '' };
  const [pid, vid] = id.split('|'), p = P(pid);
  if (!p) return { n: '(đã xoá)', k: '', p: '', st: '' };
  const s = vid ? p.variants!.stock[vid] ?? 0 : stockSum(p);
  return { n: p.name + (vid ? ' ' + vnE(p, vid) : ''), k: vid ? 'loại' : 'hàng', p: vid ? fmt(p.variants!.price[vid] || 0) + 'đ' : priceTxt(p), st: s <= 0 ? 'hết hàng' : 'tồn ' + s };
}
/* POS chỉ hiện hàng đang bán / chờ duyệt (ITM-02: ngừng bán, lưu trữ ẩn khỏi POS) */
export const onSale = (p: Product) => p.st !== 'ngung' && p.st !== 'luu' && p.st !== 'tam' && p.st !== 'ncc'; /* HHD-1: Chưa bán (NCC có) chỉ ghi khách hỏi */ /* BH-4: mã hàng tạm chỉ đi qua đơn đặt / báo giá */
export { sameWar };
