import { X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/* nút "Phím tắt ?" mở bảng phím tắt (ui/Keys.tsx gán hàm mở; để ở đây cho Modal dùng mà không vòng import) */
export const keysHelp = { open: () => {} };

/* UI-07 popup cố định: mỗi cỡ có rộng + cao cố định (không co giãn theo nội dung), đầu/chân cố định, thân tự cuộn; ≤ 640px toàn màn hình; Esc đóng; bẫy focus */
/* tools: nút trên đầu hộp (điện thoại: xuống dòng 2) · menu: nút luôn ở dòng 1 cạnh ✕ (Lát P · D3) */
export function Modal({ title, onClose, children, footer, size = 'md', tools, menu, sheet }: {
  title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl'; tools?: ReactNode; menu?: ReactNode;
  sheet?: boolean; /* BC-1: điện thoại mở từ dưới lên, cao theo nội dung (≤ 85%) */
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  /* PK-3: hộp có nút gắn phím Alt → nút "?" ở tiêu đề mở bảng phím của riêng hộp này */
  const [hk, setHk] = useState(false);
  /* DT-3: nhớ chỗ con trỏ lúc mở (trước khi nút autoFocus trong hộp lấy focus) → đóng hộp trả về đúng chỗ */
  const [back] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => { const v = !!ref.current?.querySelector('[data-k]'); if (v !== hk) setHk(v); });

  useEffect(() => {
    const box = ref.current!;
    /* ô có autoFocus (React tự focus trước effect này) thì giữ nguyên; không thì focus ô nhập đầu tiên */
    if (!box.contains(document.activeElement)) (box.querySelector<HTMLElement>('input,textarea,select') ?? box).focus();
    const onKey = (e: KeyboardEvent) => {
      const all = document.querySelectorAll('[data-modal]');
      if (all[all.length - 1] !== box) return; /* chỉ popup trên cùng xử lý phím */
      if (e.key === 'Escape') { e.preventDefault(); close.current(); return; }
      if (e.key !== 'Tab') return;
      const f = [...box.querySelectorAll<HTMLElement>('button:not([disabled]),input,select,textarea,[tabindex="0"]')];
      if (!f.length) return;
      const [a, z] = [f[0], f[f.length - 1]];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener('keydown', onKey);
    /* trả focus sau khi phím đóng hộp xong (Enter không "bấm" lại nút cũ) và chỉ khi con trỏ đang rơi (màn tự đặt focus thì thôi) */
    return () => { document.removeEventListener('keydown', onKey); setTimeout(() => { const a = document.activeElement; if (back?.isConnected && (!a || a === document.body)) back.focus(); }); };
  }, []);

  const w = {
    xs: 'sm:w-[400px] sm:h-[min(340px,calc(100dvh-32px))]',
    sm: 'sm:w-[440px] sm:h-[min(540px,calc(100dvh-32px))]',
    md: 'sm:w-[660px] sm:h-[min(640px,calc(100dvh-32px))]',
    lg: 'sm:w-[min(1000px,calc(100vw-32px))] sm:h-[min(740px,calc(100dvh-32px))]',
    xl: 'sm:w-[min(1240px,calc(100vw-32px))] sm:h-[min(780px,calc(100dvh-32px))]', /* bảng nhiều cột (PRL bảng giá chia theo hãng) */
    xxl: 'sm:w-[min(1440px,calc(100vw-32px))] sm:h-[min(880px,calc(100dvh-32px))]', /* UX-08 hộp 2 cột: bảng dòng + tổng tiền / công nợ (Nhập hàng) */
  }[size];
  return (
    <div className={`fixed inset-0 z-50 grid grid-cols-1 place-items-center bg-black/35 ${sheet ? 'max-sm:place-items-end' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} data-modal tabIndex={-1} role="dialog" aria-modal="true"
        className={`flex flex-col bg-surface shadow-[var(--sh-lg)] outline-none w-full sm:rounded-xl sm:border sm:border-line ${w} ${sheet ? 'max-sm:max-h-[85dvh] max-sm:rounded-t-xl' : 'h-dvh'}`}>
        <div className={`flex items-center gap-2 px-3 border-b border-line flex-none ${tools ? 'flex-wrap min-h-12 py-1.5' : 'h-12'}`}>
          <b className={`min-w-0 truncate text-[13.5px] ${tools ? 'sm:flex-none max-sm:flex-1 max-w-[46%] max-sm:max-w-none' : 'flex-1'}`}>{title}</b>
          {tools && <div className="flex flex-wrap items-center gap-1.5 sm:flex-1 max-sm:order-last max-sm:basis-full" data-testid="m-tools">{tools}</div>}
          {menu}
          {hk && <button className="btn ghost ib !text-[13px] font-bold" data-testid="m-keys" onClick={() => keysHelp.open()} aria-label="Phím tắt của hộp này" title="Phím tắt của hộp này (F1 · ?)">?</button>}
          <button className="btn ghost ib" onClick={onClose} aria-label="Đóng (Esc)" title="Đóng (Esc)"><X /></button>
        </div>
        <div className="flex-1 min-h-0 overflow-auto p-3">{children}</div>
        {footer && <div data-foot className="flex flex-wrap justify-end gap-2 p-3 border-t border-line flex-none">{footer}</div>}
      </div>
    </div>
  );
}
