/* SX-1 (wireframe sx-1.html W3 / W5): bán kèm chứa hàng trộn sẵn hết → hỏi "Trộn thêm" đúng phần thiếu (số lẻ); không hồi về → không hỏi rã;
   nhân viên + Ẩn (máy chủ bỏ thành phần) → số bộ làm được theo cb.n; SL thành phần đã sửa */
import { afterAll, describe, expect, it } from 'vitest';
import { products } from '../data/mock';
import { cbAsk, jobOf, kidCuts, kidKey, kqOf, showOf, usedOf } from './combo';
import { planList } from './cut';
import { canMake } from './pricing';
import type { Line, Product } from './types';

const keo = products.find((p) => p.id === 'keo')!;
const hbc: Product = { ...keo, id: 'hbc', code: 'hbc', name: 'Hỗn hợp BC', stock: 1, units: [{ n: 'kg', f: 1 }], saleUnit: 'kg',
  cb: { pack: true, job: 'tron', back: false, items: [{ pid: 'keo', vid: '', unit: 'lon', q: 0.5 }] } };
const ma: Product = { ...keo, id: 'ma', code: 'ma', name: 'Món A', stock: 0, units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ',
  cb: { pack: false, show: 'an', items: [{ pid: 'hbc', vid: '', unit: 'kg', q: 1 }, { pid: 'keo', vid: '', unit: 'lon', q: 0.2 }] } };
products.push(hbc, ma);
afterAll(() => { products.splice(products.indexOf(hbc), 2); });
const ln = (pid: string, qty: number, x: Partial<Line> = {}): Line => ({ key: Math.random(), pid, vid: null, unit: pid === 'keo' ? 'lon' : pid === 'hbc' ? 'kg' : 'bộ', qty, ...x } as Line);

describe('SX-1', () => {
  it('hàng trộn sẵn hết → hỏi trộn thêm phần thiếu; đã đồng ý thì thôi hỏi', () => {
    const l = ln('ma', 2.5);
    expect(cbAsk([l])).toMatchObject({ kind: 'mkk', id: 'hbc', n: 1.5 });
    expect(cbAsk([{ ...l, mkk: { id: 'hbc', n: 1.5 } }])).toBeNull();
    expect(cbAsk([{ ...l, cbNo: 'mkk:2.5' }])).toBeNull();
    expect(usedOf([{ ...l, mkk: { id: 'hbc', n: 1.5 } }])['keo|']).toBeCloseTo(0.75 + 0.5);
  });
  it('không hồi về → không hỏi rã; tên việc', () => {
    expect(jobOf(hbc)[1]).toBe('Trộn');
    expect(cbAsk([ln('keo', keo.stock + 1)])?.kind).not.toBe('rb');
  });
  it('Ẩn với nhân viên: số bộ theo cb.n; SL thành phần sửa', () => {
    expect(showOf(ma)).toBe('an'); expect(showOf(keo)).toBe('hien');
    expect(canMake({ ...ma, cb: { ...ma.cb!, items: [], n: 4 } }).n).toBe(4);
    expect(kqOf({ kq: [1.2, null] }, ma, 0)).toBe(1.2); expect(kqOf({ kq: [1.2, null] }, ma, 1)).toBe(0.2);
  });
  it('W4 món lắp: đoạn M là dòng ảo cho kế hoạch cắt, độ dài theo SL đã sửa; Ẩn với nhân viên dùng j', () => {
    const day: Product = { ...keo, id: 'dayx', code: 'dayx', name: 'Dây M', stock: 101.8, units: [{ n: 'm', f: 1 }], saleUnit: 'm', cut: { roll: 100, keep: 1 } as Product['cut'] };
    const mh: Product = { ...keo, id: 'mhx', code: 'mhx', name: 'Món H', units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ',
      cb: { pack: false, items: [{ pid: 'keo', vid: '', unit: 'lon', q: 1 }, { pid: 'dayx', vid: '', unit: 'm', q: 1.5 }] } };
    products.push(day, mh);
    const l = ln('mhx', 2, { kq: [null, 0.9] });
    const ks = kidCuts([l], 'dayx');
    expect(ks).toEqual([{ key: kidKey(l.key, 1), qty: 1.8, cut: undefined }]);
    expect(planList(ks, [{ id: '#R-1', len: 1.8 }, { id: '#R-2', len: 5 }], 1).get(kidKey(l.key, 1))).toMatchObject({ mode: 'rem', src: { id: '#R-1' } }); /* vừa hết đoạn trước */
    const hid = { ...mh, cb: { ...mh.cb!, nk: 2, items: [{ ...mh.cb!.items[1], j: 1 }] } };
    products.splice(products.indexOf(mh), 1, hid);
    expect(kidCuts([l], 'dayx')[0]).toMatchObject({ key: kidKey(l.key, 1), qty: 1.8 });
    products.splice(products.indexOf(day), 2);
  });
});

/* góp ý 2026-11-21: hàng trung gian chưa có vốn / không giá → combo (B+C) + D tính vốn, giá lẻ theo thành phần (trước chỉ của D) */
import { costOf } from './pricing';
import { leOf } from './combo';
describe('SX-1 hàng trung gian chưa vốn / không giá', () => {
  it('vốn, giá lẻ của B+C = theo thành phần; combo A cộng đủ', () => {
    const h0 = { costFix: hbc.costFix, base: hbc.base };
    Object.assign(hbc, { costFix: undefined, base: 0 });
    try {
      expect(costOf(hbc, null)).toBeCloseTo(costOf(keo, null) * 0.5);
      expect(costOf(ma, null)).toBeCloseTo(costOf(keo, null) * 0.5 + costOf(keo, null) * 0.2);
      expect(leOf(ma)).toBeCloseTo(keo.base * 0.5 + keo.base * 0.2);
    } finally { Object.assign(hbc, h0); }
  });
});
