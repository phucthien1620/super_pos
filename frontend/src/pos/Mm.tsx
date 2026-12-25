/* Bước 9 · nhiều máy (DUYỆT WIREFRAME POS · nhiều máy, 2026-10-11: pos.html openMM / renderView / openSend / renderRqc / renderApv; "đồng ý NM-1…NM-3, NM-5", 2026-10-25).
   MmHost (mọi màn, sau đăng nhập): hỏi máy chủ ~3 giây / lần; bill của máy này bị nhận đi → bỏ khỏi giỏ; kết quả xin duyệt về → chạy tiếp; thẻ 🔔 cho người duyệt.
   MmModal "🖥 Các quầy" (Alt+W): 2 tab Đơn chờ tính tiền · Bill đang mở ở máy khác; ←→ đổi tab · ↑↓ chọn · Enter nhận · Space xem. Mỗi bill chỉ một máy sửa một lúc. */
import { Bell, Monitor, Inbox, Printer, Eye, Undo2, ArrowLeftRight, StickyNote } from 'lucide-react';
import { liveMoney, parseMoney } from '../ui/NumInput';
import { useEffect, useRef, useState } from 'react';
import { customers, store, walk } from '../data/mock';
import { api, ApiErr, MOCK } from '../lib/api';
import { cf } from '../lib/cc';
import { ago, approvers, counters, left, MACHINE, mm, pend, quayOf, setQuay, syncNow, useMm, type Order, type RBill, type Rq, type Saved } from '../lib/mm';
import { calc, fmt, groupOf, totals } from '../lib/pricing';
import type { Bill } from '../lib/types';
import { K, Modal } from '../ui/Modal';
import { sdCust } from '../sd/SoanPage';
import { prePickDoc, printDoc } from './prdocs';
import { lineName, newBill, sdFill, usePos } from './usePos';

const asBill = (x: Saved) => ({ ...x, cust: customers.find((c) => c.id === x.cust) ?? walk }) as unknown as Bill; /* chỉ để tính giá / tên, không thêm vào giỏ */
const custName = (x: Saved) => { const b = asBill(x); return b.cust.type === 'walk' ? (b.walkName ? 'Khách mua nhanh: ' + b.walkName : 'Khách mua nhanh') : b.cust.name; };
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const oCust = (o: Order) => (o.sd ? sdCust(o.sd.cust, customers) : custName(o.bill!));
const oN = (o: Order) => (o.sd ?? o.bill!).lines.length;
/* P20 phiếu soạn hàng không giá cho đơn soạn (đi lấy hàng trước khi thu); in được cả trước khi nhận */
/* IN-6: kèm cách cắt theo đoạn dở / cuộn hiện có của máy này */
export const sdPick = (o: Order, toast: (m: string) => void, cutsOf: (ls: Bill['lines']) => Record<number, string>) => { const b = sdFill(o); return printDoc({ ...prePickDoc(b, false, cutsOf(b.lines)), no: 'Đơn soạn ' + o.from.user, foot: `Không giá · chỉ để lấy hàng · người soạn ${o.from.user}` }, toast, { ref: 'SD' + o.id })
  .then((ok) => { if (ok) toast(`Đã gửi in phiếu soạn hàng (không giá): ${oN(o)} dòng · ${oCust(o)} · người soạn ${o.from.user}`); }) };

/* ---------- MmHost ---------- */
export function MmHost() {
  const pos = usePos(), st = useMm(), done = useRef(new Set<number>()), seenRq = useRef(new Set<number>()), nOrd = useRef(0);
  const [apv, setApv] = useState<number | null>(null);
  useEffect(() => { if (MOCK) return; void syncNow(); const t = window.setInterval(() => void syncNow(), 3000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (!st.ok) return;
    /* P18: bill của máy này đã bị máy khác nhận → bỏ khỏi giỏ, báo máy chủ đã xoá */
    for (const m of st.moved) {
      if (done.current.has(m.id)) continue;
      done.current.add(m.id); mm.ack.push(m.id);
      const b = pos.moveOut(m.bid);
      if (b) pos.toast(`B${b.no} đã chuyển cho ${m.to}`);
    }
    const nw = st.orders.filter((o) => o.st !== 'dang');
    if (nw.length > nOrd.current) { const o = nw[nw.length - 1]; pos.toast(`${o.kind === 'soan' ? 'Đơn soạn mới từ' : 'Bill gửi từ'} ${o.from.user} · ${o.from.quay}: ${oN(o)} dòng · Alt+W`); }
    nOrd.current = nw.length;
    /* P19: kết quả xin duyệt của máy này */
    for (const [id, p] of pend) {
      const r = st.mine.find((x) => x.id === id);
      if (!r) { pend.delete(id); continue; }
      if (r.st === 'cho') continue;
      pend.delete(id);
      if (r.st === 'huy') continue;
      const ok = r.st === 'ok' || r.st === 'muc', who = r.by.split(' · ')[0] || r.to;
      if (p.line) {
        const ln = p.line;
        pos.lineAny(ln.key, (l) => {
          l.req = undefined;
          if (ok) { l.override = r.st === 'muc' ? r.val2 : ln.v; l.approved = true; l.appr = r.tok; l.rej = undefined; l.apv = l.override ?? undefined; l.apvBy = who + ' (từ xa)'; } /* T5: mức = giá Chủ duyệt */
          else { l.override = ln.old; l.approved = false; l.appr = undefined; l.rej = r.st === 'het' ? { het: true, v: ln.v } : { why: r.why, who, v: ln.v }; }
        });
      } else if (ok) p.ok?.(r.tok); else p.cancel?.();
      pos.toast(r.st === 'ok' ? `✔ ${who} đã duyệt từ xa: ${r.kind}` : r.st === 'muc' ? `✔ ${who} duyệt mức ${fmt(r.val2 ?? 0)}đ/${r.unit}` : r.st === 'no' ? `✖ ${who} từ chối: ${r.why || r.kind}` : `⌛ Hết hạn: ${r.kind} chưa ai duyệt`);
    }
    const fresh = st.reqs.filter((r) => !seenRq.current.has(r.id));
    fresh.forEach((r) => seenRq.current.add(r.id));
    if (fresh.length) pos.toast(`${fresh[0].from.user} · ${fresh[0].from.quay} xin duyệt: ${fresh[0].kind}`);
  }, [st]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = st.reqs[0];
  return <>
    {/* P19 máy người duyệt: thẻ nổi góc dưới phải ở mọi màn */}
    {r && apv == null && <div className="fixed right-3 bottom-16 lg:bottom-3 z-40 w-[min(340px,calc(100vw-24px))] rounded-lg border-2 border-warning bg-surface shadow-[var(--sh-lg)] p-2.5 text-[12.5px]" data-testid="rqc" role="status">
      <b><Bell className="inline size-4 mr-1 align-[-3px]" aria-hidden />Xin duyệt từ xa{st.reqs.length > 1 ? ` (${st.reqs.length})` : ''}</b>
      <div>{r.kind} · <b>{r.from.user}</b> · {r.from.quay}</div><div className="text-[11.5px] text-muted">{r.text}</div>
      <div className="flex items-center gap-2 mt-1"><span className="text-[11.5px] text-muted">còn <b>{left(r.exp)}</b></span><span className="flex-1" />
        <button className="btn sm pri" data-testid="rqc-open" onClick={() => setApv(r.id)}>Xem &amp; duyệt</button></div>
    </div>}
    {apv != null && <ApvModal id={apv} onClose={() => setApv(null)} />}
  </>;
}

/* ---------- P19 hộp duyệt (người duyệt): đủ bối cảnh, Duyệt · Duyệt mức khác · Từ chối, nhập PIN của mình ---------- */
function ApvModal({ id, onClose }: { id: number; onClose: () => void }) {
  const pos = usePos(), st = useMm(), r0 = useRef<Rq | undefined>(undefined);
  const r = st.reqs.find((x) => x.id === id) ?? r0.current; if (r) r0.current = r;
  const [md, setMd] = useState<'ok' | 'muc' | 'no'>('ok'), [val, setVal] = useState(''), [why, setWhy] = useState(''), [pin, setPin] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const gone = !r || !st.reqs.some((x) => x.id === id);
  const go = async () => {
    const v = parseMoney(val);
    if (md === 'muc' && !(v > 0)) { setErr('Gõ giá duyệt'); return; }
    if (md === 'no' && !why.trim()) { setErr('Gõ lý do để quầy biết'); return; }
    setBusy(true);
    try {
      await api.post('mm/req/' + id, { a: md, pin, val2: v || undefined, why: why.trim() || undefined, may: MACHINE });
      onClose(); void syncNow();
      pos.toast((md === 'no' ? '✖ Đã từ chối: ' : md === 'muc' ? `✔ Đã duyệt mức ${fmt(v)}đ: ` : '✔ Đã duyệt: ') + r!.kind + ' · ' + r!.from.quay);
    } catch (e) { setErr(e instanceof ApiErr && e.code === 'bad_pin' ? `PIN sai · còn ${e.details.left} lần` : errMsg(e)); setPin(''); } finally { setBusy(false); }
  };
  const can = r && r.val != null;
  return (
    <Modal size="sm" ovl title={<>Duyệt từ xa · {r?.kind}{r && !gone && <span className="font-normal text-[12px]"> · còn <b>{left(r.exp)}</b></span>}</>} onClose={onClose}
      footer={gone ? <button className="btn pri" onClick={onClose}>ĐÓNG</button> : <><button className="btn" onClick={onClose}>Để sau</button>
        <button className="btn pri xl" id="apv-ok" disabled={busy} onClick={() => void go()}>{md === 'ok' ? 'DUYỆT' + (can ? ' ' + fmt(r!.val!) + 'đ' : '') : md === 'muc' ? 'DUYỆT MỨC KHÁC' : 'TỪ CHỐI'}<K>Enter</K></button></>}>
      {gone ? <div className="text-center text-muted py-4" data-testid="apv-gone">Yêu cầu đã hết hạn, đã huỷ hoặc đã được xử lý.</div> : <div data-testid="apv">
        <div className="alert warn !block"><b>{r!.from.user} · {r!.from.quay}</b> · gửi {ago(r!.at)}<br />{r!.text}{r!.note && <><br />Lời nhắn: “{r!.note}”</>}</div>
        <table className="w-full text-[12.5px] mt-1.5" data-testid="apv-ctx"><tbody>{(r!.ctx ?? []).map((x) => <tr key={x.k} className="border-b border-line"><td className="text-[11.5px] text-muted whitespace-nowrap pr-2 py-0.5">{x.k}</td>
          <td>{x.c != null && <b className="num">{cf(x.c)}</b>}{x.t}</td></tr>)}</tbody></table>
        <div className="inline-flex gap-1 mt-2" role="radiogroup" data-testid="apv-mode">
          <button role="radio" aria-checked={md === 'ok'} className={`btn sm ${md === 'ok' ? 'pri' : ''}`} onClick={() => setMd('ok')}>✔ Duyệt</button>
          {can && <button role="radio" aria-checked={md === 'muc'} className={`btn sm ${md === 'muc' ? 'pri' : ''}`} data-k="m" onClick={() => setMd('muc')}>≈ Duyệt mức khác</button>}
          <button role="radio" aria-checked={md === 'no'} className={`btn sm ${md === 'no' ? 'pri' : ''}`} data-k="r" onClick={() => setMd('no')}>✖ Từ chối</button></div>
        {md === 'muc' && <><label className="lbl" htmlFor="apv-val">Giá duyệt (đ/{r!.unit})</label><input id="apv-val" className="fld num" inputMode="numeric" autoFocus value={val} onChange={(e) => setVal(liveMoney(e.target.value))} /></>}
        {md === 'no' && <><label className="lbl" htmlFor="apv-why">Lý do (quầy sẽ thấy)</label><input id="apv-why" className="fld" autoFocus placeholder="VD: dưới vốn, gọi lại cho tôi" value={why} onChange={(e) => setWhy(e.target.value)} /></>}
        <label className="lbl" htmlFor="apv-pin">PIN của {store.user}</label>
        <input id="apv-pin" className="fld" type="password" inputMode="numeric" maxLength={6} autoComplete="off" autoFocus={md === 'ok'} value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void go(); } }} />
        {err && <p className="text-danger text-xs mt-1" role="alert">{err}</p>}
        <p className="text-[11.5px] text-muted mb-0">Nhật ký ghi: duyệt từ xa · {store.quay} · {store.user}.</p>
      </div>}
    </Modal>
  );
}

/* P18 nhận bill máy khác (Các quầy · PSD-2 quét mã phiếu soạn): máy chủ kiểm quyền + chặn bill đang thu tiền, máy kia tự gỡ */
async function grabBill(pos: ReturnType<typeof usePos>, x: RBill) {
  const r = await api.post<{ bill: Saved }>('mm/grab', { may: MACHINE, from: x.may, bid: x.bill.id }); const b = pos.takeBill(r.bill); void syncNow();
  pos.toast(`Đã nhận bill ${x.quay} · B${x.bill.no} → B${b.no} trên máy này`);
  return b;
}
const hm = (t: number) => new Date(t).toTimeString().slice(0, 5);
/* PSD-2 ("đồng ý" 2026-12-09, wireframe psd-2.html): quét mã phiếu soạn mà bill đang mở ở máy khác → hỏi nhận về máy này rồi mở Đối chiếu soạn */
export function PsGrab({ x, onClose, onDone }: { x: RBill; onClose: () => void; onDone: () => void }) {
  const pos = usePos(), [busy, setBusy] = useState(false), [err, setErr] = useState(''), b = x.bill;
  const go = async () => { setBusy(true); setErr(''); try { await grabBill(pos, x); onDone(); } catch (e) { setErr(errMsg(e)); setBusy(false); void syncNow(); } };
  return (
    <Modal size="sm" title={<span className="[overflow-wrap:anywhere]">Phiếu soạn {b.psn} · Bill B{b.no} · {x.quay}</span>} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{x.paying ? 'Đóng' : 'Huỷ'}<K>Esc</K></button>
        <button className="btn pri" id="psg-ok" autoFocus={!x.paying} disabled={x.paying || busy} onClick={() => void go()}>NHẬN VỀ MÁY NÀY{x.paying ? '' : ' · Enter'}</button></>}>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px] m-0" data-testid="psg">
        <dt className="text-muted">Đang mở ở</dt><dd className="m-0 [overflow-wrap:anywhere]">{x.quay} · {x.user} · sửa lần cuối {ago(x.at)}
          {x.paying && <span className="tag solid ml-1">đang thu tiền</span>}{!x.on && <span className="tag ml-1">mất kết nối từ {hm(x.at)}</span>}</dd>
        <dt className="text-muted">Khách</dt><dd className="m-0 [overflow-wrap:anywhere]">{custName(b)}</dd>
        <dt className="text-muted">Hàng</dt><dd className="m-0">{b.lines.length} dòng · {fmt(b.tot ?? totals(asBill(b)).grand)}đ <span className="text-muted">(giá tự tính lại theo nhóm giá khi nhận)</span></dd>
        {b.pick && <><dt className="text-muted">Soạn</dt><dd className="m-0">đã in phiếu soạn lần {b.pick.n} · {b.pick.at}</dd></>}
      </dl>
      {x.paying && <div className="alert warn mt-2" role="status">{x.quay} đang thu tiền bill này — chờ thu xong hoặc nhờ quầy đó đóng hộp Thanh toán rồi quét lại.</div>}
      {!x.on && !x.paying && <div className="alert warn mt-2" role="status">Bill có thể chưa có thay đổi cuối của {x.quay} (bản lưu lúc {hm(x.at)}). Nhận về thì {x.quay} khi có mạng lại sẽ tự gỡ bill.</div>}
      {err && <p className="text-danger text-xs mt-2 mb-0" role="alert">{err}</p>}
    </Modal>
  );
}

/* ---------- P18 🖥 Các quầy ---------- */
export function MmModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), st = useMm(), [tab, setTab] = useState<'cho' | 'bill'>(() => (st.orders.length || !st.bills.length ? 'cho' : 'bill')), [sel, setSel] = useState(0);
  const [view, setView] = useState<string | null>(null), [q, setQ] = useState(quayOf() || store.quay), listRef = useRef<HTMLDivElement>(null);
  const list = tab === 'cho' ? st.orders : st.bills, cur = Math.max(0, Math.min(sel, list.length - 1));
  const off = !st.ok;
  const [back, setBack] = useState<Order | null>(null);
  const take = async (id: number) => {
    try {
      const r = await api.post<{ bill?: Saved; from: string | Order['from']; user: string } & Partial<Order>>('mm/take/' + id, { may: MACHINE });
      const b = pos.takeBill(r.sd ? sdFill(r as Order, newBill()) : r.bill!); onClose(); void syncNow();
      pos.toast(`Đã nhận B${b.no} · ${r.sd ? oCust(r as Order) : custName(r.bill!)} từ ${r.user} · ${typeof r.from === 'string' ? r.from : r.from.quay}: giá tự tính theo nhóm giá ${groupOf(b)}`);
    } catch (e) { pos.toast(errMsg(e)); void syncNow(); }
  };
  const grab = async (x: RBill) => { try { await grabBill(pos, x); onClose(); } catch (e) { pos.toast(errMsg(e)); void syncNow(); } };
  const key = (e: React.KeyboardEvent) => {
    if (e.target !== listRef.current) return;
    const x = list[cur];
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setTab(tab === 'cho' ? 'bill' : 'cho'); setSel(0); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setSel(cur + (e.key === 'ArrowDown' ? 1 : -1)); }
    else if (x && e.key === 'Enter') { e.preventDefault(); if (tab === 'bill') void grab(x as (typeof st.bills)[number]); else if ((x as Order).st !== 'dang') void take((x as Order).id); }
    else if (x && e.key === ' ' && tab === 'bill') { e.preventDefault(); setView((x as (typeof st.bills)[number]).may + '|' + (x as (typeof st.bills)[number]).bill.id); }
    else if (x && e.key === ' ' && (x as Order).sd) { e.preventDefault(); void sdPick(x as Order, pos.toast, pos.cutsOf); }
  };
  const vb = view ? st.bills.find((x) => x.may + '|' + x.bill.id === view) : undefined;
  return <>
    <Modal size="md" title={<span className="inline-flex flex-wrap items-center gap-1.5"><Monitor className="size-4" aria-hidden />Các quầy · máy này:
      <input className="fld !h-7 !w-36" aria-label="Tên máy này" data-testid="mm-quay" value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => { if (q.trim()) { setQuay(q); void syncNow(); } }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); listRef.current?.focus(); } }} title="Đặt tên máy (quầy) — máy khác thấy tên này" />
      <span className="font-normal text-[12px]">· {store.user}</span></span>} onClose={onClose}>
      {MOCK ? <div className="alert warn !block" data-testid="mm-mock">Bản dữ liệu giả chỉ có một máy. Các quầy, gửi bill và xin duyệt từ xa dùng ở bản thật (máy chủ trong tiệm).</div> : <>
        {off && <div className="alert warn !block" data-testid="mm-off">▲ Mất kết nối máy chủ: không gửi / nhận bill được. Bill trên máy này vẫn bán, in bình thường.</div>}
        <div className="inline-flex gap-1" role="tablist" data-testid="mm-tabs">
          <button role="tab" aria-selected={tab === 'cho'} className={`btn sm ${tab === 'cho' ? 'pri' : ''}`} onClick={() => { setTab('cho'); setSel(0); listRef.current?.focus(); }}><Inbox />Đơn chờ tính tiền ({st.orders.length})</button>
          <button role="tab" aria-selected={tab === 'bill'} className={`btn sm ${tab === 'bill' ? 'pri' : ''}`} onClick={() => { setTab('bill'); setSel(0); listRef.current?.focus(); }}><Monitor />Bill đang mở ở máy khác ({st.bills.length})</button></div>
        <div ref={listRef} tabIndex={0} autoFocus data-testid="mm-list" className="mt-1.5 outline-none flex flex-col gap-1" onKeyDown={key} aria-label="←→ đổi tab, ↑↓ chọn, Enter nhận, Space xem">
          {!list.length && <div className="text-center text-muted py-6">{tab === 'cho' ? '✔ Không có đơn chờ tính tiền' : 'Các máy khác không có bill đang mở'}</div>}
          {tab === 'cho' ? st.orders.map((o, i) => { const busy = o.st === 'dang'; return (
            <div key={o.id} data-oid={o.id} onClick={() => setSel(i)} className={`flex flex-wrap items-center gap-2 rounded-lg border p-2 ${i === cur ? 'border-primary bg-primary/8' : 'border-line'} ${busy ? 'opacity-70 border-dashed' : ''}`}>
              <div className="min-w-0 flex-1"><span className={`tag ${o.sd ? 'solid' : ''}`}>{o.sd ? <><Inbox />Đơn soạn</> : <><ArrowLeftRight />Bill gửi</>}</span> <b>{oCust(o)}</b> · {oN(o)} dòng
                <div className="text-[11.5px] text-muted">từ {o.from.user} · {o.from.quay} · {ago(o.at)}{o.sd && ` · gửi ${o.to ? 'riêng máy này' : 'quầy nào rảnh'}`}{o.msg && ` · “${o.msg}”`}</div>
                {busy && <b className="text-[11.5px]" data-testid="mm-busy">Đang tính · {o.by}</b>}</div>
              {!busy && <button className="btn sm pri" data-testid="mm-take" disabled={off} onClick={() => void take(o.id)}>Nhận</button>}
              {o.sd && <button className="btn sm" data-testid="mm-pick" title="Phiếu soạn hàng không giá (đi lấy hàng trước khi thu) · Space" onClick={() => void sdPick(o, pos.toast, pos.cutsOf)}><Printer />Phiếu soạn</button>}
              {o.sd && !busy && <button className="btn sm ghost" data-testid="mm-back" disabled={off} onClick={() => setBack(o)}><Undo2 />Trả lại sửa</button>}
            </div>); }) : st.bills.map((x, i) => (
            <div key={x.may + x.bill.id} data-bid={x.bill.id} onClick={() => setSel(i)} className={`flex items-center gap-2 rounded-lg border p-2 ${i === cur ? 'border-primary bg-primary/8' : 'border-line'}`}>
              <div className="min-w-0 flex-1"><b>{x.quay} · B{x.bill.no}</b>{x.bill.label && ` · ${x.bill.label}`} · {x.user}{x.bill.held && <span className="tag ml-1">đang giữ</span>}{x.paying && <span className="tag solid ml-1">đang thu tiền</span>}{!x.on && <span className="tag ml-1">máy đã tắt</span>}
                <div className="text-[11.5px] text-muted">{custName(x.bill)} · {x.bill.lines.length} dòng · sửa {ago(x.at)}</div></div>
              <b className="num">{fmt(x.bill.tot ?? totals(asBill(x.bill)).grand)}đ</b>
              <button className="btn sm" data-testid="mm-view" onClick={() => setView(x.may + '|' + x.bill.id)}><Eye />Xem</button>
              <button className="btn sm pri" data-testid="mm-grab" disabled={off || x.paying} onClick={() => void grab(x)}>Nhận bill</button>
            </div>))}
        </div>
        <p className="text-[11.5px] text-muted mb-0 mt-1.5"><span className="max-sm:hidden">←→ đổi tab · ↑↓ chọn · <kbd>Enter</kbd> nhận · <kbd>Space</kbd> xem / in phiếu soạn. </span>Mỗi bill chỉ một máy sửa một lúc. Gửi bill của máy này: ⋯ Thêm › Gửi bill sang quầy khác….</p>
      </>}
    </Modal>
    {view && <ViewModal x={vb} onClose={() => setView(null)} onGrab={() => vb && void grab(vb)} />}
    {back && <BackModal id={back.id} who={back.from.user} onClose={() => setBack(null)} />}
  </>;
}

/* P20: quầy xoá bill đơn soạn (không thu tiền, không bấm Trả lại) → tự trả đơn về người soạn, để người soạn không thấy "Đang tính" mãi */
export const sdDropped = (b: Bill) => { if (b.sd && !MOCK) void api.post('mm/back/' + b.sd.id, { may: MACHINE, msg: `${store.quay} đã xoá bill, gửi lại nếu khách còn mua` }).catch(() => {}); };

/* P20 ↩ Trả lại sửa: lời nhắn bắt buộc; bill đã nhận trên máy này thì bỏ khỏi giỏ */
export function BackModal({ id, who, onClose }: { id: number; who: string; onClose: () => void }) {
  const pos = usePos(), [m, setM] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => {
    if (!m.trim()) { setErr('Cần lời nhắn để người soạn biết sửa gì'); return; }
    setBusy(true);
    try {
      await api.post('mm/back/' + id, { may: MACHINE, msg: m.trim() });
      const b = pos.bills.find((x) => x.sd?.id === id); if (b) pos.dropBill(b.id);
      onClose(); void syncNow(); pos.toast(`Đã trả đơn về ${who}: “${m.trim()}”`);
    } catch (e) { setErr(errMsg(e)); void syncNow(); } finally { setBusy(false); }
  };
  return (
    <Modal ce fit sheet size="xs" title={`Trả đơn về ${who} để sửa`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" data-testid="back-ok" disabled={busy} onClick={() => void go()}>TRẢ LẠI</button></>}>
      <label className="lbl" htmlFor="back-msg">Lời nhắn (bắt buộc)</label>
      <input id="back-msg" className="fld" autoFocus placeholder="VD: keo hết lon nhỏ, đổi lon lớn" value={m} onChange={(e) => { setM(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void go(); } }} />
      {err && <p className="text-danger text-xs mt-1" role="alert">{err}</p>}
    </Modal>
  );
}

/* xem bill máy khác: chỉ đọc, cập nhật theo nhịp hỏi máy chủ */
function ViewModal({ x, onClose, onGrab }: { x: ReturnType<typeof useMm>['bills'][number] | undefined; onClose: () => void; onGrab: () => void }) {
  const st = useMm();
  if (!x) return <Modal size="sm" title="Bill máy khác" onClose={onClose} footer={<button className="btn pri" onClick={onClose}>ĐÓNG</button>}>
    <div className="text-center text-muted py-4" data-testid="view-gone">Bill không còn mở (đã thanh toán, đã chuyển hoặc đã xoá).</div></Modal>;
  const b = asBill(x.bill), g = groupOf(b), t = totals(b);
  return (
    <Modal size="md" title={`Đang xem bill của ${x.quay} · B${x.bill.no} (chỉ đọc)`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn pri" disabled={x.paying || !st.ok} onClick={onGrab}>NHẬN BILL VỀ MÁY NÀY</button></>}>
      <div data-testid="view-bill">
        <p className="text-[11.5px] text-muted mt-0">{x.user} · {custName(x.bill)} · nhóm giá {g} · cập nhật trực tiếp · sửa lần cuối {ago(x.at)}{x.paying && <> · <b>đang thu tiền</b></>}</p>
        <table className="w-full text-[12.5px]"><thead><tr className="border-b border-line text-[11.5px] text-muted"><th className="text-left">Hàng</th><th className="text-right">SL</th><th className="text-right">Đơn giá</th><th className="text-right">Thành tiền</th></tr></thead>
          <tbody>{b.lines.map((l) => { const r = calc(l, g); return <tr key={l.key} className="border-b border-line"><td>{lineName(l)}{l.note && <div className="text-[11px] text-muted">{l.note}</div>}</td>
            <td className="text-right num">{String(l.qty).replace('.', ',')} {l.unit}</td><td className="text-right num">{fmt(r.unitPrice)}{l.override != null && ' ✎'}</td><td className="text-right num"><b>{fmt(r.total)}</b></td></tr>; })}
            <tr><td colSpan={3}><b>TỔNG</b></td><td className="text-right num"><b>{fmt(t.grand)}đ</b></td></tr></tbody></table>
        {b.note && <p className="text-[11.5px] text-muted"><StickyNote className="inline size-4 mr-1 align-[-3px]" aria-hidden />{b.note}</p>}
      </div>
    </Modal>
  );
}

/* P18 gửi bill này sang quầy khác: bill rời máy; hoàn tác được tới khi bên kia mở */
export function SendModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), st = useMm(), b = pos.bill, cs = counters(st).filter((c) => c.may !== MACHINE);
  const [to, setTo] = useState(cs[0]?.may ?? ''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => {
    const c = cs.find((x) => x.may === to); if (!c) return;
    if (b.lines.some((l) => l.req)) { pos.toast('Còn dòng chờ duyệt: chờ kết quả rồi gửi'); return; }
    setBusy(true);
    try {
      const saved: Saved = { ...b, cust: b.cust.id, lines: b.lines, tot: totals(b).grand };
      const r = await api.post<{ id: number }>('mm/send', { may: MACHINE, to, msg: msg.trim(), bill: saved });
      const undo = pos.dropBill(b.id); onClose(); void syncNow();
      pos.toast(`Đã gửi B${b.no} sang ${c.quay}`, { label: '↶ Hoàn tác', ms: 10000, fn: () => { void api.del('mm/send/' + r.id).then(() => { undo(); pos.toast('Đã lấy lại B' + b.no); }, (e) => pos.toast(errMsg(e))); } });
    } catch (e) { pos.toast(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal ce size="sm" title={`Gửi B${b.no} sang…`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" disabled={!to || busy || MOCK} onClick={() => void go()}>GỬI BILL</button></>}>
      <div data-testid="send">
        <p className="text-[11.5px] text-muted mt-0">{b.cust.type === 'walk' ? 'Khách mua nhanh' : b.cust.name} · {b.lines.length} dòng · {fmt(totals(b).grand)}đ. Bill rời máy này; máy nhận thấy ở Các quầy › Đơn chờ tính tiền.</p>
        {MOCK ? <div className="alert warn !block">Bản dữ liệu giả chỉ có một máy: gửi bill dùng ở bản thật.</div> : !cs.length
          ? <div className="alert warn !block" data-testid="send-none">Không có máy nào khác đang mở POS.</div>
          : <div role="radiogroup" data-testid="send-to" className="flex flex-col gap-1">{cs.map((c) => <label key={c.may} className="flex items-center gap-2 rounded border border-line px-2 py-1.5 cursor-pointer">
            <input type="radio" name="sndto" checked={c.may === to} onChange={() => setTo(c.may)} /> <b>{c.quay}</b> <span className="text-[11.5px] text-muted">● đang dùng · {c.user}</span></label>)}</div>}
        <label className="lbl" htmlFor="snd-msg">Lời nhắn (tuỳ chọn)</label>
        <input id="snd-msg" className="fld" autoFocus placeholder="VD: khách ra quầy trả tiền, áo xanh" value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void go(); } }} />
      </div>
    </Modal>
  );
}

/* ---------- P19 phía quầy: dùng trong hộp PIN ---------- */
export const rqKind = (m: string) => (/giá sàn/.test(m) ? 'Giá dưới sàn' : /hạn mức/.test(m) ? 'Vượt hạn mức nợ' : /không có hoá đơn/.test(m) ? 'Trả hàng không HĐ' : /cọc/i.test(m) ? 'Giữ cọc'
  : /Phiếu chi/.test(m) ? 'Phiếu chi' : /quá hạn đổi/.test(m) ? 'Đổi / trả quá hạn' : /Giảm \/ xoá nợ/.test(m) ? 'Giảm nợ' : /đoạn/.test(m) ? 'Đoạn dở' : 'Cần duyệt');
export { approvers };
