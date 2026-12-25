/* OFF-1 Đợt 1 (docs/OFF-1.md · wireframe off-1.html): trạng thái "bán khi mất kết nối" của máy này.
   Máy chưa được Chủ bật / công tắc chung tắt: have = false → mọi thứ chạy như trước OFF-1.
   lost = đang đăng nhập mà mất máy chủ (giữ nguyên quyền, dữ liệu trong trang) · mode = mở lại bằng mã mất kết nối (bản sao không vốn, quyền nhân viên, không phiên). */
import { useSyncExternalStore } from 'react';
import { api, ApiErr, MOCK, net, refresh, tokenNow } from './api';
import { products, shop } from '../data/mock';
import { ccView } from './cc';
import { get, load, MAX_AGE, put, wipe, type Dev, type Meta } from './offdb';
import { MACHINE, mmNow, onMm, setQuay } from './mm';
import type { Qb } from './offq';
import type { OffMsg } from './off.worker';

export interface OffSt { init: boolean; dev: Dev | null; meta: Meta | null; lost: boolean; since: number; mode: boolean; up: boolean; upd: boolean; busy: boolean; sw: boolean; err: string; von: boolean /* OFF-2: đang mở giá vốn */; vonAsk: boolean;
  q: Qb[] /* Đợt 2 bill chờ gửi */; gui: { i: number; n: number } | null /* đang gửi */; xong: { n: number; xem: number; v?: boolean } | null /* vừa gửi đủ, hiện 5 giây */ }
let S: OffSt = { init: false, dev: null, meta: null, lost: false, since: 0, mode: false, up: false, upd: false, busy: false, sw: false, err: '', von: false, vonAsk: false, q: [], gui: null, xong: null };
const subs = new Set<() => void>();
const set = (x: Partial<OffSt>) => { if (Object.entries(x).every(([k, v]) => S[k as keyof OffSt] === v)) return; S = { ...S, ...x }; net.have = !!S.meta; subs.forEach((f) => f()); };
export const offNow = () => S, offSet = set;
export const useOff = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => S);
/* đang không có máy chủ trên máy đã bật: khoá thanh toán, màn cần máy chủ */
export const isOff = (s = S) => !!s.meta && (s.lost || s.mode);
/* Đợt 2: bán được khi mất kết nối = công tắc riêng bật + dữ liệu chưa quá 3 ngày */
export const offBan = (s = S) => !!s.dev && !!s.meta?.ban && leftMs(s.meta.at) > 0;
export const offCan = (s = S) => isOff(s) && offBan(s);
export const hm = (t: number) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const dm = (t: number) => new Date(t).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
export const whenAt = (t: number) => hm(t) + (dm(t) === dm(Date.now()) ? '' : ' ' + dm(t));
/* giờ còn được dùng bản sao (đồng hồ máy bị chỉnh lùi cũng tính là cũ) */
export const leftMs = (at: number, now = Date.now()) => MAX_AGE - Math.abs(now - at);
export const leftTxt = (ms: number) => { const h = Math.floor(ms / 36e5); return h >= 24 ? `${Math.floor(h / 24)} ngày${h % 24 ? ` ${h % 24} giờ` : ''}` : h >= 1 ? `${h} giờ` : `${Math.max(1, Math.ceil(ms / 6e4))} phút`; };
export const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const asApp = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/* ---------- chép bản sao: lúc vào, khi hàng / khách đổi (tối đa 1 phút / lần), và mỗi 10 phút để biết máy còn được bật ---------- */
const AREAS = ['hang', 'hd', 'bg'], MIN = 60_000, BEAT = 600_000;
let wk: Worker | null = null, last = 0, timer = 0, wait: ((m: OffMsg) => void)[] = [];
function say(m: OffMsg) {
  if (m.k === 'ok') set({ meta: m.meta, dev: m.dev, err: '' });
  if (m.k === 'gone') { set({ meta: null, dev: null }); void swOff(); }
  if (m.k === 'off') { set({ meta: null }); void swOff(); }
  if (m.k === 'err') set({ err: m.m });
  if (m.k === 'auth') void api.get('auth/me').catch(() => {}); /* thẻ phiên 15 phút vừa hết: gọi một lệnh để tự đổi thẻ, lần chép kế dùng thẻ mới */
  if (m.k === 'ok') void swOn();
  set({ busy: false });
  const w = wait; wait = []; w.forEach((f) => f(m));
}
export function offSync(): Promise<OffMsg> {
  if (!S.dev || !tokenNow() || net.off) return Promise.resolve({ k: 'auth' });
  return new Promise((ok) => {
    wait.push(ok);
    if (S.busy) return;
    set({ busy: true }); last = Date.now();
    if (!wk) { wk = new Worker(new URL('./off.worker.ts', import.meta.url), { type: 'module' }); wk.onmessage = (e: MessageEvent<OffMsg>) => say(e.data); wk.onerror = () => { wk = null; say({ k: 'err', m: 'Luồng chép dữ liệu bị lỗi' }); }; }
    wk.postMessage(tokenNow());
  });
}
export function due(ver: Record<string, [number, string]> | undefined, meta: Meta | null, lastAt: number, now: number) {
  if (!meta || now - lastAt > BEAT) return now - lastAt > (meta ? BEAT : MIN);
  return now - lastAt > MIN && AREAS.some((k) => (ver?.[k]?.[0] ?? 0) !== (meta.ver[k] ?? 0));
}
let okOnce = false;
function onSync() {
  const m = mmNow();
  if (S.mode) return;
  if (m.ok) okOnce = true;
  const lost = okOnce && !m.ok;
  if (lost !== S.lost) set({ lost, since: lost ? Date.now() : 0 });
}

/* ---------- giữ phần mềm ---------- */
let reg: ServiceWorkerRegistration | null = null;
const ROOT = () => new URL('/', location.href).href;
const watch = (r: ServiceWorkerRegistration) => {
  reg = r;
  const f = () => set({ sw: !!(r.active ?? r.waiting), upd: !!r.waiting && !!navigator.serviceWorker.controller });
  f(); r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', f)); /* bản mới nằm chờ → chip "Có bản mới" */
};
async function swOn() {
  if (reg || !('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  try {
    const r = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }); watch(r);
    void navigator.storage?.persist?.();
    setInterval(() => void r.update().catch(() => {}), 1_800_000);
    (r.installing ?? r.active)?.addEventListener('statechange', () => watch(r));
  } catch (e) { set({ err: 'Không giữ được phần mềm: ' + (e instanceof Error ? e.message : String(e)) }); }
}
async function swOff() {
  reg = null; set({ sw: false, upd: false });
  for (const r of await navigator.serviceWorker?.getRegistrations?.() ?? []) if (r.scope === ROOT()) await r.unregister();
  for (const k of await globalThis.caches?.keys?.() ?? []) if (k.startsWith('spos-app-')) await caches.delete(k);
}
export const leaving = { ok: false }; /* tải lại do đổi bản phần mềm: không hỏi "còn bill chờ gửi" */
export function swUpdate() {
  if (!reg?.waiting) return;
  leaving.ok = true;
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  reg.waiting.postMessage('skip');
}

/* ---------- khởi động: đọc kho trên máy TRƯỚC khi hỏi phiên đăng nhập; có bản phần mềm mới đang chờ thì đổi luôn (trang vừa mở, chưa có giỏ) ---------- */
const boot = (async () => {
  if (MOCK || !globalThis.indexedDB) { set({ init: true }); return; }
  try {
    const dev = await get<Dev>('dev') ?? null, meta = (dev && await get<Meta>('meta')) || null;
    if (dev && 'serviceWorker' in navigator) {
      const r = (await navigator.serviceWorker.getRegistrations()).find((x) => x.scope === ROOT());
      if (r) { watch(r); if (r.waiting && navigator.serviceWorker.controller) { await new Promise<void>((ok) => { swUpdate(); setTimeout(ok, 3000); }); } setInterval(() => void r.update().catch(() => {}), 1_800_000); }
    }
    set({ dev, meta });
  } catch { /* chế độ ẩn danh / kho hỏng: như máy chưa bật */ }
  set({ init: true });
})();
export const offReady = () => boot;
onMm(onSync);
/* sau đăng nhập + nạp xong danh mục */
export function offStart() {
  clearInterval(timer);
  if (MOCK) return;
  setTimeout(() => { if (!isOff()) void put('bills', undefined).catch(() => {}); }, 15_000); /* giỏ lúc mất kết nối đã về kho nháp máy chủ */
  timer = window.setInterval(() => { if (S.dev && !S.lost && !S.mode && due(mmNow().ver, S.meta, last, Date.now())) void offSync(); }, 5000);
}

/* ---------- mở lại bằng mã ---------- */
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const bin = (h: string) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));
export async function kdf(code: string, salt: string, it: number) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bin(salt), iterations: it }, k, 256));
}
export interface Lock { n: number; until: number }
/* sai 5 lần: chờ 5 phút; sai tiếp mỗi lần gấp đôi, tối đa 60 phút */
export const lockNext = (l: Lock, now: number): Lock => ({ n: l.n + 1, until: l.n + 1 < 5 ? 0 : now + Math.min(60, 5 * 2 ** (l.n - 4)) * 6e4 });
export const lockGet = async (k: 'lock' | 'vlock' = 'lock') => (await get<Lock>(k)) ?? { n: 0, until: 0 };
export async function tryCode(code: string): Promise<Lock | null> {
  const l = await lockGet(), c = S.meta?.code;
  if (l.until > Date.now()) return l;
  if (c?.h && (await kdf(code, c.salt, c.it)) === c.h) { await put('lock', undefined); return null; }
  const n = lockNext(l, Date.now()); await put('lock', n);
  return n;
}

/* ---------- OFF-2 giá vốn khi vào bằng mã: chỉ máy Chủ chỉ định có gói vốn; mở bằng mật khẩu xem vốn, giải mã trong bộ nhớ trang, tự ẩn sau 5 phút ---------- */
export const VON_MS = 5 * 6e4;
export const vonHave = (s = S) => s.mode && !!s.meta?.von;
export const vonAsk = (v: boolean) => set({ vonAsk: v });
type VonData = { ps: Record<string, [number | null, Record<string, number>?]>; gopct: number | null };
let vonT = 0, vonPs: string[] = [];
export async function vonOpen(pw: string, box: { iv: string; ct: string }, v: { salt: string; it: number }): Promise<VonData> {
  const k = await crypto.subtle.importKey('raw', bin(await kdf(pw.normalize('NFKC'), v.salt, v.it)), 'AES-GCM', false, ['decrypt']);
  const ct = Uint8Array.from(atob(box.ct), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bin(box.iv) }, k, ct))) as VonData;
}
/* null = đã mở · Lock = sai mật khẩu */
export async function tryVon(pw: string): Promise<Lock | null> {
  const l = await lockGet('vlock'), v = S.meta?.von, box = await get<{ iv: string; ct: string }>('von');
  if (l.until > Date.now()) return l;
  if (!v || !box) throw new Error('Máy này chưa có giá vốn');
  let d: VonData;
  try { d = await vonOpen(pw, box, v); } catch (e) {
    if (!(e instanceof DOMException && e.name === 'OperationError')) throw e;
    const n = lockNext(l, Date.now()); await put('vlock', n); return n;
  }
  await put('vlock', undefined);
  if (!S.mode) return null; /* vừa gõ PIN vào lại trong lúc giải mã */
  vonPs = Object.keys(d.ps);
  for (const p of products) { const c = d.ps[p.id]; if (!c) continue; if (c[0] != null) p.costFix = c[0]; if (c[1] && p.variants) p.variants.cost = c[1]; }
  if (d.gopct != null) shop.gopct = d.gopct;
  ccView.force = true; set({ von: true, vonAsk: false });
  clearTimeout(vonT); vonT = window.setTimeout(vonClose, VON_MS);
  return null;
}
export function vonClose() {
  clearTimeout(vonT);
  if (S.von) { const ids = new Set(vonPs); for (const p of products) if (ids.has(p.id)) { delete p.costFix; if (p.variants) delete p.variants.cost; } delete shop.gopct; vonPs = []; ccView.force = false; }
  set({ von: false, vonAsk: false });
}

let ping = 0;
export async function offEnter() {
  vonClose();
  const d = await load();
  net.off = true; set({ mode: true, lost: false, up: false, since: S.since || Date.now() });
  clearInterval(ping);
  ping = window.setInterval(() => void offPing(), 5000);
  return d;
}
export async function offPing() {
  let up = false;
  try { const r = await fetch('/api/v1/auth/users', { cache: 'no-store', signal: AbortSignal.timeout(5000) }); up = r.ok; } catch { /* chưa có máy chủ */ }
  if (S.mode) set({ up });
  return up;
}
export function offLeave() { vonClose(); clearInterval(ping); net.off = false; okOnce = false; set({ mode: false, up: false, lost: false, since: 0 }); }

/* khoá máy / đổi người lúc mất máy chủ: cookie phiên không xoá được → nhớ lại, có máy chủ thì đăng xuất TRƯỚC khi tự vào (không thì tải lại trang là vào thẳng, khỏi PIN) */
const OUT = 'spos.out';
export const outSet = (v: boolean) => { try { if (v) localStorage.setItem(OUT, '1'); else localStorage.removeItem(OUT); } catch { /* riêng tư */ } };
export async function resume() {
  let o = false; try { o = localStorage.getItem(OUT) === '1'; } catch { /* riêng tư */ }
  if (!o) return refresh();
  try { await api.post('auth/logout', undefined, 8000); outSet(false); net.down = false; } catch (e) { net.down = !(e instanceof ApiErr && e.status); }
  return null;
}

/* ---------- Hệ thống › Bán khi mất kết nối: bật / bỏ chính máy này ---------- */
export async function devOn(name: string) {
  const r = await api.post<Dev & { may: string }>('off/mays', { may: MACHINE, name });
  await put('dev', { id: r.id, key: r.key, no: r.no, name: r.name } satisfies Dev); setQuay(r.name);
  set({ dev: { id: r.id, key: r.key, no: r.no, name: r.name } });
  return offSync();
}
export async function devOff() { await wipe(true); set({ dev: null, meta: null }); await swOff(); }
