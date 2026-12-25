/* HH-5a combo: tồn ghép được + thành phần ít nhất, vốn bán kèm, thuộc combo, POS hỏi Đóng thêm / Rã bộ, gợi ý hoàn trả lẻ */
import { afterAll, describe, expect, it } from 'vitest';
import { products } from '../data/mock';
import { cbAsk, inCombos, kidRefund, leOf, mkFix, rbFix, usedOf } from './combo';
import { canMake, costOf, stockOf } from './pricing';
import { noCost } from './items';
import type { Line, Product } from './types';

const keo = products.find((p) => p.id === 'keo')!, co = products.find((p) => p.id === 'co')!;
const mk = (id: string, pack: boolean, stock: number, items: NonNullable<Product['cb']>['items']): Product =>
  ({ ...keo, id, code: id, name: id === 'b1' ? 'Bộ keo co' : 'Bộ đóng sẵn', base: 50000, stock, costFix: pack ? 40000 : null, units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ', cb: { pack, items } });
const b1 = mk('b1', false, 0, [{ pid: 'keo', vid: '', unit: 'lon', q: 1 }, { pid: 'co', vid: '', unit: 'cái', q: 10 }]);
const b2 = mk('b2', true, 2, [{ pid: 'keo', vid: '', unit: 'lon', q: 2 }, { pid: 'co', vid: '', unit: 'cái', q: 5 }]);
products.push(b1, b2);
afterAll(() => { products.splice(products.indexOf(b1), 2); });
let k = 0;
const ln = (pid: string, qty: number, x: Partial<Line> = {}) => ({ key: ++k, pid, vid: null, unit: pid === 'keo' ? 'lon' : pid === 'co' ? 'cái' : 'bộ', qty, ...x });

describe('HH-5a combo', () => {
  it('combo không vốn riêng lấy vốn thành phần → không báo "chưa có vốn" (góp ý 2026-12-08)', () => {
    const z = { ...b1, costR: 0, costFix: null }, zp = { ...b2, costR: 0, costFix: null };
    expect(noCost(z)).toBe(false); expect(noCost(zp)).toBe(false);
    const k0 = { ...keo, costR: 0, costFix: null }, i = products.indexOf(keo);
    products[i] = k0;
    try { expect(noCost(z)).toBe(true); } finally { products[i] = keo; }
  });
  it('bộ bán kèm: tồn = số bộ ghép được, thành phần ít nhất; vốn = tổng vốn thành phần', () => {
    expect(stockOf(b1, null)).toBe(Math.min(keo.stock, Math.floor(co.stock / 10)));
    expect(canMake(b1).lim).toBe(keo.stock < co.stock / 10 ? keo.name : co.name);
    expect(costOf(b1, null)).toBe(costOf(keo, null) + 10 * costOf(co, null));
    expect(stockOf(b2, null)).toBe(2); expect(costOf(b2, null)).toBe(40000);
    expect(leOf(b1)).toBe(24000 + 30000);
    expect(inCombos('keo').map((p) => p.id)).toEqual(['b1', 'b2']);
  });
  it('giỏ dùng thành phần: bán kèm + đóng thêm, rã trả lại phần còn lại', () => {
    const u = usedOf([ln('b1', 2), ln('b2', 3, { mk: 1 }), ln('co', 1, { rb: { id: 'b2', n: 1 } })]);
    expect(u['keo|']).toBe(2 + 2 - 2); expect(u['co|']).toBe(20 + 5 + 1);
  });
  it('POS hỏi Đóng thêm khi hết bộ mà đủ hàng lẻ; Không → không hỏi lại cùng SL', () => {
    const l = ln('b2', 3);
    expect(cbAsk([l])).toEqual({ key: l.key, kind: 'mk', id: 'b2', n: 1 });
    expect(cbAsk([{ ...l, mk: 1 }])).toBeNull();
    expect(cbAsk([{ ...l, cbNo: 'mk:3' }])).toBeNull();
    expect(mkFix([{ ...l, qty: 2, mk: 1 }], { ...l, qty: 2, mk: 1 })).toBe(0);
  });
  it('POS hỏi Rã bộ khi hàng lẻ thiếu mà còn bộ', () => {
    const l = ln('keo', keo.stock + 3);
    expect(cbAsk([l])).toEqual({ key: l.key, kind: 'rb', id: 'b2', n: 2 }); /* thiếu 3 lon, mỗi bộ 2 lon → rã 2 */
    expect(cbAsk([{ ...l, rb: { id: 'b2', n: 2 } }])).toBeNull();
    expect(cbAsk([ln('b2', 2), l])).toBeNull(); /* bộ đã bán hết trong giỏ */
    /* LT-1C1: bớt SL hàng lẻ → số bộ rã giảm theo */
    const r = { ...l, rb: { id: 'b2', n: 2 } };
    expect(rbFix([r], r)).toBe(2);
    expect(rbFix([{ ...r, qty: keo.stock + 1 }], { ...r, qty: keo.stock + 1 })).toBe(1);
    expect(rbFix([{ ...r, qty: keo.stock }], { ...r, qty: keo.stock })).toBe(0);
  });
  it('trả lẻ: gợi ý hoàn theo tỉ lệ giá lẻ', () => {
    expect(kidRefund(100000, 2, [{ le: 24000, q: 1 }, { le: 30000, q: 10 }], 0, 1)).toBe(Math.round(100000 * 24000 / 54000 / 2));
  });
});
