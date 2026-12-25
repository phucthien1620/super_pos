import { describe, expect, it } from 'vitest';
import { walk, customers } from '../data/mock';
import { apvOk, billCost, botOf, botTargets, calc, discOf, kmOf, lvKey, ruleTxt, support, totals } from './pricing';
import type { Bill } from './types';

const bill = (lines: Bill['lines'], over: Partial<Bill> = {}): Bill => ({
  id: 1, no: 1, lines, cust: walk, group: null, held: false, walkName: '', walkPhone: '',
  discount: { type: 'vnd', val: 0 }, delivery: { on: false, name: '', phone: '', addr: '', note: '', driver: 'd1', fee: 0, feeBy: 'Khách', cod: false }, usePoints: false,
  note: '', noteOpts: { bill: true, pick: true }, read: {}, ...over,
});
const ln = (pid: string, unit: string, qty: number, vid: string | null = null, override: number | null = null) =>
  ({ key: 0, pid, vid, unit, qty, override, approved: false, note: '' });

describe('calc', () => {
  it('giá nhóm khách theo hệ số (Thợ 95%)', () => {
    expect(calc(ln('keo', 'lon', 2), 'Thợ')).toMatchObject({ unitPrice: 22800, total: 45600, rule: 'Nhóm giá Thợ' });
  });
  it('Luật 1: đơn vị phụ có giá cố định', () => {
    expect(calc(ln('oc', 'bịch', 2), 'Lẻ')).toMatchObject({ total: 120000, rule: 'Luật 1 · giá bịch', isMain: false, mainPrice: 600 });
  });
  it('Luật 2: bậc thang theo số lượng', () => {
    expect(calc(ln('bang', 'cuộn', 10), 'Thợ')).toMatchObject({ unitPrice: 5000, rule: 'Luật 2 · Thợ ≥ 10 cuộn' });
    expect(calc(ln('bang', 'cuộn', 9), 'Thợ').rule).toBe('Nhóm giá Thợ');
  });
  it('POS-5: giá gói không tự áp; gợi ý → bấm áp (pk) mới tính gói', async () => {
    /* 75 cây = 1 thùng (60) + 1 bó (10) + 5 cây lẻ; Lát V: gói theo giá loại Ø21/1.6 38.000 × hệ số − % (thùng −14,5%, bó −10,5%) */
    const { packHint } = await import('./pricing');
    expect(calc(ln('ong', 'cây', 75, '21-1.6'), 'Lẻ').total).toBe(75 * 38000);
    const h = packHint(ln('ong', 'cây', 75, '21-1.6'), 'Lẻ');
    expect(h).toMatchObject({ parts: '1 thùng + 1 bó + 5 cây', lab: '1 thùng + 1 bó + 5 cây', un: 'thùng', w: null, save: 75 * 38000 - (1949400 + 340100 + 5 * 38000) });
    expect(h!.tip).toBe('Giá thùng 1.949.400đ ≈ 32.490đ/cây · lẻ 38.000đ/cây'); /* POS-5b: rê / Tab hiện giá tương đương */
    const r = calc({ ...ln('ong', 'cây', 75, '21-1.6'), pk: true }, 'Lẻ');
    expect(r.rule).toBe('Giá sỉ theo gói · 1 thùng + 1 bó + 5 cây');
    expect(r.total).toBe(1949400 + 340100 + 5 * 38000);
    expect(packHint(ln('ong', 'cây', 9, '21-1.6'), 'Lẻ')).toBeNull(); /* chưa đủ một bó */
    expect(calc(ln('ong', 'thùng', 1, '90-1.6'), 'Lẻ').total).toBe(13568900); /* Ø90: 264.500 × 60 −14,5% (trước: 1.950.000 như Ø21) */
  });
  it('POS-5b: đơn vị "Cân" (kg) → đổi cả dòng sang kg ước tính, không tách "kg + m"; dòng kg tính theo mét đã cắt', async () => {
    const { packHint } = await import('./pricing');
    const { byId } = await import('../data/mock');
    const p = byId('day'), u0 = p.units;
    p.units = [{ n: 'm', f: 1 }, { n: 'kg', f: 5, fixed: 40000, w: true }]; /* 1 kg = 5 m, 40.000đ/kg = 8.000đ/m < 9.500đ/m */
    try {
      const h = packHint(ln('day', 'm', 42), 'Lẻ')!;
      expect(h).toMatchObject({ lab: '≈ 8,4 kg', un: 'kg', w: { n: 'kg', q: 8.4 }, save: 42 * 9500 - 8.4 * 40000 });
      expect(h.tip).toBe('Giá kg 40.000đ ≈ 8.000đ/m · lẻ 9.500đ/m');
      expect(packHint(ln('day', 'm', 4), 'Lẻ')).toBeNull(); /* chưa đủ 1 kg */
      const k = { ...ln('day', 'kg', 8.6), wm: 42 };
      expect(calc(k, 'Lẻ')).toMatchObject({ total: 8.6 * 40000, qtyBase: 42 });
      expect(packHint(k, 'Lẻ')).toBeNull(); /* đã ở kg: nút là "Về giá m" */
    } finally { p.units = u0; }
  });
  it('dưới giá sàn và bán âm kho', () => {
    expect(calc(ln('keo', 'lon', 1, null, 15000), 'Lẻ').below).toBe(true);
    expect(calc(ln('van', 'cái', 2), 'Lẻ')).toMatchObject({ neg: true, short: 2 });
  });
});

describe('totals', () => {
  it('giảm giá %, đổi điểm, phí giao khách chịu', () => {
    const b = bill([ln('keo', 'lon', 10)], { cust: customers[0], group: 'Lẻ', discount: { type: 'pct', val: 10 }, usePoints: true, delivery: { on: true, name: '', phone: '', addr: '', note: '', driver: 'd1', fee: 40000, feeBy: 'Khách', cod: false } });
    expect(totals(b)).toEqual({ sub: 240000, km: 0, disc: 24000, pts: 34000, pmh: 0, fee: 40000, dep: 0, grand: 222000, ret: 0 });
    expect(totals({ ...b, src: { no: 'DH-0003', kind: 'order', dep: 500000, exp: false } })).toMatchObject({ dep: 222000, grand: 0 });
  });
  it('KM-1: KM dòng trừ vào tiền hàng (sub = sau KM), giảm % bill tính trên tiền sau KM; giá bán giữ', () => {
    const l = { ...ln('keo', 'lon', 4), km: { k: 'n' as const, x: 1, w: 'Khách quen' } }, b = bill([l], { discount: { type: 'pct', val: 10 } });
    expect(calc(l, 'Lẻ').total).toBe(96000);
    expect(kmOf(l, 'Lẻ')).toBe(24000);
    expect(totals(b)).toMatchObject({ sub: 72000, km: 24000, disc: 7200, grand: 64800 });
    expect(kmOf({ ...l, km: { k: 'pct', x: 150, w: 'x' } }, 'Lẻ')).toBe(96000); /* % tối đa 100 */
    expect(kmOf({ ...l, km: { k: 'vnd', x: 200000, w: 'x' } }, 'Lẻ')).toBe(96000); /* không quá tiền dòng */
    expect(kmOf({ ...l, km: { k: 'all', x: 0, w: 'x' } }, 'Lẻ')).toBe(96000);
  });
  it('giảm giá không vượt tạm tính', () => {
    expect(discOf(1000, { type: 'vnd', val: 5000 })).toBe(1000);
  });
});

describe('Bớt lẻ', () => {
  it('tự bớt số lẻ dưới mức cửa hàng; hoàn tiền / 0 giữ nguyên', () => {
    expect([botOf(200800, 1000), botOf(200800, 500), botOf(200800, 0), botOf(200000, 1000), botOf(-1800, 1000), botOf(0, 1000)]).toEqual([200000, 200500, 200800, 200000, -1800, 0]);
  });
  it('Bớt nhanh: mốc tròn thấp hơn, bớt tối đa 10% hoặc 10.000đ, tối đa 2 nút', () => {
    expect(botTargets(45000)).toEqual([40000]);
    expect(botTargets(727000)).toEqual([725000, 720000]);
    expect(botTargets(1234000)).toEqual([1230000, 1200000]);
    expect(botTargets(40000)).toEqual([]); /* đã tròn: không có nút bớt nhanh */
  });
});

describe('billCost', () => {
  const d = { on: true, name: '', phone: '', addr: '', note: '', fee: 40000, cod: false };
  it('nhân viên giao, khách chịu phí: cửa hàng giữ phí', () => {
    const b = bill([ln('keo', 'lon', 10)], { delivery: { ...d, driver: 'd1', feeBy: 'Khách' } });
    expect(billCost(b)).toMatchObject({ cost: 173000, feeIn: 40000, feeOut: 0, prof: 240000 + 40000 - 173000 });
  });
  it('xe ngoài, cửa hàng chịu phí: trừ phí trả xe', () => {
    const b = bill([ln('keo', 'lon', 10)], { delivery: { ...d, driver: 'd2', feeBy: 'Cửa hàng' } });
    expect(billCost(b)).toMatchObject({ feeIn: 0, feeOut: 40000, prof: 240000 - 40000 - 173000 });
  });
});

describe('support (PMM-05/06)', () => {
  const tung = customers.find((c) => c.id === 'c1')!;
  it('giữ tỷ suất lần bán trước theo vốn hiện tại, làm tròn lên 100đ', () => {
    /* ống Ø21/1.6: bán 35.000, vốn lúc đó 25.300 → tỷ suất 27,7%; vốn nay 38.000×0,7 = 26.600 → 26.600/(1−0,2771) = 36.797 → 36.800 */
    const s = support(tung, { pid: 'ong', vid: '21-1.6', unit: 'cây' }, 'Thợ');
    expect(s.t?.p).toBe(35000);
    expect(s.cost).toBe(26600);
    expect(s.sug).toBe(36800);
    expect(s.sugD).toBe(36300); /* giữ số tiền lãi: 26.600 + 9.700 */
    expect(s.loss).toBe(false);
    expect(Math.round(s.chg * 1000)).toBe(51); /* vốn +5,1% */
  });
  it('khách chưa mua: dùng tỷ suất niêm yết; khách lẻ không có lịch sử', () => {
    const s = support(walk, { pid: 'keo', vid: null, unit: 'lon' }, 'Lẻ');
    expect(s.t).toBeNull();
    expect(s.sug).toBe(24000);
  });
});

describe('Dòng giỏ v3 · ruleTxt: luật giá ghi đủ chữ, lấy từ chuỗi luật', () => {
  it('mỗi luật một chữ, đơn vị / mốc lấy từ luật', () => {
    const t = (r: string, g = 'Thợ', fb = false) => ruleTxt(r, g, fb);
    expect(t('Giá sửa tay').txt).toBe('Giá sửa tay');
    expect(t('Giá chốt theo phiếu').txt).toBe('Giá theo phiếu');
    expect(t('Luật 2 · Thợ ≥ 10 cuộn −5% · Thợ').txt).toBe('Bậc ≥ 10 cuộn');
    expect(t('Giá lượng nhỏ · theo giá 1 xị (bằng ½ lít)').txt).toBe('Lượng nhỏ: theo giá 1 xị (bằng ½ lít)'); /* POS-6: giữ phần trần */
    expect(t('Luật 1 · giá bó · Thợ').txt).toBe('Giá bó');
    expect(t('Giá sỉ theo gói · 1 bó + 2 cây').txt).toBe('Giá sỉ theo gói · 1 bó + 2 cây');
    expect(t('Đong lẻ theo giá lít').txt).toBe('Đong lẻ theo giá lít');
    expect(t('Nhóm giá Thợ')).toEqual({ txt: '', warn: '' });
  });
  it('chưa có giá nhóm → cảnh báo, kể cả khi bậc thang ghi đè chữ luật', () => {
    expect(ruleTxt('Chưa có giá Thợ → giá lẻ', 'Thợ').warn).toBe('⚠ Chưa có giá Thợ → giá lẻ');
    expect(ruleTxt('Luật 1 · giá bó · Chưa có giá Đại lý cho bó → giá lẻ', 'Đại lý')).toEqual({ txt: 'Giá bó', warn: '⚠ Chưa có giá Đại lý cho bó → giá lẻ' });
    expect(ruleTxt('Luật 2 · Lẻ ≥ 10 m', 'Thợ', true)).toEqual({ txt: 'Bậc ≥ 10 m', warn: '⚠ Chưa có giá Thợ → giá lẻ' });
  });
});

describe('đơn vị phụ hệ số < 1 (lạng = 0,1 kg) có giá gõ riêng', () => {
  const base = { id: 'x', code: 'X', name: 'X', cat: 'c', units: [{ n: 'kg', f: 1 }], base: 100000 } as unknown as import('./types').Product;
  it('hàng thường: giá cố định của lạng dùng được, không ép về 100.000 × 0,1', async () => {
    const { unitFixed } = await import('./pricing');
    const p = { ...base, units: [{ n: 'kg', f: 1 }, { n: 'lạng', f: 0.1, fixed: 12000 }] } as typeof base;
    expect(unitFixed(p, p.units[1], 'Lẻ', null)).toBe(12000);
    expect(unitFixed(p, p.units[0], 'Lẻ', null)).toBe(0); /* đơn vị chính: không có giá đơn vị riêng */
  });
  it('hàng nhiều loại: giá gõ ở ô Lẻ của lạng (ugp) dùng được', async () => {
    const { unitFixed } = await import('./pricing');
    const p = { ...base, units: [{ n: 'kg', f: 1 }, { n: 'lạng', f: 0.5 }],
      variants: { attrs: [{ label: 'Loại', values: ['A'] }], price: { A: 100000 }, stock: { A: 1 }, ov: { A: { ugp: { lạng: { Lẻ: 55000 } } } } } } as unknown as typeof base;
    expect(unitFixed(p, p.units[1], 'Lẻ', 'A')).toBe(55000);
  });
});

/* T5 · POS-10 duyệt theo mức */
describe('T5 duyệt theo mức', () => {
  it('giữ ≥ mức đã duyệt không hỏi lại, hạ thấp hơn hỏi lại, chưa duyệt luôn hỏi', () => {
    expect(apvOk({ approved: true, apv: 20000 }, 21000)).toBe(true);
    expect(apvOk({ approved: true, apv: 20000 }, 20000)).toBe(true);
    expect(apvOk({ approved: true, apv: 20000 }, 19999)).toBe(false);
    expect(apvOk({ approved: false, apv: 20000 }, 21000)).toBe(false);
    expect(apvOk({ approved: true }, 21000)).toBe(false);
  });
  it('khoá dòng như máy chủ: hàng|loại|đơn vị', () => {
    expect(lvKey({ pid: 'keo', vid: null, unit: 'lon' })).toBe('keo||lon');
    expect(lvKey({ pid: 'ong', vid: '21-1.6', unit: 'cây' })).toBe('ong|21-1.6|cây');
  });
});

describe('UD-1 đợt 2 phiếu mua hàng', () => {
  it('trừ vào tiền hàng, không quá tiền hàng (như máy chủ)', () => {
    const b = bill([ln('keo', 'lon', 10)]), s = totals(b).sub;
    expect(totals({ ...b, pmh: { code: 'PMH1', v: 10000 } }).grand).toBe(s - 10000);
    expect(totals({ ...b, pmh: { code: 'PMH1', v: s + 50000 } })).toMatchObject({ pmh: s, grand: 0 });
  });
});
