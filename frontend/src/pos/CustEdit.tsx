/* POS-2 C2 (DUYỆT WIREFRAME POS-2 · docs/wireframes/pos-2.html, "đồng ý POS-2C1…C6"): trên thẻ khách
   ✎ Sửa địa chỉ: sửa / thêm / xoá, chọn mặc định (đứng đầu danh sách = địa chỉ giao mặc định) · mọi vai trò, máy chủ ghi nhật ký cũ → mới.
   ✎ Đổi nhóm giá: Chỉ bill này (như đổi nhóm giá bill) hoặc Lưu vào hồ sơ khách (Chủ / Người nhà thẳng; Nhân viên cần PIN Chủ, máy chủ kiểm mã duyệt). */
import { useState } from 'react';
import { GRA } from '../lib/items';
import { groupOf } from '../lib/pricing';
import type { Addr, Customer } from '../lib/types';
import { K, Modal } from '../ui/Modal';
import { PinModal } from './Modals';
import { usePos } from './usePos';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function AddrEdit({ c, onClose }: { c: Customer; onClose: () => void }) {
  const pos = usePos();
  const [ls, setLs] = useState<Addr[]>(() => (c.addrs?.length ? c.addrs : [{ addr: '', recv: '', phone: '', fee: 0, last: '' }]).map((a) => ({ ...a })));
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const focus = (i: number) => setTimeout(() => document.getElementById('ae-a' + i)?.focus());
  const save = async () => {
    let out = ls.map((a) => ({ ...a, addr: a.addr.trim() }));
    if (out.length === 1 && !out[0].addr) out = []; /* xoá hết địa chỉ */
    if (out.some((a) => !a.addr)) { setErr('Địa chỉ trống: gõ địa chỉ hoặc bấm Xoá'); return; }
    setBusy(true);
    try { await pos.custSave(c.id, { addrs: out }); pos.toast('Đã lưu địa chỉ ' + c.name); onClose(); } catch (e) { setBusy(false); setErr('Chưa lưu được: ' + msg(e)); }
  };
  return (
    <Modal ce fit sheet size="sm" title={'Sửa địa chỉ · ' + c.name} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ<K>Esc</K></button><button className="btn pri flex-1" id="ae-ok" disabled={busy} onClick={() => void save()}>Lưu<K>Ctrl+Enter</K></button></>}>
      <div className="flex flex-col gap-1.5" data-testid="ae" onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void save(); } }}>
        {ls.map((a, i) => (
          <div key={i} className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-1.5 items-center">
            <input type="radio" name="ae-d" className="size-[18px]" checked={i === 0} aria-label={'Mặc định: địa chỉ ' + (i + 1)} title="Địa chỉ giao mặc định"
              onChange={() => { setLs([a, ...ls.filter((_, j) => j !== i)]); focus(0); }} />
            <input className="fld" id={'ae-a' + i} autoFocus={i === 0} aria-label={'Địa chỉ ' + (i + 1)} value={a.addr} placeholder="Số nhà, đường, phường…"
              onChange={(e) => { setErr(''); setLs(ls.map((x, j) => (j === i ? { ...x, addr: e.target.value } : x))); }} />
            {ls.length > 1 ? <button className="btn sm" aria-label={'Xoá địa chỉ ' + (i + 1)} onClick={() => { setLs(ls.filter((_, j) => j !== i)); focus(0); }}>Xoá</button> : <span />}
          </div>
        ))}
        <button className="btn sm self-start" id="ae-add" onClick={() => { setLs([...ls, { addr: '', recv: '', phone: '', fee: 0, last: '' }]); focus(ls.length); }}>+ Thêm địa chỉ giao</button>
        <span className="text-[11.5px] text-muted">● = địa chỉ giao mặc định (phiếu giao). Máy chủ ghi nhật ký cũ → mới.</span>
        {err && <p className="text-danger font-bold text-[12.5px] m-0" role="alert" data-testid="ae-err">{err}</p>}
      </div>
    </Modal>
  );
}

export function GroupEdit({ c, onClose }: { c: Customer; onClose: () => void }) {
  const pos = usePos(), g0 = groupOf(pos.bill), nv = pos.role === 'nv';
  const [g, setG] = useState(g0), [keep, setKeep] = useState(false), [pin, setPin] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const done = (how: string) => { pos.toast(`Giá giỏ đã tính lại theo nhóm ${g} · ${how}`); onClose(); };
  const save = async (tok?: string) => {
    setBusy(true);
    try { await pos.custSave(c.id, { group: g }, tok); pos.edit((b) => { b.group = null; }); done('đã lưu vào hồ sơ khách' + (tok ? ' (PIN Chủ)' : '')); }
    catch (e) { setBusy(false); setErr('Chưa lưu được: ' + msg(e)); }
  };
  const ok = () => {
    if (busy) return;
    if (!keep) { pos.edit((b) => { b.group = g === c.group ? null : g; }); done('chỉ bill này'); return; }
    if (g === c.group) { onClose(); return; }
    if (nv) setPin(true); else void save();
  };
  return (
    <Modal ce fit sheet size="sm" title={'Đổi nhóm giá · ' + c.name} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ<K>Esc</K></button><button className="btn pri flex-1" id="ge-ok" disabled={busy} onClick={ok}>Áp dụng<K>Enter</K></button></>}>
      <div className="flex flex-col gap-2 text-[13px]" data-testid="ge" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); ok(); } }}>
        <label className="grid gap-0.5 text-[12.5px] font-semibold">Nhóm giá
          <select className="fld" id="ge-g" autoFocus value={g} onChange={(e) => { setG(e.target.value); setErr(''); }}>{GRA().map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="flex gap-2 items-start min-h-9 cursor-pointer"><input type="radio" name="ge-how" id="ge-bill" className="size-[18px] mt-0.5" checked={!keep} onChange={() => setKeep(false)} />
          <span><b>Chỉ bill này</b><br /><span className="text-[11.5px] text-muted">Hồ sơ khách giữ nhóm {c.group}. Không cần PIN.</span></span></label>
        <label className="flex gap-2 items-start min-h-9 cursor-pointer"><input type="radio" name="ge-how" id="ge-save" className="size-[18px] mt-0.5" checked={keep} onChange={() => setKeep(true)} />
          <span><b>Lưu vào hồ sơ khách</b><br /><span className="text-[11.5px] text-muted">Các lần mua sau tính theo nhóm mới. {nv ? 'Nhân viên cần PIN Chủ.' : 'Máy chủ ghi nhật ký.'}</span></span></label>
        {err && <p className="text-danger font-bold text-[12.5px] m-0" role="alert" data-testid="ge-err">{err}</p>}
      </div>
      {pin && <PinModal chu msg={`Lưu nhóm giá ${g} vào hồ sơ ${c.name}: cần Chủ duyệt`} onOk={(tok) => void save(tok)} onClose={() => setPin(false)} />}
    </Modal>
  );
}
