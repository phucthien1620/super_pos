/* TT-1 ("đồng ý", wireframe tt-1.html): tên hiển thị thay tên mặc định ở mọi chỗ · tìm theo mọi tên · gõ tên khác → "tên khác = tên chính" · chặn tên trùng */
import { afterEach, describe, expect, it } from 'vitest';
import { attrDefs, products } from '../data/mock';
import { forms, lab, labDef, nameClash } from './attr';
import { fullName, specHit, vn, vnQ } from './variant';

const ong = products.find((p) => p.variants?.attrs[0]?.key === 'phi' && p.variants.price['21-1.6'] != null)!;
const phi = attrDefs.find((d) => d.key === 'phi')!, A = ong.variants!.attrs[0];
const keep = { names: phi.names, alias: { ...phi.alias } };
afterEach(() => { phi.names = keep.names; phi.alias = { ...keep.alias }; });

describe('TT-1 tên hiển thị · tên khác', () => {
  it('tên hiển thị trống = tiền tố + giá trị; có thì thay ở tên loại, tên in', () => {
    expect(lab(A, '21')).toBe('Ø21');
    phi.names = { '21': 'Phi 21 (DN15)' };
    expect(lab(A, '21')).toBe('Phi 21 (DN15)');
    expect(labDef(A, '21')).toBe('Ø21');
    expect(vn(ong, '21-1.6')).toBe('Phi 21 (DN15)/1.6');
    expect(fullName({ pid: ong.id, vid: '21-1.6' })).toContain('Phi 21 (DN15)');
  });
  it('nhiều tên khác: gõ tên nào cũng ra; khớp tên khác → "tên khác = tên chính", khớp tên chính → chỉ tên chính', () => {
    phi.alias = { ...phi.alias, '21': 'DN15, 1/2"' };
    expect(forms(A, '21')).toEqual(expect.arrayContaining(['21', 'ø21', 'dn15', '1/2"']));
    expect(specHit(ong, '21-1.6', '1/2"')).toBe(true);
    expect(vnQ(ong, '21-1.6', 'ong dn15')).toBe('DN15 = Ø21/1.6');
    expect(vnQ(ong, '21-1.6', '1/2"')).toBe('1/2" = Ø21/1.6');
    expect(vnQ(ong, '21-1.6', 'ong 21')).toBe('Ø21/1.6');
    expect(vnQ(ong, '21-1.6', '')).toBe('Ø21/1.6');
  });
  it('tên trùng trong cùng thuộc tính: tên khác / tên hiển thị trùng tên giá trị khác', () => {
    const d = { ...phi, values: ['21', '27'], alias: { '21': 'DN15', '27': 'dn 15' }, names: {} };
    expect(nameClash(d)).toEqual([{ n: 'dn15', vs: ['21', '27'] }]);
    expect(nameClash({ ...d, alias: {}, names: { '27': 'ø21' } }).map((x) => x.n)).toEqual(['ø21']);
    expect(nameClash({ ...d, alias: { '21': 'DN15' } })).toEqual([]);
  });
});
