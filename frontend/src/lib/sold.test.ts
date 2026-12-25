import { describe, expect, it } from 'vitest';
import { manyLv, soldOf, sk, todayOf } from './sold';
import type { Invoice } from './types';

/* GB-1: giá vừa bán khách mua nhanh (30 ngày, mới nhất) · theo nhóm · bán hôm nay gộp mức giá, người bán, trả trong ngày */
const H = (no: string, day: number, time: string, cid: string, group: string, by: string, total: number, qty = 1) =>
  ({ no, day, time, cid, name: cid === 'walk' ? 'Khách mua nhanh' : 'Anh Tùng', group, by, pay: '', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty, total }] }) as unknown as Invoice;
describe('sold', () => {
  const hist = [H('HD1', 40, '08:00', 'walk', 'Lẻ', 'Lan', 10000), H('HD2', 3, '09:00', 'walk', 'Lẻ', 'Lan', 22000), H('HD3', 0, '09:10', 'c1', 'Thợ', 'Chủ', 40000, 2),
    H('HD4', 0, '11:20', 'walk', 'Lẻ', 'Minh', 24000), H('HD5', 0, '14:05', 'walk', 'Lẻ', 'Lan', 20000), H('HD6', 0, '10:00', 'walk', 'Lẻ', 'Lan', 24000)];
  const s = soldOf(hist, [{ hd: 'HD3', day: 0, rows: [{ i: 0, qty: 1 }] }]);
  it('giá vừa bán khách mua nhanh: HĐ mới nhất trong 30 ngày', () => {
    expect(s.walk.get('keo')).toMatchObject({ pb: 20000, no: 'HD5', by: 'Lan', day: 0 });
    expect(s.grp.get('keo#Thợ')).toMatchObject({ pb: 20000, no: 'HD3' });
  });
  it('bán hôm nay: SL, HĐ, trả, mức giá gộp nhóm + người bán', () => {
    const t = todayOf(s, 'keo')!;
    expect([t.q, t.nos.length, t.ret, t.time]).toEqual([5, 4, 1, '14:05']);
    const le24 = t.lv.find((v) => v.grp === 'Lẻ' && v.pb === 24000)!;
    expect([le24.n, le24.by, le24.k]).toEqual([2, { Minh: 1, Lan: 1 }, 'le']);
    expect(t.lv.find((v) => v.pb === 20000 && v.grp === 'Lẻ')!.k).toBe('sua');
    expect(t.lv[0].grp).toBe('Lẻ');
    expect(manyLv(t)).toBe(true);
    expect(s.today.has(sk('keo', null))).toBe(true);
  });
});
