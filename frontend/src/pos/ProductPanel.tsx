import { useGrow } from '../ui/grow';
import { MOCK } from '../lib/api';
import { ChevronDown, ArrowLeftRight, BadgeDollarSign, MoreHorizontal, StickyNote, Columns3, Droplets, History, Image, Info, Link2, ListFilter, Minus, Package, PaintBucket, Pin, PieChart, Plus, Scale, Scissors, Search, ShoppingBasket, SlidersHorizontal, Table2, TriangleAlert, Undo2, Wrench, X, Zap } from 'lucide-react';
import { Drop } from '../ui/Drop';
import { openAsk } from '../lib/ask';
import { forwardRef, Fragment, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { byId, catVer, cats, pinned, products, settings, store } from '../data/mock';
import { calc, canMake, costOf, fmt, groupOf, groupPrice, holdOf, lastOf, quoteOf, skuOf, stockOf, suOf, unitOf, unitsOf } from '../lib/pricing';
import { barsOf, codeHit, codeShow, findBar, noOf } from '../lib/bars';
import { byRank, filterTree, match, qtyQ } from '../lib/search';
import { chipText, ml, planBad } from '../lib/cut';
import type { Category, Product } from '../lib/types';
import { bandHits, type Hit } from '../lib/band';
import { BandModal } from './BandModal';
import { alTxt, fullName, mates, natural, noteScope, preFilter, specHit, specPre, vn, vparts, vSearch } from '../lib/variant';
import { specToks } from '../lib/attr';
import { histOf, type Hist, usePos } from './usePos';
import { effWar, effWn, lowV, onSale, pinPids } from '../lib/items';
import { warParse } from '../lib/war';
import type { Product as PP } from '../lib/types';
const posOk = (p: PP) => onSale(p) && !p.nopos; /* HH-6: Không bán ở POS ẩn khỏi lưới + ô tìm (vẫn bán trong combo) */
import { hasAmt } from '../lib/small';
import { cf } from '../lib/cc';
import { fmtSz, qTxt, splitQ, szHit, szIn, szOf, szOk } from '../lib/size';
import { khuonOf } from '../lib/items';
import { kemOf } from '../lib/links';
import { mainImg, Pic } from '../items/Gallery';

const CAT_ICON: Record<string, typeof Droplets> = { dn: Droplets, oc: Wrench, dien: Zap, son: PaintBucket, khac: Package };
/* bộ ghim đang bật (đọc lại mỗi lần vẽ: bật/tắt, thứ tự sửa ở Hàng hoá thấy ngay · ITM-10) */
const onSets = () => pinned.filter((s) => s.enabled);
const ids = (c: Category): string[] => [c.id, ...(c.children ?? []).flatMap(ids)];
const flat = (l: Category[]): Category[] => l.flatMap((c) => [c, ...flat(c.children ?? [])]);
/* tìm cả thông số + mã từng loại của hàng ma trận ("ong 21 1.6", "PVC-BM-2116") */
const hay0 = (p: Product) => `${p.name} ${p.alias} ${p.spec} ${p.code} ${p.brand} ${Object.keys(p.variants?.stock ?? {}).map((k) => `${vn(p, k)} ${vparts(k).join(' ')} ${vSearch(p, k)} ${skuOf(p, k)} ${p.variants?.ov?.[k]?.spec ?? ''}`).join(' ')}`;
/* PERF-1: nhớ chuỗi tìm từng hàng theo phiên bản danh mục (20.000 mã × mỗi phím = dựng lại chuỗi có loại, thuộc tính, mã SP) */
const HC = new WeakMap<Product, [number, string]>();
const hay = (p: Product) => { if (MOCK) return hay0(p); /* bản giả sửa hàng tại chỗ, không qua sync */ const v = catVer(), c = HC.get(p); if (c && c[0] === v) return c[1]; const h = hay0(p); HC.set(p, [v, h]); return h; };
const hash = (t: string) => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 + t.charCodeAt(i)) | 0; return 'h' + (h >>> 0).toString(36); };
/* POS-2 C1: nhãn BH trên ô (BH của hàng, không có thì của nhóm): "BH 12 th" · "BH 2 năm" · "BH 7 ngày"; không BH = không nhãn */
export function bhTag(p: Product) {
  const w = warParse(effWar(p));
  if (w.k !== 'val') return null;
  const t = 'BH ' + (w.u === 'd' ? w.n + ' ngày' : w.n % 12 === 0 ? w.n / 12 + ' năm' : w.n + ' th'), n = effWn(p);
  return { t, title: 'Bảo hành ' + w.text + (n ? ': ' + n : '') };
}
/* Kích thước: hàng (hoặc một loại) khớp mọi mẫu kích thước gõ ("30x62", ">=30x<70"); chưa có kích thước thì khớp theo cụm chữ trong tên / thông số */
const szP = (p: Product, sz: ReturnType<typeof splitQ>['sz']) => (p.variants ? [null, ...Object.keys(p.variants.stock)] : [null]).some((k) => szHit(k ? szOf(p, k) : p.sz ?? null, sz, () => hay(p)));
const noSz = (p: Product) => !p.sz?.length && !Object.values(p.variants?.ov ?? {}).some((o) => o.sz?.length);
const GON_HIDE = '[[data-dens=gon]_&]:hidden', GON_SHOW = 'hidden [[data-dens=gon]_&]:grid'; /* POS-2 C1: cỡ Gọn gom ảnh / thương lượng vào ⋯ */
const OHF = 'max-sm:hidden [[data-dens=gon]_&]:hidden', OHS = 'hidden max-sm:inline [[data-dens=gon]_&]:inline'; /* OH-1: chữ đủ / rút gọn */
const isOut = (p: Product) => (p.svc ? false /* HH-5b dịch vụ không tồn */ : p.cb ? stockOf(p, null) <= 0 && (!p.cb.pack || canMake(p).n <= 0) /* HH-5a: bộ đóng sẵn hết mà ghép được vẫn bán */
  : p.variants ? !Object.values(p.variants.stock).some((s) => s > 0) : p.stock <= 0);

type Dens = 'gon' | 'vua' | 'rong';
const DENS = 'spos.grid.v1', TW: Record<Dens, number> = { gon: 172, vua: 210, rong: 256 };
/* HH-4 (DUYỆT WIREFRAME hh-124.html mục 3): Tên phụ · Ghi chú của khách đang chọn trên ô hàng — mặc định tắt, nhớ theo quầy (máy này) */
const SHW = 'spos.grid.shw.v1';
const shw: { al: boolean; nt: boolean } = (() => { try { return { al: false, nt: false, ...JSON.parse(localStorage.getItem(SHW) ?? '{}') }; } catch { return { al: false, nt: false }; } })();
const gridCls = 'grid gap-2 auto-rows-max content-start grid-cols-[repeat(auto-fill,minmax(var(--tw),1fr))] max-sm:grid-cols-2 max-sm:gap-1.5';

export function useCatalog() {
  const [q, setQ0] = useState('');
  const [tab, setTab] = useState(onSets().length ? 'all' : 'allhang');
  const [prevTab, setPrevTab] = useState(tab);
  const [catSel, setCatSel] = useState<Set<string>>(new Set());
  const [cartFirst, setCartFirst] = useState(false);
  const [hi, setHi] = useState(0); /* SCH-02: ô viền đậm trong kết quả tìm (Enter thêm ô này) */
  const [histSort, setHistSort] = useState<'recent' | 'most'>('recent');
  const [hAll, setHAll] = useState(false); /* KM-2: "Tìm trong tất cả hàng" khi đang ở tab Khách từng mua; xoá ô tìm thì về lọc trong tab */
  const setQ = (v: string) => { setQ0(v); setHi(0); if (!v.trim()) setHAll(false); };
  /* GRD-09: cỡ ô Gọn / Vừa / Rộng, nhớ theo quầy (máy này) */
  const [dens, setDens0] = useState<Dens>(() => { try { return (localStorage.getItem(DENS) as Dens) || 'vua'; } catch { return 'vua'; } });
  const setDens = (d: Dens) => { setDens0(d); try { localStorage.setItem(DENS, d); } catch { /* chế độ riêng tư */ } };
  const [, bump] = useState(0); /* ponytail: công tắc HH-4 để ở biến module, Tile đọc thẳng; đổi thì vẽ lại cả lưới */
  const setShw = (k: 'al' | 'nt', v: boolean) => { shw[k] = v; try { localStorage.setItem(SHW, JSON.stringify(shw)); } catch { /* chế độ riêng tư */ } bump((x) => x + 1); };
  /* PMM-04: Alt+H bật/tắt tab khách từng mua; tắt thì về tab đang xem trước đó */
  const toggleHist = (has: boolean) => { if (tab === 'hist') setTab(prevTab); else if (has) { setPrevTab(tab); setTab('hist'); setQ(''); } return tab !== 'hist' && has; };
  return { q, setQ, tab, prevTab, setTab, catSel, setCatSel, cartFirst, setCartFirst, hi, setHi, histSort, setHistSort, toggleHist, dens, setDens, hAll, setHAll, setShw };
}
type Catalog = ReturnType<typeof useCatalog>;
export type Undo = { bill: number; pid: string; vid: string | null; unit: string; qty: number; t: string };

export const ProductPanel = forwardRef<HTMLInputElement, {
  cat: Catalog; onTap: (p: Product, unit?: string) => void; onMulti: (pid: string, q?: string, pre?: number) => void; onCut: (pid: string, key?: number) => void; onNego: (p: Product, unit?: string) => void;
  onAmt: (pid: string, el: Element) => void;
  onInfo: (pid: string) => void;
  onAk: (pid: string) => void; /* HH-7 hàng đi kèm */
  onNew: (name?: string) => void;
  onAdhoc: (name?: string) => void; /* LT-1C3 Công ngoài danh mục */
  onQuick: (p: Product, qty: number, unit: string, code: string) => boolean; undo: Undo | null; onUndo: () => void; onHist: (x: Hist, qty?: number) => void; onSup: (focus: number) => void;
  onPrl: () => void; onTpl: () => void; onPin: (pid: string) => void; onLine: (pid: string) => void;
}>(
  function ProductPanel({ cat, onTap, onMulti, onCut, onNego, onAmt, onInfo, onAk, onNew, onAdhoc, onQuick, undo, onUndo, onHist, onSup, onPrl, onTpl, onPin, onLine }, searchRef) {
    const pos = usePos();
    /* U5 + H4: chuột phải / chạm giữ ô hàng = menu nhỏ (thông tin · thương lượng · ghim · bớt 1) */
    const [menu, setMenu] = useState<{ p: Product; x: number; y: number } | null>(null);
    const [catsOpen, setCatsOpen] = useState(false);
    const [catQ, setCatQ] = useState(''); /* < 1024px: nhóm hàng mở dạng lớp phủ */
    const big = useRef(''); /* SL ≥ 1.000: Enter lần hai mới thêm */
    const { q, catSel, cartFirst } = cat;
    const qq = qtyQ(q), qs = (qq ? qq.q : q).trim();
    /* PERF-1: lưới kết quả theo chữ gõ "hoãn" (ô gõ hiện chữ ngay, lưới theo sau khi máy rảnh; 20.000 mã). Enter / quét mã luôn theo chữ mới nhất (onEnter) */
    const dq = useDeferredValue(q), dqq = qtyQ(dq), ds = (dqq ? dqq.q : dq).trim();
    const hist = histOf(pos.bill, cat.histSort);
    const tab = cat.tab === 'hist' && !hist.length ? cat.prevTab : cat.tab; /* đổi sang khách không có lịch sử: về tab trước */
    const histOn = tab === 'hist' && hist.length > 0 && !q.trim();
    /* KM-2 (DUYỆT WIREFRAME Khách từng mua): ở tab Khách từng mua gõ tìm = lọc trong hàng khách từng mua; không khớp thì tìm tất cả hàng + báo "Khách chưa mua" */
    const hq = tab === 'hist' && hist.length > 0 && !!qs && !cat.hAll;
    const hHits = hq ? hist.filter((x) => { const p = byId(x.pid); return match(qs, `${hay(p)} ${x.vid ? vn(p, x.vid) : ''} ${x.unit}`); }) : [];
    const hMiss = hq && !hHits.length, hSel = Math.min(cat.hi, hHits.length - 1);
    /* KM-3: lần mua gần nhất của khách đang chọn theo hàng → nhãn "Đã mua · dd/mm" trên ô thường */
    const lastBuy = new Map<string, string>(); for (const x of cat.histSort === 'recent' ? hist : histOf(pos.bill)) if (!lastBuy.has(x.pid)) lastBuy.set(x.pid, x.last.d);

    const sets = onSets();
    const listOf = (qs: string, qq: ReturnType<typeof qtyQ>) => {
      let l = products.filter((p) => posOk(p) && !p.svc); /* DV-12C3: công không lẫn trong lưới hàng (hộp Thêm công · F10) */
      if (qs) {
        const { sz, text } = splitQ(qs);
        if (sz.length) return byRank(text, l.filter((p) => (!text || match(text, hay(p))) && szP(p, sz)), (p) => p.name, hay); /* Kích thước: chữ + mẫu số */
        const m = l.filter((p) => match(qs, hay(p)) || codeHit(p, qs, hay(p))), bp = [...new Set(bandHits(qs, l).map((x) => x.p))].filter((p) => !m.includes(p)); /* Đ3-2: gõ mã dải (b52) → hiện hàng có loại đó */
        return byRank(qs, [...m, ...bp], (p) => p.name, hay);
      }
      if (qq) return [];
      if (sets.length && tab !== 'allhang' && tab !== 'hist') {
        const want = pinPids(tab === 'all' ? sets.flatMap((s) => s.items) : sets.find((s) => s.id === tab)?.items ?? []);
        l = want.map((id) => l.find((p) => p.id === id)).filter((p): p is Product => !!p);
      }
      if (catSel.size) l = l.filter((p) => catSel.has(p.cat));
      return l;
    };
    const list = useMemo(() => listOf(ds, dqq), [dq, tab, catSel]); // eslint-disable-line react-hooks/exhaustive-deps

    const szq = splitQ(ds), szNames = (list[0] && khuonOf(list[0].cat).k?.k) || [];
    const szNo = szq.sz.length ? products.filter((p) => posOk(p) && noSz(p) && (!szq.text || match(szq.text, hay(p)))).length : 0;
    const inCart = [...new Set(pos.bill.lines.map((l) => l.pid))];
    const shown = cartFirst && inCart.length
      ? [...inCart.map((id) => products.find((p) => p.id === id)!), ...list.filter((p) => !inCart.includes(p.id))]
      : list;
    /* Lát P · P-5 / B2: gõ khớp đúng giá trị loại → sau ô hàng cha có ô từng loại (tối đa 12 + "+n loại"); ↑↓ / Enter đi qua cả ô hàng con */
    const kids = (p: Product) => (ds ? kidHits(p, ds) : null);
    const nav = ds ? shown.flatMap((p) => { const x = kids(p); return [{ p, k: '' }, ...(x ? x.ks.slice(0, 12).map((k) => ({ p, k })) : [])]; }) : [];
    const curD = nav.length ? nav[Math.min(cat.hi, nav.length - 1)] : null, cur = curD, hiP = cur && !cur.k ? cur.p : null;
    /* PERF-1: chỉ vẽ ~120 ô đầu, cuộn / ↓ tới đâu vẽ thêm tới đó */
    const grow = useGrow(shown.length, `${ds}|${tab}|${[...catSel].join(',')}|${cartFirst}`, cur ? shown.indexOf(cur.p) : -1);

    const toggleCat = (c: Category) => {
      const next = new Set(catSel), on = !catSel.has(c.id);
      ids(c).forEach((k) => (on ? next.add(k) : next.delete(k)));
      cat.setCatSel(next);
    };

    /* SCH-02 / KBD-05: Enter thêm ô viền đậm (mã vạch / mã SP gõ đúng thì ưu tiên), kèm số lượng nếu gõ "SL*" */
    const onEnter = () => {
      /* H8: quét mã nào cũng ra đúng hàng · loại · đơn vị (mã thùng → 1 thùng); H7: gõ Mã số (HH00001 / HH00001-01) */
      /* PERF-1: lưới còn theo chữ cũ (gõ nhanh / máy quét) → lấy ô đầu theo chữ mới nhất */
      const cur = ds === qs ? curD : (() => { const l = listOf(qs, qq), sh = cartFirst && inCart.length ? [...inCart.map((id) => products.find((p) => p.id === id)!), ...l.filter((p) => !inCart.includes(p.id))] : l, p0 = sh[0];
        return p0 && qs ? { p: p0, k: '' } : null; })(); /* ô đầu của lưới luôn là ô hàng cha */
      const up = qs.toUpperCase(), live = products.filter(posOk);
      const byNo = (x: Product) => (x.no === up ? [{ p: x, k: null as string | null, u: '' }] : Object.keys(x.variants?.stock ?? {}).filter((k) => noOf(x, k) === up).map((k) => ({ p: x, k: k as string | null, u: '' })));
      const fb = findBar(live, qs) ?? (up ? live.flatMap(byNo)[0] : undefined);
      const bc = fb?.p ?? live.find((x) => x.code === up || up.startsWith(x.code + '-'));
      const qty = qq ? qq.qty : 1;
      if (fb?.k) { if (kidAdd(fb.p, fb.k, fb.u)) { cat.setQ(''); big.current = ''; } return; }
      if (!bc && cur?.k) { if (kidAdd(cur.p, cur.k)) { cat.setQ(''); big.current = ''; } return; }
      /* Đ3-2 bán theo dải: "b52", "2*b52", "rang b52", "52b" → vào giỏ luôn; trùng / hết hàng → hộp chọn nhanh */
      const bh = bc ? [] : bandHits(qs, live);
      if (bh.length) { cat.setQ(''); big.current = ''; if (bh.length === 1 && !bh[0].pre && (bh[0].p.variants!.stock[bh[0].k] ?? 0) > 0) bandAdd(bh[0], qty); else setBand({ hits: bh, qty }); return; }
      const p = bc ?? cur?.p;
      if (!p || !(qty > 0)) return;
      if (qty >= 1000 && big.current !== q) { big.current = q; pos.toast(`SL ${fmt(qty)} lớn bất thường: bấm Enter lần nữa để thêm`); return; }
      if (onQuick(p, qty, qq?.unit || (fb?.u && fb.u !== p.saleUnit ? fb.u : ''), qs)) { cat.setQ(''); big.current = ''; }
    };
    const [band, setBand] = useState<{ hits: Hit[]; qty: number } | null>(null);
    const bandAdd = (h: Hit, qty: number) => { setBand(null); pos.addLine(h.p.id, h.k, suOf(h.p, h.k), qty); pos.toast(`Đã thêm ${String(qty).replace('.', ',')} ${suOf(h.p, h.k)} ${h.p.name} ${vn(h.p, h.k)}`); };
    const kidAdd = (p: Product, k: string, u0 = '') => {
      const qty = qq ? qq.qty : 1, ok = (p.variants!.stock[k] ?? 0) > 0 || settings.allowNegative, u = u0 && unitsOf(p, k).some((x) => x.n === u0) ? u0 : suOf(p, k);
      if (!ok) { pos.toast(`${p.name} ${vn(p, k)}: hết hàng (không bán âm)`); return false; }
      pos.addLine(p.id, k, u, qty); pos.toast(`Đã thêm ${String(qty).replace('.', ',')} ${u} ${p.name} ${vn(p, k)}`); return true;
    };
    const move = (d: number) => {
      cat.setHi((Math.min(cat.hi, nav.length - 1) + d + nav.length) % nav.length);
      requestAnimationFrame(() => document.querySelector('[data-hl]')?.scrollIntoView({ block: 'nearest' }));
    };

    const shownCats = filterTree(cats, catQ);
    const renderCat = (c: Category, d: number): React.ReactNode => {
      const Icon = CAT_ICON[c.id] ?? Package;
      return (
        <div key={c.id}>
          <CatItem depth={d} on={catSel.has(c.id)} onClick={() => toggleCat(c)}>{d === 0 && <Icon className="size-[15px] flex-none" strokeWidth={1.75} />}{c.name}</CatItem>
          {c.children?.map((s) => renderCat(s, d + 1))}
        </div>
      );
    };

    const catTree = (
      <aside aria-label="Nhóm hàng" className="overflow-auto p-2 border-r border-line bg-surface">
        <div className="flex items-center gap-1 h-7 px-1 mb-1 text-[11.5px] text-muted font-semibold">
          <span className="flex-1">Nhóm hàng</span>
          {catSel.size > 0 && <button className="btn ghost sm !h-6" onClick={() => cat.setCatSel(new Set())}>Bỏ chọn ({catSel.size})</button>}
          <button className="btn ghost ib sm !h-6 lg:hidden" onClick={() => setCatsOpen(false)} aria-label="Đóng nhóm hàng"><X /></button>
        </div>
        <input className="fld !h-7 mb-1.5 touch-in" placeholder="Tìm nhóm…" title="Không dấu, đảo từ vẫn tìm được" aria-label="Tìm nhóm hàng" value={catQ}
          onChange={(e) => setCatQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && catQ) { e.stopPropagation(); setCatQ(''); }
            if (e.key === 'Enter') { const hit = flat(shownCats).find((c) => match(catQ, c.name)); if (hit) toggleCat(hit); }
          }} />
        {shownCats.map((c) => renderCat(c, 0))}
        {!shownCats.length && <div className="px-2 py-3 text-muted text-[12px]">Không có nhóm khớp "{catQ}"</div>}
      </aside>
    );
    const tabs = [...(sets.length ? [['all', 'Tất cả ghim'], ...sets.map((s) => [s.id, s.name]), ['allhang', 'Tất cả hàng']] : []), ...(hist.length ? [['hist', `Khách từng mua (${hist.length})`]] : [])];
    const sq = qq && String(qq.qty).replace('.', ',') + (qq.unit ? ' ' + qq.unit : '');

    return (
      <section className="flex flex-col min-w-0 min-h-0 lg:border-r border-line">
        <div className="flex gap-2 px-2.5 py-2">
          <label className="flex-1 min-w-0 flex items-center gap-2 h-9 touch-44 px-3 border border-line rounded-lg bg-surface focus-within:outline-3 focus-within:outline-[var(--focus)] focus-within:outline-offset-1">
            <Search className="size-[15px] text-muted flex-none" strokeWidth={1.75} />
            <input ref={searchRef} id="q" value={q} onChange={(e) => cat.setQ(e.target.value)} autoComplete="off"
              onKeyDown={(e) => {
                if (hHits.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || (e.key === 'Enter' && !e.ctrlKey))) { /* KM-2: ↑↓ chọn ô, Enter thêm đúng loại + đơn vị lần trước ("3*keo" = SL 3) */
                  e.preventDefault();
                  if (e.key === 'Enter') { onHist(hHits[hSel], qq?.qty ?? 1); cat.setQ(''); } else cat.setHi((hSel + (e.key === 'ArrowDown' ? 1 : hHits.length - 1)) % hHits.length);
                  return;
                }
                if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && qs && nav.length) { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); }
                if (e.key === 'Enter' && e.shiftKey && cur && mates(cur.p).length > 1) { e.preventDefault(); onLine(cur.p.id); return; } /* Lát P2: thẳng Cả dòng hàng */
                if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); onEnter(); }
                if (e.key === 'Escape' && q) { e.stopPropagation(); cat.setQ(''); }
              }}
              placeholder="Quét mã / gõ tên, mã SP · 5*keo = thêm SL 5" aria-label="Tìm hàng"
              className="flex-1 min-w-0 border-0 outline-0 bg-transparent text-[13px] touch-in" />
            {q && <button className="btn ghost ib sm !h-6 !w-6" onClick={() => cat.setQ('')} aria-label="Xoá tìm kiếm"><X /></button>}
            <kbd className="hidden lg:inline text-[10px] text-muted border border-line rounded px-1">F2</kbd>
          </label>
          {/* P1: Bảng giá + Giỏ mẫu cạnh ô tìm · P4: So sánh dùng biểu tượng cột (⚖ chỉ còn là Thương lượng) */}
          <button className="btn add !h-9" onClick={() => onNew()} title="Thêm hàng mới"><Plus /><span className="hidden md:inline">Hàng mới</span></button>
          <button className="btn !h-9" id="p-adhoc" onClick={() => onAdhoc()} title="Thêm công (F10): công định giá sẵn / gõ giá / ngoài danh mục, người làm, thời gian" aria-label="Thêm công"><Wrench /><span className="hidden xl:inline">Thêm công · F10</span></button>
          <button className="btn !h-9" data-k="b" onClick={onPrl} title="Bảng giá theo dòng hàng, so các hãng (Alt+B)" aria-label="Bảng giá"><Table2 /><span className="hidden md:inline">Bảng giá</span></button>
          <button className="btn !h-9" data-k="k" onClick={onTpl} title="Giỏ mẫu: bộ hàng khách hay mua, tạm tính theo giá hiện tại (Alt+K)" aria-label="Giỏ mẫu"><ShoppingBasket /><span className="hidden md:inline">Giỏ mẫu</span></button>
          <button className="btn !h-9 max-sm:hidden" onClick={() => pos.toast('So sánh hàng: làm ở vòng sau')} title="So sánh tối đa 4 hàng" aria-label="So sánh"><Columns3 /><span className="hidden xl:inline">So sánh</span></button>
        </div>

        <div className="flex items-center gap-1 px-2.5 border-b border-line overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Bộ ghim">
          <button className="btn ghost sm lg:hidden flex-none" onClick={() => setCatsOpen(true)}><ListFilter />Nhóm{catSel.size ? ` (${catSel.size})` : ''}</button>
          {tabs.map(([id, name]) => (
            <button key={id} role="tab" aria-selected={tab === id} data-k={id === 'hist' ? 'h' : undefined} data-hard={id === 'hist' || undefined} title={id === 'hist' ? 'Hàng khách này từng mua · Alt+H bật/tắt' : undefined}
              onClick={() => { if (id === 'hist') cat.toggleHist(true); else cat.setTab(id); cat.setQ(''); }}
              className={`inline-flex items-center gap-1 h-8 touch-44 px-3 border-b-2 text-[12.5px] whitespace-nowrap cursor-pointer ${tab === id && !q ? 'border-primary text-fg font-semibold' : 'border-transparent text-muted font-medium hover:text-fg'}`}>
              {id === 'hist' && <History className="size-3.5" />}{name}</button>
          ))}
          {/* H4: tạo bộ ghim mới ngay trên POS (Chủ / Người nhà; lưu máy chủ cùng cấu hình bộ ghim) */}
          {pos.canCost && <button className="btn ghost ib sm flex-none" data-testid="pin-add" aria-label="Tạo bộ ghim mới" title="Tạo bộ ghim mới · ghim hàng: chuột phải / chạm giữ ô hàng"
            onClick={() => { const n = prompt('Tên bộ ghim mới (VD: Tết, Mùa khô):')?.trim(); if (!n) return; const id = 's' + Date.now(); pinned.push({ id, name: n, enabled: true, items: [], from: '', to: '', lunar: false }); cat.setTab(id); pos.toast(`Đã tạo bộ ghim "${n}" · chuột phải / chạm giữ ô hàng → Ghim`); }}><Plus /></button>}
          <span className="flex-1" />
          {/* P2: công tắc hiển thị gộp vào "Hiển thị ▾" */}
          <div className="flex-none sticky right-0 z-20 bg-surface">
            <Drop right testid="dsp" title="Cỡ ô · hàng trong giỏ lên đầu · vốn chữ / số" label={<><SlidersHorizontal /><span className="max-sm:hidden">Hiển thị</span></>}>
              <span className="px-2.5 pt-1 text-[11.5px] text-muted">Cỡ ô hàng (nhớ theo quầy)</span>
              <span className="flex gap-1 px-2 py-1" role="radiogroup" aria-label="Cỡ ô hàng" data-testid="dens">
                {([['gon', 'Gọn'], ['vua', 'Vừa'], ['rong', 'Rộng']] as const).map(([k, n]) => (
                  <button key={k} role="radio" aria-checked={cat.dens === k} className={`btn sm flex-1 ${cat.dens === k ? 'pri' : ''}`} onClick={() => cat.setDens(k)}>{n}</button>))}
              </span>
              <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={cartFirst} onChange={() => cat.setCartFirst(!cartFirst)} data-testid="dsp-cf" />Hàng trong giỏ lên đầu lưới</label>
              <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={shw.al} onChange={() => cat.setShw('al', !shw.al)} data-testid="dsp-al" />Tên phụ trên ô hàng</label>
              <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={shw.nt} onChange={() => cat.setShw('nt', !shw.nt)} data-testid="dsp-nt" />Ghi chú của khách đang chọn trên ô hàng</label>
              {pos.canCost && <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={pos.ccNum} onChange={pos.toggleCC} data-testid="dsp-cc" />Vốn hiện dạng số <kbd className="ml-auto num text-[10.5px] text-muted border border-line rounded px-1">Alt+V</kbd></label>}
            </Drop>
          </div>
        </div>

        <div className="relative flex-1 min-h-0 grid lg:grid-cols-[176px_minmax(0,1fr)]">
          <div className="hidden lg:contents">{catTree}</div>
          {catsOpen && <div className="lg:hidden absolute inset-y-0 left-0 z-10 w-[240px] max-w-[80%] flex shadow-[var(--sh-lg)] [&>aside]:flex-1">{catTree}</div>}

          <div className="overflow-auto p-2.5">
            {(q || undo || histOn) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted mb-2" data-testid="crumbs">
                {histOn ? <span>{hist.length} hàng {pos.bill.cust.name} từng mua · chạm để thêm đúng loại + đơn vị lần trước</span>
                  : hHits.length ? <span data-testid="h-find">Tìm "{qs}" trong {hist.length} hàng {pos.bill.cust.name} từng mua: <b className="text-fg">{hHits.length} kết quả</b> · <b className="text-fg">Enter thêm ô viền đậm</b>, ↑↓ chọn ô khác
                    <button className="btn sm ml-1.5" id="b-hall" onClick={() => cat.setHAll(true)}>Tìm trong tất cả hàng</button></span>
                  : qq && !qs ? <span><b className="text-fg">SL {sq}</b>: gõ tên / mã hoặc quét mã vạch rồi Enter</span>
                  : q ? <span>{hMiss && <><b className="text-fg" data-testid="h-miss">Khách chưa mua "{qs}"</b>, kết quả từ tất cả hàng · </>}{qq && <b className="text-fg">SL {sq} · </b>}{szq.sz.length > 0 && <b className="text-fg" data-testid="sz-hint">Kích thước: {szq.sz.map((x) => qTxt(x.q, szNames)).join(' · ')} · </b>}Tìm "{qs}": {shown.length} kết quả{szNo > 0 && <span data-testid="sz-no"> · {szNo} hàng cùng tìm chưa có kích thước</span>}
                    {qs && shown.length > 0 && <button className="btn sm ml-1.5 !h-auto min-h-7 whitespace-normal text-left" id="p-ask2" data-k="c" title="Khách hỏi món chưa có trong kết quả (Alt+C)"
                      onClick={() => openAsk({ kind: 't', name: qs })}>Không có món khách cần? Ghi khách hỏi «{qs}» · Alt+C</button>}{shown.length > 0 && <> · <b className="text-fg">Enter thêm ô viền đậm</b>, ↑↓ chọn ô khác</>}</span> : null}
                {undo && <button className="btn sm" title="Ctrl+Z" onClick={onUndo} data-testid="undo"><Undo2 />Hoàn tác: {undo.t}</button>}
                {(histOn || hHits.length > 0) && <>
                  <button className="btn sm" id="b-hsup" title="Bảng Hỗ trợ giá, chế độ hàng khách từng mua" onClick={() => onSup(0)}><BadgeDollarSign />Hỗ trợ giá · Alt+S</button>
                  <span className="inline-flex" role="radiogroup" aria-label="Sắp xếp">{([['recent', 'Gần nhất'], ['most', 'Mua nhiều nhất']] as const).map(([k, n]) => (
                    <button key={k} role="radio" aria-checked={cat.histSort === k} className={`btn sm ${cat.histSort === k ? 'pri' : ''}`} onClick={() => cat.setHistSort(k)}>{n}</button>))}</span>
                </>}
              </div>
            )}
            {histOn || hHits.length ? (
              <div className={gridCls} data-dens={cat.dens} data-testid="hgrid" style={{ '--tw': TW[cat.dens] + 'px' } as React.CSSProperties}>
                {(histOn ? hist : hHits).map((x, i) => <HistTile key={x.k} x={x} hl={!histOn && i === hSel} onAdd={() => { onHist(x); if (!histOn) cat.setQ(''); }} />)}
              </div>
            ) : qq && !qs ? null : !shown.length ? (
              <div className="text-center text-muted py-10">
                <b className="text-fg [overflow-wrap:anywhere]">Không tìm thấy "{qs}"</b>
                <div className="flex gap-2 justify-center flex-wrap mt-3">
                  <button className="btn max-w-full !whitespace-normal !h-auto min-h-9 [overflow-wrap:anywhere]" id="p-ask" data-k="c" onClick={() => openAsk({ kind: 't', name: (qtyQ(cat.q) ?? { q: cat.q }).q.trim() })}>Ghi khách hỏi «{qs}» · Alt+C</button>
                  <button className="btn pri" onClick={() => onNew((qtyQ(cat.q) ?? { q: cat.q }).q.trim())}><Plus />Tạo hàng mới</button>
                  <button className="btn max-w-full !whitespace-normal !h-auto min-h-9 [overflow-wrap:anywhere]" id="p-adhoc2" onClick={() => onAdhoc((qtyQ(cat.q) ?? { q: cat.q }).q.trim())}><Wrench />Thêm công «{qs}» · F10</button>
                  <button className="btn ghost" onClick={() => cat.setQ('')}>Xoá tìm kiếm</button>
                </div>
              </div>
            ) : (
              <div className={gridCls} data-testid="grid" data-dens={cat.dens} style={{ '--tw': TW[cat.dens] + 'px' } as React.CSSProperties}>
                {shown.slice(0, grow.n).map((p) => { const x = kids(p);
                  return <Fragment key={p.id}><Tile p={p} hl={p === hiP} bought={lastBuy.get(p.id)} cq={(qtyQ(cat.q)?.q ?? cat.q).trim()} onTap={onTap} onMulti={onMulti} onCut={onCut} onNego={onNego} onAmt={onAmt} onInfo={onInfo} onAk={onAk} onLine={onLine} onMenu={(x, y) => setMenu({ p, x, y })} />
                    {x && x.ks.slice(0, 12).map((k) => <KidTile key={k} p={p} k={k} hl={cur?.p === p && cur.k === k} onAdd={() => kidAdd(p, k)} />)}
                    {x && x.ks.length > 12 && <button className="rounded-lg border border-dashed border-line p-2 text-[12px] cursor-pointer hover:border-muted" data-testid="kid-more" onClick={() => onMulti(p.id, x.q, qq?.qty)}>
                      <b>+{x.ks.length - 12} loại</b><span className="block text-muted text-[11px]">mở hộp chọn loại đã lọc "{x.q}"</span></button>}</Fragment>; })}
                {grow.more && <button ref={grow.ref} className="btn ghost col-span-full" data-testid="grow-more" onClick={grow.add}>Xem thêm · còn {grow.left} hàng</button>}
              </div>
            )}
          </div>
        </div>
        {band && <BandModal {...band} g={groupOf(pos.bill)} onPick={(h) => bandAdd(h, band.qty)} onClose={() => setBand(null)} />}
        {menu && <TileMenu {...menu} onClose={() => setMenu(null)} acts={[
          [Info, 'Thông tin · ảnh', () => onInfo(menu.p.id), 'Alt+I'], [Scale, 'Thương lượng giá', () => onNego(menu.p)],
          ...(pos.canCost ? [[Pin, 'Ghim vào bộ ghim…', () => onPin(menu.p.id)] as Act] : []),
          ...(pos.bill.lines.some((l) => l.pid === menu.p.id) ? [[Minus, `Bớt 1 trong giỏ${menu.p.variants || menu.p.units.length > 1 ? ' (mở chọn loại)' : ''}`, () => (menu.p.variants || menu.p.units.length > 1 ? onMulti(menu.p.id) : pos.tileDec(menu.p.id))] as Act] : []),
        ]} />}
      </section>
    );
  },
);

/* H7 / H8: gõ / quét đủ mã vạch hoặc Mã số của một loại → đúng loại đó */
const exK = (p: Product, qs: string) => (p.variants ? Object.keys(p.variants.stock).filter((k) => noOf(p, k) === qs.toUpperCase() || barsOf(p, k).some((b) => b.c === qs)) : []);
/* Lát P · P-5: từ gõ trùng đúng giá trị thuộc tính của một loại (4 ≠ 14) → các loại khớp mọi từ đó; không có từ nào là giá trị loại → null (chỉ hàng cha) */
function kidHits(p: Product, qs: string) {
  if (!p.variants) return null;
  { const { sz } = splitQ(qs); /* Kích thước: ô từng loại có kích thước riêng khớp (cả hàng cùng một kích thước thì không tách) */
    if (sz.length) { const all = natural(Object.keys(p.variants.stock)), ks = all.filter((k) => { const v = szOf(p, k), vs = v?.length ? [v] : szIn(vn(p, k)); return sz.every((s) => vs.some((x) => szOk(x, s.q))); }); /* TK-1: loại chưa khai → cụm kích thước trong tên loại */ return ks.length && ks.length < all.length ? { ks, q: '' } : null; } }
  { const bh = bandHits(qs, [p]); if (bh.length) return { ks: bh.map((x) => x.k), q: '' }; }
  { const ex = natural(exK(p, qs)); if (ex.length) return { ks: ex, q: qs }; }
  const ks = natural(Object.keys(p.variants.stock)), toks = specToks(qs);
  /* O-1: từ số chưa khớp đúng loại nào thì khớp đầu số ("b 5" → B50…B59) */
  const vt = toks.filter((t) => ks.some((k) => specHit(p, k, t)) || ks.some((k) => specPre(p, k, t)));
  if (!vt.length) return null;
  const hit = preFilter(ks, vt, (k, t) => specHit(p, k, t), (k, t) => specPre(p, k, t)).list;
  return hit.length ? { ks: hit, q: vt.join(' ') } : null;
}
/* Kích thước trên ô (không in): khung gạch, kèm đơn vị của khuôn nhóm */
export function SzTag({ p, v }: { p: Product; v: number[] }) {
  const u = khuonOf(p.cat).k?.u;
  return <span data-sz className="inline-block mt-0.5 px-1 rounded border border-dashed border-muted text-[11px] num text-fg/80 leading-[16px]" title="Kích thước (không in)">{fmtSz(v)}{u ? ' ' + u : ''}</span>;
}
/* ô hàng con: nhãn tên loại, giá theo nhóm, tồn; bấm = vào giỏ luôn; giữ F3 có vốn / lãi của đúng loại (B1) */
function KidTile({ p, k, hl, onAdd }: { p: Product; k: string; hl: boolean; onAdd: () => void }) {
  const pos = usePos(), g = groupOf(pos.bill), s = p.variants!.stock[k], ok = s > 0 || settings.allowNegative, u = suOf(p, k);
  const sell = calc({ pid: p.id, vid: k, unit: u, qty: 1, override: null }, g).unitPrice, inb = pos.bill.lines.some((l) => l.pid === p.id && l.vid === k);
  const c = costOf(p, k) * (unitOf(p, u, k).f || 1), prof = sell - c;
  return <div role="button" tabIndex={0} data-testid="kid" data-pid={p.id} data-vid={k} data-hl={hl || undefined} title={`Bấm: thêm thẳng vào giỏ ${p.name} ${vn(p, k)}`}
    onClick={onAdd} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onAdd(); }}
    className={`rounded-lg border border-dashed p-2 cursor-pointer bg-surface-2 hover:border-muted ${inb ? 'border-primary border-solid' : 'border-line'} ${hl ? 'ring-[3px] ring-primary' : ''} ${ok ? '' : 'opacity-60'}`}>
    <span className="tag solid max-w-full truncate">{vn(p, k)}{alTxt(p, k) && <span className="font-normal" data-testid="al"> ({alTxt(p, k)})</span>}</span>{szOf(p, k) && <SzTag p={p} v={szOf(p, k)!} />}
    <div className="text-[11.5px] leading-tight mt-1 line-clamp-2">{p.name}</div>
    <b className="num text-[13px] block">{fmt(sell)}đ / {u}</b>
    <div className="text-[11px] text-muted">{s <= 0 ? (ok ? 'tồn 0 · bán âm' : <b>hết hàng</b>) : 'tồn ' + s}{inb ? ' · trong giỏ' : ''}</div>
    {pos.costOn && <div className="costbox num mt-1" data-testid="kid-cost">Vốn <b>{pos.costTxt(p, k)}</b>{pos.canCost && <> · Lãi <b className={prof < 0 ? 'text-danger' : ''}>{prof >= 0 ? '+' : ''}{cf(prof)} ({sell ? Math.round((prof * 100) / sell) : 0}%)</b><br />Nhập <b>{cf(lastOf(p, k))}</b> · NCC <b>{cf(quoteOf(p, k))}</b></>}</div>}
  </div>;
}

type Act = [typeof Info, string, () => void, string?];
/* menu nhỏ cạnh con trỏ / ngón tay; Esc / bấm ngoài đóng; ↑↓ giữa các mục */
function TileMenu({ p, x, y, acts, onClose }: { p: Product; x: number; y: number; acts: Act[]; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current!, r = el.getBoundingClientRect();
    el.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 4)) + 'px'; el.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 4)) + 'px';
    const back = document.activeElement as HTMLElement | null; /* POS-2: Esc đóng menu → con trỏ về chỗ cũ (ô / nút ⋯) */
    el.querySelector<HTMLElement>('button')?.focus();
    const out = (e: Event) => { if (!el.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onClose(); back?.closest<HTMLElement>('[data-pid]')?.focus(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const b = [...el.querySelectorAll<HTMLElement>('button')], i = b.indexOf(document.activeElement as HTMLElement); b[(i + (e.key === 'ArrowDown' ? 1 : b.length - 1)) % b.length]?.focus(); }
    };
    document.addEventListener('mousedown', out); document.addEventListener('touchstart', out); document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('touchstart', out); document.removeEventListener('keydown', key, true); };
  }, []);
  return (
    <div ref={box} role="menu" aria-label={'Thao tác ' + p.name} data-testid="tmenu" className="fixed z-50 w-60 p-1 flex flex-col bg-surface border border-line rounded-lg shadow-[var(--sh-lg)] text-[13px]" style={{ left: x, top: y }}>
      <b className="px-2.5 py-1 text-[12px] truncate">{p.name}</b>
      {acts.map(([I, t, f, k]) => (
        <button key={t} role="menuitem" onClick={() => { onClose(); f(); }} className="flex items-center gap-2 min-h-10 px-2.5 rounded-md text-left cursor-pointer hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none">
          <I className="size-4 flex-none" />{t}{k && <kbd className="ml-auto num text-[10.5px] text-muted border border-line rounded px-1">{k}</kbd>}</button>
      ))}
    </div>
  );
}

/* PMM-04: ô hàng khách từng mua: lần cuối (SL × giá · ngày), giá nay · KM-1: không nút ₫ riêng (một nút "Hỗ trợ giá · Alt+S" đầu tab) */
function HistTile({ x, hl, onAdd }: { x: Hist; hl: boolean; onAdd: () => void }) {
  const pos = usePos(), b = pos.bill, p = byId(x.pid), now = calc({ pid: x.pid, vid: x.vid, unit: x.unit, qty: 1, override: null }, groupOf(b)).unitPrice;
  const inb = b.lines.some((l) => l.pid === x.pid && l.vid === x.vid && l.unit === x.unit);
  return (
    <div role="button" tabIndex={0} aria-label={fullName(x)} data-hist={x.k} data-hl={hl || undefined} onClick={onAdd} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onAdd(); }}
      className={`relative content-start rounded-lg bg-surface shadow-[var(--sh)] cursor-pointer transition-colors ${inb ? 'border-2 border-primary p-[7px]' : 'border border-line p-2 hover:border-muted'} ${hl ? 'ring-[3px] ring-primary ring-offset-2 ring-offset-bg' : ''}`}>
      <div className="min-w-0">
        <div className="font-semibold text-[12.5px] leading-tight">{fullName(x)}</div>
        <div className="text-[11px] text-muted truncate"><span className="num font-semibold text-fg/80">{skuOf(p, x.vid)}</span> · {x.unit}</div>
        <div className="text-[11px] text-muted num">Lần cuối <b className="text-fg">{x.last.q} {x.unit} × {fmt(x.last.p)}</b> · {x.last.d}{x.n > 1 ? ` · ${x.n} lần` : ''}</div>
        <div className="num text-[12.5px] font-semibold">Giá nay {fmt(now)}đ{now !== x.last.p && <span className="text-[11px] text-muted font-normal"> ({now > x.last.p ? '+' : ''}{fmt(now - x.last.p)})</span>}</div>
      </div>
    </div>
  );
}

function CatItem({ on, depth, onClick, children }: { on: boolean; depth: number; onClick: () => void; children: React.ReactNode }) {
  return (
    <button aria-pressed={on} onClick={onClick} style={{ paddingLeft: 8 + depth * 20 }}
      className={`flex w-full items-center gap-2 h-[30px] touch-44 px-2 rounded-md text-[12.5px] text-left cursor-pointer ${on ? 'bg-primary/12 text-fg font-semibold' : 'text-muted hover:bg-surface-2 hover:text-fg'}`}>
      {children}
    </button>
  );
}

/* HH-3: ô / dòng tìm thấy nhờ mã vạch / Mã số → ghi mã, phần khớp tô đậm (để biết vì sao ra món này) */
export function CodeShow({ p, q, text }: { p: Product; q: string; text: string }) {
  const m = q ? codeShow(p, q, text) : null;
  return m && <div className="text-[11px] text-muted num [overflow-wrap:anywhere]" data-testid="bc-hit">{m.lb} {m.a}<b className="text-fg underline">{m.b}</b>{m.c}</div>;
}
function Tile({ p, hl, bought, cq = '', onTap, onMulti, onCut, onNego, onAmt, onInfo, onAk, onLine, onMenu }: { p: Product; hl: boolean; bought?: string; cq?: string; onLine: (pid: string) => void; onAk: (pid: string) => void; onTap: (p: Product, unit?: string) => void; onMulti: (pid: string) => void; onCut: (pid: string, key?: number) => void; onNego: (p: Product, unit?: string) => void; onAmt: (pid: string, el: Element) => void; onInfo: (pid: string) => void; onMenu: (x: number, y: number) => void }) {
  const pos = usePos();
  const g = groupOf(pos.bill);
  const cn = shw.nt ? [...pos.bill.cust.notes, ...(pos.bill.buyer?.notes ?? [])].find((n) => n.pid === p.id) : undefined;
  const multiUnit = !p.variants && p.units.length > 1;
  const [unit, setUnit] = useState(p.saleUnit);
  const timer = useRef<number>(0);
  const longPressed = useRef(false);
  const hide = hl ? '' : 'invisible group-hover:visible group-focus-within:visible pointer-coarse:!invisible';

  const lines = pos.bill.lines.filter((l) => l.pid === p.id);
  const multi = !!p.variants || p.units.length > 1 || lines.length > 1;
  const qty = Math.round(lines.reduce((s, l) => s + l.qty, 0) * 1000) / 1000;
  const sameUnit = lines.every((l) => l.unit === lines[0]?.unit);
  /* bấm số trên ô: hàng đơn giản giảm 1; hàng nhiều loại/đơn vị mở popup */
  const badge = () => (multi ? onMulti(p.id) : pos.tileDec(p.id));

  let price: string, stock: string;
  const out = isOut(p);
  if (p.variants) {
    const vals = Object.keys(p.variants.price).map((k) => groupPrice(p, k, g, 1).price);
    price = 'từ ' + fmt(Math.min(...vals)) + 'đ';
    /* U2: cộng tồn Ø9 với Ø90 không giúp gì → số loại + số loại dưới tối thiểu (VAR-09) */
    const ks = Object.keys(p.variants.stock), lo = ks.filter((k) => lowV(p, k)).length;
    stock = `${ks.length} loại${lo ? ` · ${lo} sắp hết` : ''}`;
  } else {
    const u = unitOf(p, unit), r = calc({ pid: p.id, vid: null, unit, qty: 1, override: null }, g);
    price = fmt(r.unitPrice) + 'đ';
    const k = Math.floor(p.stock / u.f), rest = p.stock - k * u.f;
    stock = 'Tồn ' + (u.f === 1 ? `${p.stock} ${unit}` : `${k} ${unit}${rest ? ` + ${rest} ${p.units[0].n}` : ''}`) + (holdOf(p.id, null) ? ` · giữ ${holdOf(p.id, null)} chờ trả NCC` : ''); /* MH-2 */
    if (p.svc) stock = p.base ? 'Dịch vụ' : 'Dịch vụ · gõ giá'; /* HH-5b */
    else if (p.cb) { const m = canMake(p); stock = p.cb.pack ? `Còn ${p.stock} bộ${m.n ? ` · ghép thêm ${m.n}` : ''}` : `Còn ${m.n} bộ${m.n < 3 ? ` · ít: ${m.lim}` : ''}`; } /* HH-5a */
  }
  const cost = pos.costOn && !p.variants && (() => {
    const f = unitOf(p, unit).f, sell = calc({ pid: p.id, vid: null, unit, qty: 1, override: null }, g).unitPrice;
    const c = costOf(p, null) * f, prof = sell - c;
    return (
      <div className="costbox col-span-2 num" title={`Vốn cập nhật ${p.costAt} · Nhập gần nhất ${p.lastAt} (${p.lastNcc}) · Báo NCC ${p.quoteNcc}`}>
        Vốn <b>{pos.costTxt(p, null, f)}</b>{pos.canCost && <> · Lãi <b className={prof < 0 ? 'text-danger' : ''}>{prof >= 0 ? '+' : ''}{cf(prof)} ({sell ? Math.round((prof * 100) / sell) : 0}%)</b><br />
        Nhập <b>{cf(lastOf(p, null) * f)}</b> ({p.lastAt}) · NCC <b>{cf(quoteOf(p, null) * f)}</b></>}
      </div>
    );
  })();

  const nm = p.variants ? mates(p).length : 0, bh = bhTag(p), kn = kemOf(p.id, true).length, mi = mainImg(p); /* HH-7 */
  /* POS đợt 24/10 · C10: khách đang chọn có ghi chú cho hàng này → 📝 trên ô (rê chuột đọc, bấm xem danh sách) */
  const bb = pos.bill.buyer, b0name = pos.bill.cust.name + (bb?.notes?.some((n) => n.pid === p.id) ? ' · ' + bb.name : ''); /* KH-1C4: cả ghi chú người mua hộ */
  const ns = [...pos.bill.cust.notes.filter((n) => n.pid === p.id), ...(bb?.notes ?? []).filter((n) => n.pid === p.id)], nt = ns.map((n) => (n.vid || n.at ? `(${noteScope(n)}) ` : '') + n.text + (n.level === 'warn' ? ' ⚠' : '')).join(' · ');
  /* C11: Báo hết → vào Cần mua (dùng chung mọi quầy) kèm dấu tồn lúc báo; "✓ Đã báo" tới khi tồn thay đổi */
  const sig = p.variants ? hash(JSON.stringify(p.variants.stock)) : String(p.stock), rep = pos.pur.need.some((x) => x.pid === p.id && !x.vid && x.sig === sig);
  const repOut = () => {
    pos.setPur((s) => { const need = s.need.map((x) => (x.pid === p.id && !x.vid ? { ...x, sig } : x)); if (!need.some((x) => x.pid === p.id && !x.vid)) need.push({ pid: p.id, vid: null, qty: 1, src: 'Báo hết ở POS', asks: 0, by: store.user, sig }); return { ...s, need }; });
    pos.toast('Đã báo hết hàng: ' + p.name + ' (vào danh sách Cần mua)');
  };
  return (
    <div role="button" tabIndex={0} aria-label={p.name} data-pid={p.id} data-hl={hl || undefined}
      onClick={(e) => { if (longPressed.current) { longPressed.current = false; return; } if (e.shiftKey && lines.length) badge(); else onTap(p, multiUnit ? unit : undefined); }}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onTap(p, multiUnit ? unit : undefined); }}
      onContextMenu={(e) => { e.preventDefault(); onMenu(e.clientX, e.clientY); }}
      onTouchStart={(e) => { const t = e.touches[0]; timer.current = window.setTimeout(() => { longPressed.current = true; onMenu(t.clientX, t.clientY); }, 550); }}
      onTouchEnd={() => clearTimeout(timer.current)} onTouchMove={() => clearTimeout(timer.current)}
      style={{ '--ni': (ns.length ? 1 : 0) + (hasAmt(p) ? 1 : 0) + (kn ? 1 : 0) + 2, '--nig': (ns.length ? 1 : 0) + (hasAmt(p) ? 1 : 0) + (kn ? 1 : 0) + 1 } as React.CSSProperties}
      className={`group relative flex flex-col gap-y-1.5 min-h-[calc(var(--ni)*30px+8px)] [[data-dens=gon]_&]:min-h-[calc(var(--nig)*30px+8px)] rounded-lg bg-surface shadow-[var(--sh)] cursor-pointer transition-colors ${lines.length ? 'border-2 border-primary p-[7px]' : 'border border-line p-2 hover:border-muted'} ${hl ? 'ring-[3px] ring-primary ring-offset-2 ring-offset-bg' : ''}`}>
      {/* POS-2 C1 (DUYỆT WIREFRAME POS-2): nút xếp dọc sát mép phải · luôn hiện ở trên (ghi chú khách → lượng nhỏ), rê / chọn bằng phím mới hiện ở dưới
          (ảnh → thương lượng) để không trống, không nhảy chỗ · cỡ Gọn: ghi chú + ⋯ (menu như chạm giữ; lượng nhỏ vẫn hiện để Alt+M chạy) · màn cảm ứng: chạm giữ */}
      <div className="absolute top-1.5 right-1.5 flex flex-col gap-1" data-icons>
        {ns.length > 0 && <button className="relative grid place-items-center size-[26px] touch-44 rounded-md border border-warning bg-surface-2 text-fg cursor-pointer" data-testid="t-note"
          aria-label={'Ghi chú hàng × khách: ' + nt} title={b0name + ': ' + nt} onClick={(e) => { e.stopPropagation(); pos.toast(p.name + ' · ' + b0name + ': ' + nt); }}>
          <StickyNote className="size-[15px]" strokeWidth={1.75} />{ns.length > 1 && <b className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-fg text-bg text-[9.5px] leading-[14px] num">{ns.length}</b>}</button>}
        {/* HH-7: có hàng đi kèm → nút luôn hiện (Alt+L ở ô đang viền) */}
        {kn > 0 && <button className="relative grid place-items-center size-[26px] touch-44 rounded-md border border-line bg-surface-2 text-fg cursor-pointer hover:border-muted" data-testid="t-lk"
          aria-label={`Hàng đi kèm (${kn}) · Alt+L`} title={`${kn} hàng đi kèm (Alt+L)`} onClick={(e) => { e.stopPropagation(); onAk(p.id); }}>
          <Link2 className="size-[15px]" strokeWidth={1.75} /><b className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-fg text-bg text-[9.5px] leading-[14px] num">{kn}</b></button>}
        {/* UOM-13/16: bán lượng nhỏ (1 xị, 200 g…); Alt+M ở ô đang viền */}
        {hasAmt(p) && <button className={`grid place-items-center size-[26px] touch-44 rounded-md border border-line bg-surface-2 text-muted hover:text-fg hover:border-muted cursor-pointer`}
          aria-label={'Bán lượng nhỏ ' + p.name} title="Bán lượng nhỏ: 1 xị, 200 g… (Alt+M)" data-amt={p.id} data-k={hl ? 'm' : undefined}
          onClick={(e) => { e.stopPropagation(); onAmt(p.id, e.currentTarget); }}><PieChart className="size-[15px]" strokeWidth={1.75} /></button>}
        <button className={`grid place-items-center size-[26px] touch-44 rounded-md border border-line bg-surface-2 text-muted hover:text-fg hover:border-muted cursor-pointer ${hide} ${GON_HIDE}`}
          aria-label="Ảnh / thông tin" title="Ảnh / thông tin hàng" onClick={(e) => { e.stopPropagation(); onInfo(p.id); }}><Image className="size-[15px]" strokeWidth={1.75} /></button>
        <button className={`grid place-items-center size-[26px] touch-44 rounded-md border border-line bg-surface-2 text-muted hover:text-fg hover:border-muted cursor-pointer ${hide} ${GON_HIDE}`}
          aria-label="Thương lượng giá" title="Thương lượng giá hàng này" onClick={(e) => { e.stopPropagation(); onNego(p, multiUnit ? unit : undefined); }}><Scale className="size-[15px]" strokeWidth={1.75} /></button>
        <button className={`place-items-center size-[26px] touch-44 rounded-md border border-line bg-surface-2 text-muted hover:text-fg hover:border-muted cursor-pointer ${GON_SHOW}`} data-testid="t-more"
          aria-label={'Thêm thao tác: ảnh, thương lượng' + (hasAmt(p) ? ', lượng nhỏ' : '')} aria-haspopup="menu" title="Ảnh · thương lượng · lượng nhỏ…"
          onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); onMenu(r.left - 244, r.top); }}><MoreHorizontal className="size-[15px]" strokeWidth={1.75} /></button>
      </div>
      <div className="min-w-0 pr-[30px]">
        {mi && <Pic im={mi} className="float-left size-10 rounded mr-1.5 mb-0.5" />}{/* HH-7 ảnh chính 200px */}
        <div className={`font-semibold text-[12.5px] leading-tight min-h-[31px] line-clamp-2 [overflow-wrap:anywhere]`} title={p.name}>{p.name}</div>
        {/* POS-4 (DUYỆT WIREFRAME POS-4): ghi chú khách · tên lóng mỗi thứ một dòng riêng (cắt …, đủ chữ ở title), không có thì không thêm dòng · KM-3: dòng mã · quy cách + "Đã mua" một dòng */}
        {/* POS-7 ("đồng ý POS-7C1", wireframe pos-7.html · t132): mảnh giấy dán — biểu tượng + nền + vạch trái 3px (vàng; Lưu ý: đỏ), một dòng cắt … */}
        {cn && <div className={`flex items-center gap-1 min-w-0 -mx-0.5 pl-1 pr-1 h-4 rounded-[3px] border-l-[3px] text-[11px] leading-4 font-bold ${cn.level === 'warn' ? 'text-danger bg-danger/10 border-danger' : 'text-fg bg-warning/15 border-warning'}`}
          data-testid="t-nt" data-lv={cn.level === 'warn' ? 'warn' : 'info'} title={`Ghi chú ${pos.bill.cust.name}: ${cn.text}`}>
          <StickyNote aria-hidden className="size-3 flex-none" strokeWidth={2} />
          {cn.level === 'warn' && <span className="flex-none border border-current rounded-[3px] px-[3px] text-[10px] leading-[12px] font-semibold">Lưu ý</span>}<span className="truncate min-w-0">{cn.text}</span></div>}
        {shw.al && p.alias && <div className="text-[11px] leading-[14px] h-[14px] truncate text-fg" data-testid="t-al" title={'Tên gọi khác: ' + p.alias}><span className="text-muted">gọi là: </span>{p.alias}</div>}
        <div className={`text-[11px] text-muted ${bought ? 'flex items-center gap-1 min-w-0 whitespace-nowrap' : '[overflow-wrap:anywhere]'}`} title={bought ? `${p.code} · ${p.spec}` : undefined}>
          <span className={bought ? 'truncate' : ''}>
            <span className="num font-semibold text-fg/80" title={p.variants ? 'Mã gốc · mã từng loại xem trong popup chọn loại' : 'Mã sản phẩm'}>{p.code}{p.variants ? '-…' : ''}</span> · {p.spec}</span>
          {bought && <span className="flex-none px-1 rounded bg-primary/10 text-fg/80" data-testid="bought" title={`${pos.bill.cust.name} đã mua hàng này`}>Đã mua · {bought}</span>}</div>
        <CodeShow p={p} q={cq} text={hay(p)} />
        {p.sz?.length ? <SzTag p={p} v={p.sz} /> : null}
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
          {p.cb && <span className="tag flex-none" data-testid="t-cb">Combo</span>}
          {/* POS-3 (DUYỆT WIREFRAME POS-3): đơn vị liền sau giá "24.000đ /cuộn ▾" — ô chọn co theo chữ, tên dài cắt …, không thêm dòng */}
          {/* POS-8 ("đồng ý POS-8C1", wireframe pos-7.html · t132): ô đóng chỉ ghi tên đơn vị (select trong suốt phủ lên), sau đó "(20 m)" quy đổi về đơn vị chính
             (cân: "≈"), danh sách ghi "kg · ≈ 20 m"; bỏ giá đơn vị lớn phía sau. Tên đơn vị dài cắt …; hết chỗ (ô điện thoại) cả cụm quy đổi xuống dòng dưới giá, không cắt, không đè */}
          {(() => {
            const m0 = p.units[0], cvOf = (x: { f: number; w?: boolean }) => `${x.w ? '≈ ' : ''}${String(Math.round(x.f * 1000) / 1000).replace('.', ',')} ${m0.n}`;
            const u = p.units.find((x) => x.n === unit) ?? m0, sub = !p.variants && multiUnit && u.n !== m0.n && u.f !== 1;
            return <span className="flex flex-wrap items-baseline min-w-0 whitespace-nowrap" data-testid="t-pw"><span className="flex items-baseline min-w-0"><b className="num text-[13px] flex-none">{price}</b>
              {!p.variants && (multiUnit
                ? <span className="flex items-baseline min-w-0 text-[12px]">&nbsp;/<span className={`relative inline-flex items-baseline min-w-0 overflow-hidden border-b border-dashed border-muted pr-0.5 focus-within:outline-2 focus-within:outline-primary focus-within:outline-offset-1 rounded-none ${u.n.length > 3 ? 'min-w-[2.6em]' : 'flex-none'}`} title={u.n + (sub ? ' = ' + cvOf(u) : '') + ' · đổi đơn vị bán'}>
                  <span className="truncate min-w-0 max-w-24" data-testid="t-uname">{u.n}</span><ChevronDown aria-hidden className="size-3 flex-none self-center" />
                  <select className="absolute inset-0 w-full opacity-0 cursor-pointer" value={unit} aria-label={'Đơn vị bán ' + p.name} data-testid="t-unit"
                    onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => setUnit(e.target.value)}>
                    {p.units.map((x, k) => <option key={x.n} value={x.n}>{x.n}{k && x.f !== 1 ? ' · ' + cvOf(x) : ''}</option>)}
                  </select></span></span>
                : <span className="text-[12px] min-w-0 truncate">&nbsp;/{unit}</span>)}</span>
              {sub && <span className="text-[11.5px] text-muted flex-none pl-1" data-testid="t-cv">({cvOf(u)})</span>}</span>;
          })()}
          {bh && <button className="tag flex-none cursor-pointer" data-testid="t-bh" title={bh.title} aria-label={bh.title}
            onClick={(e) => { e.stopPropagation(); pos.toast(p.name + ' · ' + bh.title); }}>{bh.t}</button>}
          {lines.length > 0 && (
            <button className="ml-auto num grid place-items-center min-w-[18px] h-[18px] px-1.5 rounded-full bg-primary text-primary-fg text-[10.5px] font-bold cursor-pointer"
              title={`Trong giỏ: ${lines.map((l) => (l.vid ? vn(p, l.vid) + ': ' : '') + l.qty + ' ' + l.unit).join(' · ')} · ${multi ? 'bấm để sửa' : 'bấm để giảm 1'}`}
              aria-label={multi ? 'Sửa số lượng trong giỏ' : 'Giảm 1'}
              onClick={(e) => { e.stopPropagation(); badge(); }}>{multi && !sameUnit ? lines.length + ' dòng' : qty > 99 ? '99+' : qty}</button>
          )}
        </div>
        {/* OH-1 (DUYỆT WIREFRAME Ô hết hàng): chữ hết + nút Báo hết cùng một dòng; cỡ Gọn / điện thoại rút gọn "⚠ Hết · Báo", title đủ chữ */}
        <div className={`flex ${out ? 'items-center whitespace-nowrap' : 'items-start'} gap-1.5 mt-0.5 text-[11px] ${out ? 'text-warning' : 'text-muted'}`} data-testid={out ? 'oh' : undefined}>
          {out ? <>
            <TriangleAlert className="size-3.5 flex-none" />
            <span className="min-w-0 font-bold truncate" title={settings.allowNegative ? 'Hết hàng · cửa hàng cho bán âm' : 'HẾT HÀNG'}>{settings.allowNegative ? 'Hết' : <><span className={OHF}>HẾT HÀNG</span><span className={OHS}>Hết</span></>}</span>
            <span aria-hidden>·</span>
            {rep ? <span className="tag flex-none !text-fg" data-testid="t-rep-ok" title="Đã báo hết (vào Cần mua) · nút Báo hết hiện lại khi tồn thay đổi">✓<span className={OHF}> Đã báo</span></span>
              : <button className="tag flex-none !text-fg cursor-pointer" data-testid="t-rep" title="Báo hết hàng (vào Cần mua)" onClick={(e) => { e.stopPropagation(); repOut(); }}>Báo<span className={OHF}> hết</span></button>}
          </> : <span className="min-w-0">{stock}</span>}
          {/* Lát P · P-2 / Lát P2: dòng hàng có từ 2 hãng → nhãn "⇄ n hãng" cuối hàng tồn / số loại (mật độ Gọn: "⇄n"); bấm hoặc Shift+Enter mở Cả dòng hàng */}
          {nm > 1 && <button className="tag font-semibold ml-auto flex-none self-end" data-testid="t-hx" title={`So ${nm} hãng cùng dòng ${p.line} (Shift+Enter)`} onClick={(e) => { e.stopPropagation(); onLine(p.id); }}><ArrowLeftRight /><span className="hxl">{nm} hãng</span><span className="hxs">{nm}</span></button>}
        </div>

        {pos.isCut(p.id) && (() => {
          /* CUT-07: chưa trong giỏ = các đoạn dở còn; đã trong giỏ = kế hoạch cắt của dòng đầu */
          const pl = lines.length ? pos.plans(p.id).get(lines[0].key)! : null;
          const open = (pos.rm[p.id] ?? []).filter((r) => r.len > 0).sort((a, b) => a.len - b.len);
          const txt = pl ? chipText(pl) + (lines.length > 1 ? ` (+${lines.length - 1} dòng)` : '')
            : open.length ? `Đoạn dở: ${open.slice(0, 4).map((r) => ml(r.len)).join(' · ')}${open.length > 4 ? ' …' : ''} m` : 'Hết đoạn dở · cuộn nguyên';
          return (
            <div className="mt-1"><button className={`tag !h-auto !whitespace-normal py-0.5 ${pl && planBad(pl) ? 'bad' : 'warn'}`} title="Bấm để chọn đoạn dở / xử lý cắt lẻ"
              onClick={(e) => { e.stopPropagation(); onCut(p.id, lines[0]?.key); }}><Scissors /><span className="whitespace-normal text-left">{txt}</span></button></div>
          );
        })()}
      </div>
      {cost}
    </div>
  );
}
