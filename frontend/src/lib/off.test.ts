/* OFF-1 Đợt 1: chia gói hàng, khoá khi sai mã, hạn 3 ngày, lúc nào chép lại, mã băm khớp máy chủ (core/off._kdf) */
import { describe, expect, it } from 'vitest';
import { PARTS, patch, split, type Meta } from './offdb';
import { due, kdf, leftMs, leftTxt, lockNext } from './off';
import type { Product } from './types';

const P = (id: string, base = 1) => ({ id, code: id, base }) as unknown as Product;
describe('OFF-1', () => {
  it('chia gói: đủ hàng, không trùng, đều tay; vá một gói thay đúng hàng + thêm hàng mới', () => {
    const ps = Array.from({ length: 20000 }, (_, i) => P('hh' + i)), s = split(ps);
    expect(s.length).toBe(PARTS); expect(new Set(s.flat().map((p) => p.id)).size).toBe(20000);
    expect(Math.max(...s.map((x) => x.length))).toBeLessThan(1000);
    expect(patch([P('a'), P('b')], [P('b', 9), P('c')]).map((p) => [p.id, p.base])).toEqual([['a', 1], ['b', 9], ['c', 1]]);
  });
  it('sai mã: lần 5 chờ 5 phút, rồi 10, 20, 40, tối đa 60', () => {
    let l = { n: 0, until: 0 }; const m: number[] = [];
    for (let i = 0; i < 10; i++) { l = lockNext(l, 0); m.push(l.until / 6e4); }
    expect(m).toEqual([0, 0, 0, 0, 5, 10, 20, 40, 60, 60]);
  });
  it('hạn 3 ngày, đồng hồ lùi cũng tính là cũ', () => {
    const d = 864e5; expect(leftMs(0, 2 * d)).toBe(d); expect(leftMs(0, 3 * d)).toBe(0); expect(leftMs(4 * d, 0)).toBeLessThan(0);
    expect([leftTxt(50 * 36e5), leftTxt(48 * 36e5), leftTxt(4.5 * 36e5), leftTxt(90e3)]).toEqual(['2 ngày 2 giờ', '2 ngày', '4 giờ', '2 phút']);
  });
  it('chép lại: chỉ khi hàng / khách đổi (≥ 1 phút) hoặc mỗi 10 phút', () => {
    const m = { ver: { hang: 3, hd: 1 } } as unknown as Meta, v = (h: number) => ({ hang: [h, ''], hd: [1, ''], quy: [9, ''] }) as unknown as Record<string, [number, string]>;
    expect(due(v(3), m, 0, 120e3)).toBe(false); expect(due(v(4), m, 0, 30e3)).toBe(false); expect(due(v(4), m, 0, 61e3)).toBe(true);
    expect(due(v(3), m, 0, 601e3)).toBe(true); expect(due(undefined, null, 0, 61e3)).toBe(true);
  });
  it('mã băm khớp máy chủ', async () => { expect(await kdf('730518', '00ff10203040506070809000a0b0c0d0', 1000)).toBe('7a7fec9ba7a4cdb85e8852ea28fa31290adc07c019d3aa4952e2cf3fa1fe700f'); });
});
