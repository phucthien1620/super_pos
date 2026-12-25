import { describe, expect, it } from 'vitest';
import { chg, kyRange, kyYear, pct, prevRange, yearTxt } from './report';

describe('R1 kỳ báo cáo', () => {
  const now = new Date(2026, 10, 3); /* 03/11/2026 */
  it('hôm nay · hôm qua · 7 ngày · tháng này · tháng trước (tháng 10 đủ 31 ngày) · tuỳ chọn', () => {
    expect(kyRange('hn', '', '', now)).toEqual(['2026-11-03', '2026-11-03']);
    expect(kyRange('hq', '', '', now)).toEqual(['2026-11-02', '2026-11-02']);
    expect(kyRange('7n', '', '', now)).toEqual(['2026-10-28', '2026-11-03']);
    expect(kyRange('30n', '', '', now)).toEqual(['2026-10-05', '2026-11-03']); /* AVG-1 */
    expect(kyRange('tn', '', '', now)).toEqual(['2026-11-01', '2026-11-03']);
    expect(kyRange('tt', '', '', now)).toEqual(['2026-10-01', '2026-10-31']);
    expect(kyRange('tt', '', '', new Date(2026, 0, 15))).toEqual(['2025-12-01', '2025-12-31']);
    expect(kyRange('tc', '2026-10-20', '2026-10-22', now)).toEqual(['2026-10-20', '2026-10-22']);
  });
  it('% lãi', () => { expect(pct(335200000, 63001500)).toBe('18,8%'); expect(pct(0, 0)).toBe('—'); });
});

describe('kỳ năm (GY-C2)', () => {
  const now = new Date(2026, 10, 4);
  it('dương lịch: 12 mốc 01/01 → 31/12', () => {
    const r = kyYear('nn', false, now);
    expect([r.from, r.to, r.cuts.length, r.cuts[11], r.lab[0]]).toEqual(['2026-01-01', '2026-12-31', 12, '2026-12-01', 'Th.1']);
    expect(kyRange('nt', '', '', now)).toEqual(['2025-01-01', '2025-12-31']);
    expect(yearTxt(r, '2026-11-04')).toBe('Năm 2026 (01/01/2026 – 31/12/2026) · số liệu tới 04/11/2026');
  });
  it('âm lịch: Bính Ngọ 12 tháng, Ất Tỵ 13 tháng có Th.6N', () => {
    const a = kyYear('nn', true, now), b = kyYear('nt', true, now);
    expect([a.from, a.to, a.cuts.length, a.name]).toEqual(['2026-02-17', '2027-02-05', 12, 'Năm Bính Ngọ 2026']);
    expect([b.from, b.to, b.cuts.length, b.lab[6], b.cuts[6]]).toEqual(['2025-01-29', '2026-02-16', 13, 'Th.6N ÂL', '2025-07-25']);
    expect(kyYear('nn', true, new Date(2026, 0, 20)).name).toBe('Năm Ất Tỵ 2025'); /* trước Tết: còn năm âm cũ */
  });
});

describe('R3 prevRange', () => {
  const now = new Date(2026, 10, 29);
  it('hôm nay ↔ hôm qua · 7 ngày ↔ 7 ngày trước', () => {
    expect(prevRange('hn', '2026-11-29', '2026-11-29', false, now)).toEqual(['2026-11-28', '2026-11-28']);
    expect(prevRange('7n', '2026-11-23', '2026-11-29', false, now)).toEqual(['2026-11-16', '2026-11-22']);
    expect(prevRange('30n', '2026-10-31', '2026-11-29', false, now)).toEqual(['2026-10-01', '2026-10-30']);
  });
  it('tháng này ↔ tháng trước cùng số ngày · tháng trước ↔ tháng trước nữa (đủ tháng)', () => {
    expect(prevRange('tn', '2026-03-01', '2026-03-31', false, now)).toEqual(['2026-02-01', '2026-02-28']);
    expect(prevRange('tn', '2026-11-01', '2026-11-29', false, now)).toEqual(['2026-10-01', '2026-10-29']);
    expect(prevRange('tt', '2026-10-01', '2026-10-31', false, now)).toEqual(['2026-09-01', '2026-09-30']);
  });
  it('năm ↔ năm trước · tuỳ chọn ↔ cùng số ngày ngay trước', () => {
    expect(prevRange('nn', '2026-01-01', '2026-12-31', false, now)).toEqual(['2025-01-01', '2025-12-31']);
    expect(prevRange('tc', '2026-11-10', '2026-11-12', false, now)).toEqual(['2026-11-07', '2026-11-09']);
    expect(chg(150, 100)).toBe(50); expect(chg(50, 100)).toBe(-50); expect(chg(5, 0)).toBeNull();
  });
});
