/* BG-1 (wireframe bg-1.html): gộp mục bộ ghim theo hàng · mục không hiện / cần dọn · lịch dương / âm (vắt năm, gõ sai) · ô POS theo loại đã ghim */
import { describe, expect, it } from 'vitest';
import { products } from '../data/mock';
import { pinGroups, pinOff, pinSched, pinShown, pinStale, pinTiles } from './items';

const ong = products.find((p) => p.id === 'ong')!, ks = Object.keys(ong.variants!.stock);
const S = (from: string, to: string, lunar = false) => ({ id: 'x', name: 'x', enabled: false, items: [], from, to, lunar });
const d = (x: Date | null | 'bad' | [Date, Date]) => (Array.isArray(x) ? x.map((y) => `${y.getDate()}/${y.getMonth() + 1}/${y.getFullYear()}`).join(' → ') : x);

describe('BG-1 bộ ghim', () => {
  it('gộp loại cùng hàng thành một ô, vị trí theo loại đầu', () => {
    const g = pinGroups([`v:ong|${ks[0]}`, 'p:keo', `v:ong|${ks[1]}`, 'c:dn-van']);
    expect(g.map((x) => x.pid ?? 'c:' + x.cat)).toEqual(['ong', 'keo', 'c:dn-van']);
    expect(g[0].vids).toEqual([ks[0], ks[1]]);
    expect(g[1].vids).toBeNull();
    expect(pinGroups([`v:ong|${ks[0]}`, 'p:ong'])[0].vids).toBeNull(); /* có cả "mọi loại" → mọi loại */
  });
  it('mục không hiện + dọn', () => {
    expect(pinOff(pinGroups(['p:khongco'])[0])).toBe('đã xoá');
    expect(pinOff(pinGroups(['v:ong|zz'])[0])).toBe('loại đã bỏ');
    expect(pinOff(pinGroups([`v:ong|${ks[0]}`, 'v:ong|zz'])[0])).toBe('');
    expect(pinStale(['p:khongco', `v:ong|${ks[0]}`, 'v:ong|zz', 'p:keo'])).toEqual(['p:khongco', 'v:ong|zz']);
  });
  it('lịch dương: trong / ngoài / vắt năm / gõ sai', () => {
    const now = new Date(2026, 10, 21);
    expect(d(pinSched(S('15/11', '31/12'), now))).toBe('15/11/2026 → 31/12/2026');
    expect(d(pinSched(S('1/5', '31/10'), now))).toBe('1/5/2027 → 31/10/2027'); /* đã qua → đợt năm sau */
    expect(d(pinSched(S('20/12', '10/01'), new Date(2027, 0, 5)))).toBe('20/12/2026 → 10/1/2027');
    expect(pinSched(S('32/1', '5/2'), now)).toBe('bad');
    expect(pinSched(S('30/2', '5/3'), now)).toBe('bad');
    expect(pinSched(S('', ''), now)).toBeNull();
    expect(pinShown({ ...S('15/11', '31/12') }, now)).toBe(true);
    expect(pinShown({ ...S('1/5', '31/10'), enabled: true }, now)).toBe(false); /* có lịch: theo lịch, không theo nút */
    expect(pinShown({ ...S('x', ''), enabled: true }, now)).toBe(true); /* gõ sai: theo nút */
  });
  it('lịch âm: Tết sắp tới đổi ra dương', () => {
    /* Tết Đinh Mùi 2027 = 6/2/2027 → 10/1 âm = 15/2/2027; 20/12 âm (Bính Ngọ) = 27/1/2027 */
    expect(d(pinSched(S('20/12', '10/1', true), new Date(2026, 10, 21)))).toBe('27/1/2027 → 15/2/2027');
    expect(pinShown({ ...S('20/12', '10/1', true) }, new Date(2027, 1, 1))).toBe(true);
    /* Tết Bính Ngọ 2026 = 17/2/2026 */
    expect(d(pinSched(S('1/1', '1/1', true), new Date(2026, 0, 1)))).toBe('17/2/2026 → 17/2/2026');
  });
  it('POS: ô theo loại đã ghim, mọi loại thắng, nhóm không lặp', () => {
    const t = pinTiles([`v:ong|${ks[0]}`, 'v:ong|zz', 'p:keo', 'c:dn-van']);
    expect(t.ids[0]).toBe('ong'); expect(t.vk.get('ong')).toEqual([ks[0]]);
    expect(t.ids.filter((x) => x === 'keo').length).toBe(1);
    expect(pinTiles([`v:ong|${ks[0]}`, 'p:ong']).vk.get('ong')).toBeNull();
  });
});
