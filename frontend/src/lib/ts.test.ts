/* TS-1: Dán thông số · số kiểu Việt · ô tốt hơn · giá / 1 đơn vị (ví dụ máy thổi khí, chỉ là dữ liệu thử) */
import { beforeAll, describe, expect, it } from 'vitest';
import { attrDefs } from '../data/mock';
import { best, numOf, parsePaste, perUnit, tsTxt } from './ts';
import type { TsF } from './types';

const T: TsF[] = [{ k: 'zcs', good: 'lo' }, { k: 'zll', good: 'hi', main: true }, { k: 'zap', good: 'hi' }, { k: 'zvoi', good: 'hi', al: 'Đầu ra, số đầu' }, { k: 'zip', good: 'ord', o: ['IPX7', 'IPX5', 'IPX4'] }, { k: 'zdien' }];
beforeAll(() => {
  attrDefs.push({ key: 'zcs', label: 'Công suất', kind: 'so', unit: 'W', values: [] }, { key: 'zll', label: 'Lưu lượng', kind: 'so', unit: 'L/phút', values: [] },
    { key: 'zap', label: 'Áp lực', kind: 'so', unit: 'MPa', values: [] }, { key: 'zvoi', label: 'Số vòi', kind: 'so', unit: 'vòi', values: [] },
    { key: 'zip', label: 'Chống nước', values: ['IPX4', 'IPX5', 'IPX7'] /* máy chủ xếp lại: thứ tự tốt nằm ở mẫu (o) */ }, { key: 'zdien', label: 'Điện áp', values: [] });
});

describe('TS-1', () => {
  it('số kiểu Việt / chấm', () => {
    expect(numOf('7,2 L/phút')).toBe(7.2); expect(numOf('7.2')).toBe(7.2); expect(numOf('1.000 W')).toBe(1000); expect(numOf('0.015 Mpa')).toBe(0.015); expect(numOf('abc')).toBeNull();
  });
  it('Dán thông số: khớp tên + tên khác, dòng không khớp để riêng', () => {
    const r = parsePaste('Công suất: 5W · Lưu lượng 7.2L/phút · Áp lực 0.015 Mpa · Đầu ra 2 vòi · Chống nước ipx4 · Điện áp 220-240V / 50Hz\nMàu vỏ: xanh', T);
    expect(r.hit).toEqual({ zcs: 5, zll: 7.2, zap: 0.015, zvoi: 2, zip: 'IPX4', zdien: '220-240V / 50Hz' });
    expect(r.miss).toEqual([['Màu vỏ', 'xanh']]);
  });
  it('ô tốt hơn theo Tốt khi', () => {
    expect(best(T[1], [7.2, 3.6, 6])).toEqual([true, false, false]);
    expect(best(T[0], [5, 2.5, undefined])).toEqual([false, true, false]);
    expect(best(T[4], ['IPX4', 'IPX5'])).toEqual([false, true]);
    expect(best(T[1], [6, 6])).toEqual([false, false]); /* bằng nhau: không tô */
    expect(best(T[5], ['220V', '110V'])).toEqual([false, false]); /* không so */
  });
  it('chữ + giá / 1 đơn vị', () => {
    expect(tsTxt('zll', 7.2)).toBe('7,2 L/phút'); expect(tsTxt('+Màu', 'xanh')).toBe('xanh');
    expect(perUnit(320000, 7.2)).toBe(44444); expect(perUnit(320000, undefined)).toBeNull();
  });
});
