import { describe, expect, it } from 'vitest';
import { byId, products } from '../data/mock';
import { bandHits, bandKey, bandNear, khTxt } from './band';

const ks = (q: string) => bandHits(q, products).map((x) => x.p.id + ':' + x.k).sort();
describe('Đ3-2 bán theo dải', () => {
  it('chữ + số, số + chữ, chữ gợi ý phía trước', () => {
    expect(ks('b52')).toEqual(['cuaro:Răng-B-52', 'cuaro:Trơn-B-52']);
    expect(ks('52b')).toEqual(ks('b52'));
    expect(ks('B 52')).toEqual(ks('b52'));
    expect(ks('rang b52')).toEqual(['cuaro:Răng-B-52']);
    expect(ks('t b52')).toEqual(['cuaro:Trơn-B-52']);
    expect(ks('a25')).toEqual(['cuaro:Trơn-A-25']);
    expect(ks('b99')).toEqual([]);
    expect(ks('ong')).toEqual([]); /* chữ thường không phải mã dải */
  });
  it('phím chọn nhanh T / R khi trùng', () => {
    const h = bandHits('b52', products);
    expect(h.map((x) => bandKey(h, x)).sort()).toEqual(['R', 'T']);
  });
  it('số gần còn hàng cùng nhánh', () => {
    expect(bandNear(byId('cuaro'), 'Răng-B-52')).toEqual(['Răng-B-51', 'Răng-B-53']);
  });
  it('ⓘ cách tính giá', () => {
    const p = byId('cuaro');
    expect(khTxt(p, 'Trơn-B-52')).toMatch(/52 × 1\.100 = 57\.200 → làm tròn 58\.000/);
    expect(khTxt(p, 'Trơn-A-25')).toMatch(/giá sợi dải 20–30 = 25\.000/);
    expect(khTxt(byId('ong'), '21-1.6')).toBe('');
  });
});
