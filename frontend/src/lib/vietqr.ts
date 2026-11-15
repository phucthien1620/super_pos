/* Thanh toán · QR (DUYỆT WIREFRAME POS · Thanh toán · QR + Bớt lẻ + In soạn): chuỗi VietQR / Napas theo EMVCo, tạo ngay trên máy (không cần mạng).
   Bảng ngân hàng → mã BIN giữ cùng backend/catalog/services.py BANKS. Vẽ mã: qrcode-generator (MIT). */
import qrcode from 'qrcode-generator';

export const BANKS: Record<string, string> = {
  Vietcombank: '970436', VietinBank: '970415', BIDV: '970418', Agribank: '970405', Techcombank: '970407',
  'MB Bank': '970422', ACB: '970416', Sacombank: '970403', VPBank: '970432', TPBank: '970423',
};
export type Bank = { bank: string; no: string; name: string; def?: boolean };

const tlv = (id: string, v: string) => id + String(v.length).padStart(2, '0') + v;
/* CRC-16/CCITT-FALSE (đa thức 0x1021, khởi 0xFFFF) như EMVCo yêu cầu */
export function crc16(s: string) {
  let c = 0xffff;
  for (const b of new TextEncoder().encode(s)) {
    c ^= b << 8;
    for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
/* nội dung chuyển khoản: chữ không dấu, A–Z 0–9 khoảng trắng, tối đa 25 ký tự (app ngân hàng hay cắt / lỗi với dấu) */
export const memoTxt = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 25);

export function vietqr(b: Bank, amt: number, memo: string) {
  const acc = tlv('00', 'A000000727') + tlv('01', tlv('00', BANKS[b.bank]) + tlv('01', b.no.replace(/\s/g, ''))) + tlv('02', 'QRIBFTTA');
  const m = memoTxt(memo), a = Math.round(amt);
  const s = tlv('00', '01') + tlv('01', a > 0 ? '12' : '11') + tlv('38', acc) + tlv('53', '704') + (a > 0 ? tlv('54', String(a)) : '') + tlv('58', 'VN') + (m ? tlv('62', tlv('08', m)) : '') + '6304';
  return s + crc16(s);
}
/* SVG mã QR (mức sửa lỗi M, viền 2 ô) — dùng chung cho hộp thanh toán và phiếu in */
export function qrSvg(text: string, px: number, label = 'Mã QR chuyển khoản') {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), d: string[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d.push(`M${x + 2} ${y + 2}h1v1h-1z`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 4} ${n + 4}" width="${px}" height="${px}" role="img" aria-label="${label}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d.join('')}" fill="#000"/></svg>`;
}
