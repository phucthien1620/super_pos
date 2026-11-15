/* HH-2 tên gọi khác: chỉ hiện màn hình (alTxt), tên in (fullName) giữ như cũ */
import { describe, expect, it } from 'vitest';
import { products } from '../data/mock';
import { alOf, alTxt, fullName } from './variant';

const ong = products.find((p) => p.variants?.attrs[0]?.key === 'phi' && p.variants.price['21-1.6'] != null)!;
describe('HH-2 tên gọi khác', () => {
  it('loại Ø21 → (DN15) để hiện; tên in không có ngoặc', () => {
    expect(alTxt(ong, '21-1.6')).toBe('DN15');
    expect(fullName({ pid: ong.id, vid: '21-1.6' })).not.toMatch(/DN15|\(/);
  });
  it('giá trị / loại không có tên gọi khác → rỗng', () => {
    expect(alOf({ key: 'x' } as never, '1')).toBe('');
    expect(alTxt(ong, null)).toBe('');
  });
});

/* HH-6: giấy gửi NCC in hoặc không (ô 'al' theo mẫu, mặc định bật, đổi được lúc in); giấy cho khách không có ô này */
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { Sheet, DEF } from '../ui/Print';
import { docDM, pur0 } from './pur';
describe('HH-6 in tên gọi khác của loại cho NCC', () => {
  const s = { ...pur0, po: [{ ...pur0.po[0], no: 'DM-T', lines: [{ pid: ong.id, vid: '21-1.6', unit: ong.units[0].n, qty: 2, price: 1000 }] }] } as typeof pur0;
  const d = docDM(s, 'DM-T');
  it('mặc định in (DN15), tắt thì không', () => {
    expect(DEF.al).toBe(true);
    expect(d.opts).toContain('al');
    expect(renderToStaticMarkup(createElement(Sheet, { d, size: 'A5' }))).toMatch(/\(DN15\)/);
    expect(renderToStaticMarkup(createElement(Sheet, { d, size: 'A5', opt: { al: false } }))).not.toMatch(/DN15/);
  });
});
