/* HH-7 hồ sơ hàng › Hàng đi kèm (wireframe hh-7.html mục 3): liên kết hai chiều, nhãn mỗi chiều, chọn được đúng loại của hàng kia.
   Chủ / Người nhà: ô tìm (↓ Enter) · sửa nhãn (Enter / rời ô lưu) · ✕ bỏ liên kết · Nhân viên: chỉ xem. Hàng không còn bán vẫn hiện (ghi trạng thái), POS thì ẩn. */
import { X } from 'lucide-react';
import { useState } from 'react';
import { products } from '../data/mock';
import { kemOf, linkAdd, linkDel, linkLab } from '../lib/links';
import { fmt } from '../lib/pricing';
import { norm } from '../lib/search';
import { vn } from '../lib/variant';
import { vkeys } from '../lib/items';
import { mainImg, Pic } from './Gallery';

const ST: Record<string, string> = { ngung: 'ngừng bán', luu: 'lưu trữ', cho: 'chờ duyệt', tam: 'hàng tạm' };

export function KemSec({ pid, name, mgr, toast }: { pid: string | null; name: string; mgr: boolean; toast: (t: string) => void }) {
  const [, tick] = useState(0), [q, setQ] = useState(''), [busy, setBusy] = useState(false);
  const ls = pid ? kemOf(pid) : [], re = () => tick((x) => x + 1);
  const run = async (f: () => Promise<void>, m: string) => { setBusy(true); try { await f(); toast(m); } catch (e) { toast('Chưa lưu được: ' + (e as Error).message); } finally { setBusy(false); re(); } };
  const have = new Set(ls.map((x) => x.p.id));
  const toks = norm(q).split(/\s+/).filter(Boolean);
  const hits = !toks.length || !pid ? [] : products.filter((p) => p.id !== pid && !have.has(p.id) && p.st !== 'luu').flatMap((p) => {
    const hay = norm(`${p.name} ${p.alias ?? ''} ${p.code} ${p.barcode ?? ''}`);
    const ks = p.variants ? vkeys(p).filter((k) => toks.every((t) => norm(hay + ' ' + vn(p, k)).includes(t))) : [];
    const whole = toks.every((t) => hay.includes(t));
    return [...(whole ? [{ p, v: '' }] : []), ...ks.slice(0, 4).map((k) => ({ p, v: k }))];
  }).slice(0, 8);
  const add = (p: (typeof hits)[0]) => { setQ(''); void run(() => linkAdd(pid!, p.p.id, p.v), `Đã liên kết ${name} ↔ ${p.p.name}${p.v ? ' · ' + vn(p.p, p.v) : ''} · hồ sơ ${p.p.name} cũng thấy`).then(() => document.getElementById('lk-q')?.focus()); };
  /* HH-8: ô tìm ở đầu · mỗi hàng một dòng rộng: ảnh · tên · loại | mã · giá | nhãn | × (hẹp: nhãn xuống dòng dưới) */
  const search = mgr && pid && <div className="relative mb-1 max-w-[520px]">
      <input id="lk-q" className="fld" value={q} autoComplete="off" placeholder="+ Thêm hàng đi kèm: gõ tên / mã / mã vạch · Enter" aria-label="Thêm hàng đi kèm" disabled={busy}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); document.querySelector<HTMLButtonElement>('#lk-cl button')?.focus(); } else if (e.key === 'Enter' && hits[0]) { e.preventDefault(); add(hits[0]); } else if (e.key === 'Escape' && q) { e.stopPropagation(); setQ(''); } }} />
      {toks.length > 0 && <div id="lk-cl" className="absolute z-20 left-0 right-0 grid border border-line rounded-md mt-0.5 max-h-56 overflow-auto bg-surface shadow"
        onKeyDown={(e) => { const bs = [...e.currentTarget.querySelectorAll('button')], i = bs.indexOf(document.activeElement as HTMLButtonElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const j = i + (e.key === 'ArrowDown' ? 1 : -1); if (j < 0) document.getElementById('lk-q')?.focus(); else bs[j]?.focus(); } else if (e.key === 'Escape') { e.stopPropagation(); setQ(''); document.getElementById('lk-q')?.focus(); } }}>
        {hits.map((h) => { const im = mainImg(h.p, h.v || null); return <button key={h.p.id + h.v} data-pick={h.p.id} data-pv={h.v} className="flex items-center gap-2 text-left min-h-10 px-2 border-b border-line text-[12.5px] cursor-pointer hover:bg-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary" onClick={() => add(h)}>
          {im ? <Pic im={im} className="size-8 rounded flex-none" /> : <span className="size-8 flex-none" />}<span className="truncate min-w-0">{h.p.name}{h.v ? ' · ' + vn(h.p, h.v) : h.p.variants ? ' · mọi loại' : ''}</span><span className="ml-auto text-[11.5px] text-muted num whitespace-nowrap">{h.p.code}</span></button>; })}
        {!hits.length && <span className="px-2 py-1.5 text-[12px] text-muted">Không thấy hàng</span>}</div>}
    </div>;
  return <div data-testid="kem">
    {search}
    <div className="text-[11.5px] text-muted mb-1" data-testid="kem-h">{!pid ? 'Lưu hàng xong mới thêm hàng đi kèm' : ls.length ? `${ls.length} hàng · gắn ở một hàng thì hàng kia tự thấy ngược lại` : 'Chưa có · ví dụ dao rọc ↔ lưỡi dao, máy khoan ↔ mũi khoan'}</div>
    <div className="grid gap-1">{ls.map((x) => {
      const im = mainImg(x.p, x.v || null), st = ST[x.p.st ?? ''] ?? (x.p.nopos ? 'không bán POS' : '');
      return <div key={x.l.id} data-lk={x.p.id} className={`grid ${mgr ? 'grid-cols-[40px_minmax(0,1fr)_auto_minmax(0,160px)_auto] max-sm:grid-cols-[40px_minmax(0,1fr)_auto]' : 'grid-cols-[40px_minmax(0,1fr)_auto_auto] max-sm:grid-cols-[40px_minmax(0,1fr)_auto]'} gap-x-2 gap-y-1 items-center border border-line rounded-md px-1.5 py-1 text-[12.5px] min-w-0`}>
        {im ? <Pic im={im} className="size-10 rounded" /> : <span />}
        <span className="min-w-0"><b className="block truncate font-semibold">{x.p.name}{x.v ? ' · ' + vn(x.p, x.v) : ''}</b>
          <span className="hidden max-sm:block truncate text-[11.5px] text-muted num">{x.p.code} · {x.p.variants && !x.v ? 'nhiều loại' : fmt(x.v ? x.p.variants!.price[x.v] : x.p.base) + 'đ'}{st && <b className="text-warning"> · {st}</b>}</span></span>
        <span className="max-sm:hidden text-right text-[11.5px] text-muted num whitespace-nowrap">{x.p.code} · {x.p.variants && !x.v ? 'nhiều loại' : fmt(x.v ? x.p.variants!.price[x.v] : x.p.base) + 'đ'}{st && <b className="block text-warning">{st}</b>}</span>
        {mgr ? <><input className="fld !h-8 max-sm:col-span-full max-sm:order-last" defaultValue={x.lab} maxLength={40} placeholder="nhãn (tuỳ chọn)" aria-label={'Nhãn liên kết ' + x.p.name} data-lab={x.p.id}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
            onBlur={(e) => { const v = e.target.value.trim(); if (v !== x.lab) void run(() => linkLab(x.l, x.side, v), 'Đã lưu nhãn'); }} />
          <button className="btn sm ib" data-un={x.p.id} disabled={busy} aria-label={'Bỏ liên kết ' + x.p.name} title="Bỏ liên kết (cả hai chiều)" onClick={() => void run(() => linkDel(x.l), `Đã bỏ liên kết ${name} ↔ ${x.p.name}`)}><X /></button></>
          : <span className="tag">{x.lab || 'đi kèm'}</span>}
      </div>;
    })}</div>
  </div>;
}
