/* Bước 8: phiếu in dựng từ dữ liệu thật, theo đúng các mẫu đã duyệt ở Mẫu in (sys/PrintPage.tsx: Bill khách, Bản in lại, Phiếu soạn, Phiếu giao,
   Phiếu bảo hành, Phiếu thu nợ, Biên nhận cọc, Phiếu thu / chi). ⟦n⟧ = lần in do máy chủ điền (L5). */
import { mask, nlName, nlPhone } from '../lib/pick';
import { whenTxt } from '../lib/when';
import { byId, customers, shop, store, svcp } from '../data/mock';
import { effWar, effWn, effXe, xeTxt } from '../lib/items';
import { snTxt } from './SnModal';
import { amtTxt, lnQ, mpSfx, phOf } from '../lib/small';
import { calc, fmt, groupOf, kmBill, kmOf, kmPick, payerOf, ptsOf, specV, totals } from '../lib/pricing';
import type { CashDoc, Customer, Invoice, Km, Line } from '../lib/types';
import { kidTxt, showOf } from '../lib/combo';
import { loadCfg, type Col, type Opt, type PrintDoc, type Size } from '../ui/Print';
import { devOf, sendPrint, sheetHtml } from '../lib/printq';
import { codOf, type Receipt } from './PayModal';
import { lineName, pickDiff, pickKey } from './usePos';
import { qrSvg, vietqr, type Bank } from '../lib/vietqr';
import type { Bill } from '../lib/types';
import { botOf } from '../lib/pricing';
import { GO } from '../lib/go';
import { noOf } from '../lib/bars';
import { shelfOf } from '../lib/kho';
import { kgRow } from '../lib/kg';
import { barSvg } from '../lib/code128';
import { ddmmyy, type Vc } from '../lib/ud';
import { fmtDate, warSpan } from '../lib/war';

const now = () => new Date().toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const hm = () => new Date().toTimeString().slice(0, 5);
const foot = () => shop.store?.foot || 'Cảm ơn quý khách!';
export const reFoot = () => `*** BẢN IN LẠI lần ⟦n⟧ · ${hm()} · ${store.user} ***`;
const cSale: Col[] = [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'price', t: 'Đơn giá', m: true }, { k: 'amt', t: 'Thành tiền', m: true, tot: true }];
const cashier = (): [string, string] => ['Thu ngân', `${store.user} · ${store.quay}`]; // đọc lúc in: người đăng nhập hiện tại
const custName = (r: Receipt) => (r.bill.cust.type === 'walk' ? (r.bill.walkName ? 'Khách mua nhanh: ' + r.bill.walkName : 'Khách mua nhanh') : r.bill.cust.name);
/* KN-1C1: dòng khách trên phiếu — khách mua nhanh "Khách mua nhanh: Tên" (không thêm "Khách:"), khách có hồ sơ "Khách: Tên"; SĐT dòng riêng (Mẫu in "SĐT khách") */
type Party = NonNullable<PrintDoc['parties']>[number];
/* KHG-1: khách tổ chức in "Đơn vị · MST · Địa chỉ" (thiếu dòng nào bỏ dòng đó; thiếu tên đơn vị → tên khách). Tên gợi nhớ KHÔNG BAO GIỜ in */
type OrgC = { name: string; kind?: string; orgName?: string; mst?: string; orgAddr?: string };
export const orgRows = (c: OrgC, lb = 'Đơn vị'): Party[] => [[lb, c.orgName?.trim() || c.name], ...(c.mst?.trim() ? [['MST', c.mst.trim()] as Party] : []), ...(c.orgAddr?.trim() ? [['Địa chỉ', c.orgAddr.trim()] as Party] : [])];
export const orgOf = (cid?: string | null) => { const c = cid ? customers.find((x) => x.id === cid) : undefined; return c?.kind === 'tc' ? c : undefined; };
export const custRows = (c: { type: string; name: string; phone?: string } & Omit<OrgC, 'name'>, wn = '', wp = ''): Party[] => {
  const w = c.type === 'walk', ph = (w ? wp : c.phone ?? '').trim();
  return [...(w ? [wn.trim() ? ['Khách mua nhanh', wn.trim()] : ['Khách', 'Khách mua nhanh']] as Party[] : c.kind === 'tc' ? orgRows(c) : [['Khách', c.name] as Party]), ...(ph ? [['SĐT', ph, 'ph'] as Party] : [])];
};
/* KH-1C2: bill ghi cả người mua hộ (chịu nợ thì ghi rõ); người giới thiệu không in cho khách */
const buyerRow = (n?: string, payer?: string): Party[] => (n ? [['Người mua hộ', n + (payer === 'buyer' ? ' (chịu nợ)' : '')]] : []);
/* NL-1C3 "Người nhận: Tên · SĐT che giữa" (người lấy thay khách / công ty) */
const nlRow = (n?: string, p?: string, how?: string): Party[] => (n && n !== 'Chính chủ' ? [['Người nhận', `${n}${p ? ' · ' + mask(p) : ''}${how ? ' (' + how + ')' : ''}`]] : []);
/* PS-1: phiếu soạn chỉ tên khách (không SĐT) · số đơn đặt (DH · đợt) thay số bill */
const pickCust = (b: Bill) => billCust(b).filter((p) => p[2] !== 'ph' && p[0] !== 'SĐT');
const srcNo = (b: Bill) => (b.src?.kind === 'order' ? b.src.no + (b.src.batch ? ' · lần ' + b.src.batch : '') : '');
const billCust = (b: Bill) => [...custRows(b.cust, b.walkName, b.walkPhone), ...buyerRow(b.buyer?.name, b.buyer && b.payer === 'buyer' ? 'buyer' : '')];
/* BKH-1 ("đồng ý" 2026-11-24, wireframe bkh-1.html): phiếu đưa khách — khách lẻ in dòng chào (Mẫu in, chung cửa hàng; '' = không in) rồi "Khách: tên",
   "SĐT: số" mỗi thứ một dòng (không in chữ nội bộ "Khách mua nhanh"); khách có hồ sơ như cũ. Bản in lại dùng dòng chào của Bill khách */
export const HI0 = 'Kính gửi Quý Khách', HI_T = ['Bill khách', 'Bill tạm', 'Phiếu bảo hành'];
export const hiOf = (t: string) => (shop.store?.hi?.[t] ?? HI0).trim();
export const custHi = (t: string, c: { type: string; name: string; phone?: string } & Omit<OrgC, 'name'>, wn = '', wp = ''): Party[] => (c.type !== 'walk' ? custRows(c, wn, wp)
  : [...(hiOf(t) ? [['', hiOf(t), 'hi'] as Party] : []), ...(wn.trim() ? [['Khách', wn.trim()] as Party] : []), ...(wp.trim() ? [['SĐT', wp.trim(), 'ph'] as Party] : [])]);
const billHi = (t: string, b: Bill) => [...custHi(t, b.cust, b.walkName, b.walkPhone), ...buyerRow(b.buyer?.name, b.buyer && b.payer === 'buyer' ? 'buyer' : '')];
/* BKH-1: dòng Thu ngân / Máy theo khối Mẫu in "Thu ngân", "Máy" (dữ liệu đọc lúc in) */
const csRow = (): Party => ['Thu ngân', '', 'cs'];
const csNow = () => ({ u: store.user, q: store.quay });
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
/* SX-1 W5: bill khách (w 'b') chỉ in thành phần khi Hiện; phiếu soạn / giao (w 'p') trừ khi Ẩn · kq = SL đã sửa trên giỏ */
const kidsLn = (pid: string, qty: number, w: 'b' | 'p' = 'b', kq?: (number | null)[]) => {
  const p = byId(pid), sh = showOf(p);
  return p.cb && (w === 'b' ? sh === 'hien' : sh !== 'an') ? p.cb.items.map((k, j) => kidTxt({ ...k, q: kq?.[j] ?? k.q }, qty)).join('\n') : '';
};
/* HH-5b: dòng dịch vụ in kèm nội dung đã gõ (dịch vụ gõ giá: ghi chú dòng) · người làm (tuỳ chọn Mẫu in, mặc định ẩn) */
/* GC-1: ghi chú dòng in lên phiếu k (b bill · p soạn · s giao); thiếu np = chỉ phiếu soạn như trước */
/* KM-1: dòng tổng KM · câu quà tặng (giá trị hàng tặng; giảm không tính) — tắt ở Mẫu phiếu "Câu được tặng quà" */
const kmRow = (v: number): [string, number][] => (v ? [['KM / tặng', -v]] : []);
/* KM-1 (người dùng 2026-11-30): bill in giá bán + "* KM …" (không in lý do — nội bộ) · dòng quà 0đ (cả dòng tặng) mang thêm bản "Quà tặng" (kg, gl80)
   → Mẫu phiếu tắt "Quà tặng 0đ: in giá trị quà" thì dòng ghi 0 + "Quà tặng", giá trị quà ra khỏi Tạm tính / KM / tặng (doc.kmg) */
const kmWrap = <T extends { price: number; amt: number; l80: string }>(l: { km?: Km; qty: number; unit: string; as?: string | null }, v: number, o: T) =>
  !l.km || !v ? o : { ...o, km: kmBill(l.km, v), ...(v >= o.amt ? { kg: v, gl80: `${l.as ?? `${l.qty} ${l.unit}`} · Quà tặng` } : {}) };
const kmgOf = (xs: object[]) => xs.reduce((a: number, x) => a + ((x as { kg?: number }).kg ?? 0), 0) || undefined;
const kmqOf = (xs: [Km | undefined, number][]) => { const v = xs.reduce((a, [k, x]) => a + (k && (k.k === 'all' || k.k === 'n') ? x : 0), 0); return v ? `Quý khách được tặng quà trị giá ${fmt(v)}đ` : undefined; };
export const NP: [string, string][] = [['b', 'Bill khách'], ['p', 'Phiếu soạn'], ['s', 'Phiếu giao']];
export const nIn = (l: { note?: string; np?: string }, k: string) => !!l.note && (l.np ?? 'p').includes(k);
const svcSub = (l: Line) => [specV(byId(l.pid), l.vid), l.pid !== GO && (byId(l.pid).svc || nIn(l, 'b')) ? l.note : '', l.wn ? 'BH: ' + l.wn : '', snTxt(l.bh)].filter(Boolean).join(' · '); /* BH-5 model / serial · DV-4: điều kiện BH riêng của món trả sửa */
const whoLn = (l: Line) => Object.entries(l.who ?? {}).map(([k, w]) => (k ? byId(k).name + ' – ' : '') + w.n).join(' · ');
/* UD-1: phí giao gốc + dòng cửa hàng hỗ trợ (fee = phần khách trả) */
const feeRows = (fee: number, ud = 0): NonNullable<PrintDoc['totals']> => [...(fee + ud ? [['Phí giao', fee + ud] as [string, number]] : []), ...(ud ? [['Cửa hàng hỗ trợ giao', -ud] as [string, number]] : [])];
export function billDoc(r: Receipt, opts = r.opts): PrintDoc {
  const b = r.bill, c = payerOf(b), pc = ptsOf(b), g = groupOf(b), t = totals(b), add = r.pay.debt; /* KH-1: nợ theo bên chịu nợ, điểm theo bên nhận điểm */
  const lines = b.lines.map((l) => { const x = calc(l, g); return kmWrap(l, kmOf(l, g, x.total), { name: lineName(l), sub: svcSub(l), kids: kidsLn(l.pid, l.qty, 'b', l.kq), who: whoLn(l), q: l.as ? l.as + mpSfx(byId(l.pid), l) : `${l.qty} ${l.unit}`, price: phOf(l.as).n > 1 ? Math.round(x.total / phOf(l.as).n) : x.unitPrice, amt: x.total, l80: l.as ? amtTxt(l.as, x.total) + mpSfx(byId(l.pid), l) : `${l.qty} ${l.unit} × ${fmt(x.unitPrice)}` }); });
  if (b.ret) lines.push(...b.ret.rows.map((x) => ({ km: undefined, name: 'Trả: ' + lineName(x), sub: 'HĐ ' + b.ret!.hd, kids: '', who: '', q: `${x.qty} ${x.unit}`, price: 0, amt: -x.refund, l80: `trả ${x.qty} ${x.unit}` })));
  const tot: NonNullable<PrintDoc['totals']> = [['Tạm tính', t.sub + t.km], ...kmRow(t.km)];
  if (t.disc) tot.push(['Giảm giá', -t.disc]);
  if (b.ret?.giam) tot.push(['Giảm giá HĐ cũ (không hoàn)', b.ret.giam]); /* DTR-2 */
  if (t.pts) tot.push(['Đổi điểm', -t.pts]);
  if (t.pmh) tot.push([`Phiếu ${b.pmh!.code}`, -t.pmh]);
  tot.push(...feeRows(t.fee, b.delivery.on ? b.delivery.ud?.v : 0));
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
    type: 'Bill khách', title: 'HOÁ ĐƠN BÁN HÀNG', no: r.no, date: now(), def: 'K80', cs: csNow(), opts: ['kmg', 'kmq', 'sub', 'notes', 'debt', 'store', 'warl', 'kids', 'who', 'ph', 'thu', 'may', 'pv', ...(add > 0 && b.nl && b.nl.k !== 'cc' ? ['sign'] as const : [])], war: r.warl === false && !r.prints?.some((x) => x.k === 'war') ? [] : warLines(b), warl: r.warl,
    parties: [...billHi('Bill khách', b), ...(b.po?.trim() ? [['Số đơn khách', b.po.trim()] as Party] : []), ...nlRow(nlName(c.pick, b.nl), nlPhone(c.pick, b.nl), b.nl?.k === 'new' ? (b.nl.how === 'goi' ? `xác nhận: ${b.nl.w} (gọi)` : 'xác nhận PIN') : ''), csRow(), ...(b.delivery.on ? dlvRows(b.delivery, custName(r)) : [])],
    ...(add > 0 && b.nl && b.nl.k !== 'cc' ? { signs: ['Người nhận ký'] } : {}),
    cols: cSale, lines, totals: tot, kmg: kmgOf(lines), kmgOn: r.kmg, kmq: kmqOf(b.lines.map((l) => [l.km, kmOf(l, g)])), blocks: kv.length ? [{ id: 'debt', title: 'Công nợ · điểm', kv }] : [],
    notes: [b.note && b.noteOpts.bill ? 'Ghi chú: ' + b.note : '', /* DV-4 HĐ trả sửa: phí đã miễn + quy định BH chung */
      ...(b.sc ? [...(b.sc.mien ?? []).map((x) => `Đã miễn phí kiểm tra ${x.c} ${fmt(x.v)}đ`), ...(b.sc.left?.length ? [`Còn lại tại tiệm: ${b.sc.left.length} món: ${b.sc.left.join(', ')}`] : []), 'Quy định bảo hành: ' + svcp.war] : [])].filter(Boolean).join(' · ') || undefined, foot: foot(),
    ...(r.tam ? { bar: { svg: (() => { try { return barSvg(r.tam!); } catch { return ''; } })(), cap: `Số tạm ${r.tam} · bán lúc mất máy chủ · quét ở POS ra hoá đơn` } } : {}), /* OFF-1 Đợt 3 */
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
/* PS-1: o.who người soạn phiếu này · o.part "phần 1/2" · o.inc chỉ các dòng của người đó (khoá phiếu soạn, key dòng giỏ) · o.sum tờ tổng hợp (cột Người soạn) */
export function prePickDoc(b: Bill, add: boolean, cuts: Record<number, string> = {}, o: { who?: string; part?: string; inc?: (k: string, key?: number) => boolean; sum?: boolean } = {}): PrintDoc {
  const cutK = (k: string) => b.lines.filter((l) => pickKey(l) === k && cuts[l.key]).map((l) => cuts[l.key]).join('\n');
  const addCut = (k: string) => { const nw = cutK(k), old = b.pick?.cuts?.[k], now = nw.split('\n').filter((x) => x && !x.startsWith('(')).join(' · ');
    return [nw, old && old !== now ? `(bỏ cách cắt lần trước: ${old})` : ''].filter(Boolean).join('\n') || undefined; };
  const conv = (pid: string, unit: string, q: number) => {
    const p = byId(pid), u = p.units.find((x) => x.n === unit), main = p.units[0];
    return `${String(q).replace('.', ',')} ${unit}${u && u.f !== 1 ? ` = ${String(Math.round(q * u.f * 1000) / 1000).replace('.', ',')} ${main.n}` : ''}`;
  };
  const dl = pickDiff(b), tag = { thêm: '＋ THÊM', đổi: '± ĐỔI SL', bỏ: '✕ BỎ' } as const;
  const inc = o.inc ?? (() => true), sno = srcNo(b);
  const lines = add ? dl.filter((d) => inc(d.k)).map((d) => { const [pid, vid, unit, pour] = d.k.split('|'); return { name: `${tag[d.t]} · ${lineName({ pid, vid: pid === GO ? null : vid || null, note: vid })}${pour ? ' · đong lẻ' : ''}`, sub: d.from != null ? `trước ${d.from}` : '', q: conv(pid, unit, d.q), l80: conv(pid, unit, d.q), cuts: addCut(d.k) }; })
    : b.lines.filter((l) => inc(pickKey(l), l.key)).map((l) => ({ name: lineName(l) + kmPick(l.km, l.qty), sub: [noOf(byId(l.pid), l.vid) /* C2 2026-12-05: Mã số (có loại) */, specV(byId(l.pid), l.vid), phOf(l.as).n > 1 && 'đong riêng từng phần', nIn(l, 'p') && l.note].filter(Boolean).join(' · '), kids: kidsLn(l.pid, l.qty, 'p', l.kq), cuts: cuts[l.key], q: l.as ?? conv(l.pid, l.unit, l.qty), l80: (l.as ?? conv(l.pid, l.unit, l.qty)) + (o.sum && l.soan ? ' · ' + l.soan : '') + ' · thực soạn ……', shelf: shelfOf(byId(l.pid), l.vid) /* kệ riêng của loại */, th: '', who: o.sum ? l.soan || '' : undefined }));
  return { type: 'Phiếu soạn', title: (o.sum ? 'TỔNG HỢP SOẠN HÀNG' : add ? 'PHIẾU SOẠN HÀNG · BỔ SUNG' : 'PHIẾU SOẠN HÀNG') + (o.part ? ' · ' + o.part : ''), no: sno || 'B' + b.no,
    date: `${now()} · ${store.user}${sno && b.no ? ' · Bill B' + b.no : ''}`, def: 'K80', opts: ['sub', 'notes', 'sign', 'kids', 'cut'],
    ...(b.psn && !o.sum ? { bar: { svg: (() => { try { return barSvg(b.psn!); } catch { return ''; } })(), cap: `${b.psn} · Bill B${b.no}${b.cust.type !== 'walk' ? ' · ' + b.cust.name : b.walkName ? ' · ' + b.walkName : ''} · quét ở POS để đối chiếu` } } : {}), /* PSD-1 W3 */
    parties: [...pickCust(b), ['Nhận', b.delivery.on ? 'Giao tận nơi' : 'Lấy tại quầy'], ...(o.who ? [['Người soạn', o.who] as [string, string]] : [])],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'shelf', t: 'Kệ', p80: '@' }, ...(o.sum ? [{ k: 'who', t: 'Người soạn' }] : []), { k: 'th', t: 'Thực soạn' }], lines,
    totals: add || o.part ? [] : kgRow(shop.kgShow, 'ps', b.lines), /* CN-1: tổng chở cả phiếu (không in ở phiếu bổ sung / từng phần) */
    notes: !add && b.note && b.noteOpts.pick ? b.note : undefined, signs: [o.who ? 'Người soạn · ' + o.who : 'Người soạn'], foot: `Không giá · chỉ để lấy hàng · lần ${(b.pick?.n ?? 0) + 1}` };
}
/* In tạm (Alt+P): bill có giá cho khách xem / kiểm trước khi trả tiền; không số HĐ, không trừ kho */
export function tmpDoc(b: Bill): PrintDoc {
  const g = groupOf(b), t = totals(b), need = botOf(t.grand);
  const lines = b.lines.map((l) => { const x = calc(l, g); return kmWrap(l, kmOf(l, g, x.total), { name: lineName(l), sub: svcSub(l), kids: kidsLn(l.pid, l.qty, 'b', l.kq), who: whoLn(l), q: l.as ? l.as + mpSfx(byId(l.pid), l) : `${l.qty} ${l.unit}`, price: phOf(l.as).n > 1 ? Math.round(x.total / phOf(l.as).n) : x.unitPrice, amt: x.total, l80: l.as ? amtTxt(l.as, x.total) + mpSfx(byId(l.pid), l) : `${l.qty} ${l.unit} × ${fmt(x.unitPrice)}` }); });
  const tot: NonNullable<PrintDoc['totals']> = [['Tạm tính', t.sub + t.km], ...kmRow(t.km)];
  if (t.disc) tot.push(['Giảm giá', -t.disc]);
  if (t.pmh) tot.push([`Phiếu ${b.pmh!.code}`, -t.pmh]);
  tot.push(...feeRows(t.fee, b.delivery.on ? b.delivery.ud?.v : 0));
  if (t.dep) tot.push([`Đã cọc (${b.src?.no})`, -t.dep]);
  if (need !== t.grand) tot.push(['Bớt lẻ', need - t.grand]);
  tot.push(['CẦN THU', need, 'big']);
  return { type: 'Bill tạm', title: 'TẠM TÍNH – CHƯA THANH TOÁN', /* Mẫu in › Bill tạm (trước đây dùng chung cấu hình Bill khách) */ no: 'B' + b.no, date: `${now()} · in tạm lần ${(b.tmpN ?? 0) + 1}`, def: 'K80', opts: ['kmg', 'kmq', 'sub', 'notes', 'store', 'kids', 'who', 'ph', 'thu', 'may'], /* KM-1: Bill tạm có 2 ô KM như Bill khách (người dùng 2026-11-30) */
    parties: [...billHi('Bill tạm', b), csRow()], cs: csNow(), cols: cSale, lines, totals: tot, kmg: kmgOf(lines), kmq: kmqOf(b.lines.map((l) => [l.km, kmOf(l, g)])), notes: b.note && b.noteOpts.bill ? 'Ghi chú: ' + b.note : undefined, foot: 'Giá và tồn có thể thay đổi đến khi thanh toán.' };
}

/* Phiếu soạn hàng (nội bộ, không giá) · Phiếu giao hàng · Phiếu bảo hành — in kèm bill theo lựa chọn ở hộp thanh toán */
export function pickDoc(r: Receipt): PrintDoc {
  const b = r.bill;
  const who = [...new Set(b.lines.map((l) => l.soan?.trim()).filter(Boolean))].join(', ');
  return { type: 'Phiếu soạn', title: 'PHIẾU SOẠN HÀNG', no: r.no, date: now(), def: 'K80', opts: ['sub', 'notes', 'sign', 'kids', 'cut'], /* PS-1: chỉ tên khách · Đơn DH · người soạn đã chọn */
    parties: [...pickCust(b), ...(b.src?.kind === 'order' ? [['Đơn', srcNo(b)] as [string, string]] : []), ['Nhận', b.delivery.on ? 'Giao tận nơi' : 'Lấy tại quầy'], ...(who ? [['Người soạn', who] as [string, string]] : [])],
    cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'shelf', t: 'Kệ', p80: '@' }, { k: 'th', t: 'Thực soạn' }],
    lines: b.lines.map((l) => ({ name: lineName(l) + kmPick(l.km, l.qty), sub: [noOf(byId(l.pid), l.vid) /* C2 2026-12-05: Mã số (có loại) */, specV(byId(l.pid), l.vid), phOf(l.as).n > 1 && 'đong riêng từng phần', nIn(l, 'p') && l.note].filter(Boolean).join(' · '), kids: kidsLn(l.pid, l.qty, 'p', l.kq), cuts: r.cuts?.[l.key], q: l.as ? l.as + mpSfx(byId(l.pid), l) : `${l.qty} ${l.unit}`, shelf: shelfOf(byId(l.pid), l.vid) /* kệ riêng của loại */ })),
    totals: kgRow(shop.kgShow, 'ps', b.lines), /* CN-1: một dòng "Tổng chở ~ … kg" khi Chủ bật */
    notes: b.note && b.noteOpts.pick ? b.note : undefined, signs: [who ? 'Người soạn · ' + who : 'Người soạn'] };
}
/* Phiếu giao (POS + Giao nhận): một số cần thu; GN-6: phí khách chịu đã nằm trong số đó → dòng nhỏ "(đã gồm phí giao)" ngay dưới. Phí trả xe xem trên phần mềm */
export const feeIn = (fee: number, by: string) => (by === 'Khách' ? fee : 0);
export const codTot = (cod: number, fee: number, by: string, pre = 0): [string, number | string, ('big' | '')?][] =>
  cod > 0 ? [...(pre > 0 ? [['Đã trả trước', pre, ''] as [string, number, '']] : []) /* COD-1 */, ['CẦN THU KHI GIAO', cod, 'big'], ...(feeIn(fee, by) ? [['(số trên đã gồm phí giao)', '', ''] as [string, string, '']] : [])] /* người dùng 2026-11-30: bỏ số tiền phí ở dòng dưới (dễ nhầm là thu thêm) */ : [['Đã thanh toán', 'không thu tiền', 'big']];
/* IN-2: bill có giao → "Giao: tên · SĐT", "Địa chỉ", "Hẹn giao" mỗi thứ một dòng */
const dlvRows = (dv: Bill['delivery'], who: string): [string, string][] => [['Giao', [dv.name || who, dv.phone].filter(Boolean).join(' · ')], ['Địa chỉ', dv.addr], ...(dv.when ? [['Hẹn giao', whenTxt(dv.when)] as [string, string]] : [])];
/* IN-2 phiếu giao: Người nhận, SĐT chữ to đậm, Địa chỉ, Hẹn giao, Người giao (kèm SĐT) mỗi thứ một dòng (POS + Giao nhận dùng chung) */
export const shipParties = (x: { name: string; phone: string; addr: string; when?: string; drv?: string }): NonNullable<PrintDoc['parties']> => [
  ['Người nhận', x.name], ...(x.phone ? [['SĐT', x.phone, 'big'] as [string, string, 'big']] : []), ['Địa chỉ', x.addr || '—'],
  ...(x.when ? [['Hẹn giao', whenTxt(x.when)] as [string, string]] : []), ...(x.drv ? [['Người giao', x.drv] as [string, string]] : [])];
export function shipDoc(r: Receipt): PrintDoc {
  const b = r.bill, dv = b.delivery;
  return { type: 'Phiếu giao', title: 'PHIẾU GIAO HÀNG', no: r.no, date: now(), def: 'K80', opts: ['sub', 'notes', 'sign', 'store', 'kids'],
    parties: [...(b.cust.kind === 'tc' ? orgRows(b.cust).filter((p) => p[0] !== 'Địa chỉ') : []), ...shipParties({ name: dv.name || custName(r), phone: dv.phone, addr: dv.addr, when: dv.when, drv: dv.drvName })], cols: /* KHG-1 */ [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL', tot: true }],
    lines: b.lines.map((l) => ({ name: lineName(l) + kmPick(l.km, l.qty), sub: [specV(byId(l.pid), l.vid), phOf(l.as).n > 1 && 'đong riêng từng phần', nIn(l, 's') && l.note].filter(Boolean).join(' · '), kids: kidsLn(l.pid, l.qty, 'p', l.kq), q: l.as ? l.as + mpSfx(byId(l.pid), l) : `${l.qty} ${l.unit}`, l80: '' })),
    totals: [...codTot(codOf(r), dv.fee, dv.feeBy, r.need - codOf(r)), ...kgRow(shop.kgShow, 'pg', b.lines)], /* không in phí giao riêng: phí xe xem trên phần mềm · CN-1 tổng chở khi Chủ bật */
    notes: [dv.note, b.note && b.noteOpts.ship ? 'Ghi chú: ' + b.note : ''].filter(Boolean).join(' · ') || undefined, signs: ['Người nhận', 'Người giao'] }; /* GC-1C3 */
}
/* POS đợt 24/10 · C12: bill có hàng bảo hành → tự tick Phiếu bảo hành; dòng BH ghi cả loại (Ø21/1.6) */
/* GY-C3: bảo hành của dòng = riêng dòng (chỉ bill này) hoặc bảo hành đang áp của hàng (riêng hàng → nhóm), như máy chủ chốt vào dòng HĐ */
export const lineWar = (l: Line) => l.wty ?? (effWar(byId(l.pid)) || 'Không');
export const hasWar = (b: Bill) => b.lines.some((l) => lineWar(l) !== 'Không');
export const warLines = (b: Bill) => b.lines.filter((l) => lineWar(l) !== 'Không').map((l) => `BH ${lineName(l)}: ${lineWar(l)}`);
/* BHI-1 ("đồng ý" 2026-12-01, wireframe phieu-bh.html): thời hạn · từ ngày (ngày bán) → đến ngày từng dòng (A5 / A4 3 cột, K80 gộp 1 dòng) · ghi chú BH dòng in nghiêng */
type WarIn = { pid: string; vid: string | null; qty: number; unit: string; name: string; kids?: string; bh?: { m?: string; sn?: string[]; xd?: number; xs?: number }; w: string; n?: string; old?: boolean /* HĐ cũ chưa chốt thời hạn lúc bán */ };
const warCols: Col[] = [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL' }, { k: 'sr', t: 'Serial' }, { k: 'w', t: 'Thời hạn' }, { k: 'f', t: 'Từ ngày' }, { k: 't', t: 'Đến ngày' }];
const warRow = (x: WarIn, from: Date) => {
  const p = byId(x.pid), s = warSpan(x.w, from), sn = x.bh?.sn?.length ? x.bh.sn.join(', ') : '', wn = effWn(p);
  const xv = x.bh && x.bh.xd != null ? { d: x.bh.xd, s: x.bh.xs ?? 0 } : effXe(p); /* BH-5: phí xe chốt lúc bán (HĐ) · bill mới: theo hàng như máy chủ chốt */
  return { name: x.name, sub: [specV(p, x.vid), x.bh?.m && 'Model ' + x.bh.m, wn && 'BH: ' + wn, (xv.d || xv.s) && `Còn hạn, gửi NCC: ${xeTxt(xv, true)} (khách chịu)`].filter(Boolean).join(' · '),
    gn: x.n?.trim() || undefined, kids: x.kids, q: `${x.qty} ${x.unit}`, sr: sn, w: (s?.text ?? x.w) + (x.old ? ' (theo hàng hiện tại)' : ''), f: s?.from ?? '', t: s?.to ?? '',
    l80: [s ? `BH ${s.text}: ${s.from} → ${s.to}` : 'BH ' + x.w, sn && 'SN ' + sn].filter(Boolean).join(' · ') };
};
const warNotes = () => `Quy định bảo hành: ${svcp.war} · Mang theo phiếu này và hoá đơn khi bảo hành.`; /* DV-4: chung (Mẫu in › Dịch vụ) + riêng dưới tên hàng */
export function warDoc(r: Receipt): PrintDoc {
  const ls = r.bill.lines.filter((l) => lineWar(l) !== 'Không'), d0 = new Date();
  return { type: 'Phiếu bảo hành', title: 'PHIẾU BẢO HÀNH', no: 'BH-' + r.no, date: now(), def: 'A5', opts: ['sub', 'notes', 'store', 'kids', 'ph'], parties: [...billHi('Phiếu bảo hành', r.bill), ['Hoá đơn', r.no], ['Ngày bán', fmtDate(d0)]],
    cols: warCols, lines: ls.map((l) => warRow({ pid: l.pid, vid: l.vid, qty: l.qty, unit: l.unit, name: lineName(l), kids: kidsLn(l.pid, l.qty, 'b', l.kq), bh: l.bh, w: lineWar(l), n: l.bhn }, d0)), notes: warNotes() };
}
/* BHI-1 in lại phiếu BH từ HĐ: thời hạn chốt lúc bán (HĐ cũ chưa chốt → theo hàng hiện tại) · bỏ dòng trả hết, trả một phần in SL còn · ghi chú sửa chỉ lần in này */
export const invWar = (l: Invoice['lines'][number]) => l.wty || effWar(byId(l.pid)) || 'Không';
export const invSale = (h: Invoice) => (h.d ? new Date(h.d + 'T00:00:00') : new Date(Date.now() - h.day * 864e5));
export function invWarRows(h: Invoice, back: number[] = []) {
  return h.lines.map((l, i) => ({ l, i, q: Math.round((l.qty - (back[i] ?? 0)) * 1000) / 1000 })).filter((x) => x.q > 0 && invWar(x.l) !== 'Không');
}
export function invWarDoc(h: Invoice, back: number[] = [], notes: Record<number, string> = {}): PrintDoc {
  const d0 = invSale(h);
  return { type: 'Phiếu bảo hành', title: 'PHIẾU BẢO HÀNH', no: 'BH-' + h.no, date: now(), def: 'A5', opts: ['sub', 'notes', 'store', 'kids', 'ph'], parties: [...invWho(h), ['Hoá đơn', h.no], ['Ngày bán', fmtDate(d0)]],
    cols: warCols, lines: invWarRows(h, back).map(({ l, i, q }) => warRow({ pid: l.pid, vid: l.vid, qty: q, unit: l.unit, name: lineName({ pid: l.pid, vid: l.vid, note: l.note }), kids: kidsLn(l.pid, q), bh: l.bh, w: invWar(l), old: !l.wty, n: notes[i] ?? l.bh?.n }, d0)),
    notes: warNotes(), foot: `*** BẢN IN LẠI · ${hm()} · ${store.user} ***` };
}

function invWho(h: Invoice) {
  const walk = h.cid === 'walk', who = walk ? custHi('Bill khách', { type: 'walk', name: '' }, h.wnm ?? h.name.replace(/^Khách mua nhanh:? ?/, ''), h.wph)
    : h.roles?.khach ? custRows({ type: 'x', name: h.roles.khach }) : custRows({ ...orgOf(h.cid), type: 'x', name: h.name, phone: customers.find((c) => c.id === h.cid)?.phone });
  who.push(...buyerRow(h.roles?.buyer, h.roles?.payer), ...(h.po ? [['Số đơn khách', h.po] as Party] : []), ...nlRow(h.pick?.n, h.pick?.p, h.pick?.how)); /* KH-1 · NL-1C3 · C4 */
  return who;
}
/* In lại HĐ từ sổ hoá đơn (P10 · L5): dòng BẢN IN LẠI lần n */
export function invDoc(h: Invoice): PrintDoc {
  const sum = h.lines.reduce((s, l) => s + l.total, 0);
  const t = h.t, tot: NonNullable<PrintDoc['totals']> = [];
  if (t) { /* như bill gốc (billDoc): phí giao khách chịu, giảm, điểm, cọc, trả hàng, bớt lẻ */
    tot.push(['Tạm tính', t.sub + (t.km ?? 0)], ...kmRow(t.km ?? 0));
    if (t.disc) tot.push(['Giảm giá', -t.disc]);
    if (t.pts) tot.push(['Đổi điểm', -t.pts]);
    if (t.pmh) tot.push([`Phiếu ${t.pmh.code}`, -t.pmh.v]);
    tot.push(...feeRows(t.fee, t.ud?.giao));
    if (t.dep) tot.push([`Đã cọc${t.depNo ? ` (${t.depNo})` : ''}`, -t.dep]);
    if (t.ret) tot.push(['Trả hàng', -t.ret]);
    if (t.bot) tot.push(['Bớt lẻ', -t.bot]);
    if (t.feeOff) tot.push(['Bỏ phí giao (khách tự lấy)', -t.feeOff]);
  }
  tot.push([t?.ret ? 'KHÁCH BÙ' : 'TỔNG', t ? t.total - (t.feeOff ?? 0) : sum, 'big']);
  /* IN-8C2: như bill gốc (tiền từng cách trả); HĐ cũ chưa có pays thì giữ một dòng "Thanh toán" */
  tot.push(...(h.pays ? payRows(h.pays, h.given?.change ?? 0) : [['Thanh toán', h.pay] as [string, string]]));
  const who = invWho(h);
  /* IN-7C4: HĐ chưa in lần nào (xem trước rồi bỏ qua in) → in bản đầu, không ghi "BẢN IN LẠI" */
  return { type: h.pr === false ? 'Bill khách' : 'Bản in lại', title: 'HOÁ ĐƠN BÁN HÀNG', no: h.no, date: `${h.day ? h.day + ' ngày trước · ' : ''}${h.time}`, def: 'K80', opts: ['kmg', 'kmq', 'sub', 'notes', 'store', 'kids', 'ph', 'thu'],
    parties: [...who, csRow()], cs: { u: h.by, q: '' }, cols: cSale,
    lines: h.lines.map((l) => kmWrap(l, l.km?.v ?? 0, { name: lineName({ pid: l.pid, vid: l.vid, note: l.note }), sub: [specV(byId(l.pid), l.vid), l.pid !== GO && (byId(l.pid).svc || nIn(l, 'b')) && l.note, snTxt(l.bh)].filter(Boolean).join(' · '), kids: kidsLn(l.pid, l.qty), q: lnQ(l), ...((gs) => ({ price: Math.round(phOf(l.as).n > 1 ? gs / phOf(l.as).n : gs / l.qty), amt: gs, l80: l.as ? amtTxt(l.as, gs) : `${lnQ(l)} × ${fmt(Math.round(gs / l.qty))}` }))(l.total + (l.km?.v ?? 0)) })), kmq: kmqOf(h.lines.map((l) => [l.km, l.km?.v ?? 0])), kmg: kmgOf(h.lines.map((l) => (l.km && !l.total ? { kg: l.km.v } : {}))),
    totals: tot, notes: h.note, foot: h.pr === false ? foot() : reFoot() };
}

/* Phiếu thu nợ (hộp Thu nợ) */
export function debtDoc(d: { no: string; at: string; how: string; alloc: { no: string; amt: number; left: number }[]; disc: number; rest: number; over: string; before: number; cho?: string[]; gl?: number }, c: Customer): PrintDoc {
  const tot: NonNullable<PrintDoc['totals']> = [['Khách trả', d.how || '—', 'big']];
  if (d.disc) tot.push(['Giảm nợ', d.disc]);
  if (d.rest > 0) tot.push([d.over === 'refund' ? 'Trả lại khách' : 'Ghi trả trước', d.rest]);
  tot.push(['Nợ trước', d.before], ...(d.gl != null ? [['Còn nợ phần ' + d.cho!.join(' · '), d.gl] as [string, number]] : []), [d.gl != null ? 'Còn nợ tổng ' + c.name : 'Nợ còn lại', c.debt]);
  return { type: 'Phiếu thu nợ', title: 'PHIẾU THU NỢ', no: d.no, date: d.at, def: 'K80', opts: ['notes', 'sign', 'store'], parties: [['Khách', c.name], ...(d.cho?.length ? [['Thu cho', d.cho.join(' · ')] as [string, string]] : []), cashier()],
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
/* KM-1 đợt 2 W7: phiếu quà tặng riêng (in kèm bill khi tick) — hàng tặng + tên chương trình (bộ KM; KM tay không ghi lý do) · chỗ ký khách đã nhận quà */
export const giftLines = (b: Bill) => b.lines.filter((l) => l.km && (l.km.k === 'all' || l.km.k === 'n'));
export const hasGift = (b: Bill) => giftLines(b).length > 0;
export function kmDoc(r: Receipt): PrintDoc {
  const b = r.bill;
  return { type: 'Phiếu quà tặng', title: 'PHIẾU QUÀ TẶNG / KM', no: 'KM-' + r.no, date: now(), def: 'K80', opts: ['sub', 'notes', 'sign', 'store'],
    parties: [...billHi('Bill khách', b), ['Hoá đơn', r.no]], cols: [{ k: 'name', t: 'Quà tặng', main: true }, { k: 'q', t: 'SL', tot: true }],
    lines: giftLines(b).map((l) => ({ name: lineName(l), sub: [specV(byId(l.pid), l.vid), l.km!.set && l.km!.w].filter(Boolean).join(' · '), q: `${l.km!.k === 'all' ? l.qty : l.km!.x} ${l.unit}` })),
    signs: ['Khách đã nhận quà', 'Người giao'] };
}
/* UD-1 đợt 2: phiếu mua hàng — tờ riêng (lệnh in riêng → máy K80 cắt giữa HĐ và phiếu); n = lần in (≥ 2 ghi IN LẠI) */
export function vcDoc(x: Vc, n = 1): PrintDoc {
  return { type: 'Phiếu mua hàng', title: 'PHIẾU MUA HÀNG' + (n > 1 ? ` · IN LẠI lần ${n}` : ''), no: x.code, date: now(), def: 'K80', opts: ['store', 'logo'],
    bar: { svg: (() => { try { return barSvg(x.code); } catch { return ''; } })(), cap: x.code },
    parties: [['Giá trị', fmt(x.v) + 'đ', 'big'], ['Dùng cho lần mua sau từ', fmt(x.min) + 'đ'], ['Hạn dùng', ddmmyy(x.exp)], ...(x.cn ? [['Khách', x.cn] as [string, string]] : []), ['Từ HĐ', x.inv]],
    foot: 'Mỗi đơn dùng 1 phiếu · không đổi tiền mặt' + (x.cn ? ' · chỉ khách có tên trên phiếu' : '') };
}
const pmhDoc = (r: Receipt) => vcDoc(r.ph!);
export const PRINTS = { bill: billDoc, pick: pickDoc, ship: shipDoc, war: warDoc, km: kmDoc, pmh: pmhDoc };
/* IN-7C3: Mẫu in › Bill khách "Xem trước khi in" (mặc định bật, lưu theo máy) — bật: HOÀN TẤT chỉ lưu, hộp Hoàn tất mới gửi in */
export const pvOn = () => loadCfg()['Bill khách']?.show?.pv ?? true;
/* gửi các phiếu đã chọn của một HĐ (bill: theo tuỳ chọn nợ / điểm đang chọn); opt: đè tuỳ chọn Mẫu in cho lần in này (VD SĐT khách) */
export function printAll(r: Receipt, ps: { k: keyof typeof PRINTS; size: Size; n: number }[], toast: Parameters<typeof sendPrint>[1], opts = r.opts, opt: Partial<Record<Opt, boolean>> = {}) {
  for (const x of ps) {
    if ((x.k === 'war' && !hasWar(r.bill)) || (x.k === 'km' && !hasGift(r.bill)) || (x.k === 'pmh' && r.ph?.st !== 'con')) continue;
    void printDoc(x.k === 'bill' ? billDoc(r, opts) : PRINTS[x.k](r), toast, { size: x.size, copies: x.n, ref: x.k === 'bill' ? r.no : `${x.k}-${r.no}`, opt });
  }
}
