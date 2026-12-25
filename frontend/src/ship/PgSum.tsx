/* PG-S1 (DUYỆT WIREFRAME hen-pg.html W3): phiếu giao đã Sửa đơn → Xem HĐ mở "Đơn PG… sau sửa": hàng đang giao (máy chủ gộp gốc − bớt + thêm, ghi HĐ nguồn),
   tiền hàng · phí giao · đã trả · CÒN THU KHI GIAO (số trên phiếu giao) · nút mở từng HĐ · In đơn sau sửa. Phiếu chưa sửa: mở HĐ gốc như cũ (ShowHd). */
import { useState } from 'react';
import { fmt } from '../lib/pricing';
import { feeIn } from '../pos/prdocs';
import { InvModal } from '../pos/HistModal';
import { usePos } from '../pos/usePos';
import { Modal } from '../ui/Modal';
import { PrintModal, type PrintDoc } from '../ui/Print';
import type { Ship } from './ShipPage';

const srcOf = (s: Ship, l: Ship['lines'][number]) => { const h = (l.k ?? '').split(':')[0] || s.hd;
  return h === s.hd ? h + (l.q0 != null && l.q0 > l.qty ? ` · bớt ${+(l.q0 - l.qty).toFixed(3)}` : '') : 'thêm · ' + h; };
const sumOf = (s: Ship) => { const hang = s.lines.reduce((a, l) => a + Math.round(l.qty * (l.price ?? 0)), 0), fee = feeIn(s.fee, s.feeBy);
  const need = s.need ?? s.cod, paid = hang + fee - need; /* phần chênh = đã trả + giảm giá cả bill (cộng các HĐ) → các dòng cộng đúng số còn thu */
  return { hang, fee, paid, need, pl: paid === (s.paid ?? 0) ? 'Đã trả' : paid < 0 ? 'Cộng thêm' : 'Đã trả · giảm giá' }; };
const sumDoc = (s: Ship): PrintDoc => { const t = sumOf(s);
  return { type: 'Đơn sau sửa', title: 'ĐƠN HÀNG SAU SỬA', no: s.no, date: new Date().toLocaleDateString('vi-VN'), def: 'A5', opts: ['store'],
    parties: [['Khách', s.name + (s.phone ? ' · ' + s.phone : '')], ['Chứng từ', [s.hd, ...(s.more ?? [])].join(', ')]],
    cols: [{ k: 'n', t: 'Hàng', main: true }, { k: 'q', t: 'SL', r: true }, { k: 'p', t: 'Đơn giá', r: true }, { k: 'a', t: 'Tiền', r: true }],
    lines: s.lines.map((l) => ({ n: l.name, sub: srcOf(s, l), q: `${l.qty} ${l.unit}`, p: fmt(l.price ?? 0), a: fmt(Math.round(l.qty * (l.price ?? 0))) })),
    totals: [['Tiền hàng', t.hang], ...(t.fee ? [['Phí giao', t.fee] as [string, number]] : []), ...(t.paid ? [[t.pl, -t.paid] as [string, number]] : []), [t.need ? 'CÒN THU KHI GIAO' : 'Đã thanh toán', t.need || 'không thu tiền', 'big']] };
};

/* Xem HĐ của phiếu giao: có Sửa đơn → hộp gộp; không → HĐ gốc */
export function ShowHd({ s, onClose }: { s: Ship; onClose: () => void }) {
  return s.more?.length ? <PgSum s={s} onClose={onClose} /> : <InvModal no={s.hd} onClose={onClose} />;
}

function PgSum({ s, onClose }: { s: Ship; onClose: () => void }) {
  const pos = usePos(), t = sumOf(s), [inv, setInv] = useState(''), [prt, setPrt] = useState<PrintDoc | null>(null);
  const Row = ({ k, v, big }: { k: string; v: string; big?: boolean }) => <div className={`flex justify-between gap-2 ${big ? 'border-t-2 border-fg mt-1 pt-1 text-[16px] font-bold' : 'text-[13px]'}`}><span>{k}</span><b className="num whitespace-nowrap">{v}</b></div>;
  return <Modal size="md" fit title={`Đơn ${s.no} sau sửa · ${s.name}`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn pri" id="pgs-prt" onClick={() => setPrt(sumDoc(s))}>In đơn sau sửa</button></>}>
    <div className="flex flex-col gap-2 min-w-0" data-testid="pg-sum">
      <table className="w-full table-fixed text-[12.5px] border-collapse">
        <thead><tr className="text-muted text-left border-b border-fg"><th className="font-medium p-1">Hàng</th><th className="font-medium p-1 text-right w-[72px]">SL</th>
          <th className="font-medium p-1 text-right w-[84px] max-sm:hidden">Đơn giá</th><th className="font-medium p-1 text-right w-[92px]">Tiền</th></tr></thead>
        <tbody>{s.lines.map((l, i) => <tr key={l.k ?? i} className="border-b border-line align-top" data-k={l.k}>
          <td className="p-1 break-words min-w-0">{l.name}<div className="text-[11px] text-muted" data-testid="pgs-src">{srcOf(s, l)}</div></td>
          <td className="p-1 text-right num">{l.qty} {l.unit}</td><td className="p-1 text-right num max-sm:hidden">{fmt(l.price ?? 0)}</td>
          <td className="p-1 text-right num">{fmt(Math.round(l.qty * (l.price ?? 0)))}</td></tr>)}</tbody>
      </table>
      {s.n > s.lines.length && <span className="text-[11.5px] text-muted">Còn {s.n - s.lines.length} dòng nữa: xem từng HĐ bên dưới</span>}
      <div data-testid="pgs-tot"><Row k="Tiền hàng" v={fmt(t.hang)} />{t.fee > 0 && <Row k="Phí giao (khách chịu)" v={fmt(t.fee)} />}{t.paid !== 0 && <Row k={t.pl} v={(t.paid > 0 ? '−' : '+') + fmt(Math.abs(t.paid))} />}
        <Row big k={t.need ? 'CÒN THU KHI GIAO' : 'Đã thanh toán'} v={t.need ? fmt(t.need) + 'đ' : 'không thu tiền'} /></div>
      <div className="flex flex-wrap items-center gap-1.5"><span className="text-[11.5px] text-muted">Các HĐ:</span>
        {[s.hd, ...(s.more ?? [])].map((h, i) => <button key={h} className="btn sm max-sm:!min-h-11" data-hd={h} onClick={() => setInv(h)}>{h} · {i ? 'sửa đơn' : 'gốc'}</button>)}</div>
    </div>
    {inv && <InvModal no={inv} onClose={() => setInv('')} />}
    {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
  </Modal>;
}
