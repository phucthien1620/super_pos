import { useEffect, useState } from 'react';

/* PERF-1: danh sách dài (20.000 mã) chỉ vẽ phần đầu; cuộn tới cuối (hoặc bấm nút) thì vẽ thêm. Vẽ hết = trình duyệt treo.
   key đổi (gõ tìm / lọc khác) → về lại phần đầu. need = vị trí phải vẽ tới (con trỏ bàn phím ↑ ↓ đi xa) */
export function useGrow(total: number, key: string, need = -1, step = 120) {
  const [s, setS] = useState({ key, n: step }), [el, setEl] = useState<Element | null>(null);
  let n = s.key === key ? s.n : step;
  if (need >= n) n = (Math.floor(need / step) + 1) * step;
  if (s.key !== key || s.n !== n) setS({ key, n }); /* đặt lại ngay trong lượt vẽ (React cho phép, có điều kiện dừng) */
  const more = n < total;
  useEffect(() => {
    if (!el || !more) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) setS((x) => ({ ...x, n: x.n + step })); }, { rootMargin: '400px' });
    io.observe(el); return () => io.disconnect();
  }, [el, more, step]);
  const add = () => setS((x) => ({ ...x, n: x.n + step }));
  return { n: Math.min(n, total), more, left: Math.max(0, total - n), ref: setEl, add };
}
