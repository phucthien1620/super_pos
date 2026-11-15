/* CL-2 ("đồng ý CL-2C1…C3", wireframe cat-le-2.html · t124): Hồ sơ hàng › Hàng cắt lẻ.
   Tạo hàng: số cuộn nguyên + đoạn dở có sẵn (Enter · dán "12,5 · 3 · 0,8" · Backspace ô trống xoá đoạn cuối) → tồn đầu tự tính, đoạn gửi kèm (cut.init, máy chủ cấp mã).
   Hàng đã có: Sửa đoạn dở (Chủ / Người nhà) → POST inventory/rem-set: chênh tồn cần lý do → phiếu chỉnh tồn + nhật ký; nhân viên ngoài chỉ xem. */
import { X } from 'lucide-react';
import { useState } from 'react';
import { products } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { ml } from '../lib/cut';
import type { Product } from '../lib/types';
import { DecIn } from './PriceBlock';

type Cut = NonNullable<Product['cut']>;
const num = (s: string) => { const v = parseFloat(String(s).trim().replace(',', '.')); return isNaN(v) ? null : v; };
const WHY = ['Kiểm kê lệch', 'Đo lại đoạn', 'Đoạn hỏng / bỏ', 'Khác'];

export function CutBox({ E, up, isNew, mgr, setStk, toast }: { E: Product; up: () => void; isNew: boolean; mgr: boolean; setStk: (s: string) => void; toast: (t: string) => void }) {
  const c = E.cut!;
  return <div className="mt-1 grid gap-2">
    <div className="grid grid-cols-2 gap-2">
      <label className="min-w-0"><span className="lbl">Dài mỗi cuộn (m)</span><DecIn className="fld" id="e-cut-roll" v={c.roll || null} set={(x) => { c.roll = x ?? 0; up(); if (isNew) setStk(totTxt(c)); }} /></label>
      <label className="min-w-0"><span className="lbl">Dư tối thiểu giữ lại (m)</span><DecIn className="fld" id="e-cut-keep" v={c.keep} set={(x) => { c.keep = x ?? 0; up(); }} /></label>
    </div>
    {isNew ? <NewSegs c={c} up={() => { up(); setStk(totTxt(c)); }} /> : <EditSegs E={E} mgr={mgr} up={up} toast={toast} />}
  </div>;
}

const totOf = (c: Cut & { init?: number[]; rolls0?: number }) => Math.round(((c.rolls0 ?? 0) * (c.roll || 0) + (c.init ?? []).reduce((a, b) => a + b, 0)) * 100) / 100;
const totTxt = (c: Cut) => { const t = totOf(c); return t ? ml(t) : ''; };

/* tạo hàng: cuộn nguyên + đoạn dở có sẵn; tồn đầu = cuộn × dài + tổng đoạn (ô Tồn chỉ đọc) */
function NewSegs({ c, up }: { c: Cut & { init?: number[]; rolls0?: number }; up: () => void }) {
  const [q, setQ] = useState(''), [err, setErr] = useState(''), segs = c.init ?? [];
  const add = (s: string) => {
    const bad: string[] = [];
    for (const t of s.split(/[·;\s]+|,(?=\s)/).filter(Boolean)) {
      const v = num(t);
      if (v == null || v <= 0) bad.push(`"${t}" không phải số mét > 0`);
      else if (v >= c.roll) bad.push(`${ml(v)} m dài bằng / hơn một cuộn: ghi là cuộn nguyên`);
      else (c.init ??= []).push(Math.round(v * 100) / 100);
    }
    setErr(bad.join(' · ')); up();
  };
  return <>
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] max-sm:grid-cols-1 gap-2">
      <label className="min-w-0"><span className="lbl">Số cuộn nguyên</span><input className="fld" id="e-cut-rolls" inputMode="numeric" value={c.rolls0 ?? ''} placeholder="0"
        onChange={(e) => { const n = Math.max(0, Math.floor(num(e.target.value) ?? 0)); c.rolls0 = n || undefined; up(); }} /></label>
      <label className="min-w-0"><span className="lbl">Đoạn dở có sẵn (m)</span><input className="fld" id="e-cut-seg" inputMode="decimal" autoComplete="off" value={q} placeholder="Gõ số mét, Enter (VD 12,5)" aria-describedby="e-cut-segh"
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (q.trim()) { add(q); setQ(''); } } else if (e.key === 'Backspace' && !q && segs.length) { segs.pop(); up(); } }}
        onPaste={(e) => { const t = e.clipboardData.getData('text'); if (/[·;]|\s/.test(t.trim())) { e.preventDefault(); add(t); } }} /></label>
    </div>
    <div className="text-[11px] text-muted -mt-1" id="e-cut-segh">Enter thêm một đoạn · dán "12,5 · 3 · 0,8" thêm nhiều đoạn · Backspace ở ô trống xoá đoạn cuối</div>
    {segs.length > 0 && <div className="flex flex-wrap gap-1" data-testid="cut-chips" aria-label="Đoạn dở">{segs.map((v, i) =>
      <span key={i} className="tag num !pr-0.5">{ml(v)} m{v < c.keep ? ' (ngắn)' : ''}<button type="button" className="size-5 grid place-items-center cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-primary" aria-label={`Xoá đoạn ${ml(v)} m`}
        onClick={() => { segs.splice(i, 1); up(); document.getElementById('e-cut-seg')?.focus(); }}><X className="size-3" /></button></span>)}</div>}
    {err && <div className="text-[12px] text-danger font-semibold" role="alert" data-testid="cut-err">{err}</div>}
    <div className="text-[12px] rounded-md border border-line bg-surface-2 px-2 py-1 num" data-testid="cut-sum">Tồn đầu = {c.rolls0 ?? 0} cuộn × {ml(c.roll || 0)} m + đoạn dở {ml(segs.reduce((a, b) => a + b, 0))} m ({segs.length} đoạn) = <b>{ml(totOf(c))} m</b></div>
  </>;
}

/* hàng đã có: danh sách đoạn dở (máy chủ) · Chủ / Người nhà sửa / xoá / thêm, số cuộn nguyên, lý do khi chênh tồn */
function EditSegs({ E, mgr, up, toast }: { E: Product; mgr: boolean; up: () => void; toast: (t: string) => void }) {
  const c = E.cut!, rem0 = c.rem ?? [], sum0 = rem0.reduce((a, r) => a + r.len, 0), rolls0 = Math.max(0, Math.floor((E.stock - sum0) / (c.roll || 100) + 1e-9)); /* như máy chủ (cut_state) */
  const [rows, setRows] = useState(() => rem0.map((r) => ({ id: r.id, len: r.len, o: r.len as number | null, del: false })));
  const [rolls, setRolls] = useState(String(rolls0)), [why, setWhy] = useState(''), [q, setQ] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  if (!mgr) return <div className="text-[12.5px]" data-testid="cut-ro">Đoạn dở (chỉ xem): {rem0.length ? rem0.map((r) => `${r.id} ${ml(r.len)} m`).join(' · ') : 'không có'} · {rolls0} cuộn nguyên</div>;
  const cur = Math.round(E.stock * 100) / 100;
  const nr = Math.max(0, Math.floor(num(rolls) ?? 0)), tot = Math.round((nr * c.roll + rows.filter((r) => !r.del).reduce((a, r) => a + r.len, 0)) * 100) / 100, d = Math.round((tot - cur) * 100) / 100;
  const dirty = d !== 0 || nr !== rolls0 || rows.some((r) => r.del || r.o == null || r.len !== r.o);
  const addRow = () => { const v = num(q); if (v == null || v <= 0 || v >= c.roll) { setErr(v != null && v >= c.roll ? `${ml(v)} m dài bằng / hơn một cuộn: ghi là cuộn nguyên` : 'Gõ số mét > 0'); return; } setRows([...rows, { id: '', len: Math.round(v * 100) / 100, o: null, del: false }]); setQ(''); setErr(''); };
  const save = async () => {
    if (d && !why) { setErr(`Tồn đổi ${d > 0 ? '+' : ''}${ml(d)} m: chọn lý do`); document.getElementById('e-cut-why')?.focus(); return; }
    if (MOCK) { toast('Bản thử không lưu đoạn dở lên máy chủ'); return; }
    setBusy(true); setErr('');
    try {
      const r = await api.post<{ no: string; cut: Record<string, Cut>; stock: { v: number }[] }>('inventory/rem-set', { pid: E.id, rolls: nr, why, rem: rows.filter((x) => !x.del).map((x) => ({ id: x.id || undefined, len: x.len })) });
      const nc = r.cut[E.id], p = products.find((x) => x.id === E.id);
      Object.assign(c, nc); E.stock = r.stock[0]?.v ?? E.stock; if (p) { p.cut = { ...c }; p.stock = E.stock; }
      setRows((nc.rem ?? []).map((x) => ({ id: x.id, len: x.len, o: x.len, del: false }))); setRolls(String(nc.rolls ?? 0)); setWhy(''); up();
      toast(`Đã lưu đoạn dở ${E.name}${r.no ? ` · phiếu chỉnh tồn ${r.no} (${d > 0 ? '+' : ''}${ml(d)} m, ${why})` : ' · không đổi tồn'} · ghi nhật ký`);
    } catch (e) { setErr('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))); }
    setBusy(false);
  };
  return <div className="grid gap-1.5 border border-line rounded-lg p-2" data-testid="cut-edit">
    <b className="text-[12.5px]">Sửa đoạn dở <span className="font-normal text-muted">· tồn máy {ml(cur)} m = {rolls0} cuộn + đoạn dở {ml(Math.round((cur - rolls0 * c.roll) * 100) / 100)} m</span></b>
    {rows.length > 0 && <div className="grid gap-1">{rows.map((r, i) => <div key={r.id || 'n' + i} data-seg={r.id || 'new'} className={`flex items-center gap-1.5 min-w-0 text-[12.5px] ${r.del ? 'line-through text-muted' : ''}`}>
      <span className={`tag num w-[74px] justify-center ${r.o == null ? 'border-dashed' : r.len !== r.o ? 'font-bold' : ''}`}>{r.id || 'mới'}</span>
      <DecIn className="fld !h-8 !w-24 text-right" aria-label={`Dài ${r.id || 'đoạn mới'} (m)`} disabled={r.del} v={r.len} set={(x) => { if (x && x > 0) setRows(rows.map((y, j) => (j === i ? { ...y, len: x } : y))); }} /><span className="text-muted">m</span>
      <button type="button" className="btn sm" data-del={i} onClick={() => setRows(r.o == null ? rows.filter((_, j) => j !== i) : rows.map((y, j) => (j === i ? { ...y, del: !y.del } : y)))}>{r.del ? 'Giữ lại' : 'Xoá'}</button></div>)}</div>}
    <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
      <input className="fld !h-8 !w-44" id="e-cut-add" inputMode="decimal" autoComplete="off" placeholder="+ đoạn mới (m), Enter" aria-label="Thêm đoạn mới (m)" value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); addRow(); } }} />
      <label className="inline-flex items-center gap-1">Cuộn nguyên <input className="fld !h-8 !w-16 text-right" id="e-cut-rolls2" inputMode="numeric" value={rolls} onChange={(e) => setRolls(e.target.value)} /></label>
      <label className="inline-flex items-center gap-1">Lý do <select className="fld !h-8 !w-auto" id="e-cut-why" value={why} onChange={(e) => setWhy(e.target.value)}><option value="">Chọn lý do…</option>{WHY.map((w) => <option key={w}>{w}</option>)}</select></label>
    </div>
    <div className="text-[12px] num" data-testid="cut-sum2">Tồn mới <b>{ml(tot)} m</b> · {d ? <>chênh <b>{d > 0 ? '+' : ''}{ml(d)} m</b> → lưu ra phiếu chỉnh tồn</> : 'không chênh → không ra phiếu, chỉ ghi nhật ký'}</div>
    {err && <div className="text-[12px] text-danger font-semibold" role="alert" data-testid="cut-err2">{err}</div>}
    <div><button type="button" className="btn sm pri" id="e-cut-save" disabled={!dirty || busy} onClick={() => void save()}>Lưu đoạn dở</button>
      <span className="text-[11px] text-muted ml-1.5">lưu ngay, không qua nút Lưu hồ sơ</span></div>
  </div>;
}
