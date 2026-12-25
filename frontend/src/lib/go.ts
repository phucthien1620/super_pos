/* LV Hàng gõ tay ("DUYỆT WIREFRAME LV-1" + "đồng ý" 2026-11-19, wireframes/lv-1.html): bán món chưa có trong danh mục, tên + giá gõ trên bill.
   Món hệ thống = backend catalog.services.GO (lưu trữ: ẩn khỏi danh sách; không kho). Tên gõ nằm ở ghi chú dòng; bill chỉ in tên gõ. */
export const GO = 'hang-go', GO_APPR = 500000, GO_PCT = 70, GO_NAME = 'Hàng gõ tay';
export const goName = (note?: string) => (note ?? '').trim() || GO_NAME;
/* tên gõ của dòng gõ tay đi theo giỏ ↔ báo giá / đơn đặt (người dùng 2026-11-20: chuyển sang phiếu mất tên) · dòng giỏ: np '' = tên không in lại thành ghi chú */
export const goDoc = (l: { pid: string; note?: string }) => (l.pid === GO && l.note ? { note: l.note } : {});
export const goLine = (l: { pid: string; note?: string }) => (l.pid === GO && l.note ? { note: l.note, np: '' } : {});

/* Gõ nhanh ở ô tìm: dấu "=" + giá ở cuối là dấu hiệu (có thể thêm "/" ở đầu).
   "kẹp=2000" · "kẹp ống 3*=2000" (SL cách tên một khoảng trắng: "vít 4*30 2*=500" = 2 con vít 4*30) · "3*kẹp=2000" (SL trước * như SCH-02) · "=15000" · "3*=2000".
   Giá là giá một đơn vị; "15.000" / "15,000" = 15000. Không khớp → null (ô tìm chạy như cũ). */
export function goQ(s: string): { name: string; qty: number; price: number } | null {
  const m = /^\s*\/?(.*?)\s*=\s*(\d[\d.,]*)\s*$/.exec(s || '');
  if (!m) return null;
  const price = +m[2].replace(/[.,]/g, '');
  if (!(price > 0)) return null;
  const n = (x: string) => parseFloat(x.replace(',', '.'));
  let L = m[1], qty = 1;
  const a = /^(\d+(?:[.,]\d+)?)\s*\*\s*(.*)$/.exec(L), b = /^(.*?)(?:^|\s+)(\d+(?:[.,]\d+)?)\s*\*$/.exec(L);
  if (b) { qty = n(b[2]); L = b[1]; } else if (a && !/^\d/.test(a[2])) { qty = n(a[1]); L = a[2]; } /* "4*30 vít=500": 4*30 là kích thước, không phải SL */
  if (!(qty > 0)) return null;
  return { name: L.trim().replace(/\s+/g, ' ').slice(0, 200), qty, price };
}
