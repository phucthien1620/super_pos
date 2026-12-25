/* Báo giá (QUO/QEV) & đơn đặt (ORD), chuyển từ docs/wireframes/_shared/docs.js + bao-gia.html + _shared/qdoc.js (Phần B đã duyệt).
   Bản thật (bước 7c): máy chủ giữ cọc / lần giao / SL chốt (backend/quotes); ở đây tính để hiện + chạy bản dữ liệu giả (docOps.ts). */
import { nb } from './nb';
import { quoteRules } from '../data/docs';
import { byId, customers, walk } from '../data/mock';
import { fmt, unitOf } from './pricing';
import { fullName } from './variant';
import { mkOf, mpSfx, phOf } from './small';

export interface DocLine { pid: string; vid: string | null; note?: string /* hàng gõ tay: tên gõ */; unit: string; qty: number; price: number; as?: string /* POS-3 chữ lượng nhỏ "2 xị" */; mp?: boolean /* theo giá đơn vị chính */; pk?: boolean /* POS-5 đã bấm áp giá gói */; cq?: number | null; dq?: number; ok?: boolean /* dòng dưới sàn đã duyệt (V2) */; tmp?: string /* BH-4 mã hàng tạm mua ngoài */; at?: string /* nơi mua */; wt?: number /* BDH-1 C3: thiếu hàng lúc lập đơn (chờ hàng về) */ }
export interface FreeLine { name: string; unit: string; qty: number; price: number; cq?: number | null; buy?: number /* BH-4 giá mua dự kiến (chỉ đơn đặt, Chủ / Người nhà) */; at?: string; tmp?: string /* HH-6: dùng lại hàng tạm cũ (mã nội bộ) */ }
export type RecvMode = 'pickup' | 'ship' | 'proxy' | 'bus';
export interface Recv { mode: RecvMode; name?: string; phone?: string; addr?: string; fee?: number; feeBy?: 'Khách' | 'Cửa hàng'; note?: string; when?: string; wt?: string /* GH-1 giờ hẹn giao: 14:30 | Sáng | Chiều | Tối */; zone?: string }
export interface Batch { n: number; off: number; st: 'Chờ giao' | 'Đã giao'; bill?: string; lines: { i: number; qty: number }[]; recv?: Recv; due?: string; keep?: number }
export interface Disc { type: 'vnd' | 'pct'; val: number }
export interface Follow { off: number; t: string; by?: string; k?: string; ch?: 'zalo' | 'in'; n?: number; last?: number }
export interface Doc {
  no: string; kind: 'quote' | 'order'; cid: string; staff: string; madeOff: number; status: string; ver: number;
  lines: DocLine[]; free?: FreeLine[]; note?: string;
  expOff?: number; closedOff?: number; why?: string; wish?: string; bill?: string; toOrder?: string;
  versions?: { v: number; off: number; total: number; note: string }[]; follow?: Follow[];
  disc?: Disc; sent?: { ch: 'zalo' | 'in'; off: number }; callOff?: number | null; /* Q4 giảm tổng · C4 đã gửi khách, hẹn gọi lại */
  dep?: number; depM?: string; depUsed?: number; hold?: boolean; remind?: number; snooze?: number; from?: string;
  batches?: Batch[]; recv?: Recv; log?: Follow[];
  tel?: { ph?: string; name?: string /* BGL-3 */; p3: string; note: string; at: string; n?: number; nb?: number }; /* BGL-1 báo giá ĐT không khách (cid = '') · BGL-2 n / nb: số này xin bao nhiêu lần / có mua (chỉ khi ≥ 2) */
  mk?: string; /* BDH-1 C3: giờ lập (ISO, máy chủ) */
}

const pad = (n: number) => String(n).padStart(2, '0');
export const dm = (off?: number) => { if (off == null) return ''; const d = new Date(); d.setDate(d.getDate() + off); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1); };
export const lineName = (l: Pick<DocLine, 'pid' | 'vid'> & { note?: string }) => fullName(l);
const all = (d: Doc): (DocLine | FreeLine)[] => [...d.lines, ...(d.free ?? [])];
/* BGL-3: khách của phiếu — báo giá ĐT không lưu hồ sơ thì lấy tên + SĐT ghi trên phiếu (xem, in, Zalo, tìm, nạp vào giỏ) */
export const phTxt = (p: string) => (/^0\d{9}$/.test(p) ? `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7)}` : p);
export const docCust = (d: Pick<Doc, 'cid' | 'tel'>, none = 'Khách gọi ĐT') => (d.tel && !d.cid ? { ...walk, name: d.tel.name || none, phone: phTxt(d.tel.ph ?? '') } : customers.find((c) => c.id === d.cid) ?? walk);
export const total = (d: Pick<Doc, 'lines' | 'free'>) => [...d.lines, ...(d.free ?? [])].reduce((s, l) => s + Math.round(l.price * l.qty), 0);
export const closedVal = (d: Doc) => all(d).reduce((s, l) => s + Math.round(l.price * (l.cq ?? 0)), 0);
export const isOpen = (d: Doc) => ['Nháp', 'Chưa gửi', 'Đã gửi', 'Đang giữ', 'Giao một phần'].includes(d.status);
export const expired = (d: Doc) => d.kind === 'quote' && d.expOff != null && d.expOff < 0 && isOpen(d);
export const nearExp = (d: Doc) => d.kind === 'quote' && isOpen(d) && d.expOff != null && d.expOff <= 1;
/* QUO-13: khách đã chốt nhưng chưa lập bill / đơn đặt */
export const waitLink = (d: Doc) => d.kind === 'quote' && d.status.startsWith('Chốt') && !d.bill && !d.toOrder;
/* C4: tới hẹn gọi lại khách */
export const callDue = (d: Doc) => d.kind === 'quote' && isOpen(d) && d.callOff != null && d.callOff <= 0;
export const needFollow = (d: Doc) => nearExp(d) || waitLink(d) || callDue(d);
export const age = (d: Doc) => -d.madeOff;
/* D3: đợt hẹn giao đã quá ngày mà chưa giao */
export const isoToday = () => { const t = new Date(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
export const lateB = (d: Doc) => (d.kind === 'order' && isOpen(d) ? (d.batches ?? []).filter((b) => b.st !== 'Đã giao' && b.due && b.due < isoToday()) : []);
export const orderLate = (d: Doc) => d.kind === 'order' && isOpen(d) && ((!!d.remind && age(d) >= (d.snooze ?? d.remind)) || lateB(d).length > 0);
/* BH-2 (DUYỆT WIREFRAME 2026-11-01): số ngày còn tới hạn — báo giá: hết hạn; đơn đặt: đợt chưa giao hẹn sớm nhất (chưa chia đợt: ngày hẹn nhận hàng). null = không có hạn */
export const NEAR = 2;
const dIso = (v: string) => Math.round((new Date(v.slice(0, 10) + 'T00:00:00').getTime() - new Date(isoToday() + 'T00:00:00').getTime()) / 864e5);
export function dueDays(d: Doc): number | null {
  if (!isOpen(d)) return null;
  if (d.kind === 'quote') return d.expOff ?? null;
  const ds = (d.batches ?? []).filter((b) => b.st !== 'Đã giao' && b.due).map((b) => dIso(b.due!));
  return ds.length ? Math.min(...ds) : !d.batches?.length && d.recv?.when ? dIso(d.recv.when) : null;
}
export const nearDue = (d: Doc) => { const n = dueDays(d); return n != null && n <= NEAR; };
export const dmIso = (v?: string) => (v ? v.slice(8, 10) + '/' + v.slice(5, 7) : '');
export const remain = (l: DocLine) => Math.max(0, Math.round((l.qty - (l.dq ?? 0)) * 1000) / 1000);
export const delivered = (d: Doc) => d.lines.some((l) => (l.dq ?? 0) > 0);
export const depLeft = (d: Doc) => Math.max(0, (d.dep ?? 0) - (d.depUsed ?? 0));
export function orderStatus(d: Doc) {
  if (d.status === 'Đã huỷ' || d.status === 'Đã chốt thiếu') return d.status;
  if (d.lines.every((l) => remain(l) === 0)) return 'Hoàn tất';
  return delivered(d) ? 'Giao một phần' : 'Đang giữ';
}
export const orderVals = (d: Doc) => {
  const tot = total(d), got = d.lines.reduce((s, l) => s + Math.round(l.price * (l.dq ?? 0)), 0);
  return { tot, got, rest: tot - got };
};
export const nextNo = (docs: Doc[], pre: 'BG' | 'DH') =>
  pre + '-' + pad4(docs.filter((d) => d.no.startsWith(pre)).reduce((m, d) => Math.max(m, +d.no.slice(3)), 0) + 1);
const pad4 = (n: number) => String(n).padStart(4, '0');

/* ORD-02: hàng giữ chỗ = phần chưa giao của các đơn đang mở có giữ hàng (đơn vị gốc). Tính ra, không cộng/trừ tay nên không lệch */
export const reservedOf = (docs: Doc[], pid: string, vid: string | null) =>
  docs.filter((d) => d.kind === 'order' && d.hold && isOpen(d))
    .flatMap((d) => d.lines).filter((l) => l.pid === pid && l.vid === vid)
    .reduce((s, l) => s + remain(l) * unitOf(byId(l.pid), l.unit, l.vid).f, 0);

/* QUO-05: SL chốt từng dòng → trạng thái */
export function resultStatus(lines: { qty: number }[], cq: number[]) {
  const full = lines.every((l, i) => cq[i] >= l.qty), zero = cq.every((q) => q <= 0);
  return zero ? 'Không chốt' : full ? 'Chốt toàn phần' : 'Chốt một phần';
}

/* QEV: đánh giá khách theo lịch sử báo giá */
export function evalOf(docs: Doc[], cid: string) {
  const qs = docs.filter((d) => d.kind === 'quote' && d.cid === cid && !d.tel), r = quoteRules; /* BGL-1 R14: BG ĐT không tính */
  const decided = qs.filter((d) => !isOpen(d)), won = decided.filter((d) => d.status.startsWith('Chốt'));
  const val = decided.reduce((s, d) => s + total(d), 0), cval = decided.reduce((s, d) => s + closedVal(d), 0);
  let qty = 0, cq = 0; decided.forEach((d) => all(d).forEach((l) => { qty += l.qty; cq += l.cq ?? 0; }));
  const days = won.filter((d) => d.closedOff != null).map((d) => d.closedOff! - d.madeOff);
  const why: Record<string, number> = {}; decided.forEach((d) => { if (d.why) why[d.why] = (why[d.why] ?? 0) + 1; });
  const rate = decided.length ? Math.round((won.length * 100) / decided.length) : 0;
  return {
    n: qs.length, decided: decided.length, rate, rateVal: val ? Math.round((cval * 100) / val) : 0, rateQty: qty ? Math.round((cq * 100) / qty) : 0,
    days: days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : null,
    why: Object.keys(why).sort((a, b) => why[b] - why[a]).map((k) => `${k} (${why[k]})`),
    label: qs.length < r.minQuotes ? 'Chưa đủ dữ liệu' : rate >= r.good ? 'Tốt' : rate < r.low ? 'Thấp' : 'Trung bình',
  };
}

/* ORD-12: kiểm lần khách sửa đơn. Dòng mới mang oi = vị trí cũ (dòng thêm mới không có) */
export function orderEditCheck(d: Doc, lines: (DocLine & { oi?: number })[]) {
  const bad: string[] = [];
  for (const b of d.batches ?? []) {
    if (b.st === 'Đã giao') continue;
    for (const x of b.lines) {
      const nl = lines.find((l) => l.oi === x.i), left = nl ? nl.qty - (nl.dq ?? 0) : 0;
      if (left < x.qty) bad.push(`Lần ${b.n}: ${lineName(d.lines[x.i])} cần ${x.qty}, còn ${left}`);
    }
  }
  const rest = lines.reduce((s, l) => s + Math.round(l.price * (l.qty - (l.dq ?? 0))), 0);
  return { bad, rest, depOver: Math.max(0, depLeft(d) - rest) };
}
/* áp lần sửa: đợt giao trỏ dòng theo vị trí → đổi sang vị trí mới */
export function applyOrderEdit(d: Doc, lines: (DocLine & { oi?: number })[], why: string, by: string): Doc {
  const map: Record<number, number> = {};
  lines.forEach((l, j) => { if (l.oi != null) map[l.oi] = j; });
  const old = total(d), ver = (d.ver ?? 1) + 1;
  const n: Doc = {
    ...d, ver,
    lines: lines.map(({ oi: _, ...l }) => l),
    batches: d.batches?.map((b) => ({ ...b, lines: b.lines.map((x) => ({ ...x, i: map[x.i] })) })),
  };
  n.versions = [...(d.versions ?? [{ v: 1, off: d.madeOff, total: old, note: 'Bản đầu' }]), { v: ver, off: 0, total: total(n), note: why }];
  n.log = [...(d.log ?? []), { off: 0, by, t: `Khách sửa đơn (v${ver}): ${why} · ${fmt(old)} → ${fmt(total(n))}đ` }];
  n.status = orderStatus(n);
  return n;
}

/* ORD-13: hình thức nhận hàng · mặc định theo đơn, đợt có thể đặt riêng */
export const RECV: Record<RecvMode, string> = { pickup: 'Khách tới lấy', ship: 'Giao tận nơi', proxy: 'Người khác lấy hộ', bus: 'Gửi xe / chành' };
export const recvOf = (d: Doc, b?: Batch): Recv => b?.recv ?? d.recv ?? { mode: 'pickup' };
export function recvTxt(r: Recv) {
  const w = r.when ? ' · hẹn ' + r.when.split('-').reverse().slice(0, 2).join('/') : '';
  const fee = ` · phí ${fmt(r.fee ?? 0)}đ (${r.feeBy ?? 'Khách'} chịu)`;
  if (r.mode === 'ship') return `Giao tận nơi: ${[r.name, r.phone, r.addr].filter(Boolean).join(' · ')}${fee}${w}`;
  if (r.mode === 'proxy') return `Người khác lấy hộ: ${r.name} · ${r.phone}${r.note ? ' · ' + r.note : ''}${w}`;
  if (r.mode === 'bus') return `Gửi xe / chành: ${r.name}${r.phone ? ' · ' + r.phone : ''} · nhận tại ${r.addr || '—'}${fee}${w}`;
  return 'Khách tới lấy tại cửa hàng' + w;
}
export const recvMissing = (r: Recv) => ({ ship: ['phone', 'addr'], proxy: ['name', 'phone'], bus: ['name'], pickup: [] }[r.mode] as (keyof Recv)[]).filter((k) => !String(r[k] ?? '').trim());
/* chỉ giữ các trường của cách nhận đang chọn */
export const recvKeep = (r: Recv): Recv => r.mode === 'pickup' ? { mode: 'pickup', when: r.when } : r.mode === 'proxy' ? { mode: 'proxy', name: r.name, phone: r.phone, note: r.note, when: r.when } : { ...r, note: undefined };

/* POS-06/QUO-13/ORD-08: dòng nạp vào giỏ. Báo giá đã chốt → SL chốt; đơn → đợt giao hoặc toàn bộ phần còn lại */
/* POS-3: cột SL / đơn giá của dòng phiếu — dòng lượng nhỏ hiện chữ lượng "2 xị (theo giá lít)" và giá một mốc, tiền giữ nguyên */
export function docQ(l: DocLine): { q: string; price: number; amt: number } {
  const amt = Math.round(l.price * l.qty);
  if (!l.as) return { q: `${l.qty} ${l.unit}`, price: l.price, amt };
  const p = byId(l.pid), mk = mkOf(p, l);
  const ph = phOf(l.as).n; /* PH-1: giá một phần */
  return { q: l.as + mpSfx(p, l), price: ph > 1 ? Math.round(amt / ph) : mk ? Math.round(amt / mk.n) : amt, amt };
}
export function docRows(d: Doc, batch?: number): { i: number; qty: number }[] {
  if (d.kind === 'quote') return d.lines.map((l, i) => ({ i, qty: d.status.startsWith('Chốt') ? l.cq ?? 0 : l.qty })).filter((r) => r.qty > 0);
  const b = d.batches?.find((x) => x.n === batch);
  return b ? b.lines.map((x) => ({ ...x })) : d.lines.map((l, i) => ({ i, qty: remain(l) })).filter((r) => r.qty > 0);
}
/* bill lập từ phiếu đã thanh toán: báo giá SL chốt = SL thực bán (QUO-06/13); đơn cộng đã giao, đóng đợt, trừ cọc (ORD-08/09) */
export function applyBill(d: Doc, sold: { i: number; qty: number }[], no: string, dep: number, batch?: number): Doc {
  const q = (i: number) => sold.filter((x) => x.i === i).reduce((s, x) => s + x.qty, 0);
  if (d.kind === 'quote') {
    const cq = d.lines.map((_, i) => q(i));
    return { ...d, lines: d.lines.map((l, i) => ({ ...l, cq: cq[i] })), status: resultStatus(d.lines, cq), closedOff: d.closedOff ?? 0, bill: no };
  }
  const lines = d.lines.map((l, i) => ({ ...l, dq: Math.round(((l.dq ?? 0) + q(i)) * 1000) / 1000 }));
  const got = sold.filter((x) => x.qty > 0);
  const batches = batch != null
    ? d.batches!.map((b) => (b.n === batch ? { ...b, st: 'Đã giao' as const, bill: no, lines: got } : b))
    : [...(d.batches ?? []), { n: (d.batches?.length ?? 0) + 1, off: 0, st: 'Đã giao' as const, bill: no, lines: got }];
  const n: Doc = { ...d, lines, batches, depUsed: (d.depUsed ?? 0) + dep };
  return { ...n, status: orderStatus(n) };
}

/* đổi cách nhận cả đơn: đợt đã giao giữ cách nhận lúc giao */
export function setOrderRecv(d: Doc, r: Recv, by: string): Doc {
  const was = recvOf(d);
  return {
    ...d, recv: r,
    batches: d.batches?.map((b) => (b.st === 'Đã giao' && !b.recv ? { ...b, recv: was } : b)),
    log: [...(d.log ?? []), { off: 0, by, t: `Đổi cách nhận: ${RECV[was.mode]} → ${RECV[r.mode]}` }],
  };
}

/* Q3 · Q4: tổng phiếu = tiền hàng − giảm (đ / %) + phí giao khách chịu. Đơn đặt: phí giao tính theo từng đợt (không cộng ở tổng đơn) */
export const shipLike = (r?: Recv) => !!r && (r.mode === 'ship' || r.mode === 'bus');
export function sums(d: Pick<Doc, 'lines' | 'free' | 'disc'>, r: Recv = { mode: 'pickup' }) {
  const sub = total(d), dc = d.disc, disc = !dc?.val ? 0 : Math.min(sub, dc.type === 'pct' ? Math.round((sub * Math.min(100, dc.val)) / 100) : dc.val);
  const fee = shipLike(r) ? r.fee ?? 0 : 0, kh = (r.feeBy ?? 'Khách') === 'Khách';
  return { sub, disc, fee: kh ? fee : 0, shopFee: kh ? 0 : fee, tot: sub - disc + (kh ? fee : 0), r };
}
export const docTot = (d: Doc) => sums(d, d.kind === 'order' ? undefined : d.recv).tot;
export const discTxt = (d: Pick<Doc, 'disc'>) => (d.disc?.val && d.disc.type === 'pct' ? `Giảm ${d.disc.val}%` : 'Giảm');
export function sumLines(d: Doc): [string, string][] {
  const s = sums(d, d.kind === 'order' ? undefined : d.recv), out: [string, string][] = [['Tiền hàng', fmt(s.sub)]];
  if (s.disc) out.push([discTxt(d), '−' + fmt(s.disc)]);
  if (shipLike(s.r)) out.push([(s.r.mode === 'ship' ? 'Phí giao' : 'Phí gửi xe') + (s.r.zone ? ` (${s.r.zone})` : ''), s.fee ? fmt(s.fee) : 'cửa hàng chịu']);
  out.push(['TỔNG', fmt(s.tot)]);
  return out;
}
/* D1: tiền của đơn sau giảm — tổng · đã giao · còn lại · cọc còn · khách còn phải trả */
export function ordMoney(d: Doc) {
  const s = sums(d), got = orderVals(d).got, dc = d.disc;
  const gotNet = !s.disc || !got ? got : dc!.type === 'pct' ? got - Math.round((got * Math.min(100, dc!.val)) / 100) : Math.max(0, got - s.disc);
  const rest = Math.max(0, s.tot - gotNet), left = depLeft(d);
  return { sub: s.sub, disc: s.disc, tot: s.tot, got: gotNet, rest, dep: left, pay: Math.max(0, rest - left), over: Math.max(0, left - rest) };
}
/* Q1: chép gửi Zalo — chữ gọn, không vốn / lãi; có giảm, vận chuyển, hiệu lực */
export function zaloText(d: Doc, cust: { name: string }, store: { name: string; phone?: string }) {
  const r = d.recv ?? { mode: 'pickup' }, q = d.kind === 'quote', s = docTot(d);
  return [(q ? 'BÁO GIÁ ' : 'PHIẾU ĐẶT HÀNG ') + d.no + (d.ver > 1 ? ` (v${d.ver})` : '') + (store.name ? ' · ' + store.name : ''), 'Kính gửi: ' + cust.name + (d.tel?.ph && !d.cid ? ' · ' + phTxt(d.tel.ph) : ''), '',
    ...[...d.lines.map((l) => ({ name: lineName(l), ...docQ(l) })), ...(d.free ?? []).map((l) => ({ name: l.name, q: `${l.qty} ${l.unit}`, price: l.price, amt: Math.round(l.price * l.qty) }))].map((l, i) => `${i + 1}. ${l.name}: ${l.q} × ${fmt(l.price)} = ${fmt(l.amt)}`),
    '', ...sumLines(d).map(([k, v]) => `${k}: ${v}${/^\d|^−/.test(v) ? 'đ' : ''}`),
    ...(r.mode !== 'pickup' ? [recvTxt(r)] : []),
    ...(!q && d.dep ? ['Đã cọc: ' + fmt(d.dep) + 'đ', `Còn lại: ${fmt(Math.max(0, s - d.dep))}đ (phí giao tính theo từng lần)`] : []),
    ...[d.note ? 'Điều kiện: ' + d.note : '', q ? `Hiệu lực đến ${dm(d.expOff)}. Giá bán thẳng, không tách VAT.` : 'Hàng được giữ đến khi khách nhận hoặc huỷ đơn.', store.phone ? 'ĐT: ' + store.phone : ''].filter(Boolean)].map(nb).join('\n'); /* IN-C5: ngày / SĐT không ngắt giữa chừng khi Zalo xuống dòng */
}
/* C4: hẹn gọi lại sau khi gửi (mặc định 2 ngày) */
export const CALLS = [0, 1, 2, 3, 5, 7];
export const CH = { zalo: 'Zalo', in: 'In' } as const;
/* dòng theo dõi: lần gửi lặp lại chỉ hiện số lần (C5) */
export const fuTxt = (f: Follow) => `${dm(f.off)} · ${f.t}${(f.n ?? 1) > 1 ? ` · ${f.ch === 'in' ? 'đã in' : 'đã chép'} ${f.n} lần (lần cuối ${dm(f.last)})` : ''}`;
export const sentInfo = (d: Doc) => (d.sent ? ` · đã gửi ${CH[d.sent.ch]} ${dm(d.sent.off)}` : isOpen(d) ? ' · chưa gửi' : '') + (isOpen(d) && d.callOff != null && !callDue(d) ? ' · gọi lại ' + dm(d.callOff) : '');
