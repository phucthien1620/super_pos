/* TRE ("đồng ý TRE-C1…C4", wireframe viec-tre.html · t130): mỗi việc có hẹn với khách / NCC tự khai hạn ở chỗ tạo việc.
   late = đã trễ (nhãn đỏ) · không late = sắp trễ (nhãn vàng) · m = số phút trễ (âm = còn bao lâu) để xếp: trễ lâu nhất / gần hạn nhất lên đầu.
   Việc không hẹn (Chờ báo giá, Chưa kiểm…) không khai → không nhãn. */
export interface Due { late: boolean; txt: string; m: number }
export const lateD = (txt: string, days: number): Due => ({ late: true, txt, m: days * 1440 });
export const nearD = (txt: string, daysLeft: number): Due => ({ late: false, txt, m: -daysLeft * 1440 });
/* đơn hạn theo ngày (báo giá / đơn đặt): n = số ngày còn (âm = quá) */
export const dayDue = (n: number, lateTxt: string, today: string): Due => (n < 0 ? lateD(`${lateTxt} ${-n} ngày`, -n) : nearD(n === 0 ? today : `Còn ${n} ngày`, n));
/* CK giao hàng → đã trễ (lâu nhất đầu) → sắp trễ (gần hạn nhất đầu) → còn lại giữ thứ tự */
export const dueRank = (t: { kind: string; due?: Due }) => (t.kind === 'CK giao hàng' || t.kind === 'Khách đang chờ' /* HEN-1 */ ? 0 : t.due?.late ? 1 : t.due ? 2 : 3);
export const sortDue = <T extends { kind: string; due?: Due }>(ts: T[]): T[] => ts.map((t, i) => ({ t, i, r: dueRank(t) }))
  .sort((a, b) => a.r - b.r || (a.r === 1 || a.r === 2 ? b.t.due!.m - a.t.due!.m : 0) || a.i - b.i).map((x) => x.t);
export const nLate = (ts: { due?: Due }[]) => ts.filter((t) => t.due?.late).length;
