/* lọc "Ra lẻ" (RL-1): nguồn có cỡ ra lẻ đang dùng · dựng tập một lần mỗi phiên bản danh mục (2026-12-01: trước dò O(n²) → treo 10 giây với 20.000 mã) */
import { afterEach, describe, expect, it } from 'vitest';
import { bumpCat, products } from '../data/mock';
import { stMatch } from './items';
import type { Product } from './types';

const P = (o: Partial<Product>): Product => ({ id: 'x', code: '', name: 'x', alias: '', spec: '', cat: 'son', barcode: '', brand: '', base: 0, floor: 0, stock: 0, units: [{ n: 'lít', f: 1 }],
  saleUnit: 'lít', buyUnit: 'lít', warranty: 'Không', st: 'ban', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', ...o } as Product);
const add: Product[] = [];
afterEach(() => { for (const p of add.splice(0)) products.splice(products.indexOf(p), 1); bumpCat(); });

describe('lọc Ra lẻ', () => {
  it('nguồn có cỡ đang dùng; cỡ ngừng / lưu trữ không tính; thêm cỡ mới (đổi phiên bản) thì nguồn hiện ra', () => {
    const src = P({ id: 'rsrc' }), src2 = P({ id: 'rsrc2' }), z = P({ id: 'rz', cb: { pack: true, rl: 0, rls: 'rsrc', items: [] } }), off = P({ id: 'rz2', st: 'ngung', cb: { pack: true, rl: 0, rls: 'rsrc2', items: [] } });
    products.push(src, src2, z, off); add.push(src, src2, z, off); bumpCat();
    expect(stMatch(src, 'rl')).toBe(true); expect(stMatch(src2, 'rl')).toBe(false); expect(stMatch(z, 'rl')).toBe(false);
    const z3 = P({ id: 'rz3', cb: { pack: true, rl: 0, rls: 'rsrc2', items: [] } }); products.push(z3); add.push(z3); bumpCat();
    expect(stMatch(src2, 'rl')).toBe(true);
  });
});
