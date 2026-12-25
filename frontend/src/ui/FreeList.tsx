/* LV-2 thành phần chung "Danh sách món ngoài danh mục" ("DUYỆT WIREFRAME LV-2" bản 3 + "đồng ý" 2026-11-19, wireframes/lv-2.html).
   Đợt 1: hộp Hàng gõ tay (POS). Đợt 2: Linh kiện mua ngoài (phiếu sửa), Hàng tự do (báo giá / đặt hàng) dùng lại — chỉ đổi w.
   Ô tìm: ↑↓ chọn · Enter lấy · Esc đóng. Chip Nơi này (mặc định) / Tất cả · gõ tìm mà nơi này không có → "Xem trong Tất cả (n)".
   Chủ / Người nhà: + Thêm · Sửa · Xoá (hỏi lại, Hoàn tác 10 giây); trùng tên (không dấu) → báo "đã có" và mở dòng đó để sửa. Nhân viên: xem tên + giá. */
import { sure } from './Sure';
import { useEffect, useRef, useState } from 'react';
import { FW, freeAdd, freeDel, freeEdit, freeList, type FreeRes, type FreeRow, type FreeW } from '../lib/free';
import { dmyOf } from '../lib/items';
import { fmt } from '../lib/pricing';
import { NumInput } from './NumInput';

type Toast = (t: string, act?: { label: string; fn: () => void; ms?: number }) => void;
type Ed = { id: number | null; name: string; unit: string; price: number | null; cost: number | null };
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/* ô có nhãn một dòng (cắt …) + ô cao bằng nhau: hai cột luôn thẳng hàng, lỗi để dưới ô */
export function Fld({ label, id, full, children, err }: { label: string; id?: string; full?: boolean; children: React.ReactNode; err?: string | null }) {
  return (
    <label htmlFor={id} className={`grid min-w-0 content-start gap-0.5 ${full ? 'col-span-full' : ''}`}>
      <span className="lbl !mb-0 truncate">{label}</span>
      {children}
      {err && <span className="block text-[11.5px] text-danger" role="alert">{err}</span>}
    </label>
  );
}

export function FreeList({ w, mgr, onPick, onClose, toast }: { w: FreeW; mgr: boolean; onPick: (r: FreeRow) => void; onClose: () => void; toast: Toast }) {
  const [q, setQ] = useState(''), [all, setAll] = useState(false), [res, setRes] = useState<FreeRes | null>(null), [sel, setSel] = useState(0);
  const [ed, setEd] = useState<Ed | null>(null), [dup, setDup] = useState(''), [busy, setBusy] = useState(false), [rv, setRv] = useState(0);
  const qRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => void freeList(q, all ? '' : w).then((r) => { if (live) { setRes(r); setSel(0); } }), q ? 200 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [q, all, w, rv]);
  const rows = res?.rows ?? [], more = !all && q && !rows.length && (res?.wn ?? 0) > 0;
  const back = () => qRef.current?.focus();
  const edit = (r: FreeRow | null) => { setDup(''); setEd(r ? { id: r.id, name: r.name, unit: r.unit, price: r.price, cost: r.cost ?? null } : { id: null, name: q.trim(), unit: 'cái', price: null, cost: null }); setTimeout(() => document.getElementById('fl-en')?.focus()); };
  const save = async () => {
    if (!ed || busy) return;
    if (!ed.name.trim()) { document.getElementById('fl-en')?.focus(); return; }
    setBusy(true);
    const b = { name: ed.name, unit: ed.unit.trim() || 'cái', price: ed.price ?? 0, cost: ed.cost };
    try {
      if (ed.id == null) await freeAdd({ ...b, w: [w] }); else await freeEdit(ed.id, b);
      toast(ed.id == null ? `Đã thêm "${b.name.trim()}" vào danh sách` : 'Đã sửa · bill cũ giữ tên đã in');
      setEd(null); setQ(''); setRv((x) => x + 1); back();
    } catch (e) {
      const id = (e as { details?: { id?: number } }).details?.id;
      const r = id != null ? (await freeList(ed.name, '')).rows.find((x) => x.id === id) : undefined;
      if (r) { edit(r); setDup(`"${r.name}" đã có trong danh sách: đang mở dòng đó để sửa.`); } else toast(errMsg(e)); /* trùng tên (không dấu): báo ngay trong khung, không bật khung lỗi */
    } finally { setBusy(false); }
  };
  const del = async (r: FreeRow) => {
    if (!await sure(`Xoá "${r.name}" khỏi danh sách?`, { d: 'Bill cũ giữ nguyên. Hoàn tác được.', ok: 'Xoá' })) return;
    try {
      const o = await freeDel(r.id);
      setRv((x) => x + 1); back();
      toast(`Đã xoá "${r.name}" khỏi danh sách`, { label: 'Hoàn tác', ms: 10000, fn: () => void freeAdd({ ...o, cost: o.cost ?? null }).then(() => setRv((x) => x + 1), (e) => toast(errMsg(e))) });
    } catch (e) { toast(errMsg(e)); }
  };
  const key = (e: React.KeyboardEvent) => {
    const n = rows.length;
    if (e.key === 'ArrowDown' && n) { e.preventDefault(); setSel((s) => (s + 1) % n); }
    else if (e.key === 'ArrowUp' && n) { e.preventDefault(); setSel((s) => (s + n - 1) % n); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (rows[sel]) onPick(rows[sel]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
  };
  useEffect(() => { document.getElementById(`fl-o-${sel}`)?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  return (
    <div className="flex min-w-0 flex-col rounded-md border border-line" data-testid="free">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5 border-b border-line p-1.5">
        <input id="fl-q" ref={qRef} autoFocus className="fld" autoComplete="off" placeholder="Tìm mọi tên · ↑↓ Enter" aria-label="Tìm trong danh sách món ngoài danh mục"
          role="combobox" aria-expanded aria-controls="fl-b" aria-activedescendant={rows[sel] ? `fl-o-${sel}` : undefined} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} />
        {mgr && <button type="button" id="fl-add" className="btn add" onClick={() => edit(null)}>+ Thêm</button>}
      </div>
      <div className="flex flex-wrap gap-1 border-b border-line px-1.5 py-1" role="group" aria-label="Lọc danh sách">
        <button type="button" id="fl-here" className={`btn sm ${all ? '' : 'pri'}`} aria-pressed={!all} onClick={() => { setAll(false); back(); }}>Nơi này · {FW[w]}</button>
        <button type="button" id="fl-all" className={`btn sm ${all ? 'pri' : ''}`} aria-pressed={all} onClick={() => { setAll(true); back(); }}>Tất cả</button>
      </div>
      {ed && (
        <div className="grid grid-cols-2 gap-2 border-b border-line bg-surface-2 p-1.5" data-testid="free-ed"
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); void save(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setEd(null); back(); } }}>
          <Fld label="Tên" id="fl-en" full><input id="fl-en" className="fld" maxLength={200} autoComplete="off" value={ed.name} onChange={(e) => setEd({ ...ed, name: e.target.value })} /></Fld>
          <Fld label="Đơn vị" id="fl-eu"><input id="fl-eu" className="fld" maxLength={20} autoComplete="off" value={ed.unit} onChange={(e) => setEd({ ...ed, unit: e.target.value })} /></Fld>
          <Fld label="Giá / đơn vị" id="fl-ep"><NumInput id="fl-ep" money className="fld text-right num" value={ed.price} live={(v) => setEd((x) => x && { ...x, price: v })} onCommit={(v) => setEd((x) => x && { ...x, price: v })} /></Fld>
          <Fld label="Vốn / đơn vị" id="fl-ec"><NumInput id="fl-ec" money className="fld text-right num" placeholder="trống = %" value={ed.cost} live={(v) => setEd((x) => x && { ...x, cost: v })} onCommit={(v) => setEd((x) => x && { ...x, cost: v })} /></Fld>
          <div className="grid min-w-0 content-end"><div className="flex gap-1.5">
            <button type="button" className="btn flex-1" onClick={() => { setEd(null); back(); }}>Huỷ</button>
            <button type="button" id="fl-eok" className="btn pri flex-1" disabled={busy} onClick={() => void save()}>Lưu</button></div></div>
          {dup && <p className="col-span-full m-0 text-[11.5px] font-semibold text-warning" role="alert" data-testid="free-dup">{dup}</p>}
          <p className="col-span-full m-0 text-[11.5px] text-muted">{ed.id == null ? 'Thêm tên chưa bán vào danh sách.' : 'Sửa chỉ đổi danh sách; bill cũ giữ tên đã in.'}</p>
        </div>
      )}
      <div id="fl-b" role="listbox" aria-label="Món ngoài danh mục" className="max-h-[230px] overflow-auto">
        {rows.map((r, i) => (
          <div key={r.id} className="flex flex-wrap items-center gap-x-1 border-b border-dotted border-line">
            <div id={`fl-o-${i}`} role="option" aria-selected={i === sel} tabIndex={-1} data-testid="free-row"
              className={`grid min-w-[180px] flex-1 cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-2 px-1.5 py-1 text-[12.5px] ${i === sel ? 'bg-surface-2 outline outline-2 -outline-offset-2 outline-primary' : 'hover:bg-surface-2'}`}
              onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(r)}>
              <b className="min-w-0 truncate">{r.name}</b>
              <span className="num whitespace-nowrap">{fmt(r.price)}/{r.unit}</span>
              <span className="col-span-full flex flex-wrap items-center gap-1 text-[11px] text-muted">
                <span>{r.n} lần · {r.at ? dmyOf(r.at) : 'chưa dùng'}{mgr ? ` · vốn ${r.cost != null ? fmt(r.cost) : '%'}` : ''}</span>
                {r.w.map((x) => <span key={x} className="rounded border border-line px-1 leading-4">{FW[x]}</span>)}
                {r.tmp && <span className="rounded border border-line px-1 leading-4">{r.tmp}</span>}
              </span>
            </div>
            {mgr && <span className="ml-auto flex gap-1 px-1.5 pb-1 sm:pb-0">
              <button type="button" className="btn sm" aria-label={`Sửa ${r.name}`} onClick={() => edit(r)}>Sửa</button>
              <button type="button" className="btn sm" aria-label={`Xoá ${r.name}`} onClick={() => void del(r)}>Xoá</button></span>}
          </div>
        ))}
        {res && !rows.length && <div className="px-1.5 py-1.5 text-[12px]">
          {more ? <>Nơi này không có · <button type="button" id="fl-more" className="btn sm" onClick={() => { setAll(true); back(); }}>Xem trong Tất cả ({res.wn})</button></> : q ? 'Không có tên khớp' : 'Chưa có tên nào. Bán hàng gõ tay có tên sẽ tự vào đây.'}</div>}
      </div>
      <div className="px-1.5 py-1 text-[11.5px] text-muted">{q ? 'Mọi tên khớp' : '50 tên dùng nhiều nhất · gõ để tìm hết'} · {res?.total ?? 0} tên{res?.off ? ' · mất mạng: bản lưu trên máy' : ''}</div>
    </div>
  );
}
