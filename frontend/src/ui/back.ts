/* POS-22 A ("duyệt POS-22 code thẳng" 2026-12-17): nút Back điện thoại / máy tính bảng (< 1024px) đóng thứ đang mở trên cùng
   (hộp hỏi → bước → hộp → menu thả → giỏ toàn màn) thay vì rời màn. Giữ đúng 1 mục lịch sử "chặn" (state.spb) khi còn thứ đang mở;
   hết thứ mở bằng tay → tự lùi bỏ mục chặn (chỉ khi đang đứng trên nó — đã chuyển trang thì thôi). Máy tính rộng: không làm gì. */
const stack: { fn: () => void }[] = [];
let armed = false, pending = false, id = 0;
const small = () => typeof window !== 'undefined' && innerWidth < 1024;

function arm() {
  if (armed || !stack.length) return;
  if (pending) return; /* đang lùi bỏ mục chặn cũ: popstate xong sẽ gài lại */
  id++; history.replaceState({ ...(history.state ?? {}), spbBase: id }, ''); /* đánh dấu mục gốc: Back thật quay về đúng mục này */
  history.pushState({ ...history.state, spbBase: 0, spb: 1 }, ''); armed = true;
}
function disarm() {
  if (!armed) return; armed = false;
  if (history.state?.spb) { pending = true; history.back(); }
}
if (typeof window !== 'undefined') addEventListener('popstate', () => {
  if (pending) { pending = false; arm(); return; }
  if (!armed) return;
  if (history.state?.spbBase !== id) { armed = false; setTimeout(arm, 0); return; } /* đổi hash / chuyển trang (không phải Back) → không đóng gì, gài lại ở mục mới */
  armed = false; /* trình duyệt đã bỏ mục chặn: đóng thứ trên cùng (Esc của nó), còn thứ mở thì gài lại */
  stack[stack.length - 1]?.fn();
  setTimeout(arm, 0);
});

/* đăng ký khi mở, gọi hàm trả về khi đóng. fn = việc Back làm (thường giống Esc) */
export function onBack(fn: () => void): () => void {
  if (!small()) return () => {};
  const e = { fn }; stack.push(e); arm();
  return () => { const i = stack.indexOf(e); if (i >= 0) stack.splice(i, 1); if (!stack.length) setTimeout(() => { if (!stack.length) disarm(); }, 0); };
}
