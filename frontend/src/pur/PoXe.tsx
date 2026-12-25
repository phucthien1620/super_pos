/* MH-7 nhận hàng NCC gửi qua nhà xe (DUYỆT WIREFRAME 2026-11-02, "đồng ý MH-C7"; wireframe nhan-xe.html): hộp "NCC đã gửi xe" ở Đơn mua
   (no = null → "+ Hàng về nhà xe" không theo đơn: chọn NCC, máy chủ tạo đơn rỗng) · chip nhà xe. Chỉ Chủ / Người nhà (máy chủ kiểm). */
import { useState } from 'react';
import { fmt } from '../lib/pricing';
import { xeDays, type Po } from '../lib/pur';
import { usePos } from '../pos/usePos';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { useXeSel } from './TnParts';
import { SupPick } from './SupPick';

const msg = (x: unknown) => (x instanceof Error ? x.message : String(x));
const today = () => new Date().toLocaleDateString('sv');

export function XeChip({ o }: { o: Po }) {
  const x = o.xe;
  if (!x) return null;
  return <span className="tag warn !block max-w-full truncate" data-testid="po-xe" title={`${x.xeName}${x.xePhone ? ' · ' + x.xePhone : ''}`}>
    {`${x.lay ? 'đã lấy, chờ nhập giá' : xeDays(x) ? `chờ lấy ${xeDays(x)}\u00a0ngày` : 'chờ lấy'} · ${x.k}\u00a0kiện · ${x.xeName}`}</span>; /* một chuỗi (tag là flex), trạng thái trước: chip hẹp thì cắt tên nhà xe */
}

export function XeModal({ o, onClose, onDone }: { o: Po | null; onClose: () => void; onDone: (no: string) => void }) {
  const pos = usePos(), x = o?.xe, xs = useXeSel('px-', x ? 'x:' + x.xe : '');
  const [sid, setSid] = useState(''), [d, setD] = useState(x?.d ?? today()), [hen, setHen] = useState(x?.hen ?? ''), [k, setK] = useState<number | null>(x?.k ?? 1), [bn, setBn] = useState(x?.bn ?? '');
  const [cuoc, setCuoc] = useState<number | null>(x?.cuoc || null), [cb, setCb] = useState<'ch' | 'ncc'>(x?.cuocBy ?? 'ch'), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const send = async (body: Record<string, unknown>, done: (no: string) => string) => {
    if (busy) return; setBusy(true); setErr('');
    try { const no = await pos.purPoXe(o?.no ?? 'moi', body); pos.toast(done(no)); onClose(); onDone(no); } catch (e) { setErr(msg(e)); setBusy(false); }
  };
  const ok = async () => {
    if (!o && !sid) { setErr('Chọn NCC'); document.getElementById('px-sid')?.focus(); return; }
    if (!k || k < 1) { setErr('Số kiện ≥ 1'); document.getElementById('px-k')?.focus(); return; }
    let xe = '';
    try { xe = await xs.pick(); } catch (e) { setErr(msg(e)); return; }
    if (hen && hen < d) { setErr('Ngày hẹn tới trước ngày gửi'); document.getElementById('px-hen')?.focus(); return; }
    await send({ sid, xe, d, ...(hen ? { hen } : {}), k, bn: bn.trim(), cuoc: cuoc ?? 0, cuocBy: cb }, (no) => `${no}: hàng ở nhà xe · nhắc đi lấy sau 1 ngày`);
  };
  return <Modal ce fit size="md" title={o ? 'NCC đã gửi xe · ' + o.no : 'Hàng về nhà xe (không theo đơn)'} onClose={onClose}
    footer={<>{x && <button className="btn ghost mr-auto" data-testid="px-off" disabled={busy} onClick={() => void send({ off: 1 }, (no) => `${no}: đã bỏ gửi xe`)}>Bỏ gửi xe</button>}
      <button className="btn" onClick={onClose}>Huỷ</button>
      <button className="btn pri xl" id="px-ok" disabled={busy} aria-busy={busy} onClick={() => void ok()}>LƯU <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button></>}>
    <div onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void ok(); } }}>
      {err && <div className="alert bad mb-2" role="alert">{err}</div>}
      <div className="grid gap-2 sm:grid-cols-2">
        {!o && <div className="min-w-0 sm:col-span-2"><label className="lbl" htmlFor="px-sid">NCC</label>
          <SupPick id="px-sid" sid={sid} onPick={setSid} autoFocus /></div>}
        <div className="min-w-0 sm:col-span-2">{xs.el}</div>
        <div className="min-w-0"><label className="lbl" htmlFor="px-d">Ngày gửi</label><input id="px-d" type="date" className="fld" max={today()} value={d} onChange={(e) => setD(e.target.value || today())} /></div>
        <div className="min-w-0"><label className="lbl" htmlFor="px-hen">Hẹn tới bến <span className="text-muted">(không bắt buộc · trễ thì nhắc)</span></label><input id="px-hen" type="date" className="fld" min={d} value={hen} onChange={(e) => setHen(e.target.value)} /></div>{/* PTT-1 */}
        <div className="min-w-0"><label className="lbl" htmlFor="px-k">Số kiện</label><NumInput id="px-k" className="fld text-right num" value={k} live={setK} onCommit={setK} /></div>
        <div className="min-w-0 sm:col-span-2"><label className="lbl" htmlFor="px-bn">Mã biên nhận / ghi chú <span className="text-muted">(không bắt buộc)</span></label>
          <input id="px-bn" className="fld" placeholder="vd BN 0451, 2 thùng 1 bó" value={bn} onChange={(e) => setBn(e.target.value)} /></div>
        <div className="min-w-0"><label className="lbl" htmlFor="px-c">Cước</label><NumInput id="px-c" money className="fld text-right num" placeholder="0" value={cuoc} live={setCuoc} onCommit={setCuoc} /></div>
        <div className="min-w-0"><span className="lbl">Ai trả cước</span><div role="radiogroup" aria-label="Ai trả cước" className="flex flex-wrap gap-1">
          {([['ch', 'Cửa hàng trả khi lấy'], ['ncc', 'NCC đã trả']] as const).map(([v, n]) => <button key={v} role="radio" aria-checked={cb === v} data-cb={v} className={`btn sm ${cb === v ? 'pri' : ''}`} onClick={() => setCb(v)}>{n}</button>)}</div></div>
      </div>
      <p className="text-[12px] text-muted mb-0 mt-2">Đơn chuyển "Hàng ở nhà xe"; Việc cần làm + Giao nhận nhắc đi lấy sau 1 ngày.{cb === 'ch' && !!cuoc && <> Khi nhận hàng: phí vận chuyển điền sẵn <b className="num whitespace-nowrap">{fmt(cuoc)}đ</b> (xe/người khác, tính vào vốn) và tự lập phiếu chi.</>}</p>
    </div>
  </Modal>;
}
