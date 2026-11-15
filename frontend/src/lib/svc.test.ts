/* HH-5b dịch vụ: không tồn (không hết hàng), vốn công theo người làm, công trong combo bán kèm, lãi HĐ trừ trả xe (thu 30k / trả xe 50k) */
import { afterAll, describe, expect, it } from 'vitest';
import { products } from '../data/mock';
import { billCost, canMake, costOf, lineCost, stockOf, svcCost, svcParts } from './pricing';
import type { Bill, Line, Product } from './types';

const keo = products.find((p) => p.id === 'keo')!;
const cl = { ...keo, id: 'cl', code: 'DV-CL', name: 'Công ráp / sửa', base: 70000, stock: 0, costFix: 50000, units: [{ n: 'lần', f: 1 }], saleUnit: 'lần', svc: true } as Product;
const b9 = { ...keo, id: 'b9', code: 'CB-9', name: 'Keo + công', base: 90000, stock: 0, costFix: null, units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ',
  cb: { pack: false, items: [{ pid: 'keo', vid: '', unit: 'lon', q: 1 }, { pid: 'cl', vid: '', unit: 'lần', q: 1 }] } } as Product;
products.push(cl, b9);
afterAll(() => { products.splice(products.indexOf(cl), 2); });
const ln = (pid: string, qty: number, x: Partial<Line> = {}): Line => ({ key: 1, pid, vid: null, unit: pid === 'cl' ? 'lần' : 'bộ', qty, override: null, approved: false, note: '', ...x });

describe('HH-5b dịch vụ · công thợ', () => {
  it('dịch vụ không tồn; combo chỉ tính tồn theo hàng, vốn combo không gồm công', () => {
    expect(stockOf(cl, null)).toBe(Infinity);
    expect(canMake(b9).n).toBe(stockOf(keo, null));
    expect(costOf(b9, null)).toBe(costOf(keo, null));
  });
  it('vốn công: đối tác = tiền trả (sửa / mặc định), nhân viên = 0, để sau = mặc định; công trong combo theo khoá mã hàng', () => {
    expect(svcCost(ln('cl', 2))).toBe(100000);
    expect(svcCost(ln('cl', 2, { who: { '': { w: 'x:1', n: 'Chú Bảy', pay: 60000 } } }))).toBe(120000);
    expect(svcCost(ln('cl', 2, { who: { '': { w: 'u:2', n: 'Hùng' } } }))).toBe(0);
    expect(svcParts(ln('b9', 3)).map((s) => [s.k, s.q])).toEqual([['cl', 3]]);
    expect(lineCost(ln('b9', 1, { who: { cl: { w: 'u:2', n: 'Hùng' } } }), 'Lẻ')).toBe(costOf(keo, null));
    expect(lineCost(ln('cl', 1), 'Lẻ')).toBe(50000);
  });
  it('lãi HĐ: thu khách 30.000, trả xe ngoài 50.000 → trừ 20.000; không gõ trả xe = bằng thu khách', () => {
    const d = { on: true, name: '', phone: '', addr: '', note: '', driver: 'x:3', fee: 30000, feeBy: 'Khách', cod: false, xfee: 50000 } as Bill['delivery'];
    const b = { lines: [ln('cl', 1, { who: { '': { w: 'x:1', n: 'Chú Bảy' } } })], cust: { group: 'Lẻ' }, group: null, discount: { type: 'vnd', val: 0 }, delivery: d, usePoints: false } as unknown as Bill;
    const k = billCost(b);
    expect([k.feeIn, k.feeOut, k.prof]).toEqual([30000, 50000, 70000 + 30000 - 50000 - 50000]);
    expect(billCost({ ...b, delivery: { ...d, xfee: null } }).feeOut).toBe(30000);
    expect(billCost({ ...b, delivery: { ...d, driver: 'u:2' } }).feeOut).toBe(0);
  });
});
