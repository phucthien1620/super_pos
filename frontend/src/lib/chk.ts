/* PSD-1 W4 ("đồng ý" 2026-12-05, 6a): đối chiếu soạn bắt buộc trước Thanh toán cho bill đã in phiếu soạn (có mã PS…).
   q = SL đã soạn từng dòng (thiếu khoá = chưa đối chiếu) · how = cách xử lý dòng lệch · sig = SL giỏ lúc đối chiếu xong (giỏ đổi → đối chiếu lại) */
import type { Bill, Line } from './types';
import { unVn } from './search';

export type ChkHow = 'sua' | 'giu' | 'sau';
export type Chk = { q: Record<number, number>; how: Record<number, ChkHow>; ok?: boolean; sig?: string };
export const HOWS: [ChkHow, string][] = [['sua', 'Sửa đơn theo soạn'], ['giu', 'Giữ đơn, soạn bổ sung'], ['sau', 'Lấy sau phần thiếu']];
export const sigOf = (b: Bill) => b.lines.map((l) => `${l.key}:${l.qty}`).join(',');
/* trạng thái một dòng: chưa đối chiếu / đủ / thiếu n / dư n (+ đã chọn cách xử lý chưa) */
export function rowSt(l: Line, c?: Chk) {
  const q = c?.q[l.key];
  if (q == null) return { k: 'chua' as const, d: 0, done: false };
  const d = Math.round((q - l.qty) * 1000) / 1000, how = c?.how[l.key];
  if (!d) return { k: 'du' as const, d, done: true };
  return { k: d < 0 ? ('thieu' as const) : ('thua' as const), d, done: !!how && (d < 0 || how !== 'sau') };
}
export const chkLeft = (b: Bill, c = b.chk) => b.lines.filter((l) => !rowSt(l, c).done).length;
/* chặn Thanh toán: bill có phiếu soạn mà chưa đối chiếu xong (hoặc giỏ đổi sau khi đối chiếu) */
export const chkNeed = (b: Bill) => !!b.psn && b.lines.length > 0 && !(b.chk?.ok && b.chk.sig === sigOf(b));
/* mã phiếu soạn in trên phiếu (Code 128): PS + 6 ký tự, sinh một lần cho bill.
   Bộ ký tự không nguyên âm, không D/W/S/F/R/X/J/Z: máy quét gõ như bàn phím, bộ gõ tiếng Việt bật vẫn không đổi được chữ (PSC6WDW → PSC6ƯDƯ) */
const PA = '0123456789BCGHKLMNPQTV';
export const newPsn = () => 'PS' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => PA[n % PA.length]).join('');
/* ô tìm ở POS: chữ quét có phải mã phiếu soạn không (thử cả bản dịch ngược bộ gõ tiếng Việt) → mã khớp bill (ưu tiên) hoặc mã đọc được; null = không phải mã PS */
export function psnOf(q: string, has: (c: string) => boolean) {
  const cs = [q, ...unVn(q)].map((c) => c.trim().toUpperCase()).filter((c) => /^PS[0-9A-Z]{4,10}$/.test(c));
  return cs.find(has) ?? cs[0] ?? null;
}
/* PSD-2: mã quét thuộc bill nào — máy này (i) trước, rồi bill máy khác máy chủ báo (r); chỉ có code = mã PS mà không bill nào có */
export function psnFind<R extends { bill: { psn?: string } }>(q: string, mine: { psn?: string }[], other: R[]) {
  const code = psnOf(q, (c) => mine.some((x) => x.psn === c) || other.some((r) => r.bill.psn === c));
  if (!code) return null;
  const i = mine.findIndex((x) => x.psn === code);
  return { code, i, r: i < 0 ? other.find((x) => x.bill.psn === code) : undefined };
}
