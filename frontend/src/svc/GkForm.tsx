/* DV-19 (wireframe dv-19.html, "đồng ý" 2026-12-08): gửi ngoài — vốn (tiền xe, công + vật tư NCC) và giá tính khách riêng.
   Bảng dùng chung: Nhận về / Ghi tiền hãng / Sửa tiền hãng (sửa được vốn) và nút "Giá khách" (vốn khoá = tiền hãng đã ghi).
   Ô tính khách trống: gợi ý = vốn (F2 lấy cho ô đang đứng, nút lấy cho mọi ô trống). Máy chủ kiểm quyền + tổng vốn. */
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { fmt } from '../lib/pricing';
import { code, scApi, xeVon, type Ct, type Sc, type ScItem } from '../lib/sc';
import { NumInput } from '../ui/NumInput';

type Run = (f: () => Promise<Sc>, t: string) => Promise<boolean>;
export const ct0 = (it: ScItem): Ct[] => (it.ext?.ct?.length ? it.ext.ct.map((x) => ({ ...x })) : [{ t: 'c', n: 'Công NCC sửa', q: 1, v: it.ext?.cost ?? 0, ...(it.kind === 'bh' ? { k: 0 } : {}) }]);
export const ctSum = (rs: Ct[]) => rs.reduce((t, x) => t + (x.v ?? 0), 0);
const C = 'grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-x-2 gap-y-1 items-center min-w-0 max-sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] max-sm:border max-sm:border-line max-sm:rounded-lg max-sm:p-1.5';
const L = 'sm:hidden text-[11px] text-muted block'; /* nhãn cột trong thẻ điện thoại */

/* xe: dòng tiền xe đi + về (vốn đã ghi phiếu chi, tính khách = phí xe thu khách) */
export function CtTable({ id, rows, set, vEd, xe, add = true, v0, focus }: { id: string; focus?: boolean; rows: Ct[]; set: (r: Ct[]) => void; vEd?: boolean; add?: boolean; v0?: string /* id ô vốn dòng đầu (giữ id cũ) */; xe?: { v: number; k: number | null; set: (k: number | null) => void } }) {
  const up = (j: number, p: Partial<Ct>) => set(rows.map((x, i) => (i === j ? { ...x, ...p } : x)));
  const kIn = (j: number, x: Ct) => <label className="min-w-0"><span className={L}>Tính khách</span>
    <NumInput id={`${id}-k${j}`} money className="fld w-full text-right num" aria-label={`Tính khách: ${x.n || 'vật tư'}`} placeholder={`gợi ý ${fmt(x.v ?? 0)}`} value={x.k ?? null}
      live={(v) => up(j, { k: v })} onCommit={(v) => up(j, { k: v })} onKeyDown={(e) => { if (e.key === 'F2') { e.preventDefault(); up(j, { k: x.v ?? 0 }); } }} /></label>;
  const vIn = (j: number, x: Ct) => <label className="min-w-0"><span className={L}>Vốn</span>{vEd
    ? <NumInput id={j === 0 && v0 ? v0 : `${id}-v${j}`} autoFocus={focus && j === 0} money className="fld w-full text-right num" aria-label={`Vốn: ${x.n || 'vật tư'}`} placeholder="0" value={x.v ?? null} live={(v) => up(j, { v: v ?? 0 })} onCommit={(v) => up(j, { v: v ?? 0 })} />
    : <span className="num block text-right">{fmt(x.v ?? 0)}</span>}</label>;
  const del = (j: number, x: Ct, cls: string) => <button type="button" className={`btn sm !h-11 !w-11 !p-0 shrink-0 justify-center ${cls}`} aria-label={`Xoá dòng ${x.n || 'vật tư'}`} onClick={() => set(rows.filter((_, i) => i !== j))}><X size={16} /></button>;
  const tv = ctSum(rows) + (xe?.v ?? 0), tk = rows.reduce((t, x) => t + (x.k ?? 0), 0) + (xe?.k ?? 0), miss = rows.filter((x) => x.k == null).length;
  return <div className="flex flex-col gap-1.5 min-w-0 text-[12.5px]" data-testid={`${id}-tbl`}>
    <div className={`${C} font-semibold border-b border-line pb-0.5 max-sm:hidden`}><span>Khoản</span><span className="text-right">Vốn</span><span className="text-right">Tính khách</span><span /></div>
    {xe && <div className={C} data-testid={`${id}-xe`}><span className="max-sm:col-span-2">Tiền xe đi + về</span><span className="min-w-0"><span className={L}>Vốn</span><span className="num block text-right">{fmt(xe.v)}</span></span>
      <label className="min-w-0"><span className={L}>Tính khách</span><NumInput id={`${id}-kx`} money className="fld w-full text-right num" aria-label="Tính khách: tiền xe" placeholder={`gợi ý ${fmt(xe.v)}`} value={xe.k} live={xe.set} onCommit={xe.set}
        onKeyDown={(e) => { if (e.key === 'F2') { e.preventDefault(); xe.set(xe.v); } }} /></label><span className="max-sm:hidden" /></div>}
    {rows.map((x, j) => <div key={j} className={C} data-testid={`${id}-r`}>
      {x.t === 'c' ? <span className="max-sm:col-span-2">{x.n}</span>
        : <span className="flex gap-1 items-center min-w-0 max-sm:col-span-2"><input id={`${id}-n${j}`} className="fld flex-1 min-w-0" maxLength={80} aria-label="Tên vật tư NCC thay" placeholder="Vật tư NCC thay" value={x.n} onChange={(e) => up(j, { n: e.target.value })} />
          <span className="text-muted">×</span><NumInput id={`${id}-q${j}`} className="fld !w-14 text-right num" aria-label="Số lượng" value={x.q} onCommit={(v) => up(j, { q: v && v > 0 ? v : 1 })} />{del(j, x, 'sm:hidden')}</span>}
      {vIn(j, x)}{kIn(j, x)}
      {x.t === 'v' ? del(j, x, 'max-sm:hidden') : <span className="max-sm:hidden" />}
    </div>)}
    <div className={`${C} font-semibold border-t border-line pt-1`} data-testid={`${id}-sum`}><span className="max-sm:col-span-2">Tổng</span><span className="num text-right"><span className={L}>Vốn</span>{fmt(tv)}</span><span className="num text-right"><span className={L}>Tính khách</span>{fmt(tk)}{miss ? ' + ?' : ''}</span><span className="max-sm:hidden" /></div>
    <div className="flex flex-wrap gap-1.5 items-center">
      {add && <button type="button" className="btn" id={`${id}-add`} onClick={() => { set([...rows, { t: 'v', n: '', q: 1, v: 0 }]); setTimeout(() => document.getElementById(`${id}-n${rows.length}`)?.focus()); }}><Plus size={16} />Vật tư NCC</button>}
      {(miss > 0 || (xe && xe.k == null)) && <button type="button" className="btn" id={`${id}-all`} onClick={() => { set(rows.map((x) => (x.k == null ? { ...x, k: x.v ?? 0 } : x))); if (xe && xe.k == null) xe.set(xe.v); }}>Lấy gợi ý mọi ô trống (= vốn)</button>}
      <span className={`ml-auto num ${tk - tv < 0 ? 'text-danger' : ''}`} data-testid={`${id}-lai`}>Lãi tạm: {tk - tv < 0 ? '−' : ''}{fmt(Math.abs(tk - tv))}{miss ? ` (còn ${miss} ô trống)` : ''}</span>
    </div>
  </div>;
}

/* W1 nút "Giá khách" trên món · W3 món đã có báo giá: chỉ xem vốn / thu khách / lãi */
export function GkForm({ s, it, run, onDone }: { s: Sc; it: ScItem; run: Run; onDone: () => void }) {
  const e = it.ext!, v2 = e.v === 2, c = code(s.no, it.i), xv = xeVon(it), cost = e.cost ?? 0, hasCt = !!e.back && cost > 0;
  const [rows, setRows] = useState<Ct[]>(() => ct0(it)), [fx, setFx] = useState<number | null>(e.fx ?? null), [err, setErr] = useState('');
  if (it.bgk) {
    const bg = (it.cong ?? 0) + it.lk.reduce((t, x) => t + (x.gia ?? 0) * x.q, 0), tv = cost + xv, tk = bg + (v2 ? e.fx ?? 0 : 0);
    return <div className="rounded-lg border border-dashed border-line p-2 flex flex-col gap-1 min-w-0 text-[12.5px]" data-testid="gk-bg">
      <b>Chi phí ngoài · thu khách theo báo giá</b>
      <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-2 gap-y-0.5"><span className="font-semibold">Khoản</span><span className="font-semibold text-right">Vốn</span><span className="font-semibold text-right">Thu khách</span>
        <span>Tiền xe đi + về</span><span className="num text-right">{fmt(xv)}</span><span className="num text-right">{fmt(v2 ? e.fx ?? 0 : 0)}</span>
        <span>Công + vật tư NCC</span><span className="num text-right">{fmt(cost)}</span><span className="num text-right">{fmt(bg)} (báo giá)</span>
        <span className="font-semibold">Tổng</span><span className="num text-right font-semibold">{fmt(tv)}</span><span className="num text-right font-semibold">{fmt(tk)}</span></div>
      <span className={tk - tv < 0 ? 'text-danger' : ''} data-testid="gk-lai">Lãi: {tk - tv < 0 ? '−' : ''}{fmt(Math.abs(tk - tv))} · muốn đổi giá khách: sửa báo giá</span>
      <div><button className="btn" onClick={onDone}>Đóng</button></div></div>;
  }
  const ok = () => {
    if (hasCt && ctSum(rows) !== cost) { setErr(`Tổng vốn công + vật tư phải bằng tiền hãng ${fmt(cost)}đ (đổi tiền hãng: ⋯ Sửa tiền hãng)`); return; }
    if (hasCt && rows.some((x) => x.t === 'v' && !x.n.trim())) { setErr('Gõ tên vật tư (hoặc xoá dòng trống)'); return; }
    void run(() => scApi.step(s.no, { i: it.i, a: 'gk', ...(hasCt ? { ct: rows } : {}), ...(v2 ? { fx: fx ?? 0 } : {}) }), `${c}: đã lưu giá khách`).then((x) => x && onDone());
  };
  return <div className="rounded-lg border border-dashed border-line p-2 flex flex-col gap-1.5 min-w-0" data-testid="gk-form" onKeyDown={(ev) => { if (ev.key === 'Enter' && ev.ctrlKey) { ev.preventDefault(); ev.stopPropagation(); ok(); } }}>
    <b className="text-[12.5px]">Chi phí ngoài &amp; giá khách · {e.to} · vốn chỉ Chủ / Người nhà thấy</b>
    {err && <div className="alert bad" role="alert">{err}</div>}
    {hasCt ? <CtTable id="gk" rows={rows} set={setRows} xe={v2 ? { v: xv, k: fx, set: setFx } : undefined} />
      : <>{v2 && <CtTable id="gk" rows={[]} set={() => {}} add={false} xe={{ v: xv, k: fx, set: setFx }} />}
        <span className="text-[11.5px] text-muted" data-testid="gk-note">{e.back ? 'Chưa ghi tiền hãng: bấm Ghi tiền hãng (tách công + vật tư ở đó).' : 'Công + vật tư NCC: gõ lúc Nhận về.'}</span></>}
    {it.kind === 'bh' && <span className="text-[11.5px] text-muted">Bảo hành: tính khách mặc định 0 (NCC / hãng bảo hành), sửa nếu tiệm thu thêm.</span>}
    <div className="flex flex-wrap gap-1.5"><button className="btn pri" id="gk-ok" onClick={ok}>Lưu giá khách <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button><button className="btn" onClick={onDone}>Huỷ</button></div>
  </div>;
}
