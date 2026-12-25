import { describe, expect, it } from 'vitest';
import { brKey, dupGroups, grpSig } from './brands';

describe('GTH-1 gợi ý thương hiệu trùng', () => {
  it('khoá bỏ dấu / hoa thường / khoảng trắng / gạch', () => {
    expect(brKey('Bình Minh')).toBe(brKey('BINH-MINH'));
    expect(brKey('Tiền Phong')).toBe(brKey('tien.phong'));
    expect(brKey('Đồng Tâm')).toBe('dongtam');
  });
  it('nhóm ≥ 2 tên, tên nhiều hàng nhất trước, bỏ nhóm "Không trùng"', () => {
    const cnt = new Map([['BÌNH MINH', 5], ['Bình Minh', 32], ['Binh minh', 1], ['Tiền Phong', 18], ['Hoa Sen', 3]]);
    const g = dupGroups(cnt, []);
    expect(g).toEqual([['Bình Minh', 'BÌNH MINH', 'Binh minh']]);
    expect(dupGroups(cnt, [grpSig(g[0])])).toEqual([]);
  });
});
