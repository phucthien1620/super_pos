/* HH-7 ảnh hàng ("đồng ý HH-7C1…C5", wireframe hh-7.html): mỗi nhóm (hàng · từng loại) tối đa 3 ảnh, đầu nhóm = ảnh chính.
   Thêm: chọn file (điện thoại: chụp / chọn từ máy) · Ctrl+V dán · kéo thả — mọi vai trò · đặt ảnh chính: bấm ảnh nhỏ · xoá: Chủ / Người nhà (trong hộp xem lớn).
   Ảnh xem phải đăng nhập → tải blob thành URL tạm (nhớ theo mã + cỡ). Bản dữ liệu giả: ảnh chỉ ở máy (URL tạm). */
import { ChevronLeft, ChevronRight, RotateCcw, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, MOCK } from '../lib/api';
import { shrink } from '../lib/photo';
import type { Fit, Img, Product } from '../lib/types';
import { usePos } from '../pos/usePos';
import { Modal, K } from '../ui/Modal';

export const MAX_IMG = 3;
const urls = new Map<string, Promise<string>>();
export function picSrc(im: Img, s: 200 | 800) {
  if (im.u) return Promise.resolve(im.u);
  const id = im.k + '|' + s;
  let u = urls.get(id);
  if (!u) { u = api.blob(`catalog/img/${im.k}?s=${s}`).then((b) => URL.createObjectURL(b)); u.catch(() => urls.delete(id)); urls.set(id, u); }
  return u;
}
/* ảnh một hàng / loại: hàng một loại = nhóm '' · loại có cờ ảnh riêng và có ảnh = nhóm loại, không thì ảnh hàng */
export const group = (p: Product, v = '') => (p.imgs ?? []).filter((x) => (x.v ?? '') === v);
export const mainImg = (p: Product, v?: string | null): Img | undefined => (v ? group(p, v)[0] : undefined) ?? group(p)[0];

/* ALG-1 C3: chỉ tải ảnh khi khung sắp cuộn tới (lưới POS vẽ 120 ô một lượt: không tải 120 ảnh cùng lúc); lúc chờ là khung xám đúng cỡ (ô không nhảy) */
/* ANH-3: Pic theo cách căn đã lưu (CSS: object-position + scale quanh tâm, không ảnh mới) · full = xem trọn ảnh gốc (hộp xem lớn) */
export const fitCss = (c?: Fit): React.CSSProperties | undefined => (c && !c.t ? { objectPosition: `${c.x}% ${c.y}%`, ...(c.z > 1 ? { transform: `scale(${c.z})`, transformOrigin: `${c.x}% ${c.y}%` } : {}) } : undefined);
export function Pic({ im, s = 200, className = '', alt = '', full }: { im: Img; s?: 200 | 800; className?: string; alt?: string; full?: boolean }) {
  const [src, setSrc] = useState(im.u ?? ''), [vis, setVis] = useState(!!im.u), ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (vis) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setVis(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setVis(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(el); return () => io.disconnect();
  }, [vis]);
  useEffect(() => { if (!vis) return; let on = true; picSrc(im, s).then((u) => on && setSrc(u), () => {}); return () => { on = false; }; }, [im, s, vis]);
  const c = full ? undefined : im.c, fc = c?.t ? 'object-contain bg-white' : 'object-cover bg-soft';
  if (src && c && c.z > 1) return <span ref={(e) => { ref.current = e; }} className={`block overflow-hidden bg-soft ${className}`}><img src={src} alt={alt} style={fitCss(c)} className="block w-full h-full object-cover" draggable={false} /></span>;
  return src ? <img ref={(e) => { ref.current = e; }} src={src} alt={alt} style={fitCss(c)} className={`${fc} ${className}`} draggable={false} /> : <span ref={(e) => { ref.current = e; }} className={`block bg-soft ${className}`} aria-hidden="true" />;
}

/* người dùng 2026-12-07 (thêm hàng mới không thêm ảnh được): hàng chưa lưu → ảnh giữ ở máy (URL tạm, mã "n:…"), lưu hàng xong mới gửi (flushPend ở lib/sync) */
const pendBy = new WeakMap<object, Map<string, File>>(), pendId = new Map<string, Map<string, File>>();
export const movePend = (draft: object, id: string) => { const m = pendBy.get(draft); if (m?.size) pendId.set(id, m); pendBy.delete(draft); };
export async function flushPend(p: Product, sent: Img[] = []) { /* sent: ảnh lúc gửi hồ sơ (máy chủ trả imgs rỗng đè lên p) */
  const m = pendId.get(p.id); pendId.delete(p.id);
  const loc = sent.filter((x) => x.k.startsWith('n:') && m?.has(x.k)); if (!loc.length) return;
  p.imgs = (p.imgs ?? []).filter((x) => !x.k.startsWith('n:'));
  for (const v of [...new Set(loc.map((x) => x.v ?? ''))]) {
    const xs = loc.filter((x) => (x.v ?? '') === v && m!.has(x.k)), old = new Set(group(p, v).map((x) => x.k));
    await addImgs(p, xs.map((x) => m!.get(x.k)!), v);
    const nw = group(p, v).filter((x) => !old.has(x.k)); /* ANH-3: cách căn chọn lúc chưa lưu hàng → gửi theo thứ tự ảnh */
    for (const [i, x] of xs.entries()) if (x.c && nw[i]) await setFit(p, nw[i].k, x.c);
  }
}
export async function setFit(p: Product, k: string, c: Fit | null) {
  if (MOCK || k.startsWith('n:')) { p.imgs = p.imgs!.map((x) => { if (x.k !== k) return x; const { c: _, ...y } = x; return c ? { ...y, c } : y; }); return; }
  p.imgs = await api.put<Img[]>(`catalog/products/${encodeURIComponent(p.id)}/imgs`, { k, c });
}
/* ANH-4: ↺ / ↻ xoay 90° ([ ]) — xem trước, Lưu = máy chủ xoay thật file, ở lại ảnh đó để căn tiếp. ANH-3 (DUYỆT WIREFRAME ANH-3 · anh-3.html W1–W4): hộp Căn ảnh — khung 4:3 như thẻ POS + ô nhỏ; kéo / chụm 2 ngón / thanh phóng;
   ←↑→↓ dịch (Shift nhanh) · + / − phóng · R đặt lại · Enter lưu · Esc bỏ qua ảnh này. Nhiều ảnh: lần lượt 1/n. Không đổi file gốc */
const F0: Fit = { x: 50, y: 50, z: 1 };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Math.round(v * 100) / 100));
export function FitBox({ p, ks: ks0, onClose, onDone }: { p: Product; ks: string[]; onClose: () => void; onDone: (m: string) => void }) {
  const [ks, setKs] = useState(ks0), [rt, setRt] = useState(0); /* ANH-4: góc xoay chờ lưu (0 / 90 / 180 / 270, chiều kim đồng hồ) */
  const [i, setI] = useState(0), im = p.imgs?.find((x) => x.k === ks[i]), [c, setC] = useState<Fit>(im?.c ?? F0), [busy, setBusy] = useState(false);
  const st = useRef<HTMLDivElement>(null), pt = useRef(new Map<number, { x: number; y: number }>()), g0 = useRef<{ c: Fit; d: number; x: number; y: number } | null>(null);
  useEffect(() => { setC(p.imgs?.find((x) => x.k === ks[i])?.c ?? F0); setRt(0); st.current?.focus(); }, [i, ks, p]);
  if (!im) return null;
  const next = () => (i + 1 < ks.length ? setI(i + 1) : onClose());
  const mv = (dx: number, dy: number) => setC((o) => (o.t ? o : { ...o, x: clamp(o.x + dx, 0, 100), y: clamp(o.y + dy, 0, 100) }));
  const zm = (z: number) => setC((o) => (o.t ? o : { ...o, z: clamp(z, 1, 3) }));
  const local = MOCK || im.k.startsWith('n:'); /* ảnh chưa lên máy chủ: chưa xoay được */
  const turn = (d: number) => { if (local) return; setRt((o) => (o + d + 360) % 360); setC(F0); };
  const save = async () => { if (rt) { setBusy(true); try { const k2 = await rotImg(p, im.k, rt); setKs((o) => o.map((x, j) => (j === i ? k2 : x))); onDone(`Đã xoay ảnh ${i + 1}/${ks.length} · căn lại nếu cần rồi Lưu, hoặc Bỏ qua`); } catch (e) { onDone('Chưa xoay được: ' + (e as Error).message); } setBusy(false); return; }
    setBusy(true); try { await setFit(p, im.k, c.t ? { ...F0, t: 1 } : c.x === 50 && c.y === 50 && c.z === 1 ? null : c); onDone(`Đã căn ảnh ${i + 1}/${ks.length}`); next(); } catch (e) { onDone('Chưa lưu được: ' + (e as Error).message); } finally { setBusy(false); } };
  const key = (e: React.KeyboardEvent) => {
    const n = e.shiftKey ? 10 : 2, k = e.key;
    if (k.startsWith('Arrow')) { e.preventDefault(); mv(k === 'ArrowLeft' ? -n : k === 'ArrowRight' ? n : 0, k === 'ArrowUp' ? -n : k === 'ArrowDown' ? n : 0); }
    else if (k === '+' || k === '=') { e.preventDefault(); zm(c.z + 0.1); } else if (k === '-') { e.preventDefault(); zm(c.z - 0.1); }
    else if (k.toLowerCase() === 'r' && !e.ctrlKey) { e.preventDefault(); setC(F0); setRt(0); } else if (k === '[' || k === ']') { e.preventDefault(); turn(k === ']' ? 90 : -90); } else if (k === 'Enter') { e.preventDefault(); void save(); }
  };
  const dist = () => { const [a, b] = [...pt.current.values()]; return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const down = (e: React.PointerEvent) => { if (c.t || rt) return; e.currentTarget.setPointerCapture(e.pointerId); pt.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); g0.current = { c, d: dist(), x: e.clientX, y: e.clientY }; };
  const move = (e: React.PointerEvent) => {
    const g = g0.current, w = st.current?.clientWidth ?? 1, h = st.current?.clientHeight ?? 1; if (!g || !pt.current.has(e.pointerId)) return;
    pt.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pt.current.size > 1) { if (g.d) zm(g.c.z * dist() / g.d); return; }
    /* kéo ảnh sang phải = nhìn phần bên trái (tâm giảm) */
    setC({ ...g.c, x: clamp(g.c.x - (e.clientX - g.x) / w * 100 / g.c.z, 0, 100), y: clamp(g.c.y - (e.clientY - g.y) / h * 100 / g.c.z, 0, 100) });
  };
  const up = (e: React.PointerEvent) => { pt.current.delete(e.pointerId); g0.current = pt.current.size ? { c, d: dist(), ...[...pt.current.values()][0] } : null; };
  const v = { ...im, c };
  return <Modal size="md" onClose={next} title={<span data-testid="fit-t">Căn ảnh · {p.name}{ks.length > 1 ? ` · ảnh ${i + 1}/${ks.length}` : ''}</span>}
    footer={<><button className="btn max-sm:flex-1 max-sm:!h-11" id="fit-skip" onClick={next}>Bỏ qua{!im.c && <span className="max-sm:hidden"> (căn giữa)</span>}</button>
      <button className="btn pri max-sm:flex-1 max-sm:!h-11" id="fit-ok" disabled={busy} onClick={() => void save()}>{rt ? `Lưu xoay ${rt === 270 ? 'trái' : rt === 90 ? 'phải' : '180°'}` : 'Lưu căn ảnh'}<K>Enter</K></button></>}>
    <div onKeyDown={key} data-testid="fit-box">
      <div ref={st} tabIndex={0} id="fit-stage" role="application" aria-label="Khung căn ảnh: kéo hoặc mũi tên để dịch, + / − phóng, R đặt lại, [ ] xoay, Enter lưu"
        className={`relative w-full aspect-[4/3] rounded-md border-2 border-primary overflow-hidden select-none touch-none outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${c.t ? '' : 'cursor-grab active:cursor-grabbing'}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <span className="block w-full h-full transition-transform duration-200 motion-reduce:transition-none" style={rt ? { transform: `rotate(${rt}deg) scale(${rt % 180 ? 0.75 : 1})` } : undefined} data-testid="fit-rot" data-r={rt}>
          <Pic im={rt ? { ...v, c: { ...F0, t: 1 } } : v} s={800} className="w-full h-full pointer-events-none" alt={`${p.name} đang căn`} /></span>
        <span className="absolute left-1.5 bottom-1.5 tag solid text-[11px] pointer-events-none max-sm:hidden">Kéo · ←↑→↓ dịch · + / − phóng</span>
        <span className="absolute left-1.5 bottom-1.5 tag solid text-[11px] pointer-events-none sm:hidden">Kéo · chụm 2 ngón phóng</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <span className="flex items-center gap-1.5 flex-[1_1_14rem] min-w-0"><span className="text-[12.5px] max-sm:hidden">Phóng</span>
          <button type="button" className="btn ib max-sm:!size-11" aria-label="Thu nhỏ (−)" disabled={!!c.t || !!rt || c.z <= 1} onClick={() => zm(c.z - 0.1)}>−</button>
          <input type="range" id="fit-z" className="flex-1 min-w-0 h-11 accent-[var(--color-primary)]" aria-label="Mức phóng" min={1} max={3} step={0.05} value={c.z} disabled={!!c.t || !!rt} onChange={(e) => zm(+e.target.value)} />
          <button type="button" className="btn ib max-sm:!size-11" aria-label="Phóng to (+)" disabled={!!c.t || !!rt || c.z >= 3} onClick={() => zm(c.z + 0.1)}>+</button>
          <span className="num text-[12.5px] w-11 text-right" data-testid="fit-zv">{Math.round(c.z * 100)}%</span></span>
        <span className="flex items-center gap-1.5 text-[11.5px] text-muted"><span className="size-10 flex-none rounded border border-line overflow-hidden"><span className="block size-full" style={rt ? { transform: `rotate(${rt}deg)` } : undefined}><Pic im={v} className="size-full" alt="" /></span></span>Ô nhỏ</span>
      </div>
      <div className="flex flex-wrap gap-2 mt-2 [&>*]:max-sm:grow [&>*]:max-sm:basis-[calc(50%-4px)] [&>*]:max-sm:!h-11">
        <button type="button" className={`btn ${c.t ? 'pri' : ''}`} id="fit-t" aria-pressed={!!c.t} disabled={!!rt} onClick={() => setC(c.t ? F0 : { ...F0, t: 1 })}>Hiện trọn ảnh</button>
        <button type="button" className="btn" id="fit-r" onClick={() => { setC(F0); setRt(0); }}>Đặt lại (R)</button>
        <button type="button" className="btn" id="fit-rl" disabled={local} title={local ? 'Lưu hàng xong mới xoay được' : 'Xoay trái 90° ( [ )'} onClick={() => turn(-90)}><RotateCcw />Xoay trái</button>
        <button type="button" className="btn" id="fit-rr" disabled={local} title={local ? 'Lưu hàng xong mới xoay được' : 'Xoay phải 90° ( ] )'} onClick={() => turn(90)}><RotateCw />Xoay phải</button>
      </div>
    </div>
  </Modal>;
}
/* ANH-4: xoay thật file trên máy chủ (theo chiều kim đồng hồ) → mã ảnh mới ở cùng vị trí; trả mã mới */
export async function rotImg(p: Product, k: string, r: number) {
  const at = (p.imgs ?? []).findIndex((x) => x.k === k);
  p.imgs = await api.put<Img[]>(`catalog/products/${encodeURIComponent(p.id)}/imgs`, { k, r });
  return p.imgs[at]?.k ?? k;
}
/* gửi ảnh: thu nhỏ trên máy (gửi nhanh) → máy chủ nén lại 800 + 200, bỏ EXIF. Trả imgs mới của hàng (đã gán vào p) */
export async function addImgs(p: Product, files: File[], v = '', draft = false): Promise<string> {
  const have = group(p, v).length, room = MAX_IMG - have;
  const fs = files.filter((f) => f.type.startsWith('image/'));
  if (!fs.length) return 'Không có ảnh trong phần vừa dán / thả';
  if (room <= 0) return `Đủ ${MAX_IMG} ảnh: xoá bớt (bấm ảnh chính › Xoá ảnh) để thêm`;
  const use = fs.slice(0, room);
  if (MOCK || draft) {
    const ns = use.map((f) => ({ k: (draft ? 'n:' : '') + Math.random().toString(16).slice(2), v, u: URL.createObjectURL(f) }));
    if (draft) { const m = pendBy.get(p) ?? new Map<string, File>(); ns.forEach((x, i) => m.set(x.k, use[i])); pendBy.set(p, m); }
    p.imgs = [...(p.imgs ?? []), ...ns];
  }
  else {
    const fd = new FormData();
    fd.append('v', v);
    for (const f of use) fd.append('files', await shrink(f), f.name.replace(/\.\w+$/, '') + '.jpg');
    p.imgs = await api.post<Img[]>(`catalog/products/${encodeURIComponent(p.id)}/imgs`, fd);
  }
  return `Đã lưu ${use.length} ảnh${have === 0 ? ' · ảnh đầu là ảnh chính' : ''}${fs.length > use.length ? ` · bỏ ${fs.length - use.length} ảnh (tối đa ${MAX_IMG})` : ''}`;
}
export async function setMainImg(p: Product, k: string) {
  if (MOCK || k.startsWith('n:')) { const x = p.imgs!.find((i) => i.k === k)!; p.imgs = [x, ...p.imgs!.filter((i) => i !== x)]; return; }
  p.imgs = await api.put<Img[]>(`catalog/products/${encodeURIComponent(p.id)}/imgs`, { main: k });
}
export async function delImg(p: Product, k: string) {
  if (MOCK || k.startsWith('n:')) { p.imgs = p.imgs!.filter((i) => i.k !== k); pendBy.get(p)?.delete(k); return; }
  p.imgs = await api.del<Img[]>(`catalog/products/${encodeURIComponent(p.id)}/imgs/${k}`);
}

/* hộp xem lớn: ←/→ đổi ảnh · Đặt làm ảnh chính · Xoá ảnh (Chủ / Người nhà) · edit=false: chỉ xem (POS) */
export function Viewer({ p, v = '', at = 0, edit, mgr, onClose, onDone, onFit }: { p: Product; v?: string; at?: number; edit?: boolean; mgr?: boolean; onClose: () => void; onDone?: (m: string) => void; onFit?: (k: string) => void /* ANH-3 W4 */ }) {
  const ims = group(p, v).length ? group(p, v) : group(p), [i, setI] = useState(Math.min(at, ims.length - 1)), [busy, setBusy] = useState(false);
  const go = (d: number) => setI((x) => (x + d + ims.length) % ims.length), im = ims[i];
  const run = async (f: () => Promise<void>, m: string) => { setBusy(true); try { await f(); onDone?.(m); onClose(); } catch (e) { onDone?.('Chưa lưu được: ' + (e as Error).message); setBusy(false); } };
  if (!im) return null;
  return <Modal size="lg" onClose={onClose} title={<span data-testid="vw-t">{p.name} · ảnh {i + 1}/{ims.length}{i === 0 ? ' · ảnh chính' : ''}{im.c ? ' · đã căn' : ''}</span>}
    footer={<><button className="btn" onClick={onClose}>Đóng<K>Esc</K></button>
      {onFit && <button className="btn" id="vw-fit" onClick={() => { onClose(); onFit(im.k); }}>Căn ảnh</button>}
      {edit && <button className="btn" id="vw-main" disabled={busy || i === 0} onClick={() => run(() => setMainImg(p, im.k), 'Đã đặt ảnh chính')}>Đặt làm ảnh chính</button>}
      {edit && mgr && <button className="btn danger" id="vw-del" disabled={busy} onClick={() => run(() => delImg(p, im.k), 'Đã xoá ảnh')}>Xoá ảnh</button>}</>}>
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 items-center h-full min-h-0" onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1); } }}>
      <button className="btn ib" id="vw-l" aria-label="Ảnh trước (←)" disabled={ims.length < 2} onClick={() => go(-1)}><ChevronLeft /></button>
      <Pic im={im} s={800} full className="w-full h-full max-h-[calc(100dvh-220px)] !object-contain rounded" alt={`${p.name} ảnh ${i + 1}`} />
      <button className="btn ib" id="vw-r" autoFocus aria-label="Ảnh sau (→)" disabled={ims.length < 2} onClick={() => go(1)}><ChevronRight /></button>
      <div className="col-span-3 flex justify-center gap-1.5">{ims.map((x, j) => <button key={x.k} className={`rounded overflow-hidden border ${j === i ? 'border-fg border-2' : 'border-line'}`} aria-label={`Ảnh ${j + 1}`} onClick={() => setI(j)}><Pic im={x} className="w-12 h-12" /></button>)}</div>
    </div>
  </Modal>;
}

/* khung ảnh hồ sơ hàng (trên tên hàng): ảnh chính lớn + 2 ảnh nhỏ · ô "+ Ảnh" · dán / kéo thả khi con trỏ trong khung */
export function Gallery({ p, v = '', mgr, toast, onChange, extra, small, draft = false }: { p: Product | null; v?: string; mgr: boolean; toast: (m: string) => void; onChange: () => void; extra?: React.ReactNode; small?: boolean; draft?: boolean /* hàng chưa lưu: giữ ảnh ở máy */ }) {
  const inp = useRef<HTMLInputElement>(null), [view, setView] = useState(-1), [drop, setDrop] = useState(false), [busy, setBusy] = useState(false);
  const canFit = usePos().role !== 'nv', [fk, setFk] = useState<string[]>([]); /* ANH-3 Q4 a: sửa hàng = Chủ / Người nhà */
  const ims = p ? group(p, v) : [], full = ims.length >= MAX_IMG;
  const add = async (files: File[]) => {
    if (!p || busy) return;
    setBusy(true);
    const old = new Set(group(p, v).map((x) => x.k));
    try { const m = await addImgs(p, files, v, draft); if (canFit) setFk(group(p, v).filter((x) => !old.has(x.k)).map((x) => x.k)); toast(draft ? m.replace('Đã lưu', 'Đã chọn') + ' · gửi lên khi lưu hàng' : m); onChange(); } catch (e) { toast('Chưa lưu được ảnh: ' + (e as Error).message); } finally { setBusy(false); }
  };
  const pick = () => inp.current?.click();
  const main = async (k: string) => { if (!p) return; try { await setMainImg(p, k); onChange(); toast('Đã đặt ảnh chính'); } catch (e) { toast('Chưa lưu được: ' + (e as Error).message); } };
  const B = small ? 'w-11 h-11' : 'w-24 h-24', T = 'w-11 h-11'; /* HH-8: ảnh một hàng · chính 96px + ảnh nhỏ 44px + ghi chú bên cạnh */
  const addBtn = (big: boolean) => <button type="button" className={`${big ? B : T} rounded border-2 border-dashed border-line text-add text-[12px] cursor-pointer hover:border-add hover:bg-soft disabled:opacity-50 flex-none`}
    id={(small ? 'vimg-add-' + v : 'img-add')} disabled={!p || busy} title={p ? 'Chọn ảnh / chụp ảnh · Ctrl+V dán · kéo thả' : 'Lưu hàng xong mới thêm ảnh'} onClick={pick}>{small ? '+' : big ? '+ Ảnh chính' : '+ Ảnh'}</button>;
  /* lưới cột cố định (không flex-wrap): khung chứa hồ sơ trên điện thoại co theo nội dung, flex-wrap kéo rộng bằng tổng các ô → tràn ngang */
  return <div className={`${small ? 'flex flex-wrap' : 'grid grid-cols-[96px_auto_minmax(0,1fr)]'} gap-2 items-center rounded-lg border-2 ${drop ? 'border-fg' : 'border-transparent'} outline-none focus-visible:border-fg`} data-testid={small ? 'vgal-' + v : 'gal'} tabIndex={0}
    aria-label={'Ảnh ' + (p?.name ?? 'hàng') + ': Ctrl+V dán ảnh, kéo thả ảnh vào đây'}
    onPaste={(e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); void add(f); } }}
    onDragOver={(e) => { e.preventDefault(); setDrop(true); }} onDragLeave={() => setDrop(false)}
    onDrop={(e) => { e.preventDefault(); setDrop(false); void add([...e.dataTransfer.files]); }}>
    <input ref={inp} type="file" accept="image/*" multiple hidden data-testid={small ? 'vimg-file-' + v : 'img-file'} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void add(f); }} />
    {small ? <>{ims.map((x, j) => <button key={x.k} type="button" className={`${T} rounded overflow-hidden border border-line cursor-pointer flex-none`} aria-label={`Ảnh ${j + 1} loại`} onClick={() => setView(j)}><Pic im={x} className="w-full h-full" /></button>)}{!full && addBtn(false)}</>
      : <>{ims.length ? <button type="button" className={`relative ${B} rounded border border-fg overflow-hidden cursor-pointer flex-none`} id="g-main" aria-label="Ảnh chính: Enter xem lớn" onClick={() => setView(0)}>
        <Pic im={ims[0]} className="w-full h-full" /><span className="tag solid absolute left-1 bottom-1">ảnh chính</span></button> : addBtn(true)}
      <div className="flex gap-1.5">{ims.length > 0 && [1, 2].map((i) => ims[i] ? <button key={ims[i].k} type="button" className={`${T} rounded border border-line overflow-hidden cursor-pointer`} id={'g-t' + i} aria-label={`Đặt ảnh ${i + 1} làm ảnh chính`} title="Bấm: đặt làm ảnh chính" onClick={() => void main(ims[i].k)}><Pic im={ims[i]} className="w-full h-full" /></button>
        : i === ims.length ? <span key={i}>{addBtn(false)}</span> : null)}</div>
      <div className="text-[11.5px] text-muted min-w-0 grid gap-0.5">
        <span data-testid="g-n">{ims.length}/{MAX_IMG} ảnh{ims.length > 1 && ' · bấm ảnh nhỏ = đặt làm ảnh chính'}</span>
        <span>{!p ? 'Lưu hàng xong mới thêm ảnh' : full ? 'Đủ 3 ảnh: xoá bớt trong hộp xem lớn để thêm' : busy ? 'Đang gửi ảnh…' : <><span className="max-sm:hidden">Ctrl+V dán · kéo thả ảnh vào khung</span><span className="sm:hidden">Chụp hoặc chọn ảnh từ máy</span></>}</span>{extra}</div></>}
    {view >= 0 && p && <Viewer p={p} v={v} at={view} edit mgr={mgr} onClose={() => setView(-1)} onDone={(m) => { toast(m); onChange(); }} onFit={canFit ? (k) => setFk([k]) : undefined} />}
    {fk.length > 0 && p && <FitBox p={p} ks={fk} onClose={() => setFk([])} onDone={(m) => { toast(m); onChange(); }} />}
  </div>;
}

/* HH-10 A3: ô ảnh nhỏ ở danh sách — có ảnh: ảnh (tải lười); chưa có: chữ cái đầu 2 từ trên nền xám (không còn ô trống) */
export const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase();
export function Thumb({ p, c }: { p: Product; c: string }) {
  const im = mainImg(p);
  return <span className={`flex-none ${c}`} data-img={im ? 1 : undefined}>{im ? <Pic im={im} className={`${c} rounded`} />
    : <span className={`${c} rounded grid place-items-center bg-surface-2 text-muted text-[11px] font-bold`} aria-hidden data-ini>{initials(p.name)}</span>}</span>;
}
