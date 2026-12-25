/* Lát V (DUYỆT WIREFRAME Hàng hoá · Loại hàng v2): đơn vị / giá nhóm / bậc thang theo ĐÚNG loại. Hàng là ví dụ; cách tính dùng chung */
import { describe, expect, it } from 'vitest';
import { byId, products } from '../data/mock';
import { buOf, calc, gpOf, suOf, tiersOf, unitFixed, unitOf, unitsOf } from './pricing';
import type { Product } from './types';

const P = (o: Partial<Product>): Product => ({
  id: '', code: '', name: '', alias: '', spec: '', cat: 'khac', barcode: '', brand: '', base: 0, floor: 0, stock: 0, units: [], saleUnit: '', buyUnit: '', warranty: 'Không',
  costR: 0.7, lastR: 0.7, quoteR: 0.7, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', ...o,
});
/* mũi khoan: hộp 10 chung (giảm 5%), 1mm hộp 20, 14mm không bán hộp; 8mm giá Thợ riêng + bậc thang riêng; bậc chung từ 10 cái −5% */
const mk = P({ id: 'mk-t', name: 'Mũi khoan', units: [{ n: 'cái', f: 1 }, { n: 'hộp', f: 10, disc: 5 }], saleUnit: 'cái', buyUnit: 'cái', gp: { 'Thợ': { pct: 5 } }, tiers: { 'Lẻ': { 'cái': [{ min: 10, v: 5, t: '%' }] }, 'Thợ': { 'cái': [{ min: 10, v: 5, t: '%' }] } },
  variants: { attrs: [{ label: 'Cỡ', values: ['1mm', '8mm', '14mm'] }], price: { '1mm': 5000, '8mm': 18000, '14mm': 45000 }, stock: { '1mm': 100, '8mm': 100, '14mm': 100 },
    ov: { '1mm': { u: { 'hộp': 20 } }, '14mm': { u: { 'hộp': 0 } }, '8mm': { gp: { 'Thợ': 17000 }, tiers: { 'Lẻ': { 'cái': [{ min: 5, v: 17500, t: 'đ' }] } } } } } });
/* dây xích mạ: mua kg bán mét, hệ số chung 0 = mỗi loại tự đặt */
const xm = P({ id: 'xm-t', name: 'Dây xích mạ', units: [{ n: 'mét', f: 1 }, { n: 'kg', f: 0, mul: true }], saleUnit: 'mét', buyUnit: 'kg',
  variants: { attrs: [{ label: 'Cỡ', values: ['3mm', '8mm'] }], price: { '3mm': 12000, '8mm': 70000 }, stock: { '3mm': 48, '8mm': 6 }, ov: { '3mm': { u: { kg: 4.8 } }, '8mm': { u: { kg: 0.6 } } } } });
products.push(mk, xm);
const L = (pid: string, vid: string, unit: string, qty: number) => ({ pid, vid, unit, qty, override: null });

describe('Lát V · đơn vị theo loại', () => {
  it('hệ số riêng / chung / không dùng; hàng chưa chọn loại thấy đơn vị chung', () => {
    expect(unitsOf(mk, '1mm').map((u) => `${u.n}=${u.f}`)).toEqual(['cái=1', 'hộp=20']);
    expect(unitsOf(mk, '8mm').map((u) => `${u.n}=${u.f}`)).toEqual(['cái=1', 'hộp=10']);
    expect(unitsOf(mk, '14mm').map((u) => u.n)).toEqual(['cái']);
    expect(unitOf(mk, 'hộp', '14mm').n).toBe('cái'); /* không có hộp → đơn vị chính */
    expect(unitsOf(xm, '3mm').map((u) => `${u.n}=${u.f}`)).toEqual(['mét=1', 'kg=4.8']);
    expect(unitsOf(xm, null).map((u) => u.n)).toEqual(['mét']); /* kg chung = 0: chỉ có khi biết loại */
  });
  it('giá hộp = giá loại × hệ số của loại − % giảm; số lượng quy về đơn vị chính', () => {
    expect(calc(L('mk-t', '1mm', 'hộp', 1), 'Lẻ')).toMatchObject({ total: 95000, qtyBase: 20 });
    expect(calc(L('mk-t', '8mm', 'hộp', 2), 'Lẻ')).toMatchObject({ total: 342000, qtyBase: 20 });
    expect(calc(L('xm-t', '3mm', 'kg', 1), 'Lẻ')).toMatchObject({ qtyBase: 4.8, total: 57600 });
  });
  it('giá nhóm riêng của loại; loại khác theo % chung', () => {
    expect(gpOf(mk, '8mm', 'Thợ')).toBe(17000);
    expect(gpOf(mk, '1mm', 'Thợ')).toBe(4800); /* 5.000 − 5% (r100) */
  });
  it('bậc thang: chung theo % ; riêng loại giá đặt', () => {
    expect(tiersOf(mk, '1mm')['Lẻ']).toEqual({ 'cái': [{ min: 10, v: 5, t: '%' }] });
    expect(calc(L('mk-t', '1mm', 'cái', 10), 'Lẻ').unitPrice).toBe(4800); /* 5.000 −5% làm tròn 100 */
    expect(calc(L('mk-t', '8mm', 'cái', 5), 'Lẻ').unitPrice).toBe(17500);
    expect(calc(L('mk-t', '8mm', 'cái', 4), 'Lẻ').unitPrice).toBe(18000);
  });
  it('Hồ sơ v3: bỏ công tắc V5 — % riêng ĐV × nhóm (gd) có là dùng', () => {
    const q = P({ ...mk, id: 'mk-gd', units: [mk.units[0], { n: 'hộp', f: 10, disc: 5, gd: { 'Thợ': 8 } }] });
    expect(unitFixed(q, q.units[1], 'Thợ', '8mm')).toBe(165600); /* 18.000 × 10 − 8% */
  });
  it('hàng có sẵn (chưa có phần riêng): giá như trước Lát V', () => {
    const p = byId('ong'), k = Object.keys(p.variants!.stock)[0];
    expect(unitsOf(p, k)).toEqual(p.units.filter((u) => u.f > 0));
    expect(calc(L('ong', k, p.units[0].n, 3), 'Lẻ').total).toBe(p.variants!.price[k] * 3);
  });
});

/* Hồ sơ v3 (DUYỆT WIREFRAME Hàng hoá · Hồ sơ v3): bậc theo nhóm × đơn vị, không áp nhóm chung, nhóm riêng, giá ĐV × nhóm riêng của loại, bỏ tick chung */
describe('Hồ sơ v3 · giá', () => {
  const v3 = P({ id: 'v3-t', name: 'Ống thử', units: [{ n: 'cây', f: 1 }, { n: 'bó', f: 10, disc: 10 }], saleUnit: 'cây', buyUnit: 'cây', gp: { 'Thợ': { pct: 5 } },
    tiers: { 'Thợ': { 'bó': [{ min: 3, v: 300000, t: 'đ' }], 'cây': [{ min: 50, v: 12, t: '%' }] } },
    variants: { attrs: [{ label: 'Ø', values: ['21', '90'] }], price: { '21': 38000, '90': 264500 }, stock: { '21': 500, '90': 500 },
      ov: { '90': { gp: { 'Thợ': 0, 'Đại lý': 230000 }, gx: ['Đại lý'], ugp: { 'bó': { 'Lẻ': 2400000 } } } } } });
  products.push(v3);
  it('bậc theo đơn vị của dòng: Thợ mua 3 bó → 300.000/bó; 2 bó → giá bó thường; 50 cây → −12% (rẻ hơn gói 5 bó thì lấy bậc)', () => {
    expect(calc(L('v3-t', '21', 'bó', 3), 'Thợ').unitPrice).toBe(300000);
    expect(calc(L('v3-t', '21', 'bó', 2), 'Thợ').unitPrice).toBe(324900); /* 36.100 × 10 − 10% */
    expect(calc(L('v3-t', '21', 'cây', 50), 'Thợ').unitPrice).toBe(31800); /* 36.100 − 12% < gói 32.490 */
    expect(calc({ ...L('v3-t', '21', 'cây', 50), pk: true }, 'Thợ').unitPrice).toBe(31800); /* đã áp gói vẫn lấy bậc nếu rẻ hơn */
    expect(calc({ ...L('v3-t', '21', 'cây', 40), pk: true }, 'Thợ').unitPrice).toBe(32490); /* chưa tới bậc: gói 4 bó (POS-5: khi đã bấm áp) */
    expect(calc({ ...L('v3-t', '21', 'cây', 50), pk: true }, 'Lẻ').unitPrice).toBe(34200); /* Lẻ không có bậc: chỉ giá gói 5 bó */
  });
  it('loại "không áp" Thợ → khách Thợ mua giá Lẻ; nhóm riêng Đại lý chỉ loại đó có', () => {
    expect(gpOf(v3, '90', 'Thợ')).toBeNull();
    expect(calc(L('v3-t', '90', 'cây', 1), 'Thợ').unitPrice).toBe(264500);
    expect(gpOf(v3, '90', 'Đại lý')).toBe(230000);
    expect(gpOf(v3, '21', 'Đại lý')).toBeNull();
  });
  it('giá ĐV × nhóm gõ riêng của loại thắng giá tự tính', () => {
    expect(calc(L('v3-t', '90', 'bó', 1), 'Lẻ').unitPrice).toBe(2400000);
    expect(calc(L('v3-t', '21', 'bó', 1), 'Lẻ').unitPrice).toBe(342000);
  });
  it('bỏ tick chung: đơn vị (mỗi loại tự hệ số), giá nhóm (chỉ giá riêng), bậc thang (không bậc)', () => {
    const q = P({ ...v3, id: 'v3-ch', ch: { u: false, gp: false, tier: false }, variants: { ...v3.variants!, ov: { '21': { us: [{ n: 'bó', f: 12, mul: true }], gp: { 'Thợ': 35000 } } } } });
    products.push(q);
    expect(unitsOf(q, '21').map((u) => `${u.n}=${u.f}`)).toEqual(['cây=1', 'bó=12']);
    expect(unitsOf(q, '90').map((u) => u.n)).toEqual(['cây']);
    expect(gpOf(q, '21', 'Thợ')).toBe(35000);
    expect(gpOf(q, '90', 'Thợ')).toBeNull();
    expect(tiersOf(q, '21')).toEqual({});
  });
});

/* Hồ sơ v3 U-1…U-4: bỏ tick chung đơn vị → mỗi loại có đơn vị phụ riêng (tên, hệ số, % giảm) + bán / mua mặc định riêng */
describe('Hồ sơ v3 · đơn vị riêng từng loại', () => {
  const xr = P({ id: 'xr-t', name: 'Dây xích riêng', units: [{ n: 'mét', f: 1 }], saleUnit: 'mét', buyUnit: 'mét', ch: { u: false },
    variants: { attrs: [{ label: 'Cỡ', values: ['3mm', '8mm'] }], price: { '3mm': 12000, '8mm': 70000 }, stock: { '3mm': 100, '8mm': 100 },
      ov: { '3mm': { us: [{ n: 'kg', f: 4.8, mul: true }, { n: 'cuộn', f: 50, disc: 5 }], bu: 'kg', su: 'cuộn' }, '8mm': { us: [{ n: 'bao', f: 25, mul: true }], bu: 'bao' } } } });
  products.push(xr);
  it('đơn vị của loại = đơn vị chính chung + đơn vị riêng; loại khác không thấy', () => {
    expect(unitsOf(xr, '3mm').map((u) => `${u.n}=${u.f}`)).toEqual(['mét=1', 'kg=4.8', 'cuộn=50']);
    expect(unitsOf(xr, '8mm').map((u) => u.n)).toEqual(['mét', 'bao']);
    expect(unitOf(xr, 'kg', '8mm').n).toBe('mét');
  });
  it('giá đơn vị riêng = giá loại × hệ số − % giảm riêng', () => {
    expect(calc(L('xr-t', '3mm', 'cuộn', 1), 'Lẻ')).toMatchObject({ total: 570000, qtyBase: 50 });
    expect(calc(L('xr-t', '8mm', 'bao', 2), 'Lẻ')).toMatchObject({ total: 3500000, qtyBase: 50 });
  });
  it('bán / mua mặc định riêng từng loại (thiếu = đơn vị chính)', () => {
    expect([suOf(xr, '3mm'), buOf(xr, '3mm'), suOf(xr, '8mm'), buOf(xr, '8mm')]).toEqual(['cuộn', 'kg', 'mét', 'bao']);
  });
});
