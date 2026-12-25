/* F1 Tài chính · Sổ quỹ (DUYỆT WIREFRAME Tài chính · Sổ quỹ, "đồng ý SQ-1…SQ-4"; wireframe so-quy.html, #/so-quy, chỉ Chủ / Người nhà).
   3 thẻ số dư (bấm = lọc quỹ) · lọc ngày / quỹ / thu chi / nguồn / tìm · bảng sổ (điện thoại: thẻ), số dư chạy khi lọc một quỹ · đầu kỳ / thu / chi / cuối kỳ
   · Phiếu thu / chi (hộp POS) · Chuyển quỹ · CK chờ đối soát · In sổ A4 · Xuất Excel (Người nhà cần PIN Chủ). Máy chủ: cash/book, cash/move, cash/book/xlsx. */
import { OffNews } from '../pos/OffXem';
import { Empty } from '../ui/Empty';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, Download, Menu, Printer, ShoppingCart, SlidersHorizontal } from 'lucide-react';
import { useRef, useState } from 'react';
import { api, ApiErr, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import { offIso } from '../lib/pur';
import { CashModal } from '../pos/CashModal';
import { PinModal } from '../pos/Modals';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { usePageKeys, KeysBtn } from '../ui/Keys';
import { K, Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { PrintModal, type PrintDoc } from '../ui/Print';

type Acc = '' | 'tm' | 'nh' | 'cho';
type Dk = 'today' | 'yday' | 'week' | 'month' | 'c';
interface Row { id: number; no: string; src: string; acc: Exclude<Acc, ''>; amt: number; cat: string; who: string; note: string; by: string; at: string; bal?: number }
interface Res { rows: Row[]; n: number; off: number; ti: number; to: number; full: boolean; b0?: number; b1?: number; ck: number; bal: { tm: number; nh: number }; pend: { no: string; who: string; amt: number; at: string }[] }
const ACCN = { tm: 'Tiền mặt', nh: 'Ngân hàng', cho: 'CK chờ' } as const;
const SRCS: [string, string][] = [['hd', 'Bán'], ['th', 'Trả khách'], ['pt', 'Thu nợ'], ['coc', 'Cọc'], ['ncc', 'NCC'], ['gh', 'Giao nhận'], ['tay', 'Phiếu ngoài bill'], ['ck', 'Đối soát CK'], ['cq', 'Chuyển quỹ'], ['cong', 'Trả công thợ'], ['hh', 'Hoa hồng giới thiệu']];
const SRCN = Object.fromEntries(SRCS);
const DKS: [Dk, string][] = [['today', 'Hôm nay'], ['yday', 'Hôm qua'], ['week', '7 ngày'], ['month', 'Tháng này'], ['c', 'Từ … đến …']];
const span = (k: Dk, df: string, dt: string): [string, string] => {
  const d = new Date(), t = offIso(0);
  if (k === 'today') return [t, t];
  if (k === 'yday') return [offIso(-1), offIso(-1)];
  if (k === 'week') return [offIso(-6), t];
  if (k === 'month') return [offIso(1 - d.getDate()), t];
  return [df || '2000-01-01', dt || t];
};
const msg = (e: unknown) => (e instanceof ApiErr ? e.message : String(e));

export function CashBook() {
  const pos = usePos(), qRef = useRef<HTMLInputElement>(null);
  const [flt, setFlt] = useState(false); /* TOIUU-1: điện thoại gập bộ lọc, thấy sổ ngay */
  const [drawer, setDrawer] = useState(false), [dk, setDk] = useState<Dk>('today'), [df, setDf] = useState(''), [dt, setDt] = useState('');
  const [acc, setAcc] = useState<Acc>(''), [dir, setDir] = useState(''), [off, setOff] = useState<string[]>([]), [q, setQ] = useState(''), [page, setPage] = useState(0);
  const [dlg, setDlg] = useState<'thu' | 'chi' | 'cq' | null>(null), [pin, setPin] = useState(false), [prt, setPrt] = useState<PrintDoc | null>(null);
  const [from, to] = span(dk, df, dt), src = off.length ? SRCS.map((s) => s[0]).filter((s) => !off.includes(s)).join(',') : '';
  const prm = { from, to, acc, dir, src, q: q.trim() };
  const qs = (o: Record<string, string | number>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '').map(([k, v]) => [k, String(v)])).toString();
  const res = useQuery({ queryKey: ['cashbook', prm, page], queryFn: () => api.get<Res>('cash/book?' + qs({ ...prm, off: page * 50 })), enabled: !MOCK && pos.canCost, placeholderData: (p) => p });
  const r = res.data, reload = () => void res.refetch();
  const set = <T,>(f: (v: T) => void) => (v: T) => { f(v); setPage(0); };
  usePageKeys([['/', 'Về ô tìm'], ['Alt+T', 'Phiếu thu'], ['Alt+C', 'Phiếu chi'], ['Alt+Q', 'Chuyển quỹ']]);
  if (!pos.canCost) return <Shell onMenu={() => setDrawer(true)} drawer={drawer} close={() => setDrawer(false)}>
    <p className="m-3 border-2 border-line rounded-lg p-3" data-testid="sq-nv">Nhân viên ngoài không vào Sổ quỹ (số dư, thu / chi của tiệm). Lập phiếu thu / chi ngoài bill ở POS (Alt+T) như cũ: phiếu chi cần mã duyệt.</p></Shell>;
  if (MOCK) return <Shell onMenu={() => setDrawer(true)} drawer={drawer} close={() => setDrawer(false)}>
    <p className="m-3 border-2 border-line rounded-lg p-3" data-testid="sq-mock">Bản dữ liệu giả: Sổ quỹ cần máy chủ (chạy bản thật).</p></Shell>;
  const ck = async (no: string, ok: boolean) => {
    try { pos.loadCash(await api.post('cash/ck/' + no, { ok })); reload(); pos.toast(ok ? `${no}: tiền đã về → quỹ Ngân hàng` : `${no}: không về → ghi nợ khách`); } catch (e) { pos.toast(msg(e)); }
  };
  const xls = async (appr?: string) => {
    if (pos.role !== 'chu' && !appr) { setPin(true); return; }
    try { const f = await api.download('cash/book/xlsx', 'so-quy.xlsx', { ...prm, appr }); pos.toast(`Đã xuất ${f} · đã ghi nhật ký${appr ? ' (Chủ duyệt)' : ''}`); } catch (e) { pos.toast('Chưa xuất được: ' + msg(e)); }
  };
  const print = async () => { /* In sổ A4: mọi dòng theo bộ lọc (tối đa 40 trang × 50 dòng) */
    try {
      const all: Row[] = []; let x: Res;
      do { x = await api.get<Res>('cash/book?' + qs({ ...prm, off: all.length })); all.push(...x.rows); } while (all.length < x.n && all.length < 2000);
      setPrt({ type: 'Sổ quỹ', title: 'SỔ QUỸ', date: `${from.split('-').reverse().join('/')} → ${to.split('-').reverse().join('/')} · ${acc ? ACCN[acc] : 'Tiền mặt + Ngân hàng'}`, def: 'A4', opts: ['store'],
        cols: [{ k: 'at', t: 'Ngày giờ' }, { k: 'no', t: 'Chứng từ', main: true }, { k: 'cat', t: 'Khoản mục' }, { k: 'who', t: 'Người nộp / nhận' }, { k: 'acc', t: 'Quỹ' }, { k: 'in', t: 'Thu', m: true }, { k: 'out', t: 'Chi', m: true }],
        lines: all.map((y) => ({ at: y.at, no: y.no, cat: y.cat, who: y.who, acc: ACCN[y.acc], in: y.amt > 0 ? y.amt : undefined, out: y.amt < 0 ? -y.amt : undefined, l80: '' })),
        totals: [...(x.full ? [['Đầu kỳ', x.b0!] as [string, number]] : []), ['Tổng thu', x.ti], ['Tổng chi', x.to], ...(x.full ? [['Cuối kỳ', x.b1!, 'big'] as [string, number, 'big']] : [])] });
    } catch (e) { pos.toast(msg(e)); }
  };
  const one = acc === 'tm' || acc === 'nh', pend = r?.pend ?? [];
  const cards: [Exclude<Acc, ''>, string, number][] = [['tm', 'Tiền mặt (két)', r?.bal.tm ?? 0], ['nh', 'Ngân hàng', r?.bal.nh ?? 0], ['cho', 'CK chờ đối soát · ' + pend.length + ' khoản', pend.reduce((s, x) => s + x.amt, 0)]];
  const seg = (lb: string, id: string, v: string, opts: [string, string][], f: (v: string) => void) => <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label={lb} data-testid={id}>
    <span className="text-[12px] text-muted w-16 flex-none">{lb}</span>{opts.map(([k, n]) => <button key={k} role="radio" aria-checked={v === k} data-v={k} className={`btn sm ${v === k ? 'pri' : ''}`} onClick={() => f(k)}>{n}</button>)}</div>;
  const nF = +(dk !== 'today') + +!!acc + +!!dir + +(off.length > 0);
  return (
    <Shell onMenu={() => setDrawer(true)} drawer={drawer} close={() => setDrawer(false)}>
      <div className="flex flex-col gap-2 px-2.5 py-2 border-b border-line">
        <OffNews k="quy" />
        <div className="grid grid-cols-3 gap-2 max-sm:flex max-sm:overflow-x-auto" data-testid="sq-cards">{cards.map(([k, n, v]) =>
          <button key={k} data-acc={k} aria-pressed={acc === k} onClick={() => set(setAcc)(acc === k ? '' : k)}
            className={`text-left rounded-lg p-2 bg-surface cursor-pointer max-sm:flex-[0_0_72%] ${acc === k ? 'border-2 border-primary bg-soft' : 'border border-line'}`}>
            <span className="block text-[12px] text-muted">{n}</span><b className="block text-[20px] num">{fmt(v)}</b><span className="block text-[11px] text-muted">{acc === k ? 'đang lọc · bấm lại để bỏ' : 'bấm để lọc'}</span></button>)}</div>
        <div className="flex items-center gap-1.5"><input ref={qRef} id="sq-q" className="fld touch-in flex-1 min-w-0" autoComplete="off" aria-label="Tìm trong sổ quỹ" placeholder="Tìm: số chứng từ, người nộp / nhận, khoản mục, ghi chú (không dấu được) · / về ô tìm"
          value={q} onChange={(e) => set(setQ)(e.target.value)} />
          <button className={`btn sm:hidden flex-none ${nF ? 'pri' : ''}`} id="sq-flt" aria-expanded={flt} onClick={() => setFlt(!flt)}><SlidersHorizontal />Lọc{nF ? ` (${nF})` : ''}</button></div>
        {!flt && <p className="sm:hidden m-0 text-[12px] text-muted" data-testid="sq-now">{DKS.find(([k]) => k === dk)![1]}{acc && ' · ' + ACCN[acc]}{dir && (dir === 'thu' ? ' · chỉ thu' : ' · chỉ chi')}{off.length > 0 && ` · bỏ ${off.length} nguồn`}</p>}
        <div className={`flex flex-col gap-2 ${flt ? '' : 'max-sm:hidden'}`} data-testid="sq-flts">
        <div className="flex flex-wrap items-center gap-1">{seg('Ngày', 'sq-d', dk, DKS, (v) => set(setDk)(v as Dk))}
          {dk === 'c' && <><label className="text-[12px] inline-flex items-center gap-1">Từ <input type="date" id="sq-f" className="fld !h-8 !w-auto" max={offIso(0)} value={df} onChange={(e) => set(setDf)(e.target.value)} /></label>
            <label className="text-[12px] inline-flex items-center gap-1">đến <input type="date" id="sq-t" className="fld !h-8 !w-auto" max={offIso(0)} value={dt} onChange={(e) => set(setDt)(e.target.value)} /></label></>}</div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">{seg('Quỹ', 'sq-acc', acc, [['', 'Tất cả'], ['tm', 'Tiền mặt'], ['nh', 'Ngân hàng'], ['cho', 'CK chờ']], (v) => set(setAcc)(v as Acc))}
          {seg('Thu / Chi', 'sq-dir', dir, [['', 'Cả hai'], ['thu', 'Thu'], ['chi', 'Chi']], set(setDir))}</div>
        <div className="flex flex-wrap items-center gap-1" data-testid="sq-src"><span className="text-[12px] text-muted w-16 flex-none">Nguồn</span>
          {SRCS.map(([k, n]) => <button key={k} data-src={k} aria-pressed={!off.includes(k)} className={`btn sm ${off.includes(k) ? '' : 'pri'}`} onClick={() => set(setOff)(off.includes(k) ? off.filter((x) => x !== k) : [...off, k])}>{n}</button>)}
          <button className="btn ghost sm" data-testid="sq-all" onClick={() => set(setOff)(off.length ? [] : SRCS.map(([k]) => k))}>{off.length ? 'Tất cả' : 'Bỏ chọn tất cả'}</button></div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button className="btn pri" id="sq-thu" data-k="t" onClick={() => setDlg('thu')}>+ Phiếu thu<K>Alt+T</K></button>
          <button className="btn pri" id="sq-chi" data-k="c" onClick={() => setDlg('chi')}>+ Phiếu chi<K>Alt+C</K></button>
          <button className="btn" id="sq-cq" data-k="q" onClick={() => setDlg('cq')}><ArrowLeftRight />Chuyển quỹ<K>Alt+Q</K></button><span className="flex-1" />
          <button className="btn" id="sq-print" onClick={() => void print()}><Printer />In sổ A4</button>
          <button className="btn" id="sq-xls" onClick={() => void xls()}><Download />Xuất Excel{pos.role === 'chu' ? '' : ' (PIN Chủ)'}</button></div>
        {pend.length > 0 && <div className="border-2 border-dashed border-fg rounded-lg p-2 text-[12.5px]" data-testid="sq-ck"><b>CK chờ đối soát ({pend.length})</b> <span className="text-muted">· khách báo đã chuyển, chưa thấy tiền về ngân hàng. Đã về → vào quỹ Ngân hàng; Không về → ghi nợ khách.</span>
          {pend.map((x) => <div key={x.no} data-ck={x.no} className="flex flex-wrap items-center gap-2 border-t border-line first-of-type:border-0 py-1.5">
            <span className="flex-[1_1_220px]"><b>{x.no}</b> · {x.who} · {x.at}</span><b className="num">{fmt(x.amt)}</b>
            <button className="btn sm pri" onClick={() => void ck(x.no, true)}>Đã về</button><button className="btn sm" onClick={() => void ck(x.no, false)}>Không về → ghi nợ</button></div>)}</div>}
      </div>
      <main className="flex-1 min-h-0 overflow-auto" aria-label="Sổ quỹ">
        <table className="w-full text-[12.5px] border-collapse max-sm:block" data-testid="sq-table">
          <thead className="max-sm:hidden"><tr className="border-b border-line">{['Giờ', 'Chứng từ', 'Khoản mục', 'Người nộp / nhận', 'Quỹ', 'Thu', 'Chi', ...(one ? ['Số dư'] : []), 'Người lập'].map((h) =>
            <th key={h} data-testid={h === 'Số dư' ? 'sq-bal-h' : undefined} className={`sticky top-0 bg-surface-2 py-1.5 px-2 font-medium text-[11.5px] text-muted ${['Thu', 'Chi', 'Số dư'].includes(h) ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
          <tbody className="max-sm:block">{(r?.rows ?? []).map((x) => (
            <tr key={x.id} data-no={x.no} data-acc={x.acc} className="border-b border-line max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:px-2 max-sm:py-1.5">
              <td className="py-1.5 px-2 max-sm:p-0 max-sm:text-[11.5px] max-sm:text-muted whitespace-nowrap">{x.at}</td>
              <td className="py-1.5 px-2 max-sm:p-0 max-sm:col-start-1"><a className="hit font-semibold underline" href={'#/so-chung-tu?q=' + encodeURIComponent(x.no)} title="Mở ở Sổ chứng từ">{x.no}</a></td>
              <td className="py-1.5 px-2 max-sm:p-0 max-sm:col-start-1">{x.cat} <span className="text-[11px] text-muted">· {SRCN[x.src] ?? x.src}</span>{x.note && <span className="block text-[11px] text-muted">{x.note}</span>}</td>
              <td className="py-1.5 px-2 max-sm:p-0 max-sm:col-start-1 max-sm:text-[11.5px]">{x.who}</td>
              <td className="py-1.5 px-2 max-sm:p-0 max-sm:col-start-2 max-sm:text-[11.5px] max-sm:text-right">{ACCN[x.acc]}</td>
              <td className="py-1.5 px-2 max-sm:p-0 text-right num font-semibold max-sm:col-start-2 max-sm:row-start-1 max-sm:row-span-2 max-sm:self-center" data-testid="sq-in-c">{x.amt > 0 ? fmt(x.amt) : ''}</td>
              <td className="py-1.5 px-2 max-sm:p-0 text-right num font-semibold max-sm:col-start-2 max-sm:row-start-1 max-sm:row-span-2 max-sm:self-center" data-testid="sq-out-c">{x.amt < 0 ? <><span className="sm:hidden">− </span>{fmt(-x.amt)}</> : ''}</td>
              {one && <td className="py-1.5 px-2 max-sm:p-0 text-right num max-sm:col-start-2 max-sm:text-[11.5px]" data-testid="sq-bal">{x.bal != null ? fmt(x.bal) : ''}</td>}
              <td className="py-1.5 px-2 max-sm:hidden">{x.by}</td>
            </tr>))}</tbody>
        </table>
        {!r?.rows.length && <div className="text-center text-muted py-10">{res.isLoading ? 'Đang tải…' : res.isError ? 'Chưa tải được sổ quỹ: ' + msg(res.error) : <Empty testid="sq-none" title={dk === 'today' && !q && !acc && !dir && !off.length ? 'Hôm nay chưa có thu chi' : 'Không có dòng khớp bộ lọc'}
          act={<button className="btn" data-testid="sq-unf" onClick={() => { setQ(''); setAcc(''); setDir(''); setOff([]); setDk('month'); setPage(0); }}>Xem cả tháng này</button>}>Bán hàng, thu nợ, phiếu thu / chi tự ghi vào đây.</Empty>}</div>}
        {r && r.n > (page + 1) * 50 && <button className="btn m-2" id="sq-more" onClick={() => setPage(page + 1)}>Trang sau ({r.n - (page + 1) * 50} dòng nữa)</button>}
        {page > 0 && <button className="btn m-2" onClick={() => setPage(page - 1)}>Trang trước</button>}
      </main>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 border-t-2 border-fg bg-surface text-[12.5px]" data-testid="sq-sum">
        <span><b className="num text-[15px]">{r?.n ?? 0}</b> dòng</span>
        {r?.full && <span>Đầu kỳ <b className="num text-[15px]" data-testid="sq-b0">{fmt(r.b0!)}</b></span>}
        <span>Tổng thu <b className="num text-[15px]" data-testid="sq-in">{fmt(r?.ti ?? 0)}</b></span><span>Tổng chi <b className="num text-[15px]" data-testid="sq-out">{fmt(r?.to ?? 0)}</b></span>
        {r?.full ? <><span>Cuối kỳ <b className="num text-[15px]" data-testid="sq-b1">{fmt(r.b1!)}</b></span><span className="text-[11.5px] text-muted">({acc ? ACCN[acc] : 'tiền mặt + ngân hàng, chưa gồm CK chờ'})</span></>
          : <span className="text-[11.5px] text-muted">Đang lọc Thu / Chi, nguồn, CK chờ hoặc tìm: không tính đầu / cuối kỳ</span>}
        {!!r?.ck && <span data-testid="sq-ckin">CK chờ trong kỳ <b className="num">{fmt(r.ck)}</b> <span className="text-[11.5px] text-muted">(chưa tính)</span></span>}
      </div>
      <p className="text-[11.5px] text-muted m-0 px-3 pb-1.5">Sổ chỉ ghi thêm: ghi sai thì lập phiếu ngược (VD phiếu chi nhầm → phiếu thu cùng số tiền, ghi "điều chỉnh PC…"). Chưa khai tiền đang có lúc bắt đầu: Chủ lập phiếu thu "Số dư đầu kỳ".</p>
      {(dlg === 'thu' || dlg === 'chi') && <CashModal kind0={dlg} tm={r?.bal.tm} onClose={() => setDlg(null)} onSaved={reload} />}
      {dlg === 'cq' && <MoveModal bal={r?.bal} onClose={() => setDlg(null)} onDone={(t) => { setDlg(null); reload(); pos.toast(t); }} />}
      {pin && <PinModal chu msg="Người nhà xuất file Excel" onClose={() => setPin(false)} onOk={(t) => { setPin(false); void xls(t); }} />}
      {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
    </Shell>
  );
}

function Shell({ children, onMenu, drawer, close }: { children: React.ReactNode; onMenu: () => void; drawer: boolean; close: () => void }) {
  return <div className="flex flex-col h-dvh">
    <header className="flex items-center gap-2 h-12 px-2.5 bg-surface border-b border-line flex-none">
      <button className="btn ghost ib" onClick={onMenu} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
      <span className="grid place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold">SP</span>
      <b className="text-[13px]">Tài chính · Sổ quỹ</b><span className="flex-1" />
      <a className="btn" href="#/"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a>
    </header>
    {children}
    <Drawer open={drawer} onClose={close} />
  </div>;
}

/* chuyển quỹ tiền mặt ↔ ngân hàng: một số CQ…, 2 dòng; máy chủ chặn chuyển quá số dư quỹ nguồn */
function MoveModal({ bal, onClose, onDone }: { bal?: { tm: number; nh: number }; onClose: () => void; onDone: (t: string) => void }) {
  const [fr, setFr] = useState<'tm' | 'nh'>('tm'), [amt, setAmt] = useState<number | null>(null), [note, setNote] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => {
    if (!(amt! > 0)) { setErr('Gõ số tiền'); document.getElementById('cq-amt')?.focus(); return; }
    if (bal && amt! > bal[fr]) { setErr(`${ACCN[fr]} chỉ còn ${fmt(bal[fr])}đ: không chuyển quá số dư`); return; }
    setBusy(true); setErr('');
    try { const r = await api.post<{ no: string }>('cash/move', { from: fr, amt, note: note.trim() }); onDone(`Đã chuyển ${fmt(amt!)}đ ${ACCN[fr]} → ${ACCN[fr === 'tm' ? 'nh' : 'tm']} (${r.no})`); }
    catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  return <Modal ce fit size="sm" title="Chuyển quỹ" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="cq-ok" disabled={busy} onClick={() => void go()}>CHUYỂN<K>Ctrl+Enter</K></button></>}>
    <div className="flex flex-col gap-2" data-testid="cq-f" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void go(); } }}>
      <div role="radiogroup" aria-label="Chiều chuyển" className="grid gap-1">{(['tm', 'nh'] as const).map((k) =>
        <button key={k} role="radio" aria-checked={fr === k} id={'cq-' + k} className={`btn ${fr === k ? 'pri' : ''}`} onClick={() => setFr(k)}>{k === 'tm' ? 'Tiền mặt → Ngân hàng (nộp tiền vào tài khoản)' : 'Ngân hàng → Tiền mặt (rút về két)'}{bal ? ` · còn ${fmt(bal[k])}` : ''}</button>)}</div>
      <label className="lbl" htmlFor="cq-amt">Số tiền (đ)</label>
      <NumInput id="cq-amt" money autoFocus className="fld !h-11 !text-[18px] font-bold text-right num" value={amt} live={setAmt} onCommit={setAmt} />
      <label className="lbl" htmlFor="cq-note">Ghi chú</label><input id="cq-note" className="fld" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD nộp tiền bán tuần" />
      <span className="text-[11.5px] text-muted">Ghi 2 dòng cùng số CQ…: chi quỹ nguồn, thu quỹ đích. Tổng tiền của tiệm không đổi.</span>
      {err && <div className="alert bad" role="alert"><span>{err}</span></div>}
    </div>
  </Modal>;
}
