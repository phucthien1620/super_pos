/* POS-3: lượng nhỏ là một đơn vị — n mốc × giá mốc (nhân thẳng) · theo giá đơn vị chính làm tròn lên 1.000đ · "Lượng khác" giữ cách tính bậc */
import { describe, expect, it } from 'vitest';
import { byId } from '../data/mock';
import { calc } from './pricing';
import { asPart, mkAs, mkOf } from './small';
import { docQ } from './docs';

const L = (qty: number, as: string, mp?: boolean) => ({ pid: 'xang', vid: null, unit: 'lít', qty, override: null, as, mp });

describe('POS-3 lượng nhỏ', () => {
  const p = byId('xang');
  it('nhận mốc từ chữ lượng (cả nháp cũ không có step)', () => {
    expect(mkOf(p, { qty: 0.5, as: '2 xị' })).toMatchObject({ n: 2, per: 'xị' });
    expect(mkOf(p, { qty: 0.5, as: '2 xị', step: { q: 0.25 } })).toMatchObject({ n: 2, per: 'xị' });
    expect(mkOf(p, { qty: 0.5, as: '½ lít', step: { q: 0.5 } })).toMatchObject({ n: 1, per: '½ lít' }); /* POS-6: step = mốc đã chọn */
    expect(mkOf(p, { qty: 1, as: '2 × ½ lít' })).toMatchObject({ n: 2, per: '½ lít' });
    expect(mkOf(p, { qty: 0.5, as: '½ lít' })).toMatchObject({ n: 1, per: '½ lít' });
    expect(mkOf(p, { qty: 0.15, as: '150 ml' })).toBeNull();
    expect(mkAs(p, mkOf(p, { qty: 0.25, as: '1 xị' })!.a, 3)).toBe('3 xị');
  });
  it('POS-6 (a): 2 xị = 0,5 lít trùng mốc ½ lít → giá mốc 18.000; từ 1 lít = giá thường', () => {
    expect(calc(L(0.25, '1 xị'), 'Lẻ').total).toBe(10000);
    expect(calc(L(0.5, '2 xị'), 'Lẻ')).toMatchObject({ total: 18000, rule: expect.stringMatching(/theo giá ½ lít/) });
    expect(calc(L(1, '2 × ½ lít'), 'Lẻ').total).toBe(calc({ pid: 'xang', vid: null, unit: 'lít', qty: 1, override: null }, 'Lẻ').total);
  });
  it('theo giá lít: 27.000 × 0,25 = 6.750 → 7.000 mỗi xị', () => {
    expect(calc(L(0.25, '1 xị', true), 'Lẻ').total).toBe(7000);
    expect(calc(L(0.5, '2 xị', true), 'Lẻ').total).toBe(14000);
    expect(calc(L(0.5, '2 xị', true), 'Lẻ').rule).toMatch(/theo giá lít/);
  });
  it('lượng gõ tay không khớp mốc: tính bậc như cũ', () => {
    expect(calc(L(0.15, '150 ml'), 'Lẻ').total).toBe(calc({ pid: 'xang', vid: null, unit: 'lít', qty: 0.15, override: null }, 'Lẻ').total);
  });
});

describe('POS-3 báo giá / đơn đặt giữ chữ lượng', () => {
  const p = byId('xang');
  it('docQ: "2 xị" × giá một xị, tiền giữ nguyên; dòng thường như cũ', () => {
    expect(docQ({ pid: 'xang', vid: null, unit: 'lít', qty: 0.5, price: 40000, as: '2 xị' })).toEqual({ q: '2 xị', price: 10000, amt: 20000 });
    expect(docQ({ pid: 'xang', vid: null, unit: 'lít', qty: 0.5, price: 28000, as: '2 xị', mp: true })).toEqual({ q: '2 xị (theo giá lít)', price: 7000, amt: 14000 });
    expect(docQ({ pid: 'xang', vid: null, unit: 'lít', qty: 2, price: 27000 })).toEqual({ q: '2 lít', price: 27000, amt: 54000 });
  });
  it('asPart: phần còn đúng số mốc → đổi số, không thì bỏ chữ', () => {
    const l = { qty: 0.5, as: '2 xị', mp: true };
    expect(asPart(p, l, 0.5)).toEqual({ as: '2 xị', mp: true });
    expect(asPart(p, l, 0.25)).toEqual({ as: '1 xị', mp: true });
    expect(asPart(p, l, 0.3)).toEqual({});
    expect(asPart(p, { qty: 1 }, 1)).toEqual({});
  });
});

describe('POS-6 lượng nhỏ: mốc theo dòng, giá theo mốc trùng lượng', () => {
  /* hàng mét có mốc 1…5 tấc (ví dụ, không phụ thuộc dữ liệu mẫu) */
  const p = { ...byId('xang'), units: [{ n: 'm', f: 1 }], pour: undefined, variants: undefined, small: [0.1, 0.2, 0.3, 0.4, 0.5].map((at, i) => ({ at, pct: [50, 35, 20, 10, 5][i] })) } as never as ReturnType<typeof byId>;
  it('mốc "3 tấc" chọn trên lưới (step 0,3) = 1 mốc 3 tấc, không phải 3 × 1 tấc', () => {
    expect(mkOf(p, { qty: 0.3, as: '3 tấc', step: { q: 0.3 } })).toMatchObject({ n: 1, a: { at: 0.3 } });
    expect(mkOf(p, { qty: 0.6, as: '6 tấc', step: { q: 0.3 } })).toMatchObject({ n: 2, a: { at: 0.3 } });
    expect(mkAs(p, mkOf(p, { qty: 0.3, as: '3 tấc', step: { q: 0.3 } })!.a, 2)).toBe('6 tấc');
  });
  it('mkPrice: trùng mốc → giá mốc; không trùng → nhân thẳng, trần mốc kế trên / 1 m', async () => {
    const { mkPrice, aTot } = await import('./small');
    const a = (at: number) => mkOf(p, { qty: at, as: 'x', step: { q: at } })!.a, per = 30000;
    expect(mkPrice(p, { a: a(0.1), n: 3, per: 'tấc' }, per).total).toBe(aTot(a(0.3), per));
    expect(mkPrice(p, { a: a(0.1), n: 6, per: 'tấc' }, per)).toMatchObject({ total: Math.min(6 * aTot(a(0.1), per), 30000) });
    expect(mkPrice(p, { a: a(0.3), n: 3, per: '3 tấc' }, per)).toMatchObject({ total: 30000, rule: expect.stringMatching(/bằng 1 m/) });
  });
});
