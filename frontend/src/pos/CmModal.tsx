/* CM-1 ("đồng ý" 2026-11-22, cm-1.html) → CM-2 ("đồng ý" 2026-11-22, cm-2.html): thêm NHIỀU món vào Cần mua một lượt tại POS.
   Danh sách chờ: tìm / quét → Enter thêm dòng (quét lại món đã có → nhảy tới dòng, chọn ô SL) · lý do + ghi chú chung, sửa riêng từng dòng ·
   SL dự tính gợi ý (lib/pur cmSug) theo đơn vị mua · tồn đếm tuỳ ý · Lấy hàng trong giỏ · gửi cả lượt (Ctrl+Enter, ≤ 100 món, máy chủ một giao dịch:
   giữ số lớn hơn / Cộng thêm) · Hoàn tác cả lượt / từng món · bản nháp trên máy này (đóng hộp vẫn còn, gửi xong xoá). */
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { byId } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { isOff } from '../lib/off';
import { offJob } from '../lib/offq';
import { useSession } from '../auth/Auth';
import { GO } from '../lib/go';
import { fmtQ, stockOf, unitOf, unitsOf, buOf } from '../lib/pricing';
import { cmSug, incoming } from '../lib/pur';
import type { Need } from '../lib/pur';
import { fullName } from '../lib/variant';
import { Combo } from '../ui/Combo';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { cbOpts } from '../items/ComboBox';
import { barsOf, noOf, scanFix } from '../lib/bars';
import { usePos } from './usePos';

const WHY: [string, string][] = [['sap', 'Sắp hết'], ['hoi', 'Khách hỏi'], ['du', 'Dự trữ / mùa'], ['ct', 'Cho công trình'], ['khac', 'Khác']];
const wt = (k: string) => WHY.find((x) => x[0] === k)?.[1] ?? k;
const MAX = 100, DRAFT = 'spos.cm2.draft';
type Hint = { sold30: number | null; have: { qty: number; by: string; src: string; note?: string } | null };
/* qty theo đơn vị đang chọn (unit); typed = người dùng đã gõ (không điền gợi ý nữa); why null = theo lý do chung */
type Row = { k: string; pid: string; vid: string | null; unit: string; qty: number | null; typed: boolean; cnt: number | null; why: string | null; note: string; add: boolean };
type DoneIt = { pid: string; vid: string | null; txt: string; prev: Need | null };
type Batch = { k: number; items: DoneIt[] };
type Draft = { rows: Row[]; why0: string; note0: string };

const kOf = (pid: string, vid: string | null) => pid + '|' + (vid ?? '');
const ok = (pid: string) => { try { const p = byId(pid); return !!p && pid !== GO && !p.svc; } catch { return false; } };
const load = (): Draft | null => { try { const d = JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as Draft | null; return d && Array.isArray(d.rows) ? { ...d, rows: d.rows.filter((r) => ok(r.pid)) } : null; } catch { return null; } };
const save = (d: Draft | null) => { try { if (d && d.rows.length) localStorage.setItem(DRAFT, JSON.stringify(d)); else localStorage.removeItem(DRAFT); } catch { /* máy chặn lưu: bỏ qua */ } };
/* CM-3 C: chữ trong ô tìm khớp ĐÚNG mã hàng / Mã số / mã vạch của món vừa chọn = quét → ở lại ô tìm (quét tiếp, không ghi nhầm số vào ô SL) */
const isScan = (pid: string, vid: string | null, t: string) => {
  const p = byId(pid), T = scanFix([p], t.trim()).toUpperCase();
  return !!T && [p.code, p.no, vid ? noOf(p, vid) : '', ...barsOf(p, vid).map((b) => b.c), ...barsOf(p, '').map((b) => b.c)].some((c) => !!c && c.toUpperCase() === T);
};
const newRow = (pid: string, vid: string | null): Row => ({ k: kOf(pid, vid), pid, vid, unit: buOf(byId(pid), vid), qty: null, typed: false, cnt: null, why: null, note: '', add: false });

export function CmModal({ pid0, vid0, onClose }: { pid0?: string; vid0?: string | null; onClose: () => void }) {
  const pos = usePos(), me = useSession().me;
  const [d0] = useState(load);
  const [rows, setRows] = useState<Row[]>(() => {
    const r = d0?.rows ?? [];
    return pid0 && ok(pid0) && !r.some((x) => x.k === kOf(pid0, vid0 ?? null)) ? [...r, newRow(pid0, vid0 ?? null)] : r;
  });
  const [why0, setWhy0] = useState(d0?.why0 ?? 'sap'), [note0, setNote0] = useState(d0?.note0 ?? '');
  const [hints, setHints] = useState<Record<string, Hint>>({}), asked = useRef(new Set<string>()), [tick, setTick] = useState(0);
  const fresh = () => { asked.current.clear(); setHints({}); setTick((t) => t + 1); };
  const [hl, setHl] = useState(''), [open, setOpen] = useState(''), [miss, setMiss] = useState(false), [busy, setBusy] = useState(false), [done, setDone] = useState<Batch[]>([]);

  useEffect(() => save({ rows, why0, note0 }), [rows, why0, note0]);
  /* tham khảo (bán 30 ngày + dòng Cần mua đang có) cho các dòng chưa có — một lệnh cho nhiều món */
  useEffect(() => {
    const ks = rows.map((r) => r.k).filter((k) => !asked.current.has(k));
    if (!ks.length) return;
    ks.forEach((k) => asked.current.add(k));
    const local = () => Object.fromEntries(ks.map((k) => { const [pid, vid] = k.split('|'), m = pos.pur.need.find((x) => x.pid === pid && (x.vid ?? '') === vid); return [k, { sold30: null, have: m ? { qty: m.qty, by: m.by, src: m.src, note: m.note } : null }]; }));
    if (MOCK) { setHints((h) => ({ ...h, ...local() })); return; }
    api.get<{ items: Record<string, Hint> }>('purchase/need/hint?ids=' + encodeURIComponent(ks.join(','))).then((r) => setHints((h) => ({ ...h, ...local(), ...r.items })), () => setHints((h) => ({ ...h, ...local() })));
  }, [rows, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (pid0) focusQty(kOf(pid0, vid0 ?? null)); else focusQ(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const info = (r: Row) => {
    const p = byId(r.pid), u = unitOf(p, r.unit, r.vid), f = u.f || 1, h = hints[r.k];
    const stock = stockOf(p, r.vid), inc = incoming(pos.pur, r.pid, r.vid)?.q ?? 0, min = (r.vid ? p.variants?.min?.[r.vid] : undefined) ?? p.min ?? 0;
    const sug = h ? cmSug({ sold30: h.sold30, stock, inc, min, f }) : null;
    const qty = r.typed ? r.qty : sug != null && sug > 0 ? sug / f : null;
    return { p, u, f, h, stock, sug, qty, base: p.units[0].n };
  };
  const set = (k: string, x: Partial<Row>) => setRows((rs) => rs.map((r) => (r.k === k ? { ...r, ...x } : r)));
  const focusQ = () => setTimeout(() => document.getElementById('cm-q')?.focus(), 30);
  const focusQty = (k: string) => setTimeout(() => { const el = document.querySelector<HTMLInputElement>(`[data-row="${CSS.escape(k)}"] [data-testid="cm-n"]`); el?.scrollIntoView({ block: 'nearest' }); el?.focus(); el?.select(); }, 30);
  const pick = (pid: string, vid: string | null, scan = false) => {
    const k = kOf(pid, vid);
    if (rows.some((r) => r.k === k)) { setHl(k); focusQty(k); return; } /* quét lại món đã có → nhảy tới dòng */
    if (rows.length >= MAX) { pos.toast(`Tối đa ${MAX} món mỗi lượt — gửi bớt rồi thêm tiếp`); return; }
    setRows((rs) => [...rs, newRow(pid, vid)]); setHl(k);
    if (scan) focusQ(); else focusQty(k); /* CM-3 C: gõ tìm → ô SL dòng mới; quét → ở lại ô tìm */
  };
  const cartAdd = pos.bill.lines.filter((l, i, a) => ok(l.pid) && a.findIndex((y) => y.pid === l.pid && y.vid === l.vid) === i && !rows.some((r) => r.k === kOf(l.pid, l.vid)));
  const fromCart = () => {
    const n = Math.min(cartAdd.length, MAX - rows.length);
    setRows((rs) => [...rs, ...cartAdd.slice(0, n).map((l) => newRow(l.pid, l.vid))]);
    pos.toast(n < cartAdd.length ? `Đã lấy ${n} món (tối đa ${MAX} món mỗi lượt)` : `Đã lấy ${n} món trong giỏ`);
    focusQ();
  };

  const send = async () => {
    if (!rows.length || busy) return;
    const xs = rows.map((r) => ({ r, i: info(r) })), bad = xs.filter((x) => !(x.i.qty != null && x.i.qty > 0));
    if (bad.length) { setMiss(true); pos.toast(`${bad.length} món chưa có SL dự tính`); focusQty(bad[0].r.k); return; }
    setBusy(true);
    try {
      const items = xs.map(({ r, i }) => ({ pid: r.pid, vid: r.vid, qty: Math.round(i.qty! * i.f * 10000) / 10000, why: r.why ?? why0, note: [note0.trim(), r.note.trim()].filter(Boolean).join(' · '), add: r.add, cnt: r.cnt }));
      const off = isOff() && me; /* OFF-1 Đợt 4: mất kết nối → lưu lượt này trên máy, có mạng gửi lên (máy chủ gộp vào bảng, không ghi đè) */
      const res = off ? (await offJob('mua', me, () => ({ body: { items }, cust: `${items.length} món` })), []) : (await pos.purNeedAdd({ items })).res ?? [];
      let keep = 0, wait = 0;
      const its: DoneIt[] = xs.map(({ r, i }, j) => {
        const it = items[j], x = res[j], nq = x?.row.qty ?? it.qty, prev = x?.prev ?? null, kept = !!prev && !r.add && prev.qty >= it.qty;
        keep += +kept; wait += +(r.cnt != null);
        const txt = `${fullName({ pid: r.pid, vid: r.vid })} · ${fmtQ(nq)} ${i.base}${i.f !== 1 ? ` (${fmtQ(nq / i.f)} ${i.u.n})` : ''} · ${wt(it.why)}${r.cnt != null ? ` · tồn đếm ${fmtQ(r.cnt)}` : ''}${kept ? ' · giữ số lớn hơn' : ''}`;
        return { pid: r.pid, vid: r.vid, txt, prev };
      });
      setDone((d) => [{ k: Date.now(), items: its }, ...d]);
      pos.toast(`Đã thêm ${its.length} món vào Cần mua${keep || wait ? ` (${[keep && `${keep} món giữ số lớn hơn đã có`, wait && `${wait} món có tồn đếm`].filter(Boolean).join(' · ')})` : ''}`);
      setRows([]); setMiss(false); setOpen(''); setHl(''); setNote0(''); fresh(); /* số "đã có" đổi → hỏi lại */
      focusQ();
    } catch (e) { pos.toast('Chưa thêm được (không món nào ghi): ' + (e instanceof Error ? e.message : String(e))); }
    setBusy(false);
  };
  const undo = async (b: Batch, it?: DoneIt) => {
    const xs = it ? [it] : b.items;
    if (isOff()) { pos.toast('Đang mất kết nối: hoàn tác cần máy chủ. Có mạng rồi bỏ dòng ở Cần mua.'); return; }
    try {
      await pos.purNeedAdd({ undo: xs.map((x) => ({ pid: x.pid, vid: x.vid, prev: x.prev })) });
      setDone((d) => d.map((y) => (y.k === b.k ? { ...y, items: y.items.filter((z) => !xs.includes(z)) } : y)).filter((y) => y.items.length));
      fresh();
      pos.toast(it ? 'Đã hoàn tác' : `Đã hoàn tác ${xs.length} món`);
    } catch (e) { pos.toast('Chưa hoàn tác được: ' + (e instanceof Error ? e.message : String(e))); }
  };

  return (
    <Modal ce size="xl" title={<>Thêm vào Cần mua{rows.length > 0 && <span className="ml-2 text-[12px] font-normal text-muted" data-testid="cm-cnt">nháp · {rows.length} món</span>}</>} onClose={onClose}
      footer={<>
        {rows.length > 0 && <button type="button" className="btn" data-testid="cm-clear" onClick={() => { setRows([]); setMiss(false); focusQ(); }}>Xoá hết</button>}
        <button type="button" className="btn pri max-sm:flex-1" data-testid="cm-add" disabled={!rows.length || busy} onClick={() => void send()}>
          Thêm {rows.length || ''} món vào Cần mua <kbd className="text-[10px] opacity-70 max-sm:hidden">Ctrl+Enter</kbd></button>
      </>}>
      <form id="cm-f" className="flex flex-col gap-2.5 min-w-0" onSubmit={(e) => { e.preventDefault(); focusQ(); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }}>
        <div className="flex flex-wrap gap-2 min-w-0">
          <div className="flex-1 min-w-[180px]">
            <Combo id="cm-q" label="Hàng cần mua" items={cbOpts} value="" ph="Gõ tên, mã, quét mã vạch… Enter = thêm dòng" text={() => ''}
              onPick={(v) => { const [a, b] = v.split('|'), t = (document.getElementById('cm-q') as HTMLInputElement | null)?.value ?? ''; if (a) pick(a, b || null, isScan(a, b || null, t)); }} inputProps={{ autoFocus: !pid0 }} /></div>
          <button type="button" className="btn max-sm:flex-1" data-testid="cm-cart" disabled={!cartAdd.length} onClick={fromCart}>Lấy hàng trong giỏ{cartAdd.length ? ` (${cartAdd.length})` : ''}</button>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 min-w-0">
          <div className="flex flex-col gap-1 min-w-0" role="radiogroup" aria-label="Lý do chung"><span className="text-[12.5px] font-semibold">Lý do chung</span>
            <div className="flex flex-wrap gap-1.5">{WHY.map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={why0 === k} data-why={k} className={`btn sm ${why0 === k ? 'pri' : ''}`} onClick={() => setWhy0(k)}>{t}</button>)}</div></div>
          <div className="flex flex-col gap-1 min-w-0"><label htmlFor="cm-nt" className="text-[12.5px] font-semibold">Ghi chú chung</label>
            <input id="cm-nt" className="fld" value={note0} maxLength={200} onChange={(e) => setNote0(e.target.value)} placeholder="VD đặt đợt thứ 2" /></div>
        </div>
        {rows.length > 0 && <div className="rounded-lg border border-line min-w-0" data-testid="cm-list">
          <div className="max-sm:hidden grid grid-cols-[minmax(0,1fr)_190px_96px_140px_150px] gap-2 px-2 py-1.5 bg-surface-2 text-[12px] font-semibold rounded-t-lg">
            <span>Hàng</span><span>SL dự tính</span><span>Tồn đếm</span><span>Lý do</span><span /></div>
          {rows.map((r) => {
            const i = info(r), own = r.why != null && r.why !== why0, lack = miss && !(i.qty != null && i.qty > 0);
            return <div key={r.k} data-row={r.k} data-testid="cm-row" className={`border-t border-line first:border-t-0 px-2 py-1.5 min-w-0 ${hl === r.k ? 'bg-surface-2 outline outline-2 -outline-offset-2 outline-[var(--focus)]' : ''}`}>
              <div className="flex flex-wrap gap-2 items-center min-w-0 sm:grid sm:grid-cols-[minmax(0,1fr)_190px_96px_140px_150px]">
                <div className="basis-full sm:basis-auto min-w-0">
                  <button type="button" className="text-left font-semibold text-[13px] [overflow-wrap:anywhere] hover:underline rounded" aria-expanded={open === r.k} title="Ghi chú riêng" onClick={() => setOpen(open === r.k ? '' : r.k)}>{fullName({ pid: r.pid, vid: r.vid })}</button>
                  <div className="text-[11.5px] text-muted [overflow-wrap:anywhere]" data-testid="cm-ref">tồn <span className="num">{fmtQ(i.stock)}</span> · bán 30 ngày <span className="num">{i.h ? (i.h.sold30 != null ? fmtQ(i.h.sold30) : '—') : '…'}</span>
                    {i.h?.have && <> · đã có <b className="num" data-testid="cm-have">{fmtQ(i.h.have.qty)} {i.base}</b> ({i.h.have.by})</>}
                    {i.h && (i.sug == null ? ' · chưa đủ dữ liệu gợi ý' : i.sug > 0 ? ` · gợi ý ${fmtQ(i.sug / i.f)} ${i.u.n}` : ' · đủ hàng')}</div>
                </div>
                <div className="flex gap-1.5 min-w-0 flex-[1_1_170px] sm:flex-none">
                  <NumInput className={`fld !w-16 flex-none text-right num ${lack ? 'ring-2 ring-[var(--danger)]' : ''}`} data-testid="cm-n" aria-label={`SL dự tính ${fullName({ pid: r.pid, vid: r.vid })}`} placeholder="gõ SL" value={i.qty}
                    onCommit={(v) => set(r.k, { qty: v, typed: true })} live={(v) => set(r.k, { qty: v, typed: true })}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) focusQ(); }} />
                  <select className="fld min-w-0 flex-1" aria-label="Đơn vị mua" value={i.u.n} onChange={(e) => set(r.k, { unit: e.target.value })}>{unitsOf(i.p, r.vid).map((x) => <option key={x.n} value={x.n}>{x.n}{x.f !== 1 ? ` (${fmtQ(x.f)})` : ''}</option>)}</select>
                </div>
                <NumInput className="fld !w-[72px] sm:!w-full flex-none text-right num" data-testid="cm-c" aria-label={`Tồn đếm ${fullName({ pid: r.pid, vid: r.vid })} (tuỳ ý)`} placeholder="đếm" value={r.cnt} onCommit={(v) => set(r.k, { cnt: v })} live={(v) => set(r.k, { cnt: v })} />
                <select className="fld min-w-0 flex-[1_1_110px] sm:flex-none" aria-label="Lý do" data-testid="cm-why" value={r.why ?? why0} onChange={(e) => set(r.k, { why: e.target.value === why0 ? null : e.target.value })}>{WHY.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
                <div className="flex items-center justify-end gap-2 flex-none min-w-0">
                  {own && <span className="tag" data-testid="cm-own">riêng</span>}
                  {i.h?.have && <label className="flex items-center gap-1 text-[12px] whitespace-nowrap" title="Cộng dồn vào số đã có (bỏ tích = giữ số lớn hơn)"><input type="checkbox" data-testid="cm-plus" checked={r.add} onChange={(e) => set(r.k, { add: e.target.checked })} />Cộng thêm</label>}
                  <button type="button" className="btn ghost ib sm" data-testid="cm-del" aria-label={`Xoá dòng ${fullName({ pid: r.pid, vid: r.vid })}`} onClick={() => { setRows((rs) => rs.filter((x) => x.k !== r.k)); asked.current.delete(r.k); focusQ(); }}><X size={16} /></button>
                </div>
              </div>
              {(open === r.k || r.note) && <input className="fld mt-1.5 w-full" data-testid="cm-rnote" aria-label={`Ghi chú riêng ${fullName({ pid: r.pid, vid: r.vid })}`} value={r.note} maxLength={200} placeholder="Ghi chú riêng dòng này" onChange={(e) => set(r.k, { note: e.target.value })} />}
            </div>;
          })}
        </div>}
        {!rows.length && !done.length && <p className="text-[12.5px] text-muted">Tìm hoặc quét hàng để thêm vào danh sách; gửi cả lượt bằng Ctrl+Enter. Danh sách tự giữ trên máy này khi đóng hộp.</p>}
        {done.map((b, bi) => <div key={b.k} className="border-t border-line pt-2 text-[12.5px] min-w-0" data-testid="cm-done">
          <div className="flex items-center justify-between gap-2 min-w-0"><b>{bi === 0 ? 'Vừa thêm' : 'Lượt trước'} ({b.items.length})</b>
            <button type="button" className="btn sm flex-none" data-testid="cm-undoall" onClick={() => void undo(b)}>Hoàn tác cả lượt</button></div>
          {b.items.map((x) => <div key={x.pid + '|' + x.vid} className="flex items-center justify-between gap-2 py-1 border-b border-dashed border-line min-w-0">
            <span className="min-w-0 [overflow-wrap:anywhere]">{x.txt}</span>
            <button type="button" className="btn sm flex-none" data-testid="cm-undo" onClick={() => void undo(b, x)}>Hoàn tác</button></div>)}
        </div>)}
      </form>
    </Modal>
  );
}
