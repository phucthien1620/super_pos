import { describe, expect, it } from 'vitest';
import { byId, store } from '../data/mock';
import type { Receipt } from './PayModal';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { shop } from '../data/mock';
import { Sheet } from '../ui/Print';
import { billDoc, codTot, HI0, invDoc, nIn, pickDoc, prePickDoc, shipDoc, tmpDoc } from './prdocs';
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
    expect(billDoc(rc(0)).cs?.u).toBe('Chủ');
    store.user = 'Hùng';
    expect(billDoc(rc(0)).cs).toEqual({ u: 'Hùng', q: store.quay });
  });
  it('phiếu giao: một dòng tổng = phần COD, không dòng phí, có số lượng', () => {
    const d = shipDoc(rc(60000));
    expect(d.totals).toEqual([['Đã trả trước', 40000, ''], ['CẦN THU KHI GIAO', 60000, 'big'], ['(số trên đã gồm phí giao)', '', '']]); /* GN-6 */
    expect(d.lines?.[0].q).toBe('3 lon');
  });
  it('IN-2: bill có giao tách Giao / Địa chỉ / Hẹn giao; phiếu giao SĐT dòng riêng chữ to, có người giao', () => {
    const r = rc(0); r.bill.delivery = { ...r.bill.delivery, when: '2099-01-02 14:30', drvName: 'Anh Sáu · 0908' };
    expect(billDoc(r).parties?.slice(2)).toEqual([['Giao', 'Chị Mai · 0912'], ['Địa chỉ', 'Ấp 3'], ['Hẹn giao', '14:30 02/01']]);
    expect(shipDoc(r).parties).toEqual([['Người nhận', 'Chị Mai'], ['SĐT', '0912', 'big'], ['Địa chỉ', 'Ấp 3'], ['Hẹn giao', '14:30 02/01'], ['Người giao', 'Anh Sáu · 0908']]);
  });
  it('C2 2026-12-05: phiếu soạn in Mã số + kệ (không có ở phiếu giao)', () => {
    const r = rc(0), p = byId('keo'), o = { no: p.no, shelf: p.shelf }; p.no = 'HH00099'; p.shelf = 'B2';
    try { expect(String(pickDoc(r).lines?.[0].sub)).toContain('HH00099'); expect(pickDoc(r).lines?.[0].shelf).toBe('B2'); expect(String(shipDoc(r).lines?.[0].sub ?? '')).not.toContain('HH00099'); }
    finally { Object.assign(p, o); }
  });
  it('PSD-1 W3: phiếu soạn (in trước thanh toán) có mã vạch số phiếu PS… dưới tiêu đề · tổng hợp soạn không có', () => {
    const b = { ...newBill(), psn: 'PS1A2B3C', lines: [{ key: 1, pid: 'keo', vid: null, unit: 'lon', qty: 2, override: null }] } as unknown as Parameters<typeof prePickDoc>[0];
    const d = prePickDoc(b, false);
    expect(d.bar?.cap).toMatch(/^PS1A2B3C · Bill B/); expect(d.bar?.svg).toContain('<svg');
    expect(renderToStaticMarkup(createElement(Sheet, { d, size: 'K80' }))).toContain('data-testid="prt-bar"');
    expect(prePickDoc(b, false, {}, { sum: true }).bar).toBeUndefined();
    expect(prePickDoc({ ...b, psn: undefined }, false).bar).toBeUndefined();
  });
  it('codTot: cửa hàng chịu phí / không COD', () => {
    expect(codTot(50000, 30000, 'Cửa hàng')).toEqual([['CẦN THU KHI GIAO', 50000, 'big']]);
    expect(codTot(0, 30000, 'Khách')).toEqual([['Đã thanh toán', 'không thu tiền', 'big']]);
    expect(codTot(30000, 0, 'Cửa hàng', 50000)).toEqual([['Đã trả trước', 50000, ''], ['CẦN THU KHI GIAO', 30000, 'big']]); /* COD-1 */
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

/* BKH-1: phiếu đưa khách — khách lẻ: dòng chào (sửa được, '' = không in) + Khách / SĐT mỗi thứ một dòng; Thu ngân · Máy bật tắt */
describe('BKH-1 dòng khách / thu ngân / máy', () => {
  const walk = (wn = '', wp = '') => { const r = rc(0); r.bill.cust = { type: 'walk', name: '' } as never; r.bill.walkName = wn; r.bill.walkPhone = wp; r.bill.delivery = { ...r.bill.delivery, on: false }; return r; };
  const txt = (d: ReturnType<typeof billDoc>, opt = {}) => renderToStaticMarkup(createElement(Sheet, { d, size: 'K80', opt })).replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
  it('khách lẻ không gõ gì: chỉ dòng chào, không chữ "Khách mua nhanh"', () => {
    const t = txt(billDoc(walk()));
    expect(t).toContain('|' + HI0 + '|');
    expect(t).not.toContain('Khách mua nhanh');
  });
  it('gõ tên + SĐT: mỗi thứ một dòng dưới dòng chào', () => {
    const p = billDoc(walk('Anh Ba', '0912 345 678')).parties!;
    expect(p.slice(0, 3)).toEqual([['', HI0, 'hi'], ['Khách', 'Anh Ba'], ['SĐT', '0912 345 678', 'ph']]);
  });
  it('dòng chào sửa / tắt được theo loại phiếu (Bill tạm riêng)', () => {
    shop.store = { ...shop.store, hi: { 'Bill khách': 'Cảm ơn Quý Khách', 'Bill tạm': '' } };
    expect(billDoc(walk()).parties![0]).toEqual(['', 'Cảm ơn Quý Khách', 'hi']);
    expect(tmpDoc(walk().bill).parties!.some((x) => x[2] === 'hi')).toBe(false);
    shop.store = { ...shop.store, hi: undefined };
  });
  it('Thu ngân / Máy: cả hai · một · tắt hết', () => {
    store.user = 'Chủ'; store.quay = 'Máy QMG3';
    const d = billDoc(walk());
    expect(txt(d)).toContain('Thu ngân|Chủ · Máy QMG3');
    expect(txt(d, { may: false })).toContain('Thu ngân|Chủ|');
    expect(txt(d, { thu: false })).toContain('Máy|QMG3|');
    const off = txt(d, { thu: false, may: false });
    expect(off).not.toContain('Thu ngân'); expect(off).not.toContain('QMG3');
  });
});

