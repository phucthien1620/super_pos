/* KH khách hỏi · chưa có ("đồng ý KH-1…KH-6", wireframe khach-hoi.html): một lần bấm = +1 lần hỏi, không bắt buộc thông tin khách.
   Bản thật: máy chủ purchase/asks…; bản dữ liệu giả: lưu tạm trên máy này (localStorage), cùng cách gộp (loại: hàng + khoá loại; hàng chưa có: tên không dấu). */
import { products } from '../data/mock';
import { MOCK, api } from './api';
import { norm } from './search';

export interface AskRow { id: number; kind: 'v' | 't' | 'n' /* HHD-1: hàng Chưa bán (NCC có) */; pid: string | null; vk: string | null; name: string; st: 'mo' | 'them' | 'bo'; why: string; n: number; all: number; last: string; phones: number; done?: string }
export interface AskIn { kind: 'v' | 't' | 'n'; pid?: string; vk?: string; name: string; who?: string; phone?: string; qty?: number | null; note?: string }
export interface AskEv { id: number; at: string; by: string; who: string; phone: string; qty: number | null; note: string }
export interface Remind { id: number; name: string; pid: string; vid: string | null; who: string; phone: string; d: string }
export const nk = (s: string) => norm(s).replace(/ø/g, 'o').replace(/\s+/g, ' ').trim();

/* ---------- bản giả: cùng hình dạng dữ liệu với máy chủ ---------- */
type MEv = AskEv & { t: number };
type MAsk = Omit<AskRow, 'n' | 'all' | 'last' | 'phones'> & { ev: MEv[]; doneT?: number };
const KEY = 'spos.asks.v1';
const load = (): { a: MAsk[]; seq: number } => { try { return JSON.parse(localStorage.getItem(KEY) ?? '') as { a: MAsk[]; seq: number }; } catch { return { a: [], seq: 0 }; } };
const keep = (s: { a: MAsk[]; seq: number }) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* máy chặn lưu: bỏ qua */ } };
const dmy = (t: number) => { const d = new Date(t); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
const rowOf = (a: MAsk, days: number): AskRow => {
  const cut = days ? Date.now() - days * 864e5 : 0, { ev, doneT, ...r } = a;
  return { ...r, n: ev.filter((e) => e.t >= cut).length, all: ev.length, last: ev.length ? dmy(Math.max(...ev.map((e) => e.t))) : '', phones: ev.filter((e) => e.phone).length, ...(doneT ? { done: dmy(doneT) } : {}) };
};
const mock = {
  list(days: number) {
    const s = load(); /* loại đã được khai (Hàng hoá) → đã thêm, như máy chủ */
    for (const a of s.a) if (a.st === 'mo' && a.kind === 'v' && products.find((p) => p.id === a.pid)?.variants?.stock[a.vk!] !== undefined) Object.assign(a, { st: 'them', doneT: Date.now() });
    keep(s);
    return s.a.map((a) => rowOf(a, days)).sort((x, y) => +(x.st !== 'mo') - +(y.st !== 'mo') || y.n - x.n || y.all - x.all); },
  add(x: AskIn, by: string) {
    const s = load(), kf = (y: { kind: string; pid?: string | null; vk?: string | null; name: string }) => (y.kind === 'v' ? y.pid + '|' + y.vk : y.kind === 'n' ? 'n|' + y.pid + '|' + (y.vk ?? '') : nk(y.name)), k = kf(x);
    let a = s.a.find((y) => y.st === 'mo' && y.kind === x.kind && kf(y) === k);
    if (!a) { a = { id: ++s.seq, kind: x.kind, pid: x.pid ?? null, vk: x.vk ?? null, name: x.name, st: 'mo', why: '', ev: [] }; s.a.push(a); }
    const e: MEv = { id: ++s.seq, t: Date.now(), at: '', by, who: x.who ?? '', phone: x.phone ?? '', qty: x.qty ?? null, note: x.note ?? '' };
    a.ev.push(e); keep(s); return { ev: e.id, row: rowOf(a, 30) };
  },
  edit(ev: number, x: Partial<AskIn>) { const s = load(), a = s.a.find((y) => y.ev.some((e) => e.id === ev))!, e = a.ev.find((z) => z.id === ev)!; Object.assign(e, { who: x.who ?? '', phone: x.phone ?? '', qty: x.qty ?? null, note: x.note ?? '' }); keep(s); return { ev, row: rowOf(a, 30) }; },
  undo(ev: number) { const s = load(), a = s.a.find((y) => y.ev.some((e) => e.id === ev)); if (!a) return { row: null }; a.ev = a.ev.filter((e) => e.id !== ev); if (!a.ev.length) s.a = s.a.filter((y) => y !== a); keep(s); return { row: a.ev.length ? rowOf(a, 30) : null }; },
  hist(id: number) { const a = load().a.find((y) => y.id === id)!; return { id, name: a.name, ev: [...a.ev].sort((x, y) => y.t - x.t).map((e) => ({ ...e, at: dmy(e.t) })) }; },
  act(id: number, b: { a: string; why?: string; pid?: string }) { const s = load(), a = s.a.find((y) => y.id === id)!; Object.assign(a, b.a === 'bo' ? { st: 'bo', why: b.why || 'không ghi' } : { st: 'them', pid: b.pid ?? a.pid }, { doneT: Date.now() }); keep(s); return rowOf(a, 30); },
};

export const askApi = {
  list: (days: number) => (MOCK ? Promise.resolve(mock.list(days)) : api.get<AskRow[]>('purchase/asks?days=' + (days || 'all'))),
  add: (x: AskIn, by: string) => (MOCK ? Promise.resolve(mock.add(x, by)) : api.post<{ ev: number; row: AskRow }>('purchase/asks', x)),
  edit: (ev: number, x: Partial<AskIn>) => (MOCK ? Promise.resolve(mock.edit(ev, x)) : api.patch<{ ev: number; row: AskRow }>('purchase/asks/ev/' + ev, x)),
  undo: (ev: number) => (MOCK ? Promise.resolve(mock.undo(ev)) : api.del<{ row: AskRow | null }>('purchase/asks/ev/' + ev)),
  hist: (id: number) => (MOCK ? Promise.resolve(mock.hist(id)) : api.get<{ id: number; name: string; ev: AskEv[] }>('purchase/asks/' + id)),
  act: (id: number, b: { a: 'bo' | 'link'; why?: string; pid?: string }) => (MOCK ? Promise.resolve(mock.act(id, b)) : api.post<AskRow>(`purchase/asks/${id}/act`, b)),
  remind: () => (MOCK ? Promise.resolve([] as Remind[]) : api.get<Remind[]>('purchase/asks/remind')),
  told: (id: number) => (MOCK ? Promise.resolve([] as Remind[]) : api.post<Remind[]>('purchase/asks/remind', { id })),
};

/* mở hộp ghi / +1 nhanh từ mọi nơi (POS, hộp chọn loại); AskHost ở App nhận */
export interface AskOpen { kind: 'v' | 't' | 'n'; pid?: string; vk?: string; name: string; quick?: boolean }
export const openAsk = (x: AskOpen) => window.dispatchEvent(new CustomEvent<AskOpen>('spos-ask', { detail: x }));
