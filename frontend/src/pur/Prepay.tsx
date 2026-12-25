/* PTT-1 ("đồng ý PTT-1" 2026-11-24, wireframe ptt-1.html): trả trước cho NCC gắn đơn mua (chưa có đơn → tạo đơn nhanh) ·
   đã nhận hàng ở nhà xe (người lấy, số kiện). Máy chủ: purchase/prepay, purchase/orders/<no>/xe {lay}. Chỉ Chủ / Người nhà. */
import { useState } from 'react';
import { fmt } from '../lib/pricing';
import { offIso, poOpen, preLeft, sup, type Po } from '../lib/pur';
import { usePos } from '../pos/usePos';
import { useSession } from '../auth/Auth';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const poTot = (o: Po) => o.lines.reduce((a, l) => a + l.qty * l.price, 0);

export function PrepayModal({ sid, po, onClose }: { sid: string; po?: string; onClose: () => void }) {
  const pos = usePos(), S = pos.pur, s = sup(S, sid), opens = S.po.filter((o) => o.sid === sid && poOpen(o));
  const [no, setNo] = useState(po ?? opens[0]?.no ?? ''), o = S.po.find((x) => x.no === no);
  const rest = o ? Math.max(0, poTot(o) - (o.pre?.[0] ?? 0)) : 0;
  const [amt, setAmt] = useState<number | null>(rest || null), [m, setM] = useState<'Tiền mặt' | 'Chuyển khoản'>('Chuyển khoản'), [note, setNote] = useState('');
  const [exp, setExp] = useState(offIso(7)), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const ok = async () => {
    if (busy) return;
    if (!(amt! > 0)) { setErr('Gõ số tiền trả trước'); document.getElementById('pp-a')?.focus(); return; }
    setBusy(true); setErr('');
    try {
      const r = await pos.purPrepay({ ...(no ? { po: no } : { sid, exp }), amt, m, note: note.trim() });
      pos.toast(`${r.pc}: đã trả trước ${fmt(amt!)}đ cho ${r.po} · chờ hàng`); onClose();
    } catch (e) { setErr('Chưa lưu được: ' + msg(e)); setBusy(false); }
  };
  return <Modal ce fit size="sm" title={<>Trả trước cho NCC{s && ` · ${s.name}`}</>} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" id="pp-ok" disabled={busy} aria-busy={busy} onClick={() => void ok()}>LƯU PHIẾU CHI <kbd className="max-sm:hidden">Ctrl+S</kbd></button></>}>
    <div className="flex flex-col gap-2 text-[13px]" data-testid="pp" onKeyDown={(e) => { if (e.key === 's' && e.ctrlKey) { e.preventDefault(); void ok(); } }}>
      {err && <div className="alert bad" role="alert">{err}</div>}
      {!po && <div><label className="lbl" htmlFor="pp-po">Đơn mua (R1: trả trước luôn gắn một đơn)</label>
        <select id="pp-po" className="fld" value={no} onChange={(e) => { setNo(e.target.value); const x = S.po.find((y) => y.no === e.target.value); setAmt(x ? Math.max(0, poTot(x) - (x.pre?.[0] ?? 0)) || null : null); }}>
          {opens.map((x) => <option key={x.no} value={x.no}>{x.no} · {x.lines.length ? `${x.lines.length} dòng · ${fmt(poTot(x))}đ` : 'chưa có dòng hàng'}{x.pre ? ` · đã trả trước ${fmt(x.pre[0])}` : ''}</option>)}
          <option value="">+ Tạo đơn nhanh (thêm dòng hàng sau)</option></select></div>}
      {!no && <div><label className="lbl" htmlFor="pp-exp">Cần hàng trước ngày</label><input id="pp-exp" type="date" className="fld" min={offIso(0)} value={exp} onChange={(e) => setExp(e.target.value)} /></div>}
      {o && <p className="m-0 text-[12px] text-muted" data-testid="pp-sum">Tổng đơn {fmt(poTot(o))}đ · đã trả trước {fmt(o.pre?.[0] ?? 0)}đ{preLeft(o) ? ` (chưa trừ ${fmt(preLeft(o))}đ)` : ''}</p>}
      <div><label className="lbl" htmlFor="pp-a">Số tiền</label>
        <NumInput money autoFocus id="pp-a" className="fld text-right num font-bold" value={amt} live={setAmt} onCommit={setAmt} />
        {rest > 0 && amt !== rest && <button className="btn ghost sm mt-1" data-testid="pp-du" onClick={() => setAmt(rest)}>Trả đủ {fmt(rest)}đ</button>}</div>
      <div role="radiogroup" aria-label="Cách trả"><span className="lbl">Cách trả</span><div className="flex gap-1.5">{(['Tiền mặt', 'Chuyển khoản'] as const).map((k) =>
        <button key={k} role="radio" aria-checked={m === k} className={`btn flex-1 ${m === k ? 'pri' : ''}`} onClick={() => setM(k)}>{k}</button>)}</div>
        {m === 'Chuyển khoản' && <span className="text-[12px] text-muted">TK NCC: <b className="text-fg">{s?.bank || 'chưa có tài khoản'}</b></span>}</div>
      <div><label className="lbl" htmlFor="pp-note">Ghi chú</label><input id="pp-note" className="fld" maxLength={100} placeholder="VD: cọc lô ống tháng 12" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <p className="m-0 text-[11.5px] text-muted">Lập phiếu chi (sổ quỹ trừ tiền). Hàng về: phiếu nhập từ đơn tự trừ phần đã trả; dư thì NCC giữ, tự trừ lần nhập sau.</p>
    </div></Modal>;
}

export function LayModal({ o, onClose }: { o: Po; onClose: () => void }) {
  const pos = usePos(), [by, setBy] = useState(useSession().me?.name ?? ''), [k, setK] = useState<number | null>(o.xe?.k ?? null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const ok = async () => {
    if (busy) return; setBusy(true); setErr('');
    try { await pos.purPoXe(o.no, { lay: { by: by.trim(), k: k ?? 0 } }); pos.toast(`${o.no}: đã nhận ở nhà xe${k != null && o.xe && k < o.xe.k ? ` · thiếu ${o.xe.k - k} kiện` : ''} · chờ nhập kho`); onClose(); }
    catch (e) { setErr('Chưa lưu được: ' + msg(e)); setBusy(false); }
  };
  return <Modal ce fit sheet size="xs" title={`Đã nhận ở nhà xe · ${o.no}`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="lay-ok" disabled={busy} onClick={() => void ok()}>LƯU ĐÃ NHẬN Ở XE</button></>}>
    <div className="flex flex-col gap-2 text-[13px]" data-testid="lay" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void ok(); } }}>
      {err && <div className="alert bad" role="alert">{err}</div>}
      <div><label className="lbl" htmlFor="lay-by">Người lấy</label><input id="lay-by" className="fld" autoFocus maxLength={60} value={by} onChange={(e) => setBy(e.target.value)} /></div>
      <div><label className="lbl" htmlFor="lay-k">Số kiện nhận / gửi {o.xe?.k}</label><NumInput id="lay-k" className="fld text-right num" value={k} live={setK} onCommit={setK} /></div>
      {k != null && o.xe && k < o.xe.k && <div className="alert warn" data-testid="lay-thieu">Thiếu {o.xe.k - k} kiện: ghi chú khi nhập kho, gọi nhà xe.</div>}
      {o.xe?.cuocBy === 'ch' && !!o.xe.cuoc && <p className="m-0 text-[12px] text-muted">Cước {fmt(o.xe.cuoc)}đ: điền sẵn vào phí vận chuyển khi nhập kho (tính vào giá vốn, tự lập phiếu chi).</p>}
    </div></Modal>;
}
