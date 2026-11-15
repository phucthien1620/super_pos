/* BH-3 (DUYỆT WIREFRAME 2026-11-01, "đồng ý BH-C3"): In tổng hợp đơn đặt (A5 / A4) — Hàng | Đặt | Đợt 1…n (ngày, số HĐ) | Đã giao | Còn lại;
   tiền: tổng đơn, cọc, tiền hàng từng đợt, cọc đã trừ → CÒN PHẢI THU · CỌC DƯ (đơn còn mở) · PHẢI HOÀN KHÁCH; Đang giao n đợt / HOÀN THÀNH; chỗ ký.
   Chống tràn: A5 tối đa 4 cột đợt, A4 tối đa 8 — nhiều hơn thì các đợt cũ gộp cột "Các đợt trước"; ngày / số phiếu / số không ngắt giữa chừng (nb). */
import { customers, walk } from '../data/mock';
import { dm, isOpen, lineName, orderVals, remain, type Doc } from '../lib/docs';
import { nb } from '../lib/nb';
import { fmt } from '../lib/pricing';
import type { PrintDoc, Size } from '../ui/Print';

const MAXC: Record<Size, number> = { K80: 0, A5: 4, A4: 8 };

export function sumDoc(d: Doc): PrintDoc {
  const bs = (d.batches ?? []).filter((b) => b.st === 'Đã giao'), v = orderVals(d), open = isOpen(d), c = customers.find((x) => x.id === d.cid) ?? walk;
  const amt = (b: (typeof bs)[number]) => b.lines.reduce((s, x) => s + Math.round(d.lines[x.i].price * x.qty), 0);
  const paid = (d.dep ?? 0) + bs.reduce((s, b) => s + amt(b), 0) - (d.depUsed ?? 0), owe = v.tot - paid - (open ? 0 : v.rest);
  const done = d.status === 'Hoàn tất' || (!open && d.lines.every((l) => !remain(l)));
  const table = (size: Size) => {
    const k = Math.max(1, MAXC[size] || 4), old = bs.length > k ? bs.slice(0, bs.length - k + 1) : [], shown = old.length ? bs.slice(old.length) : bs;
    const q = (b: (typeof bs)[number], i: number) => b.lines.filter((x) => x.i === i).reduce((s, x) => s + x.qty, 0);
    return <table className="prt-tb" data-testid="sum-tbl"><thead><tr><th>Hàng</th><th className="nr">Đặt</th>
      {old.length > 0 && <th className="nr">Các đợt trước<br /><span className="sb">{nb(`đợt 1–${old.length}`)}</span></th>}
      {shown.map((b) => <th key={b.n} className="nr">{nb(`Đợt ${b.n}`)}<br /><span className="sb">{nb(dm(b.off))}{b.bill && <><br />{nb(b.bill)}</>}</span></th>)}
      <th className="nr">Đã giao</th><th className="nr">Còn lại</th></tr></thead>
      <tbody>{d.lines.map((l, i) => <tr key={i}><td><b>{lineName(l)}</b>{l.tmp && <span className="sb"> · mua ngoài</span>}</td><td className="nr">{nb(`${l.qty} ${l.unit}`)}</td>
        {old.length > 0 && <td className="nr">{old.reduce((s, b) => s + q(b, i), 0) || ''}</td>}
        {shown.map((b) => <td key={b.n} className="nr">{q(b, i) || ''}</td>)}
        <td className="nr">{l.dq ?? 0}</td><td className="nr"><b>{remain(l)}</b></td></tr>)}</tbody></table>;
  };
  return {
    type: 'Tổng hợp đơn đặt', title: 'BẢNG TỔNG HỢP ĐƠN ĐẶT HÀNG', no: d.no, date: 'đặt ' + dm(d.madeOff), def: 'A5', opts: ['sign', 'store'],
    parties: [['Khách', c.name + (c.phone ? ' · ĐT ' + c.phone : '')], ['Trạng thái', done ? 'HOÀN THÀNH' : `Đang giao · ${bs.length} đợt đã giao${v.rest ? ` · còn ${fmt(v.rest)}đ hàng chưa giao` : ''}`, 'big']],
    raw: table,
    totals: [['Tổng đơn', v.tot], ['Cọc đã nhận', d.dep ?? 0], ...bs.map((b): [string, number] => [`Đợt ${b.n}${b.bill ? ' · ' + b.bill : ''} (tiền hàng)`, amt(b)]),
      ...(d.depUsed ? [['Cọc đã trừ vào các đợt', -d.depUsed] as [string, number]] : []),
      [owe < 0 ? (open ? 'CỌC DƯ (hoàn / trừ khi xong đơn)' : 'PHẢI HOÀN KHÁCH') : 'CÒN PHẢI THU', Math.abs(owe), 'big']],
    signs: ['Khách hàng', 'Cửa hàng'],
  };
}
