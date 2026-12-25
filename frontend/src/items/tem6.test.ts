/* TEM-6: khổ tem giấy thường nhiều cỡ · Tự chỉnh · khổ riêng từng dòng gom theo khổ */
import { describe, expect, it } from 'vitest';
import { products } from '../data/mock';
import { free, nextSz, rulerHtml, sheets, skeOf, szOk, temHtml } from './TemModal';
import { grid } from './temSheet';

const O = (x: object) => ({ v: 5, kind: 'ke', ssp: '72x22', ske: '50x30', keMode: 'each', bar: 'auto', out: 'a4', paper: 'thuong', dk: '24', dc: { c: 3, r: 8, w: 70, h: 37, t: 0, l: 0, gx: 0, gy: 0 }, big: 4, cut: 1,
  sp: {}, ke: { price: 1, no: 1, bar: 1 }, kho: { no: 1, bar: 1 }, bl: {}, km: { km: 0 }, kmb: { km: 0 }, fs: {}, ...x }) as never;

describe('TEM-6', () => {
  it('số tem / tờ theo khổ (lề 5 mm)', () => {
    const n = (out: 'a4' | 'a5', s: string) => { const [tw, th] = s.split('x').map(Number), g = grid(out, 'thuong', { tw, th, dc: null as never, big: 1 }); return g.c * g.r; };
    expect(['40x25', '50x30', '60x40', '70x50', '100x70', '66x50'].map((s) => n('a4', s))).toEqual([55, 36, 21, 10, 8, 15]);
    expect(['40x25', '50x30', '60x40', '70x50', '100x70'].map((s) => n('a5', s))).toEqual([24, 12, 10, 4, 2]);
  });
  it('Tự chỉnh: giới hạn & vừa giấy; khổ lạ chỉ dùng khi giấy thường tem kệ / kho', () => {
    expect([szOk('66x50', 'a4'), szOk('24x30', 'a4'), szOk('150x70', 'a5'), szOk('200x287', 'a4'), szOk('abc', 'a4')]).toEqual([true, false, false, false, false]);
    expect(free(O({}))).toBe(true);
    expect(free(O({ out: 'tem' })) || free(O({ paper: 'decal' })) || free(O({ kind: 'sp' }))).toBe(false);
    expect(skeOf(O({ ske: '100x70' }))).toBe('100x70');
    expect(skeOf(O({ ske: '100x70', out: 'tem' }))).toBe('50x30');
    expect(skeOf(O({ ske: '140x70', out: 'a5' }))).toBe('50x30');
  });
  it('khổ kế tiếp lớn hơn cho dòng tràn', () => {
    expect([nextSz('40x25'), nextSz('50x30'), nextSz('60x40'), nextSz('70x50'), nextSz('100x70'), nextSz('66x50')]).toEqual(['50x30', '60x40', '70x50', '100x70', undefined, '70x50']);
  });
  it('gom theo khổ: mỗi khổ trang mới, ô → dòng, Trang n/N trên tổng', () => {
    const p = products[0], L = (sz: string | undefined, n: number, key: string) => ({ p, k: null, n, sz, key });
    const sm = sheets([L(undefined, 3, 'a'), L('100x70', 9, 'b'), L(undefined, 2, 'c')], O({}), 1);
    expect(sm.map((x) => [x.sz, x.n])).toEqual([['50x30', 5], ['100x70', 8], ['100x70', 1]]);
    expect(sm[0].ks).toEqual(['a', 'a', 'a', 'c', 'c']);
    expect(sm[2].h).toContain('Trang 3/3');
    expect(sheets([L('100x70', 2, 'b')], O({ out: 'tem', paper: 'thuong' })).map((x) => x.sz)).toEqual(['50x30']); /* máy in tem: bỏ khổ riêng */
  });
});

describe('máy in tem: khổ cuộn cố định + lệch ngang + khe (người dùng 2026-12-14)', () => {
  const l = [{ p: products[0], k: null, n: 3 }] as never, o = (x: object) => O({ kind: 'sp', out: 'tem', ssp: '72x22', sp: { name: 1 }, tx: 0, gx2: 0, ...x });
  const pgs = (h: string) => [...h.matchAll(/<div class="tp" data-page style="([^"]*)"><div style="([^"]*)"(?: data-c[lr]="")?>/g)].map((m) => [m[1], m[2]]);
  it('72×22: mỗi lần in rộng đúng 72 mm (cả trang lẻ 1 tem), mỗi tem 36', () => {
    const h = temHtml(l, o({}));
    expect(pgs(h)).toEqual([['width:72mm;overflow:hidden', 'display:flex;flex:none'], ['width:72mm;overflow:hidden', 'display:flex;flex:none']]);
    expect(h).toContain('width:36mm');
  });
  it('lệch ngang dịch nội dung trong khổ (âm được); khe chia vào khổ cuộn; chặn ±8', () => {
    expect(pgs(temHtml(l, o({ tx: -4, gx2: 3 })))[0]).toEqual(['width:72mm;overflow:hidden', 'display:flex;flex:none;gap:3mm;margin-left:-4mm;--cs:0.8841']);
    expect(temHtml(l, o({ gx2: 3 }))).toContain('width:34.5mm');
    expect(pgs(temHtml(l, o({ tx: 20 })))[0][1]).toContain('margin-left:8mm');
    /* tem đầu (âm) / tem cuối (dương) nén ngang thay vì bị cắt chữ */
    expect(temHtml(l, o({ tx: -4 }))).toContain('data-cl=""');
    expect(temHtml(l, o({ tx: 2 }))).toContain('--cs:0.9444" data-cr=""');
    expect(temHtml(l, o({}))).not.toMatch(/data-c[lr]=""/);
    expect(pgs(temHtml(l, o({ ssp: '35x22', gx2: 3 })))[0]).toEqual(['width:35mm;overflow:hidden', 'display:flex;flex:none']);
  });
  it('thước căn lề: rộng đúng khổ, vạch dày ở mép tem dự định', () => {
    const h = rulerHtml(o({ tx: -1.5 }));
    expect(h).toContain('width:72mm;overflow:hidden');
    expect(h).toContain('x1="36"');
    expect(h).toContain('lệch ngang -1.5 mm');
  });
});
