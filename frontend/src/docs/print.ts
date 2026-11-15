/* PRT-11: báo giá (mặc định A4, kèm ảnh tuỳ chọn) và phiếu đặt (A5) đủ 3 khổ; Q4: dòng giảm tổng, vận chuyển như bản vẽ (sumLines) */
import { byId, customers, walk } from '../data/mock';
import { depLeft, discTxt, dm, docQ, lineName, recvOf, recvTxt, shipLike, sums, type Doc } from '../lib/docs';
import { fmt } from '../lib/pricing';
import type { PrintDoc } from '../ui/Print';

const docLines = (d: Doc) => d.lines.map((l) => { const x = docQ(l); return { name: lineName(l), sub: byId(l.pid).spec, q: x.q, dq: l.dq ?? 0, price: x.price, amt: x.amt, l80: `${x.q} × ${fmt(x.price)}` }; });
export function printOf(d: Doc): PrintDoc {
  const c = customers.find((x) => x.id === d.cid) ?? walk, q = d.kind === 'quote', s = sums(d, q ? d.recv : undefined);
  const tot: PrintDoc['totals'] = [['Tiền hàng', s.sub], ...(s.disc ? [[discTxt(d), -s.disc] as [string, number]] : []),
    ...(shipLike(s.r) ? [[s.r.mode === 'ship' ? 'Phí giao' : 'Phí gửi xe', s.fee] as [string, number]] : [])];
  if (q) return {
    type: 'Báo giá', title: 'BÁO GIÁ', no: d.no + (d.ver > 1 ? ` (v${d.ver})` : ''), date: `${dm(d.madeOff)} · hiệu lực đến ${dm(d.expOff)}`, def: 'A4', opts: ['sub', 'notes', 'sign', 'img', 'store'],
    parties: [['Kính gửi', `${c.name} · ${c.phone}`], ['Người báo giá', d.staff], ...(d.recv && d.recv.mode !== 'pickup' ? [['Nhận hàng', recvTxt(d.recv)] as [string, string]] : [])],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'price', t: 'Đơn giá', m: true }, { k: 'amt', t: 'Thành tiền', m: true, tot: true }],
    lines: [...docLines(d), ...(d.free ?? []).map((l) => ({ name: l.name, q: `${l.qty} ${l.unit}`, price: l.price, amt: Math.round(l.price * l.qty), l80: `${l.qty} ${l.unit} × ${fmt(l.price)}` }))],
    totals: [...tot, ['TỔNG BÁO GIÁ', s.tot, 'big']], notes: [d.note, 'Giá chốt tại ngày lập, áp dụng đến hết hiệu lực. Giá bán thẳng, không tách VAT.'].filter(Boolean).join(' · '), signs: ['Người báo giá'],
  };
  return {
    type: 'Phiếu đặt hàng', title: 'PHIẾU ĐẶT HÀNG', no: d.no, date: dm(d.madeOff), def: 'A5', opts: ['sub', 'notes', 'sign', 'store'],
    parties: [['Khách', `${c.name} · ${c.phone}`], ['Nhận hàng', recvTxt(recvOf(d))]],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'Đặt' }, { k: 'dq', t: 'Đã giao', p80: 'đã giao' }, { k: 'price', t: 'Đơn giá', m: true }, { k: 'amt', t: 'Thành tiền', m: true, tot: true }],
    lines: docLines(d), totals: [...tot, ['TỔNG ĐƠN', s.tot, 'big'], ['Đã cọc', d.dep ?? 0], ['Cọc còn', depLeft(d)]],
    notes: [d.note, 'Hàng được giữ đến khi khách nhận hoặc huỷ đơn. Tiền cọc trừ dần vào các hoá đơn giao.'].filter(Boolean).join(' · '), signs: ['Khách', 'Cửa hàng'],
  };
}
