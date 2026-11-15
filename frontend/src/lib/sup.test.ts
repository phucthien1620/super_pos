import { describe, expect, it } from 'vitest';
import { khLabel, khNow, pmDate } from './sup';
import { calc } from './pricing';

describe('Hỗ trợ giá v2', () => {
  const now = new Date(2026, 9, 25);
  it('ngày đủ năm + n ngày trước; dd/mm cũ lấy năm nay (chưa tới → năm trước)', () => {
    expect(pmDate({ at: '2026-10-01', d: '01/10' }, now)).toEqual({ full: '01/10/2026', dm: '01/10', ago: 24 });
    expect(pmDate({ d: '12/09' }, now).full).toBe('12/09/2026');
    expect(pmDate({ d: '20/12' }, now).full).toBe('20/12/2025');
  });
  it('nhãn khung', () => {
    expect(khLabel({ p: 1, d: '', q: 1 })).toBe('chưa rõ khung');
    expect(khLabel({ p: 1, d: '', q: 1, g: 'Thợ', k: { t: 'nhom' } })).toBe('Giá Thợ');
    expect(khLabel({ p: 1, d: '', q: 1, k: { t: 'bac', g: 'Thợ', min: 10 } })).toBe('Bậc ≥ 10 · Thợ');
    expect(khLabel({ p: 22000, d: '', q: 1, k: { t: 'tay', g: 'Thợ', lp: 23100 } })).toBe('Sửa tay (−4,8% so với niêm yết 23.100)');
    expect(khLabel({ p: 1, d: '', q: 1, k: { t: 'bg', no: 'DH000001' } })).toBe('Giá đơn đặt DH000001');
  });
  it('Nay = cùng khung ở giá hiện tại', () => {
    const l = { pid: 'keo', vid: null, unit: 'lon' };
    expect(khNow(l, { p: 1, d: '', q: 6, g: 'Thợ', k: { t: 'nhom', g: 'Thợ' } })).toEqual({ v: calc({ ...l, qty: 1, override: null }, 'Thợ').unitPrice, lb: 'Giá Thợ nay' });
    expect(khNow(l, { p: 1, d: '', q: 6 })).toBeNull();
  });
});
