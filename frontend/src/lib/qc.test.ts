import { describe, expect, it } from 'vitest';
import { qcConv, qcTxt, qcUnits } from './qc';
import type { Product } from './types';

const P = () => ({ id: 'mk', units: [{ n: 'cái', f: 1 }, { n: 'hộp', f: 20 }], saleUnit: 'cái', buyUnit: 'cái', qc: [{ q: 20, n: 'hộp' }, { q: 20, n: 'thùng' }],
  variants: { attrs: [], stock: { 10: 0 }, price: { 10: 1 }, ov: { 10: { qc: [{ q: 10, n: 'hộp' }] } } } }) as unknown as Product;
describe('qc', () => {
  it('chữ quy cách + tổng · loại riêng', () => {
    expect(qcTxt(P())).toBe('20 cái/hộp · 20 hộp/thùng (400 cái/thùng)');
    expect(qcTxt(P(), '10')).toBe('10 cái/hộp');
  });
  it('quy đổi SL', () => {
    expect(qcConv(P(), null, 'thùng', 2)).toBe('= 40 hộp = 800 cái');
    expect(qcConv(P(), null, 'hộp', 2)).toBe('= 40 cái');
    expect(qcConv(P(), null, 'cái', 2)).toBe('');
  });
  it('tạo đơn vị mua: thêm bậc thiếu, không ghi đè', () => {
    const p = P(); expect(qcUnits(p)).toEqual(['thùng']);
    expect([p.units.find((u) => u.n === 'thùng')?.f, p.units.find((u) => u.n === 'hộp')?.f, p.buyUnit]).toEqual([400, 20, 'thùng']);
  });
});
