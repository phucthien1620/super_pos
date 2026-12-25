/* PSD-1 W4: đối chiếu soạn — trạng thái dòng, còn bao nhiêu dòng, chặn thanh toán, giỏ đổi thì đối chiếu lại */
import { describe, expect, it } from 'vitest';
import { chkLeft, chkNeed, newPsn, psnFind, psnOf, rowSt, sigOf } from './chk';
import type { Bill, Line } from './types';

const L = (key: number, qty: number) => ({ key, qty, pid: 'x', vid: null, unit: 'cái' }) as unknown as Line;
const B = (o: Partial<Bill>) => ({ lines: [L(1, 20), L(2, 3)], ...o }) as Bill;
describe('PSD-1 đối chiếu soạn', () => {
  it('chưa / đủ / thiếu / dư · dòng lệch phải chọn cách xử lý (dư không "lấy sau")', () => {
    const c = { q: { 1: 20, 2: 2 }, how: {} };
    expect(rowSt(L(1, 20), c)).toMatchObject({ k: 'du', done: true });
    expect(rowSt(L(2, 3), c)).toMatchObject({ k: 'thieu', d: -1, done: false });
    expect(rowSt(L(2, 3), { q: { 2: 2 }, how: { 2: 'sau' } }).done).toBe(true);
    expect(rowSt(L(2, 3), { q: { 2: 4 }, how: { 2: 'sau' } })).toMatchObject({ k: 'thua', done: false });
    expect(rowSt(L(3, 1), c).k).toBe('chua');
    expect(chkLeft(B({}), c)).toBe(1);
  });
  it('chặn thanh toán khi có phiếu soạn chưa đối chiếu · giỏ đổi sau đối chiếu → chặn lại · không phiếu soạn → không chặn', () => {
    const b = B({ psn: 'PS1ABC2' });
    expect(chkNeed(b)).toBe(true);
    const ok = { ...b, chk: { q: { 1: 20, 2: 3 }, how: {}, ok: true, sig: sigOf(b) } };
    expect(chkNeed(ok)).toBe(false);
    expect(chkNeed({ ...ok, lines: [L(1, 21), L(2, 3)] })).toBe(true);
    expect(chkNeed(B({}))).toBe(false);
    expect(newPsn()).toMatch(/^PS[0-9A-Z]{6}$/);
  });
});

describe('PSD-1 mã phiếu soạn quét qua bộ gõ tiếng Việt', () => {
  it('mã mới không có chữ bộ gõ đổi được', () => { for (let i = 0; i < 200; i++) expect(newPsn()).toMatch(/^PS[0-9BCGHKLMNPQTV]{6}$/); });
  it('nhận lại mã cũ bị đổi W → Ư', () => {
    const has = (c: string) => c === 'PSC6WDW';
    expect(psnOf('PSC6ƯDƯ', has)).toBe('PSC6WDW');
    expect(psnOf('psc6wdw', has)).toBe('PSC6WDW');
    expect(psnOf('PSX1234', has)).toBe('PSX1234');
    expect(psnOf('keo 502', has)).toBeNull();
  });
});

describe('PSD-2 tìm bill theo mã phiếu soạn', () => {
  const mine = [{ psn: 'PSAAA111' }, {}], other = [{ may: 'b', bill: { psn: 'PSC6WDW' } }];
  it('máy này trước, rồi máy khác, không có thì chỉ mã', () => {
    expect(psnFind('PSAAA111', mine, other)).toMatchObject({ code: 'PSAAA111', i: 0, r: undefined });
    expect(psnFind('PSC6ƯDƯ', mine, other)).toMatchObject({ code: 'PSC6WDW', i: -1, r: other[0] });
    expect(psnFind('PSBBB222', mine, other)).toMatchObject({ code: 'PSBBB222', i: -1, r: undefined });
    expect(psnFind('keo', mine, other)).toBeNull();
  });
});
