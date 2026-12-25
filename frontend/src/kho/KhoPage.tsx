/* Kho K1 (DUYỆT WIREFRAME Kho, "đồng ý K1-1…K1-4"; wireframe kho.html, #/kho): 3 tab Kiểm kho · Xuất huỷ · Thẻ kho (Chủ / Người nhà).
   Nhân viên ngoài: chỉ "Việc kiểm kho của tôi" + màn đếm (máy chủ không gửi phạm vi / NCC / ghi chú / tồn máy / vốn).
   Đợt kiểm: phạm vi = ô chọn nhiều (ui/MultiPick, lib/kho), giao người đếm, đếm mù; đếm: quét +1 (mã thùng + hệ số), gõ số = lượt của mình ở kệ đang đứng, nhiều người cộng dồn;
   chênh lệch: tồn sau duyệt = đếm + biến động sau lúc đếm, chưa đếm giữ tồn máy / coi là 0, lệch ≥ 200.000đ chỉ Chủ, duyệt luôn PIN → một phiếu ĐC.
   Máy chủ: stock/audits…, stock/ncc, stock/xh…, stock/card. */
import { OffLag } from '../pos/OffXem';
import { ItemLink } from '../ui/Go';
import { sure } from '../ui/Sure';
import { tbC } from '../ui/tab';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { loadTh, ovRows, OvTab, qN, QL, useOv, type QK } from './Overview';
import { Menu, Printer, ShoppingCart } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSession, type UserRow } from '../auth/Auth';
import { byId, products } from '../data/mock';
import { api, ApiErr, MOCK } from '../lib/api';
import { ARR, emptySc, kk, kkPre, MS, opts, scan, scopeKeys, setOn, shelfOf, sources, TN, valsOf, type Key, type Sc, type ST } from '../lib/kho';
import { fmt } from '../lib/pricing';
import { fullName } from '../lib/variant';
import { PinModal } from '../pos/Modals';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { usePageKeys, KeysBtn } from '../ui/Keys';
import { K, Modal } from '../ui/Modal';
import { ScanBtn } from '../ui/Scan';
import { catItems } from '../lib/scanq';
import { MultiPick } from '../ui/MultiPick';
import { NumInput } from '../ui/NumInput';
import { PrintModal, type PrintDoc } from '../ui/Print';
import { CardTab, XhTab } from './XhCard';

export interface Turn { by: string; uid: number; shelf: string; q: number; ol?: number /* VAR-10 lít lon đang khui */ }
export interface Line { pid: string; vid: string | null; name: string; shelf: string; ext: boolean; t: Turn[]; cnt: number | null;
  sys?: number; mv?: number; neu?: number; d?: number; val?: number; cur?: number; cost?: number; zero?: boolean; size?: number; ol?: number; olSys?: number /* VAR-10 sơn đong lẻ: lít mỗi lon · lít lon khui đếm được · lít máy đang ghi */; other?: string[]; dn?: string /* KK-3 đã duyệt: số phiếu điều chỉnh | không lệch */ }
export interface Det { no: string; st: 'dem' | 'cho' | 'duyet' | 'huy'; blind: boolean; lines: Line[]; n: number; done: number;
  scTxt?: string; note?: string; who?: string[]; by?: string; at?: string; adj?: string; ap?: string; z?: Key[]; why?: Record<string, string>; tot?: number; big?: boolean; nd?: number;
  others?: Record<string, { st: string; who: string[] }> /* KK-1 đợt khác chưa duyệt có cùng món */; adjs?: string[] /* KK-3 mọi phiếu điều chỉnh */ }
interface Row { no: string; st: Det['st']; blind: boolean; n: number; done: number; scTxt?: string; note?: string; who?: string[]; at?: string; adj?: string; ap?: string; tot?: number | null }
const STN = { dem: 'Đang đếm', cho: 'Chờ duyệt', duyet: 'Đã duyệt', huy: 'Huỷ' } as const;
const WHY = ['Kiểm kê thực tế', 'Hàng hư hỏng', 'Mất / thất thoát', 'Lần trước đếm sai'];
export const BIG = 200000;
export const msg = (e: unknown) => (e instanceof ApiErr ? e.message : e instanceof Error ? e.message : String(e));
export const q4 = (n: number | null | undefined) => (n == null ? '' : String(Math.round(n * 1e4) / 1e4).replace('.', ','));
export const sg = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + q4(Math.abs(n));
const has = (id: string) => { try { return !!byId(id); } catch { return false; } }; /* 2026-12-02: tra nhanh (trước products.some mỗi dòng đếm / chênh lệch) */
const nm = (l: { pid: string; vid: string | null; name?: string }) => (has(l.pid) ? fullName({ pid: l.pid, vid: l.vid || null }) : l.name ?? l.pid);
const unit = (pid: string) => (has(pid) ? byId(pid).units[0].n : '');
const prm = () => new URLSearchParams(location.hash.split('?')[1] ?? '');

export function KhoPage() {
  const pos = usePos(), mgr = pos.role !== 'nv', [drawer, setDrawer] = useState(false);
  const [tab, setTab] = useState<'ov' | 'kk' | 'xh' | 'tk'>(() => (prm().get('tk') ? 'tk' : prm().get('t') === 'xh' ? 'xh' : prm().get('kk') || !mgr ? 'kk' : 'ov')); /* KHO-2: Tổng quan mở mặc định */
  const [nwi, setNwi] = useState<Partial<Sc> | null>(() => { const x = kkPre.v; kkPre.v = null; return x; }); /* KHO-2 W2: tạo đợt từ danh sách Tổng quan */
  const [cur, setCur] = useState(() => prm().get('kk') ?? '');
  useEffect(() => { const f = () => { const p = prm(); if (p.get('kk')) { setTab('kk'); setCur(p.get('kk')!); } else if (p.get('tk')) setTab('tk'); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  usePageKeys([['/', 'Ô quét / ô tìm'], ['Alt+N', 'Đợt kiểm mới'], ['Alt+D', 'Xong đếm'], ['Alt+X', 'Phiếu xuất']]);
  const shell = (c: React.ReactNode) => <div className="flex flex-col h-dvh">
    <header className="flex items-center gap-2 h-12 px-2.5 bg-surface border-b border-line flex-none">
      <button className="btn ghost ib" onClick={() => setDrawer(true)} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
      <span className="grid place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold">SP</span><b className="text-[13px]">Kho</b><span className="flex-1" />
      <a className="btn" href="#/"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a></header>
    <main className="flex-1 min-h-0 overflow-auto">{c}</main><Drawer open={drawer} onClose={() => setDrawer(false)} /></div>;
  if (MOCK) return shell(<p className="m-3 border-2 border-line rounded-lg p-3" data-testid="kho-mock">Bản dữ liệu giả: Kho (kiểm kho, xuất huỷ, thẻ kho) cần máy chủ (chạy bản thật).</p>);
  const open = (no: string) => { setCur(no); history.replaceState(null, '', '#/kho?kk=' + no); };
  const back = () => { setCur(''); history.replaceState(null, '', '#/kho'); };
  return shell(<div className="p-2.5 flex flex-col gap-2 max-w-[1280px] mx-auto">
    {mgr ? <div className="flex gap-1 border-b border-line overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Kho" data-testid="kho-tabs">{([['ov', 'Tổng quan', 'o'], ['kk', 'Kiểm kho', 'k'], ['xh', 'Xuất huỷ', 'h'], ['tk', 'Thẻ kho', 't']] as const).map(([k, n, a]) =>
      <button key={k} role="tab" aria-selected={tab === k} data-tab={k} data-k={a} title={'Alt+' + a.toUpperCase()} className={tbC(tab === k)} onClick={() => { setTab(k); if (k !== 'kk') back(); }}>{n}</button>)}</div>
      : <p className="border border-dashed border-line rounded-lg p-2 text-[12.5px] m-0" data-testid="kho-nv">Việc kiểm kho Chủ giao cho bạn. Báo kho nhanh từng món vẫn ở ⚠ Báo kho.</p>}
    {tab === 'ov' ? <OvTab mk={setNwi} goKk={() => setTab('kk')} /> : tab === 'kk' ? (cur ? <Audit no={cur} back={back} /> : <List open={open} />) : tab === 'xh' ? <XhTab /> : <CardTab pid0={prm().get('tk') ?? ''} vid0={prm().get('vid') ?? ''} />}
    {nwi && <NewAudit init={nwi} onClose={() => setNwi(null)} onDone={(no) => { setNwi(null); setTab('kk'); open(no); pos.toast('Đã tạo ' + no); }} />}
  </div>);
}

function List({ open }: { open: (no: string) => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv', [nw, setNw] = useState(false);
  const q = useQuery({ queryKey: ['kk'], queryFn: () => api.get<Row[]>('stock/audits'), refetchInterval: 300_000 /* RT-1: mảng kk */ });
  const rs = q.data ?? [];
  if (!mgr) return <section><h2 className="text-[15px] font-bold my-1">Việc kiểm kho của tôi ({rs.length})</h2>
    {rs.length ? <div className="flex flex-col gap-1.5" data-testid="kk-my">{rs.map((r) => <div key={r.no} data-no={r.no} className="flex items-center gap-2 border border-line rounded-lg p-2">
      <span className="flex-1"><b>{r.no}</b> · {r.n} món · đã đếm {r.done}{r.blind ? ' · đếm mù' : ''}</span><button className="btn pri" onClick={() => open(r.no)}>Đếm</button></div>)}</div>
      : <p className="text-muted text-[12.5px]">{q.isLoading ? 'Đang tải…' : 'Chưa có đợt nào Chủ giao cho bạn.'}</p>}</section>;
  return <section className="flex flex-col gap-2">
    <div className="flex flex-wrap items-center gap-2"><button className="btn pri" id="kk-new" data-k="n" onClick={() => setNw(true)}>+ Đợt kiểm<K>Alt+N</K></button>
      <span className="text-[12px] text-muted">Đợt kiểm không khoá POS: hàng bán trong lúc đếm được tính lại khi duyệt.</span></div>
    <table className="stkh w-full text-[12.5px] border-collapse max-sm:block" data-testid="kk-list">
      <thead className="max-sm:hidden"><tr className="border-b border-line text-left text-[11.5px] text-muted">{['Số', 'Phạm vi', 'Người đếm', 'Mở lúc', 'Trạng thái', 'Đã đếm', 'Lệch tiền', ''].map((h) => <th key={h} className="py-1.5 px-2 font-medium">{h}</th>)}</tr></thead>
      <tbody className="max-sm:block">{rs.map((r) => <tr key={r.no} data-no={r.no} data-st={r.st} className="border-b border-line max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-2 max-sm:p-2">
        <td className="py-1.5 px-2 max-sm:p-0 font-bold">{r.no}</td>
        <td className="py-1.5 px-2 max-sm:p-0 max-sm:col-span-2">{r.scTxt}{r.note && <span className="block text-[11px] text-muted">Riêng: {r.note}</span>}</td>
        <td className="py-1.5 px-2 max-sm:p-0">{r.who?.join(', ')}</td><td className="py-1.5 px-2 max-sm:p-0">{r.at}</td>
        <td className="py-1.5 px-2 max-sm:p-0">{STN[r.st]}{r.adj ? ' · ' + r.adj : ''}</td><td className="py-1.5 px-2 max-sm:p-0 num">{r.done} / {r.n}</td>
        <td className="py-1.5 px-2 max-sm:p-0 num">{r.tot == null ? '—' : fmt(r.tot)}</td>
        <td className="py-1.5 px-2 max-sm:p-0"><button className="btn sm" onClick={() => open(r.no)}>Mở</button></td></tr>)}</tbody></table>
    {!rs.length && <p className="text-muted text-center py-6">{q.isLoading ? 'Đang tải…' : q.isError ? 'Chưa tải được: ' + msg(q.error) : 'Chưa có đợt kiểm nào'}</p>}
    {nw && <NewAudit onClose={() => setNw(false)} onDone={(no) => { setNw(false); void q.refetch(); pos.toast('Đã tạo ' + no); }} />}
  </section>;
}

/* + Đợt kiểm: ô phạm vi (Tìm theo · Đã chọn · ☐/☑) + NCC lần nhập trong m tháng + danh sách xem trước (bỏ tick) + người đếm + đếm mù + ghi chú riêng */
const RK = 'spos.kk.recent', PV = 300; /* xem trước tối đa 300 dòng (vẽ 20.000 ô tick = treo) */
function NewAudit({ onClose, onDone, init }: { onClose: () => void; onDone: (no: string) => void; init?: Partial<Sc> }) {
  const me = useSession().me!, [sc, setSc] = useState<Sc>(() => ({ ...emptySc(), ...init })), [off, setOff] = useState<string[]>([]), [who, setWho] = useState<number[]>([me.id]);
  const [blind, setBlind] = useState(true), [note, setNote] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<{ t: ST; v: string }[]>(() => { try { return JSON.parse(localStorage.getItem(RK) ?? '[]'); } catch { return []; } });
  const nq = useQuery({ queryKey: ['kk-ncc', sc.m], queryFn: () => api.get<{ id: string; name: string; n: number; keys: Key[] }[]>('stock/ncc?m=' + sc.m), placeholderData: (p) => p });
  const uq = useQuery({ queryKey: ['users'], queryFn: () => api.get<UserRow[]>('auth/users') });
  /* 2026-12-02 (20.000 mã đơ): nguồn / danh sách món tính lại khi phạm vi đổi, không mỗi lần vẽ */
  const nccs = useMemo(() => nq.data ?? [], [nq.data]), src = useMemo(() => sources(nccs), [nccs]), nk = useMemo(() => Object.fromEntries(nccs.map((s) => [s.id, s.keys])), [nccs]);
  /* KHO-2 W3 Chọn nhanh: số ở chip (Tổng quan) · món của chip đang bật (máy chủ tính) → xem trước / đếm */
  const [th] = useState(loadTh), ov = useOv(th).data, qs = sc.q ?? [];
  const qq = useQueries({ queries: qs.map((k) => ({ queryKey: ['kho-ov-l', k, th.ke, th.ngu], queryFn: () => ovRows(k as QK, th) })) });
  const quick = useMemo(() => qq.flatMap((x) => (x.data?.k === 'ke' ? [] : (x.data?.rows ?? []).map((r) => [(r as { pid: string }).pid, (r as { vid: string }).vid] as Key))), [qq.map((x) => x.dataUpdatedAt).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const keShelves = useMemo(() => qq.flatMap((x) => (x.data?.k === 'ke' ? x.data.rows.map((r) => (r as { shelf: string }).shelf) : [])), [qq.map((x) => x.dataUpdatedAt).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const togQ = (k: QK) => setSc((s) => { const a = s.q ?? []; const q = a.includes(k) ? a.filter((x) => x !== k) : [...a, k]; return { ...s, q, ke: th.ke }; });
  const ks = useMemo(() => scopeKeys(sc, nk, quick.concat(keShelves.length ? scopeKeys({ ...emptySc(), shelves: keShelves }, {}) : [])), [sc, nk, quick, keShelves]), offS = useMemo(() => new Set(off), [off]), on = useMemo(() => ks.filter((k) => !offS.has(kk(k[0], k[1]))), [ks, offS]), users = (uq.data ?? []).filter((u) => u.active !== false);
  const setMany = (xs: { t: string; v: string }[], v: boolean) => {
    setSc((s) => xs.reduce((a, x) => setOn(a, x.t as ST, x.v, v), s));
    if (v) { const r = [...xs.map((x) => ({ t: x.t as ST, v: x.v })), ...recent.filter((y) => !xs.some((x) => x.t === y.t && x.v === y.v))].slice(0, 5); setRecent(r); try { localStorage.setItem(RK, JSON.stringify(r)); } catch { /* máy chặn lưu: bỏ qua */ } }
  };
  const lb = (t: string, v: string) => { const o = src[t as ST].find((x) => x.v === v); return t === 'shelf' ? v : TN[t as ST] + ': ' + (o ? (o.t === 'cat' && o.s ? o.s + ' › ' + o.lb : o.lb) : v); };
  const go = async () => {
    if (!on.length) { setErr('Danh sách kiểm đang trống: chọn phạm vi'); return; }
    if (!who.length) { setErr('Chọn người đếm'); return; }
    setBusy(true); setErr('');
    try { const r = await api.post<Det>('stock/audits', { sc, off: ks.filter((k) => off.includes(kk(k[0], k[1]))), who, blind, note: note.trim() }); onDone(r.no); }
    catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  return <Modal ce size="lg" title="+ Đợt kiểm" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button>
    <button className="btn pri" id="nw-ok" disabled={busy} onClick={() => void go()}>TẠO ĐỢT · {on.length} món<K>Ctrl+Enter</K></button></>}>
    <div className="flex flex-col gap-2" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void go(); } }}>
      <OffLag />
      <section className="border border-line rounded-lg p-2 flex flex-col gap-1" data-testid="nw-qk"><h3 className="m-0 text-[13px] font-bold">Chọn nhanh <span className="font-normal text-[11.5px] text-muted">· số trong ngoặc = số món lúc này · bấm lần nữa để bỏ · cộng với phạm vi dưới</span></h3>
        <div className="flex flex-wrap gap-1.5">{(Object.keys(QL) as QK[]).map((k) => <button key={k} type="button" className={`btn sm max-sm:min-h-11 !h-auto py-1 whitespace-normal text-left ${qs.includes(k) ? 'pri' : ''}`} aria-pressed={qs.includes(k)} data-qk={k} onClick={() => togQ(k)}>{QL[k]} ({qN(ov, k, th)})</button>)}</div></section>
      <section className="border border-line rounded-lg p-2 flex flex-col gap-1"><h3 className="m-0 text-[13px] font-bold">Phạm vi <span className="font-normal text-[11.5px] text-muted">· nhiều mục thì <b>cộng lại</b>; NCC theo phiếu nhập; nhóm cha gồm cả nhóm con</span></h3>
        <MultiPick id="sc" by={[['', 'Tất cả'], ['ncc', 'NCC'], ['shelf', 'Kệ'], ['cat', 'Nhóm'], ['item', 'Hàng']]} tn={TN} lead="Đã chọn:" empty="Chưa chọn phạm vi" clear
          ph="Gõ tìm NCC, kệ, nhóm, tên hàng / quét mã · ↑↓ Enter chọn" opts={(q, b) => opts(src, q, b as ST | '', sc, recent)}
          on={(t, v) => (t === 'item' ? sc.picks.some((x) => x[0] === v) : (sc[ARR[t as ST]] as string[]).includes(v))} set={setMany} vals={(t) => valsOf(sc, t as ST)} name={lb} />
        {sc.ncc.length > 0 && <label className="text-[12px] text-muted inline-flex items-center gap-1">NCC: lần nhập trong <select id="nw-m" className="fld !h-8 !w-auto" value={sc.m} onChange={(e) => setSc({ ...sc, m: +e.target.value })}>
          {MS.map(([m, t]) => <option key={m} value={m}>{t}</option>)}</select></label>}</section>
      <section className="border border-line rounded-lg p-2"><h3 className="m-0 mb-1 text-[13px] font-bold">Danh sách kiểm: <span data-testid="nw-n">{on.length}</span> món <span className="font-normal text-[11.5px] text-muted">· bỏ tick món không cần</span></h3>
        <div className="max-h-56 overflow-auto border border-line p-1" data-testid="nw-pv">{ks.length ? ks.slice(0, PV).map(([pid, vid]) => { const k = kk(pid, vid), p = byId(pid);
          return <label key={k} className="flex items-center gap-2 py-0.5 text-[12.5px]"><input type="checkbox" data-id={k} checked={!offS.has(k)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== k) : [...off, k])} />
            {nm({ pid, vid })}<span className="text-[11px] text-muted">· {shelfOf(p, vid) || 'chưa ghi kệ'}</span></label>; }) : <span className="text-[12px] text-muted">Chưa chọn phạm vi</span>}
          {ks.length > PV && <p className="m-0 py-1 text-[12px] text-muted" data-testid="nw-more">… và {ks.length - PV} món nữa (đều kiểm). Muốn bỏ từng món: thu hẹp phạm vi.</p>}</div></section>
      <section className="border border-line rounded-lg p-2 flex flex-col gap-1"><h3 className="m-0 text-[13px] font-bold">Người đếm <span className="font-normal text-[11.5px] text-muted">· chỉ những người này thấy đợt; nhân viên chỉ thấy danh sách món, không thấy phạm vi / NCC</span></h3>
        <MultiPick id="who" tn={{ who: 'Người đếm' }} lead="Người đếm:" empty="Chưa chọn người đếm" ph="Gõ tên người đếm · Enter chọn"
          opts={(q) => ({ L: users.filter((u) => !q.trim() || u.name.toLowerCase().includes(q.trim().toLowerCase())).map((u) => ({ t: 'who', v: String(u.id), lb: u.name })), more: 0 })}
          on={(_, v) => who.includes(+v)} set={(xs, v) => setWho((w) => (v ? [...w, ...xs.map((x) => +x.v).filter((x) => !w.includes(x))] : w.filter((x) => !xs.some((y) => +y.v === x))))}
          vals={() => who.map(String)} name={(_, v) => users.find((u) => u.id === +v)?.name ?? v} sum={(_, vs) => (vs.length <= 3 ? vs.map((v) => users.find((u) => u.id === +v)?.name ?? v).join(', ') : vs.length + ' người')} />
        <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" id="nw-blind" checked={blind} onChange={(e) => setBlind(e.target.checked)} />Đếm mù: người đếm không thấy tồn trên máy (tờ đếm không in tồn)</label></section>
      <label className="lbl" htmlFor="nw-note">Ghi chú riêng (chỉ Chủ / Người nhà thấy)</label>
      <input id="nw-note" className="fld" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD nghi NCC giao thiếu" />
      {err && <div className="alert bad" role="alert"><span>{err}</span></div>}
    </div></Modal>;
}

/* một đợt: đang đếm → màn đếm; chờ duyệt / đã duyệt / huỷ → bảng chênh lệch */
function Audit({ no, back }: { no: string; back: () => void }) {
  const qc = useQueryClient(), q = useQuery({ queryKey: ['kk', no], queryFn: () => api.get<Det>('stock/audits/' + no), refetchInterval: 300_000 /* RT-1: máy khác đếm → mảng kk (~3 giây) */ });
  const set = (d: Det) => qc.setQueryData(['kk', no], d);
  if (!q.data) return <div className="flex flex-col gap-2"><button className="btn sm self-start" onClick={back}>← Danh sách</button>
    <p className="text-muted">{q.isError ? 'Chưa mở được: ' + msg(q.error) : 'Đang tải…'}</p></div>;
  return q.data.st === 'dem' ? <Count d={q.data} set={set} back={back} /> : <Diff d={q.data} set={set} back={back} />;
}

/* KK-1 (DUYỆT WIREFRAME 2026-11-01, "đồng ý KK-C1"): nhãn gọn "↔ KK000009" trên dòng; rê / chạm: đợt nào, đang đếm / chờ duyệt, ai đếm */
const STO: Record<string, string> = { dem: 'đang đếm', cho: 'chờ duyệt' };
function OthTag({ l, d }: { l: Line; d: Det }) {
  const pos = usePos();
  if (!l.other?.length) return null;
  const tip = l.other.map((n) => `Đang ở đợt ${n} (${STO[d.others?.[n]?.st ?? ''] ?? 'chưa duyệt'})${d.others?.[n]?.who.length ? ' · người đếm: ' + d.others[n].who.join(', ') : ''}`).join(' · ');
  return <> <button type="button" className="tag !cursor-help" data-testid="kk-oth" title={tip} aria-label={tip} onClick={(e) => { e.stopPropagation(); pos.toast(tip); }}>↔ {l.other.join(', ')}</button></>;
}
function Count({ d, set, back }: { d: Det; set: (d: Det) => void; back: () => void }) {
  const pos = usePos(), me = useSession().me!, mgr = pos.role !== 'nv', sys = mgr && !d.blind, [shelf, setShelf] = useState(''), [prt, setPrt] = useState<PrintDoc | null>(null);
  const sRef = useRef<HTMLInputElement>(null), shelves = [...new Set(d.lines.map((l) => l.shelf).filter(Boolean))];
  useEffect(() => { sRef.current?.focus(); }, []);
  const mine = (l: Line) => l.t.find((t) => t.uid === me.id && t.shelf === (shelf || l.shelf));
  const put = async (l: { pid: string; vid: string | null }, body: { q?: number | null; add?: boolean; ol?: number | null }) => {
    try { set(await api.post<Det>(`stock/audits/${d.no}/count`, { pid: l.pid, vid: l.vid ?? '', shelf, ...body })); } catch (e) { pos.toast(msg(e)); }
  };
  const onScan = async (v: string) => {
    const c = v.trim(); if (!c) return;
    const x = scan(c);
    if (x) {
      if (!d.lines.some((l) => l.pid === x.pid && (l.vid ?? '') === x.vid)) pos.toast(nm({ pid: x.pid, vid: x.vid || null }) + ': ngoài phạm vi đợt, đã thêm vào đợt');
      else if (x.f > 1) pos.toast(`Mã đơn vị lớn: +${x.f}`);
      await put({ pid: x.pid, vid: x.vid || null }, { q: x.f, add: true });
      if (sRef.current) sRef.current.value = '';
      return;
    }
    const m = d.lines.filter((l) => { const n = nm(l).toLowerCase(); return c.toLowerCase().split(/\s+/).every((w) => n.includes(w)); });
    if (m.length === 1) { if (sRef.current) sRef.current.value = ''; const i = document.getElementById('c-' + kk(m[0].pid, m[0].vid)) as HTMLInputElement | null; i?.focus(); i?.select(); return; }
    pos.toast(m.length ? `${m.length} món khớp "${c}": gõ thêm cho rõ` : `Không thấy "${c}" trong đợt (quét mã vạch để thêm món ngoài phạm vi)`);
  };
  const done = async () => {
    try { const r = await api.post<Det>(`stock/audits/${d.no}/done`); if (mgr) set(r); else { back(); pos.toast(`Đã gửi ${d.no} cho Chủ duyệt (${r.done} món đã đếm)`); } } catch (e) { pos.toast(msg(e)); }
  };
  const print = () => setPrt({ type: 'Tờ đếm', title: 'TỜ ĐẾM KIỂM KHO', no: d.no, date: `${d.n} món${d.who ? ' · người đếm: ' + d.who.join(', ') : ''}`, def: 'A4', opts: ['store'],
    cols: [{ k: 'sh', t: 'Kệ' }, { k: 'nm', t: 'Món', main: true }, { k: 'u', t: 'ĐV' }, ...(sys ? [{ k: 'sys', t: 'Tồn máy', r: true }] : []), { k: 'c', t: 'Đếm được' }, { k: 'g', t: 'Ghi chú' }],
    lines: d.lines.map((l) => ({ sh: l.shelf, nm: nm(l), u: unit(l.pid), ...(sys ? { sys: q4(l.cur) } : {}), c: '', g: '', l80: '' })) });
  /* HHG-1 W4: Duyệt tồn › Tạo đợt + In tờ đếm → #/kho?kk=…&in=1 mở thẳng bản in */
  useEffect(() => { if (/[?&]in=1/.test(location.hash)) { history.replaceState(null, '', '#/kho?kk=' + d.no); print(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  let last: string | null = null;
  return <section className="flex flex-col gap-1.5">
    <div className="flex flex-wrap items-center gap-2"><button className="btn sm" onClick={back}>← Danh sách</button>
      <b>{d.no} · {d.n} món · đã đếm <span data-testid="kk-n">{d.done}</span></b>{d.blind && <span className="tag solid">đếm mù</span>}</div>
    {mgr && <p className="text-[11.5px] text-muted m-0" data-testid="kk-scope">Phạm vi: {d.scTxt} · giao: {d.who?.join(', ')}{d.note ? ' · Riêng: ' + d.note : ''}</p>}
    <div className="sticky top-0 z-10 bg-bg py-1.5 border-b-2 border-fg flex flex-wrap gap-1.5">
      <input ref={sRef} id="kk-scan" className="fld flex-[1_1_240px] touch-in" autoComplete="off" placeholder="Quét mã vạch (mỗi lần +1, mã thùng + hệ số) hoặc gõ tên · Enter"
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void onScan(e.currentTarget.value); } }} />
      {/* QM-1: mỗi lần camera đọc được mã = một lần quét (+1, mã thùng + hệ số) */}
      <ScanBtn target="#kk-scan" items={() => catItems(products.filter((p) => p.st !== 'luu' && !p.svc))} />
      <input id="kk-shelf" className="fld flex-[0_1_220px]" list="kk-shelves" placeholder="Kệ đang đứng (trống = kệ của hàng)" value={shelf} onChange={(e) => setShelf(e.target.value.trim())} />
      <datalist id="kk-shelves">{shelves.map((s) => <option key={s} value={s} />)}</datalist></div>
    <div data-testid="kk-rows">{d.lines.map((l, i) => {
      const k = kk(l.pid, l.vid), mt = mine(l), others = l.t.filter((t) => t !== mt), g = l.shelf !== last ? <div className="font-extrabold mt-2.5 border-b-2 border-fg">{l.shelf || 'Chưa ghi kệ'}</div> : null; last = l.shelf;
      return <div key={k}>{g}<div className="flex items-center gap-2 border-b border-line py-1.5" data-id={k} data-done={l.t.length ? 1 : undefined}>
        <div className="flex-1 min-w-0"><b>{nm(l)}{l.t.length ? ' ✓' : ''}</b><OthTag l={l} d={d} /> <span className="text-[11.5px] text-muted">· {unit(l.pid)}{l.ext && <span className="tag ml-1">ngoài phạm vi</span>}{sys && ` · máy: ${q4(l.cur)}`}</span>
          {others.length > 0 && <span className="block text-[11.5px] text-muted" data-testid="kk-turns">{others.map((t) => `${t.by} ${q4(t.q)} (${t.shelf})`).join(' + ')} · tổng <b>{q4(l.cnt)}</b></span>}
          {l.size && !l.dn ? <label className="flex flex-wrap items-center gap-1 mt-1 text-[11.5px] text-muted" data-testid="kk-ol">Lon khui còn
            <NumInput id={'o-' + k} className="fld !h-9 !w-20 text-right num !text-[16px]" placeholder="lít" aria-label={`Lít còn trong lon đang khui ${nm(l)} (lon ${q4(l.size)} lít)`} value={mt?.ol ?? null}
              onCommit={(v) => void put(l, { ol: v })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { const n = d.lines[i + 1]; (n ? document.getElementById('c-' + kk(n.pid, n.vid)) : sRef.current)?.focus(); } }} />
            lít{sys && l.olSys != null && ` · máy: ${q4(l.olSys)}`}{!mt && ' · đếm lon nguyên trước'}</label> : null}</div>
        {l.dn ? <span className="tag" data-testid="kk-dn">đã duyệt · {l.dn}</span> /* KK-3: khoá, không đếm lại */ : <NumInput id={'c-' + k} className="fld !w-28 max-sm:!w-24 text-right num !text-[16px]" placeholder="Đếm" aria-label={'Đếm ' + nm(l)} value={mt?.q ?? null}
          onCommit={(v) => void put(l, { q: v })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { const o = l.size && document.getElementById('o-' + k); if (o) { o.focus(); return; } const n = d.lines[i + 1]; (n ? document.getElementById('c-' + kk(n.pid, n.vid)) : sRef.current)?.focus(); } }} />}</div></div>; })}</div>
    <p className="text-[11.5px] text-muted m-0">Phím: / ô quét · Enter ở ô đếm sang món kế · Alt+D xong đếm. Gõ số = số của bạn ở kệ đang đứng (người khác / kệ khác cộng thêm). Số đếm lưu lên máy chủ ngay, nhiều máy đếm cùng đợt được.</p>
    {/* KK-2 (DUYỆT WIREFRAME 2026-11-01): chân trang dính đáy — danh sách dài vẫn thấy số đã đếm + In tờ đếm + Xong đếm */}
    <div className="sticky bottom-0 z-10 bg-bg border-t-2 border-fg py-2 flex flex-wrap items-center gap-2" data-testid="kk-foot"><span>Đã đếm <b>{d.done}</b> / {d.n}</span><span className="flex-1" />
      <button className="btn sm" id="kk-prt" data-k="p" onClick={print}><Printer />In tờ đếm<K>Alt+P</K></button>
      <button className="btn pri" id="kk-done" data-k="d" onClick={() => void done()}>Xong đếm<K>Alt+D</K></button></div>
    {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
  </section>;
}

function Diff({ d, set, back }: { d: Det; set: (d: Det) => void; back: () => void }) {
  const pos = usePos(), ro = d.st !== 'cho', [z, setZ] = useState<string[]>((d.z ?? []).map((x) => kk(x[0], x[1]))), [why, setWhy] = useState<Record<string, string>>(d.why ?? {}), [pin, setPin] = useState<'' | 'all' | 'part'>('');
  /* KK-3 (DUYỆT WIREFRAME 2026-11-01, "đồng ý KK-C3"): đếm tới đâu duyệt tới đó — tick món đã đếm → Duyệt n món đã chọn; món đã duyệt khoá */
  const [pick, setPick] = useState<string[]>([]);
  /* "coi là 0" đổi tại máy: tính lại lệch theo tồn hiện tại (máy chủ tính lại khi duyệt) */
  const ls = d.lines.map((l) => { const k = kk(l.pid, l.vid); if (l.dn) return l; if (!ro && l.cnt == null) return z.includes(k) ? { ...l, sys: l.cur, mv: 0, neu: 0, d: -(l.cur ?? 0), val: Math.round(-(l.cur ?? 0) * (l.cost ?? 0)), zero: true } : { ...l, d: undefined, val: undefined, neu: undefined, mv: undefined, zero: false }; return l; });
  const vs = ls.filter((l) => l.val != null), tot = vs.reduce((a, l) => a + l.val!, 0), big = vs.some((l) => Math.abs(l.val!) >= BIG), nd = vs.filter((l) => l.d).length, other = ls.filter((l) => l.other?.length && !l.dn);
  const can = ls.filter((l) => !l.dn && l.neu != null).map((l) => kk(l.pid, l.vid)), nDone = ls.filter((l) => l.dn).length;
  const pBig = ls.some((l) => pick.includes(kk(l.pid, l.vid)) && l.val != null && Math.abs(l.val) >= BIG);
  const act = async (a: 'lai' | 'huy' | 'duyet', appr?: string, keys?: string[]) => {
    try {
      const r = await api.post<Det>(`stock/audits/${d.no}/act`, { a, appr, z: z.map((k) => k.split('|')), why, ...(keys ? { keys: keys.map((k) => k.split('|')) } : {}) }); set(r); setPick([]);
      if (a === 'duyet') { const nw = (r.adjs ?? []).filter((x) => !(d.adjs ?? []).includes(x)), left = r.lines.filter((l) => !l.dn).length;
        pos.toast(`Đã duyệt ${keys ? keys.length + ' món ' : ''}${d.no}: ${nw.length ? nw.join(', ') + ' · lý do "Kiểm kho · ' + d.no + '"' : 'không món nào lệch'}${r.st === 'cho' && left ? ` · còn ${left} món: đếm tiếp rồi duyệt` : ''}`); }
      if (a === 'huy') back();
    }
    catch (e) { pos.toast(msg(e)); }
  };
  const td = 'py-1.5 px-2 max-sm:p-0', nr = td + ' text-right num max-sm:text-left';
  return <section className="flex flex-col gap-1.5">
    <div className="flex flex-wrap items-center gap-2"><button className="btn sm" onClick={back}>← Danh sách</button><b>{d.no} · {STN[d.st]}{d.adjs?.length ? ` · ${d.adjs.join(', ')}` : d.adj ? ` · ${d.adj}` : ''}{d.ap ? ` · duyệt: ${d.ap}` : ''}</b></div>
    <p className="text-[11.5px] text-muted m-0">Phạm vi: {d.scTxt} · người đếm: {d.who?.join(', ')}{d.note ? ' · Riêng: ' + d.note : ''}</p>
    <p className="text-[11.5px] text-muted m-0">Lệch = đếm − máy lúc đếm. <b>Tồn sau duyệt = đếm + biến động sau lúc đếm</b> (bán / nhập trong lúc đếm, POS không bị khoá). Món chưa đếm mặc định giữ tồn máy.</p>
    {!ro && other.length > 0 && <p className="text-[12px] text-muted m-0" data-testid="kk-other">↔ <b className="text-fg">{other.length} món</b> đang ở đợt khác chưa duyệt ({[...new Set(other.flatMap((l) => l.other!))].join(', ')}) · vẫn duyệt được.</p>}
    <table className="stkh w-full text-[12.5px] border-collapse max-sm:block" data-testid="kk-diff">
      <thead className="max-sm:hidden"><tr className="border-b border-line text-[11.5px] text-muted">{!ro && <th className="py-1.5 px-1 w-7"><input type="checkbox" className="size-4" data-testid="kk-pickall" aria-label="Chọn mọi món đã đếm chưa duyệt" checked={!!can.length && can.every((k) => pick.includes(k))} onChange={(e) => setPick(e.target.checked ? can : [])} /></th>}{['Món', 'Máy lúc đếm', 'Đếm', 'Lệch', 'Lệch tiền', 'Biến động sau', 'Tồn sau duyệt', 'Lý do'].map((h, i) => <th key={h} className={`py-1.5 px-2 font-medium ${i && i < 7 ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
      <tbody className="max-sm:block">{ls.map((l) => { const k = kk(l.pid, l.vid), lg = l.val != null && Math.abs(l.val) >= BIG, skip = l.val == null;
        return <tr key={k} data-id={k} data-done={l.dn ? 1 : undefined} className={`border-b max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-2 max-sm:p-2 ${l.dn ? 'bg-surface-2 text-muted border-line' : lg ? 'border-2 border-fg' : 'border-line'}`}>
          {!ro && <td className={td + ' max-sm:col-span-2 w-7'}>{!l.dn && (can.includes(k) ? <input type="checkbox" className="size-4" data-testid="kk-pick" aria-label={'Chọn ' + nm(l) + ' để duyệt'} checked={pick.includes(k)} onChange={(e) => setPick(e.target.checked ? [...pick, k] : pick.filter((x) => x !== k))} /> : <span className="text-muted" title="Chưa đếm: đếm tiếp rồi duyệt">—</span>)}</td>}
          <td className={td + ' max-sm:col-span-2'}><b><ItemLink pid={has(l.pid) ? l.pid : null} label={d.no} back={'#/kho?kk=' + d.no}>{nm(l)}</ItemLink></b>{l.dn && <> <span className="tag" data-testid="kk-dn">đã duyệt · {l.dn}</span></>}{!ro && !l.dn && <OthTag l={l} d={d} />} <span className="text-[11px] text-muted">· {unit(l.pid)}{l.shelf ? ' · ' + l.shelf : ''}{l.ext ? ' · ngoài phạm vi' : ''}</span>
            {l.ol != null && !l.dn && <span className="block text-[11.5px]" data-testid="kk-dol">Lon khui: máy {q4(l.olSys ?? 0)} → đếm <b>{q4(l.ol)}</b> lít{l.ol !== l.olSys ? ' · duyệt thì sửa theo số đếm' : ''}</span>}</td>
          <td className={nr} data-c="sys"><span className="sm:hidden text-muted">Máy lúc đếm: </span>{q4(skip ? l.cur : l.sys)}</td>
          <td className={nr} data-c="cnt"><span className="sm:hidden text-muted">Đếm: </span>{l.cnt != null ? q4(l.cnt) : ro ? (l.zero ? '0 (coi là 0)' : 'chưa đếm · giữ tồn máy')
            : <select id={'z-' + k} className="fld !h-8 !w-auto" value={z.includes(k) ? '0' : ''} onChange={(e) => setZ(e.target.value ? [...z, k] : z.filter((x) => x !== k))}><option value="">Chưa đếm · giữ tồn máy</option><option value="0">Coi là 0</option></select>}</td>
          <td className={nr} data-c="d"><span className="sm:hidden text-muted">Lệch: </span>{skip ? '—' : sg(l.d!)}</td>
          <td className={nr} data-c="v"><span className="sm:hidden text-muted">Lệch tiền: </span>{skip ? '—' : fmt(l.val!)}{lg && <b> lớn</b>}</td>
          <td className={nr} data-c="mv"><span className="sm:hidden text-muted">Biến động sau: </span>{skip ? '—' : sg(l.mv!)}</td>
          <td className={nr} data-c="neu"><span className="sm:hidden text-muted">Tồn sau duyệt: </span>{q4(skip ? l.cur : l.neu)}</td>
          <td className={td}>{skip || !l.d ? '' : ro ? why[k] || WHY[0] : <select id={'w-' + k} className="fld !h-8 !w-auto" aria-label={'Lý do ' + nm(l)} value={why[k] ?? WHY[0]} onChange={(e) => setWhy({ ...why, [k]: e.target.value })}>{WHY.map((w) => <option key={w}>{w}</option>)}</select>}</td></tr>; })}</tbody></table>
    {/* KK-2: tổng lệch + Duyệt dính đáy */}
    <div className="sticky bottom-0 z-10 bg-bg border-t-2 border-fg py-2 flex flex-col gap-1.5" data-testid="kk-foot">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]" data-testid="kk-sum">{nDone > 0 && <span data-testid="kk-ndone">Đã duyệt <b>{nDone}</b> / {ls.length} món</span>}<span><b>{nd}</b> món lệch{nDone > 0 && ' (phần chưa duyệt)'}</span><span>Tổng lệch tiền <b className="num" data-testid="kk-tot">{fmt(tot)}</b></span>
      {big && <span className="tag solid" data-testid="kk-big">có món lệch lớn ≥ {fmt(BIG)}đ: chỉ Chủ duyệt</span>}</div>
    {!ro && <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => void act('lai')}>Đếm tiếp</button>
      <button className="btn" data-testid="kk-huy" onClick={() => void sure(`Huỷ đợt ${d.no}?`, { d: 'Số đã đếm bỏ đi, tồn máy giữ nguyên.', ok: 'Huỷ đợt', no: 'Không huỷ', bad: true }).then((y) => { if (y) void act('huy'); })}>Huỷ đợt</button><span className="flex-1" />
      <button className="btn" id="kk-okp" data-testid="kk-okp" disabled={!pick.length} title={pick.length ? undefined : 'Tick món đã đếm để duyệt trước'} onClick={() => setPin('part')}>Duyệt {pick.length} món đã chọn</button>
      <button className="btn pri" id="kk-ok" data-k="u" onClick={() => setPin('all')}>Duyệt {nDone ? 'phần còn lại' : 'cả đợt'} · ra phiếu điều chỉnh<K>Alt+U</K></button></div>}
    </div>
    {pin && <PinModal chu={pin === 'part' ? pBig : big} msg={`Duyệt kiểm kho ${d.no}${pin === 'part' ? ` · ${pick.length} món` : ''}${(pin === 'part' ? pBig : big) ? ' (có món lệch lớn: chỉ Chủ)' : ''}`} onClose={() => setPin('')}
      onOk={(t) => { const p = pin; setPin(''); void act('duyet', t, p === 'part' ? pick : undefined); }} />}
  </section>;
}
