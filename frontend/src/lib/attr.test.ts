import { afterAll, describe, expect, it } from 'vitest';
import { attrDefs } from '../data/mock';
import { forms, lab, specToks } from './attr';
import type { Product } from './types';
import { specHit, vn, vSearch } from './variant';

/* Hồ sơ v4 · T-1: hậu tố + cách một khoảng + tên gọi khác của ký hiệu */
const T = [{ key: 't-tai', label: 'Tải', suf: 'Tấn', sp: true, syn: ['t'], values: ['2', '5', '10'] }, { key: 't-phi', label: 'Đường kính', pre: 'Ø', syn: ['phi', 'D'], values: ['21', '27'] },
  { key: 't-day', label: 'Dày', suf: 'mm', values: ['1.6'] }, { key: 't-co', label: 'Cỡ', pre: 'số ', values: ['43'], alias: { 43: '12' } }];
attrDefs.push(...T);
afterAll(() => { attrDefs.splice(attrDefs.length - T.length, T.length); });
const P = (key: string, pre?: string) => ({ id: 'x', name: 'X', variants: { attrs: [{ key, label: key, pre, values: [] }], price: {}, stock: {} } }) as unknown as Product;

describe('lab / forms', () => {
  it('tiền tố, hậu tố dính liền, hậu tố cách một khoảng', () => {
    expect(lab({ key: 't-phi', pre: 'Ø' }, '21')).toBe('Ø21');
    expect(lab({ key: 't-day' }, '1.6')).toBe('1.6mm');
    expect(lab({ key: 't-tai' }, '5')).toBe('5 Tấn');
    expect(lab({ key: 'khong-co' }, '5')).toBe('5');
  });
  it('mọi cách gõ: phi21 d21 ø21 · 5tan 5t', () => {
    expect(forms({ key: 't-phi', pre: 'Ø' }, '21')).toEqual(expect.arrayContaining(['21', 'ø21', 'phi21', 'd21']));
    expect(forms({ key: 't-tai' }, '5')).toEqual(expect.arrayContaining(['5', '5tan', '5t']));
  });
  it('tên gọi khác của giá trị: số 43 = 12 → gõ "12" / "số 12" đều ra', () => {
    expect(forms({ key: 't-co', pre: 'số ' }, '43')).toEqual(expect.arrayContaining(['43', '12', 'so 12']));
    expect(vSearch(P('t-co', 'số '), '43')).toContain('12');
  });
});
describe('specToks: ghép ký hiệu tách rời với số', () => {
  it('phi 21 → phi21 · 5 tấn → 5tan · giữ từ thường', () => {
    expect(specToks('ong phi 21 1,6')).toEqual(['ong', 'phi21', '1.6']);
    expect(specToks('con doi 5 tấn')).toEqual(['con', 'doi', '5tan']);
    expect(specToks('5t')).toEqual(['5t']);
  });
});
describe('specHit / vn / vSearch', () => {
  const phi = P('t-phi', 'Ø'), tai = P('t-tai');
  it('khớp đúng giá trị, không khớp số khác', () => {
    expect(specHit(phi, '21', 'phi21')).toBe(true);
    expect(specHit(phi, '21', 'd21')).toBe(true);
    expect(specHit(phi, '27', 'phi21')).toBe(false);
    expect(specHit(tai, '5', '5tan')).toBe(true);
    expect(specHit(tai, '5', '5t')).toBe(true);
    expect(specHit(tai, '10', '5t')).toBe(false);
  });
  it('tên loại có hậu tố, chuỗi tìm có mọi cách gõ', () => {
    expect(vn(tai, '5')).toBe('5 Tấn');
    expect(vSearch(phi, '21')).toContain('phi21');
  });
});
