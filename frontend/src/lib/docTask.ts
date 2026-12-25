/* BDH-1 C3 ("đồng ý" 2026-11-23, wireframe bdh-1.html W3): Việc cần làm của báo giá / đơn đặt theo lý do — mỗi lý do một nút chính đúng việc.
   Báo giá: khách đã chốt → Đưa vào giỏ · hết hạn → Gia hạn + gửi lại · lập quá 2 giờ chưa gửi → Gửi khách · tới hẹn gọi lại / sắp hết hạn → Gọi khách.
   Đơn đặt: giao xong còn cọc dư → Hoàn cọc dư · lần hẹn đã trễ / tới hẹn → Lập bill lần n · dòng chờ hàng nay đủ → Gọi báo hàng về · treo lâu → Gọi khách.
   BG ĐT (không khách) không thành việc (hết hạn máy chủ tự đóng); BG hết hạn quá số ngày nhãn mờ máy chủ tự đóng "Không chốt". */
import { callDue, depLeft, dueDays, expired, isOpen, lateB, NEAR, nearExp, orderLate, remain, waitLink, type Doc, type DocLine } from './docs';

export type DocWhy = 'won' | 'exp' | 'unsent' | 'call' | 'near' | 'over' | 'late' | 'due' | 'arrived' | 'stale';
export const UNSENT_MS = 2 * 3600e3;
/* nút chính theo lý do */
export const BTN: Record<DocWhy, string> = { won: 'Đưa vào giỏ', exp: 'Gia hạn + gửi lại', unsent: 'Gửi khách', call: 'Gọi khách', near: 'Gọi khách', over: 'Hoàn cọc dư',
  late: 'Lập bill lần', due: 'Lập bill lần', arrived: 'Gọi báo hàng về', stale: 'Gọi khách' };
/* có ô "Kết quả gọi" */
export const CALL: DocWhy[] = ['call', 'near', 'exp', 'arrived', 'stale', 'late', 'due'];
export const NOANS = 'Gọi không được';
export const noAns = (d: Doc) => (d.follow ?? []).filter((f) => f.t.startsWith(NOANS)).length;

/* av(l): SL khả dụng cho dòng (đơn vị của dòng), đã tính phần đơn này đang giữ */
export function docWhy(d: Doc, now: number, av: (l: DocLine) => number): { w: DocWhy; bn?: number } | null {
  if (d.kind === 'quote') {
    if (!d.cid) return null;
    if (waitLink(d)) return { w: 'won' };
    if (!isOpen(d)) return null;
    if (expired(d)) return { w: 'exp' };
    if (d.status === 'Chưa gửi' && d.mk && now - Date.parse(d.mk) > UNSENT_MS) return { w: 'unsent' };
    if (callDue(d)) return { w: 'call' };
    if (nearExp(d) && !((d.callOff ?? 0) > 0)) return { w: 'near' }; /* đã hẹn gọi lại ngày sau → chờ tới hẹn */
    return null;
  }
  if (!isOpen(d)) return ['Hoàn tất', 'Đã chốt thiếu'].includes(d.status) && depLeft(d) > 0 ? { w: 'over' } : null;
  const lb = lateB(d)[0];
  if (lb) return { w: 'late', bn: lb.n };
  if (d.lines.some((l) => l.wt && remain(l) > 0 && av(l) >= remain(l))) return { w: 'arrived' };
  const n = dueDays(d), bd = (d.batches ?? []).filter((b) => b.st !== 'Đã giao' && b.due).sort((a, b) => a.due!.localeCompare(b.due!))[0];
  if (n != null && n <= NEAR && bd) return { w: 'due', bn: bd.n };
  if (orderLate(d)) return { w: 'stale' };
  return null;
}
