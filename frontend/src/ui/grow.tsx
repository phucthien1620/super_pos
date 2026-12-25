import { useEffect, useState } from 'react';

/* PERF-1: danh sách dài (20.000 mã) chỉ vẽ phần đầu; cuộn tới cuối (hoặc bấm nút) thì vẽ thêm. Vẽ hết = trình duyệt treo.
   key đổi (gõ tìm / lọc khác) → về lại phần đầu. need = vị trí phải vẽ tới (con trỏ bàn phím ↑ ↓, hàng vừa lưu).
   HHM-1 A1: need ở gần đoạn đang vẽ → vẽ nối thêm; ở xa → chỉ vẽ một khúc quanh nó (s = dòng đầu khúc), nút "↑ Xem N hàng phía trên" (addUp)
   thay vì vẽ từ dòng 1 tới dòng need (trước: lưu hàng mới ở dòng 15.000 → vẽ 15.000 dòng → treo). Dùng: list.slice(g.s, g.n). */
export function useGrow(total: number, key: string, need = -1, step = 120) {
  const [st, setSt] = useState({ key, s: 0, n: step }), [el, setEl] = useState<Element | null>(null);
  let { s, n } = st.key === key ? st : { s: 0, n: step };
  if (need >= 0 && (need < s || need >= n)) {
    if (need >= s && need < n + step) n = (Math.floor(need / step) + 1) * step; /* ngay dưới đoạn đang vẽ: vẽ nối */
    else if (need < s && need >= s - step) s = Math.max(0, s - step); /* ngay trên (↑ đi lên): nối lên một khúc */
    else { s = Math.max(0, need - (step >> 1)); n = s + step; } /* xa (trên hoặc dưới): một khúc quanh need */
  }
  if (st.key !== key || st.s !== s || st.n !== n) setSt({ key, s, n }); /* đặt lại ngay trong lượt vẽ (React cho phép, có điều kiện dừng) */
  const more = n < total;
  useEffect(() => {
    if (!el || !more) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) setSt((x) => ({ ...x, n: x.n + step })); }, { rootMargin: '400px' });
    io.observe(el); return () => io.disconnect();
  }, [el, more, step]);
  const add = () => setSt((x) => ({ ...x, n: x.n + step }));
  const addUp = () => setSt((x) => ({ ...x, s: Math.max(0, x.s - step) }));
  return { s: Math.min(s, total), n: Math.min(n, total), more, left: Math.max(0, total - n), up: Math.min(s, total), ref: setEl, add, addUp };
}
