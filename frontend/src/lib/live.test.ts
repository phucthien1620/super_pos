import { describe, expect, it } from 'vitest';
import { hit } from './live';

describe('RT-1 chỉ tải lại truy vấn của mảng đổi', () => {
  it('mảng riêng', () => {
    const kk = new Set(['kk']);
    expect(hit('kk', kk)).toBe(true);
    expect(hit('ships-rem', kk)).toBe(false); /* đếm kiểm kho không kéo giao nhận */
    expect(hit('cust-arch', kk)).toBe(false); /* truy vấn chưa khai: chỉ theo mảng dữ liệu chính */
    expect(hit('print', new Set(['in']))).toBe(true);
    expect(hit('me-perms', new Set(['hd']))).toBe(false);
  });
  it('mảng chính như cũ · bỏ qua truy vấn nặng', () => {
    const hd = new Set(['hd', 'hang', 'quy']);
    expect(hit('shorts', hd)).toBe(true);
    expect(hit('cust-arch', hd)).toBe(true);
    expect(hit('ships', hd)).toBe(false);
    expect(hit('kk', hd)).toBe(true); /* bán đổi tồn → màn kiểm kho cập nhật tồn máy */
    expect(hit('catalog', hd)).toBe(false);
  });
});
