/* NL-1C2 (DUYỆT WIREFRAME nl-1.html; "đồng ý NL-1C1…C3"): khung khách có ô "Người lấy" khi khách / công ty có danh sách người được lấy hàng.
   Gõ tên hoặc 3 số cuối SĐT · ↑ ↓ Enter chọn · Esc đóng · người ngưng / hết hạn mờ, không chọn được · "Người khác…" → tên + SĐT + xác nhận (gọi công ty / PIN). */
import { useState } from 'react';
import { dead, hasList, mask, nlName, nlPhone, qTxt, type CustPick, type NlPick } from '../lib/pick';
import { K, Modal } from '../ui/Modal';
import { usePos } from './usePos';

/* NL-1C4 ô "Số đơn khách" (PO / phiếu đề nghị của công ty) in lên bill: hiện khi khách bắt buộc hoặc đã mở từ menu "＋ Thêm" */
export function PoBox({ cp }: { cp?: CustPick }) {
  const pos = usePos(), b = pos.bill;
  if (!cp?.po && b.po === undefined) return null;
  return <label className="mt-1.5 flex flex-col gap-0.5 text-[11.5px] text-muted min-w-0" data-testid="po-box"><span><b className="text-fg">Số đơn khách</b> (PO / phiếu đề nghị){cp?.po && ' · bắt buộc với khách này'}</span>
    <input id="po-in" className="fld !h-9" maxLength={40} placeholder={cp?.po ? 'bắt buộc *' : 'không bắt buộc'} aria-invalid={!!cp?.po && !b.po?.trim() || undefined} value={b.po ?? ''} onChange={(e) => { const v = e.target.value; pos.edit((x) => { x.po = v; }); }} /></label>;
}
type Op = { k: 'cc' | 'new' | string; n: string; s: string; dis?: boolean };
export function PickBox({ cp }: { cp?: CustPick }) {
  const pos = usePos(), b = pos.bill, [q, setQ] = useState(''), [open, setOpen] = useState(false), [hi, setHi] = useState(0), [nw, setNw] = useState(false), [msg, setMsg] = useState('');
  if (!hasList(cp)) return null;
  const qd = q.replace(/\D/g, ''), ql = q.trim().toLowerCase();
  const ops: Op[] = [...(!ql || 'chính chủ'.includes(ql) ? [{ k: 'cc', n: 'Chính chủ', s: 'người đại diện khách / công ty' }] : []),
    ...cp!.ls!.map((x) => ({ k: x.id, n: x.n, s: `${x.g ? x.g + ' · ' : ''}…${x.p.replace(/\D/g, '').slice(-3)} · ${qTxt(x)}${dead(x) ? (x.off ? ' · đã ngưng' : ' · hết hạn') : ''}`, dis: dead(x) }))
      .filter((o) => !ql || o.n.toLowerCase().includes(ql) || (qd.length >= 3 && (cp!.ls!.find((y) => y.id === o.k)?.p.replace(/\D/g, '') ?? '').endsWith(qd))),
    { k: 'new', n: 'Người khác…', s: 'chưa có trong danh sách · cần xác nhận' }];
  const set = (nl: NlPick | undefined) => pos.edit((x) => { x.nl = nl; });
  const pick = (i: number) => {
    const o = ops[i]; if (!o) return;
    if (o.dis) { setMsg(`${o.n} đã ngưng / hết hạn: không chọn được`); return; }
    setMsg(''); setOpen(false); setQ('');
    if (o.k === 'new') { setNw(true); return; }
    set(o.k === 'cc' ? { k: 'cc' } : { k: 'ls', id: o.k });
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); setHi((h) => (h + (e.key === 'ArrowDown' ? 1 : ops.length - 1)) % ops.length); }
    else if (e.key === 'Enter' && open) { e.preventDefault(); e.stopPropagation(); pick(hi); }
    else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); }
  };
  const nm = nlName(cp, b.nl), ph = nlPhone(cp, b.nl), cur = b.nl?.k === 'ls' ? cp!.ls!.find((y) => y.id === (b.nl as { id: string }).id) : undefined;
  return <div className="mt-1.5 relative min-w-0" data-testid="nl-box">
    <label className="text-[11.5px] text-muted" htmlFor="nl-q"><b className="text-fg">Người lấy</b> (gõ tên / 3 số cuối SĐT · ↑ ↓ Enter)</label>
    <input id="nl-q" className="fld !h-9" role="combobox" aria-expanded={open} aria-controls="nl-ops" aria-autocomplete="list" aria-activedescendant={open ? 'nl-op' + hi : undefined}
      placeholder={nm ? `${nm}${ph ? ' · ' + mask(ph) : ''}` : 'Chưa chọn người lấy'} value={q} onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true); }}
      onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={key} />
    {open && <div id="nl-ops" role="listbox" aria-label="Người lấy" className="absolute z-30 left-0 right-0 mt-0.5 max-h-64 overflow-auto rounded-lg border border-line bg-surface shadow-lg">
      {ops.map((o, i) => <button key={o.k} id={'nl-op' + i} role="option" tabIndex={-1} aria-selected={i === hi} aria-disabled={o.dis || undefined} data-nl={o.k}
        className={`block w-full text-left px-2 py-1.5 border-b border-line last:border-0 cursor-pointer ${i === hi ? 'bg-primary/10' : 'hover:bg-surface-2'} ${o.dis ? 'opacity-50' : ''}`}
        onMouseDown={(e) => { e.preventDefault(); pick(i); }}><span className="block text-[13px]">{o.n}</span><span className="block text-[11px] text-muted [overflow-wrap:anywhere]">{o.s}</span></button>)}</div>}
    <p className="m-0 text-[11.5px] [overflow-wrap:anywhere]" data-testid="nl-who">{nm ? <>Người lấy: <b>{nm}</b>{ph && ' · ' + mask(ph)}{cur && ' · ' + qTxt(cur)}{b.nl?.k === 'new' && ` · người khác · ${b.nl.how === 'pin' ? 'xác nhận PIN khi thanh toán' : 'xác nhận: ' + b.nl.w}`}</>
      : <span className="text-muted">Chưa chọn người lấy (ghi nợ phải chọn)</span>}</p>
    {msg && <p className="m-0 text-[12px] text-danger" role="alert">{msg}</p>}
    {nw && <NewPick onClose={() => { setNw(false); document.getElementById('nl-q')?.focus(); }} onOk={(x) => { set(x); setNw(false); pos.toast(`Người lấy: ${x.n} (người khác)`); }} />}
  </div>;
}

function NewPick({ onOk, onClose }: { onOk: (x: Extract<NlPick, { k: 'new' }>) => void; onClose: () => void }) {
  const [n, setN] = useState(''), [p, setP] = useState(''), [how, setHow] = useState<'goi' | 'pin'>('goi'), [w, setW] = useState(''), [add, setAdd] = useState(false), [err, setErr] = useState('');
  const ok = () => {
    const er = (t: string, id: string) => { setErr(t); document.getElementById(id)?.focus(); };
    if (!n.trim()) return er('Gõ tên người lấy', 'nl-n');
    if (p.replace(/\D/g, '').length < 9) return er('SĐT chưa đúng', 'nl-p');
    if (how === 'goi' && !w.trim()) return er('Ghi tên người bên khách đã xác nhận', 'nl-w');
    onOk({ k: 'new', n: n.trim(), p: p.trim(), how, ...(how === 'goi' ? { w: w.trim() } : {}), ...(add ? { add } : {}) });
  };
  return <Modal ce size="sm" title="Người khác lấy hàng (chưa có trong danh sách)" onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ<K>Esc</K></button><button className="btn pri" id="nl-ok" onClick={ok}>Xác nhận người lấy</button></>}>
    <div className="flex flex-col gap-1.5 text-[12.5px]" data-testid="nl-new" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && !['radio', 'checkbox'].includes((e.target as HTMLInputElement).type)) { e.preventDefault(); ok(); } }}>
      {err && <div className="alert bad" role="alert">{err}</div>}
      <div className="grid sm:grid-cols-2 gap-1.5"><label className="flex flex-col gap-0.5">Tên *<input id="nl-n" className="fld" autoFocus maxLength={60} value={n} onChange={(e) => setN(e.target.value)} /></label>
        <label className="flex flex-col gap-0.5">SĐT *<input id="nl-p" className="fld" inputMode="tel" maxLength={20} value={p} onChange={(e) => setP(e.target.value)} /></label></div>
      <span role="radiogroup" aria-label="Cách xác nhận" className="flex flex-wrap gap-x-3 gap-y-1"><span className="text-muted">Xác nhận:</span>
        <label className="flex items-center gap-1.5"><input type="radio" name="nl-how" checked={how === 'goi'} onChange={() => setHow('goi')} />Đã gọi khách / công ty xác nhận</label>
        <label className="flex items-center gap-1.5"><input type="radio" name="nl-how" checked={how === 'pin'} onChange={() => setHow('pin')} />PIN Chủ / Người nhà (hỏi khi thanh toán)</label></span>
      {how === 'goi' && <label className="flex flex-col gap-0.5">Người bên khách đã xác nhận *<input id="nl-w" className="fld" maxLength={60} placeholder="VD chị Hạnh kế toán" value={w} onChange={(e) => setW(e.target.value)} /></label>}
      <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" id="nl-add" checked={add} onChange={(e) => setAdd(e.target.checked)} />Thêm vào danh sách (quyền "chỉ lấy hàng đã trả"; Chủ / Người nhà đổi sau)</label>
    </div></Modal>;
}
