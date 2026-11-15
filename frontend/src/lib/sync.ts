/* Danh mục lưu ở máy chủ (bước 3): sau đăng nhập tải một lần rồi đổ vào kho dùng chung (data/mock.ts) để POS và Hàng hoá chạy như cũ.
   Ghi: sau mỗi thao tác (gõ / bấm / đổi ô) so hàng, cây nhóm, cấu hình với bản đã lưu → gửi phần đổi (hàng: PUT/POST; nhóm: PUT cây; cấu hình: PUT khoá).
   ponytail: so bằng JSON toàn danh mục mỗi lần (vài ms với ~2.000 mã); chuyển sang đánh dấu "bẩn" tại chỗ sửa nếu danh mục lên hàng chục nghìn mã.
   Tồn không đi đường này: sửa tồn ở Hàng hoá là phiếu điều chỉnh (items.adjStock → POST inventory/adjust).
   Bước 7a: khách (sửa hồ sơ / ghi chú / địa chỉ nhớ → PUT như hàng), hoá đơn, trả hàng, thu nợ ở máy chủ.
   Bước 7b: NCC, phiếu nhập, đơn mua, trả nợ / trả hàng NCC, Cần mua, báo giá NCC ở máy chủ (pur.ts tính để hiện; máy chủ tính lại vốn, tồn). */
import { attrDefs, bumpCat, cats, cmpSets, customers, links, pinned, products, reprint, shop, store, svcp, zones } from '../data/mock';
import type { AttrDef, CashDoc, Category, Customer, Invoice, PinnedSet, Product } from './types';
import { api, ApiErr, MOCK } from './api';
import { cmOf, HH, onAdj } from './items';
import { codes } from './bars';
import { costOf, over, setHold } from './pricing';
import type { PurState } from './pur';

export interface Catalog { cats: Category[]; shop: typeof shop; groups: { n: string; k: number }[]; attrDefs: AttrDef[]; pinned: PinnedSet[]; products: Product[]; hold?: Record<string, number> /* MH-2 */; zones?: typeof zones; reprint?: string[]; cmpSets?: typeof cmpSets; links?: typeof links; codes?: typeof codes; svcPrint?: typeof svcp }

const SET = { groups: () => HH.groups, attrDefs: () => attrDefs, pinned: () => pinned, shop: () => shop, zones: () => zones } as const;
type SetKey = keyof typeof SET;
/* tồn không so (đi qua phiếu); khoá loại vẫn so vì có khoá = có loại (VAR-08) */
/* lít lon đang khui (VAR-10) đổi khi bán, như tồn: không gửi như sửa hàng */
/* đoạn dở + số cuộn nguyên (7d) đổi khi bán, như tồn */
const key = (p: Product) => JSON.stringify({ ...p, stock: 0, variants: p.variants && { ...p.variants, stock: Object.keys(p.variants.stock).sort() }, pour: p.pour && { ...p.pour, open: 0 }, imgs: 0 /* HH-7: ảnh gửi bằng lệnh riêng */, cut: p.cut && { roll: p.cut.roll, keep: p.cut.keep } });
const snap = new Map<string, { k: string; p: Product }>();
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
  cmpSets.splice(0, cmpSets.length, ...(c.cmpSets ?? []));
  links.splice(0, links.length, ...(c.links ?? []));
  attrDefs.splice(0, attrDefs.length, ...c.attrDefs);
  for (const a of attrDefs) { /* giá trị dùng chung = giá trị các hàng đang dùng + bộ mẫu (như dữ liệu mẫu) */
    const used = products.flatMap((p) => p.variants?.attrs.find((x) => x.key === a.key)?.values ?? []), pre = (a.presets ?? []).flatMap((x) => x.vals);
    a.values = [...new Set([...(a.values ?? []), ...used, ...pre])].sort((x, y) => x.localeCompare(y, 'vi', { numeric: true }));
  }
  onAdj.f = pushAdjust;
  mark();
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
export interface Sales { invoices: Invoice[]; rets: { no: string; hd: string; refund: number; ex: number; how: string; back: 'kho' | 'loi'; reason: string }[] }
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
export function stockApply(st: { pid: string; vid: string | null; v: number }[] = [], open: Record<string, Record<string, number>> = {}, cut: CutSrv = {}) {
  for (const [pid, c] of Object.entries(cut)) { const p = products.find((y) => y.id === pid); if (p) p.cut = c; }
  for (const x of st) {
    const p = products.find((y) => y.id === x.pid);
    if (!p) continue;
    if (x.vid && p.variants) p.variants.stock[x.vid] = x.v; else p.stock = x.v;
  }
  for (const [pid, o] of Object.entries(open)) { const p = products.find((y) => y.id === pid); if (p?.pour) p.pour.open = o; }
}
/* CN-1: máy khác vừa sửa → nhận hàng / khách mới nhất; bỏ qua cái máy này đang sửa dở chưa gửi (không ghi đè) */
export function prodPull(ps: Product[]) { srvProducts(ps.filter((s) => { const p = products.find((y) => y.id === s.id), o = snap.get(s.id); return !p || !o || key(p) === o.k; })); }
export function custPull(cs: Customer[]) { for (const c of cs) { const x = customers.find((y) => y.id === c.id), o = csnap.get(c.id); if (!x || !o || ckey(x) === o.k) custApply(c); } }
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

export type LastBuy = Record<string, { v: number; d: string; ncc: string }>;
export type PurSrv = Pick<PurState, 'sup' | 'rc' | 'po' | 'need' | 'open' | 'credit' | 'pc' | 'tn' | 'adj' | 'quotes' | 'counts' | 'recount' | 'ck'> & { lastBuy: LastBuy; sug?: PurState['sug'] /* MH-8C3 */ };
/* hàng sau phiếu nhập / trả NCC (vốn, tồn, cách tính vốn) + giá nhập gần nhất (M6): máy chủ là gốc, cập nhật kho dùng chung, không coi là sửa */
/* BH-4: thêm / cập nhật hàng máy chủ vừa tạo (mã hàng tạm mua ngoài) vào danh mục đang mở */
export function prodPut(ps: Product[] = []) {
  bumpCat(); /* PERF-1 */
  for (const s of ps) { const p = products.find((y) => y.id === s.id); if (p) Object.assign(p, s); else products.push(s); snap.set(s.id, { k: key(s), p: structuredClone(s) }); } /* đã có trên máy chủ: không gửi tạo lại */
}
export function prodApply(ps: Product[] = [], last: LastBuy = {}) {
  bumpCat(); /* PERF-1 */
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
    over.last[k] = x.v;
    const pid = k.split('|')[0], p = products.find((y) => y.id === pid);
    if (p && !seen.has(pid)) { seen.add(pid); p.lastAt = x.d; p.lastNcc = x.ncc; }
  }
  for (const p of products) if (seen.has(p.id) || ps.some((s) => s.id === p.id)) snap.set(p.id, { k: key(p), p: structuredClone(p) });
}
/* Hồ sơ v3 · GĐ4: hàng máy chủ trả về sau rã / tách / chuyển loại → thay / thêm vào kho hàng dùng chung, không coi là sửa cần gửi lại */
export function srvProducts(ps: Product[]) {
  bumpCat(); /* PERF-1 */
  for (const s of ps) {
    const p = products.find((y) => y.id === s.id);
    if (p) { /* lần nhập gần nhất / NCC / ngày vốn: máy chủ gửi ô mẫu trống (số thật đến từ lastBuy khi tải) → không để bản cập nhật tự động xoá mất */
      for (const k of ['lastAt', 'lastNcc', 'costAt'] as const) if (!s[k] && p[k]) s[k] = p[k];
      for (const k of Object.keys(p) as (keyof Product)[]) if (!(k in s)) delete p[k]; Object.assign(p, s);
    } else products.push(s);
    snap.set(s.id, { k: key(s), p: structuredClone(s) });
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
export async function saved(id: string) { perr.delete(id); push(); await busy; return perr.get(id) ?? ''; }

/* gửi lần lượt (không chồng lệnh); lỗi thì trả hàng về bản máy chủ rồi báo (thông báo làm màn hình vẽ lại), không để màn hình lệch với dữ liệu thật */
export function push() {
  busy = busy.then(async () => {
    if (sCats === '') return; /* chưa nạp danh mục / khách (VD máy chỉ soạn đơn): dữ liệu đang là mẫu, không gửi gì */
    const c = JSON.stringify(cats);
    if (c !== sCats) {
      try { await api.put('catalog/cats', cats); sCats = c; } catch (e) { cats.splice(0, cats.length, ...JSON.parse(sCats)); fail('nhóm hàng', e); }
    }
    for (const k of Object.keys(SET) as SetKey[]) {
      const v = JSON.stringify(SET[k]());
      if (v === sSet[k]) continue;
      try { await api.put('catalog/settings/' + k, SET[k]()); sSet[k] = v; } catch (e) { fail('cấu hình', e); }
    }
    let n = 0; /* PERF-1: dò thay đổi từng đợt 300 mục rồi nhường máy (20.000 mã dò một mạch = máy quầy khựng sau mỗi phím / cú bấm) */
    const breathe = () => (++n % 300 ? undefined : new Promise((r) => setTimeout(r)));
    for (const c of [...customers]) {
      await breathe();
      const o = csnap.get(c.id), k = ckey(c);
      if (o?.k === k || c.id === 'walk') continue;
      try {
        custApply(await (o ? api.put<Customer>('sales/customers/' + encodeURIComponent(c.id), c) : api.post<Customer>('sales/customers', c)));
      } catch (e) {
        if (o) Object.assign(c, structuredClone(o.c)); else customers.splice(customers.indexOf(c), 1);
        fail('khách ' + c.name, e);
      }
    }
    for (const p of [...products]) {
      await breathe();
      const o = snap.get(p.id), k = key(p);
      if (o?.k === k) continue;
      bumpCat(); /* PERF-1: hàng đổi → chuỗi tìm POS dựng lại */
      try {
        const saved = await (o ? api.put<Product>('catalog/products/' + encodeURIComponent(p.id), p) : api.post<Product>('catalog/products', p));
        /* máy chủ là gốc: nhận lại trạng thái (nhân viên tạo hàng → chờ duyệt), giữ tồn đang hiện */
        Object.assign(p, { st: saved.st, by: saved.by, no: saved.no, bars: saved.bars, barcode: saved.barcode, ...('costFix' in saved ? { costFix: saved.costFix } : {}) }); /* HM-1C3: vốn máy chủ lưu (BQ: vốn đầu) → lần sửa sau không xoá vốn */ /* H7 / H8: Mã số + mã tự sinh do máy chủ cấp */
        if (p.variants && saved.variants) p.variants.no = saved.variants.no;
        if (saved.cut) p.cut = { ...saved.cut }; /* CL-2: đoạn dở khai khi tạo hàng → máy chủ cấp mã #R */
        if (!o && saved.no) codes.seq = Math.max(codes.seq, +saved.no.replace(/\D/g, ''));
        if (o) { /* H2: giá lẻ đổi → Cần in lại tem kệ (máy chủ cũng ghi) */
          const ch = [...(o.p.base !== p.base ? [p.id + '|'] : []), ...Object.entries(p.variants?.price ?? {}).filter(([k, v]) => (o.p.variants?.price[k] ?? v) !== v).map(([k]) => p.id + '|' + k)];
          /* HH-6: kệ đổi → tem kệ (in tên kệ) cần in lại; giá bán đổi → mốc đổi giá = bây giờ (máy chủ ghi nhật ký giá) */
          if ((o.p.shelf ?? '') !== (p.shelf ?? '')) ch.push(...(p.variants ? Object.keys(p.variants.price).map((k) => p.id + '|' + k) : [p.id + '|']));
          for (const x of ch) if (!reprint.includes(x)) reprint.push(x);
          const ps = (x: Product) => JSON.stringify([x.base, x.gp, x.units, x.tiers, x.variants?.price, Object.values(x.variants?.ov ?? {}).map((v) => [v.gp, v.gx, v.ugp, v.tiers])]);
          if (ps(o.p) !== ps(p)) p.pAt = new Date().toISOString();
        } else p.pAt = new Date().toISOString();
        snap.set(p.id, { k: key(p), p: structuredClone(p) }); perr.delete(p.id);
        /* hàng mới có tồn (gõ ở hồ sơ / hộp Hàng mới trên POS): máy chủ chỉ nhận tồn qua sổ kho → phiếu điều chỉnh "Tồn khi tạo hàng" (V2-3) */
        /* Vốn đầu ("đồng ý VD-1…VD-4"): dòng tồn kèm vốn của loại (vốn đầu kỳ, máy chủ chỉ nhận từ Chủ / Người nhà) */
        const ls = p.variants ? Object.entries(p.variants.stock).filter(([, v]) => v).map(([vid, v]) => ({ pid: p.id, vid, v, ...(p.variants!.cost?.[vid] ? { cost: p.variants!.cost[vid] } : {}) })) : p.stock ? [{ pid: p.id, vid: '', v: p.stock, ...(p.cost0 && cmOf(p) !== 'cd' ? { cost: p.cost0 } : {}) }] : [];
        if (!o && ls.length && saved.st !== 'cho') await api.post('inventory/adjust', { why: 'Tồn khi tạo hàng', lines: ls }).catch((e) => fail('tồn ' + p.name, e));
      } catch (e) {
        perr.set(p.id, msgOf(e));
        if (o) Object.assign(p, structuredClone(o.p)); else products.splice(products.indexOf(p), 1);
        fail(p.name || 'hàng mới', e);
      }
    }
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
