/* Tab Cần mua (wireframe duyệt 2026-10-08: docs/wireframes/nhap-hang.html):
   SRC-09 bảng một màn so giá NCC → chọn NCC → SL dự kiến → gom theo NCC → lập đơn mua / nhập ngay;
   SRC-11 phiếu báo kho nhiều món (nhân viên ngoài đếm mù); INV-15 chờ duyệt tồn (tồn sau duyệt = đếm + biến động sau lúc đếm, lệch lớn chỉ Chủ) */
import { Empty } from '../ui/Empty';
import { sure } from '../ui/Sure';
import { QcSub } from './QcSub';
import { ChevronDown, ChevronRight, Lock, PackagePlus, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { byId, products, store } from '../data/mock';
import { dm } from '../lib/docs';
import { adjStock, branch, catItems, catOf, pText } from '../lib/items';
import { match } from '../lib/search';
import type { Product } from '../lib/types';
import { api, MOCK } from '../lib/api';
import { srvPost } from '../lib/sync';
import { useQuery } from '@tanstack/react-query';
import { useSession, type UserRow } from '../auth/Auth';
import { askApi } from '../lib/ask';
import { AskList } from './AskList';
import { buOf, fmt, pkey, skuOf, stockOf, unitOf } from '../lib/pricing';
import {
  approveCounts, BIG, BK_SRC, debtOf, gotAfter, incoming, markCounts, nameOf, nameSp, needPick, orderNeeds, sendCount, sup, tCalc, type BkItem, type BkSrc, type Need, type Offer, type Quote,
} from '../lib/pur';
import { usePos } from '../pos/usePos';
import { Combo } from '../ui/Combo';
import { Modal } from '../ui/Modal';
import { NumInput, parseNum } from '../ui/NumInput';
import type { PurInit } from './PurModal';
import { useMq } from '../ui/useMq';
import { PhoneBar, PRadio, type PTag } from '../ui/PhoneBar';
import { Drop } from '../ui/Drop';

const SRC: [string, string][] = [['all', 'Tất cả'], ['het', 'Báo hết'], ['hoi', 'Khách hỏi'], ['don', 'Đơn đặt thiếu'], ['min', 'Dưới tối thiểu'], ['pos', 'Thêm từ POS'] /* CM-1 */, ['ncc', 'NCC giao thiếu']];
const srcK = (x: Need) => (x.src === 'ncc' ? 'ncc' : /^POS · /.test(x.src) ? 'pos' : /đơn đặt/i.test(x.src) ? 'don' : /Sắp hết|tối thiểu/i.test(x.src) ? 'min' : /Khách hỏi/i.test(x.src) ? 'hoi' : 'het');
const WHO = { chu: 'Chủ', nha: 'Người nhà', nv: 'Hùng' } as const;
const Th = ({ children, r }: { children?: React.ReactNode; r?: boolean }) => <th className={`py-1.5 px-1.5 font-medium text-[11.5px] text-muted ${r ? 'text-right' : 'text-left'}`}>{children}</th>;
/* CM-3: giờ đếm — hôm nay chỉ giờ, ngày khác thêm ngày */
const hm = (iso: string) => { const d = new Date(iso), t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toDateString() === new Date().toDateString() ? t : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${t}`; };
/* đặt con trỏ khi ô đã vẽ xong (dòng vừa khoá / vừa mở) — thử lại vài lần */
const focusId = (id: string, n = 6) => setTimeout(() => { const e = document.getElementById(id); if (e) e.focus(); else if (n > 0) focusId(id, n - 1); }, 50);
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
      <div className="flex flex-wrap items-center gap-1.5">{/* MH-13 W4: 3 chế độ xem chia đều (điện thoại) + Báo kho */}
        <span className="inline-flex max-sm:grid max-sm:grid-flow-col max-sm:auto-cols-fr max-sm:w-full rounded-lg border border-line overflow-hidden" role="tablist" aria-label="Cần mua / Chờ duyệt tồn">
          {([['need', 'Cần mua', S.need.length], ['ask', 'Khách hỏi', na], ['ton', 'Chờ duyệt tồn', nt]] as const).filter(([k]) => mgr || k !== 'ton').map(([k, n, c]) =>
            <button key={k} id={'nv-' + k} role="tab" aria-selected={v === k} className={`min-h-10 touch-44 px-3 max-sm:px-1 text-[12.5px] min-w-0 truncate cursor-pointer transition-colors border-l border-line first:border-l-0 ${v === k ? 'bg-primary text-primary-fg font-semibold' : 'bg-surface hover:bg-surface-2'}`} onClick={() => setView(k)}>
              {k === 'ton' ? <><span className="max-[419px]:hidden">{n}</span><span className="min-[420px]:hidden">Chờ duyệt</span></> : n}{c > 0 ? ' ' + c : ''}</button>)}
        </span>
        <span className="flex-1" />
        <button className="btn max-sm:flex-1" data-k="b" onClick={() => setBk(true)}><TriangleAlert />Báo kho <kbd className="max-sm:hidden">Alt+B</kbd>{S.bk?.items.length ? ` · nháp ${S.bk.items.length}` : ''}</button>
      </div>
      {v === 'need' ? <NeedList onOpen={onOpen} /> : v === 'ask' ? <AskList /> : <TonList />}
      {bk && <BkModal onClose={() => setBk(false)} />}
    </div>
  );
}

/* ---------- SRC-09 bảng Cần mua ---------- */
function NeedList({ onOpen }: { onOpen: (init: PurInit) => void }) {
  const pos = usePos(), S = pos.pur, mgr = pos.role !== 'nv', phone = useMq();
  const [nf, setNf] = useState('all'), [nsup, setNsup] = useState(''), [ncat, setNcat] = useState(''), [gom, setGom] = useState(false), [nq, setNq] = useState('');
  /* chọn / mở theo khoá hàng|loại (không theo đối tượng dòng): máy tự tải lại Cần mua (đồng bộ máy chủ) vẫn giữ dòng đã chọn */
  const [pick0, setPick0] = useState<Set<string>>(new Set()), [open, setOpen] = useState<Set<Need>>(new Set());
  const nk = (x: Need) => x.pid + '|' + (x.vid ?? ''), pick = { has: (x: Need) => pick0.has(nk(x)) }, setPick = (xs: Set<Need>) => setPick0(new Set([...xs].map(nk)));
  const all = useRef<HTMLInputElement>(null);
  /* lọc hàng cần mua ("DUYỆT MÔ TẢ" 2026-11-29): tên (cả loại) · tên phụ · mã · mã vạch · NCC đang chọn, không dấu, kết hợp lọc nguồn / NCC */
  const qText = (x: Need, sid: string) => { let p: Product | undefined; try { p = byId(x.pid); } catch { /* hàng đã xoá */ }
    return `${nameOf(x)} ${p ? pText(p) + ' ' + (p.bars ?? []).map((b) => b.c).join(' ') : ''} ${S.sup.find((y) => y.id === sid)?.name ?? ''}`; };
  /* người dùng 2026-12-01: lọc theo nhóm (cả nhóm con) */
  const catP = (x: Need) => { try { return byId(x.pid).cat || 'khac'; } catch { return ''; } }, cset = useMemo(() => { const c = ncat ? catOf(ncat)?.c : null; return c ? new Set(branch(c)) : null; }, [ncat]);
  const catList = () => { const n = new Map<string, number>(); for (const x of S.need) { const c = catP(x); n.set(c, (n.get(c) ?? 0) + 1); }
    return [{ v: '', t: 'Mọi nhóm' }, ...catItems().map((y) => { const c = catOf(y.v)?.c, k = c ? branch(c).reduce((a, id) => a + (n.get(id) ?? 0), 0) : 0; return { ...y, s: (k ? k + ' dòng · ' : '') + y.s, top: k > 0 }; })]; };
  const rows = S.need.map((x, i) => ({ x, i, k: needPick(S, x) })).filter((r) => (nf === 'all' || srcK(r.x) === nf) && (!nsup || r.k.sid === nsup) && (!cset || cset.has(catP(r.x))) && (!nq.trim() || match(nq, qText(r.x, r.k.sid))));
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key !== '/' || document.querySelector('[data-modal]') || (e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) return; const el = document.getElementById('n-q'); if (el) { e.preventDefault(); el.focus(); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const nPick = rows.filter((r) => pick.has(r.x)).length;
  useEffect(() => { if (all.current) all.current.indeterminate = nPick > 0 && nPick < rows.length; });
  /* giữ chọn / mở theo dòng sau khi sửa (đối tượng dòng đổi) */
  const swap = (x: Need, y: Partial<Need>) => { const n = { ...x, ...y }; pos.setPur({ ...S, need: S.need.map((m) => (m === x ? n : m)) });
    if (open.has(x)) setOpen(new Set([...open].map((m) => (m === x ? n : m)))); };
  const quote = (x: Need, sid: string, price: number) => {
    if (!price) return;
    const q = { sid, pid: x.pid, vid: x.vid, unit: buOf(byId(x.pid), x.vid), price, exp: 30 }; /* GP-1: ghi một dòng (không gửi cả bảng), hạn 30 ngày như POS */
    if (MOCK) pos.setPur({ ...S, quotes: [...S.quotes, { ...q, off: 0, by: WHO[pos.role] }] });
    else { void srvPost<Quote[]>('purchase/quote', q).then(pos.quoteLoad, (e) => pos.toast('Chưa lưu được báo giá: ' + (e instanceof Error ? e.message : String(e)))); }
    pos.toast(`Đã ghi báo giá ${sup(S, sid)!.name}: ${fmt(price)}đ (hạn 30 ngày)`);
  };
  const stock = (x: Need, v: number | null) => {
    if (v == null || v < 0) return; const o = stockOf(byId(x.pid), x.vid);
    const no = adjStock([{ pid: x.pid, vid: x.vid, v }], 'Kiểm khi lập cần mua', WHO[pos.role]);
    swap(x, { typed: { v, at: new Date().toISOString(), by: store.user } }); /* MH-4: mốc tồn đã gõ (gõ lại = mốc mới, hết ghi chú); CM-3: + người đếm → ô khoá */
    endRe(x);
    pos.toast(no ? `Tồn ${nameOf(x)}: ${o} → ${v} · phiếu điều chỉnh ${no}` : `${x.typed ? 'Đếm lại' : 'Đếm'} ${nameOf(x)}: khớp ${v} · không lập phiếu`);
  };
  /* CM-3 B: ô Tồn đã có mốc đếm thì khoá; "Đếm lại" mở ô (Enter lưu, Esc thôi), xong về nút Đếm lại */
  const [re, setRe] = useState<Set<string>>(new Set());
  const endRe = (x: Need, i?: number) => { setRe((r) => { const n = new Set(r); n.delete(nk(x)); return n; }); if (i != null) focusId('n-re-' + i); };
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
  /* CM-3 A: một NCC cho mọi dòng đã tích — giá theo NCC mới (bỏ giá gõ tay, như chọn từng dòng) · Hoàn tác trả NCC + giá cũ từng dòng */
  const supAll = () => S.sup.map((s) => { const a = sel.filter((r) => r.k.of.some((o) => o.sid === s.id && o.cmp != null)).length, d = debtOf(S, s.id);
    return { v: s.id, t: s.name, s: `${a ? `có giá ${a}/${sel.length}` : 'chưa có giá'}${d ? ' · nợ ' + fmt(d) : ''}`, top: a > 0, a }; }).sort((p, q) => q.a - p.a);
  const pickAll = (sid: string) => {
    if (!sid || !sel.length) return;
    const ks = new Set(sel.map((r) => nk(r.x))), old = new Map(sel.map((r) => [nk(r.x), { sid: r.x.sid, price: r.x.price }]));
    const put = (f: (x: Need) => Need) => pos.setPur((s) => ({ ...s, need: s.need.map((x) => (ks.has(nk(x)) ? f(x) : x)) }));
    put((x) => ({ ...x, sid, price: undefined }));
    const no = sel.filter((r) => !r.k.of.some((o) => o.sid === sid && o.cmp != null)).length;
    pos.toast(`Đã chọn ${sup(S, sid)!.name} cho ${sel.length} dòng${no ? ` · ${no} dòng chưa có giá` : ''}`,
      { label: 'Hoàn tác', fn: () => { put((x) => { const o = old.get(nk(x))!; return { ...x, sid: o.sid, price: o.price }; }); pos.toast('Đã trả NCC cũ cho ' + ks.size + ' dòng'); } });
  };
  const supItems = (of: Offer[], os?: string) => () => { const l = S.sup.map((s) => { const o = of.find((y) => y.sid === s.id); return { v: s.id, t: s.name, s: s.id === os ? 'NCC cũ · đã giao thiếu' : o?.cmp != null ? fmt(o.cmp) + 'đ' + (o.ok ? ' (báo giá)' : '') : '', top: !!o && s.id !== os }; }); return [...l.filter((y) => y.v !== os), ...l.filter((y) => y.v === os)]; }; /* MH-12: NCC cũ xếp cuối */

  const row = (r: (typeof rows)[number]) => {
    const { x, i, k } = r, p = byId(x.pid), inc = incoming(S, x.pid, x.vid), st = stockOf(p, x.vid), u0 = p.units[0].n, got = gotAfter(S, x);
    return <Fragment key={nk(x)}>{/* khoá theo hàng|loại: Cần mua tải lại (máy khác thêm / bỏ dòng) lúc đang gõ thì ô không nhảy sang hàng khác */}
      <tr className="border-b border-line align-top nr0" data-i={i}>
        {<td className="px-1.5 py-1.5"><input type="checkbox" aria-label={'Chọn ' + nameOf(x)} disabled={!can(x)} checked={pick.has(x)} onChange={(e) => { const n = new Set(pick0); if (e.target.checked) n.add(nk(x)); else n.delete(nk(x)); setPick0(n); }} /></td>}
        <td className="px-1.5 py-1.5 wide"><b>{nameSp(x)}</b><QcSub l={x} /><div className="text-[11px] text-muted"><span className="num">{skuOf(p, x.vid)}</span> · mua theo {buOf(p, x.vid)}{unitOf(p, buOf(p, x.vid), x.vid).f !== 1 && ` (${String(unitOf(p, buOf(p, x.vid), x.vid).f).replace('.', ',')} ${u0})`}</div></td>
        <td className="px-1.5 py-1.5 wide">{x.src === 'ncc' ? 'NCC giao thiếu' : x.src}<div className="text-[11px] text-muted">{x.by}{x.asks ? ` · khách hỏi ${x.asks} lần` : ''}{x.note ? ' · ' + x.note : ''}</div></td>
        <td className="px-1.5 py-1 text-right whitespace-nowrap" data-l="Tồn">{!mgr ? <>{st} {u0}</> : x.typed && !re.has(nk(x)) ? <>
          <span className="inline-flex items-center gap-1 font-semibold num" data-testid={'n-lk-' + i} title="Đã đếm: ô Tồn khoá, sai thì bấm Đếm lại"><Lock size={12} aria-hidden />{st} {u0}</span>
          <div className="text-[11px] text-muted whitespace-normal">đã đếm {hm(x.typed.at)}{x.typed.by ? ' · ' + x.typed.by : ''}</div>
          <button className="btn sm max-sm:!min-h-11" id={'n-re-' + i} aria-label={'Đếm lại tồn ' + nameOf(x)} onClick={() => { setRe((r) => new Set(r).add(nk(x))); focusId('n-st-' + i); }}>Đếm lại</button></>
          : <><NumInput id={'n-st-' + i} className="fld !h-7 !w-16 text-right num" aria-label={'Tồn ' + nameOf(x)} value={st} onCommit={(v) => stock(x, v)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && x.typed) { e.stopPropagation(); endRe(x, i); }
              else if (e.key === 'Enter' && !e.ctrlKey) { if (x.typed && parseNum(e.currentTarget.value, false) === st) stock(x, st); focusId('n-re-' + i); } }} /> {u0}
            {x.typed && <div className="text-[11px] text-muted whitespace-normal">Enter lưu · Esc thôi</div>}</>}
          {mgr && x.typed && <Drift x={x} i={i} d={st - x.typed.v} u={u0} />}</td>
        <td className="px-1.5 py-1.5" data-l="Đang về">{inc ? `${inc.q} ${u0} · ${inc.po.no}` : !got && '—'}
          {got && <div className="tag warn !h-auto py-0.5 whitespace-normal" data-testid={'n-got-' + i} title="Phiếu nhập món này sau lúc thêm dòng Cần mua: kiểm tồn trước khi mua thêm">
            đã nhập {got.ra ? `rã từ ${got.ra} (${got.q} ${got.unit})` : `${got.q} ${got.unit}`} · {got.r.no} · {dm(got.r.off)}{got.r.st === 'Chờ nhập giá' ? ' (chờ nhập giá)' : ''}</div>}</td>
        {mgr ? <>
          <td className="px-1.5 py-1 text-right" data-l="SL dự kiến"><span className="whitespace-nowrap"><NumInput id={'n-q-' + i} className="fld !h-7 !w-14 text-right num" aria-label={'SL dự kiến ' + nameOf(x)} value={k.buy} onCommit={(v) => swap(x, { buy: Math.max(0, v ?? 0) })} /> {p.buyUnit}</span>
            <label className="flex items-center justify-end gap-1 text-[11px] text-muted mt-0.5">+ tặng<NumInput id={'n-tg-' + i} className="fld !h-7 !w-12 text-right num" aria-label={'SL tặng kèm ' + nameOf(x)} placeholder="0" value={x.tg ?? null} onCommit={(v) => swap(x, { tg: v && v > 0 ? v : undefined })} /></label>
            {x.buy == null && <div className="text-[11px] text-muted">{k.buy ? `gợi ý = cần ${x.qty}${inc ? ' − đang về ' + inc.q : ''}` : 'đang về đủ, không cần mua thêm'}</div>}
            {x.typed && st < x.typed.v && (() => { const add = Math.ceil((x.typed.v - st) / (unitOf(p, buOf(p, x.vid), x.vid).f || 1));
              return <button className="btn ghost sm whitespace-nowrap" data-testid={'n-hint-' + i} onClick={() => { swap(x, { buy: k.buy + add, typed: undefined }); pos.toast(`SL dự kiến ${nameOf(x)}: ${k.buy + add}`); }}>gợi ý +{add} {buOf(p, x.vid)} (do tồn giảm)</button>; })()}</td>
          <td className="px-1.5 py-1 min-w-[160px]" data-l="NCC"><Combo id={'n-s-' + i} label={'NCC cho ' + nameOf(x)} type="sup" ph="Chọn NCC ▾" items={supItems(k.of, x.osid)} value={k.sid} onPick={(v) => swap(x, { sid: v, price: undefined })} /></td>
          <td className="px-1.5 py-1 text-right" data-l="Giá dự kiến"><NumInput money id={'n-p-' + i} className="fld !h-7 !w-24 text-right num" placeholder="chưa có" aria-label={'Giá dự kiến ' + nameOf(x)} value={k.src.price || null} onCommit={(v) => swap(x, { price: v || undefined })} />
            {k.src.dV > 0 && <div className="text-[11px] text-muted">CK {k.src.dT === '%' ? k.src.dV + '%' : fmt(k.src.dV) + 'đ'} → {fmt(k.net)}</div>}</td>
          <td className="px-1.5 py-1 text-right" data-l="Thành tiền">{/* TTN-1 đợt 2: gõ thành tiền → giá dự kiến = TT ÷ SL dự kiến (làm tròn đồng) */}
            <NumInput money id={'n-tt-' + i} data-testid={'n-t-' + i} className={`fld !h-7 !w-24 text-right num font-semibold max-sm:!h-11 max-sm:!w-full ${x.price != null ? '!border-warning bg-warning/8' : ''}`} placeholder="—" aria-label={'Thành tiền ' + nameOf(x)}
              value={k.net ? Math.round(k.net * k.buy) : null} disabled={!k.buy} title={k.buy ? 'Gõ thành tiền → giá dự kiến tự tính' : 'Nhập SL dự kiến trước'} onCommit={(v) => { if (v && k.buy) swap(x, { price: Math.round(v / k.buy) }); }} />
            {x.price != null && <button type="button" className="tag cursor-pointer !h-6 max-sm:!min-h-11 mt-0.5 sm:whitespace-nowrap max-w-full" data-testid={'n-back-' + i} aria-label={'Về giá NCC lần trước ' + nameOf(x)} onClick={() => swap(x, { price: undefined })}><RotateCcw />Về giá NCC lần trước</button>}</td>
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
    {(() => { /* MH-13 W4: máy tính 1 hàng (tìm · Nguồn ▾ · nhóm · NCC · gom); điện thoại tìm + Lọc (nguồn / nhóm / NCC / gom trong bảng Lọc) */
      const srcN = (k: string) => (k === 'all' ? S.need.length : S.need.filter((x) => srcK(x) === k).length);
      const q = <span className="relative flex-1 min-w-[200px] max-sm:min-w-0"><input id="n-q" type="search" className="fld !h-8 max-sm:!h-11 w-full pr-8 [&::-webkit-search-cancel-button]:hidden" aria-label="Lọc hàng cần mua" placeholder={phone ? 'Tên · mã · NCC' : 'Lọc hàng cần mua: tên · mã · mã vạch · NCC ( / )'} value={nq}
        onChange={(e) => setNq(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && nq) { e.stopPropagation(); setNq(''); } }} />
        {nq && <button type="button" className="btn ghost ib sm absolute right-0.5 top-1/2 -translate-y-1/2" data-testid="n-q-x" aria-label="Xoá chữ lọc" onClick={() => { setNq(''); document.getElementById('n-q')?.focus(); }}><X /></button>}</span>;
      const cat = <span className="w-48 max-sm:w-full relative"><Combo id="nf-cat" className="!pr-8" label="Lọc theo nhóm" ph="Lọc nhóm ▾" items={catList} text={(c) => (c ? catOf(c)?.c.name : undefined)} value={ncat} onPick={setNcat} />{ncat && <Clr id="nf-cat-x" t="Bỏ lọc nhóm" on={() => setNcat('')} />}</span>;
      const sp = mgr && <><span className="w-48 max-sm:w-full relative"><Combo id="nf-sup" className="!pr-8" label="Lọc theo NCC" type="sup" ph="Lọc NCC ▾" items={() => [{ v: '', t: 'Mọi NCC' }, ...S.sup.map((s) => ({ v: s.id, t: s.name }))]} value={nsup} onPick={setNsup} />{nsup && <Clr id="nf-sup-x" t="Bỏ lọc NCC" on={() => setNsup('')} />}</span>
        <label className="flex items-center gap-1.5 text-[12px] cursor-pointer min-h-10"><input id="n-gom" type="checkbox" data-k="g" checked={gom} onChange={(e) => setGom(e.target.checked)} />Gom theo NCC <kbd className="max-sm:hidden">Alt+G</kbd></label></>;
      const clr = () => { setNf('all'); setNsup(''); setNcat(''); setNq(''); };
      if (phone) return <PhoneBar n={rows.length} unit="hàng" onClear={clr} search={q}
        tags={[...(nf !== 'all' ? [['src', SRC.find((x) => x[0] === nf)![1], () => setNf('all')] as PTag] : []), ...(ncat ? [['cat', 'Nhóm: ' + (catOf(ncat)?.c.name ?? ''), () => setNcat('')] as PTag] : []), ...(nsup ? [['sup', 'NCC: ' + (sup(S, nsup)?.name ?? ''), () => setNsup('')] as PTag] : []), ...(gom ? [['gom', 'Gom theo NCC', () => setGom(false)] as PTag] : [])]}
        filters={() => <><div role="radiogroup" aria-label="Nguồn" className="grid grid-cols-2 gap-1">{SRC.map(([k, n]) => <PRadio key={k} on={nf === k} n={srcN(k)} onPick={() => setNf(k)}>{n}</PRadio>)}</div>{cat}{sp}</>} />;
      return <div className="flex flex-wrap items-center gap-1.5">
        {q}
        <Drop label={<>Nguồn: {SRC.find((x) => x[0] === nf)![1]} ▾</>} className={`btn sm ${nf !== 'all' ? 'pri' : ''}`} testid="nf-src">
          {SRC.map(([k, n]) => <button key={k} type="button" data-close role="menuitemradio" aria-checked={nf === k} className={`flex items-center justify-between gap-2 min-h-10 px-2.5 rounded-md text-left cursor-pointer hover:bg-surface-2 focus-visible:bg-surface-2 ${nf === k ? 'font-bold bg-soft text-soft-ink' : ''}`} onClick={() => setNf(k)}>{n} <span className="num text-muted">{srcN(k)}</span></button>)}
        </Drop>
        {cat}{sp}
        {(nf !== 'all' || nsup || ncat || nq) && <button type="button" className="btn sm" id="n-clr" onClick={clr}><X />Bỏ lọc</button>}
      </div>; })()}
    {!rows.length ? <Empty testid="need-none" title={nq.trim() && S.need.length ? `Không có hàng cần mua khớp "${nq.trim()}"` : 'Không có hàng cần mua'} act={S.need.length > 0 && <button className="btn" data-testid="need-unf" onClick={() => { setNq(''); setNf('all'); setNsup(''); setNcat(''); }}>Bỏ lọc, xem cả {S.need.length} dòng</button>}>{!S.need.length && 'Món hết, sắp hết, khách hỏi hoặc kho báo sẽ tự vào đây.'}</Empty> : <>
      <label className="flex items-center gap-1.5 text-[12px] text-muted cursor-pointer self-start"><input ref={all} id="n-all" type="checkbox" checked={nPick > 0 && nPick === rows.filter((r) => can(r.x)).length}
        onChange={(e) => { const n = new Set(pick0), vs = rows.filter((r) => can(r.x)).map((r) => nk(r.x)); vs.forEach((k) => (e.target.checked ? n.add(k) : n.delete(k))); setPick0(n); }} />Chọn tất cả đang hiện{!mgr && ' (dòng của bạn)'}{nq.trim() && ` · ${rows.length} / ${S.need.length} dòng`}</label>
      <div className="overflow-auto max-h-[70vh]"><table className="ntb stkh w-full text-[12.5px] border-collapse" data-testid="need-t">
        <thead><tr className="border-b border-line"><Th /><Th>Hàng</Th><Th>Nguồn</Th><Th r>Tồn</Th><Th>Đang về</Th>{mgr ? <><Th r>SL dự kiến</Th><Th>NCC</Th><Th r>Giá dự kiến</Th><Th r>Thành tiền</Th><Th>So giá</Th></> : <Th r>Cần</Th>}</tr></thead>
        <tbody>{body}</tbody></table></div>
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-1.5 bg-surface border-t-2 border-line py-2 mt-auto" data-testid="need-bar">
        <span className="flex-1 min-w-[200px] text-[12.5px]">{sel.length ? <>Đã chọn <b>{sel.length}</b> hàng · <b>{nn}</b> NCC · dự kiến <b className="num">{fmt(tot)}đ</b>{sids.includes('') && <> · <b>{sel.filter((r) => !r.k.sid).length} hàng chưa chọn NCC</b></>}</> : 'Tích hàng cần mua, chọn NCC ở từng dòng hoặc trong bảng so giá ▸'}</span>
        {mgr && sel.length > 0 && <span className="w-60 max-sm:basis-full max-sm:w-auto" data-testid="n-sall-w"><Combo id="n-sall" label={`NCC cho ${sel.length} dòng đã chọn`} type="sup" ph={`NCC cho ${sel.length} dòng đã chọn ▾`} items={supAll} value="" text={() => ''} onPick={pickAll} />
          <button type="button" className="sr-only" data-k="c" tabIndex={-1} onClick={() => document.getElementById('n-sall')?.focus()}>NCC chung · Alt+C</button></span>}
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
  return <Modal ce fit sheet size="sm" title={`Bỏ ${name ? `"${name}"` : n + ' dòng'} khỏi Cần mua?`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="nb-ok" onClick={ok}>Bỏ khỏi Cần mua</button></>}>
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
  /* HHG-1 W4 ("đồng ý" 2026-12-05): lọc NCC (NCC báo giá / đã nhập món) · nhóm (cả nhóm con) · Yêu cầu đếm lại → đợt kiểm kho */
  const [tsup, setTsup] = useState(''), [tcat, setTcat] = useState(''), [kkOn, setKkOn] = useState(false);
  const tset = useMemo(() => { const c = tcat ? catOf(tcat)?.c : null; return c ? new Set(branch(c)) : null; }, [tcat]);
  const cOf = (pid: string) => { try { return byId(pid).cat || 'khac'; } catch { return ''; } };
  const sOk = (c: { pid: string; vid: string | null }) => needPick(S, { pid: c.pid, vid: c.vid, qty: 0, src: '', asks: 0, by: '' } as Need).of.some((o) => o.sid === tsup);
  const all = useRef<HTMLInputElement>(null);
  /* nhiều lần báo cùng món: chỉ hiện lần mới nhất */
  let rows = S.counts.map((c, i) => ({ c, i, t: tCalc(c), dup: S.counts.filter((y, j) => j !== i && y.st === 'cho' && y.pid === c.pid && y.vid === c.vid) }))
    .filter((r) => (tf === 'cho' ? r.c.st === 'cho' : r.c.st !== 'cho') && (!tby || r.c.by === tby) && !(tf === 'cho' && r.dup.some((y) => S.counts.indexOf(y) > r.i)));
  const rows0 = rows.length; rows = rows.filter((r) => (!tset || tset.has(cOf(r.c.pid))) && (!tsup || sOk(r.c)));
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
    <div className="flex flex-wrap items-center gap-1.5" data-testid="ton-f">
      <span className="w-48 max-sm:flex-1 relative"><Combo id="tf-cat" className="!pr-8" label="Lọc theo nhóm" ph="Lọc nhóm ▾" items={() => [{ v: '', t: 'Mọi nhóm' }, ...catItems()]} text={(c) => (c ? catOf(c)?.c.name : undefined)} value={tcat} onPick={setTcat} />{tcat && <Clr id="tf-cat-x" t="Bỏ lọc nhóm" on={() => setTcat('')} />}</span>
      <span className="w-48 max-sm:flex-1 relative"><Combo id="tf-sup" className="!pr-8" label="Lọc theo NCC" type="sup" ph="Lọc NCC ▾" items={() => [{ v: '', t: 'Mọi NCC' }, ...S.sup.map((s) => ({ v: s.id, t: s.name }))]} value={tsup} onPick={setTsup} />{tsup && <Clr id="tf-sup-x" t="Bỏ lọc NCC" on={() => setTsup('')} />}</span>
      {(tcat || tsup) && <><button type="button" className="btn sm max-sm:min-h-11" id="tf-clr" onClick={() => { setTcat(''); setTsup(''); }}><X />Bỏ lọc</button><span className="text-[12px] text-muted" data-testid="tf-n">{rows.length} / {rows0} món</span></>}
    </div>
    {!rows.length ? <Empty testid="ton-none" title={tf === 'cho' ? 'Không có món chờ duyệt tồn' : 'Chưa có món đã xử lý'}>{tf === 'cho' && 'Nhân viên báo số đếm lệch thì món hiện ở đây để duyệt.'}</Empty> : <>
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
            <td className="px-1.5 py-1.5 text-right num" data-l="Tồn sau duyệt" data-testid={'t-n-' + i}><b>{tf === 'cho' ? t.neu : '—'}</b>{tf === 'cho' && t.neg && <div className="text-[11px] text-muted whitespace-normal" data-testid={'t-neg-' + i} title={`Đếm ${c.cnt} + biến động ${t.mv} = ${c.cnt + t.mv}: hàng bán sau lúc đếm có lẽ đã rời kệ trước lúc đếm → lấy 0`}>không để âm ({c.cnt + t.mv} → 0)</div>}</td>
            <td className="px-1.5 py-1.5 text-right" data-l="Cần mua">{c.need ? <>{c.need} {u} <span className="text-[11px] text-muted">(đã vào Cần mua)</span></> : '—'}</td>
            {tf !== 'cho' && <td className="px-1.5 py-1.5 font-normal" data-l="Kết quả">{RES[c.st]}{c.st === 'duyet' && c.adj ? ' ' + c.adj : ''}{c.why ? ': ' + c.why : ''}</td>}
          </tr>); })}</tbody></table></div>
      {tf === 'cho' && <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-1.5 bg-surface border-t-2 border-line py-2 mt-auto" data-testid="ton-bar">
        <span className="flex-1 min-w-[200px] text-[12.5px]">{sel.length ? <>Đã chọn <b>{sel.length}</b> món · lệch theo vốn <b className="num">{sv > 0 ? '+' : ''}{fmt(sv)}đ</b></> : 'Tích món để cập nhật tồn; sửa ô Đếm được nếu đếm lại'}</span>
        <input className="fld !w-56" id="t-why" aria-label="Ghi chú / lý do" placeholder="Ghi chú / lý do (đếm lại, bỏ qua)" value={why} onChange={(e) => setWhy(e.target.value)} />
        <button className="btn ghost" disabled={!sel.length} onClick={() => mark('bo')}>Bỏ qua</button>
        <button className="btn" id="t-lai" disabled={!sel.length} onClick={() => (MOCK ? mark('lai') : setKkOn(true))}>Yêu cầu đếm lại{sel.length ? ` (${sel.length})…` : ''}</button>
        <button className="btn pri" id="t-ok" disabled={!sel.length} onClick={approve}>Cập nhật tồn {sel.length} món <kbd>Ctrl+Enter</kbd></button>
      </div>}
      {kkOn && <KkAsk n={sel.length} onClose={() => setKkOn(false)} onGo={(who, note, prt) => srv(() => pos.purCountAct(ids(), 'kk', '', undefined, { who, note }), (no) => {
        setKkOn(false); setPick(new Set()); pos.toast(`Đã tạo đợt kiểm ${no} · ${sel.length} món (không vào Báo kho)`); if (prt) location.hash = `#/kho?kk=${no}&in=1`; })} />}
    </>}
  </>;
}

/* HHG-1 W4: hộp tạo đợt kiểm từ Duyệt tồn — tên đợt, người đếm; Tạo đợt + In tờ đếm mở thẳng bản in ở Kho */
function KkAsk({ n, onClose, onGo }: { n: number; onClose: () => void; onGo: (who: number[], note: string, prt: boolean) => void }) {
  const me = useSession().me!, uq = useQuery({ queryKey: ['users'], queryFn: () => api.get<UserRow[]>('auth/users') }), us = (uq.data ?? []).filter((u) => u.active !== false);
  const [who, setWho] = useState(me.id), [note, setNote] = useState(() => 'Đếm lại ' + new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }));
  return <Modal ce fit sheet size="sm" title={`Tạo đợt kiểm · đếm lại ${n} món`} onClose={onClose} footer={<>
    <button className="btn max-sm:min-h-11" onClick={onClose}>Huỷ</button>
    <button className="btn max-sm:min-h-11" id="kk-only" onClick={() => onGo([who], note.trim(), false)}>Chỉ tạo đợt</button>
    <button className="btn pri max-sm:min-h-11" id="kk-go" onClick={() => onGo([who], note.trim(), true)}>Tạo đợt + In tờ đếm</button></>}>
    <div className="flex flex-col gap-2" data-testid="kk-ask">
      <label className="flex flex-col gap-0.5 text-[12.5px]">Tên đợt<input className="fld" id="kk-note" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <label className="flex flex-col gap-0.5 text-[12.5px]">Người đếm<select className="fld" id="kk-who" value={who} onChange={(e) => setWho(+e.target.value)}>
        {(us.length ? us : [me]).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
      <p className="text-[12px] text-muted m-0">Các món rời Duyệt tồn, ghi "đếm lại · đợt …". Kết quả đếm duyệt ở Kho › Kiểm kho.</p></div>
  </Modal>;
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
  const rcBo = (qs: { pid: string; vid: string | null }[]) => void pos.purRcBo(qs.map((q) => ({ pid: q.pid, vid: q.vid }))).then(
    () => pos.toast(qs.length > 1 ? `Đã bỏ ${qs.length} yêu cầu đếm lại` : 'Đã bỏ yêu cầu đếm lại ' + nameOf(qs[0])), (e) => pos.toast('Chưa bỏ được: ' + (e instanceof Error ? e.message : String(e))));
  const send = () => {
    const bad = D.items.findIndex((it) => it.cnt == null || it.cnt < 0);
    if (bad >= 0) { pos.toast('Chưa ghi số đếm được: ' + nameOf(D.items[bad])); setWant('bk-c-' + bad); return; }
    const t = (r: { no: string; kh: number; ch: number; nd: number }) => { onClose(); pos.toast(`Đã gửi ${r.no}: ${r.ch} món lệch chờ duyệt${r.kh ? `, ${r.kh} món khớp (đã ghi kiểm)` : ''}${r.nd ? `, ${r.nd} món vào Cần mua` : ''}`); };
    if (!MOCK) { void pos.purCount(D).then(t, (e) => pos.toast('Chưa gửi được: ' + (e instanceof Error ? e.message : String(e)))); return; }
    const r = sendCount(S, D, WHO[pos.role], now()); pos.setPur(r.st); t(r);
  };
  return (
    <Modal ce size="lg" title={<><TriangleAlert className="inline size-4 mr-1 align-[-2px]" />Phiếu báo kho <span className="ml-2 font-normal text-[11.5px] text-muted">nháp tự lưu · Ctrl+Enter gửi</span></>} onClose={onClose}
      footer={<><span className="text-[12px] text-muted self-center mr-auto">{D.items.length} món</span><button className="btn" onClick={onClose}>Đóng (giữ nháp)</button>
        <button className="btn pri xl" id="bk-send" disabled={!D.items.length} onClick={send}>GỬI CHỦ ({D.items.length} món)</button></>}>
      <div className="flex flex-col gap-2" data-testid="bk">
        {!MOCK && <MyAudits />}
        {S.recount.length > 0 && <div className="alert warn" data-testid="bk-recount"><div><b>Chủ yêu cầu đếm lại ({S.recount.length}):</b>{' '}
          {S.recount.map((q, j) => <span key={pkey(q.pid, q.vid)} className="inline-flex mr-1 mb-1 align-top">
            <button className={`btn sm${mgr ? ' rounded-r-none' : ''}`} data-testid={'bk-rc-' + j} onClick={() => add(pkey(q.pid, q.vid))}>{nameOf(q)}{q.note && ' · ' + q.note}</button>
            {mgr && <button className="btn sm ib rounded-l-none -ml-px" data-testid={'bk-rcx-' + j} aria-label={'Bỏ yêu cầu đếm lại ' + nameOf(q)} title="Bỏ yêu cầu (giữ tồn máy)" onClick={() => rcBo([q])}><X /></button>}</span>)}
          {mgr && S.recount.length > 1 && <button className="btn sm ghost mb-1" data-testid="bk-rc-all" onClick={() => void sure(`Bỏ cả ${S.recount.length} yêu cầu đếm lại?`, { d: 'Tồn trên máy giữ nguyên.', ok: `Bỏ ${S.recount.length} yêu cầu` }).then((y) => { if (y) void rcBo(S.recount); })}>Bỏ hết…</button>}
          {mgr && <div className="text-[11.5px] text-muted mt-0.5">Món đã đếm trong đợt kiểm kho sau lần báo tự hết yêu cầu. Đã đếm cách khác / không cần nữa: bấm ✕.</div>}</div></div>}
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

/* người dùng 2026-12-01: ô lọc đang chọn → nút × trong ô, bấm về tất cả */
const Clr = ({ id, t, on }: { id: string; t: string; on: () => void }) =>
  <button type="button" id={id} className="btn ghost ib sm absolute right-0.5 top-1/2 -translate-y-1/2 max-sm:!size-9" aria-label={t} title={t} onClick={on}><X /></button>;
