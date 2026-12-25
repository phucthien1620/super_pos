/* UX-3 · NV-3 ("đồng ý UX-3 NV-3" 2026-11-18): phân loại thông báo (xong · cảnh báo · lỗi) từ chữ + lỗi máy chủ vừa xảy ra,
   lỗi máy chủ nói đủ 3 ý: chuyện gì · dữ liệu đã ghi chưa · làm gì tiếp. Một chỗ cho mọi nơi gọi toast (không sửa từng màn). */
import { recent, type ApiErr } from './api';

export type Kind = 'ok' | 'warn' | 'err';
export interface Note { t: string; kind: Kind; data?: string; next?: string }

/* lỗi do máy kiểm trước khi gửi (gõ sai, thiếu ô…) và lỗi máy chủ đã viết sẵn thành câu */
const ERR = /^(lỗi|sai\b|thiếu\b|mất kết nối)|^(chưa|không)(\s[^:.]{0,40}?)?\sđược(?=[\s:.,]|$)|thất bại|bị chặn|không hợp lệ|lỗi máy chủ/i; /* "Chưa lưu được: …", "Không xoá được …" */
const WARN = /^(cảnh báo|chú ý|lưu ý)|⚠|bất thường|vượt (tồn|hạn)|hết hàng|sắp hết|quá hạn|^(chưa|không) (có|thấy|tích|chọn)(?=[\s:.,]|$)/i; /* "Không có hàng khớp …", "Chưa tích dòng nào" */

export function nextOf(e: ApiErr): string {
  if (e.code === 'offline' || !e.status) return 'Kiểm tra dây mạng / wifi và máy chủ còn bật, rồi bấm lại.';
  if (e.status === 401) return 'Đăng nhập lại rồi làm lại.';
  if (e.status === 403) return 'Việc này cần quyền khác: nhờ Chủ làm, hoặc nhờ Chủ cấp quyền.';
  if (e.status === 423) return 'Chờ hết thời gian khoá, hoặc nhờ Chủ mở khoá.';
  if (e.code === 'busy') return 'Chờ việc đang chạy xong rồi bấm lại.';
  if (e.status === 409) return 'Dữ liệu vừa đổi (máy khác / lần bấm trước): xem lại rồi làm lại.';
  if (e.status >= 500) return 'Bấm lại một lần; vẫn lỗi thì báo Chủ kèm giờ xảy ra.';
  return 'Sửa theo lý do trên rồi bấm lại.';
}
export function dataOf(e: ApiErr): string | undefined {
  if (e.method === 'GET') return undefined;
  return e.status ? 'Chưa ghi gì vào dữ liệu.' : 'Chưa rõ đã ghi hay chưa (mất kết nối giữa chừng): xem lại trước khi bấm lại.';
}

export function noteOf(t: string, now = Date.now()): Note {
  const e = recent.find((x) => now - x.at < 15_000 && x.e.message.length >= 4 && t.includes(x.e.message))?.e;
  if (e) return { t, kind: 'err', data: dataOf(e), next: nextOf(e) };
  if (ERR.test(t.trim())) return { t, kind: 'err' };
  return { t, kind: WARN.test(t) ? 'warn' : 'ok' };
}
