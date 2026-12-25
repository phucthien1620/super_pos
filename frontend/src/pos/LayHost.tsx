/* LS-1 ("đồng ý" 2026-11-23, wireframe ls-1.html W3 · W4): khách đến — quét tem (hoặc gõ PG123) ở ô tìm POS → hộp "Khách lấy hàng":
   SĐT đầy đủ để hỏi lại · món · kiện · để ở · người soạn · người được lấy hộ (NL-1) · còn thu (tiền mặt / CK / ghi nợ khi có hạn mức) · người nhận · đủ kiện ·
   gói khác của cùng khách (Giao chung) · In lại tem. ĐÃ GIAO KHÁCH = máy chủ thao tác "tl" (thu vào sổ quỹ "Thu khi khách lấy", phiếu → Xong, ghi người nhận).
   Tem đã giao / phiếu giao tận nơi → báo, không giao. */
import { sure } from '../ui/Sure';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { customers, store } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import type { Ship } from '../ship/ShipPage';
import { veScan } from '../ship/VeHost';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { lsAmt, lsHd, lsPrint, lyHd, setLyHd } from './lsTem';
import { usePos } from './usePos';

/* "pg123" / "PG000123" → "PG000123"; không phải số phiếu giao → '' */
export const pgNo = (q: string) => { const m = /^PG0*(\d{1,8})$/i.exec(q.trim()); return m ? 'PG' + m[1].padStart(6, '0') : ''; };
const dmt = (iso?: string) => { if (!iso) return ''; const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export function LayHost() {
  const pos = usePos(), [s, setS] = useState<Ship | null>(null), [more, setMore] = useState<Ship[]>([]);
  useEffect(() => {
    const f = (e: Event) => {
      const no = pgNo(String((e as CustomEvent).detail ?? ''));
      if (!no) return;
      if (MOCK) { pos.toast('Quét tem chờ lấy cần máy chủ (bản thật)'); return; }
      void api.get<Ship>('sales/ships?no=' + no).then((x) => {
        if (x.how !== 'lay') { veScan(x); return; } /* GN-9: phiếu giao tận nơi / gửi xe → hộp Người giao về */
        if (x.st !== 'cho') { const l = [...x.log].reverse().find((y) => y.st === x.st); pos.toast(`${x.no} ${x.st === 'huy' ? 'đã huỷ' : 'đã giao'} ${dmt(l?.at)}${x.nhan ? ' cho ' + x.nhan : ''}${l?.by ? ' (' + l.by + ')' : ''} · không giao lần nữa`); return; }
        setS(x);
        void api.get<{ ships: Ship[] }>('sales/ships?days=1').then((r) => setMore(r.ships.filter((y) => y.how === 'lay' && y.st === 'cho' && y.no !== x.no && ((x.cid && y.cid === x.cid) || (!x.cid && y.phone && y.phone === x.phone)))), () => setMore([]));
      }, (er) => pos.toast('Không thấy ' + no + ': ' + (er instanceof Error ? er.message : String(er))));
    };
    addEventListener('ls-scan', f); return () => removeEventListener('ls-scan', f);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return s ? <LayModal s={s} more={more} onClose={() => { setS(null); setMore([]); }} /> : null;
}

function LayModal({ s, more, onClose }: { s: Ship; more: Ship[]; onClose: () => void }) {
  const pos = usePos(), qc = useQueryClient(), c = customers.find((x) => x.id === s.cid);
  const [pay, setPay] = useState<'cash' | 'ck' | 'debt'>('cash'), [given, setGiven] = useState<number | null>(null), [nhan, setNhan] = useState(s.name);
  const [hdp, setHdp] = useState(lyHd), [all, setAll] = useState(true), [with_, setWith] = useState<string[]>([]), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const pick = [s, ...more.filter((x) => with_.includes(x.no))], left = pick.reduce((t, x) => t + (x.need ?? x.cod), 0), kien = pick.reduce((t, x) => t + (x.kien ?? 1), 0);
  const canDebt = !!c && c.limit > 0, helpers = (c?.pick?.ls ?? []).filter((x) => !x.off);
  const soan = s.log[0];
  const go = async () => {
    if (busy) return;
    if (!nhan.trim()) { setErr('Ghi người nhận'); document.getElementById('ly-nhan')?.focus(); return; }
    if (!all && !await sure(`Giao thiếu kiện (đơn có ${kien} kiện)?`, { d: 'Máy ghi "giao thiếu kiện" vào người nhận.', ok: 'Giao thiếu kiện', no: 'Kiểm lại' })) return;
    setBusy(true); setErr('');
    try {
      const done: Ship[] = [];
      for (const x of pick) { const r = await api.post<{ ships?: Ship[] }>('sales/ships', { no: x.no, do: 'tl', pay, nhan: nhan.trim() + (all ? '' : ' · giao thiếu kiện') }); done.push(r.ships?.find((y) => y.no === x.no) ?? x); }
      if (hdp) for (const x of done) void lsHd(x, pos.toast).then((m) => m && pos.toast(m)); /* HĐ-LS: in HĐ sau khi giao (ghi đã thu khi lấy) */
      void qc.invalidateQueries({ queryKey: ['ships'] }); void qc.invalidateQueries({ queryKey: ['ships-rem'] });
      pos.toast(`Đã giao ${pick.map((x) => x.no).join(', ')} cho ${nhan.trim()}${left ? ` · thu ${fmt(left)}đ ${pay === 'cash' ? 'tiền mặt' : pay === 'ck' ? 'CK' : '(ghi nợ)'}` : ''}`);
      onClose();
    } catch (e) { setErr('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))); setBusy(false); }
  };
  const chg = pay === 'cash' && given != null ? given - left : 0;
  return (
    <Modal ce size="md" title={`Khách lấy hàng · ${s.no} · ${s.hd}`} onClose={onClose}
      footer={<><button className="btn mr-auto" data-testid="ly-tem" onClick={() => void lsPrint({ no: s.no, name: s.name, phone: s.phone, k: s.kien ?? 1, left: s.need ?? s.cod, slot: s.slot, by: soan?.by ?? store.user, at: s.at }, lsAmt(), pos.toast)}>In lại tem</button>
        <button className="btn" data-testid="ly-hdp" title="In HĐ ngay (ghi còn thu khi lấy)" onClick={() => void lsHd(s, pos.toast).then((m) => m && pos.toast(m))}>In HĐ</button>
        <label className="inline-flex items-center gap-1.5 min-h-9 cursor-pointer text-[12.5px]"><input type="checkbox" className="size-4" data-testid="ly-hd" checked={hdp} onChange={(e) => { setHdp(e.target.checked); setLyHd(e.target.checked); }} />In HĐ khi giao</label>
        <button className="btn pri xl" id="ly-ok" data-testid="ly-ok" disabled={busy} aria-busy={busy} onClick={() => void go()}>ĐÃ GIAO KHÁCH{left ? ' · thu ' + fmt(left) : ''} <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button></>}>
      <div className="flex flex-col gap-2 text-[12.5px]" data-testid="ly" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void go(); } }}>
        <div className="rounded-lg border border-dashed border-line bg-surface-2 p-2 break-words" data-testid="ly-who">
          <b>{s.name}</b> · <b className="num">{s.phone || 'không SĐT'}</b> <span className="text-muted">(hỏi lại khách)</span><br />
          {s.kien ?? 1} kiện{s.slot ? ' · ' + s.slot : ''} · {soan ? `${soan.by} soạn ${dmt(soan.at)}` : ''}
          {helpers.length > 0 && <><br />Người được lấy hộ: {helpers.map((x) => x.n + (x.g ? ` (${x.g})` : '')).join(' · ')}</>}
        </div>
        <div className="max-h-40 overflow-y-auto border-t border-line" data-testid="ly-lines">{s.lines.map((l, i) => <div key={i} className="flex justify-between gap-2 py-1 border-b border-dashed border-line"><span className="min-w-0 break-words">{l.name} · {l.qty} {l.unit}</span>{l.price != null && <span className="num whitespace-nowrap">{fmt(l.price * l.qty)}</span>}</div>)}</div>
        {more.length > 0 && <div className="alert warn !block" data-testid="ly-more">{s.name} còn {more.length} gói khác chờ lấy:{more.map((x) => <label key={x.no} className="flex items-center gap-2 mt-1 min-h-8 cursor-pointer">
          <input type="checkbox" className="size-4" checked={with_.includes(x.no)} onChange={(e) => setWith(e.target.checked ? [...with_, x.no] : with_.filter((y) => y !== x.no))} />
          <span><b>{x.no}</b> · {x.kien ?? 1} kiện · {(x.need ?? x.cod) ? 'còn thu ' + fmt(x.need ?? x.cod) : 'ĐÃ TT'}{x.slot ? ' · ' + x.slot : ''} · Giao chung</span></label>)}</div>}
        <div className="rounded-lg border-2 border-line p-2 flex flex-col gap-1.5" data-testid="ly-pay">
          <div className="flex justify-between items-baseline"><b>{left ? 'CÒN THU' : 'ĐÃ THANH TOÁN'}</b><b className="num text-[24px]" data-testid="ly-left">{fmt(left)}đ</b></div>
          {left > 0 && <><div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Thu bằng">{([['cash', 'Tiền mặt'], ['ck', 'Chuyển khoản'], ...(canDebt ? [['debt', 'Ghi nợ']] : [])] as [typeof pay, string][]).map(([k, t]) =>
            <button key={k} type="button" role="radio" aria-checked={pay === k} data-pay={k} className={`btn sm ${pay === k ? 'pri' : ''}`} onClick={() => setPay(k)}>{t}</button>)}</div>
            {pay === 'cash' && <label className="flex items-center justify-between gap-2">Khách đưa<NumInput id="ly-given" money className="fld !h-9 !w-36 text-right num" placeholder={fmt(left)} value={given} onCommit={setGiven} live={setGiven} /></label>}
            {chg > 0 && <div className="flex justify-between"><span>Thối lại</span><b className="num" data-testid="ly-chg">{fmt(chg)}</b></div>}
            {pay === 'cash' && chg < 0 && <div className="text-danger text-[12px] font-semibold">Khách đưa thiếu {fmt(-chg)}đ</div>}</>}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-0.5 flex-[1_1_200px] min-w-0"><span className="text-[11.5px] text-muted">Người nhận</span><input id="ly-nhan" className="fld" value={nhan} maxLength={100} onChange={(e) => setNhan(e.target.value)} /></label>
          <label className="inline-flex items-center gap-1.5 min-h-9 cursor-pointer"><input type="checkbox" id="ly-all" className="size-4" checked={all} onChange={(e) => setAll(e.target.checked)} />Đủ {kien} kiện</label>
        </div>
        {err && <div className="alert bad" role="alert" data-testid="ly-err">{err}</div>}
      </div>
    </Modal>
  );
}
