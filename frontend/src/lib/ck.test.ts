/* MH-5: "sau phiếu này" = kỳ này (máy chủ) + phiếu đang lập (bỏ hàng tặng giá 0, chia CK tổng) · việc cần làm */
import { describe, expect, it } from 'vitest';
import { after, ckDue, perRange, type CkProg } from './ck';
import { calc, type Draft, type PurState } from './pur';

const base = { id: 1, sid: 's1', name: 'Quý', per: 'q' as const, redo: false, byK: {}, off: false, done: [] as CkProg['done'], pv: { k: '2026-Q3', lbl: 'Quý 3/2026', left: -1, base: 0, amt: 0 } };
const tien: CkProg = { ...base, kind: 'tien', tiers: [{ at: 1000000, v: 1, u: '%' }, { at: 5000000, v: 2, u: '%' }], items: [],
  cu: { k: '2026-Q4', lbl: 'Quý 4/2026', left: 5, base: 3000000, amt: 30000, got: { at: 1000000, v: 1, u: '%' }, nx: { at: 5000000, v: 2, u: '%' }, need: 2000000 } };
const sl: CkProg = { ...base, id: 2, kind: 'sl', tiers: [], items: [{ pid: 'ong', unit: 'thùng', tiers: [{ at: 5, v: 300000, u: 'đ' }] }],
  cu: { k: '2026-Q4', lbl: 'Quý 4/2026', left: 30, base: 2, amt: 0, items: [{ pid: 'ong', nm: 'Ống', unit: 'thùng', qty: 2, money: 3000000, amt: 0, got: null, nx: { at: 5, v: 300000, u: 'đ' }, need: 3 }] } };
const ln = (qty: number, price: number, unit = 'thùng') => ({ pid: 'ong', vid: null, unit, qty, price, dT: '%' as const, dV: 0, upd: true });
const draft = (lines: Draft['lines'], dV = 0): Draft => ({ no: null, from: null, sid: 's1', inv: '', invD: '', ph: 0, note: '', lines, dT: '%', dV, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt', short: 'open' });

describe('MH-5 chiết khấu kỳ', () => {
  it('mốc tiền: cộng phiếu đang lập sau CK tổng, hàng tặng không tính → lên mốc 2%', () => {
    const e = draft([ln(2, 1250000), ln(1, 0)], 0), a = after(tien, e, calc(e));
    expect(a.now).toBe(3000000); expect(a.base).toBe(5500000); expect(a.got?.v).toBe(2); expect(a.amt).toBe(110000); expect(a.nx).toBeNull();
    const e2 = draft([ln(2, 1250000)], 10), b = after(tien, e2, calc(e2));
    expect(b.base).toBe(5250000);
  });
  it('mốc số lượng: quy về ĐVT mốc (60 cây = 1 thùng), đạt mốc thưởng đ cố định', () => {
    const e = draft([ln(2, 1500000), ln(60, 25000, 'cây')]), a = after(sl, e, calc(e));
    expect(a.items![0].qty).toBe(5); expect(a.items![0].amt).toBe(300000); expect(a.amt).toBe(300000);
  });
  it('việc cần làm: kỳ trước chưa chốt (> 0đ) · gần đạt (≤ 7 ngày, ≥ 80%) · chưa nhập mức', () => {
    const S = { ck: [{ ...tien, cu: { ...tien.cu, base: 4200000, need: 800000 }, pv: { ...tien.pv, amt: 50000, base: 5000000 } },
      { ...tien, id: 3, redo: true, cu: { ...tien.cu, miss: true }, pv: { ...tien.pv, amt: 0 } }] } as unknown as PurState;
    expect(ckDue(S).map((x) => x.t + x.p.id)).toEqual(['chot1', 'gan1', 'redo3']);
    S.ck![0].done = [{ k: '2026-Q3', base: 0, calc: 0, amt: 0, how: 'no', why: '', ref: '', by: 'Chủ', at: '' }];
    expect(ckDue(S).map((x) => x.t + x.p.id)).toEqual(['gan1', 'redo3']);
  });
  it('khoảng ngày kỳ', () => {
    expect(perRange('q', 0, new Date(2026, 10, 1))).toEqual(['2026-10-01', '2026-12-31']);
    expect(perRange('q', 1, new Date(2026, 1, 3))).toEqual(['2025-10-01', '2025-12-31']);
  });
});
