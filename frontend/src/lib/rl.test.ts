/* RL-1: nguồn ra lẻ được / không · định mức gõ chữ đo · tên tự sinh · vốn cỡ · gợi ý giá giữ tỉ lệ */
import { afterEach, describe, expect, it } from 'vitest';
import { products } from '../data/mock';
import { dmTxt, rlCost, rlDm, rlName, rlOf, rlSug, rlWhy } from './rl';
import type { Product } from './types';

const P = (o: Partial<Product>): Product => ({ id: 'x', code: '', name: 'x', alias: '', spec: '', cat: 'son', barcode: '', brand: '', base: 0, floor: 0, stock: 0, units: [{ n: 'kg', f: 1 }],
  saleUnit: 'kg', buyUnit: 'kg', warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', ...o } as Product);
const add: Product[] = [];
const put = (...ps: Product[]) => { products.push(...ps); add.push(...ps); };
afterEach(() => { for (const p of add.splice(0)) products.splice(products.indexOf(p), 1); });

describe('RL-1', () => {
  it('nguồn: kg / lít được; cái, đong lẻ sơn, cắt lẻ, cỡ ra lẻ thì không', () => {
    expect(rlWhy(P({ units: [{ n: 'kg', f: 1 }, { n: 'can', f: 30 }] }))).toBe('');
    expect(rlWhy(P({ units: [{ n: 'lít', f: 1 }] }))).toBe('');
    expect(rlWhy(P({ units: [{ n: 'cái', f: 1 }] }))).toMatch(/kg \/ lít/);
    expect(rlWhy(P({ cut: { roll: 100 } as never }))).toMatch(/cắt lẻ/);
    expect(rlWhy(P({ cb: { pack: true, items: [], rl: 0, rls: 'a' } }))).toMatch(/cỡ ra lẻ/);
  });
  it('định mức gõ chữ đo; tên bỏ bao bì nguồn', () => {
    const s = P({ name: 'Bóng PU can 30kg' }), l = P({ name: 'Xăng can 30L', units: [{ n: 'lít', f: 1 }] });
    expect(rlDm(s, '600g')).toBe(0.6); expect(rlDm(s, '1,1kg')).toBe(1.1); expect(rlDm(l, '1 xị')).toBe(0.25); expect(typeof rlDm(s, 'abc')).toBe('string');
    expect(dmTxt(s, 0.6)).toBe('600 g'); expect(dmTxt(l, 0.25)).toBe('1 xị');
    expect(rlName(s, 'chai 600g')).toBe('Bóng PU chai 600g'); expect(rlName(P({ name: 'Bột màu bao 25kg' }), 'bọc 1kg', 'Đỏ')).toBe('Bột màu bọc 1kg Đỏ');
  });
  it('vốn cỡ = định mức × vốn nguồn + vỏ · gợi ý giá giữ tỉ lệ, tròn lên 1.000', () => {
    const s = P({ id: 'rsrc', name: 'PU can', base: 100000, costFix: 80000, costMode: 'cd' }), vo = P({ id: 'rvo', units: [{ n: 'cái', f: 1 }], costFix: 3000, costMode: 'cd', nopos: true });
    const z = P({ id: 'rz', name: 'PU chai 600g', units: [{ n: 'chai', f: 1 }], base: 58000, cb: { pack: true, rl: 0, rls: 'rsrc', rln: 'chai 600g', items: [{ pid: 'rsrc', vid: '', unit: 'kg', q: 0.6 }, { pid: 'rvo', vid: '', unit: 'cái', q: 1 }] } });
    put(s, vo, z);
    expect(rlOf(s).map((p) => p.id)).toEqual(['rz']);
    expect(rlCost(z)).toBe(51000);
    expect(rlSug({ ...s, base: 100000 }, { ...s, base: 110000 })).toEqual([{ p: z, old: 58000, sug: 64000 }]);
  });
});
