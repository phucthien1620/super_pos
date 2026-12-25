/* CN-1: tịnh tự tính / gõ tay · cả bì đơn vị phụ (bì = cả bì − hệ số × tịnh) · cỡ ra lẻ (vỏ là bì) · tổng chở tách dòng thiếu · chữ g / kg · công tắc */
import { afterEach, describe, expect, it } from 'vitest';
import { products } from '../data/mock';
import { GO } from './go';
import { kgBi, kgCover, kgFrom, kgGuess, kgLine, kgMiss, kgOf, kgOn, kgParse, kgSum, kgSumTxt, kgTxt } from './kg';
import type { Product } from './types';

const P = (o: Partial<Product>): Product => ({ id: 'x', code: '', name: 'x', alias: '', spec: '', cat: 'son', barcode: '', brand: '', base: 0, floor: 0, stock: 0, units: [{ n: 'cái', f: 1 }],
  saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', ...o } as Product);
const add: Product[] = [];
const put = (...ps: Product[]) => { products.push(...ps); add.push(...ps); };
afterEach(() => { for (const p of add.splice(0)) products.splice(products.indexOf(p), 1); });

describe('CN-1 cân nặng', () => {
  it('tự tính: kg = 1 · đơn vị Cân 1/N · dịch vụ không cân · còn lại gõ tay (loại riêng)', () => {
    expect(kgOf(P({ units: [{ n: 'kg', f: 1 }, { n: 'can', f: 30 }] }))).toBe(1);
    const day = P({ units: [{ n: 'm', f: 1 }, { n: 'kg', f: 4, w: true }] });
    expect(kgFrom(day)).toBe('can'); expect(kgOf(day)).toBe(0.25);
    expect(kgOf(P({ svc: true }))).toBe(0);
    expect(kgOf(P({}))).toBeNull();
    const v = P({ units: [{ n: 'cái', f: 1, kg: 0.5 }], variants: { attrs: [], price: {}, stock: { a: 0, b: 0 }, ov: { a: { kg: 0.2 } } } });
    expect(kgOf(v, 'a')).toBe(0.2); expect(kgOf(v, 'b')).toBe(0.5); expect(kgMiss(v)).toBe(false);
    expect(kgMiss(P({ units: [{ n: 'cái', f: 1 }] }))).toBe(true);
  });
  it('can 30 kg cân cả bì 30,8: tính bán 30 kg, chở 30,8 · trống cả bì = hệ số × tịnh', () => {
    const pu = P({ id: 'pu', units: [{ n: 'kg', f: 1 }, { n: 'can', f: 30, kgb: 30.8 }] });
    put(pu);
    expect(kgBi(1, 30, 30.8)).toBe(0.8);
    expect(kgLine(pu, null, 'can', 2)).toEqual({ ship: 61.6, bi: 1.6 });
    expect(kgLine(pu, null, 'kg', 3)).toEqual({ ship: 3, bi: 0 });
    const xang = P({ units: [{ n: 'lít', f: 1, kg: 0.74 }, { n: 'can', f: 30, kgb: 24.8 }] });
    expect(kgLine(xang, null, 'can', 1)).toEqual({ ship: 24.8, bi: 2.6 });
    expect(kgLine(P({ units: [{ n: 'bao', f: 1, kg: 25 }, { n: 'chục', f: 10 }] }), null, 'chục', 1)).toEqual({ ship: 250, bi: 0 });
  });
  it('cỡ ra lẻ: tịnh = phần nguồn, vỏ là bì; combo cộng thành phần', () => {
    const s = P({ id: 'ksrc', units: [{ n: 'kg', f: 1 }] }), vo = P({ id: 'kvo', units: [{ n: 'cái', f: 1, kg: 0.05 }], nopos: true });
    const z = P({ id: 'kz', units: [{ n: 'chai', f: 1 }], cb: { pack: true, rl: 0, rls: 'ksrc', items: [{ pid: 'ksrc', vid: '', unit: 'kg', q: 0.6 }, { pid: 'kvo', vid: '', unit: 'cái', q: 1 }] } });
    const cb = P({ id: 'kcb', units: [{ n: 'bộ', f: 1 }], cb: { pack: false, items: [{ pid: 'ksrc', vid: '', unit: 'kg', q: 2 }, { pid: 'kvo', vid: '', unit: 'cái', q: 4 }] } });
    put(s, vo, z, cb);
    expect(kgOf(z)).toBe(0.6); expect(kgLine(z, null, 'chai', 10)).toEqual({ ship: 6.5, bi: 0.5 });
    expect(kgOf(cb)).toBe(2.2);
    expect(kgCover([s, vo, z, cb, P({})])).toEqual({ need: 2, have: 1, pct: 50 });
  });
  it('tổng chở tách hàng thiếu / gõ tay; chữ g / kg; đọc chữ', () => {
    put(P({ id: 'pu2', units: [{ n: 'kg', f: 1 }, { n: 'can', f: 30, kgb: 30.8 }] }), P({ id: 'no' }));
    const s = kgSum([{ pid: 'pu2', unit: 'can', qty: 2 }, { pid: 'no', unit: 'cái', qty: 1 }, { pid: GO, unit: 'cái', qty: 1 }]);
    expect(s).toEqual({ kg: 61.6, bi: 1.6, miss: 1, tay: 1, n: 3 });
    expect(kgSumTxt(s)).toBe('Tổng chở ~ 61,6 kg (gồm bì 1,6 kg · 2 dòng chưa có: 1 hàng / 1 gõ tay)');
    expect(kgParse('0.500')).toBe(0.5); expect(kgParse('0,25')).toBe(0.25); expect(kgParse('1.250')).toBe(1250); /* lỗi 2026-12-05 */
    expect(kgTxt(0.74)).toBe('740 g'); expect(kgTxt(1250.5)).toBe('1.250,5 kg'); expect(kgTxt(0)).toBe('0 kg');
    expect(kgParse('740g')).toBe(0.74); expect(kgParse('1,2 kg')).toBe(1.2); expect(kgParse('2 lạng')).toBe(0.2); expect(kgParse('1.250')).toBe(1250);
    expect(kgParse('')).toBeNull(); expect(kgParse('abc')).toBeNaN();
    expect(kgOn(undefined, 'pos')).toBe(false); expect(kgOn({ on: true }, 'pg')).toBe(true); expect(kgOn({ on: true, pg: false }, 'pg')).toBe(false);
  });
  it('tách gợi ý: thông số "Trọng lượng", tên "bao 40kg", lít "d=1.3"; hàng đã có / tự tính thì bỏ', () => {
    expect(kgGuess(P({ name: 'Máy bơm 125W', spec: 'Trọng lượng: 5,2 kg' }))).toMatchObject({ v: 5.2, from: 'spec' });
    expect(kgGuess(P({ name: 'Bột trét bao 40kg', units: [{ n: 'bao', f: 1 }] }))).toMatchObject({ v: 40, from: 'name' });
    expect(kgGuess(P({ name: 'Mỡ hủ 500g' }))).toMatchObject({ v: 0.5 });
    expect(kgGuess(P({ name: 'Sơn chống thấm 18L', alias: 'd=1.3', units: [{ n: 'lít', f: 1 }] }))).toMatchObject({ v: 1.3, from: 'alias' });
    expect(kgGuess(P({ name: 'Bột 25kg', units: [{ n: 'kg', f: 1 }] }))).toBeNull();
    expect(kgGuess(P({ name: 'Bao 40kg', units: [{ n: 'bao', f: 1, kg: 40 }] }))).toBeNull();
  });
});
