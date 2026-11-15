/* Menu thả xuống dùng chung (3b: menu người dùng, Hiển thị ▾, ＋ Thêm ▾, ⋯ Thêm): bấm ngoài / Esc đóng; bấm mục có data-close thì đóng.
   up = mở lên trên (cuối giỏ); right = canh mép phải nút.
   Menu neo cố định theo nút (fixed): không bị dải cuộn chứa nút cắt mất (VD Hiển thị ▾ trong dải bộ ghim POS); dưới chật thì lật lên, chạm mép thì đẩy vào; cuộn trang / đổi cỡ thì đóng */
import { useEffect, useRef, useState, type ReactNode } from 'react';

export function Drop({ label, title, children, up, right, testid, className = 'btn ghost sm', wide }: {
  label: ReactNode; title?: string; children: ReactNode | ((close: () => void) => ReactNode); up?: boolean; right?: boolean; testid?: string; className?: string; wide?: boolean;
}) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const gone = (e: Event) => { if (!menu.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('scroll', gone, true); addEventListener('resize', gone);
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); (box.current?.firstElementChild as HTMLElement)?.focus(); } };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc, true);
    return () => { removeEventListener('scroll', gone, true); removeEventListener('resize', gone); document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  const close = () => setOpen(false);
  const r = open && (box.current?.firstElementChild as HTMLElement | null)?.getBoundingClientRect();
  const w = Math.min(wide ? 288 : 240, innerWidth * 0.9), below = r ? innerHeight - r.bottom : 0, goUp = !!r && (up ? r.top > 200 || r.top > below : below < 260 && r.top > below);
  return (
    <div ref={box} className="relative">
      <button type="button" className={className} title={title} aria-haspopup="menu" aria-expanded={open} data-testid={testid} onClick={() => setOpen(!open)}>{label}</button>
      {open && r && (
        <div ref={menu} role="menu" onClick={(e) => { if ((e.target as HTMLElement).closest('[data-close]')) close(); }}
          style={{ width: w, left: Math.max(8, Math.min(right ? r.right - w : r.left, innerWidth - w - 8)), ...(goUp ? { bottom: innerHeight - r.top + 4 } : { top: r.bottom + 4 }), maxHeight: Math.max(160, (goUp ? r.top : below) - 12) }}
          className="fixed z-[60] overflow-auto p-1 flex flex-col bg-surface border border-line rounded-lg shadow-[var(--sh-lg)] text-[13px]">
          {typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </div>
  );
}
/* một mục menu: nút cao ≥ 40px, chữ trái, phím tắt phải */
export const Item = ({ children, k, onClick, disabled, testid, keep }: { children: ReactNode; k?: string; onClick: () => void; disabled?: boolean; testid?: string; keep?: boolean }) => (
  <button type="button" role="menuitem" data-close={keep ? undefined : ''} disabled={disabled} data-testid={testid} onClick={onClick}
    className="flex items-center gap-2 min-h-10 px-2.5 rounded-md text-left cursor-pointer hover:bg-surface-2 focus-visible:bg-surface-2 disabled:opacity-45 disabled:cursor-default [&>svg]:size-4 [&>svg]:flex-none">
    {children}{k && <kbd className="ml-auto num text-[10.5px] text-muted border border-line rounded px-1">{k}</kbd>}
  </button>
);
