import { useEffect, useState } from 'react';
/* BC-1: điện thoại = màn ≤ 760px (cùng mốc bảng đổi thành thẻ trong index.css) */
export const PHONE = '(max-width: 760px)';
export function useMq(q = PHONE) {
  const [m, setM] = useState(() => matchMedia(q).matches);
  useEffect(() => { const x = matchMedia(q), f = () => setM(x.matches); x.addEventListener('change', f); return () => x.removeEventListener('change', f); }, [q]);
  return m;
}
