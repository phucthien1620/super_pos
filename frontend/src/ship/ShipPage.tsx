/* Giao nhận (DUYỆT WIREFRAME Giao nhận, "đồng ý GN-1…GN-4"; wireframe giao-nhan.html, #/giao-nhan). Máy chủ: sales/ship.py.
   4 cột Chờ giao → Đang giao → Đã giao · chờ nộp tiền → Xong (điện thoại: tab) · phiếu: người giao → Bắt đầu giao (Alt+B) → Đã giao (Alt+D, thu khác số cần lý do) / thất bại
   · Tiền đang ở người giao → Nộp tiền (Chủ / Người nhà) → Sổ quỹ. Phím: / tìm (còn 1 phiếu Enter = mở) · ↑↓ trong cột · ←→ cột kế có phiếu · Enter mở.
   Giao nhận v2 (DUYỆT WIREFRAME 2026-10-31, "đồng ý GN-C1…C6"): GN2-1 Khách chuyển khoản (Alt+K) → QR, chờ Chủ / Người nhà xác nhận · GN2-2 thu thiếu:
   Khách nợ / Lý do khác (máy chủ đòi duyệt thì hỏi PIN) · GN2-3 SĐT người giao · GN2-4 Sửa đơn (Chờ giao) / Khách trả lại (Đang giao) · GN2-5 Xem HĐ (Alt+H). */
import { nb } from '../lib/nb';
import { DUE, dueMin, dueTxt, whenTxt } from '../lib/when';
import { WhenBox } from '../ui/WhenBox';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Menu, Phone, ShoppingCart } from 'lucide-react';
import { xeWaits } from '../lib/pur';
import { xeLine } from '../pos/RemModal';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { api, ApiErr, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import { match } from '../lib/search';
import { InvModal } from '../pos/HistModal';
import { banks } from '../pos/PayModal';
import { codTot, feeIn, shipParties } from '../pos/prdocs';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { KeysBtn, usePageKeys } from '../ui/Keys';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { PrintModal, type PrintDoc } from '../ui/Print';
import { qrSvg, vietqr } from '../lib/vietqr';

type St = 'cho' | 'dang' | 'nop' | 'xong' | 'tl' | 'huy'; /* GY-C4: tl khách tự lấy · huy đã huỷ (cùng cột Xong) */
type Col = 'cho' | 'dang' | 'nop' | 'xong';
const colOf = (st: St): Col => (st === 'tl' || st === 'huy' ? 'xong' : st);
export interface Ship { no: string; hd: string; src: string; name: string; phone: string; addr: string; zone: string; note: string; when: string; how: 'giao' | 'xe';
  fee: number; feeBy: string; cod: number; got: number | null; why: string; fail: boolean; st: St; drv: string; drvName: string; drvPhone?: string; xfee: number; nop: string; at: string; n: number;
  ckw?: number; ck?: number; debt?: number; ret?: Record<string, number>; more?: string[]; need?: number; walk?: boolean; paid?: number;
  log: { st: string; at: string; by: string; do?: string; from?: string; to?: string }[];
  lines: { k?: string; name: string; qty: number; unit: string; price?: number; note?: string /* GC-1 ghi chú dòng chọn in phiếu giao */ }[]; hdNote?: string /* GC-1C3 */ }
export interface Drv { id: string; name: string; kind: 'nv' | 'xe' | 'nx' /* MH-6 nhà xe / chành (dùng chung Trả NCC) */; phone?: string; ben?: string; tuyen?: string }
type State = { ships: Ship[]; drivers: Drv[] };
const COLS: [Col, string][] = [['cho', 'Chờ giao'], ['dang', 'Đang giao'], ['nop', 'Đã giao · chờ nộp tiền'], ['xong', 'Xong']];
const ZONES = ['Nội ô', 'Xã lân cận', 'Huyện khác'];
const msg = (e: unknown) => (e instanceof ApiErr || e instanceof Error ? e.message : String(e));
const hm = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
/* GN-5: phiếu giao có thể 2 số "số 1 · số 2" → mỗi số một liên kết gọi */
const Tel = ({ ph }: { ph?: string }) => (ph ? <>{ph.split(' · ').map((n, i) => <span key={i}>{i > 0 && ' · '}<a href={'tel:' + n.replace(/\s/g, '')} onClick={(e) => e.stopPropagation()} className="underline whitespace-nowrap" data-testid="tel">{n}</a></span>)}</> : null);
const nRet = (s: Ship) => Object.values(s.ret ?? {}).filter((q) => q > 0).length;

export function ShipPage() {
  const pos = usePos(), mgr = pos.role !== 'nv', qc = useQueryClient(), [drawer, setDrawer] = useState(false);
  const [q, setQ] = useState(''), [fd, setFd] = useState(''), [fz, setFz] = useState(''), [days, setDays] = useState(1), [tab, setTab] = useState<Col>('cho'), [xf, setXf] = useState<'' | 'tl' | 'huy'>('');
  const [cur, setCur] = useState(() => /[?&]pg=([\w-]+)/.exec(location.hash)?.[1] ?? ''), [nop, setNop] = useState(''); /* GP-2/3: #/giao-nhan?pg=PG… mở thẳng phiếu */
  useEffect(() => { if (/[?&]pg=/.test(location.hash)) history.replaceState(null, '', '#/giao-nhan'); }, []);
  const sq = useQuery({ queryKey: ['ships', days], queryFn: () => api.get<State>('sales/ships?days=' + days), refetchInterval: 15_000, enabled: !MOCK });
  const set = (s: State) => qc.setQueryData(['ships', days], s);
  usePageKeys([['/', 'Ô tìm phiếu giao (còn 1 phiếu: Enter mở)'], ['↑ ↓ · ← →', 'Đi giữa các thẻ (← → sang cột kế có phiếu)'], ['Enter', 'Mở phiếu'], ['Alt+B · Alt+D', 'Trong phiếu: Bắt đầu giao · Đã giao'], ['Alt+K · Alt+H', 'Trong phiếu: Khách chuyển khoản · Xem HĐ']]);
  const shell = (c: React.ReactNode) => <div className="flex flex-col h-dvh">
    <header className="flex items-center gap-2 h-12 px-2.5 bg-surface border-b border-line flex-none">
      <button className="btn ghost ib" onClick={() => setDrawer(true)} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
      <span className="grid place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold">SP</span><b className="text-[13px]">Giao nhận</b><span className="flex-1" />
      <a className="btn" href="#/"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a></header>
    <main className="flex-1 min-h-0 overflow-auto">{c}</main><Drawer open={drawer} onClose={() => setDrawer(false)} /></div>;
  /* phím: / về ô tìm (ngoài ô nhập) · mũi tên giữa thẻ */
  useEffect(() => {
    const k = (e: globalThis.KeyboardEvent) => {
      if (document.querySelector('[data-modal]') || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
      if (e.key === '/' && !typing) { e.preventDefault(); document.getElementById('gn-q')?.focus(); return; }
      if (!/^Arrow/.test(e.key) || typing) return;
      const c = t.closest?.('[data-pg]') as HTMLElement | null, vis = (x: Element) => (x as HTMLElement).offsetParent !== null;
      if (!c) { const f = [...document.querySelectorAll('[data-pg]')].find(vis) as HTMLElement | undefined; if (f) { e.preventDefault(); f.focus(); } return; }
      e.preventDefault();
      const col = c.closest('[data-col]')!, cs = [...col.querySelectorAll('[data-pg]')] as HTMLElement[], i = cs.indexOf(c);
      if (e.key === 'ArrowDown') cs[i + 1]?.focus(); else if (e.key === 'ArrowUp') cs[i - 1]?.focus();
      else { const all = [...document.querySelectorAll('[data-col]')], d = e.key === 'ArrowRight' ? 1 : -1;
        for (let j = all.indexOf(col) + d; all[j]; j += d) { const tc = [...all[j].querySelectorAll('[data-pg]')] as HTMLElement[]; if (tc.length && vis(tc[0])) { tc[Math.min(i, tc.length - 1)].focus(); break; } } }
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, []);
  if (MOCK) return shell(<p className="m-3 border-2 border-line rounded-lg p-3" data-testid="gn-mock">Bản dữ liệu giả: Giao nhận (phiếu giao, nộp tiền COD vào Sổ quỹ) cần máy chủ (chạy bản thật).</p>);
  const S = sq.data, drivers = S?.drivers ?? [];
  const list = (S?.ships ?? []).filter((s) => (!q.trim() || match(q, `${s.no} ${s.src} ${s.name} ${s.phone} ${s.phone.replace(/\s/g, '')} ${s.addr}`)) && (!fd || s.drv === fd) && (!fz || s.zone === fz));
  const by = (c: Col) => list.filter((s) => colOf(s.st) === c && (c !== 'xong' || !xf || s.st === xf)); /* GY-C4: cột Xong lọc Khách tự lấy / Đã huỷ */
  /* chỉ tiền mặt đã thu (CK đã vào tài khoản lúc Chủ / Người nhà xác nhận) · phí xe ngoài · hàng khách trả lại mang về */
  const owe = drivers.map((d) => { const ps = (S?.ships ?? []).filter((s) => s.drv === d.id && s.st === 'nop'); return { d, ps, cod: ps.reduce((a, s) => a + (s.got ?? 0), 0), xf: ps.reduce((a, s) => a + s.xfee, 0), rt: ps.reduce((a, s) => a + nRet(s), 0) }; }).filter((x) => x.ps.length);
  const qKey = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key !== 'Enter') return; e.preventDefault(); if (list.length === 1) { setTab(colOf(list[0].st)); setCur(list[0].no); } else (document.querySelector('[data-pg]') as HTMLElement | null)?.focus(); };
  const one = S?.ships.find((s) => s.no === cur);
  useEffect(() => { if (one) setTab(colOf(one.st)); }, [one?.no]); // eslint-disable-line react-hooks/exhaustive-deps
  return shell(<div className="p-2.5 flex flex-col gap-2 max-w-[1400px] mx-auto">
    <div className="flex flex-wrap gap-1.5 items-center">
      <input id="gn-q" className="fld flex-[2_1_220px]" placeholder="Tìm: số PG, số HĐ, khách, SĐT, địa chỉ… ( / )" aria-label="Tìm phiếu giao" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={qKey} />
      <select id="gn-drv" className="fld flex-[1_1_150px]" aria-label="Lọc người giao" value={fd} onChange={(e) => setFd(e.target.value)}><option value="">Mọi người giao</option>{drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      <select id="gn-zone" className="fld flex-[1_1_130px]" aria-label="Lọc khu" value={fz} onChange={(e) => setFz(e.target.value)}><option value="">Mọi khu</option>{ZONES.map((z) => <option key={z}>{z}</option>)}</select>
      <select id="gn-day" className="fld flex-[1_1_120px]" aria-label="Phiếu đã xong trong" value={days} onChange={(e) => setDays(+e.target.value)}><option value={1}>Hôm nay</option><option value={2}>Hôm qua</option><option value={7}>7 ngày</option></select>
    </div>
    {xeWaits(pos.pur).length > 0 && <section className="rounded-xl border border-line bg-surface px-2 py-1.5" data-testid="gn-xe" aria-label="Ghé lấy ở nhà xe">{/* MH-7: tiện đường ghé lấy hàng NCC gửi xe */}
      <h2 className="text-[13.5px] font-bold m-0">Ghé lấy ở nhà xe <span className="num">{xeWaits(pos.pur).length}</span></h2>
      {xeWaits(pos.pur).map((o) => <div key={o.no} data-xe={o.no} className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line first-of-type:border-0 py-1.5 text-[12.5px]">
        <span className="flex-1 min-w-[180px]"><b>{o.xe!.xeName}</b> · {xeLine(o, pos.pur, mgr)} · <span className="whitespace-nowrap">{o.no}</span></span>
        <span className="flex gap-1.5 flex-none">{o.xe!.xePhone && <a className="btn sm" href={'tel:' + o.xe!.xePhone.replace(/\s/g, '')}><Phone />Gọi</a>}
          <a className="btn sm pri" data-testid="gn-xe-lay" href={`#/mua-hang?no=${o.no}&lay=1`}>Đã lấy</a></span></div>)}
    </section>}
    {sq.isError && <p className="alert bad m-0">Chưa tải được phiếu giao: {msg(sq.error)}</p>}
    <div className="flex gap-1 flex-wrap lg:hidden" role="tablist" data-testid="gn-tabs">{COLS.map(([k, n]) => <button key={k} role="tab" data-tab={k} aria-selected={tab === k} className={`btn sm ${tab === k ? 'pri' : ''}`} onClick={() => setTab(k)}>{n} {by(k).length}</button>)}</div>
    <div className="grid lg:grid-cols-4 gap-2 items-start">{COLS.map(([k, n]) => <section key={k} data-col={k} aria-label={n} className={`rounded-xl border border-line bg-surface p-2 min-w-0 ${tab === k ? '' : 'max-lg:hidden'}`}>
      <h2 className="flex justify-between text-[13.5px] font-bold m-0 mb-1.5"><span>{n}</span><span className="num">{by(k).length}</span></h2>
      {k === 'xong' && <div className="flex flex-wrap gap-1 mb-1.5" role="radiogroup" aria-label="Lọc cột Xong" data-testid="gn-xf">{([['', 'Tất cả'], ['tl', 'Khách tự lấy'], ['huy', 'Đã huỷ']] as const).map(([v, t]) =>
        <button key={v} role="radio" aria-checked={xf === v} data-v={v} className={`btn sm whitespace-nowrap ${xf === v ? 'pri' : ''}`} onClick={() => setXf(v)}>{t}</button>)}</div>}
      {by(k).map((s) => <button key={s.no} data-pg={s.no} className="block w-full text-left rounded-lg border border-line bg-surface hover:bg-surface-2 p-2 mb-1.5 cursor-pointer text-[12.5px]" onClick={() => setCur(s.no)}>
        <b className="text-[12px]">{s.no}</b> <span className="text-muted text-[11.5px]">· {s.src}{s.more?.length ? ' + ' + s.more.join(', ') : ''}</span>{s.how === 'xe' && <span className="tag ml-1">Gửi xe</span>}{s.fail && <span className="tag bad ml-1">Thất bại</span>}{s.st === 'tl' && <span className="tag ml-1" data-st>Khách tự lấy</span>}{s.st === 'huy' && <span className="tag bad ml-1" data-st>Đã huỷ</span>}
        {!!s.ckw && <span className="tag warn ml-1" data-testid="f-ckw">Chờ xác nhận CK</span>}{!!s.ck && <span className="tag ok ml-1">CK {fmt(s.ck)}đ ✓</span>}{!!s.debt && <span className="tag ml-1">Khách nợ {fmt(s.debt)}đ</span>}{nRet(s) > 0 && <span className="tag ml-1">Trả lại {nRet(s)} món</span>}<Due s={s} />
        <span className="block"><b>{s.name}</b>{s.phone && <> · <Tel ph={s.phone} /></>}</span>
        <span className="block">{s.addr || '—'}{s.zone && ' · ' + s.zone}</span>
        <span className="block text-[11.5px] text-muted">{s.n} món · {s.st === 'tl' ? 'giao tại quầy' : s.st === 'huy' ? 'đơn đã huỷ' : s.cod ? <><b className="text-fg">thu {fmt(s.need ?? s.cod)}đ</b>{feeIn(s.fee, s.feeBy) ? ` (gồm phí ${fmt(s.fee)})` : ''}</> : 'không thu tiền'}{s.fee && !feeIn(s.fee, s.feeBy) ? ` · phí ${fmt(s.fee)}đ cửa hàng chịu` : ''}</span>
        <span className="block text-[11.5px] text-muted" data-testid="c-drv">{s.drvName ? <>Người giao: {s.drvName}{s.drvPhone && <> · <Tel ph={s.drvPhone} /></>}</> : 'Chưa chọn người giao'} · {nb(s.when ? 'hẹn ' + whenTxt(s.when) : 'lập ' + hm(s.at))}{s.note && ' · ' + s.note}</span>
        {s.why && <span className="block text-[11.5px] text-muted">{s.why}</span>}</button>)}
      {!by(k).length && <p className="text-[12px] text-muted m-0">Không có phiếu.</p>}
    </section>)}</div>
    <section className="rounded-xl border border-line bg-surface p-2.5" aria-label="Tiền đang ở người giao" data-testid="gn-owe"><h2 className="text-[14px] font-bold m-0 mb-1.5">Tiền đang ở người giao</h2>
      {owe.length ? <div className="overflow-x-auto"><table className="w-full text-[12.5px]"><thead><tr className="text-left text-[11.5px] text-muted"><th className="py-1 font-medium">Người giao</th><th className="text-right font-medium">Tiền mặt đã thu, chưa nộp</th><th className="text-right font-medium">Phí xe chưa trả</th><th className="font-medium px-2">Hàng mang về</th><th className="font-medium px-2">Phiếu</th><th /></tr></thead>
        <tbody>{owe.map((x) => <tr key={x.d.id} data-drv={x.d.id} className="border-t border-line"><td className="py-1"><b>{x.d.name}</b>{x.d.kind === 'xe' && <span className="text-[11.5px] text-muted"> · xe ngoài</span>}</td>
          <td className="text-right num">{fmt(x.cod)}đ</td><td className="text-right num">{x.xf ? fmt(x.xf) + 'đ' : '—'}</td><td className="px-2 text-[11.5px]">{x.rt ? x.rt + ' món' : '—'}</td><td className="px-2 text-[11.5px] text-muted">{x.ps.map((s) => s.no).join(', ')}</td>
          <td className="text-right">{mgr ? <button className="btn sm pri" data-nop={x.d.id} onClick={() => setNop(x.d.id)}>Nộp tiền</button> : <span className="text-[11.5px] text-muted">Chủ / Người nhà nhận tiền</span>}</td></tr>)}</tbody></table></div>
        : <p className="text-[12px] text-muted m-0" data-testid="gn-owe-none">Không còn tiền nằm ở người giao.</p>}
    </section>
    {one && <PgModal s={one} drivers={drivers} onClose={() => setCur('')} onState={(x, t) => { set(x); setCur(''); pos.toast(t); }} onData={set} />}
    {nop && <NopModal x={owe.find((o) => o.d.id === nop)!} onClose={() => setNop('')} onDone={(x, t) => { set(x); setNop(''); pos.toast(t); }} />}
  </div>);
}

/* GH-1: nhãn Còn / Trễ n phút trên thẻ phiếu chưa giao xong, hiện từ DUE phút trước giờ hẹn */
function Due({ s }: { s: Ship }) {
  const m = s.st === 'cho' || s.st === 'dang' ? dueMin(s.when) : null;
  return m != null && m <= DUE ? <span className={`tag ml-1 ${m < 0 ? 'bad' : 'warn'}`} data-testid="f-due">{dueTxt(m)}</span> : null;
}
/* GH-1 Đổi hẹn: lần đổi gần nhất "đổi từ 09:30 · Chủ · 10:05" */
const wlog = (s: Ship) => { const e = [...s.log].reverse().find((x) => x.do === 'when'); return e ? `đổi từ ${whenTxt(e.from) || 'chưa hẹn'} · ${e.by} · ${hm(e.at)}` : ''; };

/* GY-C4 (gop-y-1.html phần 5): phiếu Chờ giao — khách tự lấy (gỡ phí giao, thu phần còn / ghi nợ / hoàn phí đã trả) · huỷ đơn (lý do, hàng về kho, hoàn đã trả;
   nhân viên ngoài: máy chủ đòi PIN Chủ / Người nhà → hộp PIN như mọi thao tác cần duyệt) */
function GyModal({ s, k, busy, err, onClose, onGo }: { s: Ship; k: 'tl' | 'huy'; busy: boolean; err: string; onClose: () => void; onGo: (b: Record<string, unknown>, t: string) => void }) {
  const nv = usePos().role === 'nv', fee = s.feeBy === 'Khách' ? s.fee : 0, left = (s.need ?? s.cod) - fee, paid = s.paid ?? 0;
  const [pay, setPay] = useState<'cash' | 'ck' | 'debt'>('cash'), [why, setWhy] = useState(''), [how, setHow] = useState<'Tiền mặt' | 'CK'>('Tiền mặt'), [e2, setE2] = useState('');
  const radio = <T extends string>(v: T, set: (x: T) => void, o: [T, string][], lb: string, id: string) => <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px]" role="radiogroup" aria-label={lb} data-testid={id}>
    {o.map(([x, t]) => <label key={x} className="inline-flex items-center gap-1.5 whitespace-nowrap"><input type="radio" name={id} data-v={x} checked={v === x} onChange={() => set(x)} />{t}</label>)}</div>;
  const ok = () => {
    if (k === 'tl') { const p = left < 0 && pay === 'debt' ? 'cash' : pay;
      onGo({ do: 'tl', pay: p }, `${s.no}: khách tự lấy${fee ? ' · đã gỡ phí giao' : ''}${left > 0 ? (p === 'debt' ? ` · ghi nợ ${fmt(left)}đ` : ` · đã thu ${fmt(left)}đ`) : left < 0 ? ` · đã hoàn ${fmt(-left)}đ` : ''} · ghi nhật ký`); return; }
    if (!why.trim()) { setE2('Ghi lý do huỷ đơn'); document.getElementById('gy-why')?.focus(); return; }
    onGo({ do: 'huy', why: why.trim(), how }, `${s.hd}: đã huỷ · hàng về kho${paid ? ` · đã hoàn ${fmt(paid)}đ ${how}` : ''} · ghi nhật ký`);
  };
  return <Modal size="sm" title={k === 'tl' ? 'Khách tự lấy · không giao' : 'Huỷ đơn ' + s.hd} onClose={onClose}
    footer={<>{(e2 || err) && <span className="mr-auto text-[12.5px] text-danger" role="alert" data-testid="gy-err">{e2 || err}</span>}
      <button className="btn" onClick={onClose}>Quay lại</button><button className="btn pri" id="gy-ok" data-save disabled={busy} onClick={ok}>{k === 'tl' ? 'XÁC NHẬN' : 'HUỶ ĐƠN'}</button></>}>
    <div className="flex flex-col gap-2 text-[13px]">
      {k === 'tl' ? <>
        <p className="m-0 text-[12.5px] text-muted">{fee ? <>Gỡ phí giao <b className="num text-fg">{fmt(fee)}đ</b> khỏi {s.hd} (HĐ in lại có dòng "Bỏ phí giao"). </> : 'Phí giao do cửa hàng chịu: không gỡ gì. '}Phiếu → Xong · khách tự lấy, hàng giao tại quầy.</p>
        {left > 0 && <><p className="m-0">Khách còn phải trả: <b className="num" data-testid="gy-need">{fmt(left)}đ</b></p>
          {radio(pay, setPay, [['cash', 'Thu tiền mặt'], ['ck', 'Thu chuyển khoản'], ['debt', 'Ghi nợ']], 'Thu phần còn', 'gy-pay')}
          {pay === 'debt' && s.walk && <p className="m-0 text-[11.5px] text-muted">Khách mua nhanh ghi nợ: cần duyệt (như thu thiếu khi giao).</p>}</>}
        {left < 0 && <div className="alert warn flex-col !items-start gap-1.5" data-testid="gy-refund"><span>Khách đã trả cả phí giao: hoàn lại <b className="num">{fmt(-left)}đ</b></span>
          {radio(pay === 'debt' ? 'cash' : pay, setPay, [['cash', 'Tiền mặt'], ['ck', 'Chuyển khoản']], 'Hoàn bằng', 'gy-pay')}</div>}
        {left === 0 && <p className="m-0 text-[12.5px]">Không còn tiền phải thu.</p>}
      </> : <>
        <p className="m-0 text-[12.5px] text-muted">Toàn bộ hàng về kho (phiếu trả) · phiếu → Đã huỷ · phần ghi nợ của HĐ tự gạch · COD chưa thu thì thôi · ghi nhật ký.</p>
        {paid > 0 ? <div className="alert warn flex-col !items-start gap-1.5" data-testid="gy-refund"><span>Hoàn tiền khách đã trả <b className="num">{fmt(paid)}đ</b></span>
          {radio(how, setHow, [['Tiền mặt', 'Tiền mặt'], ['CK', 'Chuyển khoản']], 'Hoàn bằng', 'gy-how')}</div> : <p className="m-0 text-[12.5px]">Khách chưa trả tiền: không cần hoàn.</p>}
        <div><label className="lbl" htmlFor="gy-why">Lý do huỷ (bắt buộc)</label><input id="gy-why" className="fld" autoFocus placeholder="VD: khách đổi ý, mua nơi khác" value={why} onChange={(e) => { setWhy(e.target.value); setE2(''); }} /></div>
        {nv && <p className="m-0 text-[11.5px] text-muted">Nhân viên ngoài: cần PIN Chủ / Người nhà.</p>}
      </>}
    </div>
  </Modal>;
}

function PgModal({ s, drivers, onClose, onState, onData }: { s: Ship; drivers: Drv[]; onClose: () => void; onState: (x: State, t: string) => void; onData: (x: State) => void }) {
  const pos = usePos(), [drv, setDrv] = useState(s.drv), [xfee, setXfee] = useState<number | null>(s.xfee || s.fee || null), [why, setWhy] = useState('');
  const [nx, setNx] = useState<{ name: string; phone: string; plate: string; kind: 'xe' | 'nx'; ben: string; tuyen: string } | null>(null), [prt, setPrt] = useState<PrintDoc | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const [wEd, setWEd] = useState<string | null>(null), [gy, setGy] = useState<'' | 'tl' | 'huy'>(''); /* GY-C4 */
  const [ret, setRet] = useState<Record<string, number>>(s.ret ?? {}), [short, setShort] = useState<'' | 'no' | 'khac'>(''), [hd, setHd] = useState(false), [ckA, setCkA] = useState<number | null>(null);
  const isX = ['xe', 'nx'].includes(drivers.find((d) => d.id === drv)?.kind ?? ''), /* MH-6: nhà xe cũng có phí trả */ ck = s.ck ?? 0, ckw = s.ckw ?? 0;
  /* GN2-4: khách trả lại → số cần thu giảm (máy chủ tính lại cùng luật) */
  const retVal = s.lines.reduce((a, l) => a + Math.round((l.price ?? 0) * (ret[l.k ?? ''] ?? 0)), 0), nd = Math.max(0, s.cod - retVal);
  const [got, setGot] = useState<number | null>(Math.max(0, nd - ck - ckw));
  useEffect(() => { setGot(Math.max(0, nd - ck - ckw)); }, [nd, ck, ckw]);
  const sh = nd - ck - (got ?? 0);
  /* GN-7 (DUYỆT WIREFRAME cn-gn7.html; "đồng ý GN-7"): Chủ / Người nhà bấm Đã giao có ô "Người giao nộp tiền luôn" (tick sẵn) → một lần ghi đã giao + phiếu thu
     chỉ phiếu này → Xong; xe ngoài có phí: nộp đủ / trừ phí như hộp Nộp tiền; hàng trả lại: phiếu trả hàng. Nhân viên: không có ô (tiền chờ Chủ / Người nhà nhận). */
  const mgr = pos.role !== 'nv', retN = Object.values(ret).some((q) => q > 0), canNop = mgr && ((got ?? 0) > 0 || s.xfee > 0 || retN);
  const [nopOn, setNopOn] = useState(true), [nopHow, setNopHow] = useState<'du' | 'tru'>('du'), [nopAcc, setNopAcc] = useState('tm');
  const go = async (body: Record<string, unknown>, t: string, keep = false) => {
    setErr(''); setBusy(true);
    try { const r = await api.post<State>('sales/ships', { no: s.no, ...body }); if (keep) { onData(r); pos.toast(t); } else onState(r, t); }
    catch (e) { if (e instanceof ApiErr && e.code === 'need_approval') pos.askPin(e.message, (tok) => void go({ ...body, appr: tok }, t, keep)); else setErr(msg(e)); } /* GN2-2: máy chủ đòi duyệt → PIN */
    finally { setBusy(false); }
  };
  const start = () => (drv ? go({ do: 'start', drv, xfee: isX ? xfee ?? 0 : 0 }, `${s.no}: đang giao`) : setErr('Chọn người giao'));
  const done = () => {
    if (ckw) { setErr(`Đang chờ xác nhận CK ${fmt(ckw)}đ: chờ cửa hàng hoặc Huỷ CK`); return; }
    if (sh > 0 && !short) { setErr(`Thu thiếu ${fmt(sh)}đ: chọn Khách nợ hoặc Lý do khác`); return; }
    if (sh > 0 && short === 'khac' && !why.trim()) { setErr('Lý do khác: ghi lý do'); return; }
    const nop = canNop && nopOn, cash = (got ?? 0) - (nopHow === 'tru' ? s.xfee : 0);
    void go({ do: 'done', got: got ?? 0, why, ret, short: sh > 0 ? short : '', ...(nop ? { nop: { how: nopHow, acc: nopAcc } } : {}) },
      `${s.no}: đã giao${ck ? ` · CK ${fmt(ck)}đ đã nhận` : ''}${nop ? ` · ${s.drvName} đã nộp ${fmt(cash)}đ vào ${nopAcc === 'ck' ? 'chuyển khoản' : 'tiền mặt'}${retN ? ' · lập phiếu trả hàng' : ''} → Xong` : got ? ` · đang giữ ${fmt(got)}đ` : ''}${sh > 0 && short === 'no' ? ` · ghi nợ ${fmt(sh)}đ` : ''}`);
  };
  const fail = () => (!why.trim() ? setErr('Ghi lý do giao thất bại') : go({ do: 'fail', why }, `${s.no}: giao thất bại · lập phiếu trả hàng (HĐ ${s.hd}) để nhận hàng về kho`));
  /* GN2-1: khách CK lúc giao → chờ Chủ / Người nhà xác nhận; điện thoại người giao tự cập nhật (trang tải lại mỗi 15 giây) */
  const ckSend = () => { const a = ckA ?? nd - ck; if (!(a > 0)) { setErr('Gõ số tiền khách chuyển'); return; } void go({ do: 'ck', amt: a }, `${s.no}: chờ cửa hàng xác nhận CK ${fmt(a)}đ`, true); setCkA(null); };
  const addX = async () => {
    if (!nx?.name.trim()) { setErr('Gõ tên xe ngoài'); return; }
    try { const r = await api.post<State & { id: string }>('sales/drivers', nx); onData(r); setDrv(r.id); setNx(null); pos.toast(`Đã thêm ${nx.kind === 'nx' ? 'nhà xe' : 'xe ngoài'} ${nx.name}`); } catch (e) { setErr(msg(e)); } /* popup vẫn mở, chọn sẵn xe vừa thêm */
  };
  const dname = s.drvName ? s.drvName + (s.drvPhone ? ' · ' + s.drvPhone : '') : '—';
  const print = () => setPrt({ type: 'Phiếu giao', title: 'PHIẾU GIAO HÀNG', no: s.no, date: new Date(s.at).toLocaleDateString('vi-VN'), def: 'A5', opts: ['store', 'sign'],
    parties: [...shipParties({ name: s.name, phone: s.phone, addr: `${s.addr}${s.zone ? ' (' + s.zone + ')' : ''}`, when: s.when, drv: s.drvName ? dname : '' }), ['Chứng từ', s.src + (s.more?.length ? ' + ' + s.more.join(', ') : '')]],
    cols: [{ k: 'n', t: 'Hàng', main: true }, { k: 'q', t: 'SL', r: true }], lines: s.lines.map((l) => ({ n: l.name, sub: l.note, q: `${l.qty} ${l.unit}` })),
    totals: codTot(s.need ?? s.cod, s.fee, s.feeBy), notes: [s.note, s.hdNote && 'Ghi chú: ' + s.hdNote].filter(Boolean).join(' · ') || undefined, signs: ['Người giao', 'Người nhận'] });
  const key = (e: KeyboardEvent) => {
    if (!e.altKey) return; const k = e.key.toLowerCase();
    if (k === 'b' && s.st === 'cho') { e.preventDefault(); void start(); }
    if (k === 'd' && s.st === 'dang') { e.preventDefault(); done(); }
    if (k === 'k' && s.st === 'dang' && !ckw) { e.preventDefault(); setCkA(nd - ck); }
    if (k === 'h') { e.preventDefault(); setHd(true); }
  };
  const bank = banks().find((b) => b.def) ?? banks()[0];
  return <Modal size="md" title={`${s.no} · ${s.src}${s.how === 'xe' ? ' · gửi xe/chành' : ''}`} onClose={onClose}
    footer={<>{err && <span className="mr-auto text-[12.5px] text-danger" role="alert" data-testid="pg-err">{err}</span>}
      <button className="btn" id="pg-hd" data-k="h" onClick={() => setHd(true)}>Xem HĐ<span className="max-sm:hidden"> · Alt+H</span></button><button className="btn" onClick={print}>In phiếu giao</button>
      {s.st === 'cho' && <><button className="btn" id="pg-tl" disabled={busy} onClick={() => setGy('tl')}>Khách tự lấy · không giao</button><button className="btn" id="pg-huy" disabled={busy} onClick={() => setGy('huy')}>Huỷ đơn</button>
        <button className="btn" id="pg-edit" title="Mở POS: nạp HĐ chế độ đổi hàng (bớt = trả, thêm = bán thêm); lưu xong phiếu này cập nhật hàng + số cần thu" onClick={() => { location.hash = `#/?sua=${s.hd}&pg=${s.no}`; }}>Sửa đơn</button>
        <button className="btn pri" id="pg-start" data-k="b" disabled={busy} onClick={() => void start()}>Bắt đầu giao · Alt+B</button></>}
      {s.st === 'dang' && <><button className="btn" id="pg-fail" disabled={busy} onClick={() => void fail()}>Giao thất bại · Trả lại</button><button className="btn pri" id="pg-ok" data-k="d" disabled={busy} onClick={done}>Đã giao · Alt+D</button></>}</>}>
    <div className="flex flex-col gap-2 text-[13px]" onKeyDown={key}>
      <p className="m-0 text-muted text-[12.5px]">{s.name} · <Tel ph={s.phone} /> · {s.addr}{s.zone && ` (${s.zone})`}</p>
      {(s.st === 'cho' || s.st === 'dang') && <div id="pg-whenbox">{wEd == null
        ? <p className="m-0 text-[12.5px] flex flex-wrap gap-x-2 items-center">Hẹn giao: <b data-testid="pg-at">{whenTxt(s.when) || 'chưa hẹn'}</b><Due s={s} />{wlog(s) && <span className="text-muted text-[11.5px]">{wlog(s)}</span>}
          <button className="btn sm" id="pg-when" onClick={() => setWEd(s.when)}>Đổi hẹn</button></p>
        : <div className="flex flex-col gap-1.5"><WhenBox id="pg-w" w={wEd} on={setWEd} />
          <div className="flex gap-1.5"><button className="btn sm pri" id="pg-wsave" disabled={busy} onClick={() => void go({ do: 'when', when: wEd }, `Đã đổi hẹn ${s.no}: ${whenTxt(s.when) || 'chưa hẹn'} → ${whenTxt(wEd) || 'không hẹn'}`, true).then(() => setWEd(null))}>Lưu hẹn</button><button className="btn sm" onClick={() => setWEd(null)}>Huỷ</button></div></div>}</div>}
      <table className="w-full text-[12.5px]" data-testid="pg-lines"><tbody>{s.lines.map((l, i) => <tr key={i} className="border-t border-line"><td className="py-0.5">{l.name}{l.note && <span className="block text-[11.5px] text-muted" data-testid="pg-lnote">Ghi chú: {l.note}</span>}</td><td className="text-right num">{l.qty} {l.unit}</td></tr>)}</tbody></table>
      {/* GN-6: một số cần thu, phí khách chịu ghi "(gồm phí giao …)"; cửa hàng chịu ghi riêng "không thu khách" */}
      <p className="m-0" data-testid="pg-cod">{s.cod ? <>Cần thu khi giao: <b className="text-[15px] num">{fmt(s.cod)}đ</b>{feeIn(s.fee, s.feeBy) ? ` (gồm phí giao ${fmt(s.fee)}đ)` : ''}</>
        : <>Không thu tiền{feeIn(s.fee, s.feeBy) ? ` (đã thanh toán, đã gồm phí giao ${fmt(s.fee)}đ)` : ''}</>}
        {s.fee > 0 && !feeIn(s.fee, s.feeBy) && <span className="block text-[11.5px] text-muted">Phí giao {fmt(s.fee)}đ cửa hàng chịu · không thu khách</span>}</p>
      {s.st === 'cho' ? <div><label className="lbl" htmlFor="pg-d">Người giao</label>
        <select id="pg-d" className="fld" autoFocus value={drv} onChange={(e) => { if (e.target.value === 'new') { setNx({ name: '', phone: '', plate: '', kind: s.how === 'xe' ? 'nx' : 'xe', ben: '', tuyen: '' }); return; } setDrv(e.target.value); }}>
          <option value="">— chọn —</option>{drivers.map((d) => <option key={d.id} value={d.id}>{d.name}{d.phone ? ' · ' + d.phone : ''} ({d.kind === 'xe' ? 'xe ngoài' : d.kind === 'nx' ? 'nhà xe' : 'nhân viên'})</option>)}<option value="new">+ Xe ngoài / nhà xe mới…</option></select>
        {nx && <div className="grid grid-cols-3 max-sm:grid-cols-1 gap-1.5 mt-1.5" data-testid="pg-nx">
          <div className="col-span-full flex flex-wrap gap-1" role="radiogroup" aria-label="Loại">{([['xe', 'Xe ngoài (tài xế)'], ['nx', 'Nhà xe / chành']] as const).map(([k, t]) => <button key={k} role="radio" aria-checked={nx.kind === k} id={'nx-k-' + k} className={`btn sm ${nx.kind === k ? 'pri' : ''}`} onClick={() => setNx({ ...nx, kind: k })}>{t}</button>)}</div>
          {(nx.kind === 'nx' ? ['name', 'phone', 'ben', 'tuyen'] as const : ['name', 'phone', 'plate'] as const).map((f, i) => <input key={f} id={'nx-' + f} className="fld" autoFocus={!i} placeholder={({ name: nx.kind === 'nx' ? 'Tên nhà xe *' : 'Tên xe / tài xế *', phone: 'SĐT', plate: 'Biển số', ben: 'Bến / địa chỉ gửi', tuyen: 'Tuyến (VD SG – Cần Thơ)' })[f]} aria-label={({ name: 'Tên', phone: 'SĐT', plate: 'Biển số', ben: 'Bến', tuyen: 'Tuyến' })[f]} value={nx[f]} onChange={(e) => setNx({ ...nx, [f]: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && void addX()} />)}
          <button className="btn sm add col-span-full justify-self-start" id="nx-ok" onClick={() => void addX()}>{nx.kind === 'nx' ? 'Thêm nhà xe' : 'Thêm xe ngoài'}</button></div>}
        {isX && <div className="mt-1.5"><label className="lbl" htmlFor="pg-xf">Phí trả xe ngoài (thương lượng)</label><NumInput id="pg-xf" money className="fld" value={xfee} onCommit={setXfee} live={setXfee} /></div>}
        <p className="m-0 mt-1 text-[11.5px] text-muted">Khách muốn sửa đơn: <b>Sửa đơn</b> mở POS chế độ đổi hàng; lưu xong phiếu này cập nhật hàng + số cần thu (giữ người giao, khu, giờ hẹn).</p>
      </div> : <p className="m-0 text-[12.5px]" data-testid="pg-who">Người giao: <b>{s.drvName || '—'}</b>{s.drvPhone && <> · <Tel ph={s.drvPhone} /></>}{s.xfee ? ` · phí xe ${fmt(s.xfee)}đ` : ''}</p>}
      {s.st === 'dang' && <>
        <p className="m-0 text-[11.5px] text-muted">Xe đã đi: không sửa đơn được nữa. Khách không lấy món nào thì ghi ở "Khách trả lại"; khách lấy thêm thì lập bill mới.</p>
        <details data-testid="pg-ret" open={Object.values(ret).some((q) => q > 0)}><summary className="cursor-pointer text-[12.5px]">Khách trả lại / không lấy{retVal > 0 && ` (−${fmt(retVal)}đ)`}</summary>
          <table className="w-full text-[12.5px]"><tbody>{s.lines.map((l) => <tr key={l.k} className="border-t border-line"><td className="py-0.5">{l.name} <span className="text-muted">(giao {l.qty} {l.unit})</span></td>
            <td className="w-[96px]"><NumInput className="fld !h-8 text-right" aria-label={'SL trả lại ' + l.name} value={ret[l.k ?? ''] || null} placeholder="0" onCommit={(v) => setRet({ ...ret, [l.k ?? '']: Math.min(l.qty, Math.max(0, v ?? 0)) })} /></td></tr>)}</tbody></table>
          <p className="m-0 text-[11.5px] text-muted">Hàng mang về nhập lại kho bằng phiếu trả hàng khi người giao Nộp tiền.</p></details>
        <p className="m-0">Cần thu: <b data-testid="pg-need">{fmt(nd)}đ</b>{retVal > 0 && <span className="text-[11.5px] text-muted"> (đã trừ hàng trả lại {fmt(retVal)}đ)</span>}</p>
        {ck > 0 && <p className="m-0 text-[12.5px]" data-testid="ck-ok">✓ Cửa hàng đã nhận <b>{fmt(ck)}đ</b> chuyển khoản · không tính vào tiền nộp.</p>}
        {ckw > 0 ? <div className="rounded-lg border-2 border-warning p-2 flex gap-2 items-start" data-testid="ck-wait">
          {bank ? <div className="flex-none border-2 border-fg rounded-md p-1 bg-white" dangerouslySetInnerHTML={{ __html: qrSvg(vietqr(bank, ckw, s.no), 112) }} /> : <span className="text-[11.5px] text-muted">Chưa khai tài khoản nhận CK (Hệ thống › Mẫu in › Thông tin cửa hàng).</span>}
          <div className="flex flex-col gap-1"><b>Chờ xác nhận CK · {fmt(ckw)}đ</b><span className="text-[11.5px] text-muted">Nội dung chuyển: {s.no}</span>
            {pos.can('ck_ok') ? <span className="flex gap-1 flex-wrap"><button className="btn sm pri" id="pg-ckok" disabled={busy} onClick={() => void go({ do: 'ckok' }, `${s.no}: đã nhận ${fmt(ckw)}đ · phiếu thu Thu COD (CK)`, true)}>Đã nhận tiền</button>
              <button className="btn sm" id="pg-ckno" disabled={busy} onClick={() => void go({ do: 'ckno' }, `${s.no}: cửa hàng chưa thấy tiền`, true)}>Chưa thấy</button></span>
              : <span className="text-[11.5px]" data-testid="ck-poll">Đang chờ cửa hàng xác nhận · tự cập nhật khoảng 15 giây</span>}
            <button className="btn sm ghost self-start" id="pg-ckx" disabled={busy} onClick={() => void go({ do: 'ckx' }, `${s.no}: đã huỷ chuyển khoản`, true)}>Huỷ CK</button></div></div>
          : ckA != null ? <div className="flex gap-1.5 items-end flex-wrap" data-testid="ck-form"><div><label className="lbl" htmlFor="pg-cka">Số tiền khách chuyển khoản</label><NumInput id="pg-cka" money autoFocus className="fld !w-[150px]" value={ckA} live={setCkA} onCommit={setCkA} /></div>
            <button className="btn pri" id="pg-cksend" disabled={busy} onClick={ckSend}>Hiện QR · gửi cửa hàng xác nhận</button><button className="btn ghost" onClick={() => setCkA(null)}>Thôi</button></div>
          : nd - ck > 0 && <button className="btn self-start" id="pg-ckb" data-k="k" onClick={() => setCkA(nd - ck)}>Khách chuyển khoản<span className="max-sm:hidden"> · Alt+K</span></button>}
        <div className="grid sm:grid-cols-2 gap-1.5">
          <div><label className="lbl" htmlFor="pg-got">Tiền mặt đã thu</label><NumInput id="pg-got" money className="fld" value={got} onCommit={setGot} live={setGot} /></div>
          <div><label className="lbl" htmlFor="pg-why">Lý do (thu thiếu / thất bại)</label><input id="pg-why" className="fld" placeholder="VD khách đi vắng" value={why} onChange={(e) => setWhy(e.target.value)} /></div></div>
        {sh > 0 && <fieldset className="border-2 border-warning rounded-lg p-2 flex flex-col gap-1" data-testid="pg-sh"><legend className="px-1 font-bold">Thu thiếu {fmt(sh)}đ: chọn một</legend>
          <label className="flex gap-2 items-start"><input type="radio" name="sh" value="no" checked={short === 'no'} onChange={() => setShort('no')} /><span><b>Khách nợ</b> <span className="text-[11.5px] text-muted">{s.walk ? `khách mua nhanh: tìm theo SĐT ${s.phone}, chưa có thì tạo khách thân thiết mới · cần PIN Chủ / Người nhà` : `ghi nợ vào HĐ ${s.hd} · vượt hạn mức cần PIN`}</span></span></label>
          <label className="flex gap-2 items-start"><input type="radio" name="sh" value="khac" checked={short === 'khac'} onChange={() => setShort('khac')} /><span><b>Lý do khác</b> <span className="text-[11.5px] text-muted">(bớt giá, hàng hư… ghi ở ô Lý do) · cần PIN Chủ / Người nhà</span></span></label>
          <span className="text-[11.5px] text-muted">Nợ hết: tiền mặt = 0.</span></fieldset>}
        {canNop && <div className="rounded-lg border border-line p-2 flex flex-col gap-1" data-testid="pg-nop">
          <label className="flex gap-2 items-start cursor-pointer"><input type="checkbox" id="pg-nop" className="mt-0.5" checked={nopOn} onChange={(e) => setNopOn(e.target.checked)} />
            <span><b>Người giao nộp tiền luôn: <span className="num">{fmt((got ?? 0) - (s.xfee && nopHow === 'tru' ? s.xfee : 0))}đ</span></b>
              <span className="block text-[11.5px] text-muted">Chỉ phiếu này → thẳng cột Xong. Các phiếu khác {s.drvName} còn giữ tiền vẫn ở "chờ nộp tiền". Bỏ tick: như cũ.</span></span></label>
          {nopOn && <>
            {s.xfee > 0 && (got ?? 0) > 0 && <div className="flex flex-col gap-0.5 text-[12.5px]" role="radiogroup" aria-label="Phí xe">
              <label className="flex gap-2 items-start"><input type="radio" name="pg-nh" value="du" checked={nopHow === 'du'} onChange={() => setNopHow('du')} />Nộp đủ {fmt(got ?? 0)}đ, trả phí xe {fmt(s.xfee)}đ riêng</label>
              <label className="flex gap-2 items-start"><input type="radio" name="pg-nh" value="tru" checked={nopHow === 'tru'} onChange={() => setNopHow('tru')} />Nộp phần còn lại {fmt((got ?? 0) - s.xfee)}đ (đã trừ phí)</label></div>}
            {s.xfee > 0 && !(got ?? 0) && <span className="text-[12px]">Không có tiền mặt: chỉ trả phí xe {fmt(s.xfee)}đ (phiếu chi).</span>}
            {retN && <span className="text-[12px]" data-testid="pg-nopret">Hàng khách trả lại → lập <b>phiếu trả hàng</b>, nhập lại kho.</span>}
            <div className="flex flex-wrap gap-2 items-center text-[12.5px]"><label htmlFor="pg-acc">{(got ?? 0) ? 'Nộp vào' : 'Trả từ'}</label>
              <select id="pg-acc" className="fld !w-auto" value={nopAcc} onChange={(e) => setNopAcc(e.target.value)}><option value="tm">Tiền mặt</option><option value="ck">Chuyển khoản</option></select></div></>}
        </div>}
      </>}
      {s.st !== 'cho' && s.st !== 'dang' && <p className="m-0 text-[12px] text-muted">{ck > 0 && `CK ${fmt(ck)}đ · `}{s.got != null && `tiền mặt ${fmt(s.got)}đ`}{!!s.debt && ` · khách nợ ${fmt(s.debt)}đ`}{nRet(s) > 0 && ` · trả lại ${nRet(s)} món`}</p>}
      {s.st === 'xong' && s.nop && <p className="m-0 text-[12px] text-muted">Đã nộp tiền · {s.nop}</p>}
    </div>
    {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
    {hd && <InvModal no={s.hd} onClose={() => setHd(false)} />}
    {gy && <GyModal s={s} k={gy} busy={busy} err={err} onClose={() => { setGy(''); setErr(''); }} onGo={(b, t) => void go(b, t)} />}
  </Modal>;
}

function NopModal({ x, onClose, onDone }: { x: { d: Drv; ps: Ship[]; cod: number; xf: number; rt: number }; onClose: () => void; onDone: (s: State, t: string) => void }) {
  const [how, setHow] = useState<'du' | 'tru'>('du'), [acc, setAcc] = useState('tm'), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const ck = x.ps.reduce((a, s) => a + (s.ck ?? 0), 0);
  const ok = async () => {
    setBusy(true); setErr('');
    try { const r = await api.post<State & { no: string; net: number; th?: string[] }>('sales/ships/nop', { drv: x.d.id, how, acc }); onDone(r, `Đã ghi Sổ quỹ ${r.no}: ${x.d.name} ${x.cod ? `nộp ${fmt(how === 'tru' ? r.net : x.cod)}đ` : `trả phí xe ${fmt(x.xf)}đ`}${r.th?.length ? ` · phiếu trả hàng ${r.th.join(', ')}` : ''}`); }
    catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  return <Modal size="sm" title={'Nộp tiền · ' + x.d.name} onClose={onClose}
    footer={<>{err && <span className="mr-auto text-[12.5px] text-danger" role="alert">{err}</span>}<button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="nop-ok" data-save disabled={busy} autoFocus onClick={() => void ok()}>Xác nhận</button></>}>
    <div className="flex flex-col gap-2 text-[13px]" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); void ok(); } }}>
      <p className="m-0 text-[12px] text-muted">{x.ps.map((s) => `${s.no} tiền mặt ${fmt(s.got ?? 0)}đ${s.ck ? ` · CK ${fmt(s.ck)}đ (đã vào tài khoản)` : ''}`).join(' · ')}</p>
      <p className="m-0">Tiền mặt đã thu: <b data-testid="nop-cash">{fmt(x.cod)}đ</b>{x.xf > 0 && <> · phí xe chưa trả: <b>{fmt(x.xf)}đ</b></>}{ck > 0 && <><br /><span className="text-[11.5px] text-muted">CK {fmt(ck)}đ đã nhận ở tài khoản, không nộp.</span></>}</p>
      {x.rt > 0 && <p className="m-0 text-[12px] border border-line rounded-lg p-1.5" data-testid="nop-ret">Hàng khách trả lại mang về: {x.ps.filter((s) => nRet(s)).map((s) => `${s.no}: ${s.lines.filter((l) => (s.ret ?? {})[l.k ?? '']).map((l) => `${s.ret![l.k!]} ${l.unit} ${l.name}`).join(', ')}`).join(' · ')}<br />→ xác nhận sẽ lập <b>phiếu trả hàng</b>, nhập lại kho.</p>}
      {x.xf > 0 && (x.cod ? <fieldset className="border border-line rounded-lg p-2 flex flex-col gap-1"><legend className="lbl px-1">Cách quyết toán</legend>
        <label className="flex gap-2 items-start"><input type="radio" name="nop" value="du" checked={how === 'du'} onChange={() => setHow('du')} />Nộp đủ {fmt(x.cod)}đ, trả phí xe riêng</label>
        <label className="flex gap-2 items-start"><input type="radio" name="nop" value="tru" checked={how === 'tru'} onChange={() => setHow('tru')} />Nộp phần còn lại {fmt(x.cod - x.xf)}đ (đã trừ phí)</label>
        <span className="text-[11.5px] text-muted">Cả hai cách đều ghi phiếu thu {fmt(x.cod)}đ + phiếu chi {fmt(x.xf)}đ vào Sổ quỹ.</span></fieldset>
        : <p className="m-0" data-testid="nop-feeonly">Không có tiền mặt phải nộp: <b>chỉ trả phí xe {fmt(x.xf)}đ</b> (phiếu chi).</p>)}
      <div><label className="lbl" htmlFor="nop-acc">{x.cod ? 'Nộp vào' : 'Trả từ'}</label><select id="nop-acc" className="fld" value={acc} onChange={(e) => setAcc(e.target.value)}><option value="tm">Tiền mặt</option><option value="ck">Chuyển khoản</option></select></div>
    </div>
  </Modal>;
}
