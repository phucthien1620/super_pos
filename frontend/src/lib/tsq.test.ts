/* TS-2: chuỗi tìm có thông số (mẫu + ngoài mẫu, chung + riêng loại) · dòng khớp · tách ô loại · trường Chính (máy thổi khí, chỉ là dữ liệu thử) */
import { beforeAll, describe, expect, it } from 'vitest';
import { attrDefs } from '../data/mock';
import { tsAll, tsHay, tsHit, tsKids, tsMain, tsOwn } from './tsq';
import type { Product } from './types';

beforeAll(() => {
  attrDefs.push({ key: 'q2ll', label: 'Lưu lượng', kind: 'so', unit: 'L/phút', values: [] }, { key: 'q2voi', label: 'Số vòi', kind: 'so', unit: 'vòi', values: [] },
    { key: 'q2ip', label: 'Chống nước', values: ['IPX4'] });
});
const P = (o: Partial<Product>) => ({ id: 'x', name: 'Máy thổi khí Hailea', alias: '', spec: 'Máy bơm khí, dây 1,8m', code: 'ACO96', brand: 'Hailea', cat: 'khac', units: [{ n: 'cái', f: 1 }], ...o }) as unknown as Product;
const one = P({ ts: { q2ll: 7.2, q2voi: 2, q2ip: 'IPX4', '+Ghi chú máy': 'chạy êm, ít nóng' } });
const multi = P({ ts: { q2ip: 'IPX4' }, variants: { stock: { a: 3, b: 2, c: 1 }, ov: { a: { ts: { q2voi: 2, q2ll: 7.2 } }, b: { ts: { q2voi: 4, q2ll: 10 } }, c: { ts: { q2voi: 12 }, spec: 'Thân nhôm' } } } as never });

describe('TS-2', () => {
  it('chuỗi tìm có nhãn + giá trị, số cả "7,2" và "7.2", cả dòng ngoài mẫu và riêng loại', () => {
    const h = tsHay(one);
    for (const x of ['Chống nước IPX4', '7,2 L/phút', '7.2', 'Số vòi 2', 'Ghi chú máy chạy êm']) expect(h).toContain(x);
    expect(tsHay(multi)).toContain('Lưu lượng 10 L/phút');
  });
  it('dòng khớp: chỉ khi chữ không ở tên / mã · dòng khớp nhiều chữ nhất · tô đúng chữ', () => {
    expect(tsHit(one, 'hailea')).toBeNull();
    expect(tsHit(one, 'ipx4')).toEqual({ kind: 'ts', lb: 'Chống nước', a: '', b: 'IPX4', c: '' });
    expect(tsHit(one, '7.2')).toMatchObject({ lb: 'Lưu lượng', a: '', b: '7,2', c: ' L/phút' });
    expect(tsHit(one, 'chay em')).toMatchObject({ kind: 'ngoai', lb: 'Ghi chú máy', b: 'chạy êm' });
    expect(tsHit(one, 'day 1,8')).toMatchObject({ kind: 'qc', lb: 'Quy cách' });
  });
  it('tách ô loại: số khớp đúng cả số (2 ≠ 12), không lọc bớt được thì thôi', () => {
    expect(tsKids(multi, '2 vòi')).toEqual(['a']);
    expect(tsKids(multi, '10')).toEqual(['b']);
    expect(tsKids(multi, 'nhôm')).toEqual(['c']);
    expect(tsKids(multi, 'ipx4')).toBeNull(); /* thông số chung: ô hàng cha */
    expect(tsKids(multi, 'vòi')).toBeNull(); /* mọi loại đều có */
  });
  it('dòng riêng ô loại khớp', () => {
    expect(tsHit(multi, '10', 'b')).toMatchObject({ lb: 'Lưu lượng', b: '10' });
    expect(tsMain(multi, 'a')).toBe(''); /* nhóm chưa có mẫu → không có trường Chính */
  });
});

describe('POS-16', () => {
  it('toàn bộ: Quy cách đầu, rồi thông số, bỏ trường trống · ô loại = chung + riêng', () => {
    expect(tsAll(one)[0]).toEqual(['Quy cách', 'Máy bơm khí, dây 1,8m']);
    expect(tsAll(one).map((x) => x[0])).toEqual(expect.arrayContaining(['Lưu lượng', 'Số vòi', 'Chống nước', 'Ghi chú máy']));
    expect(tsAll(one)).toHaveLength(5);
    expect(tsAll(multi, 'c')).toEqual(expect.arrayContaining([['Quy cách', 'Thân nhôm'], ['Chống nước', 'IPX4'], ['Số vòi', '12 vòi']]));
    expect(tsAll(multi, 'a')[0]).toEqual(['Quy cách', 'Máy bơm khí, dây 1,8m']);
  });
  it('riêng từng loại: chỉ phần khác chung, theo thứ tự loại', () => {
    const o = tsOwn(multi);
    expect(o.map((x) => x[0])).toEqual(['a', 'b', 'c']);
    expect(o[2][1]).toBe('Thân nhôm · Số vòi 12 vòi');
    expect(tsOwn(one)).toEqual([]);
  });
});
