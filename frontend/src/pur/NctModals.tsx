/* NCT-1 ("đồng ý" 2026-12-05, wireframe nct-1.html): W1 Thu tiền NCC (7a: tối đa bằng số NCC nợ cửa hàng → phiếu thu sổ quỹ + sổ nợ NCC) ·
   W2 NCC giảm giá HĐ (8a: % hoặc đ + lý do; máy chủ chia theo tiền từng dòng vào vốn, gạch nợ HĐ trước, dư → NCC nợ cửa hàng). Chỉ Chủ / Người nhà (máy chủ kiểm). */
import { useState } from 'react';
import { fmt } from '../lib/pricing';
import { debtOf, docGH, docPT, nameOf, offIso, sup, type Dt, type Rc } from '../lib/pur';
import { usePos } from '../pos/usePos';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import type { PrintDoc } from '../ui/Print';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function CollectModal({ sid, onClose, onPrint }: { sid: string; onClose: () => void; onPrint: (d: PrintDoc) => void }) {
  const pos = usePos(), S = pos.pur, s = sup(S, sid)!, max = Math.max(0, -debtOf(S, sid));
  const [amt, setAmt] = useState<number | null>(max || null), [m, setM] = useState<'Tiền mặt' | 'Chuyển khoản'>('Tiền mặt'), [d, setD] = useState(offIso(0)), [note, setNote] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const over = (amt ?? 0) > max;
  const ok = async () => {
    if (busy) return;
    if (!(amt! > 0) || over) { setErr(over ? `Tối đa ${fmt(max)}đ (số NCC đang nợ)` : 'Gõ số tiền thu'); document.getElementById('ct-a')?.focus(); return; }
    setBusy(true); setErr('');
    try {
      const pt = await pos.purCollect(sid, amt!, m, note.trim(), d);
      pos.toast(`${pt.no}: đã thu ${fmt(pt.amt)}đ của ${s.name}${pt.left ? ` · NCC còn nợ ${fmt(pt.left)}đ` : ''}`);
      onPrint(docPT(pos.pur, pt)); onClose();
    } catch (e) { setErr('Chưa lưu được: ' + msg(e)); setBusy(false); }
  };
  return <Modal ce fit size="sm" title={`Thu tiền NCC · ${s.name}`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl flex-1 sm:flex-none" id="ct-ok" disabled={busy || over} aria-busy={busy} onClick={() => void ok()}>LƯU + IN PHIẾU THU</button></>}>
    <div className="flex flex-col gap-2 text-[13px]" data-testid="ct" onKeyDown={(e) => { if (e.key === 's' && e.ctrlKey) { e.preventDefault(); void ok(); } }}>
      <p className="m-0">NCC nợ cửa hàng <b className="num" data-testid="ct-max">{fmt(max)}đ</b></p>
      <div><label className="lbl" htmlFor="ct-a">Số tiền (tối đa {fmt(max)})</label>
        <NumInput money autoFocus id="ct-a" className="fld text-right num font-bold" aria-invalid={over} aria-describedby="ct-h" value={amt} live={setAmt} onCommit={setAmt} />
        {over ? <span id="ct-h" className="text-[12px] text-danger" role="alert" data-testid="ct-over">Quá số NCC đang nợ ({fmt(max)}đ)</span> : <span id="ct-h" className="sr-only">Tối đa {fmt(max)}đ</span>}</div>
      <div role="radiogroup" aria-label="Hình thức"><span className="lbl">Hình thức</span><div className="flex gap-1.5">{(['Tiền mặt', 'Chuyển khoản'] as const).map((k) =>
        <button key={k} type="button" role="radio" aria-checked={m === k} className={`btn flex-1 max-sm:min-h-11 ${m === k ? 'pri' : ''}`} onClick={() => setM(k)}>{k}</button>)}</div></div>
      <div className="flex flex-wrap gap-2"><div className="flex-[1_1_140px] min-w-0"><label className="lbl" htmlFor="ct-d">Ngày</label><input id="ct-d" type="date" className="fld" max={offIso(0)} value={d} onChange={(e) => setD(e.target.value)} /></div>
        <div className="flex-[2_1_180px] min-w-0"><label className="lbl" htmlFor="ct-n">Ghi chú</label><input id="ct-n" className="fld" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></div></div>
      {err && <div className="alert bad" role="alert">{err}</div>}
      <p className="m-0 text-[11.5px] text-muted">Lập phiếu thu vào sổ quỹ ("Thu NCC trả tiền"), sổ công nợ NCC có dòng tương ứng.</p>
    </div></Modal>;
}

export function GhModal({ r, onClose, onPrint }: { r: Rc; onClose: () => void; onPrint: (d: PrintDoc) => void }) {
  const pos = usePos(), done = (r.gh ?? []).reduce((a, g) => a + g.amt, 0), room = r.payable - done;
  const [t, setT] = useState<Dt>('%'), [v, setV] = useState<number | null>(null), [why, setWhy] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const amt = Math.round(t === '%' ? (r.payable * (v ?? 0)) / 100 : v ?? 0), over = amt > room;
  const vals = r.lines.map((l) => (l.real ?? l.net ?? l.price) * l.qty), tot = vals.reduce((a, x) => a + x, 0);
  const left = Math.max(0, r.payable - r.paid), toHd = Math.min(amt, left);
  const ok = async () => {
    if (busy) return;
    if (!(amt > 0) || over) { setErr(over ? `Tối đa ${fmt(room)}đ` : 'Gõ mức giảm'); document.getElementById('gh-v')?.focus(); return; }
    if (!why.trim()) { setErr('Ghi lý do giảm'); document.getElementById('gh-why')?.focus(); return; }
    setBusy(true); setErr('');
    try {
      const x = await pos.purGh(r.no, t, v!, why.trim());
      pos.toast(`${x.no}: NCC giảm ${fmt(x.amt)}đ cho ${r.no}${x.debt < 0 ? ` · NCC nợ cửa hàng ${fmt(-x.debt)}đ` : ''}`);
      onPrint(docGH(pos.pur, x, why.trim())); onClose();
    } catch (e) { setErr('Chưa lưu được: ' + msg(e)); setBusy(false); }
  };
  return <Modal ce size="lg" title={<>NCC giảm giá HĐ · {r.no} <span className="font-normal">{r.inv && `(HĐ ${r.inv} · `}{fmt(r.payable)}{r.inv && ')'}</span></>} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl flex-1 sm:flex-none" id="gh-ok" disabled={busy || over} aria-busy={busy} onClick={() => void ok()}>LƯU + IN PHIẾU GIẢM GIÁ</button></>}>
    <div className="flex flex-col gap-2 text-[12.5px]" data-testid="gh" onKeyDown={(e) => { if (e.key === 's' && e.ctrlKey) { e.preventDefault(); void ok(); } }}>
      <div className="flex flex-wrap items-end gap-2">
        <div role="radiogroup" aria-label="Giảm theo" className="flex gap-1">{(['%', 'đ'] as const).map((k) =>
          <button key={k} type="button" role="radio" id={'gh-t-' + (k === '%' ? 'p' : 'd')} aria-checked={t === k} className={`btn max-sm:min-h-11 ${t === k ? 'pri' : ''}`} onClick={() => { setT(k); setV(null); }}>{k}</button>)}</div>
        <div className="flex-[0_1_160px] min-w-0"><label className="lbl" htmlFor="gh-v">Giảm</label><NumInput money={t === 'đ'} autoFocus id="gh-v" className="fld text-right num font-bold" aria-invalid={over} value={v} live={setV} onCommit={setV} /></div>
        <span className="pb-2">= <b className="num" data-testid="gh-amt">{fmt(amt)}đ</b></span></div>
      {over && <span className="text-danger text-[12px]" role="alert">Tối đa {fmt(room)}đ (phải trả HĐ{done ? ` trừ ${fmt(done)} đã giảm` : ''})</span>}
      <div><label className="lbl" htmlFor="gh-why">Lý do *</label><input id="gh-why" className="fld" maxLength={160} placeholder="VD: NCC giảm cuối tháng, bù hàng lỗi" value={why} onChange={(e) => setWhy(e.target.value)} /></div>
      <div className="overflow-x-auto"><table className="w-full border-collapse min-w-[300px]" data-testid="gh-ls"><thead><tr className="border-b border-line text-left text-[11.5px] text-muted">
        <th className="font-medium py-1">Dòng</th><th className="font-medium text-right">Tiền dòng</th><th className="font-medium text-right">Phần giảm (dự kiến)</th></tr></thead>
        <tbody>{r.lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1 pr-1 [overflow-wrap:anywhere]">{nameOf(l)} · {l.unit}</td>
          <td className="text-right num">{fmt(Math.round(vals[i]))}</td><td className="text-right num">{tot ? fmt(Math.round((amt * vals[i]) / tot)) : '—'}</td></tr>)}</tbody></table></div>
      <p className="m-0" data-testid="gh-sum">{amt > 0 && (left <= 0 ? <>HĐ đã trả đủ → <b>{fmt(amt)}đ</b> trừ nợ khác của NCC, còn dư thành <b>NCC nợ cửa hàng</b>.</>
        : <>Trừ vào nợ HĐ <b>{fmt(toHd)}đ</b>{amt > toHd && <>, dư <b>{fmt(amt - toHd)}đ</b> trừ nợ khác / thành NCC nợ cửa hàng</>}.</>)}</p>
      {err && <div className="alert bad" role="alert">{err}</div>}
      <p className="m-0 text-[11.5px] text-muted">Phần giảm tính vào giá vốn hàng còn tồn (vốn cố định: trừ thẳng; hàng đã bán hết: không đổi vốn). Không thu / chi tiền — NCC trả tiền thì dùng "Thu tiền NCC…".{(r.gh ?? []).length > 0 && ` Đã giảm: ${r.gh!.map((g) => `${fmt(g.amt)} · ${g.no}`).join(', ')}.`}</p>
    </div></Modal>;
}
