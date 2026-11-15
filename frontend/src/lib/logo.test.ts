/* Mẫu in · cỡ chữ + logo ("đồng ý LG-1…LG-4"): logo trên tên cửa hàng (tắt được theo mẫu, K80 đen trắng) · cỡ chữ theo khổ phóng cả phiếu, giữ bề ngang giấy */
import { afterEach, describe, expect, it } from 'vitest';
import { shop } from '../data/mock';
import { optsOf, type PrintDoc } from '../ui/Print';
import { sheetHtml } from './printq';

const d: PrintDoc = { type: 'Thử', title: 'THỬ', def: 'K80', opts: ['notes', 'store'], notes: 'x' };
const st0 = structuredClone(shop.store);
afterEach(() => { shop.store = structuredClone(st0); });

describe('LG logo + cỡ chữ', () => {
  it('chưa có logo / cỡ chữ: phiếu như cũ', () => {
    const h = sheetHtml(d, 'K80');
    expect(h).not.toContain('prt-logo');
    expect(h).toMatch(/width:280px/);
    expect(h).not.toMatch(/zoom/);
  });
  it('có logo: in trên tên cửa hàng, K80 lọc đen trắng, A4 giữ màu; cỡ logo theo % bề ngang; tắt khối Logo / Đầu phiếu thì không in', () => {
    shop.store = { ...shop.store, name: 'Tiệm', logo: 'data:image/png;base64,AAAA', logoW: 'l' };
    const k = sheetHtml(d, 'K80'), a = sheetHtml(d, 'A4');
    expect(k.indexOf('prt-logo')).toBeGreaterThan(-1);
    expect(k.indexOf('prt-logo')).toBeLessThan(k.indexOf('prt-st'));
    expect(k).toMatch(/width:80%;filter:grayscale\(1\) contrast\(1.8\)/);
    expect(a).toContain('prt-logo');
    expect(a).not.toContain('grayscale');
    expect(sheetHtml(d, 'K80', { logo: false })).not.toContain('prt-logo');
    expect(sheetHtml(d, 'K80', { store: false })).not.toContain('prt-logo');
  });
  it('cỡ chữ theo khổ: phóng cả phiếu (zoom), bề ngang chia lại → giấy giữ khổ; khổ khác không đổi', () => {
    shop.store = { ...shop.store, fz: { K80: 1.25 } };
    expect(sheetHtml(d, 'K80')).toMatch(/width:224px;zoom:1.25/);
    expect(sheetHtml(d, 'A4')).not.toMatch(/zoom/);
  });
  it('khối "Logo" chỉ có ở mẫu có đầu phiếu cửa hàng, đứng sau nó', () => {
    expect(optsOf(d)).toEqual(['notes', 'store', 'logo']);
    expect(optsOf({ ...d, opts: ['sub', 'sign'] })).toEqual(['sub', 'sign']);
  });
});
