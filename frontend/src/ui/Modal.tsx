import { ChevronLeft, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { onBack } from './back';

/* POS-22 B: bàn phím ảo điện thoại — hộp toàn màn co theo phần màn còn thấy (visualViewport) để chân hộp nằm ngay trên bàn phím; ô đang gõ cuộn vào tầm nhìn */
if (typeof window !== 'undefined' && window.visualViewport) {
  const vv = window.visualViewport, st = document.documentElement.style;
  const set = () => { st.setProperty('--vvh', vv.height + 'px'); st.setProperty('--vvt', vv.offsetTop + 'px');
    const a = document.activeElement as HTMLElement | null; if (a?.closest('[data-modal]') && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) setTimeout(() => a.scrollIntoView({ block: 'nearest' }), 50); };
  set(); vv.addEventListener('resize', set); vv.addEventListener('scroll', set);
}

/* nút "Phím tắt ?" mở bảng phím tắt (ui/Keys.tsx gán hàm mở; để ở đây cho Modal dùng mà không vòng import) */
export const keysHelp = { open: () => {} };

/* UI-07 popup cố định: mỗi cỡ có rộng + cao cố định (không co giãn theo nội dung), đầu/chân cố định, thân tự cuộn; ≤ 640px toàn màn hình; Esc đóng; bẫy focus */
/* tools: nút trên đầu hộp (điện thoại: xuống dòng 2) · menu: nút luôn ở dòng 1 cạnh ✕ (Lát P · D3) */
/* UX-2 ("DUYỆT WIREFRAME UX-2" 2026-11-19, wireframes/ux-2.html): tối đa 2 lớp = hộp chính + 1 hộp phụ. Hộp PIN / duyệt (ovl) không tính lớp.
   Hộp mở từ lớp 3 trở đi thành BƯỚC: phủ đúng khung hộp phụ, ‹ Quay lại (Esc) + dòng "đang ở đâu"; hộp dưới vẫn mở nên chữ đang gõ ở đó còn.
   Bước đã gõ dở: Quay lại / Esc hỏi "Bỏ thay đổi?" (trừ bước tự nhớ chữ: keep). ✕ hoặc bấm ra ngoài ở bước = đóng cả hộp phụ, hỏi nếu có bước gõ dở.
   Điện thoại: hộp phụ trượt từ dưới lên, chừa mép hộp chính 48px. */
type Ent = { close: () => void; dirty: () => boolean };
const reg = new WeakMap<Element, Ent>();
const layers = () => [...document.querySelectorAll('[data-modal]:not([data-ovl])')];
const short = (el: Element) => (el.querySelector('b')?.textContent ?? '').split(' · ')[0].trim();

/* HHO-2 C: chữ phím tắt trong nút, điện thoại không hiện */
export const K = ({ children }: { children: ReactNode }) => <span className="max-sm:hidden"> · {children}</span>;
/* HHO-2 B: nút chính đang khoá → nói còn thiếu gì, bên trái chân hộp */
export const Need = ({ t }: { t?: string | false | null }) => (t ? <span className="mr-auto self-center text-[12px] text-muted max-sm:basis-full" role="status" data-testid="m-need">{t}</span> : null);

export function Modal({ title, onClose, children, footer, size = 'md', tools, menu, sheet, ovl, keep, side, fit, ce }: {
  title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl'; tools?: ReactNode; menu?: ReactNode;
  ce?: boolean; /* HHO-2 B: Ctrl+Enter = bấm nút chính ở chân hộp (hộp tự bắt phím thì đã preventDefault, không bấm hai lần) */
  fit?: boolean; /* GN-8: máy tính cao theo nội dung (tối đa = cỡ hộp) */
  sheet?: boolean; /* BC-1: điện thoại mở từ dưới lên, cao theo nội dung (≤ 85%) */
  ovl?: boolean; /* UX-2: hộp PIN / duyệt: nằm trên cùng, không tính lớp */
  keep?: boolean; /* UX-2: bước tự nhớ chữ đang gõ (vào lại còn) → Quay lại không hỏi */
  side?: boolean; /* R3: máy tính = ngăn bên phải cao hết màn (480px); điện thoại toàn màn */
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const backRef = useRef(() => {});
  /* PK-3: hộp có nút gắn phím Alt → nút "?" ở tiêu đề mở bảng phím của riêng hộp này */
  const [hk, setHk] = useState(false);
  /* DT-3: nhớ chỗ con trỏ lúc mở (trước khi nút autoFocus trong hộp lấy focus) → đóng hộp trả về đúng chỗ */
  const [back] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => { const v = !!ref.current?.querySelector('[data-k]'); if (v !== hk) setHk(v); });
  const [lvl] = useState(() => (ovl ? 0 : layers().length + 1)), step = lvl >= 3, sub = lvl === 2;
  const [rc, setRc] = useState<{ top: number; left: number; width: number; height: number } | null>(null), [crumb, setCrumb] = useState('');
  const [ask, setAsk] = useState<(() => void) | null>(null), dirty = useRef(false), askRef = useRef(ask);
  askRef.current = ask;
  /* bước: lấy khung hộp phụ (lớp 2) + dòng đang ở đâu */
  useLayoutEffect(() => {
    if (!step) return;
    const fit = () => { const b = layers()[1]?.getBoundingClientRect(); if (b) setRc({ top: b.top, left: b.left, width: b.width, height: b.height }); };
    fit(); addEventListener('resize', fit); window.visualViewport?.addEventListener('resize', fit);
    const all = layers(), me = all.indexOf(ref.current!);
    setCrumb(all.slice(1, me + 1).map(short).join(' › '));
    return () => { removeEventListener('resize', fit); window.visualViewport?.removeEventListener('resize', fit); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const guard = (fn: () => void, d: boolean) => (d ? setAsk(() => fn) : fn());
  const goBack = () => guard(() => close.current(), dirty.current && !keep);
  const closeSub = () => { /* đóng cả hộp phụ: từ trên xuống tới lớp 2 */
    const all = layers(), go = () => all.slice(1).reverse().forEach((el) => reg.get(el)?.close());
    guard(go, all.slice(2).some((el) => reg.get(el)?.dirty()));
  };

  useEffect(() => {
    const box = ref.current!;
    reg.set(box, { close: () => close.current(), dirty: () => dirty.current });
    /* ô có autoFocus (React tự focus trước effect này) thì giữ nguyên; không thì focus ô nhập đầu tiên */
    if (!box.contains(document.activeElement)) (box.querySelector<HTMLElement>('input,textarea,select') ?? box).focus();
    const esc = () => { if (askRef.current) setAsk(null); else if (step) backRef.current(); else close.current(); };
    const off = onBack(esc); /* POS-22 A: nút Back điện thoại = Esc của hộp trên cùng */
    const onKey = (e: KeyboardEvent) => {
      const all = document.querySelectorAll('[data-modal]');
      if (all[all.length - 1] !== box) return; /* chỉ popup trên cùng xử lý phím */
      if (e.key === 'Escape') { e.preventDefault(); esc(); return; }
      if (ce && e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.repeat && !e.defaultPrevented && !askRef.current) { e.preventDefault(); box.querySelector<HTMLButtonElement>('[data-foot] .btn.pri:not([disabled])')?.click(); return; }
      if (e.key !== 'Tab') return;
      const f = [...(box.querySelector('[data-ask]') ?? box).querySelectorAll<HTMLElement>('button:not([disabled]),input,select,textarea,[tabindex="0"]')];
      if (!f.length) return;
      const [a, z] = [f[0], f[f.length - 1]];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener('keydown', onKey);
    /* trả focus sau khi phím đóng hộp xong (Enter không "bấm" lại nút cũ) và chỉ khi con trỏ đang rơi (màn tự đặt focus thì thôi) */
    return () => { off(); document.removeEventListener('keydown', onKey); setTimeout(() => { const a = document.activeElement; if (back?.isConnected && (!a || a === document.body)) back.focus(); }); };
  }, []);

  backRef.current = goBack;
  const w = {
    xs: 'sm:w-[400px] sm:h-[min(340px,calc(100dvh-32px))]',
    sm: 'sm:w-[440px] sm:h-[min(540px,calc(100dvh-32px))]',
    md: 'sm:w-[660px] sm:h-[min(640px,calc(100dvh-32px))]',
    lg: 'sm:w-[min(1000px,calc(100vw-32px))] sm:h-[min(740px,calc(100dvh-32px))]',
    xl: 'sm:w-[min(1240px,calc(100vw-32px))] sm:h-[min(780px,calc(100dvh-32px))]', /* bảng nhiều cột (PRL bảng giá chia theo hãng) */
    xxl: 'sm:w-[min(1440px,calc(100vw-32px))] sm:h-[min(880px,calc(100dvh-32px))]', /* UX-08 hộp 2 cột: bảng dòng + tổng tiền / công nợ (Nhập hàng) */
  }[size] + (fit ? ' sm:!h-auto sm:max-h-[min(640px,calc(100dvh-32px))]' : '') + (side ? ' sm:!w-[min(480px,100vw)] sm:!h-dvh sm:!rounded-none sm:!border-y-0 sm:!border-r-0' : '');
  const head = step
    ? <>
      <button className="btn ghost sm flex-none" data-testid="m-back" onClick={goBack} aria-label="Quay lại (Esc)" title="Quay lại (Esc)"><ChevronLeft />Quay lại</button>
      <b className="min-w-0 truncate text-[13.5px] flex-1">{title}</b>
    </>
    : <b className={`min-w-0 truncate text-[13.5px] ${tools ? 'sm:flex-none max-sm:flex-1 max-w-[46%] max-sm:max-w-none' : 'flex-1'}`}>{title}</b>;
  return (
    <div className={`fixed inset-0 max-sm:bottom-auto max-sm:top-[var(--vvt,0px)] max-sm:h-[var(--vvh,100dvh)] z-50 grid grid-cols-1 grid-rows-1 place-items-center ${step ? '' : 'bg-black/35'} ${sheet || sub ? 'max-sm:place-items-end' : ''} ${side && !step ? 'sm:justify-items-end' : ''}`}
      onMouseDown={(e) => e.target === e.currentTarget && (step ? closeSub() : onClose())}>
      <div ref={ref} data-modal data-ovl={ovl || undefined} data-step={step ? lvl : undefined} tabIndex={-1} role="dialog" aria-modal="true"
        onInput={step ? () => { dirty.current = true; } : undefined}
        style={step && rc ? { position: 'fixed', ...rc } : undefined}
        className={`relative flex flex-col bg-surface shadow-[var(--sh-lg)] outline-none w-full sm:rounded-xl sm:border sm:border-line ${step ? 'ux2-step rounded-t-xl' : w} ${step ? '' : sheet ? 'max-sm:max-h-[85%] max-sm:rounded-t-xl' : sub ? 'h-dvh max-sm:h-[calc(100%-48px)] max-sm:rounded-t-xl' : 'h-dvh max-sm:h-full'}`}>
        <div className={`flex items-center gap-2 px-3 border-b border-line flex-none ${tools ? 'flex-wrap min-h-12 py-1.5' : 'h-12'}`}>
          {head}
          {tools && <div className="flex flex-wrap items-center gap-1.5 sm:flex-1 max-sm:order-last max-sm:basis-full" data-testid="m-tools">{tools}</div>}
          <span data-live-slot aria-live="polite" className="flex-none min-w-0 max-w-[50%] flex empty:hidden" /> {/* UX-1: chip "… vừa cập nhật · Tải lại" (pos/Live.tsx) nằm trong tiêu đề, không đè */}
          {menu}
          {hk && <button className="btn ghost ib !text-[13px] font-bold max-sm:hidden" data-testid="m-keys" onClick={() => keysHelp.open()} aria-label="Phím tắt của hộp này" title="Phím tắt của hộp này (F1 · ?)">?</button>}
          {step ? <button className="btn ghost ib" data-testid="m-closeall" onClick={closeSub} aria-label="Đóng cả hộp" title="Đóng cả hộp"><X /></button>
            : <button className="btn ghost ib" onClick={onClose} aria-label="Đóng (Esc)" title="Đóng (Esc)"><X /></button>}
        </div>
        {step && <div className="px-3 py-1 text-[11.5px] text-muted border-b border-line truncate flex-none" data-testid="m-crumb" aria-label="Đang ở">{crumb}</div>}
        <div className="flex-1 min-h-0 overflow-auto p-3">{children}</div>
        {footer && <div data-foot className="flex flex-wrap justify-end gap-2 p-3 border-t border-line flex-none max-sm:[&>.btn.pri]:grow max-sm:[&>.btn.pri]:basis-32 max-sm:[&>.btn.pri]:min-w-0 max-sm:[&>.btn.pri]:!whitespace-normal max-sm:[&>.btn.pri]:!h-auto max-sm:[&>.btn.pri]:min-h-11">{footer}</div>} {/* MH-13 W8: điện thoại nút chính rộng hết chỗ còn lại, chữ dài xuống dòng (không tràn); basis 8rem để thiếu chỗ thì xuống hàng, không co tới mất chữ (qnv 390) */}
        {ask && <div className="absolute inset-0 z-10 grid place-items-center bg-black/35 rounded-[inherit]" onMouseDown={(e) => e.stopPropagation()}>
          <div data-ask role="alertdialog" aria-modal="true" aria-labelledby="ux2-ask" className="bg-surface border border-line rounded-xl p-3 w-[min(320px,calc(100%-24px))] flex flex-col gap-3 shadow-[var(--sh-lg)]">
            <b id="ux2-ask" className="text-[13.5px]">Bỏ thay đổi? Chữ đang gõ ở bước này sẽ mất.</b>
            <div className="flex flex-wrap justify-end gap-2">
              <button className="btn" autoFocus data-testid="ask-no" onClick={() => setAsk(null)}>Gõ tiếp · Esc</button>
              <button className="btn text-danger" data-testid="ask-yes" onClick={() => { const f = ask; setAsk(null); f(); }}>Bỏ</button>
            </div>
          </div>
        </div>}
      </div>
    </div>
  );
}
