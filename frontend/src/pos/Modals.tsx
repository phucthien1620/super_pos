import { hasQuote } from '../lib/bgl';
import { CName } from '../ui/CName';
import { useQuery } from '@tanstack/react-query';
import { X, KeyRound, Send, Hourglass } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { lastBuy, splitNP } from '../lib/pkh';
import type { UserRow } from '../auth/Auth';
import { api, ApiErr, MOCK } from '../lib/api';
import { byId, customers, store, walk } from '../data/mock';
import { fmt, groupOf, lvKey, totals } from '../lib/pricing';
import { approvers, left, MACHINE, pend, syncNow, useMm, type PinRq, type Rq } from '../lib/mm';
import { rqKind } from './Mm';
import { match } from '../lib/search';
import { phoneHit, phonesOf, phoneText, who, custKey } from '../lib/party';
import type { Bill, Customer, Note, Product } from '../lib/types';
import { effWar } from '../lib/items';
import { NP } from './prdocs';
import { warParse } from '../lib/war';
import { base0Of, prodPut } from '../lib/sync';
import { attrs, fullName, noteKey, noteMatch, noteRank, noteScope, vn, vparts } from '../lib/variant';
import { K, Modal } from '../ui/Modal';
import { noPin } from '../lib/small';
import { usePos } from './usePos';
import { lab } from '../lib/attr';

const TYPE = { than: 'Thân thiết', nv: 'Nhân viên', walk: 'Khách mua nhanh' };

/* P19 (DUYỆT WIREFRAME POS · nhiều máy, pos.html askPin / renderPin): 🔑 Nhập PIN tại đây · 📨 Gửi xin duyệt tới Chủ / Người nhà đang đăng nhập.
   Giá dòng giỏ: gửi xong đóng hộp, dòng "⏳ chờ duyệt" chặn thanh toán, vẫn bán dòng khác. Việc khác: hộp chờ đếm ngược 5 phút, đóng hộp vẫn chờ, duyệt xong tự chạy tiếp. */
/* RS-3: Chủ / Người nhà tự duyệt việc vượt quy định: không gõ PIN nhưng phải thấy và bấm Duyệt (máy chủ ghi nhật ký người duyệt = chính họ) */
export function SelfAppr({ msg, onOk, onClose }: { msg: string; onOk: (tok?: string, by?: string) => void; onClose: () => void }) {
  return (
    <Modal size="xs" sheet ovl title="Anh/chị đang duyệt" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ<K>Esc</K></button>
      <button className="btn pri" autoFocus data-testid="self-ok" onClick={() => { onOk(undefined, store.user); onClose(); }}>DUYỆT<K>Enter</K></button></>}>
      <p className="m-0" data-testid="self-msg">{noPin(msg)}</p>
    </Modal>
  );
}

export function PinModal({ msg, onOk, onClose, chu, rq }: { msg: string; onOk: (tok?: string, by?: string) => void; onClose: () => void; chu?: boolean /* chỉ Chủ duyệt (máy chủ use_appr chu=True) */; rq?: PinRq }) {
  const pos = usePos(), st = useMm();
  const [v, setV] = useState(''), [err, setErr] = useState(''), [mode, setMode] = useState<'pin' | 'send'>('pin'), [wait, setWait] = useState<number | null>(null);
  const ap = chu ? approvers(st).filter((u) => u.role === 'chu') : approvers(st);
  const [to, setTo] = useState<number | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const toU = ap.find((u) => u.uid === to) ?? ap[0];
  /* Bản thật: chọn người duyệt (Chủ / Người nhà) + PIN, máy chủ kiểm (Argon2id, đếm sai, khoá) và ghi nhật ký. Bản dữ liệu giả: PIN 1234 ở trình duyệt */
  const q = useQuery({ queryKey: ['users'], queryFn: () => api.get<UserRow[]>('auth/users'), enabled: !MOCK });
  const mgrs = (q.data ?? []).filter((u) => (chu ? u.role === 'chu' : u.role !== 'nv'));
  const [by, setBy] = useState<number>(() => Number(localStorage.getItem('spos.approver') || 0));
  const who = mgrs.find((u) => u.id === by) ?? mgrs[0];
  const ok = async () => {
    if (MOCK) return v === store.pin ? (onOk(undefined, 'PIN'), onClose()) : (setErr('PIN sai. Thử lại.'), setV(''));
    try {
      /* T5: mã duyệt ghi mức giá của dòng (máy chủ từ chối giá thấp hơn mức này) */
      const lv = rq?.lv ?? (rq?.line ? { [lvKey(rq.line)]: rq.line.v } : undefined);
      const r = await api.post<{ tok: string; by: string }>('auth/approve', { user: who?.id, pin: v, why: msg, lv });
      localStorage.setItem('spos.approver', String(who?.id));
      onOk(r.tok, r.by); onClose(); /* S1: mã duyệt dùng một lần, máy chủ kiểm khi lưu hoá đơn */
    } catch (e) {
      setErr(e instanceof ApiErr && e.code === 'bad_pin' ? `PIN sai · còn ${e.details.left} lần` : e instanceof Error ? e.message : String(e)); setV('');
    }
  };
  const b = pos.bill;
  const send = async () => {
    if (!toU) return;
    setBusy(true); setErr('');
    try {
      const r = await api.post<Rq>('mm/req', { may: MACHINE, to: toU.uid, kind: rqKind(msg), text: msg, note: note.trim(), cid: b.cust.id, group: groupOf(b),
        line: rq?.line && { pid: rq.line.pid, vid: rq.line.vid, unit: rq.line.unit, qty: rq.line.qty, v: rq.line.v }, bill: `B${b.no} · ${b.lines.length} dòng · ${fmt(totals(b).grand)}đ` });
      if (rq?.line) {
        const ln = rq.line;
        pend.set(r.id, { line: { key: ln.key, v: ln.v, old: ln.old } });
        pos.lineAny(ln.key, (l) => { l.req = { id: r.id, to: toU.user, exp: r.exp, v: ln.v, old: ln.old }; l.override = ln.v; l.approved = false; l.appr = undefined; l.rej = undefined; });
        onClose(); pos.toast(`Đã gửi xin duyệt tới ${toU.user}: dòng chờ duyệt chặn thanh toán, vẫn bán dòng khác`);
      } else { pend.set(r.id, { ok: onOk }); setWait(r.id); }
      void syncNow();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const w = wait != null ? st.mine.find((x) => x.id === wait) : undefined;
  useEffect(() => { if (w && (w.st === 'ok' || w.st === 'muc')) onClose(); }, [w?.st]); // eslint-disable-line react-hooks/exhaustive-deps
  const cancelRq = (pin: boolean) => { if (wait == null) return; pend.delete(wait); void api.post('mm/req/' + wait, { a: 'huy' }).catch(() => {}); setWait(null); if (pin) setMode('pin'); else onClose(); };
  const res = w && w.st !== 'cho' && w.st !== 'ok' && w.st !== 'muc';
  const footer = wait != null ? (res ? <><button className="btn" onClick={onClose}>Đóng</button><button className="btn" onClick={() => { setWait(null); setMode('pin'); }}>Nhập PIN tại đây</button>
      <button className="btn pri" onClick={() => { setWait(null); setMode('send'); }}>GỬI LẠI</button></>
    : <><button className="btn" onClick={() => cancelRq(false)}>Huỷ yêu cầu</button><button className="btn" onClick={() => cancelRq(true)}>Nhập PIN tại đây thay</button></>)
    : mode === 'pin' ? <><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" onClick={ok}>DUYỆT</button></>
    : <><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="rq-go" disabled={!toU || busy} onClick={() => void send()}>GỬI XIN DUYỆT</button></>;
  return (
    <Modal size="xs" ovl title={chu ? 'Cần Chủ duyệt (PIN Chủ)' : 'Cần Người nhà / Chủ duyệt'} onClose={onClose} footer={footer}>
      <p className="mt-0">{msg}</p>
      {wait != null ? (!w || w.st === 'cho'
        ? <div className="alert warn !block text-center" data-testid="pin-wait"><Hourglass className="inline size-4 align-[-3px]" aria-hidden /> Đang chờ <b>{w?.to ?? toU?.user}</b> duyệt · còn <b>{w ? left(w.exp) : '5:00'}</b><br />
          <span className="text-[11.5px]">Đóng hộp vẫn chờ; duyệt xong việc tự chạy tiếp. Quá 5 phút chưa ai trả lời thì hết hạn.</span></div>
        : <div className="alert bad !block text-center" data-testid="pin-res">{w.st === 'no' ? <><X className="inline size-4 align-[-3px]" aria-hidden /> <b>{w.by.split(' · ')[0] || w.to} từ chối</b>{w.why && ': ' + w.why}</> : w.st === 'het' ? <><Hourglass className="inline size-4 align-[-3px]" aria-hidden /> <b>Hết hạn</b>: chưa ai duyệt trong 5 phút</> : 'Đã huỷ yêu cầu'}</div>)
      : <>
        <div className="inline-flex gap-1 mb-2" role="tablist" data-testid="pin-mode">
          <button role="tab" aria-selected={mode === 'pin'} className={`btn sm ${mode === 'pin' ? 'pri' : ''}`} data-k="p" onClick={() => setMode('pin')}><KeyRound />Nhập PIN tại đây</button>
          <button role="tab" aria-selected={mode === 'send'} className={`btn sm ${mode === 'send' ? 'pri' : ''}`} data-k="g" data-testid="pin-send" onClick={() => setMode('send')}><Send />Gửi xin duyệt</button></div>
        {mode === 'pin' ? <>
          {!MOCK && mgrs.length > 1 && <div className="flex gap-1 flex-wrap mb-2" role="radiogroup" aria-label="Người duyệt">
            {mgrs.map((u) => <button key={u.id} role="radio" aria-checked={u.id === who?.id} className={`btn sm ${u.id === who?.id ? 'pri' : ''}`} onClick={() => setBy(u.id)}>{u.name}</button>)}</div>}
          <label className="lbl" htmlFor="pin-in">{MOCK ? 'Nhập PIN (dữ liệu giả: 1234)' : `PIN của ${who?.name ?? 'người duyệt'}`}</label>
          <input id="pin-in" className="fld" type="password" inputMode="numeric" maxLength={6} autoComplete="off" autoFocus value={v}
            onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && ok()} />
        </> : MOCK ? <div className="alert warn !block">Bản dữ liệu giả chỉ có một máy: gửi xin duyệt dùng ở bản thật.</div>
          : ap.length ? <>
            <span className="lbl">Gửi tới (đang đăng nhập)</span>
            <div role="radiogroup" data-testid="rq-to" className="flex flex-col gap-1">{ap.map((u) => <label key={u.uid} className="flex items-center gap-2 rounded border border-line px-2 py-1.5 cursor-pointer">
              <input type="radio" name="rqto" checked={u.uid === toU?.uid} onChange={() => setTo(u.uid)} /> <b>{u.user}</b> <span className="text-[11.5px] text-muted">● {u.quay}</span></label>)}</div>
            <label className="lbl" htmlFor="rq-msg">Lời nhắn (tuỳ chọn)</label>
            <input id="rq-msg" className="fld" autoFocus placeholder="VD: khách quen, lấy 20 cây" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void send(); } }} />
            <p className="text-[11.5px] text-muted mb-0">Người duyệt thấy hàng, giá, sàn, vốn / lãi, khách, nợ rồi nhập PIN của mình. Hết hạn sau 5 phút.{rq?.line && ' Dòng này chờ duyệt, chặn thanh toán; vẫn bán dòng khác.'}</p>
          </> : <div className="alert warn !block" data-testid="rq-none">Không có Chủ / Người nhà nào đang đăng nhập. Nhập PIN tại đây hoặc gọi điện.</div>}
      </>}
      {err && <p className="text-danger text-xs mt-1" role="alert">{err}</p>}
    </Modal>
  );
}

const QUICK = ['Khách lấy hàng sau', 'Gọi trước khi giao', 'Giao trước 17h', 'Hàng để riêng, chưa soạn', 'Khách tự chở'];
export function BillNoteModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), b = pos.bill;
  const [t, setT] = useState(b.note), [o, setO] = useState(b.noteOpts);
  const save = (note: string) => { pos.edit((x) => { x.note = note.trim(); x.noteOpts = o; }); pos.toast(note.trim() ? 'Đã lưu ghi chú HĐ' : 'Đã xoá ghi chú HĐ'); onClose(); };
  return (
    <Modal ce fit sheet size="sm" title="Ghi chú cho hoá đơn" onClose={onClose}
      footer={<>{b.note ? <button className="btn" onClick={() => save('')}>Xoá ghi chú</button> : <button className="btn" onClick={onClose}>Huỷ</button>}
        <button className="btn pri xl" onClick={() => save(t)}>LƯU</button></>}>
      <label className="lbl" htmlFor="bn-t">Nội dung (cho cả HĐ, khác ghi chú từng dòng hàng)</label>
      <textarea id="bn-t" className="fld" rows={4} value={t} onChange={(e) => setT(e.target.value)} placeholder="VD: Khách lấy hàng chiều nay, gọi trước khi giao"
        onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)} />
      <div className="flex gap-1 flex-wrap mt-1.5">
        {QUICK.map((q) => <button key={q} className="btn ghost sm" onClick={() => setT((v) => (v ? v + '; ' : '') + q)}>+ {q}</button>)}
      </div>
      <label className="flex gap-2 mt-2"><input type="checkbox" checked={o.bill} onChange={(e) => setO({ ...o, bill: e.target.checked })} />In trên bill khách</label>
      <label className="flex gap-2"><input type="checkbox" checked={o.pick} onChange={(e) => setO({ ...o, pick: e.target.checked })} />In trên phiếu soạn hàng</label>
      <label className="flex gap-2" data-testid="bn-ship"><input type="checkbox" checked={!!o.ship} onChange={(e) => setO({ ...o, ship: e.target.checked })} />In trên phiếu giao</label>
      <p className="text-[11.5px] text-muted mb-0">Ghi chú đi theo hoá đơn: lưu kèm HĐ, hiện ở "HĐ trong ngày", chuyển sang báo giá / đơn đặt khi lưu giỏ thành phiếu.</p>
    </Modal>
  );
}

/* Ghi chú dòng (chỉ bill này) + CNT-13 ghi chú đặc thù của khách cho hàng này, "Áp cho": chỉ loại này / mọi loại cùng một thuộc tính / mọi loại.
   Ghi chú mới mặc định "chỉ loại này"; đang có ghi chú thì sửa ghi chú cụ thể nhất khớp dòng (đổi phạm vi để thu hẹp / mở rộng) */
const WARS = ['Không', '3 tháng', '6 tháng', '12 tháng', '24 tháng', '36 tháng'];
export function LineNoteModal({ lineKey, onClose }: { lineKey: number; onClose: () => void }) {
  const pos = usePos(), b = pos.bill, c = b.cust, l = b.lines.find((x) => x.key === lineKey);
  const p = l ? byId(l.pid) : null, A = p ? attrs(p) : [], vs = vparts(l?.vid);
  const mine = l ? c.notes.filter((n) => noteMatch(n, l)).sort((x, y) => noteRank(x) - noteRank(y)) : [];
  const cur = mine[0] ?? null;
  const scopeOf = (n: Note) => (n.vid ? 'sku' : n.at ? 'at' + n.at.i : 'all');
  const scopes: [string, string][] = p?.variants && l?.vid
    ? [['sku', `Chỉ loại này (${vn(p, l.vid)})`], ...A.map((a, i): [string, string] => ['at' + i, `Mọi loại ${a.label} = ${lab(a, vs[i])}`]), ['all', 'Mọi loại của hàng']]
    : [['all', 'Mọi loại của hàng']];
  const [t, setT] = useState(l?.note ?? ''), [np, setNp] = useState(l?.np ?? 'p'); /* GC-1 */
  /* GY-C3: bảo hành dòng — chọn sẵn / số khác (gõ như ô bảo hành Hàng hoá: 18, 7n, 1 năm) · chỉ lần này hoặc đặt mặc định của hàng (Chủ / Người nhà; máy chủ chặn nhân viên) */
  const def0 = p ? effWar(p) || 'Không' : 'Không', w0 = l?.wty ?? def0, mgr = pos.role !== 'nv';
  const [ws, setWs] = useState(WARS.includes(w0) ? w0 : 'x'), [wx, setWx] = useState(WARS.includes(w0) ? '' : w0), [wd, setWd] = useState(false), [werr, setWerr] = useState(''), [busy, setBusy] = useState(false);
  const [st, setSt] = useState(cur?.text ?? ''), [warn, setWarn] = useState(cur?.level === 'warn'), [sc, setSc] = useState(cur ? scopeOf(cur) : scopes[0][0]);
  if (!l || !p) return null;
  const scoped = (s: string): Pick<Note, 'vid' | 'at'> => (s === 'sku' ? { vid: l.vid! } : s.startsWith('at') ? { at: { i: +s.slice(2), v: vs[+s.slice(2)] } } : {});
  const saveSpec = (text: string) => {
    if (c.type === 'walk' || (!cur && !text)) return;
    const next: Note | null = text ? { pid: l.pid, ...scoped(sc), level: warn ? 'warn' : 'normal', text, by: `${store.user} · ${new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}` } : null;
    if (cur && next && cur.text === next.text && cur.level === next.level && noteKey(cur) === noteKey(next)) return;
    /* gộp: cùng phạm vi thì một ghi chú */
    pos.setNotes(c.id, (ns) => [...ns.filter((n) => !(cur && noteKey(n) === noteKey(cur) && n.text === cur.text) && !(next && noteKey(n) === noteKey(next))), ...(next ? [next] : [])]);
    pos.toast(next ? `Đã lưu ghi chú đặc thù của ${c.name}: ${noteScope(next)}` : 'Đã xoá ghi chú đặc thù');
  };
  const save = async () => {
    const r = ws === 'x' ? warParse(wx) : null, w = !r ? ws : r.k === 'val' || r.k === 'none' ? r.text : '';
    if (!w) { setWerr(r?.k === 'err' ? r.err : 'Gõ số tháng / ngày bảo hành'); document.getElementById('ln-wx')?.focus(); return; }
    if (wd && mgr && w !== def0) {
      setBusy(true);
      try { prodPut([MOCK ? { ...p, warranty: w, warrantyOwn: true } : await api.put<Product>('catalog/products/' + encodeURIComponent(p.id), { ...p, warranty: w, warrantyOwn: true, base0: base0Of(p) })]); }
      catch (e) { setBusy(false); setWerr('Chưa đặt được mặc định: ' + (e instanceof Error ? e.message : String(e))); return; }
      pos.toast(`Đã đặt bảo hành mặc định ${w} cho ${p.name} · ghi nhật ký`);
    }
    pos.setLineNote(l.key, t.trim(), wd || w === def0 ? undefined : w, np); saveSpec(st.trim()); onClose();
  };
  return (
    <Modal ce size="sm" title={'Ghi chú · bảo hành · ' + fullName(l)} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" data-save disabled={busy} onClick={() => void save()}>LƯU</button></>}>
      <label className="lbl" htmlFor="ln-t">Ghi chú riêng cho dòng này (chỉ bill này)</label>
      <textarea id="ln-t" className="fld" rows={2} value={t} onChange={(e) => setT(e.target.value)} />
      {/* GC-1C1: in ghi chú dòng lên phiếu nào (mặc định chỉ phiếu soạn như trước) */}
      <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[12.5px] border-0 p-0 m-0" data-testid="ln-np"><legend className="lbl !mb-0.5">In ghi chú lên</legend>
        {NP.map(([k, n]) => <label key={k} className="flex gap-1.5 items-center whitespace-nowrap cursor-pointer"><input type="checkbox" data-np={k} checked={np.includes(k)}
          onChange={(e) => setNp(NP.map(([x]) => x).filter((x) => (x === k ? e.target.checked : np.includes(x))).join(''))} />{n}</label>)}</fieldset>
      <div className="mt-3 pt-2 border-t border-line flex flex-col gap-1.5" data-testid="ln-war">
        <div className="flex flex-wrap items-center gap-1.5"><label className="lbl !m-0" htmlFor="ln-w">Bảo hành</label>
          <select id="ln-w" className="fld !w-auto" value={ws} onChange={(e) => { setWs(e.target.value); setWerr(''); if (e.target.value === 'x') setTimeout(() => document.getElementById('ln-wx')?.focus(), 0); }}>
            {WARS.map((x) => <option key={x} value={x}>{x}</option>)}<option value="x">Số khác…</option></select>
          {ws === 'x' && <input id="ln-wx" className="fld !w-[130px]" aria-label="Số tháng / ngày bảo hành" placeholder="VD 18 · 7n · 1 năm" value={wx} onChange={(e) => { setWx(e.target.value); setWerr(''); }} />}
          <span className="text-[11.5px] text-muted whitespace-nowrap">mặc định của hàng: {def0}</span></div>
        {werr && <span className="text-[12px] text-danger" role="alert">{werr}</span>}
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px]" role="radiogroup" aria-label="Áp dụng bảo hành">
          <label className="inline-flex items-center gap-1.5 whitespace-nowrap"><input type="radio" name="ln-ap" checked={!wd} onChange={() => setWd(false)} />Chỉ lần này</label>
          {mgr && <label className="inline-flex items-center gap-1.5 whitespace-nowrap" data-testid="ln-def"><input type="radio" name="ln-ap" checked={wd} onChange={() => setWd(true)} />Đặt làm mặc định của hàng</label>}</div>
        <span className="text-[11.5px] text-muted">{mgr ? '"Đặt làm mặc định" sửa bảo hành ở Hàng hoá (ghi nhật ký), lần bán sau tự lấy số này.' : 'Nhân viên chỉ đổi cho lần này. Đổi mặc định: Chủ / Người nhà ở Hàng hoá.'}</span>
      </div>
      <div className="mt-3 pt-2 border-t border-line" data-testid="ln-spec">
        <b className="text-[12.5px]">Ghi chú đặc thù của {c.name} cho hàng này</b>
        {c.type === 'walk' ? <p className="text-[11.5px] text-muted mt-1 mb-0">Khách mua nhanh không lưu hồ sơ nên không có ghi chú đặc thù.</p> : <>
          <p className="text-[11.5px] text-muted mt-0.5 mb-1.5">Lưu vào hồ sơ khách, lần sau bán hàng này cho khách sẽ hiện lại.</p>
          <textarea id="ln-st" className="fld" rows={2} value={st} onChange={(e) => setSt(e.target.value)} placeholder="VD: chỉ lấy inox 304" />
          <label className="lbl mt-1.5" htmlFor="ln-ss">Áp cho</label>
          <select id="ln-ss" className="fld" data-testid="ln-scope" value={sc} onChange={(e) => setSc(e.target.value)}>
            {scopes.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
          <label className="flex items-center gap-2 mt-1.5 text-[12.5px]"><input type="checkbox" checked={warn} onChange={(e) => setWarn(e.target.checked)} />Cảnh báo (phải bấm "đã đọc" trước khi thanh toán)</label>
          {cur && <button className="btn ghost sm mt-1" onClick={() => { saveSpec(''); setSt(''); }}>Xoá ghi chú đặc thù này</button>}
          {mine.length > 1 && <div className="text-[11.5px] text-muted mt-1.5">Cũng áp cho dòng này: {mine.slice(1).map((n) => <div key={noteKey(n) + n.text}>"{n.text}" ({noteScope(n)})</div>)}</div>}
        </>}
      </div>
    </Modal>
  );
}

export function DelBillModal({ bill, onOk, onClose }: { bill: Bill; onOk: () => void; onClose: () => void }) {
  return (
    <Modal fit sheet size="xs" title={`Xoá B${bill.no}?`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" autoFocus onClick={() => { onOk(); onClose(); }}>XOÁ BILL</button></>}>
      <div className="alert warn !text-[12.5px]"><div>Bill có <b>{bill.lines.length} dòng</b> · {fmt(totals(bill).grand)}đ · khách {bill.cust.name}.<br />
        Xoá bill sẽ <b>bỏ toàn bộ hàng trong giỏ</b> của bill này (chưa thanh toán nên không ảnh hưởng tồn kho, có ghi nhật ký).</div></div>
      {bill.given0 && <div className="alert bad !text-[13px] mt-1.5" data-testid="del-cash"><b>Còn {fmt(bill.given0.cash)}đ của khách trên quầy</b> (khách đã đưa, chưa thối) — trả lại khách trước khi xoá.</div>}{/* PKH-1 */}
      {bill.sd && <p className="text-[12px] mt-1.5" data-testid="del-sd">Đơn soạn của {bill.sd.user} sẽ <b>trả về người soạn</b> (báo "quầy đã xoá bill"), người soạn sửa / gửi lại được.</p>}
    </Modal>
  );
}

/* U3 (DUYỆT WIREFRAME POS bán hàng): ô tìm đứng đầu, khách mua gần đây lên đầu, mỗi khách hiện "đang nợ X" trước; tên / SĐT khách mua nhanh thu vào một nút */
const ddmm = (n: number) => String(n % 100).padStart(2, '0') + '/' + String(Math.floor(n / 100)).padStart(2, '0');
/* KH-1C1 (pos.html đã duyệt): 3 tab Khách hàng · Người mua hộ · Người giới thiệu (← → đổi tab) — mỗi người một vai trong bill;
   C2 bên chịu công nợ (khách hàng / người mua hộ có hồ sơ) · C3 bên nhận điểm (chuyển sang bên kia khi bên kia là thành viên) */
type RoleTab = 'cust' | 'buyer' | 'ref';
const RTABS: [RoleTab, string][] = [['cust', 'Khách hàng'], ['buyer', 'Người mua hộ'], ['ref', 'Người giới thiệu']];
export function CustomerModal({ onClose, onNew, tab: tab0 = 'cust' }: { onClose: () => void; onNew: (pre?: { name: string; phone: string }) => void; tab?: RoleTab }) {
  const pos = usePos(), b = pos.bill;
  const [q, setQ] = useState(''), [tab, setTab] = useState<RoleTab>(tab0);
  const [walkOpen, setWalkOpen] = useState(!!(b.walkName || b.walkPhone));
  /* PKH-1 W3: "mua gần nhất" tính một lần khi mở hộp (trước: mỗi phím, mỗi lần so) · vẽ tối đa 50 dòng · ↑↓ Enter */
  const lbm = useMemo(() => new Map(customers.map((c) => [c.id, lastBuy(c)])), []), [act, setAct] = useState(0);
  const all = useMemo(() => customers.filter((c) => match(q, `${custKey(c)} ${phoneText(c)} ${TYPE[c.type]} ${c.group}`)) /* Lát D: mọi số + tên người */.sort((x, y) => lbm.get(y.id)! - lbm.get(x.id)!), [q, lbm]);
  const list = all.slice(0, 50), ac = Math.min(act, Math.max(0, list.length - 1));
  const qKey = (e: React.KeyboardEvent) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) { e.preventDefault(); const n = (ac + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length; setAct(n); document.querySelector(`[data-ci="${n}"]`)?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && !e.ctrlKey && list[ac]) { e.preventDefault(); e.stopPropagation(); pick(list[ac]); }
  };
  const cur = tab === 'cust' ? b.cust : tab === 'buyer' ? b.buyer : b.ref;
  const used = (id: string) => (RTABS.find(([k]) => k !== tab && (k === 'cust' ? b.cust : k === 'buyer' ? b.buyer : b.ref)?.id === id)?.[1] ?? '');
  const pick = (c: Customer) => {
    if (used(c.id)) { pos.toast(`${c.name} đang là ${used(c.id)} của bill này`); return; }
    if (tab === 'cust') { pos.setCust(c); onClose(); return; }
    pos.setBillRole(tab, c); pos.toast(`${tab === 'buyer' ? 'Người mua hộ' : 'Người giới thiệu'}: ${c.name}`); document.getElementById('cm-ok')?.focus();
  };
  /* 2026-12-19: đã gõ tìm mà bấm XÁC NHẬN → lấy dòng đang tô khung (trước: hộp đóng, khách vẫn như cũ). Vai mua hộ / giới thiệu đã chọn rồi thì chỉ đóng */
  const hit = q.trim() && list[ac] && !used(list[ac].id) && (tab === 'cust' ? list[ac].id !== cur?.id : !list.some((c) => c.id === cur?.id)) ? list[ac] : null;
  const tabKey = (e: React.KeyboardEvent) => {
    const i = RTABS.findIndex(([k]) => k === tab), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return; e.preventDefault(); const k = RTABS[(i + d + 3) % 3][0]; setTab(k); document.getElementById('cm-t-' + k)?.focus();
  };
  const payer = b.payer === 'buyer' && b.buyer ? 'buyer' : 'cust', other = payer === 'buyer' ? b.cust : b.buyer;
  const seg = (on: boolean, dis: boolean, t: string, f: () => void, id: string) => <button type="button" id={id} role="radio" aria-checked={on} disabled={dis} className={`btn sm ${on ? 'pri' : ''}`} onClick={f}>{t}</button>;
  return (
    <Modal title="Khách hàng của bill" onClose={onClose} footer={<button className="btn pri xl" id="cm-ok" onClick={() => (hit ? pick(hit) : onClose())}>{hit ? <span className="min-w-0 truncate">CHỌN {hit.name}</span> : 'XÁC NHẬN'}</button>}>
      <div className="flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Vai trò trong bill" onKeyDown={tabKey} data-testid="cm-tabs">
        {RTABS.map(([k, n], i) => { const who = k === 'cust' ? null : k === 'buyer' ? b.buyer : b.ref;
          return <button key={k} id={'cm-t-' + k} role="tab" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} className={`btn sm flex-none ${tab === k ? 'pri' : ''}`} onClick={() => setTab(k)}>
            {i + 1}. <span className="max-sm:hidden">{n}</span><span className="sm:hidden">{['Khách', 'Mua hộ', 'Giới thiệu'][i]}</span>{k === 'cust' && ' *'}{who && <span className="max-w-[120px] truncate max-sm:hidden">· {who.name}</span>}</button>; })}
      </div>
      <input className="fld" autoFocus placeholder="Gõ SĐT hoặc tên (đảo từ cũng được) · ↑↓ Enter chọn" aria-label="Tìm khách" value={q} onChange={(e) => { setQ(e.target.value); setAct(0); }} onKeyDown={qKey} />
      {tab === 'cust' ? <div className={`flex flex-wrap items-center gap-2 rounded-lg border p-2 mt-1.5 ${q.trim() ? 'max-sm:hidden' : '' /* đang gõ tìm: nhường chỗ cho kết quả trên bàn phím */} ${b.cust.type === 'walk' ? 'border-primary border-2' : 'border-line'}`} data-testid="walk-row">
        <button className={`btn sm ${b.cust.type === 'walk' ? 'pri' : ''}`} aria-pressed={b.cust.type === 'walk'} onClick={() => pos.setCust(walk)}>Khách mua nhanh</button>
        <span className="flex-1 min-w-0 text-[11.5px] text-muted max-sm:order-last max-sm:basis-full" data-testid="walk-note">{/* LB-2: điện thoại xuống dòng riêng, không bị bóp */}không lưu hồ sơ · không nợ · không điểm{(b.walkName || b.walkPhone) && <b className="text-fg"> · {`${b.walkName} ${b.walkPhone}`.trim()}</b>}</span>
        {walkOpen ? <div className="flex gap-1.5 w-full">
          <input className="fld" autoFocus placeholder="Tên (để giao hàng)" aria-label="Tên khách mua nhanh" value={b.walkName}
            onChange={(e) => { const v = e.target.value; pos.edit((x) => { if (x.cust.type !== 'walk') x.cust = walk; x.walkName = v; }); }} />
          <input className="fld" placeholder="SĐT (để giao hàng)" aria-label="SĐT khách mua nhanh" inputMode="tel" value={b.walkPhone}
            onChange={(e) => { const v = e.target.value; pos.edit((x) => { if (x.cust.type !== 'walk') x.cust = walk; x.walkPhone = v; }); }} />
        </div> : <button className="btn ghost sm" onClick={() => setWalkOpen(true)}>＋ tên, SĐT (giao hàng)</button>}
      </div>
        : <p className="text-[11.5px] text-muted mt-1 mb-0">{tab === 'buyer' ? 'Người đến mua giúp khách (thợ, người nhà…): chọn khách có hồ sơ; không dùng khách mua nhanh.' : 'Người giới thiệu khách tới cửa hàng: chọn khách có hồ sơ.'}{cur && <> Đang chọn: <b className="text-fg">{cur.name}</b>{' '}
          <button className="btn sm" id="cm-clear" onClick={() => { pos.setBillRole(tab, null); pos.toast(`Đã bỏ ${tab === 'buyer' ? 'người mua hộ' : 'người giới thiệu'}`); }}><X className="!size-3.5" />Bỏ {tab === 'buyer' ? 'người mua hộ' : 'người giới thiệu'}</button></>}</p>}
      <div className="mt-1.5 flex flex-col gap-1" data-testid="cust-list">
        {list.map((c, i) => {
          const lb = lbm.get(c.id)!, u = used(c.id);
          return (
            <button key={c.id} data-ci={i} onClick={() => pick(c)} onMouseMove={() => setAct(i)} aria-disabled={!!u || undefined} aria-current={i === ac || undefined} data-used={u ? c.id : undefined}
              className={`flex items-center gap-2 text-left p-2 rounded-lg border cursor-pointer hover:bg-surface-2 ${u ? 'opacity-55 !cursor-not-allowed' : ''} ${i === ac ? 'bg-surface-2 outline outline-2 outline-fg' : ''} ${cur?.id === c.id ? 'border-primary border-2' : 'border-line'}`}>
              <div className="flex-1 min-w-0"><b className="[overflow-wrap:anywhere]"><CName name={c.name} nick={c.nick} org={c.kind === 'tc'} /></b> <span className="tag">{TYPE[c.type]}</span>{c.member && <> <span className="tag">Thành viên</span></>}
                {(() => { const h = phoneHit(q, c); return h && <> <span className="tag" data-testid="ph-hit">khớp: {who(h)} {h.n}</span></>; })()}
                {hasQuote(pos.docs, c.id) && <> <span className="tag solid" data-testid="c-hasbq">có báo giá</span></>}
                <div className="text-[11.5px] text-muted">{u ? <>đang là <b>{u}</b> của bill này · mỗi người một vai</> : <>{c.phone || '—'}{phonesOf(c).length > 1 && ` +${phonesOf(c).length - 1} số`} · giá {c.group}{lb > 0 && ` · mua gần nhất ${ddmm(lb)}`}</>}</div></div>
              <div className="text-right text-[12px]">{c.debt > 0
                ? <><b className={`num ${c.debt >= c.limit ? 'text-danger' : ''}`}>đang nợ {fmt(c.debt)}</b><div className="text-[11px] text-muted num">hạn mức {fmt(c.limit)}</div></> : <span className="text-muted">không nợ</span>}</div>
            </button>
          );
        })}
        {all.length > list.length && <p className="text-muted text-[12px] m-0" data-testid="cust-more">… còn {all.length - list.length} khách · gõ thêm để lọc</p>}
        {!list.length && <p className="text-muted m-0">Không có kết quả.</p>}
        {!list.length && tab === 'cust' && q.trim() && (() => { const x = splitNP(q); return <button className="btn pri w-full max-sm:min-h-11 whitespace-normal" data-testid="cust-new-q" onClick={() => onNew(x)}>＋ Thêm khách mới: {x.name ? `"${x.name}"` : ''}{x.name && x.phone ? ' · ' : ''}{x.phone}</button>; })()}
      </div>
      {tab === 'cust' && <button className="btn w-full mt-2" data-k="n" data-testid="cust-new" onClick={() => onNew(q.trim() ? splitNP(q) : undefined)}>{b.cust.type === 'walk' && (b.walkName || b.walkPhone) ? '＋ Lưu khách này thành khách thân thiết' : '＋ Thêm khách thân thiết (lưu hồ sơ)'}<K>Alt+N</K></button>}
      {b.buyer && <div className="mt-2 grid sm:grid-cols-2 gap-2 text-[12.5px]" data-testid="cm-roles">
        <div className="rounded-lg border border-line p-2"><b>Bên chịu công nợ</b>
          <div className="flex flex-wrap gap-1 mt-1" role="radiogroup" aria-label="Bên chịu công nợ">
            {seg(payer === 'cust', b.cust.type === 'walk', 'Khách hàng', () => pos.edit((x) => { x.payer = 'cust'; }), 'cm-pay-cust')}
            {seg(payer === 'buyer', false, 'Người mua hộ', () => pos.edit((x) => { x.payer = 'buyer'; }), 'cm-pay-buyer')}</div>
          <span className="text-[11.5px] text-muted">Hạn mức, PIN, sổ nợ đi theo bên chịu nợ. Khách mua nhanh không chịu nợ.</span></div>
        <div className="rounded-lg border border-line p-2"><b>Bên nhận điểm</b>
          <div className="flex flex-wrap gap-1 mt-1" role="radiogroup" aria-label="Bên nhận điểm">
            {seg(b.ptsTo !== 'other', false, 'Cùng bên chịu nợ', () => pos.edit((x) => { x.ptsTo = 'payer'; }), 'cm-pts-p')}
            {seg(b.ptsTo === 'other', !other?.member, 'Chuyển sang bên kia', () => pos.edit((x) => { x.ptsTo = 'other'; }), 'cm-pts-o')}</div>
          <span className="text-[11.5px] text-muted">Chỉ chuyển được khi bên kia là thành viên.</span></div>
      </div>}
    </Modal>
  );
}

/* DRF-05/08: đã mở lại các bill đang dở; giá tự tính đổi từ lúc lưu thì báo từng dòng và tổng (dòng sửa giá tay giữ nguyên) */
export function DrfModal({ info, onClose }: { info: { when: string; by: string; quay: string; n: number; changes: string[] }; onClose: () => void }) {
  return (
    <Modal size="sm" title="Đã mở lại bill đang dở" onClose={onClose} footer={<button className="btn pri xl" autoFocus onClick={onClose}>TIẾP TỤC BÁN</button>}>
      <div data-testid="drf">
        <p className="mt-0">{info.n} bill lưu lúc {info.when} ({info.by} · {info.quay}).</p>
        {info.changes.length ? <div className="alert warn"><div><b>Giá đã thay đổi từ lúc lưu</b>{info.changes.map((c) => <div key={c} className="num">{c}</div>)}<span className="text-muted">Dòng đã sửa giá tay giữ nguyên.</span></div></div>
          : <p className="text-muted">Giá không đổi.</p>}
      </div>
    </Modal>
  );
}
