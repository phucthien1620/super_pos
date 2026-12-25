import { describe, expect, it } from 'vitest';
import { byRank, filterTree, inOrder, match, qtyQ, rank } from './search';

describe('match', () => {
  it('không dấu, không phân biệt hoa thường, đảo từ', () => {
    expect(match('ong binh', 'Ống PVC Bình Minh')).toBe(true);
    expect(match('MINH ỐNG', 'Ống PVC Bình Minh')).toBe(true);
    expect(match('dien day', 'Dây điện đơn 1.5')).toBe(true);
    expect(match('ong sat', 'Ống PVC Bình Minh')).toBe(false);
  });
  it('SĐT khớp theo chữ số, bỏ khoảng trắng và dấu *', () => {
    expect(match('0903', '0903 *** 412')).toBe(true);
    expect(match('412', 'Anh Tùng 0903 *** 412')).toBe(true);
  });
});

describe('inOrder', () => {
  it('ưu tiên đúng thứ tự từ', () => {
    expect(inOrder('ong binh', 'Ống PVC Bình Minh')).toBe(true);
    expect(inOrder('binh ong', 'Ống PVC Bình Minh')).toBe(false);
  });
});

describe('filterTree', () => {
  type N = { name: string; children?: N[] };
  const tree: N[] = [
    { name: 'Điện nước', children: [{ name: 'Ống nhựa' }, { name: 'Van & phụ kiện' }] },
    { name: 'Điện', children: [{ name: 'Dây điện' }, { name: 'Thiết bị' }] },
  ];
  it('nhóm con khớp: giữ nhóm cha, bỏ nhánh không khớp', () => {
    expect(filterTree(tree, 'ong nhua')).toEqual([{ name: 'Điện nước', children: [{ name: 'Ống nhựa' }] }]);
  });
  it('nhóm cha khớp: giữ nguyên nhánh con', () => {
    expect(filterTree(tree, 'nuoc dien')[0].children).toHaveLength(2);
  });
  it('ô trống: giữ nguyên cây', () => {
    expect(filterTree(tree, ' ')).toBe(tree);
  });
});

describe('qtyQ (SCH-02)', () => {
  it('SL*tên, thập phân dấu phẩy, đơn vị trước dấu *', () => {
    expect(qtyQ('5*keo')).toEqual({ qty: 5, unit: '', q: 'keo' });
    expect(qtyQ('2,5 * day 1.5')).toEqual({ qty: 2.5, unit: '', q: 'day 1.5' });
    expect(qtyQ('2 bịch*ốc m6')).toEqual({ qty: 2, unit: 'bịch', q: 'ốc m6' });
    expect(qtyQ('3*')).toEqual({ qty: 3, unit: '', q: '' });
  });
  it('không có * hoặc số đứng sau thì là tìm thường', () => {
    expect(qtyQ('ong 21 1.6')).toBeNull();
    expect(qtyQ('keo*5')).toBeNull();
  });
});

describe('rank (SCH-03)', () => {
  it('tên bắt đầu bằng từ gõ xếp trước', () => {
    expect(rank('keo', 'Keo dán ống PVC', 'Keo dán ống PVC keo ống')).toBe(0);
    expect(rank('keo', 'Băng keo non', 'Băng keo non keo non')).toBe(2);
    expect(rank('ong 21', 'Ống PVC Bình Minh', 'Ống PVC Bình Minh ø21 21 1.6')).toBe(1);
    const l = [{ n: 'Băng keo non' }, { n: 'Keo dán ống PVC' }];
    expect(byRank('keo', l, (x) => x.n, (x) => x.n).map((x) => x.n)).toEqual(['Keo dán ống PVC', 'Băng keo non']);
  });
});

describe('UT-1 C3: byRank đẩy hàng có cờ', () => {
  const L = ['Ống PVC hãng A', 'Ống PVC hãng B', 'Co Ống PVC hãng C', 'Ống PPR hãng D'];
  it('cùng mức khớp: hàng có cờ lên trước; khớp tốt hơn vẫn đứng đầu', () => {
    const up = (x: string) => x.endsWith('B') || x.endsWith('C');
    const r = byRank('ong pvc', L, (x) => x, (x) => x, up);
    expect(r[0]).toBe('Ống PVC hãng B'); /* khớp 0 + cờ */
    expect(r.indexOf('Ống PVC hãng A')).toBeLessThan(r.indexOf('Co Ống PVC hãng C')); /* khớp 0 không cờ vẫn trước khớp kém có cờ */
    expect(byRank('ong pvc', L, (x) => x, (x) => x)[0]).toBe('Ống PVC hãng A'); /* không truyền up = như cũ */
  });
});
