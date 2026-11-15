import { describe, expect, it } from 'vitest';
import { byId } from '../data/mock';
import { skuOf } from './pricing';
import { combos, fullName, hangCut, hangLab, mateWord, noteKey, noteMatch, noteScope, priceLines, prlTable, setKey, specHit, specMatch, SPMAX, vn } from './variant';
import type { Product } from './types';

describe('VAR-05 tên / mã loại', () => {
  it('tên ngắn theo thứ tự thuộc tính, kèm tiền tố', () => {
    expect(vn(byId('ong'), '21-1.6')).toBe('Ø21/1.6');
    expect(fullName({ pid: 'bl', vid: 'M8-30-Inox' })).toBe('Bu lông lục giác M8/30/Inox');
    expect(fullName({ pid: 'keo', vid: null })).toBe('Keo dán ống PVC');
  });
  it('mã loại = mã gốc + mã từng giá trị', () => {
    expect(skuOf(byId('ong'), '21-1.6')).toBe('PVC-BM-21-16');
    expect(skuOf(byId('bl'), 'M8-30-Thép mạ')).toBe('BL-LG-M8-30-TM');
  });
  it('mọi tổ hợp 3 thuộc tính, gồm cả chưa có SKU', () => {
    expect(combos(byId('bl'))).toHaveLength(18);
    expect(Object.keys(byId('bl').variants!.stock)).toHaveLength(16);
  });
  it('gõ thông số khớp mọi thuộc tính; thiếu thì ra nhiều loại', () => {
    expect(specMatch(byId('bl'), 'bu long m8 30 inox').hits).toEqual(['M8-30-Inox']);
    expect(specMatch(byId('bl'), 'bu long thep m6')).toMatchObject({ specs: ['thep', 'm6'] });
    expect(specMatch(byId('bl'), 'bu long thep m6').hits.length).toBeGreaterThan(1);
    expect(specMatch(byId('bl'), 'BL-LG-M8-30-IN').hits).toEqual(['M8-30-Inox']);
    expect(specMatch(byId('ong'), 'ong ø21 1.6').hits).toEqual(['21-1.6']);
  });
});

describe('CNT-13 phạm vi ghi chú', () => {
  const sku = { pid: 'bl', vid: 'M8-30-Inox', level: 'warn' as const, text: 'a', by: '' };
  const at = { pid: 'ong', at: { i: 0, v: '27' }, level: 'normal' as const, text: 'b', by: '' };
  const all = { pid: 'ong', level: 'normal' as const, text: 'c', by: '' };
  it('chỉ loại / theo thuộc tính / mọi loại', () => {
    expect(noteMatch(sku, { pid: 'bl', vid: 'M8-30-Inox' })).toBe(true);
    expect(noteMatch(sku, { pid: 'bl', vid: 'M8-30-Thép mạ' })).toBe(false);
    expect(noteMatch(at, { pid: 'ong', vid: '27-1.8' })).toBe(true);
    expect(noteMatch(at, { pid: 'ong', vid: '21-1.6' })).toBe(false);
    expect(noteMatch(all, { pid: 'ong', vid: '21-1.6' })).toBe(true);
    expect(noteMatch(all, { pid: 'co', vid: null })).toBe(false);
  });
  it('khoá và mô tả phạm vi', () => {
    expect(new Set([noteKey(sku), noteKey(at), noteKey(all)]).size).toBe(3);
    expect(noteScope(sku)).toBe('chỉ loại M8/30/Inox');
    expect(noteScope(at)).toBe('mọi loại Đường kính (Ø) = Ø27');
    expect(noteScope(all)).toBe('mọi loại');
  });
});

describe('Lát P · bảng giá: mỗi hãng một cột, thuộc tính theo hàng ngang', () => {
  const L = { line: 'Ống nước PVC' };
  it('gom 4 hãng cùng dòng, cột = thương hiệu (trường của hàng)', () => {
    expect(priceLines()[0]).toBe('Ống nước PVC');
    expect(prlTable(L, 'Lẻ')!.cols.map((c) => c.brand)).toEqual(['Bình Minh', 'Hoa Sen', 'Đạt Hoà', 'Stoman']);
  });
  it('hàng = Ø × độ dày, khối = thuộc tính nhiều giá trị hơn (Ø); giá theo nhóm; ★ chỉ so cùng thông số', () => {
    const t = prlTable(L, 'Thợ')!, r = (v: string) => t.rows.find((x) => x.vals.join('/') === v)!;
    expect(t.A.map((a) => a.label)).toEqual(['Đường kính (Ø)', 'Độ dày (mm)']);
    expect(t.ax).toBe(0);
    expect(t.rows.filter((x) => x.grp === '21').map((x) => x.vals[1])).toEqual(['1.5', '1.6', '1.8', '2.5', '3.0']);
    expect(r('21/1.6').cells[0]!.price).toBe(36100); /* 38.000 × 0,95 */
    expect(r('21/1.8').cells.filter((c) => c?.star).map((c) => c!.pid)).toEqual(['ong-hs']);
    expect(r('21/1.6').cells[0]!.star).toBeFalsy(); /* BM 1.6 đắt hơn Stoman 1.6 */
    expect(r('9/1.6').cells.filter(Boolean)).toHaveLength(1); /* chỉ Bình Minh có Ø9: không ★ */
  });
  it('⇄ đổi khối: độ dày làm khối', () => {
    const t = prlTable(L, 'Lẻ', { ax: 1 })!;
    expect(t.rows[0].vals[1]).toBe('1.5');
    expect(t.rows[0].grp).toBe('1.5');
  });
  it('B3: hãng khác đơn vị bán → mixed, ★ không so khác đơn vị', () => {
    const p = byId('ong-dh'), u = p.saleUnit; p.saleUnit = 'm';
    try {
      const t = prlTable(L, 'Lẻ')!, r = t.rows.find((x) => x.vals.join('/') === '21/1.5')!;
      expect(t.mixed).toBe(true);
      expect(r.cells[2]!.star).toBeFalsy(); /* Đạt Hoà (m) không so với Hoa Sen (cây) */
    } finally { p.saleUnit = u; }
  });
  it('bộ so giá: thuộc tính chung; dòng không có thuộc tính chung → bad', () => {
    expect(setKey(['Ống nước PVC'])?.key).toBe('phi');
    const t = prlTable({ set: { n: 'Thử', lines: ['Ống nước PVC', 'Chưa có'] } }, 'Lẻ')!;
    expect(t.kind).toBe('set');
    expect(t.rows[0].vals[0]).toBe('Ống nước PVC');
    expect(t.rows.find((r) => r.vals[1] === '21')!.cells[0]!.from).toBe(true); /* BM Ø21 có nhiều độ dày: "từ" giá thấp nhất */
  });
});

describe('Lát P2 · bảng giá: thuộc tính 3 trong hàng, tách cột con', () => {
  const BL = { line: 'Bu lông lục giác' };
  it('mặc định f3 = Tất cả: thuộc tính 3 nằm trong hàng, đủ loại có thật', () => {
    const t = prlTable(BL, 'Lẻ')!;
    expect(t.f3).toBeNull();
    expect(t.ord.map((i) => t.A[i].label)).toEqual(['Cỡ ren', 'Dài (mm)', 'Chất liệu']);
    expect(t.rows).toHaveLength(16);
    expect(t.cols.map((c) => c.brand)).toEqual(['Inox Việt', 'Thép Nam']);
    expect(t.rows.every((r) => r.cells.filter((c) => c?.star).length <= 1)).toBe(true);
  });
  it('chọn một giá trị thuộc tính 3 = lọc, còn 2 cột nhãn', () => {
    const t = prlTable(BL, 'Lẻ', { f3: 'Inox' })!;
    expect(t.A).toHaveLength(2);
    expect(t.rows.every((r) => r.cells.some((c) => c && /Inox$/.test(c.vid)))).toBe(true);
  });
  it('tách cột Chất liệu: cột = hãng × giá trị; ★ chỉ so trong cùng cột con', () => {
    const t = prlTable(BL, 'Lẻ', { sp: 'cl' })!;
    expect(t.sp?.key).toBe('cl');
    expect(t.cols.map((c) => c.brand + ' ' + c.sv)).toEqual(['Inox Việt Inox', 'Inox Việt Thép mạ', 'Thép Nam Inox', 'Thép Nam Thép mạ']);
    expect(t.rows).toHaveLength(9);
    expect(t.third).toBeNull();
    for (const r of t.rows) for (const sv of ['Inox', 'Thép mạ']) expect(r.cells.filter((c) => c?.star && c.sv === sv).length).toBeLessThanOrEqual(1);
    const r = t.rows.find((x) => x.vals.join('/') === 'M6/20')!;
    expect(r.cells[0]!.vid).toBe('M6-20-Inox');
    expect(r.cells[2]!.star).toBe(true); /* Thép Nam Inox rẻ hơn Inox Việt Inox */
  });
  it('quá SPMAX cột: không tách được (4 hãng ống × số Ø)', () => {
    const t = prlTable({ line: 'Ống nước PVC' }, 'Lẻ', { sp: 'phi' })!;
    expect(t.sps.find((x) => x.key === 'phi')!.ok).toBe(false);
    expect(t.sp).toBeNull();
    expect(4 * t.sps.find((x) => x.key === 'phi')!.n).toBeGreaterThan(SPMAX);
  });
  it('dòng chỉ 1 hãng: tự tách cột theo thuộc tính cuối; sp = \'\' tắt', () => {
    const t = prlTable({ line: 'Sơn nước nội thất' }, 'Lẻ')!;
    expect(t.sp?.key).toBe('co');
    expect(t.rows.map((r) => r.vals[0])).toEqual(['Đỏ', 'Trắng', 'Xanh']);
    expect(prlTable({ line: 'Sơn nước nội thất' }, 'Lẻ', { sp: '' })!.sp).toBeNull();
  });
});

describe('lọc loại theo giá trị có chữ đơn vị (4mm, M8)', () => {
  const p = { variants: { attrs: [{ label: 'Dày', values: [] }] } } as unknown as Product;
  it('gõ số khớp đúng phần số, không khớp số chứa nó', () => {
    expect(specHit(p, '4mm', '4')).toBe(true);
    expect(specHit(p, '14mm', '4')).toBe(false);
    expect(specHit(p, 'M8', '8')).toBe(true);
    expect(specHit(p, '1.6mm', '1.6')).toBe(true);
    expect(specHit(p, '21', '21')).toBe(true);
    expect(specHit(p, '21', '2')).toBe(false);
  });
  it('gõ dở số + chữ khớp đầu giá trị', () => {
    expect(specHit(p, '4mm', '4m')).toBe(true);
    expect(specHit(p, '14mm', '4m')).toBe(false);
    expect(specHit(p, '4mm', '4mm')).toBe(true);
  });
});

describe('POS đợt 24/10 · nhãn "Hàng" (Cả dòng hàng)', () => {
  const P = (code: string, name: string, brand = '') => ({ code, name, brand }) as Product;
  it('chữ phân biệt; khác hãng (không phải hãng đông nhất) thì ghép hãng', () => {
    const ms = [P('a', 'Mũi khoan sắt', 'Tiến'), P('b', 'Mũi khoan thép', 'Tiến'), P('c', 'Mũi khoan inox', 'Tiến'), P('d', 'Mũi khoan inox', 'Bosch'), P('e', 'Mũi khoan inox', 'Bosch')];
    expect(ms.map((m) => hangLab(m, ms))).toEqual(['sắt', 'thép', 'inox', 'd', 'e']); /* C-2: trùng cả tên lẫn hãng → Mã SP */
    const m2 = ms.slice(0, 3).concat(P('d', 'Mũi khoan inox Bosch', 'Bosch'));
    expect(hangLab(m2[3], m2)).toBe('inox Bosch');
    expect(mateWord(m2)).toBe('hàng');
  });
  it('C-1: chỉ khác hãng → tên hãng, đầu hộp ghi "hãng"', () => {
    const ms = [P('x', 'Ống PVC', 'Bình Minh'), P('y', 'Ống PVC', 'Hoa Sen')];
    expect(ms.map((m) => hangLab(m, ms))).toEqual(['Bình Minh', 'Hoa Sen']);
    expect(mateWord(ms)).toBe('hãng');
  });
  it('cắt 18 ký tự', () => expect(hangCut('Ống nhựa xoắn chịu lực cao')).toBe('Ống nhựa xoắn chị…'));
});
