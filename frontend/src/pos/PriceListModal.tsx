/* Lát P · P-3 (DUYỆT WIREFRAME Bán hàng · Lát P, 2026-10-18; wireframe pos.html): Bảng giá + Bộ so giá (Alt+B). Thay bảng giá PRL v1.
   ① chip nguồn: dòng hàng + bộ so giá (Ctrl+← / →, nhớ lần dùng cuối; đổi nguồn không mất SL đã gõ).
   ② ô tìm cho mọi thuộc tính + tên hãng / tên dòng (nhiều từ phải khớp hết) · ⇄ Khối (nhớ theo dòng hàng) · chip thuộc tính 3 · "chỉ hàng có ≥ 2 hãng" (B4) · "+ hãng" đang ẩn (C2).
   Bảng: mỗi thương hiệu một cột, thuộc tính theo hàng ngang, nhãn theo thuộc tính thật; ✕ trên tiêu đề cột ẩn hãng (điện thoại: chip hãng là tab);
   hãng khác đơn vị bán ghi "giá / m", ★ chỉ so cùng đơn vị (B3). Bộ so giá: chỉ Chủ tạo / sửa / xoá (A2), máy chủ kiểm thuộc tính chung.
   In A4 / A5 / K80 đúng nhãn, không in vốn / tồn; mặc định chỉ hàng ≥ 2 hãng (B4).
   Lát P2 (DUYỆT WIREFRAME Bán hàng · Lát P2, 2026-10-19): thuộc tính 3 mặc định nằm trong hàng (chip "Tất cả"), chọn giá trị = lọc;
   "⫼ Tách cột" theo một thuộc tính (≤ SPMAX cột, 1 hãng tự tách, nhớ theo dòng hàng trên máy; điện thoại và bản in không tách).
   Nguồn > 6: chip = đang mở + bộ so giá + 3 vừa dùng, còn lại ở "▾ Khác"; luôn có nút gõ tìm (Alt+N), "Dùng gần đây" lên đầu (POS đợt 24/10 · C13); điện thoại luôn là hộp chọn. */
import { ArrowLeftRight, ChevronDown, ChevronLeft, ChevronRight, Columns3, Flag, Pencil, Plus, Printer, Search, X } from 'lucide-react';
import { cf } from '../lib/cc';
import { useEffect, useRef, useState } from 'react';
import { byId, cmpSets, settings } from '../data/mock';
import { api, ApiErr, MOCK } from '../lib/api';
import { calc, costOf, fmt, groupOf, suOf } from '../lib/pricing';
import { norm } from '../lib/search';
import { lineRoot, noteMatch, priceLines, prlTable, setKey, setOf, setSug, sugId, sugName, SPMAX, vn, type PCell, type PSrc, type PTab } from '../lib/variant';
const SUGK = 'spos.prl.sugSkip'; /* O-5: gợi ý bộ so giá đã Bỏ qua (nhớ trên máy) */
import { Modal } from '../ui/Modal';
import { PrintModal, type PrintDoc, type Size } from '../ui/Print';
import { usePos } from './usePos';
import { lab } from '../lib/attr';

const num = (t?: string) => parseFloat((t ?? '').replace(',', '.')) || 0;
const canSell = (x: PCell) => x.stock > 0 || settings.allowNegative;
const LAST = 'spos.prl.last', AXK = 'spos.prl.ax', SPK = 'spos.prl.sp', RECK = 'spos.prl.rec', CHIPS = 6;
const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* chế độ riêng tư */ } } };
const jget = <T,>(k: string, d: T): T => { try { return JSON.parse(ls.get(k) || 'null') ?? d; } catch { return d; } };
const sid = (s: PSrc) => ('set' in s ? 'set:' + s.set.n : 'line:' + s.line);
const srcs = (): PSrc[] => [...priceLines().map((l) => ({ line: l })), ...cmpSets.map((s) => ({ set: s }))];
const lb = (t: PTab, i: number, v: string) => (t.kind === 'set' && i === 0 ? v : lab(t.A[i], v));
/* so một từ gõ với giá trị: đúng chữ, kèm tiền tố (ø21), hoặc cùng số (750w = 750, 1,6 = 1.6) */
/* số hãng có giá trong một hàng (cột con cùng hãng tính một) */
const nBrand = (t: PTab, r: PTab['rows'][number], cs: number[]) => new Set(cs.filter((i) => r.cells[i]).map((i) => t.cols[i].pid ?? t.cols[i].brand)).size;
const vm = (v: string, pre: string | undefined, t: string) => { const a = norm(v), n = (x: string) => x.replace(',', '.').replace(/[^0-9.]/g, ''); return a === t || norm((pre ?? '') + v) === t || (/\d/.test(t) && n(a) !== '' && n(a) === n(t)); };

/* PRL-05 · Lát P: bảng giá tư vấn. A4: mỗi hãng một cột; A5 / K80 hẹp: lần lượt từng hãng; hết một khối kẻ đậm; không in vốn, tồn */
export function prlDoc(t: PTab, o: { group: string; cust?: string; cols?: number[]; rows?: PTab['rows'] }): PrintDoc {
  const ci = o.cols ?? t.cols.map((_, i) => i), rows = o.rows ?? t.rows, ord = t.ord;
  const px = (c: PCell | null) => (c ? (c.from ? 'từ ' : '') + fmt(c.price) + (c.star ? ' ★' : '') : '—');
  const end = (rs: PTab['rows'], j: number) => !rs[j + 1] || rs[j + 1].grp !== rs[j].grp;
  const raw = (size: Size) => size === 'A4' ? (
    <table className="prt-tb prt-pl"><thead><tr>{ord.map((x) => <th key={x}>{t.A[x].label}</th>)}{ci.map((i) => <th key={i} className="nr bs">{t.cols[i].brand}</th>)}</tr></thead>
      <tbody>{rows.map((r, j) => <tr key={r.vals.join('|')} className={end(rows, j) ? 'pend' : ''}>
        {ord.map((x, n) => n ? <td key={x}>{lb(t, x, r.vals[x])}</td> : <th key={x}>{!j || rows[j - 1].grp !== r.grp ? lb(t, x, r.vals[x]) : ''}</th>)}{ci.map((i) => <td key={i} className="nr bs">{px(r.cells[i])}</td>)}</tr>)}</tbody></table>
  ) : <>{ci.map((i) => { const rs = rows.filter((r) => r.cells[i]);
    return <div key={i} className="prt-plb"><b>{t.cols[i].brand.toUpperCase()}</b>{t.cols[i].name && <> <span className="sb">{t.cols[i].name}</span></>}
      {rs.map((r, j) => <div key={r.vals.join('|')} className={'pr' + (end(rs, j) ? ' pend' : '')}><span>{lb(t, ord[0], r.vals[ord[0]])}</span><span>{ord.slice(1).map((x) => lb(t, x, r.vals[x])).join(' · ')}</span><b>{px(r.cells[i])}</b></div>)}</div>; })}</>;
  const cmp = t.kind === 'set' ? `cùng ${t.key?.label ?? 'thuộc tính'} trong mỗi dòng` : 'cùng ' + t.A.map((a) => a.label).join(' và ');
  return {
    type: 'Bảng giá tư vấn', title: 'BẢNG GIÁ ' + t.title.toUpperCase(), date: new Date().toLocaleDateString('vi-VN'), def: 'A4', opts: ['notes', 'store'],
    parties: [['Nhóm giá', o.group], ...(o.cust ? [['Khách', o.cust] as [string, string]] : []), ['Giá', t.mixed ? 'theo đơn vị bán của từng hãng' : 'theo 1 ' + (t.unit || 'đơn vị bán')],
      ...(t.third && t.f3 ? [[t.third.label, lab(t.third, t.f3)] as [string, string]] : [])], raw,
    notes: `Giá tham khảo, có thể thay đổi theo ngày. ★ = giá tốt nhất trong các hãng ${cmp}.`,
  };
}

function usePhone() {
  const [m, setM] = useState(() => matchMedia('(max-width: 640px)').matches);
  useEffect(() => { const q = matchMedia('(max-width: 640px)'), f = () => setM(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []);
  return m;
}

export function PriceListModal({ line: line0, ph = '', onClose }: { line?: string; ph?: string; onClose: () => void }) {
  const pos = usePos(), b = pos.bill, g = groupOf(b), phone = usePhone(), chu = pos.role === 'chu';
  const [, bump] = useState(0);
  const [src, setSrc] = useState<PSrc | null>(() => { const all = srcs(); return line0 ? { line: line0 } : all.find((s) => sid(s) === ls.get(LAST)) ?? all[0] ?? null; });
  const [q, setQ] = useState(ph), [f3, setF3] = useState<string | null>(null), [hide, setHide] = useState<Set<string>>(new Set()), [mb, setMb] = useState(0);
  const [two, setTwo] = useState(false), [ptwo, setPtwo] = useState(true), [qty, setQty] = useState<Record<string, string>>({}), [prt, setPrt] = useState<PrintDoc | null>(null);
  const [axs, setAxs] = useState<Record<string, number>>(() => jget(AXK, {}));
  const [sps, setSps] = useState<Record<string, string>>(() => jget(SPK, {})), [rec, setRec] = useState<string[]>(() => jget(RECK, []));
  const [pk, setPk] = useState<{ q: string; hi: number } | null>(null);
  const [ed, setEd] = useState<{ old: string; n: string; lines: string[]; auto?: boolean } | null>(null), /* auto: tên do máy gợi ý (O-5) */ [busy, setBusy] = useState(false);
  const fRef = useRef<HTMLInputElement>(null), goRef = useRef<number | null>(null);
  const go = (i: number | null) => { const el = i == null ? null : document.getElementById('pr-' + i) as HTMLInputElement | null; if (el) { el.focus(); el.select(); } return !!el; };
  useEffect(() => { if (goRef.current != null) { go(goRef.current); goRef.current = null; } });

  const remember = (id: string) => setRec((r) => { const n = [id, ...r.filter((x) => x !== id)].slice(0, 3); ls.set(RECK, JSON.stringify(n)); return n; });
  useEffect(() => { if (src) remember(sid(src)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (s: PSrc) => { setSrc(s); setF3(null); setHide(new Set()); setMb(0); setEd(null); setPk(null); ls.set(LAST, sid(s)); remember(sid(s)); setTimeout(() => fRef.current?.focus()); };
  const stepSrc = (d: number) => { const a = srcs(); if (!a.length || !src) return; const i = a.map(sid).indexOf(sid(src)); pick(a[(i + d + a.length) % a.length]); };
  const tab = (flat: boolean) => src ? prlTable(src, g, { ax: 'line' in src ? axs[src.line] : null, f3, sp: flat || phone || !('line' in src) ? '' : sps[src.line] }) : null;
  const t = tab(false);

  /* bộ so giá (A2: chỉ Chủ) */
  const edChk = () => { if (!ed) return { k: null, miss: [] as string[], ok: false, dup: undefined }; const k = ed.lines.length ? setKey(ed.lines) : null;
    const miss = ed.lines.length > 1 && !k ? ed.lines.slice(1).filter((l) => !setKey([ed.lines[0], l])) : [];
    const d0 = ed.lines.length > 1 ? setOf(cmpSets, ed.lines) : undefined, dup = d0 && d0.n !== ed.old ? d0 : undefined; /* O-5: cùng tập dòng với bộ đã có */
    return { k, miss, dup, ok: !!ed.n.trim() && ed.lines.length >= 2 && !!k && !dup && !cmpSets.some((x) => x.n === ed.n.trim() && x.n !== ed.old) }; };
  /* O-5: gợi ý bộ (chỉ Chủ) · Bỏ qua nhớ trên máy */
  const skip = (): string[] => { try { return JSON.parse(localStorage.getItem(SUGK) || '[]'); } catch { return []; } };
  const sugs = chu ? setSug(cmpSets, skip()) : [];
  const sugMake = (x: (typeof sugs)[number]) => { setPk(null); if (x.sub) { setEd({ old: x.sub.n, n: x.sub.n, lines: [...x.lines] }); pos.toast(`Gộp vào bộ ${x.sub.n}: thêm ${x.lines.filter((l) => !x.sub!.lines.includes(l)).join(', ')} · bấm LƯU`); }
    else { setEd({ old: '', n: x.n, lines: [...x.lines], auto: true }); pos.toast(`Gợi ý bộ ${x.n}: sửa tên nếu cần rồi bấm LƯU`); } };
  const sugDrop = (x: (typeof sugs)[number]) => { try { localStorage.setItem(SUGK, JSON.stringify([...skip(), sugId(x.lines)])); } catch { /* riêng tư */ } bump((v) => v + 1); pos.toast('Bỏ qua gợi ý ' + x.n); };
  const sugBox = () => sugs.length > 0 && <div className="alert !block border-dashed mt-1.5 text-[12.5px]" data-testid="pr-sug"><b>Gợi ý bộ so giá ({sugs.length})</b> · máy ghép các dòng có chung thuộc tính, cùng nhóm hàng
    {sugs.map((x) => <div key={sugId(x.lines)} className="flex flex-wrap items-center gap-1.5 mt-1"><span className="flex-1 min-w-0">▦ <b>{x.n}</b> <span className="text-[11.5px] text-muted">{x.lines.join(' · ')} · chung {x.k.label}{x.sub && <> · chứa trọn bộ <b>{x.sub.n}</b></>}</span></span>
      <button className="btn sm pri" data-testid="sug-make" onClick={() => sugMake(x)}>{x.sub ? 'Gộp vào ' + x.sub.n : 'Tạo'}</button><button className="btn sm ghost" data-testid="sug-drop" onClick={() => sugDrop(x)}>Bỏ qua</button></div>)}</div>;
  const saveSets = async (next: typeof cmpSets, done: string, s?: PSrc) => {
    setBusy(true);
    try {
      if (!MOCK) await api.put('catalog/settings/cmpSets', next);
      cmpSets.splice(0, cmpSets.length, ...next); pos.toast(done); setEd(null);
      const nx = s ?? srcs()[0]; if (nx) pick(nx); else setSrc(null);
      bump((x) => x + 1);
    } catch (e) { pos.toast('Chưa lưu được bộ so giá: ' + (e instanceof ApiErr ? e.message : String(e))); } finally { setBusy(false); }
  };
  if (ed) {
    const c = edChk(), f0 = ed.lines[0];
    /* O-5: dòng đã chọn quyết định dòng nào ghép được; ghép được xếp trước (cùng nhóm hàng, tên giống), không ghép được mờ + khoá + lý do */
    const lines = priceLines().map((l) => ({ l, ok: !f0 || ed.lines.includes(l) || !!setKey([...ed.lines, l]), sc: !f0 ? 0 : (l === f0 ? -9 : 0) + (lineRoot(l) === lineRoot(f0) ? -2 : 0) + (norm(l).split(' ').some((t) => t.length > 2 && norm(f0).includes(t)) ? -1 : 0) }))
      .sort((a, b) => +!a.ok - +!b.ok || a.sc - b.sc);
    const tog = (l: string) => { const on = ed.lines.includes(l), ls = on ? ed.lines.filter((x) => x !== l) : [...ed.lines, l]; setEd({ ...ed, lines: ls, ...((ed.auto || !ed.n.trim()) && !ed.old ? { n: ls.length > 1 ? sugName(ls) : '', auto: true } : {}) }); };
    return <Modal size="md" title={'Bộ so giá · ' + (ed.old ? 'sửa ' + ed.old : 'tạo mới')} onClose={() => setEd(null)}
      footer={<>{ed.old && <button className="btn mr-auto" disabled={busy} onClick={() => void saveSets(cmpSets.filter((x) => x.n !== ed.old), 'Đã xoá bộ so giá ' + ed.old)}>Xoá bộ</button>}
        <button className="btn" onClick={() => setEd(null)}>Huỷ</button>
        <button className="btn pri" id="ps-save" disabled={!c.ok || busy} onClick={() => { const s = { n: ed.n.trim(), lines: [...ed.lines] }, i = cmpSets.findIndex((x) => x.n === ed.old);
          void saveSets(i > -1 ? cmpSets.map((x, j) => (j === i ? s : x)) : [...cmpSets, s], `Đã lưu bộ so giá ${s.n} (${s.lines.length} dòng)`, { set: s }); }}>LƯU BỘ SO GIÁ</button></>}>
      {!ed.old && sugBox()}
      <label className="lbl" htmlFor="ps-n">Tên bộ so giá{ed.auto && ed.lines.length > 1 && <span className="text-muted font-normal"> (máy gợi ý theo các dòng đã chọn · sửa được)</span>}</label>
      <input className="fld" id="ps-n" autoFocus maxLength={60} value={ed.n} placeholder="VD Phụ kiện PVC" onChange={(e) => setEd({ ...ed, n: e.target.value, auto: false })} />
      <span className="lbl mt-2 block">Dòng hàng đưa vào (ít nhất 2){ed.lines.length > 0 && <span className="text-muted font-normal"> · dòng mờ không ghép được</span>}</span>
      <div className="flex flex-wrap gap-1" data-testid="ps-lines">{lines.map(({ l, ok }) => { const on = ed.lines.includes(l);
        return <label key={l} className={`btn sm ${on ? 'pri sel-on' : ''} ${ok ? '' : 'opacity-45 cursor-not-allowed'}`} title={ok ? undefined : 'không có thuộc tính chung với ' + ed.lines.join(', ')}><input type="checkbox" className="sr-only" checked={on} disabled={!ok} onChange={() => tog(l)} />{l}</label>; })}</div>
      {c.dup && <div className="alert warn !flex flex-wrap items-center gap-1.5 mt-2 text-[12.5px]" data-testid="ps-dup">⚠ Đã có bộ <b>{c.dup.n}</b> gồm đúng các dòng này.<button className="btn sm" onClick={() => setEd({ old: c.dup!.n, n: c.dup!.n, lines: [...c.dup!.lines] })}>Mở bộ {c.dup.n}</button></div>}
      <p className={`text-[12.5px] mt-2 mb-0 ${ed.lines.length > 1 && !c.k ? 'alert warn' : 'text-muted'}`} data-testid="ps-msg">{ed.lines.length < 2 ? 'Chọn ít nhất 2 dòng hàng.'
        : c.k ? <>✔ Thuộc tính chung: <b>{c.k.label}</b> · hàng của bảng = dòng hàng × {c.k.label}, mỗi hãng một cột.</>
          : <>⚠ Các dòng đã chọn không có thuộc tính chung{c.miss.length ? ` (bỏ bớt: ${c.miss.join(', ')})` : ''}: không lập bảng so được.</>}</p>
    </Modal>;
  }

  if (!t) return (
    <Modal size="sm" title="Bảng giá" onClose={onClose}>
      <p className="text-[12.5px] text-muted m-0" data-testid="pr-none">{src && 'line' in src ? `Dòng hàng "${src.line}" chưa có hàng nhiều loại nào để lập bảng giá.` : 'Chưa có dòng hàng nào lập được bảng giá. Đặt "Dòng hàng" cho hàng nhiều loại ở Hàng hoá.'}</p>
      {srcs().map((s) => <button key={sid(s)} className="btn w-full justify-start mt-1" onClick={() => pick(s)}>{'set' in s ? '▦ ' + s.set.n : s.line}</button>)}
    </Modal>);

  /* phân loại từ gõ: thuộc tính 3 (đổi chip, khi đang lọc một giá trị) · giá trị (lọc hàng) · hãng (lọc cột) · dòng hàng (bộ so giá) · không khớp */
  const filt = (t: PTab) => {
    const toks = norm(q).replace(/^(ø|phi)\s*/, '').split(/\s+/).map((x) => x.replace(',', '.')).filter((x) => x && x !== '0' && x !== '*');
    const brT: string[] = [], lnT: string[] = [], vT: string[] = [], bad: string[] = [];
    let f3t: string | null = null;
    for (const x of toks) {
      const v3 = t.third && t.f3 != null ? t.f3s.find((v) => vm(v, t.third!.pre, x)) : undefined;
      if (v3) { f3t = v3; continue; }
      if (t.rows.some((r) => r.vals.some((v, i) => !(t.kind === 'set' && i === 0) && vm(v, t.A[i]?.pre, x)))) { vT.push(x); continue; }
      if (!/^\d/.test(x) && t.cols.some((c) => norm(c.brand).includes(x))) { brT.push(x); continue; }
      if (t.kind === 'set' && !/^\d/.test(x) && t.rows.some((r) => norm(r.grp).includes(x))) { lnT.push(x); continue; }
      bad.push(x);
    }
    const on = t.cols.map((_, i) => i).filter((i) => !hide.has(t.cols[i].brand));
    const hit = (i: number, all: boolean) => { const bn = norm(t.cols[i].brand); return all ? brT.every((x) => bn.includes(x)) : brT.some((x) => bn.includes(x)); };
    const full = on.filter((i) => hit(i, true)), cols = !brT.length ? on : full.length ? full : on.filter((i) => hit(i, false));
    let rows = t.rows.filter((r) => vT.every((x) => r.vals.some((v, i) => !(t.kind === 'set' && i === 0) && vm(v, t.A[i]?.pre, x))) && lnT.every((x) => norm(r.grp).includes(x)) && cols.some((i) => r.cells[i]));
    if (two) rows = rows.filter((r) => nBrand(t, r, cols) > 1);
    return { on, cols, rows, bad, f3t };
  };
  const { on, cols, rows, bad, f3t } = filt(t);
  if (f3t && f3t !== t.f3) setTimeout(() => setF3(f3t));
  const cur = Math.min(mb, Math.max(0, cols.length - 1)), vis = phone && cols.length ? [cols[cur]] : cols, isTwo = t.A.length > 1, cost = pos.costOn;
  const nb = new Set(t.cols.map((c) => c.pid ?? c.brand)).size;
  /* tách cột: hàng 1 tiêu đề = hãng (gộp cột con), hàng 2 = giá trị thuộc tính tách */
  const grpC: number[][] = []; vis.forEach((i) => { const l = grpC.at(-1); if (t.sp && l && t.cols[l[0]].pid === t.cols[i].pid) l.push(i); else grpC.push([i]); });
  const g0 = (n: number) => (t.sp && (!n || t.cols[vis[n - 1]].pid !== t.cols[vis[n]].pid) ? ' prg0' : '');
  const notes = b.cust.notes;

  /* thứ tự ô SL để đi phím: hàng → cột */
  const its: { k: string; r: number; c: number }[] = [];
  rows.forEach((r, j) => vis.forEach((ci) => { const x = r.cells[ci]; if (x && canSell(x)) its.push({ k: x.pid + '|' + x.vid, r: j, c: ci }); }));
  const keyF = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || (e.key === 'Enter' && !e.ctrlKey && !e.metaKey)) { e.preventDefault(); if (!go(0)) pos.toast('Không có hàng khớp ô tìm'); }
  };
  const key = (e: React.KeyboardEvent<HTMLInputElement>, i: number) => {
    const c = its[i];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); const d = e.key === 'ArrowDown' ? 1 : -1;
      for (let j = i + d; j >= 0 && j < its.length; j += d) if (its[j].c === c.c) { go(j); return; }
      if (d < 0) fRef.current?.focus(); return;
    }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.ctrlKey && !e.metaKey) {
      e.preventDefault(); const s = e.key === 'ArrowRight' ? 1 : -1;
      const j = s > 0 ? its.findIndex((x) => x.r === c.r && x.c > c.c) : its.map((x, n) => (x.r === c.r && x.c < c.c ? n : -1)).filter((n) => n > -1).pop() ?? -1;
      if (j > -1) { go(j); return; }
      if (phone && cols.length > 1) { setMb((cur + s + cols.length) % cols.length); goRef.current = 0; }
      return;
    }
    if (e.key === '+' || e.key === '-') { e.preventDefault(); const v = Math.max(0, num(qty[c.k]) + (e.key === '+' ? 1 : -1)); setQty({ ...qty, [c.k]: v ? String(v) : '' }); return; }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); fRef.current?.focus(); }
  };
  const sel = Object.keys(qty).filter((k) => num(qty[k]) > 0);
  const sum = sel.reduce((s, k) => { const [pid, vid] = k.split('|'); return s + calc({ pid, vid, unit: suOf(byId(pid), vid), qty: num(qty[k]), override: null }, g).total; }, 0);
  const add = () => {
    sel.forEach((k) => { const [pid, vid] = k.split('|'); pos.addLine(pid, vid, suOf(byId(pid), vid), num(qty[k])); });
    pos.toast(`Đã thêm ${sel.length} dòng từ bảng giá`); onClose();
  };
  const toggle = (bn: string) => {
    const h = new Set(hide);
    if (h.has(bn)) h.delete(bn); else { if (on.length === 1) { pos.toast('Phải hiện ít nhất 1 hãng'); return; } h.add(bn); }
    setHide(h);
  };
  const setAx = () => { if (!src || !('line' in src) || !isTwo) return; const n = { ...axs, [src.line]: 1 - t.ax }; setAxs(n); ls.set(AXK, JSON.stringify(n)); pos.toast('Đổi khối: ' + t.A[1 - t.ax].label); };
  const setSp = (v: string) => { if (!src || !('line' in src)) return; const n = { ...sps, [src.line]: v }; setSps(n); ls.set(SPK, JSON.stringify(n)); };
  /* bản in không tách cột: lọc lại trên bảng phẳng */
  const print = () => { const tp = tab(true)!, F = filt(tp), cs = phone ? [F.cols[Math.min(cur, F.cols.length - 1)]] : F.cols;
    setPrt(prlDoc(tp, { group: g, cust: b.cust.type !== 'walk' ? b.cust.name : '', cols: cs, rows: ptwo ? F.rows.filter((r) => nBrand(tp, r, F.cols) > 1) : F.rows })); };
  const all = srcs(), cid = src ? sid(src) : '';
  const chips = all.length <= CHIPS ? all : all.filter((s) => sid(s) === cid || 'set' in s || rec.includes(sid(s))), more = all.length - chips.length;
  /* POS đợt 24/10 · C13: dùng gần đây lên đầu (theo thứ tự vừa dùng), rồi bộ so giá, rồi dòng hàng */
  const ri = (s: PSrc) => { const i = rec.indexOf(sid(s)); return i < 0 ? 99 : i; }, grp = (s: PSrc) => (ri(s) < 99 ? 'Dùng gần đây' : 'set' in s ? 'Bộ so giá' : 'Dòng hàng');
  const pkList = pk ? all.filter((s) => { const n = norm('set' in s ? s.set.n + ' ' + s.set.lines.join(' ') : s.line); /* O-5: tìm cả tên dòng trong bộ */ return norm(pk.q).trim().split(/\s+/).filter(Boolean).every((x) => n.includes(x)); }).sort((x, y) => ri(x) - ri(y) || ('set' in x ? 0 : 1) - ('set' in y ? 0 : 1)) : [];
  const pkKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setPk(null); setTimeout(() => fRef.current?.focus()); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setPk({ ...pk!, hi: Math.max(0, Math.min(pkList.length - 1, pk!.hi + (e.key === 'ArrowDown' ? 1 : -1))) }); return; }
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (pkList[pk!.hi]) pick(pkList[pk!.hi]); }
  };
  const nm = (s: PSrc) => ('set' in s ? '▦ ' + s.set.n + (!s.set.lines.some((l) => priceLines().includes(l)) ? ' (trống)' : '') : s.line);
  let ii = 0;

  return (
    <Modal size="xl" title={<>Bảng giá · {t.kind === 'set' ? 'bộ ' : ''}{t.title} <span className="font-normal text-muted text-[12px]">Giá nhóm {g}{b.cust.type !== 'walk' ? ` (${b.cust.name})` : ''}</span></>} onClose={onClose}
      tools={<><span className="flex-1" />
        {t.kind === 'set' && chu && <button className="btn sm" id="pr-edset" onClick={() => { const s = (src as { set: { n: string; lines: string[] } }).set; setEd({ old: s.n, n: s.n, lines: [...s.lines] }); }}><Pencil />Sửa bộ</button>}
        <label className="inline-flex items-center gap-1 text-[12px] font-normal" title="Bảng in tư vấn: bỏ các hàng chỉ 1 hãng có"><input type="checkbox" id="pr-ptwo" checked={ptwo} onChange={(e) => setPtwo(e.target.checked)} /> in: chỉ hàng ≥ 2 hãng</label>
        <button className="btn sm" data-k="p" title="In bảng giá đang lọc (Alt+P)" onClick={print}><Printer />In</button></>}
      footer={<><span className="mr-auto self-center text-[12px] text-muted" data-testid="pr-sum">Đã chọn <b className="text-fg">{sel.length}</b> · <span className="num">{fmt(sum)}đ</span></span>
        <button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" disabled={!sel.length} onClick={add}>THÊM {sel.length} DÒNG VÀO GIỎ</button></>}>
      <div onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); stepSrc(e.key === 'ArrowRight' ? 1 : -1); } }}>
        {/* ① nguồn */}
        <div className="flex items-center gap-1 mb-1.5 min-w-0" data-testid="pr-src">
          {phone ? <button className="btn sm flex-1 justify-between" id="pr-more" data-k="n" onClick={() => setPk(pk ? null : { q: '', hi: 0 })}>{src ? nm(src) : 'Chọn nguồn'}<span className="text-[11.5px] text-muted inline-flex items-center"><ChevronDown className="size-3.5" />{all.length} nguồn</span></button> : <>
            <button className="btn ghost ib sm flex-none" tabIndex={-1} aria-label="Nguồn trước (Ctrl+←)" onClick={() => stepSrc(-1)}><ChevronLeft /></button>
            <div className="flex gap-1 flex-nowrap overflow-x-auto flex-1 min-w-0 [scrollbar-width:none]">
              {chips.map((s, i) => { const a = sid(s) === cid, sep = 'set' in s && i > 0 && !('set' in chips[i - 1]);
                return <span key={sid(s)} className="contents">{sep && <span className="text-[11.5px] text-muted self-center flex-none ml-2">Bộ so giá:</span>}
                  <button className={`btn sm flex-none ${a ? 'pri' : ''}`} aria-pressed={a} data-src={sid(s)} onClick={() => pick(s)}>{nm(s)}</button></span>; })}
              {/* POS đợt 24/10 · C13: luôn có nút gõ tìm nguồn */}
              <button className="btn sm flex-none" id="pr-more" data-k="n" title="Gõ tìm nguồn: dòng hàng / bộ so giá (Alt+N)" onClick={() => setPk(pk ? null : { q: '', hi: 0 })}>{more > 0 ? <><ChevronDown />Khác ({more}) · tìm</> : <><Search />Tìm nguồn</>}</button>
              {chu && <button className="btn add sm flex-none" id="pr-newset" onClick={() => setEd({ old: '', n: '', lines: [] })}><Plus />Bộ so giá</button>}
            </div>
            <button className="btn ghost ib sm flex-none" tabIndex={-1} aria-label="Nguồn sau (Ctrl+→)" onClick={() => stepSrc(1)}><ChevronRight /></button></>}
        </div>
        {pk && <div className="border border-line rounded p-1.5 mb-1.5 bg-surface" data-testid="pr-pick">
          <input id="pr-sq" className="fld w-full" autoFocus autoComplete="off" aria-label="Tìm dòng hàng / bộ so giá" placeholder="Gõ tìm dòng hàng / bộ so giá (không dấu được) · ↑↓ Enter · Esc đóng"
            value={pk.q} onChange={(e) => setPk({ q: e.target.value, hi: 0 })} onKeyDown={pkKey} />
          <div className="flex flex-col max-h-60 overflow-y-auto mt-1">
            {pkList.map((s, i) => { const gname = grp(s), head = !i || grp(pkList[i - 1]) !== gname;
              return <span key={sid(s)} className="contents">{head && <span className="text-[11px] text-muted font-bold px-1.5 pt-1">{gname}</span>}
                <button className={`text-left px-2 py-1.5 rounded cursor-pointer min-h-8 hover:bg-surface-2 ${i === pk.hi ? 'bg-surface-2' : ''} ${sid(s) === cid ? 'font-bold' : ''}`} data-src={sid(s)} onClick={() => pick(s)}>{nm(s)}{'set' in s && <span className="text-[11.5px] text-muted font-normal"> · {s.set.lines.join(', ')}</span>}</button></span>; })}
            {!pkList.length && <span className="text-[12px] text-muted px-1.5">Không có nguồn khớp "{pk.q}"</span>}
          </div>
          {sugBox()}
          {phone && chu && <button className="btn add sm mt-1" id="pr-newset" onClick={() => setEd({ old: '', n: '', lines: [] })}><Plus />Bộ so giá</button>}
        </div>}
        {/* ② ô tìm + ⇄ Khối + thuộc tính 3 + ≥ 2 hãng + hãng đang ẩn */}
        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
          <input ref={fRef} id="pr-f" className="fld flex-[1_1_260px] min-w-0" autoFocus autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={keyF}
            aria-label="Tìm trong bảng giá" placeholder={`Tìm: gõ giá trị bất kỳ (${t.kind === 'set' ? (t.key?.pre ?? '') + '21 · tên dòng' : t.A.map((a) => a.label.replace(/ \(.*\)$/, '')).join(' / ')}) hoặc tên hãng · 0 = bỏ lọc`} />
          {t.kind === 'line' && isTwo && <button className="btn sm" id="pr-ax" title="Đổi thuộc tính làm khối (nhớ theo dòng hàng)" onClick={setAx}><ArrowLeftRight />Khối: {t.A[t.ax].label}</button>}
          {t.third && <span className="inline-flex flex-wrap items-center gap-1" data-testid="pr-f3"><span className="text-[11.5px] text-muted">{t.third.label}</span>
            <button className={`btn sm ${t.f3 == null ? 'pri' : ''}`} aria-pressed={t.f3 == null} data-f3="" onClick={() => setF3(null)}>Tất cả</button>
            {t.f3s.map((v) => <button key={v} className={`btn sm ${v === t.f3 ? 'pri' : ''}`} aria-pressed={v === t.f3} data-f3={v} onClick={() => setF3(v)}>{lab(t.third!, v)}</button>)}</span>}
          {t.kind === 'line' && t.sps.length > 0 && !phone && <label className="inline-flex items-center gap-1 text-[12px] whitespace-nowrap" title={`Tách một thuộc tính thành cột con trong mỗi hãng (tối đa ${SPMAX} cột; nhớ theo dòng hàng)`}><Columns3 className="size-3.5" />Tách cột
            <select id="pr-sp" className="fld sm !w-auto" value={t.sp?.key ?? ''} onChange={(e) => setSp(e.target.value)}><option value="">Không</option>
              {t.sps.map((x) => <option key={x.key} value={x.key} disabled={!x.ok}>{x.label}{x.ok ? ` (${x.n} giá trị)` : ` — quá ${SPMAX} cột (${nb} hãng × ${x.n})`}</option>)}</select></label>}
          <label className="inline-flex items-center gap-1 text-[12px] whitespace-nowrap"><input type="checkbox" id="pr-two" checked={two} onChange={(e) => setTwo(e.target.checked)} /> chỉ hàng có ≥ 2 hãng</label>
          {t.cols.filter((c) => hide.has(c.brand)).map((c) => <button key={c.brand} className="btn ghost sm" data-testid="pr-unhide" title={'Hiện lại cột ' + c.brand} onClick={() => toggle(c.brand)}><Plus />{c.brand}</button>)}
        </div>
        {phone && cols.length > 1 && <div className="flex gap-1 overflow-x-auto mb-1.5" data-testid="pr-brand">
          {cols.map((ci, j) => <button key={ci} className={`btn sm flex-none ${j === cur ? 'pri' : ''}`} aria-pressed={j === cur} onClick={() => setMb(j)}>{t.cols[ci].brand}</button>)}</div>}
        {bad.length > 0 && <p className="alert warn text-[12.5px] my-1" data-testid="pr-miss">Không có {bad.map((x) => `"${x}"`).join(', ')} ở các hãng đang hiện · có {t.A[t.kind === 'set' ? 1 : 0]?.label}: {[...new Set(t.rows.map((r) => lb(t, t.kind === 'set' ? 1 : 0, r.vals[t.kind === 'set' ? 1 : 0])))].slice(0, 12).join(', ')}</p>}
        {t.bad.length > 0 && <p className="text-[11.5px] text-muted border border-dashed border-line rounded px-2 py-0.5 my-1" data-testid="pr-bad">Không so được (khác thuộc tính): {t.bad.map((x) => `${x.name} (${x.why})`).join(', ')}{t.why ? ` · bảng này so theo ${t.why}` : ''}</p>}
        {t.mixed && <p className="alert warn text-[12.5px] my-1" data-testid="pr-mixed">Các hãng bán khác đơn vị ({t.cols.filter((c) => c.unit).map((c) => `${c.brand}: ${c.unit}`).join(' · ')}): ★ chỉ so các hãng cùng đơn vị.</p>}
        <div className="prlw" data-testid="pr-table">
          <table className={'prl prl2' + (t.sp ? ' prsp' : '')}>
            <thead><tr>
              {t.ord.map((x) => <th key={x} className="pp" rowSpan={t.sp ? 2 : undefined}>{t.A[x]?.label}</th>)}
              {grpC.map((gc) => { const ci = gc[0], c = t.cols[ci]; return <th key={ci} className="bs pb nr" colSpan={gc.length > 1 ? gc.length : undefined}>{c.brand.toUpperCase()}{!phone && <button className="ml-1 text-[11px] cursor-pointer" aria-label={'Ẩn cột ' + c.brand} title={'Ẩn cột ' + c.brand} onClick={() => toggle(c.brand)}><X className="inline size-3" /></button>}
                {c.name && <span className="block font-normal text-[11px] text-muted">{c.name}</span>}{t.mixed && c.unit && <b className="block text-[11px]" data-testid="pr-unit">giá / {c.unit}</b>}</th>; })}
            </tr>{t.sp && <tr data-testid="pr-sub">{vis.map((ci, n) => <th key={ci} className={'bs nr prsv' + g0(n)}>{t.cols[ci].svl}</th>)}</tr>}</thead>
            <tbody>{rows.map((r, j) => {
              const first = !j || rows[j - 1].grp !== r.grp, end = !rows[j + 1] || rows[j + 1].grp !== r.grp;
              return <tr key={r.vals.join('|')} className={end ? 'pend' : ''} data-row={r.vals.join('|')}>
                {t.ord.map((x, n) => n ? <td key={x} className="pp2">{lb(t, x, r.vals[x])}</td> : <th key={x} className="pp">{first ? lb(t, x, r.vals[x]) : ''}</th>)}
                {vis.map((ci, n) => {
                  const x = r.cells[ci]; if (!x) return <td key={ci} className={'bs pna' + g0(n)}>—</td>;
                  const k = x.pid + '|' + x.vid, ok = canSell(x), i = ok ? ii++ : -1, p = byId(x.pid), fl = notes.some((nt) => (nt.vid || nt.at) && noteMatch(nt, x));
                  return <td key={ci} className={`bs nr ${num(qty[k]) > 0 ? 'sel' : ''}${g0(n)}`} data-it={k}>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><b className="num">{x.from && <span className="font-normal text-muted text-[11px]">từ </span>}{fmt(x.price)}{x.star && <span className="pst" title="Rẻ nhất trong các hãng cùng hàng"> ★</span>}</b>
                      {fl && <Flag className="size-3" aria-label="Có ghi chú của khách" />}
                      <span className="text-[11px] text-muted num">{x.stock <= 0 ? (ok ? 'tồn 0 · âm' : <b>hết</b>) : 'tồn ' + x.stock}</span>
                      {ok && <input id={'pr-' + i} className="fld pq num touch-in !w-14 !h-7" inputMode="decimal" autoComplete="off" aria-label={`SL ${t.cols[ci].brand} ${vn(p, x.vid)}`}
                        value={qty[k] ?? ''} onChange={(e) => setQty({ ...qty, [k]: e.target.value.replace(/[^\d.,]/g, '') })} onKeyDown={(e) => key(e, i)} />}</span>
                    {cost && <span className="block text-[10.5px] text-muted num">V {cf(costOf(p, x.vid))} · L {x.price ? Math.round(((x.price - costOf(p, x.vid)) * 100) / x.price) : 0}%</span>}
                  </td>;
                })}
              </tr>;
            })}</tbody>
          </table>
          {!rows.length && <div className="text-muted text-center py-4">Không có hàng khớp ô tìm ở các hãng đang hiện</div>}
        </div>
        <p className="text-[11.5px] text-muted mt-1.5 mb-0">★ = rẻ nhất trong các hãng cùng hàng{t.sp ? ', cùng ' + t.sp.label : ''}{t.mixed ? ' và cùng đơn vị' : ''} · giá theo 1 {t.mixed ? 'đơn vị bán của từng hãng' : t.unit || 'đơn vị bán'}, nhóm <b>{g}</b> · ↓ vào bảng, gõ số = SL, ↑↓ cùng hãng, ← → sang hãng bên cạnh, Enter về ô tìm, Ctrl+← / → đổi dòng hàng, Ctrl+Enter thêm vào giỏ{cost ? '' : ' · giữ F3 xem vốn / lãi'}</p>
      </div>
      {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
    </Modal>
  );
}
