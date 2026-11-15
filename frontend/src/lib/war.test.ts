import { describe, expect, it } from 'vitest';
import { fmtDate, warBill, warEnd, warParse, warShort, warUnit } from './war';

const t = (s: string) => { const r = warParse(s); return r.k === 'val' ? r.text : r.k; };
const e = (s: string, from: Date) => { const r = warParse(s); return r.k === 'val' ? fmtDate(warEnd(r, from)) : ''; };

describe('ITM-14 bảo hành gõ tự do', () => {
  it('đọc số + đơn vị', () => {
    expect(['12', '12t', '12th', '12 tháng', '6 THÁNG', '7n', '7d', '7 ngày', '1 năm', '2nam'].map(t))
      .toEqual(['12 tháng', '12 tháng', '12 tháng', '12 tháng', '6 tháng', '7 ngày', '7 ngày', '7 ngày', '12 tháng', '24 tháng']);
    expect(['0', 'k', 'Không', '', '400n', '121', 'abc', '7x'].map(t)).toEqual(['none', 'none', 'none', 'inh', 'err', 'err', 'err', 'err']);
  });
  it('chữ ngắn, đổi đơn vị, bill', () => {
    expect(['7 ngày', '12 tháng', 'Không', '', 'Bộ 12 tháng · van 24 tháng'].map(warShort)).toEqual(['7n', '12th', 'không', 'nhóm', 'riêng']);
    expect([warUnit('7 ngày', 'm'), warUnit('12 tháng', 'd')]).toEqual(['7 tháng', '12 ngày']);
    expect(warBill('7 ngày', new Date(2026, 9, 7))).toBe('7 ngày (đến 14/10/2026)');
  });
  it('WAR-02 ngày hết hạn: tháng thiếu ngày lấy ngày cuối tháng', () => {
    expect(e('1', new Date(2026, 0, 31))).toBe('28/02/2026');
    expect(e('1', new Date(2028, 0, 31))).toBe('29/02/2028');
    expect(e('6', new Date(2026, 7, 31))).toBe('28/02/2027');
    expect(e('7n', new Date(2026, 11, 28))).toBe('04/01/2027');
  });
});
