/* DV-3 ảnh sửa / BH (wireframe sua-chua-3.html): dãy hình nhỏ (+ Chụp / chọn ảnh, ✕ bỏ trước khi lưu) · xem lớn ← → Esc · Chủ / Người nhà ẩn ảnh.
   DV-6C1 row = một hàng, vuốt ngang · phóng to + − 0, bấm đúp, kéo, chụm hai ngón.
   Ảnh đã lưu tải qua API (phải đăng nhập); ảnh chưa lưu xem bằng URL tạm của máy. */
import { Camera, ChevronLeft, ChevronRight, EyeOff, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MAX_PH, picUrl, shrink } from '../lib/photo';
import { Modal } from '../ui/Modal';

export interface Pic { id?: number; url?: string; cap: string; sm?: string /* chữ ngắn dưới hình; đủ thông tin ở khung xem lớn */; hid?: boolean }

function Img({ p, className }: { p: Pic; className: string }) {
  const [u, setU] = useState(p.url ?? ''), [bad, setBad] = useState(false);
  useEffect(() => { if (p.id != null && !p.url) picUrl(p.id).then(setU, () => setBad(true)); }, [p.id, p.url]);
  return u ? <img src={u} alt={p.cap} className={className} /> : <span className={`${className} grid place-items-center text-[11px] text-muted`} role="img" aria-label={p.cap}>{bad ? 'không tải được' : '…'}</span>;
}

/* onAdd: ảnh đã thu nhỏ (Blob) + URL xem trước · onDel: chỉ ảnh chưa lưu */
export function Strip({ pics, onAdd, onDel, onHide, nHid = 0, gone, label, testid, row, title, back }: { pics: Pic[]; onAdd?: (b: { blob: Blob; url: string }[]) => void; onDel?: (k: number) => void;
  onHide?: (p: Pic) => void; nHid?: number; gone?: string; label: string; testid: string; row?: boolean; title?: string /* tiêu đề khung xem lớn */; back?: string /* đóng khung xem: về ô này */ }) {
  const inp = useRef<HTMLInputElement>(null), [at, setAt] = useState<number | null>(null), [busy, setBusy] = useState(false);
  const room = MAX_PH - pics.length;
  const pick = async (fs: FileList | null) => {
    if (!fs?.length || !onAdd) return;
    setBusy(true);
    const bs = await Promise.all([...fs].slice(0, Math.max(0, room)).map(async (f) => { const blob = await shrink(f); return { blob, url: URL.createObjectURL(blob) }; }));
    setBusy(false); onAdd(bs);
    if (inp.current) inp.current.value = '';
  };
  return <div className={`flex items-start gap-1.5 ${row ? 'flex-nowrap overflow-x-auto min-w-0 pb-1' : 'flex-wrap'}`} data-testid={testid} aria-label={label}>
    {pics.map((p, k) => <div key={p.id ?? p.url} className="relative w-[72px] flex-none" data-ph={p.id ?? 'new'}>
      <button type="button" className={`block size-[72px] rounded-md border border-line overflow-hidden cursor-zoom-in focus-visible:outline-2 focus-visible:outline-primary ${p.hid ? 'opacity-45' : ''}`}
        onClick={() => setAt(k)} aria-label={`Xem lớn ảnh ${k + 1}: ${p.cap}`}><Img p={p} className="size-full object-cover" /></button>
      {onDel && p.id == null && <button type="button" className="absolute -top-2 -right-2 grid place-items-center size-6 rounded-full border border-line bg-surface cursor-pointer" aria-label={`Bỏ ảnh ${k + 1}`} onClick={() => onDel(k)}><X className="size-3.5" /></button>}
      <span className="block text-[10.5px] leading-tight text-muted truncate mt-0.5" title={p.cap}>{p.hid ? 'đã ẩn · ' : ''}{p.sm ?? p.cap}</span>
    </div>)}
    {nHid > 0 && <span className="grid flex-none place-items-center size-[72px] rounded-md border border-dashed border-line text-[10.5px] text-muted text-center px-1" data-testid="ph-hid">{nHid} ảnh đã ẩn (Chủ)</span>}
    {gone && <span className="grid flex-none place-items-center size-[72px] rounded-md border border-dashed border-line text-[10.5px] text-muted text-center px-1" data-testid="ph-gone">{gone}</span>}
    {onAdd && room > 0 && <button type="button" className="grid flex-none place-items-center content-center gap-0.5 size-[72px] rounded-md border border-dashed border-fg/60 text-[11px] leading-tight text-center px-0.5 cursor-pointer hover:bg-surface-2"
      data-testid={testid + '-add'} disabled={busy} onClick={() => inp.current?.click()}><Camera className="size-4" />{busy ? 'Đang nén…' : <span>Chụp /<br />chọn ảnh</span>}</button>}
    {/* không đặt capture: điện thoại hỏi chụp mới hoặc chọn ảnh có sẵn */}
    <input ref={inp} type="file" accept="image/*" multiple hidden onChange={(e) => void pick(e.target.files)} data-testid={testid + '-file'} />
    {at != null && pics[at] && <Viewer pics={pics} at={at} setAt={(k) => { setAt(k); if (k == null && back) setTimeout(() => document.getElementById(back)?.focus()); }} onHide={onHide} title={title} />}
  </div>;
}

export function Viewer({ pics, at, setAt, onHide, title }: { pics: Pic[]; at: number; setAt: (k: number | null) => void; onHide?: (p: Pic) => void; title?: string }) {
  const n = pics.length, go = (d: number) => setAt((at + d + n) % n), p = pics[at];
  const [z, setZ] = useState(1), [o, setO] = useState({ x: 0, y: 0 }), pts = useRef(new Map<number, { x: number; y: number }>()), pin = useRef(0);
  const zoom = (v: number) => { const x = Math.min(5, Math.max(1, v)); setZ(x); if (x === 1) setO({ x: 0, y: 0 }); };
  useEffect(() => { setZ(1); setO({ x: 0, y: 0 }); }, [at]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); if (e.key === '+' || e.key === '=') zoom(z + 0.5); if (e.key === '-') zoom(z - 0.5); if (e.key === '0') zoom(1); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const span = () => { const [a, b] = [...pts.current.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const move = (e: React.PointerEvent) => {
    const q = pts.current.get(e.pointerId); if (!q) return;
    const dx = e.clientX - q.x, dy = e.clientY - q.y; pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) { const d = span(); if (pin.current) zoom(z * d / pin.current); pin.current = d; } else if (z > 1) setO((a) => ({ x: a.x + dx, y: a.y + dy }));
  };
  const up = (e: React.PointerEvent) => { pts.current.delete(e.pointerId); pin.current = 0; };
  return <Modal size="lg" title={`${title ? title + ' · ảnh' : 'Ảnh'} ${at + 1} / ${n}`} onClose={() => setAt(null)}
    footer={<>{onHide && p.id != null && <button className="btn mr-auto" data-testid="ph-hide" onClick={() => onHide(p)}><EyeOff />{p.hid ? 'Hiện lại' : 'Ẩn ảnh này'}</button>}
      <button className="btn" aria-label="Thu nhỏ" data-testid="ph-out" disabled={z <= 1} onClick={() => zoom(z - 0.5)}><ZoomOut /></button><span className="num text-[12.5px] w-11 text-center self-center" data-testid="ph-zoom">{Math.round(z * 100)}%</span>
      <button className="btn" aria-label="Phóng to" data-testid="ph-in" disabled={z >= 5} onClick={() => zoom(z + 0.5)}><ZoomIn /></button>
      <button className="btn" aria-label="Ảnh trước" onClick={() => go(-1)} disabled={n < 2}><ChevronLeft /></button><button className="btn" aria-label="Ảnh sau" autoFocus onClick={() => go(1)} disabled={n < 2}><ChevronRight /></button></>}>
    <div className="flex flex-col items-center gap-1.5" data-testid="ph-view">
      <div className={`overflow-hidden w-full h-[65dvh] grid place-items-center select-none ${z > 1 ? 'cursor-grab touch-none' : 'cursor-zoom-in'}`} data-testid="ph-stage" onDoubleClick={() => zoom(z > 1 ? 1 : 2.5)}
        onPointerDown={(e) => { pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="grid place-items-center" style={{ transform: `translate(${o.x}px, ${o.y}px) scale(${z})` }}><Img p={p} className="max-w-full max-h-[65dvh] min-h-40 min-w-40 object-contain rounded-md bg-surface-2 pointer-events-none" /></div></div>
      <span className="text-[12.5px] text-muted text-center" data-testid="ph-cap">{p.cap}{p.hid ? ' · đã ẩn' : ''}</span>
    </div>
  </Modal>;
}
