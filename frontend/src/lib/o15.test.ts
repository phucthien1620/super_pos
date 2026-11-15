/* O-1 tìm theo đầu số · O-5 gợi ý / chặn trùng bộ so giá ("đồng ý O-1…O-6", 2026-10-26) */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { byId, products } from '../data/mock';
import { bandHits } from './band';
import type { Product } from './types';
import { preFilter, setOf, setSug, specHit, specMatch, specPre, sugName } from './variant';

describe('O-1 đầu số', () => {
  it('bán theo dải: "b 5" chưa có số đúng → các số bắt đầu bằng 5, đánh dấu pre; "b 52" → đúng số', () => {
    const h = bandHits('b 5', products);
    expect(h.length).toBeGreaterThan(0);
    expect(h.every((x) => x.pre && /-B-5\d+$/.test(x.k))).toBe(true);
    expect(bandHits('b 52', products).every((x) => !x.pre && x.k.endsWith('-52'))).toBe(true);
  });
  it('specPre: khớp đầu số, không khớp giữa số, không khớp chính nó', () => {
    const p = byId('cuaro');
    expect(specPre(p, 'Răng-B-52', '5')).toBe(true);
    expect(specPre(p, 'Răng-B-52', '2')).toBe(false); /* 2 không ra 52 */
    expect(specPre(p, 'Răng-B-52', '52')).toBe(false);
  });
  it('ô tìm POS → hộp chọn loại: từ số gõ dở được giữ lại cho ô lọc, không thêm thẳng (thuộc tính số thường, không phải kiểu Số)', () => {
    const m = specMatch(byId('bl'), 'bu long m8 3');
    expect(m.specs).toContain('3');
    expect(m.hits).toEqual([]);
    expect(specMatch(byId('bl'), 'bu long m8 30 inox').hits).toEqual(['M8-30-Inox']);
  });
  it('preFilter: từ số có loại khớp đúng thì không dùng đầu số; chưa có thì đầu số xếp sau', () => {
    const p = byId('cuaro'), ks = Object.keys(p.variants!.stock), hit = (k: string, t: string) => specHit(p, k, t), pre = (k: string, t: string) => specPre(p, k, t);
    const a = preFilter(ks, ['b', '52'], hit, pre);
    expect(a.pre.size).toBe(0);
    expect(a.list.every((k) => k.endsWith('-B-52'))).toBe(true);
    const b = preFilter(ks, ['b', '5'], hit, pre);
    expect(b.pre.size).toBe(b.list.length);
    expect(b.list.every((k) => /-B-5\d$/.test(k))).toBe(true);
    expect(b.list.length).toBeLessThanOrEqual(40);
  });
});

describe('O-5 bộ so giá', () => {
  const mk = (id: string, line: string, cat: string): Product => ({ ...structuredClone(byId('ong')), id, code: id, name: line + ' ' + id, line, cat });
  const add = [mk('t-co', 'Co PVC 90°', 'dn-van'), mk('t-te', 'Tê PVC', 'dn-van')];
  beforeAll(() => { products.push(...add); });
  afterAll(() => { add.forEach((p) => products.splice(products.indexOf(p), 1)); });
  it('gợi ý ghép các dòng chung thuộc tính cùng nhóm cấp 1; chứa trọn bộ cũ → gộp; đã có đúng bộ / bỏ qua → không gợi ý', () => {
    const sug = setSug([]);
    const g = sug.find((x) => x.lines.includes('Co PVC 90°'))!;
    expect(g.lines).toEqual(expect.arrayContaining(['Ống nước PVC', 'Co PVC 90°', 'Tê PVC']));
    expect(g.n).toMatch(/PVC · Đường kính/);
    const old = [{ n: 'Phụ kiện PVC', lines: ['Co PVC 90°', 'Tê PVC'] }];
    expect(setSug(old).find((x) => x.lines.includes('Co PVC 90°'))!.sub?.n).toBe('Phụ kiện PVC');
    expect(setSug([{ n: 'Đủ', lines: [...g.lines].reverse() }]).some((x) => x.lines.includes('Co PVC 90°'))).toBe(false);
    expect(setSug([], [[...g.lines].sort().join('|')]).some((x) => x.lines.includes('Co PVC 90°'))).toBe(false);
  });
  it('chặn trùng tập dòng (khác thứ tự vẫn là trùng) · tên gợi ý theo chữ chung', () => {
    expect(setOf([{ n: 'A', lines: ['Tê PVC', 'Co PVC 90°'] }], ['Co PVC 90°', 'Tê PVC'])?.n).toBe('A');
    expect(setOf([{ n: 'A', lines: ['Tê PVC', 'Co PVC 90°', 'Ống nước PVC'] }], ['Co PVC 90°', 'Tê PVC'])).toBeUndefined();
    expect(sugName(['Co PVC 90°', 'Tê PVC'])).toMatch(/^PVC/);
  });
});
