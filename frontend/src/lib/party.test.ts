import { describe, expect, it } from 'vitest';
import { custHit, netText, offMax } from './party';

const A = { name: 'Anh Tư Thầu', phone: '0909 111 222', phones: [{ n: '0909 111 222', lb: 'Chủ thầu', nm: 'Tư' }, { n: '0918333444', lb: 'Kế toán', nm: 'Chị Hạnh' }] };

describe('DT-1 Đối tác', () => {
  it('tìm: số phụ gõ có / không dấu cách, tên người giữ số, tên; dãy số lạ không khớp', () => {
    expect(custHit('0918 333', A)).toBe(true);
    expect(custHit('111222', A)).toBe(true);
    expect(custHit('hạnh', A)).toBe(true);
    expect(custHit('tư thầu', A)).toBe(true);
    expect(custHit('0977', A)).toBe(false);
  });
  it('nợ ròng + mức cấn trừ = khoản nhỏ hơn', () => {
    expect(netText(12600000, 3000000)).toBe('khách nợ tiệm 9.600.000');
    expect(netText(1000000, 3000000)).toBe('tiệm nợ 2.000.000');
    expect(netText(5, 5)).toBe('hết nợ hai bên');
    expect(offMax(12600000, 3000000)).toBe(3000000);
    expect(offMax(0, 3000000)).toBe(0);
  });
});
