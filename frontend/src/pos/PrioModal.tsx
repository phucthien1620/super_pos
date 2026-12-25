/* UT-1 W3 (DUYỆT WIREFRAME ut-1.html): hộp cắm cờ ưu tiên bán — áp cả hàng / chọn loại (một hàng nhiều loại), lời gợi ý ≤ 120 chữ, ngày tự gỡ.
   Mở từ Alt+I (POS), hồ sơ hàng, bảng Sản phẩm (nhiều hàng = cả hàng). Máy chủ kiểm quyền Chủ / Người nhà. */
import { useState } from 'react';
import type { Product } from '../lib/types';
import { K, Modal } from '../ui/Modal';
import { vn } from '../lib/variant';
import { vkeys } from '../lib/items';
import { offIso } from '../lib/pur';
import { fmtD, prioSave } from '../lib/prio';

export function PrioModal({ ps, onClose, onDone }: { ps: Product[]; onClose: () => void; onDone: (msg: string) => void }) {
  const one = ps.length === 1 ? ps[0] : null, ks = one?.variants ? vkeys(one) : [], pr = one?.prio;
  const [pick, setPick] = useState<'all' | 'vs'>(pr?.vs?.length ? 'vs' : 'all'), [vs, setVs] = useState<string[]>(pr?.vs ?? []);
  const [why, setWhy] = useState(pr?.why ?? ''), [until, setUntil] = useState(pr?.until ?? ''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const bad = pick === 'vs' && !vs.length;
  const go = async () => {
    if (busy || bad) return;
    setBusy(true); setErr('');
    try {
      await prioSave(ps.map((p) => p.id), true, { ...(pick === 'vs' ? { vs } : {}), why: why.trim(), until });
      onDone(`Đã cắm cờ ${one ? one.name : ps.length + ' hàng'}${pick === 'vs' ? ' · ' + vs.map((k) => vn(one!, k)).join(', ') : ''}${until ? ' · tự gỡ ' + fmtD(until) : ''}`);
    } catch (e) { setErr(String((e as Error).message ?? e)); setBusy(false); }
  };
  return <Modal fit size="sm" title={`Ưu tiên bán · ${one ? one.name : ps.length + ' hàng'}`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ<K>Esc</K></button><button className="btn pri" id="ut-ok" disabled={busy || bad} onClick={() => void go()}>{busy ? 'Đang lưu…' : pr ? 'LƯU CỜ · Enter' : 'CẮM CỜ · Enter'}</button></>}>
    <div data-testid="ut-box" onKeyDown={(e) => { if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); void go(); } }}>
      {ks.length > 1 && <>
        <span className="lbl">Áp cho</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Áp cho">{([['all', 'Cả hàng'], ['vs', 'Chọn loại']] as const).map(([k, t]) =>
          <label key={k} className="flex items-center gap-1.5 min-h-11 px-2 rounded-md border border-line cursor-pointer"><input type="radio" name="ut-ap" id={'ut-' + k} checked={pick === k} onChange={() => setPick(k)} />{t}</label>)}</div>
        {pick === 'vs' && <div className="flex flex-wrap gap-1.5 mt-1.5 max-h-48 overflow-y-auto" role="group" aria-label="Chọn loại" data-testid="ut-vs">{ks.map((k) =>
          <label key={k} className="flex items-center gap-1.5 min-h-11 px-2 rounded-md border border-line cursor-pointer"><input type="checkbox" data-k={k} checked={vs.includes(k)} onChange={(e) => setVs((x) => (e.target.checked ? [...x, k] : x.filter((y) => y !== k)))} />{vn(one!, k)}</label>)}</div>}
        {bad && <p className="text-[12px] text-danger mt-1 mb-0" role="alert">Chọn ít nhất một loại.</p>}
      </>}
      <label className="lbl mt-2" htmlFor="ut-why">Lời gợi ý cho người bán (tuỳ chọn, tối đa 120 chữ)</label>
      <input className="fld" id="ut-why" autoFocus maxLength={120} placeholder="VD tồn lâu, mời khách thay cho hãng khác" value={why} onChange={(e) => setWhy(e.target.value)} />
      <label className="lbl mt-2" htmlFor="ut-until">Tự gỡ ngày (tuỳ chọn)</label>
      <input className="fld" id="ut-until" type="date" min={offIso(0)} max={offIso(366)} value={until} onChange={(e) => setUntil(e.target.value)} />
      <p className="text-[11.5px] text-muted mt-1.5 mb-0">Dấu tam giác nhỏ ở góc ô hàng (POS, tìm, ô loại, bảng giá). Không in lên bill, báo giá, tem. Lời gợi ý chỉ hiện ở hộp thông tin hàng (Alt+I).</p>
      {err && <p className="text-[12px] text-danger mt-1" role="alert" id="ut-err">{err}</p>}
    </div>
  </Modal>;
}

/* W2: khối "Gợi ý cho người bán" (hộp thông tin hàng) — nhân viên chỉ đọc; Chủ / Người nhà có Sửa cờ / Gỡ cờ / Cắm cờ */
export function PrioNote({ p, mgr, onEdit, onOff }: { p: Product; mgr: boolean; onEdit: () => void; onOff: () => void }) {
  const pr = p.prio;
  if (!pr) return mgr ? <div className="flex justify-end mb-1.5"><button className="btn sm" data-testid="ut-add" onClick={onEdit}>Cắm cờ…</button></div> : null;
  return <div className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 mb-1.5 text-[12.5px] flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0" data-testid="ut-note">
    <span className="flex-[1_1_220px] min-w-0 [overflow-wrap:anywhere]"><b>Gợi ý cho người bán:</b> {pr.why || <span className="text-muted">(không ghi lời gợi ý)</span>}
      <span className="block text-[11.5px] text-muted">Áp cho: {pr.vs?.length ? pr.vs.map((k) => vn(p, k)).join(', ') : 'cả hàng'}{pr.until ? ' · tự gỡ ' + fmtD(pr.until) : ''}{pr.by ? ` · ${pr.by} cắm ${fmtD(pr.at ?? '')}` : ''}</span></span>
    {mgr && <span className="flex gap-1.5 max-sm:basis-full"><button className="btn sm max-sm:flex-1" data-testid="ut-edit" onClick={onEdit}>Sửa cờ…</button><button className="btn sm max-sm:flex-1" data-testid="ut-off" onClick={onOff}>Gỡ cờ</button></span>}
  </div>;
}
