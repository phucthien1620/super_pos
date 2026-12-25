import { describe, expect, it } from 'vitest';
import { dropUnit, renUnit } from './PriceBlock';
import type { Product } from '../lib/types';

/* người dùng 2026-11-28: hàng nhiều loại bỏ đơn vị thứ 2 → máy chặn lưu (loại còn "mua mặc định = thùng") */
const mk = () => ({ units: [{ n: 'cái', f: 1 }, { n: 'thùng', f: 10 }], saleUnit: 'thùng', buyUnit: 'thùng', tiers: { Lẻ: { thùng: [{ min: 2, v: 1, t: '%' }] } },
  variants: { attrs: [], stock: { A: 0 }, price: { A: 1 }, ov: { A: { u: { thùng: 12 }, ugp: { thùng: { Lẻ: 100 } }, su: 'thùng', bu: 'thùng', tiers: { Lẻ: { thùng: [] } } } } } }) as unknown as Product;
describe('đơn vị chung', () => {
  it('bỏ: dọn hệ số, giá ĐV, bậc thang, bán / mua mặc định của loại', () => {
    const E = mk(); dropUnit(E, 1);
    const o = E.variants!.ov!.A;
    expect([E.units.length, E.saleUnit, E.buyUnit, o.u?.thùng, o.ugp?.thùng, o.su, o.bu, o.tiers?.Lẻ.thùng, E.tiers?.Lẻ.thùng]).toEqual([1, 'cái', 'cái', undefined, undefined, undefined, undefined, undefined, undefined]);
  });
  it('đổi tên: mọi chỗ theo tên mới', () => {
    const E = mk(); renUnit(E, 1, 'két');
    const o = E.variants!.ov!.A;
    expect([E.units[1].n, E.saleUnit, o.u?.két, o.ugp?.két?.Lẻ, o.su, o.bu, !!o.tiers?.Lẻ.két, !!E.tiers?.Lẻ.két]).toEqual(['két', 'két', 12, 100, 'két', 'két', true, true]);
  });
});
