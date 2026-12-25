/* Menu thả xuống dùng chung (3b: menu người dùng, Hiển thị ▾, ＋ Thêm ▾, ⋯ Thêm): bấm ngoài / Esc đóng; bấm mục có data-close thì đóng.
   up = mở lên trên (cuối giỏ); right = canh mép phải nút.
   POS-22 C: điện thoại (< 640px) thành tấm dưới đáy (nền mờ, Đóng, Back đóng).
   Menu neo cố định theo nút (fixed): không bị dải cuộn chứa nút cắt mất (VD Hiển thị ▾ trong dải bộ ghim POS); dưới chật thì lật lên, chạm mép thì đẩy vào; cuộn trang / đổi cỡ thì đóng */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { onBack } from './back';

export function Drop({ label, title, children, up, right, testid, className = 'btn ghost sm', wide }: {
  label: ReactNode; title?: string; children: ReactNode | ((close: () => void) => ReactNode); up?: boolean; right?: boolean; testid?: string; className?: string; wide?: boolean;
}) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const t0 = performance.now(); /* bấm mở → trình duyệt cuộn dải nút cho nút lộ ra: bỏ qua cuộn 300ms đầu (không tự đóng ngay) */
    const gone = (e: Event) => { if (performance.now() - t0 > 300 && !menu.current?.contains(e.target as Node) && !menu.current?.contains(document.activeElement)) setOpen(false); }; /* GIO-1: đang gõ trong ô của menu (bàn phím điện thoại bật → resize / cuộn) thì không đóng */
    addEventListener('scroll', gone, true); addEventListener('resize', gone);
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => {
      /* HHO-2 A: ↑↓ đi giữa các mục (đứng ở nút mở hoặc ở một mục; ô gõ / chọn trong menu giữ phím của nó) */
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey && !e.ctrlKey) { const a = document.activeElement as HTMLElement | null;
        if (a && (a === box.current?.firstElementChild || (menu.current?.contains(a) && a.getAttribute('role') === 'menuitem'))) { const l = [...(menu.current?.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])') ?? [])], i = l.indexOf(a), d = e.key === 'ArrowDown' ? 1 : -1;
          if (l.length) { e.preventDefault(); e.stopPropagation(); l[i < 0 ? (d > 0 ? 0 : l.length - 1) : (i + d + l.length) % l.length].focus(); } return; } }
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); (box.current?.firstElementChild as HTMLElement)?.focus(); } };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc, true);
    const off = onBack(() => setOpen(false)); /* POS-22 A */
    return () => { off(); removeEventListener('scroll', gone, true); removeEventListener('resize', gone); document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  const close = () => setOpen(false);
  const r = open && (box.current?.firstElementChild as HTMLElement | null)?.getBoundingClientRect();
  const sh = innerWidth < 640; /* POS-22 C: điện thoại = tấm trượt từ dưới lên, rộng hết màn, mục cao 48px, nút Đóng cuối */
  const w = Math.min(wide ? 288 : 240, innerWidth * 0.9), below = r ? innerHeight - r.bottom : 0, goUp = !!r && (up ? r.top > 200 || r.top > below : below < 260 && r.top > below);
  return (
    <div ref={box} className="relative">
      <button type="button" className={className} title={title} aria-haspopup="menu" aria-expanded={open} data-testid={testid} onClick={() => setOpen(!open)}>{label}</button>
      {open && r && sh && <div className="fixed inset-0 z-[59] bg-black/35" data-testid="drop-bg" onMouseDown={(e) => { e.stopPropagation(); close(); }} />}
      {open && r && (
        <div ref={menu} role="menu" data-drop data-sheet={sh || undefined} onClick={(e) => { if ((e.target as HTMLElement).closest('[data-close]')) close(); }}
          style={sh ? { top: 'calc(var(--vvt, 0px) + var(--vvh, 100dvh))', transform: 'translateY(-100%)', maxHeight: 'calc(var(--vvh, 100dvh) * 0.7)' }
            : { width: w, left: Math.max(8, Math.min(right ? r.right - w : r.left, innerWidth - w - 8)), ...(goUp ? { bottom: innerHeight - r.top + 4 } : { top: r.bottom + 4 }), maxHeight: Math.max(160, (goUp ? r.top : below) - 12) }}
          className={`fixed z-[60] flex flex-col bg-surface border border-line shadow-[var(--sh-lg)] text-[13px] ${sh ? 'inset-x-0 rounded-t-xl text-[14px]' : 'overflow-auto p-1 rounded-lg'}`}>
          {sh ? <>
            <div className="flex-1 min-h-0 overflow-auto p-1.5 flex flex-col [&_[role=menuitem]]:min-h-12">{typeof children === 'function' ? children(close) : children}</div>
            <div className="flex-none p-2 border-t border-line"><button type="button" className="btn w-full min-h-11" data-testid="drop-x" onClick={() => { close(); (box.current?.firstElementChild as HTMLElement)?.focus(); }}>Đóng</button></div>
          </> : typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </div>
  );
}
/* một mục menu: nút cao ≥ 40px, chữ trái, phím tắt phải */
export const Item = ({ children, k, onClick, disabled, testid, keep, id }: { children: ReactNode; k?: string; onClick: () => void; disabled?: boolean; testid?: string; keep?: boolean; id?: string }) => (
  <button type="button" role="menuitem" id={id} data-close={keep ? undefined : ''} disabled={disabled} data-testid={testid} onClick={onClick}
    className="flex items-center gap-2 min-h-10 px-2.5 rounded-md text-left cursor-pointer hover:bg-surface-2 focus-visible:bg-surface-2 disabled:opacity-45 disabled:cursor-default [&>svg]:size-4 [&>svg]:flex-none">
    {children}{k && <kbd className="ml-auto num text-[10.5px] text-muted border border-line rounded px-1">{k}</kbd>}
  </button>
);
