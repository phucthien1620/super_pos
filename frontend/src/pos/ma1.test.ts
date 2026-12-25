/* MA-1: ô tìm POS nhận số phiếu theo tiền tố */
import { describe, expect, it } from 'vitest';
import { docDeny, docOf } from './DocHit';

describe('MA-1 số phiếu ở ô tìm', () => {
  it('chuẩn hoá tiền tố + số', () => {
    expect(docOf('hd290')).toEqual({ k: 'HD', no: 'HD000290' });
    expect(docOf(' BG000001 ')).toEqual({ k: 'BG', no: 'BG000001' });
    expect(docOf('ĐĐ14')?.no).toBe('DH000014');
    expect(docOf('dd14')?.no).toBe('DH000014');
    expect(docOf('đ14')?.no).toBe('DH000014');
    expect(docOf('SC31-2')).toEqual({ k: 'SC', no: 'SC000031-2' });
    expect(docOf('PG81')?.k).toBe('PG');
    expect(docOf('L0123·261125')).toEqual({ k: 'L', no: 'L0123', pn: 'PN000123' });
    expect(docOf('l123')?.pn).toBe('PN000123');
  });
  it('không phải số phiếu', () => {
    for (const q of ['keo', 'HD', 'HD-1', 'PN12-3', 'ong 21', 'HDX12', '12']) expect(docOf(q)).toBeNull();
  });
  it('nhân viên ngoài: không mở phiếu nhập đã nhập / thu-chi', () => {
    expect(docDeny(docOf('PN5')!, true, [])).toMatch(/không mở/);
    expect(docDeny(docOf('PN5')!, true, ['PN000005'])).toBe('');
    expect(docDeny(docOf('PT1')!, true, [])).toMatch(/không mở/);
    expect(docDeny(docOf('HD1')!, true, [])).toBe('');
    expect(docDeny(docOf('PN5')!, false, [])).toBe('');
  });
});
