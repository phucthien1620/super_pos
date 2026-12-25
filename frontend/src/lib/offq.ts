/* OFF-1 Đợt 2 (docs/OFF-1.md mục 10, "đồng ý đợt 2" 2026-12-20): bán khi mất kết nối.
   HOÀN TẤT → bill + số tạm ghi xuống đĩa (offdb.sell) → có máy chủ + có phiên thì tự gửi lần lượt, một tab gửi. Máy chủ cất nguyên bản rồi mới lập HĐ; chỉ khi nó trả lời đã nhận thì bill mới rời hàng chờ. */
import { byId, customers } from '../data/mock';
import type { Receipt } from '../pos/PayModal';
import { ApiErr, MOCK, net, offSale, tokenNow } from './api';
import { applyCuts, inBase, specOf, type Rem } from './cut';
import { cutPids, kidCuts } from './combo';
import { GO } from './go';
import { mmNow, onMm } from './mm';
import { leaving, leftMs, offBan, offNow, offReady, offSet, isOff } from './off';
import { moveSent, queue, sell, type Meta } from './offdb';
import { prnOf } from './offprint';
import { pourTake } from './small';
import { discOf, kidsOf, r3, totals, unitOf } from './pricing';
import { custApply, stockApply, type CutSrv } from './sync';
import { shop } from '../data/mock';
import type { Bill, Customer } from './types';

export interface Eff { st: [string, string | null, number][]; open: Record<string, Record<string, number>>; cut: CutSrv; cid: string; debt: number }
/* Đợt 4: kind = việc kèm bán (không có = bill): khach khách mới (mã khách = số tạm tới khi gửi bù) · thu thu nợ · bg báo giá · mua Cần mua */
export type Kind = 'khach' | 'thu' | 'bg' | 'mua';
export const KIND: Record<Kind, string> = { khach: 'Khách mới', thu: 'Thu nợ', bg: 'Báo giá', mua: 'Cần mua' };
export interface Qb { k?: number; kind?: Kind; tam: string; uid: string; key: string /* khoá máy lúc bán */; by: number; who: string; ma: boolean; at: string; gen: string; body: Record<string, unknown>;
  need: number; pay: Partial<Record<string, number>>; change: number; cust: string; eff: Eff; r?: Receipt; err?: string }
export interface Sb extends Qb { no?: string; res: 'xong' | 'co' | 'xem' | 'bo'; sentAt: number }

/* giờ bán theo đồng hồ máy chủ: bù độ lệch đo ở lần chép gần nhất, không bao giờ trước giờ chép */
export const offAt = (m: Pick<Meta, 'at' | 'srv'>, now = Date.now()) => new Date(Math.max(Date.parse(m.srv), now + Date.parse(m.srv) - m.at)).toISOString();

/* vì sao chưa bán được khi mất kết nối ([] = bán được). Việc cần máy chủ: khoá, ghi lý do */
export function offWhy(b: Bill, s = offNow()): string[] {
  if (!s.meta?.ban) return ['mất kết nối máy chủ: chưa bật thanh toán khi mất kết nối'];
  if (leftMs(s.meta.at) <= 0) return ['mất kết nối máy chủ: dữ liệu trên máy quá 3 ngày, nối lại một lần là bán được'];
  const x = ([[b.pg, 'sửa đơn giao'], [b.ret, 'đổi / trả hàng'], [b.sc, 'trả hàng sửa'], [b.src || b.mk, 'bill từ báo giá / đơn đặt'], [b.lines.some((l) => l.bq), 'giá theo báo giá'],
    [b.usePoints, 'dùng điểm'], [b.pmh, 'phiếu mua hàng']] as const).filter(([c]) => c).map(([, t]) => t);
  const bad = b.lines.filter((l) => !byId(l.pid)).length;
  /* vào bằng mã = quyền nhân viên: giảm giá bill quá mức bớt lẻ phải duyệt từ trước */
  const v = discOf(totals(b).sub, b.discount), big = s.mode && v > (shop.bot ?? 1000) && !(b.dap && v <= b.dap.v);
  return [x.length && 'cần máy chủ: ' + x.join(', '), bad && `${bad} dòng hàng không có trong dữ liệu trên máy`, big && 'giảm giá bill vượt mức, cần Người nhà / Chủ duyệt khi có máy chủ'].filter(Boolean) as string[];
}

/* phần máy này tự trừ: tồn, lon đang khui, đoạn cắt, nợ khách. ponytail: hàng trộn / rã bộ kèm bill không tính, máy chủ tính đúng khi gửi */
export function effOf(b: Bill, cid: string, debt: number, rm: Record<string, Rem[]>, rolls: Record<string, number>): Eff {
  const m = new Map<string, [string, string | null, number]>(), open: Eff['open'] = {}, cut: CutSrv = {};
  const add = (p: string, v: string | null, q: number) => { const k = p + '|' + (v ?? ''), o = m.get(k); if (o) o[2] = r3(o[2] + q); else m.set(k, [p, v, r3(q)]); };
  for (const l of b.lines) {
    const p = byId(l.pid);
    if (!p || p.svc || p.id === GO) continue;
    const q = l.wm ?? l.qty * unitOf(p, l.unit, l.vid).f;
    if (p.cb && !p.cb.pack) for (const x of kidsOf(p)) add(x.c.id, x.v, q * x.base);
    else if (l.pour && l.vid && p.pour) { const c = structuredClone(p); Object.assign((c.pour!.open ??= {}), open[p.id]); const s0 = c.variants!.stock[l.vid] ?? 0; pourTake(c, l.vid, l.qty); add(p.id, l.vid, s0 - (c.variants!.stock[l.vid] ?? 0)); open[p.id] = { ...c.pour!.open }; }
    else add(p.id, l.vid, q);
  }
  let n = 0;
  for (const pid of cutPids(b.lines).filter((x) => rm[x])) {
    const p = byId(pid), ls = b.lines.filter((l) => l.pid === pid), r = applyCuts([...inBase(p, ls), ...kidCuts(b.lines, pid)], rm[pid], rolls[pid] ?? 0, () => `#T${Date.now().toString(36)}${n++}`, specOf(p)); /* '#T…' = đoạn máy này tự sinh: máy chủ tìm đoạn đủ dài */
    cut[pid] = { ...p.cut!, rem: r.rem, rolls: r.rolls };
  }
  return { st: [...m.values()], open, cut, cid, debt };
}
export function effApply(e: Eff) {
  stockApply(e.st.flatMap(([pid, vid, q]) => { const p = byId(pid); return p ? [{ pid, vid, v: r3((vid ? p.variants?.stock[vid] ?? 0 : p.stock) - q) }] : []; }), e.open, e.cut);
  const c = customers.find((x) => x.id === e.cid);
  if (c && e.debt) custApply({ ...c, debt: c.debt + e.debt });
}

const bc = typeof BroadcastChannel !== 'undefined' && !MOCK ? new BroadcastChannel('spos-gui') : null;
export async function qLoad() {
  try {
    const q = await queue();
    for (const b of q) if (b.kind === 'khach' && !customers.some((c) => c.id === b.tam)) custApply(b.body as unknown as Customer); /* mở lại trang lúc mất kết nối: khách mới vẫn chọn được */
    offSet({ q });
  } catch { /* kho không mở được */ }
}
const tell = async () => { await qLoad(); bc?.postMessage(1); };
if (bc) bc.onmessage = () => void qLoad();

export async function offSell(bid: number, mk: (tam: string) => Omit<Qb, 'tam' | 'key' | 'ma' | 'at' | 'gen'>) {
  const s = offNow(), m = s.meta!, d = s.dev!, at = offAt(m);
  const b = await sell(d.no, m.seq ?? 0, bid, (tam) => ({ ...mk(tam), tam, key: d.key, ma: s.mode, at, gen: m.gen }));
  effApply(b.eff); await tell();
  void qSend();
  return b;
}

/* Đợt 4: lưu một việc kèm bán xuống đĩa (số tạm chung dãy với bill), tự trừ phần máy này (nợ khách), gửi khi có máy chủ */
export async function offJob(kind: Kind, who: { id: number; name: string }, mk: (tam: string) => { body: Record<string, unknown>; need?: number; pay?: Qb['pay']; cust: string; cid?: string; debt?: number }) {
  const s = offNow(), m = s.meta!, d = s.dev!, at = offAt(m);
  const b = await sell(d.no, m.seq ?? 0, -1, (tam) => { const x = mk(tam), uid = `${tam}-${Date.now().toString(36)}`;
    return { kind, tam, uid, key: d.key, by: who.id, who: who.name, ma: s.mode, at, gen: m.gen, body: { ...x.body, uid }, need: x.need ?? 0, pay: x.pay ?? {}, change: 0, cust: x.cust,
      eff: { st: [], open: {}, cut: {}, cid: x.cid ?? '', debt: x.debt ?? 0 } }; });
  if (kind === 'khach') custApply(b.body as unknown as Customer);
  effApply(b.eff); await tell();
  void qSend();
  return b;
}

let busy = false, wait = 0, t5 = 0;
/* sau mỗi bill đã gửi: màn bán nhận tồn, nợ, đoạn cắt mới */
export const onSent = { f: () => {} };
type Res = { st: Sb['res']; no?: string; kind?: Kind; stock?: { pid: string; vid: string | null; v: number }[]; open?: Eff['open']; cut?: CutSrv; cust?: Customer };
export async function qSend(now = false) {
  if (busy || !offNow().q.length || net.off || !tokenNow() || isOff() || !mmNow().ok || (!now && Date.now() < wait)) return;
  busy = true;
  try {
    await navigator.locks.request('spos-gui', { ifAvailable: true }, async (l) => {
      if (!l) return;
      await qLoad();
      const ls = offNow().q, n = ls.length; let i = 0, ok = 0, xem = 0;
      for (const b of ls) {
        if (net.off || !tokenNow()) break;
        offSet({ gui: { i: ++i, n }, xong: null });
        try {
          const r = await offSale<Res>(b.key, { ...(b.kind ? { kind: b.kind } : {}), uid: b.uid, tam: b.tam, by: b.by, ma: b.ma, at: b.at, gen: b.gen, body: b.body, prints: prnOf(b.tam) });
          await moveSent(b, { ...b, err: undefined, no: r.no, res: r.st, sentAt: Date.now() });
          ok++; if (r.st === 'xem') xem++;
          stockApply(r.stock, r.open, r.cut); custApply(r.cust);
          if (b.kind === 'khach' && r.no && r.no !== b.tam) { const i = customers.findIndex((c) => c.id === b.tam); if (i >= 0) customers.splice(i, 1); } /* hồ sơ thật đã về; bill còn giữ khách số tạm: máy chủ tự đổi */
          onSent.f();
          await tell();
        } catch (e) {
          const a = e instanceof ApiErr ? e : null;
          if (!a || a.code === 'offline' || a.status === 401) { wait = Date.now() + 5000; break; }
          b.err = a.message; wait = Date.now() + 60_000; offSet({ q: [...offNow().q.map((x) => (x.k === b.k ? b : x))] }); /* máy chủ chưa nhận: giữ nguyên, thử lại mỗi phút; bill khác vẫn gửi */
          if (a.code === 'off_gone') break;
        }
      }
      if (ok && ok === n) { offSet({ xong: { n: ok, xem, v: ls.some((b) => b.kind) } }); clearTimeout(t5); t5 = window.setTimeout(() => offSet({ xong: null }), 5000); }
    });
  } finally { busy = false; offSet({ gui: null }); }
}

if (!MOCK && typeof window !== 'undefined' && globalThis.indexedDB) {
  void offReady().then(qLoad);
  onMm(() => void qSend());
  window.addEventListener('beforeunload', (e) => { if (offNow().q.length && !leaving.ok) e.preventDefault(); });
}
export { offBan };
