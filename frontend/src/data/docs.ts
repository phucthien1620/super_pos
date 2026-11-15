/* Báo giá & đơn đặt mẫu (chuyển từ MOCK.docs). Ngày là độ lệch so với hôm nay để luôn đúng ngày. */
import type { Doc } from '../lib/docs';

export const quoteRules = { validDays: 7, minQuotes: 5, good: 60, low: 20, reasons: ['Giá cao', 'Mua nơi khác', 'Chưa cần', 'Không có hàng', 'Chờ quyết định', 'Khác'] };

export const docs0: Doc[] = [
  { no: 'BG-0001', kind: 'quote', cid: 'c1', staff: 'Lan', madeOff: -60, expOff: -53, closedOff: -55, status: 'Không chốt', why: 'Mua nơi khác', wish: 'Bên kia rẻ hơn ~5%', ver: 1,
    lines: [{ pid: 'day', vid: null, unit: 'm', qty: 200, price: 9200, cq: 0 }] },
  { no: 'BG-0002', kind: 'quote', cid: 'c1', staff: 'Lan', madeOff: -41, expOff: -34, closedOff: -40, status: 'Chốt toàn phần', bill: '25082611', ver: 1,
    lines: [{ pid: 'ong', vid: '21-1.6', unit: 'cây', qty: 30, price: 35500, cq: 30 }, { pid: 'co', vid: null, unit: 'cái', qty: 40, price: 2800, cq: 40 }] },
  { no: 'BG-0003', kind: 'quote', cid: 'c1', staff: 'Hùng', madeOff: -4, expOff: 3, status: 'Đã gửi', ver: 1, note: 'Máy bơm đặt mua hộ (chạy hàng), giao trong 3 ngày',
    lines: [{ pid: 'son', vid: null, unit: 'thùng', qty: 2, price: 1380000, cq: null }], free: [{ name: 'Máy bơm 1HP Panasonic (chạy hàng)', unit: 'cái', qty: 1, price: 2450000, cq: null }],
    follow: [{ off: -2, t: 'Gọi lại: khách đang so giá máy bơm' }] },
  { no: 'BG-0004', kind: 'quote', cid: 'c1', staff: 'Lan', madeOff: -20, expOff: -13, closedOff: -18, status: 'Chốt toàn phần', bill: '25091802', ver: 1,
    lines: [{ pid: 'bang', vid: null, unit: 'cuộn', qty: 20, price: 5000, cq: 20 }, { pid: 'co', vid: null, unit: 'cái', qty: 50, price: 2800, cq: 50 }] },
  { no: 'BG-0005', kind: 'quote', cid: 'v1', staff: 'Lan', madeOff: -8, expOff: -1, closedOff: -6, status: 'Không chốt', why: 'Giá cao', wish: 'Khách muốn 350.000đ/bộ', ver: 1,
    lines: [{ pid: 'combo', vid: null, unit: 'bộ', qty: 1, price: 390000, cq: 0 }] },
  { no: 'BG-0006', kind: 'quote', cid: 'c4', staff: 'Lan', madeOff: -6, expOff: 1, closedOff: -3, status: 'Chốt một phần', ver: 1,
    lines: [{ pid: 'oc', vid: null, unit: 'con', qty: 100, price: 650, cq: 60 }, { pid: 'combo', vid: null, unit: 'bộ', qty: 2, price: 370000, cq: 1 }] },
  { no: 'BG-0007', kind: 'quote', cid: 'c1', staff: 'Lan', madeOff: -10, expOff: -3, status: 'Đã gửi', ver: 2,
    versions: [{ v: 1, off: -12, total: 4870000, note: 'Bản đầu' }, { v: 2, off: -10, total: 4580000, note: 'Khách xin giảm ống Ø21 từ 37.000 xuống 36.000' }],
    lines: [{ pid: 'ong', vid: '21-1.6', unit: 'cây', qty: 40, price: 36000, cq: null }, { pid: 'day', vid: null, unit: 'm', qty: 300, price: 9000, cq: null }, { pid: 'keo', vid: null, unit: 'lon', qty: 10, price: 22000, cq: null }],
    follow: [{ off: -7, t: 'Gọi lại: khách hẹn tuần sau chốt' }] },
  { no: 'DH-0001', kind: 'order', cid: 'v1', staff: 'Lan', madeOff: -15, closedOff: -12, status: 'Hoàn tất', dep: 0, hold: false, remind: 7, bill: '25092103', ver: 1,
    lines: [{ pid: 'den', vid: null, unit: 'cái', qty: 10, price: 28000, dq: 10 }] },
  { no: 'DH-0002', kind: 'order', cid: 'c4', staff: 'Hùng', madeOff: -2, status: 'Đang giữ', dep: 0, hold: true, remind: 14, ver: 1,
    lines: [{ pid: 'van', vid: null, unit: 'cái', qty: 3, price: 62000, dq: 0 }], note: 'Hàng chưa về, gọi khách khi có' },
  { no: 'DH-0003', kind: 'order', cid: 'c1', staff: 'Lan', madeOff: -9, status: 'Giao một phần', dep: 500000, depM: 'Tiền mặt', depUsed: 72000, hold: true, remind: 7, from: 'BG-0002', ver: 1,
    note: 'Khách lấy dần theo tiến độ công trình',
    lines: [{ pid: 'ong', vid: '21-1.6', unit: 'cây', qty: 6, price: 36000, dq: 2 }, { pid: 'co', vid: null, unit: 'cái', qty: 20, price: 2800, dq: 0 }],
    batches: [{ n: 1, off: -4, st: 'Đã giao', bill: '25100301', lines: [{ i: 0, qty: 2 }] }] },
];
