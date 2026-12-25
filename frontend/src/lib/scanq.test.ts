import { describe, expect, it } from 'vitest';
import { byName, codeKeys, exact, exactFast, keyHit, similar, type ScanItem } from './scanq';
import type { Product } from './types';

const I = (id: string, codes: string[], text = ''): ScanItem => ({ id, k: null, name: 'Hàng ' + id, codes, text });
const L = [
  I('ma-sp', ['8935001234567', 'HH00001']), /* Mã hàng từ phần mềm cũ = mã vạch hãng */
  I('upc', ['012345678905']),
  I('kiem', ['893500999888']), /* thiếu số kiểm cuối */
  I('excel', ['8,93501E+12']),
  I('duoi', ['2000000123456']),
  I('ten', ['HH00009'], 'Ốc vít 8935009991112 hộp'),
  I('khac', ['KEO-100'], 'Keo dán ống'),
];

describe('QM-1b tìm mã quét', () => {
  it('khớp đúng: Mã SP, Mã số (không phân biệt hoa thường), UPC có / không số 0 đầu', () => {
    expect(exact(L, '8935001234567').map((x) => x.id)).toEqual(['ma-sp']);
    expect(exact(L, 'hh00001').map((x) => x.id)).toEqual(['ma-sp']);
    expect(exact(L, '12345678905').map((x) => x.id)).toEqual([]); /* 11 số: không phải UPC */
    expect(exact(L, '0012345678905').map((x) => x.id)).toEqual(['upc']);
  });
  it('không khớp hẳn → gợi ý theo mã, tên có dãy số xếp cuối ("gần giống")', () => {
    expect(similar(L, '8935009998881')[0]).toMatchObject({ it: { id: 'kiem' }, why: expect.stringContaining('số kiểm') });
    expect(similar(L, '8935010000000')[0]).toMatchObject({ it: { id: 'excel' }, why: expect.stringContaining('Excel') });
    expect(similar(L, '8800000123456')[0]).toMatchObject({ it: { id: 'duoi' }, why: expect.stringContaining('số cuối') });
    const t = similar(L, '8935009991112');
    expect(t.at(-1)).toMatchObject({ it: { id: 'ten' }, near: true });
    expect(similar(L, '5550001112223')).toEqual([]);
    expect(similar(L, '89')).toEqual([]);
  });
  it('gõ tên trong khung quét', () => {
    expect(byName(L, 'keo').map((x) => x.id)).toEqual(['khac']);
    expect(byName(L, '  ')).toEqual([]);
  });
});

describe('QS-1 C2 mã quét → dòng HĐ', () => {
  const V: ScanItem[] = [...L, { id: 'ong', k: '21', name: 'Ống 21', codes: ['8930000000021'] }, { id: 'ong', k: null, name: 'Ống', codes: ['ONG01'] }];
  it('mã của loại chỉ khớp loại đó; mã của cả hàng khớp mọi loại', () => {
    const k1 = codeKeys(V, ' 8930000000021 ');
    expect([keyHit(k1, 'ong', '21'), keyHit(k1, 'ong', '27'), keyHit(k1, 'kiem', null)]).toEqual([true, false, false]);
    const k2 = codeKeys(V, 'ong01');
    expect([keyHit(k2, 'ong', '21'), keyHit(k2, 'ong', '27')]).toEqual([true, true]);
  });
  it('UPC có / không số 0 đầu · chữ có dấu cách hoặc quá ngắn không phải mã', () => {
    expect(keyHit(codeKeys(V, '0012345678905'), 'upc', null)).toBe(true);
    expect(codeKeys(V, 'Ống 21').size + codeKeys(V, 'HH').size).toBe(0);
  });
});

describe('QS-1b exactFast: bảng mã dựng sẵn', () => {
  const p = (id: string, code: string, barcode = '') => ({ id, code, name: id, barcode, bars: [] }) as unknown as Product;
  it('tra đúng hàng · UPC thiếu số 0 · mã đổi mà phiên bản chưa đổi vẫn đúng (kiểm lại + dò cả danh mục)', () => {
    const ps = [p('a', 'A01', '8930000000011'), p('b', 'B01', '0012345678905')];
    expect(exactFast(ps, 't1', 'a01').map((x) => x.id)).toEqual(['a']);
    expect(exactFast(ps, 't1', '012345678905').map((x) => x.id)).toEqual(['b']);
    ps[0] = p('a', 'A02', '8930000000011'); ps.push(p('c', 'A01'));
    expect(exactFast(ps, 't1', 'A01').map((x) => x.id)).toEqual(['c']);
    expect(exactFast(ps, 't1', 'KHONGCO')).toEqual([]);
  });
});
