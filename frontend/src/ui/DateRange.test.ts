import { describe, expect, it } from 'vitest';
import { mrRange } from './DateRange';

describe('MH-3 khoảng ngày (off: số ngày so với hôm nay)', () => {
  const now = new Date('2026-11-05T10:00:00');
  it('nhanh', () => {
    expect(mrRange({ k: 'hn' }, now)).toEqual([0, 0]);
    expect(mrRange({ k: '7' }, now)).toEqual([-6, 0]);
    expect(mrRange({ k: '30' }, now)).toEqual([-29, 0]);
    expect(mrRange({ k: 'thang' }, now)).toEqual([-4, 0]); /* 01/11 → 05/11 */
    expect(mrRange({ k: 'truoc' }, now)).toEqual([-35, -5]); /* 01/10 → 31/10 */
  });
});
