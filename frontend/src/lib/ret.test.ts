import { describe, expect, it } from 'vitest';
import { byId, hist0 } from '../data/mock';
import { chiaHoan, intoWhy, retCalc, retPack } from './ret';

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

describe('TRG-1 đổi vào bill đang mở', () => {
  const walk = { id: 'walk', type: 'walk', name: 'Khách mua nhanh' }, x = { id: h.cid, type: 'than', name: 'X' }, y = { id: 'khac', type: 'than', name: 'Anh Y' };
  it('DTR-1: trừ số chưa thu trước, phần dư mới hoàn', () => {
    const c = (left: number, max = 72000) => ({ no: 'PG1', st: 'cho', how: 'lay', left, max });
    expect(chiaHoan(24000)).toEqual({ tru: 0, hoan: 24000 });
    expect(chiaHoan(24000, c(0))).toEqual({ tru: 0, hoan: 24000 });
    expect(chiaHoan(24000, c(72000))).toEqual({ tru: 24000, hoan: 0 });
    expect(chiaHoan(48000, c(42000))).toEqual({ tru: 42000, hoan: 6000 });
    expect(chiaHoan(72000, c(62000, 62000))).toEqual({ tru: 62000, hoan: 0 }); /* bill giảm 10.000: không hoàn khoản giảm */
  });
  const B = (o: object) => ({ no: 1, cust: walk, ...o }) as unknown as Parameters<typeof intoWhy>[0];
  it('cùng khách / khách mua nhanh: được', () => { expect(intoWhy(B({}), h)).toBe(''); expect(intoWhy(B({ cust: x }), h)).toBe(''); });
  it('khách khác, bill đặc biệt: chặn kèm lý do', () => {
    expect(intoWhy(B({ cust: y }), h)).toBe('B1 của khách khác (Anh Y)');
    expect(intoWhy(B({ ret: { hd: '9' } }), h)).toMatch(/trả hàng của HĐ 9/);
    expect(intoWhy(B({ pg: 'PG1' }), h)).toMatch(/sửa đơn giao PG1/);
    expect(intoWhy(B({ mk: { kind: 'quote' } }), h)).toMatch(/báo giá/);
    expect(intoWhy(B({ src: { no: 'DH1', kind: 'order' } }), h)).toMatch(/phiếu cọc DH1/);
    expect(intoWhy(B({ given0: { cash: 1 } }), h)).toMatch(/Khách đưa trước/);
    expect(intoWhy(B({ sc: { no: 'SC1' } }), h)).toMatch(/máy sửa SC1/);
  });
});
