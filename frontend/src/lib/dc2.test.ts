import { describe, expect, it } from 'vitest';
import { gach, itRow, ktOf, refTxt, restTxt, withDet, type DRef } from './dc1';

/* DC-2: phiếu thu gạch HĐ của 2 phần → xem một phần chỉ HĐ phần đó + phần còn lại; chữ thừa bỏ; món thành cột thẳng */
const pt: DRef = { items: [{ n: 'Thu nợ · Tiền mặt', t: -2411000, x: 1 }], by: 'Tín', how: 'Tiền mặt', tot: 2411000, al: 'x',
  als: [{ no: 'HD51', amt: 535000, g: 'cho:hh' }, { no: 'HD53', amt: 95000, g: 'me' }, { no: 'HD52', amt: 480000, g: 'cho:hh' }, { no: 'HD57', amt: 1301000, g: 'me' }] };

describe('DC-2', () => {
  it('gạch theo phần', () => {
    const g = gach(pt, ['cho:hh'])!;
    expect(g.txt).toBe('Gạch: HD51 535.000 · HD52 480.000 = 1.015.000');
    expect(g.rest).toBe(1396000);
    expect(restTxt(pt, g.rest, 'Nhã')).toBe('Phiếu thu tổng 2.411.000 (Tiền mặt) · 1.396.000 còn lại trả HĐ khác của Nhã');
    expect(gach(pt)!.rest).toBe(0);
    expect(gach(pt, ['cho:x'])).toBeNull();
  });
  it('không lặp hình thức, bản in bỏ người lập', () => {
    expect(refTxt(pt)).not.toContain('Tiền mặt');
    const hd: DRef = { items: [{ n: 'Kìm', t: 590000, u: 'Cái', q: 2, p: 295000 }], total: 590000, paid: 0, debt: 590000, by: 'Tín' };
    expect(refTxt(hd)).toBe('');
    expect(refTxt({ ...hd, paid: 100000, debt: 490000 })).toBe('Tổng 590.000 · trả ngay 100.000 · ghi nợ 490.000');
    expect(itRow(hd.items[0])).toEqual(['Kìm', '2 Cái', '295.000', '590.000']);
    expect(ktOf(hd)).toBe('Kìm\t2 Cái\t295.000\t590.000');
  });
  it('in biên bản một phần: dòng thu chỉ phần gạch + dòng còn lại', () => {
    const d = withDet({ type: '', title: '', def: 'A5', lines: [{ ref: 'PT1', name: 'Thu nợ · PT1' }] }, { PT1: pt }, { S: ['cho:hh'], name: 'Nhã' });
    expect(d.def).toBe('A4');
    expect(d.lines![0].sub).toContain('Gạch: HD51 535.000 · HD52 480.000');
    expect(d.lines![0].sub).not.toContain('HD53');
    expect(d.lines![0].sub).toContain('1.396.000 còn lại trả HĐ khác của Nhã');
  });
});
