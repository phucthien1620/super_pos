/* QM-1 ("đồng ý QM-1" 2026-11-16): quét mã vạch bằng camera điện thoại.
   Mã đọc được "gõ" vào đúng ô quét của màn đó rồi Enter — y như súng quét USB, nên mọi màn xử lý mã giống hệt (giỏ POS, phiếu nhập, kiểm kho…).
   Android có bộ đọc sẵn (BarcodeDetector); iPhone không có → bộ đọc zxing-wasm, file .wasm nằm cùng phần mềm (không gọi trang ngoài), chỉ tải khi mở camera. */
import { Camera, Flashlight, RefreshCw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { alts, byName, exact, similar, type ScanHit, type ScanItem } from '../lib/scanq';

const FMT = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'] as const;
type Det = { detect: (s: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

let det: Promise<Det> | null = null;
function detector(): Promise<Det> {
  return det ??= (async () => {
    const N = (globalThis as unknown as { BarcodeDetector?: { new (o: object): Det; getSupportedFormats: () => Promise<string[]> } }).BarcodeDetector;
    if (N) try { const ok = await N.getSupportedFormats(); if (ok.includes('ean_13')) return new N({ formats: FMT.filter((f) => ok.includes(f)) }); } catch { /* dùng bộ đọc kèm theo */ }
    const [m, w] = await Promise.all([import('barcode-detector/ponyfill'), import('zxing-wasm/reader/zxing_reader.wasm?url')]);
    m.setZXingModuleOverrides({ locateFile: (p: string, pre: string) => (p.endsWith('.wasm') ? w.default : pre + p) });
    return new m.BarcodeDetector({ formats: [...FMT] }) as unknown as Det;
  })().catch((e) => { det = null; throw e; });
}

/* "gõ" mã vào ô (React nhận như người gõ) rồi Enter — đường đi của súng quét USB */
async function feed(sel: string, text: string, enter: boolean) {
  const el = document.querySelector<HTMLInputElement>(sel);
  if (!el) return false;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, text);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 40)); /* chờ màn vẽ lại theo chữ mới */
  if (enter) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
  return true;
}

let ac: AudioContext | null = null;
function beep(ok: boolean) {
  try {
    ac ??= new AudioContext();
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = ok ? 1800 : 300; g.gain.value = 0.08; o.connect(g).connect(ac.destination);
    o.start(); o.stop(ac.currentTime + (ok ? 0.07 : 0.25));
  } catch { /* máy không cho phát tiếng */ }
  navigator.vibrate?.(ok ? 40 : [60, 60, 60]);
}

export interface ScanOpts {
  target: string; /* ô quét của màn (CSS selector) */
  items?: () => ScanItem[]; /* danh mục để tìm (QM-1b): không truyền = đưa thẳng mã vào ô (VD ô thêm mã hãng) */
  put?: (it: ScanItem, code: string, exact: boolean) => string; /* chữ gõ vào ô khi chọn món; mặc định: khớp đúng = mã, chọn gợi ý = it.key */
  onNew?: (c: string) => void; /* mã lạ: nút "Tạo hàng với mã này" */
  prefix?: string; /* VD "1*" (phiếu nhập: quét lại món đã có = cộng 1) */
  once?: boolean; /* đọc được một mã thì đóng (ô tìm / thêm mã hãng) */
  enter?: boolean; /* mặc định có Enter */
}

/* nút camera cạnh ô quét: chỉ hiện ở máy cảm ứng (máy quầy dùng súng quét USB) */
export function ScanBtn({ label = 'Quét mã bằng camera', className = '', ...o }: ScanOpts & { label?: string; className?: string }) {
  const [on, setOn] = useState(false);
  const [touch] = useState(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  const btn = useRef<HTMLButtonElement>(null);
  if (!touch) return null;
  return <>
    <button ref={btn} type="button" className={`btn ib flex-none ${className}`} data-testid="scan-btn" aria-label={label} title={label} onClick={() => setOn(true)}><Camera /></button>
    {on && <Scanner {...o} onClose={() => { setOn(false); setTimeout(() => { if (!document.querySelector('[data-modal]')?.contains(document.activeElement)) btn.current?.focus(); }); }} />}
  </>;
}

interface Seen { c: string; nm: string; n: number }
/* mã chưa khớp hẳn: dừng đọc, cho chọn (nhiều món cùng mã · gợi ý · gõ tên) */
interface Miss { c: string; many: ScanItem[]; sim: ScanHit[] }

export function Scanner({ target, items, put, onNew, prefix = '', once, enter = true, onClose }: ScanOpts & { onClose: () => void }) {
  const vid = useRef<HTMLVideoElement>(null), done = useRef<HTMLButtonElement>(null);
  const [err, setErr] = useState(''), [ready, setReady] = useState(false), [torch, setTorch] = useState<boolean | null>(null), [cams, setCams] = useState(0);
  const [face, setFace] = useState<'environment' | 'user'>('environment');
  const [last, setLast] = useState<Seen[]>([]), [miss, setMiss] = useState<Miss | null>(null), [nq, setNq] = useState('');
  const close = useRef(onClose); close.current = onClose;
  const cfg = useRef({ target, items, put, prefix, once, enter }); cfg.current = { target, items, put, prefix, once, enter };
  const all = useRef<ScanItem[] | null>(null), list = () => (all.current ??= cfg.current.items?.() ?? []); /* danh mục lấy một lần khi cần */
  const paused = useRef(false); paused.current = !!miss;
  const modals0 = useRef(0);

  /* Esc đóng khung trước (không đóng hộp đang mở bên dưới) */
  useEffect(() => {
    done.current?.focus();
    modals0.current = document.querySelectorAll('[data-modal]').length;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close.current(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, []);

  /* đưa món vào ô quét của màn; màn mở hộp chọn (nhiều loại, cắt cuộn, số lượng…) hoặc chỉ cần một mã → đóng khung */
  const go = async (text: string, nm: string) => {
    const { target: tg, prefix: px, once: o1, enter: en } = cfg.current;
    setLast((l) => { const n = (l.find((x) => x.nm === nm)?.n ?? 0) + 1; return [{ c: text, nm, n }, ...l.filter((x) => x.nm !== nm)].slice(0, 3); });
    await feed(tg, px + text, en);
    await new Promise((r) => setTimeout(r, 250));
    if (o1 || document.querySelectorAll('[data-modal]').length > modals0.current) { close.current(); return true; }
    return false;
  };
  const choose = async (it: ScanItem) => {
    const c = miss?.c ?? ''; setMiss(null); setNq(''); beep(true);
    await go(cfg.current.put?.(it, c, false) ?? it.key ?? c, it.name);
    done.current?.focus();
  };

  useEffect(() => {
    let stop = false, stream: MediaStream | null = null, t = 0;
    const gone = new Map<string, number>(); /* mã → lần cuối còn thấy: cùng mã còn nằm trước camera không cộng lần nữa */
    setReady(false); setErr('');
    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'Insecure' });
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: face }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (stop) return;
      const v = vid.current!; v.srcObject = stream; await v.play().catch(() => {});
      const tr = stream.getVideoTracks()[0], cap = (tr.getCapabilities?.() ?? {}) as { torch?: boolean };
      setTorch(cap.torch ? false : null);
      navigator.mediaDevices.enumerateDevices().then((d) => !stop && setCams(d.filter((x) => x.kind === 'videoinput').length)).catch(() => {});
      const D = await detector();
      if (stop) return;
      setReady(true);
      let busy = false;
      const tick = async () => {
        if (stop) return;
        if (!busy && !paused.current && v.readyState >= 2) {
          busy = true;
          try {
            const now = Date.now();
            for (const { rawValue } of await D.detect(v)) {
              const c = rawValue.trim(); if (!c) continue;
              const seen = now - (gone.get(c) ?? 0) < 900; gone.set(c, now);
              if (seen) continue;
              if (!cfg.current.items) { beep(true); if (await go(c, c)) return; continue; }
              const L = list(), ex = exact(L, c);
              if (ex.length === 1) { /* gõ đúng mã đã lưu (UPC có / không số 0) → màn xử lý như súng quét (mã thùng, loại…) */
                const want = new Set(alts(c.toUpperCase())), code = ex[0].codes.find((x) => want.has(x.trim().toUpperCase())) ?? c;
                beep(true); if (await go(cfg.current.put?.(ex[0], code, true) ?? code, ex[0].name)) return; continue;
              }
              beep(false); setNq(''); setMiss({ c, many: ex, sim: ex.length ? [] : similar(L, c) }); paused.current = true; break;
            }
          } catch { /* khung hình lỗi: bỏ qua, đọc khung sau */ }
          busy = false;
        }
        t = window.setTimeout(tick, 120);
      };
      void tick();
    })().catch((e: { name?: string }) => {
      if (stop) return;
      setErr(e?.name === 'Insecure' ? 'Trang chưa có ổ khoá nên trình duyệt không cho mở camera. Cài chứng chỉ của tiệm lên máy này (README › Cài chứng chỉ), rồi mở lại bằng https://.'
        : e?.name === 'NotAllowedError' ? 'Chưa cho phép dùng camera. Bấm biểu tượng ổ khoá trên thanh địa chỉ › Quyền › Camera › Cho phép, rồi bấm nút camera lần nữa.'
        : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'Máy này không có camera dùng được.'
        : e?.name === 'NotReadableError' ? 'Camera đang bị ứng dụng khác dùng. Tắt ứng dụng đó rồi thử lại.'
        : 'Không mở được bộ đọc mã. Tải lại trang rồi thử lại.');
    });
    return () => { stop = true; clearTimeout(t); stream?.getTracks().forEach((x) => x.stop()); };
  }, [face]);

  const flash = async () => {
    const tr = (vid.current?.srcObject as MediaStream | null)?.getVideoTracks()[0]; if (!tr || torch == null) return;
    try { await tr.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); } catch { setTorch(null); }
  };
  const row = (it: ScanItem, why?: string, near?: boolean) => (
    <li key={it.id + '|' + (it.k ?? '')}><button type="button" data-testid="scan-pick" onClick={() => void choose(it)}
      className="w-full min-h-11 text-left px-2 py-1 rounded-md border border-line bg-surface hover:bg-surface-2 cursor-pointer min-w-0">
      <span className="block font-semibold text-[13px] [overflow-wrap:anywhere]">{it.name}</span>
      {why && <span className="block text-[11.5px] text-muted [overflow-wrap:anywhere]">{why}{near && <b className="ml-1 font-normal">· gần giống</b>}</span>}
    </button></li>);
  const found = miss ? byName(list(), nq) : [];

  return createPortal(
    <div role="dialog" aria-label="Quét mã bằng camera" data-testid="scan" className="fixed inset-x-0 top-0 z-[58] bg-surface border-b border-line shadow-[var(--sh-lg)] flex flex-col max-h-[85dvh]">
      <div className={`relative bg-black flex-none overflow-hidden ${miss ? 'h-[min(18dvh,140px)]' : 'h-[min(42dvh,340px)]'}`}>
        <video ref={vid} muted playsInline className="absolute inset-0 size-full object-cover" />
        <div aria-hidden className="absolute left-[10%] right-[10%] top-[30%] bottom-[30%] border-2 border-white/85 rounded-lg" />
        {!ready && !err && <div className="absolute inset-0 grid place-items-center text-white text-[13px]">Đang mở camera…</div>}
        {miss && <div className="absolute inset-0 grid place-items-center bg-black/55"><span className="rounded-md bg-black/80 text-white text-[13px] px-2.5 py-1">Tạm dừng quét</span></div>}
      </div>
      <div className="p-2.5 flex flex-col gap-1.5 min-w-0 overflow-auto" aria-live="polite">
        {err ? <p className="alert bad m-0 [overflow-wrap:anywhere]" data-testid="scan-err">{err}</p>
          : !miss && <p className="m-0 text-[12.5px] text-muted">{once ? 'Đưa mã vạch vào khung.' : 'Đưa từng mã vạch vào khung. Đọc được thì kêu "bíp", quét tiếp món khác luôn.'}</p>}
        {miss && <div className="flex flex-col gap-1.5 min-w-0" data-testid="scan-miss" role="alert">
          <b className="text-danger text-[13px] [overflow-wrap:anywhere]">{miss.many.length ? `Mã ${miss.c} có ở ${miss.many.length} món: chọn món đúng` : `Không có mã ${miss.c} trong danh mục`}</b>
          {(miss.many.length > 0 || miss.sim.length > 0) && <>
            {!miss.many.length && <span className="text-[12px] text-muted">Có thể là:</span>}
            <ul className="m-0 p-0 list-none flex flex-col gap-1" data-testid="scan-sim">{miss.many.length ? miss.many.map((it) => row(it)) : miss.sim.map((h) => row(h.it, h.why, h.near))}</ul>
          </>}
          <input className="fld" data-testid="scan-q" aria-label="Gõ tên để tìm hàng" placeholder="Không đúng? Gõ tên để tìm…" value={nq} onChange={(e) => setNq(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && found[0]) { e.preventDefault(); void choose(found[0]); } }} />
          {found.length > 0 && <ul className="m-0 p-0 list-none flex flex-col gap-1" data-testid="scan-found">{found.map((it) => row(it))}</ul>}
          {nq.trim() && !found.length && <span className="text-[12px] text-muted">Không thấy hàng tên "{nq.trim()}"</span>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" data-testid="scan-again" onClick={() => { setMiss(null); setNq(''); done.current?.focus(); }}>Quét tiếp</button>
            {onNew && <button type="button" className="btn" onClick={() => { const c = miss.c; close.current(); onNew(c); }}>Tạo hàng với mã này</button>}
          </div>
        </div>}
        {last.length > 0 && <ul className="m-0 p-0 list-none text-[13px] min-w-0" data-testid="scan-last">
          {last.map((x, i) => <li key={x.nm} className={`flex items-baseline gap-2 min-w-0 ${i ? 'text-muted' : 'font-semibold'}`}>
            <span className="truncate min-w-0">{x.nm}</span><span className="flex-none num">× {x.n}</span></li>)}
        </ul>}
        <div className="flex items-center gap-2">
          {torch != null && <button type="button" className={`btn ${torch ? 'pri' : ''}`} aria-pressed={torch} onClick={flash}><Flashlight />Đèn</button>}
          {cams > 1 && <button type="button" className="btn" onClick={() => setFace(face === 'environment' ? 'user' : 'environment')}><RefreshCw />Đổi camera</button>}
          <span className="flex-1" />
          <button ref={done} type="button" className="btn pri" data-testid="scan-done" onClick={() => close.current()}><X />Xong</button>
        </div>
      </div>
    </div>, document.body);
}
