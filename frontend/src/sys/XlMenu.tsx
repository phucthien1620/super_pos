/* Excel từng danh mục (DUYỆT WIREFRAME Excel từng danh mục · "đồng ý T-1…T-6", 2026-10-24 · wireframe _shared/xl.js):
   nút ⇅ Excel ▾ (Alt+X qua data-k) trên từng màn: Xuất tất cả / đang lọc / đã chọn / theo ngày + NCC (phiếu) · Tải mẫu · Nhập từ file… · Lịch sử nhập.
   Hộp Xuất: phạm vi, xem trước từng trang tính (máy chủ trả 6 dòng đầu, cùng nguồn với file), Người nhà cần PIN Chủ (quyền C), Ctrl+Enter xuất.
   Hộp Nhập: bước 2–5 của trang Nhập / xuất (ImportFlow, một bộ code). Nhân viên ngoài không có nút (máy chủ cũng chặn). */
import { popX } from '../ui/Combo';
import { FileSpreadsheet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import { PinModal } from '../pos/Modals';
import { usePos } from '../pos/usePos';
import { Modal } from '../ui/Modal';
import { ImportFlow, KIND, msgOf, type Kind } from './ImportFlow';

export type XK = Kind | 'pn' | 'po';
type Sc = 'all' | 'filt' | 'sel' | 'day';
export interface XlCfg { kind: XK; title: string; unit: string; all: number; filt?: string[] | null; sel?: string[]; dates?: boolean; sups?: [string, string][]; imp?: Kind[]; tpl?: boolean }
type Pv = { count: string; n: number; sheets: { name: string; cols: string[]; n: number; rows: unknown[][] }[]; warn?: string[] };
const PER: [string, string][] = [['d0', 'Hôm nay'], ['d7', '7 ngày'], ['m0', 'Tháng này'], ['m1', 'Tháng trước'], ['tu', 'Từ… đến…']];

export function XlBtn(c: XlCfg) {
  const pos = usePos(), [open, setOpen] = useState(false), [dlg, setDlg] = useState<{ k: 'x'; sc: Sc } | { k: 'i' } | null>(null), ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const f = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', f);
    setTimeout(() => ref.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus());
    return () => document.removeEventListener('mousedown', f);
  }, [open]);
  if (pos.role === 'nv') return null;
  const nf = c.filt?.length, ns = c.sel?.length ?? 0;
  const go = (x: typeof dlg) => { setOpen(false); setDlg(x); };
  const tpl = () => { setOpen(false); api.download('imports/template/' + c.kind, 'mau.xlsx').then((f) => pos.toast('Đã tải mẫu ' + f)).catch((e) => pos.toast(msgOf(e))); };
  const key = (e: React.KeyboardEvent) => {
    if (!open) return; /* hộp Xuất / Nhập nằm trong nút: phím của hộp không qua menu (Esc đóng hộp, ↑↓ trong bảng) */
    const it = [...(ref.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])], i = it.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); ref.current?.querySelector<HTMLElement>('button')?.focus(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); it[(i + (e.key === 'ArrowDown' ? 1 : -1) + it.length) % it.length]?.focus(); }
  };
  const mi = 'btn sm justify-start w-full';
  return <span className="relative inline-flex" ref={ref} onKeyDown={key}>
    <button className="btn sm" data-k="x" id={'xl-b-' + c.kind} data-testid="xl-btn" aria-haspopup="menu" aria-expanded={open} title="Excel: xuất / tải mẫu / nhập (Alt+X)" onClick={() => setOpen(!open)}>
      <FileSpreadsheet />Excel ▾</button>
    {open && <div style={popX(ref.current)} className={`absolute top-full mt-1 z-30 w-64 bg-surface border border-line rounded-lg shadow-[var(--sh)] p-1.5 flex flex-col gap-1 text-[12.5px]`} role="menu" data-testid="xl-pop">
      <button className={mi} role="menuitem" data-testid="xl-all" onClick={() => go({ k: 'x', sc: 'all' })}>Xuất tất cả ({fmt(c.all)} {c.unit})</button>
      {nf != null && <button className={mi} role="menuitem" data-testid="xl-filt" onClick={() => go({ k: 'x', sc: 'filt' })}>Xuất đang lọc ({fmt(nf)})</button>}
      {ns > 0 && <button className={mi} role="menuitem" data-testid="xl-sel" onClick={() => go({ k: 'x', sc: 'sel' })}>Xuất đã chọn ({fmt(ns)})</button>}
      {c.dates && <button className={mi} role="menuitem" data-testid="xl-day" onClick={() => go({ k: 'x', sc: 'day' })}>Xuất theo ngày / NCC…</button>}
      {(c.tpl || c.imp) && <hr className="border-line my-0.5" />}
      {c.tpl && <button className={mi} role="menuitem" data-testid="xl-tpl" onClick={tpl}>Tải mẫu trống</button>}
      {c.imp && <button className={mi} role="menuitem" data-testid="xl-imp" onClick={() => go({ k: 'i' })}>Nhập từ file…</button>}
      {c.imp && <a className={mi} role="menuitem" href="#/nhap-xuat">Lịch sử nhập / hoàn tác →</a>}
      <span className="text-[11px] text-muted px-1">{pos.role === 'nha' ? 'Người nhà xuất: cần PIN Chủ duyệt. ' : ''}Mỗi lần xuất ghi nhật ký (ai, phạm vi, số dòng).</span>
    </div>}
    {dlg?.k === 'x' && <XlExport cfg={c} sc={dlg.sc} onClose={() => setDlg(null)} />}
    {dlg?.k === 'i' && <XlImport kinds={c.imp!} title={c.title} onClose={() => setDlg(null)} />}
  </span>;
}

/* hộp Xuất: phạm vi (D-1: không chọn gì = đang lọc nếu có lọc) · ngày + NCC cho phiếu · xem trước do máy chủ trả · PIN Chủ cho Người nhà */
export function XlExport({ cfg: c, sc: sc0, onClose }: { cfg: XlCfg; sc?: Sc; onClose: () => void }) {
  const pos = usePos(), nha = pos.role === 'nha';
  const [sc, setSc] = useState<Sc>(sc0 ?? (c.sel?.length ? 'sel' : c.filt ? 'filt' : 'all')), [per, setPer] = useState('m0'), [from, setFrom] = useState(''), [to, setTo] = useState(''), [sup, setSup] = useState('');
  const [pv, setPv] = useState<Pv | null>(null), [tab, setTab] = useState(0), [err, setErr] = useState(''), [pin, setPin] = useState(false), [busy, setBusy] = useState(false);
  /* phiếu nhập / đơn mua: tên hàng gồm tên loại (nhớ theo máy) */
  const doc = c.kind === 'pn' || c.kind === 'po', [fn, setFn0] = useState(() => { try { return localStorage.getItem('xl-fn') !== '0'; } catch { return true; } });
  const setFn = (v: boolean) => { setFn0(v); try { localStorage.setItem('xl-fn', v ? '1' : '0'); } catch { /* không lưu được thì thôi */ } };
  /* NX-3: Danh mục hàng — kiểu file: như mẫu nhập (3 trang) / một trang, mỗi loại một dòng (nhớ theo máy) */
  const dm = c.kind === 'dm', [flat, setFlat0] = useState(() => { try { return localStorage.getItem('xl-flat') === '1'; } catch { return false; } });
  const setFlat = (v: boolean) => { setFlat0(v); try { localStorage.setItem('xl-flat', v ? '1' : '0'); } catch { /* không lưu được thì thôi */ } };
  const body = () => ({ sc, ids: sc === 'sel' ? c.sel : sc === 'filt' ? c.filt ?? [] : undefined, per, from, to, sup, ...(doc ? { fn } : {}), ...(dm && flat ? { flat: true } : {}) });
  useEffect(() => {
    if (MOCK) return;
    let live = true;
    setErr('');
    api.post<Pv>('imports/export/' + c.kind, { ...body(), preview: true }).then((r) => { if (live) { setPv(r); setTab((t) => Math.min(t, r.sheets.length - 1)); } }).catch((e) => live && setErr(msgOf(e)));
    return () => { live = false; };
  }, [sc, per, from, to, sup, fn, flat]); // eslint-disable-line react-hooks/exhaustive-deps
  const scs: [Sc, string][] = [...(c.sel?.length ? [['sel', `Đã chọn (${fmt(c.sel.length)})`] as [Sc, string]] : []), ...(c.filt ? [['filt', `Đang lọc (${fmt(c.filt.length)})`] as [Sc, string]] : []),
    ['all', c.all < 0 ? 'Tất cả' : `Tất cả (${fmt(c.all)})`], /* all < 0: nơi gọi không biết số dòng (thẻ ở trang Nhập / xuất) */ ...(c.dates ? [['day', 'Theo ngày'] as [Sc, string]] : [])];
  const go = async (appr?: string) => {
    if (busy || !pv?.n) return;
    if (nha && !appr) { setPin(true); return; }
    setBusy(true);
    try {
      const f = await api.download('imports/export/' + c.kind, 'xuat.xlsx', { ...body(), appr });
      pos.toast(`Đã xuất ${f} · ${pv.count}${pv.sheets.length > 1 ? ` · ${pv.sheets.length} trang tính` : ''} · đã ghi nhật ký${appr ? ' (Chủ duyệt)' : ''}`); onClose();
    } catch (e) { setErr(msgOf(e)); } finally { setBusy(false); }
  };
  const sh = pv?.sheets[tab], seg = 'flex gap-1 flex-wrap';
  const cell = (v: unknown) => (typeof v === 'number' ? fmt(v) : v == null ? '' : String(v));
  return <>
    <Modal size="lg" title={'Xuất Excel · ' + c.title} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" id="xl-go" data-testid="xl-go" disabled={MOCK || busy || !pv?.n} onClick={() => go()}>XUẤT FILE{nha ? ' (PIN Chủ)' : ''}</button></>}>
      <div data-testid="xl-exp" className="flex flex-col gap-2 text-[12.5px]">
        {MOCK && <div className="border-2 border-line rounded-lg p-2">Bản dữ liệu giả: xuất Excel cần máy chủ (chạy bản thật).</div>}
        <div><span className="lbl">Phạm vi</span><div className={seg} role="radiogroup" aria-label="Phạm vi xuất">{scs.map(([k, t]) =>
          <button key={k} role="radio" aria-checked={sc === k} id={'xl-sc-' + k} className={`btn sm ${sc === k ? 'pri' : ''}`} onClick={() => setSc(k)}>{t}</button>)}</div></div>
        {sc === 'day' && <div className="flex flex-col gap-1.5">
          <div className={seg} role="radiogroup" aria-label="Khoảng ngày">{PER.map(([k, t]) => <button key={k} role="radio" aria-checked={per === k} className={`btn sm ${per === k ? 'pri' : ''}`} onClick={() => setPer(k)}>{t}</button>)}</div>
          {per === 'tu' && <div className="flex gap-2 flex-wrap"><label className="lbl">Từ <input className="fld !w-auto" type="date" id="xl-from" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label className="lbl">Đến <input className="fld !w-auto" type="date" id="xl-to" value={to} onChange={(e) => setTo(e.target.value)} /></label></div>}
          <label className="lbl">NCC <select className="fld !w-auto" id="xl-sup" value={sup} onChange={(e) => setSup(e.target.value)}><option value="">Tất cả NCC</option>{(c.sups ?? []).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        </div>}
        {doc && <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" id="xl-fn" checked={fn} onChange={(e) => setFn(e.target.checked)} />
          Tên hàng gồm tên loại <span className="text-muted">(VD "Mũi khoan sắt Ø4" · cột Loại vẫn giữ để lọc)</span></label>}
        {dm && <div><span className="lbl">Kiểu file</span><div className={seg} role="radiogroup" aria-label="Kiểu file">
          {([[false, 'Như mẫu nhập (3 trang)'], [true, 'Một trang, mỗi loại một dòng']] as const).map(([v, t]) =>
            <button key={t} role="radio" aria-checked={flat === v} id={'xl-flat-' + (v ? '1' : '0')} className={`btn sm ${flat === v ? 'pri' : ''}`} onClick={() => setFlat(v)}>{t}</button>)}</div>
          <p className="m-0 mt-1 text-[11.5px] text-muted" data-testid="xl-flatnote">{flat
            ? 'Mỗi dòng một món bán được (hàng nhiều loại: mỗi loại một dòng, đủ thông tin). Đưa sang phần mềm khác: dùng cột Mã số làm mã hàng. Nhập lại vào Super POS được.'
            : 'Cơ bản · Loại · Bổ sung: sửa rồi nhập lại vào Super POS.'}</p></div>}
        {pv && <p className="m-0" data-testid="xl-cnt"><b>{pv.count}</b></p>}
        {!!pv?.warn?.length && <div className="alert warn !block" role="alert" data-testid="xl-warn"><b>{pv.warn.length} Mã SP trùng nhau</b> (Mã số không trùng, vẫn xuất được). Nên sửa trước khi đưa sang phần mềm khác lấy cột Mã SP làm mã hàng:
          <ul className="m-0 mt-1 pl-4">{pv.warn.slice(0, 5).map((w) => <li key={w} className="[overflow-wrap:anywhere]">{w}</li>)}{pv.warn.length > 5 && <li>… và {pv.warn.length - 5} chỗ khác</li>}</ul></div>}
        <span className="text-[11.5px] text-muted">Xem trước file: bảng phẳng, mỗi ô một giá trị, không gộp ô; số tiền / SL là số, mã là chữ giữ số 0 đầu.</span>
        {pv && pv.sheets.length > 1 && <div className={seg} role="tablist">{pv.sheets.map((s, i) => <button key={s.name} role="tab" aria-selected={i === tab} data-testid="xl-tab" className={`btn sm ${i === tab ? 'pri' : ''}`} onClick={() => setTab(i)}>Trang tính: {s.name} ({fmt(s.n)})</button>)}</div>}
        {sh && <div className="overflow-auto max-h-[300px] border border-line rounded" data-testid="xl-pv"><table className="text-[11.5px] border-collapse whitespace-nowrap">
          <thead><tr>{sh.cols.map((h) => <th key={h} className="sticky top-0 bg-surface-2 border border-line px-1.5 py-0.5 text-left">{h}</th>)}</tr></thead>
          <tbody>{sh.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={`border border-line px-1.5 py-0.5 ${typeof v === 'number' ? 'text-right num' : ''}`}>{cell(v)}</td>)}</tr>)}
            {sh.n > sh.rows.length && <tr><td colSpan={sh.cols.length} className="border border-line px-1.5 py-0.5 text-muted">… còn {fmt(sh.n - sh.rows.length)} dòng</td></tr>}
            {!sh.n && <tr><td colSpan={sh.cols.length} className="border border-line px-1.5 py-1 text-muted">Không có dòng nào trong phạm vi này</td></tr>}</tbody></table></div>}
        {nha && <p className="m-0 text-[12px]" data-testid="xl-pinnote">Người nhà xuất file: cần <b>PIN Chủ</b> duyệt (file có giá vốn, danh sách khách / NCC).</p>}
        {err && <div className="border-2 border-danger rounded-lg p-2" role="alert" data-testid="xl-err">{err}</div>}
      </div>
    </Modal>
    {pin && <PinModal chu msg="Người nhà xuất file Excel" onClose={() => setPin(false)} onOk={(t) => void go(t)} />}
  </>;
}

/* hộp Nhập tại màn: cùng bước 2–5 với trang Nhập / xuất (ImportFlow; NX-2 thêm Ghép cột) */
export function XlImport({ kinds, title, onClose }: { kinds: Kind[]; title: string; onClose: () => void }) {
  const pos = usePos(), [step, setStep] = useState(2);
  return <Modal size="xl" title={`Nhập từ Excel · ${title}`} onClose={onClose}
    footer={<button className="btn" onClick={onClose}>Đóng</button>}>
    <div className="flex flex-col gap-2" data-testid="xl-impbox">
      {MOCK ? <div className="border-2 border-line rounded-lg p-3">Bản dữ liệu giả: nhập Excel cần máy chủ (chạy bản thật).</div> : <>
        <div className="flex gap-1 flex-wrap text-[12px]" aria-label="Các bước">{[[2, '1 · Chọn file'], [3, '2 · Ghép cột (file khác mẫu)'], [4, '3 · Kiểm tra (chưa ghi gì)'], [5, '4 · Ghi lô']].map(([n, t]) =>
          <span key={n} className={`border-2 rounded px-2 ${step === n ? 'border-text font-bold' : 'border-line text-muted'}`}>{t}</span>)}</div>
        <ImportFlow kinds={kinds} step={step} setStep={setStep} inModal onLot={(l) => pos.toast(`Đã ghi lô ${l.no} (${KIND[l.kind]}): ${fmt(l.counts.new)} mới · ${fmt(l.counts.upd)} cập nhật`)} />
      </>}
    </div>
  </Modal>;
}
