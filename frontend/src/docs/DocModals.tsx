/* Các hộp của phiếu báo giá / đơn đặt (DUYỆT WIREFRAME Báo giá · Đặt hàng: bao-gia.html, _shared/qdoc.js). Dùng ở trang Báo giá và hộp phiếu trên POS (D2).
   Bước 7c: mọi thao tác qua pos.docAct (bản thật: máy chủ kiểm cọc, lần giao, SL chốt — V1). */
import { layNext } from '../pos/lsTem';
import { normT } from '../lib/when';
import { useState } from 'react';
import { quoteRules } from '../data/docs';
import { customers, walk, zones } from '../data/mock';
import { ApiErr } from '../lib/api';
import { depLeft, docTot, evalOf, lineName, RECV, recvKeep, recvMissing, recvOf, remain, reservedOf, resultStatus, total, type Doc, type Recv, type RecvMode } from '../lib/docs';
import { fmt, stockOf, unitOf } from '../lib/pricing';
import { byId } from '../data/mock';
import { Modal, Need } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import type { Addr } from '../lib/types';
import { depDoc, prePickDoc, printDoc } from '../pos/prdocs';
import { PickModal } from '../pos/PrePrint';
import { docPk, saveDocPk } from '../lib/soan';
import type { Bill } from '../lib/types';
import { docPickBill, usePos } from '../pos/usePos';

const msg = (e: unknown) => (e instanceof ApiErr ? e.message : String(e));
/* nút chính bận + lỗi hiện trong hộp (giống các hộp lưu máy chủ khác) */
function useRun(onClose: () => void) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const run = async (f: () => Promise<unknown>, close = true) => {
    if (busy) return; setBusy(true); setErr('');
    try { await f(); if (close) onClose(); } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  return { busy, err, run, Err: () => (err ? <div className="alert bad mt-2" role="alert" data-testid="dlg-err">{err}</div> : null) };
}

export function EvalBox({ cid }: { cid: string }) {
  const pos = usePos();
  if (!pos.canCost) return <div className="costbox">Đánh giá khách chỉ Người nhà/Chủ xem (QEV-06).</div>;
  const e = evalOf(pos.docs, cid);
  return (
    <div className="costbox"><b>Lịch sử báo giá của khách (QEV-04):</b> {e.n} báo giá · đã có kết quả {e.decided} · <b>tỷ lệ chốt {e.rate}%</b> (giá trị {e.rateVal}%, số lượng {e.rateQty}%)
      {e.days != null && ` · chốt sau TB ${e.days} ngày`}{e.why.length > 0 && ` · lý do không chốt: ${e.why.join(', ')}`} · nhãn <span className={`tag ${e.label === 'Tốt' ? 'ok' : e.label === 'Thấp' ? 'bad' : ''}`}>{e.label}</span></div>
  );
}

/* QUO-05/08/13: ghi nhận SL khách chốt từng dòng; có chốt thì cùng hộp sang bước tiếp theo */
export function ResultModal({ no, onClose, onOrder }: { no: string; onClose: () => void; onOrder: () => void }) {
  const pos = usePos(), d = pos.docs.find((x) => x.no === no)!, { busy, run, Err } = useRun(() => {});
  const [next, setNext] = useState(false);
  const ls: { name: string; qty: number; unit: string; price: number; cq?: number | null }[] = [...d.lines.map((l) => ({ ...l, name: lineName(l) })), ...(d.free ?? [])];
  const [cq, setCq] = useState(() => ls.map((l) => l.cq ?? l.qty));
  const [why, setWhy] = useState(''), [note, setNote] = useState(''), [wish, setWish] = useState('');
  const st = resultStatus(ls, cq), sum = ls.reduce((s, l, i) => s + Math.round(l.price * cq[i]), 0);
  const save = () => run(async () => {
    await pos.docAct(no, { a: 'result', cq, why, wish: [wish, note].filter(Boolean).join(' · ') });
    pos.toast(`${no}: ${st}${why === 'Không có hàng' ? ' · đã tạo nhu cầu thiếu hàng' : ''}`);
    if (st === 'Không chốt') onClose(); else setNext(true);
  });
  if (next) return (
    <Modal title={'Khách đã chốt · ' + no + ' · bước tiếp theo'} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="rounded-lg bg-surface-2 border border-line p-2.5" data-testid="res-next"><b>{d.status}</b> · giá trị chốt <b className="num">{fmt(sum)}đ</b></div>
      <div className="grid gap-2 mt-3">
        <button className="btn pri xl justify-start" onClick={() => { onClose(); pos.loadDoc(d); }}>Lập bill ngay <span className="font-normal text-[12px]">· nạp đúng SL chốt theo giá báo, kèm giảm tổng + phí giao{(d.expOff ?? 0) < 0 ? ' · báo giá đã hết hạn: tính lại giá hiện tại (POS-07)' : ''}</span></button>
        <button className="btn xl justify-start" onClick={() => { onClose(); onOrder(); }}>Tạo đơn đặt từ phần chốt <span className="font-normal text-[12px] text-muted">· giao sau / nhiều lần / đặt cọc</span></button>
        <button className="btn xl justify-start" onClick={onClose}>Để sau <span className="font-normal text-[12px] text-muted">· nhãn "chờ lập bill/đơn" trong Cần theo dõi</span></button>
        {(d.free ?? []).some((_, i) => cq[d.lines.length + i] > 0) && <p className="costbox m-0">Hàng tự do đã chốt: lập bill → máy tạo mã hàng tạm (mua ngoài), đi cùng bill; tạo đơn đặt → vào Chạy hàng để đi mua.</p>}
      </div>
    </Modal>
  );
  return (
    <Modal ce title={'Ghi nhận kết quả · ' + no} onClose={onClose}
      footer={<>{st === 'Không chốt' && !why && <Need t="Chọn lý do không chốt" />}<button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" disabled={(st === 'Không chốt' && !why) || busy} aria-busy={busy} onClick={save}>{busy ? 'ĐANG LƯU…' : 'LƯU KẾT QUẢ'}</button></>}>
      <div className="flex gap-1.5 mb-2"><button className="btn sm" onClick={() => setCq(ls.map((l) => l.qty))}>Chốt hết</button><button className="btn sm" onClick={() => setCq(ls.map(() => 0))}>Không chốt dòng nào</button></div>
      <table className="w-full text-[12.5px] border-collapse">
        <thead><tr className="text-left text-[11.5px] text-muted border-b border-line"><th className="py-1.5 font-medium">Hàng</th><th className="font-medium text-right">SL báo</th><th className="font-medium text-right">SL chốt</th><th className="font-medium text-right">Giá trị chốt</th></tr></thead>
        <tbody>{ls.map((l, i) => (
          <tr key={i} className="border-b border-line"><td className="py-1.5">{l.name}</td><td className="text-right num">{l.qty} {l.unit}</td>
            <td className="text-right py-1"><NumInput value={cq[i]} aria-label={'SL chốt ' + l.name} className="fld !h-7 !w-20 text-right num" onCommit={(v) => setCq(cq.map((x, j) => (j === i ? Math.max(0, Math.min(l.qty, v ?? 0)) : x)))} /></td>
            <td className="text-right num">{fmt(Math.round(l.price * cq[i]))}</td></tr>
        ))}</tbody>
      </table>
      <div className="rounded-lg bg-surface-2 border border-line p-2.5 mt-2" data-testid="res-status">Kết quả: <b>{st}</b> · giá trị chốt <b className="num">{fmt(sum)}</b> / {fmt(total(d))}đ</div>
      {st !== 'Chốt toàn phần' && (
        <div className="mt-2">
          <span className="lbl">Lý do {st === 'Không chốt' ? 'không chốt (bắt buộc)' : 'chốt thiếu (tuỳ chọn)'}</span>
          <div className="flex gap-1 flex-wrap" role="radiogroup" aria-label="Lý do">{quoteRules.reasons.map((r) => <button key={r} role="radio" aria-checked={why === r} className={`btn sm ${why === r ? 'pri' : ''}`} onClick={() => setWhy(r)}>{r}</button>)}</div>
          <input className="fld mt-1.5" placeholder="Ghi chú" aria-label="Ghi chú kết quả" value={note} onChange={(e) => setNote(e.target.value)} />
          <input className="fld mt-1.5" placeholder="Giá khách mong muốn / giá đối thủ (tuỳ chọn)" aria-label="Giá khách mong muốn" value={wish} onChange={(e) => setWish(e.target.value)} />
          {why === 'Không có hàng' && <p className="text-[11.5px] text-muted mb-0">→ Tự tạo nhu cầu thiếu hàng cho các dòng không chốt (QUO-10).</p>}
        </div>
      )}
      <Err />
    </Modal>
  );
}

/* Q5 · B3 · D2: Giao hàng — điền sẵn phần còn lại đang có hàng; thu thêm cọc; nút chính theo cách nhận: tại quầy / lấy hộ → LẬP BILL NGAY, giao / gửi xe → HẸN GIAO */
/* DD-1: phần còn lại đang có hàng của đơn (như số điền sẵn hộp Giao hàng) — In phiếu soạn ở chi tiết đơn */
export const nextRows = (docs: Doc[], d: Doc) => d.lines.map((l, i) => { const p = byId(l.pid), f = unitOf(p, l.unit, l.vid).f;
  return { i, qty: Math.max(0, Math.min(remain(l), Math.floor((stockOf(p, l.vid) - reservedOf(docs, l.pid, l.vid) + (d.hold ? remain(l) * f : 0)) / f))) }; });
export function DocPick({ d, onClose }: { d: Doc; onClose: () => void }) {
  const pos = usePos(), [b] = useState(() => docPickBill(d, nextRows(pos.docs, d)));
  if (!b.lines.length) { setTimeout(() => { pos.toast(`${d.no}: không còn dòng nào đang có hàng để soạn`); onClose(); }); return null; }
  return <PickModal bill={b} onClose={onClose} onDone={(m, h) => { const o = docPk(d.no); saveDocPk(d.no, { ...o.m, ...m }, [...o.hist, ...h]); }} />;
}

export function BatchModal({ no, onClose, onBill }: { no: string; onClose: () => void; onBill?: () => void }) {
  const pos = usePos(), d = pos.docs.find((x) => x.no === no)!, { busy, run, Err } = useRun(onClose);
  const avail = (l: Doc['lines'][number]) => {
    const p = byId(l.pid), f = unitOf(p, l.unit, l.vid).f;
    return Math.floor((stockOf(p, l.vid) - reservedOf(pos.docs, l.pid, l.vid) + (d.hold ? remain(l) * f : 0)) / f);
  };
  const [q, setQ] = useState(() => d.lines.map((l) => Math.max(0, Math.min(remain(l), avail(l)))));
  const def = recvOf(d), [r, setR] = useState<Recv>(() => structuredClone(def));
  const [dep, setDep] = useState(0), [depM, setDepM] = useState('Tiền mặt'), [drop, setDrop] = useState(false), [pb, setPb] = useState<Bill | null>(null);
  /* DD-1 W5: soạn thiếu — dòng máy báo đủ mà giao lần này ít hơn = lệch tồn; phần thiếu: để giao sau / bỏ, chốt đơn sau bill này */
  const lech = d.lines.map((l, i) => ({ l, i, a: avail(l) })).filter((x) => q[x.i] < Math.min(remain(x.l), x.a));
  const short = d.lines.reduce((s, l, i) => s + Math.max(0, remain(l) - q[i]), 0);
  const rows = () => d.lines.map((_, i) => ({ i, qty: q[i] }));
  const amt = d.lines.reduce((s, l, i) => s + Math.round(l.price * q[i]), 0), left = depLeft(d), now = r.mode === 'pickup' || r.mode === 'proxy', any = q.some((x) => x > 0);
  const save = (bill: boolean) => {
    if (recvMissing(r).length) return void run(async () => { throw new Error('Cách nhận lần này: điền các ô có dấu *'); }, false);
    void run(async () => {
      const x = await pos.docAct(no, { a: 'batch', q, r: recvKeep(r), dep, depM, now: bill, ...(drop && short > 0 ? { drop: true } : {}) });
      if (lech.length) setTimeout(() => pos.toast(`Lệch tồn ${lech.length} món (máy báo có, soạn không đủ)`, { label: 'Ghi Cần mua + nhắc kiểm kho', ms: 15000, fn: () => {
        void pos.purNeedAdd({ items: lech.map(({ l, i, a }) => { const f = unitOf(byId(l.pid), l.unit, l.vid).f, m = Math.min(remain(l), a);
          return { pid: l.pid, vid: l.vid, qty: (m - q[i]) * f, why: 'khac', add: true, note: `thiếu khi soạn ${no} · máy báo có ${a} ${l.unit}, soạn ${q[i]} · kiểm lại tồn` }; }) })
          .then(() => pos.toast(`Đã ghi ${lech.length} món vào Cần mua (thiếu khi soạn ${no}) · nhớ kiểm lại tồn`), (e) => pos.toast('Chưa ghi được Cần mua: ' + (e instanceof Error ? e.message : String(e))));
      } }), bill ? 1500 : 0); /* lập bill ngay: sau thông báo "Đã nạp …" */
      if (bill) { pos.loadDoc(x.doc, x.n); onBill?.(); }
      else pos.toast(`Đã hẹn giao lần ${x.n} · ${no}${dep ? ` · thu thêm cọc ${fmt(dep)}đ` : ''} · lập bill khi giao`);
    });
  };
  return (
    <Modal ce size="lg" title={'Giao / lấy lần này · ' + no} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button>
        <button className={`btn ${now ? 'pri xl' : ''}`} id="b-now" disabled={!any || busy} title="Khách lấy / thanh toán luôn: mở POS, nạp đúng các dòng này" onClick={() => save(true)}>KHÁCH LẤY BÂY GIỜ · LẬP BILL{now ? " · Ctrl+Enter" : ""}</button>
        <button className="btn" id="b-lay" disabled={!any || busy} title="LS-1: lập bill lần này, Thanh toán bật sẵn Khách lấy sau, in tem dán gói" onClick={() => { layNext.no = no; save(true); }}>Soạn sẵn · in tem chờ lấy</button>
        <button className={`btn ${now ? '' : 'pri xl'}`} id="b-later" disabled={!any || busy} title="Tạo lần chờ giao; lập bill khi giao" onClick={() => save(false)}>HẸN NGÀY GIAO{now ? "" : " · Ctrl+Enter"}</button></>}>
      <div data-testid="ship" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); if (any) save(now); } }}>
        <p className="mt-0 text-[12px] text-muted">Điền sẵn <b>toàn bộ phần còn lại đang có hàng</b>. Giao hết: để nguyên · giao một phần: sửa số (hàng chưa về để 0, giao lần sau).</p>
        <div className="flex gap-1.5 mb-2"><button className="btn sm" onClick={() => setQ(d.lines.map(remain))}>Tất cả phần còn lại</button><button className="btn sm" onClick={() => setQ(q.map(() => 0))}>Xoá số</button></div>
        <table className="w-full text-[12.5px] border-collapse">
          <thead><tr className="text-left text-[11.5px] text-muted border-b border-line"><th className="py-1.5 font-medium">Hàng</th><th className="font-medium text-right">Còn lại</th><th className="font-medium text-right">Khả dụng</th><th className="font-medium text-right">Giao lần này</th><th className="font-medium text-right">Tiền</th></tr></thead>
          <tbody>{d.lines.map((l, i) => (
            <tr key={i} className="border-b border-line align-top"><td className="py-1.5">{lineName(l)}</td><td className="text-right num">{remain(l)} {l.unit}</td><td className="text-right num">{avail(l)} {l.unit}</td>
              <td className="text-right py-1"><NumInput id={'bq-' + i} value={q[i]} disabled={!remain(l)} aria-label={'Giao lần này ' + lineName(l)} className="fld !h-7 !w-20 text-right num" onCommit={(v) => setQ(q.map((x, j) => (j === i ? Math.max(0, Math.min(remain(l), v ?? 0)) : x)))} />
                {q[i] > avail(l) && <div><span className="tag warn">vượt khả dụng</span></div>}
                {lech.some((x) => x.i === i) && <div><span className="tag bad" data-lech={i} title="Máy báo đủ hàng mà soạn không đủ: kiểm lại tồn">lệch tồn</span></div>}</td>
              <td className="text-right num">{fmt(Math.round(l.price * q[i]))}</td></tr>
          ))}</tbody>
        </table>
        <div className="flex flex-wrap items-start gap-2 mt-2">
          {short > 0 && <div className="flex flex-col gap-1 text-[12.5px] flex-1 min-w-[220px]" role="radiogroup" aria-label="Phần thiếu" data-testid="ship-short"><b>Phần còn thiếu ({short})</b>
            <label className="flex gap-2 items-start"><input type="radio" name="b-drop" checked={!drop} onChange={() => setDrop(false)} />Để giao sau (đơn còn mở, vẫn giữ hàng)</label>
            <label className="flex gap-2 items-start"><input type="radio" name="b-drop" id="b-drop" checked={drop} onChange={() => setDrop(true)} />Bỏ phần thiếu — chốt đơn sau bill này (bỏ giữ hàng; cọc dư xử lý ở đơn)</label></div>}
          <div className="flex flex-wrap gap-1.5 ml-auto">
            <button type="button" className="btn sm" id="b-pick" disabled={!any} onClick={() => setPb(docPickBill(d, rows()))}>In phiếu soạn</button>
            <button type="button" className="btn sm" id="b-sum" disabled={!any} title="Một tờ gom các phần, ghi người soạn từng dòng (nội bộ)" onClick={() => void printDoc(prePickDoc(docPickBill(d, rows()), false, {}, { sum: true }), pos.toast, { ref: no })}>In tổng hợp soạn</button></div>
        </div>
        {pb && <PickModal bill={pb} onClose={() => setPb(null)} onDone={(m, h) => { const o = docPk(no); saveDocPk(no, { ...o.m, ...m }, [...o.hist, ...h]); }} />}
        <div className="rounded-lg border border-line p-2.5 mt-2" data-testid="ship-dep">Lần giao này: <b className="num" data-testid="ship-amt">{fmt(amt)}đ</b> · cọc còn {fmt(left)}đ trừ vào bill (tối đa bằng số tiền lần giao).
          <div className="flex flex-wrap items-end gap-1.5 mt-1.5"><div><label className="lbl" htmlFor="b-dep">Thu thêm cọc lần này (đ)</label><NumInput id="b-dep" money className="fld !w-36 text-right num" placeholder="0" value={dep || null} live={(v) => setDep(v ?? 0)} onCommit={(v) => setDep(v ?? 0)} /></div>
            <span className="inline-flex gap-1" role="radiogroup">{['Tiền mặt', 'Chuyển khoản'].map((m) => <button key={m} role="radio" aria-checked={depM === m} className={`btn sm ${depM === m ? 'pri' : ''}`} onClick={() => setDepM(m)}>{m}</button>)}</span></div>
          {dep > 0 && <div className="text-[11.5px] text-muted mt-1" data-testid="ship-dep-note">Cọc sau khi thu: <b>{fmt(left + dep)}đ</b> · {now ? 'lập bill ngay: phần cọc mới để dành cho các lần sau, bill lần này chỉ trừ cọc cũ.' : 'hẹn giao: trừ vào bill khi giao (lần này trước, dư thì lần sau).'}</div>}
        </div>
        <div className="rounded-lg border border-line p-2.5 mt-2"><b>Cách nhận lần này</b> <span className="text-[11.5px] text-muted">(mặc định theo đơn: {RECV[def.mode]}; khách yêu cầu khác thì chọn ở đây)</span>
          <div className="mt-2"><RecvFields r={r} up={(x) => setR({ ...r, ...x })} addrs={pos.addrs[d.cid] ?? customers.find((c) => c.id === d.cid)?.addrs ?? []} /></div></div>
        <Err />
      </div>
    </Modal>
  );
}

/* ORD-13 · Q3: các ô của hình thức nhận hàng (hộp lập phiếu, Đổi cách nhận, Giao hàng); B1 phí gợi ý theo khu vực (V6: bảng phí lưu máy chủ, Chủ sửa) */
export function RecvFields({ r, up, addrs, whenReq, noWhen }: { r: Recv; up: (x: Partial<Recv>) => void; addrs: Addr[]; whenReq?: boolean /* DD-1: hẹn đợt 1 → bắt buộc */; noWhen?: boolean /* BDH-1 C2: đơn mới hỏi ngày ở câu "phần còn lại" */ }) {
  const pos = usePos(), [ed, setEd] = useState(false);
  const fld = (k: 'name' | 'phone' | 'addr' | 'note', label: string, ph = '') => (
    <div><label className="lbl" htmlFor={'rv-' + k}>{label}</label><input id={'rv-' + k} className="fld" placeholder={ph} aria-required={label.includes('*') || undefined} value={r[k] ?? ''} onChange={(e) => up({ [k]: e.target.value })} /></div>
  );
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="radiogroup" aria-label="Hình thức nhận hàng">
        {(Object.keys(RECV) as RecvMode[]).map((k) => <button key={k} role="radio" aria-checked={r.mode === k} className={`btn ${r.mode === k ? 'pri' : ''}`} onClick={() => up({ mode: k })}>{RECV[k]}</button>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 mt-3">
        <div className="flex flex-col gap-2">
          {r.mode === 'ship' && <>
            {addrs.length > 0 && <div><label className="lbl" htmlFor="rv-sel">Địa chỉ đã nhớ (DLV-09)</label>
              <select id="rv-sel" className="fld" value="" onChange={(e) => { const a = addrs[+e.target.value]; if (a) up({ name: a.recv, phone: a.phone, addr: a.addr, fee: a.fee }); }}>
                <option value="">Chọn…</option>{addrs.map((a, i) => <option key={a.addr} value={i}>{a.addr} · phí {fmt(a.fee)}đ</option>)}</select></div>}
            {fld('name', 'Người nhận')}{fld('phone', 'SĐT *')}{fld('addr', 'Địa chỉ *')}
          </>}
          {r.mode === 'proxy' && <>{fld('name', 'Tên người lấy hộ *', 'VD: Tư (thợ của anh Tùng)')}{fld('phone', 'SĐT người lấy hộ *')}{fld('note', 'Ghi chú', 'VD: xe ba gác, lấy buổi chiều')}</>}
          {r.mode === 'bus' && <>{fld('name', 'Nhà xe / chành *', 'VD: Chành Phương Trang')}{fld('phone', 'SĐT nhà xe')}{fld('addr', 'Nơi nhận (tỉnh / bến)')}</>}
          {r.mode === 'pickup' && <div className="costbox">Khách tự đến cửa hàng nhận. Khi lập bill lần: không phí giao, không phiếu giao.</div>}
        </div>
        <div className="flex flex-col gap-2">
          {!noWhen && <div><label className="lbl" htmlFor="rv-when">{r.mode === 'pickup' || r.mode === 'proxy' ? 'Hẹn ngày tới lấy' : 'Hẹn ngày giao / gửi'}{whenReq && ' *'}</label><input id="rv-when" type="date" className="fld" value={r.when ?? ''} onChange={(e) => up({ when: e.target.value })} /></div>}
          {r.mode === 'ship' && <div><label className="lbl" htmlFor="rv-wt">Giờ hẹn giao <span className="font-normal text-muted">(không bắt buộc)</span></label><input id="rv-wt" className="fld" placeholder="VD 1430 · 930 · Sáng · Chiều · Tối" value={r.wt ?? ''} onChange={(e) => up({ wt: e.target.value })} onBlur={(e) => { const n = normT(e.target.value); if (n !== null) up({ wt: n }); }} aria-invalid={normT(r.wt ?? '') === null} /></div>}
          {r.mode === 'ship' && <div data-testid="zones"><span className="lbl">Khu vực · phí gợi ý</span>
            <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Khu vực">{zones.map((z, i) => <button key={z.n} id={'zn-' + i} role="radio" aria-checked={r.zone === z.n} className={`btn sm ${r.zone === z.n ? 'pri' : ''}`} onClick={() => up({ zone: z.n, fee: z.fee })}>{z.n} · {fmt(z.fee)}</button>)}</div>
            {pos.role === 'chu' ? <button className="btn ghost sm" id="zn-edit" onClick={() => setEd(true)}>Sửa bảng phí…</button> : <span className="text-[11.5px] text-muted">Bảng phí do Chủ đặt. Phí sửa tay được.</span>}</div>}
          {(r.mode === 'ship' || r.mode === 'bus') && <>
            <div><label className="lbl" htmlFor="rv-fee">{r.mode === 'ship' ? 'Phí giao (đ)' : 'Phí gửi xe (đ)'}</label><NumInput id="rv-fee" money className="fld text-right num" value={r.fee ?? null} live={(v) => up({ fee: v ?? 0 })} onCommit={(v) => up({ fee: v ?? 0 })} /></div>
            <div role="radiogroup" aria-label="Bên chịu phí"><span className="lbl">Bên chịu phí</span><div className="flex gap-1.5">
              {(['Khách', 'Cửa hàng'] as const).map((k) => <button key={k} role="radio" aria-checked={(r.feeBy ?? 'Khách') === k} className={`btn flex-1 ${(r.feeBy ?? 'Khách') === k ? 'pri' : ''}`} onClick={() => up({ feeBy: k })}>{k} chịu</button>)}</div>
              <span className="text-[11.5px] text-muted">Phí cộng vào bill lần khi lập bill (DLV-04).</span></div>
          </>}
          {r.mode === 'proxy' && <div className="alert warn"><div><b>Khi giao:</b> đối chiếu tên + SĐT người lấy hộ; bill in tên người nhận, <b>ẩn công nợ/điểm</b> của khách (PRT-03).</div></div>}
        </div>
      </div>
      {ed && <ZonesModal onClose={() => setEd(false)} />}
    </>
  );
}

/* B1 · V6: Chủ sửa bảng phí khu vực (lưu cấu hình cửa hàng ở máy chủ, mọi máy dùng chung) */
function ZonesModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), [zs, setZs] = useState(() => zones.map((z) => ({ ...z })));
  return (
    <Modal ce size="sm" title="Bảng phí giao theo khu vực" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="zn-save" onClick={() => { zones.splice(0, zones.length, ...zs.filter((z) => z.n.trim())); onClose(); pos.toast('Đã lưu bảng phí khu vực'); }}>LƯU</button></>}>
      <div data-testid="zones-ed"><p className="mt-0 text-[12px] text-muted">Phí gợi ý khi chọn khu vực ở báo giá / đơn / bill; nhân viên sửa tay được từng phiếu.</p>
        {zs.map((z, i) => <div key={i} className="flex gap-1.5 mb-1"><input className="fld" aria-label={'Tên khu vực ' + (i + 1)} value={z.n} onChange={(e) => setZs(zs.map((y, j) => (j === i ? { ...y, n: e.target.value } : y)))} />
          <NumInput id={'zf-' + i} money className="fld !w-32 text-right num" aria-label={'Phí ' + z.n} value={z.fee} onCommit={(v) => setZs(zs.map((y, j) => (j === i ? { ...y, fee: v ?? 0 } : y)))} /></div>)}
        <button className="btn ghost sm" onClick={() => setZs([...zs, { n: '', fee: 0 }])}>＋ Khu vực</button></div>
    </Modal>
  );
}

/* ORD-13: hình thức nhận hàng cho cả đơn hoặc riêng một đợt chưa giao */
export function RecvModal({ no, n, onClose }: { no: string; n?: number; onClose: () => void }) {
  const pos = usePos(), d = pos.docs.find((x) => x.no === no)!, b = d.batches?.find((x) => x.n === n), { busy, run, Err } = useRun(onClose);
  const from = recvOf(d, b);
  const [r, setR] = useState<Recv>(() => ({ ...from }));
  const save = () => (recvMissing(r).length ? run(async () => { throw new Error('Điền các ô có dấu *'); }, false)
    : run(async () => { await pos.docAct(no, { a: 'recv', r: recvKeep(r), n }); pos.toast('Đã đổi: ' + RECV[r.mode]); }));
  return (
    <Modal ce title={`Hình thức nhận hàng · ${no}${n ? ' · lần ' + n : ' (mặc định cho các lần)'}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" disabled={busy} onClick={() => void save()}>LƯU</button></>}>
      <RecvFields r={r} up={(x) => setR({ ...r, ...x })} addrs={pos.addrs[d.cid] ?? []} />
      <Err />
    </Modal>
  );
}

/* ORD-03: thu thêm cọc → phiếu thu cọc (bản thật: máy chủ cấp số TC…) */
export function DepModal({ no, onClose }: { no: string; onClose: () => void }) {
  const pos = usePos(), { busy, run, Err } = useRun(onClose);
  const [v, setV] = useState<number | null>(null), [m, setM] = useState('Tiền mặt');
  const ok = (np = false) => run(async () => { /* GN2-6: np = LƯU · không in */
    const r = await pos.docAct(no, { a: 'dep', v, m }) as { tc?: string; doc: Doc };
    pos.toast(`Đã thu cọc ${fmt(v!)}đ${r.tc ? ' · phiếu ' + r.tc : ''}${np ? ' · không in' : ''}`);
    /* bước 8: biên nhận cọc K80 */
    if (r.tc && !np) void printDoc(depDoc({ tc: r.tc, doc: no, who: (customers.find((c) => c.id === r.doc.cid) ?? walk).name, amt: v!, m, total: docTot(r.doc), left: depLeft(r.doc) }), pos.toast);
    return r;
  });
  return (
    <Modal ce fit sheet size="xs" title={'Thu thêm cọc · ' + no} onClose={onClose}
      footer={<>{!v && <Need t="Nhập số tiền cọc" />}<button className="btn" onClick={onClose}>Huỷ</button><button className="btn" id="dp-save" disabled={!v || busy} title="Lưu phiếu thu cọc, không in" onClick={() => void ok(true)}>LƯU · không in</button><button className="btn pri xl" id="dp-ok" disabled={!v || busy} onClick={() => void ok()}>THU CỌC &amp; IN</button></>}>
      <div onKeyDown={(e) => { if (e.key === 'Enter' && v) { e.preventDefault(); void ok(e.ctrlKey); } }}><label className="lbl" htmlFor="dp">Số tiền</label><NumInput id="dp" money autoFocus className="fld text-right num" value={v} live={setV} onCommit={setV} />
      <label className="lbl mt-2" htmlFor="dpm">Hình thức</label><select id="dpm" className="fld" value={m} onChange={(e) => setM(e.target.value)}><option>Tiền mặt</option><option>Chuyển khoản</option></select></div>
      <p className="text-[11.5px] text-muted mb-0">Enter: thu cọc + in biên nhận K80 · Ctrl+Enter: lưu không in. Cọc trừ dần vào các bill giao (ORD-03).</p>
      <Err />
    </Modal>
  );
}

/* ORD-03/10 · V3: huỷ đơn (chưa giao) hoặc chốt thiếu (đã giao một phần); còn cọc thì hoàn cọc, giữ làm tiền trả trước của khách hoặc khách mất cọc — nhân viên ngoài cần PIN */
const DEPT = { hoan: 'hoàn cọc', tt: 'giữ làm tiền trả trước', mat: 'khách mất cọc, tiệm giữ' };
export function CloseOrderModal({ no, onClose }: { no: string; onClose: () => void }) {
  const pos = usePos(), d = pos.docs.find((x) => x.no === no)!, short = d.lines.some((l) => (l.dq ?? 0) > 0), { busy, run, Err } = useRun(onClose);
  const left = depLeft(d), [w, setW] = useState(''), [m, setM] = useState('Tiền mặt'), ok = d.status === 'Hoàn tất' || d.status === 'Đã chốt thiếu'; /* A7: giao đủ, chỉ xử lý cọc dư */
  const vb = ok ? '' : short ? 'Chốt + ' : 'Huỷ + ';
  const done = (dep: '' | keyof typeof DEPT) => {
    const go = (appr?: string) => void run(async () => {
      const r = await pos.docAct(no, { a: 'close', why: w.trim(), dep, m, appr });
      pos.toast(`${no} ${ok ? 'cọc dư' : short ? 'đã chốt thiếu' : 'đã huỷ'}${dep === 'hoan' ? ` · hoàn cọc ${fmt(left)}đ (${m})` : dep === 'tt' ? ` · ${fmt(left)}đ thành tiền trả trước của khách` : dep === 'mat' ? ` · khách mất cọc ${fmt(left)}đ` : ''}`);
      return r;
    });
    if (dep) pos.guard(`${ok ? 'Cọc dư' : short ? 'Chốt thiếu' : 'Huỷ'} ${no} còn cọc ${fmt(left)}đ: ${DEPT[dep]}.`, go, undefined, 'coc'); else go();
  };
  return (
    <Modal fit size="sm" title={(ok ? 'Cọc dư · ' : short ? 'Chốt thiếu · ' : 'Huỷ đơn ') + no} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Quay lại</button>
        {left ? <><button className="btn" id="cl-mat" disabled={busy} onClick={() => done('mat')}>{vb}khách {ok ? 'bỏ' : 'mất'} cọc</button><button className="btn" id="cl-tt" disabled={busy} onClick={() => done('tt')}>{vb}giữ làm trả trước</button><button className="btn pri" id="cl-hoan" disabled={busy} onClick={() => done('hoan')}>{vb}hoàn cọc</button></>
          : <button className="btn pri xl" id="cl-ok" disabled={busy} onClick={() => done('')}>{short ? 'CHỐT THIẾU' : 'HUỶ ĐƠN'}</button>}</>}>
      {ok && <div className="alert warn mb-2"><div>Đơn đã <b>giao đủ</b> nhưng tiền cọc còn dư. Chọn cách trả lại cho khách.</div></div>}
      {short && !ok && <div className="alert warn mb-2"><div>Khách không lấy nốt phần còn lại. Đơn kết thúc, <b>nhả hàng đang giữ</b>.</div></div>}
      <label className="lbl" htmlFor="cc-w">{ok ? 'Ghi chú' : 'Lý do'}</label><input id="cc-w" className="fld" autoFocus placeholder={ok ? 'VD: đã trả tiền mặt tại quầy' : short ? 'VD: công trình đổi thiết kế' : 'VD: khách đổi ý, hàng không về'} value={w} onChange={(e) => setW(e.target.value)} />
      {left > 0 && <>
        <p className="text-[12px]">Tiền cọc còn <b className="num">{fmt(left)}đ</b>: <b>hoàn khách</b>, <b>giữ làm tiền trả trước</b> (trừ vào lần mua sau của khách), hoặc <b>khách mất cọc</b> (tiệm giữ, ghi thu khác). {pos.role === 'nv' && 'Cần PIN Người nhà / Chủ.'}</p>
        <label className="lbl" htmlFor="cl-m">Hoàn cọc bằng</label><select id="cl-m" className="fld" value={m} onChange={(e) => setM(e.target.value)}><option>Tiền mặt</option><option>Chuyển khoản</option></select>
      </>}
      <Err />
    </Modal>
  );
}

