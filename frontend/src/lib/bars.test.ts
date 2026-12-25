/* H7 / H8: cùng số với backend/catalog/test_bars.py (ean, autoBar), cấp mã bản dữ liệu giả, quét ra đúng hàng · loại · đơn vị */
import { describe, expect, it } from 'vitest';
import { autoBar, barOwner, codeHit, codeShow, codes, ean, findBar, headOf, issue, noOf } from './bars';
import type { Product } from './types';

const P = (id: string, x: Partial<Product> = {}): Product => ({ id, code: id, name: id, alias: '', spec: '', cat: 'c', barcode: '', brand: '', base: 1, floor: 0, stock: 0,
  units: [{ n: 'cây', f: 1 }, { n: 'bó', f: 10 }], saleUnit: 'cây', buyUnit: 'cây', warranty: '', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', ...x });

describe('mã vạch tự sinh', () => {
  it('EAN-13 giống máy chủ', () => {
    expect(ean('400638133393')).toBe('4006381333931');
    expect(autoBar('828', 'HH00001')).toBe(ean('828000010000'));
    expect(autoBar('828', 'HH00012', 3)).toBe(ean('828000120030'));
    expect(autoBar('2828', 'SP00007', 1)).toBe(ean('282800007001'));
  });
  it('cấp Mã số, số loại theo thứ tự khai, không dùng lại; thành nhiều loại thì bỏ mã tự sinh của cả hàng', () => {
    Object.assign(codes, { noPre: 'HH', barPre: '828', seq: 0 });
    const a = P('a', { bars: [{ c: '8931', u: 'cây', k: '', src: 'hang' }] }), m = P('m', { variants: { attrs: [], price: { x: 1, y: 1 }, stock: { x: 0, y: 0 } } }), all = [a, m];
    issue(a, all); issue(m, all);
    expect([a.no, m.no, codes.seq]).toEqual(['HH00001', 'HH00002', 2]);
    expect(a.bars!.map((b) => b.src)).toEqual(['hang', 'auto']);
    expect(headOf(a)).toBe('8931');
    expect(m.variants!.no).toEqual({ x: 1, y: 2 });
    expect(noOf(m, 'y')).toBe('HH00002-02');
    expect(m.bars!.map((b) => [b.k, b.c])).toEqual([['x', autoBar('828', 'HH00002', 1)], ['y', autoBar('828', 'HH00002', 2)]]);
    delete m.variants!.stock.x; delete m.variants!.price.x; m.variants!.stock.z = 0;
    issue(m, all);
    expect(m.variants!.no!.z).toBe(3);
    expect(m.bars!.some((b) => b.k === 'x')).toBe(false);
  });
  it('quét: mã loại + đơn vị; chặn trùng hàng khác', () => {
    const m = P('m', { variants: { attrs: [], price: { x: 1 }, stock: { x: 0 } }, bars: [{ c: '8936012345688', u: 'bó', k: 'x', src: 'hang' }] });
    expect(findBar([m], '8936012345688')).toEqual({ p: m, k: 'x', u: 'bó' });
    expect(findBar([m], '1')).toBeNull();
    expect(barOwner([m], '8936012345688', 'khac')?.p).toBe(m);
    expect(barOwner([m], '8936012345688', 'm')).toBeNull();
  });
});

describe('HH-3 tìm một phần mã vạch / Mã số', () => {
  const p = { id: 'x', name: 'Keo dán ống', no: 'HH00012', bars: [{ c: '893100000004', u: 'lon', k: '', src: 'hang' }] } as unknown as Product;
  it('từ 4 chữ số khớp một phần; số ngắn không dò mã; chữ + mã', () => {
    expect(codeHit(p, '0004', 'Keo dán ống')).toBe(true);
    expect(codeHit(p, '0012', '')).toBe(true); /* một phần Mã số */
    expect(codeHit(p, '893', '')).toBe(false);
    expect(codeHit(p, 'keo 0004', 'Keo dán ống')).toBe(true);
    expect(codeHit(p, 'sơn 0004', 'Keo dán ống')).toBe(false);
    expect(codeHit(p, 'HH0001', '')).toBe(true); /* có chữ: khớp đầu mã như cũ */
    expect(codeHit(p, 'H004', '')).toBe(false);
  });
  it('ghi mã khớp, tô phần khớp', () => {
    expect(codeShow(p, '0004', 'Keo dán ống')).toEqual({ lb: 'mã vạch', a: '89310000', b: '0004', c: '' });
    expect(codeShow(p, 'hh0001', '')).toEqual({ lb: 'Mã số', a: '', b: 'HH0001', c: '2' });
    expect(codeShow(p, 'keo', 'Keo dán ống')).toBeNull();
  });
});

describe('MV mã cũ: không phân biệt hoa thường', () => {
  const p = { id: 'y', name: 'Băng keo', no: 'HH00020', units: [{ n: 'cuộn', f: 1 }, { n: 'cây', f: 10 }], bars: [{ c: 'sp000123', u: 'cuộn', k: '', src: 'cu' }, { c: 'SP000123C', u: 'cây', k: '', src: 'cu' }] } as unknown as Product;
  it('gõ tìm / quét mã cũ ra đúng đơn vị, ghi "mã cũ"', () => {
    expect(codeHit(p, 'SP0001', '')).toBe(true);
    expect(codeHit(p, 'sp0001', '')).toBe(true);
    expect(codeShow(p, 'SP0001', '')).toEqual({ lb: 'mã cũ', a: '', b: 'sp0001', c: '23' });
    expect(findBar([p], 'SP000123')).toEqual({ p, k: null, u: 'cuộn' });
    expect(findBar([p], 'sp000123c')).toEqual({ p, k: null, u: 'cây' });
  });
});
