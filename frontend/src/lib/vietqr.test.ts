import { describe, expect, it } from 'vitest';
import { crc16, memoTxt, qrSvg, vietqr } from './vietqr';

/* tách chuỗi EMVCo (id 2 · dài 2 · giá trị) để kiểm từng trường */
const parse = (s: string) => { const o: Record<string, string> = {}; for (let i = 0; i < s.length;) { const id = s.slice(i, i + 2), n = +s.slice(i + 2, i + 4); o[id] = s.slice(i + 4, i + 4 + n); i += 4 + n; } return o; };

describe('VietQR', () => {
  it('CRC-16/CCITT-FALSE đúng mẫu chuẩn', () => expect(crc16('123456789')).toBe('29B1'));
  it('chuỗi có ngân hàng (BIN), STK bỏ khoảng trắng, số tiền, nội dung, CRC khớp', () => {
    const s = vietqr({ bank: 'Vietcombank', no: '0071 0012 34567', name: 'NGUYEN VAN MINH' }, 45000, 'HD B12');
    const t = parse(s), acc = parse(t['38']), ben = parse(acc['01']);
    expect([t['00'], t['01'], t['53'], t['54'], t['58'], parse(t['62'])['08']]).toEqual(['01', '12', '704', '45000', 'VN', 'HD B12']);
    expect([acc['00'], ben['00'], ben['01'], acc['02']]).toEqual(['A000000727', '970436', '0071001234567', 'QRIBFTTA']);
    expect(s.slice(-4)).toBe(crc16(s.slice(0, -4)));
  });
  it('không số tiền → QR tĩnh (11), không trường 54', () => {
    const t = parse(vietqr({ bank: 'ACB', no: '123456', name: 'A' }, 0, ''));
    expect(t['01']).toBe('11'); expect(t['54']).toBeUndefined(); expect(t['62']).toBeUndefined();
  });
  it('nội dung bỏ dấu, ký tự lạ, tối đa 25', () => expect(memoTxt('Nợ HĐ #25100609 – Anh Tùng đợt 2')).toBe('No HD 25100609 Anh Tung d'));
  it('vẽ được SVG', () => expect(qrSvg('abc', 100)).toMatch(/^<svg[^>]+width="100"[^>]*>.*<path d="M/));
});

describe('STK có chữ (tài khoản ảo loa thanh toán)', () => {
  it('đưa nguyên STK chữ + số vào mã, bỏ dấu cách, CRC đúng', () => {
    const s = vietqr({ bank: 'Vietcombank', no: 'V3SMS26012209683122', name: 'A' }, 50000, 'HD1');
    expect(s).toContain('0119V3SMS26012209683122');
    expect(s.slice(-4)).toBe(crc16(s.slice(0, -4)));
  });
});
