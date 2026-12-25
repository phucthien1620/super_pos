import { describe, expect, it } from 'vitest';
import { guiHtml, kiemHtml, temBody, temHtml, tnHtml, traHtml, xnHtml } from './scPrint';
import type { Sc } from '../lib/sc';

/* Print Agent chỉ in phần tử [data-page] (hoặc .prt): thiếu là không ra giấy (lỗi in phiếu sửa / BH trước 2026-11-04) */
const s = { no: 'SC000001', name: 'Chị Mai', phone: '0912555777', at: '2026-11-04T08:00:00', hen: '2026-11-06', rule: [7, 30, 15], fee: 0, by: 'Lan',
  items: [{ i: 0, kind: 'bh', name: 'Máy khoan', loi: 'Không chạy', tt: 'Trầy nhẹ', pk: 'Sạc', st: 'nhan' }, { i: 1, kind: 'sc', name: 'Quạt', loi: 'Kêu', tt: 'Cũ', pk: '', st: 'nhan' }] } as unknown as Sc;
const n = (h: string) => (h.match(/data-page/g) ?? []).length;
describe('in phiếu sửa / BH', () => {
  it('mỗi phiếu / tem là một trang in', () => {
    expect(n(tnHtml(s))).toBe(1);
    expect(n(traHtml(s, s.items))).toBe(1);
    const t = temBody(s, s.items, { mau: 'noi', pk: true });
    expect(t.length).toBe(3); /* 2 món + 1 tem phụ kiện */
    expect([n(temHtml(t, 'tem')), n(temHtml(t, 'k80'))]).toEqual([3, 3]);
  });
});

describe('DV-4 quy định BH · phí', () => {
  it('phiếu tiếp nhận: điều kiện riêng dưới tên món, phí từng món, quy định chung một lần; phiếu trả bỏ câu "30 ngày" cố định', async () => {
    const { svcp } = await import('../data/mock');
    Object.assign(svcp, { war: 'Không BH khi vào nước.', ck: 50000, how: 'mien', kh: false, bh: 0 });
    const x = { ...s, items: [{ ...s.items[0], wn: 'Không BH khi cháy cuộn dây', fee: 0 }, { ...s.items[1], fee: 50000 }] } as unknown as Sc;
    const h = tnHtml(x);
    expect(h).toMatch(/Máy khoan<\/b><span>BH<\/span><\/div><i>BH: Không BH khi cháy cuộn dây<\/i>/);
    expect(h).toMatch(/miễn phí BH/);
    expect(h).toMatch(/Phí kiểm tra 50\.000đ/);
    expect(h).toMatch(/miễn nếu khách đồng ý sửa/);
    expect((h.match(/Quy định bảo hành:/g) ?? []).length).toBe(1);
    expect(traHtml(x, x.items)).not.toMatch(/30 ngày kể từ hôm nay/);
  });
  it('luật phí lúc trả: đồng ý sửa miễn / thu thêm · từ chối thu · không sửa được theo cấu hình · BH thu', async () => {
    const { svcp } = await import('../data/mock');
    const { feeDue, feeMien } = await import('../lib/sc');
    const it0 = { ...s.items[1], fee: 50000 } as Sc['items'][number];
    Object.assign(svcp, { how: 'mien', kh: false });
    expect([feeDue({ ...it0, st: 'xong' }), feeDue({ ...it0, st: 'tu' }), feeDue({ ...it0, st: 'kh' }), feeDue({ ...it0, kind: 'bh', st: 'xong' })]).toEqual([0, 50000, 0, 50000]);
    expect([feeMien({ ...it0, st: 'xong' }), feeMien({ ...it0, st: 'tu' }), feeMien({ ...it0, st: 'kh' })]).toEqual([true, false, false]);
    Object.assign(svcp, { how: 'them', kh: true });
    expect([feeDue({ ...it0, st: 'xong' }), feeDue({ ...it0, st: 'kh' }), feeDue({ ...it0, fee: 0, st: 'tu' })]).toEqual([50000, 50000, 0]);
  });
});

describe('DV-C2 in', () => {
  it('phiếu gửi sửa không có SĐT khách · đổi mới in hạn BH tính tiếp · danh sách kiểm kệ', () => {
    const it0 = { ...s.items[0], hd: 'HD000812', ext: { to: 'Bosch Cần Thơ', how: 'xe', xe: 'Phương Trang', d: '2026-11-04', note: 'gấp' } } as Sc['items'][number];
    const g = guiHtml(s, it0);
    expect(n(g)).toBe(1);
    expect(g).toContain('PHIẾU GỬI SỬA');
    expect(g).toContain('Nhà xe Phương Trang');
    expect(g).toContain('Theo HĐ HD000812');
    expect(g).not.toContain('0912555777');
    const t = traHtml(s, [{ ...it0, st: 'xong', doi: { doc: 'XB000001', end: '2027-07-02' } }]);
    expect(t).toContain('Đã đổi mới');
    expect(t).toContain('BH tính tiếp đến 02/07/2027 (HĐ HD000812)');
    expect(n(kiemHtml({ items: [{ c: 'SC000001-1', name: 'Máy khoan', ke: 'K1', st: 'xong' }], last: null }, false))).toBe(1);
  });
});

describe('DV-5 in', () => {
  it('giấy xác nhận có người nhận + chỗ ký · tem nội bộ / phiếu tiếp nhận ghi BH lần n, tem gửi ngoài không · HĐ của khách khác', () => {
    const x = xnHtml(s, [s.items[0]], 'Anh Hùng', 'Lan');
    expect(n(x)).toBe(1);
    for (const t of ['GIẤY XÁC NHẬN NHẬN HÀNG', 'Anh Hùng', 'NV: Lan', 'SC000001-1', 'ký']) expect(x).toContain(t);
    const it3 = { ...s.items[0], lan: 3, own: 'Anh Tư' } as Sc['items'][number], s3 = { ...s, items: [it3] };
    expect(temBody(s3, [it3], { mau: 'noi', pk: false })[0]).toContain('BH lần 3');
    expect(temBody(s3, [it3], { mau: 'ngoai', pk: false })[0]).not.toContain('lần 3');
    expect(tnHtml(s3)).toContain('BH lần 3');
    expect(tnHtml(s3)).toContain('HĐ của Anh Tư');
  });
});

describe('DV-6 in', () => {
  it('phiếu trả có Còn lại tại tiệm, chỉ nhắc giữ phiếu khi có phiếu · phiếu gửi A4', () => {
    const t = traHtml(s, [s.items[0]], 'Có phiếu tiếp nhận');
    expect(t).toContain('Còn lại tại tiệm: 1 món');
    expect(t).toContain('Giữ phiếu tiếp nhận');
    expect(traHtml(s, [s.items[0]], 'Không có phiếu tiếp nhận')).not.toContain('Giữ phiếu');
    expect(traHtml(s, s.items, 'Có phiếu tiếp nhận')).not.toContain('Còn lại');
    expect(guiHtml(s, s.items[0], true)).toContain('padding:10mm');
  });
});

describe('DV-15 nhiều SĐT', () => {
  it('phiếu tiếp nhận in đủ số phụ kèm ghi chú; tem nội bộ chỉ số chính', () => {
    const x = { ...s, phones: [{ n: '0903 111 222', lb: 'vợ' }, { n: '0988 000 111', lb: '' }] } as Sc;
    const h = tnHtml(x);
    expect(h).toContain('ĐT khác: 0903 111 222 (vợ)');
    expect(h).toContain('ĐT khác: 0988 000 111<br>');
    expect(temBody(x, x.items, { mau: 'noi', pk: false }).join('')).not.toContain('0903');
    expect(tnHtml(s)).not.toContain('ĐT khác');
  });
});
