/* Hồ sơ v3 · GĐ4: dựng hồ sơ hàng mới khi rã / tách (giữ nguyên giá POS đang tính) và khi chuyển hàng thường thành nhiều loại. Hàng là ví dụ. */
import { describe, expect, it } from 'vitest';
import { products } from '../data/mock';
import { calc } from './pricing';
import { toMulti, toPlain } from './split';
import type { Product } from './types';

const P = (o: Partial<Product>): Product => ({
  id: '', code: '', name: '', alias: '', spec: '', cat: 'khac', barcode: '', brand: '', base: 0, floor: 0, stock: 0, units: [], saleUnit: '', buyUnit: '', warranty: 'Không',
  costR: 0.7, lastR: 0.7, quoteR: 0.7, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', ...o,
});
const ong = P({ id: 'sp-ong', code: 'ONG', name: 'Ống thử', alias: 'ống nhựa', spec: 'PN10', units: [{ n: 'cây', f: 1 }, { n: 'bó', f: 10, disc: 10 }], saleUnit: 'cây', buyUnit: 'bó',
  gp: { 'Thợ': { pct: 5 }, 'Đại lý': { pct: 10 } }, tiers: { 'Thợ': { 'bó': [{ min: 3, v: 300000, t: 'đ' }] } }, min: 20,
  variants: { attrs: [{ label: 'Ø', pre: 'Ø', values: ['21', '90'] }, { label: 'Dày', values: ['1.6'] }], price: { '21-1.6': 38000, '90-1.6': 264500 }, stock: { '21-1.6': 120, '90-1.6': 6 },
    cost: { '21-1.6': 26600 }, min: { '90-1.6': 0 }, ov: { '90-1.6': { gp: { 'Đại lý': 0 }, u: { 'bó': 5 }, spec: 'PN12.5', shelf: 'B1' } } } });
products.push(ong);
const L = (pid: string, vid: string | null, unit: string, qty: number) => ({ pid, vid, unit, qty, override: null });

describe('toPlain · một loại thành hàng thường', () => {
  it('tên = tên hàng + giá trị loại; mã = mã loại; tồn, vốn, tối thiểu, mô tả riêng / chung', () => {
    const a = toPlain(ong, '21-1.6'), b = toPlain(ong, '90-1.6');
    expect([a.name, a.code, a.stock, a.costFix, a.min, a.alias, a.spec]).toEqual(['Ống thử Ø21/1.6', 'ONG-21-16', 120, 26600, 20, 'ống nhựa', 'PN10']);
    expect([b.spec, b.shelf, b.min, b.costFix]).toEqual(['PN12.5', 'B1', 0, null]);
    expect(a.variants).toBeUndefined();
  });
  it('giữ nguyên giá POS đang tính: nhóm, đơn vị phụ (hệ số riêng), bậc thang; nhóm "không áp" thì bỏ', () => {
    const a = { ...toPlain(ong, '21-1.6'), id: 'sp-a' }, b = { ...toPlain(ong, '90-1.6'), id: 'sp-b' };
    products.push(a, b);
    for (const [g, u, q] of [['Lẻ', 'cây', 1], ['Thợ', 'cây', 1], ['Đại lý', 'cây', 1], ['Lẻ', 'bó', 1], ['Thợ', 'bó', 3]] as const)
      expect(calc(L('sp-a', null, u, q), g).total).toBe(calc(L('sp-ong', '21-1.6', u, q), g).total);
    expect(calc(L('sp-b', null, 'bó', 1), 'Lẻ').total).toBe(calc(L('sp-ong', '90-1.6', 'bó', 1), 'Lẻ').total); /* bó 5 cây riêng của Ø90 */
    expect(b.units.find((u) => u.n === 'bó')!.f).toBe(5);
    expect(Object.keys(b.gp ?? {})).toEqual(['Thợ']); /* Ø90 không áp Đại lý */
  });
});

describe('toMulti · hàng thường thành nhiều loại', () => {
  it('tồn, vốn, giá vào loại đầu tiên; giá nhóm / đơn vị phụ đổi sang % (POS tính như cũ)', () => {
    const k = P({ id: 'sp-keo', code: 'KEO', name: 'Keo thử', base: 24000, stock: 34, costFix: 17300, units: [{ n: 'lon', f: 1 }, { n: 'thùng', f: 24, fixed: 529900 }], saleUnit: 'lon', buyUnit: 'lon',
      gp: { 'Thợ': { p: 22800 } } });
    products.push(k);
    const m = { ...toMulti(k, { key: 'dt', label: 'Dung tích' }, '200g'), id: 'sp-keo2' };
    products.push(m);
    expect(m.variants).toMatchObject({ price: { '200g': 24000 }, stock: { '200g': 34 }, cost: { '200g': 17300 } });
    expect(m.stock).toBe(0);
    for (const [g, u] of [['Lẻ', 'lon'], ['Thợ', 'lon'], ['Lẻ', 'thùng']] as const)
      expect(calc(L('sp-keo2', '200g', u, 1), g).total).toBe(calc(L('sp-keo', null, u, 1), g).total);
  });
});
