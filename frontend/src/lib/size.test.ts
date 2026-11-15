import { describe, expect, it } from 'vitest';
import { fmtSz, grab, miss, parseQ, parseSz, splitQ, szHit, szIn, szOk, szSort } from './size';
import { qtyQ } from './search';

const K = { k: ['d', 'D', 'B', 'B2'], need: 3, u: 'mm' };
describe('Kích thước', () => {
  it('gõ x / * / × / X, dấu phẩy → dãy số; sai thì báo', () => {
    expect(parseSz('30x62x17').v).toEqual([30, 62, 17]);
    expect(parseSz('30*62*17').v).toEqual([30, 62, 17]);
    expect(parseSz(' 30 × 62 X 17 ').v).toEqual([30, 62, 17]);
    expect(parseSz('38,5x68x18x24').v).toEqual([38.5, 68, 18, 24]);
    expect(parseSz('').v).toBeNull();
    expect(parseSz('40xx80').err).toMatch(/liền nhau/);
    expect(parseSz('30xab').err).toMatch(/Chỉ gõ số/);
    expect(parseSz('0x5').err).toMatch(/lớn hơn 0/);
    expect(parseSz('1x2x3x4x5x6x7').err).toMatch(/Tối đa 6/);
    expect(fmtSz([38.5, 68, 18, 24])).toBe('38,5 × 68 × 18 × 24');
  });
  it('mẫu tìm: số, so sánh, khoảng, *; phải có x', () => {
    expect(parseQ('6206')).toBeNull();
    expect(parseQ('bac')).toBeNull();
    expect(parseQ('x')).toBeNull();
    const v = [30, 62, 17];
    expect(szOk(v, parseQ('30x62')!)).toBe(true);
    expect(szOk(v, parseQ('30x62x17')!)).toBe(true);
    expect(szOk([30, 62, 16], parseQ('30x62x17')!)).toBe(false);
    expect(szOk(v, parseQ('>=30x<70')!)).toBe(true);
    expect(szOk([30, 72, 19], parseQ('>=30x<70')!)).toBe(false);
    expect(szOk(v, parseQ('30x60-65')!)).toBe(true);
    expect(szOk(v, parseQ('*x62')!)).toBe(true);
    expect(szOk([38.5, 68], parseQ('38,5x68')!)).toBe(true);
    expect(szOk([17, 40], parseQ('*x*x15')!)).toBe(false); /* thiếu B: không khớp điều kiện B */
    expect(szOk(null, parseQ('30x62')!)).toBe(false);
  });
  it('ô tìm: tách chữ + mẫu; hàng chưa có khớp theo cụm trong tên', () => {
    const s = splitQ('bac dan 30x62');
    expect(s.text).toBe('bac dan');
    expect(s.sz.length).toBe(1);
    expect(szHit(null, s.sz, () => 'Phớt TC 30x62x10')).toBe(true);
    expect(szHit(null, s.sz, () => 'Bạc đạn 6000')).toBe(false);
    expect(szHit([30, 52, 7], s.sz, () => 'Phớt 30x62')).toBe(false); /* có số thì theo số */
  });
  it('sắp xếp theo số lần lượt, chưa có luôn cuối', () => {
    const l = [[30, 72, 19], null, [9, 20], [30, 62, 16], [10, 26]];
    expect([...l].sort((a, b) => szSort(a, b))).toEqual([[9, 20], [10, 26], [30, 62, 16], [30, 72, 19], null]);
    expect([...l].sort((a, b) => szSort(a, b, -1))).toEqual([[30, 72, 19], [30, 62, 16], [10, 26], [9, 20], null]);
  });
  it('thiếu / thừa so với khuôn', () => {
    expect(miss([40, 80], K)).toBe('thiếu B');
    expect(miss([40, 80, 18], K)).toBe('');
    expect(miss([1, 2, 3, 4, 5], K)).toBe('thừa số');
    expect(miss([1], null)).toBe('');
  });
  it('tách từ chữ', () => {
    expect(grab('40x80x18 nắp sắt')).toEqual({ hit: '40x80x18', v: [40, 80, 18] });
    expect(grab('Phớt TC 30x62x10')?.v).toEqual([30, 62, 10]);
    expect(grab('lon 200 g')).toBeNull();
  });
  it('TK-1: hàng chưa khai → đọc kích thước trong tên, đủ toán tử; * = x', () => {
    const h = () => 'Phớt dầu TC 10x30x6 · loại 10 x 32 x 7';
    expect(szIn(h())).toEqual([[10, 30, 6], [10, 32, 7]]);
    for (const q of ['10x30x*', '10x28-32x>5', '10*30*6', 'x32x7']) expect(szHit(null, splitQ('phot ' + q).sz, h)).toBe(true);
    expect(szHit(null, splitQ('10x30x7').sz, h)).toBe(false);
    expect(splitQ('phot 10*30*6')).toMatchObject({ text: 'phot', sz: [{ t: '10x30x6' }] });
    expect(qtyQ('10*30*6')).toBeNull(); /* 3 số nối * = kích thước */
    expect(qtyQ('3*6206')).toMatchObject({ qty: 3, q: '6206' }); /* SL vẫn như cũ */
  });
});
