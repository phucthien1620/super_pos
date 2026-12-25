/* PRT-11: báo giá (mặc định A4, kèm ảnh tuỳ chọn) và phiếu đặt (A5) đủ 3 khổ; Q4: dòng giảm tổng, vận chuyển như bản vẽ (sumLines) */
import { byId } from '../data/mock';
import { orgRows } from '../pos/prdocs';
import { discTxt, dm, docCust, docQ, lineName, ordMoney, recvOf, recvTxt, remain, shipLike, sums, type Doc } from '../lib/docs';
import { fmt, stockOf, unitOf } from '../lib/pricing';
import type { PrintDoc } from '../ui/Print';

const docLines = (d: Doc) => d.lines.map((l) => { const x = docQ(l); return { name: lineName(l), sub: byId(l.pid).spec, q: x.q, dq: l.dq ?? 0, price: x.price, amt: x.amt, l80: `${x.q} × ${fmt(x.price)}` }; });
export function printOf(d: Doc): PrintDoc {
  const c = docCust(d, 'Quý khách'), q = d.kind === 'quote', s = sums(d, q ? d.recv : undefined);
  const tot: PrintDoc['totals'] = [['Tiền hàng', s.sub], ...(s.disc ? [[discTxt(d), -s.disc] as [string, number]] : []),
    ...(shipLike(s.r) ? [[s.r.mode === 'ship' ? 'Phí giao' : 'Phí gửi xe', s.fee] as [string, number]] : [])];
  if (q) return {
    type: 'Báo giá', title: 'BÁO GIÁ', no: d.no + (d.ver > 1 ? ` (v${d.ver})` : ''), date: `${dm(d.madeOff)} · hiệu lực đến ${dm(d.expOff)}`, def: 'A4', opts: ['sub', 'notes', 'sign', 'img', 'store'],
    parties: [...(c.kind === 'tc' ? [...orgRows(c, 'Kính gửi'), ...(c.phone ? [['SĐT', c.phone] as [string, string]] : [])] : [['Kính gửi', [c.name, c.phone].filter(Boolean).join(' · ')] as [string, string]]) /* KHG-1 */, ['Người báo giá', d.staff], ...(d.recv && d.recv.mode !== 'pickup' ? [['Nhận hàng', recvTxt(d.recv)] as [string, string]] : [])],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'price', t: 'Đơn giá', m: true }, { k: 'amt', t: 'Thành tiền', m: true, tot: true }],
    lines: [...docLines(d), ...(d.free ?? []).map((l) => ({ name: l.name, q: `${l.qty} ${l.unit}`, price: l.price, amt: Math.round(l.price * l.qty), l80: `${l.qty} ${l.unit} × ${fmt(l.price)}` }))],
    totals: [...tot, ['TỔNG BÁO GIÁ', s.tot, 'big']], notes: [d.note, 'Giá chốt tại ngày lập, áp dụng đến hết hiệu lực. Giá bán thẳng, không tách VAT.'].filter(Boolean).join(' · '), signs: ['Người báo giá'],
  };
  /* DD-1 W2: người lập · hẹn · cọc (hình thức) · CÒN PHẢI TRẢ · cột Đã giao khi đã giao · "chờ hàng" · Các đợt giao · bản sửa */
  const m = ordMoney(d), got = d.lines.some((l) => (l.dq ?? 0) > 0), dl = docLines(d);
  const wait = (i: number) => { const l = d.lines[i], p = byId(l.pid); return remain(l) * unitOf(p, l.unit, l.vid).f > stockOf(p, l.vid) + 1e-9; };
  const ed = d.ver > 1 ? [...(d.log ?? [])].reverse().find((x) => x.t.startsWith('Khách sửa đơn')) : undefined;
  const bs = d.batches ?? [], showB = bs.length >= 2 || bs.some((b) => b.due) || !!recvOf(d).when;
  return {
    type: 'Phiếu đặt hàng', title: 'PHIẾU ĐẶT HÀNG', no: d.no + (d.ver > 1 ? ` · bản sửa lần ${d.ver - 1}` : ''), date: dm(d.madeOff), def: 'A5', opts: ['sub', 'notes', 'sign', 'store'],
    parties: [['Khách', `${c.name}${c.phone ? ' · ' + c.phone : ''}`], ['Người lập', d.staff], ['Nhận hàng', recvTxt(recvOf(d))],
      ...(ed ? [['Sửa', ed.t.replace(/^Khách sửa đơn \(v\d+\): /, '')] as [string, string]] : [])],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'Đặt' }, ...(got ? [{ k: 'dq', t: 'Đã giao', p80: 'đã giao' }] : []), { k: 'price', t: 'Đơn giá', m: true }, { k: 'amt', t: 'Thành tiền', m: true, tot: true }],
    lines: dl.map((l, i) => ({ ...l, sub: [l.sub, wait(i) && 'chờ hàng'].filter(Boolean).join(' · ') })),
    totals: [...tot, ['TỔNG ĐƠN', s.tot, 'big'], ...(got ? [['Đã giao', -m.got] as [string, number]] : []),
      ...(d.dep ? [[d.depUsed ? `Cọc còn (đã cọc ${fmt(d.dep)} · ${d.depM ?? 'Tiền mặt'})` : `Đã cọc (${d.depM ?? 'Tiền mặt'})`, -m.dep] as [string, number]] : []),
      ['CÒN PHẢI TRẢ', m.pay, 'big'], ...(m.over ? [['Cọc dư (hoàn khách)', m.over] as [string, number]] : [])],
    blocks: showB && bs.length ? [{ title: 'Các lần giao', kv: bs.map((b) => [`Lần ${b.n} · ${dm(b.off)}`, b.st === 'Đã giao' ? `đã giao${b.bill ? ' · ' + b.bill : ''}` : `chờ giao${b.due ? ' · hẹn ' + b.due.split('-').reverse().slice(0, 2).join('/') : ''}`] as [string, string]) }] : undefined,
    notes: [d.note, 'Hàng được giữ đến khi khách nhận hoặc huỷ đơn. Tiền cọc trừ dần vào các hoá đơn giao.'].filter(Boolean).join(' · '), signs: ['Khách', 'Cửa hàng'],
  };
}
