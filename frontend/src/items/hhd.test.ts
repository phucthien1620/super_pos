/* HHD-1 C2 / C3: vốn quy ra từng đơn vị · lãi (lỗ / dưới sàn ghi chữ) · đơn vị đầu tiên có giá (đơn vị chính không bắt buộc) */
import { describe, expect, it } from 'vitest';
import { laiOf, pricedJ, vonU } from './PriceBlock';
import type { Product } from '../lib/types';

const P = (o: Partial<Product>) => ({ id: 'x', name: 'Bia', code: 'B', cat: 'khac', base: 12000, floor: 0, units: [{ n: 'lon', f: 1 }, { n: 'lốc', f: 6, fixed: 66000 }, { n: 'thùng', f: 24, fixed: 226000 }], saleUnit: 'lon', buyUnit: 'thùng', costMode: 'cd', costFix: 9500, gp: {}, stock: 0, ...o }) as unknown as Product;
describe('HHD-1', () => {
  it('vốn / đv = vốn đơn vị chính × hệ số', () => {
    const E = P({});
    expect([1, 6, 24].map((f) => vonU(E, null, f))).toEqual([9500, 57000, 228000]);
  });
  it('lãi theo giá Lẻ của dòng; lỗ, dưới sàn ghi bằng chữ', () => {
    const E = P({ floor: 11000 });
    expect(laiOf(E, null, 0, 1)).toEqual({ t: '21%', bad: false });
    expect(laiOf(E, null, 1, 6)).toEqual({ t: '14%', bad: false });
    expect(laiOf(E, null, 2, 24)).toEqual({ t: 'lỗ -1%', bad: true });
    expect(laiOf(P({ floor: 11500, base: 11000 }), null, 0, 1)?.t).toBe('14% · dưới sàn');
    expect(laiOf(P({ costFix: null, costMode: 'cd' }), null, 0, 1)).toBeNull();
  });
  it('đơn vị đầu tiên có giá: đơn vị chính trống giá thì lấy đơn vị phụ có giá; không đơn vị nào → -1', () => {
    expect(pricedJ(P({}))).toBe(0);
    expect(pricedJ(P({ base: 0 }))).toBe(1);
    expect(pricedJ(P({ base: 0, units: [{ n: 'lon', f: 1 }, { n: 'thùng', f: 24 }] }))).toBe(-1);
  });
});
