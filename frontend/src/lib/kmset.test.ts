/* KM-1 đợt 2: bộ KM trong giỏ — tự thêm quà dưới dòng hàng, SL theo mỗi N tặng M / một lần, sửa tay giữ, Bỏ không tự thêm lại, xoá hàng → xoá quà, đổi quà, giảm của bộ */
import { afterEach, describe, expect, it } from 'vitest';
import { byId, kmSets, walk } from '../data/mock';
import { giftQ, qMain, kmApply, kmCan, kmDrop, kmFix, kmSwap, setTip, setTxt } from './kmset';
import type { Bill, KmSet, Line } from './types';

let k = 100;
const mk = (pid: string, vid: string | null, unit: string, qty: number): Line => ({ key: k++, pid, vid, unit, qty, override: null, approved: false, note: '' });
const bill = (lines: Line[]): Bill => ({ id: 1, no: 1, lines, cust: walk, group: null, held: false, walkName: '', walkPhone: '', discount: { type: 'vnd', val: 0 },
  delivery: { on: false, name: '', phone: '', addr: '', note: '', driver: 'd1', fee: 0, feeBy: 'Khách', cod: false }, usePoints: false, note: '', noteOpts: { bill: true, pick: true }, read: {} });
const S: KmSet = { id: 's1', n: 'Mua keo tặng van', on: true, auto: true, from: '', to: '', min: 2, per: 'moi', giam: null, pids: ['keo'],
  gifts: [{ opts: [{ pid: 'van', vid: null, unit: 'cái', q: 1 }, { pid: 'ong', vid: null, unit: 'cây', q: 2 }] }] };
afterEach(() => { kmSets.splice(0); });

describe('kmFix', () => {
  it('tự thêm quà ngay dưới, SL theo mỗi N; dưới N thì bỏ quà; sửa tay giữ', () => {
    kmSets.push(S);
    const p = mk('keo', null, 'lon', 4), b = bill([p, mk('ong', null, 'cây', 1)]);
    kmFix(b, mk);
    expect(b.lines.map((l) => l.pid)).toEqual(['keo', 'van', 'ong']);
    expect(b.lines[1]).toMatchObject({ qty: 2, km: { k: 'all', set: 's1', par: p.key, gi: 0, w: 'Mua keo tặng van' } });
    p.qty = 1; kmFix(b, mk); expect(b.lines.length).toBe(2);
    p.qty = 5; kmFix(b, mk); expect(b.lines[1].qty).toBe(2);
    b.lines[1].qty = 1; b.lines[1].kmEd = true; p.qty = 8; kmFix(b, mk); expect(b.lines[1].qty).toBe(1);
  });
  it('Bỏ: không tự thêm lại · xoá dòng hàng: xoá quà · đổi quà: SL theo lựa chọn', () => {
    kmSets.push({ ...S, per: 'lan' });
    const p = mk('keo', null, 'lon', 3), b = bill([p]);
    kmFix(b, mk); expect(b.lines[1].qty).toBe(1);
    kmSwap(b, b.lines[1]); expect(b.lines[1]).toMatchObject({ pid: 'ong', qty: 2 });
    kmDrop(b, b.lines[1]); kmFix(b, mk); expect(b.lines.length).toBe(1);
    const b2 = bill([mk('keo', null, 'lon', 2)]); kmFix(b2, mk); b2.lines.splice(0, 1); kmFix(b2, mk); expect(b2.lines).toEqual([]);
  });
  it('bộ giảm: KM trên chính dòng hàng khi đủ SL; bộ tắt / hết hạn → bỏ', () => {
    kmSets.push({ ...S, gifts: [], giam: { k: 'pct', x: 5 } });
    const p = mk('keo', null, 'lon', 2), b = bill([p]);
    kmFix(b, mk); expect(p.km).toMatchObject({ k: 'pct', x: 5, set: 's1' });
    kmSets[0] = { ...kmSets[0], to: '2000-01-01' }; kmFix(b, mk); expect(p.km).toBeUndefined();
  });
  it('bộ không tự áp: chưa thêm quà, có nút "+ KM"; bấm → thêm quà · Bỏ rồi "+ KM" lại được', () => {
    kmSets.push({ ...S, auto: false });
    const p = mk('keo', null, 'lon', 2), b = bill([p]);
    kmFix(b, mk); expect(b.lines.length).toBe(1); expect(kmCan(b, p).map((s) => s.id)).toEqual(['s1']);
    kmApply(b, p, 's1'); kmFix(b, mk); expect(b.lines[1]).toMatchObject({ pid: 'van', qty: 1 }); expect(kmCan(b, p)).toEqual([]);
    kmDrop(b, b.lines[1]); kmFix(b, mk); expect(b.lines.length).toBe(1); expect(kmCan(b, p).length).toBe(1);
    kmApply(b, p, 's1'); kmFix(b, mk); expect(b.lines.length).toBe(2);
  });
  it('giftQ + tóm tắt', () => {
    expect(giftQ(S, 1, 5)).toBe(2); expect(giftQ({ ...S, per: 'lan' }, 3, 5)).toBe(3); expect(giftQ(S, 1, 1)).toBe(0);
    expect(setTxt({ ...S, to: '2026-12-31' })).toMatch(/^Mỗi 2 lon: tặng 1 trong · .+ ×1 · .+ ×2 \(đến 31\/12\)$/);
    expect(setTip({ ...S, giam: { k: 'pct', x: 5 } }).split('\n')).toEqual(['Mua keo tặng van', '• Từ 2 lon: giảm 5%', '• Mỗi 2 lon: tặng 1 trong', expect.stringMatching(/^   – .+ ×1$/), expect.stringMatching(/^   – .+ ×2$/)]);
  });
  it('K1: "Mỗi N" / "Từ N" theo đơn vị chính — 1 thùng (12 lon) = 12 lon', () => {
    const P = byId('keo'), old = P.units;
    P.units = [{ n: 'lon', f: 1 }, { n: 'thùng', f: 12 }];
    try {
      kmSets.push(S);
      const p = mk('keo', null, 'thùng', 1), b = bill([p]);
      expect(qMain(p)).toBe(12);
      kmFix(b, mk); expect(b.lines[1]).toMatchObject({ pid: 'van', qty: 6 });
      expect(kmCan(bill([mk('keo', null, 'thùng', 1)]), mk('keo', null, 'thùng', 1)).length).toBe(1);
      kmSets[0] = { ...S, gifts: [], giam: { k: 'pct', x: 5 }, min: 10 };
      const q = mk('keo', null, 'thùng', 1), b2 = bill([q]); kmFix(b2, mk); expect(q.km).toMatchObject({ k: 'pct', set: 's1' });
      const r = mk('keo', null, 'lon', 8), b3 = bill([r]); kmFix(b3, mk); expect(r.km).toBeUndefined();
    } finally { P.units = old; }
  });
});
