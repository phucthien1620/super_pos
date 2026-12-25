import { describe, expect, it } from 'vitest';
import { byId } from '../data/mock';
import { calc } from './pricing';
import { amShow, amtTxt, anchors, hasAmt, parseQty, pourTake, qtyTxt, wholeChip } from './small';
import { noPin, smallCalc, lnQ } from './small';

describe('RLN-1 C1', () => {
  it('trần giá 1 đơn vị làm tròn lên 1.000 như nút lượng nhanh', () => expect(smallCalc(byId('xang'), 0.9, 27500)!.total).toBe(28000));
  it('dòng HĐ: chữ quầy gõ khi đủ dòng, phần trả đổi sang chữ đo', () => {
    expect(lnQ({ qty: 0.5, unit: 'lít', as: '1 xị × 2 phần' })).toBe('1 xị × 2 phần');
    expect(lnQ({ qty: 0.5, unit: 'lít', as: '1 xị × 2 phần' }, 0.25)).toBe('1 xị');
    expect(lnQ({ qty: 0.2, unit: 'kg' })).toBe('200 g');
    expect(lnQ({ qty: 2, unit: 'bao' })).toBe('2 bao');
  });
});

const line = (pid: string, s: string, group = 'Lẻ') => {
  const p = byId(pid), x = parseQty(p, s);
  if ('err' in x && x.err) throw new Error(x.err);
  return calc({ pid, vid: null, unit: p.units[0].n, qty: (x as { qty: number }).qty, override: null }, group);
};

describe('UOM-16: mốc dưới bằng tiền + 3 luật (xăng 27.000/lít; 1 xị = 10.000, ½ lít = 18.000)', () => {
  it('mốc ra đúng tiền đã gõ (% không làm tròn)', () => {
    expect(line('xang', '1 xị').total).toBe(10000);
    expect(line('xang', '½ lít').total).toBe(18000);
  });
  it('giữa hai mốc = giá / lít của mốc dưới × lượng', () => {
    const r = line('xang', '0,3 lít');
    expect(r.total).toBe(12000);
    expect(r.rule).toMatch(/theo giá 1 xị/);
  });
  it('(1) không đắt hơn mốc kế trên', () => {
    const r = line('xang', '0,48 lít');
    expect(r.total).toBe(18000);
    expect(r.rule).toMatch(/bằng ½ lít/);
    expect(line('xang', '0,7 lít').total).toBe(26000); /* theo ½ lít, dưới 1 lít 27.000 */
  });
  it('(2) dưới mốc nhỏ nhất nhân xuống; (3) từ 1 đơn vị trở lên là giá thường', () => {
    expect(line('xang', '100ml').total).toBe(4000);
    expect(line('xang', '3 lít')).toMatchObject({ total: 81000, rule: 'Nhóm giá Lẻ' });
  });
  it('mốc theo nhóm hàng (Bóng PU · nhóm Sơn: 100 g +40%, 300 g +25%, 500 g +10%) và giá nhóm Thợ', () => {
    expect(anchors(byId('pu')).map((a) => a.at)).toEqual([0.1, 0.3, 0.5]);
    expect([line('pu', '100g').total, line('pu', '200g').total, line('pu', '7 lạng').total]).toEqual([26000, 51000, 139000]);
    expect(line('pu', '100g', 'Thợ').total).toBe(24000); /* 171.000 × 0,1 × 1,4 = 23.940 → 24.000 */
  });
  it('chữ đo sai họ → báo; hàng không có mốc thì không có ◔', () => {
    expect(parseQty(byId('keo'), '200g')).toMatchObject({ err: expect.stringMatching(/tính theo lon/) });
    expect([hasAmt(byId('xang')), hasAmt(byId('keo')), hasAmt(byId('sonkova'))]).toEqual([true, false, true]);
  });
  it('LN-1: hàng nhiều loại kg có mốc → có ◔', () => {
    const v = { ...byId('pu'), small: [{ at: 0.1, pct: 10 }], variants: { attrs: [{ key: 'm', label: 'Màu', values: ['Trắng'] }], stock: { Trắng: 1 }, price: { Trắng: 160000 } } } as unknown as Parameters<typeof hasAmt>[0];
    expect(hasAmt(v)).toBe(true);
  });
  it('hiện / in theo lượng khách mua (UOM-09/10)', () => {
    expect([qtyTxt('kg', 0.2), qtyTxt('lít', 0.5), qtyTxt('lít', 0.25), qtyTxt('m', 0.3)]).toEqual(['200 g', '½ lít', '1 xị', '3 tấc']);
    expect(amShow('2 xị', 18000)).toMatchObject({ n: 2, per: 'xị' });
    expect(amShow('3 tấc', 5000)).toMatchObject({ n: 1, per: '3 tấc' });
    expect(amtTxt('2 xị', 17000)).toBe('2 xị × 8.500');
  });
});

describe('VAR-10: sơn đong lẻ từ thùng đang khui', () => {
  it('giá / lít = giá thùng Đỏ 18L ÷ 18 = 66.000; 1 xị +40% = 24.000; tồn = lít đang khui + thùng nguyên', () => {
    const r = calc({ pid: 'sonkova', vid: 'Đỏ-18L', unit: 'lon', qty: 0.25, override: null, pour: { size: 18 } }, 'Lẻ');
    expect(r).toMatchObject({ total: 24000, mainUnit: 'lít', stock: 48.5, below: false });
  });
  it('bán hơn phần đang khui → tự khui thùng mới', () => {
    const p = byId('sonkova'), msg = pourTake(p, 'Đỏ-18L', 13);
    expect(msg).toEqual(['Đã khui thùng mới Đỏ/18L']);
    expect([p.variants!.stock['Đỏ-18L'], p.pour!.open!['Đỏ-18L']]).toEqual([1, 17.5]);
  });
});

describe('CL-4b: chip nguyên thùng của hàng đong lẻ', () => {
  it('ghi theo cỡ đang chọn; hết tồn → "Hết thùng nguyên"', () => {
    const p = byId('sonkova');
    expect(wholeChip(p, 'Trắng-18L')).toEqual({ n: p.variants!.stock['Trắng-18L'], txt: 'Nguyên thùng 18L' });
    const keep = p.variants!.stock['Trắng-18L']; p.variants!.stock['Trắng-18L'] = 0;
    expect(wholeChip(p, 'Trắng-18L').txt).toBe('Hết thùng nguyên');
    p.variants!.stock['Trắng-18L'] = keep;
  });
});

describe('RS-3 noPin', () => {
  it('bỏ câu cần PIN', () => {
    expect(noPin('Giá 85.000đ/cây thấp hơn giá sàn. Cần PIN Người nhà/Chủ.')).toBe('Giá 85.000đ/cây thấp hơn giá sàn.');
    expect(noPin('Giảm / xoá nợ 50.000đ cho An. Cần Người nhà / Chủ duyệt.')).toBe('Giảm / xoá nợ 50.000đ cho An.');
    expect(noPin('3 dòng dưới giá sàn. Cần PIN Người nhà/Chủ (một lần cho cả lượt).')).toBe('3 dòng dưới giá sàn.');
    expect(noPin('Lan chỉ lấy hàng đã trả: ghi nợ cần PIN Chủ / Người nhà')).toBe('Lan chỉ lấy hàng đã trả: ghi nợ');
    expect(noPin('Vượt hạn mức mỗi lần của Lan (500.000đ): cần PIN')).toBe('Vượt hạn mức mỗi lần của Lan (500.000đ)');
    expect(noPin('Người lấy Tư chưa có trong danh sách: xác nhận bằng PIN')).toBe('Người lấy Tư chưa có trong danh sách');
    expect(noPin('Hoàn 20.000đ HĐ HD1 do giao thiếu.')).toBe('Hoàn 20.000đ HĐ HD1 do giao thiếu.');
  });
});
