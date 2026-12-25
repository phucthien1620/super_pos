/* Hộp Báo giá · Đơn đặt trên POS (Alt+Q · DUYỆT WIREFRAME pos.html renderDocs / docDetail; D2 Gia hạn / Giao đợt mới / Sửa tại chỗ, không chuyển trang).
   Phiên bản, ghi chốt từng dòng, đánh giá khách, in: trang đầy đủ #/bao-gia. */
import { useState } from 'react';
import { quoteRules } from '../data/docs';
import { docCust, depLeft, dm, dmIso, docTot, expired, isOpen, lineName, recvOf, recvTxt, remain, type Doc } from '../lib/docs';
import { fmt } from '../lib/pricing';
import { match } from '../lib/search';
import { BatchModal, CloseOrderModal } from '../docs/DocModals';
import { Status } from '../docs/DocsPage';
import { Modal } from '../ui/Modal';
import { usePos } from './usePos';

const REASONS = quoteRules.reasons;

export function DocsModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), [tab, setTab] = useState<'quote' | 'order'>('quote'), [q, setQ] = useState(''), [sel, setSel] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null), [dlg, setDlg] = useState<{ k: 'batch' | 'close'; no: string } | null>(null);
  const who = (d: Doc) => { const c = docCust(d); return c.name + (d.tel && c.phone ? ' · ' + c.phone : ''); }; /* BGL-3 */
  const of = (k: string) => pos.docs.filter((d) => d.kind === k);
  const shown = of(tab).filter((d) => match(q, `${d.no} ${who(d)} ${d.status} ${d.lines.map(lineName).join(' ')} ${(d.free ?? []).map((x) => x.name).join(' ')}`)).reverse()
    .sort((a, b) => +isOpen(b) - +isOpen(a)); /* đang mở lên trước */
  const d = shown.find((x) => x.no === sel) ?? shown[0];
  const bill = (x: Doc, n?: number) => { onClose(); pos.loadDoc(x, n); };
  const lost = (x: Doc, why: string) => void pos.docAct(x.no, { a: 'result', cq: [...x.lines, ...(x.free ?? [])].map(() => 0), why }).then(() => { setEnd(null); pos.toast(`${x.no}: Không chốt · ${why}`); }, (e) => pos.toast(String(e.message ?? e)));
  return (
    <Modal size="xl" title="Báo giá · Đơn đặt" onClose={onClose} footer={<><a className="btn" href="#/bao-gia" onClick={onClose} title="Phiên bản, ghi nhận chốt từng dòng, đánh giá khách, in phiếu">Trang đầy đủ</a><span className="flex-1" /><button className="btn" onClick={onClose}>Đóng</button></>}>
      <div className="flex gap-1 mb-2" role="tablist">{(['quote', 'order'] as const).map((k) => { const n = of(k).filter(isOpen).length; return (
        <button key={k} role="tab" aria-selected={tab === k} className={`btn ${tab === k ? 'pri' : ''}`} onClick={() => { setTab(k); setSel(null); setEnd(null); }}>{k === 'quote' ? 'Báo giá' : 'Đơn đặt'} · <span data-testid={'pd-n-' + k}>{n > 99 ? '99+' : n} mở</span></button>); })}</div>
      <div className="grid gap-3 md:grid-cols-[280px_minmax(0,1fr)]" data-testid="pd">
        <div className="flex flex-col gap-1 min-w-0">
          <input className="fld" id="dq2" aria-label="Tìm phiếu" placeholder="Tìm số phiếu / khách / tên hàng…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="overflow-auto max-h-[55vh] flex flex-col" data-testid="pd-list">
            {!shown.length && <div className="text-center text-muted py-6 text-[12.5px]">{q ? 'Không có phiếu khớp' : <>Chưa có {tab === 'quote' ? 'báo giá' : 'đơn đặt'} nào.<br />Ở giỏ hàng bấm "Lưu báo giá".</>}</div>}
            {shown.map((x) => (
              <button key={x.no} onClick={() => { setSel(x.no); setEnd(null); }} aria-current={d?.no === x.no}
                className={`flex items-start gap-2 text-left px-2 py-1.5 border-b border-line cursor-pointer hover:bg-surface-2 ${d?.no === x.no ? 'bg-primary/8' : ''} ${isOpen(x) ? '' : 'opacity-70'}`}>
                <span className="flex-1 min-w-0 text-[12.5px]"><b>{x.no}</b> · {who(x)}<span className="block text-[11.5px] text-muted">{x.status}{expired(x) ? ' · HẾT HẠN' : x.kind === 'quote' && isOpen(x) ? ' · hạn ' + dm(x.expOff) : ''}{x.dep ? ' · cọc ' + fmt(x.dep) : ''}</span></span>
                <b className="num text-[12.5px]">{fmt(docTot(x))}</b>
              </button>))}
          </div>
        </div>
        {!d ? <div className="text-muted">Chọn một phiếu bên trái</div> : <div className="min-w-0 flex flex-col gap-2 text-[12.5px]" data-testid="pd-detail">
          <div className="flex items-center gap-2 flex-wrap"><b className="text-[17px]">{d.no}</b><Status d={d} /></div>
          <div className="text-muted">Khách <b className="text-fg">{who(d)}</b> · lập {dm(d.madeOff)}{d.kind === 'quote' && isOpen(d) && <> · <span className="whitespace-nowrap">hiệu lực đến <b className="text-fg">{dm(d.expOff)}</b></span></>}</div>
          {expired(d) && <div className="alert warn"><div>Báo giá đã hết hạn: lập bill sẽ <b>tính lại giá hiện tại</b>.</div></div>}
          {d.recv && d.recv.mode !== 'pickup' && <div className="costbox">{recvTxt(recvOf(d))}</div>}
          <div className="overflow-x-auto"><table className="w-full border-collapse"><thead><tr className="text-left text-[11.5px] text-muted border-b border-line"><th className="py-1 font-medium">Hàng</th><th className="font-medium text-right">SL</th>{d.kind === 'order' && <><th className="font-medium text-right">Đã giao</th><th className="font-medium text-right">Còn</th></>}<th className="font-medium text-right">Đơn giá</th><th className="font-medium text-right">Thành tiền</th></tr></thead>
            <tbody>{d.lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1">{lineName(l)}</td><td className="text-right num">{l.qty} {l.unit}</td>{d.kind === 'order' && <><td className="text-right num">{l.dq ?? 0}</td><td className="text-right num font-bold">{remain(l)}</td></>}<td className="text-right num">{fmt(l.price)}</td><td className="text-right num">{fmt(Math.round(l.price * l.qty))}</td></tr>)}
              {(d.free ?? []).map((l, i) => <tr key={'f' + i} className="border-b border-line"><td className="py-1">{l.name} <span className="tag">hàng tự do</span></td><td className="text-right num">{l.qty} {l.unit}</td>{d.kind === 'order' && <><td /><td /></>}<td className="text-right num">{fmt(l.price)}</td><td className="text-right num">{fmt(Math.round(l.price * l.qty))}</td></tr>)}</tbody></table></div>
          <div className="text-right"><b className="text-[16px] num">Tổng {fmt(docTot(d))}đ</b>{!!d.dep && <div className="text-[11.5px] text-muted">Cọc {fmt(d.dep)}đ{d.depM && ` (${d.depM})`} · đã trừ bill / xử lý {fmt(d.depUsed ?? 0)} · còn {fmt(depLeft(d))}đ</div>}</div>
          {d.note && <div className="text-[12px] text-muted">Ghi chú: {d.note}</div>}
          {d.why && <div className="text-[12px] text-muted">Kết quả / xử lý: {d.why}</div>}
          {d.kind === 'order' && !!d.batches?.length && <div className="rounded-lg border border-line p-2"><b className="text-[12px]">Các lần giao</b>{d.batches.map((b) => <div key={b.n} className="flex items-center gap-1.5 mt-1 text-[12px]">
            <span className="flex-1">Lần {b.n} · {b.st}{b.due && ` · hẹn ${dmIso(b.due)}`}{b.bill && ` · bill ${b.bill}`}: {b.lines.map((x) => `${lineName(d.lines[x.i])} × ${x.qty}`).join(', ')}</span>
            {b.st !== 'Đã giao' && isOpen(d) && <button className="btn sm pri" onClick={() => bill(d, b.n)}>Lập bill lần {b.n}</button>}</div>)}</div>}
          {d.status === 'Hoàn tất' && depLeft(d) > 0 && <div className="alert warn"><div className="flex-1">Đơn đã giao đủ, cọc còn dư <b className="num">{fmt(depLeft(d))}đ</b></div><button className="btn sm pri" id="dd-coc" onClick={() => setDlg({ k: 'close', no: d.no })}>Xử lý cọc dư…</button></div>}
          {isOpen(d) && <div className="flex flex-wrap gap-1.5" data-testid="pd-acts">
            <button className="btn pri" onClick={() => bill(d)}>{d.kind === 'quote' ? 'Khách chốt: lập bill' : `Lập bill ${d.lines.some((l) => l.dq) ? 'phần còn lại' : 'toàn bộ'}`}</button>
            <button className="btn" onClick={() => (d.kind === 'quote' ? setEnd(d.no) : setDlg({ k: 'close', no: d.no }))}>{d.kind === 'quote' ? 'Không chốt…' : d.lines.some((l) => l.dq) ? 'Chốt thiếu…' : 'Huỷ đơn…'}</button>
            {d.kind === 'quote' ? <button className="btn" id="dd-ext" onClick={() => void pos.docAct(d.no, { a: 'extend' }).then((r) => pos.toast(`${d.no} gia hạn đến ${dm(r.doc.expOff)}`))}>Gia hạn +{quoteRules.validDays} ngày</button>
              : <button className="btn" id="dd-ship" onClick={() => setDlg({ k: 'batch', no: d.no })}>Giao / lấy lần này</button>}
            <button className="btn" id="dd-edit" onClick={() => { onClose(); pos.posEdit(d.no); }}>{d.kind === 'quote' ? 'Sửa trong giỏ' : 'Khách sửa đơn'}</button>
          </div>}
          {end === d.no && <div className="alert warn"><div><b>Lý do không chốt (bắt buộc):</b><div className="flex flex-wrap gap-1 mt-1">{REASONS.map((r) => <button key={r} className="btn sm" onClick={() => lost(d, r)}>{r}</button>)}</div></div></div>}
        </div>}
      </div>
      {dlg?.k === 'batch' && <BatchModal no={dlg.no} onClose={() => setDlg(null)} onBill={onClose} />}
      {dlg?.k === 'close' && <CloseOrderModal no={dlg.no} onClose={() => setDlg(null)} />}
    </Modal>
  );
}
