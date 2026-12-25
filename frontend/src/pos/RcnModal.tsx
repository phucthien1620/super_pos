/* Lát E (DUYỆT MÔ TẢ Lát E + wireframe _shared/recon.js, "đồng ý T-1…T-6"): hộp Đối chiếu & chốt công nợ, dùng chung NCC và khách.
   Kỳ: đã chốt thì tự từ ngày sau ngày chốt (không sửa), chưa thì từ đầu; đến mặc định hôm qua. Nợ đầu kỳ · tăng · giảm · nợ cuối kỳ theo sổ.
   Số bên kia xác nhận phải khớp (lệch → ± Ghi điều chỉnh lệch, phiếu Lát D điền sẵn, ghi xong tải lại sổ). Người nhà: PIN Chủ. Chốt = biên bản BB… (máy chủ tự tính lại).
   Phím: Enter số → người xác nhận → ghi chú → Chốt · Alt+I in biên bản kỳ này. */
import { Check } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { fmt } from '../lib/pricing';
import { offIso } from '../lib/pur';
import { day, drift, full, range, rcnDoc, rName, sum, type RState } from '../lib/recon';
import { ApiErr } from '../lib/api';
import { Modal } from '../ui/Modal';
import { PrintModal, type PrintDoc } from '../ui/Print';
import { AdjModal } from './AdjModal';
import type { Adj } from '../lib/party';
import { PinModal } from './Modals';
import { usePos } from './usePos';

export function RcnModal({ kind, id, name, phone, onClose, onDone }: { kind: 'ncc' | 'kh'; id: string; name: string; phone?: string; onClose: () => void; onDone?: () => void }) {
  const pos = usePos(), chu = pos.role === 'chu', ncc = kind === 'ncc';
  const [st, setSt] = useState<RState | null>(null), [t, setT] = useState(''), [f0, setF0] = useState<string | null>(null), [amt, setAmt] = useState<number | null>(null);
  const [who, setWho] = useState(''), [note, setNote] = useState(''), [appr, setAppr] = useState<string>(), [pin, setPin] = useState(false), [adj, setAdj] = useState(false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [prt, setPrt] = useState<PrintDoc | null>(null); const [draft, setDraft] = useState<Adj | null>(null); /* UX-2: số đang gõ ở Điều chỉnh */
  const load = (keep = false) => pos.rcnGet(kind, id).then((s) => {
    setSt(s);
    const [f, tt] = range(s.list[0] ?? null), to = keep && t ? t : tt;
    setF0(f); setT(to); setAmt(sum(s.rows, f, to, s.list[0] ?? null).end);
  }, (e) => setErr(e instanceof ApiErr ? e.message : String(e)));
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const last = st?.list[0] ?? null, f = last ? day(last.to, 1) : f0, s = st && t ? sum(st.rows, f, t, last) : null, dr = st ? drift(st.rows, last) : null;
  const today = offIso(0), lech = s && amt != null ? amt - s.end : 0;
  const chk = !s ? 'Đang tải sổ…' : last && t <= last.to ? `Đã chốt đến ${full(last.to)}: chọn ngày sau đó` : f && f > t ? 'Ngày bắt đầu sau ngày kết thúc'
    : t > today ? 'Không chốt ngày sau hôm nay' : amt == null ? 'Gõ số nợ bên kia xác nhận' : lech ? 'lech' : !who.trim() ? 'Gõ tên người bên kia xác nhận' : !chu && !appr ? 'pin' : '';
  const setTo = (v: string) => { setT(v); if (st) setAmt(sum(st.rows, f, v, last).end); setErr(''); };
  const ok = async () => {
    if (chk === 'pin') { setPin(true); return; }
    if (chk) { setErr(chk === 'lech' ? 'Số xác nhận lệch sổ: ghi điều chỉnh trước' : chk); return; }
    setBusy(true);
    try {
      const r = await pos.rcnClose(kind, id, t, amt!, who.trim(), note.trim(), appr);
      pos.toast(`Đã chốt ${r.no}: ${name} nợ ${fmt(r.amt)}đ đến ${full(r.to)}. Lần sau đối chiếu từ ${full(day(r.to, 1))}`);
      onDone?.(); onClose();
    } catch (e) { setBusy(false); setErr(e instanceof ApiErr ? e.message : String(e)); if (e instanceof ApiErr && e.code === 'need_approval') setAppr(undefined); }
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = e.target as HTMLInputElement;
    if (e.key !== 'Enter' || el.tagName !== 'INPUT' || el.type === 'date') return;
    e.preventDefault(); const nx = ({ 'rcn-amt': 'rcn-who', 'rcn-who': 'rcn-note' } as Record<string, string>)[el.id];
    if (nx) document.getElementById(nx)?.focus(); else void ok();
  };
  const lbl = 'text-[12px] text-muted block mt-2 mb-0.5', doc = () => rcnDoc({ kind, name, phone, rows: st!.rows, last }, f, t);
  const dl = (d: string | null) => (d ? full(d) : 'đầu kỳ');
  return (
    <Modal ce size="md" title={<>Đối chiếu & chốt công nợ · {name}</>} onClose={onClose}
      footer={<><button className="btn mr-auto" data-k="i" title="Alt+I" data-testid="rcn-print" disabled={!s} onClick={() => setPrt(doc())}>In biên bản kỳ này</button>
        <button className="btn" onClick={onClose}>Huỷ</button>
        <button className="btn pri xl" id="rcn-ok" data-testid="rcn-ok" disabled={busy || (!!chk && chk !== 'pin')} aria-busy={busy} onClick={() => void ok()}>{busy ? 'ĐANG CHỐT…' : `CHỐT ĐẾN ${t ? full(t).slice(0, 5) : '…'}`}</button></>}>
      <div data-testid="rcn" className="text-[12.5px]" onKeyDown={key}>
        <p className="text-[11.5px] text-muted m-0" data-testid="rcn-last">{last ? <>Lần chốt trước: <b>{last.no}</b> đến {full(last.to)} · nợ <b>{fmt(last.amt)}đ</b> · {last.who} xác nhận. Kỳ này tự nối tiếp từ {full(f)}.</> : 'Chưa chốt lần nào: kỳ đầu tính từ chứng từ đầu tiên.'}</p>
        {dr && <div className="alert warn mt-1.5" data-testid="rcn-drift" role="alert"><b>Lệch biên bản chốt {dr.c.no} (đến {full(dr.c.to)}):</b> đã chốt {fmt(dr.c.amt)}đ, sổ hiện tính {fmt(dr.cur)}đ ({dr.diff > 0 ? '+' : '−'}{fmt(Math.abs(dr.diff))}).
          <ul className="my-1 pl-4">{dr.add.map((r) => <li key={'a' + r.ref}>Thêm sau chốt: <b>{rName(r, kind)}</b> · {dl(r.d)}</li>)}{dr.chg.map((y) => <li key={'c' + y.r.ref}>Sửa sau chốt: <b>{rName(y.r, kind)}</b> · {fmt(y.was)} → {fmt(dr.now[y.r.ref])}</li>)}{dr.del.map((y) => <li key={'d' + y.ref}>Huỷ sau chốt: <b>{y.ref}</b></li>)}</ul>
          Biên bản cũ giữ nguyên; các chứng từ này vào kỳ này với nhãn "ghi sau chốt".</div>}
        <div className="flex flex-wrap items-center gap-2 mt-2">
          {last ? <span>Từ <b data-testid="rcn-from">{full(f)}</b></span>
            : <label className="inline-flex items-center gap-1">Từ <input type="date" id="rcn-f" className="fld !h-8 !w-auto" max={today} value={f0 ?? ''} onChange={(e) => { setF0(e.target.value || null); if (st) setAmt(sum(st.rows, e.target.value || null, t, null).end); }} />{!f0 && <span className="text-[11.5px] text-muted">(trống = từ đầu)</span>}</label>}
          <label className="inline-flex items-center gap-1">đến <input type="date" id="rcn-t" className="fld !h-8 !w-auto" max={today} min={last ? day(last.to, 1) : undefined} value={t} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
          <button className="btn sm" onClick={() => setTo(today)}>Hôm nay</button>
        </div>
        {t === today && <p className="text-[11.5px] text-muted mt-1 mb-0" data-testid="rcn-today">Chốt đến hôm nay: chứng từ hôm nay lập sau khi chốt (kể cả bán ghi nợ, thu nợ) sẽ cần PIN Chủ. Thường chốt đến hôm qua.</p>}
        {s && <table className="w-full mt-2 border-collapse" data-testid="rcn-sum"><tbody>
          <tr className="border-b border-line"><td className="py-1">Nợ đầu kỳ {last && f === day(last.to, 1) ? <span className="text-muted">(theo biên bản {last.no})</span> : f ? <span className="text-muted">(trước {full(f)})</span> : null}</td><td className="text-right num">{fmt(s.head)}</td></tr>
          <tr className="border-b border-line"><td className="py-1">Tăng trong kỳ <span className="text-muted">({s.rows.filter((r) => r.inc).length} chứng từ)</span></td><td className="text-right num">{fmt(s.inc)}</td></tr>
          <tr className="border-b border-line"><td className="py-1">Giảm trong kỳ <span className="text-muted">({s.rows.filter((r) => r.dec).length} chứng từ)</span></td><td className="text-right num">{fmt(s.dec)}</td></tr>
          <tr><td className="py-1"><b>Nợ cuối kỳ theo sổ</b></td><td className="text-right num"><b data-testid="rcn-end">{fmt(s.end)}đ</b></td></tr></tbody></table>}
        <div className="grid gap-x-2 sm:grid-cols-2">
          <div><label className={lbl} htmlFor="rcn-amt">{ncc ? 'NCC' : 'Khách'} xác nhận nợ (đ) *</label>
            <input id="rcn-amt" className="fld text-right num" inputMode="numeric" autoFocus value={amt == null ? '' : fmt(amt)} onFocus={(e) => e.target.select()}
              onChange={(e) => { const d = e.target.value.replace(/\D/g, ''); setAmt(d ? Number(d) : null); setErr(''); }} /></div>
          <div><label className={lbl} htmlFor="rcn-who">Người xác nhận bên kia *</label>
            <input id="rcn-who" className="fld" placeholder="VD tên kế toán, người nhận biên bản" value={who} onChange={(e) => { setWho(e.target.value); setErr(''); }} /></div>
        </div>
        <label className={lbl} htmlFor="rcn-note">Ghi chú</label>
        <input id="rcn-note" className="fld" placeholder="Tuỳ chọn: qua Zalo, ký giấy…" value={note} onChange={(e) => setNote(e.target.value)} />
        {chk === 'lech' && <div className="alert warn mt-2" data-testid="rcn-lech" role="alert"><span><b>Lệch {lech > 0 ? '+' : '−'}{fmt(Math.abs(lech))}đ</b> so với sổ. Tìm chứng từ thiếu / sai trong Sổ nợ, hoặc ghi phiếu điều chỉnh "Lệch khi đối chiếu" ngày {full(t)} rồi chốt.</span>
          <button className="btn sm ml-1" data-testid="rcn-adj" onClick={() => setAdj(true)}>± Ghi điều chỉnh lệch</button></div>}
        {!chu && <div className="mt-1.5" data-testid="rcn-pin">Người nhà chốt đối chiếu: cần PIN Chủ {appr ? <b><Check className="inline size-3.5 align-[-2px]" aria-hidden /> đã duyệt</b> : <button className="btn sm" onClick={() => setPin(true)}>Nhập PIN Chủ</button>}</div>}
        <p className="text-[11.5px] text-muted mt-2 mb-0">Chốt = ghi biên bản BB… (chỉ thêm, không sửa). Sau khi chốt, lập chứng từ có ngày ≤ ngày chốt cần PIN Chủ; lần sau đối chiếu tự tính tiếp từ ngày sau ngày chốt.</p>
        {err && <p className="text-danger text-xs mt-1 mb-0" role="alert" data-testid="rcn-err">{err}</p>}
        {!err && chk && chk !== 'pin' && chk !== 'lech' && s && <p className="text-danger text-xs mt-1 mb-0" data-testid="rcn-err">{chk}</p>}
      </div>
      {adj && s && <AdjModal who={name} cur={st!.rows.reduce((a, r) => a + r.inc - r.dec, 0)} sup={ncc} chu={chu} why0="Lệch khi đối chiếu" init={draft ?? { mode: 'delta', dir: lech > 0 ? 1 : -1, v: Math.abs(lech), d: t }} onDraft={setDraft}
        onSave={async (a, d, why, ap) => { await (ncc ? pos.purAdj(id, a, d, why, ap) : pos.custAdj(id, a, d, why, ap)); setDraft(null); await load(true); }} onClose={() => setAdj(false)} />}
      {pin && <PinModal msg={`Chốt đối chiếu công nợ ${name}: cần Chủ duyệt`} onOk={(tok) => setAppr(tok ?? 'mock')} onClose={() => setPin(false)} />}
      {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
    </Modal>
  );
}
