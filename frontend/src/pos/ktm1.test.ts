/* KTM-1: Khách từng mua xếp "gần nhất" theo ngày đủ năm (trước đây chỉ dd/mm: tháng 12 năm ngoái nằm trên tháng 1 năm nay) */
import { describe, expect, it } from 'vitest';
import { histOf } from './usePos';
import type { Bill } from '../lib/types';

describe('KTM-1 histOf', () => {
  it('gần nhất theo năm-tháng-ngày', () => {
    const b = { cust: { type: 'than', pm: {
      'keo||lon': [{ p: 24000, d: '05/01', at: '2026-01-05', q: 1 }],
      'ong|21-1.6|cây': [{ p: 38000, d: '20/12', at: '2025-12-20', q: 2 }, { p: 37000, d: '28/12', at: '2024-12-28', q: 1 }],
    } } } as unknown as Bill;
    const h = histOf(b);
    expect(h.map((x) => x.pid)).toEqual(['keo', 'ong']);
    expect(h[1].last.at).toBe('2025-12-20'); /* lần cuối = 2025, không phải 28/12/2024 */
  });
});
