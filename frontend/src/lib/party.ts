/* Lát D (DUYỆT WIREFRAME Đối tác · SĐT & điều chỉnh nợ · Lát D; "đồng ý T-1…T-8"; wireframe _shared/party.js) — dùng chung NCC và khách.
   D-1 / T-8: tối đa 3 SĐT, mỗi số { n, lb (nhãn tự đặt), nm (tên người giữ số, tuỳ chọn) }; số 1 = số chính (phone). Tìm khớp mọi số + tên người.
   D-2: điều chỉnh nợ — Đặt nợ thành / Tăng · Giảm, ngày phiếu, lý do bắt buộc, nợ sau không âm, Người nhà cần PIN Chủ. */
import { norm } from './search';
import { isoOff } from './pur';
import { fmt } from './pricing';

export interface Phone { n: string; lb: string; nm?: string }
export const PMAX = 3;
export const PLB = ['Chính', 'Kế toán', 'Giao hàng', 'Zalo', 'Người nhà'];
const dg = (s?: string) => (s ?? '').replace(/\D/g, '');

/* hồ sơ cũ chỉ có phone (+ phoneLabel) → một số */
export function phonesOf(x?: { phone?: string; phoneLabel?: string; phones?: Phone[] } | null): Phone[] {
  if (!x) return [];
  if (x.phones?.length) return x.phones.filter((p) => dg(p.n));
  return x.phone ? [{ n: x.phone, lb: x.phoneLabel || 'Chính' }] : [];
}
/* bỏ dòng không số, nhãn trống = Chính / Số i, tối đa 3 */
export const cleanPhones = (ps: Phone[]): Phone[] =>
  ps.filter((p) => dg(p.n)).slice(0, PMAX).map((p, i) => ({ n: p.n.trim(), lb: p.lb.trim() || (i ? `Số ${i + 1}` : 'Chính'), ...(p.nm?.trim() ? { nm: p.nm.trim() } : {}) }));
/* ghi danh sách + số chính (phone, phoneLabel) */
export const withPhones = <T extends object>(x: T, ps: Phone[]) => { const c = cleanPhones(ps); return { ...x, phones: c, phone: c[0]?.n ?? '', phoneLabel: c[0]?.lb ?? '' }; };
/* "Kế toán · Chị Thảo" */
export const who = (p: Phone) => [p.lb, p.nm].filter(Boolean).join(' · ');
/* chữ để tìm: mọi số + nhãn + tên người */
export const phoneText = (x: Parameters<typeof phonesOf>[0]) => phonesOf(x).map((p) => `${p.lb} ${p.nm ?? ''} ${p.n}`).join(' ');
/* ô tìm khớp số phụ, hoặc tên người giữ số (không nằm trong tên hồ sơ) → số đó (để hiện "khớp: Kế toán · Chị Thảo 0909…") */
export function phoneHit(q: string, x: Parameters<typeof phonesOf>[0] & { name: string }): Phone | null {
  const d = dg(q), ps = phonesOf(x), t = norm(q.replace(/[\d\s]/g, ''));
  if (d.length >= 3) { const i = ps.findIndex((p) => dg(p.n).includes(d)); if (i > 0) return ps[i]; }
  if (t.length >= 2 && !d) {
    const toks = norm(q).split(/\s+/).filter(Boolean);
    const p = ps.find((y) => y.nm && toks.every((k) => norm(y.nm!).includes(k)) && !toks.every((k) => norm(x.name).includes(k)));
    if (p) return p;
  }
  return null;
}
/* số đã thuộc hồ sơ khác (so 9 số cuối) */
export function phoneDup<T extends { id: string; name: string }>(list: (T & Parameters<typeof phonesOf>[0])[], n: string, selfId?: string) {
  const d = dg(n).slice(-9);
  return d.length < 9 ? undefined : list.find((x) => x.id !== selfId && phonesOf(x).some((p) => dg(p.n).slice(-9) === d));
}

/* ---- D-2 điều chỉnh nợ ---- */
export const ADJ_WHY = ['Lệch khi đối chiếu', 'Nợ đầu kỳ', 'Chiết khấu / thưởng NCC', 'Xoá nợ khó đòi', 'Khác'];
export const adjWhys = (sup: boolean) => ADJ_WHY.filter((w) => sup || !w.includes('NCC'));
export type Adj = { mode: 'set' | 'delta'; dir: 1 | -1; v: number | null; d: string; why: string; wx: string };
export const adjDelta = (a: Adj, cur: number) => (a.v == null ? null : a.mode === 'set' ? a.v - cur : a.dir * a.v);
export const adjWhy = (a: Adj) => a.why + (a.wx.trim() ? ': ' + a.wx.trim() : '');
/* '' = được · 'pin' = cần PIN Chủ · còn lại = lỗi */
export function adjCheck(a: Adj, cur: number, chu: boolean, pin: boolean) {
  const dl = adjDelta(a, cur), dau = a.why === 'Nợ đầu kỳ', o = isoOff(a.d);
  if (dl == null) return 'Gõ số tiền';
  if (!dl) return 'Không có chênh lệch';
  if (cur + dl < 0) return 'Nợ sau điều chỉnh không được âm';
  if (a.why === 'Khác' && !a.wx.trim()) return 'Gõ lý do';
  if (!dau && o == null) return 'Chọn ngày phiếu';
  if (!dau && o! > 0) return 'Không chọn ngày sau hôm nay';
  if (!chu && !pin) return 'pin';
  return '';
}

/* ---- DT-1 Đối tác ---- */
export interface CardHd { no: string; d: string; total: number; left: number; src?: string; ret?: boolean; pick?: string /* NL-1C3 người lấy */; by?: string; bid?: string /* MHH-1 A2 người mua hộ */; for?: string; fid?: string /* HĐ khách này mua hộ cho người khác */ }
export interface Card {
  hd: CardHd[];
  noAt?: { id: string; name: string; amt: number }[]; /* MHH-2 C5: nợ của HĐ người khác mua hộ, nằm ở sổ người đó (chỉ xem) */
  hdBy?: { id: string; name: string; n: number; cho?: boolean }[]; /* MHH-1 A2 chip lọc: '' = tự mua + từng người đã mua hộ (đếm mọi HĐ) */ /* DT-3 src nhãn nguồn · ret có phiếu trả */
  walk: { no: string; d: string; name: string; phone: string; total: number }[]; /* HĐ khách lẻ cùng SĐT (chỉ xem) */
  docs: { no: string; k: string; st: string; d: string; hot?: boolean; x?: string }[]; /* DT-3 hot = dễ quên (quá hạn / quá hẹn / chờ giao / còn cọc) · x tóm tắt */
  drv?: { id: string; kind: Drv['kind']; name: string; cong?: number }[]; /* DT-3 E: khách cũng là xe / nhà xe / thợ ngoài */
  buy?: number; sup?: { id: string; name: string; debt: number }; tho?: { id: string; name: string; cong?: number }; /* buy, sup, cong: chỉ Chủ / Người nhà */
}
export interface Drv { id: string; kind: 'xe' | 'nx' | 'th'; name: string; phone: string; plate: string; ben: string; tuyen: string; arch: boolean; cid: string; cname: string; last: string | null; cong?: number;
  note?: string; viec?: number; mo?: number; cdebt?: number /* DT-3: ghi chú · số việc (có việc: không xoá) · việc chưa xong (hiện ở danh sách) · nợ của khách liên kết (Chủ / Người nhà) */ }
/* KHG-1: chữ tên để tìm khách = tên · tên gợi nhớ · tên gọi khác / cũ · MST · tên đơn vị (không gồm SĐT) */
export const custKey = (x: { name: string; nick?: string; alias?: string; mst?: string; orgName?: string }) => `${x.name} ${x.nick ?? ''} ${x.alias ?? ''} ${x.mst ?? ''} ${x.orgName ?? ''}`;
/* tìm: tên + nhãn / tên người giữ số, hoặc dãy số (≥ 3) nằm trong số nào đó (gõ liền hay có cách đều khớp) */
export const custHit = (q: string, x: Parameters<typeof phonesOf>[0] & { name: string; nick?: string; alias?: string; mst?: string; orgName?: string }) => {
  const d = dg(q);
  if (d.length >= 3 && d.length === q.replace(/[\s.]/g, '').length) return phonesOf(x).some((p) => dg(p.n).includes(d)) || dg(x.mst ?? '').includes(d); /* KHG-1: cả MST */
  const t = norm(q).split(/\s+/).filter(Boolean), h = norm(custKey(x) + ' ' + phoneText(x)); /* BDH-1 C4 + KHG-1: tên gọi khác / cũ, tên gợi nhớ, MST */
  return t.every((k) => h.includes(k));
};
/* nợ ròng khách ↔ NCC liên kết: khách nợ tiệm − tiệm nợ NCC */
export const netText = (cust: number, sup: number) => { const n = cust - sup; return n > 0 ? `khách nợ tiệm ${fmt(n)}` : n < 0 ? `tiệm nợ ${fmt(-n)}` : 'hết nợ hai bên'; };
/* cấn trừ: tối đa khoản nhỏ hơn của hai bên */
export const offMax = (cust: number, sup: number) => Math.max(0, Math.min(cust, sup));
