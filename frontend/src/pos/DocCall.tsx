/* BDH-1 C3 (wireframe bdh-1.html W3): ô "Kết quả gọi" trong Việc cần làm cho báo giá / đơn đặt — ghi vào Theo dõi của phiếu.
   Báo giá: Khách lấy (đưa vào giỏ) · Hẹn lại 1/3/7 ngày · Gia hạn · Khách không lấy (lý do → Không chốt) · Không nghe máy (nhắc mai, đếm lần).
   Đơn đặt: Lập bill lần n · Mở đơn (giao / lấy, dời hẹn, huỷ) · Hẹn lại (nhắc lại theo số ngày nhắc của đơn) · Đã báo hàng về · Không nghe máy. */
import { useState } from 'react';
import { quoteRules } from '../data/docs';
import { NOANS } from '../lib/docTask';
import { usePos, type Task } from './usePos';

export function DocCall({ r, onClose, later }: { r: Task; onClose: () => void; later: (r: Task, d: number) => void }) {
  const pos = usePos(), d = pos.docs.find((x) => x.no === r.doc), [lost, setLost] = useState(false), [why, setWhy] = useState(''), [busy, setBusy] = useState(false);
  if (!d) return null;
  const q = d.kind === 'quote';
  const run = (b: Parameters<typeof pos.docAct>[1], t: string, after?: () => void) => {
    setBusy(true);
    void pos.docAct(d.no, b).then(() => { pos.toast(`${d.no}: ${t}`); after?.(); }, (e) => pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e)))).finally(() => setBusy(false));
  };
  const noAns = () => run({ a: 'follow', t: NOANS, ...(q ? { call: 1 } : {}) }, 'ghi gọi không được · nhắc lại ngày mai', () => later(r, 1));
  const open = () => { onClose(); location.hash = '#/bao-gia?sel=' + d.no; };
  const B = (id: string, t: string, fn: () => void, pri = false) => <button key={id} type="button" className={`btn sm ${pri ? 'pri' : ''}`} data-call={id} disabled={busy} onClick={fn}>{t}</button>;
  return (
    <div className="mt-1.5 rounded-lg border border-line bg-surface-2 p-2" data-testid="rem-call-box" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <b className="text-[12px]">Kết quả gọi</b>
      <div className="flex flex-wrap gap-1.5 mt-1">
        {q ? <>
          {B('take', 'Khách lấy · đưa vào giỏ', () => { onClose(); pos.loadDoc(d); }, true)}
          {[1, 3, 7].map((n) => B('re' + n, `Hẹn lại ${n} ngày`, () => run({ a: 'follow', t: 'Gọi khách: hẹn lại', call: n }, `hẹn gọi lại sau ${n} ngày`)))}
          {B('ext', `Gia hạn +${quoteRules.validDays} ngày`, () => run({ a: 'extend' }, `gia hạn thêm ${quoteRules.validDays} ngày`))}
          {B('lost', 'Khách không lấy…', () => setLost(!lost))}
        </> : <>
          {r.bn ? B('bill', `Lập bill lần ${r.bn}`, () => { onClose(); pos.loadDoc(d, r.bn); }, true) : B('open', 'Khách đến lấy / giao · mở đơn', open, true)}
          {r.dw === 'arrived' && B('hv', 'Đã báo khách hàng về', () => run({ a: 'follow', t: 'Đã báo khách hàng về', hv: true }, 'đã báo khách hàng về'))}
          {r.dw === 'stale' && B('snz', `Hẹn lại ${d.remind || 7} ngày`, () => run({ a: 'snooze' }, `nhắc lại sau ${d.remind || 7} ngày`, () => void pos.docAct(d.no, { a: 'follow', t: 'Gọi khách: hẹn lại' })))}
          {B('more', 'Dời hẹn / huỷ đơn · mở đơn', open)}
        </>}
        {B('na', 'Không nghe máy · nhắc mai', noAns)}
      </div>
      {lost && <div className="flex flex-wrap items-center gap-1.5 mt-1.5" data-testid="rem-lost">
        <select className="fld !h-8 !w-auto" aria-label="Lý do khách không lấy" value={why} onChange={(e) => setWhy(e.target.value)}>
          <option value="">Chọn lý do…</option>{quoteRules.reasons.map((x) => <option key={x}>{x}</option>)}</select>
        <button type="button" className="btn sm pri" data-call="lost-ok" disabled={!why || busy} onClick={() => run({ a: 'result', cq: [...d.lines, ...(d.free ?? [])].map(() => 0), why }, `khách không lấy (${why})`)}>Lưu · Không chốt</button>
      </div>}
    </div>
  );
}
