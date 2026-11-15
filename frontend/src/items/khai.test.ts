import { describe, expect, it } from 'vitest';
import { m3Of } from './Khai';
import type { Product } from '../lib/types';

/* K-2 · G-1: tự nhận hàng đang "khai theo nhánh" = các nhánh có bộ thuộc tính 3 khác nhau */
describe('m3Of', () => {
  const P = (keys: string[], kind?: 'so') => ({ variants: { attrs: [{ label: 'a', values: [] }, { label: 'b', values: [] }, { label: 'c', values: [], kind }], price: {}, stock: Object.fromEntries(keys.map((k) => [k, 0])) } }) as unknown as Product;
  it('mọi nhánh cùng bộ → dùng chung', () => expect(m3Of(P(['M6-20-Inox', 'M6-20-Thép', 'M8-20-Inox', 'M8-20-Thép']))).toBe('chung'));
  it('một nhánh thiếu giá trị → theo nhánh', () => expect(m3Of(P(['M6-20-Inox', 'M6-20-Thép', 'M8-20-Thép']))).toBe('nhanh'));
  it('thuộc tính 3 kiểu Số → luôn chung (khai dải ở Khung & giá)', () => expect(m3Of(P(['B-20-1', 'C-20-2'], 'so'))).toBe('chung'));
});
