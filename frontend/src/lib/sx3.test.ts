/* SX-2 (wireframe sx-2.html): ô món "sẵn N · trộn thêm được M" · Cần trộn: gợi ý theo mẻ / tới tối thiểu × 2, tối đa + thành phần thiếu, sắp xếp */
import { afterAll, describe, expect, it } from 'vitest';
import { products } from '../data/mock';
import { mixKids, mixList, mixPlan, needMix } from './combo';
import { canMake } from './pricing';
import type { Product } from './types';

const keo = products.find((p) => p.id === 'keo')!;
const h: Product = { ...keo, id: 'h3', code: 'h3', name: 'Hỗn hợp thử', stock: 2.5, min: 3, units: [{ n: 'kg', f: 1 }], saleUnit: 'kg',
  cb: { pack: true, job: 'tron', mb: 5, items: [{ pid: 'keo', vid: '', unit: keo.units[0].n, q: 0.5 }] } };
const h2: Product = { ...h, id: 'h4', name: 'Hỗn hợp hết', stock: 0, min: 1, cb: { ...h.cb!, mb: undefined } };
const a: Product = { ...keo, id: 'a3', code: 'a3', name: 'Món thử', stock: 0, units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ',
  cb: { pack: false, items: [{ pid: 'h3', vid: '', unit: 'kg', q: 1 }] } };
products.push(h, h2, a);
afterAll(() => { products.splice(products.indexOf(h), 3); });

describe('SX-2', () => {
  it('ô món: sẵn theo hỗn hợp đã có, trộn thêm được theo thành phần', () => {
    const m = canMake(a), mix = Math.floor(keo.stock / 0.5);
    expect(m.rdy).toBe(2);
    expect(m.n).toBe(Math.floor(2.5 + mix));
    expect(mixKids(a).map((x) => x.id)).toEqual(['h3']);
    expect(canMake({ ...a, cb: { ...a.cb!, n: 9, nr: 3 } })).toMatchObject({ n: 9, rdy: 3 });
  });
  it('Cần trộn: gợi ý theo mẻ · mẻ trống tới tối thiểu × 2 · thiếu thành phần', () => {
    expect(needMix(h) && needMix(h2)).toBe(true);
    expect(mixPlan(h)).toMatchObject({ want: 5, q: 5, short: false });
    expect(mixPlan(h2).want).toBe(2);
    const k0 = keo.stock; keo.stock = 1;
    try { expect(mixPlan(h)).toMatchObject({ max: 2, q: 2, short: true, lack: keo.name }); } finally { keo.stock = k0; }
    expect(mixList().slice(0, 2).map((x) => x.id)).toEqual(['h4', 'h3']); /* hết hẳn trước */
    expect(needMix({ ...h, stock: 3 })).toBe(false);
  });
});
