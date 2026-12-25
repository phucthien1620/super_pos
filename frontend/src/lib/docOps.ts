/* Thao tác phiếu báo giá / đơn đặt cho BẢN DỮ LIỆU GIẢ (VITE_MOCK=1), cùng hình dạng vào / ra với API máy chủ (backend/quotes/services.py).
   Bản thật gọi máy chủ (usePos docCreate / docVersion / docEdit / docAct); máy chủ mới là nơi kiểm cọc, lần giao, SL chốt (V1). */
import { quoteRules } from '../data/docs';
import { byId } from '../data/mock';
import {
  isOpen, lineName, orderStatus, RECV, recvKeep, remain, reservedOf, resultStatus, total, type Batch, type Doc, type DocLine, type FreeLine, type Recv,
} from './docs';
import { fmt, stockOf, unitOf } from './pricing';
import type { Product } from './types';

export type NewDoc = {
  uid?: string; kind: 'quote' | 'order'; cid: string; lines: DocLine[]; free?: FreeLine[]; disc?: Doc['disc']; recv?: Recv; note?: string; days?: number;
  dep?: number; depM?: string; hold?: boolean; remind?: number; b1?: 'none' | 'now' | 'later' | 'split'; take?: { i: number; qty: number }[] /* DH-1 lấy ngay từng dòng (đợt 1), phần còn lại đợt 2 hẹn ngày */; rest?: boolean /* BDH-1 C2: lấy ngay + hẹn ngày phần còn lại */; from?: string; pos?: boolean; appr?: string;
  tel?: { ph: string; name?: string; note: string }; /* BGL-1 báo giá ĐT (cid = '' khi không gắn khách) */
};
export type Act = { a: string; [k: string]: unknown };
/* C1 · E1: hộp lập phiếu nhận dòng có sẵn (từ giỏ POS: pos = mã bill; sửa phiếu: no; đơn từ báo giá: from). ok = giá đã duyệt PIN ở POS */
export type QPre = {
  kind: 'quote' | 'order'; no?: string; from?: string; pos?: number; cid: string; nn?: string; np?: string; g?: string | null;
  lines: (DocLine & { oi?: number; appr?: string })[]; free?: FreeLine[]; disc?: Doc['disc']; recv?: Recv; note?: string;
  then?: (d: Doc) => void; /* trang gọi: mở phiếu vừa lưu */
};
export type Res = { doc: Doc; quote?: Doc; n?: number; prods?: Product[] /* BH-4 mã hàng tạm mới */ };

const f = (l: { pid: string; unit: string; vid?: string | null }) => unitOf(byId(l.pid), l.unit, l.vid).f;
const avail = (docs: Doc[], l: DocLine, no?: string) => stockOf(byId(l.pid), l.vid) - reservedOf(docs.filter((d) => d.no !== no), l.pid, l.vid);
const seq = (docs: Doc[], pre: string) => pre + '-' + String(docs.filter((d) => d.no.startsWith(pre)).reduce((m, d) => Math.max(m, +d.no.slice(3)), 0) + 1).padStart(4, '0');
const log = (d: Doc, t: string, by: string) => { d.log = [...(d.log ?? []), { off: 0, t, by }]; };
const disc = (x?: Doc['disc']) => (x?.val ? { ...x } : undefined);

export function create(docs: Doc[], b: NewDoc, by: string): Res {
  const recv = recvKeep(b.recv ?? { mode: 'pickup' });
  if (b.kind === 'quote') {
    const d: Doc = { no: seq(docs, 'BG'), kind: 'quote', cid: b.cid, staff: by, madeOff: 0, expOff: b.days ?? quoteRules.validDays, status: 'Chưa gửi', ver: 1, note: b.note ?? '',
      lines: b.lines.map((l) => ({ ...l, cq: null })), free: (b.free ?? []).map((l) => ({ ...l, cq: null })), recv, disc: disc(b.disc), follow: [] };
    d.versions = [{ v: 1, off: 0, total: total(d), note: 'Bản đầu' }];
    if (b.tel) { d.status = 'Đã gửi'; if (!b.cid) d.tel = { ph: b.tel.ph.replace(/\D/g, ''), name: b.tel.name ?? '', p3: b.tel.ph.replace(/\D/g, '').slice(-3), note: b.tel.note, at: new Date().toTimeString().slice(0, 5) }; }
    return { doc: d };
  }
  const d: Doc = { no: seq(docs, 'DH'), kind: 'order', cid: b.cid, staff: by, madeOff: 0, status: 'Đang giữ', ver: 1, note: b.note ?? '', recv, disc: disc(b.disc),
    lines: b.lines.map((l) => ({ ...l, dq: 0 })), hold: b.hold !== false, remind: b.remind ?? 0, batches: [], log: [], dep: b.dep ?? 0, depM: b.dep ? b.depM : undefined, depUsed: 0, from: b.from };
  log(d, 'Lập đơn' + (b.from ? ' từ ' + b.from : b.pos ? ' từ giỏ POS' : '') + (b.dep ? ` · cọc ${fmt(b.dep)}đ (${b.depM})` : ' · chưa cọc'), by);
  if (b.free?.length) log(d, 'Hàng tự do chuyển Chạy hàng: ' + b.free.map((x) => x.name).join(', '), by);
  if (b.b1 === 'now' || b.b1 === 'later') {
    const ls = d.lines.map((l, i) => ({ i, qty: b.b1 === 'now' ? Math.max(0, Math.min(l.qty, Math.floor(avail(docs, l) / f(l)))) : l.qty })).filter((x) => x.qty > 0);
    if (ls.length) { d.batches!.push({ n: 1, off: 0, st: 'Chờ giao', lines: ls, ...(b.b1 === 'later' ? { due: recv.when } : {}) }); log(d, 'Lần 1: ' + (b.b1 === 'now' ? 'giao / lấy ngay phần có sẵn' : 'hẹn ' + (recv.when ?? '')), by); }
    const rs = d.lines.map((l, i) => ({ i, qty: l.qty - (ls.find((x) => x.i === i)?.qty ?? 0) })).filter((x) => x.qty > 0);
    if (b.b1 === 'now' && b.rest && recv.when && rs.length) { const n = d.batches!.length + 1; d.batches!.push({ n, off: 0, st: 'Chờ giao', lines: rs, due: recv.when }); log(d, `Lần ${n}: phần còn lại hẹn ${recv.when}`, by); }
  }
  let quote: Doc | undefined;
  if (b.from) {
    const q = structuredClone(docs.find((x) => x.no === b.from)!);
    if (isOpen(q)) { q.lines.forEach((l) => { l.cq = l.qty; }); q.free?.forEach((l) => { l.cq = 0; }); q.status = q.free?.length ? 'Chốt một phần' : 'Chốt toàn phần'; q.closedOff = 0; }
    q.toOrder = d.no; q.follow = [...(q.follow ?? []), { off: 0, t: 'Khách chốt → đơn ' + d.no, by }];
    quote = q;
  }
  return { doc: d, quote };
}

export function version(d0: Doc, b: NewDoc & { why?: string }): Res {
  const d = structuredClone(d0), ver = d.ver + 1;
  d.versions = [...(d.versions ?? [{ v: 1, off: d.madeOff, total: total(d), note: 'Bản đầu' }]), { v: ver, off: 0, total: total({ lines: b.lines, free: b.free }), note: b.why || 'Sửa báo giá' }];
  Object.assign(d, { ver, lines: b.lines.map((l) => ({ ...l, cq: null })), free: (b.free ?? []).map((l) => ({ ...l, cq: null })), note: b.note ?? '', recv: recvKeep(b.recv ?? { mode: 'pickup' }),
    disc: disc(b.disc), expOff: b.days ?? quoteRules.validDays, status: 'Chưa gửi' });
  return { doc: d };
}

/* ORD-12: lines mang oi = vị trí dòng cũ; đợt đang chờ, SL đã giao, đơn vị đã giao — cùng luật máy chủ */
export function editCheck(d: Doc, lines: (DocLine & { oi?: number })[]) {
  const bad: string[] = [];
  d.lines.forEach((l, i) => {
    if (!((l.dq ?? 0) > 0)) return;
    const nl = lines.find((x) => x.oi === i);
    if (!nl) bad.push(`${lineName(l)} đã giao ${l.dq} ${l.unit}: không xoá được`);
    else if (nl.unit !== l.unit) bad.push(`${lineName(l)}: đã giao theo ${l.unit}, không đổi đơn vị`);
    else if (nl.qty < l.dq!) bad.push(`${lineName(l)}: không giảm dưới SL đã giao (${l.dq})`);
  });
  for (const bt of d.batches ?? []) {
    if (bt.st === 'Đã giao') continue;
    for (const x of bt.lines) {
      const nl = lines.find((l) => l.oi === x.i), left = nl ? nl.qty - (nl.dq ?? 0) : 0;
      if (nl && nl.unit !== d.lines[x.i].unit) bad.push(`Lần ${bt.n}: ${lineName(d.lines[x.i])} đã hẹn theo ${d.lines[x.i].unit}, không đổi đơn vị`);
      else if (left < x.qty) bad.push(`Lần ${bt.n}: ${lineName(d.lines[x.i])} cần ${x.qty}, còn ${left}`);
    }
  }
  const rest = lines.reduce((s, l) => s + Math.round(l.price * (l.qty - (l.dq ?? 0))), 0);
  return { bad, rest };
}

export function orderEdit(d0: Doc, b: { lines: (DocLine & { oi?: number })[]; why: string; note?: string; disc?: Doc['disc'] }, by: string): Res {
  const d = structuredClone(d0), map: Record<number, number> = {}, old = total(d), ver = d.ver + 1;
  b.lines.forEach((l, j) => { if (l.oi != null) map[l.oi] = j; });
  d.batches = d.batches?.map((bt) => ({ ...bt, lines: bt.lines.map((x) => ({ ...x, i: map[x.i] ?? x.i })) }));
  d.lines = b.lines.map(({ oi, ...l }) => ({ ...l, dq: oi != null ? d0.lines[oi]?.dq ?? 0 : 0 }));
  Object.assign(d, { ver, note: b.note ?? d.note, disc: disc(b.disc) });
  d.versions = [...(d0.versions ?? [{ v: 1, off: d0.madeOff, total: old, note: 'Bản đầu' }]), { v: ver, off: 0, total: total(d), note: b.why }];
  log(d, `Khách sửa đơn (v${ver}): ${b.why} · ${fmt(old)} → ${fmt(total(d))}đ`, by);
  d.status = orderStatus(d);
  return { doc: d };
}

export function act(d0: Doc, b: Act, by: string): Res {
  const d = structuredClone(d0), q = d.kind === 'quote', out: Res = { doc: d };
  const call = Number(b.call ?? 0);
  switch (b.a) {
    case 'follow': {
      if (b.t) d.follow = [...(d.follow ?? []), { off: 0, t: String(b.t), by }];
      if (b.hv) d.lines = d.lines.map(({ wt: _w, ...l }) => l); /* BDH-1 C3: đã báo khách hàng về */
      if (q) { d.callOff = call || null; if (call) d.follow = [...(d.follow ?? []), { off: 0, t: `Hẹn gọi lại sau ${call} ngày`, by }]; }
      break;
    }
    case 'extend': d.expOff = Math.max(d.expOff ?? 0, 0) + quoteRules.validDays; d.follow = [...(d.follow ?? []), { off: 0, t: `Gia hạn thêm ${quoteRules.validDays} ngày`, by }]; break;
    case 'sent': {
      const ch = b.ch === 'in' ? 'in' : 'zalo', k = ch + d.ver, fs = q ? (d.follow ??= []) : (d.log ??= []), x = fs.find((e) => e.k === k);
      if (x) { x.n = (x.n ?? 1) + 1; x.last = 0; }
      else fs.push({ off: 0, k, ch, by, t: (q ? 'Đã gửi khách · ' : 'Đã gửi khách phiếu đặt · ') + (ch === 'in' ? 'In ' + (b.ps ?? 'A5') : 'Chép Zalo') + (d.ver > 1 ? ` (v${d.ver})` : '') });
      d.sent = { ch, off: 0 };
      if (q && (d.status === 'Chưa gửi' || d.status === 'Nháp')) d.status = 'Đã gửi';
      if (q && isOpen(d)) d.callOff = call || null;
      break;
    }
    case 'result': {
      const cq = b.cq as number[], ls = [...d.lines, ...(d.free ?? [])];
      ls.forEach((l, i) => { l.cq = cq[i] ?? 0; });
      d.status = resultStatus(ls, cq); d.closedOff = 0; d.why = d.status === 'Chốt toàn phần' ? '' : String(b.why ?? ''); d.wish = String(b.wish ?? '');
      break;
    }
    case 'recv': {
      const r = recvKeep(b.r as Recv), n = b.n as number | undefined;
      if (n) { const bt = d.batches!.find((x) => x.n === n)!; const was = bt.recv ?? d.recv ?? { mode: 'pickup' }; bt.recv = r; log(d, `Đổi cách nhận lần ${n}: ${RECV[was.mode]} → ${RECV[r.mode]}`, by); }
      else { const was = d.recv ?? { mode: 'pickup' as const }; d.batches?.forEach((x) => { if (x.st === 'Đã giao' && !x.recv) x.recv = was; }); d.recv = r; if (!q) log(d, `Đổi cách nhận: ${RECV[was.mode]} → ${RECV[r.mode]}`, by); }
      break;
    }
    case 'hold': d.hold = !d.hold; log(d, d.hold ? 'Giữ hàng' : 'Bỏ giữ hàng', by); break;
    case 'snooze': d.snooze = -d.madeOff + (d.remind ?? 7); break;
    case 'batch': {
      const qs = b.q as number[], n = (d.batches?.length ?? 0) + 1, r = b.r ? recvKeep(b.r as Recv) : null;
      const bt: Batch = { n, off: 0, st: 'Chờ giao', lines: qs.map((qty, i) => ({ i, qty })).filter((x) => x.qty > 0) };
      const strip = (x?: Recv) => JSON.stringify({ ...(x ?? { mode: 'pickup' }), when: undefined });
      if (r && strip(r) !== strip(d.recv)) { bt.recv = r; log(d, `Lần ${n}: khách chọn cách nhận riêng · ${RECV[r.mode]} · ${b.now ? 'lập bill ngay' : 'hẹn giao'}`, by); }
      if (r?.when) bt.due = r.when;
      const dep = Number(b.dep ?? 0);
      if (dep) { d.dep = (d.dep ?? 0) + dep; d.depM = String(b.depM ?? 'Tiền mặt'); log(d, `Thu thêm cọc ${fmt(dep)}đ (${d.depM}) ${b.now ? 'khi lập bill' : 'khi hẹn giao'} lần ${n}`, by); if (b.now) bt.keep = dep; }
      d.batches = [...(d.batches ?? []), bt]; out.n = n;
      break;
    }
    case 'batchDel': d.batches = d.batches!.filter((x) => x.n !== b.n); log(d, `Huỷ lần ${b.n}`, by); break;
    case 'dep': { const v = Number(b.v); d.dep = (d.dep ?? 0) + v; d.depM = String(b.m ?? 'Tiền mặt'); log(d, `Thu thêm cọc ${fmt(v)}đ (${d.depM})`, by); break; }
    case 'close': {
      const short = d.lines.some((l) => (l.dq ?? 0) > 0), left = Math.max(0, (d.dep ?? 0) - (d.depUsed ?? 0));
      let why = String(b.why || 'Không ghi lý do');
      const how = `${b.dep === 'hoan' ? 'hoàn cọc' : b.dep === 'mat' ? 'khách mất cọc, tiệm giữ' : 'cọc chuyển thành tiền trả trước'} ${fmt(left)}đ`;
      if (left) { why += ' · ' + how; d.depUsed = (d.depUsed ?? 0) + left; }
      if (d.status === 'Hoàn tất') { log(d, 'Xử lý cọc dư sau khi giao đủ: ' + how, by); break; } /* A7: chỉ xử lý cọc dư */
      Object.assign(d, { status: short ? 'Đã chốt thiếu' : 'Đã huỷ', hold: false, closedOff: 0, why });
      log(d, d.status + ': ' + why, by);
      break;
    }
  }
  return out;
}

/* đơn thiếu tồn → dòng Cần mua (V4); bản thật máy chủ tự thêm */
export const shortOf = (docs: Doc[], d: Doc) => d.lines.map((l) => ({ l, short: remain(l) * f(l) - Math.max(0, avail(docs, l, d.no)) })).filter((x) => x.short > 0);
