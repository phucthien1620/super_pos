import { describe, expect, it } from 'vitest';
import { retCut, udApply, udGross, udSplit } from './ud';
import { udTry } from '../sys/UdPanel';
import type { Bill, Invoice } from './types';

const D = (fee: number, ud?: Bill['delivery']['ud'], on = true) => ({ on, name: '', phone: '', addr: '', note: '', driver: '', fee, feeBy: 'Khách' as const, cod: false, ud });
describe('UD-1 chia phí giao', () => {
  it('áp mức chương trình, không quá phí gốc', () => {
    const d = udApply(D(60000), { id: 'a', n: 'T12', giao: 45000 });
    expect([d.fee, d.ud?.v, d.ud?.n]).toEqual([15000, 45000, 'T12']);
    expect(udApply(D(30000), { id: 'a', n: 'T12', giao: 45000 }).fee).toBe(0);
  });
  it('giỏ đổi → tính lại từ phí gốc; hết mức → khách trả hết', () => {
    const d = udApply(D(60000), { id: 'a', n: 'T12', giao: 45000 });
    expect(udGross(d)).toBe(60000);
    const e = udApply(d, { giao: 20000, id: 'a', n: 'T12' });
    expect([e.fee, e.ud?.v]).toEqual([40000, 20000]);
    const f = udApply(e, null);
    expect([f.fee, f.ud]).toEqual([60000, undefined]);
  });
  it('đã sửa tay giữ mức sửa (kể cả bỏ = 0); tắt giao thì không hỗ trợ', () => {
    const d = udSplit(D(0, { id: 'a', n: 'T12', v: 10000, ed: true, tok: 'x' }), 60000, { giao: 45000 });
    expect([d.fee, d.ud?.v, d.ud?.tok]).toEqual([50000, 10000, 'x']);
    const z = udSplit(D(0, { id: 'a', n: 'T12', v: 0, ed: true }), 60000, { giao: 45000 });
    expect([z.fee, z.ud?.v]).toEqual([60000, 0]);
    expect(udApply(D(60000, undefined, false), { giao: 45000 }).fee).toBe(60000);
  });
  it('thử nhanh như máy chủ (làm tròn xuống 1.000)', () => {
    const s = { id: 'a', n: 'x', on: true, from: '', to: '', y: 30, tiers: [{ at: 1_000_000, giao: 50_000, phieu: 0 }], sc: { all: true, cats: [], pids: [], xcats: [], xpids: [] } };
    expect(udTry(s, 3_000_000, 150_000, 60_000)).toEqual({ quy: 45000, giao: 45000, phieu: 0 });
    expect(udTry({ ...s, tiers: [{ at: 1_000_000, giao: 20_000, phieu: 100_000 }] }, 3_000_000, 150_000, 60_000)).toMatchObject({ giao: 20000, phieu: 25000 });
    expect(udTry({ ...s, y: 10 }, 3_000_000, 335_000, 60_000).giao).toBe(33000);
    expect(udTry(s, 900_000, 150_000, 60_000).giao).toBe(0);
  });
});

describe('UD-1 đợt 3 retCut (= máy chủ ret_cut)', () => {
  const h = (phs: Invoice['phs'], giao = 0) => ({ no: 'HD1', lines: [{ qty: 2 }, { qty: 1 }], phs, t: giao ? { ud: { id: 'g', n: 'T12', giao } } : undefined }) as unknown as Invoice;
  it('phiếu chưa dùng huỷ, đã dùng trừ tối đa tiền hoàn, xử lý một lần', () => {
    expect(retCut(h([{ code: 'A', v: 40000, st: 'con' }]), [1, 0], [], 24000)).toEqual({ vc: [{ code: 'A', st: 'huy', cut: 0 }], ud: 0, cut: 0 });
    expect(retCut(h([{ code: 'B', v: 40000, st: 'dung' }]), [1, 0], [], 24000).cut).toBe(24000);
    expect(retCut(h([{ code: 'B', v: 40000, st: 'dung', ret: 'TH1' }]), [1, 0], [], 24000).vc).toEqual([]);
    expect(retCut(h([{ code: 'B', v: 40000, st: 'dung' }]), [1, 0], [{ hd: 'HD1', ud: { vc: [{ code: 'B' }] } }], 24000).cut).toBe(0); /* vừa trả trong phiên */
  });
  it('trả hết đơn (kể cả lần trước) → trừ hỗ trợ giao; trả lẻ thành phần không tính là hết', () => {
    expect(retCut(h([], 5000), [2, 0], [], 48000).ud).toBe(0);
    expect(retCut(h([], 5000), [2, 1], [], 72000)).toEqual({ vc: [], ud: 5000, cut: 5000 });
    expect(retCut(h([], 5000), [0, 1], [{ hd: 'HD1', rows: [{ i: 0, qty: 2 }] }], 24000).ud).toBe(5000);
    expect(retCut(h([], 5000), [0, 1], [{ hd: 'HD1', rows: [{ i: 0, qty: 2, k: 0 }] }], 24000).ud).toBe(0);
    expect(retCut(h([{ code: 'B', v: 40000, st: 'dung' }], 5000), [2, 1], [], 42000)).toMatchObject({ ud: 2000, cut: 42000 });
  });
});
