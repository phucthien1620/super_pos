import { describe, expect, it } from 'vitest';
import { byId } from '../data/mock';
import { own, scaleVar, setCell, setTier, shown, suggest, tierRows } from './gp';
import { gpOf, unitFixed } from './pricing';

const cp = (id: string) => structuredClone(byId(id));

describe('GP-1 ô giá', () => {
  it('hàng một loại: sửa giá Thợ khi đang theo hệ số → chốt mọi nhóm như đang bán, chỉ Thợ đổi', () => {
    const p = cp('keo'), dl = gpOf(p, null, 'Đại lý');
    expect(own(p, null, 'Thợ', p.units[0])).toBeUndefined(); /* hệ số gợi ý = ô tự tính */
    setCell(p, null, 'Thợ', 'lon', 23000);
    expect(gpOf(p, null, 'Thợ')).toBe(23000);
    expect(gpOf(p, null, 'Đại lý')).toBe(dl);
    expect(own(p, null, 'Thợ', p.units[0])).toBe(23000);
  });
  it('đơn vị phụ: Lẻ = giá cố định (bỏ % giảm), nhóm = giá riêng', () => {
    const p = cp('oc'), bich = p.units[1];
    expect(shown(p, null, 'Lẻ', bich)).toBe(60000);
    setCell(p, null, 'Lẻ', 'bịch', 65000);
    expect(unitFixed(p, p.units[1], 'Lẻ', null)).toBe(65000);
  });
  it('hàng nhiều loại: ghi phần riêng của loại, loại khác giữ nguyên', () => {
    const p = cp('ong'), bo = p.units[1], b0 = shown(p, '21-1.8', 'Lẻ', bo);
    setCell(p, '21-1.6', 'Lẻ', 'bó', 350000);
    expect(shown(p, '21-1.6', 'Lẻ', bo)).toBe(350000);
    expect(shown(p, '21-1.8', 'Lẻ', bo)).toBe(b0);
    setCell(p, '21-1.6', 'Lẻ', 'cây', 40000);
    expect(p.variants!.price['21-1.6']).toBe(40000);
  });
  it('bậc thang: sửa bậc đ; loại có bậc riêng chép từ chung', () => {
    const p = cp('bang');
    const r = tierRows(p, null).find((x) => x.g === 'Thợ')!;
    setTier(p, null, r, 5200);
    expect(p.tiers!['Thợ']['cuộn'][0].v).toBe(5200);
  });
});

describe('GP-1 gợi ý theo báo giá', () => {
  it('giữ % lãi: giá × (giá báo ÷ vốn), làm tròn 100đ; ô tự tính không gợi ý', () => {
    const p = cp('bang'); p.costFix = 4000;
    const s = suggest(p, null, 4400 / 4000);
    const m = Object.fromEntries(s.map((x) => [x.id, x.nw]));
    expect(m['c|Lẻ|cuộn']).toBe(6600);
    expect(m['t|Thợ|cuộn|0']).toBe(5500);
    expect(m.floor).toBe(5000);
    expect(s.some((x) => x.id === 'c|Thợ|cuộn')).toBe(false); /* Thợ theo hệ số → tự theo giá lẻ */
    for (const x of s) x.set(p, x.nw);
    expect(p.base).toBe(6600);
    expect(p.tiers!['Thợ']['cuộn'][0].v).toBe(5500);
  });
  it('Q6 các loại khác cùng mức tăng: giá lẻ + phần riêng', () => {
    const p = cp('ong');
    setCell(p, '27-1.6', 'Lẻ', 'bó', 500000);
    scaleVar(p, '27-1.6', 1.1);
    expect(p.variants!.price['27-1.6']).toBe(57200);
    expect(p.variants!.ov!['27-1.6'].ugp!['bó']['Lẻ']).toBe(550000);
  });
});
