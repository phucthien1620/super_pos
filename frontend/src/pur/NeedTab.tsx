/* Tab Cần mua (wireframe duyệt 2026-10-08: docs/wireframes/nhap-hang.html):
   SRC-09 bảng một màn so giá NCC → chọn NCC → SL dự kiến → gom theo NCC → lập đơn mua / nhập ngay;
   SRC-11 phiếu báo kho nhiều món (nhân viên ngoài đếm mù); INV-15 chờ duyệt tồn (tồn sau duyệt = đếm + biến động sau lúc đếm, lệch lớn chỉ Chủ) */
import { ChevronDown, ChevronRight, PackagePlus, TriangleAlert, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { byId, products, store } from '../data/mock';
import { dm } from '../lib/docs';
import { adjStock } from '../lib/items';
import { api, MOCK } from '../lib/api';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '../auth/Auth';
import { askApi } from '../lib/ask';
import { AskList } from './AskList';
import { buOf, fmt, pkey, skuOf, stockOf, unitOf } from '../lib/pricing';
import {
  approveCounts, BIG, BK_SRC, debtOf, incoming, markCounts, nameOf, needPick, orderNeeds, sendCount, sup, tCalc, type BkItem, type BkSrc, type Need, type Offer,
} from '../lib/pur';
import { usePos } from '../pos/usePos';
import { Combo } from '../ui/Combo';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import type { PurInit } from './PurModal';

const SRC: [string, string][] = [['all', 'Tất cả'], ['het', 'Báo hết'], ['hoi', 'Khách hỏi'], ['don', 'Đơn đặt thiếu'], ['min', 'Dưới tối thiểu']];
const srcK = (x: Need) => (/đơn đặt/i.test(x.src) ? 'don' : /Sắp hết|tối thiểu/i.test(x.src) ? 'min' : /Khách hỏi/i.test(x.src) ? 'hoi' : 'het');
const WHO = { chu: 'Chủ', nha: 'Người nhà', nv: 'Hùng' } as const;
const Th = ({ children, r }: { children?: React.ReactNode; r?: boolean }) => <th className={`py-1.5 px-1.5 font-medium text-[11.5px] text-muted ${r ? 'text-right' : 'text-left'}`}>{children}</th>;
const now = () => { const d = new Date(); return `${dm(0)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/* MH-4 (DUYỆT WIREFRAME 2026-11-01, "đồng ý MH-C4"): tồn đổi do chỗ khác sau lúc gõ ở Cần mua → "đã đổi −2 lon từ lúc gõ (HĐ…)";
   chứng từ lấy từ Thẻ kho từ ngày gõ (bỏ chính phiếu điều chỉnh lúc gõ). Bản dữ liệu giả: chỉ số lượng */
const dmy2iso = (s: string) => s.replace(/^(\d\d)\/(\d\d)\/(\d{4}) (\d\d:\d\d)$/, '$3-$2-$1T$4');
function Drift({ x, i, d, u }: { x: Need; i: number; d: number; u: string }) {
  const at = x.typed!.at, q = useQuery({ queryKey: ['card', x.pid, x.vid, at.slice(0, 10)], enabled: !MOCK && d !== 0, staleTime: 15_000,
    queryFn: () => api.get<{ rows: { at: string; no: string; k: string; why: string; q: number }[] }>(`stock/card?pid=${encodeURIComponent(x.pid)}&vid=${encodeURIComponent(x.vid ?? '')}&from=${at.slice(0, 10)}`) });
  if (!d) return null;
  const t = new Date(at), lo = new Date(t.getTime() - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); /* giờ máy, như Thẻ kho */
  /* Thẻ kho ghi tới phút: lấy chứng từ SAU phiếu điều chỉnh lúc gõ (còn thấy phiếu đó); không thấy thì theo giờ */
  const all = q.data?.rows ?? [], ix = all.map((r) => r.why.startsWith('Kiểm khi lập cần mua') && dmy2iso(r.at) >= lo).lastIndexOf(true);
  const rs = ix >= 0 ? all.slice(ix + 1) : all.filter((r) => dmy2iso(r.at) > lo);
  return <div className="text-[11px] text-muted whitespace-normal" data-testid={'n-drift-' + i} title={rs.map((r) => `${r.q > 0 ? '+' : ''}${r.q} ${r.k} ${r.no} · ${r.at}`).join('\n') || undefined}>
    đã đổi <b className="text-fg">{d > 0 ? '+' : '−'}{Math.abs(d)}</b> {u} từ lúc gõ{rs.length ? ` (${rs.slice(0, 3).map((r) => r.no).join(', ')}${rs.length > 3 ? '…' : ''})` : ''}</div>;
}
export function NeedTab({ onOpen }: { onOpen: (init: PurInit) => void }) {
  const pos = usePos(), S = pos.pur, mgr = pos.role !== 'nv';
  const [view, setView] = useState<'need' | 'ton' | 'ask'>('need'), [bk, setBk] = useState(false);
  const nt = S.counts.filter((c) => c.st === 'cho').length, v = mgr || view !== 'ton' ? view : 'need';
  const na = useQuery({ queryKey: ['asks', 30], queryFn: () => askApi.list(30) }).data?.filter((r) => r.st === 'mo').length ?? 0;
  return (
    <div className="flex-1 min-h-0 overflow-auto p-2.5 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex" role="tablist" aria-label="Cần mua / Chờ duyệt tồn">
          {([['need', `Cần mua ${S.need.length}`], ['ask', `Khách hỏi · chưa có (${na})`], ['ton', `Chờ duyệt tồn ${nt}`]] as const).filter(([k]) => mgr || k !== 'ton').map(([k, n]) =>
            <button key={k} id={'nv-' + k} role="tab" aria-selected={v === k} className={`btn ${v === k ? 'pri' : ''}`} onClick={() => setView(k)}>{n}</button>)}
        </span>
        <span className="flex-1" />
        <button className="btn" data-k="b" onClick={() => setBk(true)}><TriangleAlert />Báo kho <kbd>Alt+B</kbd>{S.bk?.items.length ? ` · nháp ${S.bk.items.length}` : ''}</button>
      </div>
      {v === 'need' ? <NeedList onOpen={onOpen} /> : v === 'ask' ? <AskList /> : <TonList />}
      {bk && <BkModal onClose={() => setBk(false)} />}
    </div>
  );
}

/* ---------- SRC-09 bảng Cần mua ---------- */
function NeedList({ onOpen }: { onOpen: (init: PurInit) => void }) {
  const pos = usePos(), S = pos.pur, mgr = pos.role !== 'nv';
  const [nf, setNf] = useState('all'), [nsup, setNsup] = useState(''), [gom, setGom] = useState(false);
  /* chọn / mở theo khoá hàng|loại (không theo đối tượng dòng): máy tự tải lại Cần mua (đồng bộ máy chủ) vẫn giữ dòng đã chọn */
  const [pick0, setPick0] = useState<Set<string>>(new Set()), [open, setOpen] = useState<Set<Need>>(new Set());
  const nk = (x: Need) => x.pid + '|' + (x.vid ?? ''), pick = { has: (x: Need) => pick0.has(nk(x)) }, setPick = (xs: Set<Need>) => setPick0(new Set([...xs].map(nk)));
  const all = useRef<HTMLInputElement>(null);
  const rows = S.need.map((x, i) => ({ x, i, k: needPick(S, x) })).filter((r) => (nf === 'all' || srcK(r.x) === nf) && (!nsup || r.k.sid === nsup));
  const nPick = rows.filter((r) => pick.has(r.x)).length;
  useEffect(() => { if (all.current) all.current.indeterminate = nPick > 0 && nPick < rows.length; });
  /* giữ chọn / mở theo dòng sau khi sửa (đối tượng dòng đổi) */
  const swap = (x: Need, y: Partial<Need>) => { const n = { ...x, ...y }; pos.setPur({ ...S, need: S.need.map((m) => (m === x ? n : m)) });
    if (open.has(x)) setOpen(new Set([...open].map((m) => (m === x ? n : m)))); };
  const quote = (x: Need, sid: string, price: number) => {
    if (!price) return;
    pos.setPur({ ...S, quotes: [...S.quotes, { sid, pid: x.pid, vid: x.vid, unit: buOf(byId(x.pid), x.vid), price, off: 0, exp: 7, by: WHO[pos.role] }] });
    pos.toast(`Đã ghi báo giá ${sup(S, sid)!.name}: ${fmt(price)}đ (hạn 7 ngày)`);
  };
  const stock = (x: Need, v: number | null) => {
    if (v == null || v < 0) return; const o = stockOf(byId(x.pid), x.vid);
    const no = adjStock([{ pid: x.pid, vid: x.vid, v }], 'Kiểm khi lập cần mua', WHO[pos.role]);
    swap(x, { typed: { v, at: new Date().toISOString() } }); /* MH-4: mốc tồn đã gõ (gõ lại = mốc mới, hết ghi chú) */
    if (no) pos.toast(`Tồn ${nameOf(x)}: ${o} → ${v} · phiếu điều chỉnh ${no}`);
  };
  const sel = rows.filter((r) => pick.has(r.x));
  /* MH-10 ("đồng ý MH-10" 2026-11-14, wireframe mh-10.html): bỏ dòng (từng dòng / đã chọn) + lý do · nhân viên chỉ bỏ dòng mình thêm · hoàn tác · nhật ký */
  const can = (x: Need) => mgr || x.by === store.user, [drop, setDrop] = useState<{ xs: Need[]; from: string } | null>(null);
  const doDrop = async (xs: Need[], why: string) => {
    try {
      const gone = await pos.purNeedDrop(xs, why);
      setPick(new Set());
      pos.toast(`Đã bỏ ${gone.length} dòng khỏi Cần mua · ${why}`, { label: 'Hoàn tác', fn: () => void pos.purNeedDrop(gone, '', true).then(() => pos.toast('Đã lấy lại ' + gone.length + ' dòng'), (e) => pos.toast('Chưa hoàn tác được: ' + (e as Error).message)) });
    } catch (e) { pos.toast('Chưa bỏ được: ' + (e as Error).message); }
  };
  const order = (xs: typeof rows) => {
    if (xs.some((r) => !r.k.sid)) { pos.toast(`${xs.filter((r) => !r.k.sid).length} hàng chưa chọn NCC`); return; }
    if (!xs.some((r) => r.k.buy > 0)) { pos.toast('SL dự kiến đều bằng 0'); return; }
    pos.purOrder(orderNeeds(S, xs.map((y) => y.x))).then((nos) => {
      setPick(new Set()); setOpen(new Set());
      pos.toast(`Đã lập ${nos.join(', ')} · in / gửi Zalo ở tab Đơn mua NCC; hàng hiện "đang về"`);
    }, (x) => pos.toast('Chưa lập được đơn mua: ' + (x as Error).message));
  };
  const nhap = (xs: typeof rows) => {
    const ys = xs.filter((r) => r.k.buy > 0); if (!ys.length) { pos.toast('Không có dòng nào để nhập (SL dự kiến 0)'); return; }
    onOpen({ sid: ys[0].k.sid || undefined, items: ys.map((r) => ({ pid: r.x.pid, vid: r.x.vid, qty: r.x.qty, buy: r.k.buy, price: Math.round(r.k.src.price), dT: r.k.src.dT, dV: r.k.src.dV })) });
  };
  const sids = [...new Set(sel.map((r) => r.k.sid))], nn = sids.filter(Boolean).length, tot = sel.reduce((a, r) => a + r.k.net * r.k.buy, 0);
  const supItems = (of: Offer[]) => () => S.sup.map((s) => { const o = of.find((y) => y.sid === s.id); return { v: s.id, t: s.name, s: o?.cmp != null ? fmt(o.cmp) + 'đ' + (o.ok ? ' (báo giá)' : '') : '', top: !!o }; });

  const row = (r: (typeof rows)[number]) => {
    const { x, i, k } = r, p = byId(x.pid), inc = incoming(S, x.pid, x.vid), st = stockOf(p, x.vid), u0 = p.units[0].n;
    return <Fragment key={i}>
      <tr className="border-b border-line align-top nr0" data-i={i}>
        {<td className="px-1.5 py-1.5"><input type="checkbox" aria-label={'Chọn ' + nameOf(x)} disabled={!can(x)} checked={pick.has(x)} onChange={(e) => { const n = new Set(pick0); if (e.target.checked) n.add(nk(x)); else n.delete(nk(x)); setPick0(n); }} /></td>}
        <td className="px-1.5 py-1.5 wide"><b>{nameOf(x)}</b><div className="text-[11px] text-muted"><span className="num">{skuOf(p, x.vid)}</span> · mua theo {buOf(p, x.vid)}{unitOf(p, buOf(p, x.vid), x.vid).f !== 1 && ` (${String(unitOf(p, buOf(p, x.vid), x.vid).f).replace('.', ',')} ${u0})`}</div></td>
        <td className="px-1.5 py-1.5 wide">{x.src}<div className="text-[11px] text-muted">{x.by}{x.asks ? ` · khách hỏi ${x.asks} lần` : ''}{x.note ? ' · ' + x.note : ''}</div></td>
        <td className="px-1.5 py-1 text-right whitespace-nowrap" data-l="Tồn">{mgr ? <NumInput id={'n-st-' + i} className="fld !h-7 !w-16 text-right num" aria-label={'Tồn ' + nameOf(x)} value={st} onCommit={(v) => stock(x, v)} /> : st} {u0}{mgr && x.typed && <Drift x={x} i={i} d={st - x.typed.v} u={u0} />}</td>
        <td className="px-1.5 py-1.5" data-l="Đang về">{inc ? `${inc.q} ${u0} · ${inc.po.no}` : '—'}</td>
        {mgr ? <>
          <td className="px-1.5 py-1 text-right" data-l="SL dự kiến"><span className="whitespace-nowrap"><NumInput id={'n-q-' + i} className="fld !h-7 !w-14 text-right num" aria-label={'SL dự kiến ' + nameOf(x)} value={k.buy} onCommit={(v) => swap(x, { buy: Math.max(0, v ?? 0) })} /> {p.buyUnit}</span>
            {x.buy == null && <div className="text-[11px] text-muted">{k.buy ? `gợi ý = cần ${x.qty}${inc ? ' − đang về ' + inc.q : ''}` : 'đang về đủ, không cần mua thêm'}</div>}
            {x.typed && st < x.typed.v && (() => { const add = Math.ceil((x.typed.v - st) / (unitOf(p, buOf(p, x.vid), x.vid).f || 1));
              return <button className="btn ghost sm whitespace-nowrap" data-testid={'n-hint-' + i} onClick={() => { swap(x, { buy: k.buy + add, typed: undefined }); pos.toast(`SL dự kiến ${nameOf(x)}: ${k.buy + add}`); }}>gợi ý +{add} {buOf(p, x.vid)} (do tồn giảm)</button>; })()}</td>
          <td className="px-1.5 py-1 min-w-[160px]" data-l="NCC"><Combo id={'n-s-' + i} label={'NCC cho ' + nameOf(x)} type="sup" ph="Chọn NCC ▾" items={supItems(k.of)} value={k.sid} onPick={(v) => swap(x, { sid: v, price: undefined })} /></td>
          <td className="px-1.5 py-1 text-right" data-l="Giá dự kiến"><NumInput money id={'n-p-' + i} className="fld !h-7 !w-24 text-right num" placeholder="chưa có" aria-label={'Giá dự kiến ' + nameOf(x)} value={k.src.price || null} onCommit={(v) => swap(x, { price: v || undefined })} />
            {k.src.dV > 0 && <div className="text-[11px] text-muted">CK {k.src.dT === '%' ? k.src.dV + '%' : fmt(k.src.dV) + 'đ'} → {fmt(k.net)}</div>}</td>
          <td className="px-1.5 py-1.5 text-right num" data-l="Thành tiền" data-testid={'n-t-' + i}>{k.net ? fmt(k.net * k.buy) : '—'}</td>
          <td className="px-1.5 py-1" data-l="So giá"><button className="btn sm" id={'n-x-' + i} aria-expanded={open.has(x)} onClick={() => { const n = new Set(open); if (n.has(x)) n.delete(x); else n.add(x); setOpen(n); }}>{open.has(x) ? <ChevronDown /> : <ChevronRight />}{k.of.length} NCC</button></td>
        </> : <td className="px-1.5 py-1.5 text-right num" data-l="Cần">{x.qty} {u0}</td>}
        <td className="px-1.5 py-1" data-l="Bỏ"><button className="btn sm" id={'n-bo-' + i} data-bo={i} disabled={!can(x)} aria-label={'Bỏ ' + nameOf(x) + ' khỏi Cần mua'}
          title={can(x) ? 'Bỏ khỏi Cần mua (hỏi lý do)' : `Dòng của ${x.by}: nhờ Chủ / Người nhà bỏ`} onClick={() => setDrop({ xs: [x], from: 'n-bo-' + i })}><X />Bỏ</button>
          {!can(x) && <div className="text-[11px] text-muted">nhờ Chủ</div>}</td>
      </tr>
      {mgr && open.has(x) && <tr className="ncmp"><td /><td colSpan={10} className="px-1.5 py-1.5 bg-surface-2"><Cmp x={x} i={i} k={k} onPick={(sid) => swap(x, { sid, price: undefined })} onQuote={(sid, v) => quote(x, sid, v)} /></td></tr>}
    </Fragment>;
  };

  let body: React.ReactNode;
  if (gom && mgr) {
    const g = new Map<string, typeof rows>(); for (const r of rows) g.set(r.k.sid, [...(g.get(r.k.sid) ?? []), r]);
    body = [...g.entries()].sort(([a], [b]) => +!a - +!b || sup(S, a)!.name.localeCompare(sup(S, b)!.name)).map(([sid, rs]) => <Fragment key={sid || '-'}>
      <tr className="ngh bg-surface-2 border-b border-line" data-testid={'ng-' + (sid || 'none')}><td colSpan={11} className="px-1.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5"><b>{sid ? sup(S, sid)!.name : 'Chưa chọn NCC'}</b><span>· {rs.length} hàng</span>
          {sid ? <><span>· dự kiến <b className="num">{fmt(rs.reduce((a, r) => a + r.k.net * r.k.buy, 0))}đ</b> · nợ hiện tại {fmt(debtOf(S, sid))}đ</span><span className="flex-1" />
            <button className="btn sm" onClick={() => order(rs)}>Lập đơn mua</button><button className="btn sm" onClick={() => nhap(rs)}>Nhập ngay</button></> : <span className="text-muted">· chọn NCC ở từng dòng</span>}</div></td></tr>
      {rs.map(row)}</Fragment>);
  } else body = rows.map(row);

  return <>
    <div className="flex flex-wrap items-center gap-1.5">
      {SRC.map(([k, n]) => <button key={k} className={`btn sm ${nf === k ? 'pri' : ''}`} aria-pressed={nf === k} onClick={() => setNf(k)}>{n} {k === 'all' ? S.need.length : S.need.filter((x) => srcK(x) === k).length}</button>)}
      {mgr && <><span className="w-48"><Combo id="nf-sup" label="Lọc theo NCC" type="sup" ph="Lọc NCC ▾" items={() => [{ v: '', t: 'Mọi NCC' }, ...S.sup.map((s) => ({ v: s.id, t: s.name }))]} value={nsup} onPick={setNsup} /></span>
        <label className="flex items-center gap-1.5 text-[12px] cursor-pointer"><input id="n-gom" type="checkbox" data-k="g" checked={gom} onChange={(e) => setGom(e.target.checked)} />Gom theo NCC <kbd>Alt+G</kbd></label></>}
    </div>
    {!rows.length ? <div className="text-center text-muted py-10">Không có hàng cần mua</div> : <>
      <label className="flex items-center gap-1.5 text-[12px] text-muted cursor-pointer self-start"><input ref={all} id="n-all" type="checkbox" checked={nPick > 0 && nPick === rows.filter((r) => can(r.x)).length}
        onChange={(e) => setPick(e.target.checked ? new Set(rows.filter((r) => can(r.x)).map((r) => r.x)) : new Set())} />Chọn tất cả đang hiện{!mgr && ' (dòng của bạn)'}</label>
      <div className="overflow-auto max-h-[70vh]"><table className="ntb stkh w-full text-[12.5px] border-collapse" data-testid="need-t">
        <thead><tr className="border-b border-line"><Th /><Th>Hàng</Th><Th>Nguồn</Th><Th r>Tồn</Th><Th>Đang về</Th>{mgr ? <><Th r>SL dự kiến</Th><Th>NCC</Th><Th r>Giá dự kiến</Th><Th r>Thành tiền</Th><Th>So giá</Th></> : <Th r>Cần</Th>}</tr></thead>
        <tbody>{body}</tbody></table></div>
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-1.5 bg-surface border-t-2 border-line py-2 mt-auto" data-testid="need-bar">
        <span className="flex-1 min-w-[200px] text-[12.5px]">{sel.length ? <>Đã chọn <b>{sel.length}</b> hàng · <b>{nn}</b> NCC · dự kiến <b className="num">{fmt(tot)}đ</b>{sids.includes('') && <> · <b>{sel.filter((r) => !r.k.sid).length} hàng chưa chọn NCC</b></>}</> : 'Tích hàng cần mua, chọn NCC ở từng dòng hoặc trong bảng so giá ▸'}</span>
        {sel.length > 0 && <button className="btn ghost" onClick={() => setPick(new Set())}>Bỏ chọn</button>}
        <button className="btn" id="n-drop" disabled={!sel.length} onClick={() => setDrop({ xs: sel.map((r) => r.x), from: 'n-drop' })}><X />Bỏ dòng đã chọn{sel.length ? ` (${sel.length})` : ''}</button>
        {mgr && <><button className="btn" disabled={nn !== 1} title={nn > 1 ? 'Nhập ngay theo một NCC (bật Gom theo NCC)' : undefined} onClick={() => nhap(sel)}><PackagePlus />Nhập ngay</button>
        <button className="btn pri" id="n-order" data-k="l" disabled={!nn} onClick={() => order(sel)}>Lập {nn || ''} đơn mua <kbd>Alt+L</kbd></button></>}
      </div>
    </>}
    {(S.needLog?.length ?? 0) > 0 && <details className="text-[12px]" data-testid="need-log"><summary className="cursor-pointer min-h-8 text-muted">Nhật ký bỏ dòng ({S.needLog!.length})</summary>
      {S.needLog!.map((l, j) => <div key={j} className="border-b border-line py-0.5 break-words">{l.at} · <b>{l.by}</b> {l.act === 'undo' ? `hoàn tác: lấy lại ${l.n} dòng` : `bỏ ${l.names} · ${l.why}`}</div>)}</details>}
    {drop && <DropAsk n={drop.xs.length} name={drop.xs.length === 1 ? nameOf(drop.xs[0]) : ''} onClose={() => { const f = drop.from; setDrop(null); setTimeout(() => document.getElementById(f)?.focus()); }}
      onOk={(why) => { const xs = drop.xs; setDrop(null); void doDrop(xs, why); }} />}
  </>;
}

/* MH-10 hỏi lý do bỏ dòng: mặc định "Không cần nữa" · ←→ đổi lý do · Khác gõ · Enter bỏ, Esc thôi */
const WHYS = ['Đã mua ngoài', 'Không cần nữa', 'Thêm nhầm', 'Khác'];
function DropAsk({ n, name, onOk, onClose }: { n: number; name: string; onOk: (why: string) => void; onClose: () => void }) {
  const [w, setW] = useState(1), [x, setX] = useState(''), [err, setErr] = useState('');
  const ok = () => { const why = w === 3 ? x.trim() : WHYS[w]; if (!why) { setErr('Gõ lý do khác'); document.getElementById('nb-x')?.focus(); return; } onOk(why); };
  return <Modal size="sm" title={`Bỏ ${name ? `"${name}"` : n + ' dòng'} khỏi Cần mua?`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Không · Esc</button><button className="btn pri" id="nb-ok" onClick={ok}>Bỏ · Enter</button></>}>
    <div className="flex flex-col gap-1.5 text-[13px]" data-testid="need-drop" onKeyDown={(e) => { if (e.key === 'Enter' && !(e.target as HTMLElement).matches('button')) { e.preventDefault(); ok(); } }}>
      <span className="text-muted text-[12px]">Lý do (ghi nhật ký):</span>
      <span role="radiogroup" aria-label="Lý do bỏ" className="flex flex-col gap-1">{WHYS.map((t, j) => <label key={t} className="flex items-center gap-2 cursor-pointer min-h-8">
        <input type="radio" name="nb-why" value={j} autoFocus={j === w} checked={w === j} onChange={() => { setW(j); setErr(''); if (j === 3) setTimeout(() => document.getElementById('nb-x')?.focus()); }} />{t}</label>)}</span>
      {w === 3 && <input id="nb-x" className="fld" maxLength={120} placeholder="Lý do khác…" value={x} onChange={(e) => { setX(e.target.value); setErr(''); }} />}
      {err && <span className="text-danger text-[12px] font-semibold" role="alert">{err}</span>}
      <span className="text-[11.5px] text-muted">Hàng vẫn dưới tối thiểu không tự thêm lại; muốn thêm lại bấm "Đưa vào Cần mua" ở Hàng hoá.</span>
    </div>
  </Modal>;
}

/* bảng so giá dưới dòng: rẻ nhất đậm, báo giá hết hạn gạch mờ; ô "báo giá mới" gõ thẳng (SRC-04) */
function Cmp({ x, i, k, onPick, onQuote }: { x: Need; i: number; k: ReturnType<typeof needPick>; onPick: (sid: string) => void; onQuote: (sid: string, v: number) => void }) {
  const S = usePos().pur, u = buOf(byId(x.pid), x.vid), best = k.of.find((o) => o.cmp != null);
  const [nq, setNq] = useState('');
  return <div className="overflow-x-auto"><table className="w-full text-[12px] border-collapse bg-surface" data-testid={'n-cmp-' + i}>
    <thead><tr className="border-b border-line"><Th>NCC</Th><Th>Lần mua gần nhất (giá HĐ · CK → sau CK · nhập thực)</Th><Th r>Số lần</Th><Th>Báo giá mới (đ/{u})</Th><Th r>Giá so sánh</Th><Th /></tr></thead>
    <tbody>{k.of.map((o) => { const b = best?.sid === o.sid, on = o.sid === k.sid; return (
      <tr key={o.sid} className={`border-b border-line align-top ${on ? 'outline-2 outline-fg -outline-offset-2' : ''}`}>
        <td className="px-1.5 py-1">{b ? <><b>{sup(S, o.sid)!.name}</b> <span className="tag ok">rẻ nhất</span></> : sup(S, o.sid)!.name}</td>
        <td className="px-1.5 py-1">{o.last ? <>{dm(o.last.off)} · {o.last.qty} {o.last.unit} · {fmt(o.last.price)}{o.last.dV ? ` · CK ${o.last.dT === '%' ? o.last.dV + '%' : fmt(o.last.dV) + 'đ'}` : ''} → <b>{fmt(o.last.net)}</b> · thực {fmt(o.last.real)}</> : <span className="text-muted">chưa mua</span>}</td>
        <td className="px-1.5 py-1 text-right">{o.n || ''}</td>
        <td className="px-1.5 py-1 whitespace-nowrap">{o.q && <><span className={o.ok ? '' : 'line-through text-muted'}>{fmt(o.q.price)}</span> <span className="text-[11px] text-muted">{dm(o.q.off)} · {o.ok ? 'hạn ' + dm(o.q.exp) : 'hết hạn'} · {o.q.by}</span> </>}
          <NumInput money id={`n-qt-${i}-${o.sid}`} className="fld !h-7 !w-24 text-right num" placeholder="gõ giá báo" aria-label={'Báo giá mới ' + sup(S, o.sid)!.name} value={null} onCommit={(v) => v && onQuote(o.sid, v)} /></td>
        <td className="px-1.5 py-1 text-right num">{o.cmp != null ? <>{b ? <b>{fmt(o.cmp)}</b> : fmt(o.cmp)}{best && !b && <span className="text-[11px] text-muted"> +{Math.round((o.cmp / best.cmp! - 1) * 100)}%</span>}</> : '—'}</td>
        <td className="px-1.5 py-1">{on ? <b>đang chọn</b> : <button className="btn sm" onClick={() => onPick(o.sid)}>Chọn</button>}</td>
      </tr>); })}
      <tr><td colSpan={6} className="px-1.5 py-1"><div className="flex flex-wrap items-center gap-1.5">
        <span className="w-48"><Combo id={'n-nq-' + i} label="Ghi báo giá NCC khác" type="sup" ph="＋ Báo giá NCC khác ▾" items={() => S.sup.filter((s) => !k.of.some((o) => o.sid === s.id)).map((s) => ({ v: s.id, t: s.name }))} value={nq} onPick={setNq} /></span>
        {nq && <NumInput money autoFocus id={'n-nqp-' + i} className="fld !h-7 !w-28 text-right num" placeholder={'giá ' + sup(S, nq)!.name + ' báo'} aria-label={'Giá ' + sup(S, nq)!.name + ' báo'} value={null} onCommit={(v) => { if (v) { onQuote(nq, v); setNq(''); } }} />}
        <span className="text-[11px] text-muted">Gọi điện / Zalo hỏi giá xong gõ thẳng vào ô; máy ghi ngày, người ghi, hạn 7 ngày. Nhập báo giá hàng loạt từ Excel: làm sau.</span></div></td></tr>
    </tbody></table></div>;
}

/* ---------- INV-15 chờ duyệt tồn ---------- */
function TonList() {
  const pos = usePos(), S = pos.pur, chu = pos.role === 'chu';
  const [tf, setTf] = useState<'cho' | 'xong'>('cho'), [tby, setTby] = useState(''), [pick, setPick] = useState<Set<number>>(new Set()), [why, setWhy] = useState('');
  const all = useRef<HTMLInputElement>(null);
  /* nhiều lần báo cùng món: chỉ hiện lần mới nhất */
  const rows = S.counts.map((c, i) => ({ c, i, t: tCalc(c), dup: S.counts.filter((y, j) => j !== i && y.st === 'cho' && y.pid === c.pid && y.vid === c.vid) }))
    .filter((r) => (tf === 'cho' ? r.c.st === 'cho' : r.c.st !== 'cho') && (!tby || r.c.by === tby) && !(tf === 'cho' && r.dup.some((y) => S.counts.indexOf(y) > r.i)));
  const can = (r: (typeof rows)[number]) => tf === 'cho' && (chu || !r.t.big);
  const ok = rows.filter(can), sel = rows.filter((r) => pick.has(r.i) && can(r)), sv = sel.reduce((a, r) => a + r.t.val, 0);
  useEffect(() => { if (all.current) all.current.indeterminate = sel.length > 0 && sel.length < ok.length; });
  /* bước 7d · G6: bản thật máy chủ duyệt / ghi (kiểm quyền, lệch lớn chỉ Chủ); bản giả chạy lib/pur.ts */
  const srv = (f: () => Promise<unknown>, ok: (r: unknown) => void) => void f().then(ok, (e) => pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))));
  const ids = () => sel.map((y) => S.counts[y.i].id!);
  const approve = () => {
    if (!sel.length) return;
    const t = (adj: string) => pos.toast(`Đã cập nhật tồn ${sel.length} món${adj ? ' · phiếu điều chỉnh ' + adj : ''}`);
    if (!MOCK) { srv(() => pos.purCountAct(ids(), 'duyet'), (a) => { setPick(new Set()); t(a as string); }); return; }
    const r = approveCounts(S, sel.map((y) => y.i), WHO[pos.role]); pos.setPur(r.st); setPick(new Set()); t(r.adj);
  };
  const mark = (st: 'bo' | 'lai') => {
    if (!sel.length) return;
    const t = () => { setPick(new Set()); setWhy(''); pos.toast(st === 'lai' ? `Đã yêu cầu đếm lại ${sel.length} món · hiện ở đầu Phiếu báo kho của nhân viên` : `Đã bỏ qua ${sel.length} món · giữ tồn máy`); };
    if (!MOCK) { srv(() => pos.purCountAct(ids(), st, why.trim()), t); return; }
    pos.setPur(markCounts(S, sel.map((y) => y.i), st, why.trim(), WHO[pos.role])); t();
  };
  const edit = (i: number, v: number | null) => {
    if (v == null || v < 0) return; const c = S.counts[i];
    if (!MOCK) { srv(() => pos.purCountAct([c.id!], 'sua', '', v), () => {}); return; }
    pos.setPur({ ...S, counts: S.counts.map((y, j) => (j === i ? { ...y, cnt: v, note: (y.note ? y.note + ' · ' : '') + `${WHO[pos.role]} sửa ${c.cnt} → ${v}` } : y)) });
  };
  /* Ctrl+Enter = cập nhật tồn các món đã tích (không có popup mở) */
  const ap = useRef(approve); ap.current = approve;
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Enter' && e.ctrlKey && !document.querySelector('[data-modal]')) { e.preventDefault(); ap.current(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const bys = [...new Set(S.counts.map((c) => c.by))];
  const RES = { khop: 'Khớp · đã ghi kiểm', duyet: 'Đã cập nhật', bo: 'Bỏ qua', lai: 'Yêu cầu đếm lại', thay: 'Có lần báo mới hơn', cho: '' };
  return <>
    <div className="flex flex-wrap items-center gap-1.5">
      {([['cho', `Chờ duyệt ${S.counts.filter((c) => c.st === 'cho').length}`], ['xong', 'Đã xử lý']] as const).map(([k, n]) => <button key={k} className={`btn sm ${tf === k ? 'pri' : ''}`} aria-pressed={tf === k} onClick={() => { setTf(k); setPick(new Set()); }}>{n}</button>)}
      <span className="w-2" />
      {['', ...bys].map((b) => <button key={b} className={`btn sm ${tby === b ? 'pri' : ''}`} aria-pressed={tby === b} onClick={() => setTby(b)}>{b || 'Mọi người đếm'}</button>)}
      <span className="flex-1" /><span className="text-[11.5px] text-muted">Lệch lớn (≥ {fmt(BIG)}đ theo vốn): chỉ Chủ duyệt</span>
    </div>
    {!rows.length ? <div className="text-center text-muted py-10">{tf === 'cho' ? 'Không có món chờ duyệt tồn' : 'Chưa có món đã xử lý'}</div> : <>
      {tf === 'cho' && <label className="flex items-center gap-1.5 text-[12px] text-muted cursor-pointer self-start"><input ref={all} id="t-all" type="checkbox" checked={!!ok.length && sel.length === ok.length}
        onChange={(e) => setPick(e.target.checked ? new Set(ok.map((r) => r.i)) : new Set())} />Chọn tất cả món {chu ? '' : 'duyệt được (trừ lệch lớn)'}</label>}
      <div className="overflow-auto max-h-[70vh]"><table className="ntb stkh w-full text-[12.5px] border-collapse" data-testid="ton-t">
        <thead><tr className="border-b border-line"><Th /><Th>Hàng</Th><Th>Người · lúc đếm · kệ</Th><Th r>Máy lúc đếm</Th><Th r>Đếm được</Th><Th r>Lệch</Th><Th r>Biến động sau lúc đếm</Th><Th r>Tồn sau duyệt</Th><Th r>Cần mua</Th>{tf !== 'cho' && <Th>Kết quả</Th>}</tr></thead>
        <tbody>{rows.map((r) => { const { c, i, t } = r, u = byId(c.pid).units[0].n, dis = tf === 'cho' && !can(r); return (
          <tr key={i} className={`border-b border-line align-top nr0 ${t.big ? 'font-semibold' : ''}`} data-ti={i}>
            <td className="px-1.5 py-1.5">{tf === 'cho' && <input type="checkbox" aria-label={'Chọn ' + nameOf(c)} disabled={dis} title={dis ? 'Lệch lớn: chỉ Chủ duyệt' : undefined} checked={pick.has(i) && !dis}
              onChange={(e) => { const n = new Set(pick); if (e.target.checked) n.add(i); else n.delete(i); setPick(n); }} />}</td>
            <td className="px-1.5 py-1.5 wide"><b>{nameOf(c)}</b>{t.big && <span className="tag bad ml-1">lệch lớn{dis ? ' · chỉ Chủ' : ''}</span>}
              {r.dup.length > 0 && tf === 'cho' && <span className="tag ml-1" title={r.dup.map((y) => `${y.by} ${y.at}: ${y.cnt}`).join(' · ')}>báo {r.dup.length + 1} lần · lấy lần mới nhất</span>}
              <div className="text-[11px] text-muted font-normal">{BK_SRC[c.src]}{c.note ? ' · ' + c.note : ''}</div></td>
            <td className="px-1.5 py-1.5 wide font-normal">{c.by} · {c.at}{c.shelf && ' · ' + c.shelf}<div className="text-[11px] text-muted">{c.no}</div></td>
            <td className="px-1.5 py-1.5 text-right num" data-l="Máy lúc đếm">{c.sys} {u}</td>
            <td className="px-1.5 py-1 text-right" data-l="Đếm được">{tf === 'cho' && !dis ? <NumInput id={'t-c-' + i} className="fld !h-7 !w-16 text-right num" aria-label={'Đếm được ' + nameOf(c)} value={c.cnt} onCommit={(v) => edit(i, v)} /> : <span className="num">{c.cnt}</span>}</td>
            <td className="px-1.5 py-1.5 text-right num" data-l="Lệch"><b>{t.d > 0 ? '+' : ''}{t.d} {u}</b><div className="text-[11px] text-muted">{t.val > 0 ? '+' : ''}{fmt(t.val)}đ</div></td>
            <td className="px-1.5 py-1.5 text-right num" data-l="Biến động sau lúc đếm">{tf !== 'cho' ? '—' : t.mv ? <>{t.mv > 0 ? '+' : ''}{t.mv} <span className="text-[11px] text-muted">(máy nay {t.cur})</span></> : '0'}</td>
            <td className="px-1.5 py-1.5 text-right num" data-l="Tồn sau duyệt" data-testid={'t-n-' + i}><b>{tf === 'cho' ? t.neu : '—'}</b></td>
            <td className="px-1.5 py-1.5 text-right" data-l="Cần mua">{c.need ? <>{c.need} {u} <span className="text-[11px] text-muted">(đã vào Cần mua)</span></> : '—'}</td>
            {tf !== 'cho' && <td className="px-1.5 py-1.5 font-normal" data-l="Kết quả">{RES[c.st]}{c.st === 'duyet' && c.adj ? ' ' + c.adj : ''}{c.why ? ': ' + c.why : ''}</td>}
          </tr>); })}</tbody></table></div>
      {tf === 'cho' && <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-1.5 bg-surface border-t-2 border-line py-2 mt-auto" data-testid="ton-bar">
        <span className="flex-1 min-w-[200px] text-[12.5px]">{sel.length ? <>Đã chọn <b>{sel.length}</b> món · lệch theo vốn <b className="num">{sv > 0 ? '+' : ''}{fmt(sv)}đ</b></> : 'Tích món để cập nhật tồn; sửa ô Đếm được nếu đếm lại'}</span>
        <input className="fld !w-56" id="t-why" aria-label="Ghi chú / lý do" placeholder="Ghi chú / lý do (đếm lại, bỏ qua)" value={why} onChange={(e) => setWhy(e.target.value)} />
        <button className="btn ghost" disabled={!sel.length} onClick={() => mark('bo')}>Bỏ qua</button>
        <button className="btn" disabled={!sel.length} onClick={() => mark('lai')}>Yêu cầu đếm lại</button>
        <button className="btn pri" id="t-ok" disabled={!sel.length} onClick={approve}>Cập nhật tồn {sel.length} món <kbd>Ctrl+Enter</kbd></button>
      </div>}
    </>}
  </>;
}

/* ---------- SRC-11 phiếu báo kho (nhiều món, nháp tự lưu trong trạng thái mua hàng) ---------- */
const BKS: [BkSrc, string][] = [['het', 'Hết'], ['sap', 'Sắp hết'], ['hoi', 'Khách hỏi'], ['hu', 'Hư hỏng']];
/* K1: đợt kiểm Chủ giao cho người đang đăng nhập (đếm ở #/kho, màn đếm cho điện thoại) */
function MyAudits() {
  const me = useSession().me, q = useQuery({ queryKey: ['kk'], queryFn: () => api.get<{ no: string; st: string; n: number; done: number; who?: string[] }[]>('stock/audits') });
  const rs = (q.data ?? []).filter((r) => r.st === 'dem' && (!r.who || r.who.includes(me?.name ?? '')));
  return rs.length ? <div className="alert info" data-testid="bk-kk"><div><b>Việc kiểm kho của tôi ({rs.length}):</b>{' '}
    {rs.map((r) => <a key={r.no} className="btn sm mr-1" href={'#/kho?kk=' + r.no}>{r.no} · {r.n} món · đã đếm {r.done}</a>)}</div></div> : null;
}

function BkModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), S = pos.pur, mgr = pos.role !== 'nv';
  const D = S.bk ?? { shelf: '', items: [] as BkItem[] };
  const [want, setWant] = useState<string | null>('bk-f');
  useEffect(() => { if (!want) return; const x = document.getElementById(want) as HTMLInputElement | null; x?.focus(); x?.select?.(); setWant(null); }, [want]);
  const put = (d: typeof D) => pos.setPur({ ...S, bk: d });
  const setIt = (j: number, y: Partial<BkItem>) => put({ ...D, items: D.items.map((it, k) => (k === j ? { ...it, ...y } : it)) });
  const items = () => products.flatMap((p) => (p.variants ? Object.keys(p.variants.price).map((v) => ({ pid: p.id, vid: v as string | null })) : [{ pid: p.id, vid: null }]))
    .map((x) => { const p = byId(x.pid), r = S.recount.find((y) => y.pid === x.pid && y.vid === x.vid); return { v: pkey(x.pid, x.vid), t: nameOf(x), s: r ? 'đếm lại: ' + (r.note || 'Chủ yêu cầu') : `${skuOf(p, x.vid)} ${p.barcode ?? ''}`, top: !!r }; });
  const add = (k: string) => {
    const [pid, v] = k.split('|'), vid = v || null, j = D.items.findIndex((it) => it.pid === pid && it.vid === vid);
    if (j >= 0) { pos.toast('Đã có trong phiếu'); setWant('bk-c-' + j); return; }
    put({ ...D, items: [...D.items, { pid, vid, cnt: null, need: null, src: 'het', note: '' }] }); setWant('bk-c-' + D.items.length);
  };
  const send = () => {
    const bad = D.items.findIndex((it) => it.cnt == null || it.cnt < 0);
    if (bad >= 0) { pos.toast('Chưa ghi số đếm được: ' + nameOf(D.items[bad])); setWant('bk-c-' + bad); return; }
    const t = (r: { no: string; kh: number; ch: number; nd: number }) => { onClose(); pos.toast(`Đã gửi ${r.no}: ${r.ch} món lệch chờ duyệt${r.kh ? `, ${r.kh} món khớp (đã ghi kiểm)` : ''}${r.nd ? `, ${r.nd} món vào Cần mua` : ''}`); };
    if (!MOCK) { void pos.purCount(D).then(t, (e) => pos.toast('Chưa gửi được: ' + (e instanceof Error ? e.message : String(e)))); return; }
    const r = sendCount(S, D, WHO[pos.role], now()); pos.setPur(r.st); t(r);
  };
  return (
    <Modal size="lg" title={<><TriangleAlert className="inline size-4 mr-1 align-[-2px]" />Phiếu báo kho <span className="ml-2 font-normal text-[11.5px] text-muted">nháp tự lưu · Ctrl+Enter gửi</span></>} onClose={onClose}
      footer={<><span className="text-[12px] text-muted self-center mr-auto">{D.items.length} món</span><button className="btn" onClick={onClose}>Đóng (giữ nháp)</button>
        <button className="btn pri xl" id="bk-send" disabled={!D.items.length} onClick={send}>GỬI CHỦ ({D.items.length} món)</button></>}>
      <div className="flex flex-col gap-2" data-testid="bk">
        {!MOCK && <MyAudits />}
        {S.recount.length > 0 && <div className="alert warn" data-testid="bk-recount"><div><b>Chủ yêu cầu đếm lại ({S.recount.length}):</b>{' '}
          {S.recount.map((q) => <button key={pkey(q.pid, q.vid)} className="btn sm mr-1" onClick={() => add(pkey(q.pid, q.vid))}>{nameOf(q)}{q.note && ' · ' + q.note}</button>)}</div></div>}
        <div className="flex flex-wrap gap-1.5">
          <span className="flex-[2_1_260px]"><Combo id="bk-f" label="Thêm hàng vào phiếu" type="item" ph="Quét mã / gõ tên hàng" items={items} value="" onPick={add} /></span>
          <input className="fld flex-[1_1_140px]" id="bk-shelf" aria-label="Khu / kệ" placeholder="Khu / kệ (VD Kệ B2)" value={D.shelf} onChange={(e) => put({ ...D, shelf: e.target.value })} />
        </div>
        {!mgr && <p className="text-[11.5px] text-muted m-0">Ghi đúng số đếm thật trên kệ. Máy không hiện tồn để số đếm khách quan.</p>}
        {!D.items.length && <div className="text-center text-muted py-6">Quét mã hoặc gõ tên hàng để thêm. Enter ở ô Đếm được → ô Cần mua → về ô thêm hàng.</div>}
        {D.items.map((it, j) => { const p = byId(it.pid); return (
          <div key={pkey(it.pid, it.vid)} className="rounded-lg border border-line p-2 flex flex-col gap-1.5" data-testid={'bk-c-' + j}>
            <div className="flex items-start gap-2"><b className="flex-1">{nameOf(it)}</b>{mgr && <span className="text-[11.5px] text-muted">máy: {stockOf(p, it.vid)}</span>}
              <button className="btn ghost ib sm" aria-label={'Bỏ ' + nameOf(it)} onClick={() => put({ ...D, items: D.items.filter((_, k) => k !== j) })}><X /></button></div>
            <div className="grid grid-cols-2 gap-2">
              <label><span className="lbl">Đếm được ({p.units[0].n})</span><NumInput id={'bk-c-' + j} className="fld text-right num" value={it.cnt} live={(v) => setIt(j, { cnt: v })} onCommit={(v) => setIt(j, { cnt: v })}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); setWant('bk-n-' + j); } }} /></label>
              <label><span className="lbl">Cần mua (tuỳ chọn)</span><NumInput id={'bk-n-' + j} className="fld text-right num" value={it.need} live={(v) => setIt(j, { need: v })} onCommit={(v) => setIt(j, { need: v })}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); setWant('bk-f'); } }} /></label>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex" role="radiogroup" aria-label={'Nguồn ' + nameOf(it)}>{BKS.map(([k, n]) => <button key={k} role="radio" aria-checked={it.src === k} className={`btn sm ${it.src === k ? 'pri' : ''}`} onClick={() => setIt(j, { src: k })}>{n}</button>)}</span>
              <input className="fld flex-[1_1_160px]" placeholder="Ghi chú" aria-label={'Ghi chú ' + nameOf(it)} value={it.note} onChange={(e) => setIt(j, { note: e.target.value })} />
            </div>
          </div>); })}
      </div>
    </Modal>
  );
}
