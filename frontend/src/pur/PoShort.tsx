/* MH-11 ("đồng ý" 2026-11-28, wireframe mh-11.html W1 · W2 · W3): chi tiết đơn mua chia 2 phần —
   Đã nhận (thu gọn: các phiếu nhập, bấm mở) · Còn thiếu / không giao: mỗi món Chờ tiếp · Chuyển Cần mua · Bỏ mua (lý do mặc định "NCC không có hàng", sửa được),
   tích nhiều món chọn cùng lúc, LƯU XỬ LÝ (Ctrl+Enter), hoàn tác trong thông báo. Hết chờ → máy chủ đặt "Hoàn tất (thiếu)". Nhân viên chỉ xem. */
import { QcSub } from './QcSub';
import { useState } from 'react';
import { ApiErr } from '../lib/api';
import { nameSp, poLeft, type Po } from '../lib/pur';
import { usePos } from '../pos/usePos';
import { Modal } from '../ui/Modal';

type A = '' | 'need' | 'bo';
const WHY = ['NCC không có hàng', 'Khách không lấy nữa', 'Đặt nhầm'];
const AN: [A, string, string][] = [['', 'Chờ tiếp', 'Chờ tiếp'], ['need', 'Chuyển Cần mua', 'Cần mua'], ['bo', 'Bỏ mua', 'Bỏ mua']];

export function PoShort({ o, mgr, onOpen }: { o: Po; mgr: boolean; onOpen: (no: string) => void }) {
  const pos = usePos(), ls = o.lines.map((l, i) => ({ l, i, q: poLeft(l) })), wait = ls.filter((x) => x.q > 0);
  const [a, setA] = useState<Record<number, A>>({}), [tk, setTk] = useState<Set<number>>(new Set()), [why, setWhy] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const recN = o.lines.filter((l) => l.rec > 0).length, done = o.lines.flatMap((l) => (l.xs ?? []).map((x) => ({ l, x })));
  const chosen = wait.filter((x) => a[x.i]), bo = chosen.filter((x) => a[x.i] === 'bo').length;
  const setMany = (v: A) => { const n = { ...a }; tk.forEach((i) => { n[i] = v; }); setA(n); };
  const save = async (w?: string) => {
    if (busy || !chosen.length) return;
    if (bo && w == null) { setWhy(WHY[0]); return; }
    setBusy(true);
    try {
      const r = await pos.purPoShort(o.no, { lines: chosen.map((x) => ({ i: x.i, a: a[x.i] as 'need' | 'bo' })), ...(bo ? { why: w } : {}) });
      const nN = chosen.length - bo;
      setA({}); setTk(new Set()); setWhy(null);
      pos.toast(`${o.no}: ${nN ? `${nN} món vào Cần mua` : ''}${nN && bo ? ' · ' : ''}${bo ? `bỏ mua ${bo} món` : ''}${r.st === 'Hoàn tất (thiếu)' ? ' · đơn Hoàn tất (thiếu)' : ''}`,
        { label: 'Hoàn tác', fn: () => void pos.purPoShort(o.no, { undo: r.k! }).then(() => pos.toast(`Đã hoàn tác xử lý ${o.no}`), (e) => pos.toast('Chưa hoàn tác được: ' + (e instanceof Error ? e.message : String(e)))) });
    } catch (e) { pos.toast('Chưa lưu được: ' + (e instanceof ApiErr || e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  };
  const seg = (i: number, sm: boolean) => <span className="inline-flex flex-wrap gap-1" role="radiogroup" aria-label={'Xử lý ' + nameSp(o.lines[i])}>
    {AN.map(([v, t, s]) => <button key={v || 'w'} type="button" role="radio" aria-checked={(a[i] ?? '') === v} data-sa={v || 'w'} disabled={!mgr}
      className={`btn sm pointer-coarse:min-h-11 ${(a[i] ?? '') === v ? 'pri' : ''}`} onClick={() => setA({ ...a, [i]: v })}>{sm ? s : t}</button>)}</span>;
  return <div className="flex flex-col gap-2 text-[12.5px]" data-testid="po-short" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey && mgr) { e.preventDefault(); void save(); } }}>
    {(o.recs?.length ?? 0) > 0 && <details data-testid="po-recd"><summary className="cursor-pointer min-h-8 flex items-center"><b>Đã nhận</b>&nbsp;· {o.recs!.length} phiếu nhập · {recN}/{o.lines.length} món</summary>
      <div className="flex flex-col gap-0.5 mt-1">{o.recs!.map((no) => <button key={no} type="button" className="text-left underline min-h-8 w-fit" onClick={() => onOpen(no)}>{no}</button>)}
        <table className="w-full border-collapse mt-1"><tbody>{o.lines.filter((l) => l.rec > 0).map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1 pr-2">{nameSp(l)}</td><td className="text-right num whitespace-nowrap">{l.rec} {l.unit}</td></tr>)}</tbody></table></div></details>}
    {wait.length > 0 && <div className="rounded-lg border border-line p-2 flex flex-col gap-1.5" data-testid="po-wait">
      <div className="flex flex-wrap items-center gap-2"><b>{o.recs?.length ? 'Còn thiếu / không giao' : 'Chưa giao'} · {wait.length} món</b>{mgr && <span className="text-[11.5px] text-muted">tích nhiều món để chọn cùng lúc</span>}</div>
      <div className="max-sm:hidden overflow-x-auto"><table className="w-full border-collapse min-w-[560px]"><thead><tr className="border-b border-line text-left text-[11.5px] text-muted">
        {mgr && <th className="w-7" />}<th className="font-medium py-1">Hàng</th><th className="font-medium text-right">Đặt</th><th className="font-medium text-right">Đã nhận</th><th className="font-medium text-right">Còn thiếu</th>{mgr && <th className="font-medium pl-2">Xử lý</th>}</tr></thead>
        <tbody>{wait.map(({ l, i, q }) => <tr key={i} className="border-b border-line align-top" data-pw={i}>
          {mgr && <td className="py-1.5"><input type="checkbox" className="w-4 h-4" aria-label={'Chọn ' + nameSp(l)} checked={tk.has(i)} onChange={() => { const n = new Set(tk); if (n.has(i)) n.delete(i); else n.add(i); setTk(n); }} /></td>}
          <td className="py-1.5 pr-2 [overflow-wrap:anywhere]">{nameSp(l)}<QcSub l={l} /></td><td className="text-right num whitespace-nowrap">{l.qty} {l.unit}</td><td className="text-right num">{l.rec}</td><td className="text-right num font-bold">{q}</td>
          {mgr && <td className="pl-2">{seg(i, false)}</td>}</tr>)}</tbody></table></div>
      <div className="sm:hidden flex flex-col gap-1.5">{wait.map(({ l, i, q }) => <div key={i} className="rounded-lg border border-line p-2 flex flex-col gap-1" data-pwc={i}>
        <div className="flex justify-between gap-2"><label className="flex items-start gap-1.5 min-w-0 [overflow-wrap:anywhere]">{mgr && <input type="checkbox" className="w-4 h-4 mt-0.5 shrink-0" checked={tk.has(i)} onChange={() => { const n = new Set(tk); if (n.has(i)) n.delete(i); else n.add(i); setTk(n); }} />}{nameSp(l)}</label><b className="whitespace-nowrap">thiếu {q} {l.unit}</b></div>
        <span className="text-[11.5px] text-muted">đặt {l.qty} · đã nhận {l.rec}</span>{mgr && seg(i, true)}</div>)}</div>
      {mgr && <div className="flex flex-wrap gap-1.5 justify-end">
        {tk.size > 0 && <><button type="button" className="btn sm" data-testid="po-sel-need" onClick={() => setMany('need')}>Đã chọn {tk.size}: Chuyển Cần mua</button><button type="button" className="btn sm" data-testid="po-sel-bo" onClick={() => setMany('bo')}>Đã chọn {tk.size}: Bỏ mua</button></>}
        <button type="button" className="btn pri" data-testid="po-short-ok" disabled={!chosen.length || busy} aria-busy={busy} onClick={() => void save()}>{busy ? 'ĐANG LƯU…' : `LƯU XỬ LÝ${chosen.length ? ` (${chosen.length})` : ''}`} <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button></div>}
      {mgr && chosen.length > 0 && <span className="text-[11.5px] text-muted">Hết món "Chờ tiếp" thì đơn thành Hoàn tất (thiếu); trả trước dư: NCC giữ, trừ lần nhập sau.</span>}
    </div>}
    {done.length > 0 && <details data-testid="po-xs"><summary className="cursor-pointer min-h-8 flex items-center">Đã xử lý phần thiếu · {done.length}</summary>
      {done.map(({ l, x }, j) => <div key={j} className="text-[11.5px] text-muted py-0.5">{x.at.slice(8, 10)}/{x.at.slice(5, 7)} · {x.by}: {x.a === 'need' ? 'chuyển Cần mua' : 'bỏ mua'} {x.q} {l.unit} {nameSp(l)}{x.why ? ` (${x.why})` : ''}</div>)}</details>}
    {why != null && <Modal ce fit sheet size="sm" title={`Bỏ mua ${bo} món · ${o.no}`} onClose={() => setWhy(null)}
      footer={<><button className="btn" onClick={() => setWhy(null)}>Huỷ</button><button className="btn pri" data-testid="po-bo-ok" disabled={!why.trim()} onClick={() => void save(why.trim())}>BỎ MUA {bo} MÓN</button></>}>
      <div className="flex flex-col gap-2 text-[12.5px]">
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Lý do có sẵn" onKeyDown={(e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); const j = WHY.indexOf(why); setWhy(WHY[(j + (e.key === 'ArrowRight' ? 1 : WHY.length - 1)) % WHY.length] ?? WHY[0]); }}>
          {WHY.map((w) => <button key={w} type="button" role="radio" aria-checked={why === w} className={`btn sm ${why === w ? 'pri' : ''}`} onClick={() => setWhy(w)}>{w}</button>)}</div>
        <input id="po-why" className="fld" autoFocus aria-label="Lý do bỏ mua" value={why} maxLength={120} onChange={(e) => setWhy(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && why.trim()) { e.preventDefault(); void save(why.trim()); } }} />
        <span className="text-[11.5px] text-muted">Lý do điền sẵn, gõ đè được · ←→ đổi lý do có sẵn · Enter đồng ý · Esc thôi</span></div>
    </Modal>}
  </div>;
}
