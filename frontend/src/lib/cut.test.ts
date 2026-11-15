import { describe, expect, it } from 'vitest';
import { applyCuts, chipText, cutRows, planBad, planList, type Cut } from './cut';

const rem = [{ id: '#R-0123', len: 3.2 }, { id: '#R-0131', len: 0.9 }, { id: '#R-0140', len: 2 }];
const auto: Cut = { src: 'auto', why: '', keepOvr: false };
const one = (qty: number, cut: Cut = auto, r = rem) => planList([{ key: 1, qty, cut }], r, 3).get(1)!;

describe('planList', () => {
  it('gợi ý: ưu tiên đoạn cắt vừa hết', () => {
    expect(one(2)).toMatchObject({ mode: 'rem', src: { id: '#R-0140' }, res: 0 });
  });
  it('gợi ý: tránh để dư ngắn (cần 0,5 m → cắt 2 m, không cắt 0,9 m)', () => {
    expect(one(0.5)).toMatchObject({ mode: 'rem', src: { id: '#R-0140' }, res: 1.5, warn: false });
  });
  it('chỉ còn đoạn để lại dư ngắn: cảnh báo, giữ dư được khi đã duyệt', () => {
    expect(one(2.5)).toMatchObject({ src: { id: '#R-0123' }, res: 0.7, warn: true });
    expect(one(2.5, { ...auto, keepOvr: true }).warn).toBe(false);
  });
  it('không đủ đoạn liền: không tự chọn; nối đoạn hoặc khui cuộn', () => {
    expect(one(5).mode).toBe('none');
    const j = one(5, { ...auto, src: 'join' });
    expect(j.mode).toBe('join');
    expect(j.use!.reduce((s, u) => s + u.t, 0)).toBeCloseTo(5);
    expect(one(5, { ...auto, src: 'roll' })).toMatchObject({ mode: 'roll', res: 95 });
  });
  it('nhiều dòng không dùng lại cùng đoạn', () => {
    const p = planList([{ key: 1, qty: 2, cut: auto }, { key: 2, qty: 2, cut: auto }], rem, 3);
    expect(p.get(1)!.src!.id).toBe('#R-0140');
    expect(p.get(2)!).toMatchObject({ src: { id: '#R-0123' }, prior: ['#R-0140 2 m'] });
  });
});

describe('applyCuts', () => {
  it('trừ đoạn, bỏ đoạn về 0, khui cuộn sinh đoạn mới', () => {
    const r = applyCuts([{ key: 1, qty: 2, cut: auto }, { key: 2, qty: 10, cut: { ...auto, src: 'roll' } }], rem, 3, () => '#R-0999');
    expect(r.rolls).toBe(2);
    expect(r.rem).toEqual([{ id: '#R-0123', len: 3.2 }, { id: '#R-0131', len: 0.9 }, { id: '#R-0999', len: 90 }]);
  });
});

describe('C1: mua vượt một cuộn, chiều dài cuộn theo hàng', () => {
  const roll: Cut = { ...auto, src: 'roll' };
  it('250 m, cuộn 100 m: khui 3 cuộn, dư 50 m (trước đây dư âm, trừ 1 cuộn)', () => {
    expect(one(250, roll)).toMatchObject({ mode: 'roll', n: 3, res: 50 });
    const r = applyCuts([{ key: 1, qty: 250, cut: roll }], [], 5, () => '#R-1');
    expect(r).toEqual({ rolls: 2, rem: [{ id: '#R-1', len: 50 }] });
  });
  it('vừa đủ 2 cuộn: không sinh đoạn dư 0 m', () => {
    expect(applyCuts([{ key: 1, qty: 200, cut: roll }], [], 5, () => '#R-1')).toEqual({ rolls: 3, rem: [] });
  });
  it('dài cuộn + dư tối thiểu lấy theo hàng (cuộn 50 m, dư tối thiểu 2 m)', () => {
    const sp = { roll: 50, keep: 2 };
    expect(planList([{ key: 1, qty: 60, cut: roll }], [], 3, sp).get(1)).toMatchObject({ n: 2, res: 40 });
    expect(planList([{ key: 1, qty: 2.5, cut: auto }], rem, 3, sp).get(1)).toMatchObject({ src: { id: '#R-0123' }, warn: true }); /* dư 0,7 < 2 */
  });
});

describe('C1 tách cuộn (DUYỆT WIREFRAME POS bán hàng)', () => {
  it('250 m, không đoạn dở đủ 50 m: 2 cuộn nguyên + khui cuộn thứ 3, dư 50 m', () => {
    const pl = one(250);
    expect(pl).toMatchObject({ mode: 'split', n: 2, rest: 50, extra: true, res: 50 });
    expect(chipText(pl)).toBe('250 m = 2 cuộn nguyên + 50 m khui cuộn thứ 3 (dư 50 m)');
  });
  it('202 m: 2 cuộn nguyên + 2 m cắt từ đoạn vừa hết #R-0140', () => {
    const pl = one(202);
    expect(pl).toMatchObject({ mode: 'split', n: 2, rest: 2, src: { id: '#R-0140' }, res: 0 });
    expect(chipText(pl)).toBe('202 m = 2 cuộn nguyên + 2 m cắt từ #R-0140 (dư 0 m)');
  });
  it('200 m: vừa 2 cuộn nguyên', () => { expect(chipText(one(200))).toBe('200 m = 2 cuộn nguyên'); });
  it('hoàn tất: trừ 2 cuộn + 1,5 m ở #R-0123 (chọn tay)', () => {
    const r = applyCuts([{ key: 1, qty: 201.5, cut: { src: '#R-0123', why: '', keepOvr: false } }], rem, 3, () => '#R-NEW');
    expect(r.rolls).toBe(1);
    expect(r.rem.find((x) => x.id === '#R-0123')!.len).toBe(1.7);
  });
});

describe('CL-A inBase', () => {
  it('dòng bán theo cuộn quy ra mét trước khi lập kế hoạch cắt', async () => {
    const { inBase } = await import('./cut');
    const p = { units: [{ n: 'm', f: 1 }, { n: 'cuộn', f: 100 }] } as never;
    expect(inBase(p, [{ key: 1, qty: 2, unit: 'cuộn' }, { key: 2, qty: 3.5, unit: 'm' }, { key: 3, qty: 4 }]).map((l) => l.qty)).toEqual([200, 3.5, 4]);
    expect(planList(inBase(p, [{ key: 1, qty: 1, unit: 'cuộn' }]), [], 2, { roll: 100, keep: 1 }).get(1)).toMatchObject({ q: 100 });
  });
});

describe('CL-4 nguyên cuộn', () => {
  it('khui đúng một cuộn → "không cắt", không dư', () => {
    const pl = planList([{ key: 1, qty: 100, cut: { src: 'roll', why: 'Khách cần cuộn nguyên', keepOvr: false } }], [], 2, { roll: 100, keep: 1 }).get(1)!;
    expect(chipText(pl)).toBe('Khui 1 cuộn nguyên (100 m) · không cắt');
    expect(chipText(planList([{ key: 1, qty: 30, cut: { src: 'roll', why: 'x', keepOvr: false } }], [], 2, { roll: 100, keep: 1 }).get(1)!)).toBe('Khui cuộn mới → dư 70 m');
  });
});

describe('CL-3 lấy từ nhiều đoạn, tự chọn số mét', () => {
  const R = [{ id: '#R-0142', len: 25 }, { id: '#R-0151', len: 22 }, { id: '#R-0160', len: 8 }];
  const many = (q: number, use: { id: string; t: number }[]) => planList([{ key: 1, qty: q, cut: { src: 'join', why: '', keepOvr: false, use } }], R, 1, { roll: 50, keep: 1 }).get(1)!;
  it('có đoạn đủ dài vẫn lấy 2 khúc; trừ đúng số mỗi đoạn, giữ mã cũ', () => {
    const pl = many(40, [{ id: '#R-0142', t: 20 }, { id: '#R-0151', t: 20 }]);
    expect(pl.mode).toBe('join'); expect(planBad(pl)).toBe(false);
    expect(chipText(pl)).toBe('Lấy 2 đoạn: #R-0142 20 m + #R-0151 20 m');
    expect(applyCuts([{ key: 1, qty: 40, cut: { src: 'join', why: '', keepOvr: false, use: pl.use } }], R, 1, () => 'x', { roll: 50, keep: 1 }).rem).toEqual([{ id: '#R-0142', len: 5 }, { id: '#R-0151', len: 2 }, { id: '#R-0160', len: 8 }]);
  });
  it('thiếu / thừa / quá đoạn → chặn; còn ngắn → chỉ cảnh báo', () => {
    expect(many(40, [{ id: '#R-0142', t: 20 }, { id: '#R-0151', t: 15 }]).gap).toBe(5);
    expect(chipText(many(40, [{ id: '#R-0142', t: 25 }, { id: '#R-0151', t: 20 }]))).toBe('Lấy nhiều đoạn: thừa 5 m · xử lý');
    expect(planBad(many(30, [{ id: '#R-0160', t: 10 }, { id: '#R-0142', t: 20 }]))).toBe(true);
    const s = many(40, [{ id: '#R-0142', t: 18.5 }, { id: '#R-0151', t: 21.5 }]);
    expect(s.short).toEqual(['#R-0151']); expect(planBad(s)).toBe(false);
  });
});

describe('IN-6 cutRows: kế hoạch cắt → dòng in phiếu soạn', () => {
  const t = (pl: Parameters<typeof cutRows>[0]) => cutRows(pl).map((x) => x.t);
  it('một đoạn: cắt từ đoạn nào, đoạn dài bao nhiêu, dư / vừa hết', () => {
    expect(t(one(1.5))).toEqual(['Cắt 1,5 m từ đoạn #R-0123 (đoạn 3,2 m) → dư 1,7 m']);
    expect(t(one(2))).toEqual(['Cắt 2 m từ đoạn #R-0140 (đoạn 2 m) → vừa hết']);
  });
  it('khui cuộn mới / nguyên cuộn không cắt', () => {
    expect(t(one(30, { ...auto, src: 'roll' }))).toEqual(['Khui cuộn mới → cắt 30 m, dư 70 m']);
    expect(t(one(100, { ...auto, src: 'roll' }))).toEqual(['Nguyên 1 cuộn (100 m) · không cắt']);
  });
  it('nhiều đoạn: mỗi đoạn một dòng', () => {
    expect(t(one(5, { ...auto, src: 'join' }))).toEqual(['Lấy đoạn #R-0123: 3,2 m (hết đoạn)', 'Lấy đoạn #R-0140: 1,8 m (còn 0,2 m)']);
  });
  it('tách cuộn: cuộn nguyên + phần lẻ', () => {
    expect(t(one(202))).toEqual(['Nguyên 2 cuộn · không cắt', 'Cắt 2 m từ đoạn #R-0140 (đoạn 2 m) → vừa hết']);
    expect(t(one(250))).toEqual(['Nguyên 2 cuộn · không cắt', 'Khui thêm cuộn mới → cắt 50 m, dư 50 m']);
  });
  it('kế hoạch chưa xong: một dòng hỏi quầy, không đoán đoạn, không ⚠', () => {
    const r = cutRows(one(5));
    expect(r).toEqual([{ t: 'CHƯA CHỌN ĐOẠN · hỏi quầy', bad: true }]);
    expect(cutRows(one(0.5)).some((x) => /⚠/.test(x.t))).toBe(false);
  });
});
