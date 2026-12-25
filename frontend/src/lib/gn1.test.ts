/* GN-1: quyết định gửi ngoài, món còn ở tiệm → nhãn "Chờ đóng gói" / "Đã đóng gói · chờ gửi", không "Đang ở hãng", không nhắc Hỏi hãng */
import { describe, expect, it } from 'vitest';
import { atShop, stTxt, warn, type Sc, type ScItem } from './sc';

const old = new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10);
const it0 = (c6?: string) => ({ i: 0, st: 'hang', stAt: old, ext: { to: 'NCC A', d: old, ...(c6 ? { c6, c6d: old } : {}) } }) as unknown as ScItem;
describe('món chờ gửi', () => {
  it('nhãn theo bước gửi', () => {
    expect([stTxt(it0('cg')), stTxt(it0('dg')), stTxt(it0())]).toEqual(['Chờ đóng gói', 'Đã đóng gói · chờ gửi', 'Đang ở hãng / thợ ngoài']);
    expect([atShop(it0('cg')), atShop(it0('di'))]).toEqual([true, false]);
  });
  it('chưa gửi thì không nhắc Hỏi hãng', () => {
    const s = (x: ScItem) => ({ items: [x], rule: [30], hen: '' }) as unknown as Sc;
    expect(warn(s(it0('cg')))).toBe('');
    expect(warn(s(it0()))).toMatch(/^Hỏi hãng/);
  });
});
