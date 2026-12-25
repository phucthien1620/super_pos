import { describe, expect, it } from 'vitest';
import { liveMoney, liveQty, parseNum, parseQty } from './NumInput';

describe('SO-1 phân cách khi gõ', () => {
  it('số lượng: nghìn = chấm, lẻ = phẩy', () => {
    expect(liveQty('1500')).toBe('1.500');
    expect(liveQty('1.5005', 'grp')).toBe('15.005'); /* gõ thêm số sau chữ đã nhóm */
    expect(liveQty('1500,5')).toBe('1.500,5');
    expect(liveQty('2.', true)).toBe('2,');
    expect(liveQty('2.5')).toBe('2,5');
    expect(liveQty('1.500')).toBe('1.500');
    expect(liveQty(',5')).toBe('0,5');
    expect(parseQty('1.500,5')).toBe(1500.5);
    expect(parseQty('2.5')).toBe(2.5);
    expect(parseQty('12,5')).toBe(12.5);
    expect(parseNum('1.500', false)).toBe(1500);
    expect(parseNum('', false)).toBeNull();
  });
  it('ô tiền gõ tay', () => {
    expect(liveMoney('1250000')).toBe('1.250.000');
    expect(liveMoney('1.2500')).toBe('12.500');
    expect(liveMoney('70k')).toBe('70k');
  });
});
