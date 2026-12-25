/* Lát D · D-2 (DUYỆT WIREFRAME Đối tác · SĐT & điều chỉnh nợ · Lát D; wireframe _shared/party.js adjOpen): popup Điều chỉnh nợ dùng chung NCC / khách.
   Nợ hiện tại (theo sổ) · Đặt nợ thành / Tăng · Giảm · số tiền · lý do bắt buộc · ngày phiếu (lịch, không sau hôm nay; Nợ đầu kỳ = không ngày) · xem trước.
   Người nhà: cần PIN Chủ (mã duyệt gửi kèm, máy chủ kiểm). Ghi thêm một phiếu DC, không sửa chứng từ cũ, không đụng quỹ. */
import { Check } from 'lucide-react';
import { useState } from 'react';
import { fmt } from '../lib/pricing';
import { offIso } from '../lib/pur';
import { adjCheck, adjDelta, adjWhy, adjWhys, type Adj } from '../lib/party';
import { ApiErr } from '../lib/api';
import { Modal } from '../ui/Modal';
import { PinModal } from './Modals';

export function AdjModal({ who, cur, sup, chu, why0, init, onSave, onClose, onDraft }: {
  who: string; cur: number; sup?: boolean; chu: boolean; why0?: string; init?: Partial<Adj>; /* Lát E: lệch khi đối chiếu → điền sẵn */
  onSave: (amt: number, d: string | null, why: string, appr?: string) => Promise<void>; onClose: () => void;
  onDraft?: (a: Adj) => void; /* UX-2: hộp mở ra giữ chữ đang gõ → Quay lại rồi vào lại vẫn còn */
}) {
  const [a, setA] = useState<Adj>({ mode: 'set', dir: 1, v: null, d: offIso(0), why: why0 ?? 'Lệch khi đối chiếu', wx: '', ...init });
  const [appr, setAppr] = useState<string | undefined>(), [pin, setPin] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const put = (x: Partial<Adj>) => { const n = { ...a, ...x }; setA(n); onDraft?.(n); setErr(''); };
  const dl = adjDelta(a, cur), c = adjCheck(a, cur, chu, !!appr), dau = a.why === 'Nợ đầu kỳ';
  const ok = async () => {
    if (c === 'pin') { setPin(true); return; }
    if (c) { setErr(c); return; }
    setBusy(true);
    try { await onSave(dl!, dau ? null : a.d, adjWhy(a), appr); onClose(); }
    catch (e) { setBusy(false); setErr(e instanceof ApiErr ? e.message : String(e)); if (e instanceof ApiErr && e.code === 'need_approval') setAppr(undefined); }
  };
  const seg = <T extends string | number>(cur: T, opts: [T, string][], set: (v: T) => void, label: string) => (
    <span className="inline-flex gap-1" role="radiogroup" aria-label={label}>
      {opts.map(([k, n]) => <button key={k} role="radio" aria-checked={cur === k} data-am={k} className={`btn sm ${cur === k ? 'pri' : ''}`} onClick={() => { set(k); document.getElementById('adj-v')?.focus(); }}>{n}</button>)}
    </span>);
  const lbl = 'text-[12px] text-muted block mt-2 mb-0.5';
  return (
    <Modal ce fit size="md" keep={!!onDraft} title={<>± Điều chỉnh nợ · {who}</>} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" data-testid="adj-ok" disabled={busy || (!!c && c !== 'pin')} aria-busy={busy} onClick={() => void ok()}>{busy ? 'ĐANG GHI…' : 'GHI PHIẾU ĐIỀU CHỈNH'}</button></>}>
      <div data-testid="adj" className="text-[12.5px]">
        <div className="rounded-lg bg-surface-2 px-3 py-2"><span className="text-[11px] text-muted">NỢ HIỆN TẠI (theo sổ)</span><b className="block num text-[20px]" data-testid="adj-cur">{fmt(cur)}đ</b></div>
        <div className="flex flex-wrap gap-2 mt-2">
          {seg(a.mode, [['set', 'Đặt nợ thành'], ['delta', 'Tăng / Giảm']], (m) => put({ mode: m, v: null }), 'Cách nhập')}
          {a.mode === 'delta' && seg(a.dir, [[1, '＋ Tăng'], [-1, '− Giảm']], (d) => put({ dir: d }), 'Tăng hay giảm')}
        </div>
        {/* 2 cột thẳng hàng: số tiền | ngày phiếu · lý do | ghi chú (điện thoại: 1 cột) */}
        <div className="grid gap-x-2 sm:grid-cols-2">
          <div><label className={lbl} htmlFor="adj-v">{a.mode === 'set' ? 'Nợ đúng là (đ)' : `${a.dir > 0 ? 'Tăng' : 'Giảm'} bao nhiêu (đ)`}</label>
            <input id="adj-v" className="fld text-right num" inputMode="numeric" autoFocus value={a.v == null ? '' : fmt(a.v)}
              onChange={(e) => { const d = e.target.value.replace(/\D/g, ''); put({ v: d ? Number(d) : null }); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void ok(); } }} /></div>
          <div><span className={lbl}>Ngày phiếu</span>
            {dau ? <div className="fld flex items-center text-muted" data-testid="adj-dau" title="Nợ đầu kỳ ghi trước mọi chứng từ">Nợ đầu kỳ: không ngày</div>
              : <input id="adj-d" type="date" className="fld" aria-label="Ngày phiếu" max={offIso(0)} value={a.d} onChange={(e) => put({ d: e.target.value })} />}</div>
          <div><label className={lbl} htmlFor="adj-w">Lý do *</label>
            <select id="adj-w" className="fld" value={a.why} onChange={(e) => put({ why: e.target.value })}>{adjWhys(!!sup).map((w) => <option key={w}>{w}</option>)}</select></div>
          <div><label className={lbl} htmlFor="adj-wx">{a.why === 'Khác' ? 'Lý do cụ thể *' : 'Ghi chú thêm'}</label>
            <input id="adj-wx" className="fld" placeholder={a.why === 'Khác' ? 'Gõ lý do (bắt buộc)' : 'Tuỳ chọn'} value={a.wx} onChange={(e) => put({ wx: e.target.value })} /></div>
        </div>
        <div className="rounded-lg border border-line px-3 py-2 mt-2.5" data-testid="adj-pv">
          {dl ? <>Nợ <b className="num">{fmt(cur)}</b> → <b className="num">{fmt(cur + dl)}</b> <span className="text-muted">({dl > 0 ? '+' : '−'}{fmt(Math.abs(dl))})</span></> : <span className="text-muted">Gõ số để xem trước</span>}
        </div>
        {!chu && <div className="mt-1.5" data-testid="adj-pin">Người nhà điều chỉnh nợ: cần PIN Chủ {appr ? <b><Check className="inline size-3.5 align-[-2px]" aria-hidden /> đã duyệt</b> : <button className="btn sm" onClick={() => setPin(true)}>Nhập PIN Chủ</button>}</div>}
        <p className="text-[11.5px] text-muted mt-2 mb-0">Không sửa chứng từ cũ: ghi thêm một phiếu điều chỉnh (DC…) vào sổ nợ, Sổ chứng từ, nhật ký. Không đụng tiền quỹ. Giảm nợ trừ vào chứng từ cũ nhất trước.</p>
        {(err || (c && c !== 'pin' && a.v != null)) && <p className="text-danger text-xs mt-1 mb-0" role="alert" data-testid="adj-err">{err || c}</p>}
      </div>
      {pin && <PinModal msg={`Điều chỉnh nợ ${who}: cần Chủ duyệt`} onOk={(tok) => setAppr(tok ?? 'mock')} onClose={() => setPin(false)} />}
    </Modal>
  );
}
