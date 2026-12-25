import { tbC } from '../ui/tab';
import { useQuery } from '@tanstack/react-query';
import { HardHat, Menu, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { api, ApiErr, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import { offIso } from '../lib/pur';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { kindOf, WhoModal, type Ppl } from '../pos/WhoModal';
import { KeysBtn, usePageKeys } from '../ui/Keys';
import { K, Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { ScTab } from './ScTab';

/* HH-5b Dịch vụ › Công thợ / xe (DUYỆT WIREFRAME HH-5b mục 3 + 4, "đồng ý HH-C5b"): màn đầu của menu Dịch vụ (Phiếu sửa chữa / Bảo hành vào sau cùng menu).
   Chưa giao thợ → giao ngay · Phải trả thợ / xe (Chủ + Người nhà): Trả công tiền mặt / CK / trừ nợ, trừ việc cũ trước; xe ngoài trả ở Giao nhận › Nộp tiền (mặc định a: chỉ hiện)
   · Công theo người: số việc, thu khách, không thu (bảo hành), trả người làm (Chủ + Người nhà), hỗ trợ phí giao. Lọc Kỳ + Nguồn. */
interface WRow { id: number | string; no: string; at: string; src: string; name: string; q: number; who: string; whoName: string; thu: number; wty: number; pay?: number; paid?: number; back: boolean; ro?: boolean; nop?: string }
interface WRes extends Ppl { rows: WRow[]; from: string; to: string }
const SRC: [string, string, boolean?][] = [['', 'Tất cả'], ['hd', 'HĐ bán'], ['giao', 'Giao hàng'], ['sc', 'Phiếu sửa chữa'], ['bh', 'Bảo hành']] /* DV-C2: thợ ngoài sửa món phiếu sửa (không HĐ) */;
const SRCN: Record<string, string> = { hd: 'HĐ bán', giao: 'Giao hàng', sc: 'Phiếu sửa chữa', bh: 'Bảo hành' };
type Ky = 'm' | 'p' | 'c';
const span = (k: Ky, df: string, dt: string): [string, string] => {
  const d = new Date(), t = offIso(0);
  if (k === 'm') return [offIso(1 - d.getDate()), t];
  if (k === 'p') { const e = new Date(d.getFullYear(), d.getMonth(), 0); return [offIso(1 - d.getDate() - e.getDate()), offIso(-d.getDate())]; }
  return [df || offIso(1 - d.getDate()), dt || t];
};
const msg = (e: unknown) => (e instanceof ApiErr ? e.message : String(e));
const N = ({ v }: { v: number }) => <span className="num whitespace-nowrap">{fmt(v)}</span>;

export function WorkPage() {
  const pos = usePos(), mgr = pos.role !== 'nv';
  /* DV-C1: menu Dịch vụ mở tab Phiếu sửa / BH (#/dich-vu?sc=SC… mở đúng phiếu); #/dich-vu?cong = Công thợ / xe */
  const [pg, setPg] = useState<'sc' | 'cong'>(() => (/[?&]cong/.test(location.hash) ? 'cong' : 'sc')), [scNo] = useState(() => /[?&]sc=(SC\d+)/.exec(location.hash)?.[1]);
  const [bgI] = useState(() => { const m = /[?&]bg=(\d+)/.exec(location.hash); return m ? +m[1] : undefined; }); /* DV-7 Việc "Chờ báo giá" */
  const [drawer, setDrawer] = useState(false), [tab, setTab] = useState<'tra' | 'cong'>(mgr ? 'tra' : 'cong'), [ky, setKy] = useState<Ky>('m'), [df, setDf] = useState(''), [dt, setDt] = useState('');
  const [src, setSrc] = useState(''), [giao, setGiao] = useState<WRow | null>(null), [pay, setPay] = useState<string | null>(null);
  const [from, to] = span(ky, df, dt);
  const res = useQuery({ queryKey: ['work', from, to], queryFn: () => api.get<WRes>(`sales/work?from=${from}&to=${to}`), enabled: !MOCK, placeholderData: (p) => p });
  const r = res.data, rows = (r?.rows ?? []).filter((x) => !src || x.src === src), reload = () => void res.refetch();
  const todo = (r?.rows ?? []).filter((x) => !x.who && !x.back);
  usePageKeys([['Alt+1 · Alt+2', 'Tab Phải trả · Công theo người'], ['Enter', 'Trong hộp: Giao / Trả công']]);
  const keys = (e: React.KeyboardEvent) => { if (e.altKey && (e.key === '1' || e.key === '2')) { e.preventDefault(); setTab(e.key === '1' && mgr ? 'tra' : 'cong'); } };

  /* Phải trả: theo đối tác ngoài */
  const ps = (r?.partners ?? []).map((p) => {
    const ws = rows.filter((x) => x.who === p.id && x.pay != null), due = ws.filter((x) => !x.ro).reduce((a, x) => a + x.pay! - x.paid!, 0);
    return { p, ws, a: ws.reduce((s, x) => s + x.pay!, 0), b: ws.reduce((s, x) => s + x.paid!, 0), due };
  }).filter((x) => x.ws.length);
  /* Công theo người */
  const by = new Map<string, { n: string; kind: string; c: number; thu: number; wty: number; pay: number }>();
  for (const x of rows) {
    if (!x.who || x.back) continue;
    const o = by.get(x.who) ?? { n: x.whoName, kind: x.who.startsWith('u:') ? 'Nhân viên' : 'Đối tác · ' + kindOf(r?.partners.find((p) => p.id === x.who)?.kind ?? ''), c: 0, thu: 0, wty: 0, pay: 0 };
    o.c++; o.thu += x.thu; o.wty += x.wty; o.pay += x.who.startsWith('u:') ? 0 : x.pay ?? 0; by.set(x.who, o);
  }
  const sup = rows.filter((x) => x.src === 'giao').reduce((a, x) => a + Math.max(0, (x.pay ?? 0) - x.thu), 0);

  return (
    <div className="flex flex-col h-dvh" onKeyDown={keys}>
      <header className="flex items-center gap-2 h-12 px-2.5 bg-surface border-b border-line flex-none">
        <button className="btn ghost ib" onClick={() => setDrawer(true)} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
        <span className="grid max-sm:hidden place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold">SP</span>
        <b className="text-[13px] whitespace-nowrap max-sm:hidden">Dịch vụ</b>
        <div className="flex gap-1 min-w-0 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Dịch vụ">{([['sc', 'Phiếu sửa / BH', 'Sửa / BH'], ['cong', 'Công thợ / xe', 'Công']] as const).map(([k, n, sh]) =>
          <button key={k} role="tab" data-pg={k} aria-selected={pg === k} aria-label={n} className={tbC(pg === k)} onClick={() => setPg(k)}><span className="max-[399px]:hidden">{n}</span><span className="min-[400px]:hidden">{sh}</span></button>)}</div><span className="flex-1" />
        <a className="btn" href="#/"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a>
      </header>
      <div className="flex-1 min-h-0 overflow-auto p-2.5 flex flex-col gap-2.5" data-testid="work">
        {MOCK ? <p className="text-muted">Dịch vụ (phiếu sửa, công thợ) cần máy chủ (bản thật).</p> : pg === 'sc' ? <ScTab open={scNo} bgI={bgI} /> : <>
          {todo.length > 0 && <section className="rounded-lg border border-line p-2" data-testid="w-todo">
            <b className="text-[13px]">Chưa giao thợ ({todo.length})</b>
            {todo.map((x) => <div key={x.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1 border-b border-line last:border-0 text-[12.5px]" data-rem={x.id}>
              <span className="tag warn">Chưa giao thợ</span><span className="num whitespace-nowrap">{x.no}</span><span className="flex-1 min-w-[160px]">{x.name} × {x.q}</span>
              <button className="btn sm" data-giao={x.id} onClick={() => setGiao(x)}>Giao thợ</button></div>)}
          </section>}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1" role="tablist">
              {mgr && <button role="tab" data-t="tra" aria-selected={tab === 'tra'} className={tbC(tab === 'tra')} onClick={() => setTab('tra')}>Phải trả thợ / xe</button>}
              <button role="tab" data-t="cong" aria-selected={tab === 'cong'} className={tbC(tab === 'cong')} onClick={() => setTab('cong')}>Công theo người</button>
            </div>
            <label className="text-[12px] inline-flex items-center gap-1">Kỳ <select id="w-ky" className="fld !h-8 !w-auto" value={ky} onChange={(e) => setKy(e.target.value as Ky)}>
              <option value="m">Tháng này</option><option value="p">Tháng trước</option><option value="c">Tuỳ chọn…</option></select></label>
            {ky === 'c' && <><label className="text-[12px] inline-flex items-center gap-1">Từ <input type="date" className="fld !h-8 !w-auto" value={df || from} max={offIso(0)} onChange={(e) => setDf(e.target.value)} /></label>
              <label className="text-[12px] inline-flex items-center gap-1">đến <input type="date" className="fld !h-8 !w-auto" value={dt || to} max={offIso(0)} onChange={(e) => setDt(e.target.value)} /></label></>}
            <label className="text-[12px] inline-flex items-center gap-1">Nguồn <select id="w-src" className="fld !h-8 !w-auto" value={src} onChange={(e) => setSrc(e.target.value)}>
              {SRC.map(([k, n, off]) => <option key={k} value={k} disabled={off}>{n}</option>)}</select></label>
          </div>
          {res.error && <div className="alert bad" role="alert">{msg(res.error)}</div>}
          {tab === 'tra' && mgr ? <>
            {/* điện thoại: thẻ (số + nút luôn thấy, không cuộn ngang) · màn rộng: bảng */}
            <div className="sm:hidden flex flex-col gap-2" data-testid="w-tra-m">{ps.map(({ p, ws, a, b, due }) => <div key={p.id} data-tho-m={p.id} className="rounded-lg border border-line p-2 text-[12.5px]">
              <div className="flex items-baseline gap-1.5 min-w-0"><b className="truncate">{p.name}</b><span className="tag flex-none">{kindOf(p.kind)}</span></div>
              <div className="text-[11.5px] text-muted">{p.phone}{p.debt > 0 && <> · đang nợ cửa hàng <span className="num whitespace-nowrap">{fmt(p.debt)}</span></>}</div>
              <div className="grid grid-cols-3 gap-1 mt-1.5 text-center"><span><span className="block text-[11px] text-muted">Phải trả</span><N v={a} /></span><span><span className="block text-[11px] text-muted">Đã trả</span><N v={b} /></span>
                <span><span className="block text-[11px] text-muted">Còn</span><b><N v={a - b} /></b></span></div>
              <div className="text-[11.5px] text-muted mt-1.5">{ws.map((x) => <div key={x.id}>{x.no} · {SRCN[x.src] ?? x.src} · {x.name} × {x.q}{x.ro && (x.paid ? ` · đã trả ${x.nop}` : ' · trả ở Giao nhận › Nộp tiền')}</div>)}</div>
              {due > 0 && <button className="btn sm w-full mt-1.5" data-trac-m={p.id} onClick={() => setPay(p.id)}>Trả công… <span className="num">{fmt(due)}</span></button>}</div>)}
              {!ps.length && <p className="text-muted m-0">Không có khoản phải trả trong kỳ.</p>}</div>
            <div className="max-sm:hidden overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-[12.5px] border-collapse" data-testid="w-tra">
              <thead><tr className="bg-surface-2 text-left [&>th]:px-2 [&>th]:py-1.5 [&>th]:whitespace-nowrap"><th>Đối tác ngoài</th><th className="text-right">Phải trả</th><th className="text-right">Đã trả</th><th className="text-right">Còn</th><th>Việc · Nguồn</th><th /></tr></thead>
              <tbody>{ps.map(({ p, ws, a, b, due }) => <tr key={p.id} data-tho={p.id} className="border-t border-line align-top [&>td]:px-2 [&>td]:py-1.5">
                <td className="min-w-[160px]"><b>{p.name}</b> <span className="tag">{kindOf(p.kind)}</span><span className="block text-[11.5px] text-muted whitespace-nowrap">{p.phone}{p.debt > 0 && ` · đang nợ cửa hàng ${fmt(p.debt)}`}</span></td>
                <td className="text-right"><N v={a} /></td><td className="text-right"><N v={b} /></td><td className="text-right font-bold"><N v={a - b} /></td>
                <td className="min-w-[220px] text-[11.5px] text-muted">{ws.map((x) => <div key={x.id}><span className="whitespace-nowrap">{x.no} · {SRCN[x.src] ?? x.src}</span> · {x.name} × {x.q}{x.back && ' (khách trả · chưa làm)'}{x.ro && (x.paid ? ` · đã trả ${x.nop}` : ' · trả ở Giao nhận › Nộp tiền')}</div>)}</td>
                <td>{due > 0 && <button className="btn sm whitespace-nowrap" data-trac={p.id} onClick={() => setPay(p.id)}>Trả công…</button>}</td></tr>)}
                {!ps.length && <tr><td colSpan={6} className="px-2 py-3 text-muted">Không có khoản phải trả trong kỳ.</td></tr>}</tbody>
            </table></div></>
            : <>
            <div className="sm:hidden flex flex-col gap-2" data-testid="w-cong-m">{[...by].map(([k, o]) => <div key={k} className="rounded-lg border border-line p-2 text-[12.5px]">
              <div className="flex items-baseline gap-1.5 min-w-0"><b className="truncate">{o.n}</b><span className="text-[11.5px] text-muted flex-none">{o.kind} · {o.c} việc</span></div>
              <div className={`grid ${mgr ? 'grid-cols-3' : 'grid-cols-2'} gap-1 mt-1 text-center`}><span><span className="block text-[11px] text-muted">Thu khách</span><N v={o.thu} /></span>
                <span><span className="block text-[11px] text-muted">Không thu (BH)</span><N v={o.wty} /></span>{mgr && <span><span className="block text-[11px] text-muted">Trả người làm</span><N v={o.pay} /></span>}</div></div>)}
              {!by.size && <p className="text-muted m-0">Chưa có việc trong kỳ.</p>}</div>
            <div className="max-sm:hidden overflow-x-auto rounded-lg border border-line">
              <table className="w-full text-[12.5px] border-collapse" data-testid="w-cong">
                <thead><tr className="bg-surface-2 text-left [&>th]:px-2 [&>th]:py-1.5 [&>th]:whitespace-nowrap"><th>Người làm</th><th>Loại</th><th className="text-right">Số việc</th><th className="text-right">Thu khách</th><th className="text-right">Không thu (bảo hành)</th>{mgr && <th className="text-right">Trả người làm</th>}</tr></thead>
                <tbody>{[...by].map(([k, o]) => <tr key={k} className="border-t border-line [&>td]:px-2 [&>td]:py-1.5"><td className="min-w-[140px]">{o.n}</td><td className="whitespace-nowrap">{o.kind}</td>
                  <td className="text-right num">{o.c}</td><td className="text-right"><N v={o.thu} /></td><td className="text-right"><N v={o.wty} /></td>{mgr && <td className="text-right"><N v={o.pay} /></td>}</tr>)}
                  {!by.size && <tr><td colSpan={6} className="px-2 py-3 text-muted">Chưa có việc trong kỳ.</td></tr>}</tbody>
              </table></div></>}
          {tab === 'cong' && <p className="text-[11.5px] text-muted m-0">{mgr && <span data-testid="w-sup">Hỗ trợ phí giao trong kỳ: <b className="num whitespace-nowrap">{fmt(-sup)}</b> (trả xe nhiều hơn thu khách). </span>}Cột bảo hành có số khi làm Phiếu bảo hành (sau). Để tính lương / thưởng sau (Nhân sự chưa có).</p>}
        </>}
      </div>
      {giao && <WhoModal title={giao.name} unit="lần" pay0={(giao.pay ?? 0) / (giao.q || 1)} onClose={() => setGiao(null)}
        onPick={(w) => { if (!w) { setGiao(null); return; } api.post(`sales/work/${giao.id}`, { who: w.w, pay: w.pay }).then(() => { pos.toast(`Đã giao ${giao.no} cho ${w.n}`); setGiao(null); reload(); }, (e) => pos.toast(msg(e))); }} />}
      {pay && r && <PayBox r={r} id={pay} from={from} to={to} onClose={() => setPay(null)} onDone={(t) => { setPay(null); pos.toast(t); reload(); }} />}
      <Drawer open={drawer} onClose={() => setDrawer(false)} />
    </div>
  );
}

/* Trả công đối tác ngoài: số trả (mặc định còn phải trả) · tiền mặt / CK → phiếu chi "Trả công thợ" · trừ vào nợ (đối tác gắn khách nhóm Thợ đang nợ) → phiếu điều chỉnh giảm nợ.
   Trừ nợ: Người nhà cần PIN Chủ (máy chủ đòi → hộp PIN). Enter = Trả */
function PayBox({ r, id, from, to, onClose, onDone }: { r: WRes; id: string; from: string; to: string; onClose: () => void; onDone: (t: string) => void }) {
  const pos = usePos(), p = r.partners.find((x) => x.id === id)!;
  const left = r.rows.filter((x) => x.who === id && !x.ro).reduce((a, x) => a + (x.pay ?? 0) - (x.paid ?? 0), 0);
  const [amt, setAmt] = useState<number | null>(left), [how, setHow] = useState<'tm' | 'ck' | 'no'>(p.cid && p.debt > 0 ? 'no' : 'tm'), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const real = how === 'no' ? Math.min(amt ?? 0, p.debt) : amt ?? 0;
  const go = async (appr?: string) => {
    if (!(real > 0)) { setErr('Gõ số trả'); return; }
    setBusy(true); setErr('');
    try { const x = await api.post<{ no: string }>('sales/work/pay', { drv: id, amt: real, how, appr, from, to }); onDone(`${x.no} · trả công ${p.name} ${fmt(real)}đ`); }
    catch (e) { setBusy(false); if (e instanceof ApiErr && e.code === 'need_approval') pos.askPin(e.message, (tok) => void go(tok)); else setErr(msg(e)); }
  };
  return (
    <Modal ce fit size="sm" title={<span className="inline-flex items-center gap-2 min-w-0"><HardHat className="size-4 flex-none" /><span className="truncate">Trả công · {p.name}</span></span>} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri flex-1" id="py-ok" disabled={busy} onClick={() => void go()}>TRẢ {fmt(real)}đ<K>Enter</K></button></>}>
      <div data-testid="pay" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); void go(); } }}>
        <p className="m-0 mb-1.5 text-[13px]">Còn phải trả <b className="num whitespace-nowrap">{fmt(left)}đ</b>{p.debt > 0 && <> · đang nợ cửa hàng <b className="num whitespace-nowrap">{fmt(p.debt)}đ</b></>}</p>
        <label className="lbl" htmlFor="py-amt">Số trả</label>
        <NumInput id="py-amt" money autoFocus className="fld text-right num" value={amt} live={(v) => setAmt(v == null ? null : Math.min(left, v))} onCommit={(v) => setAmt(v == null ? null : Math.min(left, v))} />
        <div className="flex flex-wrap gap-1.5 mt-2" role="radiogroup" aria-label="Cách trả">
          {([['tm', 'Tiền mặt'], ['ck', 'Chuyển khoản'], ...(p.cid && p.debt > 0 ? [['no', 'Trừ vào nợ']] : [])] as ['tm' | 'ck' | 'no', string][]).map(([k, n]) =>
            <button key={k} role="radio" aria-checked={how === k} data-how={k} className={`btn sm ${how === k ? 'pri' : ''}`} onClick={() => setHow(k)}>{n}</button>)}
        </div>
        <p className="text-[11.5px] text-muted mt-2 mb-0">{how === 'no' ? <>Lập phiếu điều chỉnh giảm nợ khách (DCK…) <span className="num whitespace-nowrap">{fmt(real)}đ</span>, ghi “Trừ công thợ”{(amt ?? 0) > p.debt && <>; phần dư <span className="num whitespace-nowrap">{fmt((amt ?? 0) - p.debt)}đ</span> để trả sau</>}.</> : 'Lập phiếu chi “Trả công thợ” (Sổ quỹ).'} Trừ vào việc cũ nhất trước.</p>
        {err && <p className="text-[12.5px] text-danger mt-1.5 mb-0" role="alert">{err}</p>}
      </div>
    </Modal>
  );
}
