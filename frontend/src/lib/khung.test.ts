import { describe, expect, it } from 'vitest';
import { kApply, kErr, kParse, kPlan, kPrice, kSort, kSplit } from './khung';
import type { KRow, Product } from './types';

/* Hồ sơ v4 · T-3: khung giá theo dải (ví dụ dây cuaro: Loại › Bản › Số) — cách làm dùng cho mọi hàng có thuộc tính kiểu Số */
const R: KRow[] = [{ b: 'Trơn|A', f: 20, t: 30, how: 'soi', amt: 25000 }, { b: 'Trơn|A', f: 31, t: 120, how: 'so', amt: 900 }, { b: 'Răng|B', f: 20, t: 29, how: 'soi', amt: 40000 }];
const P = (rows = R): Product => ({ variants: { attrs: [{ label: 'Loại', values: ['Trơn', 'Răng'] }, { label: 'Bản', values: ['A', 'B'] }, { label: 'Số', kind: 'so', values: [], kh: { rnd: 1000, rows: structuredClone(rows) } }],
  price: { 'Trơn-A-52': 50000, 'Trơn-A-53': 1 }, stock: { 'Trơn-A-52': 3, 'Trơn-A-53': 0 }, ov: { 'Trơn-A-52': { po: true } } } }) as unknown as Product;
describe('khung giá theo dải', () => {
  it('giá sợi = cả dải một giá · theo số = số × đơn giá làm tròn lên', () => {
    expect(kPrice(R, 1000, 'Trơn|A', 25)).toBe(25000);
    expect(kPrice(R, 1000, 'Trơn|A', 52)).toBe(47000); /* 52 × 900 = 46.800 → 47.000 */
    expect(kPrice(R, 500, 'Trơn|A', 52)).toBe(47000);
    expect(kPrice(R, 1000, 'Răng|A', 25)).toBeNull();
  });
  it('báo dải chồng, bỏ trống, chưa gõ', () => {
    expect(kErr(R)).toEqual([]);
    expect(kErr([...R, { b: 'Trơn|A', f: 120, t: 125, how: 'soi', amt: 1 }])[0]).toMatch(/chồng nhau/);
    expect(kErr([{ b: 'X', f: 20, t: 29, how: 'soi', amt: 1 }, { b: 'X', f: 35, t: 40, how: 'soi', amt: 1 }])[0]).toMatch(/bỏ trống số 30–34/);
    expect(kErr([{ b: 'X', f: 0, t: 0, how: 'soi', amt: 0 }])[0]).toMatch(/chưa gõ/);
  });
  it('xem trước + áp: loại mới, đổi giá, giá riêng không bị đè', () => {
    const p = P(), v = kPlan(p);
    expect(v.nw.length).toBe(11 + 90 - 2 + 10);
    expect(v.ch).toEqual(['Trơn-A-53']);
    expect(v.own).toEqual(['Trơn-A-52']);
    kApply(p, false);
    expect(p.variants!.price['Trơn-A-52']).toBe(50000);
    expect(p.variants!.price['Trơn-A-53']).toBe(48000);
    expect(p.variants!.stock['Răng-B-20']).toBe(0);
    kApply(p, true);
    expect(p.variants!.price['Trơn-A-52']).toBe(47000);
    expect(p.variants!.ov!['Trơn-A-52'].po).toBeUndefined();
  });
  it('chia mỗi 10 · dán bảng giá NCC', () => {
    expect(kSplit({ b: 'X', f: 31, t: 58, how: 'so', amt: 900 }).map((r) => `${r.f}-${r.t}`)).toEqual(['31-39', '40-49', '50-58']);
    const r = kParse(P(), 'Răng B 20-29 42000\nrăng b 40-109 1400/số\nRăng X 20-29 1000', ['Trơn|A', 'Răng|B']);
    expect(r.ok).toEqual([{ b: 'Răng|B', f: 20, t: 29, how: 'soi', amt: 42000 }, { b: 'Răng|B', f: 40, t: 109, how: 'so', amt: 1400 }]);
    expect(r.bad.length).toBe(1);
  });
});

describe('KX xếp nhánh', () => {
  it('theo thứ tự giá trị nhánh ở Khai loại rồi Từ số; trả vị trí mới từng dòng cũ; đã gọn → null; nhánh lạ xuống cuối', () => {
    const E = P([R[2], { b: 'Xx|A', f: 1, t: 5, how: 'soi', amt: 1 }, R[1], R[0]]), rows = E.variants!.attrs[2].kh!.rows;
    expect(kSort(E)).toEqual([2, 3, 1, 0]);
    expect(rows.map((r) => r.b + ':' + r.f)).toEqual(['Trơn|A:20', 'Trơn|A:31', 'Răng|B:20', 'Xx|A:1']);
    expect(kSort(E)).toBeNull();
    const N = P([]); expect(kSort(N)).toBeNull();
  });
});
