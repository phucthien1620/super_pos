import { describe, expect, it } from 'vitest';
import { cmSug } from './pur';

describe('CM-1 gợi ý SL dự tính', () => {
  it('bán 30 ngày − tồn − đang về, làm tròn theo đơn vị mua', () => {
    expect(cmSug({ sold30: 40, stock: 12, inc: 0, min: 0, f: 1 })).toBe(28);
    expect(cmSug({ sold30: 40, stock: 12, inc: 0, min: 0, f: 30 })).toBe(30);
    expect(cmSug({ sold30: 40, stock: 12, inc: 20, min: 0, f: 1 })).toBe(8);
  });
  it('tối thiểu lấy số lớn hơn; đủ hàng = 0; không dữ liệu = null; tồn âm tính 0', () => {
    expect(cmSug({ sold30: 10, stock: 2, inc: 0, min: 20, f: 1 })).toBe(18);
    expect(cmSug({ sold30: 5, stock: 50, inc: 0, min: 0, f: 1 })).toBe(0);
    expect(cmSug({ sold30: 0, stock: 5, inc: 0, min: 0, f: 1 })).toBeNull();
    expect(cmSug({ sold30: null, stock: -3, inc: 0, min: 10, f: 1 })).toBe(10);
  });
});
