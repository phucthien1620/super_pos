/* Ô chọn nhiều dùng chung (Kho K1 · DUYỆT MÔ TẢ Kho · ô phạm vi A / nút tìm theo / gom nhãn; wireframe kho.html):
   hàng nút "Tìm theo" (Alt+1…n khi đang ở ô) · dòng "Đã chọn" TRÊN ô gõ, gom theo loại (1 mục = tên + ✕; nhiều = "Kệ 3 ▾" mở danh sách ✕ từng mục + Bỏ cả loại; Xoá hết)
   · ô gõ luôn một dòng · danh sách xổ ☐ / ☑ (hiện khi ô đang được chọn): Enter / bấm / Space (ô trống) = chọn hoặc bỏ, ↑↓ chọn dòng
   · Backspace ở ô trống bỏ mục chọn gần nhất · Esc: xoá chữ → đóng danh sách xổ → (lần nữa) đóng hộp. */
import { useRef, useState } from 'react';

export interface MpOpt { t: string; v: string; lb: string; n?: number; d?: number; g?: string; all?: boolean }
type It = { t: string; v: string };

export function MultiPick({ id, by, opts, on, set, vals, name, tn, ph, sum, lead, empty, clear }: {
  id: string;
  by?: [string, string][]; /* [loại, nhãn nút] — thiếu = không có hàng "Tìm theo" */
  opts: (q: string, by: string) => { L: MpOpt[]; more: number };
  on: (t: string, v: string) => boolean;
  set: (items: It[], on: boolean) => void;
  vals: (t: string) => string[];
  name: (t: string, v: string) => string; /* nhãn một mục trong dòng "Đã chọn" */
  tn: Record<string, string>; ph: string;
  sum?: (t: string, vs: string[]) => string | null; /* nhãn gom riêng (null = mặc định "Loại n ▾"; 1 mục ghi thẳng tên) */
  lead: string; empty: string; clear?: boolean;
}) {
  const [q, setQ] = useState(''), [b, setB] = useState(''), [hi, setHi] = useState<number | null>(null), [ex, setEx] = useState(''), ord = useRef<It[]>([]), inp = useRef<HTMLInputElement>(null);
  const o = opts(q, b), L = o.L, h = hi == null ? (L[0]?.all && L.length > 1 ? 1 : 0) : Math.min(hi, Math.max(0, L.length - 1)), /* mặc định đứng ở kết quả đầu, "Chọn tất cả" bấm ↑ */ types = (by?.map((x) => x[0]) ?? Object.keys(tn)).filter(Boolean); /* '' = nút Tất cả, không phải loại */
  const put = (xs: It[], v: boolean) => {
    ord.current = [...ord.current.filter((r) => !xs.some((x) => x.t === r.t && x.v === r.v)), ...(v ? xs : [])];
    set(xs, v);
  };
  const tog = (i: number) => {
    const x = L[i]; if (!x) return;
    if (x.all) { const all = L.filter((y) => !y.all), done = all.every((y) => on(y.t, y.v)); put(all.filter((y) => on(y.t, y.v) === done).map((y) => ({ t: y.t, v: y.v })), !done); return; }
    put([{ t: x.t, v: x.v }], !on(x.t, x.v)); setQ('');
  };
  const setBy = (t: string) => { setB(t); setHi(null); inp.current?.focus(); };
  const key = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (by && e.altKey && /^[1-9]$/.test(e.key) && by[+e.key - 1]) { e.preventDefault(); setBy(by[+e.key - 1][0]); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (L.length) setHi((h + (e.key === 'ArrowDown' ? 1 : L.length - 1)) % L.length); }
    else if ((e.key === 'Enter' && !e.ctrlKey && !e.metaKey) || (e.key === ' ' && !q)) { e.preventDefault(); tog(h); }
    else if (e.key === 'Backspace' && !q) { const x = ord.current.filter((r) => on(r.t, r.v)).pop(); if (x) { e.preventDefault(); put([x], false); } }
    else if (e.key === 'Escape') { e.stopPropagation(); if (q) setQ(''); else inp.current?.blur(); }
  };
  const parts = types.filter((t) => vals(t).length);
  const g = (x: MpOpt, i: number) => (x.g && x.g !== L[i - 1]?.g ? <div className="text-[11px] font-bold text-muted px-2 pt-1">{x.g}</div> : null);
  return <div className="flex flex-col gap-1">
    {by && <div className="flex items-center gap-1 overflow-x-auto flex-nowrap" role="tablist" aria-label="Tìm theo" data-testid={id + '-by'}>
      <span className="text-[12px] text-muted flex-none">Tìm theo</span>
      {by.map(([t, lb], i) => <button key={t} type="button" role="tab" aria-selected={b === t} data-by={t} title={`Alt+${i + 1} khi đang ở ô`} className={`btn sm flex-none ${b === t ? 'pri' : ''}`}
        onMouseDown={(e) => e.preventDefault()} onClick={() => setBy(t)}>{lb}</button>)}</div>}
    <div className="flex items-center gap-1 overflow-x-auto flex-nowrap min-h-[30px] text-[12px]" data-testid={'sum-' + id}>
      {!parts.length ? <span className="text-muted">{empty}</span> : <><span className="text-muted flex-none">{lead}</span>
        {parts.map((t) => { const vs = vals(t), s = sum?.(t, vs);
          return vs.length === 1 && s == null
            ? <span key={t} data-t={t} className="tk flex-none inline-flex items-center rounded-full border border-fg pl-2 bg-surface-2 whitespace-nowrap">{name(t, vs[0])}
              <button type="button" className="min-w-7 min-h-7 cursor-pointer" aria-label={'Bỏ ' + name(t, vs[0])} onClick={() => { put([{ t, v: vs[0] }], false); inp.current?.focus(); }}>✕</button></span>
            : <button key={t} type="button" data-t={t} aria-expanded={ex === t} className={`tkb flex-none rounded-full border border-fg px-2 min-h-7 font-semibold whitespace-nowrap cursor-pointer ${ex === t ? 'sel-on' : 'bg-surface-2'}`}
              onClick={() => setEx(ex === t ? '' : t)}>{s ?? `${tn[t]} ${vs.length}`} ▾</button>; })}
        {clear && <button type="button" className="underline text-muted flex-none cursor-pointer" data-testid={id + '-clr'} onClick={() => { put(types.flatMap((t) => vals(t).map((v) => ({ t, v }))), false); setEx(''); inp.current?.focus(); }}>Xoá hết</button>}</>}
    </div>
    {ex && vals(ex).length > 0 && <div className="border border-fg max-h-44 overflow-auto text-[12.5px]" data-testid={'exp-' + ex}>
      {vals(ex).map((v) => <div key={v} className="er flex items-center justify-between gap-2 px-2 py-0.5 border-b border-line"><span>{name(ex, v)}</span>
        <button type="button" className="btn sm" aria-label={'Bỏ ' + name(ex, v)} onClick={() => put([{ t: ex, v }], false)}>✕</button></div>)}
      <div className="er flex justify-end px-2 py-0.5"><button type="button" className="btn sm" data-testid={id + '-rmt'} onClick={() => { put(vals(ex).map((v) => ({ t: ex, v })), false); setEx(''); }}>Bỏ cả loại</button></div></div>}
    <div className="group relative" data-testid={'ms-' + id}>
      <input ref={inp} id={id + '-q'} className="fld w-full" autoComplete="off" role="combobox" aria-expanded="true" aria-controls={id + '-dd'} placeholder={b ? `Lọc trong ${tn[b]} · ↑↓ Enter chọn` : ph}
        value={q} onChange={(e) => { setQ(e.target.value); setHi(null); }} onKeyDown={key} />
      <div id={id + '-dd'} role="listbox" aria-multiselectable="true" className="hidden group-focus-within:block absolute left-0 right-0 top-full z-20 bg-surface border-2 border-fg max-h-64 overflow-auto shadow-lg">
        {L.map((x, i) => { const c = !x.all && on(x.t, x.v), all = x.all && L.filter((y) => !y.all).every((y) => on(y.t, y.v));
          return <div key={x.all ? '*' : x.t + x.v}>{g(x, i)}
            <div role="option" aria-selected={x.all ? all : c} data-t={x.t} data-v={x.v} data-all={x.all ? 1 : undefined} onMouseDown={(e) => { e.preventDefault(); tog(i); }}
              className={`opt px-2 py-1.5 cursor-pointer text-[13px] ${i === h ? 'bg-primary text-primary-fg' : 'hover:bg-surface-2'}`} style={x.d ? { paddingLeft: 8 + 14 * x.d } : undefined}>
              {x.all ? <b>{all ? '☑ Bỏ chọn' : '☐ Chọn'} tất cả {x.n} kết quả{q.trim() ? ' đang lọc' : ''}</b>
                : <>{c ? '☑' : '☐'} {x.d ? '└ ' : ''}{x.lb}{x.n != null && <span className="text-[11px] opacity-70"> · {x.n} món</span>}</>}</div></div>; })}
        {!L.length && <div className="text-[11.5px] text-muted px-2 py-1.5">{q.trim() ? 'Không có kết quả' : 'Gõ để tìm'}</div>}
        {o.more > 0 && <div className="text-[11.5px] text-muted px-2 py-1">… và {o.more} mục nữa: gõ thêm cho gọn</div>}
      </div>
    </div>
  </div>;
}
