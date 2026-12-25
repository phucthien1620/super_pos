import { describe, expect, it } from 'vitest';
import { bgDiff, bgTxt, feeDue, fixBg, type ScBg, holdG, holdMine, holdN, holdNeed, partLbl, remOf, scDue, warn, type Sc, type ScItem } from './sc';
import { temBody } from '../svc/scPrint';
import { shop } from '../data/mock';

const iso = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
const IT: ScItem = { i: 0, kind: 'bh', pid: null, vid: null, name: 'Máy khoan Bosch', hd: 'HD000812', hdi: 0, loi: 'Không quay', tt: 'Trầy', pk: 'Pin', ke: 'K2-03',
  st: 'xl', who: '', cong: null, lk: [], inv: '', stAt: iso(0) };
const sc = (o: Partial<Sc> = {}, it: Partial<ScItem> = {}): Sc => ({ no: 'SC000001', cid: '', name: 'Chị Mai', phone: '0912 555 777', hen: iso(3).slice(0, 10), rule: [30, 90, 15],
  fee: false, at: iso(-1), by: 'Lan', items: [{ ...IT, ...it }], logs: [], ...o });

describe('DV-C1 nhắc + tem', () => {
  it('HEN-1: khách đang chờ lên đầu · Thay vật tư chưa hẹn nhắc ngay · Sửa chữa đã kiểm chưa hẹn nhắc ngay · chưa kiểm giữ 2 ngày', () => {
    expect(remOf(sc({ cho: true, hen: iso(-2).slice(0, 10) }, { tv: true, st: 'xl' }))).toBe('Khách đang chờ');
    expect(remOf(sc({ cho: true }, { tv: true, st: 'xong' }))).not.toBe('Khách đang chờ');
    expect(remOf(sc({ hen: '', at: iso(0) }, { tv: true, st: 'xl' }))).toBe('Chưa hẹn trả · báo khách ngày lấy');
    expect(remOf(sc({ hen: '', at: iso(0) }, { kind: 'sc', st: 'bg', stAt: iso(0) }))).toBe('Kiểm tra xong, chưa hẹn · báo khách giá + ngày lấy');
    expect(remOf(sc({ hen: '', at: iso(0) }, { kind: 'sc', st: 'nhan' }))).toBeNull();
    expect(remOf(sc({ hen: '', at: iso(-2) }, { kind: 'sc', st: 'kiem' }))).toBe('Chưa hẹn trả · chưa báo khách 2 ngày');
  });
  it('TRE scDue: trễ hẹn / quá ngày chưa lấy = đỏ · hẹn hôm nay, mai = vàng · chờ khách duyệt không nhãn', () => {
    expect(scDue(sc({ hen: iso(-2).slice(0, 10) }))).toMatchObject({ late: true, txt: 'Trễ hẹn 2 ngày' });
    expect(scDue(sc({}, { st: 'xong', stAt: iso(-31) }))).toMatchObject({ late: true, txt: 'Quá 31 ngày chưa lấy' });
    expect(scDue(sc({ hen: iso(1).slice(0, 10) }))).toMatchObject({ late: false, txt: 'Hẹn ngày mai' });
    expect(scDue(sc({}, { st: 'bg', stAt: iso(-3) }))).toBeUndefined();
    expect(scDue(sc({ hen: iso(-2).slice(0, 10) }, { st: 'tra' }))).toBeUndefined();
  });
  it('trễ hẹn · xong chưa lấy quá số ngày nhắc (theo quy định khách ký) · hẹn ngày mai', () => {
    expect(warn(sc({ hen: iso(-2).slice(0, 10) }))).toBe('Trễ hẹn 2 ngày');
    expect(warn(sc({}, { st: 'xong', stAt: iso(-31) }))).toBe('Xong, chưa lấy 31 ngày');
    expect(warn(sc({ rule: [40, 90, 15] }, { st: 'xong', stAt: iso(-31) }))).toBe('');
    expect(remOf(sc({ hen: iso(1).slice(0, 10) }))).toBe('Hẹn trả ngày mai');
    expect(remOf(sc({}, { st: 'bg', stAt: iso(-3) }))).toMatch(/Chờ khách duyệt báo giá 3 ngày/);
    expect(remOf(sc({}, { st: 'tra' }))).toBeNull();
    const lg = [{ i: 0, ev: 'lk', txt: 'Chờ mua linh kiện · thiếu: Công tắc (cần 1, còn 0); Chổi than (cần 2, còn 1)', by: 'Lan', at: iso(-3) }]; /* DV-17 W3 */
    expect(remOf(sc({ logs: lg }, { kind: 'sc', tv: true, st: 'lk', stAt: iso(-3) }))).toBe('Chờ mua linh kiện 3 ngày: Công tắc +1');
    expect((remOf(sc({ logs: lg }, { kind: 'sc', tv: true, st: 'lk', stAt: iso(-1) })) ?? '')).not.toMatch(/Chờ mua/);
  });
  it('tem nội bộ: 4 số cuối SĐT · gửi ngoài: không khách, không cửa hàng, không HĐ trừ khi tick', () => {
    shop.store.phone = '0292 3 888 999';
    const n = temBody(sc(), sc().items, { mau: 'noi', pk: true }).join('');
    expect(n).toContain('Chị Mai · …5777'); expect(n).not.toContain('0912'); expect(n).toContain('PK-SC000001-1');
    const g = temBody(sc(), sc().items, { mau: 'ngoai', pk: false }).join('');
    expect(g).not.toMatch(/Chị Mai|5777|0292|HD000812/); expect(g).toContain('SC000001-1');
    const g2 = temBody(sc(), sc().items, { mau: 'ngoai', pk: false, sdt: true, hd: true }).join('');
    expect(g2).toContain('0292 3 888 999'); expect(g2).toContain('HD000812');
  });
});

describe('DV-C2 nhắc', () => {
  it('gửi hãng quá số ngày (Mẫu in › Dịch vụ) → Hỏi hãng · món cũ đổi BH chờ trả NCC · khách bỏ', () => {
    expect(warn(sc({}, { st: 'hang', ext: { to: 'Bosch Cần Thơ', d: iso(-8).slice(0, 10) } }))).toBe('Hỏi hãng: Bosch Cần Thơ 8 ngày chưa về');
    expect(warn(sc({ hen: iso(5).slice(0, 10) }, { st: 'hang', ext: { to: 'Bosch', d: iso(-7).slice(0, 10) } }))).toBe('');
    expect(remOf(sc({}, { st: 'tra', doi: { old: 'ncc', doc: 'XB000001' } }))).toBe('Món cũ đổi BH chờ trả NCC: SC000001-1');
    expect(remOf(sc({}, { st: 'tra', doi: { old: 'ncc', ncc: '2026-11-04' } }))).toBeNull();
    expect(warn(sc({}, { st: 'bo' }))).toBe('Khách bỏ · chờ xử lý');
  });
});

describe('DV-6', () => {
  it('nhãn trả dở · khách lấy về thu phí như từ chối', () => {
    const it0 = { ...IT, st: 'tra' as const }, it1 = { ...IT, i: 1, st: 'xong' as const };
    expect(partLbl(sc({ items: [it0, it1] }))).toBe('Đã trả 1 / 2');
    expect(partLbl(sc({ items: [it0] }))).toBe('');
    expect(partLbl(sc({ items: [it1] }))).toBe('');
    expect(feeDue({ ...IT, kind: 'sc', st: 'lv', fee: 50000 })).toBe(50000);
    expect(feeDue({ ...IT, kind: 'sc', st: 'xong', fee: 50000 })).toBe(0);
  });
});

describe('DV-7B món đang giữ', () => {
  it('nhóm theo bước · cần làm · Của tôi', () => {
    const I = (o: Partial<ScItem>) => ({ ...IT, kind: 'sc' as const, ...o });
    expect([I({ st: 'xong' }), I({ st: 'cho' }), I({ st: 'bg' }), I({ st: 'nhan' }), I({ st: 'hang' }), I({ st: 'tra' })].map((x) => holdG(x, true))).toEqual([0, 1, 2, 3, 4, null]);
    expect(holdG(I({ st: 'cho' }), false)).toBe(3); /* nhân viên: đề nghị đã gửi nằm ở nhóm đang kiểm */
    expect(holdNeed(I({ st: 'xong', goi: null }), false)).toBe(true);
    expect(holdNeed(I({ st: 'xong', goi: iso(0) }), false)).toBe(false);
    expect(holdNeed(I({ st: 'xong' }), false)).toBe(false); /* món xong trước nâng cấp (máy chủ đặt goi) */
    expect([holdNeed(I({ st: 'cho' }), true), holdNeed(I({ st: 'cho' }), false)]).toEqual([true, false]);
    expect([holdNeed(I({ st: 'nhan', stAt: iso(0) }), false), holdNeed(I({ st: 'nhan', stAt: iso(-1) }), false), holdNeed(I({ st: 'xl' }), true)]).toEqual([false, true, false]);
    expect(holdN([sc({}, { st: 'bg' }), sc({}, { st: 'xl' })], false)).toBe(1);
    const s = sc({ by: 'Hùng' }, { st: 'cho', de: { by: 'Lan' } });
    expect([holdMine(s, s.items[0], 'Lan'), holdMine(s, s.items[0], 'Hùng'), holdMine(s, s.items[0], 'Tuấn')]).toEqual([true, true, false]);
  });
});

describe('DV-9C1 fixBg', () => {
  const b = (amts: number[]): ScBg => ({ n: 1, cong: 100000, lk: [{ pid: 'keo', vid: null, unit: 'lon', q: 1 }, { pid: 'bang', vid: null, unit: 'cuộn', q: 3 }], amts, tot: null, why: '', by: '', at: '' });
  const amt = (x: { q: number }) => x.q * 6000;
  it('đủ tiền: giữ nguyên', () => { const x = b([24000, 18000]); expect(fixBg(x, amt)).toBe(x); });
  it('thiếu (trước DV-8) / số 0 (trang cũ): tính theo giá hiện tại, tổng lại, đánh dấu ≈', () => {
    expect(fixBg(b([]), amt)).toMatchObject({ amts: [6000, 18000], tot: 124000, est: true });
    expect(fixBg(b([24000, 0]), amt)).toMatchObject({ amts: [24000, 18000], tot: 142000, est: true });
  });
});

describe('DV-9C5 · C6 bảng thẳng cột, tin gửi khách', () => {
  const P = { pid: 'phot', vid: null, unit: 'cái', q: 1 }, K = { pid: 'bang', vid: null, unit: 'cuộn', q: 2 }, T = { pid: 'tu', vid: null, unit: 'cái', q: 1 };
  const b1: ScBg = { n: 1, cong: 150000, lk: [P, K], amts: [90000, 12000], tot: 252000, why: '', by: 'Chú Tư', at: '' };
  const b2: ScBg = { n: 2, cong: 200000, lk: [P, { ...K, q: 3 }, T], amts: [90000, 18000, 60000], tot: 368000, why: 'mở ra thấy cháy tụ đề', by: 'Chú Tư', at: '' };
  const nm = (x: { pid: string }) => ({ phot: 'Phốt cơ khí', bang: 'Băng keo non', tu: 'Tụ đề' }[x.pid] ?? x.pid);
  it('bgDiff có SL từng lần + ĐVT riêng', () => {
    const r = bgDiff(b1, b2, nm).rows;
    expect(r[1]).toMatchObject({ nm: 'Băng keo non', u: 'cuộn', qa: 2, qb: 3, a: 12000, b: 18000, ch: 'doi' });
    expect(r[2]).toMatchObject({ nm: 'Tụ đề', qa: null, qb: 1, ch: 'moi' });
  });
  it('lần 1: lỗi kiểm tra được, từng dòng, tổng, hẹn', () => {
    const t = bgTxt(sc({}, { kind: 'sc', kt: 'phốt mòn', bgs: [b1] }), { ...IT, kind: 'sc', kt: 'phốt mòn', bgs: [b1] }, nm);
    expect(t.split('\n')).toEqual(expect.arrayContaining(['BÁO GIÁ SỬA CHỮA', 'Lỗi kiểm tra được: phốt mòn', '- Băng keo non: 2 cuộn = 12.000', '- Tiền công: 150.000', 'TỔNG: 252.000đ']));
    expect(t).toMatch(/Hẹn trả: \d\d\/\d\d/);
    expect(t).not.toMatch(/0912/); // không SĐT
  });
  it('lần 2: lỗi phát sinh, (mới) / (lần 1: n), chênh', () => {
    const t = bgTxt(sc(), { ...IT, kind: 'sc', kt: 'phốt mòn', bgs: [b1, b2] }, nm);
    expect(t).toMatch(/LẦN 2/); expect(t).toMatch(/Lỗi phát sinh: mở ra thấy cháy tụ đề/); expect(t).not.toMatch(/phốt mòn/);
    expect(t).toMatch(/Băng keo non: 3 cuộn = 18\.000 \(lần 1: 2\)/); expect(t).toMatch(/Tụ đề: 1 cái = 60\.000 \(mới\)/);
    expect(t).toMatch(/TỔNG: 368\.000đ \(lần 1: 252\.000đ, tăng \+116\.000đ\)/);
  });
});
