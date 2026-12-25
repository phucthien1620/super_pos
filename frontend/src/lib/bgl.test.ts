/* GMH-1 + BGL-1: chọn giá báo giá cho dòng giỏ · nhãn ô hàng · giá cũ theo người mua hộ */
import { describe, expect, it } from 'vitest';
import { bqNote, bqSend, decide, gridTags, hitsOf, mkBq, pmOf, pmPick, telStats, want } from './bgl';
import type { Doc } from './docs';
import type { Customer } from './types';

const doc = (no: string, cid: string, price: number, o: Partial<Doc> = {}): Doc => ({ no, kind: 'quote', cid, staff: 'Tuấn', madeOff: 0, expOff: 1, status: 'Đã gửi', ver: 1,
  lines: [{ pid: 'ong', vid: null, unit: 'cây', qty: 20, price }], ...o });
const tel = (no: string, price: number, o: Partial<Doc> = {}) => doc(no, '', price, { tel: { p3: '123', note: 'hẻm 5', at: '09:15' }, ...o });
const L = { pid: 'ong', vid: null, unit: 'cây' };

describe('BGL-1 chọn giá báo', () => {
  it('BG có tên còn hạn đúng ĐVT → tự lấy; khách đã nhận diện thì bỏ qua BG ĐT', () => {
    const d = decide(hitsOf([tel('BG2', 110000), doc('BG1', 'A', 120000)], ['A'], L));
    expect(d.t).toBe('auto');
    expect(d.t === 'auto' && d.h.d.no).toBe('BG1');
  });
  it('BG ĐT → hỏi; khách khác không thấy BG có tên của người khác', () => {
    const hs = hitsOf([tel('BG2', 110000), doc('BG1', 'B', 120000)], ['A'], L);
    expect(hs.map((h) => h.d.no)).toEqual(['BG2']);
    expect(decide(hs).t).toBe('ask');
  });
  it('R11: BG của A và B khác giá → hỏi; hết hạn / khác ĐVT → ghi chú', () => {
    expect(decide(hitsOf([doc('BG1', 'A', 120000), doc('BG3', 'B', 118000)], ['A', 'B'], L)).t).toBe('ask');
    const ex = decide(hitsOf([doc('BG1', 'A', 120000, { expOff: -1 })], ['A'], L));
    expect(ex.t === 'note' && mkBq(ex.h)).toMatchObject({ exp: true });
    const ref = decide(hitsOf([doc('BG1', 'A', 120000)], ['A'], { ...L, unit: 'mét' }));
    expect(ref.t === 'note' && mkBq(ref.h)).toMatchObject({ ref: true });
    expect(hitsOf([doc('BG1', 'A', 1, { expOff: -4 })], ['A'], L)).toEqual([]); /* quá 3 ngày: thôi hiện */
    expect(hitsOf([doc('BG1', 'A', 1, { status: 'Chốt toàn phần' })], ['A'], L)).toEqual([]);
  });
  it('R4: giá giỏ tính thật thấp hơn giá báo → lấy giá nay; hết hạn chưa duyệt / tham khảo → không áp', () => {
    const bq = { no: 'BG1', i: 0, p: 120000, q: 20, w: 'BG1' };
    expect(want({ bq }, 125000)).toBe(120000);
    expect(want({ bq }, 115000)).toBeNull();
    expect(want({ bq: { ...bq, exp: true } }, 125000)).toBeUndefined();
    expect(want({ bq: { ...bq, exp: true, keep: true } }, 125000)).toBe(120000);
    expect(want({ bq: { ...bq, ref: true } }, 125000)).toBeUndefined();
    expect(bqNote({ bq, qty: 20, unit: 'cây' }, 115000, 'Thợ')).toBe('giá Thợ nay 115.000 < giá báo 120.000 (BG1) · lấy giá nay');
    expect(bqNote({ bq: { ...bq, n: 'khách nói 110.000' }, qty: 25, unit: 'cây' }, 125000, 'Lẻ')).toBe('giá theo BG1 · 120.000 · báo cho SL 20 · khách nói 110.000');
    expect(bqSend({ bq: { ...bq, n: 'x' } })).toEqual({ bq: 'BG1', bqi: 0, bqn: 'x' });
    expect(bqSend({ bq: { ...bq, exp: true } })).toEqual({});
  });
  it('W3 nhãn ô hàng: BG có tên ghi giá > BG ĐT (không giá) > hết hạn; thống kê ĐT', () => {
    const ds = [tel('BG2', 110000), doc('BG1', 'A', 120000), doc('BG4', 'A', 1, { expOff: -2, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, price: 1 }] })];
    expect(gridTags(ds, ['A']).get('ong')).toEqual({ k: 'own', p: 120000 });
    expect(gridTags(ds, []).get('ong')).toEqual({ k: 'tel' });
    expect(gridTags(ds, ['A']).get('keo')).toEqual({ k: 'exp' });
    expect(telStats([...ds, tel('BG5', 1, { status: 'Chốt một phần' })])).toEqual({ n: 2, won: 1 });
  });
});

describe('GMH-1 giá cũ theo người mua hộ', () => {
  const k = 'ong||cây';
  const A = { id: 'A', type: 'than', pm: { [k]: [{ p: 125000, d: '02/11', q: 1, at: '2026-11-02' }], ['h|' + k]: [{ p: 120000, d: '12/11', q: 40, at: '2026-11-12', cho: 'Cty X', ch: 'X' }] } } as unknown as Customer;
  const X = { id: 'X', type: 'than', pm: { [k]: [{ p: 130000, d: '13/11', q: 1, at: '2026-11-13' }, { p: 120000, d: '12/11', q: 40, at: '2026-11-12', b: 'A' }] } } as unknown as Customer;
  it('cặp A → X đứng đầu; A tự mua: giá chính A; chưa tự mua: giá mua hộ kèm cho X', () => {
    expect(pmOf(X, A, k)[0].p).toBe(120000);
    expect(pmOf(X, null, k)[0].p).toBe(130000);
    expect(pmOf(A, null, k)[0].p).toBe(125000);
    expect(pmOf({ ...A, pm: { ['h|' + k]: A.pm!['h|' + k] } } as Customer, null, k)[0].cho).toBe('Cty X');
  });
  it('lọc Mua cho: tất cả theo ngày · chính · cho X', () => {
    expect(pmPick(A, k, '').map((x) => x.p)).toEqual([120000, 125000]);
    expect(pmPick(A, k, 'self').map((x) => x.p)).toEqual([125000]);
    expect(pmPick(A, k, 'X').map((x) => x.p)).toEqual([120000]);
  });
});
