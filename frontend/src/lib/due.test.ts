import { describe, expect, it } from 'vitest';
import { dayDue, lateD, nearD, nLate, sortDue } from './due';

/* TRE: thứ tự CK giao hàng → đã trễ (lâu nhất đầu) → sắp trễ (gần hạn nhất đầu) → còn lại giữ thứ tự */
describe('TRE hạn việc', () => {
  it('dayDue: quá = đỏ có số ngày, hôm nay / còn n ngày = vàng', () => {
    expect(dayDue(-2, 'Hết hạn', 'Hết hạn hôm nay')).toEqual({ late: true, txt: 'Hết hạn 2 ngày', m: 2880 });
    expect(dayDue(0, 'Trễ giao', 'Giao hôm nay')).toMatchObject({ late: false, txt: 'Giao hôm nay' });
    expect(dayDue(2, 'Trễ giao', 'Giao hôm nay').txt).toBe('Còn 2 ngày');
  });
  it('sortDue + nLate', () => {
    const t = (code: string, kind = 'Báo giá', due?: ReturnType<typeof lateD>) => ({ code, kind, due });
    const xs = [t('a'), t('b', 'Sửa chữa', nearD('Hẹn ngày mai', 1)), t('c', 'Nhà xe', lateD('3 ngày chưa lấy', 3)), t('d', 'CK giao hàng'),
      t('e', 'Giao hàng', { late: true, txt: 'Trễ 20 phút', m: 20 }), t('f', 'Giao hàng', { late: false, txt: 'Còn 10 phút', m: -10 }), t('g')];
    expect(sortDue(xs).map((x) => x.code)).toEqual(['d', 'c', 'e', 'f', 'b', 'a', 'g']);
    expect(nLate(xs)).toBe(2);
  });
});
