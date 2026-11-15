import { describe, expect, it } from 'vitest';
import { store } from '../data/mock';
import type { Receipt } from './PayModal';
import { billDoc, codTot, invDoc, nIn, pickDoc, shipDoc } from './prdocs';
import { newBill } from './usePos';

/* In bill / phiếu giao: thu ngân = người đang đăng nhập (không cố định "Lan") · phiếu giao in phần COD còn lại, không in dòng phí giao, có số lượng */
const rc = (cod: number): Receipt => {
  const b = newBill();
  b.lines = [{ ...b.lines[0], pid: 'keo', vid: null, qty: 3, unit: 'lon' } as Receipt['bill']['lines'][number]];
  b.delivery = { ...b.delivery, on: true, cod: true, fee: 30000, feeBy: 'Khách', name: 'Chị Mai', phone: '0912', addr: 'Ấp 3' };
  return { no: 'HD1', bill: b, need: 100000, diff: 0, pay: { cash: 100000 - cod, ck: 0, card: 0, salary: 0, debt: 0, cod } as Receipt['pay'], change: 0, earn: 0, ptsUsed: 0,
    opts: {} as Receipt['opts'], docs: '', notes: {}, given: false };
};
describe('phiếu in', () => {
  it('thu ngân đọc lúc in', () => {
    store.user = 'Chủ';
    expect(billDoc(rc(0)).parties?.find(([k]) => k === 'Thu ngân')?.[1]).toMatch(/^Chủ · /);
    store.user = 'Hùng';
    expect(billDoc(rc(0)).parties?.find(([k]) => k === 'Thu ngân')?.[1]).toMatch(/^Hùng · /);
  });
  it('phiếu giao: một dòng tổng = phần COD, không dòng phí, có số lượng', () => {
    const d = shipDoc(rc(60000));
    expect(d.totals).toEqual([['CẦN THU KHI GIAO', 60000, 'big'], ['(đã gồm phí giao)', 30000, '']]); /* GN-6 */
    expect(d.lines?.[0].q).toBe('3 lon');
  });
  it('IN-2: bill có giao tách Giao / Địa chỉ / Hẹn giao; phiếu giao SĐT dòng riêng chữ to, có người giao', () => {
    const r = rc(0); r.bill.delivery = { ...r.bill.delivery, when: '2099-01-02 14:30', drvName: 'Anh Sáu · 0908' };
    expect(billDoc(r).parties?.slice(2)).toEqual([['Giao', 'Chị Mai · 0912'], ['Địa chỉ', 'Ấp 3'], ['Hẹn giao', '14:30 02/01']]);
    expect(shipDoc(r).parties).toEqual([['Người nhận', 'Chị Mai'], ['SĐT', '0912', 'big'], ['Địa chỉ', 'Ấp 3'], ['Hẹn giao', '14:30 02/01'], ['Người giao', 'Anh Sáu · 0908']]);
  });
  it('codTot: cửa hàng chịu phí / không COD', () => {
    expect(codTot(50000, 30000, 'Cửa hàng')).toEqual([['CẦN THU KHI GIAO', 50000, 'big']]);
    expect(codTot(0, 30000, 'Khách')).toEqual([['Đã thanh toán', 'không thu tiền', 'big']]);
  });
  it('in lại HĐ: có phí giao khách chịu, giảm, tổng đúng như bill gốc', () => {
    const h = { no: 'HD9', day: 0, time: '10:00', cid: 'walk', name: 'Khách', group: 'Lẻ', by: 'Chủ', pay: 'Tiền mặt 77.500',
      lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 2, total: 48000 }], t: { sub: 48000, disc: 0, pts: 0, fee: 30000, dep: 0, ret: 0, bot: 500, total: 77500 } };
    expect(invDoc(h).totals).toEqual([['Tạm tính', 48000], ['Phí giao', 30000], ['Bớt lẻ', -500], ['TỔNG', 77500, 'big'], ['Thanh toán', 'Tiền mặt 77.500']]);
    expect(invDoc({ ...h, t: undefined }).totals?.[0]).toEqual(['TỔNG', 48000, 'big']); /* HĐ cũ chưa có t: như trước */
  });
});

describe('GC-1 ghi chú dòng in lên phiếu', () => {
  const r0 = (np?: string) => { const r = rc(0); r.bill.lines = [{ ...r.bill.lines[0], note: 'bó riêng', ...(np === undefined ? {} : { np }) }]; r.bill.note = 'gọi trước'; return r; };
  const has = (d: ReturnType<typeof billDoc>) => /bó riêng/.test(String(d.lines?.[0].sub ?? ''));
  it('thiếu np = chỉ phiếu soạn (như trước)', () => {
    expect(nIn({ note: 'x' }, 'p')).toBe(true); expect(nIn({ note: 'x' }, 'b')).toBe(false); expect(nIn({ note: '', np: 'bps' }, 'b')).toBe(false);
    const r = r0(); expect([has(billDoc(r)), has(pickDoc(r)), has(shipDoc(r))]).toEqual([false, true, false]);
  });
  it('tick bill + giao, bỏ soạn', () => { const r = r0('bs'); expect([has(billDoc(r)), has(pickDoc(r)), has(shipDoc(r))]).toEqual([true, false, true]); });
  it('không tick → không phiếu nào', () => { const r = r0(''); expect([has(billDoc(r)), has(pickDoc(r)), has(shipDoc(r))]).toEqual([false, false, false]); });
  it('C3 ghi chú HĐ in phiếu giao khi chọn', () => {
    const r = r0(); expect(shipDoc(r).notes).toBeUndefined();
    r.bill.noteOpts = { ...r.bill.noteOpts, ship: true }; expect(shipDoc(r).notes).toBe('Ghi chú: gọi trước');
  });
  it('in lại HĐ: ghi chú theo cờ bill', () => {
    const h = { no: 'HD9', day: 0, time: '10:00', cid: 'walk', name: 'Khách', group: 'Lẻ', by: 'Chủ', pay: 'Tiền mặt',
      lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000, note: 'bó riêng', np: 'b' }, { pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000, note: 'kệ', np: 'p' }] };
    expect(invDoc(h).lines?.map((l) => /bó riêng|kệ/.test(String(l.sub)))).toEqual([true, false]);
  });
});
