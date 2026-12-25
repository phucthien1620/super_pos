import { describe, expect, it } from 'vitest';
import { attrDefs, byId, products } from '../data/mock';
import type { AttrDef, Product } from './types';
import { agoTxt, applyCh, avHas, sortBy, stMatch, bgNew, bkNew, HH, scaleUnits, inherit, lowKs, lowOf, parseStk, parseVals, pasteParse, pinTiles, qConv, qf, unitPx, P, spList, vHits } from './items';
import { prlTable } from './variant';
import { calc, gpOf, unitFixed } from './pricing';

const phi = attrDefs.find((a) => a.key === 'phi')!;

describe('VAR-08 dán bảng giá', () => {
  it('nhận DN15, 1,6 / 3,0, giá trị mới, báo dòng thiếu', () => {
    const r = pasteParse(byId('ong-hs'), 'DN15 2.5 41000\n27; 3,0; 60.000\n125 1.5 99000\nabc');
    expect(r.map((x) => x.err ?? `${x.k}:${x.price}`)).toEqual(['21-2.5:41000', '27-3.0:60000', '125-1.5:99000', 'thiếu Độ dày (mm)']);
    expect(r[2].neu).toEqual(['Ø125']);
  });
  it('giá trị nhiều chữ (Thép mạ)', () => {
    expect(pasteParse(byId('bl'), 'M8 30 Thép mạ 2200')[0]).toMatchObject({ k: 'M8-30-Thép mạ', price: 2200 });
  });
});

describe('ITM-20 gõ giá trị', () => {
  it('dải lấy theo danh mục, danh sách, Ø, số thập phân', () => {
    expect(parseVals(phi, '21-34').vals).toEqual(['21', '25', '27', '30', '34']); /* gồm giá trị của bộ mẫu Ống dẻo */
    expect(parseVals(phi, 'Ø110').vals).toEqual(['110']);
    expect(parseVals(phi, '12 14 16').vals).toEqual(['12', '14', '16']);
    expect(parseVals(phi, '1,6').vals).toEqual(['1.6']);
  });
  it('chữ nhiều từ là một giá trị ("Lục Giác"), giá trị đã có nhận đúng, ngăn bằng dấu phẩy / chấm phẩy', () => {
    const d = { key: 'dau', label: 'Đầu', values: ['Tròn', 'Thép mạ'] } as AttrDef;
    expect(parseVals(d, 'Lục Giác').vals).toEqual(['Lục Giác']);
    expect(parseVals(d, 'Lục Giác Tròn').vals).toEqual(['Lục Giác', 'Tròn']);
    expect(parseVals(d, 'thép mạ Tròn').vals).toEqual(['Thép mạ', 'Tròn']);
    expect(parseVals(d, 'Lục Giác, Bake; Hoa thị').vals).toEqual(['Lục Giác', 'Bake', 'Hoa thị']);
    expect(parseVals(d, 'M8 M10 370w').vals).toEqual(['M8', 'M10', '370W']);
    expect(parseVals(d, '1,6 2,0').vals).toEqual(['1.6', '2']);
  });
});

describe('ITM-17/18 giá nhóm theo từng hàng', () => {
  it('thiếu nhóm → giá lẻ; {} → hệ số; {p} → giá đặt', () => {
    const p = structuredClone(byId('keo'));
    expect(gpOf(p, null, 'Thợ')).toBe(22800);
    p.gp = { 'Thợ': { p: 23000 } };
    expect(gpOf(p, null, 'Thợ')).toBe(23000);
    expect(gpOf(p, null, 'Đại lý')).toBeNull();
  });
  it('đơn vị phụ: nhóm trống theo tỉ lệ nhóm ở đơn vị chính; hàng nhiều loại giảm %', () => {
    const den = byId('den'), u = den.units[1];
    expect(unitFixed(den, u, 'Lẻ', null)).toBe(250000);
    expect(unitFixed(den, u, 'Thợ', null)).toBe(237500); /* 250.000 × (26.600 ÷ 28.000) */
    const bl = structuredClone(byId('bl')); bl.units[1].disc = 5;
    expect(unitFixed(bl, bl.units[1], 'Lẻ', 'M8-30-Inox')).toBe(104500); /* 2.200 × 50 × 0,95 */
    expect(unitPx(bl, 1, 'Lẻ', 'M8-30-Inox').v).toBe(104500);
  });
  it('POS: bán theo bịch dùng giá đơn vị phụ', () => {
    expect(calc({ pid: 'oc', vid: null, unit: 'bịch', qty: 2, override: null }, 'Lẻ').total).toBe(120000);
  });
});

describe('ITM-11 hàng loạt', () => {
  it('±%, theo vốn + lãi, làm tròn', () => {
    const r = { p: byId('keo'), k: null };
    expect(bkNew(r, { how: 'pct', val: '5', rnd: 500 })).toBe(Math.round((byId('keo').base * 1.05) / 500) * 500);
    expect(bkNew(r, { how: 'vnd', val: '-1000', rnd: 100 })).toBe(byId('keo').base - 1000);
    expect(bgNew(byId('bl'), { g: 'Thợ', how: 'von', val: '30', rnd: 100 }).skip).toMatch(/nhiều loại/);
  });
  it('lỗi 2026-12-05: giá nhỏ không bị làm tròn về giá cũ · hộp / thùng giá riêng đổi cùng tỷ lệ', () => {
    const p = structuredClone(byId('keo')); p.base = 2000;
    expect(bkNew({ p, k: null }, { how: 'pct', val: '5', rnd: 500 })).toBe(2100);
    expect(bkNew({ p, k: null }, { how: 'pct', val: '1', rnd: 500 })).toBe(2000); /* +20đ: không đổi */
    p.units = [{ n: 'lon', f: 1 }, { n: 'thùng', f: 24, fixed: 45000, gp: { Thợ: 44000 } }];
    expect(scaleUnits(p, null, 2000, 2100, (v) => Math.round(v / 500) * 500)).toEqual(['thùng']);
    expect(p.units[1].fixed).toBe(47500); expect(p.units[1].gp!['Thợ']).toBe(46000);
    expect(scaleUnits(p, null, 2000, 2000, (v) => v)).toEqual([]);
  });
});

describe('INV-05 sửa tồn → phiếu điều chỉnh', () => {
  it('ghi người, lý do, cũ → mới; không sửa tồn thì không có phiếu', () => {
    const n0 = HH.adj.length, cua = byId('cua'), s0 = cua.stock;
    expect(applyCh([{ pid: 'cua', k: null, f: 'shelf', o: '', v: 'Kệ X' }], 'x', 'Chủ')).toBe('');
    const no = applyCh([{ pid: 'cua', k: null, f: 'stock', o: s0, v: s0 - 2 }], 'Hàng hư hỏng', 'Người nhà');
    expect(no).toBe('ĐC-' + String(n0 + 1).padStart(4, '0'));
    expect(HH.adj.at(-1)).toMatchObject({ by: 'Người nhà', why: 'Hàng hư hỏng', lines: [{ o: s0, v: s0 - 2 }] });
    expect(cua.stock).toBe(s0 - 2);
  });
});

describe('kế thừa nhóm + bộ ghim', () => {
  it('CAT-05: nhóm → cha → cửa hàng', () => {
    expect(inherit('son', 'cost')).toEqual({ v: 'cd', from: 'Sơn & hoá chất' });
    expect(inherit('dn-van', 'cost').from).toBe('cửa hàng');
    expect(inherit('dn-ong', 'pre').v).toBe('phi|Ống PVC hệ mét');
  });
  it('ITM-10: mục ghim → hàng theo đúng thứ tự, cả nhóm tự cập nhật', () => {
    expect(pinTiles(['p:keo', 'v:ong|21-1.6', 'c:dn-van']).ids).toEqual(['keo', 'ong', ...products.filter((p) => p.cat === 'dn-van' && p.id !== 'keo').map((p) => p.id)]);
  });
});

describe('bước 5 · VAR-09 quy ước B + U2 + H6', () => {
  it('loại để trống = mức chung; 0 = loại đó không theo dõi; sửa ở bảng ghi / xoá mức riêng', () => {
    const p = structuredClone(byId('ong'));
    p.min = 10; p.variants!.min = { '21-1.6': 50 };
    p.variants!.stock = { '21-1.6': 40, '21-1.8': 9, '27-1.6': 30 };
    expect(lowKs(p)).toEqual(['21-1.6', '21-1.8']);
    p.variants!.min['21-1.8'] = 0;
    expect(lowKs(p)).toEqual(['21-1.6']);
    p.min = 0; delete p.variants!.min['21-1.6'];
    expect(lowOf(p)).toBe(false);
  });
  it('lọc Sản phẩm theo thuộc tính dùng chung (Dùng ở → Sản phẩm)', () => {
    const p = byId('ong');
    expect(avHas(p, { key: 'phi', v: '21' })).toBe(true);
    expect(avHas(p, { key: 'phi', v: '999' })).toBe(false);
    expect(avHas(p, { key: 'phi', v: null })).toBe(true);
    expect(avHas(byId('keo'), { key: 'phi', v: null })).toBe(false);
  });
  it('applyCh: tối thiểu loại "" = bỏ mức riêng, số = mức riêng', () => {
    const p = byId('ong'), m0 = structuredClone(p.variants!.min);
    applyCh([{ pid: 'ong', k: '27-1.6', f: 'min', o: '', v: 20 }], '', 'Chủ');
    expect(p.variants!.min!['27-1.6']).toBe(20);
    applyCh([{ pid: 'ong', k: '27-1.6', f: 'min', o: 20, v: '' }], '', 'Chủ');
    expect(p.variants!.min!['27-1.6']).toBeUndefined();
    p.variants!.min = m0;
  });
});

/* bước 5 bổ sung: ô giá "—" (units[i].no) + sửa tồn trong hồ sơ (gõ theo đơn vị) */
describe('ô giá "—" = chưa có giá', () => {
  const ln = (pid: string, unit: string, qty: number, vid: string | null = null) => ({ pid, vid, unit, qty, override: null });
  const keep = (id: string, fn: (p: ReturnType<typeof byId>) => void) => { const p = byId(id), o = structuredClone(p.units), g = structuredClone(p.gp); try { fn(p); } finally { p.units = o; p.gp = g; } };
  it('ĐV phụ "—" nhóm Thợ: POS tính giá lẻ của ĐV đó, ghi chú dòng giỏ', () => keep('oc', (p) => {
    p.gp = { 'Thợ': { p: 600 } };
    expect(calc(ln('oc', 'bịch', 1), 'Thợ')).toMatchObject({ total: 51400, rule: 'Luật 1 · giá bịch · Thợ' });
    p.units[1].no = ['Thợ'];
    expect(calc(ln('oc', 'bịch', 1), 'Thợ')).toMatchObject({ total: 60000, rule: 'Luật 1 · giá bịch · Chưa có giá Thợ cho bịch → giá lẻ' });
    expect(unitPx(p, 1, 'Thợ', null)).toEqual({ v: 60000, na: true });
  }));
  it('ĐV chính "—": nhóm đó mua giá lẻ; ĐV khác tự tính theo giá lẻ, giá riêng đặt ở ĐV khác vẫn dùng', () => keep('oc', (p) => {
    p.units[0].no = ['Thợ'];
    expect(gpOf(p, null, 'Thợ')).toBeNull();
    expect(calc(ln('oc', 'con', 2), 'Thợ')).toMatchObject({ total: 1400, rule: 'Chưa có giá Thợ cho con → giá lẻ' });
    expect(calc(ln('oc', 'bịch', 1), 'Thợ').total).toBe(60000);
    p.units[1].gp = { 'Thợ': 50000 };
    expect(calc(ln('oc', 'bịch', 1), 'Thợ').total).toBe(50000);
    expect(unitFixed(p, p.units[1], 'Thợ', null)).toBe(50000);
  }));
  it('ô Lẻ ĐV phụ "—" (không giá riêng): chưa có giá (HHM-1: người bán gõ giá); có "= giá × hệ số" thì theo giá ĐV chính × hệ số', () => keep('oc', (p) => {
    p.units[1].no = ['Lẻ']; delete p.units[1].fixed; delete p.units[1].mul;
    expect(calc(ln('oc', 'bịch', 2), 'Lẻ')).toMatchObject({ total: 0, nop: true, rule: 'Chưa có giá bịch' });
    p.units[1].mul = true;
    expect(calc(ln('oc', 'bịch', 2), 'Lẻ')).toMatchObject({ total: 140000, mainPrice: 700 });
    expect(unitPx(p, 1, 'Lẻ', null)).toEqual({ v: 70000, na: true });
  }));
  it('MH-14: hàng chưa có giá lẻ (tạo lúc nhập) → chưa có giá, người bán gõ giá; gõ giá thì tính bình thường', () => keep('oc', (p) => {
    p.base = 0;
    expect(calc(ln('oc', 'con', 2), 'Lẻ')).toMatchObject({ total: 0, nop: true, rule: 'Chưa có giá con' });
    expect(calc({ ...ln('oc', 'con', 2), override: 900 }, 'Lẻ')).toMatchObject({ total: 1800, nop: false });
  }));
  it('sửa lỗi cũ: ĐV phụ chưa có giá riêng tính theo lượng quy đổi (1 bịch 50 con ≠ giá 1 con)', () => {
    const p = byId('bl'), k = Object.keys(p.variants!.stock)[0];
    expect(calc(ln('bl', 'bịch', 1, k), 'Lẻ').total).toBe(calc(ln('bl', 'con', 50, k), 'Lẻ').total);
  });
  it('Bảng giá (Alt+B): ĐV chính "—" cho nhóm đang xem → hàng không lên bảng', () => keep('ong', (p) => {
    const has = (g: string) => prlTable({ line: 'Ống nước PVC' }, g)!.rows.some((r) => r.cells.some((c) => c?.pid === p.id));
    expect(has('Thợ')).toBe(true);
    p.units[0].no = ['Thợ'];
    expect(has('Thợ')).toBe(false);
    expect(has('Lẻ')).toBe(true);
  }));
});

describe('Hồ sơ v4 · T-4: dán bảng có cột tồn', () => {
  it('"21 2.5 41000 25" → giá + tồn · "21 1.5 - 3" → bỏ giá, tồn 3 · tồn gõ sai báo dòng', () => {
    const p = byId('ong-hs'), r = pasteParse(p, '21 2.5 41000 25\n21 1.5 - 3\n21 1.8 9000 2 hop');
    expect(r[0]).toMatchObject({ price: 41000, st: '25' });
    expect(r[1]).toMatchObject({ price: 0, st: '3' });
    expect(r[2].err).toMatch(/^tồn /);
  });
});

describe('mục 4 · Kho: gõ tồn theo đơn vị', () => {
  const oc = () => byId('oc');
  it('đọc "60", "2 bịch 5", "1,5 bịch", "1.385"', () => {
    expect(parseStk(oc(), '60')).toEqual({ v: 60 });
    expect(parseStk(oc(), '2 bịch 5')).toEqual({ v: 205 });
    expect(parseStk(oc(), '1,5 bịch')).toEqual({ v: 150 });
    expect(parseStk(oc(), '1.385')).toEqual({ v: 1385 });
    expect(parseStk(oc(), '2 bich')).toEqual({ v: 200 });
    expect(parseStk(oc(), '2b5')).toEqual({ v: 205 }); /* Hồ sơ v4 · T-4: chữ đầu đơn vị */
    expect(parseStk(oc(), '  ')).toBeNull();
  });
  it('gõ sai báo rõ', () => {
    expect(parseStk(oc(), '2 hop')).toEqual({ err: 'không có đơn vị "hop" (có: con, bịch)' });
    expect(parseStk(oc(), 'abc')).toEqual({ err: 'gõ số, VD 60 hoặc 2 bịch 5' });
    expect(parseStk(oc(), '-5')).toMatchObject({ err: expect.any(String) });
  });
  it('quy đổi hiện "= 8 bịch 40 con"', () => {
    expect(qConv(oc(), 840)).toBe('= 8 bịch 40 con');
    expect(qConv(oc(), 800)).toBe('= 8 bịch');
    expect(qConv(oc(), 40)).toBe('');
    expect(qf(1385)).toBe('1.385');
    expect(qf(1.5)).toBe('1,5');
  });
});

describe('A1 tìm cả loại (vHits)', () => {
  const ong = P('ong')!;
  it('khớp ở hàng cha → null (hiện như cũ); khớp riêng loại → đúng loại; mã SP loại', () => {
    expect(vHits('ong pvc', ong)).toBeNull();
    expect(vHits('binh minh 27 1.8', ong)).toEqual(['27-1.8']);
    expect(vHits('PVC-BM-21-16', ong)).toEqual(['21-1.6']);
    expect(vHits('binh minh 77', ong)).toEqual([]);
  });
  it('lỗi 2026-12-05: gõ Mã số loại (HH…-03) → đúng loại; gõ dở "HH…-" → các loại khớp đầu mã', () => {
    const p = { ...ong, no: 'HH00012', variants: { ...ong.variants!, no: Object.fromEntries(Object.keys(ong.variants!.stock).map((k, i) => [k, i + 1])) } };
    const k3 = Object.keys(p.variants.stock)[2];
    expect(vHits('HH00012-03', p)).toEqual([k3]);
    expect(vHits('hh00012-03', p)).toEqual([k3]);
    expect(vHits('HH00012-', p)?.length).toBe(Object.keys(p.variants.stock).length);
  });
  it('số trùng ĐÚNG giá trị loại (lỗi "day xich 4" phải gõ 44): mã vạch hàng cha có chữ số 9 vẫn ra Ø9, không lẫn Ø90', () => {
    expect((ong.bars ?? []).some((b) => b.c.includes('9'))).toBe(true); /* H8: mã vạch các loại có chữ số 9, vẫn không khớp nhầm */
    expect(vHits('binh minh 9', ong)).toEqual(['9-1.6']);
    const d18 = vHits('binh minh 1.8', ong)!;
    expect(d18).toEqual(expect.arrayContaining(['10-1.8', '11-1.8', '21-1.8', '27-1.8']));
    expect(d18.every((k) => k.endsWith('-1.8'))).toBe(true);
    expect(vHits('binh minh 99', ong)).toEqual([]);
    expect(vHits('binh minh 1010', ong)).toEqual([]); /* trước: chữ số Ø10 ghép thành 1010 → khớp nhầm */
    expect(vHits('ong 11 1.8', ong)).toEqual(['11-1.8']);
    expect(vHits('ong 1', ong)).toBeNull(); /* 1 không phải giá trị nào: như cũ */
  });
  it('spList tìm ra hàng qua loại', () => {
    expect(spList('binh minh 27 1.8', { st: 'all', cat: '', brand: '', line: '' }).map((p) => p.id)).toEqual(['ong']);
  });
});

describe('HH-6 xếp + lọc theo mốc', () => {
  const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
  const mk = (id: string, x: Partial<Product>) => ({ ...products[0], id, variants: undefined, st: 'ban', ...x }) as Product;
  it('Giá lâu chưa đổi: cũ nhất trước, chưa có mốc cuối · Mới nhập: gần nhất trước', () => {
    const l = [mk('a', { pAt: ago(30), inAt: ago(1) }), mk('b', { pAt: undefined, inAt: undefined }), mk('c', { pAt: ago(400), inAt: ago(9) })];
    expect(sortBy(l, 'gia').map((p) => p.id)).toEqual(['c', 'a', 'b']);
    expect(sortBy(l, 'nhap').map((p) => p.id)).toEqual(['a', 'c', 'b']);
    expect(agoTxt(ago(400))).toBe('1 năm 1 tháng');
    expect(agoTxt(ago(5))).toBe('5 ngày');
  });
  it('lọc Giá chưa đổi / Đang bán', () => {
    expect(stMatch(mk('x', { pAt: ago(200) }), 'gia', 6)).toBe(true);
    expect(stMatch(mk('x', { pAt: ago(200) }), 'gia', 12)).toBe(false);
    expect(stMatch(mk('x', { pAt: undefined }), 'gia', 12)).toBe(true);
    expect(stMatch(mk('x', { st: 'ngung' }), 'all')).toBe(false);
  });
});
