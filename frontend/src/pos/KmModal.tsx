/* KM-1 đợt 1 ("đồng ý" 2026-11-30, wireframe km-1.html W3): hộp KM tay trên dòng giỏ — tặng cả dòng / tặng … cái / giảm đ / giảm %, lý do bắt buộc.
   Giá dòng giữ nguyên (giá bán); KM ghi riêng. Nhân viên chưa có quyền "Tặng / giảm KM" → PIN (máy chủ kiểm lại). Mở: menu ⋯ dòng hoặc phím K ở giỏ. */
import { useState } from 'react';
import { byId } from '../data/mock';
import { calc, fmt, groupOf, kmOf } from '../lib/pricing';
import type { Km } from '../lib/types';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { usePos } from './usePos';

const KS: [Km['k'], string][] = [['all', 'Tặng cả dòng'], ['n', 'Tặng … cái'], ['vnd', 'Giảm đ'], ['pct', 'Giảm %']];
export const KM_W = ['Khách quen', 'Mua nhiều', 'Hàng trầy / lỗi nhẹ'];

export function KmModal({ lineKey, onClose }: { lineKey: number; onClose: () => void }) {
  const pos = usePos(), b = pos.bill, l = b.lines.find((x) => x.key === lineKey), o = l?.km;
  const [k, setK] = useState<Km['k']>(o?.k ?? 'all'), [x, setX] = useState<number | null>(o?.x ?? (o ? null : 1));
  const w0 = o?.w ?? '', [w, setW] = useState(KM_W.includes(w0) || !w0 ? w0 : 'x'), [wx, setWx] = useState(KM_W.includes(w0) ? '' : w0);
  const [n, setN] = useState(o?.n ?? ''), [err, setErr] = useState('');
  if (!l) return null;
  const g = groupOf(b), tot = calc(l, g).total, nm = byId(l.pid).name;
  const km: Km = { k, x: k === 'all' ? 0 : x ?? 0, w: (w === 'x' ? wx : w).trim(), ...(n.trim() ? { n: n.trim() } : {}) };
  const v = kmOf({ ...l, km }, g, tot);
  const bad = k === 'all' ? '' : !km.x || km.x <= 0 ? 'Gõ số' : k === 'n' && km.x > l.qty ? `Tặng tối đa ${l.qty} cái` : k === 'pct' && km.x > 100 ? 'Tối đa 100%' : k === 'vnd' && km.x > tot ? `Tối đa ${fmt(tot)}` : '';
  const apply = () => {
    if (bad) { setErr(bad); document.getElementById('km-x')?.focus(); return; }
    if (!km.w) { setErr('Chọn lý do KM'); return; }
    pos.guard(`KM ${nm}: −${fmt(v)}đ (${km.w})`, (tok, by) => { pos.lineAny(l.key, (y) => { y.km = { ...km, ap: tok, by }; }); onClose(); }, undefined, 'km');
  };
  const drop = () => { pos.lineAny(l.key, (y) => { y.km = undefined; }); onClose(); };
  const chip = (on: boolean) => `btn sm max-sm:min-h-11 ${on ? 'pri' : ''}`;
  return <Modal ce size="sm" title={`KM: ${nm} (${l.qty} × ${fmt(tot / l.qty)})`} onClose={onClose} footer={<>
    {o && <button className="btn mr-auto max-sm:min-h-11" data-testid="km-drop" onClick={drop}>Bỏ KM dòng</button>}
    <button className="btn max-sm:min-h-11" onClick={onClose}>Huỷ</button>
    <button className="btn pri max-sm:min-h-11" data-testid="km-ok" onClick={apply}>{pos.can('km') ? 'Áp' : 'Duyệt PIN & áp'} (Enter)</button></>}>
    <form className="flex flex-col gap-2.5 text-[13px]" data-testid="km-box" onSubmit={(e) => { e.preventDefault(); apply(); }}>
      <div role="group" aria-label="Kiểu KM" className="flex flex-wrap gap-1.5">
        {KS.map(([id, t]) => <button key={id} type="button" className={chip(k === id)} aria-pressed={k === id} data-kmk={id} onClick={() => { setK(id); setErr(''); if (id !== 'all' && x == null) setX(id === 'n' ? 1 : null); }}>{t}</button>)}</div>
      {k !== 'all' && <label className="flex flex-wrap items-center gap-2"><span className="w-24 text-muted">{k === 'n' ? 'Tặng số cái' : k === 'pct' ? 'Giảm %' : 'Giảm (đ)'}</span>
        <NumInput id="km-x" money={k === 'vnd'} value={x} className="fld !w-28 text-right num" aria-label="Số KM" onCommit={(z) => { setX(z); setErr(''); }} /></label>}
      <p className="m-0 num" data-testid="km-v" role="status">KM <b>−{fmt(v)}</b> · dòng còn <b>{fmt(tot - v)}</b> <span className="text-muted">(giá bán giữ {fmt(tot)})</span></p>
      <div role="group" aria-label="Lý do" className="flex flex-wrap items-center gap-1.5"><span className="w-24 text-muted">Lý do *</span>
        {KM_W.map((t) => <button key={t} type="button" className={chip(w === t)} aria-pressed={w === t} data-kmw={t} onClick={() => { setW(t); setErr(''); }}>{t}</button>)}
        <button type="button" className={chip(w === 'x')} aria-pressed={w === 'x'} data-kmw="x" onClick={() => { setW('x'); setTimeout(() => document.getElementById('km-wx')?.focus(), 0); }}>Khác…</button>
        {w === 'x' && <input id="km-wx" className="fld !w-48 max-w-full" maxLength={40} placeholder="Lý do khác" aria-label="Lý do khác" value={wx} onChange={(e) => setWx(e.target.value)} />}</div>
      <label className="flex flex-wrap items-center gap-2"><span className="w-24 text-muted">Ghi chú</span>
        <input className="fld flex-1 min-w-0" maxLength={120} placeholder="(không bắt buộc)" value={n} onChange={(e) => setN(e.target.value)} /></label>
      {err && <p className="m-0 text-danger font-semibold" role="alert" data-testid="km-err">{err}</p>}
      <p className="m-0 text-[11.5px] text-muted">Giá vừa bán, giá cũ của khách giữ theo giá bán; KM không hỏi giá sàn. KM in trên bill, phiếu soạn ghi hàng tặng.</p>
      <button type="submit" hidden />
    </form>
  </Modal>;
}
