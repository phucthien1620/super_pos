/* KM-1 (người dùng 2026-11-30): bill K80 dòng KM dưới dòng giá, không in lý do · Mẫu phiếu "Quà tặng 0đ: in giá trị quà" (kmg, mặc định bật)
   chỉ đổi dòng quà 0đ; dòng giảm luôn in giá bán + tiền KM */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Sheet, type PrintDoc } from '../ui/Print';

const d: PrintDoc = { type: 'Bill khách', title: 'HOÁ ĐƠN', def: 'K80', opts: ['kmg'], kmg: 120000,
  cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'price', t: 'Giá', m: true }, { k: 'amt', t: 'Tiền', m: true, tot: true }],
  lines: [{ name: 'Ổ cắm', q: '1 cái', price: 120000, amt: 120000, l80: '1 cái × 120.000', km: 'Tặng: −120.000', kg: 120000, gl80: '1 cái · Quà tặng' },
    { name: 'Keo', q: '2 cái', price: 24000, amt: 48000, l80: '2 cái × 24.000', km: 'Tặng 1 cái: −24.000' }],
  totals: [['Tạm tính', 168000], ['KM / tặng', -144000], ['TỔNG', 24000, 'big']] };
const txt = (opt = {}, size: 'K80' | 'A5' = 'K80', doc = d) => renderToStaticMarkup(createElement(Sheet, { d: doc, size, opt })).replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

describe('KM-1 in bill', () => {
  it('mặc định: dòng giá rồi mới tới "* KM …"; cuối phiếu Tạm tính 168.000 + KM / tặng', () => {
    const t = txt();
    expect(t.indexOf('2 cái × 24.000')).toBeLessThan(t.indexOf('* KM Tặng 1 cái: −24.000'));
    expect(t).toMatch(/\* KM Tặng: −120\.000/); expect(t).toMatch(/Tạm tính\|168\.000/); expect(t).toMatch(/KM \/ tặng\|[-−]144\.000/);
  });
  it('tắt "in giá trị quà": quà 0đ ghi "Quà tặng" 0, ra khỏi Tạm tính / KM; dòng giảm giữ nguyên', () => {
    const t = txt({ kmg: false });
    expect(t).toMatch(/1 cái · Quà tặng\|0\|/); expect(t).not.toMatch(/120\.000/);
    expect(t).toMatch(/2 cái × 24\.000\|48\.000\|\* KM Tặng 1 cái: −24\.000/);
    expect(t).toMatch(/Tạm tính\|48\.000/); expect(t).toMatch(/KM \/ tặng\|[-−]24\.000/);
  });
  it('tắt, chỉ có quà 0đ: bỏ hẳn dòng KM / tặng', () => {
    const t = txt({ kmg: false }, 'K80', { ...d, lines: d.lines!.slice(0, 1), totals: [['Tạm tính', 120000], ['KM / tặng', -120000], ['TỔNG', 0, 'big']] });
    expect(t).not.toMatch(/KM \/ tặng/); expect(t).toMatch(/Tạm tính\|0\|/);
  });
  it('A5 tắt: cột giá / tiền 0, ghi "Quà tặng"', () => {
    expect(txt({ kmg: false }, 'A5')).toMatch(/Ổ cắm\|\* KM Quà tặng\|1 cái\|0\|0\|/);
  });
});
describe('KM-1 chọn lúc in (hộp thu tiền)', () => {
  it('kmgOn đè Mẫu phiếu: false → quà ghi "Quà tặng" dù Mẫu phiếu bật; true → in giá trị dù Mẫu phiếu tắt', () => {
    expect(txt({}, 'K80', { ...d, kmgOn: false })).toMatch(/1 cái · Quà tặng\|0\|/);
    expect(txt({ kmg: false }, 'K80', { ...d, kmgOn: true })).toMatch(/\* KM Tặng: −120\.000/);
  });
});
describe('KM-1 câu quà tặng', () => {
  it('tắt in giá trị quà (Mẫu phiếu hoặc lúc in) → câu "được tặng quà trị giá" tự tắt', () => {
    const q = { ...d, kmq: 'Quý khách được tặng quà trị giá 120.000đ' };
    expect(txt({}, 'K80', q)).toMatch(/được tặng quà trị giá 120\.000đ/);
    expect(txt({ kmg: false }, 'K80', q)).not.toMatch(/được tặng quà/);
    expect(txt({}, 'K80', { ...q, kmgOn: false })).not.toMatch(/được tặng quà/);
  });
});
