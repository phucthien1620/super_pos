/* GN-1 ("duyệt và code thẳng" 2026-12-19): một cách ghi giá nhập cho mọi chỗ — Giá NCC (trên HĐ, sau CK dòng) · Có chi phí (− CK phiếu + phí + VAT, chia cả hàng tặng).
   Hai giá bằng nhau → một số "Giá nhập". Số qua mã chữ cf (Alt+V). Máy chủ gửi theo đơn vị nhỏ nhất (purchase.prices2); f = hệ số đơn vị đang xem */
import { cf } from './cc';
import { lastOf, over, pkey } from './pricing';
import type { Product } from './types';

export interface Buy2 { v: number; n?: number; p?: number; ck?: number; w?: string }
export const sgn = (d: number) => (d < 0 ? '−' : '+') + cf(Math.abs(d));
/* số đã nhân hệ số, làm tròn; two = hai giá khác nhau */
export function buyNum(b: Buy2, f = 1) {
  const v = Math.round(b.v * f), n = b.n != null ? Math.round(b.n * f) : v;
  return { v, n, two: n !== v, p: b.p != null ? Math.round(b.p * f) : 0, ck: b.ck, w: b.w ?? '' };
}
const nccTxt = (x: ReturnType<typeof buyNum>) => cf(x.n) + (x.p && x.p !== x.n ? ` (${cf(x.p)} − CK${x.ck ? ' ' + String(x.ck).replace('.', ',') + '%' : ''})` : '');
export function buyTxt(b: Buy2, f = 1) {
  const x = buyNum(b, f);
  return x.two ? `Giá NCC ${nccTxt(x)} · Có chi phí ${cf(x.v)} (${sgn(x.v - x.n)} ${x.w})` : `Giá nhập ${nccTxt(x)}`;
}
/* lần nhập gần nhất của hàng / loại */
export const lastBuy2 = (p: Product, vid: string | null): Buy2 => over.buy[pkey(p.id, vid)] ?? { v: lastOf(p, vid) };
