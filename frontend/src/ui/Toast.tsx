import { useEffect } from 'react';

export type ToastMsg = { t: string; k: number; act?: { label: string; fn: () => void; ms?: number }; act2?: { label: string; fn: () => void } /* KH: Thêm chi tiết · Hoàn tác */ };
/* Góc dưới giữa, 2,5 giây (có nút hành động như Hoàn tác: 6 giây · UX-04), không che nút THANH TOÁN (nằm trên cột hàng ở màn rộng) */
export function Toast({ msg, onDone }: { msg: ToastMsg | null; onDone: () => void }) {
  useEffect(() => {
    if (!msg) return;
    const h = setTimeout(onDone, msg.act ? msg.act.ms ?? 6000 : 2500);
    /* UX-09: Esc tắt ngay thông báo có nút (sau popup / danh sách gợi ý đang mở, trước "trả giá trị ô") */
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !msg.act || document.querySelector('[role=dialog],[role=listbox]')) return;
      e.preventDefault(); e.stopPropagation(); onDone();
    };
    window.addEventListener('keydown', esc, true);
    return () => { clearTimeout(h); window.removeEventListener('keydown', esc, true); };
  }, [msg, onDone]);
  if (!msg) return null;
  return (
    <div role="status" aria-live="polite" key={msg.k}
      className="fixed z-[60] bottom-20 left-1/2 -translate-x-1/2 lg:left-[33%] max-w-[min(480px,calc(100vw-32px))] rounded-lg bg-primary text-primary-fg px-4 py-2 text-[12.5px] shadow-[var(--sh-lg)]">
      {msg.t}{msg.act && <span className="opacity-70"> · Esc tắt</span>}
      {msg.act && <button className="ml-2 underline font-semibold cursor-pointer" data-testid="toast-act" onClick={() => { onDone(); msg.act!.fn(); }}>{msg.act.label}</button>}
      {msg.act2 && <button className="ml-2 underline font-semibold cursor-pointer" data-testid="toast-act2" onClick={() => { onDone(); msg.act2!.fn(); }}>{msg.act2.label}</button>}
    </div>
  );
}
