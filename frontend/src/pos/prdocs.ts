/* Bước 8: phiếu in dựng từ dữ liệu thật, theo đúng các mẫu đã duyệt ở Mẫu in (sys/PrintPage.tsx: Bill khách, Bản in lại, Phiếu soạn, Phiếu giao,
   Phiếu bảo hành, Phiếu thu nợ, Biên nhận cọc, Phiếu thu / chi). ⟦n⟧ = lần in do máy chủ điền (L5). */
import { mask, nlName, nlPhone } from '../lib/pick';
import { whenTxt } from '../lib/when';
import { byId, customers, shop, store, svcp } from '../data/mock';
import { effWar, effWn } from '../lib/items';
import { amtTxt, mpSfx } from '../lib/small';
import { calc, fmt, groupOf, payerOf, ptsOf, specV, totals } from '../lib/pricing';
import type { CashDoc, Customer, Invoice, Line } from '../lib/types';
import { kidTxt } from '../lib/combo';
import { loadCfg, type Col, type Opt, type PrintDoc, type Size } from '../ui/Print';
import { devOf, sendPrint, sheetHtml } from '../lib/printq';
import { codOf, type Receipt } from './PayModal';
import { lineName, pickDiff, pickKey } from './usePos';
import { qrSvg, vietqr, type Bank } from '../lib/vietqr';
import type { Bill } from '../lib/types';
import { botOf } from '../lib/pricing';

const now = () => new Date().toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const hm = () => new Date().toTimeString().slice(0, 5);
const foot = () => shop.store?.foot || 'Cảm ơn quý khách!';
export const reFoot = () => `*** BẢN IN LẠI lần ⟦n⟧ · ${hm()} · ${store.user} ***`;
const cSale: Col[] = [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'price', t: 'Đơn giá', m: true }, { k: 'amt', t: 'Thành tiền', m: true, tot: true }];
const cashier = (): [string, string] => ['Thu ngân', `${store.user} · ${store.quay}`]; // đọc lúc in: người đăng nhập hiện tại
const custName = (r: Receipt) => (r.bill.cust.type === 'walk' ? (r.bill.walkName ? 'Khách mua nhanh: ' + r.bill.walkName : 'Khách mua nhanh') : r.bill.cust.name);
/* KN-1C1: dòng khách trên phiếu — khách mua nhanh "Khách mua nhanh: Tên" (không thêm "Khách:"), khách có hồ sơ "Khách: Tên"; SĐT dòng riêng (Mẫu in "SĐT khách") */
type Party = NonNullable<PrintDoc['parties']>[number];
export const custRows = (c: { type: string; name: string; phone?: string }, wn = '', wp = ''): Party[] => {
  const w = c.type === 'walk', ph = (w ? wp : c.phone ?? '').trim();
  return [w ? (wn.trim() ? ['Khách mua nhanh', wn.trim()] : ['Khách', 'Khách mua nhanh']) : ['Khách', c.name], ...(ph ? [['SĐT', ph, 'ph'] as Party] : [])];
};
/* KH-1C2: bill ghi cả người mua hộ (chịu nợ thì ghi rõ); người giới thiệu không in cho khách */
const buyerRow = (n?: string, payer?: string): Party[] => (n ? [['Người mua hộ', n + (payer === 'buyer' ? ' (chịu nợ)' : '')]] : []);
/* NL-1C3 "Người nhận: Tên · SĐT che giữa" (người lấy thay khách / công ty) */
const nlRow = (n?: string, p?: string, how?: string): Party[] => (n && n !== 'Chính chủ' ? [['Người nhận', `${n}${p ? ' · ' + mask(p) : ''}${how ? ' (' + how + ')' : ''}`]] : []);
const billCust = (b: Bill) => [...custRows(b.cust, b.walkName, b.walkPhone), ...buyerRow(b.buyer?.name, b.buyer && b.payer === 'buyer' ? 'buyer' : '')];
/* IN-8: dòng thanh toán gọn, chung cho bill lúc bán + bản in lại. cash = tiền mặt khách đưa (gồm phần thối) → in tiền thật thu, "(đưa …)" + Thối lại khi đưa dư */
export function payRows(p: Partial<Record<string, number>>, change: number, given = true): [string, number][] {
  const ch = Math.max(0, change), cash = p.cash ?? 0, o: [string, number][] = [];
  if (cash) o.push([ch && given ? `Tiền mặt (đưa ${fmt(cash)})` : 'Tiền mặt', cash - Math.min(ch, cash)]);
  for (const [k, n] of [['ck', 'Chuyển khoản'], ['card', 'Thẻ'], ['salary', 'Trừ lương'], ['debt', 'Ghi nợ'], ['cod', 'Thu hộ (COD)']] as const) if (p[k]) o.push([n, p[k]!]);
  if (ch && given) o.push(['Thối lại', ch]);
  return o;
}

/* Bill khách sau thanh toán (P14 · L4): nội dung như hộp hoá đơn (khách đưa / thối, nợ · điểm theo ý khách) */
/* HH-5a: dòng con combo (bản in lại: theo thành phần hiện tại) */
const kidsLn = (pid: string, qty: number) => { const p = byId(pid); return p.cb ? p.cb.items.map((k) => kidTxt(k, qty)).join('\n') : ''; };
/* HH-5b: dòng dịch vụ in kèm nội dung đã gõ (dịch vụ gõ giá: ghi chú dòng) · người làm (tuỳ chọn Mẫu in, mặc định ẩn) */
/* GC-1: ghi chú dòng in lên phiếu k (b bill · p soạn · s giao); thiếu np = chỉ phiếu soạn như trước */
export const NP: [string, string][] = [['b', 'Bill khách'], ['p', 'Phiếu soạn'], ['s', 'Phiếu giao']];
export const nIn = (l: { note?: string; np?: string }, k: string) => !!l.note && (l.np ?? 'p').includes(k);
const svcSub = (l: Line) => [specV(byId(l.pid), l.vid), byId(l.pid).svc || nIn(l, 'b') ? l.note : '', l.wn ? 'BH: ' + l.wn : ''].filter(Boolean).join(' · '); /* DV-4: điều kiện BH riêng của món trả sửa */
const whoLn = (l: Line) => Object.entries(l.who ?? {}).map(([k, w]) => (k ? byId(k).name + ' – ' : '') + w.n).join(' · ');
export function billDoc(r: Receipt, opts = r.opts): PrintDoc {
  const b = r.bill, c = payerOf(b), pc = ptsOf(b), g = groupOf(b), t = totals(b), add = r.pay.debt; /* KH-1: nợ theo bên chịu nợ, điểm theo bên nhận điểm */
  const lines = b.lines.map((l) => { const x = calc(l, g); return { name: lineName(l), sub: svcSub(l), kids: kidsLn(l.pid, l.qty), who: whoLn(l), q: l.as ? l.as + mpSfx(byId(l.pid), l) : `${l.qty} ${l.unit}`, price: x.unitPrice, amt: x.total, l80: l.as ? amtTxt(l.as, x.total) + mpSfx(byId(l.pid), l) : `${l.qty} ${l.unit} × ${fmt(x.unitPrice)}` }; });
  if (b.ret) lines.push(...b.ret.rows.map((x) => ({ name: 'Trả: ' + lineName(x), sub: 'HĐ ' + b.ret!.hd, kids: '', who: '', q: `${x.qty} ${x.unit}`, price: 0, amt: -x.refund, l80: `trả ${x.qty} ${x.unit}` })));
  const tot: NonNullable<PrintDoc['totals']> = [['Tạm tính', t.sub]];
  if (t.disc) tot.push(['Giảm giá', -t.disc]);
  if (t.pts) tot.push(['Đổi điểm', -t.pts]);
  if (t.fee) tot.push(['Phí giao', t.fee]);
  if (t.dep) tot.push([`Đã cọc (${b.src?.no})`, -t.dep]);
  if (r.diff) tot.push(['Bớt lẻ', r.diff]);
  tot.push([b.ret ? 'KHÁCH BÙ' : 'TỔNG', r.need, 'big']);
  tot.push(...payRows(r.pay, r.change, r.given));
  const kv: [string, number | string][] = [];
  if (c.type === 'than' || c.type === 'nv') {
    if (opts.oldDebt && c.debt > 0) kv.push(['Nợ cũ', c.debt]);
    if (opts.newDebt && add > 0) kv.push(['Phát sinh', add]);
    if (opts.curDebt && c.debt + add > 0) kv.push(['Nợ hiện tại', c.debt + add]);
    if (pc.member && opts.earn) kv.push([pc === c ? 'Điểm tích' : `Điểm tích (${pc.name})`, '+' + r.earn]);
    if (pc.member && opts.curPts) kv.push([pc === c ? 'Điểm hiện tại' : `Điểm hiện tại (${pc.name})`, pc.points + r.earn - r.ptsUsed]);
  }
  return {
    type: 'Bill khách', title: 'HOÁ ĐƠN BÁN HÀNG', no: r.no, date: now(), def: 'K80', opts: ['sub', 'notes', 'debt', 'store', 'warl', 'kids', 'who', 'ph', 'pv', ...(add > 0 && b.nl && b.nl.k !== 'cc' ? ['sign'] as const : [])], war: r.warl === false && !r.prints?.some((x) => x.k === 'war') ? [] : warLines(b), warl: r.warl,
    parties: [...billCust(b), ...(b.po?.trim() ? [['Số đơn khách', b.po.trim()] as Party] : []), ...nlRow(nlName(c.pick, b.nl), nlPhone(c.pick, b.nl), b.nl?.k === 'new' ? (b.nl.how === 'goi' ? `xác nhận: ${b.nl.w} (gọi)` : 'xác nhận PIN') : ''), cashier(), ...(b.delivery.on ? dlvRows(b.delivery, custName(r)) : [])],
    ...(add > 0 && b.nl && b.nl.k !== 'cc' ? { signs: ['Người nhận ký'] } : {}),
    cols: cSale, lines, totals: tot, blocks: kv.length ? [{ id: 'debt', title: 'Công nợ · điểm', kv }] : [],
    notes: [b.note && b.noteOpts.bill ? 'Ghi chú: ' + b.note : '', /* DV-4 HĐ trả sửa: phí đã miễn + quy định BH chung */
      ...(b.sc ? [...(b.sc.mien ?? []).map((x) => `Đã miễn phí kiểm tra ${x.c} ${fmt(x.v)}đ`), ...(b.sc.left?.length ? [`Còn lại tại tiệm: ${b.sc.left.length} món: ${b.sc.left.join(', ')}`] : []), 'Quy định bảo hành: ' + svcp.war] : [])].filter(Boolean).join(' · ') || undefined, foot: foot(),
    ...(r.qrDebt && add > 0 && bankOf() ? { qr: qrBlock(bankOf()!, add, 'NO HD ' + r.no, 'QUÉT MÃ ĐỂ TRẢ NỢ BILL NÀY') } : {}),
  };
}

/* Thanh toán · QR: tài khoản mặc định; khối QR (số tiền + nội dung + tài khoản) */
const bankOf = (): Bank | undefined => { const bs = shop.store?.banks ?? []; return bs.find((x) => x.def) ?? bs[0]; };
const qrBlock = (k: Bank, amt: number, memo: string, title: string) => ({ title, svg: qrSvg(vietqr(k, amt, memo), 150), cap: [`${fmt(amt)}đ · nội dung "${memo}"`, `${k.bank} · ${k.no} · ${k.name}`] });
/* phiếu In QR K80 cho khách quét tại quầy */
export function qrDoc(k: Bank, amt: number, memo: string): PrintDoc {
  return { type: 'Phiếu QR', title: 'QUÉT MÃ ĐỂ CHUYỂN KHOẢN', date: now(), def: 'K80', opts: ['store'], qr: qrBlock(k, amt, memo, fmt(amt) + 'đ'), foot: 'Chuyển xong đưa nhân viên xem màn hình. Cảm ơn quý khách!' };
}
/* In soạn trước thanh toán (Bớt lẻ + In soạn): không giá, SL + quy đổi "2 bó = 20 cây"; add = phiếu BỔ SUNG chỉ phần đổi so với lần in trước */
/* IN-6: cuts = pos.cutsOf(b.lines) (cách cắt theo key dòng) · bổ sung: cách cắt mới của khoá + "(bỏ cách cắt lần trước: …)" khi khác lần in trước */
export function prePickDoc(b: Bill, add: boolean, cuts: Record<number, string> = {}): PrintDoc {
  const cutK = (k: string) => b.lines.filter((l) => pickKey(l) === k && cuts[l.key]).map((l) => cuts[l.key]).join('\n');
  const addCut = (k: string) => { const nw = cutK(k), old = b.pick?.cuts?.[k], now = nw.split('\n').filter((x) => x && !x.startsWith('(')).join(' · ');
    return [nw, old && old !== now ? `(bỏ cách cắt lần trước: ${old})` : ''].filter(Boolean).join('\n') || undefined; };
  const conv = (pid: string, unit: string, q: number) => {
    const p = byId(pid), u = p.units.find((x) => x.n === unit), main = p.units[0];
    return `${String(q).replace('.', ',')} ${unit}${u && u.f !== 1 ? ` = ${String(Math.round(q * u.f * 1000) / 1000).replace('.', ',')} ${main.n}` : ''}`;
  };
  const dl = pickDiff(b), tag = { thêm: '＋ THÊM', đổi: '± ĐỔI SL', bỏ: '✕ BỎ' } as const;
  const lines = add ? dl.map((d) => { const [pid, vid, unit, pour] = d.k.split('|'); return { name: `${tag[d.t]} · ${lineName({ pid, vid: vid || null })}${pour ? ' · đong lẻ' : ''}`, sub: d.from != null ? `trước ${d.from}` : '', q: conv(pid, unit, d.q), l80: conv(pid, unit, d.q), cuts: addCut(d.k) }; })
    : b.lines.map((l) => ({ name: lineName(l), sub: [specV(byId(l.pid), l.vid), nIn(l, 'p') && l.note].filter(Boolean).join(' · '), kids: kidsLn(l.pid, l.qty), cuts: cuts[l.key], q: l.as ?? conv(l.pid, l.unit, l.qty), l80: l.as ?? conv(l.pid, l.unit, l.qty), shelf: byId(l.pid).shelf || '' }));
  return { type: 'Phiếu soạn', title: add ? 'PHIẾU SOẠN HÀNG · BỔ SUNG' : 'PHIẾU SOẠN HÀNG', no: 'B' + b.no, date: `${now()} · ${store.user}`, def: 'K80', opts: ['sub', 'notes', 'sign', 'kids', 'cut', 'ph'],
    parties: [...billCust(b), ['Nhận', b.delivery.on ? 'Giao tận nơi' : 'Lấy tại quầy']],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'shelf', t: 'Kệ', p80: '@' }, { k: 'ck', t: 'Đủ', check: true }], lines,
    notes: !add && b.note && b.noteOpts.pick ? b.note : undefined, signs: ['Người soạn'], foot: `Không giá · chỉ để lấy hàng · lần ${(b.pick?.n ?? 0) + 1}` };
}
/* In tạm (Alt+P): bill có giá cho khách xem / kiểm trước khi trả tiền; không số HĐ, không trừ kho */
export function tmpDoc(b: Bill): PrintDoc {
  const g = groupOf(b), t = totals(b), need = botOf(t.grand);
  const lines = b.lines.map((l) => { const x = calc(l, g); return { name: lineName(l), sub: svcSub(l), kids: kidsLn(l.pid, l.qty), who: whoLn(l), q: l.as ? l.as + mpSfx(byId(l.pid), l) : `${l.qty} ${l.unit}`, price: x.unitPrice, amt: x.total, l80: l.as ? amtTxt(l.as, x.total) + mpSfx(byId(l.pid), l) : `${l.qty} ${l.unit} × ${fmt(x.unitPrice)}` }; });
  const tot: NonNullable<PrintDoc['totals']> = [['Tạm tính', t.sub]];
  if (t.disc) tot.push(['Giảm giá', -t.disc]);
  if (t.fee) tot.push(['Phí giao', t.fee]);
  if (t.dep) tot.push([`Đã cọc (${b.src?.no})`, -t.dep]);
  if (need !== t.grand) tot.push(['Bớt lẻ', need - t.grand]);
  tot.push(['CẦN THU', need, 'big']);
  return { type: 'Bill tạm', title: 'TẠM TÍNH – CHƯA THANH TOÁN', /* Mẫu in › Bill tạm (trước đây dùng chung cấu hình Bill khách) */ no: 'B' + b.no, date: `${now()} · in tạm lần ${(b.tmpN ?? 0) + 1}`, def: 'K80', opts: ['sub', 'notes', 'store', 'kids', 'who', 'ph'],
    parties: [...billCust(b), cashier()], cols: cSale, lines, totals: tot, notes: b.note && b.noteOpts.bill ? 'Ghi chú: ' + b.note : undefined, foot: 'Giá và tồn có thể thay đổi đến khi thanh toán.' };
}

/* Phiếu soạn hàng (nội bộ, không giá) · Phiếu giao hàng · Phiếu bảo hành — in kèm bill theo lựa chọn ở hộp thanh toán */
export function pickDoc(r: Receipt): PrintDoc {
  const b = r.bill;
  return { type: 'Phiếu soạn', title: 'PHIẾU SOẠN HÀNG', no: r.no, date: now(), def: 'K80', opts: ['sub', 'notes', 'sign', 'kids', 'cut', 'ph'], parties: [...billCust(b), ['Nhận', b.delivery.on ? 'Giao tận nơi' : 'Lấy tại quầy']],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'shelf', t: 'Kệ', p80: '@' }, { k: 'ck', t: 'Đủ', check: true }],
    lines: b.lines.map((l) => ({ name: lineName(l), sub: [specV(byId(l.pid), l.vid), nIn(l, 'p') && l.note].filter(Boolean).join(' · '), kids: kidsLn(l.pid, l.qty), cuts: r.cuts?.[l.key], q: l.as ? l.as + mpSfx(byId(l.pid), l) : `${l.qty} ${l.unit}`, shelf: byId(l.pid).shelf || '' })),
    notes: b.note && b.noteOpts.pick ? b.note : undefined, signs: ['Người soạn'] };
}
/* Phiếu giao (POS + Giao nhận): một số cần thu; GN-6: phí khách chịu đã nằm trong số đó → dòng nhỏ "(đã gồm phí giao)" ngay dưới. Phí trả xe xem trên phần mềm */
export const feeIn = (fee: number, by: string) => (by === 'Khách' ? fee : 0);
export const codTot = (cod: number, fee: number, by: string): [string, number | string, ('big' | '')?][] =>
  cod > 0 ? [['CẦN THU KHI GIAO', cod, 'big'], ...(feeIn(fee, by) ? [['(đã gồm phí giao)', fee, ''] as [string, number, '']] : [])] : [['Đã thanh toán', 'không thu tiền', 'big']];
/* IN-2: bill có giao → "Giao: tên · SĐT", "Địa chỉ", "Hẹn giao" mỗi thứ một dòng */
const dlvRows = (dv: Bill['delivery'], who: string): [string, string][] => [['Giao', [dv.name || who, dv.phone].filter(Boolean).join(' · ')], ['Địa chỉ', dv.addr], ...(dv.when ? [['Hẹn giao', whenTxt(dv.when)] as [string, string]] : [])];
/* IN-2 phiếu giao: Người nhận, SĐT chữ to đậm, Địa chỉ, Hẹn giao, Người giao (kèm SĐT) mỗi thứ một dòng (POS + Giao nhận dùng chung) */
export const shipParties = (x: { name: string; phone: string; addr: string; when?: string; drv?: string }): NonNullable<PrintDoc['parties']> => [
  ['Người nhận', x.name], ...(x.phone ? [['SĐT', x.phone, 'big'] as [string, string, 'big']] : []), ['Địa chỉ', x.addr || '—'],
  ...(x.when ? [['Hẹn giao', whenTxt(x.when)] as [string, string]] : []), ...(x.drv ? [['Người giao', x.drv] as [string, string]] : [])];
export function shipDoc(r: Receipt): PrintDoc {
  const b = r.bill, dv = b.delivery;
  return { type: 'Phiếu giao', title: 'PHIẾU GIAO HÀNG', no: r.no, date: now(), def: 'K80', opts: ['sub', 'notes', 'sign', 'store', 'kids'],
    parties: shipParties({ name: dv.name || custName(r), phone: dv.phone, addr: dv.addr, when: dv.when, drv: dv.drvName }), cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL', tot: true }],
    lines: b.lines.map((l) => ({ name: lineName(l), sub: [specV(byId(l.pid), l.vid), nIn(l, 's') && l.note].filter(Boolean).join(' · '), kids: kidsLn(l.pid, l.qty), q: l.as ? l.as + mpSfx(byId(l.pid), l) : `${l.qty} ${l.unit}`, l80: '' })),
    totals: codTot(codOf(r), dv.fee, dv.feeBy), /* không in phí giao riêng: phí xe xem trên phần mềm */
    notes: [dv.note, b.note && b.noteOpts.ship ? 'Ghi chú: ' + b.note : ''].filter(Boolean).join(' · ') || undefined, signs: ['Người nhận', 'Người giao'] }; /* GC-1C3 */
}
/* POS đợt 24/10 · C12: bill có hàng bảo hành → tự tick Phiếu bảo hành; dòng BH ghi cả loại (Ø21/1.6) */
/* GY-C3: bảo hành của dòng = riêng dòng (chỉ bill này) hoặc bảo hành đang áp của hàng (riêng hàng → nhóm), như máy chủ chốt vào dòng HĐ */
export const lineWar = (l: Line) => l.wty ?? (effWar(byId(l.pid)) || 'Không');
export const hasWar = (b: Bill) => b.lines.some((l) => lineWar(l) !== 'Không');
export const warLines = (b: Bill) => b.lines.filter((l) => lineWar(l) !== 'Không').map((l) => `BH ${lineName(l)}: ${lineWar(l)}`);
export function warDoc(r: Receipt): PrintDoc {
  const ls = r.bill.lines.filter((l) => lineWar(l) !== 'Không');
  return { type: 'Phiếu bảo hành', title: 'PHIẾU BẢO HÀNH', no: 'BH-' + r.no, date: now(), def: 'A5', opts: ['sub', 'notes', 'store', 'kids', 'ph'], parties: [...billCust(r.bill), ['Hoá đơn', r.no]],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'w', t: 'Bảo hành' }], lines: ls.map((l) => ({ name: lineName(l), sub: [specV(byId(l.pid), l.vid), effWn(byId(l.pid)) && 'BH: ' + effWn(byId(l.pid))].filter(Boolean).join(' · '), kids: kidsLn(l.pid, l.qty), q: `${l.qty} ${l.unit}`, w: lineWar(l) })),
    notes: `Quy định bảo hành: ${svcp.war} · Mang theo phiếu này và hoá đơn khi bảo hành.` }; /* DV-4: chung (Mẫu in › Dịch vụ) + riêng dưới tên hàng */
}

/* In lại HĐ từ sổ hoá đơn (P10 · L5): dòng BẢN IN LẠI lần n */
export function invDoc(h: Invoice): PrintDoc {
  const sum = h.lines.reduce((s, l) => s + l.total, 0);
  const t = h.t, tot: NonNullable<PrintDoc['totals']> = [];
  if (t) { /* như bill gốc (billDoc): phí giao khách chịu, giảm, điểm, cọc, trả hàng, bớt lẻ */
    tot.push(['Tạm tính', t.sub]);
    if (t.disc) tot.push(['Giảm giá', -t.disc]);
    if (t.pts) tot.push(['Đổi điểm', -t.pts]);
    if (t.fee) tot.push(['Phí giao', t.fee]);
    if (t.dep) tot.push([`Đã cọc${t.depNo ? ` (${t.depNo})` : ''}`, -t.dep]);
    if (t.ret) tot.push(['Trả hàng', -t.ret]);
    if (t.bot) tot.push(['Bớt lẻ', -t.bot]);
    if (t.feeOff) tot.push(['Bỏ phí giao (khách tự lấy)', -t.feeOff]);
  }
  tot.push([t?.ret ? 'KHÁCH BÙ' : 'TỔNG', t ? t.total - (t.feeOff ?? 0) : sum, 'big']);
  /* IN-8C2: như bill gốc (tiền từng cách trả); HĐ cũ chưa có pays thì giữ một dòng "Thanh toán" */
  tot.push(...(h.pays ? payRows(h.pays, h.given?.change ?? 0) : [['Thanh toán', h.pay] as [string, string]]));
  const walk = h.cid === 'walk', who = walk ? custRows({ type: 'walk', name: '' }, h.wnm ?? h.name.replace(/^Khách mua nhanh:? ?/, ''), h.wph)
    : h.roles?.khach ? custRows({ type: 'x', name: h.roles.khach }) : custRows({ type: 'x', name: h.name, phone: customers.find((c) => c.id === h.cid)?.phone });
  who.push(...buyerRow(h.roles?.buyer, h.roles?.payer), ...(h.po ? [['Số đơn khách', h.po] as Party] : []), ...nlRow(h.pick?.n, h.pick?.p, h.pick?.how)); /* KH-1 · NL-1C3 · C4 */
  /* IN-7C4: HĐ chưa in lần nào (xem trước rồi bỏ qua in) → in bản đầu, không ghi "BẢN IN LẠI" */
  return { type: h.pr === false ? 'Bill khách' : 'Bản in lại', title: 'HOÁ ĐƠN BÁN HÀNG', no: h.no, date: `${h.day ? h.day + ' ngày trước · ' : ''}${h.time}`, def: 'K80', opts: ['sub', 'notes', 'store', 'kids', 'ph'],
    parties: [...who, ['Thu ngân', h.by]], cols: cSale,
    lines: h.lines.map((l) => ({ name: lineName({ pid: l.pid, vid: l.vid }), sub: [specV(byId(l.pid), l.vid), (byId(l.pid).svc || nIn(l, 'b')) && l.note].filter(Boolean).join(' · '), kids: kidsLn(l.pid, l.qty), q: `${l.qty} ${l.unit}`, price: Math.round(l.total / l.qty), amt: l.total, l80: `${l.qty} ${l.unit} × ${fmt(Math.round(l.total / l.qty))}` })),
    totals: tot, notes: h.note, foot: h.pr === false ? foot() : reFoot() };
}

/* Phiếu thu nợ (hộp Thu nợ) */
export function debtDoc(d: { no: string; at: string; how: string; alloc: { no: string; amt: number; left: number }[]; disc: number; rest: number; over: string; before: number }, c: Customer): PrintDoc {
  const tot: NonNullable<PrintDoc['totals']> = [['Khách trả', d.how || '—', 'big']];
  if (d.disc) tot.push(['Giảm nợ', d.disc]);
  if (d.rest > 0) tot.push([d.over === 'refund' ? 'Trả lại khách' : 'Ghi trả trước', d.rest]);
  tot.push(['Nợ trước', d.before], ['Nợ còn lại', c.debt]);
  return { type: 'Phiếu thu nợ', title: 'PHIẾU THU NỢ', no: d.no, date: d.at, def: 'K80', opts: ['notes', 'sign', 'store'], parties: [['Khách', c.name], cashier()],
    cols: [{ k: 'name', t: 'Hoá đơn', main: true }, { k: 'left', t: 'Còn nợ', m: true, p80: 'còn' }, { k: 'amt', t: 'Gạch nợ', m: true, tot: true }],
    lines: d.alloc.map((a) => ({ name: a.no ? 'HĐ ' + a.no : 'Nợ khác', left: a.left || undefined, amt: a.amt })), totals: tot, signs: ['Người nộp', 'Thu ngân'] };
}

/* Biên nhận cọc (thu thêm cọc ở đơn đặt, ORD-03) */
export function depDoc(o: { tc: string; doc: string; who: string; amt: number; m: string; total: number; left: number }): PrintDoc {
  return { type: 'Biên nhận cọc', title: 'BIÊN NHẬN ĐẶT CỌC', no: o.tc, date: now(), def: 'K80', opts: ['notes', 'sign', 'store'],
    parties: [['Khách', o.who], ['Cho đơn', `${o.doc} · tổng ${fmt(o.total)}`], ['Hình thức', o.m]], totals: [['SỐ TIỀN CỌC', o.amt, 'big'], ['Cọc còn của đơn', o.left]],
    notes: 'Cọc trừ dần vào các bill giao.', signs: ['Người nộp', 'Người nhận'] };
}

/* Phiếu thu / chi ngoài bill (P11) */
export function cashDoc(x: CashDoc): PrintDoc {
  return { type: 'Phiếu thu / chi', title: x.kind === 'chi' ? 'PHIẾU CHI' : 'PHIẾU THU', no: x.no, date: now(), def: 'K80', opts: ['notes', 'sign', 'store'],
    parties: [['Khoản', x.cat], ['Hình thức', x.how], ['Người lập', x.by]], totals: [['SỐ TIỀN', x.amt, 'big']], notes: x.note || undefined,
    signs: x.kind === 'chi' ? ['Người nhận', 'Người chi'] : ['Người nộp', 'Người thu'] };
}

/* tuỳ chọn Mẫu in của phiếu (+ khối nợ · điểm có dữ liệu thì luôn in) — dùng chung cho lệnh in và bản xem IN-7 */
export const docOpt = (d: PrintDoc, o: Partial<Record<Opt, boolean>> = {}) => ({ ...(loadCfg()[d.type]?.show ?? {}), ...(d.blocks?.some((b) => b.id === 'debt' && b.kv.length) ? { debt: true } : {}), ...o });
/* gửi một phiếu theo cấu hình Mẫu in (khổ mặc định, khối hiển thị; PRT-12/13); khối nợ · điểm có dữ liệu (theo ý khách) thì luôn in */
export function printDoc(d: PrintDoc, toast: Parameters<typeof sendPrint>[1], o: { size?: Size; copies?: number; ref?: string; opt?: Partial<Record<Opt, boolean>> } = {}) {
  const size = o.size ?? loadCfg()[d.type]?.def ?? d.def, opt = docOpt(d, o.opt);
  return sendPrint({ html: sheetHtml(d, size, opt), dev: devOf(size), title: `${d.type}${d.no ? ' ' + d.no : ''}`, ref: o.ref ?? d.no, copies: o.copies }, toast)
    .catch((e) => { toast('Chưa gửi được lệnh in: ' + (e instanceof Error ? e.message : String(e))); return ''; });
}
export const PRINTS = { bill: billDoc, pick: pickDoc, ship: shipDoc, war: warDoc };
/* IN-7C3: Mẫu in › Bill khách "Xem trước khi in" (mặc định bật, lưu theo máy) — bật: HOÀN TẤT chỉ lưu, hộp Hoàn tất mới gửi in */
export const pvOn = () => loadCfg()['Bill khách']?.show?.pv ?? true;
/* gửi các phiếu đã chọn của một HĐ (bill: theo tuỳ chọn nợ / điểm đang chọn); opt: đè tuỳ chọn Mẫu in cho lần in này (VD SĐT khách) */
export function printAll(r: Receipt, ps: { k: keyof typeof PRINTS; size: Size; n: number }[], toast: Parameters<typeof sendPrint>[1], opts = r.opts, opt: Partial<Record<Opt, boolean>> = {}) {
  for (const x of ps) {
    if (x.k === 'war' && !hasWar(r.bill)) continue;
    void printDoc(x.k === 'bill' ? billDoc(r, opts) : PRINTS[x.k](r), toast, { size: x.size, copies: x.n, ref: x.k === 'bill' ? r.no : `${x.k}-${r.no}`, opt });
  }
}
