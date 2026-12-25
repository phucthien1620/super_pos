import { describe, expect, it } from 'vitest';
import { chipKs } from './hotv';
import type { Product } from './types';

const p = { id: 'ong', variants: { stock: { '21': 5, '27': 0, '34': 2, '42': 1, '60': 0 }, price: {} } } as unknown as Product;
describe('LCH-1 chip loại hay bán', () => {
  it('hay bán trước (kể cả hết hàng), bù loại còn tồn theo thứ tự tự nhiên', () => {
    expect(chipKs(p, 4, { ong: ['27', '42'] })).toEqual(['27', '42', '21', '34']);
  });
  it('chưa bán lần nào → loại còn tồn; bỏ loại đã xoá; giới hạn n', () => {
    expect(chipKs(p, 2, {})).toEqual(['21', '34']);
    expect(chipKs(p, 3, { ong: ['99', '60'] })).toEqual(['60', '21', '34']);
  });
});
