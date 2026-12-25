/* LS-1: số phiếu quét / gõ · nội dung tem (SĐT 4 số cuối, CHƯA TT số tiền bật / tắt, kiện n/N) */
import { describe, expect, it } from 'vitest';
import { pgNo } from './LayHost';
import { lsTems } from './lsTem';

describe('LS-1 tem khách lấy sau', () => {
  it('gõ / quét số PG', () => {
    expect(pgNo('pg123')).toBe('PG000123');
    expect(pgNo(' PG000123 ')).toBe('PG000123');
    expect(pgNo('PGX1')).toBe('');
    expect(pgNo('keo')).toBe('');
  });
  it('tem: mỗi kiện một tem · SĐT …4 số · CHƯA TT + số tiền / tắt số · ĐÃ THANH TOÁN', () => {
    const x = { no: 'PG000123', name: 'Anh Ba', phone: '0908 654 321', k: 3, left: 750000, slot: 'kệ A2', by: 'Tuấn', at: '2026-11-23T09:40:00+07:00' };
    const t = lsTems(x, true);
    expect(t).toHaveLength(3);
    expect(t[1]).toContain('Kiện 2/3');
    expect(t[0]).toContain('ANH BA</b> · …4321');
    expect(t[0]).not.toContain('0908');
    expect(t[0]).toContain('CHƯA TT 750.000đ');
    expect(lsTems(x, false)[0]).toMatch(/CHƯA TT<\/span>/);
    expect(lsTems({ ...x, left: 0, name: '' }, true)[0]).toContain('ĐÃ THANH TOÁN');
    expect(lsTems(x, true, false)[0]).toContain(">QUÉT MÃ TRƯỚC KHI GIAO</div>"); /* người dùng 2026-11-30: dòng to luôn in (cả khi tắt dòng thanh toán) */
    expect(lsTems({ ...x, left: 0, name: '' }, true)[0]).toContain('SĐT …4321');
    expect(lsTems(x, true, false)[0]).not.toMatch(/CHƯA TT|ĐÃ THANH TOÁN/); /* 2026-11-30 tắt dòng đã / chưa TT */
  });
});
