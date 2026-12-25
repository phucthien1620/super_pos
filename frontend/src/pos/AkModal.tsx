/* HH-7 hộp Hàng đi kèm (Alt+L ở POS / Báo giá): ↑↓ chọn · Enter thêm · phím 1–9 thêm nhanh · hộp vẫn mở để thêm nhiều món · Esc về chỗ cũ.
   Hàng nhiều loại chưa chỉ loại: Enter mở hộp chọn loại như bấm ô hàng. */
import { qf } from '../lib/items';
import { useRef } from 'react';
import { mainImg, Pic } from '../items/Gallery';
import { kemOf } from '../lib/links';
import { baseOf, fmt, stockOf } from '../lib/pricing';
import type { Product } from '../lib/types';
import { vn } from '../lib/variant';
import { K, Modal } from '../ui/Modal';

export function AkModal({ pid, name, onAdd, onClose }: { pid: string; name: string; onAdd: (p: Product, v: string) => void; onClose: () => void }) {
  const ls = kemOf(pid, true), box = useRef<HTMLDivElement>(null);
  const rows = () => [...(box.current?.querySelectorAll<HTMLButtonElement>('button[data-a]') ?? [])];
  return <Modal size="sm" title={'Hàng đi kèm · ' + name} onClose={onClose} footer={<button className="btn pri flex-1" onClick={onClose}>Xong<K>Esc</K></button>}>
    <div ref={box} className="grid" data-testid="ak" onKeyDown={(e) => {
      const bs = rows(), i = bs.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[Math.max(0, Math.min(bs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus(); }
      else if (/^[1-9]$/.test(e.key) && bs[+e.key - 1] && !e.ctrlKey && !e.altKey) { e.preventDefault(); bs[+e.key - 1].focus(); bs[+e.key - 1].click(); }
    }}>
      {ls.map(({ p, v, lab }, j) => {
        const vid = v || null, multi = !!p.variants && !v, im = mainImg(p, vid), st = multi ? null : stockOf(p, vid);
        return <button key={p.id + v} autoFocus={j === 0} data-a={p.id} data-av={v} className="grid grid-cols-[22px_40px_minmax(0,1fr)_auto] gap-2 items-center text-left min-h-[52px] px-2 py-1 border-b border-line cursor-pointer hover:bg-soft focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2"
          onClick={(e) => { const b = e.currentTarget; onAdd(p, v); setTimeout(() => { if (b.isConnected && !b.contains(document.activeElement)) b.focus(); }); }}>
          <kbd className="text-[11px] text-center">{j < 9 ? j + 1 : ''}</kbd>
          {im ? <Pic im={im} className="size-10 rounded" /> : <span />}
          <span className="min-w-0 grid"><b className="truncate font-semibold text-[12.5px]">{p.name}{v ? ' · ' + vn(p, v) : ''}</b>
            <span className="truncate text-[11px] text-muted">{lab || 'đi kèm'} · {p.code}</span></span>
          <span className="text-right whitespace-nowrap num text-[12.5px]"><b>{multi ? 'nhiều loại' : fmt(baseOf(p, vid)) + 'đ'}</b><br />
            <span className={`text-[11px] ${st === 0 ? 'text-warning' : 'text-muted'}`}>{st == null ? 'chọn loại' : st === Infinity ? 'dịch vụ' : st > 0 ? 'tồn ' + qf(st) : 'hết hàng'}</span></span>
        </button>;
      })}
      {!ls.length && <p className="text-muted text-[12.5px]">Chưa có hàng đi kèm.</p>}
      <p className="text-[11.5px] text-muted mt-2 mb-0 max-sm:hidden">↑↓ chọn · Enter thêm vào giỏ · phím 1–9 thêm nhanh · hộp vẫn mở để thêm nhiều món</p>
    </div>
  </Modal>;
}
