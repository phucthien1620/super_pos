/* BDH-1 C3: lý do việc báo giá / đơn đặt → nút chính */
import { describe, expect, it } from 'vitest';
import { docWhy, UNSENT_MS } from './docTask';
import type { Doc } from './docs';

const now = Date.parse('2026-11-23T15:00:00+07:00');
const q = (o: Partial<Doc> = {}): Doc => ({ no: 'BG1', kind: 'quote', cid: 'A', staff: 'Tuấn', madeOff: 0, expOff: 5, status: 'Đã gửi', ver: 1, lines: [{ pid: 'ong', vid: null, unit: 'cây', qty: 2, price: 1 }], ...o });
const o = (x: Partial<Doc> = {}): Doc => ({ no: 'DH1', kind: 'order', cid: 'A', staff: 'Tuấn', madeOff: -1, status: 'Đang giữ', ver: 1, remind: 14, lines: [{ pid: 'ong', vid: null, unit: 'cây', qty: 10, price: 1, dq: 0 }], ...x });
const av = (n: number) => () => n;

describe('BDH-1 C3 docWhy', () => {
  it('báo giá: chốt → giỏ · hết hạn · chưa gửi quá 2 giờ · hẹn gọi · sắp hết hạn · BG ĐT bỏ qua', () => {
    expect(docWhy(q({ status: 'Chốt toàn phần' }), now, av(0))).toEqual({ w: 'won' });
    expect(docWhy(q({ expOff: -1 }), now, av(0))).toEqual({ w: 'exp' });
    expect(docWhy(q({ status: 'Chưa gửi', mk: new Date(now - UNSENT_MS - 60e3).toISOString() }), now, av(0))).toEqual({ w: 'unsent' });
    expect(docWhy(q({ status: 'Chưa gửi', mk: new Date(now - 60e3).toISOString() }), now, av(0))).toBeNull();
    expect(docWhy(q({ callOff: 0 }), now, av(0))).toEqual({ w: 'call' });
    expect(docWhy(q({ expOff: 1 }), now, av(0))).toEqual({ w: 'near' });
    expect(docWhy(q({ expOff: 1, callOff: 2 }), now, av(0))).toBeNull(); /* đã hẹn gọi lại */
    expect(docWhy(q({ cid: '', expOff: -1 }), now, av(0))).toBeNull();
    expect(docWhy(q({ status: 'Không chốt' }), now, av(0))).toBeNull();
  });
  it('đơn: cọc dư · trễ hẹn lần n · hàng về (chỉ dòng thiếu lúc lập) · treo lâu', () => {
    expect(docWhy(o({ status: 'Hoàn tất', dep: 100, depUsed: 40 }), now, av(0))).toEqual({ w: 'over' });
    expect(docWhy(o({ batches: [{ n: 2, off: -1, st: 'Chờ giao', lines: [], due: '2020-01-01' }] }), now, av(0))).toEqual({ w: 'late', bn: 2 });
    const wt = o({ lines: [{ pid: 'ong', vid: null, unit: 'cây', qty: 10, price: 1, dq: 0, wt: 1 }] });
    expect(docWhy(wt, now, av(10))).toEqual({ w: 'arrived' });
    expect(docWhy(wt, now, av(9))).toBeNull();
    expect(docWhy(o(), now, av(10))).toBeNull(); /* không thiếu lúc lập → không nhắc hàng về */
    expect(docWhy(o({ madeOff: -15 }), now, av(0))).toEqual({ w: 'stale' });
  });
});
