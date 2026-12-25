/* Bước 9 · nhiều máy (DUYỆT WIREFRAME POS · nhiều máy, 2026-10-11, docs/wireframes/nhieu-may.html + pos.html openMM / askPin; "đồng ý NM-1…NM-3, NM-5", 2026-10-25).
   Một kho trạng thái dùng chung cho mọi màn: hỏi máy chủ POST mm/sync ~3 giây / lần (máy đang dùng, bill máy khác, bill gửi tới, bill của máy này đã bị nhận, yêu cầu duyệt).
   Bản dữ liệu giả: chỉ một máy, không có máy chủ → Các quầy / Gửi xin duyệt báo "chỉ có ở bản thật". */
import { useSyncExternalStore } from 'react';
import { store } from '../data/mock';
import { api, MOCK } from './api';
import { MACHINE } from './drafts';
import type { Bill, Line } from './types';
import type { SdC, SdLine } from '../sd/SoanPage';

/* tên máy (quầy) đặt ở Các quầy, nhớ theo trình duyệt; mặc định "Máy " + 4 ký tự mã máy */
const QK = 'spos.quay';
export const quayOf = () => { try { return localStorage.getItem(QK) || ''; } catch { return ''; } };
export function setQuay(n: string) { const v = n.trim().slice(0, 40); try { localStorage.setItem(QK, v); } catch { /* riêng tư */ } if (v) store.quay = v; }
if (!MOCK) store.quay = quayOf() || 'Máy ' + MACHINE.slice(0, 4).toUpperCase();

/* hộp PIN biết đây là giá một dòng giỏ → gửi xin duyệt thì đóng hộp ngay, dòng "⏳ chờ duyệt" (wireframe pos.html pinSend) */
export type PinRq = { line?: { key: number; pid: string; vid: string | null; unit: string; qty: number; v: number; old: number | null }; lv?: Record<string, number> }; /* lv: mức duyệt nhiều dòng (Hỗ trợ giá, báo giá) */
export type Saved = Omit<Bill, 'cust' | 'lines'> & { cust: string; lines: (Line & { auto?: number })[]; tot?: number };
export interface Seat { may: string; quay: string; user: string; uid: number; role: 'chu' | 'nha' | 'nv' }
export interface RBill { may: string; quay: string; user: string; on: boolean; at: number; paying: boolean; bill: Saved }
/* đơn chờ tính tiền: bill quầy khác gửi (bill) · P20 đơn soạn (sd không giá; st cho / dang, by = người · quầy đang tính) */
export interface Order { id: number; kind: 'bill' | 'soan'; from: { may: string; quay: string; user: string }; msg: string; at: number; to: string; bill?: Saved;
  sd?: { cust: SdC; lines: SdLine[] }; st?: 'cho' | 'dang'; by?: string }
export interface Rq {
  id: number; kind: string; text: string; note: string; val: number | null; unit: string; st: 'cho' | 'ok' | 'muc' | 'no' | 'huy' | 'het';
  from: { user: string; quay: string }; to: string; at: number; exp: number; by: string; val2: number | null; why: string;
  ctx?: { k: string; t: string; c?: number }[]; tok?: string;
}
export interface MmState { online: Seat[]; bills: RBill[]; orders: Order[]; moved: { id: number; bid: number; to: string }[]; reqs: Rq[]; mine: Rq[]; ok: boolean;
  ver?: Record<string, [number, string]>; now?: string /* CN-1: số phiên bản từng mảng + giờ máy chủ */ }
let S: MmState = { online: [], bills: [], orders: [], moved: [], reqs: [], mine: [], ok: false };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const useMm = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => S);
export const mmNow = () => S;
export const onMm = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; }; /* OFF-1 */

/* bill đang thu tiền trên máy này (máy khác không nhận được) · bill máy cũ đã xoá sau khi bị nhận (báo máy chủ ở lần hỏi kế) */
export const mm = { paying: null as number | null, ack: [] as number[] };
/* P19: việc đang chờ kết quả duyệt từ xa của máy này (đóng hộp vẫn chờ, duyệt xong tự chạy tiếp) */
export type Pend = { line?: { key: number; v: number; old: number | null }; ok?: (tok?: string) => void; cancel?: () => void; seen?: boolean };
export const pend = new Map<number, Pend>();

let busy = false, fails = 0;
/* L6: mỗi lần hỏi chờ tối đa 8 giây (máy ngủ dậy / mạng chập: lệnh cũ không treo mãi giữ "busy") · báo mất kết nối sau 3 lần lỗi liên tiếp */
export async function syncNow() {
  if (MOCK || busy) return S;
  busy = true;
  const ack = mm.ack.splice(0);
  try {
    S = { ...(await api.post<Omit<MmState, 'ok'>>('mm/sync', { may: MACHINE, quay: store.quay, paying: mm.paying, ack }, 8000)), ok: true };
    fails = 0;
  } catch { mm.ack.unshift(...ack); if (++fails >= 3) S = { ...S, ok: false }; } finally { busy = false; }
  emit();
  return S;
}
export const left = (exp: number) => { const s = Math.max(0, Math.round((exp - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const ago = (t: number) => { const s = Math.round((Date.now() - t) / 1000); return s < 10 ? 'vừa xong' : s < 60 ? s + ' giây trước' : s < 3600 ? Math.round(s / 60) + ' phút trước' : Math.round(s / 3600) + ' giờ trước'; };
/* Chủ / Người nhà đang đăng nhập ở máy khác (mỗi người một dòng) */
export const approvers = (st: MmState) => st.online.filter((u, i, a) => u.role !== 'nv' && u.user !== store.user && a.findIndex((x) => x.uid === u.uid) === i);
export const counters = (st: MmState) => st.online.filter((u, i, a) => a.findIndex((x) => x.may === u.may) === i);
export { MACHINE };
