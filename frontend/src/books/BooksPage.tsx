/* Lát C · B8 Sổ chứng từ (DUYỆT WIREFRAME Mua hàng · Sổ chứng từ · Lát C, 2026-10-19; wireframe so-chung-tu.html, #/so-chung-tu, Alt+Y ở mọi trang).
   Lọc ngày: Hôm nay · Tuần · Tháng (mặc định) · Năm · Từ … đến … (ô lịch, được năm trước; đến trống = hôm nay) · chip 9 loại · tìm không dấu.
   Bảng (điện thoại: thẻ) · ↑↓ Enter mở · thanh tổng theo bộ lọc · Xuất Excel. Hộp chứng từ: chi tiết + nút theo loại (In lại · Trả hàng · Mở …).
   Máy chủ chia trang 50 dòng, kiểm quyền (nhân viên ngoài không có phiếu nhập / trả NCC / thu-chi). */
import { vcReprint } from '../pos/VcBox';
import { CName } from '../ui/CName';
import { rcnDoc } from '../lib/recon';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Download, Menu, Printer, ShoppingCart, SlidersHorizontal, X } from 'lucide-react';
import { customers } from '../data/mock';
import { phonesOf } from '../lib/party';
import { Combo } from '../ui/Combo';
import { useEffect, useRef, useState } from 'react';
import { api, ApiErr, MOCK } from '../lib/api';
import { BNAME, BTYPES, bqs, collect, search, type BK, type BQ, type BRes, type BRow } from '../lib/books';
import { fmt } from '../lib/pricing';
import { dmy, docDC, docPC, docPN, docTN, offIso } from '../lib/pur';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { usePageKeys, KeysBtn } from '../ui/Keys';
import { Modal } from '../ui/Modal';
import { PinModal } from '../pos/Modals';
import { undoGh } from '../items/MergeBox';
import { PrintModal, type PrintDoc } from '../ui/Print';

type Dk = 'today' | 'week' | 'month' | 'year' | 'c';
const DKS: [Dk, string][] = [['today', 'Hôm nay'], ['week', 'Tuần'], ['month', 'Tháng'], ['year', 'Năm'], ['c', 'Từ … đến …']];
function range(k: Dk, f: string, t: string): [string | null, string | null] {
  const d = new Date();
  if (k === 'today') return [offIso(0), null];
  if (k === 'week') return [offIso(-6), null];
  if (k === 'month') return [offIso(1 - d.getDate()), null];
  if (k === 'year') return [`${d.getFullYear()}-01-01`, null];
  return [f || null, t || null];
}

export function BooksPage() {
  const pos = usePos(), mgr = pos.role !== 'nv';
  const q0 = new URLSearchParams(location.hash.split('?')[1] ?? '').get('q') ?? ''; /* F1 Sổ quỹ: bấm số chứng từ → #/so-chung-tu?q=… (tìm trong năm) */
  const [dk, setDk] = useState<Dk>(q0 ? 'year' : 'month'), [df, setDf] = useState(''), [dt, setDt] = useState(''), [q, setQ] = useState(q0), [page, setPage] = useState(1);
  const [on, setOn] = useState<BK[]>(BTYPES.map((t) => t[0])), [sel, setSel] = useState(0), [open, setOpen] = useState<BRow | null>(null), [flt, setFlt] = useState(false);
  const [drawer, setDrawer] = useState(false), [prt, setPrt] = useState<PrintDoc | null>(null), [mh, setMh] = useState(''), [gt, setGt] = useState(''); /* MHH-1 A3 */
  const qRef = useRef<HTMLInputElement>(null);
  usePageKeys([['/', 'Về ô tìm'], ['↑ ↓ · Enter', 'Chọn chứng từ · mở'], ['Alt+P', 'Trong hộp chứng từ: in lại']]);
  const [from, to] = range(dk, df, dt);
  const bq: BQ = { from, to, types: on, q, page, ...(mh ? { buyer: mh } : {}), ...(gt ? { ref: gt } : {}) };
  const res = useQuery({
    queryKey: ['books', bq, mgr, MOCK && pos.hist.length, MOCK && pos.pur],
    queryFn: () => (MOCK ? Promise.resolve(search(collect({ hist: pos.hist, rets: pos.rets, docs: pos.docs, pur: pos.pur, cash: pos.cash }), bq, mgr)) : api.get<BRes>('books?' + bqs(bq))),
    placeholderData: (p) => p,
  });
  const r = res.data, rows = r?.rows ?? [];
  useEffect(() => { setSel(0); }, [dk, df, dt, q, on.join(), page, mh, gt]);
  useEffect(() => { qRef.current?.focus(); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === '/' && !(document.activeElement instanceof HTMLInputElement) && !document.querySelector('[data-modal]')) { e.preventDefault(); qRef.current?.focus(); } };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, []);
  const keyQ = (e: React.KeyboardEvent) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && rows.length) { e.preventDefault(); const n = (sel + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length; setSel(n); requestAnimationFrame(() => document.querySelector(`[data-row="${n}"]`)?.scrollIntoView({ block: 'nearest' })); }
    if (e.key === 'Enter' && rows[sel]) { e.preventDefault(); setOpen(rows[sel]); }
  };
  const xls = async () => {
    if (MOCK) { pos.toast(`Xuất Excel ${r?.n ?? 0} chứng từ theo bộ lọc (dữ liệu giả: bản thật máy chủ tạo file)`); return; }
    try { pos.toast('Đã tải ' + await api.download('books.xlsx?' + bqs(bq), 'so-chung-tu.xlsx')); } catch (e) { pos.toast('Chưa xuất được: ' + (e instanceof ApiErr ? e.message : String(e))); }
  };
  const allowed = (k: BK) => !r || r.types.includes(k);

  return (
    <div className="flex flex-col h-dvh">
      <header className="flex items-center gap-2 h-12 px-2.5 bg-surface border-b border-line flex-none">
        <button className="btn ghost ib" onClick={() => setDrawer(true)} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
        <span className="grid place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold">SP</span>
        <b className="text-[13px]">Sổ chứng từ</b>
        <span className="flex-1" />
        <a className="btn" href="#/"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a>
      </header>
      <div className="flex flex-col gap-1.5 px-2.5 py-2 border-b border-line" data-testid="sc-flt">
        <div className="flex gap-1.5">
          <input ref={qRef} id="sc-q" className="fld flex-1 min-w-0 touch-in" autoComplete="off" aria-label="Tìm chứng từ" placeholder="Tìm: số chứng từ, khách, NCC, tên hàng (không dấu được) · / về ô tìm"
            value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} onKeyDown={keyQ} />
          <button className="btn sm:hidden" id="sc-more" aria-expanded={flt} onClick={() => setFlt(!flt)}><SlidersHorizontal />Lọc</button>
        </div>
        <div className={`flex flex-wrap items-center gap-1 ${flt ? '' : 'max-sm:hidden'}`} role="radiogroup" aria-label="Ngày" data-testid="sc-d">
          <span className="text-[12px] text-muted w-12 flex-none">Ngày</span>
          {DKS.map(([k, n]) => <button key={k} role="radio" aria-checked={dk === k} data-dk={k} className={`btn sm ${dk === k ? 'pri' : ''}`} onClick={() => { setDk(k); setPage(1); }}>{n}</button>)}
          {dk === 'c' && <>
            <label className="text-[12px] inline-flex items-center gap-1">Từ <input type="date" id="sc-f" className="fld !h-8 !w-auto" max={offIso(0)} value={df} onChange={(e) => { setDf(e.target.value); setPage(1); }} /></label>
            <label className="text-[12px] inline-flex items-center gap-1">đến <input type="date" id="sc-t" className="fld !h-8 !w-auto" max={offIso(0)} value={dt} onChange={(e) => { setDt(e.target.value); setPage(1); }} /></label>
            {!dt && <span className="text-[11.5px] text-muted">(trống = hôm nay)</span>}</>}
        </div>
        <div className={`flex flex-wrap items-center gap-1 ${flt ? '' : 'max-sm:hidden'}`} aria-label="Loại chứng từ" data-testid="sc-types">
          <span className="text-[12px] text-muted w-12 flex-none">Loại</span>
          {BTYPES.map(([k, n]) => { const ok = allowed(k); return <button key={k} data-ty={k} aria-pressed={ok && on.includes(k)} disabled={!ok} title={ok ? '' : 'Nhân viên ngoài không xem loại này (lộ giá nhập / quỹ)'}
            className={`btn sm ${ok && on.includes(k) ? 'pri' : ''} ${ok ? '' : 'line-through'}`} onClick={() => { setOn(on.includes(k) ? on.filter((x) => x !== k) : [...on, k]); setPage(1); }}>{n}</button>; })}
          {(() => { const all = BTYPES.filter((t) => allowed(t[0])).every((t) => on.includes(t[0])); return <button className="btn ghost sm" data-testid="sc-all" onClick={() => { setOn(all ? [] : BTYPES.map((t) => t[0])); setPage(1); }}>{all ? 'Bỏ chọn tất cả' : 'Tất cả'}</button>; })()}
        </div>
        <div className={`flex flex-wrap items-center gap-1 ${flt || mh || gt ? '' : 'max-sm:hidden'}`} data-testid="sc-who">
          <span className="text-[12px] text-muted w-12 flex-none">Người</span>
          {([['mh', 'Người mua hộ', mh, setMh], ['gt', 'Người giới thiệu', gt, setGt]] as const).map(([id, n, v, set]) => <span key={id} className="inline-flex items-center gap-0.5 min-w-0 max-w-full">
            <Combo id={'sc-' + id} label={n} ph={n + ': gõ tên / SĐT'} wrap="block w-56 max-w-[calc(100vw-6.5rem)]" className="!h-8 w-full" value={v} onPick={(x) => { set(x); setPage(1); }}
              items={() => customers.filter((c) => c.id !== 'walk').map((c) => ({ v: c.id, t: c.name, s: phonesOf(c).map((p) => p.n).join(' · ') }))} />
            {v && <button className="btn ghost ib sm flex-none" aria-label={'Bỏ lọc ' + n.toLowerCase()} onClick={() => { set(''); setPage(1); document.getElementById('sc-' + id)?.focus(); }}><X /></button>}</span>)}
          {(mh || gt) && <span className="text-[11.5px] text-muted">chỉ HĐ bán + phiếu trả</span>}
        </div>
      </div>

      <main className="flex-1 min-h-0 overflow-auto" aria-label="Chứng từ">
        <table className="w-full text-[12.5px] border-collapse max-sm:block" data-testid="sc-table">
          <thead className="max-sm:hidden"><tr className="border-b border-line">{['Ngày', 'Số', 'Loại', 'Khách / NCC', 'Tiền', 'Trạng thái', 'Người lập'].map((h, i) =>
            <th key={h} className={`sticky top-0 bg-surface-2 py-1.5 px-2 font-medium text-[11.5px] text-muted ${i === 4 ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
          <tbody className="max-sm:block">{rows.map((x, i) => (
            <tr key={x.k + x.no} data-row={i} data-no={x.no} data-ty={x.k} onClick={() => { setSel(i); setOpen(x); }}
              className={`border-b border-line cursor-pointer hover:bg-surface-2 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:px-2 max-sm:py-1.5 ${i === sel ? 'bg-primary/8 shadow-[inset_3px_0_0_var(--primary)]' : ''}`}>
              <td className="py-1.5 px-2 max-sm:p-0 max-sm:text-[11.5px] max-sm:text-muted whitespace-nowrap c-d">{dmy(x.d)}{x.tm && ' ' + x.tm}</td>
              <td className="py-1.5 px-2 max-sm:p-0 max-sm:col-start-1 font-semibold">{x.no}{x.sub && <span className="block text-[11px] text-muted font-normal">{x.sub}</span>}</td>
              <td className="py-1.5 px-2 max-sm:hidden">{BNAME[x.k]}</td>
              <td className="py-1.5 px-2 max-sm:p-0 max-sm:col-start-1 [overflow-wrap:anywhere]"><CName name={x.who} nick={x.nk ?? ''} cid={x.cid} /><span className="sm:hidden text-muted"> · {BNAME[x.k]}</span>
                {(x.mh || x.gt) && <span className="flex flex-wrap gap-1 mt-0.5" data-testid="sc-roles">{x.mh && <span className="tag !whitespace-normal !h-auto">Mua hộ: {x.mh}</span>}{x.gt && <span className="tag !whitespace-normal !h-auto">Giới thiệu: {x.gt}</span>}</span>}</td>
              <td className="py-1.5 px-2 max-sm:p-0 text-right num font-semibold max-sm:col-start-2 max-sm:row-start-1 max-sm:row-span-2 max-sm:self-center">{x.amt == null ? '—' : fmt(x.amt)}</td>
              <td className="py-1.5 px-2 max-sm:p-0 max-sm:col-start-2 max-sm:text-[11.5px] max-sm:text-right">{x.st}</td>
              <td className="py-1.5 px-2 max-sm:hidden">{x.by}</td>
            </tr>))}</tbody>
        </table>
        {!rows.length && <div className="text-center text-muted py-10">{res.isLoading ? 'Đang tải…' : res.isError ? 'Chưa tải được sổ chứng từ' : 'Không có chứng từ khớp bộ lọc'}</div>}
      </main>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 border-t-2 border-fg bg-surface text-[12.5px]" data-testid="sc-sum">
        <span><b className="num text-[15px]">{r?.n ?? 0}</b> chứng từ</span>
        {r && <><span>Bán <b className="num">{fmt(r.sum.ban)}</b></span>
          {r.sum.nhap != null && <><span>Nhập <b className="num">{fmt(r.sum.nhap)}</b></span><span>Thu <b className="num">{fmt(r.sum.thu ?? 0)}</b></span><span>Chi <b className="num">{fmt(r.sum.chi ?? 0)}</b></span></>}</>}
        <span className="flex-1" />
        {r && r.pages > 1 && <span className="inline-flex items-center gap-1" data-testid="sc-page"><button className="btn ghost ib sm" aria-label="Trang trước" disabled={r.page <= 1} onClick={() => setPage(r.page - 1)}><ArrowLeft /></button>
          Trang {r.page}/{r.pages}<button className="btn ghost ib sm" aria-label="Trang sau" disabled={r.page >= r.pages} onClick={() => setPage(r.page + 1)}><ArrowRight /></button></span>}
        <button className="btn sm" id="sc-xls" onClick={() => void xls()}><Download />Xuất Excel</button>
      </div>

      {open && <DocBox x={open} onClose={() => setOpen(null)} onPrint={setPrt} />}
      {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
      <Drawer open={drawer} onClose={() => setDrawer(false)} />
    </div>
  );
}

/* hộp chứng từ: chi tiết + nút theo loại. In lại dùng đúng mẫu in đang có; HĐ bán / báo giá mở hộp của chúng (in, đổi / trả ở đó) */
function DocBox({ x, onClose, onPrint }: { x: BRow; onClose: () => void; onPrint: (d: PrintDoc) => void }) {
  const pos = usePos(), P = pos.pur;
  const go = (h: string) => { onClose(); location.hash = h; };
  const [pin, setPin] = useState(false);
  const reprint = async () => {
    try {
      if (x.k === 'pn' && P.rc.some((r) => r.no === x.no)) { const r = P.rc.find((y) => y.no === x.no)!; onPrint(docPN(P, x.no, r.sid && !MOCK ? (await pos.purLedger(r.sid, r.invD ?? offIso(r.off))).head : undefined)); return; }
      if (x.k === 'tn' && P.tn.some((t) => t.no === x.no)) { onPrint(docTN(P, x.no)); return; }
      if (x.k === 'tc' && [...P.pc, ...P.pt].some((v) => v.no === x.no)) { onPrint(docPC(P, x.no)); return; }
      if (x.k === 'dc' && (P.adj ?? []).some((v) => v.no === x.no)) { onPrint(docDC(P, x.no)); return; }
      if (x.k === 'bb' && x.pid) { /* Lát E: in lại đúng biên bản lúc chốt */
        const kind = x.ncc ? 'ncc' : 'kh', st = await pos.rcnGet(kind, x.pid), c = st.list.find((y) => y.no === x.no);
        if (c) { onPrint(rcnDoc({ kind, name: x.who, rows: st.rows, last: null }, c.from, c.to, c)); return; }
      }
      if (x.k === 'pmh') { await vcReprint(x.no, pos.toast); return; }
      if (x.k === 'ban' || x.k === 'tra') { go('#/?hd=' + encodeURIComponent(x.k === 'ban' ? x.no : x.ref ?? '')); return; }
      if (x.k === 'bg' || x.k === 'dd' || x.k === 'gh') { go('#/bao-gia?sel=' + encodeURIComponent(x.ref ?? x.no)); return; }
      pos.toast('Chứng từ này in ở màn của nó (' + BNAME[x.k] + ')');
    } catch (e) { pos.toast('Chưa in được: ' + (e instanceof ApiErr ? e.message : String(e))); }
  };
  const KV = ({ k, children }: { k: string; children: React.ReactNode }) => <><span className="text-muted">{k}</span><span className="min-w-0">{children}</span></>;
  return (
    <Modal size="md" title={`${BNAME[x.k]} · ${x.no}`} onClose={onClose}
      footer={<><button className="btn mr-auto" onClick={onClose}>Đóng</button>
        <button className="btn" data-k="p" onClick={() => void reprint()}><Printer />In lại</button>
        {x.k === 'ban' && <button className="btn" onClick={() => go('#/?hd=' + encodeURIComponent(x.no))}>↩ Trả hàng</button>}
        {x.k === 'pmh' && x.ref && <button className="btn" onClick={() => go('#/?hd=' + encodeURIComponent(x.ref!))}>Mở HĐ phát</button>}
        {(x.k === 'bg' || x.k === 'dd' || x.k === 'gh') && <button className="btn pri" onClick={() => go('#/bao-gia?sel=' + encodeURIComponent(x.ref ?? x.no))}>Mở {x.k === 'bg' ? 'báo giá' : 'đơn đặt'}</button>}
        {(x.k === 'pn' || x.k === 'tn') && <button className="btn pri" onClick={() => go('#/mua-hang?no=' + encodeURIComponent(x.no))}>Mở ở Mua hàng</button>}
        {x.k === 'kho' && /^GH-\d+$/.test(x.no) && pos.role === 'chu' && <button className="btn" id="gh-undo" onClick={() => setPin(true)}>Hoàn tác gộp</button>}</>}>
      {pin && <PinModal chu msg={'Hoàn tác ' + x.no + ' (phiếu ngược, hàng cũ bán lại)'} onClose={() => setPin(false)} onOk={(t) => { setPin(false); void undoGh(x.no, t, pos.toast).then((ok) => ok && onClose()); }} />}
      <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[12.5px]" data-testid="sc-doc">
        <KV k="Ngày">{dmy(x.d)}{x.tm && ' ' + x.tm}</KV><KV k={/pn|tn/.test(x.k) ? 'NCC' : 'Khách / nơi'}>{x.who || '—'}</KV>
        {x.sub && <KV k="Ghi chú">{x.sub}</KV>}{x.ref && <KV k="Theo">{x.ref}</KV>}
        <KV k="Trạng thái">{x.st}</KV>{x.by && <KV k="Người lập">{x.by}</KV>}<KV k="Tiền"><b className="num">{x.amt == null ? '—' : fmt(x.amt) + 'đ'}</b></KV>
      </div>
      {!!x.lines?.length && <table className="w-full text-[12.5px] border-collapse mt-2.5"><thead><tr className="border-b border-line"><th className="text-left py-1 text-muted font-medium">Hàng</th><th className="text-right py-1 text-muted font-medium">SL</th><th className="text-right py-1 text-muted font-medium">Thành tiền</th></tr></thead>
        <tbody>{x.lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1">{l.name}{l.now && <span className="block text-[11px] text-muted" data-testid="sc-now">→ nay là {l.now}</span>}</td><td className="py-1 text-right num">{fmt(l.qty)} {l.unit}</td><td className="py-1 text-right num">{l.total == null ? '—' : fmt(l.total)}</td></tr>)}</tbody></table>}
    </Modal>
  );
}
