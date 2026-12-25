import { describe, expect, it } from 'vitest';
import { deIme, keyChar, pick } from './scanfix';

describe('quét mã khi bật bộ gõ tiếng Việt', () => {
  it('phím vật lý → chữ', () => {
    expect(keyChar('KeyA', true)).toBe('A');
    expect(keyChar('KeyA', false)).toBe('a');
    expect(keyChar('KeyA', false, true)).toBe('A');
    expect(keyChar('Digit8', true)).toBe('*');
    expect(keyChar('Minus', false)).toBe('-');
    expect(keyChar('Enter', false)).toBeNull();
  });
  it('đoán ngược Telex / VNI', () => {
    expect(deIme('Đ01')).toContain('DD01');
    expect(deIme('Á1')).toContain('AS1');
    expect(deIme('SP-Â5')).toContain('SP-AA5');
    expect(deIme('ƯA')).toContain('WA');
    expect(deIme('ÁB')).toContain('A1B');
    expect(deIme('Đ12')).toContain('D912');
    expect(deIme('TOÁN')).toContain('TOANS');
  });
  it('chỉ đổi khi ra mã có trong danh mục: đủ phím → phím vật lý; nuốt phím → Telex; không khớp → null', () => {
    const has = (c: string) => ['A1B7', 'DD01'].includes(c);
    expect(pick('A1B7', 'ÁB7', has)).toBe('A1B7');
    expect(pick('D01', 'Đ01', has)).toBe('DD01');
    expect(pick('2*D01', '2*Đ01', has)).toBe('2*DD01');
    expect(pick('XXAA9', 'XXÂ9', () => false)).toBeNull(); /* không có trong danh mục → để nguyên */
    expect(pick('NCC ngng giao', 'NCC ngừng giao', () => false)).toBeNull();
  });
});
