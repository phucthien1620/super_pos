/* TKA-1: lưới tem trên A4 / A5 · bắt đầu từ ô số · bảng giá lớn */
import { describe, expect, it } from 'vitest';
import { bigLabel, DECALS, grid, pages, parsePages, pnPos, sheet } from './temSheet';

const g = (out: 'a4' | 'a5', tw: number, th: number) => { const x = grid(out, 'thuong', { tw, th, dc: DECALS[0].d, big: 4 }); return x.c * x.r; };
describe('TKA-1 tem giấy A4 / A5', () => {
  it('giấy thường: số tem / tờ (lề 5 mm)', () => {
    expect(g('a4', 50, 30)).toBe(36);
    expect(g('a4', 60, 40)).toBe(21);
    expect(g('a5', 50, 30)).toBe(12);
    expect(g('a5', 60, 40)).toBe(10);
    expect(g('a4', 35, 22)).toBe(65);
  });
  it('bắt đầu từ ô số: bỏ ô đầu tờ đầu, tràn sang tờ sau', () => {
    const d = DECALS[0].d, ps = pages(Array.from({ length: 23 }, (_, i) => 't' + i), d, 4);
    expect(ps).toHaveLength(2);
    expect(ps[0].slice(0, 4)).toEqual([null, null, null, 't0']);
    expect(ps[1]).toEqual(['t21', 't22']);
    expect(pages(['a'], d, 999)[0].indexOf('a')).toBe(23); /* quá số ô → ô cuối */
  });
  it('ô định vị theo mm (decal 65 ô: cột 2 = lề 4,7 + 38,1 + 2,5)', () => {
    const d = DECALS[2].d, h = sheet(['x', 'y'], d, 'a4', false);
    expect(h).toContain('left:45.3mm;top:10.7mm;width:38.1mm;height:21.2mm');
    expect(h).not.toContain('cut');
  });
  it('bảng giá lớn: A4 4 tem = 2 × 2 ô 105 × 148,5 · giá cũ gạch khi đang thấp hơn · tắt giá', () => {
    const b = grid('a4', 'big', { tw: 50, th: 30, dc: DECALS[0].d, big: 4 });
    expect([b.c, b.r, b.w, b.h]).toEqual([2, 2, 105, 148.5]);
    expect(grid('a5', 'big', { tw: 50, th: 30, dc: DECALS[0].d, big: 8 }).c).toBe(1); /* A5 không có 8 → 1 tem */
    const t = bigLabel({ name: 'Ống PVC Ø21', price: 23000, old: 25000, unit: 'cây' }, 105, 148.5);
    expect(t).toContain('23.000'); expect(t).toContain('line-through');
    expect(bigLabel({ name: 'Ống PVC Ø21', unit: 'cây' }, 105, 148.5)).not.toContain('đ / cây');
  });
  it('TEM-3: quy cách dưới tên (tối đa 2 dòng) · KM Đủ hết quá 3 dòng thì chữ nhỏ dần, thấp nhất 5pt', () => {
    const pt = (h: string) => +/font-size:([\d.]+)pt;line-height:1.25/.exec(h)![1];
    const ls = (n: number) => Array.from({ length: n }, (_, i) => 'KM ' + i);
    const base = { name: 'Máy khoan', unit: 'cái', price: 890000 };
    expect(bigLabel({ ...base, spec: 'Cây 4 m · PN10' }, 105, 74)).toMatch(/data-qc[^>]*-webkit-line-clamp:2[^>]*>Cây 4 m · PN10</);
    const g3 = pt(bigLabel({ ...base, km: { ls: ls(3), more: 0, blk: false, du: true } }, 105, 74));
    const g6 = pt(bigLabel({ ...base, km: { ls: ls(6), more: 0, blk: false, du: true } }, 105, 74));
    const n6 = pt(bigLabel({ ...base, km: { ls: ls(6), more: 0, blk: false } }, 105, 74));
    expect(g6).toBeLessThan(g3); expect(n6).toBe(g3);
    expect(pt(bigLabel({ ...base, km: { ls: ls(40), more: 0, blk: false, du: true } }, 40, 30))).toBe(5);
  });
});

describe('TEM-4', () => {
  it('In trang: "1,3,5-7" · trang không có · gõ sai · trống = tất cả', () => {
    expect(parsePages('1,3,5-7', 5)).toEqual({ ps: [1, 3, 5], miss: [6, 7], err: '' });
    expect(parsePages(' 2 - 4 ', 5).ps).toEqual([2, 3, 4]);
    expect(parsePages('', 3).ps).toEqual([1, 2, 3]);
    expect(parsePages('a', 3).err).toMatch(/không hiểu/);
    expect(parsePages('4-2', 5).err).toMatch(/tăng dần/);
    expect(parsePages('0', 5).err).toMatch(/từ 1/);
  });
  it('Trang n/N ở lề dưới (giấy thường) · khổ kín giấy không in · 1 trang không in', () => {
    const t = grid('a4', 'thuong', { tw: 50, th: 30, dc: DECALS[0].d, big: 4 });
    expect(pnPos(t, 'a4')).toBe('b');
    expect(sheet(['x'], t, 'a4', false, [2, 5])).toContain('>Trang 2/5<');
    expect(sheet(['x'], t, 'a4', false, [1, 1])).not.toContain('Trang');
    expect(pnPos(grid('a4', 'big', { tw: 50, th: 30, dc: DECALS[0].d, big: 4 }), 'a4')).toBeNull();
    expect(pnPos(DECALS[0].d, 'a4')).toBeNull(); /* vỉ 24 ô sát mép */
  });
  it('TEM-5 bảng giá lớn: tên to (bỏ trần 28pt, tối đa 2 dòng) · dải đáy [Mã số] đóng khung + mã vạch · Mã SP / kệ chữ nhỏ', () => {
    const h = bigLabel({ name: 'Keo dán ống PVC 200g', price: 45000, unit: 'tuýp', no: 'HH00012', codes: 'SP-KEO', shelf: 'Kệ A1', bar: '<svg></svg>' }, 210, 148.5);
    const nPt = +/data-f="n" style="[^"]*font-size:([\d.]+)pt/.exec(h)![1], mPt = +/data-f="m" style="[^"]*font-size:([\d.]+)pt/.exec(h)![1];
    expect(nPt).toBeGreaterThan(28); expect(h).toMatch(/data-f="n"[^>]*-webkit-line-clamp:2/);
    expect(mPt).toBeGreaterThan(nPt * 0.5); /* Mã số ~ nửa chữ tên (trước: 40% và mặc định tắt) */
    expect(h).toMatch(/data-foot[^>]*border-top[\s\S]*<b data-no style="border:[^"]*">HH00012<\/b>[\s\S]*data-codes[^>]*>SP-KEO · Kệ A1<[\s\S]*<svg><\/svg>/);
    expect(h).toContain('data-f="p"');
    expect(bigLabel({ name: 'x', unit: 'cây' }, 105, 148.5)).not.toContain('data-foot');
  });
});
