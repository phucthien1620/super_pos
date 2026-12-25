/* PKH-1: dò SĐT trùng hồ sơ (9 số cuối, số phụ, đủ số mới dò) · tách tên / SĐT */
import { describe, expect, it } from 'vitest';
import { phoneHi, phoneMatch, phoneSuggest, ph9, splitNP } from './pkh';
import type { Customer } from './types';

const C = (id: string, phone: string, phones?: { n: string; lb: string }[]) => ({ id, name: id, type: 'le', phone, phones } as unknown as Customer);
describe('PKH-1', () => {
  it('SĐT trùng: 9 số cuối, bỏ dấu, cả số phụ; chưa đủ số thì không dò; chung số liệt kê đủ', () => {
    const L = [C('tung', '0912 345 678'), C('vo', '0988 000 111', [{ n: '0988 000 111', lb: 'Chính' }, { n: '+84 912.345.678', lb: 'Vợ' }]), C('mai', '0977 222 333')];
    expect(phoneMatch('0912.345.678', L).map((c) => c.id)).toEqual(['tung', 'vo']);
    expect(phoneMatch('0912 345', L)).toEqual([]);
    expect(phoneMatch('0977222333', L).map((c) => c.id)).toEqual(['mai']);
    expect(ph9('abc')).toBe('');
  });
  it('tách tên / SĐT từ chữ gõ', () => {
    expect(splitNP('Anh Tùng 0912 999 888')).toEqual({ name: 'Anh Tùng', phone: '0912 999 888' });
    expect(splitNP('0912.999.888 chị Mai')).toEqual({ name: 'chị Mai', phone: '0912.999.888' });
    expect(splitNP('  Cô Ba  bán cá ')).toEqual({ name: 'Cô Ba bán cá', phone: '' });
    expect(splitNP('Ống 21')).toEqual({ name: 'Ống 21', phone: '' });
    expect(splitNP('Chị Ba 1280 0912 709 280')).toEqual({ name: 'Chị Ba 1280', phone: '0912 709 280' });
    expect(splitNP('Anh Hai +84 912 345 678')).toEqual({ name: 'Anh Hai', phone: '+84 912 345 678' });
  });
  it('PKH-2 gợi ý từ 6 số: khớp mọi vị trí, số phụ, +84, mua gần nhất lên đầu, tối đa 20', () => {
    const pm = (d: string) => ({ cash: [{ d }] }) as unknown as Customer['pm'];
    const L = [{ ...C('a', '0912 345 678'), pm: pm('01/11') }, { ...C('b', '0988 000 111', [{ n: '0988 000 111', lb: 'Chính' }, { n: '+84 977.345.678', lb: 'Vợ' }]), pm: pm('28/11') }, C('c', '0345 678 999'), { ...C('w', '0912345678'), type: 'walk' } as Customer];
    expect(phoneSuggest('34567', L)).toEqual([]);
    expect(phoneSuggest('345 678', L).map((x) => x.c.id)).toEqual(['b', 'a', 'c']);
    expect(phoneSuggest('0977345', L).map((x) => x.n)).toEqual(['+84 977.345.678']);
    expect(phoneSuggest('345678', Array.from({ length: 30 }, (_, i) => C('x' + i, '0912345678')))).toHaveLength(20);
    expect(phoneHi('0912 345 678', '345678')).toEqual([['0912 ', false], ['345 678', true]]);
    expect(phoneHi('+84 977.345.678', '0977345')).toEqual([['+84 ', false], ['977.345', true], ['.678', false]]);
  });
});
