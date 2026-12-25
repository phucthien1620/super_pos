import { describe, expect, it } from 'vitest';
import { age, costAt, gapTxt, groupAt, priceAt, quoteNew } from './tgc';
import { QS } from './pricing';
import type { Product } from './types';

const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const P = { id: 'k', name: 'Keo', base: 24000, costFix: 20000, costMode: 'cd', units: [{ n: 'lon', f: 1 }, { n: 'thùng', f: 24 }], buyUnit: 'thùng', saleUnit: 'lon',
  tA: { '': [ago(70), ago(54)] }, cA: { '': [ago(22), 'Phiếu nhập PN000123'] } } as unknown as Product;

describe('TGC-1 mốc cập nhật', () => {
  it('ngày + số ngày, cũ từ 90 ngày', () => {
    expect(age(ago(22))).toMatchObject({ d: 22, old: false, short: '22n' });
    expect(age(ago(120))).toMatchObject({ d: 120, old: true });
    expect(age(ago(0))?.full).toMatch(/hôm nay$/);
    expect(age(undefined)).toBeNull();
  });
  it('mốc giá lẻ / giá bán / vốn; loại chưa có mốc riêng → mốc của hàng', () => {
    expect(age(priceAt(P, null))?.d).toBe(70);
    expect(age(groupAt(P, 'x'))?.d).toBe(54);
    expect(costAt(P, null)?.[1]).toBe('Phiếu nhập PN000123');
  });
  it('NCC báo mới nhất (gần nhất, kể cả hết hạn) quy về đơn vị chính + % so với vốn', () => {
    QS.list = [{ sid: 's1', pid: 'k', vid: null, unit: 'thùng', price: 499200, off: -4, exp: 26, by: 'Chủ' }, { sid: 's2', pid: 'k', vid: null, unit: 'lon', price: 19000, off: -30, exp: -1, by: 'Chủ' }];
    QS.sup = { s1: 'Tiền Phong' };
    const q = quoteNew(P, null)!;
    expect(q).toMatchObject({ per: 20800, ncc: 'Tiền Phong', exp: 26, pct: 4 });
    expect(q.age.d).toBe(4);
    expect(gapTxt(q.pct)).toBe('▲4%');
    expect(gapTxt(2.9)).toBe('');
    expect(gapTxt(-3.5)).toBe('▼3,5%');
    QS.list = [];
    expect(quoteNew(P, null)).toBeNull();
  });
});
