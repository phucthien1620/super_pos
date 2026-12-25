import { describe, expect, it } from 'vitest';
import { ApiErr } from './api';
import { noteOf } from './notice';

describe('UX-3 · NV-3 phân loại thông báo', () => {
  it('chữ thường: xong / cảnh báo / lỗi', () => {
    expect(noteOf('Đã lưu giá lẻ Keo: 24.000 → 25.000đ').kind).toBe('ok');
    expect(noteOf('Chưa lưu được: hết phiên').kind).toBe('err');
    expect(noteOf('Không xoá được Thợ A: đã có 3 việc').kind).toBe('err');
    expect(noteOf('Không lấy được giá mới nhất từ máy chủ, tem in theo giá trên máy').kind).toBe('err');
    expect(noteOf('Không có hàng khớp "ốc"').kind).toBe('warn');
    expect(noteOf('Chưa tích dòng nào').kind).toBe('warn');
    expect(noteOf('SL 1.200 lớn bất thường: bấm Enter lần nữa để thêm').kind).toBe('warn');
    expect(noteOf('Không đổi gì').kind).toBe('ok');
    expect(noteOf('Chưa được: thiếu PIN').kind).toBe('err');
  });
  it('lỗi máy chủ: đủ 3 ý (lý do · đã ghi chưa · làm gì tiếp)', () => {
    const e = Object.assign(new ApiErr('blocked', 'Còn dòng nghi trùng chưa chọn cách xử lý', {}, 400), { method: 'POST' });
    const n = noteOf('Đã gửi nhưng: ' + e.message);
    expect(n).toMatchObject({ kind: 'err', data: 'Chưa ghi gì vào dữ liệu.', next: 'Sửa theo lý do trên rồi bấm lại.' });
    const off = Object.assign(new ApiErr('offline', 'Không kết nối được máy chủ trong tiệm'), { method: 'POST' });
    expect(noteOf(off.message)).toMatchObject({ kind: 'err', data: expect.stringContaining('Chưa rõ đã ghi'), next: expect.stringContaining('mạng') });
    const g = new ApiErr('perm', 'Chỉ Chủ được xem', {}, 403); /* GET: không nói chuyện ghi */
    expect(noteOf(g.message)).toMatchObject({ kind: 'err', data: undefined, next: expect.stringContaining('Chủ') });
    expect(noteOf(g.message, Date.now() + 20_000).next).toBeUndefined(); /* lỗi cũ quá 15 giây: không gán nhầm */
  });
});
