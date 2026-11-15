import { describe, expect, it } from 'vitest';
import { specV } from './pricing';
import type { Product } from './types';

/* người dùng 2026-10-31: thông số riêng của loại phải hiện ở hộp chọn loại, giỏ, hộp thông tin, phiếu in */
const P = (ch?: Product['ch']) => ({ spec: 'Chung', ch, variants: { ov: { a: { spec: 'Riêng A' }, b: {} }, stock: {}, price: {}, attrs: [] } }) as unknown as Product;
describe('specV', () => {
  it('loại có thông số riêng → riêng; không có → theo hàng; không loại → của hàng', () => {
    expect(specV(P(), 'a')).toBe('Riêng A');
    expect(specV(P(), 'b')).toBe('Chung');
    expect(specV(P(), null)).toBe('Chung');
  });
  it('bỏ tick chung (mỗi loại tự điền): loại để trống thì trống, không lấy của hàng', () => expect(specV(P({ spec: false }), 'b')).toBe(''));
});
