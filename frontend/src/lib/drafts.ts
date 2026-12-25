/* DRF (brd.md 4.29): kho nháp dùng chung mọi nghiệp vụ. Chuyển từ docs/wireframes/_shared/drafts.js (đã duyệt).
   Bước 7d · G7: bản thật lưu máy chủ, dùng chung các quầy (DRF-06): đọc một lần sau đăng nhập (hydrate) rồi giữ bản sao trong bộ nhớ;
   sửa thì ghi ngay vào bản sao, gửi máy chủ sau ~1 giây kể từ lần sửa cuối. Bản dữ liệu giả: localStorage của trình duyệt. */
import { shop, store } from '../data/mock';
import { api, ApiErr, MOCK, net, tokenNow } from './api';

export interface Drf<T = unknown> { id: string; kind: string; title: string; data: T; at: number; by: string; quay: string }
const KEY = 'spos.drafts.v1', CK = 'spos.draftcfg.v1', DAY = 864e5;
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* chế độ riêng tư / đầy bộ nhớ: bỏ qua */ } };

/* bản thật: null = chưa nạp từ máy chủ (chưa đăng nhập) → không đọc / ghi, tránh xoá nháp thật bằng giỏ trống lúc mở trang */
let mem: Drf[] | null = null;
const timers = new Map<string, number>();
let onErr: (m: string) => void = () => {};
export function hydrate(ds: Drf[], err: (m: string) => void) { mem = ds; onErr = err; }
export const ready = () => MOCK || mem !== null;
/* nạp lại nháp một loại từ máy chủ (máy khác vừa nhập / xoá) — giữ nháp loại khác + nháp đang chờ gửi trên máy này. Trả true nếu đổi */
export async function pull(kind: string) {
  if (MOCK || mem === null) return false;
  try {
    const srv = (await api.get<Drf[]>('drafts')).filter((d) => d.kind === kind), cur = mem ?? [];
    const pend = cur.filter((d) => d.kind === kind && timers.has(d.id)); /* đang chờ gửi (sửa / xoá): bản trên máy là mới nhất */
    const nx = [...cur.filter((d) => d.kind !== kind), ...srv.filter((d) => !timers.has(d.id)), ...pend];
    const ch = JSON.stringify(cur.filter((d) => d.kind === kind).map((d) => d.id).sort()) !== JSON.stringify(nx.filter((d) => d.kind === kind).map((d) => d.id).sort());
    mem = nx; return ch;
  } catch { return false; }
}
const all = (): Drf[] => (MOCK ? read<Drf[]>(KEY, []) : mem ?? []);
const keep = (a: Drf[]) => { if (MOCK) write(KEY, a); else mem = a; };
const fail = (e: unknown) => onErr('Chưa lưu được nháp lên máy chủ: ' + (e instanceof Error ? e.message : String(e)));
/* now: gửi ngay (bill vừa thanh toán / xoá — tải lại trang trong 1 giây không hiện lại bill đã bán) */
function later(id: string, f: () => Promise<unknown>, now = false) {
  if (net.off) return; /* OFF-1: đang vào bằng mã, không có phiên → đăng nhập lại thì giỏ tự ghi (usePos.restoreBills) */
  clearTimeout(timers.get(id)); timers.delete(id);
  /* OFF-1: mất máy chủ đúng lúc gửi → tự gửi lại mỗi 5 giây (báo một lần); có lần sửa mới hơn, khoá máy thì thôi */
  const go = (n: number) => { timers.delete(id); f().catch((e) => { const o = e instanceof ApiErr && e.code === 'offline'; if (!n && !(o && net.have)) fail(e); if (o && !timers.has(id)) timers.set(id, window.setTimeout(() => { if (net.off || !tokenNow()) timers.delete(id); else go(n + 1); }, 5000)); }); };
  if (now) go(0); else timers.set(id, window.setTimeout(() => go(0), 1000));
}

/* G7: mã máy (giữ trong trình duyệt) — bill đang mở lưu theo máy, mở lại / mất điện thì máy đó tự khôi phục.
   ponytail: xoá dữ liệu trình duyệt thì máy thành máy mới, nháp bill cũ còn trên máy chủ tới khi hết hạn; đặt tên quầy cùng P18 (bước 9) */
export const MACHINE = (() => { try { let m = localStorage.getItem('spos.machine'); if (!m) { m = Math.random().toString(36).slice(2, 10); localStorage.setItem('spos.machine', m); } return m; } catch { return 'x'; } })();
export const BILLS = MOCK ? 'pos-bills' : 'pos-bills-' + MACHINE;

/* DRF-07: hạn nháp 30 (mặc định) / 60 / 90 ngày, 0 = không hết hạn · bản thật: cấu hình cửa hàng (chỉ Chủ đổi, máy chủ xoá nháp hết hạn) */
type Cfg = { drfDays?: number };
export const days = (): number => (MOCK ? read(CK, { days: 30 }).days : (shop as Cfg).drfDays ?? 30);
export const left = (d: Drf) => { const n = days(); return n ? Math.ceil((d.at + n * DAY - Date.now()) / DAY) : null; };
function purge() { const a = all().filter((d) => { const l = left(d); return l == null || l > 0; }); keep(a); return a; }
export function setDays(n: number) { if (MOCK) write(CK, { days: n }); else (shop as Cfg).drfDays = n; purge(); }

export const list = <T,>(kind: string) => (purge().filter((d) => d.kind === kind) as Drf<T>[]).sort((a, b) => b.at - a.at);
export const get = <T,>(id: string) => (all().find((d) => d.id === id) as Drf<T> | undefined) ?? null;
export const del = (id?: string | null, now = false) => {
  if (!id || !ready()) return;
  keep(all().filter((d) => d.id !== id));
  if (!MOCK) later(id, () => api.del('drafts/' + encodeURIComponent(id)), now);
};
export function save(kind: string, id: string | null, title: string, data: unknown, fast = false) {
  const now = Date.now(), nid = id ?? `${kind}-${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  if (!ready()) return nid;
  const a = all(), d = a.find((x) => x.id === nid);
  if (d) Object.assign(d, { title, data, at: now }); else a.push({ id: nid, kind, title, data, at: now, by: store.user, quay: store.quay });
  keep(a);
  if (!MOCK) later(nid, () => api.put('drafts/' + encodeURIComponent(nid), { kind, title, data, quay: store.quay }), fast);
  return nid;
}

const pad = (n: number) => String(n).padStart(2, '0');
export function when(d: Drf) {
  const t = new Date(d.at), m = Math.round((Date.now() - d.at) / 6e4);
  return `${pad(t.getHours())}:${pad(t.getMinutes())} · ${m < 1 ? 'vừa xong' : m < 60 ? m + ' phút trước' : m < 1440 ? Math.round(m / 60) + ' giờ trước' : Math.round(m / 1440) + ' ngày trước'}`;
}
