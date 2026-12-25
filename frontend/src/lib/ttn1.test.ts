import { describe, expect, it } from 'vitest';
import { fromTt, netOf, ttOk, type PLine } from './pur';

const L = (x: Partial<PLine> = {}): PLine => ({ pid: 'keo', vid: null, unit: 'cái', qty: 7, price: 28000, dT: '%', dV: 0, upd: true, ...x });
describe('TTN-1 phiếu nhập gõ thành tiền', () => {
  it('có đơn giá NCC → CK dòng đ, chốt đúng thành tiền', () => {
    const l = { ...L(), ...fromTt(L(), 190000) };
    expect(l.dT).toBe('đ'); expect(l.price).toBe(28000); expect(Math.round(netOf(l) * 7)).toBe(190000); expect(ttOk(l)).toBe(true);
  });
  it('chưa có giá / thành tiền cao hơn → đơn giá tăng theo, CK 0', () => {
    expect(fromTt(L({ price: 0, qty: 20 }), 90000)).toMatchObject({ price: 4500, dV: 0, tt: 90000 });
    expect(fromTt(L(), 210000)).toMatchObject({ price: 30000, dV: 0 });
  });
  it('thành tiền không khớp giá → không nhận', () => expect(ttOk(L({ tt: 150000 }))).toBe(false));
});
