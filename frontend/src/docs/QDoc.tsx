/* Hộp lập / lưu phiếu dùng chung (DUYỆT WIREFRAME Báo giá · Đặt hàng: docs/wireframes/_shared/qdoc.js openEdit / renderEdit / eSave).
   C1 một hộp, hai lối vào: POS (nạp sẵn giỏ, mở tại chỗ) và trang Báo giá (Tạo đơn đặt từ báo giá) · C2 Lưu thành Báo giá / Đơn đặt
   E1 dòng hàng chỉ thêm / sửa ở giỏ POS · E2 hộp chỉ tóm tắt dòng (Esc về giỏ) · E3 hàng tự do · Q3 nhận hàng · Q4 / D4 giảm tổng · C4 gửi khách sau khi lưu
   + DocHost: hộp này, Chép Zalo, In (C4 · C5) dùng chung cho POS và trang Báo giá. */
import { daysFor } from '../lib/bgl';
import { custKey } from '../lib/party';
import { useEffect, useRef, useState } from 'react';
import { quoteRules } from '../data/docs';
import { byId, customers, products, shopName, walk } from '../data/mock';
import { match } from '../lib/search';
import { AlT } from '../ui/AlT';
import type { FreeLine as FL0 } from '../lib/docs';
import { api, ApiErr, MOCK } from '../lib/api';
import { goDoc } from '../lib/go';
import { docCust,
  CALLS, CH, depLeft, dm, docTot, expired, isOpen, lineName, recvMissing, reservedOf, shipLike, sums, total, zaloText, type Disc, type Doc, type FreeLine, type Recv, docQ, dmIso,
} from '../lib/docs';
import { create as docMake, editCheck, type NewDoc } from '../lib/docOps';
import { isOff } from '../lib/off';
import { offJob } from '../lib/offq';
import { useSession } from '../auth/Auth';
import { floorOf, fmt, lvKey, stockOf, unitOf } from '../lib/pricing';
import { custApply } from '../lib/sync';
import type { Customer } from '../lib/types';
import { usePos } from '../pos/usePos';
import { Combo } from '../ui/Combo';
import { K, Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { PrintModal } from '../ui/Print';
import { EvalBox, RecvFields } from './DocModals';
import { printOf } from './print';

const SKEY = 'spos.qsend.v1';
/* DD-1: "Sau khi lưu" nhớ riêng từng loại — đơn đặt mặc định In phiếu đặt, báo giá mặc định Chép Zalo */
const sk = (k: 'quote' | 'order') => SKEY + (k === 'order' ? '.order' : '');
const lastSend = (k: 'quote' | 'order'): Send => { try { return (localStorage.getItem(sk(k)) as Send) || (k === 'order' ? 'in' : 'zalo'); } catch { return k === 'order' ? 'in' : 'zalo'; } };
type Send = 'zalo' | 'in' | 'none';
const grpOf = (c: Customer) => c.group;
const low = (l: { pid: string; vid: string | null; unit: string; price: number; ok?: boolean }) => !l.ok && l.price / unitOf(byId(l.pid), l.unit, l.vid).f < floorOf(byId(l.pid), l.vid) - 0.5;
const msg = (e: unknown) => (e instanceof ApiErr ? e.message : String(e));
const Seg = ({ v, on, items, id }: { v: string; on: (k: string) => void; items: [string, string][]; id?: string }) => (
  <span className="inline-flex flex-wrap gap-1" role="radiogroup">{items.map(([k, t]) => <button key={k} id={id ? `${id}-${k}` : undefined} role="radio" aria-checked={v === k} className={`btn sm ${v === k ? 'pri' : ''}`} onClick={() => on(k)}>{t}</button>)}</span>
);

export function DocHost() {
  const pos = usePos();
  return <>
    {pos.qdoc && <QDoc key={JSON.stringify(pos.qdoc.lines) + pos.qdoc.kind + (pos.qdoc.from ?? '')} />}
    {pos.qsend && pos.docs.some((x) => x.no === pos.qsend!.no) && <SendModal />}
  </>;
}

function QDoc() {
  const pos = usePos(), me = useSession().me, pre = pos.qdoc!, od = pre.no ? pos.docs.find((x) => x.no === pre.no) : undefined;
  const [kind, setKind] = useState(pre.kind), [cid, setCid] = useState(pre.cid), [nn, setNn] = useState(pre.nn ?? ''), [np, setNp] = useState(pre.np ?? '');
  const [free, setFree] = useState<FreeLine[]>(() => structuredClone(pre.free ?? [])), [days, setDays] = useState(quoteRules.validDays);
  const [note, setNote] = useState(pre.note ?? ''), [why, setWhy] = useState(''), [disc, setDisc] = useState<Disc>(pre.disc ?? { type: 'vnd', val: 0 });
  const [recv, setRecv] = useState<Recv>(() => structuredClone(pre.recv ?? { mode: 'pickup' }));
  /* người dùng 2026-10-31: đổi khách → thông tin giao theo khách mới (địa chỉ nhớ gần nhất), giữ cách nhận + hẹn */
  const recvFor = (v: string, r: Recv): Recv => {
    const nc = customers.find((x) => x.id === v), a = (pos.addrs[v] ?? nc?.addrs ?? [])[0];
    return { mode: r.mode, when: r.when, feeBy: r.feeBy, name: a?.recv ?? (v === 'new' ? '' : nc?.name ?? ''), phone: a?.phone ?? (v === 'new' ? '' : nc?.phone ?? ''), addr: a?.addr ?? '', fee: a?.fee ?? r.fee };
  };
  const [dep, setDep] = useState(0), [depM, setDepM] = useState('Tiền mặt'), [hold, setHold] = useState(true), [rm, setRm] = useState(14), [take, setTake] = useState<'no' | 'yes'>('no');
  const [sends, setSends] = useState(() => ({ quote: lastSend('quote'), order: lastSend('order') })), [rp, setRp] = useState(true), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const send = sends[kind], setSend = (v: Send) => setSends((x) => ({ ...x, [kind]: v }));
  const ord = kind === 'order' && !!pre.no, nord = kind === 'order' && !pre.no, quo = kind !== 'order', lockC = !!(pre.no || pre.from);
  const fr = quo || (nord && !MOCK), cc = nord && pos.canCost; /* BH-4: đơn đặt mới có hàng tự do (máy chủ tạo mã hàng tạm); Chủ / Người nhà gõ giá mua dự kiến + nơi mua */
  const c = cid === 'new' ? ({ ...walk, id: 'new', name: nn || 'Khách mới', group: 'Lẻ', type: 'than', phone: np } as Customer) : customers.find((x) => x.id === cid) ?? walk;
  useEffect(() => { if (quo && !pre.no) setDays(daysFor(c)); }, [cid]); // eslint-disable-line react-hooks/exhaustive-deps -- BGL-1 W7: hạn mặc định theo loại khách
  const lines = pre.lines, nLow = lines.filter(low).length;
  const short = nord ? lines.filter((l) => stockOf(byId(l.pid), l.vid) - reservedOf(pos.docs, l.pid, l.vid) < l.qty * unitOf(byId(l.pid), l.unit, l.vid).f).length : 0;
  const es = sums({ lines, free: fr ? free : [], disc }, nord ? undefined : recv);
  /* BDH-1 C2 (wireframe bdh-1 W1): đơn mới hỏi 2 câu thay 3 nút "lần giao đầu" — hôm nay lấy phần có sẵn? · phần còn lại hẹn ngày (tuỳ) */
  const tq = nord ? lines.map((l) => { const p = byId(l.pid), f = unitOf(p, l.unit, l.vid).f; return Math.max(0, Math.min(l.qty, Math.floor((stockOf(p, l.vid) - reservedOf(pos.docs, l.pid, l.vid)) / f))); }) : [];
  const canT = tq.some((q) => q > 0), allT = canT && tq.every((q, i) => q >= lines[i].qty) && !(fr && free.length);
  const b1: 'none' | 'now' | 'later' = take === 'yes' && canT ? 'now' : recv.when ? 'later' : 'none';
  const tAmt = tq.reduce((a, q, i) => a + Math.round(lines[i].price * q), 0), tN = tq.filter((q) => q > 0).length;
  const tDisc = b1 !== 'now' ? 0 : disc.type === 'pct' ? Math.round(tAmt * disc.val / 100) : Math.min(es.disc, tAmt), tDep = Math.min(dep, tAmt - tDisc);
  const chk = ord && od ? editCheck(od, lines) : null;
  const n = lines.length + (fr ? free.length : 0);
  const close = () => pos.setQdoc(null);
  const fail = (m: string, id?: string) => { setErr(m); if (id) setTimeout(() => (document.getElementById(id) as HTMLInputElement | null)?.focus(), 0); };

  const save = () => {
    if (busy) return;
    if (cid === 'new' && (!nn.trim() || !np.trim())) return fail('Khách mới cần tên và SĐT', 'e-nn');
    if (!ord && recvMissing(recv).length) return fail('Nhận hàng: điền các ô có dấu *', 'rv-' + recvMissing(recv)[0]);
    if (ord && !why.trim()) return fail('Nhập lý do khách sửa đơn', 'e-why');
    if (lines.some((l) => !(l.price > 0))) return fail(`Còn ${lines.filter((l) => !(l.price > 0)).length} dòng chưa có giá: sửa giá trong giỏ trước khi lưu (POS-11)`);
    if (fr) for (let i = 0; i < free.length; i++) { if (!free[i].name.trim()) return fail('Hàng tự do: nhập tên hàng', 'fr-n-' + i); if (!(free[i].price > 0)) return fail('Hàng tự do: nhập giá', 'fr-p-' + i); }
    if (nord && !lines.length && !free.length) return fail('Đơn đặt chưa có hàng');
    if (chk?.bad.length) return fail('Chưa lưu được: ' + chk.bad.join(' · ') + '. Sửa lại trong giỏ (Esc).');
    if (isOff() && (!quo || pre.no)) return fail('Đang mất kết nối: chỉ lập được báo giá mới. Đơn đặt, sửa phiếu có sẵn cần máy chủ.');
    const go = async (appr?: string) => {
      setBusy(true); setErr('');
      try {
        if (isOff() && me) { /* OFF-1 Đợt 4: báo giá lưu trên máy (số tạm), in / gửi khách ngay; có mạng tự gửi lên thành báo giá thật */
          let id = cid;
          if (cid === 'new') {
            const ph = np.replace(/\D/g, ''), hit = ph.length >= 9 ? customers.find((x) => x.type !== 'walk' && (x.phone ?? '').replace(/\D/g, '').slice(-9) === ph.slice(-9)) : undefined;
            if (hit) id = hit.id;
            else { const nc = { id: '', name: nn.trim(), type: 'than', member: false, group: 'Lẻ', phone: np.trim(), phones: [{ n: np.trim(), lb: 'Chính' }], debt: 0, limit: 0, points: 0, notes: [], billOpts: {}, addrs: [] };
              id = (await offJob('khach', me, (tam) => { nc.id = tam; return { body: nc, cust: nc.name }; })).tam; }
            setCid(id);
          }
          const ls = lines.map((l) => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, price: l.price, ...goDoc(l), ...(l.as ? { as: l.as, ...(l.mp ? { mp: true } : {}) } : {}), ...(l.ok ? { ok: true, appr: l.appr } : {}) }));
          const body: NewDoc = { uid: '', kind: 'quote', cid: id, lines: ls, free, disc: disc.val ? disc : undefined, recv, note, appr, pos: !!pre.pos, days };
          const q = await offJob('bg', me, () => ({ body: body as unknown as Record<string, unknown>, cust: customers.find((x) => x.id === id)?.name ?? '' }));
          const d = { ...docMake([], body, me.name).doc, no: q.tam };
          pos.docPut(d);
          try { localStorage.setItem(sk(kind), send); } catch { /* riêng tư */ }
          close(); done(d); return;
        }
        let id = cid;
        if (cid === 'new') { /* lưu thành khách thân thiết (hạn mức 0) để theo dõi */
          const nc: Customer = { id: 'n' + Date.now().toString(36), name: nn.trim(), type: 'than', member: false, group: 'Lẻ', phone: np.trim(), debt: 0, limit: 0, points: 0, notes: [], billOpts: { oldDebt: false, newDebt: false, curDebt: false, earn: true, curPts: true } };
          if (MOCK) customers.push(nc); else custApply(await api.post<Customer>('sales/customers', nc));
          id = MOCK ? nc.id : customers[customers.length - 1].id;
          setCid(id);
        }
        const ls = lines.map((l) => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, price: l.price, ...goDoc(l), ...(l.as ? { as: l.as, ...(l.mp ? { mp: true } : {}) } : {}), ...(l.ok ? { ok: true, appr: l.appr } : {}), ...(ord ? { oi: l.oi } : {}) }));
        const dc = disc.val ? disc : undefined;
        let d: Doc;
        if (ord) d = (await pos.docEdit(pre.no!, { lines: ls, why: why.trim(), note, disc: dc, appr })).doc;
        else if (pre.no) d = (await pos.docVersion(pre.no, { kind: 'quote', cid: id, lines: ls, free, disc: dc, recv, note, days, why: why.trim(), appr })).doc;
        else {
          const body: NewDoc = { uid: `${pre.pos ?? 'p'}-${Date.now().toString(36)}`, kind, cid: id, lines: ls, free, disc: dc, recv, note, appr, pos: !!pre.pos, from: pre.from,
            ...(nord ? { dep, depM, hold, remind: rm, b1, ...(b1 === 'now' && recv.when ? { rest: true } : {}) } : { days }) };
          d = (await pos.docCreate(body)).doc;
        }
        try { if (!ord) localStorage.setItem(sk(kind), send); } catch { /* riêng tư */ }
        close();
        done(d);
      } catch (e) { setErr(msg(e)); setBusy(false); }
    };
    if (nLow) pos.guard(`${nLow} dòng dưới giá sàn trong ${nord || ord ? 'đơn đặt' : 'báo giá'}.`, (t) => { void go(t); }, { lv: Object.fromEntries(lines.filter(low).map((l) => [lvKey(l), l.price])) }, 'gia_san'); /* T5: mã duyệt ghi mức từng dòng */
    else void go();
  };
  /* lưu xong: C3 dọn giỏ để bán khách khác (thông báo có "Mở lại giỏ") · đơn giao ngay đợt 1 → bill đợt 1 · C4 gửi khách */
  const done = (d: Doc) => {
    const ver = !!pre.no, title = ord ? `${d.no}: đã lưu thay đổi (v${d.ver})` : ver ? `Đã lưu ${d.no} phiên bản ${d.ver}` : `Đã lưu ${d.no}`;
    let undo: (() => void) | null = null;
    /* lỗi người dùng 2026-10-31: đợt 1 lấy / giao ngay → dọn giỏ và nạp bill đợt 1 trong cùng lần (trước đây nạp lại cả giỏ vừa dọn) */
    if (nord && b1 === 'now' && d.batches?.length) { /* DD-1: in / chép phiếu đặt trước, xong mới mở bill đợt 1 */
      pre.then?.(d); const go = () => pos.loadDoc(d, 1, pre.pos ?? undefined);
      if (send !== 'none') pos.setQsend({ no: d.no, ch: send, title, after: go }); else go();
      return;
    }
    if (pre.pos != null) { const u = pos.dropBill(pre.pos); if (!ver) undo = u; }
    pre.then?.(d);
    if (!ord && send !== 'none') { pos.setQsend({ no: d.no, ch: send, undo, title }); return; }
    if (ord && rp) { pos.setQsend({ no: d.no, ch: 'in', title }); return; } /* DD-1: khách sửa đơn → in lại phiếu đặt (bản sửa) */
    pos.toast(title + (undo ? ' · giỏ đã dọn để bán khách khác' : d.batches?.length ? ' · lần 1 chờ giao' : ''), undo ? { label: 'Mở lại giỏ', fn: undo, ms: 8000 } : undefined);
  };

  const title = ord ? 'Khách sửa đơn ' + pre.no : pre.no ? `Sửa ${pre.no} → phiên bản ${(od?.ver ?? 1) + 1}` : (nord ? 'Lập đơn đặt mới' : 'Lập báo giá mới') + (pre.from ? ' · từ ' + pre.from : '');
  const D = (k: string, v: number) => <div className="flex justify-between gap-2"><span>{k}</span><b className="num">{fmt(v)}</b></div>;
  return (
    <Modal size="xl" title={<>{title}{pre.pos != null && <span className="ml-1.5 font-normal text-[12px] text-muted">· từ giỏ</span>}</>} onClose={close}
      footer={<><button className="btn" onClick={close} title={pre.pos != null ? 'Đóng hộp, giỏ giữ nguyên' : 'Huỷ'}>{pre.pos != null ? 'Quay lại giỏ' : 'Huỷ'}</button>
        <button className="btn pri xl" id="qe-save" data-testid="qe-save" disabled={!n || busy || !!chk?.bad.length} aria-busy={busy} onClick={save}>
          {busy ? 'ĐANG LƯU…' : (ord ? 'LƯU THAY ĐỔI ĐƠN' : pre.no ? 'LƯU PHIÊN BẢN MỚI' : nord ? 'LƯU ĐƠN ĐẶT' : 'LƯU BÁO GIÁ') + (ord ? (rp ? ' + IN' : '') : send !== 'none' ? ' + ' + (send === 'in' ? 'IN' : 'CHÉP ZALO') : '')}</button></>}>
      <div data-testid="qe" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); save(); } }}>
        {!pre.no && !pre.from && <div className="flex flex-wrap items-center gap-2 mb-2" data-testid="qe-kind"><b>Lưu thành:</b>
          <Seg id="qe-k" v={kind} on={(k) => setKind(k as 'quote' | 'order')} items={[['quote', 'Báo giá'], ['order', 'Đơn đặt']]} />
          <span className="text-[12px] text-muted flex-[1_1_260px]">{quo ? 'Không giữ hàng, không thu tiền. Giá chốt lúc lập; hết hạn thì tính lại.' : 'Giữ hàng cho khách, cọc không bắt buộc, giao nhiều lần (cọc trừ dần). Thiếu tồn vẫn đặt, tự báo Cần mua.'}</span></div>}
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            {lockC ? <><label className="lbl" htmlFor="e-cust">Khách</label><input id="e-cust" className="fld" disabled value={c.name} /></>
              : <Combo id="e-cust" label="Khách (gõ tên hoặc SĐT)" ph="Gõ tên hoặc SĐT…" value={cid} onPick={(v) => { if (v !== cid && recv.mode !== 'pickup') setRecv(recvFor(v, recv)); setCid(v); if (v === 'new') setTimeout(() => document.getElementById('e-nn')?.focus(), 0); }}
                items={() => [{ v: 'new', t: '＋ Khách mới (tên + SĐT)', top: true }, ...customers.filter((x) => x.id !== 'walk').map((x) => ({ v: x.id, t: x.name, s: [x.phone, 'nhóm ' + grpOf(x), x.member ? 'thành viên' : 'thân thiết'].filter(Boolean).join(' · '), k: custKey(x) }))]} />}
            {cid === 'new' && <div className="flex gap-1.5 mt-1"><input id="e-nn" className="fld" aria-label="Tên khách" placeholder="Tên *" value={nn} onChange={(e) => setNn(e.target.value)} /><input className="fld" aria-label="SĐT khách" placeholder="SĐT *" inputMode="tel" value={np} onChange={(e) => setNp(e.target.value)} /></div>}
            {cid === 'new' && <span className="text-[11.5px] text-muted">Lưu thành khách thân thiết để theo dõi.</span>}
            {pre.g && pre.g !== c.group && <div className="text-[11.5px] text-muted">Nhóm giá theo bill: <b>{pre.g}</b></div>}
          </div>
          {ord && od ? <div><span className="lbl">Tình trạng đơn</span><div className="text-[12px]">{od.status} · cọc còn <b className="num">{fmt(depLeft(od))}đ</b> · {(od.batches ?? []).filter((x) => x.st !== 'Đã giao').length} lần đang chờ giao</div></div>
            : nord ? <div className="grid grid-cols-2 gap-1.5" data-testid="qe-dep">
              <div><label className="lbl" htmlFor="e-dep">Đặt cọc (đ, không bắt buộc)</label><NumInput id="e-dep" money className="fld text-right num" placeholder="0" value={dep || null} live={(v) => setDep(v ?? 0)} onCommit={(v) => setDep(v ?? 0)} /></div>
              <div><span className="lbl">Hình thức cọc</span><Seg v={depM} on={setDepM} items={[['Tiền mặt', 'Tiền mặt'], ['Chuyển khoản', 'Chuyển khoản']]} /></div>
              <div><label className="lbl" htmlFor="e-rm">Nhắc nếu treo quá</label><select id="e-rm" className="fld" value={rm} onChange={(e) => setRm(+e.target.value)}>{[7, 14, 30, 0].map((x) => <option key={x} value={x}>{x ? x + ' ngày' : 'Không nhắc'}</option>)}</select></div>
              <label className="flex items-center gap-1.5 self-end min-h-8"><input type="checkbox" id="e-hold" checked={hold} onChange={(e) => setHold(e.target.checked)} /> Giữ hàng cho đơn này</label></div>
            : <div><label className="lbl" htmlFor="e-days">Hiệu lực</label><select id="e-days" className="fld" value={days} onChange={(e) => setDays(+e.target.value)}>{[...new Set([1, 3, 7, 14, 30, daysFor(c)])].sort((x, y) => x - y).map((x) => <option key={x} value={x}>{x} ngày{x === daysFor(c) ? ' (mặc định)' : ''}</option>)}</select><span className="text-[11.5px] text-muted whitespace-nowrap">Hết hạn {dm(days)}</span></div>}
        </div>
        {cid !== 'new' && <div className="mt-2"><EvalBox cid={cid} /></div>}
        {/* E2: không hiện lại bảng dòng của giỏ — một dòng tóm tắt; sửa hàng ở giỏ (Esc) */}
        <div className="rounded-lg border border-line bg-surface-2 p-2.5 mt-2" data-testid="qe-lines">
          <b>{lines.length} dòng hàng</b> · tiền hàng <b className="num">{fmt(total({ lines }))}đ</b>
          {nLow > 0 && <span className="tag bad ml-1">{nLow} dòng dưới giá sàn</span>}{short > 0 && <span className="tag warn ml-1">{short} dòng thiếu tồn · tự báo Cần mua</span>}
          {pre.pos != null ? <button className="btn sm ml-1.5" id="qe-cart" onClick={close} title="Đóng hộp, giỏ giữ nguyên">Sửa hàng trong giỏ<K>Esc</K></button> : <span className="text-[11.5px] text-muted"> · đổi hàng: lập từ giỏ ở POS</span>}
          <details><summary className="text-[11.5px] text-muted cursor-pointer min-h-7">Xem {lines.length} dòng</summary>
            <table className="w-full text-[12px] border-collapse"><tbody>{lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1">{lineName(l)}<AlT pid={l.pid} vid={l.vid} />{l.dq ? <span className="text-muted"> · đã giao {l.dq}</span> : null}</td>{(() => { const x = docQ(l); return <><td className="text-right num">{x.q}</td><td className="text-right num">{fmt(x.price)}</td><td className="text-right num">{fmt(x.amt)}</td></>; })()}</tr>)}</tbody></table></details>
        </div>
        {fr ? <div className="mt-2" data-testid="qe-free">
          {free.length > 0 && <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse min-w-[520px]"><thead><tr className="text-left text-[11.5px] text-muted border-b border-line"><th className="py-1 font-medium">Hàng tự do <span className="font-normal">({quo ? 'khách chốt → đi theo sang đơn / bill' : 'mua ngoài · máy tạo mã hàng tạm'})</span></th><th className="font-medium">Đơn vị</th><th className="font-medium text-right">SL</th><th className="font-medium text-right">Đơn giá</th><th className="font-medium text-right whitespace-nowrap">Thành tiền</th>{cc && <><th className="font-medium text-right whitespace-nowrap">Giá mua dự kiến</th><th className="font-medium">Mua ở</th></>}<th /></tr></thead>
            <tbody>{free.map((l, i) => { const up = (x: Partial<FreeLine>) => setFree(free.map((y, j) => (j === i ? { ...y, ...x } : y))); return (
              <tr key={i} className="border-b border-line"><td className="py-1 pr-1"><FreeName i={i} l={l} up={up} /></td>
                <td className="pr-1"><input className="fld !h-8 !w-16" aria-label="Đơn vị" value={l.unit} onChange={(e) => up({ unit: e.target.value })} /></td>
                <td className="pr-1"><NumInput className="fld !h-8 !w-16 text-right num" aria-label="Số lượng" value={l.qty} onCommit={(v) => up({ qty: v ?? 0 })} /></td>
                <td className="pr-1"><NumInput id={'fr-p-' + i} money className="fld !h-8 !w-24 text-right num" aria-label="Đơn giá" placeholder="Giá *" value={l.price || null} live={(v) => up({ price: v ?? 0 })} onCommit={(v) => up({ price: v ?? 0 })} /></td>
                <td className="pr-1">{/* TTN-1 đợt 2: gõ thành tiền → đơn giá = TT ÷ SL (2 số lẻ, tổng làm tròn về đúng số gõ) */}
                  <NumInput id={'fr-tt-' + i} money className="fld !h-8 !w-24 text-right num font-semibold" aria-label="Thành tiền" placeholder="—" value={l.price ? Math.round(l.price * l.qty) : null} disabled={!l.qty}
                    title={l.qty ? 'Gõ thành tiền → đơn giá tự tính' : 'Nhập SL trước'} onCommit={(v) => { if (v && l.qty) up({ price: Math.round((v / l.qty) * 100) / 100 }); }} /></td>
                {cc && <><td className="pr-1"><NumInput id={'fr-b-' + i} money className="fld !h-8 !w-24 text-right num" aria-label="Giá mua dự kiến" placeholder="—" value={l.buy || null} onCommit={(v) => up({ buy: v ?? 0 })} /></td>
                  <td className="pr-1"><input id={'fr-at-' + i} className="fld !h-8 !w-28" aria-label="Mua ở" placeholder="VD chợ Kim Biên" value={l.at ?? ''} onChange={(e) => up({ at: e.target.value })} /></td></>}
                <td><button className="btn ghost sm" onClick={() => setFree(free.filter((_, j) => j !== i))}>xoá</button></td></tr>); })}</tbody></table></div>}
          <button className="btn ghost sm" id="qe-free-add" title="Hàng cửa hàng không kinh doanh (mua hộ / mua ngoài)" onClick={() => { setFree([...free, { name: '', unit: 'cái', qty: 1, price: 0 }]); setTimeout(() => document.getElementById('fr-n-' + free.length)?.focus(), 0); }}>＋ Hàng tự do</button>
        </div> : nord && free.length > 0 && <div className="costbox mt-2">{free.length} dòng hàng tự do: bản giả lập không tạo mã hàng tạm (cần máy chủ).</div>}
        {!ord ? (
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_300px] mt-2 items-start">
            <div className="rounded-lg border border-line p-2.5" data-testid="e-recv"><b>Nhận hàng</b> <span className="text-[11.5px] text-muted">({nord ? 'mặc định cho các lần; từng lần đổi được' : 'khách chốt thì bill / đơn mang sẵn'})</span>
              <div className="mt-2"><RecvFields r={recv} up={(x) => setRecv({ ...recv, ...x })} addrs={pos.addrs[cid] ?? c.addrs ?? []} noWhen={nord} /></div>
              {nord && <div className="mt-2 flex flex-col gap-2" data-testid="qe-b1">
                {canT ? <div><span className="lbl" id="qe-take-l">{shipLike(recv) ? 'Hôm nay giao luôn phần có sẵn?' : 'Hôm nay khách lấy luôn phần có sẵn?'}</span>
                  <Seg id="qe-take" v={take} on={(k) => setTake(k as typeof take)} items={[['no', 'Không · để sau'], ['yes', `Có · ${allT ? 'lấy hết' : 'lấy ' + tN + ' món'}`]]} />
                  {take === 'yes' && allT && <div className="text-[11.5px] text-muted" data-testid="qe-allt">Khách lấy hết hôm nay: bán bill thường cũng được (lưu đơn vẫn được, ví dụ để giữ cọc).</div>}</div>
                  : <div className="text-[12px] text-muted" data-testid="qe-none">Chưa có món nào có sẵn: cả đơn chờ hàng.</div>}
                {!(b1 === 'now' && allT) && <div><label className="lbl" htmlFor="rv-when">{b1 === 'now' ? `Phần còn lại (${lines.length - tq.filter((q, k) => q >= lines[k].qty).length + (fr ? free.length : 0)} món chờ hàng): hẹn ngày` : `Hẹn ngày ${shipLike(recv) ? 'giao' : 'khách lấy'}`} <span className="font-normal text-muted">(không bắt buộc)</span></label>
                  <input id="rv-when" type="date" className="fld !w-auto" value={recv.when ?? ''} onChange={(e) => setRecv({ ...recv, when: e.target.value })} />
                  <div className="text-[11.5px] text-muted">{recv.when ? 'Máy nhắc đúng ngày hẹn.' : 'Để trống: giao / lấy ở trang đơn khi hàng về (nút Giao / lấy lần này).'}</div></div>}
              </div>}
            </div>
            <SumBox disc={disc} setDisc={setDisc} sub={es.sub} d={es.disc}>
              {nord ? <><div className="flex justify-between text-[12px]"><span>{recv.mode === 'bus' ? 'Phí gửi xe' : 'Phí giao'}</span><span>{shipLike(recv) ? 'tính theo từng lần' : '—'}</span></div>
                <div className="flex justify-between items-baseline border-t border-line pt-1"><b>TỔNG ĐƠN</b><b className="num text-[18px]" data-testid="e-tot">{fmt(es.tot)}</b></div>
                {dep > 0 && <>{D(`Cọc (${depM})`, -dep)}<div className="flex justify-between"><span>Còn phải trả</span><b className="num" data-testid="e-rest">{fmt(Math.max(0, es.tot - dep))}</b></div></>}
                <div className="border-t border-line pt-1 mt-1 flex flex-col gap-0.5 text-[12px]" data-testid="qe-sum">
                  {b1 === 'now' && <div className="flex justify-between gap-2 flex-wrap"><span><b>Hôm nay</b> · {tN} món · lập bill ngay</span><b className="num" data-testid="qe-sum-t">{fmt(tAmt - tDisc - tDep)}</b></div>}
                  {b1 === 'now' && (tDisc > 0 || tDep > 0) && <span className="text-[11px] text-muted num">{fmt(tAmt)}{tDisc ? ` − giảm ${fmt(tDisc)}` : ''}{tDep ? ` − cọc ${fmt(tDep)}` : ''}</span>}
                  {!(b1 === 'now' && allT) && <div className="flex justify-between gap-2 flex-wrap"><span><b>Sau</b>{recv.when ? ' · hẹn ' + dmIso(recv.when) : ''}</span><b className="num" data-testid="qe-sum-r">{fmt(Math.max(0, es.sub - (b1 === 'now' ? tAmt : 0)))}</b></div>}
                  <span className="text-[11px] text-muted">{disc.val ? (disc.type === 'pct' ? `Giảm ${disc.val}% trừ ở mỗi lần. ` : 'Giảm đ trừ hết ở lần đầu. ') : ''}{shipLike(recv) ? 'Phí giao tính khi giao. ' : ''}{dep ? 'Cọc trừ dần vào các lần.' : ''}</span></div></>
                : <><div className="flex justify-between text-[12px]"><span>{recv.mode === 'bus' ? 'Phí gửi xe' : 'Phí giao'}{recv.zone ? ` (${recv.zone})` : ''}</span><b className="num">{shipLike(recv) ? (es.fee ? fmt(es.fee) : 'cửa hàng chịu' + (es.shopFee ? ' ' + fmt(es.shopFee) : '')) : '—'}</b></div>
                  <div className="flex justify-between items-baseline border-t border-line pt-1"><b>TỔNG BÁO GIÁ</b><b className="num text-[18px]" data-testid="e-tot">{fmt(es.tot)}</b></div>
                  <span className="text-[11px] text-muted">Giảm tổng mang sang bill / đơn như giảm giá bill (B2); in và chép Zalo có dòng giảm, vận chuyển.</span></>}
            </SumBox>
          </div>
        ) : od && chk && (
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_300px] mt-2 items-start">
            <div className={`alert ${chk.bad.length ? 'bad' : 'warn'} !text-[12px]`} data-testid="qe-ocheck"><div>Tổng đơn <b className="num">{fmt(docTot(od))}</b> → <b className="num">{fmt(es.tot)}đ</b> ({es.tot >= docTot(od) ? '+' : '−'}{fmt(Math.abs(es.tot - docTot(od)))})
              {depLeft(od) > chk.rest && <><br />Cọc còn {fmt(depLeft(od))}đ lớn hơn phần chưa giao {fmt(chk.rest)}đ: <b>cọc dư {fmt(depLeft(od) - chk.rest)}đ</b> → hoàn khách khi lập bill cuối.</>}
              {chk.bad.length > 0 && <><br /><b>Chưa lưu được:</b> {chk.bad.join(' · ')}. Sửa lại trong giỏ (Esc).</>}</div></div>
            <SumBox disc={disc} setDisc={setDisc} sub={es.sub} d={es.disc}><div className="flex justify-between items-baseline border-t border-line pt-1"><b>TỔNG ĐƠN MỚI</b><b className="num text-[18px]" data-testid="e-tot">{fmt(es.tot)}</b></div></SumBox>
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-2 mt-2">
          <div><label className="lbl" htmlFor="e-note">{quo ? 'Điều kiện / ghi chú (in trên báo giá)' : 'Ghi chú đơn (in trên phiếu đặt)'}</label><input id="e-note" className="fld" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: giá chưa gồm công lắp; giao trong 3 ngày" /></div>
          <div>{pre.no && <><label className="lbl" htmlFor="e-why">Lý do {ord ? 'khách sửa (bắt buộc)' : 'sửa'} (lưu vào lịch sử phiên bản)</label><input id="e-why" className="fld" value={why} onChange={(e) => { setWhy(e.target.value); setErr(''); }} placeholder="Ví dụ: khách xin giảm giá ống" /></>}
            {!ord && <div className={pre.no ? 'mt-1.5' : ''} data-testid="qe-send"><span className="lbl">Gửi khách sau khi lưu</span><Seg id="qe-s" v={send} on={(k) => setSend(k as Send)} items={quo ? [['zalo', 'Chép Zalo'], ['in', 'In'], ['none', 'Chưa gửi']] : [['in', 'In phiếu đặt'], ['zalo', 'Chép Zalo'], ['none', 'Chưa gửi']]} /></div>}
            {ord && <label className="flex items-center gap-1.5 mt-1.5 min-h-8"><input type="checkbox" id="qe-rp" checked={rp} onChange={(e) => setRp(e.target.checked)} />In lại phiếu đặt (bản sửa)</label>}</div>
        </div>
        {nLow > 0 && <div className="alert bad mt-2"><div><b>{nLow} dòng dưới giá sàn.</b> Lưu sẽ cần {pos.canCost ? 'xác nhận của bạn (Người nhà/Chủ)' : 'PIN Người nhà/Chủ'} (Margin Guard).</div></div>}
        {err && <div className="alert bad mt-2" role="alert" data-testid="qe-err">{err}</div>}
      </div>
    </Modal>
  );
}

/* Q4 / D4: ô giảm tổng (đ / %) + các dòng tổng */
function SumBox({ disc, setDisc, sub, d, children }: { disc: Disc; setDisc: React.Dispatch<React.SetStateAction<Disc>>; sub: number; d: number; children: React.ReactNode }) {
  const put = (v: number | null) => setDisc((x) => ({ ...x, val: x.type === 'pct' ? Math.min(100, v ?? 0) : v ?? 0 }));
  return (
    <div className="rounded-lg border-2 border-line p-2.5 flex flex-col gap-1 text-[12.5px]" data-testid="e-sum">
      <div className="flex justify-between"><span>Tiền hàng</span><b className="num">{fmt(sub)}</b></div>
      <div className="flex items-center justify-between gap-1"><label htmlFor="e-disc">Giảm tổng</label><span className="flex items-center gap-1">
        <NumInput id="e-disc" money={disc.type === 'vnd'} className="fld !h-8 !w-24 text-right num" placeholder="0" value={disc.val || null} live={put} onCommit={put} />
        <Seg id="e-dt" v={disc.type} on={(k) => setDisc((x) => (x.type === k ? x : { type: k as Disc['type'], val: 0 }))} items={[['vnd', 'đ'], ['pct', '%']]} /></span></div>
      {d > 0 && <div className="flex justify-between text-[12px]"><span>{disc.type === 'pct' ? `Giảm ${disc.val}%` : 'Giảm'}</span><span className="num">−{fmt(d)}</span></div>}
      {children}
    </div>
  );
}

/* C4 · C5: Chép Zalo / In = "Đã gửi khách" (ghi Theo dõi, Chưa gửi → Đã gửi, hẹn gọi lại); gửi lại cùng phiên bản chỉ đếm thêm */
function SendModal() {
  const pos = usePos(), s = pos.qsend!, d = pos.docs.find((x) => x.no === s.no)!, c = docCust(d, 'Quý khách');
  const q = d.kind === 'quote', [call, setCall] = useState(q && isOpen(d) ? 2 : 0), [busy, setBusy] = useState(false), printed = useRef(false);
  const end = () => { pos.setQsend(null); s.after?.(); };
  const mark = async (ch: 'zalo' | 'in', ps?: string) => {
    setBusy(true);
    try {
      const r = await pos.docAct(d.no, { a: 'sent', ch, call, ps });
      end();
      const t = `${ch === 'in' ? 'Đã gửi lệnh in' : 'Đã chép'} ${d.no}${ch === 'zalo' ? ' · dán vào Zalo của khách' : ''}${r.doc.callOff ? ' · hẹn gọi lại ' + dm(r.doc.callOff) : ''}`;
      pos.toast(s.undo ? `${t} · giỏ đã dọn` : t, s.undo ? { label: 'Mở lại giỏ', fn: s.undo, ms: 8000 } : undefined); /* C3: nút Mở lại giỏ còn sau khi gửi */
    } catch (e) { pos.toast('Chưa ghi được: ' + msg(e)); setBusy(false); }
  };
  const ext = expired(d) && <div className="alert warn mb-2" data-testid="send-exp"><div><b>{d.no} đã hết hạn {dm(d.expOff)}</b>: gửi lúc này là gửi giá cũ.{' '}
    <button className="btn sm" id="send-ext" onClick={() => void pos.docAct(d.no, { a: 'extend' })}>Gia hạn +{quoteRules.validDays} ngày rồi gửi</button></div></div>;
  const callSeg = q && isOpen(d) && <div className="mt-2" data-testid="call"><span className="lbl">Hẹn gọi lại khách (tới hẹn: vào "Cần theo dõi" + Việc cần làm)</span>
    <Seg id="call" v={String(call)} on={(k) => setCall(+k)} items={CALLS.map((x: number) => [String(x), x ? `${x} ngày${x === 2 ? ' (mặc định)' : ''}` : 'Không hẹn'] as [string, string])} /></div>;
  if (s.ch === 'in') return <PrintModal d={printOf(d)} onClose={() => { if (printed.current) return; end(); if (s.undo) pos.toast(s.title + ' · giỏ đã dọn', { label: 'Mở lại giỏ', fn: s.undo, ms: 8000 }); }}
    onPrint={pos.toast} onSent={(size) => { printed.current = true; void mark('in', size); }} extra={<>{ext}{callSeg}</>} />;
  const t = zaloText(d, c, { name: shopName() });
  const copy = async () => {
    try { await navigator.clipboard.writeText(t); } catch { const a = document.getElementById('zl') as HTMLTextAreaElement; a.select(); document.execCommand('copy'); }
    await mark('zalo');
  };
  return (
    <Modal size="md" title={`Chép gửi Zalo · ${d.no}`} onClose={end}
      footer={<><button className="btn" onClick={end}>Đóng</button><button className="btn pri xl" id="zl-copy" data-testid="zl-copy" autoFocus disabled={busy} onClick={() => void copy()}>CHÉP<K>Ctrl+Enter</K></button></>}>
      <div onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void copy(); } }}>
        {s.title && <p className="mt-0 text-[12.5px]"><b>{s.title}</b> · {CH.zalo}</p>}
        {ext}
        <textarea id="zl" className="fld w-full min-h-[220px] font-[inherit] text-[13px] leading-normal" readOnly data-testid="zalo" value={t} />
        <p className="text-[11.5px] text-muted my-1">Không có vốn, lãi, tên phụ nội bộ. Dán vào Zalo của khách. Muốn gửi bản đẹp: In A5 → lưu PDF.</p>
        {callSeg}
      </div>
    </Modal>
  );
}


/* HH-6: ô tên hàng tự do gợi ý hàng tạm cũ (giá bán lần trước); chọn → dùng lại mã TMP, không đẻ mã mới. ↑↓ chọn · Enter lấy · Esc đóng */
function FreeName({ i, l, up }: { i: number; l: FL0; up: (x: Partial<FL0>) => void }) {
  const [open, setOpen] = useState(false), [ai, setAi] = useState(0);
  const hits = l.name.trim().length >= 2 && !l.tmp ? products.filter((p) => p.st === 'tam' && match(l.name, p.name)).slice(0, 6) : [];
  const show = open && hits.length > 0, lid = 'fr-s-' + i;
  const pick = (k: number) => { const p = hits[k]; if (!p) return; up({ name: p.name, unit: p.saleUnit, price: p.base, tmp: p.id }); setOpen(false); };
  return <div className="relative">
    <input id={'fr-n-' + i} className="fld !h-8" role="combobox" aria-expanded={show} aria-controls={lid} aria-activedescendant={show ? `${lid}-${ai}` : undefined} autoComplete="off"
      aria-label={`Tên hàng tự do ${i + 1}`} placeholder="Tên hàng *" value={l.name}
      onChange={(e) => { up({ name: e.target.value, tmp: undefined }); setOpen(true); setAi(0); }} onBlur={() => setTimeout(() => setOpen(false), 120)}
      onKeyDown={(e) => {
        if (!show) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAi((ai + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length); }
        else if (e.key === 'Enter') { e.preventDefault(); pick(ai); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
      }} />
    {l.tmp && <span className="block text-[11px] text-muted" data-testid="fr-tmp">dùng lại {byId(l.tmp)?.code ?? l.tmp} · không tạo mã mới</span>}
    {show && <div id={lid} role="listbox" aria-label="Hàng tạm đã bán" className="absolute left-0 top-full z-30 mt-0.5 w-[min(420px,80vw)] rounded-lg border border-line bg-surface shadow-[var(--sh-lg)] p-1">
      {hits.map((p, k) => <div key={p.id} id={`${lid}-${k}`} role="option" aria-selected={k === ai} data-tmp={p.id} onMouseDown={(e) => { e.preventDefault(); pick(k); }}
        className={`flex justify-between gap-2 min-h-9 items-center px-2 rounded-md cursor-pointer text-[12.5px] ${k === ai ? 'bg-soft text-soft-ink font-semibold' : ''}`}>
        <span className="min-w-0 truncate"><b>{p.code}</b> · {p.name}</span><span className="whitespace-nowrap text-muted">lần trước {fmt(p.base)}đ{p.sold ? ` · bán ${p.sold} lần` : ''}</span></div>)}
    </div>}
  </div>;
}
