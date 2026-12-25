/* UD-1 (DUYỆT WIREFRAME 2026-12-09, ud-1.html): ưu đãi theo đơn — máy chủ tính quỹ = y% lãi (nhân viên không thấy lãi / y),
   trả về mức hỗ trợ giao. Bill giữ delivery.fee = phần KHÁCH TRẢ; delivery.ud.v = phần cửa hàng hỗ trợ (gộp lại = phí giao gốc). */
import type { Bill, Invoice } from './types';
import { calc, groupOf, kmOf } from './pricing';

export interface UdTier { at: number; giao: number; phieu: number }
export interface UdPh { days: number; minx: number; from: number; day1: boolean }
export interface UdSet { id: string; n: string; on: boolean; from: string; to: string; y: number; tiers: UdTier[]; ph?: UdPh; sc: { all: boolean; cats: string[]; pids: string[]; xcats: string[]; xpids: string[] } }
export interface UdQ { id?: string; n?: string; giao?: number; phieu?: number; next?: { need: number; giao: number; phieu: number } }
type Dl = Bill['delivery'];

/* dòng gửi POST sales/ud — giống saleBody (tiền sau KM) */
export const udLines = (b: Bill) => { const g = groupOf(b); return b.lines.map((l) => { const x = calc(l, g).total; return { pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, total: x - kmOf(l, g, x) }; }); };

export const udGross = (d: Dl) => d.fee + (d.ud?.v ?? 0);
/* chia lại phí giao gốc: hỗ trợ = min(mức chương trình hoặc mức đã sửa, phí gốc); không giao / không mức → khách trả hết */
export const udApply = (d: Dl, q: UdQ | null | undefined) => udSplit(d, udGross(d), q);
export function udSplit(d: Dl, g: number, q: UdQ | null | undefined): Dl {
  const cap = d.ud?.ed ? d.ud.v : q?.giao ?? 0, v = d.on ? Math.max(0, Math.min(cap, g)) : 0;
  const { ud: _, ...rest } = d;
  return v > 0 || d.ud?.ed ? { ...rest, fee: g - v, ud: { id: d.ud?.ed ? d.ud.id : q?.id ?? '', n: (d.ud?.ed ? d.ud.n : q?.n) || 'Hỗ trợ giao', v, ...(d.ud?.ed ? { ed: true, tok: d.ud.tok } : {}) } } : { ...rest, fee: g };
}

/* đợt 2 phiếu mua hàng (máy chủ: sales/vouchers) */
export interface Vc { code: string; v: number; min: number; exp: string; st: 'cho' | 'con' | 'dung' | 'huy'; prog: string; prn: number; inv: string; used: string; cid: string; cn: string; at: string; ua?: string; why?: string }
export const vcSt = (x: Vc) => (x.st === 'con' && x.exp < new Date().toLocaleDateString('sv') ? 'hết hạn' : { cho: 'chờ thu đủ', con: 'còn', dung: 'đã dùng', huy: 'đã huỷ' }[x.st]);
export const ddmmyy = (iso: string) => iso.split('-').reverse().join('/');

/* UD-1 đợt 3 (= máy chủ sales/ud.ret_cut): trả HĐ đã phát phiếu — chưa dùng → huỷ · đã dùng → trừ tiền hoàn · trả hết đơn có hỗ trợ giao → trừ hỗ trợ.
   prior: phiếu trả trước của HĐ (rows i / qty, k = trả lẻ thành phần combo; ud.vc = phiếu đã xử lý) */
export interface RetCut { vc: { code: string; st: 'huy' | 'tru'; cut: number }[]; ud: number; cut: number }
export type RetPrior = { hd: string; rows?: { i: number; qty: number; k?: number }[]; ud?: { vc?: { code: string }[] } };
export function retCut(h: Invoice, rq: number[], prior: RetPrior[], gross: number): RetCut {
  const ps = prior.filter((r) => r.hd === h.no), done = new Set(ps.flatMap((r) => r.ud?.vc?.map((x) => x.code) ?? []));
  let left = gross;
  const vc: RetCut['vc'] = [];
  for (const v of h.phs ?? []) {
    if (v.ret || v.st === 'huy' || done.has(v.code)) continue;
    if (v.st === 'dung') { const a = Math.min(left, v.v); left -= a; vc.push({ code: v.code, st: 'tru', cut: a }); } else vc.push({ code: v.code, st: 'huy', cut: 0 });
  }
  const got = (i: number) => ps.reduce((a, r) => a + (r.rows ?? []).filter((x) => x.i === i && x.k == null).reduce((s, x) => s + x.qty, 0), 0);
  const full = h.lines.every((l, i) => got(i) + (rq[i] ?? 0) >= l.qty - 1e-9);
  const ud = full ? Math.min(left, h.t?.ud?.giao ?? 0) : 0;
  return { vc, ud, cut: gross - left + ud };
}
