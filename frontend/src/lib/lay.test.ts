/* DV-10C3 bổ sung: hẹn lấy / dời / quá hẹn / nhắc lấy lần cuối từ lịch sử báo khách */
import { describe, expect, it } from 'vitest';
import { lay, layTxt, type ScItem } from './sc';

const d = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv');
const it0 = (calls: ScItem['calls'], stAt = d(0)) => ({ i: 0, kind: 'sc', st: 'xong', stAt, goi: d(0), calls, lk: [], pid: '', vid: null, name: 'Máy', hd: '', hdi: null, loi: '', tt: '', pk: '', ke: '', who: '', cong: null, inv: '' }) as ScItem;
const c = (kq: 'hen' | 'ch' | 'kn' | 'tn', x: { d?: string; nhac?: string } = {}) => ({ kq, note: '', by: 'Lan', at: new Date().toISOString(), ...x });

describe('lay', () => {
  it('dời hẹn đếm số lần, gọi không được giữ hẹn cũ', () => {
    const it = it0([c('hen', { d: d(2) }), c('hen', { d: d(4) }), c('kn', { nhac: d(1) })]);
    expect(lay(it)).toMatchObject({ hen: d(4), doi: 1, kn: 1, qh: 0 });
    expect(layTxt(it)).toMatch(/hẹn lấy .* \(dời 1 lần\)/);
  });
  it('khách chưa hẹn lại → không hẹn, có ngày nhắc', () => {
    const it = it0([c('hen', { d: d(2) }), c('ch', { nhac: d(3) })]);
    expect(lay(it).hen).toBeNull();
    expect(layTxt(it)).toMatch(/^chưa hẹn · nhắc/);
  });
  it('quá hẹn, 3 lần gọi không được → nhắc lấy lần cuối; 30 ngày → gợi ý hỏi khách bỏ', () => {
    expect(lay(it0([c('hen', { d: d(-2) })])).qh).toBe(2);
    expect(lay(it0([c('kn'), c('kn'), c('kn')])).last).toBe(true);
    const old = lay(it0([], d(-31)));
    expect([old.last, old.bo]).toEqual([true, true]);
    expect(lay(it0([], d(-3))).last).toBe(false);
  });
});
