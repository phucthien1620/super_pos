import { describe, expect, it } from 'vitest';
import { fkey } from './free';

describe('LV-2 fkey (giống backend sales/free.py)', () => {
  it('bỏ dấu, đ → d, chữ thường, gộp khoảng trắng', () => {
    expect(fkey('  Dây  RÚT nhỏ ')).toBe('day rut nho');
    expect(fkey('Đầu nối ĐỒNG')).toBe('dau noi dong');
    expect(fkey('Ốc vít lẻ')).toBe(fkey('oc vit le'));
    expect(fkey('   ')).toBe('');
  });
});
