/* OFF-1 kho trên máy (IndexedDB), dùng chung luồng nền (off.worker.ts) và trang (off.ts).
   kv: dev (máy + khoá) · meta (giờ chép, thế hệ, phiên bản mảng, mã băm, tên người) · base (danh mục trừ hàng) · cs (khách) · lock (sai mã) · von (OFF-2: gói giá vốn máy chủ đã mã hoá, chỉ máy được chỉ định) · vlock (sai mật khẩu xem vốn)
   Đợt 2: queue (bill chờ gửi, theo thứ tự bán) · sent (đã gửi, giữ 30 ngày) · kv seq {no, n} số tạm đã dùng · kv bills giỏ đang mở lúc mất kết nối. Gỡ máy / tắt công tắc KHÔNG đụng queue, sent
   ps: hàng chia 40 gói theo mã hàng → sửa một hàng chỉ ghi lại một gói, đọc 20.000 mã chỉ 40 lần */
import type { Customer, Product } from './types';
import type { Eff, Qb, Sb } from './offq';
export type { Eff };

export interface Dev { id: number; key: string; no: number; name: string }
export interface Meta { ban?: boolean /* Đợt 2 cho thanh toán */; seq?: number; at: number; srv: string; gen: string; n: number; cn: number; ver: Record<string, number>; code: { h: string; salt: string; it: number }; people: { id: number; name: string }[]; von?: { h: string; salt: string; it: number } }
export interface VonBox { h: string; salt: string; it: number; iv: string; ct: string }
export interface Snap { ban: boolean; seq: number; full: boolean; at: string; gen: string; n: number; ver: Record<string, number>; may: { id: number; no: number; name: string }; code: Meta['code']; people: Meta['people']; base: object; cs: Customer[]; ps: Product[]; von?: VonBox | { h: string } | null }
export const PARTS = 40, MAX_AGE = 3 * 864e5; /* quá 3 ngày ngừng bán (đã chốt, câu 4) */

let db: Promise<IDBDatabase> | null = null;
export const open = () => (db ??= new Promise<IDBDatabase>((ok, bad) => {
  const r = indexedDB.open('spos-off', 2);
  r.onupgradeneeded = (e) => { const d = r.result; if (e.oldVersion < 1) { d.createObjectStore('kv'); d.createObjectStore('ps'); } if (e.oldVersion < 2) { d.createObjectStore('queue', { keyPath: 'k', autoIncrement: true }); d.createObjectStore('sent', { keyPath: 'tam' }); } };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); };
  r.onerror = () => bad(r.error);
}).catch((e) => { db = null; throw e; }));
export const req = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
export const done = (t: IDBTransaction) => new Promise<void>((ok, bad) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => bad(t.error ?? new Error('ghi bị huỷ')); });
export const get = async <T,>(k: string) => req((await open()).transaction('kv').objectStore('kv').get(k)) as Promise<T | undefined>;
export async function put(k: string, v: unknown) { const t = (await open()).transaction('kv', 'readwrite'); if (v === undefined) t.objectStore('kv').delete(k); else t.objectStore('kv').put(v, k); await done(t); }
/* bỏ bản sao (công tắc chung tắt); all: bỏ cả khoá máy (bị gỡ) */
export async function wipe(all: boolean) {
  const t = (await open()).transaction(['kv', 'ps'], 'readwrite'), kv = t.objectStore('kv');
  t.objectStore('ps').clear();
  for (const k of ['meta', 'base', 'cs', 'lock', 'von', 'vlock', ...(all ? ['dev'] : [])]) kv.delete(k);
  await done(t);
}

export const part = (id: string) => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return h % PARTS; };
export function split(ps: Product[]) { const out: Product[][] = Array.from({ length: PARTS }, () => []); for (const p of ps) out[part(p.id)].push(p); return out; }
export const patch = (old: Product[], nw: Product[]) => { const m = new Map(nw.map((p) => [p.id, p])); return [...old.map((p) => { const x = m.get(p.id); m.delete(p.id); return x ?? p; }), ...m.values()]; };
/* ghi một lần trong một giao dịch: đứt giữa chừng thì bản cũ còn nguyên */
export async function save(s: Snap, old?: Meta) {
  const t = (await open()).transaction(['kv', 'ps'], 'readwrite'), kv = t.objectStore('kv'), st = t.objectStore('ps'), fin = done(t);
  if (s.full) { st.clear(); split(s.ps).forEach((x, i) => st.put(x, i)); }
  else split(s.ps).forEach((x, i) => { if (x.length) { const r = st.get(i) as IDBRequest<Product[] | undefined>; r.onsuccess = () => st.put(patch(r.result ?? [], x), i); } });
  kv.put(s.base, 'base'); kv.put(s.cs, 'cs');
  const m: Meta = { at: Date.now(), srv: s.at, gen: s.gen, n: s.n, cn: s.cs.length, ban: s.ban, seq: s.seq, ver: s.ver, code: s.code, people: s.people };
  if (s.von && 'ct' in s.von) { kv.put({ iv: s.von.iv, ct: s.von.ct }, 'von'); m.von = { h: s.von.h, salt: s.von.salt, it: s.von.it }; }
  else if (s.von && old?.von?.h === s.von.h) m.von = old.von; /* không đổi */
  else { kv.delete('von'); kv.delete('vlock'); } /* Chủ bỏ chỉ định */
  kv.put(m, 'meta');
  await fin;
  return m;
}
export async function load() {
  const t = (await open()).transaction(['kv', 'ps']), kv = t.objectStore('kv');
  const [meta, base, cs, ps] = await Promise.all([req(kv.get('meta')) as Promise<Meta | undefined>, req(kv.get('base')) as Promise<object>, req(kv.get('cs')) as Promise<Customer[]>, req(t.objectStore('ps').getAll()) as Promise<Product[][]>]);
  const all = ps.flat().sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)); /* máy chủ gửi theo Mã SP; chia gói làm mất thứ tự */
  if (!meta || all.length !== meta.n) throw new Error('Dữ liệu trên máy không đủ');
  return { meta, base, cs, ps: all };
}

/* ---------- Đợt 2: bill bán khi mất kết nối ---------- */
export const tamOf = (no: number, n: number) => `T${no}-${String(n).padStart(4, '0')}`;
type Seq = { no: number; n: number };
const nx = (s: Seq | undefined, no: number, base: number) => Math.max(s?.no === no ? s.n : 0, base) + 1;
export const peek = async (no: number, base: number) => tamOf(no, nx(await get<Seq>('seq'), no, base));
/* cấp số tạm + ghi bill + bỏ giỏ vừa bán, cùng một giao dịch, chờ ổ đĩa ghi xong mới trả về (HOÀN TẤT chỉ báo xong sau đó) */
export async function sell(no: number, base: number, bid: number, mk: (tam: string) => Qb) {
  const t = (await open()).transaction(['kv', 'queue'], 'readwrite', { durability: 'strict' }), kv = t.objectStore('kv'), fin = done(t);
  const n = nx(await (req(kv.get('seq')) as Promise<Seq | undefined>), no, base), b = mk(tamOf(no, n)), g = await (req(kv.get('bills')) as Promise<{ bills: { id: number }[] } | undefined>);
  kv.put({ no, n }, 'seq');
  if (g && bid >= 0) kv.put({ ...g, cur: 0, bills: g.bills.filter((x) => x.id !== bid) }, 'bills'); /* Đợt 4: việc kèm bán (bid -1) không đụng giỏ */
  b.k = (await req(t.objectStore('queue').add(b))) as number;
  await fin;
  return b;
}
export const queue = async () => req((await open()).transaction('queue').objectStore('queue').getAll()) as Promise<Qb[]>;
export const sentAll = async () => ((await (req((await open()).transaction('sent').objectStore('sent').getAll()) as Promise<Sb[]>))).sort((a, b) => b.sentAt - a.sentAt);
/* máy chủ đã nhận: chuyển từ chờ sang đã gửi trong một giao dịch; dọn bill gửi quá 30 ngày */
export async function moveSent(b: Qb, s: Sb) {
  const t = (await open()).transaction(['queue', 'sent'], 'readwrite'), st = t.objectStore('sent'), fin = done(t);
  t.objectStore('queue').delete(b.k!); st.put(s);
  const c = st.openCursor(); c.onsuccess = () => { const x = c.result; if (!x) return; if ((x.value as Sb).sentAt < Date.now() - 30 * 864e5) x.delete(); x.continue(); };
  await fin;
}
/* gửi lại bill đã gửi (máy chủ phục hồi từ bản sao lưu cũ): cùng uid nên không sinh HĐ thứ hai */
export async function reSend(s: Sb) {
  const t = (await open()).transaction(['queue', 'sent'], 'readwrite'), fin = done(t), { k: _k, no: _n, res: _r, sentAt: _s, err: _e, ...b } = s;
  t.objectStore('sent').delete(s.tam); t.objectStore('queue').add(b); await fin;
}
