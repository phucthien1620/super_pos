import { describe, expect, it } from 'vitest';
import { customers } from '../data/mock';
import { docs0 } from '../data/docs';
import { printOf } from '../docs/print';
import { byShelf, changes, soanOf, soanTxt } from '../lib/soan';
import type { Receipt } from './PayModal';
import { pickDoc, prePickDoc } from './prdocs';
import { newBill } from './usePos';

/* PS-1: phiếu soạn số đơn đặt, chỉ tên khách, người soạn theo dòng; DD-1: phiếu đặt người lập, còn phải trả, cột Đã giao khi đã giao */
const c = customers.find((x) => x.phone)!;
const bill = () => {
  const b = newBill(), l0 = b.lines[0];
  b.cust = c;
  b.lines = [{ ...l0, key: 1, pid: 'keo', vid: null, qty: 3, unit: 'lon', soan: 'Tuấn' }, { ...l0, key: 2, pid: 'keo', vid: null, qty: 1, unit: 'lon', note: 'x', soan: 'Tú' }] as typeof b.lines;
  return b;
};
const flat = (d: ReturnType<typeof prePickDoc>) => JSON.stringify(d.parties);

describe('PS-1 phiếu soạn', () => {
  it('đơn đặt: số DH · đợt, bill B nhỏ, chỉ tên khách', () => {
    const b = bill(); b.src = { no: 'DH000003', kind: 'order', batch: 2, dep: 0, exp: false };
    const d = prePickDoc(b, false, {}, { who: 'Tuấn' });
    expect(d.no).toBe('DH000003 · lần 2');
    expect(d.date).toContain('Bill B' + b.no);
    expect(flat(d)).toContain(c.name); expect(flat(d)).not.toContain(c.phone!);
    expect(d.parties).toContainEqual(['Người soạn', 'Tuấn']);
    expect(d.cols?.map((x) => x.t)).toEqual(['Hàng', 'SL', 'Kệ', 'Thực soạn']);
    const b2 = bill(); expect(prePickDoc(b2, false).no).toBe('B' + b2.no); /* bán thường: số B như cũ */
  });
  it('mỗi người một phiếu chỉ dòng của họ · tờ tổng hợp có cột Người soạn', () => {
    const b = bill();
    expect(prePickDoc(b, false, {}, { who: 'Tú', part: 'phần 2/2', inc: (_k, key) => key === 2 }).lines?.length).toBe(1);
    const s = prePickDoc(b, false, {}, { sum: true });
    expect(s.title).toBe('TỔNG HỢP SOẠN HÀNG'); expect(s.lines?.map((l) => l.who)).toEqual(['Tuấn', 'Tú']);
  });
  it('phiếu in kèm thanh toán: Đơn DH, người soạn, không SĐT', () => {
    const b = bill(); b.src = { no: 'DH000003', kind: 'order', batch: 1, dep: 0, exp: false };
    const d = pickDoc({ no: 'HD7', bill: b } as Receipt);
    expect(d.parties).toContainEqual(['Đơn', 'DH000003 · lần 1']); expect(d.parties).toContainEqual(['Người soạn', 'Tuấn, Tú']);
    expect(JSON.stringify(d.parties)).not.toContain(c.phone!);
  });
  it('chia theo kệ, lịch sử đổi người, gửi HĐ', () => {
    const m = byShelf([{ key: 1, shelf: 'A' }, { key: 2, shelf: 'A' }, { key: 3, shelf: 'B' }, { key: 4, shelf: '' }], ['Tuấn', ' Tú ']);
    expect(m[1]).toBe(m[2]); expect(new Set(Object.values(m))).toEqual(new Set(['Tuấn', 'Tú']));
    expect(changes({ 1: 'Tuấn', 2: 'Tuấn', 3: '' }, { 1: 'Tú', 2: 'Tú', 3: 'Tú' }, '10:05')).toEqual(['Tuấn → Tú (2 dòng) 10:05']);
    const s = soanOf({ ...bill(), pkH: ['Tuấn → Tú (1 dòng) 10:05'] });
    expect(s).toEqual({ who: [{ n: 'Tuấn', c: 1 }, { n: 'Tú', c: 1 }], hist: ['Tuấn → Tú (1 dòng) 10:05'] });
    expect(soanTxt(s)).toBe('Tuấn (1 dòng), Tú (1 dòng)');
  });
});

describe('DD-1 phiếu đặt', () => {
  it('người lập, còn phải trả; cột Đã giao chỉ khi đã giao', () => {
    const d0 = docs0.find((x) => x.kind === 'order' && x.lines.every((l) => !l.dq))!;
    const p = printOf({ ...d0, dep: 100000, depM: 'Chuyển khoản', depUsed: 0 });
    expect(p.parties).toContainEqual(['Người lập', d0.staff]);
    expect(p.cols?.some((x) => x.k === 'dq')).toBe(false);
    const t = Object.fromEntries((p.totals ?? []).map((x) => [x[0], x[1]]));
    expect(t['Đã cọc (Chuyển khoản)']).toBe(-100000);
    expect(t['CÒN PHẢI TRẢ']).toBe(Math.max(0, (t['TỔNG ĐƠN'] as number) - 100000));
    const p2 = printOf({ ...d0, lines: d0.lines.map((l, i) => (i ? l : { ...l, dq: 1 })) });
    expect(p2.cols?.some((x) => x.k === 'dq')).toBe(true);
  });
});
