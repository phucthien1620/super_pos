/* OFF-1 Đợt 1 · giao diện (wireframe off-1.html mục 1, 2, 4): chip trạng thái + hộp xem · màn mở lại bằng mã · màn cần máy chủ. Đợt 2: bill chờ gửi, bill đã gửi, màn "Đã bán · lưu trên máy này". */
import { ArrowUp, Check, Download, TriangleAlert, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMq } from '../ui/useMq';
import { Modal } from '../ui/Modal';
import { hm, isOff, leftMs, offBan, leftTxt, lockGet, offPing, swUpdate, tryCode, tryVon, useOff, vonAsk, whenAt, type Lock, type OffSt } from '../lib/off';
import { syncNow } from '../lib/mm';
import { KIND, qSend, type Qb, type Sb } from '../lib/offq';
import { reSend, sentAll } from '../lib/offdb';
import { qLoad } from '../lib/offq';
import { tokenNow } from '../lib/api';
import { fmt } from '../lib/pricing';
import { byId } from '../data/mock';
import { Sheet } from '../ui/Print';
import { billDoc, docOpt, printDoc, pvOn } from './prdocs';
import { sheetHtml } from '../lib/printq';
import { pairGet, shareBill, touchOnly } from '../lib/offprint';
import type { Receipt } from './PayModal';

export const NEED = 'Cần máy chủ · đang mất kết nối';
/* AuthGate đặt: mở màn đăng nhập để vào lại bằng PIN khi đã có máy chủ */
export const reLogin = { f: () => {} };
const useNow = (on: boolean, ms: number) => { const [, t] = useState(0); useEffect(() => { if (!on) return; const i = setInterval(() => t((n) => n + 1), ms); return () => clearInterval(i); }, [on, ms]); };

export function chipOf(s: OffSt): { c: string; i: ReactNode; t: string; k: string } | null {
  const n = s.q.length, v = s.q.some((b) => b.kind) ? 'việc' : 'bill'; /* Đợt 4: có khách mới / thu nợ / báo giá / cần mua → "việc" */
  if (!s.meta && !n && !s.xong) return null;
  if (s.gui) return { k: 'gui', c: 'info', i: <ArrowUp aria-hidden />, t: `Đang gửi ${s.gui.i}/${s.gui.n} ${v}` };
  if (s.xong) return { k: 'xong', c: 'ok', i: <Check aria-hidden />, t: s.xong.xem ? `Đã gửi ${s.xong.n} ${s.xong.v ? 'việc' : 'bill'} · ${s.xong.xem} ${s.xong.v ? 'việc' : 'bill'} Chủ cần xem` : `Đã gửi đủ ${s.xong.n} ${s.xong.v ? 'việc' : 'bill'}` };
  if (s.mode && s.up) return { k: 'pin', c: 'info', i: <ArrowUp aria-hidden />, t: n ? `Có máy chủ lại · gõ PIN để gửi ${n} ${v}` : 'Có máy chủ lại · gõ PIN để làm việc tiếp' };
  if (!s.meta || (n && !isOff(s))) return n ? { k: 'cho', c: 'warn', i: <ArrowUp aria-hidden />, t: `${n} ${v} chờ gửi · bấm xem` } : null;
  const l = leftMs(s.meta.at), cho = n ? ` · ${n} ${v} chờ gửi` : '';
  if (isOff(s)) return l <= 0 ? { k: 'het', c: 'bad', i: <TriangleAlert aria-hidden />, t: 'Mất máy chủ · dữ liệu quá 3 ngày' + cho }
    : l < 12 * 36e5 ? { k: 'cu', c: 'bad', i: <TriangleAlert aria-hidden />, t: `Mất máy chủ · dữ liệu còn dùng ${leftTxt(l)}${cho}` }
    : { k: 'off', c: 'warn', i: <WifiOff aria-hidden />, t: 'Mất máy chủ' + (cho || (offBan(s) ? ' · vẫn bán được' : ' · vẫn xem được giá')) };
  if (s.upd) return { k: 'upd', c: 'info', i: <Download aria-hidden />, t: 'Có bản mới · Cập nhật' };
  return null;
}
const CLS: Record<string, string> = { warn: 'border-warning bg-warning/10 text-warning', bad: 'border-danger bg-danger/10 text-danger', info: 'border-soft-line bg-soft text-soft-ink', ok: 'border-success bg-success/10 text-success' };
/* bar: dải ngang trên thanh dưới (điện thoại) */
export function OffChip({ bar }: { bar?: boolean }) {
  const s = useOff(), [box, setBox] = useState(false), c = chipOf(s);
  useNow(!!c, 60_000);
  return <>
    <span role="status" className={bar ? 'block w-full' : 'contents'}>{c && <button type="button" data-testid="off-chip" data-k={c.k} onClick={() => (c.k === 'pin' ? reLogin.f() : setBox(true))}
      className={`flex items-center gap-2 min-h-11 px-3 border font-semibold text-[12.5px] text-left cursor-pointer min-w-0 [&>svg]:size-4 [&>svg]:flex-none ${bar ? 'w-full rounded-lg' : 'rounded-full'} ${CLS[c.c]}`}>{c.i}<span className="min-w-0">{c.t}</span></button>}</span>
    {box && <OffBox onClose={() => setBox(false)} />}
  </>;
}
/* tiền thật vào quầy theo cách trả: tiền mặt đã trừ tiền thối */
/* "3 bill · 1 thu nợ · 1 khách mới" */
const qTxt = (q: Qb[]) => { const n = new Map<string, number>(); for (const b of q) { const k = b.kind ? KIND[b.kind].toLowerCase() : 'bill'; n.set(k, (n.get(k) ?? 0) + 1); } return [...n].map(([k, x]) => `${x} ${k}`).join(' · '); };
const pays = (b: Qb): [string, number][] => ([['Tiền mặt', (b.pay.cash ?? 0) - b.change], ['Chuyển khoản', b.pay.ck ?? 0], ['Thẻ', b.pay.card ?? 0], ['Nợ', b.pay.debt ?? 0]] as [string, number][]).filter(([, v]) => v > 0);
const RES: Record<Sb['res'], [string, string]> = { xong: ['Đã lập hoá đơn', 'ok'], co: ['Đã lập · Chủ xem lại', 'warn'], xem: ['Máy chủ giữ · Chủ cần xem', 'warn'], bo: ['Chủ đã bỏ', ''] };
const when = (t: string | number) => whenAt(typeof t === 'number' ? t : Date.parse(t));
/* see: màn đăng nhập chưa có danh mục → chỉ liệt kê, không dựng bill */
export function OffBox({ onClose, see = true }: { onClose: () => void; see?: boolean }) {
  const s = useOff(), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), off = isOff(s), [tab, setTab] = useState<'cho' | 'da'>('cho'), [old, setOld] = useState<Sb[] | null>(null), [v, setV] = useState<Receipt | null>(null), bill = s.q.length > 0 || offBan(s) || tab === 'da';
  useEffect(() => { if (tab === 'da') void sentAll().then(setOld, () => setOld([])); }, [tab, s.q]);
  if (!s.meta && !bill) return null;
  const go = async () => { setBusy(true); setMsg(''); const ok = s.mode ? await offPing() : (await syncNow()).ok; if (ok && !s.mode) await qSend(true); setBusy(false); setMsg(ok ? 'Đã nối lại máy chủ.' : 'Chưa nối được. Máy vẫn tự thử vài giây một lần.'); };
  const sum = new Map<string, number>(); for (const b of s.q) for (const [k, x] of pays(b)) sum.set(k, (sum.get(k) ?? 0) + x);
  const li = (b: Qb | Sb) => { const d = 'res' in b ? b : null, [t, c] = d ? (b.kind && d.res === 'xong' ? ['Đã ghi', 'ok'] : RES[d.res]) : b.err ? ['Chưa gửi được', 'bad'] : ['Chờ gửi', ''];
    return <li key={b.tam} className="p-2.5 flex flex-col gap-1 min-w-0" data-testid="off-bill" data-tam={b.tam}>
      <span className="flex flex-wrap items-center gap-x-2"><b className="num">{b.tam}</b>{b.kind && <span className="tag" data-testid="off-kind">{KIND[b.kind]}</span>}<span className="text-muted text-[12px]">{when(b.at)} · {b.who}</span><span className={`tag ml-auto ${c}`}>{t}</span></span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="min-w-0 [overflow-wrap:anywhere]">{b.cust}</span>{(!b.kind || b.need > 0) && <b className="num">{fmt(b.need)}đ</b>}<span className="text-muted text-[12px]">{pays(b).map(([k]) => k.toLowerCase()).join(', ')}{b.r?.ckWait || (b.kind === 'thu' && b.pay.ck) ? ' · chờ kiểm tiền về' : ''}</span>
        <span className="ml-auto flex gap-1.5">{d?.no && see && !off && !b.kind && <a className="btn min-h-11" href={'#/?hd=' + d.no} onClick={onClose}>Mở {d.no}</a>}{d?.no && b.kind && b.kind !== 'mua' && <span className="text-[12px] text-muted self-center">→ {d.no}</span>}
          {d && !off && <button className="btn min-h-11" title="Dùng khi máy chủ vừa phục hồi từ bản sao lưu cũ. Không sinh hoá đơn thứ hai." onClick={() => void reSend(d).then(qLoad).then(() => { setTab('cho'); void qSend(true); })}>Gửi lại</button>}
          {see && b.r?.bill.lines.every((l) => byId(l.pid)) && <button className="btn min-h-11" aria-label={'Xem bill ' + b.tam} onClick={() => setV(b.r!)}>Xem bill</button>}</span></span>
      {b.err && !d && <span className="text-danger text-[12px] font-semibold">Máy chủ chưa nhận: {b.err}. Máy tự thử lại mỗi phút.</span>}</li>; };
  return <Modal size={bill ? 'md' : 'sm'} title={bill ? `Chờ gửi${s.dev ? ` · Máy T${s.dev.no}` : ''}` : off ? 'Đang mất kết nối' : 'Có bản phần mềm mới'} onClose={onClose} footer={<>
    <button className="btn min-h-11" onClick={onClose}>Đóng</button>
    {off ? s.mode && s.up ? <button className="btn pri min-h-11" onClick={() => { onClose(); reLogin.f(); }}>Đăng nhập bằng PIN</button> : <button className="btn pri min-h-11" data-testid="off-try" disabled={busy} onClick={() => void go()}>{busy ? 'Đang thử…' : 'Thử lại ngay'}</button>
      : s.upd && !s.q.length ? <button className="btn pri min-h-11" data-testid="off-upd" onClick={swUpdate}>Cập nhật ngay</button> : s.q.length > 0 && tokenNow() ? <button className="btn pri min-h-11" data-testid="off-try" disabled={busy || !!s.gui} onClick={() => void go()}>{busy || s.gui ? 'Đang gửi…' : 'Gửi ngay'}</button> : null}</>}>
    <div className="flex flex-col gap-2 text-[13px]" data-testid="off-box">
      {off && s.meta ? <>
        <div className="alert warn !block"><b>Mất máy chủ{s.since ? ` từ ${hm(s.since)}` : ''}.</b> {offBan(s) ? 'Vẫn bán được. Có mạng là máy tự gửi bill.' : 'Vẫn tìm hàng, quét mã, xem giá được. Có mạng là máy tự nối lại.'}</div>
        <p className="m-0">Hàng và giá lấy lúc <b>{whenAt(s.meta.at)}</b> · {leftMs(s.meta.at) > 0 ? <>dùng được thêm {leftTxt(leftMs(s.meta.at))}</> : 'đã quá 3 ngày, giá có thể đã đổi'}.</p>
        {!s.meta.ban && <p className="m-0 text-muted">Thanh toán đang khoá: Chủ chưa bật "Cho thanh toán khi mất kết nối".</p>}</>
        : !bill && <p className="m-0">Bấm Cập nhật thì trang tải lại. Giỏ đang mở được giữ như khi tải lại trang. Để sau cũng được: lần mở trang kế tự đổi.</p>}
      {bill && <>
        <div className="flex gap-1.5" role="tablist" aria-label="Bill trên máy này">{([['cho', `Chờ gửi (${s.q.length})`], ['da', 'Đã gửi 30 ngày']] as const).map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} className={`btn min-h-11 ${tab === k ? 'pri' : ''}`} onClick={() => setTab(k)}>{t}</button>)}</div>
        {tab === 'cho' ? s.q.length ? <>
          <div data-testid="off-sum"><b>{qTxt(s.q)} · <span className="num">{fmt(s.q.reduce((a, b) => a + b.need, 0))}đ</span></b> <span className="text-muted">{[...sum].map(([k, x]) => `${k} ${fmt(x)}`).join(' · ')}</span></div>
          <ul className="m-0 p-0 list-none rounded-lg border border-line divide-y divide-line">{[...s.q].reverse().map(li)}</ul>
          <div className="alert !block !border-line">Đừng xoá dữ liệu trình duyệt trên máy này khi còn việc chờ gửi. Bán nhầm: gửi lên rồi trả hàng như thường, để còn dấu vết.</div></> : <p className="m-0 text-muted">Không có bill nào chờ gửi.</p>
          : old === null ? <p className="m-0 text-muted">Đang đọc…</p> : old.length ? <ul className="m-0 p-0 list-none rounded-lg border border-line divide-y divide-line">{old.slice(0, 200).map(li)}</ul> : <p className="m-0 text-muted">Chưa gửi bill nào trong 30 ngày.</p>}</>}
      {msg && <p className="m-0 font-semibold" role="status">{msg}</p>}
    </div>{v && <SeeBill r={v} onClose={() => setV(null)} />}</Modal>;
}
/* OFF-1 Đợt 3: In bill (Agent trên máy này / hộp in trình duyệt / In khi có mạng) · Gửi ảnh bill */
function PrnBtns({ r, toast, auto }: { r: Receipt; toast: (t: string) => void; auto?: boolean }) {
  const [busy, setBusy] = useState(''), later = touchOnly() && !pairGet(), d = billDoc(r);
  const pr = async () => { setBusy('in'); const t = await printDoc(d, toast, { ref: r.no }); if (t) toast(t); setBusy(''); };
  const img = async () => { setBusy('anh'); try { const t = await shareBill(sheetHtml(d, 'K80', docOpt(d)), 'bill-' + (r.tam ?? r.no)); if (t) toast(t); } catch (e) { toast(e instanceof Error ? e.message : String(e)); } setBusy(''); };
  const once = useRef(false);
  useEffect(() => { if (auto && !once.current && pairGet() && !pvOn()) { once.current = true; void pr(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    <button className="btn min-h-11" data-testid="off-img" disabled={!!busy} onClick={() => void img()}>{busy === 'anh' ? 'Đang dựng ảnh…' : 'Gửi ảnh bill'}</button>
    <button className="btn min-h-11" data-testid="off-in" disabled={!!busy} title={later ? 'Điện thoại không in được khi mất máy chủ: có máy chủ lại thì tự gửi lệnh in' : undefined} onClick={() => void pr()}>{busy === 'in' ? 'Đang in…' : later ? 'In khi có mạng' : 'In bill'}</button></>;
}
function SeeBill({ r, onClose, toast }: { r: Receipt; onClose: () => void; toast?: (t: string) => void }) {
  const d = { ...billDoc(r), date: '' }, [m, setM] = useState('');
  return <Modal size="md" title={`Bill ${r.tam ?? r.no} · số tạm`} onClose={onClose} footer={<>{r.tam && <PrnBtns r={r} toast={toast ?? setM} />}<button className="btn pri min-h-11" autoFocus onClick={onClose}>Đóng</button></>}>
    <div className="overflow-auto max-w-full border border-line rounded-md bg-white p-1" data-testid="off-see"><Sheet d={d} size="K80" opt={docOpt(d)} /></div>
    {m && <p className="m-0 mt-2 font-semibold" role="status">{m}</p>}</Modal>;
}
/* Đợt 2 (wireframe mục 3 "Đã hoàn tất"): bill đã ghi xong trên đĩa máy này */
export function OffDone({ r, onNew, toast }: { r: Receipt; onNew: () => void; toast: (t: string) => void }) {
  const [v, setV] = useState(false), cash = r.pay.cash;
  return <Modal size="sm" fit title="Đã bán · lưu trên máy này" onClose={onNew} footer={<>
    <button className="btn min-h-11" onClick={() => setV(true)}>Xem bill</button>
    <PrnBtns r={r} toast={toast} auto />
    <button className="btn pri xl" autoFocus data-testid="off-new" onClick={onNew}>BILL MỚI<span className="max-sm:hidden"> · Enter</span></button></>}>
    <div className="flex flex-col gap-2.5 text-[13px]" data-testid="off-done">
      <div className="flex flex-wrap items-center gap-2"><b className="num text-[28px]" data-testid="off-tam">{r.tam}</b><span className="tag warn">Số tạm · chờ gửi</span><b className="num text-[20px] ml-auto">{fmt(r.need)}đ</b></div>
      {cash > 0 && <div>Khách đưa <span className="num">{fmt(cash)}</span>{r.change > 0 && <> · <b>thối <span className="num text-[20px]">{fmt(r.change)}đ</span></b></>}</div>}
      {r.pay.ck > 0 && <div className="alert warn !block">Chuyển khoản <b className="num">{fmt(r.pay.ck)}đ</b>: xem điện thoại nhận tiền trước khi giao hàng.</div>}
      {r.pay.debt > 0 && <div>Ghi nợ <b className="num">{fmt(r.pay.debt)}đ</b></div>}
      <div className="alert !block !border-line">Có mạng lại, bill tự nhận số hoá đơn chính thức. Số tạm vẫn tìm được.</div>
    </div>{v && <SeeBill r={r} toast={toast} onClose={() => setV(false)} />}</Modal>;
}

/* OFF-2: gõ mật khẩu xem vốn (máy Chủ chỉ định, đang vào bằng mã mất kết nối) */
export function VonBox() {
  const s = useOff(); return s.vonAsk ? <VonAsk at={s.meta?.at ?? 0} /> : null;
}
function VonAsk({ at }: { at: number }) {
  const [pw, setPw] = useState(''), [show, setShow] = useState(false), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [lk, setLk] = useState<Lock>({ n: 0, until: 0 }), inp = useRef<HTMLInputElement>(null);
  const wait = lk.until - Date.now(), close = () => vonAsk(false);
  useNow(wait > 0, 1000);
  useEffect(() => { void lockGet('vlock').then(setLk); }, []);
  const go = async () => {
    if (!pw || busy || wait > 0) return;
    setBusy(true); setMsg('');
    try { const l = await tryVon(pw); if (!l) return; setLk(l); setMsg(l.until > Date.now() ? '' : `Mật khẩu không đúng · còn ${5 - l.n} lần`); } catch (e) { setMsg('Không mở được: ' + (e instanceof Error ? e.message : String(e))); }
    setPw(''); setBusy(false); setTimeout(() => inp.current?.focus());
  };
  return <Modal ovl fit sheet size="sm" title="Xem giá vốn khi mất kết nối" onClose={close} footer={<>
    <button className="btn min-h-11" onClick={close}>Huỷ</button>
    <button className="btn pri min-h-11" data-testid="von-go" disabled={!pw || busy || wait > 0} onClick={() => void go()}>{busy ? 'Đang mở…' : 'Xem giá vốn'}</button></>}>
    <form className="flex flex-col gap-2 text-[13px]" data-testid="von-box" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <p className="m-0">Vốn lấy lúc <b>{whenAt(at)}</b>. Mở xong tự ẩn sau 5 phút, hoặc khi khoá máy.</p>
      <label className="lbl !m-0" htmlFor="von-pw">Mật khẩu xem vốn</label>
      <div className="flex gap-2"><input ref={inp} id="von-pw" autoFocus className="fld !h-12 flex-1 min-w-0 !text-[16px]" type={show ? 'text' : 'password'} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={100} disabled={busy || wait > 0} value={pw} aria-describedby="von-msg" aria-invalid={!!msg} onChange={(e) => setPw(e.target.value)} />
        <button type="button" className="btn min-h-12" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Che' : 'Hiện'}</button></div>
      <div id="von-msg" role="alert" className={`min-h-5 font-semibold ${msg || wait > 0 ? 'text-danger' : ''}`}>{wait > 0 ? `Sai ${lk.n} lần. Thử lại sau ${Math.floor(wait / 6e4)}:${String(Math.floor(wait / 1000) % 60).padStart(2, '0')}` : msg}</div>
      <p className="m-0 text-muted">Không phải PIN, không phải mã mất kết nối. Quên: có mạng thì Chủ đặt lại.</p>
    </form></Modal>;
}

/* dải trên thanh dưới (< 1024px); cao thêm thì lưới chừa chỗ (PosPage) */
export const useOffBar = () => { const s = useOff(), ph = useMq('(max-width: 1023px)'); return ph && !!chipOf(s); };
/* tồn lấy lúc nào, chỉ khi mất kết nối */
export const StAt = () => { const s = useOff(); return isOff(s) ? <span data-testid="st-at"> lúc {whenAt(s.meta!.at)}</span> : null; };

/* màn cần máy chủ: đang mở sẵn thì không che (đang gõ dở); chuyển sang màn khác lúc mất kết nối mới hiện. Có máy chủ lại là tự mở */
export function NeedSrv({ hash, children }: { hash: string; children: ReactNode }) {
  const s = useOff(), base = hash.split('?')[0].replace(/^#?\/?/, ''), ok = useRef(base), h1 = useRef<HTMLHeadingElement>(null);
  const block = !!base && (s.mode || (isOff(s) && base !== ok.current));
  if (!block) ok.current = base;
  useEffect(() => { if (block) h1.current?.focus(); }, [block]);
  if (!block) return <>{children}</>;
  return <div className="h-dvh overflow-auto grid place-items-center p-4"><div className="w-full max-w-md rounded-xl border border-line bg-surface p-5 flex flex-col gap-3" data-testid="need-srv">
    <h1 ref={h1} tabIndex={-1} className="m-0 text-[17px] font-bold flex items-center gap-2"><WifiOff className="size-5" aria-hidden />Màn này cần máy chủ</h1>
    <p className="m-0">Đang mất kết nối{s.since ? ` từ ${hm(s.since)}` : ''}. {s.mode ? 'Có máy chủ lại, đăng nhập bằng PIN là mở được.' : 'Có máy chủ lại là màn này tự mở.'}</p>
    <p className="m-0 text-muted">Dùng được lúc này: Bán hàng{offBan(s) ? '' : ' (tìm hàng, quét mã, xem giá)'}.</p>
    <a className="btn pri min-h-11 self-start" href="#/">Về Bán hàng</a></div></div>;
}

/* ---------- màn đăng nhập khi không tới được máy chủ ---------- */
export function OffLogin({ shop, onTry, onIn }: { shop: string; onTry: () => void; onIn: (p: { id: number; name: string }) => Promise<void> }) {
  const s = useOff(), m = s.meta, [who, setWho] = useState<number | ''>(() => { const l = Number(localStorage.getItem('spos.off.who') || 0); return m?.people.find((x) => x.id === l)?.id ?? m?.people[0]?.id ?? ''; });
  const [code, setCode] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [lk, setLk] = useState<Lock>({ n: 0, until: 0 }), inp = useRef<HTMLInputElement>(null), [box, setBox] = useState(false);
  const old = !!m && leftMs(m.at) <= 0, wait = lk.until - Date.now();
  useNow(wait > 0, 1000);
  useEffect(() => { void lockGet().then(setLk); inp.current?.focus(); }, []);
  const go = async (v: string) => {
    const p = m?.people.find((x) => x.id === who);
    if (!p || busy || v.length !== 6) return;
    setBusy(true); setMsg('');
    try {
      const l = await tryCode(v);
      if (!l) { try { localStorage.setItem('spos.off.who', String(p.id)); } catch { /* riêng tư */ } await onIn(p); return; }
      setLk(l); setMsg(l.until > Date.now() ? '' : `Mã không đúng · còn ${5 - l.n} lần`);
    } catch (e) { setMsg('Không mở được dữ liệu trên máy: ' + (e instanceof Error ? e.message : String(e))); }
    setCode(''); setBusy(false); setTimeout(() => inp.current?.focus());
  };
  const retry = <button type="button" className={`btn min-h-11 w-full ${m && !old ? '' : 'pri'}`} data-testid="off-retry" onClick={onTry}>Thử nối lại máy chủ</button>;
  return <div className="mx-auto w-full max-w-[420px] flex flex-col gap-3" data-testid="off-login" data-k={!m ? 'tat' : old ? 'cu' : wait > 0 ? 'sai' : 'vao'}>
    {s.dev && <p className="m-0 text-center font-semibold">{shop ? shop + ' · ' : ''}Máy T{s.dev.no} · {s.dev.name}</p>}
    {!m ? <div className="alert bad !block" data-testid="down"><b>Không kết nối được máy chủ trong tiệm.</b><br />Kiểm tra máy chủ (mini PC) đã bật và cùng mạng Wi-Fi / LAN. Mất Internet vẫn đăng nhập được.<br />Máy này chưa bật bán khi mất kết nối. Khi có mạng, Chủ bật ở Hệ thống › Bán khi mất kết nối.</div>
      : old ? <div className="alert bad !block"><b>Dữ liệu trên máy đã quá 3 ngày, tạm ngừng dùng.</b><br />Lấy lần cuối {whenAt(m.at)}. Giá có thể đã đổi. Nối lại máy chủ một lần là dùng được ngay.</div>
      : <>
        <div className="alert warn !block"><b>Không nối được máy chủ.</b> {offBan(s) ? 'Vẫn bán hàng được' : 'Vẫn xem được hàng và giá'} bằng mã mất kết nối. Dữ liệu lấy lúc {whenAt(m.at)}.</div>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void go(code); }}>
          <label className="lbl !m-0" htmlFor="off-who">Người bán<select id="off-who" className="fld !h-12 mt-1 !text-[16px]" value={who} onChange={(e) => setWho(Number(e.target.value))}>{m.people.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <label className="lbl !m-0" htmlFor="off-code">Mã mất kết nối (6 số, Chủ đã báo)<input ref={inp} id="off-code" className="fld !h-12 mt-1 text-center !text-[20px] tracking-[.4em]" type="password" inputMode="numeric" autoComplete="off" maxLength={6} disabled={busy || wait > 0}
            value={code} aria-describedby="off-msg" aria-invalid={!!msg} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(v); if (v.length === 6) void go(v); }} /></label>
          <div id="off-msg" role="alert" className={`min-h-5 text-center font-semibold ${msg || wait > 0 ? 'text-danger' : ''}`}>{busy ? 'Đang mở…' : wait > 0 ? `Sai mã ${lk.n} lần. Thử lại sau ${Math.floor(wait / 6e4)}:${String(Math.floor(wait / 1000) % 60).padStart(2, '0')}` : msg}</div>
          <button className="btn pri min-h-12 w-full" disabled={busy || wait > 0 || code.length !== 6}>Vào bán hàng</button>
        </form></>}
    {retry}
    {s.q.length > 0 && <button type="button" className="btn min-h-11 w-full" data-testid="off-wait" onClick={() => setBox(true)}>{s.q.length} {s.q.some((b) => b.kind) ? 'việc' : 'bill'} chờ gửi trên máy này · xem</button>}
    {box && <OffBox see={false} onClose={() => setBox(false)} />}
    {m && !old && <p className="m-0 text-[12px] text-muted text-center">Đây không phải PIN của bạn. Quên mã: hỏi Chủ.</p>}
  </div>;
}
