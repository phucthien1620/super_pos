/* PH-1 ("đồng ý" 2026-11-22): lượng nhỏ theo phần · lượng ghép */
import { describe, expect, it } from 'vitest';
import { byId } from '../data/mock';
import { calc } from './pricing';
import { amtTxt, asQty, mkOf, parseQty, phAs, phOf, qtyTxt } from './small';

const L = (qty: number, as: string) => ({ pid: 'xang', vid: null, unit: 'lít', qty, override: null, as });

describe('PH-1', () => {
  const p = byId('xang');
  it('B hiện ghép: 9 xị = 2 lít 1 xị, 1,35 kg, 2,3 m, chẵn giữ nguyên', () => {
    expect(qtyTxt('lít', 2.25)).toBe('2 lít 1 xị');
    expect(qtyTxt('lít', 2.5)).toBe('2 lít 2 xị');
    expect(qtyTxt('lít', 2.1)).toBe('2 lít 100 ml');
    expect(qtyTxt('kg', 1.35)).toBe('1 kg 350 g');
    expect(qtyTxt('m', 2.3)).toBe('2 m 3 tấc');
    expect(qtyTxt('lít', 2)).toBe('2 lít');
    expect(qtyTxt('cái', 2.5)).toBe('2,5 cái');
    expect(qtyTxt('lít', 0.75)).toBe('3 xị');
  });
  it('gõ ghép và phần', () => {
    expect(parseQty(p, '2 lít 1 xị')).toMatchObject({ qty: 2.25, as: '2 lít 1 xị' });
    expect(parseQty(p, '2lít1xị')).toMatchObject({ qty: 2.25 });
    expect(parseQty(p, '1 xị × 7 phần')).toMatchObject({ qty: 1.75, as: '1 xị × 7 phần' });
    expect(parseQty(p, '1 xị x 2 phan')).toMatchObject({ qty: 0.5, as: '1 xị × 2 phần' });
    expect(parseQty(p, '7 × 2 phần').err).toBeTruthy();
  });
  it('phOf / phAs / asQty', () => {
    expect(phOf('1 xị × 2 phần')).toEqual({ per: '1 xị', n: 2 });
    expect(phOf('2 xị')).toEqual({ per: '2 xị', n: 1 });
    expect(phAs('1 xị', 1)).toBe('1 xị');
    expect(asQty('2 lít 1 xị')).toEqual({ q: 2.25, u: 'lít' });
    expect(asQty('1 xị × 2 phần')).toBeNull();
  });
  it('A giá theo phần: 1 xị × 2 phần = 2 × giá 1 xị (không gộp giá ½ lít); gộp "2 xị" vẫn giá mốc', () => {
    const one = calc(L(0.25, '1 xị'), 'Lẻ').total, two = calc(L(0.5, '1 xị × 2 phần'), 'Lẻ');
    expect(two.total).toBe(2 * one);
    expect(two.qtyBase).toBe(0.5);
    expect(two.rule).toMatch(/× 2 phần/);
    expect(calc(L(0.5, '2 xị'), 'Lẻ').total).toBe(18000);
    expect(mkOf(p, { qty: 0.5, as: '1 xị × 2 phần' })?.n).toBe(1);
  });
  it('in bill', () => {
    expect(amtTxt('1 xị × 2 phần', 20000)).toBe('1 xị × 2 phần × 10.000');
    expect(amtTxt('2 lít 1 xị', 90000)).toBe('2 lít 1 xị (2,25 lít × 40.000)');
    expect(amtTxt('2 xị', 18000)).toBe('2 xị × 9.000');
  });
});
