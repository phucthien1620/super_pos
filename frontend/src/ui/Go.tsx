/* TOIUU-1 ("duyệt cả 6 đợt và code thẳng" 2026-12-18): liên kết giữa các màn + nút quay về đúng chỗ.
   goTo('#/hang-hoa?ed=' + pid, 'PN000012', '#/mua-hang?no=PN000012') → đầu màn Hàng hoá có "← PN000012"; sang màn khác bằng menu thì nút tự mất */
import { ArrowLeft } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { usePos } from '../pos/usePos';

const page = (h: string) => (h || '#/').split('?')[0];
let from: { to: string; label: string; back: string } | null = null;
export const goTo = (to: string, label: string, back: string) => { from = { to: page(to), label, back }; location.hash = to; };

/* đường dẫn sẵn có trong các màn (<a href="#/hang-hoa?ed=…">): tự nhớ màn gốc, khỏi sửa từng chỗ. Sang Bán hàng thì không (đầu màn POS đã kín) */
const NAME: Record<string, string> = { '#/bao-gia': 'Báo giá · Đơn đặt', '#/giao-nhan': 'Giao nhận', '#/dich-vu': 'Dịch vụ', '#/kho': 'Kho', '#/mua-hang': 'Mua hàng', '#/so-quy': 'Sổ quỹ', '#/so-chung-tu': 'Sổ chứng từ', '#/bao-cao': 'Báo cáo', '#/doi-tac': 'Đối tác', '#/hang-hoa': 'Hàng hoá' };
if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
  const h = (e.target as Element | null)?.closest?.('a[href^="#/"]')?.getAttribute('href'), at = page(location.hash);
  if (!h || !h.includes('?') || page(h) === at || page(h) === '#/' || !NAME[at] || e.ctrlKey || e.metaKey) return;
  from = { to: page(h), label: NAME[at], back: location.hash };
}, true);

export function BackChip() {
  const [, set] = useState(0);
  useEffect(() => { const f = () => { if (from && page(location.hash) !== from.to) from = null; set((x) => x + 1); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  if (!from || page(location.hash) !== from.to) return null;
  const b = from;
  return <button type="button" className="btn sm flex-none max-sm:min-h-11 max-sm:min-w-11" data-testid="go-back" aria-label={'Về ' + b.label} title={'Về ' + b.label} onClick={() => { location.hash = b.back; }}><ArrowLeft aria-hidden /><span className="max-sm:hidden max-w-[160px] truncate">{b.label}</span></button>;
}

/* tên hàng bấm mở hồ sơ; nhân viên ngoài không có màn Hàng hoá → chữ thường */
export function ItemLink({ pid, label, back, children }: { pid?: string | null; label: string; back: string; children: ReactNode }) {
  const pos = usePos();
  if (!pid || pos.role === 'nv') return <>{children}</>;
  return <button type="button" className="text-left cursor-pointer hover:underline focus-visible:underline [overflow-wrap:anywhere]" data-testid="go-item" data-pid={pid} title="Mở hồ sơ hàng" onClick={() => goTo('#/hang-hoa?ed=' + encodeURIComponent(pid), label, back)}>{children}</button>;
}
