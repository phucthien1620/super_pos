import { describe, expect, it } from 'vitest';
import { addLoai, askLoai, buildA, buildB, common, factor, fixName, guess, mockSug, plan, preview } from './merge';
import { gpOf } from './pricing';
import type { Product } from './types';

const P = (o: Partial<Product>) => ({ id: 'x', code: 'X', name: '', alias: '', spec: '', cat: 'c', barcode: '', brand: '', base: 0, floor: 0, stock: 0, units: [{ n: 'cây', f: 1 }],
  saleUnit: 'cây', buyUnit: 'cây', warranty: '', costR: 0.7, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', ...o }) as Product;
const ONG = P({ id: 'ong', name: 'Ống PVC Bình Minh', units: [{ n: 'cây', f: 1 }, { n: 'bó', f: 10 }],
  variants: { attrs: [{ key: 'phi', label: 'Ø', values: ['21', '27'] }, { key: 'day', label: 'Dày', values: ['1.6', '1.8'] }], price: { '21-1.6': 38000, '27-1.8': 52000 }, stock: { '21-1.6': 64, '27-1.8': 40 } } });

describe('Gộp hàng', () => {
  it('đoán loại đích từ tên: số lần lượt, ưu tiên giá trị có sẵn, "dày 2" → 2.0', () => {
    expect(guess(P({ name: 'Ống BM phi 27 dày 2.0' }), ONG)).toEqual(['27', '2.0']);
    expect(guess(P({ name: 'Ống Bình Minh 27x2' }), ONG)).toEqual(['27', '2.0']);
    expect(guess(P({ name: 'Ống BM 21 dày 1,6' }), ONG)).toEqual(['21', '1.6']);
    expect(guess(P({ name: 'Ống BM', spec: 'phi 34 dày 1.8' }), ONG)).toEqual(['34', '1.8']);
  });
  it('hệ số đơn vị: cùng đơn vị gốc = 1, đích có đơn vị phụ cùng tên = hệ số, không có = chặn', () => {
    expect(factor(P({}), ONG)).toBe(1);
    expect(factor(P({ units: [{ n: 'bó', f: 1 }] }), ONG)).toBe(10);
    expect(factor(P({ units: [{ n: 'hộp', f: 1 }] }), ONG)).toBeNull();
  });
  it('bảng khớp: loại mới / có sẵn, giá trị mới, trùng loại, chặn', () => {
    const s = [P({ id: 'a', name: 'a' }), P({ id: 'b', name: 'b' }), P({ id: 'c', name: 'c' }), P({ id: 'd', name: 'd', units: [{ n: 'hộp', f: 1 }] })];
    const r = plan('A', s, ONG, { a: '27-2.0', b: '27-2.0', c: '21-1.6', d: '34-' }, '');
    expect(r[0].has).toBe(false); expect(r[0].neu).toEqual(['Dày 2.0']);
    expect(r[1].iss[0][0]).toBe('trùng');
    expect(r[2].has && r[2].hasSt === 64).toBe(true);
    expect(r[3].iss.map((x) => x[1]).join()).toMatch(/chưa đủ giá trị loại.*đơn vị "hộp"/);
  });
  it('dựng hồ sơ A: thêm giá trị + loại mới (giá nguồn), loại có sẵn đổi giá khi chọn "lấy giá nguồn"', () => {
    const d = buildA(ONG, [P({ id: 'a', base: 61000 }), P({ id: 'c', base: 39000 })], { a: '27-2.0', c: '21-1.6' }, { c: true });
    expect(d.variants!.attrs[1].values).toEqual(['1.6', '1.8', '2.0']);
    expect(d.variants!.price).toEqual({ '21-1.6': 39000, '27-1.8': 52000, '27-2.0': 61000 });
    expect(ONG.variants!.price['21-1.6']).toBe(38000); /* không sửa hàng gốc */
  });
  it('B: tên chung + giá trị riêng', () => {
    const s = [P({ id: 'b0', name: 'Bạc đạn 6200', base: 21000 }), P({ id: 'b1', name: 'Bạc đạn 6201', base: 23000 })], c = common(s);
    expect(c.name).toBe('Bạc đạn'); expect(c.rest(s[1])).toBe('6201');
    const d = buildB(s, 'Bạc đạn 62xx', 'Mã', { b0: '6200', b1: '6201' });
    expect(d.variants!.attrs[0]).toEqual({ key: 'ma', label: 'Mã', values: ['6200', '6201'] });
    expect(d.variants!.price).toEqual({ 6200: 21000, 6201: 23000 });
  });
});

describe('GHX-1 gộp nhiều thuộc tính · giá nhóm · xem trước', () => {
  const s = [P({ id: 'x0', name: 'Ống X Ø21 dày 1.6', base: 18500, stock: 40, costFix: 14000, gp: { 'Thợ': { p: 17500 } } }),
    P({ id: 'x1', name: 'Ống X Ø21 dày 1.8', base: 21000, stock: 25, costFix: 16000, gp: { 'Thợ': { p: 20000 } } }),
    P({ id: 'x2', name: 'Ống X Ø27 dày 1.6', base: 26000, stock: 30, costFix: 20000 }), P({ id: 'x3', name: 'Ống X Ø27 day 1,6', base: 25000, stock: 5, costFix: 18000 })];
  const v = { x0: 'Ø21-1.6', x1: 'Ø21-1.8', x2: 'Ø27-1.6', x3: 'Ø27-1.6' };
  it('B hai thuộc tính: loại = tổ hợp, giá trị theo cột; cùng loại lấy giá hàng nhiều tồn / hàng đã chọn', () => {
    const d = buildB(s, 'Ống X', ['Đường kính', 'Độ dày'], v);
    expect(d.variants!.attrs.map((a) => [a.label, a.values])).toEqual([['Đường kính', ['Ø21', 'Ø27']], ['Độ dày', ['1.6', '1.8']]]);
    expect(d.variants!.price).toEqual({ 'Ø21-1.6': 18500, 'Ø21-1.8': 21000, 'Ø27-1.6': 26000 });
    expect(buildB(s, 'Ống X', ['Đường kính', 'Độ dày'], v, false, { 'Ø27-1.6': 'x3' }).variants!.price['Ø27-1.6']).toBe(25000);
    expect(plan('B', s, null, { ...v, x3: 'Ø27' }, '', ['Đường kính', 'Độ dày'])[3].iss.map((i) => i[1])).toContain('chưa đủ giá trị loại');
  });
  it('D1: giá nhóm cố định của từng hàng nguồn giữ đúng ở loại (trước đây ra giá theo hệ số)', () => {
    const d = buildB(s, 'Ống X', ['Đường kính', 'Độ dày'], v);
    expect(gpOf(d, 'Ø21-1.6', 'Thợ')).toBe(17500);
    expect(gpOf(d, 'Ø21-1.8', 'Thợ')).toBe(20000);
    expect(gpOf(d, 'Ø27-1.6', 'Thợ')).toBe(gpOf(s[2], null, 'Thợ'));
  });
  it('xem trước: tồn trước → chuyển → sau, vốn bình quân, đối soát tồn / giá trị vốn, tồn máy này khác máy chủ', () => {
    const d = buildB(s, 'Ống X', ['Đường kính', 'Độ dày'], v), pv = preview('B', s, null, d, v, '', { x0: 40, x1: 25, x2: 30, x3: 4 });
    const r = pv.rows.find((x) => x.k === 'Ø27-1.6')!;
    expect([r.before, r.add, r.after, r.srcs]).toEqual([0, 34, 34, ['x2', 'x3']]);
    expect(Math.round(r.ca!)).toBe(Math.round((30 * 20000 + 4 * 18000) / 34));
    expect(pv.srcQ).toBe(pv.moved); expect(Math.abs(pv.vb - pv.va)).toBeLessThan(1);
    expect(pv.stale).toEqual([{ pid: 'x3', here: 5, srv: 4 }]);
  });
});

describe('G2 gợi ý sắp xếp (bản dữ liệu giả)', () => {
  it('chuẩn cách viết: phi / D → Ø, 1,6 → 1.6, khóa → khoá', () => {
    expect(fixName('Ống BM phi 21x1,6')).toBe('Ống BM Ø21x1.6');
    expect(fixName('Co D27 Tiền Phong')).toBe('Co Ø27 Tiền Phong');
    expect(fixName('Khóa nước Dekko')).toBe('Khoá nước Dekko');
  });
  it('A vào hàng nhiều loại · B hàng nhiều loại mới · C nghi trùng · chuẩn cách viết (hàng trong gợi ý gộp không đổi tên)', () => {
    const ps = [ONG, P({ id: 'l1', name: 'Ống BM phi 27 dày 2.0' }), P({ id: 'l2', name: 'Ống Bình Minh 21x1.6' }), P({ id: 'b1', name: 'Bạc đạn 6201' }), P({ id: 'b2', name: 'Bạc đạn 6202' }),
      P({ id: 'k1', name: 'Keo dán ống' }), P({ id: 'k2', name: 'Keo dán ống PVC' }), P({ id: 'c1', name: 'Co D21 Tiền Phong' })];
    const s = mockSug(ps).sug, by = (t: string) => s.find((x) => x.t === t)!;
    expect(by('A')).toMatchObject({ tgt: 'ong', ids: ['ong', 'l1', 'l2'] });
    expect(by('B')).toMatchObject({ ids: ['b1', 'b2'], name: 'Bạc đạn', vals: { b1: '6201', b2: '6202' } });
    expect(by('C')).toMatchObject({ ids: ['k1', 'k2'], keep: 'k1' });
    expect(by('ren').ren).toEqual([{ id: 'c1', old: 'Co D21 Tiền Phong', new: 'Co Ø21 Tiền Phong' }]);
  });
});

describe('G3 hỏi khi tạo hàng mới', () => {
  it('tên giống hàng nhiều loại + đoán đủ thuộc tính → loại mới / có sẵn; thiếu số đo hoặc tên khác → không hỏi', () => {
    { /* danh mục mẫu: Ống PVC Bình Minh (Ø × Dày) có sẵn Ø34/1.8 */
      expect(askLoai('ống bm phi 114 dày 1.8')).toMatchObject({ p: { id: 'ong' }, k: '114-1.8', has: false });
      expect(askLoai('ống bm phi 34 dày 1.8')).toMatchObject({ k: '34-1.8', has: true });
      expect(askLoai('Ống Bình Minh 21 dày 1.6')).toMatchObject({ k: '21-1.6', has: true });
      expect(askLoai('ống bm phi 34')).toBeNull();
      expect(askLoai('ống bm phi 1210 dày 1.8')).toMatchObject({ k: '1210-1.8', has: false }); /* cỡ 4 chữ số: chữ "phi" không tính vào tên */
      expect(askLoai('ống Tiền Phong 34 dày 1.8')).toBeNull();
      const t = structuredClone(ONG); addLoai(t, '34-1.8', 0);
      expect(t.variants!.attrs[0].values).toContain('34'); expect(t.variants!.price['34-1.8']).toBe(0); expect(t.variants!.stock['34-1.8']).toBe(0);
    }
  });
});
