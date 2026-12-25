/* OFF-1 Đợt 2: giờ bán theo máy chủ, phần máy tự trừ, việc bị khoá */
import { describe, expect, it } from 'vitest';
import { byId, customers, products } from '../data/mock';
import { offNow, offSet } from './off';
import { tamOf, type Meta } from './offdb';
import { effApply, effOf, offAt, offWhy } from './offq';
import type { Bill, Line } from './types';

const L = (x: Partial<Line>): Line => ({ key: 1, pid: 'keo', vid: null, unit: byId('keo').units[0].n, qty: 1, override: null, approved: false, ...x }) as Line;
const B = (x: Partial<Bill>): Bill => ({ id: 1, no: 1, lines: [L({})], cust: customers[0], group: null, held: false, walkName: '', walkPhone: '', discount: { type: 'vnd', val: 0 }, usePoints: false, delivery: { on: false }, note: '', noteOpts: {}, read: {}, ...x }) as Bill;
const M = { at: Date.now(), srv: new Date().toISOString(), ban: true } as Meta;

describe('OFF-1 Đợt 2', () => {
  it('số tạm', () => { expect(tamOf(2, 7)).toBe('T2-0007'); expect(tamOf(12, 10000)).toBe('T12-10000'); });
  it('giờ bán bù lệch đồng hồ, không trước giờ chép', () => {
    const srv = '2026-12-20T02:00:00.000Z', at = Date.parse(srv) + 3 * 36e5; /* đồng hồ máy nhanh 3 giờ */
    expect(offAt({ at, srv }, at + 6e5)).toBe('2026-12-20T02:10:00.000Z');
    expect(offAt({ at, srv }, at - 9e9)).toBe(srv);
  });
  it('trừ tồn theo đơn vị gốc, cộng nợ', () => {
    const p = byId('keo'), u = p.units.at(-1)!, s0 = p.stock, c = customers.find((x) => x.type !== 'walk')!, d0 = c.debt;
    const e = effOf(B({ lines: [L({ unit: u.n, qty: 2 }), L({ key: 2, qty: 1 })] }), c.id, 50000, {}, {});
    expect(e.st).toEqual([['keo', null, 2 * u.f + 1]]);
    effApply(e);
    expect(byId('keo').stock).toBe(s0 - 2 * u.f - 1); expect(customers.find((x) => x.id === c.id)!.debt).toBe(d0 + 50000);
  });
  it('trừ đoạn cắt: đoạn máy tự sinh mang mã #T', () => {
    const p = products.find((x) => x.remnants)!, e = effOf(B({ lines: [L({ pid: p.id, unit: p.units[0].n, qty: 3, cut: { src: 'roll', why: '', keepOvr: false } })] }), 'walk', 0, { [p.id]: [] }, { [p.id]: 2 });
    expect(e.cut[p.id].rolls).toBe(1); expect(e.cut[p.id].rem![0].id).toMatch(/^#T/);
  });
  it('khoá việc cần máy chủ', () => {
    const s = { ...offNow(), meta: M };
    expect(offWhy(B({}), { ...s, meta: { ...M, ban: false } })[0]).toMatch(/chưa bật/);
    expect(offWhy(B({}), { ...s, meta: { ...M, at: Date.now() - 73 * 36e5 } })[0]).toMatch(/quá 3 ngày/);
    expect(offWhy(B({}), s)).toEqual([]);
    expect(offWhy(B({ usePoints: true, delivery: { on: true } as Bill['delivery'] }), s)[0]).toBe('cần máy chủ: dùng điểm'); /* Đợt 4: giao hàng bán được */
    expect(offWhy(B({ pg: 'GH000001' } as Partial<Bill>), s)[0]).toBe('cần máy chủ: sửa đơn giao');
    const big = B({ lines: [L({ qty: 10 })], discount: { type: 'vnd', val: 20000 } });
    expect(offWhy(big, s)).toEqual([]); expect(offWhy(big, { ...s, mode: true })[0]).toMatch(/vượt mức/);
    offSet({});
  });
});
