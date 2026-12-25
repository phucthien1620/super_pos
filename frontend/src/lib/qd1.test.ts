/* QD-1 quy đổi ngược: 1 ÷ hệ số, tối đa 3 số lẻ, dấu phẩy, luôn "≈"; chỉ đơn vị phụ có rv (không đơn vị chính, hệ số > 0) */
import { describe, expect, it } from 'vitest';
import { rvOf, rvTxt } from './small';

describe('QD-1', () => {
  const m = { n: 'm', f: 1.667, rv: true };
  it('làm tròn 3 số lẻ', () => {
    expect(rvTxt(1, m)).toBe('≈ 0,6 m');
    expect(rvTxt(3, m)).toBe('≈ 1,8 m');
    expect(rvTxt(1, { n: 'm', f: 3 })).toBe('≈ 0,333 m');
    expect(rvTxt(2500, { n: 'cuộn', f: 0.5 })).toBe('≈ 5.000 cuộn');
  });
  it('chọn đơn vị', () => {
    expect(rvOf({ units: [{ n: 'kg', f: 1, rv: true }, { n: 'm', f: 1.667 }] })).toBeUndefined();
    expect(rvOf({ units: [{ n: 'kg', f: 1 }, { n: 'cuộn', f: 50 }, m] })?.n).toBe('m');
    expect(rvOf({ units: [{ n: 'kg', f: 1 }, { n: 'm', f: 0, rv: true }] })).toBeUndefined();
  });
});
