/* P10 / P22 đổi / trả theo HĐ (chuyển từ retCalc trong pos.html): hoàn theo giá ĐÃ BÁN, giữ luật bậc giá —
   phần khách giữ lại tính lại theo bậc giá như cũ rồi quy về giá đã bán (HĐ cũ không ăn theo giá hôm nay) */
import { calc, r3 } from './pricing';
import type { Invoice, Ret } from './types';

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
