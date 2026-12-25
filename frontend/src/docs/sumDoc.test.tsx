import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { docs0 } from '../data/docs';
import type { Doc } from '../lib/docs';
import { sumDoc } from './sumDoc';

/* BH-3: đơn nhiều đợt — A5 tối đa 4 cột đợt, A4 tối đa 8; đợt cũ gộp "Các đợt trước" để bảng không tràn khổ giấy */
const many = (n: number) => { const d = structuredClone(docs0.find((x) => x.no === 'DH-0003')!) as Doc; d.batches = Array.from({ length: n }, (_, i) => ({ n: i + 1, off: -n + i, st: 'Đã giao' as const, bill: 'HD00000' + (i + 1), lines: [{ i: 0, qty: 1 }] })); return d; };
const heads = (d: Doc, size: 'A5' | 'A4') => [...renderToStaticMarkup(<>{sumDoc(d).raw!(size)}</>).matchAll(/<th[^>]*>(.*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());

describe('In tổng hợp đơn đặt (BH-3)', () => {
  it('ít đợt: mỗi đợt một cột', () => {
    expect(heads(many(3), 'A5').filter((h) => h.startsWith('Lần'))).toHaveLength(3);
  });
  it('A5 6 đợt: gộp 3 đợt cũ thành "Các đợt trước", hiện 3 đợt gần nhất (tổng 4 cột đợt)', () => {
    const h = heads(many(6), 'A5');
    expect(h.some((x) => x.startsWith('Các lần trước'))).toBe(true);
    expect(h.filter((x) => x.startsWith('Lần')).map((x) => x.split(' ')[1])).toEqual(['4', '5', '6']);
  });
  it('A4 6 đợt: đủ chỗ, không gộp', () => {
    const h = heads(many(6), 'A4');
    expect(h.some((x) => x.startsWith('Các lần trước'))).toBe(false);
    expect(h.filter((x) => x.startsWith('Lần'))).toHaveLength(6);
  });
  it('còn phải thu / cọc dư / hoàn khách', () => {
    const t = sumDoc(many(1)).totals!.at(-1)!;
    expect(String(t[0])).toMatch(/CÒN PHẢI THU|CỌC DƯ|PHẢI HOÀN KHÁCH/);
  });
});
