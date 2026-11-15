import { describe, expect, it } from 'vitest';
import { canChi, lunarYear, lunarYearOf } from './lunar';

const s = (d: Date) => d.toLocaleDateString('sv');
describe('âm lịch (GY-C2)', () => {
  it('Tết + tháng nhuận khớp lịch Việt Nam', () => {
    const T: [number, string, string | null][] = [[2020, '2020-01-25', '4:2020-05-23'], [2023, '2023-01-22', '2:2023-03-22'], [2024, '2024-02-10', null], [2025, '2025-01-29', '6:2025-07-25'],
      [2026, '2026-02-17', null], [2027, '2027-02-06', null], [2028, '2028-01-26', '5:2028-06-23'], [2033, '2033-01-31', '11:2033-12-22']];
    for (const [y, tet, lp] of T) {
      const L = lunarYear(y), x = L.find((m) => m.leap);
      expect([s(L[0].s), L[0].m, L.length, x ? `${x.m}:${s(x.s)}` : null]).toEqual([tet, 1, lp ? 13 : 12, lp]);
    }
  });
  it('can chi · năm âm của một ngày', () => {
    expect([canChi(2025), canChi(2026)]).toEqual(['Ất Tỵ', 'Bính Ngọ']);
    expect([lunarYearOf(new Date(2026, 1, 16)), lunarYearOf(new Date(2026, 1, 17))]).toEqual([2025, 2026]);
  });
});
