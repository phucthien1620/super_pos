/* người dùng 2026-11-30 (lỗi): cùng máy mở 2 tab — tab A thanh toán, tab B còn giỏ cũ → B lưu lại nháp giỏ (chung một nháp theo mã máy) → tải lại trang bill đã bán hiện lại.
   Sửa: mỗi máy một tab GIỮ GIỎ (tab đang / vừa ở màn Bán hàng). Chỉ tab giữ giỏ mới ghi nháp giỏ. Báo nhau qua BroadcastChannel:
   claim = tôi giữ giỏ · who = tab mới hỏi · own = tôi đang giữ · bye = tab giữ giỏ đóng.
   Vào Bán hàng: tab khác còn giữ → hiện "Dùng giỏ ở tab này" · tab giữ đã đóng / từng có tab khác giữ → nạp giỏ mới nhất từ máy chủ rồi giữ · không có tab nào khác → giữ luôn.
   ponytail: trình duyệt không có BroadcastChannel thì như cũ (không khoá) */
import { useSyncExternalStore } from 'react';

const TAB = Math.random().toString(36).slice(2, 10), subs = new Set<() => void>();
const ch = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('spos-pos-tab') : null; /* chỉ trình duyệt (vitest chạy Node: không khoá) */
let st = { on: !ch, seen: false, live: false }; /* on: tab này giữ giỏ · seen: có tab khác giữ giỏ từ lần nạp giỏ gần nhất · live: tab đó còn mở */
const set = (x: Partial<typeof st>) => { st = { ...st, ...x }; subs.forEach((f) => f()); };
const post = (t: string) => ch?.postMessage({ t, id: TAB });
if (ch) {
  ch.onmessage = (e: MessageEvent<{ t: string; id: string }>) => {
    const t = e.data?.t; if (!t || e.data.id === TAB) return;
    if (t === 'claim') set({ on: false, seen: true, live: true });
    else if (t === 'own') set({ seen: true, live: true });
    else if (t === 'bye') set({ live: false });
    else if (t === 'who' && st.on) post('own');
  };
  post('who');
  addEventListener('pagehide', () => { if (st.on) post('bye'); });
}
export const tabOn = () => st.on;
export const tabSt = () => st;
/* tab này giữ giỏ (giỏ trong tab đã là mới nhất) */
export function claim() { post('claim'); set({ on: true, seen: false, live: false }); }
export const useTabSt = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, tabSt);
