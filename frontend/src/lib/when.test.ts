import { describe, expect, it } from 'vitest';
import { dueMin, dueTxt, normT, whenTxt } from './when';

const now = new Date('2026-11-01T14:10:00');
describe('GH-1 hẹn giờ giao', () => {
  it('giờ gõ tay', () => {
    expect(['14:30', '14h30', '9', '9h', 'chiều', '', '25:00', 'abc'].map(normT)).toEqual(['14:30', '14:30', '09:00', '09:00', 'Chiều', '', null, null]);
    expect(['1430', '930', '0930', '14 30', '14.30', '1475', '12345'].map(normT)).toEqual(['14:30', '09:30', '09:30', '14:30', '14:30', null, null]); /* không cần gõ ":" */
  });
  it('chữ hiển thị', () => {
    expect(whenTxt('2026-11-01 14:30', now)).toBe('14:30 hôm nay');
    expect(whenTxt('2026-11-02 Chiều', now)).toBe('Chiều mai');
    expect(whenTxt('2026-11-05', now)).toBe('05/11');
    expect(whenTxt('', now)).toBe('');
  });
  it('phút còn / trễ', () => {
    expect(dueMin('2026-11-01 14:30', now)).toBe(20);
    expect(dueMin('2026-11-01 13:55', now)).toBe(-15);
    expect(dueMin('2026-11-01 Chiều', now)).toBe(230); /* cuối khung 18:00 */
    expect(dueMin('2026-11-01', now)).toBeNull();
    expect([dueTxt(20), dueTxt(-15), dueTxt(-75)]).toEqual(['Còn 20 phút', 'Trễ 15 phút', 'Trễ 1 giờ 15 phút']);
    expect([dueTxt(-1440), dueTxt(-1500), dueTxt(-4380)]).toEqual(['Trễ 1 ngày', 'Trễ 1 ngày 1 giờ', 'Trễ 3 ngày 1 giờ']);
  });
});
