import { useRef, useState } from 'react';

/* POS-14 (DUYỆT WIREFRAME pos-14.html, "đồng ý POS-14" 2026-11-14): kéo / ← → đổi độ rộng giỏ trên máy tính.
   Nhỏ nhất = mặc định = độ rộng cũ clamp(350px, 34vw, 470px); rộng thêm tới 760px, không quá 60% màn hình và chừa phần hàng ≥ 620px (người dùng 2026-11-21: kéo rộng mất ô tìm) (CSS tự giới hạn khi đổi khổ).
   Nhớ theo máy (localStorage); Home / nhấp đúp = mặc định. Điện thoại (< 1024px) không có vạch chia. */
const K = 'pos.cartW', DEF = 'clamp(350px,34vw,470px)';
const lo = () => Math.max(350, Math.min(470, Math.round(innerWidth * 0.34)));
const hi = () => Math.max(lo(), Math.min(760, Math.round(innerWidth * 0.6), innerWidth - 620)); /* phần hàng (ô tìm + nút) giữ ≥ 620px */
const fit = (v: number) => Math.max(lo(), Math.min(hi(), Math.round(v)));
const read = () => { try { return Number(localStorage.getItem(K)) || 0; } catch { return 0; } };

export function useCartW() {
  const [w, setW] = useState(read);
  const el = useRef<HTMLDivElement>(null);
  const set = (v: number, save = true) => {
    const x = v <= lo() ? 0 : fit(v); /* bằng mặc định → bỏ nhớ, theo khổ màn hình */
    setW(x);
    if (save) try { if (x) localStorage.setItem(K, String(x)); else localStorage.removeItem(K); } catch { /* chế độ riêng tư */ }
  };
  const now = () => el.current?.parentElement?.getBoundingClientRect().width || lo();
  const val = w ? fit(w) : lo();
  const style = { '--cw': w ? `max(${DEF}, min(${w}px, 760px, 60vw, 100vw - 620px))` : DEF } as React.CSSProperties;
  const sep = (
    <div ref={el} role="separator" aria-orientation="vertical" aria-label="Độ rộng giỏ hàng: ← → đổi, Home về mặc định" tabIndex={0} data-testid="cart-sep"
      aria-valuemin={lo()} aria-valuemax={hi()} aria-valuenow={val} aria-valuetext={`giỏ rộng ${val} px`}
      className="max-lg:hidden absolute inset-y-0 -left-1 w-2 z-10 cursor-col-resize touch-none hover:bg-primary/25 focus-visible:bg-primary/35 focus-visible:outline-2 focus-visible:outline-primary"
      onKeyDown={(e) => {
        const st = e.shiftKey ? 10 : 40;
        if (e.key === 'ArrowLeft') set(now() + st); else if (e.key === 'ArrowRight') set(now() - st); else if (e.key === 'Home') set(0); else return;
        e.preventDefault(); e.stopPropagation();
      }}
      onDoubleClick={() => set(0)}
      onPointerDown={(e) => {
        const x0 = e.clientX, w0 = now(), t = e.currentTarget;
        t.setPointerCapture(e.pointerId); e.preventDefault();
        let last = w0;
        const mv = (ev: PointerEvent) => { last = w0 + (x0 - ev.clientX); set(last, false); };
        const up = () => { t.removeEventListener('pointermove', mv); t.removeEventListener('pointerup', up); set(last); };
        t.addEventListener('pointermove', mv); t.addEventListener('pointerup', up);
      }} />
  );
  return { style, sep };
}
