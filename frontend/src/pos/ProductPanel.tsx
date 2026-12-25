import { isOff, useOff } from '../lib/off';
import { NEED, StAt } from './Off';
import { askTxt } from '../ui/Sure';
import { PRIO_TIP, prioOn, prioUp } from '../lib/prio';
import { prioVer } from '../lib/sync';
import { vcScan } from './VcBox';
import { cmpOpen } from '../items/TsCompare';
import { DocHit, docDeny, docGo, docOf } from './DocHit';
import { ownIds, tagsFor, tagTxt } from '../lib/bgl';
import { useGrow } from '../ui/grow';
import { MOCK } from '../lib/api';
import { ClipboardPlus, Eye, EyeOff, PenLine, ChevronDown, ChevronLeft, ChevronRight, ArrowLeftRight, BadgeDollarSign, MoreHorizontal, StickyNote, Columns3, Droplets, History, Image, Info, Link2, ListFilter, Minus, Package, PaintBucket, Pin, PieChart, Plus, Scale, Scissors, Search, ShoppingBasket, SlidersHorizontal, Table2, TableProperties, TriangleAlert, Undo2, Wrench, X, Zap } from 'lucide-react';
import { Drop, Item } from '../ui/Drop';
import { openAsk } from '../lib/ask';
import { forwardRef, Fragment, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { byId, catVer, cats, kmSets, pinned, products, settings, store } from '../data/mock';
import { calc, canMake, costOf, fmt, groupOf, groupPrice, holdOf, skuOf, specV, stockOf, suOf, unitOf, unitsOf } from '../lib/pricing';
import { psnFind } from '../lib/chk';
import { mmNow, type RBill } from '../lib/mm';
import { PsGrab } from './Mm';
import { barsOf, codeHit, codeShow, findBar, noBare, noOf, noStarts, scanFix } from '../lib/bars';
import { ScanBtn } from '../ui/Scan';
import { useMq } from '../ui/useMq';
import { catItems } from '../lib/scanq';
import { byRank, filterTree, match, norm, qtyQ, tokens } from '../lib/search';
import { tsAll, tsHay, tsHit, tsKids, tsMain, tsOwn, type TsHit } from '../lib/tsq';
import { sup } from '../lib/pur';
import { GO_NAME, goQ } from '../lib/go';
import { chipText, ml, planBad, specOf } from '../lib/cut';
import type { Category, Product } from '../lib/types';
import { bandHits, type Hit } from '../lib/band';
import { BandModal } from './BandModal';
import { cmpTog, useCmp } from '../items/TsCompare';
import { GitCompare, Gift } from 'lucide-react';
import { kmLive, setsOf, tileKm } from '../lib/kmset';
import { alTxt, fullName, mates, natural, noteScope, preFilter, specHit, specPre, vn, vnQ, vparts, vSearch } from '../lib/variant';
import { chipKs, hotLoad } from '../lib/hotv';
import { specToks } from '../lib/attr';
import { histOf, type Hist, usePos } from './usePos';
import { RlStrip, rlStripOk } from './RlStrip';
import { groupAt } from '../lib/tgc';
import { agoTxt, dmyOf, effWar, effWn, lowV, onSale, vOn, pinShown, pinTiles, qf } from '../lib/items';
import { warParse } from '../lib/war';
import type { Product as PP } from '../lib/types';
const posOk = (p: PP) => onSale(p) && !p.nopos; /* HH-6: Không bán ở POS ẩn khỏi lưới + ô tìm (vẫn bán trong combo) */
import { hasAmt, rvOf, rvTxt } from '../lib/small';
import { isRl, rlOf, rlSrc } from '../lib/rl';
import { VInfoLine, vInfo } from './VInfo';
import { manyLv, soldMemo, todayOf, whenTxt, type Sold, type Today } from '../lib/sold';
import { K, Modal } from '../ui/Modal';
import { cf } from '../lib/cc';
import { fmtSz, qTxt, splitQ, szHit, szIn, szOf, szOk } from '../lib/size';
import { khuonOf } from '../lib/items';
import { CostBox } from './CostAge';
import { kemOf } from '../lib/links';
import { mainImg, Pic } from '../items/Gallery';
import { PackBox } from '../items/ComboBox';
import { cbUnit, isVirt, jobOf, mixKids, needMix } from '../lib/combo';

const CAT_ICON: Record<string, typeof Droplets> = { dn: Droplets, oc: Wrench, dien: Zap, son: PaintBucket, khac: Package };
/* bộ ghim đang bật (đọc lại mỗi lần vẽ: bật/tắt, thứ tự sửa ở Hàng hoá thấy ngay · ITM-10) */
const onSets = () => pinned.filter((s) => pinShown(s)); /* BG-1: bộ có lịch tự hiện trong lịch, tự ẩn ngoài lịch */
const ids = (c: Category): string[] => [c.id, ...(c.children ?? []).flatMap(ids)];
const flat = (l: Category[]): Category[] => l.flatMap((c) => [c, ...flat(c.children ?? [])]);
/* tìm cả thông số + mã từng loại của hàng ma trận ("ong 21 1.6", "PVC-BM-2116") */
const hay0 = (p: Product) => `${p.name} ${p.alias} ${p.spec} ${p.code} ${p.brand} ${Object.keys(p.variants?.stock ?? {}).map((k) => `${vn(p, k)} ${vparts(k).join(' ')} ${vSearch(p, k)} ${skuOf(p, k)} ${p.variants?.ov?.[k]?.spec ?? ''} ${p.variants?.ov?.[k]?.alias ?? ''}`).join(' ')} ${tsHay(p)}`; /* + tên phụ riêng của loại (người dùng 2026-11-28) · TS-2: + thông số kỹ thuật */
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
const OHF = 'max-sm:hidden [[data-dens=gon]_&]:hidden', OHS = 'hidden max-sm:inline [[data-dens=gon]_&]:inline'; /* OH-1: chữ đủ / rút gọn */
const isOut = (p: Product) => (p.svc ? false /* HH-5b dịch vụ không tồn */ : p.cb ? stockOf(p, null) <= 0 && (!p.cb.pack || canMake(p).n <= 0) /* HH-5a: bộ đóng sẵn hết mà ghép được vẫn bán */
  : p.variants ? !Object.values(p.variants.stock).some((s) => s > 0) : p.stock <= 0);

type Dens = 'gon' | 'vua' | 'rong';
const DENS = 'spos.grid.v1', TW: Record<Dens, number> = { gon: 172, vua: 184, rong: 256 }; /* POS-15: Vừa 184 (cũ 210) → 1280 đủ 4 cột */
/* HH-4 (DUYỆT WIREFRAME hh-124.html mục 3): Tên phụ · Ghi chú của khách đang chọn trên ô hàng — mặc định tắt, nhớ theo quầy (máy này) */
const SHW = 'spos.grid.shw.v1';
const shw: { fa: boolean; ts: boolean; al: boolean; nt: boolean; pd: boolean; g: boolean; ch: number; img: 'off' | 'tim' | 'all'; big: boolean; vb: boolean; hn: boolean; rl: 'auto' | 'on' | 'off' } = { rl: 'auto' /* RLN-2 dải giá bán lẻ trên ô */, fa: false /* POS-16 toàn bộ thông số trên ô (Alt+F) */, ts: false /* TS-2 thông số chính trên ô */, vb: true, hn: false /* GB-1 giá vừa bán khách mua nhanh · số bán hôm nay */, al: false, nt: false, pd: false, g: true, ch: 4 /* LCH-1: số chip loại hay bán (0 = tắt) */, img: 'tim', big: false /* ALG-1: ảnh lớn Tắt / Khi tìm / Luôn · big = lần trước bật nút */ }; /* pd: ngày đổi giá lẻ trên ô · g: hiện ô hàng khi chưa gõ tìm (người dùng 2026-11-20) */
const SHW_D = { ...shw };
/* POS-20 ("duyệt cả 2 và code thẳng" 2026-12-17): 3 kiểu ô hàng (chỉ các công tắc nội dung ô; cỡ ô, hiện ô khi chưa tìm, giỏ lên đầu, vốn dạng số giữ nguyên)
   — sửa lẻ thì thành "Tuỳ chỉnh" (kvOf = null). Nhớ theo người dùng trên máy này: khoá SHW.u.<tên>; người đầu tiên nhận lại tuỳ chỉnh cũ theo máy, người mới theo vai trò */
export const KV = {
  tn: { img: 'tim', ch: 3, vb: true, hn: false, al: false, ts: false, fa: false, nt: true, pd: false },
  chu: { img: 'tim', ch: 4, vb: true, hn: true, al: true, ts: true, fa: false, nt: true, pd: true },
  kh: { img: 'all', ch: 8, vb: false, hn: true, al: true, ts: true, fa: true, nt: false, pd: false },
} as const;
export type Kv = keyof typeof KV;
export const KVN: Record<Kv, string> = { tn: 'Thu ngân', chu: 'Chủ', kh: 'Kiểm hàng' };
export const kvOf = (o: Record<string, unknown> = shw): Kv | null => (Object.keys(KV) as Kv[]).find((k) => Object.entries(KV[k]).every(([x, v]) => o[x] === v)) ?? null;
let shwU = '';
const rd = (k: string) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as Partial<typeof shw> : null; } catch { return null; } };
const saveShw = () => { try { localStorage.setItem(SHW + '.u.' + shwU, JSON.stringify(shw)); } catch { /* chế độ riêng tư */ } };
function loadShw(u: string, nv: boolean) {
  shwU = u; let o = rd(SHW + '.u.' + u);
  if (!o) { const m = rd(SHW); o = m ?? { ...KV[nv ? 'tn' : 'chu'] }; Object.assign(shw, SHW_D, o); saveShw(); if (m) try { localStorage.removeItem(SHW); } catch { /* */ } return; }
  Object.assign(shw, SHW_D, o);
}
export const posShw = () => shw; /* VL-1: hộp chọn loại theo cùng menu Hiển thị */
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
  const me = usePos(), who = store.user;
  if (shwU !== who) loadShw(who, me.role === 'nv'); /* POS-20 B: đổi người đăng nhập → bộ công tắc của người đó (đọc ngay lúc vẽ, không chớp) */
  const setShw = <K extends 'fa' | 'ts' | 'al' | 'nt' | 'pd' | 'g' | 'ch' | 'img' | 'big' | 'vb' | 'hn' | 'rl'>(k: K, v: (typeof shw)[K]) => { shw[k] = v; saveShw(); bump((x) => x + 1); };
  const setKv = (k: Kv) => { Object.assign(shw, KV[k]); saveShw(); bump((x) => x + 1); };
  /* PMM-04: Alt+H bật/tắt tab khách từng mua; tắt thì về tab đang xem trước đó */
  const toggleHist = (has: boolean) => { if (tab === 'hist') setTab(prevTab); else if (has) { setPrevTab(tab); setTab('hist'); setQ(''); } return tab !== 'hist' && has; };
  return { q, setQ, tab, prevTab, setTab, catSel, setCatSel, cartFirst, setCartFirst, hi, setHi, histSort, setHistSort, toggleHist, dens, setDens, hAll, setHAll, setShw, setKv };
}
type Catalog = ReturnType<typeof useCatalog>;
export type Undo = { bill: number; pid: string; vid: string | null; unit: string; qty: number; t: string };

export const ProductPanel = forwardRef<HTMLInputElement, {
  cat: Catalog; onTap: (p: Product, unit?: string) => void; onMulti: (pid: string, q?: string, pre?: number) => void; onCut: (pid: string, key?: number) => void; onNego: (p: Product, unit?: string) => void;
  onAmt: (pid: string, el: Element, inp?: boolean) => void;
  onInfo: (pid: string, vid?: string | null, focus?: 'ts') => void;
  onAk: (pid: string) => void; /* HH-7 hàng đi kèm */
  onNew: (name?: string) => void;
  onAdhoc: (name?: string) => void; /* LT-1C3 Công ngoài danh mục */
  onGo: (x?: { name: string; qty: number; price?: number; open?: boolean }) => void; /* LV hàng gõ tay: có giá = thêm thẳng (ô tìm "tên=giá"), không = mở hộp */
  onQuick: (p: Product, qty: number, unit: string, code: string) => boolean; undo: Undo | null; onUndo: () => void; onHist: (x: Hist, qty?: number) => void; onSup: (focus: number) => void;
  onPrl: () => void; onTpl: () => void; onCm: () => void; onPin: (pid: string) => void; onLine: (pid: string) => void;
}>(
  function ProductPanel({ cat, onTap, onMulti, onCut, onNego, onAmt, onInfo, onAk, onNew, onAdhoc, onGo, onQuick, undo, onUndo, onHist, onSup, onPrl, onTpl, onCm, onPin, onLine }, searchRef) {
    const offO = isOff(useOff()); /* OFF-1 */
    const pos = usePos(), cmpIn = new Set(useCmp().map((x) => x.pid));
    /* U5 + H4: chuột phải / chạm giữ ô hàng = menu nhỏ (thông tin · thương lượng · ghim · bớt 1) */
    const [menu, setMenu] = useState<{ p: Product; x: number; y: number; ex?: Act[]; u?: string } | null>(null);
    const [pk, setPk] = useState<string | null>(null); /* SX-1 W2: Trộn / Chia gói từ menu ô hàng */
    const [catsOpen, setCatsOpen] = useState(false);
    /* PSX-1 đợt 2 C: cột nhóm thu thành dải hẹp (máy nhớ) · chưa chọn thì màn < 1366 px tự thu gọn */
    const [catMin0, setCatMin0] = useState<string>(() => { try { return localStorage.getItem('spos.pos.catmin') ?? 'auto'; } catch { return 'auto'; } });
    const ph = useMq('(max-width: 639px)'); /* PSX-1 đợt 2 F: điện thoại — camera trong ô tìm, nút có chữ */
    const narrowW = useMq('(max-width: 1365px)'), catMin = catMin0 === '1' || (catMin0 === 'auto' && narrowW);
    const setCatMin = (v: boolean) => { const x = v ? '1' : '0'; setCatMin0(x); try { localStorage.setItem('spos.pos.catmin', x); } catch { /* riêng tư */ } };
    const [catQ, setCatQ] = useState(''), [catOpen, setCatOpen] = useState<Set<string>>(() => new Set()); /* người dùng 2026-11-19 cột nhóm chen chúc: chỉ cấp 1, bấm mới mở nhóm con */ /* < 1024px: nhóm hàng mở dạng lớp phủ */
    const [, hotB] = useState(0); /* LCH-1: loại hay bán (máy chủ) về thì vẽ lại chip */
    useEffect(() => { const f = () => { void hotLoad().then((ch) => { if (ch) hotB((x) => x + 1); }); }; f(); const t = setInterval(f, 30 * 60e3 + 5e3); return () => clearInterval(t); }, []);
    const big = useRef(''); /* SL ≥ 1.000: Enter lần hai mới thêm */
    const [scan, setScan] = useState<{ pid: string; k: string; b: number } | null>(null); /* PKH-2 W2: dải "Vừa quét" (quét / gõ mã + Enter vào giỏ) · b = bill lúc quét */
    const { q, catSel, cartFirst } = cat;
    const qq = qtyQ(q), qs = (qq ? qq.q : q).trim(), gq = goQ(q); /* LV: "tên SL*=giá" = hàng gõ tay */
    const qs0 = qs;
    /* HHD-1 đợt 2 (6a): hàng "Chưa bán (NCC có)" chỉ hiện khi gõ tìm — ô xám, bấm = Ghi khách hỏi */
    const nccHits = useMemo(() => { const t = norm(qs).split(/\s+/).filter(Boolean); if (!t.length || qs.length < 2) return []; const out: { p: Product; k?: string }[] = [], hit = (s: string) => t.every((x) => norm(s).includes(x));
      for (const p of products) { if (out.length >= 8) break;
        if (p.st === 'ncc') { if (hit(`${p.name} ${p.code} ${p.alias ?? ''}`)) out.push({ p }); continue; }
        if (p.variants?.ov) for (const [k, o] of Object.entries(p.variants.ov)) if (o?.st === 'ncc' && p.variants.stock[k] !== undefined && hit(`${p.name} ${p.code} ${vn(p, k)} ${noOf(p, k)}`)) out.push({ p, k }); /* HHG-1 W3: loại Chưa bán */
      }
      return out.slice(0, 8); }, [qs]);
    const docQ = useMemo(() => { const d = docOf(qs), up = qs.toUpperCase(); if (!d) return null; const live = products.filter(posOk); return findBar(live, qs) || live.some((x) => x.code === up) ? null : d; }, [qs]); // eslint-disable-line react-hooks/exhaustive-deps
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
    /* người dùng 2026-11-20: đã chọn nhóm mà gõ tìm → hàng trong nhóm đã chọn lên đầu, hàng nhóm khác vẫn hiện sau */
    const up = prioUp() ? (p: Product) => prioOn(p) : undefined; /* UT-1 C3 */
    const pri = (r: Product[]) => (catSel.size ? [...r.filter((p) => catSel.has(p.cat)), ...r.filter((p) => !catSel.has(p.cat))] : r);
    /* BG-1: tab bộ ghim → hàng theo thứ tự + loại đã ghim (mỗi loại một ô, bấm vào giỏ luôn); tính lại khi bộ ghim / danh mục đổi */
    /* GB-1: giá vừa bán / bán hôm nay từ sổ hoá đơn đã tải (mọi quầy) */
    const sold = useMemo(() => soldMemo(pos.hist, pos.rets), [pos.hist, pos.rets]), [tdSort, setTdSort] = useState<'t' | 'q'>('t');
    const tdIds = useMemo(() => { const m = new Map<string, { t: string; q: number }>(); for (const x of sold.today.values()) { const o = m.get(x.pid); m.set(x.pid, { t: o && o.t > x.time ? o.t : x.time, q: (o?.q ?? 0) + x.q - x.ret }); }
      return [...m.entries()].sort((a, b) => (tdSort === 'q' ? b[1].q - a[1].q : b[1].t.localeCompare(a[1].t))).map(([id]) => id); }, [sold, tdSort]);
    const tdOn = tab === 'td' && tdIds.length > 0;
    const kmIds = useMemo(() => new Set(kmSets.filter((s) => kmLive(s)).flatMap((s) => s.pids)), [catVer()]), kmOn = tab === 'km' && kmIds.size > 0; // eslint-disable-line react-hooks/exhaustive-deps
    const pinOn = sets.length > 0 && tab !== 'allhang' && tab !== 'hist' && tab !== 'td' && tab !== 'km', pinIt = pinOn ? (tab === 'all' ? sets.flatMap((s) => s.items) : sets.find((s) => s.id === tab)?.items ?? []) : [];
    const pinV = pinOn ? tab + '|' + pinIt.join(',') + '|' + catVer() : '';
    const pinK = useMemo(() => (pinOn ? pinTiles(pinIt) : null), [pinV]); // eslint-disable-line react-hooks/exhaustive-deps
    /* TAB-T1 (DUYỆT WIREFRAME tab-t1.html): tab Có KM / Bán hôm nay gõ tìm = lọc trong tab; tab không có → tìm tất cả hàng; "Tìm trong tất cả hàng" (Alt+W, cat.hAll) */
    const tIn = (kmOn || tdOn) && !cat.hAll, tName = kmOn ? 'Có KM' : 'Bán hôm nay';
    /* RLN-3 A: cỡ ra lẻ không có ô riêng ở đâu cả (tìm / bộ ghim / lưới) → ô hàng nguồn thay chỗ, không trùng; gõ đúng mã / mã vạch của cỡ thì giữ (Enter thêm thẳng) */
    const fold = (l: Product[], qs: string) => {
      if (!l.some(isRl)) return l;
      const up = qs.trim().toUpperCase(), seen = new Set<string>(), out: Product[] = [];
      for (const p of l) { const x = isRl(p) && !(up && (p.code === up || findBar([p], qs.trim()))) ? rlSrc(p) : p; if (x && posOk(x) && !seen.has(x.id)) { seen.add(x.id); out.push(x); } }
      return out;
    };
    const listOf = (qs: string, qq: ReturnType<typeof qtyQ>, all = false) => fold(listOf0(qs, qq, all), qs);
    const listOf0 = (qs: string, qq: ReturnType<typeof qtyQ>, all = false) => {
      let l = products.filter((p) => posOk(p) && !p.svc); /* DV-12C3: công không lẫn trong lưới hàng (hộp Thêm công · F10) */
      if ((kmOn || tdOn) && (!qs || (tIn && !all))) {
        const m = new Map(l.map((p) => [p.id, p])), t = kmOn ? l.filter((p) => kmIds.has(p.id)) /* KM-1 đợt 2 */ : tdIds.map((id) => m.get(id)).filter((p): p is Product => !!p); /* GB-1 */
        if (!qs) return t;
        const h = t.filter((p) => match(qs, hay(p)) || codeHit(p, qs, hay(p)));
        if (h.length) return h;
      }
      if (qs) {
        const { sz, text } = splitQ(qs);
        /* lỗi 2026-12-06: "30820-02" (mã SP loại) bị hiểu là khoảng kích thước 2–30820 → không ra. Cụm a-b khớp đúng chữ / mã của hàng nào thì tìm theo chữ / mã */
        const lit = sz.length && sz.every((s) => s.t.includes('-')) ? l.filter((p) => match(qs, hay(p)) || codeHit(p, qs, hay(p))) : [];
        if (sz.length && !lit.length) return pri(byRank(text, l.filter((p) => (!text || match(text, hay(p))) && szP(p, sz)), (p) => p.name, hay, up)); /* Kích thước: chữ + mẫu số */
        const m = lit.length ? lit : l.filter((p) => match(qs, hay(p)) || codeHit(p, qs, hay(p))), bp = [...new Set(bandHits(qs, l).map((x) => x.p))].filter((p) => !m.includes(p)); /* Đ3-2: gõ mã dải (b52) → hiện hàng có loại đó */
        return pri(byRank(qs, [...m, ...bp], (p) => p.name, hay, up));
      }
      if (qq || (!shw.g && !catSel.size)) return []; /* tắt ô hàng: lưới trống tới khi gõ tìm / chọn nhóm */
      if (pinK) { const m = new Map(l.map((p) => [p.id, p])); l = pinK.ids.map((id) => m.get(id)).filter((p): p is Product => !!p); }
      else l = l.filter((p) => !isRl(p)); /* RL-1 W4: cỡ ra lẻ không có ô riêng (gom vào ô nguồn; đã ghim thì vẫn hiện) */
      if (catSel.size) l = l.filter((p) => catSel.has(p.cat));
      return l;
    };
    const list = useMemo(() => listOf(ds, dqq), [prioVer(), dq, tab, catSel, shw.g, pinK, cat.hAll, tdOn ? tdIds : null, kmOn ? kmIds : null]); // eslint-disable-line react-hooks/exhaustive-deps
    /* TAB-T1: số trong tab (0 = đã tự tìm tất cả hàng) · số ở tất cả hàng (chỉ đếm khi tab có kết quả) */
    const tSet = tIn && ds ? new Set(kmOn ? kmIds : tdIds) : null, tN = tSet ? list.filter((p) => tSet.has(p.id)).length : 0;
    const allN = useMemo(() => (tSet && tN ? listOf(ds, dqq, true).length : 0), [dq, tab, tN > 0, cat.hAll]); // eslint-disable-line react-hooks/exhaustive-deps
    const pinSet = useMemo(() => (pinK && ds ? new Set(pinK.ids) : null), [pinK, !!ds]);

    const szq = splitQ(ds), szNames = (list[0] && khuonOf(list[0].cat).k?.k) || [];
    const szNo = szq.sz.length ? products.filter((p) => posOk(p) && noSz(p) && (!szq.text || match(szq.text, hay(p)))).length : 0;
    const inCart = [...new Set(pos.bill.lines.map((l) => l.pid))];
    const gOff = !shw.g && !ds && !catSel.size && !dqq, inG = catSel.size && ds ? list.filter((p) => catSel.has(p.cat)).length : 0;
    const cfOf = (l: Product[], qs: string) => (!cartFirst || !inCart.length ? l : qs /* lỗi 2026-12-21: đang tìm → chỉ đưa hàng giỏ CÓ KHỚP lên đầu (trước đây chèn cả hàng không khớp → quét mã lạ thêm nhầm hàng giỏ) */
      ? [...l.filter((p) => inCart.includes(p.id)), ...l.filter((p) => !inCart.includes(p.id))]
      : [...inCart.map((id) => products.find((p) => p.id === id)!), ...l.filter((p) => !inCart.includes(p.id))]);
    const shown = gOff ? list : cfOf(list, ds);
    /* ALG-1 (DUYỆT WIREFRAME alg-1.html): Khi tìm → nút Ảnh lớn khi có chữ tìm + 1–60 kết quả (bấm mới bật, máy nhớ) · Luôn → cả lưới */
    const imgOk = shw.img === 'tim' && !!ds.trim() && shown.length > 0 && shown.length <= 60, bigOn = shw.img === 'all' || (imgOk && shw.big);
    const rlOn = shw.rl === 'on' || (shw.rl === 'auto' && (!!ds.trim() || cat.catSel.size > 0 || !!pinK)); /* RLN-2: Tự động = khi tìm / lọc nhóm · RLN-3 B: + tab bộ ghim */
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
    const onEnter = (sh = false) => { /* POS-1 B1: Shift+Enter trên số HĐ = Trả hàng */
      const qs = scanFix(products.filter(posOk), qs0); /* QVN-1: mã quét bị bộ gõ tiếng Việt đổi chữ */
      /* H8: quét mã nào cũng ra đúng hàng · loại · đơn vị (mã thùng → 1 thùng); H7: gõ Mã số (HH00001 / HH00001-01) */
      /* PERF-1: lưới còn theo chữ cũ (gõ nhanh / máy quét) → lấy ô đầu theo chữ mới nhất */
      const cur = ds === qs ? curD : (() => { const p0 = cfOf(listOf(qs, qq), qs)[0];
        return p0 && qs ? { p: p0, k: '' } : null; })(); /* ô đầu của lưới luôn là ô hàng cha */
      const up = qs.toUpperCase(), live = products.filter(posOk);
      const nq = (c: string) => !!c && (c === up || (/^\d/.test(up) && noBare(c) === up)); /* Mã số gõ bỏ chữ đầu */
      const byNo = (x: Product) => (nq(x.no ?? '') ? [{ p: x, k: null as string | null, u: '' }] : Object.keys(x.variants?.stock ?? {}).filter((k) => nq(noOf(x, k))).map((k) => ({ p: x, k: k as string | null, u: '' })));
      const fb = findBar(live, qs) ?? (up ? live.flatMap(byNo)[0] : undefined);
      const bc = fb?.p ?? live.find((x) => x.code === up || up.startsWith(x.code + '-'));
      const qty = qq ? qq.qty : 1;
      const ps = !fb && !bc ? psnFind(qs, pos.bills, mmNow().bills) : null;
      if (ps) { /* PSD-1 W4: mã phiếu soạn → mở bill chờ + Đối chiếu soạn (bộ gõ tiếng Việt đổi chữ vẫn nhận) · PSD-2: bill ở máy khác → hộp Nhận về máy này */
        const { code, i, r } = ps; cat.setQ(''); big.current = '';
        if (r) { setGrab(r); return; }
        if (i < 0) { pos.toast(mmNow().ok ? `Không tìm thấy bill nào đang mở có phiếu soạn ${code} (đã thanh toán hoặc đã xoá?)` : `Chưa kết nối máy chủ — chỉ tìm được bill trên máy này: không có phiếu soạn ${code}`); return; }
        pos.goBill(i); setTimeout(() => dispatchEvent(new Event('psd-chk')), 60); return;
      }
      if (!fb && !bc && /^PMH[0-9A-Z]{6}$/.test(up)) { /* UD-1 đợt 2: quét phiếu mua hàng → gắn vào bill, có hàng thì mở Thanh toán */
        cat.setQ(''); big.current = '';
        void vcScan(up, pos.bill, pos.toast).then((x) => { if (!x) return; pos.edit((y) => { y.pmh = x; }); if (pos.bill.lines.length) setTimeout(() => dispatchEvent(new Event('pos-pay')), 60); });
        return;
      }
      const dn = !fb && !bc ? docOf(qs) : null; /* MA-1: số phiếu (HD, BG, PG tem khách lấy · LS-1, SC, PN, mã lô…) → mở đúng chỗ */
      if (dn) { const no = docDeny(dn, pos.role === 'nv', pos.pur.rc.map((r) => r.no)); cat.setQ(''); big.current = ''; if (no) pos.toast(no); else docGo(dn, sh && dn.k === 'HD' ? 'ret' : undefined); return; }
      if (fb?.k) { if (kidAdd(fb.p, fb.k, fb.u)) { cat.setQ(''); big.current = ''; setScan({ pid: fb.p.id, k: fb.k, b: pos.bill.id }); } return; }
      if (!bc && cur?.k) { if (kidAdd(cur.p, cur.k)) { cat.setQ(''); big.current = ''; setScan({ pid: cur.p.id, k: cur.k, b: pos.bill.id }); } return; }
      /* Đ3-2 bán theo dải: "b52", "2*b52", "rang b52", "52b" → vào giỏ luôn; trùng / hết hàng → hộp chọn nhanh */
      const bh = bc ? [] : bandHits(qs, live);
      if (bh.length) { cat.setQ(''); big.current = ''; if (bh.length === 1 && !bh[0].pre && (bh[0].p.variants!.stock[bh[0].k] ?? 0) > 0) { bandAdd(bh[0], qty); setScan({ pid: bh[0].p.id, k: bh[0].k, b: pos.bill.id }); } else setBand({ hits: bh, qty }); return; }
      const p = bc ?? cur?.p;
      if (!p || !(qty > 0)) return;
      if (qty >= 1000 && big.current !== q) { big.current = q; pos.toast(`SL ${fmt(qty)} lớn bất thường: bấm Enter lần nữa để thêm`); return; }
      /* RLN-1 C3: gõ tên hàng bán lẻ + Enter (không quét mã, không gõ SL) → khung Chọn lượng, con trỏ ở 1 đơn vị gốc (Enter lần nữa = thêm) */
      const tl = !fb && !bc && !qq && (rlOf(p).length > 0 || (hasAmt(p) && !p.variants)) ? document.querySelector(`[data-pid="${p.id}"]`) : null;
      if (tl) { onAmt(p.id, tl); cat.setQ(''); big.current = ''; return; }
      if (onQuick(p, qty, qq?.unit || (fb?.u && fb.u !== p.saleUnit ? fb.u : ''), qs)) { cat.setQ(''); big.current = ''; setScan({ pid: p.id, k: '', b: pos.bill.id }); }
    };
    const [band, setBand] = useState<{ hits: Hit[]; qty: number } | null>(null);
    const [grab, setGrab] = useState<RBill | null>(null); /* PSD-2 */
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
      const kids = !!c.children?.length, open = kids && (!!catQ.trim() || catOpen.has(c.id));
      const tog = (v = !catOpen.has(c.id)) => { const n = new Set(catOpen); if (v) n.add(c.id); else n.delete(c.id); setCatOpen(n); };
      return (
        <div key={c.id}>
          <CatItem depth={d} on={catSel.has(c.id)} kids={kids} open={open} onTog={() => tog()} onClick={() => { toggleCat(c); if (kids && !catSel.has(c.id)) tog(true); }}>{d === 0 && <Icon className="size-[15px] flex-none" strokeWidth={1.75} />}<span className="min-w-0 [overflow-wrap:anywhere]">{c.name}</span></CatItem>
          {open && c.children!.map((s) => renderCat(s, d + 1))}
        </div>
      );
    };

    const catTree = (
      <aside aria-label="Nhóm hàng" className="overflow-y-auto overflow-x-hidden p-2 border-r border-line bg-surface">
        <div className="flex items-center gap-1 h-7 px-1 mb-1 text-[11.5px] text-muted font-semibold">
          <span className="flex-1">Nhóm hàng</span>
          {catSel.size > 0 && <button className="btn ghost sm !h-6" onClick={() => cat.setCatSel(new Set())}>Bỏ chọn ({catSel.size})</button>}
          <button className="btn ghost ib sm !h-6 lg:hidden" onClick={() => setCatsOpen(false)} aria-label="Đóng nhóm hàng"><X /></button>
          <button className="btn ghost ib sm !h-6 max-lg:hidden" data-testid="cat-min" onClick={() => setCatMin(true)} aria-label="Thu gọn cột nhóm hàng" title="Thu gọn cột nhóm (máy nhớ)"><ChevronLeft /></button>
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
    const tabs = [...(sets.length ? [['all', 'Tất cả ghim'], ...sets.map((s) => [s.id, s.name]), ['allhang', 'Tất cả hàng']] : tdIds.length || kmIds.size ? [['allhang', 'Tất cả hàng']] : []),
      ...(kmIds.size ? [['km', `Có KM (${kmIds.size})`]] : []), ...(tdIds.length ? [['td', `Bán hôm nay (${tdIds.length})`]] : []), ...(hist.length ? [['hist', `Khách từng mua (${hist.length})`]] : [])];
    const sq = qq && String(qq.qty).replace('.', ',') + (qq.unit ? ' ' + qq.unit : '');

    return (
      <section className="@container/pp flex flex-col min-w-0 min-h-0 lg:border-r border-line">
        {/* UX-4: điện thoại hẹp (< 420px): nút 44px chèn hẹp ô tìm → ô tìm một dòng riêng, nút chia đều dòng dưới */}
        <div className="flex flex-wrap gap-2 px-2.5 py-2 max-[419px]:[&>.btn]:flex-1"> {/* MHH-1 kiểm 1280: nút công cụ ép ô tìm còn ~0px → ô tìm giữ ≥ 220px, nút xuống dòng khi thiếu chỗ */}
          <label className="flex-1 min-w-[160px] @[1000px]/pp:min-w-[220px] max-[419px]:min-w-0 max-[419px]:basis-full flex items-center gap-2 h-9 touch-44 px-3 border border-line rounded-lg bg-surface focus-within:outline-3 focus-within:outline-[var(--focus)] focus-within:outline-offset-1">
            <Search className="size-[15px] text-muted flex-none" strokeWidth={1.75} />
            <input ref={searchRef} id="q" value={q} onChange={(e) => { if (scan) setScan(null); cat.setQ(e.target.value); }} autoComplete="off"
              onKeyDown={(e) => {
                if (gq && e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); onGo(gq); cat.setQ(''); return; }
                if (hHits.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || (e.key === 'Enter' && !e.ctrlKey))) { /* KM-2: ↑↓ chọn ô, Enter thêm đúng loại + đơn vị lần trước ("3*keo" = SL 3) */
                  e.preventDefault();
                  if (e.key === 'Enter') { onHist(hHits[hSel], qq?.qty ?? 1); cat.setQ(''); } else cat.setHi((hSel + (e.key === 'ArrowDown' ? 1 : hHits.length - 1)) % hHits.length);
                  return;
                }
                if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && qs && nav.length) { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); }
                if (e.key === 'Enter' && e.shiftKey && cur && mates(cur.p).length > 1) { e.preventDefault(); onLine(cur.p.id); return; } /* Lát P2: thẳng Cả dòng hàng */
                if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); onEnter(e.shiftKey); }
                if (e.key === 'Escape' && q) { e.stopPropagation(); cat.setQ(''); }
              }}
              placeholder="Quét mã / gõ tên, mã SP · 5*keo = thêm SL 5" aria-label="Tìm hàng"
              className="flex-1 min-w-0 border-0 outline-0 bg-transparent text-[13px] touch-in" />
            {q && <button className="btn ghost ib sm !h-6 !w-6" onClick={() => cat.setQ('')} aria-label="Xoá tìm kiếm"><X /></button>}
            <kbd className="hidden lg:inline text-[10px] text-muted border border-line rounded px-1" title="F2 hoặc /: về ô tìm, tô đen chữ cũ để quét ngay">F2 · /</kbd>
            {ph && <ScanBtn className="btn ghost ib !h-8 !w-8 -mr-2" target="#q" onNew={(c) => onNew(c)} items={() => catItems(products.filter(posOk))} />}
          </label>
          {/* QM-1: camera điện thoại = súng quét (mã vào ô tìm + Enter) · QM-1b: không khớp hẳn → gợi ý / gõ tên · mã lạ → Tạo hàng với mã này */}
          {!ph && <ScanBtn className="!h-9" target="#q" onNew={(c) => onNew(c)} items={() => catItems(products.filter(posOk))} />}
          {/* P1: Bảng giá + Giỏ mẫu cạnh ô tìm · P4: So sánh dùng biểu tượng cột (⚖ chỉ còn là Thương lượng) */}
          <button className={`btn add !h-9 flex-none ${offO ? 'opacity-50' : ''}`} aria-disabled={offO || undefined} onClick={() => onNew()} title={offO ? NEED : 'Thêm hàng mới'} aria-label="Hàng mới"><Plus />{ph ? <span><span className="max-[429px]:hidden">Hàng mới</span><span className="min-[430px]:hidden">Mới</span></span> : <span className="hidden md:@[700px]/pp:inline">Hàng mới</span>}</button>
          {!ph && <button className="btn !h-9" data-k="b" onClick={onPrl} title="Bảng giá theo dòng hàng, so các hãng (Alt+B)" aria-label="Bảng giá"><Table2 /><span className="hidden md:@[700px]/pp:inline">Bảng giá</span></button>}
          {/* POS-16 ("đồng ý" 2026-12-07): bật / tắt toàn bộ thông số trên ô (máy nhớ) */}
          <button className={`btn !h-9 max-sm:!h-11 ${shw.fa ? 'pri' : ''}`} data-k="f" data-testid="p-fa" aria-pressed={shw.fa} title="Toàn bộ thông số trên ô hàng (Alt+F, máy nhớ)" aria-label="Thông số"
            onClick={() => { cat.setShw('fa', !shw.fa); pos.toast(`Thông số trên ô: ${shw.fa ? 'bật' : 'tắt'}`); }}><TableProperties /><span className={ph ? 'max-[429px]:sr-only' : 'hidden @[1000px]/pp:inline' /* POS-15: ô tìm ≥ 250px ở 1280 → khung hẹp chỉ biểu tượng */}>Thông số</span></button>
          {/* POS-15 W1 ("đồng ý" 2026-12-06): Giỏ mẫu · Cần mua vào Thêm ▾ (ô tìm rộng ra); nút ẩn giữ phím Alt+K · Alt+Shift+M */}
          {!ph && <button className="sr-only" tabIndex={-1} aria-hidden data-k="k" onClick={onTpl}>Giỏ mẫu</button>}
          {!ph && <button className="sr-only" tabIndex={-1} aria-hidden data-k="Sm" data-kl="Alt+Shift+M" onClick={onCm}>Cần mua</button>}
          {/* PSX-1 ("đồng ý" 2026-11-24): Thêm ▾ = Thêm công (F10) · Hàng gõ tay (Alt+X) · So sánh · Tạo bộ ghim; Vốn (F3) + Hiển thị cùng hàng ô tìm */}
          <Drop testid="p-more" title="Thêm công (F10) · Hàng gõ tay (Alt+X) · So sánh · Tạo bộ ghim" className="btn !h-9" label={<><Plus /><span className={ph ? '' : 'hidden md:@[700px]/pp:inline'}>Thêm ▾</span>{!ph && <span className="md:@[700px]/pp:hidden">▾</span>}</>}>
            <Item k="F10" testid="p-adhoc" onClick={() => onAdhoc()}><Wrench />Thêm công</Item>
            <Item k="Alt+X" testid="p-go" onClick={() => onGo()}><PenLine />Hàng gõ tay (không trừ kho)</Item>
            {ph && <Item testid="p-prl" onClick={onPrl}><Table2 />Bảng giá</Item>}
            <Item k={ph ? undefined : 'Alt+K'} testid="p-tpl" onClick={onTpl}><ShoppingBasket />Giỏ mẫu</Item><Item k={ph ? undefined : 'Alt+Shift+M'} testid="p-cm" onClick={onCm}><ClipboardPlus />Cần mua</Item>
            {ph && pos.canEye && <Item testid="p-cost" onClick={pos.toggleCost}>{pos.costOn ? <EyeOff /> : <Eye />}{pos.costOn ? 'Ẩn vốn / lãi' : 'Xem vốn / lãi'}</Item>}
            {ph && imgOk && <Item testid="p-big-m" onClick={() => cat.setShw('big', !shw.big)}><Image />{bigOn ? 'Tắt ảnh lớn' : 'Ảnh lớn'}</Item>}
            <Item testid="p-cmp" onClick={() => cmpOpen()}><Columns3 />So sánh hàng</Item>
            {pos.canCost && <Item testid="pin-add" onClick={async () => { const n = await askTxt('Tên bộ ghim mới', '', { d: 'VD: Tết, Mùa khô.', ok: 'Tạo bộ ghim' }); if (!n) return; const id = 's' + Date.now(); pinned.push({ id, name: n, enabled: true, items: [], from: '', to: '', lunar: false }); cat.setTab(id); pos.toast(`Đã tạo bộ ghim "${n}" · chuột phải / chạm giữ ô hàng → Ghim`); }}><Pin />Tạo bộ ghim</Item>}
          </Drop>
          {pos.canEye && (!ph || pos.costOn) && <button className={`btn !h-9 ${pos.costOn ? 'pri' : ''}`} aria-label="Xem vốn lãi" aria-pressed={pos.costLock} title="Xem vốn / lãi (bấm để khoá, giữ F3 để xem tạm)" onClick={pos.toggleCost}>{pos.costOn ? <EyeOff /> : <Eye />}<span className="hidden @[1000px]/pp:inline">Vốn</span><span className="hidden @[1000px]/pp:inline">&nbsp;F3</span></button>}
          {imgOk && (!ph || bigOn) && <button id="p-big" className={`btn !h-9 ${bigOn ? 'pri' : ''}`} aria-pressed={bigOn} title="Ảnh lớn cho kết quả tìm (máy nhớ)" onClick={() => cat.setShw('big', !shw.big)}><Image /><span>Ảnh lớn</span></button>}
          <button className="btn !h-9 lg:hidden" onClick={() => setCatsOpen(true)}><ListFilter aria-hidden /><span className="max-[359px]:sr-only">Nhóm</span>{catSel.size > 0 && <span>{catSel.size}</span>}</button>
          <div className="flex-none sticky right-0 z-20 bg-surface">
            <Drop right testid="dsp" title="Cỡ ô · hàng trong giỏ lên đầu · vốn chữ / số" label={<><SlidersHorizontal aria-label="Hiển thị" /><span className="hidden @[1000px]/pp:inline">Hiển thị</span></>}>
              <span className="px-2.5 pt-1 text-[11.5px] text-muted">Kiểu ô hàng (nhớ theo người dùng){!kvOf() && <b className="text-fg" data-testid="dsp-kv-tc"> · Tuỳ chỉnh</b>}</span>
              <span className="flex gap-1 px-2 py-1" role="radiogroup" aria-label="Kiểu ô hàng" data-testid="dsp-kv">
                {(Object.keys(KV) as Kv[]).map((k) => (
                  <button key={k} role="radio" data-v={k} aria-checked={kvOf() === k} title={k === 'tn' ? 'Bán nhanh, ô gọn' : k === 'chu' ? 'Bán + theo dõi giá: tên phụ, thông số, bán hôm nay, ngày đổi giá' : 'Soạn / kiểm: ảnh luôn, toàn bộ thông số'}
                    className={`btn sm flex-1 max-sm:min-h-11 whitespace-nowrap ${kvOf() === k ? 'pri' : ''}`} onClick={() => cat.setKv(k)}>{KVN[k]}</button>))}
              </span>
              <span className="px-2.5 pt-1 text-[11.5px] text-muted">Cỡ ô hàng (nhớ theo quầy)</span>
              <span className="flex gap-1 px-2 py-1" role="radiogroup" aria-label="Cỡ ô hàng" data-testid="dens">
                {([['gon', 'Gọn'], ['vua', 'Vừa'], ['rong', 'Rộng']] as const).map(([k, n]) => (
                  <button key={k} role="radio" aria-checked={cat.dens === k} className={`btn sm flex-1 ${cat.dens === k ? 'pri' : ''}`} onClick={() => cat.setDens(k)}>{n}</button>))}
              </span>
              <span className="px-2.5 pt-1 text-[11.5px] text-muted">Ảnh lớn (ô thẻ ảnh, chữ to)</span>
              <span className="flex gap-1 px-2 py-1" role="radiogroup" aria-label="Ảnh lớn" data-testid="dsp-img">
                {([['off', 'Tắt'], ['tim', 'Khi tìm'], ['all', 'Luôn']] as const).map(([k, n]) => (
                  <button key={k} role="radio" data-v={k} aria-checked={shw.img === k} className={`btn sm flex-1 ${shw.img === k ? 'pri' : ''}`} onClick={() => cat.setShw('img', k)}>{n}</button>))}
              </span>
              <span className="px-2.5 pt-1 text-[11.5px] text-muted">Giá bán lẻ trên ô (cỡ có sẵn · lượng nhanh · nguyên)</span>
              <span className="flex gap-1 px-2 py-1" role="radiogroup" aria-label="Giá bán lẻ trên ô" data-testid="dsp-rl">
                {([['auto', 'Tự động'], ['on', 'Luôn'], ['off', 'Tắt']] as const).map(([k, n]) => (
                  <button key={k} role="radio" data-v={k} aria-checked={shw.rl === k} title={k === 'auto' ? 'Hiện khi đang tìm hoặc lọc nhóm' : undefined} className={`btn sm flex-1 max-sm:min-h-11 ${shw.rl === k ? 'pri' : ''}`} onClick={() => cat.setShw('rl', k)}>{n}</button>))}
              </span>
              <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer" title="Hàng nhiều loại: chip loại hay bán trên ô (bấm = thêm vào giỏ)">Chip loại hay bán
                <select id="dsp-ch" className="fld !h-8 !w-auto ml-auto" value={shw.ch} onChange={(e) => cat.setShw('ch', +e.target.value)}>{[0, 2, 3, 4, 6, 8].map((n) => <option key={n} value={n}>{n ? n : 'Tắt'}</option>)}</select></label>
              <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={shw.g} onChange={() => cat.setShw('g', !shw.g)} data-testid="dsp-g" />Hiện ô hàng khi chưa gõ tìm</label>
              <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={cartFirst} onChange={() => cat.setCartFirst(!cartFirst)} data-testid="dsp-cf" />Hàng trong giỏ lên đầu lưới</label>
              <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={shw.vb} onChange={() => cat.setShw('vb', !shw.vb)} data-testid="dsp-vb" />Giá vừa bán cho khách mua nhanh</label>
              <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={shw.hn} onChange={() => cat.setShw('hn', !shw.hn)} data-testid="dsp-hn" />Số bán hôm nay trên ô hàng</label>
              <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={shw.al} onChange={() => cat.setShw('al', !shw.al)} data-testid="dsp-al" />Tên phụ trên ô hàng</label>
              <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={shw.ts} onChange={() => cat.setShw('ts', !shw.ts)} data-testid="dsp-ts" />Thông số chính trên ô hàng</label>
              <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={shw.fa} onChange={() => cat.setShw('fa', !shw.fa)} data-testid="dsp-fa" />Toàn bộ thông số trên ô hàng{!ph && <kbd className="ml-auto num text-[10.5px] text-muted border border-line rounded px-1">Alt+F</kbd>}</label>
              <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={shw.nt} onChange={() => cat.setShw('nt', !shw.nt)} data-testid="dsp-nt" />Ghi chú của khách đang chọn trên ô hàng</label>
              {pos.role !== 'nv' && <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={shw.pd} onChange={() => cat.setShw('pd', !shw.pd)} data-testid="dsp-pd" />Ngày đổi giá lẻ trên ô hàng</label>}
              {pos.canCost && <label className="flex items-center gap-2 min-h-10 px-2.5 cursor-pointer"><input type="checkbox" checked={pos.ccNum} onChange={pos.toggleCC} data-testid="dsp-cc" />Vốn hiện dạng số <kbd className="ml-auto num text-[10.5px] text-muted border border-line rounded px-1">Alt+V</kbd></label>}
            </Drop>
          </div>
        </div>

        {tabs.length > 0 && <div className="flex items-center gap-1 px-2.5 border-b border-line overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Bộ ghim">
          {tabs.map(([id, name]) => (
            <button key={id} role="tab" aria-selected={tab === id} data-k={id === 'hist' ? 'h' : undefined} data-hard={id === 'hist' || undefined} title={id === 'hist' ? 'Hàng khách này từng mua · Alt+H bật/tắt' : undefined}
              onClick={() => { if (id === 'hist') cat.toggleHist(true); else cat.setTab(id); cat.setQ(''); }}
              data-tab={id} className={`inline-flex items-center gap-1 h-8 touch-44 px-3 border-b-2 text-[12.5px] whitespace-nowrap cursor-pointer ${tab === id && (!q || id === 'td') ? 'border-primary text-fg font-semibold' : 'border-transparent text-muted font-medium hover:text-fg'}`}>
              {id === 'hist' && <History className="size-3.5" />}{name}</button>
          ))}
          {tdOn && <span className="ml-auto flex-none inline-flex items-center gap-1 text-[11.5px] text-muted" role="radiogroup" aria-label="Xếp hàng bán hôm nay">Xếp
            {([['t', 'Vừa bán'], ['q', 'Bán nhiều']] as const).map(([k, n]) => <button key={k} role="radio" aria-checked={tdSort === k} data-tds={k} className={`btn sm !h-7 ${tdSort === k ? 'pri' : ''}`} onClick={() => setTdSort(k)}>{n}</button>)}</span>}
        </div>}

        <div className={`relative flex-1 min-h-0 grid ${catMin ? 'lg:grid-cols-[40px_minmax(0,1fr)]' : 'lg:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[224px_minmax(0,1fr)]'}`}>
          <div className="hidden lg:contents">{catMin
            ? <button data-testid="cat-slim" className="flex flex-col items-center gap-1.5 pt-2.5 border-r border-line bg-surface hover:bg-surface-2 cursor-pointer text-[12.5px] font-semibold text-muted hover:text-fg"
              onClick={() => setCatMin(false)} aria-label={'Mở cột nhóm hàng' + (catSel.size ? `, đang lọc ${catSel.size} nhóm` : '')} title="Mở cột nhóm hàng">
              <ListFilter className="size-4" /><span className="[writing-mode:vertical-rl]">Nhóm hàng</span>{catSel.size > 0 && <b className="num rounded-full bg-primary text-primary-fg text-[10.5px] min-w-[18px] px-1">{catSel.size}</b>}</button>
            : catTree}</div>
          {catsOpen && <div className="lg:hidden absolute inset-y-0 left-0 z-10 w-[240px] max-w-[80%] flex shadow-[var(--sh-lg)] [&>aside]:flex-1">{catTree}</div>}

          <div className="overflow-auto p-2.5">
            {docQ && !histOn && <DocHit key={docQ.no} d={docQ} onDone={() => cat.setQ('')} />}
            {scan && !q && scan.b === pos.bill.id && pos.bill.lines.length > 0 && (() => { /* người dùng 2026-12-02: thanh toán xong (giỏ trống) / đổi bill → ẩn, chờ lượt quét sau */ let p: Product; try { p = byId(scan.pid); } catch { return null; } const ms = kemOf(p.id, true), nm = p.name + (scan.k ? ' ' + vn(p, scan.k) : '');
              /* PKH-2 W2: món vừa quét (ô đầy đủ như lưới) + hàng đi kèm · ô tìm vẫn trống để quét tiếp · × / gõ chữ khác → ẩn */
              return <section className="mb-2.5 rounded-lg border-2 border-fg bg-surface-2 p-2" aria-label="Vừa quét" data-testid="scan-strip">
                <div className="flex items-start gap-2 mb-1.5 text-[12.5px]"><span className="flex-1 min-w-0 [overflow-wrap:anywhere]"><b>Vừa quét:</b> {nm}{ms.length ? <span className="text-muted"> · {ms.length} hàng đi kèm</span> : ''}</span>
                  <button className="btn ghost ib sm !h-7 !w-7 touch-44 flex-none" aria-label="Ẩn dải Vừa quét" data-testid="scan-x" onClick={() => setScan(null)}><X /></button></div>
                <div className={gridCls} style={{ '--tw': TW[cat.dens] + 'px' } as React.CSSProperties}>
                  {scan.k && <KidTile p={p} k={scan.k} q="" hl onAdd={() => kidAdd(p, scan.k)} onInfo={onInfo} />}
                  <Tile p={p} hl={!scan.k} bought={lastBuy.get(p.id)} sold={sold} td={tdOn} cq="" onTap={onTap} onMulti={onMulti} onCut={onCut} onNego={onNego} onAmt={onAmt} onInfo={onInfo} onAk={onAk} onLine={onLine} onMenu={(x, y, ex, u) => setMenu({ p, x, y, ex, u })} chips onKid={(k) => kidAdd(p, k)} big={false} />
                  {ms.map((m) => (m.v && m.p.variants?.stock[m.v] != null ? <KidTile key={m.l.id} p={m.p} k={m.v} q="" hl={false} onAdd={() => kidAdd(m.p, m.v)} onInfo={onInfo} />
                    : <Tile key={m.l.id} p={m.p} hl={false} bought={lastBuy.get(m.p.id)} sold={sold} td={tdOn} cq="" onTap={onTap} onMulti={onMulti} onCut={onCut} onNego={onNego} onAmt={onAmt} onInfo={onInfo} onAk={onAk} onLine={onLine} onMenu={(x, y, ex, u) => setMenu({ p: m.p, x, y, ex, u })} chips onKid={(k) => kidAdd(m.p, k)} big={false} />))}
                </div></section>; })()}
            {(q || undo || histOn) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted mb-2" data-testid="crumbs">
                {histOn ? <span>{hist.length} hàng {pos.bill.cust.name} từng mua · chạm để thêm đúng loại + đơn vị lần trước</span>
                  : hHits.length ? <span data-testid="h-find">Tìm "{qs}" trong {hist.length} hàng {pos.bill.cust.name} từng mua: <b className="text-fg">{hHits.length} kết quả</b> · <b className="text-fg">Enter thêm ô viền đậm</b>, ↑↓ chọn ô khác
                    <button className="btn sm ml-1.5" id="b-hall" onClick={() => cat.setHAll(true)}>Tìm trong tất cả hàng</button></span>
                  : qq && !qs ? <span><b className="text-fg">SL {sq}</b>: gõ tên / mã hoặc quét mã vạch rồi Enter</span>
                  : tSet && tN ? <span data-testid="t-find">Tìm "{qs}" trong {tName}: <b className="text-fg">{tN} kết quả</b> · Tất cả hàng có <b className="text-fg">{allN}</b>
                    <button className="btn sm ml-1.5 max-sm:min-h-11" id="t-all" data-k="w" onClick={() => cat.setHAll(true)}>Tìm trong tất cả hàng<K>Alt+W</K></button> · <b className="text-fg">Enter thêm ô viền đậm</b></span>
                  : q ? <span>{hMiss && <><b className="text-fg" data-testid="h-miss">Khách chưa mua "{qs}"</b>, kết quả từ tất cả hàng · </>}{tSet && !tN && <><b className="text-fg" data-testid="t-miss">Không có "{qs}" trong {tName}</b>, kết quả từ tất cả hàng · </>}
                    {(kmOn || tdOn) && cat.hAll && qs && <button className="btn sm mr-1.5 max-sm:min-h-11" id="t-back" onClick={() => cat.setHAll(false)}>Về {tName}</button>}{qq && <b className="text-fg">SL {sq} · </b>}{szq.sz.length > 0 && <b className="text-fg" data-testid="sz-hint">Kích thước: {szq.sz.map((x) => qTxt(x.q, szNames)).join(' · ')} · </b>}Tìm "{qs}"{pinK && <b className="text-fg" data-testid="pin-all"> trong tất cả hàng (không chỉ bộ ghim)</b>}: {shown.length} kết quả{catSel.size > 0 && <span data-testid="cat-pri"> · {inG} trong nhóm đã chọn lên đầu</span>}{szNo > 0 && <span data-testid="sz-no"> · {szNo} hàng cùng tìm chưa có kích thước</span>}
                    {qs && shown.length > 0 && <button className="btn sm ml-1.5 !h-auto min-h-7 whitespace-normal text-left" id="p-ask2" data-k="c" title="Khách hỏi món chưa có trong kết quả (Alt+C)"
                      onClick={() => openAsk({ kind: 't', name: qs })}>Không có món khách cần? Ghi khách hỏi «{qs}»<K>Alt+C</K></button>}{shown.length > 0 && <> · <b className="text-fg">Enter thêm ô viền đậm</b>, ↑↓ chọn ô khác</>}</span> : null}
                {undo && <button className="btn sm" title="Ctrl+Z" onClick={onUndo} data-testid="undo"><Undo2 />Hoàn tác: {undo.t}</button>}
                {(histOn || hHits.length > 0) && <>
                  <button className="btn sm" id="b-hsup" title="Bảng Hỗ trợ giá, chế độ hàng khách từng mua" onClick={() => onSup(0)}><BadgeDollarSign />Hỗ trợ giá<K>Alt+S</K></button>
                  <span className="inline-flex" role="radiogroup" aria-label="Sắp xếp">{([['recent', 'Gần nhất'], ['most', 'Mua nhiều nhất']] as const).map(([k, n]) => (
                    <button key={k} role="radio" aria-checked={cat.histSort === k} className={`btn sm ${cat.histSort === k ? 'pri' : ''}`} onClick={() => cat.setHistSort(k)}>{n}</button>))}</span>
                </>}
              </div>
            )}
            {gq ? (
              <div className="max-w-md mx-auto my-6 rounded-lg border border-primary bg-primary/5 px-3 py-2.5 text-[13px] min-w-0" data-testid="go-pv" role="status">
                <div className="text-[11.5px] text-muted">Hàng gõ tay · không trừ kho</div>
                <div className="font-semibold [overflow-wrap:anywhere]">{gq.name || GO_NAME}</div>
                <div className="num">{String(gq.qty).replace('.', ',')} × {fmt(gq.price)}đ = <b>{fmt(Math.round(gq.qty * gq.price))}đ</b></div>
                <div className="flex flex-wrap gap-2 mt-2"><button className="btn sm pri" onClick={() => { onGo(gq); cat.setQ(''); }}>Thêm vào giỏ<K>Enter</K></button>
                  <button className="btn sm" onClick={() => { onGo({ ...gq, open: true }); cat.setQ(''); }}>Sửa đơn vị…</button></div>
              </div>
            ) : histOn || hHits.length ? (
              <div className={gridCls} data-dens={cat.dens} data-testid="hgrid" style={{ '--tw': TW[cat.dens] + 'px' } as React.CSSProperties}>
                {(histOn ? hist : hHits).map((x, i) => <HistTile key={x.k} x={x} hl={!histOn && i === hSel} onAdd={() => { onHist(x); if (!histOn) cat.setQ(''); }} />)}
              </div>
            ) : qq && !qs ? null : gOff ? (
              <div className="text-center text-muted py-10 px-2" data-testid="g-off" role="status">
                <b className="text-fg">Ô hàng đang ẩn</b>
                <div className="mt-1 text-[12.5px]">Gõ tên, mã hoặc quét mã vạch để hiện hàng khớp · chọn nhóm hàng để xem cả nhóm</div>
                <button className="btn sm mt-3" onClick={() => cat.setShw('g', true)}>Hiện lại ô hàng</button>
              </div>
            ) : !shown.length ? (
              <div className="text-center text-muted py-10">
                <b className="text-fg [overflow-wrap:anywhere]">Không tìm thấy "{qs}"</b>
                <div className="flex gap-2 justify-center flex-wrap mt-3">
                  <button className="btn max-w-full !whitespace-normal !h-auto min-h-9 [overflow-wrap:anywhere]" id="p-ask" data-k="c" onClick={() => openAsk({ kind: 't', name: (qtyQ(cat.q) ?? { q: cat.q }).q.trim() })}>Ghi khách hỏi «{qs}»<K>Alt+C</K></button>
                  <button className="btn pri" onClick={() => onNew((qtyQ(cat.q) ?? { q: cat.q }).q.trim())}><Plus />Tạo hàng mới</button>
                  <button className="btn max-w-full !whitespace-normal !h-auto min-h-9 [overflow-wrap:anywhere]" id="p-adhoc2" onClick={() => onAdhoc((qtyQ(cat.q) ?? { q: cat.q }).q.trim())}><Wrench />Thêm công «{qs}»<K>F10</K></button>
                  <button className="btn max-w-full !whitespace-normal !h-auto min-h-9 [overflow-wrap:anywhere]" id="p-go2" onClick={() => onGo({ name: qs, qty: qq?.qty ?? 1 })}><PenLine />Bán gõ tay «{qs}»</button>
                  <button className="btn ghost" onClick={() => cat.setQ('')}>Xoá tìm kiếm</button>
                </div>
              </div>
            ) : (
              <div className={bigOn ? gridCls.replace('max-sm:grid-cols-2', 'max-sm:grid-cols-1') : gridCls} data-testid="grid" data-dens={cat.dens} data-big={bigOn || undefined} style={{ '--tw': (bigOn ? Math.max(220, TW[cat.dens]) : TW[cat.dens]) + 'px' } as React.CSSProperties}>
                {grow.up > 0 && <button className="btn ghost col-span-full" data-testid="grow-up" onClick={grow.addUp}>↑ Xem {grow.up} hàng phía trên</button>}
                {shown.slice(grow.s, grow.n).map((p) => { const x = kids(p), pv = !ds && p.variants ? pinK?.vk.get(p.id) : null;
                  if (pv) return <Fragment key={p.id}>{pv.map((k) => <KidTile key={k} p={p} k={k} q="" hl={false} onAdd={() => kidAdd(p, k)} onInfo={onInfo} />)}</Fragment>; /* BG-1 Q1 a */
                  return <Fragment key={p.id}><Tile p={p} pin={!!pinSet?.has(p.id)} hl={p === hiP} bought={lastBuy.get(p.id)} sold={sold} td={tdOn} cq={(qtyQ(cat.q)?.q ?? cat.q).trim()} onTap={onTap} onMulti={onMulti} onCut={onCut} onNego={onNego} onAmt={onAmt} onInfo={onInfo} onAk={onAk} onLine={onLine} onMenu={(x, y, ex, u) => setMenu({ p, x, y, ex, u })} chips={!x} onKid={(k) => kidAdd(p, k)} big={bigOn} rl={rlOn ? (cat.dens === 'gon' ? 1 : 3) : 0} />
                    {x && x.ks.slice(0, 12).map((k) => <KidTile key={k} p={p} k={k} q={x.q} cq={(qtyQ(cat.q)?.q ?? cat.q).trim()} hl={cur?.p === p && cur.k === k} onAdd={() => kidAdd(p, k)} onInfo={onInfo} />)}
                    {x && x.ks.length > 12 && <button className="rounded-lg border border-dashed border-line p-2 text-[12px] cursor-pointer hover:border-muted" data-testid="kid-more" onClick={() => onMulti(p.id, x.q, qq?.qty)}>
                      <b>+{x.ks.length - 12} loại</b><span className="block text-muted text-[11px]">mở hộp chọn loại đã lọc "{x.q}"</span></button>}</Fragment>; })}
                {grow.more && <button ref={grow.ref} className="btn ghost col-span-full" data-testid="grow-more" onClick={grow.add}>Xem thêm · còn {grow.left} hàng</button>}
              </div>
            )}
            {nccHits.length > 0 && !gq && <section className="mt-3" aria-label="Chưa bán, NCC có" data-testid="ncc-hits"><div className="text-[11.5px] text-muted mb-1">Chưa bán · NCC có: bấm để ghi khách hỏi</div>
              <div className={gridCls} style={{ '--tw': TW[cat.dens] + 'px' } as React.CSSProperties}>{nccHits.map(({ p, k }) => { const qt = pos.pur.quotes.find((x) => x.pid === p.id && (!k || (x.vid ?? null) === k)), sn = qt ? sup(pos.pur, qt.sid)?.name : '', nm = k ? `${p.name} ${vn(p, k)}` : p.name;
                return <button key={p.id + '|' + (k ?? '')} type="button" className="text-left rounded-lg border border-dashed border-line bg-surface-2 text-muted p-2 text-[12px] cursor-pointer hover:border-muted min-h-11" data-ncc={p.id} data-vid={k}
                  aria-label={`${nm}: chưa bán, ghi khách hỏi`} onClick={() => openAsk(k ? { kind: 'n', pid: p.id, vk: k, name: vn(p, k) } : { kind: 'n', pid: p.id, name: p.name })}>
                  <b className="block text-fg [overflow-wrap:anywhere]">{nm}</b><span className="tag mt-0.5 !h-auto whitespace-normal">Chưa bán{sn ? ' · NCC: ' + sn : ''}</span><span className="block mt-0.5">bấm = Ghi khách hỏi</span></button>; })}</div></section>}
          </div>
        </div>
        {grab && <PsGrab x={grab} onClose={() => setGrab(null)} onDone={() => { setGrab(null); setTimeout(() => dispatchEvent(new Event('psd-chk')), 60); }} />}
        {band && <BandModal {...band} g={groupOf(pos.bill)} onPick={(h) => bandAdd(h, band.qty)} onClose={() => setBand(null)} />}
        {menu && <TileMenu {...menu} onClose={() => setMenu(null)} acts={[...(menu.ex ?? []),
          [Info, 'Thông tin · ảnh', () => onInfo(menu.p.id), 'Alt+I'], [Scale, 'Thương lượng giá', () => onNego(menu.p, menu.u)],
          ...(!menu.p.svc && !isVirt(menu.p) ? [[GitCompare, cmpIn.has(menu.p.id) ? 'Bỏ khỏi so sánh' : 'Thêm vào so sánh', () => cmpTog(menu.p, pos.toast), 'Alt+Shift+S'] as Act] : []),
          ...(pos.canCost ? [[Pin, 'Ghim vào bộ ghim…', () => onPin(menu.p.id)] as Act] : []),
          ...(menu.p.cb?.pack && !MOCK && pos.can('sx') ? [[Package, jobOf(menu.p)[0] + '…', () => setPk(menu.p.id)] as Act] : []), /* SX-1 W2 */
          ...(pos.bill.lines.some((l) => l.pid === menu.p.id) ? [[Minus, `Bớt 1 trong giỏ${menu.p.variants || menu.p.units.length > 1 ? ' (mở chọn loại)' : ''}`, () => (menu.p.variants || menu.p.units.length > 1 ? onMulti(menu.p.id) : pos.tileDec(menu.p.id))] as Act] : []),
        ]} />}
        {pk && <PackBox id={pk} mode="d" mgr={pos.role !== 'nv'} onClose={() => setPk(null)} onDone={(no) => { setPk(null); pos.toast(`${no} · đã ${jobOf(byId(pk))[1].toLowerCase()}`); }} />}
      </section>
    );
  },
);

/* H7 / H8: gõ / quét đủ mã vạch hoặc Mã số của một loại → đúng loại đó */
const exK = (p: Product, qs: string) => (p.variants ? Object.keys(p.variants.stock).filter((k) => noOf(p, k) === qs.toUpperCase() || barsOf(p, k).some((b) => b.c.toUpperCase() === qs.toUpperCase())) : []);
/* Lát P · P-5: từ gõ trùng đúng giá trị thuộc tính của một loại (4 ≠ 14) → các loại khớp mọi từ đó; không có từ nào là giá trị loại → null (chỉ hàng cha) */
function kidHits(p: Product, qs: string) {
  const r = kidHits0(p, qs); if (!r) return r;
  const ks = r.ks.filter((k) => vOn(p, k)); /* HHG-1 W3: loại ngừng / chưa bán không có ô ở POS */
  return ks.length ? { ...r, ks } : null;
}
function kidHits0(p: Product, qs: string) {
  if (!p.variants) return null;
  { /* người dùng 2026-12-06: gõ đủ mã SP / Mã số của hàng (30820) → mọi loại; gõ thêm "-02" → loại có mã bắt đầu như vậy (30820-02) */
    const Q = qs.trim().toUpperCase(), cs = (k: string) => [skuOf(p, k), noOf(p, k)].map((c) => c.toUpperCase());
    if (!/\s/.test(Q) && [p.code, p.no, noBare(p.no ?? '')].some((b) => b && Q.startsWith(b.toUpperCase()))) { const ks = natural(Object.keys(p.variants.stock)).filter((k) => cs(k).some((c) => noStarts(c, Q))); if (ks.length) return { ks, q: '' }; } }
  { const { sz } = splitQ(qs); /* Kích thước: ô từng loại có kích thước riêng khớp (cả hàng cùng một kích thước thì không tách) */
    if (sz.length) { const all = natural(Object.keys(p.variants.stock)), ks = all.filter((k) => { const v = szOf(p, k), vs = v?.length ? [v] : szIn(vn(p, k)); return sz.every((s) => vs.some((x) => szOk(x, s.q))); }); /* TK-1: loại chưa khai → cụm kích thước trong tên loại */ return ks.length && ks.length < all.length ? { ks, q: '' } : null; } }
  { const bh = bandHits(qs, [p]); if (bh.length) return { ks: bh.map((x) => x.k), q: '' }; }
  { const ex = natural(exK(p, qs)); if (ex.length) return { ks: ex, q: qs }; }
  const ks = natural(Object.keys(p.variants.stock)), toks = specToks(qs);
  /* O-1: từ số chưa khớp đúng loại nào thì khớp đầu số ("b 5" → B50…B59) */
  const vt = toks.filter((t) => ks.some((k) => specHit(p, k, t)) || ks.some((k) => specPre(p, k, t)));
  const tk = () => { const r = tsKids(p, qs); return r ? { ks: natural(r), q: '' } : null; }; /* TS-2 W2: thông số / quy cách riêng loại khớp → tách ô loại */
  if (!vt.length) return tk();
  const hit = preFilter(ks, vt, (k, t) => specHit(p, k, t), (k, t) => specPre(p, k, t)).list;
  return hit.length ? { ks: hit, q: vt.join(' ') } : tk();
}
/* POS-16 (wireframe pos-16.html): khối thông số giữa tên và giá — máy tính 2 cột Nhãn | Giá trị (8 dòng), điện thoại nối liền (4 trường) + "+n trường";
   ô cha nhiều loại: "Riêng từng loại" (6 / điện thoại 2) + "+n loại" · đang tìm: chữ khớp gạch dưới, loại khớp lên đầu */
const uln = (v: string, ts: string[]): ReactNode => { const nv = norm(v); if (nv.length === v.length) for (const t of ts) { const i = nv.indexOf(t); if (i >= 0) return <>{v.slice(0, i)}<u className="font-semibold">{v.slice(i, i + t.length)}</u>{v.slice(i + t.length)}</>; } return v; };
function TsBlock({ p, vid, cq = '', onMore, onKinds }: { p: Product; vid?: string; cq?: string; onMore: () => void; onKinds?: () => void }) {
  const all = tsAll(p, vid), base = norm(`${p.name} ${p.code}`), ts = cq ? tokens(cq).filter((t) => !base.includes(t)) : [];
  const hit = (s: string) => ts.some((t) => norm(s).includes(t)), ow = vid ? [] : tsOwn(p), ks = ts.length ? [...ow].sort((a, b) => +hit(b[1]) - +hit(a[1])) : ow;
  if (!all.length && !ks.length) return null;
  const more = (n: number, t: string, cls: string, f: () => void) => n > 0 && <button type="button" className={`hit underline text-fg cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-primary ${cls}`}
    data-testid="t-tsn" onClick={(e) => { e.stopPropagation(); f(); }} onKeyDown={(e) => e.stopPropagation()}>+{n} {t}</button>;
  const rows = (xs: [string, string][], n: number, m: number) => xs.slice(0, n).map(([l, v], i) => <Fragment key={l}>
    <span className={`text-muted sm:truncate sm:max-w-[9em] ${i >= m ? 'max-sm:hidden' : ''}`} title={l}>{i > 0 && <span className="sm:hidden"> · </span>}{l}</span>
    <span className={`text-fg sm:truncate ${i >= m ? 'max-sm:hidden' : ''}`} title={`${l}: ${v}`}><span className="sm:hidden"> </span>{uln(v, ts)}</span></Fragment>);
  const G = 'sm:grid sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-2 max-sm:line-clamp-4 [overflow-wrap:anywhere]';
  return <div className="my-1 rounded-[4px] bg-primary/5 px-1.5 py-1 text-[11px] leading-[1.45] min-w-0" data-testid="t-tsa">
    {all.length > 0 && <div className={G}>{rows(all, 8, 4)}</div>}
    {more(all.length - 8, 'trường', 'max-sm:hidden', onMore)}{more(all.length - 4, 'trường', 'sm:hidden', onMore)}
    {ks.length > 0 && <><div className="font-semibold text-fg mt-0.5" data-testid="t-tsk">Riêng từng loại</div>
      <div className={G}>{rows(ks.map(([k, v]) => [vn(p, k), v]), 6, 2)}</div>
      {onKinds && <>{more(ks.length - 6, 'loại', 'max-sm:hidden', onKinds)}{more(ks.length - 2, 'loại', 'sm:hidden', onKinds)}</>}</>}
  </div>;
}
/* TS-2 W1: dòng khớp thông số trên ô — "Thông số: Nhãn giá trị" (điện thoại bỏ "Thông số:") · ngoài mẫu theo nhãn của nó · quy cách */
function TsLine({ h }: { h: TsHit }) {
  const t = `${h.kind === 'ts' ? 'Thông số: ' + h.lb + ' ' : h.lb + ': '}${h.a}${h.b}${h.c}`;
  return <span className="truncate" data-testid="t-ts" data-k={h.kind} title={t}>
    {h.kind === 'ts' ? <><span className="max-sm:hidden">Thông số: </span>{h.lb} </> : <>{h.lb}: </>}{h.a}<b className="text-fg underline">{h.b}</b>{h.c}</span>;
}
/* Kích thước trên ô (không in): khung gạch, kèm đơn vị của khuôn nhóm */
export function SzTag({ p, v }: { p: Product; v: number[] }) {
  const u = khuonOf(p.cat).k?.u;
  return <span data-sz className="inline-block mt-0.5 px-1 rounded border border-dashed border-muted text-[11px] num text-fg/80 leading-[16px]" title="Kích thước (không in)">{fmtSz(v)}{u ? ' ' + u : ''}</span>;
}
/* ô hàng con: nhãn tên loại, giá theo nhóm, tồn; bấm = vào giỏ luôn; giữ F3 có vốn / lãi của đúng loại (B1)
   POS-15 (người dùng 2026-12-06 "làm tiếp ô loại"): cùng 4 vùng với ô hàng — nhãn loại + ×SL góc · tên · 1 dòng thông số · giá /đv trái, tồn phải neo đáy */
function KidTile({ p, k, q, hl, onAdd, cq = '', onInfo }: { p: Product; k: string; q: string; hl: boolean; onAdd: () => void; cq?: string; onInfo?: (pid: string, vid: string, focus: 'ts') => void }) {
  const pos = usePos(), g = groupOf(pos.bill), s = p.variants!.stock[k], ok = s > 0 || settings.allowNegative, u = suOf(p, k);
  const sell = calc({ pid: p.id, vid: k, unit: u, qty: 1, override: null }, g).unitPrice, ls = pos.bill.lines.filter((l) => l.pid === p.id && l.vid === k), inb = ls.length > 0;
  const qty = Math.round(ls.reduce((t, l) => t + l.qty, 0) * 1000) / 1000, low = s > 0 && lowV(p, k);
  /* VL-1 (người dùng 2026-12-15 "hộp có rồi, ô con chưa có"): ô con của loại hiện Hôm nay / Vừa bán / n giá / Giá đổi như ô hàng, theo menu Hiển thị */
  const vi = vInfo(shw, soldMemo(pos.hist, pos.rets), p, k, g, pos.bill.cust.type === 'walk', pos.role === 'nv'), [lvT, setLvT] = useState<Today | null>(null);
  return <div role="button" tabIndex={0} data-testid="kid" data-pid={p.id} data-vid={k} data-hl={hl || undefined} data-prio={prioOn(p, k) || undefined} title={`Bấm: thêm thẳng vào giỏ ${p.name} ${vn(p, k)}${prioOn(p, k) ? ' · ' + PRIO_TIP : ''}`}
    onClick={onAdd} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onAdd(); }}
    className={`@container relative flex flex-col gap-y-1 min-h-[96px] rounded-lg cursor-pointer bg-surface-2 transition-colors ${inb ? 'border-2 border-primary p-[7px]' : 'border border-dashed border-line p-2 hover:border-muted'} ${hl ? 'ring-[3px] ring-primary' : ''} ${ok ? '' : 'opacity-60'}`}>
    {inb && <span className="absolute top-1.5 right-1.5 num grid place-items-center min-w-[26px] h-[22px] px-1.5 rounded-full bg-primary text-primary-fg text-[11.5px] font-bold whitespace-nowrap" data-testid="t-qty"
      title={'Trong giỏ: ' + ls.map((l) => l.qty + ' ' + l.unit).join(' · ')}>{ls.some((l) => l.unit !== ls[0].unit) ? ls.length + ' dòng' : '×' + (qty > 99 ? '99+' : qf(qty))}</span>}
    <div className={`min-w-0 ${inb ? 'pr-9' : ''}`}><span className="tag solid max-w-full truncate" title={vnQ(p, k, q)}>{vnQ(p, k, q)}{vnQ(p, k, q) === vn(p, k) && alTxt(p, k) && <span className="font-normal" data-testid="al"> ({alTxt(p, k)})</span>}</span>{szOf(p, k) && <SzTag p={p} v={szOf(p, k)!} />}</div>
    <div className="text-[11.5px] leading-[1.45] line-clamp-2 [overflow-wrap:anywhere]">{p.name}</div>
    {shw.fa ? <TsBlock p={p} vid={k} cq={cq} onMore={() => onInfo?.(p.id, k, 'ts')} /> : (() => { const h = cq ? tsHit(p, cq, k) : null, m = tsMain(p, k, 2), hs = h ? `${h.kind === 'qc' ? '' : h.lb + ' '}${h.a}${h.b}${h.c}` : ''; /* TS-2 W2: 1 dòng thông số riêng loại (khớp trước, rồi trường Chính khác thông số chung) */
      const rest = m.split(' · ').filter((x) => x && !hs.includes(x)).join(' · ');
      return (h || rest) && <div className="text-[11px] leading-5 h-5 truncate text-muted" data-testid="kid-ts" title={[hs, rest].filter(Boolean).join(' · ')}>
        {h && <>{h.kind === 'qc' ? '' : h.lb + ' '}{h.a}<b className="text-fg underline">{h.b}</b>{h.c}</>}{h && rest ? ' · ' : ''}{rest}</div>; })()}
    <VInfoLine p={p} i={vi} onLv={setLvT} />{lvT && <LvModal p={p} t={lvT} onClose={() => setLvT(null)} />}
    <div className="mt-auto pt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0" data-testid="t-ft">
      <span className="flex items-baseline min-w-0 whitespace-nowrap"><b className="num text-[13px] flex-none">{fmt(sell)}đ</b><span className="text-[12px] truncate min-w-0">&nbsp;/{u}</span></span>
      <span className={`ml-auto text-[11px] whitespace-nowrap ${s <= 0 ? 'text-danger font-bold' : low ? 'text-warning font-semibold' : 'text-muted'}`} data-low={low || undefined} data-testid={s <= 0 ? 'oh' : undefined}>
        {s <= 0 ? (ok ? 'Tồn 0 · bán âm' : 'Hết') : <><span className="@max-[150px]:hidden">{low ? 'Sắp hết' : 'Tồn'}</span><span className="hidden @max-[150px]:inline">{low ? 'Còn' : 'T'}</span> {qf(s)}<StAt /></>}</span>
    </div>
    {pos.costOn && <CostBox p={p} vid={k} f={unitOf(p, u, k).f || 1} sell={sell} tid="kid-cost" />}{/* POS-17 C3: khối vốn ⑥ theo loại */}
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

/* KTM-1 ("duyệt và code thẳng" 2026-12-15): hai hàng thẳng cột Lần cuối giá · ngày · bao lâu · ×SL / Niêm yết giá · từ ngày đổi · chênh (+% nền cam khi cao hơn)
   PMM-04: ô hàng khách từng mua: lần cuối (SL × giá · ngày), giá nay · KM-1: không nút ₫ riêng (một nút "Hỗ trợ giá · Alt+S" đầu tab)
   POS-15 (người dùng 2026-12-06): 4 vùng như ô hàng — tên + ×SL góc · mã · số lần · lần cuối 1 dòng · giá nay /đv trái, chênh so lần cuối phải neo đáy */
function HistTile({ x, hl, onAdd }: { x: Hist; hl: boolean; onAdd: () => void }) {
  const pos = usePos(), b = pos.bill, p = byId(x.pid), now = calc({ pid: x.pid, vid: x.vid, unit: x.unit, qty: 1, override: null }, groupOf(b)).unitPrice;
  const ls = b.lines.filter((l) => l.pid === x.pid && l.vid === x.vid && l.unit === x.unit), inb = ls.length > 0, qty = Math.round(ls.reduce((t, l) => t + l.qty, 0) * 1000) / 1000, dv = now - x.last.p;
  /* KTM-1: ngày đủ năm (năm khác ghi /yy) · bao lâu; ngày niêm yết = mốc đổi giá bán (gồm giá nhóm) — máy chủ chỉ gửi cho Chủ / Người nhà */
  const la = x.last.at, ld = la ? hd(la) : x.last.d, pa = p ? groupAt(p, x.vid) : '', dp = x.last.p ? Math.round(Math.abs(dv) / x.last.p * 100) : 0;
  /* ô ≥170px: lưới 2 cột, ngày xuống dòng thẳng dưới giá · ô hẹp (320): một dòng chảy, ngày xuống dòng về đầu ô cho đủ chỗ */
  const lab = 'w-[52px] flex-none text-[11px] text-muted whitespace-nowrap @[170px]:w-auto', row = 'flex flex-wrap items-baseline gap-x-1.5 min-w-0 @[170px]:grid @[170px]:grid-cols-[52px_minmax(0,1fr)] @[170px]:gap-x-0';
  const val = 'contents @[170px]:flex @[170px]:flex-wrap @[170px]:items-baseline @[170px]:gap-x-1.5 @[170px]:min-w-0';
  return (
    <div role="button" tabIndex={0} aria-label={fullName(x)} data-hist={x.k} data-hl={hl || undefined} onClick={onAdd} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onAdd(); }}
      className={`relative flex flex-col gap-y-1 min-h-[96px] rounded-lg bg-surface shadow-[var(--sh)] cursor-pointer transition-colors ${inb ? 'border-2 border-primary p-[7px]' : 'border border-line p-2 hover:border-muted'} ${hl ? 'ring-[3px] ring-primary ring-offset-2 ring-offset-bg' : ''}`}>
      {inb && <span className="absolute top-1.5 right-1.5 num grid place-items-center min-w-[26px] h-[22px] px-1.5 rounded-full bg-primary text-primary-fg text-[11.5px] font-bold whitespace-nowrap" data-testid="t-qty" title="Đang trong giỏ">×{qty > 99 ? '99+' : qf(qty)}</span>}
      <div className={`font-semibold text-[12.5px] leading-[1.45] line-clamp-2 [overflow-wrap:anywhere] ${inb ? 'pr-9' : ''}`} title={fullName(x)}>{fullName(x)}</div>
      <div className="text-[11px] text-muted truncate"><span className="num font-semibold text-fg/80">{skuOf(p, x.vid)}</span>{x.n > 1 ? ` · ${x.n} lần` : ''}</div>
      <div className="@container mt-auto flex flex-col gap-y-0.5" data-testid="t-ft">
        <div className={row} data-testid="h-last" title={`Lần cuối ${qf(x.last.q)} ${x.unit} × ${fmt(x.last.p)}đ · ${la ? dmyOf(la) : x.last.d}`}>
          <span className={lab}>Lần cuối</span><span className={val}><b className="num text-[13px] whitespace-nowrap">{fmt(x.last.p)}</b>
          <span className="text-[11px] text-muted num min-w-0">{ld}{la ? ' · ' + agoTxt(la) : ''}</span>
          <span className="ml-auto text-[11px] text-muted num whitespace-nowrap" data-testid="h-q">×{qf(x.last.q)}</span></span></div>
        <div className={row} data-testid="h-now" title={`Niêm yết ${fmt(now)}đ /${x.unit}${pa ? ' · đổi giá ' + dmyOf(pa) : ''}`}>
          <span className={lab}>Niêm yết</span><span className={val}><b className="num text-[13px] whitespace-nowrap">{fmt(now)}</b>
          {pa && <span className="text-[11px] text-muted num min-w-0" data-testid="h-pa">từ {hd(pa)} · {agoTxt(pa)}</span>}
          {dv !== 0 && <span className={`ml-auto px-1 rounded text-[11px] num min-w-0 ${dv > 0 ? 'bg-warning/20 ring-1 ring-warning text-fg font-semibold' : 'text-muted'}`} title={`So với lần cuối ${fmt(x.last.p)}đ`} data-testid="h-dv"><span className="whitespace-nowrap">{dv > 0 ? '+' : '−'}{fmt(Math.abs(dv))}</span>{dp ? <> <span className="whitespace-nowrap">({dp}%)</span></> : ''}</span>}</span>
        </div>
      </div>
      {pos.costOn && p && <div className="@container"><CostBox p={p} vid={x.vid} f={unitOf(p, x.unit, x.vid).f || 1} sell={now} tid="h-cost" /></div>}{/* POS-17 C3: khối vốn ⑥ */}
    </div>
  );
}
/* KTM-1: dd/mm năm nay · dd/mm/yy năm khác (không Intl: vài trăm ô) */
const hd = (iso: string) => { const y = +iso.slice(0, 4), d = iso.slice(8, 10) + '/' + iso.slice(5, 7); return y === new Date().getFullYear() ? d : d + '/' + iso.slice(2, 4); };

function CatItem({ on, depth, onClick, children, kids, open, onTog }: { on: boolean; depth: number; onClick: () => void; children: React.ReactNode; kids?: boolean; open?: boolean; onTog?: () => void }) {
  /* người dùng 2026-11-20 "cột nhóm còn chèn ép, chồng nhau": nút mở nhóm con chuyển sang PHẢI (không phải .btn: màn cảm ứng không phóng 44px chiếm chỗ tên,
     vùng chạm 44 vô hình qua .hit) · cấp con thụt 12px + vạch dọc · tên xuống dòng có khoảng cách dòng + khe giữa các dòng */
  return (
    <div className={`flex items-stretch gap-0.5 min-w-0 my-px ${depth ? 'border-l border-line pl-1' : ''}`} style={depth ? { marginLeft: 6 + (depth - 1) * 12 } : undefined}>
      <button type="button" aria-pressed={on} onClick={onClick}
        className={`flex flex-1 min-w-0 items-center gap-1.5 min-h-[32px] py-1.5 touch-44 px-1.5 rounded-md text-[12.5px] leading-[1.35] text-left cursor-pointer ${on ? 'bg-primary/12 text-fg font-semibold' : 'text-muted hover:bg-surface-2 hover:text-fg'}`}>
        {children}
      </button>
      {kids && <button type="button" className="hit flex-none w-6 grid place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg cursor-pointer" aria-expanded={open} aria-label={(open ? 'Thu' : 'Mở') + ' nhóm con'} onClick={onTog}>
        {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}</button>}
    </div>
  );
}

/* HH-3: ô / dòng tìm thấy nhờ mã vạch / Mã số → ghi mã, phần khớp tô đậm (để biết vì sao ra món này) */
export function CodeShow({ p, q, text }: { p: Product; q: string; text: string }) {
  const m = q ? codeShow(p, q, text) : null;
  return m && <div className="text-[11px] text-muted num [overflow-wrap:anywhere]" data-testid="bc-hit">{m.lb} {m.a}<b className="text-fg underline">{m.b}</b>{m.c}</div>;
}
/* GB-1 bảng giá hôm nay của một hàng: gộp theo nhóm giá · SL · lần · giờ · HĐ · người bán (tên + số lần) · khách · sửa giá / giá nhóm / giá lẻ */
const KN = { le: 'giá lẻ', nhom: 'giá nhóm', sua: 'sửa giá' } as const;
export function LvModal({ p, t, onClose }: { p: Product; t: Today; onClose: () => void }) {
  const gs = [...new Set(t.lv.map((v) => v.grp))], mu = p.units[0].n;
  return <Modal size="md" title={`Giá hôm nay · ${p.name} (${mu})`} onClose={onClose}>
    <div className="flex flex-col gap-2 text-[12.5px]" data-testid="lv-box" onClick={(e) => e.stopPropagation()}>
      {gs.map((gr) => <div key={gr} className="flex flex-col gap-1"><b>{gr}</b>
        {t.lv.filter((v) => v.grp === gr).map((v, i) => <div key={i} className="flex flex-wrap items-start justify-between gap-x-2 border-t border-line pt-1" data-lv={v.k}>
          <span className="min-w-0 [overflow-wrap:anywhere]"><b className="num">{fmt(v.pb)}</b>{v.vid ? ' · ' + vn(p, v.vid) : ''} · {qf(v.q)} {mu}{v.n > 1 ? ` · ${v.n} lần · gần nhất ${v.time}` : ' · ' + v.time} · {v.nos.join(', ')}
            <span className="block text-muted" data-testid="lv-by">Người bán: <b className="text-fg">{Object.entries(v.by).map(([n, c]) => (Object.keys(v.by).length > 1 ? `${n} (${c})` : n)).join(', ')}</b> · {v.cust.join(', ')}</span></span>
          <span className={`tag whitespace-nowrap ${v.k === 'sua' ? 'warn' : ''}`}>{KN[v.k]}</span></div>)}</div>)}
    </div></Modal>;
}

function Tile({ pin = false, sold, td = false, p, hl, bought, cq = '', onTap, onMulti, onCut, onAmt, onAk, onLine, onMenu, onInfo, chips = false, onKid, big = false, rl = 0 }: { rl?: number /* RLN-2/3: số nút tối đa mỗi cột dải giá, 0 = không hiện */; pin?: boolean /* TAB-T1 ô thuộc bộ ghim đang mở (lúc tìm cả kho) */; sold?: Sold; td?: boolean; big?: boolean; chips?: boolean; onKid?: (k: string) => void; p: Product; hl: boolean; bought?: string; cq?: string; onLine: (pid: string) => void; onAk: (pid: string) => void; onTap: (p: Product, unit?: string) => void; onMulti: (pid: string) => void; onCut: (pid: string, key?: number) => void; onNego: (p: Product, unit?: string) => void; onAmt: (pid: string, el: Element, inp?: boolean) => void; onInfo: (pid: string, vid?: string | null, focus?: 'ts') => void; onMenu: (x: number, y: number, ex?: Act[], u?: string) => void }) {
  const pos = usePos(), inCmp = useCmp().some((x) => x.pid === p.id), km = tileKm(p.id); /* KM-1 đợt 2 */
  const g = groupOf(pos.bill);
  const cn = shw.nt ? [...pos.bill.cust.notes, ...(pos.bill.buyer?.notes ?? [])].find((n) => n.pid === p.id) : undefined;
  const multiUnit = !p.variants && p.units.length > 1;
  const [unit, setUnit] = useState(p.saleUnit);
  const timer = useRef<number>(0);
  const longPressed = useRef(false), [pvk, setPvk] = useState<string | null>(null); /* ANH-2 */

  const lines = pos.bill.lines.filter((l) => l.pid === p.id);
  const multi = !!p.variants || p.units.length > 1 || lines.length > 1;
  const qty = Math.round(lines.reduce((s, l) => s + l.qty, 0) * 1000) / 1000;
  const sameUnit = lines.every((l) => l.unit === lines[0]?.unit);
  /* bấm số trên ô: hàng đơn giản giảm 1; hàng nhiều loại/đơn vị mở popup */
  const badge = () => (multi ? onMulti(p.id) : pos.tileDec(p.id));

  let price: string, stock: ReactNode, low = false, sl: [string, string] | null = null; /* POS-17: nhãn tồn đủ / ô hẹp (Tồn / T · Sắp hết / Còn) */
  const out = isOut(p);
  if (p.variants) {
    const vk = Object.keys(p.variants.price).filter((k) => vOn(p, k)), vals = (vk.length ? vk : Object.keys(p.variants.price)).map((k) => groupPrice(p, k, g, 1).price); /* HHG-1: giá "từ" theo loại đang bán */
    price = 'từ ' + fmt(Math.min(...vals)) + 'đ';
    /* U2: cộng tồn Ø9 với Ø90 không giúp gì → số loại + số loại dưới tối thiểu (VAR-09) */
    const ks = Object.keys(p.variants.stock), lo = ks.filter((k) => lowV(p, k)).length;
    stock = `${ks.length} loại${lo ? ` · ${lo} sắp hết` : ''}`; low = lo > 0;
  } else {
    const u = unitOf(p, unit), r = calc({ pid: p.id, vid: null, unit, qty: 1, override: null }, g);
    price = r.nop ? 'chưa có giá' : fmt(r.unitPrice) + 'đ'; /* HHM-1 B2 */
    const k = Math.floor(p.stock / u.f + 1e-9), rest = Math.max(0, Math.round((p.stock - k * u.f) * 1000) / 1000); /* người dùng 2026-11-20: "2 cuộn + 17.33333333396 mét" → làm tròn, dấu phẩy */
    sl = ['Tồn', 'T']; stock = (u.f === 1 ? qf(p.stock) /* POS-15: đơn vị đã có sau giá */ : `${k} ${unit}${rest ? ` + ${qf(rest)} ${p.units[0].n}` : ''}`) + (holdOf(p.id, null) ? ` · giữ ${holdOf(p.id, null)} chờ trả NCC` : ''); /* MH-2 */
    if (pos.isCut(p.id)) { /* người dùng 2026-11-20 "sửa tồn cuộn": hàng cắt lẻ tách cuộn nguyên / mét lẻ (1 cuộn nguyên + 2 cuộn đã cắt ≠ "2 cuộn") */
      const sp = specOf(p), rn = p.units.find((x) => x.f === sp.roll)?.n ?? 'cuộn', lz = (pos.rm[p.id] ?? []).reduce((t, r) => t + Math.max(0, r.len), 0), n = pos.rolls[p.id] ?? 0;
      stock = `${n} ${rn} nguyên${lz > 0 ? ` + ${qf(Math.round(lz * 1000) / 1000)} ${p.units[0].n} lẻ` : ''}` + (holdOf(p.id, null) ? ` · giữ ${holdOf(p.id, null)} chờ trả NCC` : '');
    }
    if (!p.svc && !p.cb && p.min && p.stock < p.min && !out) { low = true; sl = ['Sắp hết', 'Còn']; } /* POS-15: dưới mức tối thiểu → cam + chữ */
    if (p.svc || p.cb) sl = null;
    if (p.svc) stock = p.base ? 'Dịch vụ' : 'Dịch vụ · gõ giá'; /* HH-5b */
    else if (p.cb) { const m = canMake(p), mk = mixKids(p); stock = p.cb.pack ? `Còn ${p.stock} bộ${m.n ? ` · ghép thêm ${m.n}` : ''}` /* HH-5a */
      : mk.length || p.cb.nr != null ? <span data-testid="t-mix">{mk.some(needMix) && <span className="tag solid mr-1" data-testid="t-tron">cần trộn</span>}<b className="text-fg">sẵn {m.rdy} {cbUnit(p)}</b>{m.n > m.rdy ? <> · trộn thêm được {m.n - m.rdy}</> : null}</span> /* SX-2 W1 */
        : `Còn ${m.n} bộ${m.n < 3 ? ` · ít: ${m.lim}` : ''}`; }
  }
  /* GB-1: giá vừa bán (khách mua nhanh: HĐ khách mua nhanh · tab Bán hôm nay: cùng nhóm giá bill) · số bán hôm nay · nhiều mức giá trong ngày */
  const walk = pos.bill.cust.type === 'walk', [lvO, setLvO] = useState(false);
  const vbX = sold && (td ? sold.grp.get(p.id + '#' + g) : shw.vb && walk ? sold.walk.get(p.id) : undefined);
  const vb = vbX && (() => {
    const f = p.variants ? 1 : unitOf(p, unit).f, pr = Math.round(vbX.pb * f);
    let cur = 0; try { cur = p.variants ? groupPrice(p, vbX.vid, g, 1).price : calc({ pid: p.id, vid: null, unit, qty: 1, override: null }, g).unitPrice; } catch { /* hàng lỗi giá */ }
    const pu = Math.round(vbX.pb * (unitOf(p, vbX.unit, vbX.vid).f || 1)); /* người dùng 2026-11-30: kèm SL lần bán gần nhất (giá theo đơn vị đã bán) */
    return { same: Math.abs(pr - cur) < 1, pr, pu, q: `${qf(vbX.q)} ${vbX.unit}`, w: whenTxt(vbX), lo: p.variants && vbX.vid ? vn(p, vbX.vid) : '', tip: `${vbX.no} · ${vbX.by} · ${qf(vbX.q)} ${vbX.unit} × ${fmt(Math.round(vbX.pb * (unitOf(p, vbX.unit, vbX.vid).f || 1)))}` };
  })();
  const tdX = sold && (td || shw.hn) ? todayOf(sold, p.id) : undefined, mu = p.units[0].n, pdOn = shw.pd && pos.role !== 'nv';
  const lvs = td && tdX && manyLv(tdX) ? tdX.lv : null;
  /* POS-17 C2: khối vốn ⑥ (GV-1) · hàng nhiều loại: khoảng vốn, ngày xem ở ô con / hộp chọn loại */
  const cost = pos.costOn && (!p.variants ? <CostBox p={p} vid={null} f={unitOf(p, unit).f} sell={calc({ pid: p.id, vid: null, unit, qty: 1, override: null }, g).unitPrice} />
    : pos.seeLai && (() => { const cs = Object.keys(p.variants.price).map((k) => costOf(p, k)), a = Math.min(...cs), b = Math.max(...cs);
      return <div className="costbox num !px-1.5 !py-1 text-[11px]" data-testid="cost-age">Vốn <b className="text-fg">{cf(a)}{b > a ? '–' + cf(b) : ''}</b> · {cs.length} loại</div>; })());
  const nm = p.variants ? mates(p).length : 0, bh = bhTag(p), kn = kemOf(p.id, true).length, mi0 = mainImg(p), mi = mi0 && (pvk ? mainImg(p, pvk) : mi0), bg = big && !!mi0; /* ANH-2: chạm / rê chip loại → ảnh riêng loại đó (chưa có → ảnh chung) */ /* HH-7 · ALG-1: ảnh lớn chỉ khi hàng có ảnh (R3 a: chưa có ảnh giữ ô thường) */
  const bqT = tagsFor(pos.docs, ownIds(pos.bill)).get(p.id); /* BGL-1 W3: nhãn báo giá (BG ĐT không ghi giá) */
  /* RL-1 W4: nguồn có cỡ ra lẻ → bấm ô mở khung "Có sẵn / Đong tại chỗ"; nhãn số cỡ, cần ra lẻ, KM ở cỡ */
  const rz = rlOf(p), rzNeed = rz.some(needMix), rzKm = rz.filter((z) => setsOf(z.id).length).length;
  const amtTap = rz.length > 0 || (hasAmt(p) && !p.variants);
  const rlS = rl > 0 && rlStripOk(p); /* RLN-2: dải giá bán lẻ; điện thoại ô chiếm trọn hàng */ /* RLN-1 C3: hàng bán lẻ (lượng nhỏ / ra lẻ) bấm ô = mở khung Chọn lượng; hàng nhiều loại vẫn hộp chọn loại, ◔ mở khung */
  /* POS đợt 24/10 · C10: khách đang chọn có ghi chú cho hàng này → 📝 trên ô (rê chuột đọc, bấm xem danh sách) */
  const bb = pos.bill.buyer, b0name = pos.bill.cust.name + (bb?.notes?.some((n) => n.pid === p.id) ? ' · ' + bb.name : ''); /* KH-1C4: cả ghi chú người mua hộ */
  const ns = [...pos.bill.cust.notes.filter((n) => n.pid === p.id), ...(bb?.notes ?? []).filter((n) => n.pid === p.id)], nt = ns.map((n) => (n.vid || n.at ? `(${noteScope(n)}) ` : '') + n.text + (n.level === 'warn' ? ' ⚠' : '')).join(' · ');
  /* C11: Báo hết → vào Cần mua (dùng chung mọi quầy) kèm dấu tồn lúc báo; "✓ Đã báo" tới khi tồn thay đổi */
  const sig = p.variants ? hash(JSON.stringify(p.variants.stock)) : String(p.stock), rep = pos.pur.need.some((x) => x.pid === p.id && !x.vid && x.sig === sig);
  const repOut = () => {
    pos.setPur((s) => { const need = s.need.map((x) => (x.pid === p.id && !x.vid ? { ...x, sig } : x)); if (!need.some((x) => x.pid === p.id && !x.vid)) need.push({ pid: p.id, vid: null, qty: 1, src: 'Báo hết ở POS', asks: 0, by: store.user, sig }); return { ...s, need }; });
    pos.toast('Đã báo hết hàng: ' + p.name + ' (vào danh sách Cần mua)');
  };
  /* POS-15 W2 ("đồng ý" 2026-12-06): ô 4 vùng — tên + ×SL góc · dòng phụ 1 dòng · giá / tồn neo đáy · ⋯ (ảnh, thương lượng; hết hàng điện thoại: Báo hết đầu menu) */
  const ex: Act[] = out && !rep && !p.variants ? [[TriangleAlert, 'Báo hết hàng (vào Cần mua)', repOut]] : [];
  const mu1 = multiUnit ? unit : undefined;
  const ni = (lines.length ? 1 : 0) + (ns.length ? 1 : 0) + (hasAmt(p) || rz.length ? 1 : 0) + (kn ? 1 : 0) + (inCmp ? 1 : 0) + (km ? 1 : 0) + 1 /* POS-17: ⋯ ở cột nút */;
  return (
    <div role="button" tabIndex={0} aria-label={p.name + (bqT ? ' · ' + tagTxt(bqT) : '')} data-pid={p.id} data-hl={hl || undefined} data-prio={prioOn(p) || undefined} title={prioOn(p) ? PRIO_TIP : undefined}
      onClick={(e) => { if (longPressed.current) { longPressed.current = false; return; } if (e.shiftKey && lines.length) badge(); else if (amtTap) onAmt(p.id, e.currentTarget); else onTap(p, multiUnit ? unit : undefined); }}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { if (amtTap) onAmt(p.id, e.currentTarget); else onTap(p, multiUnit ? unit : undefined); } }}
      onContextMenu={(e) => { e.preventDefault(); onMenu(e.clientX, e.clientY, ex, mu1); }}
      onTouchStart={(e) => { const t = e.touches[0]; timer.current = window.setTimeout(() => { longPressed.current = true; onMenu(t.clientX, t.clientY, ex, mu1); }, 550); }}
      onTouchEnd={() => clearTimeout(timer.current)} onTouchMove={() => clearTimeout(timer.current)}
      style={{ '--ni': ni } as React.CSSProperties} data-ni={ni}
      className={`@container group relative flex flex-col gap-y-1.5 ${rlS ? 'max-sm:col-span-full' : ''} ${bg ? '' : 'min-h-[max(96px,calc(var(--ni)*30px+8px))]'} rounded-lg bg-surface shadow-[var(--sh)] cursor-pointer transition-colors ${lines.length ? 'border-2 border-primary p-[7px]' : 'border border-line p-2 hover:border-muted'} ${hl ? 'ring-[3px] ring-primary ring-offset-2 ring-offset-bg' : ''}`}>
      {/* POS-2 C1 (DUYỆT WIREFRAME POS-2): nút xếp dọc sát mép phải · luôn hiện ở trên (ghi chú khách → lượng nhỏ), rê / chọn bằng phím mới hiện ở dưới
          (ảnh → thương lượng) để không trống, không nhảy chỗ · cỡ Gọn: ghi chú + ⋯ (menu như chạm giữ; lượng nhỏ vẫn hiện để Alt+M chạy) · màn cảm ứng: chạm giữ */}
      <div className="absolute top-1.5 right-1.5 flex flex-col items-end gap-1" data-icons>
        {lines.length > 0 && <button className="num grid place-items-center min-w-[26px] h-[22px] px-1.5 hit rounded-full bg-primary text-primary-fg text-[11.5px] font-bold cursor-pointer whitespace-nowrap" data-testid="t-qty"
          title={`Trong giỏ: ${lines.map((l) => (l.vid ? vn(p, l.vid) + ': ' : '') + l.qty + ' ' + l.unit).join(' · ')} · ${multi ? 'bấm để sửa' : 'bấm để giảm 1'}`}
          aria-label={multi ? 'Sửa số lượng trong giỏ' : 'Giảm 1'}
          onClick={(e) => { e.stopPropagation(); badge(); }}>{multi && !sameUnit ? lines.length + ' dòng' : '×' + (qty > 99 ? '99+' : qf(qty))}</button>}
        {ns.length > 0 && <button className="relative grid place-items-center size-[26px] touch-44 hit rounded-md border border-warning bg-surface-2 text-fg cursor-pointer" data-testid="t-note"
          aria-label={'Ghi chú hàng × khách: ' + nt} title={b0name + ': ' + nt} onClick={(e) => { e.stopPropagation(); pos.toast(p.name + ' · ' + b0name + ': ' + nt); }}>
          <StickyNote className="size-[15px]" strokeWidth={1.75} />{ns.length > 1 && <b className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-fg text-bg text-[9.5px] leading-[14px] num">{ns.length}</b>}</button>}
        {/* HH-7: có hàng đi kèm → nút luôn hiện (Alt+L ở ô đang viền) */}
        {kn > 0 && <button className="relative grid place-items-center size-[26px] touch-44 hit rounded-md border border-line bg-surface-2 text-fg cursor-pointer hover:border-muted" data-testid="t-lk"
          aria-label={`Hàng đi kèm (${kn}) · Alt+L`} title={`${kn} hàng đi kèm (Alt+L)`} onClick={(e) => { e.stopPropagation(); onAk(p.id); }}>
          <Link2 className="size-[15px]" strokeWidth={1.75} /><b className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-fg text-bg text-[9.5px] leading-[14px] num">{kn}</b></button>}
        {/* 2026-11-30: hàng đang trong khay so sánh → dấu luôn hiện, bấm = bỏ khỏi so sánh */}
        {inCmp && <button className="grid place-items-center size-[26px] touch-44 hit rounded-md border-2 border-primary bg-surface-2 text-fg cursor-pointer" data-testid="t-cmp"
          aria-label={'Đang trong so sánh: bấm để bỏ ' + p.name + ' (Alt+Shift+S)'} title="Đang trong so sánh · bấm để bỏ (Alt+Shift+S)" onClick={(e) => { e.stopPropagation(); cmpTog(p, pos.toast); }}><GitCompare className="size-[15px]" strokeWidth={1.75} /></button>}
        {/* KM-1 đợt 2: hàng có bộ KM đang chạy → nhãn KM (quà hết tồn: viền đứt + chữ "hết quà"); rê / Tab / chạm xem tóm tắt */}
        {km && <span className={`tag !h-[26px] touch-44 hit cursor-help font-bold whitespace-nowrap ${km.het ? 'border-dashed' : 'warn'}`} data-testid="t-km" tabIndex={0} title={km.tip} aria-label={`${km.lab}${km.het ? ' · hết quà' : ''}: ${km.tip}`}
          onClick={(e) => { e.stopPropagation(); pos.toast(km.tip); }}><Gift className="size-[14px]" />{km.lab}{km.het && <span className="font-normal"> · hết quà</span>}</span>}
        {/* UOM-13/16: bán lượng nhỏ (1 xị, 200 g…); Alt+M ở ô đang viền */}
        {(hasAmt(p) || rz.length > 0) && <button className={`grid place-items-center size-[26px] touch-44 hit rounded-md border border-line bg-surface-2 text-muted hover:text-fg hover:border-muted cursor-pointer`}
          aria-label={'Chọn lượng ' + p.name} title="Chọn lượng: 1 xị, 200 g… (Alt+M)" data-amt={p.id} data-k={hl ? 'm' : undefined}
          onClick={(e) => { e.stopPropagation(); onAmt(p.id, e.currentTarget); }}><PieChart className="size-[15px]" strokeWidth={1.75} /></button>}
        {/* POS-17 C1: ⋯ lên cột nút góc phải, không chiếm chỗ đáy ô · máy tính hiện khi rê / ô đang chọn bằng phím · cảm ứng luôn hiện */}
        <button className={`grid place-items-center size-[26px] flex-none hit rounded-md border border-line bg-surface-2 text-muted hover:text-fg hover:border-muted cursor-pointer opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 ${hl ? '!opacity-100' : ''}`} data-testid="t-more"
            aria-label={'Thêm thao tác ' + p.name + ': ' + (ex.length ? 'báo hết, ' : '') + 'ảnh / thông tin, thương lượng giá'} aria-haspopup="menu" title="Ảnh / thông tin · thương lượng giá · so sánh…"
            onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); onMenu(r.left - 244, r.top, ex, mu1); }}><MoreHorizontal className="size-[15px]" strokeWidth={1.75} /></button>
      </div>
      {bg && <Pic im={mi!} s={800} alt={p.name} className="w-full aspect-[4/3] rounded-md" />}{/* ALG-1: thẻ ảnh rộng hết ô (R2 cách 3) */}
      <div className={`min-w-0 flex-1 flex flex-col ${bg || ni < 2 ? '' : 'pr-[30px]'}`}><div className="min-w-0">
        {mi && !bg && <Pic im={mi} className="float-left size-10 rounded mr-1.5 mb-0.5" />}{/* HH-7 ảnh chính 200px */}
        <div className={`font-semibold ${bg ? 'text-[16px] leading-snug' : 'text-[12.5px] leading-[1.45]'} pt-[3px] -mt-[3px] line-clamp-2 [overflow-wrap:anywhere] ${!bg && ni < 2 ? 'mr-[30px]' : ''}`} title={p.name} data-testid="t-name">{pin && <Pin className="inline size-3 mr-0.5 -mt-0.5" strokeWidth={2} role="img" aria-label="Trong bộ ghim đang mở" data-testid="t-pin" />}{p.name}</div>
        {rz.length > 0 && <div className="flex flex-wrap gap-1 mb-0.5" data-testid="t-rl"><span className="tag !h-auto">{rz.length} cỡ ra lẻ ▾</span>{rzNeed && <span className="tag warn !h-auto">cần ra lẻ</span>}{rzKm > 0 && <span className="tag !h-auto">KM ở {rzKm} cỡ</span>}</div>}
        {bqT && <div className={`inline-block max-w-full truncate align-top rounded-[4px] border px-1.5 text-[11px] leading-[18px] font-bold ${bqT.k === 'own' ? 'bg-fg text-bg border-fg' : bqT.k === 'tel' ? 'border-fg text-fg' : 'border-dashed border-muted text-muted font-normal'}`}
          data-testid="t-bq" data-bq={bqT.k} aria-hidden>{tagTxt(bqT)}</div>}
        {/* POS-4 (DUYỆT WIREFRAME POS-4): ghi chú khách · tên lóng mỗi thứ một dòng riêng (cắt …, đủ chữ ở title), không có thì không thêm dòng · KM-3: dòng mã · quy cách + "Đã mua" một dòng */}
        {/* POS-7 ("đồng ý POS-7C1", wireframe pos-7.html · t132): mảnh giấy dán — biểu tượng + nền + vạch trái 3px (vàng; Lưu ý: đỏ), một dòng cắt … */}
        {cn && <div className={`flex items-center gap-1 min-w-0 -mx-0.5 pl-1 pr-1 h-5 rounded-[3px] border-l-[3px] text-[11px] leading-5 font-bold ${cn.level === 'warn' ? 'text-danger bg-danger/10 border-danger' : 'text-fg bg-warning/15 border-warning'}`}
          data-testid="t-nt" data-lv={cn.level === 'warn' ? 'warn' : 'info'} title={`Ghi chú ${pos.bill.cust.name}: ${cn.text}`}>
          <StickyNote aria-hidden className="size-3 flex-none" strokeWidth={2} />
          {cn.level === 'warn' && <span className="flex-none border border-current rounded-[3px] px-[3px] text-[10px] leading-[12px] font-semibold">Lưu ý</span>}<span className="truncate min-w-0 leading-5">{cn.text}</span></div>}
        {shw.al && p.alias && <div className="text-[11px] leading-5 h-5 truncate text-fg" data-testid="t-al" title={'Tên gọi khác: ' + p.alias}><span className="text-muted">gọi là: </span>{p.alias}</div>}
        {/* POS-15 W2 dòng phụ: MỘT thứ — dòng khớp thông số (TS-2) › thông số chính (tuỳ chọn) › mã · quy cách (không quy cách: không "·") */}
        {(() => { const h = cq && !shw.fa ? tsHit(p, cq) : null, m = !h && shw.ts && !shw.fa ? tsMain(p) : '';
          return <div className={`text-[11px] text-muted flex items-center gap-1 min-w-0 whitespace-nowrap`} title={h || m ? undefined : p.spec ? `${p.code} · ${p.spec}` : undefined} data-testid="t-qc">
          {h ? <TsLine h={h} /> : m ? <span className="truncate text-fg/80" data-testid="t-tsm" title={m}>{m}</span> : <span className="truncate min-w-0 shrink-[9]">
            <span className="num font-semibold text-fg/80" title={p.variants ? 'Mã gốc · mã từng loại xem trong popup chọn loại' : 'Mã sản phẩm'}>{p.code}{p.variants ? '-…' : ''}</span>{p.spec ? ' · ' + p.spec : ''}</span>}
        </div>; })()}
        {/* POS-17 C1 ③ dải nhãn chung một kiểu chip, hết chỗ xuống dòng nguyên chip (chip dài xuống dòng trong chính nó): Đã mua · Hôm nay · Vừa bán · n giá · Giá đổi */}
        {(bought || vb || tdX || lvs || pdOn) && <div className="flex flex-wrap gap-1 text-[11px] leading-[18px] min-w-0" data-testid="t-gb">
          {bought && <span className="px-1 rounded bg-primary/10 text-fg/80 [overflow-wrap:anywhere]" data-testid="bought" title={`${pos.bill.cust.name} đã mua hàng này`}>Đã mua {bought}</span>}
          {tdX && <span className="px-1 rounded bg-surface-2 text-fg/80 [overflow-wrap:anywhere]" data-testid="t-hn">{td ? `Hôm nay: ${qf(tdX.q)} ${mu} · ${tdX.nos.length} HĐ${tdX.ret ? ` · trả ${qf(tdX.ret)}` : ''}` : `Hôm nay ${qf(tdX.q - tdX.ret)}`}</span>}
          {vb && <span className={`px-1 rounded [overflow-wrap:anywhere] ${vb.same ? 'bg-surface-2 text-fg/80' : 'bg-warning/20 text-fg font-semibold ring-1 ring-warning'}`} data-testid="t-vb" data-same={vb.same || undefined} title={vb.tip}
            tabIndex={0} aria-label={`Vừa bán ${vb.q}${vb.same ? '' : ' × ' + fmt(vb.pu)}${vb.lo ? ' loại ' + vb.lo : ''} lúc ${vb.w}: ${vb.tip}`}>Vừa bán <span className="num" data-testid="t-vbq">{vb.q}</span>{vb.same ? '' : ' × ' + fmt(vb.pu)}{vb.lo ? ' · ' + vb.lo : ''} · {vb.w}</span>}
          {lvs && <button type="button" className="px-1 rounded border border-dashed border-current cursor-pointer" data-testid="t-lv" aria-haspopup="dialog" onClick={(e) => { e.stopPropagation(); setLvO(true); }}>
            {new Set(lvs.map((v) => v.vid + v.grp + v.pb)).size} giá: {fmt(Math.min(...lvs.map((v) => v.pb)))}–{fmt(Math.max(...lvs.map((v) => v.pb)))} ▾</button>}
          {/* người dùng 2026-11-20: ngày đổi giá lẻ (Hiển thị) · máy chủ chỉ gửi pAt cho Chủ / Người nhà · hàng nhiều loại: loại đổi giá lâu nhất */}
          {pdOn && <span className="px-0.5 text-muted [overflow-wrap:anywhere]" data-testid="t-pd" title={p.pAt ? `Giá lẻ đổi lần cuối ${dmyOf(p.pAt)}${p.variants ? ' (loại đổi lâu nhất)' : ''}` : 'Chưa có ngày đổi giá'}>
            Giá đổi {p.pAt ? <><span className="num text-fg/80">{hd(p.pAt)}</span> · {agoTxt(p.pAt)}</> : 'chưa có'}</span>}
        </div>}
        {lvO && tdX && <LvModal p={p} t={tdX} onClose={() => setLvO(false)} />}
        {shw.fa && <TsBlock p={p} cq={cq} onMore={() => onInfo(p.id, null, 'ts')} onKinds={() => onMulti(p.id)} />}
        <CodeShow p={p} q={cq} text={hay(p)} />
        {p.sz?.length ? <SzTag p={p} v={p.sz} /> : null}
        {/* người dùng 2026-11-20: bật / tắt ngày đổi giá lẻ trên ô (Hiển thị) · máy chủ chỉ gửi pAt cho Chủ / Người nhà · hàng nhiều loại: loại đổi giá lâu nhất */}
        {/* LCH-1 (DUYỆT WIREFRAME lch-1.html): chip loại hay bán · bấm = +1 loại đó vào giỏ · hết hàng viền đứt, bấm mở hộp chọn ·
            "… N" = còn loại khác → hộp chọn · điện thoại / cỡ Gọn tối đa 2 chip */}
        {chips && p.variants && shw.ch > 0 && (() => {
          const ks = chipKs(p, shw.ch), tot = Object.keys(p.variants.stock).length, nar = bg ? ks.length : Math.min(ks.length, 2);
          if (!ks.length) return null;
          const NAR = bg ? '' : 'max-sm:hidden [[data-dens=gon]_&]:hidden';
          return <div className="flex flex-wrap gap-1 min-w-0" data-testid="t-chips">
            {ks.map((k, i) => { const off = (p.variants!.stock[k] ?? 0) <= 0; /* hết hàng: luôn mở hộp chọn (dù cho bán âm) để người bán thấy rõ trước khi bán âm */
              return <button key={k} data-ck={k} className={`${bg ? 'min-h-9 text-[14px] px-3' : 'min-h-[26px] text-[12px] px-2.5'} pointer-coarse:min-h-7 hit max-w-full truncate rounded-full border-[1.5px] cursor-pointer bg-surface hover:bg-surface-2 ${off ? 'border-dashed border-muted text-muted' : 'border-fg/70'} ${i >= nar ? NAR : ''}`}
                title={`${vn(p, k)}${specV(p, k) ? ' · ' + specV(p, k) : ''} · tồn ${p.variants!.stock[k] ?? 0}${off ? ' · hết hàng: bấm mở hộp chọn' : ' · bấm thêm 1 vào giỏ'}`}
                aria-label={`${off ? 'Hết hàng, mở chọn loại' : 'Thêm 1'} ${p.name} ${vn(p, k)}`}
                onMouseEnter={() => setPvk(k)} onFocus={() => setPvk(k)}
                onClick={(e) => { e.stopPropagation(); setPvk(k); if (off || !onKid) onMulti(p.id); else onKid(k); }}>{vn(p, k)}</button>; })}
            {(tot > ks.length || tot > nar) && <button data-testid="t-chm" className={`${bg ? 'min-h-9 text-[14px]' : 'min-h-[26px] text-[12px]'} pointer-coarse:min-h-7 hit rounded-full border-[1.5px] border-fg/70 px-2.5 font-bold cursor-pointer bg-surface hover:bg-surface-2 ${tot > ks.length ? '' : 'hidden max-sm:inline-block [[data-dens=gon]_&]:inline-block'}`}
              aria-label={`Xem cả ${tot} loại ${p.name}`} title={`Xem cả ${tot} loại`} onClick={(e) => { e.stopPropagation(); onMulti(p.id); }}>… {tot}</button>}
          </div>;
        })()}
        </div>
        {/* POS-15 W2 vùng 3: neo đáy — giá /đv trái · tồn phải (sắp hết cam, hết đỏ, luôn có chữ) · ⋯ (Ảnh / thông tin · thương lượng; điện thoại hết hàng: Báo hết) */}
        <div className={`mt-auto pt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0 ${!bg && ni === 2 ? '-mr-[30px]' : ''}`} data-testid="t-ft">
          {p.cb && <span className="tag flex-none" data-testid="t-cb">Công thức</span>}
          {/* POS-3 (DUYỆT WIREFRAME POS-3): đơn vị liền sau giá "24.000đ /cuộn ▾" — ô chọn co theo chữ, tên dài cắt …, không thêm dòng */}
          {/* POS-8 ("đồng ý POS-8C1", wireframe pos-7.html · t132): ô đóng chỉ ghi tên đơn vị (select trong suốt phủ lên), sau đó "(20 m)" quy đổi về đơn vị chính
             (cân: "≈"), danh sách ghi "kg · ≈ 20 m"; bỏ giá đơn vị lớn phía sau. Tên đơn vị dài cắt …; hết chỗ (ô điện thoại) cả cụm quy đổi xuống dòng dưới giá, không cắt, không đè */}
          {(() => {
            const m0 = p.units[0], cvOf = (x: { f: number; w?: boolean }) => `${x.w ? '≈ ' : ''}${String(Math.round(x.f * 1000) / 1000).replace('.', ',')} ${m0.n}`;
            const u = p.units.find((x) => x.n === unit) ?? m0, sub = !p.variants && multiUnit && u.n !== m0.n && u.f !== 1, rv = !p.variants && u.n === m0.n ? rvOf(p) : undefined; /* QD-1 quy đổi ngược khi bán theo đơn vị chính */
            return <span className="flex flex-wrap items-baseline min-w-0 whitespace-nowrap" data-testid="t-pw"><span className="flex items-baseline min-w-0"><b className={`num flex-none ${bg ? 'text-[18px]' : 'text-[13px]'}`}>{price}</b>
              {!p.variants && (multiUnit
                ? <span className="flex items-baseline min-w-0 text-[12px]">&nbsp;/<span className={`relative inline-flex items-baseline min-w-0 border-b border-dashed border-muted pr-0.5 focus-within:outline-2 focus-within:outline-primary focus-within:outline-offset-1 rounded-none ${u.n.length > 3 ? 'min-w-[2.6em]' : 'flex-none'}`} title={u.n + (sub ? ' = ' + cvOf(u) : '') + ' · đổi đơn vị bán'}>
                  <span className="truncate min-w-0 max-w-24" data-testid="t-uname">{u.n}</span><ChevronDown aria-hidden className="size-3 flex-none self-center" />
                  <select className="absolute inset-0 w-full opacity-0 cursor-pointer pointer-coarse:-inset-y-[14px] pointer-coarse:-inset-x-[6px] pointer-coarse:w-auto pointer-coarse:min-w-[44px]" value={unit} aria-label={'Đơn vị bán ' + p.name} data-testid="t-unit"
                    onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => setUnit(e.target.value)}>
                    {p.units.map((x, k) => <option key={x.n} value={x.n}>{x.n}{k && x.f !== 1 ? ' · ' + cvOf(x) : ''}{!k && rvOf(p) ? ' · ' + rvTxt(1, rvOf(p)!) : ''}{k && x.f !== 1 && calc({ pid: p.id, vid: null, unit: x.n, qty: 1, override: null }, g).nop ? ' · chưa có giá' : ''}</option>)}
                  </select></span></span>
                : <span className="text-[12px] min-w-0 truncate">&nbsp;/{unit}</span>)}</span>
              {sub && <span className="text-[11.5px] text-muted flex-none pl-1" data-testid="t-cv">({cvOf(u)})</span>}
              {rv && <span className="text-[11.5px] text-muted flex-none pl-1" data-testid="t-rv" title={`1 ${m0.n} ${rvTxt(1, rv)} (1 ${rv.n} = ${String(rv.f).replace('.', ',')} ${m0.n})`}>({rvTxt(1, rv)})</span>}</span>;
          })()}
          {bh && <button className="tag flex-none cursor-pointer" data-testid="t-bh" title={bh.title} aria-label={bh.title}
            onClick={(e) => { e.stopPropagation(); pos.toast(p.name + ' · ' + bh.title); }}>{bh.t}</button>}
          <span className="ml-auto flex items-center gap-1.5 min-w-0 max-w-full">{/* POS-17 ⑤: tồn liền dòng giá; thiếu chỗ cả cụm xuống dòng, canh phải */}
          <span className={`flex items-center gap-1 min-w-0 text-[11px] ${out ? 'whitespace-nowrap text-danger' : low ? 'text-warning font-semibold' : 'text-muted'}`} data-testid={out ? 'oh' : undefined}>
          {out ? <>
              <TriangleAlert className="size-3.5 flex-none" />
              <span className="min-w-0 font-bold truncate" title={settings.allowNegative ? 'Hết hàng · cửa hàng cho bán âm' : 'HẾT HÀNG'}>{settings.allowNegative ? 'Hết' : <><span className={OHF}>HẾT HÀNG</span><span className={OHS}>Hết</span></>}</span>
              {rep && <span className="tag flex-none !text-fg" data-testid="t-rep-ok" title="Đã báo hết (vào Cần mua) · Báo hết trong ⋯ hiện lại khi tồn thay đổi">✓<span className={OHF}> Đã báo</span></span>}
            </> : <span className="min-w-0" data-low={low || undefined}>{sl && <><span className="@max-[150px]:hidden">{sl[0]}</span><span className="hidden @max-[150px]:inline">{sl[1]}</span> </>}{stock}{sl && <StAt />}</span>}
          </span>
          {/* Lát P · P-2 / Lát P2: dòng hàng có từ 2 hãng → nhãn "⇄ n hãng" cuối hàng tồn / số loại (mật độ Gọn: "⇄n"); bấm hoặc Shift+Enter mở Cả dòng hàng */}
          {nm > 1 && <button className="tag font-semibold ml-auto flex-none self-end" data-testid="t-hx" title={`So ${nm} hãng cùng dòng ${p.line} (Shift+Enter)`} onClick={(e) => { e.stopPropagation(); onLine(p.id); }}><ArrowLeftRight /><span className="hxl">{nm} hãng</span><span className="hxs">{nm}</span></button>}
          </span>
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
      {rlS && <RlStrip p={p} max={rl} onAmt={(el, inp) => onAmt(p.id, el, inp)} />}
      {cost}
    </div>
  );
}
