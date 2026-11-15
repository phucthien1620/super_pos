/* HH-7 ảnh hàng ("đồng ý HH-7C1…C5", wireframe hh-7.html): mỗi nhóm (hàng · từng loại) tối đa 3 ảnh, đầu nhóm = ảnh chính.
   Thêm: chọn file (điện thoại: chụp / chọn từ máy) · Ctrl+V dán · kéo thả — mọi vai trò · đặt ảnh chính: bấm ảnh nhỏ · xoá: Chủ / Người nhà (trong hộp xem lớn).
   Ảnh xem phải đăng nhập → tải blob thành URL tạm (nhớ theo mã + cỡ). Bản dữ liệu giả: ảnh chỉ ở máy (URL tạm). */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, MOCK } from '../lib/api';
import { shrink } from '../lib/photo';
import type { Img, Product } from '../lib/types';
import { Modal } from '../ui/Modal';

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

export function Pic({ im, s = 200, className = '', alt = '' }: { im: Img; s?: 200 | 800; className?: string; alt?: string }) {
  const [src, setSrc] = useState(im.u ?? '');
  useEffect(() => { let on = true; picSrc(im, s).then((u) => on && setSrc(u), () => {}); return () => { on = false; }; }, [im, s]);
  return src ? <img src={src} alt={alt} className={`object-cover bg-soft ${className}`} draggable={false} /> : <span className={`block bg-soft ${className}`} aria-hidden="true" />;
}

/* gửi ảnh: thu nhỏ trên máy (gửi nhanh) → máy chủ nén lại 800 + 200, bỏ EXIF. Trả imgs mới của hàng (đã gán vào p) */
export async function addImgs(p: Product, files: File[], v = ''): Promise<string> {
  const have = group(p, v).length, room = MAX_IMG - have;
  const fs = files.filter((f) => f.type.startsWith('image/'));
  if (!fs.length) return 'Không có ảnh trong phần vừa dán / thả';
  if (room <= 0) return `Đủ ${MAX_IMG} ảnh: xoá bớt (bấm ảnh chính › Xoá ảnh) để thêm`;
  const use = fs.slice(0, room);
  if (MOCK) { p.imgs = [...(p.imgs ?? []), ...use.map((f) => ({ k: Math.random().toString(16).slice(2), v, u: URL.createObjectURL(f) }))]; }
  else {
    const fd = new FormData();
    fd.append('v', v);
    for (const f of use) fd.append('files', await shrink(f), f.name.replace(/\.\w+$/, '') + '.jpg');
    p.imgs = await api.post<Img[]>(`catalog/products/${encodeURIComponent(p.id)}/imgs`, fd);
  }
  return `Đã lưu ${use.length} ảnh${have === 0 ? ' · ảnh đầu là ảnh chính' : ''}${fs.length > use.length ? ` · bỏ ${fs.length - use.length} ảnh (tối đa ${MAX_IMG})` : ''}`;
}
export async function setMainImg(p: Product, k: string) {
  if (MOCK) { const x = p.imgs!.find((i) => i.k === k)!; p.imgs = [x, ...p.imgs!.filter((i) => i !== x)]; return; }
  p.imgs = await api.put<Img[]>(`catalog/products/${encodeURIComponent(p.id)}/imgs`, { main: k });
}
export async function delImg(p: Product, k: string) {
  if (MOCK) { p.imgs = p.imgs!.filter((i) => i.k !== k); return; }
  p.imgs = await api.del<Img[]>(`catalog/products/${encodeURIComponent(p.id)}/imgs/${k}`);
}

/* hộp xem lớn: ←/→ đổi ảnh · Đặt làm ảnh chính · Xoá ảnh (Chủ / Người nhà) · edit=false: chỉ xem (POS) */
export function Viewer({ p, v = '', at = 0, edit, mgr, onClose, onDone }: { p: Product; v?: string; at?: number; edit?: boolean; mgr?: boolean; onClose: () => void; onDone?: (m: string) => void }) {
  const ims = group(p, v).length ? group(p, v) : group(p), [i, setI] = useState(Math.min(at, ims.length - 1)), [busy, setBusy] = useState(false);
  const go = (d: number) => setI((x) => (x + d + ims.length) % ims.length), im = ims[i];
  const run = async (f: () => Promise<void>, m: string) => { setBusy(true); try { await f(); onDone?.(m); onClose(); } catch (e) { onDone?.('Chưa lưu được: ' + (e as Error).message); setBusy(false); } };
  if (!im) return null;
  return <Modal size="lg" onClose={onClose} title={<span data-testid="vw-t">{p.name} · ảnh {i + 1}/{ims.length}{i === 0 ? ' · ảnh chính' : ''}</span>}
    footer={<><button className="btn" onClick={onClose}>Đóng · Esc</button>
      {edit && <button className="btn" id="vw-main" disabled={busy || i === 0} onClick={() => run(() => setMainImg(p, im.k), 'Đã đặt ảnh chính')}>Đặt làm ảnh chính</button>}
      {edit && mgr && <button className="btn danger" id="vw-del" disabled={busy} onClick={() => run(() => delImg(p, im.k), 'Đã xoá ảnh')}>Xoá ảnh</button>}</>}>
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 items-center h-full min-h-0" onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1); } }}>
      <button className="btn ib" id="vw-l" aria-label="Ảnh trước (←)" disabled={ims.length < 2} onClick={() => go(-1)}><ChevronLeft /></button>
      <Pic im={im} s={800} className="w-full h-full max-h-[calc(100dvh-220px)] !object-contain rounded" alt={`${p.name} ảnh ${i + 1}`} />
      <button className="btn ib" id="vw-r" autoFocus aria-label="Ảnh sau (→)" disabled={ims.length < 2} onClick={() => go(1)}><ChevronRight /></button>
      <div className="col-span-3 flex justify-center gap-1.5">{ims.map((x, j) => <button key={x.k} className={`rounded overflow-hidden border ${j === i ? 'border-fg border-2' : 'border-line'}`} aria-label={`Ảnh ${j + 1}`} onClick={() => setI(j)}><Pic im={x} className="w-12 h-12" /></button>)}</div>
    </div>
  </Modal>;
}

/* khung ảnh hồ sơ hàng (trên tên hàng): ảnh chính lớn + 2 ảnh nhỏ · ô "+ Ảnh" · dán / kéo thả khi con trỏ trong khung */
export function Gallery({ p, v = '', mgr, toast, onChange, extra, small }: { p: Product | null; v?: string; mgr: boolean; toast: (m: string) => void; onChange: () => void; extra?: React.ReactNode; small?: boolean }) {
  const inp = useRef<HTMLInputElement>(null), [view, setView] = useState(-1), [drop, setDrop] = useState(false), [busy, setBusy] = useState(false);
  const ims = p ? group(p, v) : [], full = ims.length >= MAX_IMG;
  const add = async (files: File[]) => {
    if (!p || busy) return;
    setBusy(true);
    try { toast(await addImgs(p, files, v)); onChange(); } catch (e) { toast('Chưa lưu được ảnh: ' + (e as Error).message); } finally { setBusy(false); }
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
        <span>{!p ? 'Lưu hàng xong mới thêm ảnh' : full ? 'Đủ 3 ảnh: xoá bớt trong hộp xem lớn để thêm' : busy ? 'Đang gửi ảnh…' : 'Ctrl+V dán · kéo thả ảnh vào khung'}</span>{extra}</div></>}
    {view >= 0 && p && <Viewer p={p} v={v} at={view} edit mgr={mgr} onClose={() => setView(-1)} onDone={(m) => { toast(m); onChange(); }} />}
  </div>;
}
