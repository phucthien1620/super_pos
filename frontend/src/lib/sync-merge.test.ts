/* Chống ghi đè ("đồng ý" 2026-12-06): hàng đang sửa dở vẫn nhận ô máy khác vừa đổi; ô đang sửa giữ của máy này */
import { describe, expect, it } from 'vitest';
import { customers, products } from '../data/mock';
import { custApply, custPull, eq, lostText, merge3, prodPull, srvProducts } from './sync';
import type { Customer, Product } from './types';

describe('ghép ba bản ở máy', () => {
  it('so không theo thứ tự ô', () => {
    expect(eq({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 })).toBe(true);
    expect(eq({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });
  it('ô chưa sửa nhận bản máy chủ, ô đang sửa giữ, tồn giữ', () => {
    const b = { base: 1, shelf: 'A', stock: 5, v: { x: 1, y: 1 } };
    expect(merge3(b, { ...b, shelf: 'B', stock: 4, v: { x: 2, y: 1 } }, { ...b, base: 2, stock: 9, v: { x: 1, y: 3 } })).toEqual({ base: 2, shelf: 'B', stock: 4, v: { x: 2, y: 3 } });
  });
  it('máy không sửa gì: vẫn giữ ô máy tự giữ (tồn gõ ở hàng mới)', () => {
    const b = { base: 1, stock: 12, costAt: '06/12' };
    expect(merge3(b, { ...b }, { base: 2, stock: 0, costAt: '' })).toEqual({ base: 2, stock: 12, costAt: '06/12' });
  });
  it('hàng đang sửa dở vẫn nhận giá mới', () => {
    const s0 = { ...structuredClone(products[0]), id: 'mg-x', base: 40000, shelf: 'A1' } as Product;
    srvProducts([structuredClone(s0)]);
    const p = products.find((x) => x.id === 'mg-x')!;
    p.shelf = 'K9'; /* đang sửa Kệ, chưa gửi */
    prodPull([{ ...structuredClone(s0), base: 55000 }]);
    expect([p.base, p.shelf]).toEqual([55000, 'K9']);
    products.splice(products.indexOf(p), 1);
  });
  it('thông báo ô trùng: giá hiện số, vốn không', () => {
    const s = { ...structuredClone(products[0]), base: 55000 } as Product;
    expect(lostText([['base'], ['costFix']], s)).toBe('Giá lẻ thành 55.000, Vốn');
  });
  it('khách đang sửa dở (vừa bán: cách trả mới) vẫn nhận nợ / hạn mức máy khác đổi', () => {
    const k0 = { ...structuredClone(customers[0]), id: 'mg-k', limit: 1000, debt: 0, lastPay: 'cash' } as Customer;
    custApply(structuredClone(k0));
    const k = customers.find((x) => x.id === 'mg-k')!;
    k.lastPay = 'ck';
    custPull([{ ...structuredClone(k0), limit: 5000, debt: 200 }]);
    expect([k.limit, k.debt, k.lastPay]).toEqual([5000, 200, 'ck']);
    customers.splice(customers.indexOf(k), 1);
  });
});
