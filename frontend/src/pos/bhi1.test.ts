/* BHI-1 phiếu bảo hành: thời hạn · từ ngày (ngày bán) → đến ngày · ghi chú dòng · in lại (bỏ dòng trả hết, trả một phần in SL còn, HĐ cũ theo hàng hiện tại) */
import { afterEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { products } from '../data/mock';
import type { Invoice, Product } from '../lib/types';
import { warSpan } from '../lib/war';
import { Sheet } from '../ui/Print';
import { invWarDoc, invWarRows } from './prdocs';

const P = (o: Partial<Product>): Product => ({ id: 'x', code: '', name: 'x', alias: '', spec: '', cat: 'son', barcode: '', brand: '', base: 0, floor: 0, stock: 0, units: [{ n: 'cái', f: 1 }],
  saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', warrantyOwn: true, costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', ...o } as Product);
const add: Product[] = [];
afterEach(() => { for (const p of add.splice(0)) products.splice(products.indexOf(p), 1); });

describe('BHI-1 phiếu bảo hành', () => {
  it('từ ngày → đến ngày: tháng thiếu ngày lấy cuối tháng · hết hạn khi đến ngày trước hôm nay', () => {
    expect(warSpan('12 tháng', new Date(2026, 11, 1, 15, 30), new Date(2026, 11, 2))).toEqual({ text: '12 tháng', from: '01/12/2026', to: '01/12/2027', exp: false });
    expect(warSpan('1 tháng', new Date(2026, 0, 31))?.to).toBe('28/02/2026');
    expect(warSpan('7 ngày', new Date(2026, 11, 1), new Date(2026, 11, 8))?.exp).toBe(false);
    expect(warSpan('7 ngày', new Date(2026, 11, 1), new Date(2026, 11, 9))?.exp).toBe(true);
    expect(warSpan('Không', new Date())).toBeNull();
  });
  it('in lại: 3 cột ngày, ghi chú dòng (sửa lần in này), dòng trả hết bỏ, trả một phần in SL còn, HĐ cũ theo hàng hiện tại', () => {
    const ps = [P({ id: 'bb', name: 'Máy bơm', warranty: '6 tháng' }), P({ id: 'vs', name: 'Vòi sen', warranty: '12 tháng' }), P({ id: 'bk', name: 'Băng keo' }), P({ id: 'oc', name: 'Ổ cắm', warranty: '3 tháng' })];
    products.push(...ps); add.push(...ps);
    const L = (pid: string, qty: number, o = {}) => ({ pid, vid: null, unit: 'cái', qty, total: 1000, ...o });
    const h = { no: 'HD9', day: 3, d: '2026-12-01', time: '09:00', cid: 'walk', name: 'Khách mua nhanh', group: 'le', by: 'Chủ', pay: 'Tiền mặt',
      lines: [L('bb', 1, { wty: '12 tháng', bh: { n: 'Bảo hành tại nhà', sn: ['PX1'] } }), L('vs', 2, { wty: '6 tháng' }), L('bk', 3, { wty: 'Không' }), L('oc', 1, { wty: '7 ngày' }), L('bb', 1)] } as Invoice;
    expect(invWarRows(h, [0, 1, 0, 1]).map((x) => [x.i, x.q])).toEqual([[0, 1], [1, 1], [4, 1]]);
    const d = invWarDoc(h, [0, 1, 0, 1], { 1: 'chỉ lần này' });
    expect(d.cols?.map((c) => c.t)).toEqual(['Hàng', 'SL', 'Serial', 'Thời hạn', 'Từ ngày', 'Đến ngày']);
    expect(d.lines?.map((l) => [l.q, l.w, l.f, l.t, l.gn])).toEqual([['1 cái', '12 tháng', '01/12/2026', '01/12/2027', 'Bảo hành tại nhà'], ['1 cái', '6 tháng', '01/12/2026', '01/06/2027', 'chỉ lần này'],
      ['1 cái', '6 tháng (theo hàng hiện tại)', '01/12/2026', '01/06/2027', undefined]]);
    expect(d.lines?.[0].l80).toBe('BH 12 tháng: 01/12/2026 → 01/12/2027 · SN PX1');
    expect(h.lines[1].bh).toBeUndefined(); /* ghi chú lần in không đổi HĐ */
    expect(d.foot).toMatch(/BẢN IN LẠI/);
    for (const size of ['A5', 'K80'] as const) {
      const html = renderToStaticMarkup(createElement(Sheet, { d, size }));
      expect(html).toContain('Ghi chú: Bảo hành tại nhà'); expect(html).toContain(size === 'K80' ? '01/12/2026 → 01/12/2027' : 'Đến ngày');
    }
  });
});
