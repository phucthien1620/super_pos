/* IN-C5 ("đồng ý IN-C3, IN-C4, IN-C5"): số điện thoại, ngày / giờ và chữ đứng ngay trước chúng không bị xuống dòng giữa chừng.
   Thay dấu cách bằng dấu cách không ngắt (NBSP) — dùng được cho phiếu in, màn hình và chữ chép gửi Zalo. Hết chỗ thì cả cụm xuống dòng. */
const NB = ' ';
const D = String.raw`\d{1,2}[/:h]\d{1,2}(?:/\d{2,4})?`; /* 14/10 · 14/10/2026 · 14:30 · 9h30 */
const PHONE = /\+?\d[\d .*]{6,}\d/g; /* 0903 000 412 · 028 3812 3456 · 0903 *** 412 */
const BEFORE = new RegExp(` (?=${D})`, 'g'); /* đến 14/10 · hẹn 14:30 · lúc 9h30 */
const AFTER = new RegExp(`(${D}) (âm|hôm nay|mai|sáng|chiều|tối)(?!\\p{L})`, 'giu'); /* 14:30 hôm nay · 05/09 âm */
const ARROW = new RegExp(`(${D}) →`, 'g'); /* 06/08 → 05/09 */

export const nb = (s: string) => s
  .replace(PHONE, (m) => m.replace(/ /g, NB))
  .replace(BEFORE, NB)
  .replace(AFTER, (_, d: string, w: string) => d + NB + w.replace(/ /g, NB))
  .replace(ARROW, `$1${NB}→`);
/* phần tử React: chỉ đổi khi là chữ */
export const nbx = <T,>(x: T): T | string => (typeof x === 'string' ? nb(x) : x);
