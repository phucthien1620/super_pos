/* P10 / P22 đổi / trả theo HĐ (chuyển từ retCalc trong pos.html): hoàn theo giá ĐÃ BÁN, giữ luật bậc giá —
   phần khách giữ lại tính lại theo bậc giá như cũ rồi quy về giá đã bán (HĐ cũ không ăn theo giá hôm nay) */
import { calc, r3 } from './pricing';
import type { Bill, Invoice, Ret } from './types';

export function retCalc(h: Invoice, rq: number[]) {
  const rows = h.lines.map((l, i) => {
    const q = Math.min(l.qty, Math.max(0, rq[i] ?? 0)), remain = r3(l.qty - q);
    const now = calc({ pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, override: null }, h.group).total, k = now ? l.total / now : 1;
    const keep = remain > 0 ? Math.round(calc({ pid: l.pid, vid: l.vid, unit: l.unit, qty: remain, override: null }, h.group).total * k) : 0;
    return { l, q, remain, keep, refund: q > 0 ? Math.max(0, l.total - keep) : 0 };
  });
  return { rows, total: rows.reduce((s, x) => s + x.refund, 0) };
}
export function retPack(h: Invoice, rq: number[], reason: string, back: Ret['back']): Ret {
  const r = retCalc(h, rq);
  return { hd: h.no, rq: [...rq], reason, back, total: r.total, rows: r.rows.filter((x) => x.q > 0).map((x) => ({ pid: x.l.pid, vid: x.l.vid, unit: x.l.unit, qty: x.q, refund: x.refund })) };
}

/* DTR-1 (lỗi 2026-12-19): HĐ còn phiếu chờ khách lấy / chờ giao, tiền chưa thu đủ → hàng trả trừ vào số CHƯA THU trước, phần dư mới hoàn tiền thật.
   max = tiền hàng thật của HĐ (sau giảm giá bill). Máy chủ tính y hệt (sales/ship.py chua_thu, tien_hang) */
export interface Cho { no: string; st: string; how: string; fail?: boolean; left: number; max: number }
export const choNoi = (c?: Cho | null) => (c?.how === 'lay' ? 'khi khách lấy' : 'khi giao');
export function chiaHoan(amt: number, c?: Cho | null) {
  if (!c || c.left <= 0) return { tru: 0, hoan: amt };
  const t = Math.min(amt, c.max), tru = Math.min(t, c.left);
  return { tru, hoan: t - tru };
}

/* TRG-1: đổi vào bill đang mở được không ('' = được) · lý do hiện dưới nút */
export const intoWhy = (b: Bill, h: Invoice) => { const n = 'B' + b.no;
  return b.ret ? `${n} đang trả hàng của HĐ ${b.ret.hd} (mỗi bill chỉ trả một HĐ)` : b.pg ? `${n} đang sửa đơn giao ${b.pg}` : b.mk ? `${n} đang lập ${b.mk.kind === 'quote' ? 'báo giá' : 'đơn đặt'}`
    : b.src ? `${n} lập từ ${b.src.kind === 'quote' ? 'báo giá' : 'phiếu cọc'} ${b.src.no}` : b.given0 ? `${n} đã ghi "Khách đưa trước"` : b.sc ? `${n} đang trả máy sửa ${b.sc.no}`
    : b.cust.type !== 'walk' && b.cust.id !== h.cid ? `${n} của khách khác (${b.cust.name})` : ''; };
