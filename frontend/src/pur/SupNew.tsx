/* Lát D · T-7 (DUYỆT WIREFRAME Đối tác · SĐT & điều chỉnh nợ · Lát D; wireframe _shared/pur.js nsRender): thêm NCC ngay trong phiếu nhập.
   Popup nhỏ đè lên phiếu: Tên (điền sẵn chữ đã gõ) · SĐT chính [Nhãn][Tên người][Số] · Hạn thanh toán · Nợ đầu kỳ (Chủ / Người nhà; Người nhà cần PIN Chủ).
   Nghi trùng (tên trùng / gần giống / SĐT trùng) → nút "Chọn NCC đó". Enter lưu → chọn NCC cho phiếu; Esc về phiếu (không mất dòng hàng).
   Tài khoản, MST, số 2 · 3: bổ sung ở Mua hàng › Nhà cung cấp › Hồ sơ. */
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiErr } from '../lib/api';
import { phoneDup, type Phone } from '../lib/party';
import { fmt } from '../lib/pricing';
import { norm } from '../lib/search';
import { Modal } from '../ui/Modal';
import { PhonesEd } from '../ui/PhonesEd';
import { PinModal } from '../pos/Modals';
import { usePos } from '../pos/usePos';

export function SupNew({ name0, onPick, onClose, inList }: { name0: string; onPick: (id: string) => void; onClose: () => void; inList?: boolean /* MHG-1 D1: mở từ màn Nhà cung cấp */ }) {
  const pos = usePos(), S = pos.pur, mgr = pos.canCost, chu = pos.role === 'chu';
  const [name, setName] = useState(name0), [ps, setPs] = useState<Phone[]>([{ n: '', lb: 'Chính' }]), [term, setTerm] = useState('30'), [d0, setD0] = useState(0);
  const [contact, setContact] = useState(''), [addr, setAddr] = useState(''), [note, setNote] = useState('');
  const [appr, setAppr] = useState<string>(), [pin, setPin] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => { if (name0) document.getElementById('ns-n0')?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const nm = norm(name.trim());
  const dups = S.sup.map((s) => {
    const why = nm && norm(s.name) === nm ? 'trùng tên' : nm.length > 2 && norm(s.name).includes(nm) ? 'tên gần giống' : ps.some((p) => phoneDup([s], p.n)) ? 'trùng SĐT' : '';
    return { s, why };
  }).filter((x) => x.why).slice(0, 3);
  const save = async () => {
    if (!name.trim()) { setErr('Cần tên NCC'); document.getElementById('ns-name')?.focus(); return; }
    if (d0 && !chu && !appr) { setPin(true); return; }
    setBusy(true);
    try {
      const id = await pos.purSup(name.trim(), { phones: ps, term: Number(term) || 30, ...(mgr ? { contact: contact.trim(), addr: addr.trim(), note: note.trim() } : {}), ...(d0 ? { d0, d0Appr: appr } : {}) });
      pos.toast(`Đã tạo NCC "${name.trim()}"${d0 ? ` · nợ đầu kỳ ${fmt(d0)}đ` : ''} · tài khoản, MST bổ sung ở Hồ sơ NCC`);
      onClose(); onPick(id);
    } catch (e) { setBusy(false); setErr('Chưa tạo được NCC: ' + (e instanceof ApiErr ? e.message : String(e))); if (e instanceof ApiErr && e.code === 'need_approval') setAppr(undefined); }
  };
  const lbl = 'text-[12px] text-muted block mt-2 mb-0.5';
  return (
    <Modal ce fit size="md" title="Thêm NCC mới" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" data-testid="ns-ok" disabled={busy} aria-busy={busy} onClick={() => void save()}>{busy ? 'ĐANG LƯU…' : inList ? 'LƯU · Enter' : 'LƯU & CHỌN NCC · Enter'}</button></>}>
      <div data-testid="ns" className="text-[12.5px]" onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); void save(); } }}>
        <label className={lbl + ' !mt-0'} htmlFor="ns-name">Tên NCC *</label>
        <input id="ns-name" className="fld" value={name} autoFocus={!name0} onChange={(e) => { setName(e.target.value); setErr(''); }} />
        <span className={lbl + ' mt-2.5'}>SĐT chính</span>
        <PhonesEd pre="ns" value={ps} onChange={setPs} rows={1} />
        <div className={`grid gap-2 mt-2.5 ${mgr ? 'grid-cols-2' : 'grid-cols-1 max-w-[50%]'}`}>
          <div><label className={lbl + ' !mt-0'} htmlFor="ns-term">Hạn thanh toán (ngày)</label><input id="ns-term" className="fld text-right num" inputMode="numeric" value={term} onChange={(e) => setTerm(e.target.value.replace(/\D/g, ''))} /></div>
          {mgr && <div><label className={lbl + ' !mt-0'} htmlFor="ns-d0" title="Tiệm còn nợ NCC từ trước khi dùng máy">Nợ đầu kỳ (đ)</label>
            <input id="ns-d0" className="fld text-right num" inputMode="numeric" placeholder="0" value={d0 ? fmt(d0) : ''} onChange={(e) => { setD0(Number(e.target.value.replace(/\D/g, '')) || 0); setAppr(undefined); }} /></div>}
        </div>
        {mgr && <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-2 mt-2.5">{/* MHG-1 D1 */}
          <div><label className={lbl + ' !mt-0'} htmlFor="ns-ct">Người liên hệ</label><input id="ns-ct" className="fld" value={contact} onChange={(e) => setContact(e.target.value)} /></div>
          <div><label className={lbl + ' !mt-0'} htmlFor="ns-addr">Địa chỉ</label><input id="ns-addr" className="fld" value={addr} onChange={(e) => setAddr(e.target.value)} /></div>
          <div className="col-span-full"><label className={lbl + ' !mt-0'} htmlFor="ns-note">Ghi chú</label><input id="ns-note" className="fld" placeholder="VD giao thứ 3, thứ 6" value={note} onChange={(e) => setNote(e.target.value)} /></div></div>}
        {mgr && !chu && d0 > 0 && <div className="text-[11.5px] text-muted mt-1" data-testid="ns-pin">Nợ đầu kỳ: Người nhà cần PIN Chủ {appr ? <b><Check className="inline size-3.5 align-[-2px]" aria-hidden /> đã duyệt</b> : <button className="btn sm" onClick={() => setPin(true)}>Nhập PIN Chủ</button>}</div>}
        <div data-testid="ns-dup" className="mt-2">
          {dups.map(({ s, why }) => <div key={s.id} className="flex items-center gap-2 border-b border-line py-1"><span className="flex-1">Nghi {why}: <b>{s.name}</b> <span className="text-muted text-[11.5px]">{s.phone}</span></span>
            <button className="btn sm" onClick={() => { onClose(); onPick(s.id); }}>{inList ? 'Mở NCC đó' : 'Chọn NCC đó'}</button></div>)}
        </div>
        <p className="text-[11.5px] text-muted mt-2 mb-0">Nợ đầu kỳ = tiệm còn nợ NCC từ trước. Tài khoản, MST, số 2 · 3: bổ sung ở Hồ sơ NCC.{inList ? ' Esc huỷ.' : ' Esc về phiếu, không mất dòng hàng.'}</p>
        {err && <p className="text-danger text-xs mt-1 mb-0" role="alert">{err}</p>}
      </div>
      {pin && <PinModal msg={`Nợ đầu kỳ ${fmt(d0)}đ cho NCC mới: cần Chủ duyệt`} onOk={(tok) => setAppr(tok ?? 'mock')} onClose={() => setPin(false)} />}
    </Modal>
  );
}
