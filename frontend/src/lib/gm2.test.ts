import { describe, expect, it } from 'vitest';
import { asLike, snap, stepOf } from './small';

describe('GM-2 làm tròn giỏ mẫu', () => {
  it('bước theo đơn vị', () => { expect([stepOf('lít'), stepOf('kg'), stepOf('m'), stepOf('cái')]).toEqual([0.25, 0.05, 0.1, 1]); });
  it('1,5 phần: 3 xị → 5 xị (lấy 4), 300 g → 450 g, 200 g → 300 g', () => {
    expect(snap(0.75 * 1.5, 0.25)).toEqual([1.25, 1]);
    expect(snap(0.3 * 1.5, 0.05)).toEqual([0.45, null]);
    expect(snap(0.2 * 1.5, 0.05)).toEqual([0.3, null]);
    expect(asLike('3 xị', 'lít', 1.25)).toBe('1 lít 1 xị'); /* PH-1: từ 1 lít hiện ghép */
    expect(asLike('300 g', 'kg', 0.45)).toBe('450 g');
  });
  it('1,3 phần: 3,9 xị → 4 (lấy 3), 390 g → 400 (lấy 350), 260 g → 250 (lấy 300)', () => {
    expect(snap(0.75 * 1.3, 0.25)).toEqual([1, 0.75]);
    expect(snap(0.3 * 1.3, 0.05)).toEqual([0.4, 0.35]);
    expect(snap(0.2 * 1.3, 0.05)).toEqual([0.25, 0.3]);
    expect(asLike('3 xị', 'lít', 1)).toBe('1 lít');
    expect(asLike('3 xị', 'lít', 0.75)).toBe('3 xị');
    expect(asLike('300 g', 'kg', 1.2)).toBe('1 kg 200 g');
  });
  it('đúng giữa lên, ít nhất 1 bước, đơn vị đếm', () => {
    expect(snap(4.5, 1)).toEqual([5, 4]);
    expect(snap(0.1, 0.25)).toEqual([0.25, null]);
    expect(snap(0.5, 1)).toEqual([1, null]);
    expect(snap(0, 1)).toEqual([0, null]);
    expect(asLike('½ lít', 'lít', 0.75)).toBe('3 xị');
    expect(asLike('2 tấc', 'm', 0.3)).toBe('3 tấc');
  });
});
