import { describe, expect, it } from 'vitest';
import { byId, hist0 } from '../data/mock';
import { retCalc, retPack } from './ret';

const h = hist0.find((x) => x.no === '25091512')!;
describe('P22 đổi / trả theo giá đã bán', () => {
  it('trả 1 / 3 lon keo: giá hôm nay lên vẫn hoàn như lúc bán', () => {
    const a = retCalc(h, [0, 1]).total, keo = byId('keo'), b0 = keo.base;
    keo.base = b0 + 5000; const b = retCalc(h, [0, 1]).total; keo.base = b0;
    expect(a).toBeGreaterThan(0); expect(b).toBe(a);
  });
  it('trả hết dòng: hoàn đúng tiền đã bán', () => { expect(retCalc(h, [10, 0]).total).toBe(342000); });
  it('gói phiếu trả: chỉ dòng có trả', () => {
    const r = retPack(h, [0, 2], 'Đổi ý', 'kho');
    expect(r.rows).toHaveLength(1); expect(r.rows[0]).toMatchObject({ pid: 'keo', qty: 2 }); expect(r.total).toBe(retCalc(h, [0, 2]).total);
  });
});
