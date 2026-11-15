/* Lát E · E-6 (wireframe pos.html openCLed, "đồng ý T-1…T-6"): sổ nợ khách theo ngày chứng từ, mở từ thẻ khách (Alt+A, Chủ / Người nhà).
   Kỳ: Từ lần chốt (mặc định khi đã chốt) · Tháng này · 3 tháng · Năm · Tất cả · Từ … đến …; cảnh báo lệch sau chốt; lịch sử chốt (in lại);
   In đối chiếu kỳ đang xem (Alt+I) · Đối chiếu & chốt (Alt+R, hộp chung với NCC). */
import { MoreList } from '../ui/MoreList';
import { Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiErr } from '../lib/api';
import { fmt } from '../lib/pricing';
import { dmy, offIso } from '../lib/pur';
import { day, drift, full, rcnDoc, rName, sum, type Rcn, type RState } from '../lib/recon';
import { Modal } from '../ui/Modal';
import { PrintModal, type PrintDoc } from '../ui/Print';
import { RcnModal } from './RcnModal';
import { usePos } from './usePos';

type K = 'ck' | 'm' | 'q' | 'y' | 'all' | 'c';
const KS: [K, string][] = [['m', 'Tháng này'], ['q', '3 tháng'], ['y', 'Năm'], ['all', 'Tất cả'], ['c', 'Từ … đến …']];

export function CustLedger({ cid, name, phone, onClose, inline }: { cid: string; name: string; phone?: string; onClose?: () => void; inline?: boolean /* DT-1: tab Công nợ của hồ sơ khách */ }) {
  const pos = usePos(), [st, setSt] = useState<RState | null>(null), [k0, setK] = useState<K | ''>(''), [cf, setCf] = useState(''), [ct, setCt] = useState('');
  const [rcn, setRcn] = useState(false), [prt, setPrt] = useState<PrintDoc | null>(null), [rv, setRv] = useState(0);
  useEffect(() => { pos.rcnGet('kh', cid).then(setSt, (e) => pos.toast('Chưa tải được sổ nợ: ' + (e instanceof ApiErr ? e.message : String(e)))); }, [cid, rv]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = st?.list[0] ?? null, k: K = k0 === 'ck' && !last ? 'all' : k0 || (last ? 'ck' : 'all'), d = new Date(), today = offIso(0);
  const from = k === 'ck' && last ? day(last.to, 1) : k === 'm' ? offIso(1 - d.getDate()) : k === 'q' ? offIso(-90) : k === 'y' ? `${d.getFullYear()}-01-01` : k === 'c' ? cf || null : null;
  const to = k === 'c' && ct ? ct : today, led = st && sum(st.rows, from, to, k === 'ck' ? last : null), dr = st && drift(st.rows, last);
  const doc = (c?: Rcn) => rcnDoc({ kind: 'kh', name, phone, rows: st!.rows, last: k === 'ck' ? last : null }, c ? c.from : from, c ? c.to : to, c);
  const foot = <><button className="btn mr-auto" data-k="i" title="Alt+I" data-testid="cl-print" disabled={!st} onClick={() => setPrt(doc())}><Printer />In đối chiếu kỳ đang xem</button>
        <button className="btn pri" data-k="r" title="Alt+R" data-testid="cl-rcn" onClick={() => setRcn(true)}>✓ Đối chiếu & chốt</button></>;
  const body = <>
      <div data-testid="cled" className="text-[12.5px] flex flex-col gap-2">
        <p className="text-[11.5px] text-muted m-0">Theo ngày chứng từ (ngày lập; phiếu điều chỉnh theo ngày trên phiếu).</p>
        {dr && <div className="alert warn" data-testid="rcn-drift" role="alert"><span><b>Lệch biên bản chốt {dr.c.no} (đến {full(dr.c.to)}):</b> đã chốt {fmt(dr.c.amt)}đ, sổ hiện tính {fmt(dr.cur)}đ. Chứng từ ghi sau chốt có ngày trong kỳ đã chốt vào kỳ sau với nhãn "ghi sau chốt".</span></div>}
        <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Kỳ" data-testid="cl-k">
          {[...(last ? [['ck', 'Từ lần chốt ' + dmy(last.to)] as [K, string]] : []), ...KS].map(([x, n]) => <button key={x} role="radio" aria-checked={k === x} data-lk={x} className={`btn sm ${k === x ? 'pri' : ''}`} onClick={() => setK(x)}>{n}</button>)}
          {k === 'c' && <>
            <label className="text-[12px] inline-flex items-center gap-1">Từ <input type="date" id="cl-f" className="fld !h-8 !w-auto" max={today} value={cf} onChange={(e) => setCf(e.target.value)} /></label>
            <label className="text-[12px] inline-flex items-center gap-1">đến <input type="date" id="cl-t" className="fld !h-8 !w-auto" max={today} value={ct} onChange={(e) => setCt(e.target.value)} /></label></>}
        </div>
        {!led ? <span className="text-muted">Đang tải sổ…</span> : <div className="overflow-x-auto"><table className="w-full border-collapse" data-testid="cl"><thead><tr className="border-b border-line text-[11.5px] text-muted">
          <th className="text-left py-1 px-1.5 font-medium">Ngày</th><th className="text-left px-1.5 font-medium">Chứng từ</th><th className="text-right px-1.5 font-medium">Tăng</th><th className="text-right px-1.5 font-medium">Giảm</th><th className="text-right px-1.5 font-medium">Còn nợ</th></tr></thead>
          <tbody>
            {from && <tr className="border-b border-line" data-testid="cl-head"><td colSpan={4} className="py-1.5 px-1.5"><b>Nợ đầu kỳ</b> <span className="text-muted">{k === 'ck' && last ? `(theo biên bản ${last.no} chốt đến ${full(last.to)})` : `(trước ${dmy(from)})`}</span></td><td className="text-right num px-1.5"><b>{fmt(led.head)}</b></td></tr>}
            {led.rows.map((x, i) => <tr key={x.ref + i} className={`border-b border-line align-top ${x.late ? 'clash' : ''}`} data-ref={x.ref} data-lt={x.k} data-late={x.late ? 1 : undefined}>
              <td className="py-1.5 px-1.5">{x.d ? dmy(x.d) : '—'}</td><td className="px-1.5">{rName(x, 'kh')}{(x.late || x.why) && <span className="block text-[11px] text-muted">{[x.late && 'ghi sau chốt', x.why].filter(Boolean).join(' · ')}</span>}</td>
              <td className="text-right num px-1.5">{x.inc ? fmt(x.inc) : ''}</td><td className="text-right num px-1.5">{x.dec ? fmt(x.dec) : ''}</td><td className="text-right num px-1.5">{fmt(x.bal ?? 0)}</td></tr>)}
            {!led.rows.length && <tr><td colSpan={5} className="py-2 text-muted">Không có chứng từ trong kỳ</td></tr>}
            <tr data-testid="cl-end"><td colSpan={4} className="py-1.5 px-1.5"><b>Nợ cuối kỳ</b></td><td className="text-right num px-1.5"><b>{fmt(led.end)}</b></td></tr>
          </tbody></table></div>}
        <b className="text-[12px]">Lịch sử chốt đối chiếu{st?.list.length ? ` · ${st.list.length}` : ''}</b>
        {st?.list.length ? <div data-testid="rcn-hist" className="flex flex-col"><MoreList key={'rcn' + cid} id="rcn" items={st.list} row={(c) => <div key={c.no} data-bb={c.no} className="flex items-center gap-2 border-b border-line py-1">
          <span className="flex-1">{c.no} · đến {full(c.to)} · <b className="num">{fmt(c.amt)}đ</b> · {c.who} xác nhận · {c.by}{c.note && <span className="block text-[11px] text-muted">{c.note}</span>}</span>
          <button className="btn ghost sm" aria-label={'In lại ' + c.no} onClick={() => setPrt(doc(c))}><Printer /></button></div>} /></div>
          : <span className="text-muted">Chưa chốt lần nào. Đối chiếu xong bấm Đối chiếu & chốt (Alt+R) để lần sau tự đối chiếu tiếp từ ngày chốt.</span>}
      </div>
      {rcn && <RcnModal kind="kh" id={cid} name={name} phone={phone} onClose={() => setRcn(false)} onDone={() => { setK(''); setRv((v) => v + 1); }} />}
      {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
  </>;
  return inline ? <div className="flex flex-col gap-2">{body}<div className="flex flex-wrap gap-1.5">{foot}</div></div>
    : <Modal size="lg" title={<>Sổ nợ · {name}</>} onClose={onClose!} footer={foot}>{body}</Modal>;
}
