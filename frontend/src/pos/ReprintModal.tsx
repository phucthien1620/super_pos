/* BHI-1 W3 ("đồng ý" 2026-12-01, wireframe phieu-bh.html): "In lại…" HĐ — chọn phiếu (Hoá đơn · Phiếu bảo hành khi còn dòng có BH · Phiếu giao khi HĐ có giao),
   khổ từng phiếu, số bản; Phiếu BH: ghi chú từng dòng sửa chỉ cho lần in này (không đổi HĐ). Nhớ lựa chọn lần trước trên máy này. */
import { useState } from 'react';
import { api, MOCK } from '../lib/api';
import type { RetT } from '../lib/sold';
import type { Invoice } from '../lib/types';
import { warSpan } from '../lib/war';
import { pgDoc } from '../ship/pgDoc';
import type { Ship } from '../ship/ShipPage';
import { Modal } from '../ui/Modal';
import type { Size } from '../ui/Print';
import { invDoc, invSale, invWar, invWarDoc, invWarRows, printDoc } from './prdocs';
import { lineName, usePos } from './usePos';

type K = 'bill' | 'war' | 'ship';
type Pick = Record<K, { on: boolean; size: Size }>;
const KEY = 'spos.reprint', D0: Pick = { bill: { on: true, size: 'K80' }, war: { on: false, size: 'A5' }, ship: { on: false, size: 'K80' } };
const load = (): Pick => { try { return { ...D0, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return D0; } };
const SZ: Record<K, Size[]> = { bill: ['K80', 'A5', 'A4'], war: ['K80', 'A5', 'A4'], ship: ['K80', 'A5'] };

export function ReprintModal({ h, onClose }: { h: Invoice; onClose: () => void }) {
  const pos = usePos();
  const back = h.lines.map((_, i) => pos.rets.filter((r) => r.hd === h.no).reduce((s, r) => s + ((r as RetT).rows ?? []).filter((y) => y.i === i).reduce((a, y) => a + +y.qty, 0), 0));
  const wr = invWarRows(h, back), d0 = invSale(h), has: Record<K, boolean> = { bill: true, war: wr.length > 0, ship: !!h.pg && !MOCK };
  const [pk, setPk] = useState(load), [n, setN] = useState(1), [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<Record<number, string>>(() => Object.fromEntries(wr.map(({ l, i }) => [i, l.bh?.n ?? ''])));
  const on = (k: K) => has[k] && pk[k].on, cnt = (['bill', 'war', 'ship'] as K[]).filter(on).length;
  const up = (k: K, x: Partial<Pick[K]>) => setPk({ ...pk, [k]: { ...pk[k], ...x } });
  const go = async () => {
    if (!cnt || busy) return;
    try { localStorage.setItem(KEY, JSON.stringify(pk)); } catch { /* trình duyệt chặn lưu: lần sau theo mặc định */ }
    setBusy(true);
    const send = (d: Parameters<typeof printDoc>[0], k: K) => printDoc(d, pos.toast, { size: pk[k].size, copies: n, ref: k === 'bill' ? h.no : `${k}-${h.no}` }).then((m) => m && pos.toast(m));
    try {
      if (on('bill')) { const d = invDoc(h); h.pr = true; await send(d, 'bill'); }
      if (on('war')) await send(invWarDoc(h, back, notes), 'war');
      if (on('ship')) await send(pgDoc(await api.get<Ship>('sales/ships?no=' + encodeURIComponent(h.pg!))), 'ship');
      onClose();
    } catch (e) { pos.toast(`Không in được: ${e instanceof Error ? e.message : String(e)}`); setBusy(false); }
  };
  const Row = ({ k, t, hint }: { k: K; t: string; hint: string }) => has[k] ? (
    <div className="flex flex-wrap items-center gap-2 border-t border-line py-1.5">
      <label className="flex-1 min-w-[180px] flex items-center gap-2 min-h-11 sm:min-h-8"><input type="checkbox" id={'rp-' + k} checked={pk[k].on} onChange={(e) => up(k, { on: e.target.checked })} /><b>{t}</b> <span className="text-[11.5px] text-muted">{hint}</span></label>
      <div className="inline-flex flex-wrap gap-1" role="group" aria-label={'Khổ ' + t}>{SZ[k].map((s) => <button key={s} type="button" className={`btn sm max-sm:!h-11 ${pk[k].size === s ? 'pri' : ''}`} aria-pressed={pk[k].size === s} data-testid={`rp-${k}-${s}`} onClick={() => up(k, { size: s })}>{s}</button>)}</div>
    </div>) : null;
  return (
    <Modal ce size="md" title={'In lại · HĐ ' + h.no} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>Huỷ <kbd className="kbd max-sm:hidden">Esc</kbd></button>
      <button className="btn pri flex-1" data-testid="rp-go" disabled={!cnt || busy} aria-busy={busy} onClick={() => void go()}>{cnt ? `In ${cnt} phiếu` : 'Chọn ít nhất 1 phiếu'} <kbd className="kbd max-sm:hidden">Ctrl+Enter</kbd></button></>}>
      <div className="flex flex-col text-[13px] min-w-0" data-testid="rp-box">
        <span className="text-[11.5px] text-muted">Chọn phiếu cần in (nhớ lựa chọn lần trước trên máy này)</span>
        {Row({ k: 'bill', t: 'Hoá đơn (bill khách)', hint: h.pr === false ? 'in bản đầu' : 'BẢN IN LẠI' })}
        {Row({ k: 'war', t: 'Phiếu bảo hành', hint: `${wr.length} dòng có BH` })}
        {on('war') && <div className="flex flex-col gap-1 pl-2 ml-1 border-l-2 border-line mb-1" data-testid="rp-bhn">
          <span className="text-[11.5px] text-muted">Ghi chú BH · sửa ở đây <b>chỉ dùng cho lần in này</b>, không đổi HĐ</span>
          {wr.map(({ l, i, q }) => { const w = invWar(l), sp = warSpan(w, d0), nm = lineName({ pid: l.pid, vid: l.vid, note: l.note });
            return <label key={i} className="grid gap-0.5 min-w-0"><span className="min-w-0 [overflow-wrap:anywhere]"><b>{nm}</b>{q < l.qty && <span className="tag ml-1">đã trả {Math.round((l.qty - q) * 1000) / 1000} · in {q} {l.unit}</span>}{sp?.exp && <span className="tag ml-1">hết hạn</span>}{!l.wty && <span className="tag ml-1">theo hàng hiện tại</span>}
              <span className="block text-[11.5px] text-muted">{sp ? `${sp.text} · ${sp.from} → ${sp.to}` : w}</span></span>
              <input className="fld max-sm:!h-11" maxLength={200} data-testid="rp-n" aria-label={'Ghi chú BH lần in này: ' + nm} placeholder="Ghi chú BH" value={notes[i] ?? ''} onChange={(e) => setNotes({ ...notes, [i]: e.target.value })} /></label>; })}
        </div>}
        {Row({ k: 'ship', t: 'Phiếu giao hàng', hint: h.pg ?? '' })}
        <label className="flex items-center justify-between gap-2 border-t border-line pt-1.5 min-h-11 sm:min-h-8"><b>Số bản</b> <span className="text-[11.5px] text-muted flex-1">mỗi phiếu</span>
          <input className="fld !w-16 text-center max-sm:!h-11" type="number" min={1} max={5} id="rp-n" value={n} onChange={(e) => setN(Math.min(5, Math.max(1, +e.target.value || 1)))} /></label>
      </div>
    </Modal>
  );
}
