import { describe, expect, it } from 'vitest';
import { docs0 } from '../data/docs';
import { applyBill, applyOrderEdit, docRows, evalOf, waitLink, nextNo, orderEditCheck, recvMissing, reservedOf, resultStatus, setOrderRecv, type Doc } from './docs';

const dh3 = () => structuredClone(docs0.find((d) => d.no === 'DH-0003')!) as Doc;

describe('báo giá', () => {
  it('trạng thái theo SL chốt (QUO-05)', () => {
    const ls = [{ qty: 10 }, { qty: 5 }];
    expect(resultStatus(ls, [10, 5])).toBe('Chốt toàn phần');
    expect(resultStatus(ls, [10, 0])).toBe('Chốt một phần');
    expect(resultStatus(ls, [0, 0])).toBe('Không chốt');
  });
  it('đánh giá khách (QEV-04): 5 báo giá, 3 có kết quả, 2 chốt → 67% Tốt', () => {
    expect(evalOf(docs0, 'c1')).toMatchObject({ n: 5, decided: 3, rate: 67, label: 'Tốt' });
  });
  it('số phiếu kế tiếp', () => {
    expect(nextNo(docs0, 'BG')).toBe('BG-0008');
    expect(nextNo(docs0, 'DH')).toBe('DH-0004');
  });
});

describe('đơn đặt', () => {
  it('giữ chỗ tính từ phần chưa giao của đơn đang giữ (ORD-02)', () => {
    expect(reservedOf(docs0, 'ong', '21-1.6')).toBe(4);
    expect(reservedOf(docs0, 'den', null)).toBe(0); /* đơn đã hoàn tất */
  });
  it('khách sửa đơn: đợt chờ giao thiếu hàng thì chặn (ORD-12)', () => {
    const d = dh3();
    d.batches!.push({ n: 2, off: 0, st: 'Chờ giao', lines: [{ i: 1, qty: 10 }] });
    const lines = d.lines.map((l, oi) => ({ ...l, oi }));
    expect(orderEditCheck(d, lines).bad).toHaveLength(0);
    lines[1].qty = 5;
    expect(orderEditCheck(d, lines).bad[0]).toMatch(/^Đợt 2/);
  });
  it('khách sửa đơn: bỏ dòng, thêm dòng, đợt giao trỏ đúng dòng, cọc dư', () => {
    const d = dh3();
    const lines = [{ ...d.lines[0], qty: 2, oi: 0 }, { pid: 'keo', vid: null, unit: 'lon', qty: 1, price: 24000, dq: 0 }];
    expect(orderEditCheck(d, lines).depOver).toBe(428000 - 24000);
    const n = applyOrderEdit(d, lines, 'bỏ co', 'Lan');
    expect(n).toMatchObject({ ver: 2, status: 'Giao một phần' });
    expect(n.batches![0].lines[0].i).toBe(0);
    expect(n.log!.at(-1)!.t).toContain('bỏ co');
  });
  it('đổi cách nhận cả đơn: đợt đã giao giữ cách cũ (ORD-13)', () => {
    const n = setOrderRecv(dh3(), { mode: 'proxy', name: 'Tư', phone: '0909' }, 'Lan');
    expect(n.batches![0].recv!.mode).toBe('pickup');
    expect(n.recv!.mode).toBe('proxy');
    expect(recvMissing({ mode: 'proxy', name: 'Tư' })).toEqual(['phone']);
  });
  it('lập bill từ đơn: đợt giao đóng, cộng đã giao, trừ cọc (ORD-08/09)', () => {
    const d = dh3();
    expect(docRows(d)).toEqual([{ i: 0, qty: 4 }, { i: 1, qty: 20 }]);
    const n = applyBill(d, [{ i: 0, qty: 4 }, { i: 1, qty: 20 }], '25100700', 200000);
    expect(n.lines.map((l) => l.dq)).toEqual([6, 20]);
    expect(n).toMatchObject({ status: 'Hoàn tất', depUsed: 272000 });
    expect(n.batches!.at(-1)).toMatchObject({ n: 2, st: 'Đã giao', bill: '25100700' });
  });
});

describe('sau khi chốt báo giá (QUO-13)', () => {
  it('chốt chưa lập → chờ; lập bill: SL chốt = SL thực bán', () => {
    const q = structuredClone(docs0.find((d) => d.no === 'BG-0006')!) as Doc;
    expect(waitLink(q)).toBe(true);
    expect(docRows(q)).toEqual([{ i: 0, qty: 60 }, { i: 1, qty: 1 }]);
    const n = applyBill(q, [{ i: 0, qty: 50 }, { i: 1, qty: 1 }], '25100701', 0);
    expect(n.lines.map((l) => l.cq)).toEqual([50, 1]);
    expect(n.status).toBe('Chốt một phần');
    expect(waitLink(n)).toBe(false);
  });
});
