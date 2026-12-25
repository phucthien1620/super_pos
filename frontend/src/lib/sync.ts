/* Danh mục lưu ở máy chủ (bước 3): sau đăng nhập tải một lần rồi đổ vào kho dùng chung (data/mock.ts) để POS và Hàng hoá chạy như cũ.
   Ghi: sau mỗi thao tác (gõ / bấm / đổi ô) so hàng, cây nhóm, cấu hình với bản đã lưu → gửi phần đổi (hàng: PUT/POST; nhóm: PUT cây; cấu hình: PUT khoá).
   ponytail: so bằng JSON toàn danh mục mỗi lần (vài ms với ~2.000 mã); chuyển sang đánh dấu "bẩn" tại chỗ sửa nếu danh mục lên hàng chục nghìn mã.
   Tồn không đi đường này: sửa tồn ở Hàng hoá là phiếu điều chỉnh (items.adjStock → POST inventory/adjust).
   Bước 7a: khách (sửa hồ sơ / ghi chú / địa chỉ nhớ → PUT như hàng), hoá đơn, trả hàng, thu nợ ở máy chủ.
   Bước 7b: NCC, phiếu nhập, đơn mua, trả nợ / trả hàng NCC, Cần mua, báo giá NCC ở máy chủ (pur.ts tính để hiện; máy chủ tính lại vốn, tồn). */
import { attrDefs, brNo, bumpCat, cats, cmpSets, kmSets, udSets, customers, links, pinned, products, reprint, rpWhy, shop, store, svcp, zones } from '../data/mock';
import type { AttrDef, CashDoc, Category, Customer, Invoice, PinnedSet, Product } from './types';
import { api, ApiErr, MOCK, net } from './api';
import { cmOf, HH, onAdj } from './items';
import { codes } from './bars';
import { flushPend } from '../items/Gallery';
import type { Buy2 } from './buy';
import { costOf, fmt, over, setHold } from './pricing';
import type { PurState } from './pur';

export interface Catalog { cats: Category[]; shop: typeof shop; groups: { n: string; k: number }[]; attrDefs: AttrDef[]; pinned: PinnedSet[]; products: Product[]; hold?: Record<string, number> /* MH-2 */; zones?: typeof zones; reprint?: string[]; rpWhy?: Record<string, string>; cmpSets?: typeof cmpSets; kmSets?: typeof kmSets; ud?: typeof udSets; brNo?: string[]; links?: typeof links; codes?: typeof codes; svcPrint?: typeof svcp }

const SET = { groups: () => HH.groups, attrDefs: () => attrDefs, pinned: () => pinned, shop: () => shop, zones: () => zones } as const;
type SetKey = keyof typeof SET;
/* tồn không so (đi qua phiếu); khoá loại vẫn so vì có khoá = có loại (VAR-08) */
/* lít lon đang khui (VAR-10) đổi khi bán, như tồn: không gửi như sửa hàng */
/* đoạn dở + số cuộn nguyên (7d) đổi khi bán, như tồn */
const key = (p: Product) => JSON.stringify({ ...p, stock: 0, variants: p.variants && { ...p.variants, stock: Object.keys(p.variants.stock).sort() }, pour: p.pour && { ...p.pour, open: 0 }, imgs: 0 /* HH-7: ảnh gửi bằng lệnh riêng */, cut: p.cut && { roll: p.cut.roll, keep: p.cut.keep } });
const snap = new Map<string, { k: string; p: Product }>();
/* Chống ghi đè ("đồng ý" 2026-12-06): snap.p = bản máy chủ gần nhất (bản gốc gửi kèm khi lưu, máy chủ ghép từng ô với hồ sơ thật).
   Ghép ở máy: ô người dùng chưa sửa → nhận bản máy chủ · ô đang sửa / ô máy tự giữ (tồn, ảnh, mốc) → giữ của máy (máy chủ quyết khi lưu) */
const OWN = new Set(['stock', 'no', 'by', 'imgs', 'merged', 'pAt', 'tA', 'cA', 'inAt', 'made', 'sold', 'lastSold', 'costAt', 'lastAt', 'lastNcc', 'costR', 'lastR', 'quoteR', 'quoteNcc', 'costCode', 'lost', 'variants.stock', 'variants.no', 'cut.rem', 'cut.rolls', 'pour.open']);
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/* so sâu không theo thứ tự ô (lỗi 2026-12-05: so chuỗi JSON thì thứ tự ô khác = "khác") */
export function eq(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => eq(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => eq(a[k], b[k]));
}
export function merge3(base: unknown, mine: unknown, cur: unknown, path = '', own: Set<string> = OWN): unknown {
  if (own.has(path) || eq(cur, base)) return mine;
  if (isObj(base) && isObj(mine) && isObj(cur)) { /* ghép từng ô kể cả khi máy không sửa gì: ô máy tự giữ (tồn gõ ở hàng mới, ngày vốn) không bị bản máy chủ thay */
    const o: Record<string, unknown> = {};
    for (const k of new Set([...Object.keys(mine), ...Object.keys(cur)])) { const v = merge3(base[k], mine[k], cur[k], path ? path + '.' + k : k, own); if (v !== undefined) o[k] = v; }
    return o;
  }
  return eq(mine, base) ? cur : mine;
}
/* thay nội dung hàng trên máy bằng bản ghép (giữ đúng đối tượng: màn hình đang trỏ tới) */
function setP(p: Product, m: Record<string, unknown>) { for (const k of Object.keys(p)) if (!(k in m)) delete (p as unknown as Record<string, unknown>)[k]; Object.assign(p, m); }
/* bản gốc gửi kèm khi lưu hàng (chỗ khác ngoài sync gọi PUT hàng) */
export const base0Of = (p: Product) => snap.get(p.id)?.p ?? p;
/* hồ sơ sửa trên bản nháp (ItemEditor): bản gốc = bản lúc mở hồ sơ, không phải bản máy vừa nhận (bản nháp mang giá cũ ở ô không sửa) */
export const edBase = new Map<string, Product>();
const LB: Record<string, string> = { base: 'Giá lẻ', floor: 'Giá sàn', costFix: 'Vốn', name: 'Tên', code: 'Mã SP', shelf: 'Kệ', cat: 'Nhóm', units: 'Đơn vị', gp: 'Giá nhóm', tiers: 'Giá sỉ', warranty: 'Bảo hành', brand: 'Thương hiệu', min: 'Tồn tối thiểu' };
/* ô trùng (máy chủ giữ bản máy khác) → chữ cho thông báo; vốn không hiện số */
export function lostText(ls: string[][], s: Product) {
  return [...new Set(ls.map((x) => {
    if (x[0] === 'variants' && x[1] === 'price') return `Giá lẻ loại ${x[2]} thành ${fmt(s.variants?.price[x[2]] ?? 0)}`;
    if (x[0] === 'variants' && x[1] === 'cost') return `Vốn loại ${x[2]}`;
    if (x[0] === 'base' || x[0] === 'floor') return `${LB[x[0]]} thành ${fmt(s[x[0]] ?? 0)}`;
    if (x[0] === 'gp') return `Giá nhóm ${x[1] ?? ''}`.trim();
    return LB[x[0]] ?? x.join(' › ');
  }))].join(', ');
}
let sCats = '', sSet: Record<SetKey, string> = { groups: '', attrDefs: '', pinned: '', shop: '', zones: '' };
let toast: (m: string) => void = () => {};
let busy: Promise<void> = Promise.resolve();

export function hydrate(c: Catalog, name: string, onToast: (m: string) => void) {
  bumpCat(); /* PERF-1 */
  toast = onToast;
  store.user = name;
  products.splice(0, products.length, ...c.products);
  setHold(c.hold);
  cats.splice(0, cats.length, ...c.cats);
  pinned.splice(0, pinned.length, ...c.pinned);
  HH.groups.splice(0, HH.groups.length, ...c.groups);
  Object.assign(shop, c.shop);
  shop.store = { name: '', addr: '', phone: '', foot: '', banks: [], ...c.shop.store }; /* máy chủ chưa có thông tin / tài khoản thì để trống (không giữ dữ liệu giả) */
  shop.bot = c.shop.bot ?? 1000;
  if (c.codes) Object.assign(codes, c.codes);
  if (c.zones) zones.splice(0, zones.length, ...c.zones);
  if (c.svcPrint) Object.assign(svcp, c.svcPrint);
  reprint.splice(0, reprint.length, ...(c.reprint ?? []));
  for (const k of Object.keys(rpWhy)) delete rpWhy[k]; Object.assign(rpWhy, c.rpWhy ?? {});
  cmpSets.splice(0, cmpSets.length, ...(c.cmpSets ?? []));
  kmSets.splice(0, kmSets.length, ...(c.kmSets ?? []));
  udSets.splice(0, udSets.length, ...(c.ud ?? []));
  brNo.splice(0, brNo.length, ...(c.brNo ?? []));
  links.splice(0, links.length, ...(c.links ?? []));
  attrDefs.splice(0, attrDefs.length, ...c.attrDefs);
  defsMerge();
  onAdj.f = pushAdjust;
  mark();
}

/* giá trị dùng chung = giá trị các hàng đang dùng + bộ mẫu; thuộc tính hàng đang dùng mà danh sách chưa có thì thêm (người dùng 2026-11-21:
   tạo ở hộp Hàng mới POS / thêm thành loại / gộp hàng không hiện ở tab Thuộc tính). Tab gọi lại khi mở: thấy ngay, không gửi máy chủ
   (máy chủ cũng tự gộp như vậy, catalog.services.attr_defs); lần Chủ / Người nhà sửa thuộc tính kế tiếp thì lưu luôn. */
/* lỗi 2026-12-11 (tạo thuộc tính lúc gộp hàng, phải tải lại trang mới chọn được): hàng máy chủ vừa trả về / vừa lưu → thêm ngay thuộc tính + giá trị
   hàng đó dùng vào danh sách dùng chung (chỉ duyệt các hàng này, không dò cả kho; không coi là sửa cần gửi) */
export function defsAdd(ps: Product[]) {
  const was = JSON.stringify(attrDefs);
  for (const p of ps) for (const x of p.variants?.attrs ?? []) {
    if (!x.key || x.kind === 'so') continue;
    let a = attrDefs.find((d) => d.key === x.key);
    if (!a) attrDefs.push(a = { key: x.key, label: x.label, values: [], ...(x.pre ? { pre: x.pre } : {}), ...(x.suf ? { suf: x.suf } : {}), ...(x.sp ? { sp: x.sp } : {}), ...(x.codes ? { codes: x.codes } : {}) });
    if (a.kind !== 'so') for (const v of x.values ?? []) if (!a.values.includes(v)) a.values.push(v);
  }
  if (sSet.attrDefs === was) sSet.attrDefs = JSON.stringify(attrDefs);
}
export function defsMerge() {
  const was = JSON.stringify(attrDefs);
  for (const p of products) for (const x of p.variants?.attrs ?? []) {
    if (!x.key || x.kind === 'so' || attrDefs.some((d) => d.key === x.key)) continue;
    attrDefs.push({ key: x.key, label: x.label, values: [], ...(x.pre ? { pre: x.pre } : {}), ...(x.suf ? { suf: x.suf } : {}), ...(x.sp ? { sp: x.sp } : {}), ...(x.codes ? { codes: x.codes } : {}) });
  }
  for (const a of attrDefs) { /* như trước (cả kiểu Số) */
    const used = products.flatMap((p) => p.variants?.attrs.find((x) => x.key === a.key)?.values ?? []), pre = (a.presets ?? []).flatMap((x) => x.vals);
    a.values = [...new Set([...(a.values ?? []), ...used, ...pre])].sort((x, y) => x.localeCompare(y, 'vi', { numeric: true }));
  }
  if (sSet.attrDefs === was) sSet.attrDefs = JSON.stringify(attrDefs); /* chỉ phần tự gộp: không coi là sửa cần gửi */
}

function mark() {
  snap.clear();
  for (const p of products) snap.set(p.id, { k: key(p), p: structuredClone(p) });
  sCats = JSON.stringify(cats);
  sSet = { groups: JSON.stringify(HH.groups), attrDefs: JSON.stringify(attrDefs), pinned: JSON.stringify(pinned), shop: JSON.stringify(shop), zones: JSON.stringify(zones) };
}

/* ---------- khách (bước 7a) ---------- */
/* nợ / điểm / giá cũ / HĐ nợ do máy chủ tính từ sổ: không so, không gửi */
const ckey = (c: Customer) => JSON.stringify({ ...c, debt: 0, points: 0, pm: 0, debtInv: 0, debtAge: 0 });
const csnap = new Map<string, { k: string; c: Customer }>();
export interface Sales { invoices: Invoice[]; rets: { no: string; hd: string; refund: number; ex: number; how: string; back: 'kho' | 'loi'; reason: string; rows?: { i: number; qty: number; k?: number }[]; ud?: { vc?: { code: string; st: string; cut: number }[]; ud?: number } }[] }
export function hydrateSales(cs: Customer[]) {
  customers.splice(0, customers.length, ...cs.map((c) => ({ ...c, notes: c.notes ?? [], billOpts: { ...{ oldDebt: false, newDebt: false, curDebt: false, earn: false, curPts: false }, ...c.billOpts } })));
  csnap.clear();
  for (const c of customers) csnap.set(c.id, { k: ckey(c), c: structuredClone(c) });
  return Object.fromEntries(customers.filter((c) => c.addrs?.length).map((c) => [c.id, c.addrs!]));
}
/* máy chủ trả hồ sơ khách mới nhất (sau bán, trả, thu nợ): cập nhật kho dùng chung, không coi là sửa */
export function custApply(c: Customer | undefined) {
  if (!c) return;
  const x = customers.find((y) => y.id === c.id);
  if (x) Object.assign(x, { ...c, pm: { ...x.pm, ...c.pm } }); else customers.push(c);
  const y = customers.find((z) => z.id === c.id)!;
  csnap.set(c.id, { k: ckey(y), c: structuredClone(y) });
}
/* tồn mới + lít lon đang khui sau bán / trả (máy chủ là gốc) */
export type CutSrv = Record<string, NonNullable<Product['cut']>>;
/* tồn đổi (bán / nhập / máy khác): Hàng hoá lọc / sắp lại (không đụng catVer: POS không dựng lại chuỗi tìm sau mỗi bill) */
let stv = 0;
export const stockVer = () => stv;
export function stockApply(st: { pid: string; vid: string | null; v: number }[] = [], open: Record<string, Record<string, number>> = {}, cut: CutSrv = {}) {
  if (!st.length && !Object.keys(open).length && !Object.keys(cut).length) return; /* 2026-11-24: lệnh không đổi tồn (thu nợ, sổ quỹ…) → Hàng hoá / ô bộ ghim không lọc, dựng lại */
  stv++;
  for (const [pid, c] of Object.entries(cut)) { const p = products.find((y) => y.id === pid); if (p) p.cut = c; }
  for (const x of st) {
    const p = products.find((y) => y.id === x.pid);
    if (!p) continue;
    if (x.vid && p.variants) p.variants.stock[x.vid] = x.v; else p.stock = x.v;
  }
  for (const [pid, o] of Object.entries(open)) { const p = products.find((y) => y.id === pid); if (p?.pour) p.pour.open = o; }
}
/* CN-1: máy khác vừa sửa → nhận hàng / khách mới nhất; bỏ qua cái máy này đang sửa dở chưa gửi (không ghi đè) */
export function prodPull(ps: Product[]) {
  srvProducts(ps.filter((s) => {
    const p = products.find((y) => y.id === s.id), o = snap.get(s.id);
    if (!p || !o || key(p) === o.k) return true;
    /* chống ghi đè (lỗ 4): hàng đang sửa dở vẫn nhận giá trị mới ở ô chưa sửa (quầy không hiện giá cũ) */
    setP(p, merge3(o.p, p, s) as Record<string, unknown>); o.p = structuredClone(s); bumpCat();
    return false;
  }));
}
export function custPull(cs: Customer[]) {
  for (const c of cs) {
    const x = customers.find((y) => y.id === c.id), o = csnap.get(c.id);
    if (!x || !o || ckey(x) === o.k) custApply(c);
    else { Object.assign(x, merge3(o.c, x, c, '', NONE)); o.c = structuredClone(c); } /* chống ghi đè: khách đang sửa dở vẫn nhận ô chưa sửa (nợ, điểm, ô máy khác đổi) */
  }
}
const NONE = new Set<string>();
/* chống ghi đè khách ("đồng ý" 2026-12-06): bản gốc gửi kèm khi lưu khách · nhận bản máy chủ + báo ô trùng (hạn mức không hiện số) */
export const cbase0Of = (c: Customer) => csnap.get(c.id)?.c ?? c;
const CLB: Record<string, string> = { name: 'Tên', alias: 'Tên gọi khác', type: 'Loại khách', member: 'Thành viên', group: 'Nhóm giá', limit: 'Hạn mức nợ', phones: 'SĐT', phone: 'SĐT', phoneLabel: 'SĐT', memo: 'Ghi nhớ', sup: 'NCC liên kết', arch: 'Lưu trữ', billOpts: 'Tuỳ chọn in HĐ', notes: 'Ghi chú hàng', addrs: 'Địa chỉ giao' };
export function custSaved(r: Customer & { lost?: string[][] }) {
  const lost = r.lost ?? [];
  delete r.lost; custApply(r);
  if (lost.length) setTimeout(() => toast(`Lưu ý: máy khác vừa sửa khách ${r.name} — giữ bản máy khác ở ${[...new Set(lost.map((x) => CLB[x[0]] ?? x.join(' › ')))].join(', ')}; phần bạn sửa các ô này chưa lưu`), 300);
  return r;
}
/* hoá đơn / trả hàng / thu nợ: chờ phần sửa hàng, khách gửi xong (hàng mới tạo ở POS phải có trên máy chủ trước) rồi gửi; lỗi ném ra cho hộp đang mở báo */
export async function post<T>(path: string, body: unknown): Promise<T> {
  await push();
  const r = await api.post<T & { stock?: { pid: string; vid: string | null; v: number }[]; open?: Record<string, Record<string, number>>; cust?: Customer; cut?: CutSrv }>(path, body);
  stockApply(r.stock, r.open, r.cut);
  custApply(r.cust);
  return r;
}

/* ---------- mua hàng (bước 7b) ---------- */
/* bước 7d sổ quỹ: phiếu thu / chi ngoài bill hôm nay; Chủ / Người nhà thêm số dư + CK chờ đối soát (G3) */
export interface CashSrv { docs: CashDoc[]; bal?: { tm: number; nh: number }; ck?: { no: string; cid: string; who: string; amt: number; at: string }[] }

export type LastBuy = Record<string, Buy2 & { d: string; ncc: string; pk?: number; kpu?: number }>;
export type PurSrv = Pick<PurState, 'sup' | 'rc' | 'po' | 'need' | 'open' | 'credit' | 'pc' | 'tn' | 'adj' | 'quotes' | 'counts' | 'recount' | 'ck' | 'debt'> & { lastBuy: LastBuy; sug?: PurState['sug'] /* MH-8C3 */ };
/* hàng sau phiếu nhập / trả NCC (vốn, tồn, cách tính vốn) + giá nhập gần nhất (M6): máy chủ là gốc, cập nhật kho dùng chung, không coi là sửa */
/* BH-4: thêm / cập nhật hàng máy chủ vừa tạo (mã hàng tạm mua ngoài) vào danh mục đang mở */
export function prodPut(ps: Product[] = []) {
  if (!ps.length) return; /* 2026-11-24: lệnh không trả hàng nào → không xoá chuỗi tìm đã nhớ (20.000 mã dựng lại giữa lúc gõ) */
  bumpCat(); stv++; /* PERF-1 · hàng máy chủ trả về mang cả tồn mới (máy khác bán) → danh sách dựng theo tồn (ô bộ ghim, lưới ghim POS) dựng lại */
  for (const s of ps) { const p = products.find((y) => y.id === s.id); if (p) Object.assign(p, s); else products.push(s); snap.set(s.id, { k: key(p ?? s), p: structuredClone(s) }); } /* đã có trên máy chủ: không gửi tạo lại */
}
export function prodApply(ps: Product[] = [], last: LastBuy = {}) {
  if (!ps.length && !Object.keys(last).length) return;
  bumpCat(); stv++; /* PERF-1 · hàng máy chủ trả về mang cả tồn mới (máy khác bán) → danh sách dựng theo tồn (ô bộ ghim, lưới ghim POS) dựng lại */
  const at = new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }), seen = new Set<string>();
  for (const s of ps) {
    const p = products.find((y) => y.id === s.id);
    if (!p) continue;
    for (const k of [null, ...Object.keys(s.variants?.cost ?? {})]) {
      const o = costOf(p, k), v = k ? s.variants!.cost![k] : s.costFix;
      if (v != null && o !== v) HH.clog.push({ pid: p.id, k, o, v, by: 'Phiếu nhập', at });
    }
    Object.assign(p, s, { costAt: at });
  }
  for (const [k, x] of Object.entries(last)) { /* mới nhất trước: lần đầu gặp hàng = lần nhập gần nhất của hàng */
    over.last[k] = x.v; over.buy[k] = { v: x.v, n: x.n, p: x.p, ck: x.ck, w: x.w }; /* GN-1 */
    if (x.pk) over.lastKg[k] = { pk: x.pk, kpu: x.kpu ?? 0 }; else delete over.lastKg[k]; /* NKG-1 */
    const pid = k.split('|')[0], p = products.find((y) => y.id === pid);
    if (p && !seen.has(pid)) { seen.add(pid); p.lastAt = x.d; p.lastNcc = x.ncc; }
  }
  for (const p of products) if (seen.has(p.id) || ps.some((s) => s.id === p.id)) snap.set(p.id, { k: key(p), p: structuredClone(p) });
}
/* Hồ sơ v3 · GĐ4: hàng máy chủ trả về sau rã / tách / chuyển loại → thay / thêm vào kho hàng dùng chung, không coi là sửa cần gửi lại */
export function srvProducts(ps: Product[]) {
  if (!ps.length) return; /* máy chủ không trả hàng đổi (hỏi định kỳ) → giữ chuỗi tìm đã nhớ */
  bumpCat(); stv++; /* PERF-1 · hàng máy chủ trả về mang cả tồn mới (máy khác bán) → danh sách dựng theo tồn (ô bộ ghim, lưới ghim POS) dựng lại */
  for (const s of ps) {
    const p = products.find((y) => y.id === s.id);
    if (p) { /* lần nhập gần nhất / NCC / ngày vốn: máy chủ gửi ô mẫu trống (số thật đến từ lastBuy khi tải) → không để bản cập nhật tự động xoá mất */
      for (const k of ['lastAt', 'lastNcc', 'costAt'] as const) if (!s[k] && p[k]) s[k] = p[k];
      for (const k of Object.keys(p) as (keyof Product)[]) if (!(k in s)) delete p[k]; Object.assign(p, s);
    } else products.push(s);
    /* lỗi 2026-12-05 (giá mới bị máy khác đè về giá cũ): mốc so = hồ sơ TRÊN MÁY sau khi nhận (ô mới nối cuối → thứ tự khác bản máy chủ; so key(s) = tưởng sửa dở mãi, bỏ qua giá máy khác đổi rồi gửi bản cũ đè) */
    snap.set(s.id, { k: key(p ?? s), p: structuredClone(s) });
  }
  defsAdd(ps);
}
/* GTH-1: máy chủ vừa đổi thương hiệu một lượt → sửa trên máy, không coi là sửa cần gửi lại (hàng đang sửa dở vẫn giữ phần sửa dở) */
export function brandSet(ps: [string, string][]) {
  if (!ps.length) return;
  bumpCat();
  const by = new Map(products.map((p) => [p.id, p]));
  for (const [id, b] of ps) {
    const p = by.get(id), o = snap.get(id);
    if (!p) continue;
    const clean = !o || key(p) === o.k;
    p.brand = b;
    if (o) { o.p.brand = b; if (clean) o.k = key(p); }
  }
}
/* UT-1: máy chủ vừa cắm / gỡ cờ → sửa trên máy, không coi là sửa cần gửi lại (như brandSet) */
let pv = 0; /* đổi cờ → kết quả tìm POS xếp lại (không theo catVer: tránh dò lại 20.000 mã mỗi lần tồn đổi) */
export const prioVer = () => pv;
export function prioSet(ids: string[], pr: Product['prio'] | null) {
  bumpCat(); pv++;
  const by = new Map(products.map((p) => [p.id, p]));
  for (const id of ids) {
    const p = by.get(id), o = snap.get(id);
    if (!p) continue;
    const clean = !o || key(p) === o.k;
    if (pr) p.prio = pr; else delete p.prio;
    if (o) { if (pr) o.p.prio = pr; else delete o.p.prio; if (clean) o.k = key(p); }
  }
}
export async function srvPost<T>(path: string, body: unknown): Promise<T> { await push(); await busy; return api.post<T>(path, body); }
export async function srvGet<T>(path: string): Promise<T> { return api.get<T>(path); }
/* In tem: thay hàng trên máy bằng bản máy chủ mới nhất (giá máy khác vừa đổi), không coi là sửa cần gửi lại */
export async function fresh(ids: string[]) {
  bumpCat(); /* PERF-1 */
  if (MOCK || !ids.length) return;
  await busy;
  for (const s of await api.get<Product[]>('catalog/products?ids=' + ids.map(encodeURIComponent).join(','))) {
    const p = products.find((y) => y.id === s.id);
    if (p) { Object.assign(p, s); snap.set(p.id, { k: key(p), p: structuredClone(p) }); }
  }
}
/* mua hàng: chờ phần sửa hàng gửi xong (hàng mới tạo trong hộp nhập phải có trên máy chủ) rồi gửi; nhận lại cả trạng thái mua hàng */
export async function purPost<T>(path: string, body: unknown, put = false) {
  await push();
  const r = await (put ? api.put : api.post)<T & { pur: PurSrv; prods?: Product[]; stock?: { pid: string; vid: string | null; v: number }[] }>(path, body);
  prodApply(r.prods, r.pur.lastBuy);
  stockApply(r.stock);
  return r;
}

const msgOf = (e: unknown) => (e instanceof ApiErr ? e.message : String(e));
const fail = (what: string, e: unknown) => toast(`Chưa lưu được ${what}: ${msgOf(e)}`);
/* lỗi lần gửi gần nhất của từng hàng: hồ sơ chờ máy chủ trả lời rồi mới đóng (trước đây đóng ngay → máy chủ từ chối thì dữ liệu vừa điền mất) */
const perr = new Map<string, string>();
/* GP-1: hàng vừa sửa giá / vốn ở hộp Thông tin hàng POS → lần gửi kế ghi nhật ký giá / vốn nguồn "POS: lý do" ('' = "POS") */
export const posWhy = new Map<string, string>();
/* VDV-1: vốn gõ theo đơn vị khác đơn vị chính ("310.000/thùng") → máy chủ nối vào nguồn nhật ký vốn */
export const costNote = new Map<string, string>();
/* A2 (người dùng 2026-12-05: Lưu / Lưu & thêm mới chậm): hồ sơ chỉ chờ gửi nhóm + cấu hình + ĐÚNG hàng đó (trước: chờ dò cả 20.000 mã + khách) — phần còn lại gửi sau */
export async function saved(id: string) {
  perr.delete(id);
  /* HHP-2 (đo 2026-12-10: Lưu & bản sao 720 ms, đợi lượt dò 20.000 mã đang chạy 300 ms+): không xếp sau lượt dò — gửi nhóm + cấu hình + đúng hàng này ngay
     (meta xếp hàng riêng, sendP khoá theo mã nên lượt dò không gửi trùng); lượt dò phần còn lại chạy sau 1 giây (không tranh máy lúc mở hồ sơ kế) */
  if (sCats !== '') { await meta(); const p = products.find((x) => x.id === id); if (p) await sendP(p); }
  setTimeout(() => void push(), 1000); return perr.get(id) ?? '';
}

/* nhóm hàng + cấu hình đổi → gửi (trước hàng: hàng mới có thể dùng nhóm mới) · xếp hàng riêng (lượt dò và Lưu hồ sơ gọi cùng lúc không gửi đôi) */
let metaQ: Promise<void> = Promise.resolve();
const meta = () => (metaQ = metaQ.then(sendMeta));
async function sendMeta() {
  const c = JSON.stringify(cats);
  if (c !== sCats) {
    try { await api.put('catalog/cats', cats); sCats = c; } catch (e) { cats.splice(0, cats.length, ...JSON.parse(sCats)); fail('nhóm hàng', e); }
  }
  for (const k of Object.keys(SET) as SetKey[]) {
    const v = JSON.stringify(SET[k]());
    if (v === sSet[k]) continue;
    try { await api.put('catalog/settings/' + k, SET[k]()); sSet[k] = v; } catch (e) { fail('cấu hình', e); }
  }
}
/* gửi một hàng nếu khác bản máy chủ đã nhận · HHP-2: mỗi mã một lệnh gửi một lúc (lượt dò + Lưu hồ sơ chạy song song) */
const fly = new Map<string, Promise<void>>();
async function sendP(p: Product) {
  while (fly.has(p.id)) await fly.get(p.id);
  const x = sendP1(p); fly.set(p.id, x);
  try { await x; } finally { fly.delete(p.id); }
}
async function sendP1(p: Product) {
  const o = snap.get(p.id), k = key(p);
  if (o?.k === k) return;
  bumpCat(); /* PERF-1: hàng đổi → chuỗi tìm POS dựng lại */
  /* lỗi 2026-12-05 (đổi giá hàng loạt có hàng không lưu): hàng bị sửa TRONG LÚC đang gửi → trước chụp bản sau khi trả lời = coi như đã gửi, lần sửa đó mất. Nay nhớ bản đã gửi, sửa giữa chừng thì lần sau gửi lại */
  const sent = structuredClone(p);
  try {
    const w = posWhy.get(p.id), cu = costNote.get(p.id), qs = [...(w != null ? ['pos=' + encodeURIComponent(w)] : []), ...(cu ? ['cu=' + encodeURIComponent(cu)] : [])].join('&'), saved = await (o ? api.put<Product & { lost?: string[][] }>('catalog/products/' + encodeURIComponent(p.id) + (qs ? '?' + qs : ''), { ...p, base0: edBase.get(p.id) ?? o.p }) : api.post<Product & { lost?: string[][] }>('catalog/products', p));
    posWhy.delete(p.id); costNote.delete(p.id); edBase.delete(p.id);
    const dirty = key(p) !== k, lost = saved.lost ?? [];
    delete saved.lost;
    /* máy chủ là gốc: nhận bản đã lưu ở mọi ô người dùng không sửa thêm trong lúc gửi (trạng thái chờ duyệt, vốn đầu HM-1C3, mã tự sinh H7 / H8,
       ô máy khác vừa đổi mà máy chủ giữ — chống ghi đè); giữ tồn đang hiện */
    setP(p, merge3(sent, p, saved) as Record<string, unknown>);
    Object.assign(p, { by: saved.by, no: saved.no });
    if (lost.length) setTimeout(() => toast(`Lưu ý: máy khác vừa sửa ${p.name} — giữ bản máy khác ở ${lostText(lost, saved)}; phần bạn sửa các ô này chưa lưu`), 300); /* sau thông báo "Đã lưu" của hộp đang đóng (một ô thông báo: báo sau che báo trước) */
    if (p.variants && saved.variants) p.variants.no = saved.variants.no;
    if (saved.cut) p.cut = { ...saved.cut }; /* CL-2: đoạn dở khai khi tạo hàng → máy chủ cấp mã #R */
    if (!o && saved.no) codes.seq = Math.max(codes.seq, +saved.no.replace(/\D/g, ''));
    if (o) { /* H2: giá lẻ đổi → Cần in lại tem kệ (máy chủ cũng ghi) */
      const ch = [...(o.p.base !== p.base ? [p.id + '|'] : []), ...Object.entries(p.variants?.price ?? {}).filter(([k, v]) => (o.p.variants?.price[k] ?? v) !== v).map(([k]) => p.id + '|' + k)];
      /* HH-6: kệ đổi → tem kệ (in tên kệ) cần in lại; giá bán đổi → mốc đổi giá = bây giờ (máy chủ ghi nhật ký giá) */
      if ((o.p.shelf ?? '') !== (p.shelf ?? '')) ch.push(...(p.variants ? Object.keys(p.variants.price).map((k) => p.id + '|' + k) : [p.id + '|']));
      for (const x of ch) if (!reprint.includes(x)) reprint.push(x);
    }
    /* lỗi 2026-12-05 (A1): mốc đổi giá lấy từ máy chủ sau khi lưu (máy chủ chỉ ghi khi giá bán thật sự đổi) — không tự đặt "bây giờ" ở máy */
    for (const f of ['pAt', 'tA', 'cA'] as const) if (f in saved) (p as unknown as Record<string, unknown>)[f] = saved[f]; else delete p[f];
    snap.set(p.id, { k: dirty ? '' : key(p), p: structuredClone(saved) }); /* bản gốc lần lưu sau = bản máy chủ vừa lưu */
    perr.delete(p.id); defsAdd([p]);
    /* hàng mới có tồn (gõ ở hồ sơ / hộp Hàng mới trên POS): máy chủ chỉ nhận tồn qua sổ kho → phiếu điều chỉnh "Tồn khi tạo hàng" (V2-3) */
    /* Vốn đầu ("đồng ý VD-1…VD-4"): dòng tồn kèm vốn của loại (vốn đầu kỳ, máy chủ chỉ nhận từ Chủ / Người nhà) */
    const ls = p.variants ? Object.entries(p.variants.stock).filter(([, v]) => v).map(([vid, v]) => ({ pid: p.id, vid, v, ...(p.variants!.cost?.[vid] ? { cost: p.variants!.cost[vid] } : {}) })) : p.stock ? [{ pid: p.id, vid: '', v: p.stock, ...(sent.cost0 && cmOf(sent) !== 'cd' ? { cost: sent.cost0 } : {}) /* vốn đầu lấy bản đã gửi: máy chủ không trả cost0, merge3 đã xoá khỏi p */ }] : [];
    if (!o) await flushPend(p, sent.imgs).catch((e) => fail('ảnh ' + p.name, e)); /* ảnh chọn lúc tạo hàng (người dùng 2026-12-07) */
    if (!o && ls.length && saved.st !== 'cho') await api.post('inventory/adjust', { why: 'Tồn khi tạo hàng', lines: ls }).catch((e) => fail('tồn ' + p.name, e));
  } catch (e) {
    perr.set(p.id, msgOf(e)); posWhy.delete(p.id); costNote.delete(p.id); edBase.delete(p.id);
    if (o) Object.assign(p, structuredClone(o.p)); else products.splice(products.indexOf(p), 1);
    fail(p.name || 'hàng mới', e);
  }
}
/* gửi lần lượt (không chồng lệnh); lỗi thì trả hàng về bản máy chủ rồi báo (thông báo làm màn hình vẽ lại), không để màn hình lệch với dữ liệu thật */
let pend: Promise<void> | null = null; /* HHP-2: đã có lượt dò chờ chạy → không xếp thêm lượt (lượt đó sẽ thấy mọi sửa đổi tới lúc chạy) */
export function push() {
  if (net.off) return Promise.resolve(); /* OFF-1: danh mục đang là bản sao (không vốn): không bao giờ gửi ngược lên máy chủ */
  if (pend) return pend;
  pend = busy = busy.then(async () => {
    pend = null;
    if (sCats === '') return; /* chưa nạp danh mục / khách (VD máy chỉ soạn đơn): dữ liệu đang là mẫu, không gửi gì */
    await meta();
    let n = 0; /* PERF-1: dò thay đổi từng đợt 300 mục rồi nhường máy (20.000 mã dò một mạch = máy quầy khựng sau mỗi phím / cú bấm) */
    const breathe = () => (++n % 300 ? undefined : new Promise((r) => setTimeout(r)));
    for (const c of [...customers]) {
      await breathe();
      const o = csnap.get(c.id), k = ckey(c);
      if (o?.k === k || c.id === 'walk') continue;
      try {
        custSaved(await (o ? api.put<Customer>('sales/customers/' + encodeURIComponent(c.id), { ...c, base0: o.c }) : api.post<Customer>('sales/customers', c)));
      } catch (e) {
        if (o) Object.assign(c, structuredClone(o.c)); else customers.splice(customers.indexOf(c), 1);
        fail('khách ' + c.name, e);
      }
    }
    for (const p of [...products]) { await breathe(); await sendP(p); }
  });
  return busy;
}

/* phiếu điều chỉnh tồn: máy chủ ghi sổ kho; lỗi thì báo (số trên màn hình sẽ đúng lại khi tải lại danh mục).
   Gửi phần sửa hàng trước (hồ sơ vừa khai loại mới rồi gõ tồn loại đó: máy chủ phải có loại trước khi nhận tồn) */
export function pushAdjust(lines: { pid: string; vid: string | null; v: number }[], why: string) {
  push();
  busy = busy.then(async () => {
    try { await api.post('inventory/adjust', { why, lines: lines.map((l) => ({ pid: l.pid, vid: l.vid ?? '', v: l.v })) }); } catch (e) { fail('phiếu điều chỉnh tồn', e); }
  });
}

export const flushed = () => busy;
