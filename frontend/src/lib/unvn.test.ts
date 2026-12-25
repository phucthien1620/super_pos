import { describe, expect, it } from 'vitest';
import { match, unVn } from './search';

/* QVN-1: máy quét gõ phím khi bộ gõ tiếng Việt đang bật */
describe('unVn', () => {
  it('Telex: W → Ư, S → sắc', () => {
    expect(unVn('VCHL-Ứ207')).toContain('VCHL-WS207');
    expect(unVn('VCHL-Ứ207')[0]).toBe('VCHL-WS207');
  });
  it('Telex: AA, DD, OW, dấu cuối cụm', () => {
    expect(unVn('ÂB-12')).toContain('AAB-12');
    expect(unVn('ĐX9')).toContain('DDX9');
    expect(unVn('HƠN')).toContain('HOWN');
    expect(unVn('HÚNG1')).toContain('HUNGS1');
  });
  it('VNI: số sau nguyên âm', () => {
    expect(unVn('ÁB2')).toContain('A1B2');
  });
  it('không dấu giữ nguyên', () => { expect(unVn('ABC-123')).toEqual(['ABC-123']); });
  it('match: chữ quét bị đổi vẫn khớp mã SP', () => {
    expect(match('VCHL-Ứ207', 'Vòi chậu lavabo VCHL-WS207')).toBe(true);
    expect(match('ống', 'Ống PVC')).toBe(true);
  });
});
