/* P23 mã chữ giá vốn / giá nhập (DUYỆT WIREFRAME POS bán hàng): 10 chữ ứng 1 2 3 4 5 6 7 8 9 0, làm tròn gọn theo nghìn.
   Mặc định hiện CHỮ; Alt+V đổi chữ ↔ số (Chủ / Người nhà). Nhân viên ngoài: máy chủ không gửi bảng mã, chỉ gửi chuỗi chữ (costCode) khi Chủ cho xem.
   Giống catalog/services.cc_code ở máy chủ */
import { shop } from '../data/mock';
import { fmt } from './pricing';
import type { Product } from './types';

export type CC = typeof shop.cc;
export function ccCode(n: number, c: CC = shop.cc) {
  const m = c.codes[c.use], x = Math.abs(n);
  const t = c.round === 'full' ? String(Math.round(x)) : c.round === 'k0' ? String(Math.round(x / 1000)) : String(Math.round(x / 100) / 10);
  return (n < 0 ? '−' : '') + t.replace(/\d/g, (d) => m[(+d + 9) % 10]);
}
/* gõ chữ vào ô giá vốn (KFV.R) → số; gõ số thì giữ số */
export function ccNum(s: string, c: CC = shop.cc) {
  const m = c.codes[c.use], t = s.trim().toUpperCase();
  if (!/[A-Z]/.test(t)) return +t.replace(/\D/g, '') || 0;
  const d = t.replace(/[A-Z]/g, (ch) => { const i = m.indexOf(ch); return i < 0 ? '' : String((i + 1) % 10); }).replace(',', '.');
  return Math.round(parseFloat(d) * (c.round === 'full' ? 1 : 1000)) || 0;
}
/* bảng mã hợp lệ: đủ 10 chữ cái không dấu, không trùng */
export function ccErr(v: string) {
  const dup = [...v].filter((ch, i) => v.indexOf(ch) !== i);
  return !/^[A-Z]*$/.test(v) ? 'Chỉ chữ cái không dấu' : v.length !== 10 ? `Cần đủ 10 chữ (đang ${v.length})` : dup.length ? 'Chữ bị trùng: ' + [...new Set(dup)].join(', ') : '';
}
/* Alt+V: Chủ / Người nhà xem số tạm (usePos đặt + tự về chữ sau 30 giây) */
/* VON-1 ("đồng ý" 2026-12-09): shop.cc.show = 'so' → mặc định hiện SỐ, Alt+V tạm che bằng chữ. flip = đang đảo tạm (Alt+V, 30 giây) */
/* force: OFF-2 đang mở giá vốn lúc mất kết nối (bảng mã chữ không có trên máy) → luôn số */
export const ccView = { flip: false, force: false, get num() { return this.force || (shop.cc.show === 'so') !== this.flip; }, set num(v: boolean) { this.flip = v !== (shop.cc.show === 'so'); } };
/* 0 = chưa có (giá nhập / NCC chưa có): hiện "—" ở cả hai chế độ; trước đây ra chữ "O" (mã của 0) trông như số 0 nên tưởng Alt+V không đổi */
export const cf = (n: number) => (!n ? '—' : ccView.num ? fmt(n) : ccCode(n));
/* lãi % cũng lộ vốn khi biết giá bán (bước 5 Hàng hoá): mã hoá từng chữ số, không làm tròn */
export const ccPct = (n: number) => (ccView.num ? n + '%' : ccCode(n, { ...shop.cc, round: 'full' }) + '%');
/* vốn của nhân viên ngoài (bản thật): chuỗi chữ máy chủ gửi */
export const costCodeOf = (p: Product & { costCode?: Record<string, string> }, vid: string | null) => p.costCode?.[vid ?? ''] ?? p.costCode?.[''] ?? '—';
