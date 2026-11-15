import { describe, expect, it } from 'vitest';
import { nb } from './nb';

const v = (s: string) => nb(s).replace(/ /g, '_');
describe('IN-C5 không ngắt giữa chừng', () => {
  it('số điện thoại', () => {
    expect(v('Anh Tùng – thợ điện · 0903 000 412')).toBe('Anh Tùng – thợ điện · 0903_000_412');
    expect(v('ĐT: 028 3812 3456')).toBe('ĐT: 028_3812_3456');
  });
  it('ngày, giờ và chữ đứng trước / sau', () => {
    expect(v('07/10/2026 · hiệu lực đến 14/10')).toBe('07/10/2026 · hiệu lực đến_14/10');
    expect(v('Hẹn 14:30 hôm nay')).toBe('Hẹn_14:30_hôm_nay');
    expect(v('Kỳ 06/08 → 05/09 âm')).toBe('Kỳ_06/08_→_05/09_âm');
    expect(v('07/10/2026 14:30 · in tạm lần 2')).toBe('07/10/2026_14:30 · in tạm lần 2');
  });
  it('chữ thường không đổi', () => {
    expect(v('Công trình 45 Nguyễn Thị Thập, Q.7')).toBe('Công trình 45 Nguyễn Thị Thập, Q.7');
    expect(v('Giá 1.250.000 · SL 12')).toBe('Giá 1.250.000 · SL 12');
  });
});
