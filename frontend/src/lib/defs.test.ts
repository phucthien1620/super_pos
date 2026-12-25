/* lỗi 2026-11-21: thuộc tính / giá trị chỉ có ở hàng (POS thêm thành loại, gộp hàng) → tab Thuộc tính dùng chung hiện ngay khi mở (defsMerge) */
import { afterAll, describe, expect, it } from 'vitest';
import { attrDefs, products } from '../data/mock';
import { defsMerge } from './sync';
import type { Product } from './types';

const keo = products.find((p) => p.id === 'keo')!, d0 = attrDefs.find((a) => !a.kind)!;
const p: Product = { ...keo, id: 'dm1', code: 'dm1', variants: { attrs: [{ key: 'mx', label: 'Màu X', values: ['Cam'] }, { key: d0.key, label: d0.label, values: ['ZZ9'] }], price: { 'Cam-ZZ9': 1 }, stock: { 'Cam-ZZ9': 0 } } };
products.push(p);
afterAll(() => { products.splice(products.indexOf(p), 1); attrDefs.splice(attrDefs.findIndex((a) => a.key === 'mx'), 1); d0.values = d0.values.filter((v) => v !== 'ZZ9'); });

describe('defsMerge', () => {
  it('thêm thuộc tính chưa có + giá trị mới của thuộc tính có sẵn', () => {
    defsMerge();
    expect(attrDefs.find((a) => a.key === 'mx')).toMatchObject({ label: 'Màu X', values: ['Cam'] });
    expect(d0.values).toContain('ZZ9');
    const n = attrDefs.length; defsMerge(); expect(attrDefs.length).toBe(n); /* gọi lại không nhân đôi */
  });
});
