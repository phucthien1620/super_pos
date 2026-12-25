import { CircleAlert, CircleCheck, History, TriangleAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { noteOf, type Note } from '../lib/notice';
import { Modal } from './Modal';

export type ToastMsg = { t: string; k: number; act?: { label: string; fn: () => void; ms?: number }; act2?: { label: string; fn: () => void } /* KH: Thêm chi tiết · Hoàn tác */ };

/* UX-3 · NV-3 ("đồng ý UX-3 NV-3" 2026-11-18): mọi nơi gọi toast đi qua đây.
   · xong (2,5 giây) · cảnh báo (6 giây) · có nút như Hoàn tác (6 giây hoặc ms riêng · UX-04)
   · LỖI: không tự tắt, khung đỏ có nút Đóng; lỗi máy chủ thêm "dữ liệu đã ghi chưa" + "làm gì tiếp" (lib/notice)
   · 20 thông báo gần nhất xem lại ở "Thông báo vừa rồi" (nút trên khung lỗi · Ctrl+K "thông báo") */
type Seen = Note & { k: number; at: number };
const hist: Seen[] = [];
export const notes = { open: () => {}, list: () => hist };
const hhmm = (t: number) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const ICON = { ok: CircleCheck, warn: TriangleAlert, err: CircleAlert };

export function Toast({ msg, onDone }: { msg: ToastMsg | null; onDone: () => void }) {
  const [err, setErr] = useState<Seen | null>(null), [open, setOpen] = useState(false);
  notes.open = () => setOpen(true);
  const note: Seen | null = msg ? { ...noteOf(msg.t), k: msg.k, at: msg.k } : null;
  useEffect(() => {
    if (!msg || !note) return;
    if (hist[0]?.k !== msg.k) { hist.unshift(note); hist.length = Math.min(hist.length, 20); }
    if (note.kind === 'err' && !msg.act) { setErr(note); onDone(); return; } /* lỗi sang khung riêng, không tự tắt; thông báo sau vẫn hiện được */
    const h = setTimeout(onDone, msg.act ? msg.act.ms ?? 6000 : note.kind === 'warn' ? 6000 : 2500);
    /* UX-09: Esc tắt ngay thông báo có nút (sau popup / danh sách gợi ý đang mở, trước "trả giá trị ô") */
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !msg.act || document.querySelector('[role=dialog],[role=listbox]')) return;
      e.preventDefault(); e.stopPropagation(); onDone();
    };
    window.addEventListener('keydown', esc, true);
    return () => { clearTimeout(h); window.removeEventListener('keydown', esc, true); };
  }, [msg, onDone]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { /* Esc đóng khung lỗi khi không có hộp / danh sách nào đang mở và không đứng trong ô gõ (Esc trong ô = trả giá trị cũ) */
    if (!err) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role=dialog],[role=listbox],[data-modal]') || (e.target as Element | null)?.closest?.('input,textarea,select,[contenteditable=true]')) return;
      e.preventDefault(); e.stopPropagation(); setErr(null);
    };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, [err]);
  const show = msg && note && !(note.kind === 'err' && !msg.act) ? note : null, Ic = show ? ICON[show.kind] : null;
  return <>
    <div className="fixed z-[60] bottom-20 max-lg:[body:has([data-testid=off-bar])_&]:bottom-32 max-sm:[body:has([data-modal])_&]:bottom-auto max-sm:[body:has([data-modal])_&]:top-14 left-1/2 -translate-x-1/2 lg:left-[33%] w-max max-w-[min(480px,calc(100vw-32px))] flex flex-col gap-2 pointer-events-none">
      {show && Ic && <div role="status" aria-live="polite" key={msg!.k} data-kind={show.kind} data-testid="toast"
        className={`pointer-events-auto flex items-start gap-2 rounded-lg px-3 py-2 text-[12.5px] shadow-[var(--sh-lg)] ${show.kind === 'warn' ? 'bg-surface text-fg border-2 border-warning' : 'bg-primary text-primary-fg'}`}>
        <Ic className={`size-4 flex-none mt-[1px] ${show.kind === 'warn' ? 'text-warning' : ''}`} aria-hidden />
        <span className="min-w-0 [overflow-wrap:anywhere] whitespace-pre-line">{show.t.replace(/ · Ctrl\+Z hoàn tác$/, '')}{/ · Ctrl\+Z hoàn tác$/.test(show.t) && <span className="max-sm:hidden"> · Ctrl+Z hoàn tác</span>}{msg!.act && <span className="opacity-70 max-sm:hidden"> · Esc tắt</span>}
          {msg!.act && <button className="ml-2 underline font-semibold cursor-pointer" data-testid="toast-act" onClick={() => { onDone(); msg!.act!.fn(); }}>{msg!.act.label}</button>}
          {msg!.act2 && <button className="ml-2 underline font-semibold cursor-pointer" data-testid="toast-act2" onClick={() => { onDone(); msg!.act2!.fn(); }}>{msg!.act2.label}</button>}</span>
      </div>}
      {err && <div role="alert" data-testid="toast-err" className="pointer-events-auto rounded-lg border-2 border-danger bg-surface text-fg px-3 py-2 text-[12.5px] shadow-[var(--sh-lg)]">
        <div className="flex items-start gap-2">
          <CircleAlert className="size-4 flex-none mt-[1px] text-danger" aria-hidden />
          <div className="min-w-0 flex-1">
            <b className="block text-danger [overflow-wrap:anywhere]">{err.t}</b>
            {err.data && <span className="block [overflow-wrap:anywhere]" data-testid="toast-data">{err.data}</span>}
            {err.next && <span className="block [overflow-wrap:anywhere]" data-testid="toast-next"><b>Làm tiếp:</b> {err.next}</span>}
          </div>
          <button className="btn ghost ib sm flex-none" data-testid="toast-close" aria-label="Đóng thông báo lỗi (Esc)" title="Đóng (Esc)" onClick={() => setErr(null)}><X /></button>
        </div>
        {hist.length > 1 && <button className="mt-1 text-[11.5px] underline text-muted cursor-pointer inline-flex items-center gap-1" data-testid="toast-hist" onClick={() => setOpen(true)}><History className="size-3.5" aria-hidden />Thông báo vừa rồi ({hist.length})</button>}
      </div>}
    </div>
    {open && <Modal size="sm" title="Thông báo vừa rồi" onClose={() => setOpen(false)}>
      {!hist.length ? <p className="m-0 text-muted">Chưa có thông báo nào từ lúc mở trang.</p>
        : <ul className="m-0 p-0 list-none flex flex-col gap-1.5" data-testid="notes">{hist.map((x) => { const I = ICON[x.kind]; return <li key={x.k} className="flex items-start gap-2 text-[12.5px] border-b border-line pb-1.5 min-w-0">
          <I className={`size-4 flex-none mt-[1px] ${x.kind === 'err' ? 'text-danger' : x.kind === 'warn' ? 'text-warning' : 'text-muted'}`} aria-label={x.kind === 'err' ? 'Lỗi' : x.kind === 'warn' ? 'Cảnh báo' : 'Xong'} />
          <span className="num text-muted flex-none">{hhmm(x.at)}</span>
          <span className="min-w-0 [overflow-wrap:anywhere]">{x.t}{x.data && <span className="block text-muted">{x.data}</span>}{x.next && <span className="block text-muted">Làm tiếp: {x.next}</span>}</span></li>; })}</ul>}
    </Modal>}
  </>;
}
