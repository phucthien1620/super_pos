/* Kho K1 · Xuất huỷ / dùng nội bộ (XH…, lưu vốn lúc xuất, huỷ phiếu = phiếu ngược PIN Chủ) + Thẻ kho (tồn đầu · nhập · xuất · tồn sau · tồn cuối). Xem KhoPage.tsx. */
import { ItemLink } from '../ui/Go';
import { useQuery } from '@tanstack/react-query';
import { Printer, X } from 'lucide-react';
import { useState } from 'react';
import { byId, catVer, products } from '../data/mock';
import { api } from '../lib/api';
import { vkeys } from '../lib/items';
import { costOf, fmt, pkey, skuOf, stockOf, unitsOf } from '../lib/pricing';
import { barsOf } from '../lib/bars';
import { offIso } from '../lib/pur';
import { fullName } from '../lib/variant';
import { PinModal } from '../pos/Modals';
import { usePos } from '../pos/usePos';
import { Combo } from '../ui/Combo';
import { K, Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { PrintModal, type PrintDoc } from '../ui/Print';
import { msg, q4 } from './KhoPage';

interface XLine { pid: string; vid: string | null; q: number; cost?: number }
interface XRow { no: string; kind: 'xh' | 'nb'; at: string; by: string; why: string; lines: XLine[]; val?: number; rev: string; undo: string }
const XK = { xh: 'Huỷ / hao hụt', nb: 'Dùng nội bộ' } as const;
const XWHY = ['Hỏng', 'Hết hạn', 'Mất', 'Dùng nội bộ', 'Khác…'];
const has = (id: string) => { try { return !!byId(id); } catch { return false; } }; /* 2026-12-02: tra nhanh (trước products.some cho mỗi dòng: 20.000 mã ≈ 3 giây / phím ở Thẻ kho) */
const nm = (l: { pid: string; vid: string | null }) => (has(l.pid) ? fullName({ pid: l.pid, vid: l.vid || null }) : l.pid);
/* mọi hàng / loại cho ô tìm (giống ⚠ Báo kho) */
/* nhớ đệm theo phiên bản danh mục, tối đa 10 giây (dòng phụ có tồn) — ô tìm gọi mỗi phím */
let IL: { v: number; at: number; l: { v: string; t: string; s: string; k: string }[] } | null = null;
export const itemList = () => { if (IL && IL.v === catVer() && Date.now() - IL.at < 10_000) return IL.l; IL = { v: catVer(), at: Date.now(), l: itemList0() }; return IL.l; };
const itemList0 = () => products.filter((p) => p.st !== 'luu').flatMap((p) => (p.variants ? vkeys(p).map((v) => ({ pid: p.id, vid: v as string | null })) : [{ pid: p.id, vid: null }]))
  /* dòng phụ: mã SP của đúng loại + tồn (trước in mọi mã vạch của cả hàng, kể cả mã nội bộ 828… → rất dài); mã vạch của loại chỉ để tìm / quét */
  .map((x) => { const p = byId(x.pid); return { v: pkey(x.pid, x.vid), t: nm(x), s: `${skuOf(p, x.vid)} · tồn ${q4(stockOf(p, x.vid))}`, k: [x.vid ? '' : p.barcode ?? '', ...barsOf(p, x.vid).map((b) => b.c)].join(' ') }; });

export function XhTab() {
  const pos = usePos(), [nw, setNw] = useState(false), [undo, setUndo] = useState('');
  const q = useQuery({ queryKey: ['xh'], queryFn: () => api.get<XRow[]>('stock/xh') });
  const doUndo = async (no: string, appr?: string) => {
    try { const r = await api.post<{ no: string; list: XRow[] }>(`stock/xh/${no}/undo`, { appr }); q.refetch(); pos.toast(`Đã huỷ ${no} bằng phiếu ngược ${r.no} (tồn cộng lại)`); } catch (e) { pos.toast(msg(e)); }
  };
  const rs = q.data ?? [];
  return <section className="flex flex-col gap-2">
    <div className="flex flex-wrap items-center gap-2"><button className="btn pri" id="xh-new" data-k="x" onClick={() => setNw(true)}>+ Phiếu xuất<K>Alt+X</K></button>
      <span className="text-[12px] text-muted">Ghi vào sổ kho (trừ tồn), lưu tiền vốn lúc xuất để báo cáo lãi tính chi phí. Sổ chỉ ghi thêm: huỷ phiếu = phiếu ngược.</span></div>
    <table className="stkh w-full text-[12.5px] border-collapse max-sm:block" data-testid="xh-list">
      <thead className="max-sm:hidden"><tr className="border-b border-line text-left text-[11.5px] text-muted">{['Số', 'Lúc', 'Loại', 'Lý do', 'Món', 'Tiền vốn', 'Người', ''].map((h) => <th key={h} className="py-1.5 px-2 font-medium">{h}</th>)}</tr></thead>
      <tbody className="max-sm:block">{rs.map((x) => <tr key={x.no} data-no={x.no} className="border-b border-line max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-2 max-sm:p-2">
        <td className="py-1.5 px-2 max-sm:p-0 font-bold">{x.no}</td><td className="py-1.5 px-2 max-sm:p-0">{x.at}</td><td className="py-1.5 px-2 max-sm:p-0">{XK[x.kind]}</td>
        <td className="py-1.5 px-2 max-sm:p-0">{x.why}</td>
        <td className="py-1.5 px-2 max-sm:p-0 max-sm:col-span-2">{x.lines.map((l) => <span key={pkey(l.pid, l.vid)} className="block"><ItemLink pid={has(l.pid) ? l.pid : null} label="Kho" back="#/kho">{nm(l)}</ItemLink> {x.rev ? '+' : '−'}{q4(Math.abs(l.q))} {products.some((p) => p.id === l.pid) ? byId(l.pid).units[0].n : ''}</span>)}</td>
        <td className="py-1.5 px-2 max-sm:p-0 text-right num max-sm:text-left">{x.val != null ? fmt(x.rev ? -x.val : x.val) : ''}</td><td className="py-1.5 px-2 max-sm:p-0">{x.by}</td>
        <td className="py-1.5 px-2 max-sm:p-0">{x.rev ? <span className="text-[11.5px] text-muted">huỷ {x.rev}</span> : x.undo ? <span className="text-[11.5px] text-muted">đã huỷ bằng {x.undo}</span>
          : <button className="btn sm" onClick={() => setUndo(x.no)}>Huỷ phiếu</button>}</td></tr>)}</tbody></table>
    {!rs.length && <p className="text-muted text-center py-6">{q.isLoading ? 'Đang tải…' : q.isError ? 'Chưa tải được: ' + msg(q.error) : 'Chưa có phiếu xuất nào'}</p>}
    {nw && <XhModal onClose={() => setNw(false)} onDone={(t) => { setNw(false); void q.refetch(); pos.toast(t); }} />}
    {undo && <PinModal chu msg={`Huỷ phiếu xuất ${undo} (lập phiếu ngược)`} onClose={() => setUndo('')} onOk={(t) => { const n = undo; setUndo(''); void doUndo(n, t); }} />}
  </section>;
}

interface NL { pid: string; vid: string | null; qty: number | null; unit: string }
function XhModal({ onClose, onDone }: { onClose: () => void; onDone: (t: string) => void }) {
  const pos = usePos(), [kind, setKind] = useState<'xh' | 'nb'>('xh'), [ls, setLs] = useState<NL[]>([]), [why, setWhy] = useState('Hỏng'), [why2, setWhy2] = useState(''), [note, setNote] = useState('');
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const add = (k: string) => {
    const [pid, v] = k.split('|'), vid = v || null, j = ls.findIndex((l) => l.pid === pid && l.vid === vid);
    if (j >= 0) setLs(ls.map((l, i) => (i === j ? { ...l, qty: (l.qty ?? 0) + 1 } : l))); else setLs([...ls, { pid, vid, qty: 1, unit: byId(pid).units[0].n }]);
    setTimeout(() => { const i = document.getElementById('xq-' + k) as HTMLInputElement | null; i?.focus(); i?.select(); }, 30);
  };
  const f = (l: NL) => unitsOf(byId(l.pid), l.vid).find((u) => u.n === l.unit)?.f ?? 1;
  const tot = ls.reduce((a, l) => a + (l.qty ?? 0) * f(l) * costOf(byId(l.pid), l.vid), 0);
  const go = async () => {
    const w = why === 'Khác…' ? why2.trim() : why, good = ls.filter((l) => (l.qty ?? 0) > 0);
    if (!good.length) { setErr('Thêm hàng cần xuất'); return; }
    if (!w) { setErr('Ghi lý do'); document.getElementById('xh-why2')?.focus(); return; }
    setBusy(true); setErr('');
    try { const r = await api.post<{ no: string }>('stock/xh', { kind, why: w, note: note.trim(), lines: good.map((l) => ({ pid: l.pid, vid: l.vid ?? '', unit: l.unit, qty: l.qty })) });
      onDone(`Đã lưu ${r.no} · ${good.length} món`); } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  return <Modal ce size="md" title="+ Phiếu xuất" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="xh-ok" disabled={busy} onClick={() => void go()}>LƯU PHIẾU XUẤT<K>Ctrl+Enter</K></button></>}>
    <div className="flex flex-col gap-2" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void go(); } }}>
      <div className="flex gap-1.5" role="radiogroup" aria-label="Loại phiếu" id="xh-kind">{(['xh', 'nb'] as const).map((k) => <button key={k} role="radio" aria-checked={kind === k} data-v={k} className={`btn sm ${kind === k ? 'pri' : ''}`}
        onClick={() => { setKind(k); setWhy(k === 'nb' ? 'Dùng nội bộ' : 'Hỏng'); }}>{XK[k]}</button>)}</div>
      <Combo text={() => ''} id="xh-q" label="Thêm hàng" type="item" ph="Tìm / quét hàng · Enter thêm" items={itemList} value="" onPick={add} />
      <table className="w-full text-[12.5px]" data-testid="xh-lines"><tbody>{ls.map((l, i) => { const p = byId(l.pid), k = pkey(l.pid, l.vid), qb = (l.qty ?? 0) * f(l), us = unitsOf(p, l.vid);
        return <tr key={k} data-id={k} className="border-b border-line"><td className="py-1"><b>{nm(l)}</b>{qb > stockOf(p, l.vid) && <span className="tag ml-1">vượt tồn {q4(stockOf(p, l.vid))}</span>}</td>
          <td className="py-1"><NumInput id={'xq-' + k} className="fld !w-20 text-right" value={l.qty} live={(v) => setLs(ls.map((x, j) => (j === i ? { ...x, qty: v } : x)))} onCommit={(v) => setLs(ls.map((x, j) => (j === i ? { ...x, qty: v } : x)))}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) document.getElementById('xh-q')?.focus(); }} /></td>
          <td className="py-1"><select className="fld !h-9 !w-auto" aria-label={'Đơn vị ' + nm(l)} value={l.unit} onChange={(e) => setLs(ls.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))}>
            {us.map((u) => <option key={u.n} value={u.n}>{u.n}{u.f !== 1 ? ` (${q4(u.f)} ${us[0].n})` : ''}</option>)}</select></td>
          <td className="py-1 text-right num">{pos.costTxt(p, l.vid, qb)}</td>
          <td className="py-1"><button className="btn ghost ib sm" aria-label={'Bỏ ' + nm(l)} onClick={() => setLs(ls.filter((_, j) => j !== i))}><X /></button></td></tr>; })}
        {!ls.length && <tr><td className="text-muted py-2">Chưa có hàng</td></tr>}</tbody></table>
      <div className="flex flex-wrap gap-2"><label className="flex-[1_1_200px]"><span className="lbl">Lý do (bắt buộc)</span>
        <select id="xh-why" className="fld" value={why} onChange={(e) => setWhy(e.target.value)}>{XWHY.map((w) => <option key={w}>{w}</option>)}</select></label>
        {why === 'Khác…' && <label className="flex-[1_1_200px]"><span className="lbl">Lý do khác</span><input id="xh-why2" className="fld" maxLength={120} value={why2} onChange={(e) => setWhy2(e.target.value)} /></label>}
        <label className="flex-[1_1_200px]"><span className="lbl">Ghi chú</span><input id="xh-note" className="fld" maxLength={70} value={note} onChange={(e) => setNote(e.target.value)} /></label></div>
      <p className="text-[11.5px] text-muted m-0">Tổng tiền vốn <b data-testid="xh-tot">{pos.canCost ? fmt(tot) : ''}</b> · tính vào chi phí ở báo cáo lãi (làm cùng màn Báo cáo). Ảnh: làm cùng bước lưu file (như ảnh HĐ phiếu nhập).</p>
      {err && <div className="alert bad" role="alert"><span>{err}</span></div>}
    </div></Modal>;
}

interface CRow { at: string; no: string; k: string; why: string; by: string; q: number; bal: number; cost?: number }
interface CRes { open: number; rows: CRow[]; tin: number; tout: number; close: number; from: string; to: string }
export function CardTab({ pid0, vid0 }: { pid0: string; vid0: string }) {
  const pos = usePos(), [it, setIt] = useState(pid0 && products.some((p) => p.id === pid0) ? pkey(pid0, vid0 || null) : ''), [r, setR] = useState<'month' | '7' | 'all'>('month'), [prt, setPrt] = useState<PrintDoc | null>(null);
  const [pid, vid] = it ? it.split('|') : ['', ''], from = r === 'month' ? offIso(1 - new Date().getDate()) : r === '7' ? offIso(-6) : '2000-01-01';
  const q = useQuery({ queryKey: ['card', it, from], queryFn: () => api.get<CRes>(`stock/card?pid=${encodeURIComponent(pid)}&vid=${encodeURIComponent(vid)}&from=${from}`), enabled: !!it });
  const c = q.data, td = 'py-1.5 px-2 max-sm:p-0', nr = td + ' text-right num max-sm:text-left';
  const print = () => c && setPrt({ type: 'Thẻ kho', title: 'THẺ KHO', date: `${nm({ pid, vid: vid || null })} · ${c.from.split('-').reverse().join('/')} → ${c.to.split('-').reverse().join('/')}`, def: 'A4', opts: ['store'],
    cols: [{ k: 'at', t: 'Ngày giờ' }, { k: 'no', t: 'Chứng từ', main: true }, { k: 'k', t: 'Loại' }, { k: 'by', t: 'Người' }, { k: 'i', t: 'Nhập', r: true }, { k: 'o', t: 'Xuất', r: true }, { k: 'b', t: 'Tồn sau', r: true }],
    lines: [{ at: '', no: 'Tồn đầu kỳ', k: '', by: '', i: '', o: '', b: q4(c.open), l80: '' }, ...c.rows.map((x) => ({ at: x.at, no: x.no, k: x.k, by: x.by, i: x.q > 0 ? q4(x.q) : '', o: x.q < 0 ? q4(-x.q) : '', b: q4(x.bal), l80: '' }))],
    totals: [['Tổng nhập', q4(c.tin)], ['Tổng xuất', q4(c.tout)], ['Tồn cuối kỳ', q4(c.close), 'big']] });
  return <section className="flex flex-col gap-2">
    <div className="flex flex-wrap items-center gap-2"><span className="flex-[1_1_280px]"><Combo id="tk-item" label="Hàng / loại" type="item" ph="Tìm / quét hàng" items={itemList} text={(v) => (v ? nm({ pid: v.split('|')[0], vid: v.split('|')[1] || null }) : undefined)} value={it} onPick={setIt} /></span>
      <span className="flex gap-1" role="radiogroup" aria-label="Khoảng ngày" data-testid="tk-r">{([['month', 'Tháng này'], ['7', '7 ngày'], ['all', 'Tất cả']] as const).map(([k, n]) =>
        <button key={k} role="radio" aria-checked={r === k} data-r={k} className={`btn sm ${r === k ? 'pri' : ''}`} onClick={() => setR(k)}>{n}</button>)}</span>
      <button className="btn sm" disabled={!c} onClick={print}><Printer />In A4</button></div>
    {!it ? <p className="text-muted">Chọn hàng / loại để xem thẻ kho.</p> : !c ? <p className="text-muted">{q.isError ? 'Chưa tải được: ' + msg(q.error) : 'Đang tải…'}</p> :
      <table className="stkh w-full text-[12.5px] border-collapse max-sm:block" data-testid="tk">
        <thead className="max-sm:hidden"><tr className="border-b border-line text-[11.5px] text-muted">{['Ngày giờ', 'Chứng từ', 'Loại', 'Người', 'Nhập', 'Xuất', 'Tồn sau', 'Vốn'].map((h, i) => <th key={h} className={`py-1.5 px-2 font-medium ${i >= 4 ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
        <tbody className="max-sm:block">
          <tr className="bg-surface-2 font-bold max-sm:flex max-sm:justify-between max-sm:p-2" data-testid="tk-open"><td className={td} colSpan={6}>Tồn đầu kỳ</td><td className={nr} data-c="b">{q4(c.open)}</td><td className="max-sm:hidden" /></tr>
          {c.rows.map((x, i) => <tr key={i} data-no={x.no} className="border-b border-line max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-2 max-sm:p-2">
            <td className={td}>{x.at}</td><td className={td}><a className="hit font-semibold underline" href={'#/so-chung-tu?q=' + encodeURIComponent(x.no)}>{x.no}</a></td>
            <td className={td}>{x.k}{x.why && x.why !== x.k && <span className="block text-[11px] text-muted">{x.why}</span>}</td><td className={td}>{x.by}</td>
            <td className={nr} data-c="i">{x.q > 0 && <><span className="sm:hidden text-muted">Nhập </span>{q4(x.q)}</>}</td><td className={nr} data-c="o">{x.q < 0 && <><span className="sm:hidden text-muted">Xuất </span>{q4(-x.q)}</>}</td>
            <td className={nr} data-c="b"><span className="sm:hidden text-muted">Tồn sau </span>{q4(x.bal)}</td><td className={nr}>{x.cost != null && pos.canCost ? fmt(x.cost) : ''}</td></tr>)}
          <tr className="bg-surface-2 font-bold max-sm:grid max-sm:grid-cols-2 max-sm:p-2" data-testid="tk-close"><td className={td} colSpan={4}>Tồn cuối kỳ</td><td className={nr} data-c="i">{q4(c.tin)}</td><td className={nr} data-c="o">{q4(c.tout)}</td><td className={nr} data-c="b">{q4(c.close)}</td><td className="max-sm:hidden" /></tr>
        </tbody></table>}
    <p className="text-[11.5px] text-muted m-0">Mở thẳng từ hồ sơ hàng: "Thẻ kho ›". Chứng từ bấm mở ở Sổ chứng từ. Vốn chỉ Chủ / Người nhà thấy.</p>
    {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
  </section>;
}
