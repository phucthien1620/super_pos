/* DV-3 ảnh sửa / BH: thu nhỏ trên máy trước khi gửi (gửi nhanh qua wifi; máy chủ vẫn nén lại + bỏ EXIF) · tải ảnh cần đăng nhập thành URL tạm (nhớ theo id). */
import { api } from './api';

export const MAX_PH = 6;
export async function shrink(f: File, side = 1600): Promise<Blob> {
  try {
    const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, side / Math.max(b.width, b.height));
    const c = document.createElement('canvas');
    c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
    c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob((x) => r(x ?? f), 'image/jpeg', 0.85));
  } catch { return f; } /* không đọc được: gửi nguyên, máy chủ báo "không phải ảnh" */
}
const urls = new Map<number, Promise<string>>();
export const picUrl = (id: number) => { let u = urls.get(id); if (!u) { u = api.blob('svc/photo/' + id).then((b) => URL.createObjectURL(b)); u.catch(() => urls.delete(id)); urls.set(id, u); } return u; };

/* DV-5C1 gửi ảnh giấy xác nhận cho chủ phiếu: phần mềm không tự gửi được qua Zalo. Điện thoại: bảng chia sẻ · máy tính: chép ảnh + mở Zalo theo số; không chép được thì tải ảnh về.
   Trả câu báo cho nhân viên, '' = nhân viên tự đóng bảng chia sẻ */
export async function zaloSend(blob: Blob, phone: string, name: string): Promise<string> {
  const f = new File([blob], name, { type: blob.type || 'image/jpeg' }), tel = phone.replace(/\D/g, '');
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return 'Đã mở bảng chia sẻ'; } catch { return ''; }
  }
  const open_ = () => window.open('https://zalo.me/' + tel, '_blank', 'noopener');
  try {
    const b = await createImageBitmap(blob), c = document.createElement('canvas'); /* clipboard chỉ nhận PNG */
    c.width = b.width; c.height = b.height; c.getContext('2d')!.drawImage(b, 0, 0);
    const png = await new Promise<Blob>((r, x) => c.toBlob((y) => (y ? r(y) : x(new Error('png'))), 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    open_(); return `Đã chép ảnh, mở Zalo ${phone}: dán vào`;
  } catch {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    open_(); return `Máy không chép được ảnh: đã tải ảnh về, mở Zalo ${phone}, gửi tệp này`;
  }
}
