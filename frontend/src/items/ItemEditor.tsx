/* Hồ sơ hàng (ITM-04) · Hồ sơ v3 (DUYỆT WIREFRAME Hàng hoá · Hồ sơ v3, docs/wireframes/hang-hoa-ho-so-v3.html, 2026-10-18):
   2 cột cho MỌI hàng — trái = hàng là gì (ảnh chính + 2 ảnh nhỏ, tên, mã, nhóm, hãng, dòng hàng, tên phụ / thông số / kệ, bảo hành, serial);
   phải = giá · kho + Bán lẻ (cắt lẻ · lượng nhỏ) + Đi kèm — HH-8 (hàng thường: khối Giá · kho của chính hàng + "+ Thêm loại"; nhiều loại: dòng Chung + danh sách loại, chi tiết ▸ = cùng khối Giá · kho).
   Thanh trên cùng + tiêu đề bảng loại đứng yên khi cuộn; cỡ điện thoại 2 tab. Sửa trên bản sao, Lưu mới ghi vào kho hàng dùng chung. */
import { K } from '../ui/Modal';
import { sure } from '../ui/Sure';
import { buyTxt, lastBuy2 } from '../lib/buy';
import { kgLast } from '../pos/CostAge';
import { PrioModal } from '../pos/PrioModal';
import { fmtD, prioLive } from '../lib/prio';
import { vn } from '../lib/variant';
import { inCombos } from '../lib/combo';
import { CbCard, CbIn, cbAdd, cbErr, cbRowsOf, cbSync, PackBox, type CbRow } from './ComboBox';
import { canMake } from '../lib/pricing';
import { kApply, kErr, khOf, kOffAll, kSort } from '../lib/khung';
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, Maximize2, MoreHorizontal, Tag, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { products } from '../data/mock';
import {
  defCat, adjStock, allLines, noCostKids, autoCode, brands, codeSugsOf, usedCodes, catOf, cmOf, def, dupOf, flagsOf, HH, inherit, effXe, xeInh, xeTxt, isLeaf, laiTxt, leafItems, money, noCost, P,
  parseStk, presetOf, priceTxt, qConv, qf, REASONS, ROLES, sameWar, ST, stockSum, syncVals, toCd, uniq, unitItems, vkeys, vnE, vonTxt, type Filt,
} from '../lib/items';
import { costOf, fmt, over, pkey, r100, skuOf, stockOf, unitsOf } from '../lib/pricing';
import type { ChF, Product, Qc, Role, Unit } from '../lib/types';
import { kgBi, kgFrom, kgOf, kgTxt } from '../lib/kg';
import { KgIn } from './KgIn';
import { warParse } from '../lib/war';
import { Combo, Radios, Seg } from '../ui/Combo';
import { cf } from '../lib/cc';
import { CostIn, CostU, CTag } from './cells';
import { RaLeBox } from './RaLeBox';
import { rlAskOn, rlOf, rlWhy } from '../lib/rl';
import { TemModal } from './TemModal';
import { WarBox } from './WarBox';
import { KmOfItem } from './KmSetModal';
import { NumInput } from '../ui/NumInput';
import { QcBox } from './QcBox';
import { TsCard } from './TsBox';
import { tplOf, tsTxt } from '../lib/ts';
import { qcTxt } from '../lib/qc';
import { SzIn } from './SzTools';
import { nowTxt } from '../lib/merge';
import { measurable, SmallSec, smInh } from './SmallBox';
import { AskLoai, useAsk } from './MergeBox';
import { DecIn, dropUnit, Item, renUnit, Items, ovE, PriceBlock, pricedJ, Row, tidy } from './PriceBlock';
import { ChgModal, chung, ChungBox, DescCells, TCell, TierModal, uSwitch, varChanges, VarList, vlKhai } from './VarBox';
import { MultiModal, SplitModal } from './SplitBox';
import { undoSplit } from '../lib/split';
import { famOf, rvTxt, smallOf } from '../lib/small';
import { CutBox } from './CutBox';
import { RebaseBox, rebaseNeed } from './RebaseBox';
import { MOCK } from '../lib/api';
import { edBase, saved } from '../lib/sync';
import { barOwner, headOf, issue, noNext, noOf } from '../lib/bars';
import { BarEd } from './BarBox';
import { GdLine, KeList } from './KeBox';
import { Gallery, group, movePend } from './Gallery';
import { KemSec } from './KemBox';
import { NccBox } from './NccBox';
import { Drop, Item as DItem } from '../ui/Drop';
import { unVn } from '../lib/search';
import { usePos } from '../pos/usePos';
/* HHM-1 C: nhớ khung đang mở / Mở hết khung trên máy này */
const lsGet = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const lsPut = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* riêng tư */ } };

type E = Product;
export const blank = (): E => ({ id: '', code: '', name: '', alias: '', spec: '', cat: '', barcode: '', brand: '', line: '', base: 0, floor: 0, stock: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái',
  warranty: 'Không', warrantyOwn: false, costR: 0, lastR: 0, quoteR: 0, quoteNcc: '—', costAt: '—', lastAt: '—', lastNcc: '', st: 'ban', min: 0, costMode: '', imgs: [], cut: null, ser: false, shelf: '', gp: {}, bars: [] });
const CMN = { bq: 'Bình quân', cd: 'Cố định' } as const;
/* H-1: danh sách ảnh (đầu = ảnh chính); dữ liệu giả lưu số ảnh */
const sj = (E: E) => JSON.stringify({ ...E, imgs: 0, pAt: 0, tA: 0, cA: 0 }); /* HHG-1: mốc giá / Đã duyệt giá do máy chủ ghi, không phải sửa chưa lưu */ /* HH-7: ảnh lưu ngay bằng lệnh riêng → không tính là thay đổi chưa lưu */
/* H10 + H11: hồ sơ Thêm hàng mới có LƯU & THÊM MỚI · LƯU & TẠO BẢN SAO (Ctrl+Shift+Enter). HB = các hàng đã thêm trong lượt này */
const HB: { id: string; name: string }[] = [];
let chain: { cat: string; copy: boolean } | null = null;
/* HHO-1 C2: go = liên kết "Xem ›" sang tab Danh mục, chọn sẵn đúng dòng */
const Fld = ({ id, lb, children, go }: { id?: string; lb: ReactNode; children: ReactNode; go?: { t: string; f: () => void } }) => <div className="min-w-0">{go
  ? <div className="flex items-center gap-1 min-w-0"><label className="lbl truncate flex-1 min-w-0" htmlFor={id}>{lb}</label><button type="button" className="lnk text-[11.5px] leading-none whitespace-nowrap cursor-pointer h-6 -my-1 max-md:h-11 max-md:my-0 px-1" data-testid={'go-' + id} title={'Mở ' + go.t + ' trong Danh mục'} onClick={go.f}>Xem {go.t.toLowerCase()} ›</button></div>
  : <label className="lbl truncate" htmlFor={id}>{lb}</label>}{children}</div>;

/* KH: mở hồ sơ kèm loại khách hỏi (k) / hàng mới từ món khách hỏi (name, ask) — ItemsPage đặt trước khi mở */
export const edPre: { v: { k?: string; name?: string; ask?: string; base?: number; cb?: boolean /* CBX-1: combo mới */; ban?: boolean /* HHD-1: Bắt đầu bán hàng Chưa bán (NCC có) */ } | null } = { v: null };
export function ItemEditor({ id, from, sec, role, toast, undo, f, onLeave, onOpen, onAct, pane, onFull, dirtyRef, goTab }: {
  pane?: boolean; onFull?: () => void; dirtyRef?: { current: () => boolean }; /* HH-10 H4: khung hồ sơ bên phải danh sách (≥1100px) · Mở cả trang */
  id: string | null; from?: string; sec?: string; role: Role; toast: (t: string) => void; undo: (t: string, fn: () => void) => void; f: Filt; onAct?: (k: 'pn' | 'kk', ids: string[]) => void /* HHG-1 W2 */;
  onLeave: (id: string | null, saved?: string) => void; onOpen: (id: string | null, from?: string) => void; goTab: (t: string, id?: string) => void;
}) {
  const [ut, setUt] = useState(false), [, setUtV] = useState(0); /* UT-1 cờ ưu tiên bán */
  const [tem, setTem] = useState(false), [rl, setRl] = useState(false); /* RL-1 */ /* H2 In tem từ hồ sơ */
  const pos = usePos();
  const [pre0] = useState(() => { const x = edPre.v; edPre.v = null; return x; }); /* KH: mở từ Cần mua › Khách hỏi */
  const [b0] = useState(() => (id ? structuredClone(P(id)!) : null)); /* chống ghi đè: bản lúc mở = bản gốc gửi kèm (ô không sửa giữ bản máy khác đổi trong lúc mở hồ sơ) */
  const [E] = useState<E>(() => {
    const src = id ? P(id)! : from ? P(from)! : null, e: E = structuredClone(src ?? blank());
    e.gp ??= {};
    if (!chain) HB.length = 0;
    if (from && src) { e.id = ''; e.name = chain?.copy ? '' : src.name + ' (bản sao)'; e.code = ''; e.barcode = ''; e.bars = []; delete e.no; if (e.variants) delete e.variants.no; e.brand = ''; e.imgs = []; e.stock = 0; e.st = 'ban'; delete e.by; if (e.variants) for (const k of Object.keys(e.variants.stock)) e.variants.stock[k] = 0; }
    if (!e.cat && f.cat && isLeaf(catOf(f.cat)!.c)) e.cat = f.cat;
    if (chain && !chain.copy) e.cat = chain.cat;
    if (!e.cat) e.cat = defCat();
    chain = null;
    kSort(e); /* KX: khung xếp theo nhánh khi mở (trước mốc "chưa lưu") */
    if (pre0?.ban && e.st === 'ncc') e.st = 'ban'; /* HHD-1 đợt 2: Bắt đầu bán (lưu mới đổi trạng thái) */
    if (pre0?.k && e.variants && e.variants.stock[pre0.k] === undefined) { e.variants.stock[pre0.k] = 0; syncVals(e); } /* KH: loại khách hỏi → thêm sẵn, gõ giá lẻ rồi lưu */
    if (!id && pre0?.cb) { e.cb = { pack: false, items: [], job: 'db', back: true, show: 'noi' }; e.units = [{ n: 'bộ', f: 1 }]; e.saleUnit = e.buyUnit = 'bộ'; e.costMode = 'bq'; } /* CBX-1 R3 */
    if (!id && pre0?.name) { e.name = pre0.name; e.ask = pre0.ask; if (pre0.base) e.base = pre0.base; } /* LV-C3: Tạo thành hàng từ hàng gõ tay: + giá gần nhất */ /* KH: hàng mới từ món khách hỏi → máy chủ nối khi lưu */
    return e;
  });
  const orig = useRef(id ? structuredClone(P(id)!) : null).current, snap = useRef(sj(E)), warned = useRef(false);
  const [, tick] = useState(0), up = () => tick((n) => n + 1);
  /* tồn gõ trong hồ sơ (chuỗi thô, đọc theo đơn vị khi lưu) + lý do phiếu điều chỉnh */
  const [stk, setStk] = useState(''), [vstk, setVstk] = useState<Record<string, string>>({}), [why, setWhy] = useState(REASONS[0]);
  const [tierK, setTierK] = useState<string | null | undefined>(undefined), [chgOn, setChgOn] = useState(false), [tab0] = useState<'hang' | 'gia'>(pre0?.k ? 'gia' : 'hang');
  const setTab0 = useRef<(t: 'hang' | 'gia') => void>(() => {}), setTab = (t: 'hang' | 'gia') => setTab0.current(t); void tab0; /* HHM-1 C: thẻ Hàng / Giá · kho bỏ → mở khung Giá + Loại */
  const [werr, setWerr] = useState(false), [err, setErr] = useState(''), [smOpen, setSmOpen] = useState(E.small != null), [split, setSplit] = useState<string[] | null>(null), [mOn, setMOn] = useState(false);
  const [cbRows, setCbRows0] = useState<CbRow[]>(() => (E.cb ? cbRowsOf(E) : [])), [cbE, setCbE] = useState<string[]>([]), [pk, setPk] = useState<'d' | 'r' | null>(null);
  const isNew = !id, V = E.variants, mu = E.units[0].n, nc = noCost(E), war = inherit(E.cat || 'khac', 'war'), cmI = inherit(E.cat || 'khac', 'cost').v as 'bq' | 'cd';

  /* các dòng tồn đổi trong hồ sơ [{k ('' = hàng một loại), o, v}] + lỗi gõ đầu tiên */
  const stkL = () => {
    const lines: { k: string; o: number; v: number }[] = [];
    let e = '';
    if (V) for (const [k, s] of Object.entries(vstk)) {
      if (V.stock[k] === undefined) continue;
      const x = parseStk(E, s);
      if (!x) continue;
      if ('err' in x) { e ||= vnE(E, k) + ': ' + x.err; continue; }
      if (x.v !== V.stock[k]) lines.push({ k, o: V.stock[k], v: x.v });
    } else {
      const x = parseStk(E, stk);
      if (x && 'err' in x) e = x.err; else if (x && x.v !== E.stock) lines.push({ k: '', o: E.stock, v: x.v });
    }
    return { lines, err: e };
  };
  const leave = (force = false) => {
    if (!force && (sj(E) !== snap.current || stk.trim() || Object.keys(vstk).length) && !warned.current) { warned.current = true; toast('Có thay đổi chưa lưu: Ctrl+Enter để lưu · Esc lần nữa để bỏ'); return; }
    onLeave(id);
  };
  const kAns = useRef<boolean | null>(null), saveRef = useRef<(mode?: 'new' | 'copy') => void>(() => {});
  const save = (mode?: 'new' | 'copy') => {
    const er: string[] = [];
    if (!E.name.trim()) er.push('nhập tên hàng');
    if (werr) er.push('bảo hành gõ sai (VD 12, 7n, 1 năm, k)');
    if (!E.cat || !catOf(E.cat) || !isLeaf(catOf(E.cat)!.c)) er.push('chọn nhóm lá');
    if (E.units.some((u, i) => !String(u.n).trim() || (i && !(u.f > 0) && !V))) er.push('đơn vị phụ cần tên và hệ số > 0');
    if (uniq(E.units.map((u) => String(u.n).trim())).length !== E.units.length) er.push('tên đơn vị bị trùng');
    if (rebaseNeed(E, orig) && !((E as { baseF?: number }).baseF! > 0)) er.push(`đổi đơn vị chính ${orig!.units[0].n} → ${E.units[0].n}: nhập 1 ${E.units[0].n} = ? ${orig!.units[0].n}`); /* HHU-1 */
    if (E.cb && role !== 'nv') { const ce = cbErr(E, cbRows); setCbE(ce); if (ce.length) er.push('combo: ' + ce.join(', ')); } /* CBX-1 V2 */
    if ((E.cut || smallOf(E).length) && E.units.some((u) => u.f > 0 && u.f < 1)) er.push(`${E.cut ? 'hàng cắt lẻ' : 'hàng bán lượng nhỏ'} cần đơn vị đầu tiên là đơn vị bán nhỏ nhất (VD mét), đơn vị khác hệ số ≥ 1 (VD 1 kg = 5 m)`); /* CL-A */
    /* HHD-1 C3: hàng thường đang bán cần ≥ 1 đơn vị có giá lẻ (không bắt buộc đơn vị chính); đơn vị chính chưa giá mà đang là "bán" mặc định → đơn vị có giá */
    if (!V && !E.svc && !E.cb && (E.st ?? 'ban') === 'ban') {
      const pj = pricedJ(E);
      if (pj < 0) er.push('cần ít nhất một đơn vị có giá bán lẻ');
      else if (pj > 0 && E.saleUnit === E.units[0].n) E.saleUnit = E.units[pj].n;
    }
    if (V) {
      /* Hồ sơ v3: bắt buộc chỉ còn giá lẻ + hệ số đơn vị mua (không có thì POS / phiếu nhập không tính được); thông tin riêng khác để trống được */
      if (!V.attrs.length || !Object.keys(V.stock).length) er.push('hàng nhiều loại: thêm thuộc tính và giá trị');
      const np = vkeys(E).filter((k) => !V.price[k] && V.ov?.[k]?.st !== 'ncc' /* HHG-1: loại Chưa bán chưa cần giá */); if (np.length) er.push(`${np.length} loại thiếu giá lẻ: ${np.slice(0, 4).map((k) => vnE(E, k)).join(', ')}`);
      const bu0 = (k: string) => (chung(E, 'u') ? E.buyUnit : V.ov?.[k]?.bu ?? E.units[0].n); /* U-2: đơn vị mua mặc định của loại */
      { const miss = vkeys(E).filter((k) => bu0(k) !== E.units[0].n && !unitsOf(E, k).some((u) => u.n === bu0(k))); if (miss.length) er.push(`${miss.length} loại chưa có hệ số đơn vị mua "${bu0(miss[0])}": ${miss.slice(0, 4).map((k) => vnE(E, k)).join(', ')}`); }
    }
    const code = (E.code || '').trim() || autoCode(E.name, E.brand, E.id);
    if (products.some((p) => p.id !== E.id && p.code === code)) er.push(`mã SP ${code} đã có`);
    for (const b of E.bars ?? []) { const o = b.src !== 'auto' && barOwner(products, b.c, E.id); if (o) er.push(`mã vạch ${b.c} đã thuộc ${o.p.name}`); }
    const SL = stkL();
    if (SL.err) er.push('tồn ' + SL.err);
    if (SL.lines.length && !isNew && !why.trim()) er.push('chọn lý do chỉnh tồn');
    { const okq = (v?: Qc[] | null) => (v ?? []).filter((x) => x.q > 0 && x.n.trim()).map((x) => ({ q: x.q, n: x.n.trim() })); /* QC-1: bỏ bậc gõ dở */
      E.qc = okq(E.qc).length ? okq(E.qc) : null; for (const o of Object.values(V?.ov ?? {})) if (o.qc) { o.qc = okq(o.qc); if (!o.qc.length) delete o.qc; } }
    if (er.length) { setErr(er.join(' · ')); return; }
    /* O-2: Khung & giá còn loại chưa áp → hỏi; Huỷ = chỉ lưu khung (pend: máy chủ không tự áp, thanh ● chưa áp còn đó) */
    { const kh = V && khOf(E), n = kh && kh.rows.length && !kErr(kh.rows).length ? kOffAll(E) : 0;
      if (kh && n) { if (kAns.current == null) { void sure(`Khung & giá còn ${n} loại chưa áp`, { d: 'Áp luôn giá mới rồi lưu, hay chỉ lưu khung (chưa đổi giá)?', ok: `Áp ${n} loại rồi lưu`, no: 'Chỉ lưu khung' }).then((v) => { if (v == null) return; kAns.current = v; saveRef.current(mode); kAns.current = null; }); return; } /* Esc = chưa lưu gì, về hồ sơ */
        if (kAns.current) kApply(E, false); else kh.pend = true; } else if (kh) delete kh.pend; }
    E.code = code; E.barcode = headOf(E); E.brand = String(E.brand || '').trim(); E.line = String(E.line || '').trim() || undefined;
    if (V) { syncVals(E); for (const a of V.attrs) { const d = def(a.key); if (d) { a.label = d.label; a.pre = d.pre; a.suf = d.suf; a.sp = d.sp; a.kind = d.kind; a.codes = d.codes; } } }
    const chg = varChanges(E, orig), by = ROLES[role], at = new Date().toLocaleDateString('vi-VN');
    if (orig) {
      if (cmOf(E) === 'cd' && !V && E.costFix != null && orig.costFix !== E.costFix) HH.clog.push({ pid: E.id, o: orig.costFix ?? costOf(orig, null), v: E.costFix, by, at });
      if (V?.cost) for (const k of Object.keys(V.cost)) { const ov = orig.variants?.cost?.[k]; if (ov !== V.cost[k]) HH.clog.push({ pid: E.id, k, o: ov ?? 0, v: V.cost[k], by, at }); }
    }
    /* tồn sửa trong hồ sơ = tồn hiện tại (V2-3): hàng mới = phiếu điều chỉnh lý do "Tồn khi tạo hàng" (lib/sync gửi khi tạo hàng), hàng đã có = phiếu điều chỉnh có lý do (INV-05) */
    let no = '';
    if (isNew) {
      for (const l of SL.lines) { if (l.k) V!.stock[l.k] = l.v; else E.stock = l.v; }
      if (isNew && !V && E.cost0 && E.base && cmOf(E) !== 'cd') E.costR = E.cost0 / E.base; /* bản giả: vốn đầu thành vốn BQ khởi đầu */
      E.id = 'p' + Date.now(); movePend(E, E.id); E.made ??= new Date().toISOString(); /* HHM-1 A0: xếp Mới tạo đưa hàng vừa thêm lên đầu ngay (chưa chờ máy chủ trả ngày tạo) */ products.push(MOCK ? E : structuredClone(E)); /* bản thật: danh sách giữ bản sao, máy chủ từ chối thì hồ sơ còn nguyên E */
      if (MOCK) issue(E, products); /* H7 / H8: bản thật máy chủ cấp Mã số + mã tự sinh khi lưu */
      if (SL.lines.length) { no = 'ĐC-' + String(HH.adj.length + 1).padStart(4, '0'); HH.adj.push({ no, at: new Date().toISOString(), by, why: 'Tồn khi tạo hàng', lines: SL.lines.map((l) => ({ n: E.name + (l.k ? ' ' + vnE(E, l.k) : ''), o: 0, v: l.v })) }); }
    } else {
      /* giữ tồn đang có (bán / nhập trong lúc mở hồ sơ), không ghi đè bằng bản chụp lúc mở */
      const live = P(E.id)!;
      E.stock = live.stock;
      if (V && live.variants) for (const k of Object.keys(V.stock)) if (live.variants.stock[k] !== undefined) V.stock[k] = live.variants.stock[k];
      products[products.findIndex((p) => p.id === E.id)] = MOCK ? E : structuredClone(E);
      if (b0) edBase.set(E.id, b0);
      if (MOCK) issue(E, products);
      no = adjStock(SL.lines.map((l) => ({ pid: E.id, vid: l.k || null, v: l.v })), why.trim(), by);
    }
    const vd = isNew && V ? SL.lines.filter((l) => l.k && l.v > 0 && (V.ov?.[l.k]?.cm ?? cmOf(E)) !== 'cd' && V.cost?.[l.k]).length : 0;
    const nt = no ? ` · phiếu điều chỉnh${isNew && !MOCK ? '' : ' ' + no} (${SL.lines.length} dòng tồn · ${isNew ? 'Tồn khi tạo hàng' : why.trim()}${vd ? ` · vốn đầu ${vd} loại` : ''})` : ''; /* bản thật: số phiếu của hàng mới do máy chủ cấp khi gửi */
    /* MHG-1 A2: đã tự sửa giá lẻ / đơn vị / vốn → gợi ý giá bán chờ của hàng này bỏ (tránh áp số tính theo vốn cũ) */
    const pv = (p: E) => JSON.stringify([p.base, p.units, p.costFix, p.costMode, p.variants?.price, p.variants?.cost]);
    const dropS = !!orig && pos.pur.sug.some((x) => x.pid === E.id) && pv(orig) !== pv(E);
    const done = () => {
      rlAskOn(orig, E); /* RL-1 C4: nguồn đổi giá / tên → hộp gợi ý các cỡ */
      if (dropS) pos.setPur((s) => ({ ...s, sug: s.sug.filter((x) => x.pid !== E.id) }));
      toast(isNew ? `Đã thêm ${E.name} (${E.code})${nt}` : `Đã lưu ${E.name}${chg.length ? ` (${chg.length} thay đổi)` : ''}${nt}${dropS ? ' · bỏ gợi ý giá bán chờ của hàng này' : ''}`);
      if (mode && isNew) { HB.push({ id: E.id, name: E.name }); chain = { cat: E.cat, copy: mode === 'copy' }; onOpen(null, mode === 'copy' ? E.id : undefined); return; }
      onLeave(null, E.id);
    };
    if (MOCK) { done(); return; }
    setErr('Đang lưu lên máy chủ…');
    void saved(E.id).then((m) => { if (m) setErr(`Máy chủ chưa lưu: ${m}. Dữ liệu vẫn giữ trong hồ sơ: sửa rồi Lưu lại (Ctrl+Enter).`); else done(); });
  };
  saveRef.current = save;
  /* Esc = về danh sách (ô chọn / popup đang mở xử lý Esc trước); Ctrl+Enter = Lưu; Alt+A = thêm thuộc tính / thêm loại */
  const hk = useRef<(e: globalThis.KeyboardEvent) => void>(() => {});
  hk.current = (e) => {
    if (e.defaultPrevented || document.querySelector('[data-modal]')) return;
    if (pane && !root.current?.contains(document.activeElement)) return; /* H4: khung phải chỉ nhận phím khi focus ở trong khung */
    if (e.altKey && !e.ctrlKey && !isNew && (e.key === 'c' || e.key === 'C')) { e.preventDefault(); onOpen(null, E.id); return; } /* H5: Tạo giống nằm trong ⋯ — Alt+C vẫn chạy */
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); save(e.shiftKey && isNew ? 'copy' : undefined); return; }
    if (e.altKey && !e.ctrlKey && /^[1-7]$/.test(e.key)) { e.preventDefault(); goC(+e.key); return; } /* HHM-1 C: nhảy khung */
    if (e.altKey && !e.ctrlKey && isNew && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); save('new'); return; }
    if (e.altKey && (e.key === 'a' || e.key === 'A')) { e.preventDefault(); if (E.cb) { cbAdd.f(); return; } if (V) { setTab('gia'); setTimeout(() => vlKhai.open(), 30); } else toggleVar(true); return; }
    if (e.key === 'Escape') { e.preventDefault(); leave(); }
  };
  const hdr = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: globalThis.KeyboardEvent) => hk.current(e);
    document.addEventListener('keydown', k);
    setTimeout(() => {
      if (sec?.startsWith('loai:')) setTab('gia');
      else if (sec && sec !== 'tt') { setTab('gia'); document.getElementById('s-' + sec)?.scrollIntoView(); }
      else if (pane) return; /* H4: khung phải mở theo dòng → focus ở lại danh sách */
      else if (isNew && E.cb) document.getElementById('cb-p-0')?.focus(); /* CBX-1 R3 */
      else { const n = document.getElementById('e-name') as HTMLInputElement | null; n?.focus(); n?.select(); }
    }, 20);
    return () => document.removeEventListener('keydown', k);
  }, []);
  /* cỡ điện thoại: hàng tab đứng yên ngay dưới thanh trên cùng */
  useEffect(() => { const h = hdr.current; if (h) h.parentElement!.style.setProperty('--edh', h.offsetHeight + 'px'); });

  const set = <K extends keyof E,>(k: K, v: E[K]) => { E[k] = v; up(); };
  const txt = (fid: string, lb: string, k: 'name' | 'alias' | 'spec' | 'shelf' | 'code' | 'barcode', ph = '') =>
    <Fld id={fid} lb={lb}><input className="fld" id={fid} value={String(E[k] ?? '')} placeholder={ph} onChange={(e) => set(k, e.target.value)} /></Fld>;
  /* HH-10 A1: hàng cũ không cảnh báo "Giống…" (trước: Keo dán ống báo giống Băng keo non 72%); chỉ khi tạo mới hoặc đổi tên thành tên giống ≥ 90% */
  const dup0 = dupOf(E.name, E.id), dup = dup0 && (isNew || (E.name.trim() !== orig?.name.trim() && dup0.s >= 0.9)) ? dup0 : null, ask = useAsk(id ? '' : E.name); /* G3: chỉ khi tạo hàng mới */
  /* Lát 0 · 0-4: Mã SP gợi nhớ ≤ 8 ký tự theo tên + thương hiệu; ↓ ở ô trống nhận gợi ý đầu; mã đã có → báo + gợi ý khác */
  const cv = (E.code || '').trim(), sugs = codeSugsOf(E.name, E.brand, E.id), taken = !!cv && usedCodes(E.id).includes(cv);
  const codeFld = <Fld id="e-code" lb="Mã SP gợi nhớ">
    <input className={`fld ${taken ? 'bad' : ''}`} id="e-code" value={E.code ?? ''} placeholder={sugs[0] ?? 'tự sinh'} aria-invalid={taken} aria-describedby="e-csug"
      onChange={(e) => set('code', unVn(e.target.value)[0])} /* QVN-1: mã không có dấu — quét / gõ khi bộ gõ tiếng Việt bật (Ứ → WS) */ onKeyDown={(e) => { if (e.key === 'ArrowDown' && !cv && sugs[0]) { e.preventDefault(); set('code', sugs[0]); } }} />
    <div id="e-csug" data-testid="e-csug" className="flex flex-wrap items-center gap-1 mt-0.5 text-[11.5px] text-muted min-h-5">
      {taken ? <span data-testid="e-code-dup" className="text-danger"><b>Mã {cv} đã có</b> · chọn gợi ý:</span> : !cv && sugs.length > 0 ? <span>Gợi ý:</span> : <span>≤ 8 ký tự{!cv && ' · ↓ nhận gợi ý đầu'}</span>}
      {(!cv || taken) && sugs.map((c) => <button key={c} type="button" className="btn sm !h-6" data-cs={c} onClick={() => { set('code', c); document.getElementById('e-code')?.focus(); }}>{c}</button>)}
    </div></Fld>;
  const setWar = (v: string | null) => { if (v === null) { setWerr(true); return; } setWerr(false); if (v && sameWar(v, war.v)) v = ''; E.warrantyOwn = v !== ''; if (v) E.warranty = v; up(); };
  const setCm = (v: '' | 'bq' | 'cd') => { if ((v || cmI) === 'cd' && cmOf(E) !== 'cd') toCd(E); E.costMode = v === cmI ? '' : v; up(); };
  const setCh = (fk: ChF, on: boolean) => {
    if (fk === 'u' && V && chung(E, 'u') !== on) toast(uSwitch(E, on));
    const c = { ...E.ch }; if (on) delete c[fk]; else c[fk] = false; E.ch = c; up();
  };
  const cmSeg = <Seg id="e-cm" opts={[['', `Theo nhóm: ${CMN[cmI]}`], ...([['bq', 'Bình quân'], ['cd', 'Cố định']] as ['bq' | 'cd', string][]).filter(([x]) => x !== cmI)]} value={(E.costMode === cmI ? '' : E.costMode ?? '') as '' | 'bq' | 'cd'} onPick={setCm} />;
  /* nhóm giá: thêm (gợi ý theo hệ số nhóm) / bỏ (có hoàn tác) */
  const addGrp = (g: string) => { E.gp = { ...E.gp, [g]: V ? { pct: Math.round((1 - (HH.groups.find((x) => x.n === g)?.k ?? 1)) * 100) } : E.base ? { p: r100(E.base * (HH.groups.find((x) => x.n === g)?.k ?? 1)) } : {} }; up(); toast(`Thêm giá ${g}${V ? ' cho mọi loại' : ''} (gợi ý theo nhóm, sửa được)`); };
  const rmGrp = (g: string) => { const old = JSON.stringify({ gp: E.gp, units: E.units }); delete E.gp![g]; E.units.forEach((u) => { if (u.gp) delete u.gp[g]; if (u.gd) delete u.gd[g]; if (u.no) { u.no = u.no.filter((x) => x !== g); if (!u.no.length) delete u.no; } }); if (E.tiers) delete E.tiers[g]; up(); undo(`Đã bỏ giá ${g} khỏi hàng này: khách ${g} sẽ mua giá lẻ (chưa lưu)`, () => { const o = JSON.parse(old); E.gp = o.gp; E.units = o.units; up(); }); };
  const addGx = (k: string, g: string) => { const o = ovE(E, k); o.gx = [...(o.gx ?? []), g]; (o.gp ??= {})[g] = r100((V!.price[k] ?? 0) * (HH.groups.find((x) => x.n === g)?.k ?? 1)); up(); toast(`${vnE(E, k)}: thêm nhóm riêng ${g}`); };

  /* ---------- bật / tắt nhiều loại (GĐ4: rã / chuyển qua phiếu kho) ---------- */
  const dirty = () => sj(E) !== snap.current || !!stk.trim() || Object.keys(vstk).length > 0;
  const goDm = (t: string, idv: string | undefined, lb: string) => (idv && orig ? { t: lb, f: () => (dirty() ? toast('Lưu thay đổi trước (Ctrl+Enter) rồi mở Danh mục') : goTab(t, idv)) } : undefined);
  if (dirtyRef) dirtyRef.current = dirty;
  const toggleVar = (on: boolean) => {
    if (on) {
      if (!isNew && orig && !orig.variants) { setMOn(true); return; } /* hàng đang có: Chuyển (tồn, vốn, giá vào loại đầu tiên) */
      E.variants = { attrs: [], price: {}, stock: {} };
      const ip = inherit(E.cat || 'khac', 'pre'), ps = presetOf(ip.v);
      if (ps) { E.variants.attrs.push({ key: ps.d.key, label: ps.d.label, pre: ps.d.pre, suf: ps.d.suf, sp: ps.d.sp, kind: ps.d.kind, codes: ps.d.codes, values: [] }); toast(`Gõ giá trị ${ps.d.label} (bộ mẫu "${ps.x.n}" theo nhóm ${ip.from})`); }
      setTab('gia'); setTimeout(() => document.getElementById('a-new')?.focus());
    } else {
      if (!isNew && orig?.variants) { setSplit(vkeys(orig)); return; } /* hàng đang có: Rã thành hàng thường */
      delete E.variants;
    }
    up();
  };

  /* ---------- khối kho (hàng thường: k = null; loại: k) ---------- */
  const SL = stkL();
  /* Vốn đầu ("đồng ý VD-1…VD-4"): loại vốn bình quân có tồn khi tạo mà chưa gõ vốn đầu */
  const nVd = isNew && V ? SL.lines.filter((l) => l.k && l.v > 0 && (V.ov?.[l.k]?.cm ?? cmOf(E)) !== 'cd' && !V.cost?.[l.k]).length : 0;
  const kho = (k: string | null, pf: string, part?: 'ma' | 'kho' | 'von') => { /* HHM-1 C: Mã (khung 3) · Kho (khung 1 hàng mới / khung 4) */
    const N = k == null, cur = N ? E.stock : V!.stock[k!] ?? 0, s = N ? stk : vstk[k!] ?? '', x = parseStk(E, s), sid = N ? 'e-stk' : pf + 'st';
    const pv = !x ? (isNew ? 'Để trống = tồn 0.' : 'Để trống = không đổi.') : 'err' in x ? <b className="text-danger">⚠ {x.err}</b>
      : <>→ <b className="text-fg">{qf(x.v)} {mu}</b>{qConv(E, x.v) && ` (${qConv(E, x.v)})`}{!isNew && x.v !== cur && <b className="text-fg"> ({x.v > cur ? '+' : '−'}{qf(Math.abs(Math.round((x.v - cur) * 1000) / 1000))})</b>} · lưu thành phiếu điều chỉnh.</>;
    const vcm = N ? cmOf(E) : (V!.ov?.[k!]?.cm ?? cmOf(E)), lg = HH.clog.filter((c) => c.pid === E.id && (N || c.k === k)).slice(-1)[0];
    const vonIt = <>
        <Item k="Vốn" tid={N ? 'e-cost' : pf + 'von'}>{N ? cmSeg : <select className="fld !h-8 !w-auto" id={pf + 'cc'} aria-label={'Cách tính vốn ' + vnE(E, k!)} value={V!.ov?.[k!]?.cm ?? ''} onChange={(e) => { const w = ovE(E, k!); if (e.target.value) w.cm = e.target.value as 'bq' | 'cd'; else delete w.cm; tidy(E, k!); up(); }}>
          <option value="">{chung(E, 'cm') ? `chung (${CMN[cmOf(E)]})` : `theo hàng (${CMN[cmOf(E)]})`}</option>
          {(['bq', 'cd'] as const).filter((x) => x !== cmOf(E) || x === V!.ov?.[k!]?.cm).map((x) => <option key={x} value={x}>● {x === 'bq' ? 'bình quân' : 'cố định'}</option>)}</select>} {/* bỏ lựa chọn trùng cách tính đang kế thừa */}
          {vcm === 'cd' ? <><CTag cd /><CostU p={E} vid={N ? null : k} className="fld !h-8 !w-28 text-right" id={N ? 'e-cost' : pf + 'cost'} placeholder="chưa có" v={N ? (E.costFix != null ? E.costFix : nc ? null : costOf(E, null)) : V!.cost?.[k!] ?? null}
            onV={(v) => { if (N) set('costFix', v); else { V!.cost ??= {}; if (v) V!.cost[k!] = v; else delete V!.cost[k!]; up(); } }} /></>
            : N && isNew ? <><CTag cd={false} /><CostU p={E} className="fld !h-8 !w-28 text-right" id="e-cost0" label="Vốn đầu" placeholder="vốn đầu" v={E.cost0 ?? null} onV={(v) => set('cost0', v || null)} /></> /* vốn đầu: hàng mới BQ, đi kèm tồn khi tạo */
            : <><CTag cd={false} /><b>{nc ? 'chưa có' : cf(costOf(E, k)) + '/' + mu}</b></>}</Item>
</>;
    const vonNote = <>
        <div className="text-[11px] text-muted">{vcm === 'cd' ? `Vốn cố định: sửa tay, có nhật ký${lg ? ` · gần nhất ${lg.at} · ${lg.by} · ${cf(lg.o)} → ${cf(lg.v)}` : ''}` : N && isNew ? 'Vốn bình quân: vốn đầu tính cho tồn gõ lúc tạo (trống = chờ phiếu nhập đầu tiên), sau đó máy tự tính từ phiếu nhập' : 'Vốn bình quân: máy tự tính từ phiếu nhập'}
          {N && <> · Lần nhập gần nhất: {E.lastAt || '—'}{E.lastNcc ? ' · ' + E.lastNcc : ''}{E.lastAt && (over.last[pkey(E.id, null)] != null || (E.lastR && E.base)) ? ' · ' + buyTxt(lastBuy2(E, null)) + kgLast(E.id, null) : ''}</>}
          {!N && over.last[pkey(E.id, k)] != null && <> · Lần nhập gần nhất: {buyTxt(lastBuy2(E, k)) + kgLast(E.id, k)}</>}</div></>;
    /* HHD-1 C1: hàng thường — Vốn ở khung 2 (Đơn vị · giá · vốn), cạnh bảng giá */
    if (part === 'von') return N && !E.svc && !E.cb ? <Row lb="Vốn" tid="e-von"><Items>{vonIt}</Items>{vonNote}</Row> : null;
    return <>
      {N && part !== 'kho' && <Row lb="Mã" tid="e-ma"><Items>
        <Item k="Mã số"><b className="num" data-testid="e-no" title="H7: máy cấp, không sửa · dùng cho Excel, tem nội bộ, quét ở POS">{E.no || <span className="font-normal text-muted">cấp khi lưu: {noNext()}</span>}</b></Item>
      </Items><BarEd E={E} k="" pf="e-" up={up} /></Row>}
      {part === 'ma' ? null : E.svc ? <Row lb="Dịch vụ" tid="e-svc"><Items>{/* HH-5b: dịch vụ không tồn; vốn = trả đối tác ngoài mặc định (nhân viên làm = 0) */}
        <Item k="Kiểu hàng"><b>Dịch vụ (không tồn)</b>{!E.base && <span className="tag ml-1">gõ giá ở POS</span>}</Item>
        {role !== 'nv' && <Item k={<label htmlFor="e-svc-pay">Trả đối tác ngoài (mặc định)</label>}><CostIn className="fld !h-8 !w-28 text-right" id="e-svc-pay" placeholder="0" v={E.costFix ?? null} onV={(v) => set('costFix', v)} />/{mu}</Item>}
      </Items><div className="text-[11px] text-muted mt-1">Không vào Mua hàng / Cần mua / Kiểm kho. Đưa vào combo bán kèm được. Giá lẻ 0 = gõ nội dung (ghi chú) và giá trên dòng POS.</div></Row>
      : <Row lb="Kho" tid={N ? 'e-kho' : pf + 'kho'}><Items>
        <Item k={<label htmlFor={sid}>Tồn ({mu}) · đang {qf(cur)}{qConv(E, cur) && ` (${qConv(E, cur)})`}</label>}>
          <input className="fld !h-8 !w-32" id={sid} autoComplete="off" placeholder={isNew ? '0' : 'trống = không đổi'} value={s} readOnly={N && !!E.cut && (isNew || role !== 'nv')}
            title={N && E.cut ? (isNew ? 'Hàng cắt lẻ: tồn tự tính = cuộn nguyên × dài cuộn + đoạn dở (mục Hàng cắt lẻ)' : 'Hàng cắt lẻ: sửa tồn ở Sửa đoạn dở (mục Hàng cắt lẻ)') : undefined}
            onChange={(e) => { if (N) setStk(e.target.value); else { const n = { ...vstk }; if (e.target.value.trim()) n[k!] = e.target.value; else delete n[k!]; setVstk(n); } }} />
          {!isNew && <a className="hit text-[11.5px] underline whitespace-nowrap cursor-pointer" data-testid="e-tk" target="_blank" rel="noopener" title="Mở Thẻ kho ở tab mới (hộp này giữ nguyên chữ đang gõ)" href={`#/kho?tk=${encodeURIComponent(E.id)}${k ? '&vid=' + encodeURIComponent(k) : ''}`}>Thẻ kho ›</a>}</Item>
        {!isNew && (N || (SL.lines.length > 0 && vstk[k!] != null)) && <Item k={<label htmlFor={N ? 'e-why' : pf + 'why'}>Lý do</label>}><Combo id={N ? 'e-why' : pf + 'why'} label="Lý do chỉnh tồn" type="why" create free wrap="w-44" items={() => REASONS.map((r) => ({ v: r, t: r }))} value={why} onPick={setWhy} /></Item>}
        <Item k={<label htmlFor={N ? 'e-min' : pf + 'min'}>Tối thiểu</label>}>{N ? <DecIn className="fld !h-8 !w-20 text-right" id="e-min" v={E.min || null} set={(x) => set('min', x ?? 0)} /> : <TCell E={E} k={k!} f="min" id={pf + 'min'} up={up} />}</Item>
        {!N && vonIt}
      </Items>
        <div className="text-[11px] text-muted mt-1" id={N ? 'e-stk-pv' : pf + 'st-pv'} data-testid={N ? 'e-stk-pv' : undefined} aria-live="polite">{pv}</div>
        {!N && vonNote}
      </Row>}
    </>;
  };
  const detail = (k: string, i: number, pf: string) => <div className="flex flex-col" data-testid={'det-' + i}>
    <Row lb="Bảng giá" tid={pf + 'r-gia'}><PriceBlock von={pos.canCost} E={E} k={k} pf={pf} up={up} toast={toast} onTier={() => setTierK(k)} onRmGroup={() => {}} onAddGroup={(g) => addGx(k, g)} /></Row>
    {kho(k, pf)}
    <Row lb="Nhận diện" tid={pf + 'desc'}><DescCells E={E} k={k} pf={pf} up={up} /></Row>
    <Row lb="Mã" tid={pf + 'r-ma'}><Items><Item k="Mã SP">{skuOf(E, k)}</Item><Item k="Mã số"><b className="num" data-testid={pf + 'no'}>{noOf(E, k) || <span className="font-normal text-muted">cấp khi lưu</span>}</b></Item></Items>
      <BarEd E={E} k={k} pf={pf} up={up} /></Row>
    {!isNew && orig?.variants?.stock[k] !== undefined && <Row lb="Thao tác" tid={pf + 'r-tt'}><Items><button className="btn sm" id={pf + 'split'} onClick={() => setSplit([k])}>Tách ra hàng riêng…</button></Items></Row>}
  </div>;

  /* ---------- vẽ ---------- */
  /* HH-7: khung ảnh làm việc trên hàng trong danh sách (ảnh lưu ngay ở máy chủ), hồ sơ đang sửa nhận lại imgs */
  const live = isNew ? null : P(E.id) ?? null;
  const gal = <div className="mb-2"><Gallery p={live ?? E} draft={!live} mgr={role !== 'nv'} toast={toast} onChange={() => { if (live) E.imgs = live.imgs; up(); }}
    extra={V && <span className="block text-[11px] text-muted mt-1">ảnh chung · loại chưa có ảnh riêng dùng ảnh này</span>} />
    {V && live?.variants && (() => { /* ANH-2 ("đồng ý" 2026-11-28): ảnh riêng từng loại ngay dưới ảnh chung (trước: bảng loại › Nhận diện, phải bật cờ) */
      const ks = vkeys(E).filter((k) => live.variants!.stock[k] !== undefined), own = ks.filter((k) => group(live, k).length).length;
      return <details className="mt-1.5 text-[12.5px]" data-testid="vimg-box" open={own > 0 && ks.length <= 12}><summary className="cursor-pointer font-medium">Ảnh riêng từng loại · {own}/{ks.length} loại có ảnh riêng</summary>
        <div className="grid gap-1 mt-1 max-h-72 overflow-y-auto">{ks.map((k) => <div key={k} className="grid grid-cols-[minmax(0,110px)_minmax(0,1fr)] gap-2 items-center" data-vk={k}>
          <span className="min-w-0 [overflow-wrap:anywhere]">{vnE(E, k)}</span>
          <span className="flex items-center gap-1.5 min-w-0 flex-wrap"><Gallery small p={live} v={k} mgr={role !== 'nv'} toast={toast} onChange={() => { E.imgs = live.imgs; up(); }} />
            {!group(live, k).length && <span className="text-[11px] text-muted">dùng ảnh chung</span>}</span></div>)}</div></details>; })()}</div>;
  const desc = (fk: 'alias' | 'spec' | 'shelf', lb: string, ph: string) => <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-2 items-center py-0.5" data-f={fk}>
    <label className="text-[12.5px]" htmlFor={'e-' + fk}>{lb}{V && <span className="block text-[10.5px] text-muted">chung mọi loại</span>}</label>
    {!V || chung(E, fk) ? <input className="fld" id={'e-' + fk} list={fk === 'shelf' ? 'ke-list' : undefined} autoComplete="off" value={String(E[fk] ?? '')} placeholder={ph} onChange={(e) => set(fk, e.target.value)} />
      : <span className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted italic">mỗi loại tự điền · bảng loại › {fk === 'shelf' ? 'Kho' : 'Nhận diện'}<button type="button" className="btn sm not-italic" id={'ch-' + fk} onClick={() => setCh(fk, true)}>Dùng chung</button></span>}</div>;
  const effW = E.warrantyOwn ? E.warranty : war.v, wr = warParse(effW), fl = flagsOf(E), nchg = varChanges(E, orig).length;
  /* HHM-1 C: khung đang mở (hàng mới: Cơ bản + Giá & đơn vị (+ Loại); hồ sơ cũ: máy nhớ) · "Mở hết khung" máy nhớ */
  const [op, setOp0] = useState<number[]>(() => (isNew ? [2, 4] /* HHD-1: hàng mới mở sẵn Giá và Kho (tồn đầu) */ : lsGet('spos.ed.open', [2]))), [all, setAll0] = useState<boolean>(() => lsGet('spos.ed.all', false));
  const setOp = (x: number[]) => { setOp0(x); if (!isNew) lsPut('spos.ed.open', x); }, setAll = (v: boolean) => { setAll0(v); lsPut('spos.ed.all', v); };
  const tog = (n: number) => setOp(op.includes(n) ? op.filter((x) => x !== n) : [...op, n]);
  const goC = (n: number) => { if (!op.includes(n)) setOp([...op, n]); setTimeout(() => { const c = document.querySelector<HTMLElement>(`[data-card="${n}"]`); c?.scrollIntoView({ block: 'start' }); c?.querySelector<HTMLElement>('[data-testid^=card-]')?.focus(); }, 20); };
  /* H5: mục lục sáng mục đang xem (cuộn) · mục thiếu có chấm + chữ "thiếu" */
  const [curC, setCurC] = useState(1), body = useRef<HTMLDivElement>(null);
  /* HHO-1 C1: dải mục còn phần khuất bên trái / phải */
  const tabsRef = useRef<HTMLDivElement>(null), [tov, setTov] = useState({ l: false, r: false });
  const tabsOv = () => { const e = tabsRef.current; if (!e) return; const l = e.scrollLeft > 2, r = e.scrollLeft + e.clientWidth < e.scrollWidth - 2; setTov((o) => (o.l === l && o.r === r ? o : { l, r })); };
  useEffect(() => { const e = tabsRef.current; if (!e) return; tabsOv(); const ro = new ResizeObserver(tabsOv); ro.observe(e); return () => ro.disconnect(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const b = body.current; if (!b) return;
    const io = new IntersectionObserver((xs) => { const v = xs.filter((x) => x.isIntersecting).sort((a, c) => a.boundingClientRect.top - c.boundingClientRect.top)[0]; if (v) setCurC(+(v.target as HTMLElement).dataset.card!); }, { root: getComputedStyle(b).overflowY === 'auto' ? b : null, rootMargin: '0px 0px -60% 0px' });
    b.querySelectorAll('[data-card]').forEach((c) => io.observe(c)); return () => io.disconnect();
  });
  const miss: Record<number, boolean> = { 1: !E.name.trim(), 2: !E.svc && (nc || (!V && !E.cb && !E.base)) };
  setTab0.current = (t) => { if (t === 'gia') setOp([...new Set([...op, 2, ...(V ? [] : [6])])]); }; /* HHV-1: hàng nhiều loại — loại ở khung 2 */
  /* CN-1 W1: đơn vị chính = tịnh (tự tính thì khoá); đơn vị phụ = cân cả bì (chỉ khi có bì) → "30 kg hàng + bì 0,8 kg · chỉ để chở" */
  const kgF = kgFrom(E), kg0 = kgOf(E);
  const kgCell = (u: Unit, j: number) => {
    if (kgF === 'svc' || (j && (u.w || kgF !== 'tay' && kgF !== 'kg' && kgF !== 'can'))) return null;
    if (!j) return kgF === 'tay'
      ? <span className="inline-flex flex-wrap items-center gap-1 text-[12px]" data-testid="u-kg">· tịnh <KgIn id="u-kg-0" label={'Cân nặng tịnh 1 ' + u.n} v={u.kg} set={(x) => { if (x) u.kg = x; else delete u.kg; up(); }} />
        kg{famOf(E) === 'l' ? ' / 1 lít (tỷ trọng)' : ''}{V ? <span className="text-muted">· loại riêng: bảng loại › Kho</span> : null}</span>
      : <span className="text-[12px] text-muted" data-testid="u-kg">· tịnh {kgF === 'kg' ? '1 kg (tự)' : kgF === 'can' ? `${kgTxt(kg0 ?? 0)} (tự · đơn vị Cân)` : kg0 == null ? 'tự cộng · thành phần chưa đủ cân nặng' : `tự cộng ${kgTxt(kg0)}`}</span>;
    const bi = kgBi(kg0, u.f, u.kgb);
    return <span className="inline-flex flex-wrap items-center gap-1 text-[12px]" data-testid={'u-kgb-' + j}>· cả bì <KgIn id={'u-kgb-' + j} label={'Cân cả bì 1 ' + (u.n || 'đơn vị phụ')} ph="không bì" v={u.kgb} set={(x) => { if (x) u.kgb = x; else delete u.kgb; up(); }} />kg
      {bi != null && <span className={bi < 0 ? 'text-danger font-semibold' : 'text-muted'}>{bi < 0 ? 'cả bì nhỏ hơn hàng — kiểm lại' : `= ${kgTxt(kg0! * u.f)} hàng + bì ${kgTxt(bi)} · chỉ để chở`}</span>}</span>;
  };
  const unitsEd = <div className="flex flex-col gap-1" data-testid="d-u">{E.units.map((u, j) => <div key={j} className="flex flex-wrap items-center gap-1">
    <Combo id={'u-n-' + j} text={(v) => v} label={'Tên đơn vị ' + (j + 1)} type="unit" create free ph="VD bịch" wrap="w-24 flex-none" items={unitItems} value={u.n} onPick={(v) => { renUnit(E, j, v); up(); }} />
    {j ? <>= <DecIn className="fld !h-7 !w-14 text-right" id={'u-f-' + j} placeholder="mỗi loại" aria-label={'Hệ số chung ' + u.n} v={u.f || null} set={(x) => { u.f = x ?? 0; up(); }} /> {mu} · giảm
      <DecIn className="fld !h-7 !w-14 text-right" id={'u-d-' + j} aria-label={'% giảm ' + u.n} v={u.disc} placeholder="0" set={(v) => { if (v == null) delete u.disc; else u.disc = v; up(); }} />%</> : <span className="text-[11px] text-muted">chính</span>}
    <button type="button" className={`btn sm !h-6 !px-1.5 ${E.saleUnit === u.n ? 'pri' : ''}`} aria-pressed={E.saleUnit === u.n} aria-label={'Bán mặc định ' + u.n} onClick={() => set('saleUnit', u.n)}>bán</button>
    <button type="button" className={`btn sm !h-6 !px-1.5 ${E.buyUnit === u.n ? 'pri' : ''}`} aria-pressed={E.buyUnit === u.n} aria-label={'Mua mặc định ' + u.n} onClick={() => set('buyUnit', u.n)}>mua</button>
    {kgCell(u, j)}
    {j > 0 && (role === 'chu' || role === 'nha' /* QD-1: chỉ Chủ / Người nhà bật (máy chủ kiểm lại) · một đơn vị / hàng */
      ? <label className="inline-flex items-center gap-1 text-[12px] cursor-pointer max-sm:min-h-11" title={`Ô hàng / giỏ / Alt+I hiện 1 ${E.units[0].n} ≈ bao nhiêu ${u.n || 'đơn vị này'}`}><input type="checkbox" id={'u-rv-' + j} checked={!!u.rv}
          onChange={(e) => { E.units.forEach((x) => delete x.rv); if (e.target.checked) u.rv = true; up(); }} />quy đổi ngược{u.rv && u.f > 0 && <span className="text-muted num" data-testid={'u-rv-t-' + j}>: 1 {E.units[0].n} {rvTxt(1, u)}</span>}</label>
      : u.rv && <span className="text-[11px] text-muted">quy đổi ngược</span>)}
    {!j && (role === 'chu' || role === 'nha') && <label className="inline-flex items-center gap-1 text-[12px] cursor-pointer max-sm:min-h-11" title="NKG-1: phiếu nhập hỏi số kg × giá/kg, nhớ giá/kg lần trước"><input type="checkbox" id="u-nkg-v" checked={!!u.nkg}
      onChange={(e) => { if (e.target.checked) u.nkg = true; else delete u.nkg; up(); }} />NCC tính tiền theo kg</label>}
    {j > 0 && <button className="btn sm ghost !h-6 !px-1.5" aria-label={'Bỏ đơn vị ' + u.n} onClick={() => { dropUnit(E, j); up(); }}>✕</button>}</div>)}
    <button className="btn add sm self-start" id="u-add" onClick={() => { E.units.push({ n: '', f: 0 }); up(); setTimeout(() => document.getElementById('u-n-' + (E.units.length - 1))?.focus()); }}>+ Đơn vị phụ</button></div>;
  /* HHM-1 C (DUYỆT WIREFRAME hhm-1.html): một cột 6 khung theo mức dùng · khung đóng 1 dòng tóm tắt · mục lục trái (Alt+1…6) · LƯU + Lưu ▾ */
  const k1 = <>
    {E.merged && (() => { const t = nowTxt(E.id), tp = E.merged.pid; return <div className="alert warn mb-1.5 flex flex-wrap items-center gap-2 text-[12.5px]" data-testid="e-merged">Lưu trữ · đã gộp vào <b>{t ?? tp}</b> ({E.merged.no})
      {t && <button className="btn sm" id="e-merged-open" onClick={() => onLeave(null, tp)}>Mở hàng đích</button>}</div>; })()}
    <div className="min-w-0">{gal}{/* ảnh trên tên hàng: 3 ảnh không bị bóp cột hẹp */}
      <div className="min-w-0">{txt('e-name', 'Tên hàng *', 'name', 'VD: Ống PVC Hoa Sen')}
        {ask.a && <AskLoai a={ask.a} unit={E.units[0]?.n} mgr onOwn={ask.own} onUse={() => onOpen(ask.a!.p.id)}
          onAdd={() => { edPre.v = { k: ask.a!.k }; onOpen(ask.a!.p.id); toast(`Đã thêm loại ${vnE(ask.a!.p, ask.a!.k)} vào ${ask.a!.p.name}: gõ giá lẻ (khung Giá) rồi lưu`); }} />}
        {!ask.a && dup && <div className="alert warn mt-1.5 !py-1 flex items-center gap-1.5 text-[12px]" data-testid="e-dup" title="Khác hàng thì cứ lưu (ITM-03)"><span className="min-w-0 truncate">⚠ Giống <b>{dup.p.name}</b> ({Math.round(dup.s * 100)}%) · có thể đã có hàng này</span>
          <button className="btn sm shrink-0" id="dup-open" onClick={() => onLeave(null, dup.p.id)}>Mở hàng cũ</button></div>}
        <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-2 mt-1.5">
          <Fld id="e-cat" lb="Nhóm hàng *" go={goDm('nhom', E.cat, 'Nhóm')}><Combo id="e-cat" label="Nhóm hàng" type="cat" items={leafItems} text={(v) => catOf(v)?.c.name} value={E.cat} onPick={(v) => set('cat', v)} /><div className="text-[11.5px] text-muted mt-0.5">chỉ chọn nhóm lá</div></Fld>
          {codeFld}</div></div></div>
    {/* HHD-1 C1: Trạng thái + Không bán ở POS về khung Cơ bản (trước ở khung Mã) */}
    <Row lb="Bán" tid="e-ban"><Items>
        <Item k={<label htmlFor="e-st">Trạng thái</label>}><select className="fld !h-8 !w-auto" id="e-st" value={E.st ?? 'ban'} onChange={(e) => set('st', e.target.value as E['st'])}>{Object.entries(ST).filter(([v]) => v !== 'ncc' || role !== 'nv' || E.st === 'ncc').map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Item>

    <label className="flex items-center gap-1.5 "><input type="checkbox" id="e-nopos" checked={!!E.nopos} onChange={(e) => set('nopos', e.target.checked)} /> Không bán ở POS
      <span className="text-[11px] text-muted" title="ẩn khỏi lưới và ô tìm ở POS · vẫn có tồn, vẫn nhập hàng, vẫn nằm trong combo; bán combo vẫn trừ kho hàng này">(?)</span></label>
      {!isNew && orig && (role === 'chu' || role === 'nha') && (() => { const lp = P(orig.id); if (!lp) return null; const on = prioLive(lp), pr = lp.prio; /* UT-1 W3: cờ ghi riêng (máy chủ), không theo nút LƯU hồ sơ */
        return <Item k="Ưu tiên bán"><span className="inline-flex flex-wrap items-center gap-1.5 text-[12.5px]" data-testid="e-ut">{on ? <span className="[overflow-wrap:anywhere]">{pr!.vs?.length ? pr!.vs.map((k) => vn(lp, k)).join(', ') : 'cả hàng'}{pr!.until ? ' · đến ' + fmtD(pr!.until) : ''}</span> : <span className="text-muted">không</span>}
          <button type="button" className="btn sm" data-testid="e-ut-edit" onClick={() => setUt(true)}>{on ? 'Sửa…' : 'Cắm cờ…'}</button></span></Item>; })()}</Items>{E.st === 'ncc' && <NccBox E={E} isNew={isNew} />}</Row>
  </>;
  const k3 = <>{!V && kho(null, '', 'ma')}
    <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-2 mt-1.5">
      <Fld id="e-brand" lb="Thương hiệu" go={goDm('th', E.brand, 'Thương hiệu')}><Combo id="e-brand" text={(v) => v} label="Thương hiệu" type="brand" create free items={() => brands().map((b) => ({ v: b, t: b }))} value={E.brand} onPick={(v) => set('brand', v)} /></Fld>
      <Fld id="e-line" lb="Dòng hàng" go={goDm('dong', E.line, 'Dòng hàng')}><Combo id="e-line" text={(v) => v} label="Dòng hàng" type="line" create free ph="không thuộc dòng nào" items={() => allLines().map((b) => ({ v: b, t: b }))} value={E.line ?? ''} onPick={(v) => set('line', v)} /><div className="text-[11.5px] text-muted mt-0.5">gom các hãng cùng loại để so giá ở POS</div></Fld></div>
    <div className="mt-1.5" data-testid="e-desc">{desc('alias', 'Tên phụ', 'tên lóng, tìm được')}{desc('spec', 'Quy cách (chữ)', 'VD: dài 4 m')}
      <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-2 items-start py-0.5" data-f="sz"><label className="text-[12.5px] pt-1.5" htmlFor="e-sz">Kích thước{V && <span className="block text-[10.5px] text-muted">chung · loại riêng: bảng loại › Nhận diện</span>}</label>
        <SzIn id="e-sz" label="Kích thước (không in)" v={E.sz} cat={E.cat} onV={(v) => set('sz', v)} /></div></div>
  </>;
  /* BH-5 ("đồng ý" 2026-11-29, wireframe bh-5.html W1): xếp theo việc — hạn → điều kiện → phí xe gửi NCC → serial → xem trước dòng in; không BH → ẩn phần dưới */
  const xi = xeInh(E.cat || 'khac'), xv = effXe(E), noW = wr.k === 'none';
  const setXe = (k: 'd' | 's', v: number | null) => { E.xe = { ...(E.xe ?? xi.v), [k]: v ?? 0 }; up(); };
  const k5 = <div data-testid="e-wsr">
    <Row lb="Hạn bảo hành"><WarBox id="e-war" value={E.warrantyOwn ? E.warranty : ''} inh={'Theo nhóm: ' + war.v} inhVal={war.v} onChange={setWar} />
      <div className="text-[11px] text-muted mt-0.5">12 = 12 tháng · 7n = 7 ngày · 1 năm · k = không</div></Row>
    {!isNew && pos.role !== 'nv' && <Row lb="Bộ KM"><KmOfItem pid={E.id} toast={pos.toast} /></Row>}{/* KM-1 đợt 2 W6 */}
    {!noW && <>
      <Row lb="Điều kiện BH">{(() => { const iw = inherit(E.cat || 'khac', 'warN'); /* DV-4 điều kiện BH riêng: theo nhóm / ghi riêng, in dưới tên món */
        return <div className="flex flex-col gap-1" data-testid="e-wn"><Radios label="Điều kiện BH riêng" at="data-wn" value={E.warNoteOwn ? '1' : '0'} opts={[['0', 'Theo nhóm'], ['1', 'Ghi riêng']]} onPick={(v) => { E.warNoteOwn = v === '1'; if (v === '1' && !E.warNote) E.warNote = iw.v; up(); }} />
          {E.warNoteOwn ? <input id="e-wn" className="fld" maxLength={150} aria-label="Điều kiện BH riêng của hàng" placeholder="VD: không BH khi cháy cuộn dây do điện yếu · trống = không có" value={E.warNote ?? ''} onChange={(e) => set('warNote', e.target.value)} />
            : <span className="text-[12px] text-muted" data-testid="e-wn-inh">{iw.v ? `Theo nhóm ${iw.from}: ${iw.v}` : 'Nhóm chưa ghi: chỉ in quy định chung'}</span>}</div>; })()}</Row>
      <Row lb="Phí xe gửi NCC" tid="e-xe"><div className="flex flex-col gap-1">
        <Radios label="Phí xe gửi NCC" at="data-xe" value={E.xe != null ? '1' : '0'} opts={[['0', `Theo nhóm${xi.from ? ' ' + xi.from : ''}: ${xeTxt(xi.v)}`], ['1', 'Riêng']]} onPick={(v) => { E.xe = v === '1' ? { ...xi.v } : null; up(); }} />
        {E.xe != null && <span className="flex flex-wrap items-center gap-x-3 gap-y-1">{(['d', 's'] as const).map((k) => <label key={k} className="inline-flex items-center gap-1.5 text-[12.5px]">{k === 'd' ? 'NCC đổi' : 'NCC sửa'}
          <NumInput id={'e-xe-' + k} money className="fld !h-8 !w-28 text-right num" placeholder="không thu" value={E.xe?.[k] || null} onCommit={(v) => setXe(k, v)} live={(v) => setXe(k, v)} />đ</label>)}</span>}
        <span className="text-[11px] text-muted">Còn hạn BH, phải gửi NCC: khách chịu · trống = không thu (cửa hàng chịu) · NCC không sửa được: theo phí NCC sửa</span></div></Row>
      <Row lb="Serial"><label className="flex items-center gap-1.5 text-[12.5px]"><input type="checkbox" id="e-ser" checked={!!E.ser} onChange={(e) => set('ser', e.target.checked)} /> Ghi model / serial khi bán <span className="text-muted">(không bắt buộc · hiện "＋ serial" trên dòng giỏ)</span></label></Row>
      <Row lb="In trên phiếu BH" tid="e-wpv"><span className="text-[12px] text-muted">BH {wr.k === 'val' ? wr.text : effW}{xv.d || xv.s ? ` · Còn hạn, gửi NCC: ${xeTxt(xv, true)} (khách chịu)` : ''}</span></Row>
    </>}</div>;
  /* HH-8: cột phải thêm Bán lẻ (cắt lẻ · lượng nhỏ) + Đi kèm (dòng rộng) — chuyển từ cột trái */
  /* RLN-1 C4 ("DUYỆT WIREFRAME" 2026-12-23, wireframes/rln-1.html D): một khối nhìn là biết hàng bán lẻ kiểu nào — Lượng nhỏ · Ra lẻ · Đong lẻ · Cắt lẻ, mỗi dòng mở đúng hộp đang có */
  const inh = smInh(E.cat), rzs = orig ? rlOf(orig) : [], rlNo = isNew ? 'Lưu hàng trước rồi chia cỡ' : orig ? rlWhy(P(orig.id) ?? orig) : '', rlOk = !rlNo && !!orig && (role === 'chu' || role === 'nha');
  const smSt = !measurable(E) ? 'Cần đơn vị gốc kg / lít / m' : E.small == null ? (inh.v.length ? `Theo nhóm ${inh.from}: ${inh.v.length} lượng nhanh` : 'Tắt (nhóm chưa đặt)') : E.small.length ? `Riêng: ${E.small.length} lượng nhanh` : 'Tắt';
  const smOn = measurable(E) && (E.small == null ? inh.v.length > 0 : E.small.length > 0);
  const pourSz = E.pour ? Object.keys(E.pour.size).filter((k) => E.pour!.on.includes(k)) : [];
  const using = [smOn && 'Lượng nhỏ', rzs.length > 0 && 'Ra lẻ', pourSz.length > 0 && 'Đong lẻ', !!E.cut && 'Cắt lẻ'].filter(Boolean).join(' · ');
  const bRow = 'grid grid-cols-[84px_minmax(0,1fr)_auto] max-sm:grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 items-center py-1 border-b border-line last:border-b-0 text-[12.5px]';
  const ban = <Row lb="Bán lẻ" tid="r-ban"><div className="flex flex-col min-w-0" data-testid="e-banle">
    <span className="text-[11.5px] text-muted" data-testid="e-ban-use">{using ? 'Đang dùng: ' + using : 'Chưa bán lẻ kiểu nào'}</span>
    <details className="border-b border-line" data-testid="e-small-box" open={smOpen} onToggle={(e) => setSmOpen(e.currentTarget.open)}>
      <summary className={`${bRow} !border-b-0 cursor-pointer list-none [&::-webkit-details-marker]:hidden`}><b className="max-sm:col-span-2">Lượng nhỏ</b><span className={`min-w-0 [overflow-wrap:anywhere] ${smOn ? '' : 'text-muted'}`} data-testid="e-ban-sm">{smSt}</span>
        {measurable(E) && <span className="btn sm max-sm:min-h-11">{smOpen ? 'Thu' : 'Sửa'}</span>}</summary><SmallSec E={E} up={up} toast={toast} /></details>
    <div className={bRow} data-testid="e-ban-rl"><b className="max-sm:col-span-2">Ra lẻ</b><span className={`min-w-0 [overflow-wrap:anywhere] ${rzs.length ? '' : 'text-muted'}`}>{rlNo || (rzs.length ? `${rzs.length} cỡ: ${rzs.map((z) => `${z.cb?.rln || z.name} (còn ${String(stockOf(z, null)).replace('.', ',')})`).join(' · ')}` : 'Chưa có')}</span>
      {rlOk && <button type="button" className="btn sm max-sm:min-h-11" data-testid="e-ban-rlb" onClick={() => setRl(true)}>{rzs.length ? 'Sửa' : 'Chia cỡ'}</button>}</div>
    <div className={bRow} data-testid="e-ban-pour"><b className="max-sm:col-span-2">Đong lẻ</b><span className={`min-w-0 ${pourSz.length ? '' : 'text-muted'}`}>{pourSz.length ? `Đong cỡ ${pourSz.join(', ')} · sửa ở Loại & giá` : 'Chỉ hàng sơn có cỡ lon'}</span><span /></div>
    <div className="py-1 text-[12.5px]" data-testid="e-ban-cut"><label className="flex items-center gap-1.5"><input type="checkbox" id="e-cut" checked={!!E.cut} onChange={(e) => set('cut', e.target.checked ? { roll: 100, keep: 1 } : null)} /> <b className="whitespace-nowrap">Cắt lẻ</b> <span className="text-muted min-w-0">cuộn / tấm, bán theo mét, có đoạn dở</span></label>
      {E.cut && <CutBox E={E} up={up} isNew={isNew} mgr={role !== 'nv'} setStk={setStk} toast={toast} />}{/* CL-2: cuộn nguyên + đoạn dở khi tạo hàng · Sửa đoạn dở */}</div>
  </div></Row>;
  const kem = <Row lb="Đi kèm" tid="r-kem"><KemSec pid={isNew ? null : E.id} name={E.name} mgr={role !== 'nv'} toast={toast} /></Row>; // HH-7 hàng đi kèm (lưu ngay, không qua nút Lưu)
  /* HH-8C4: bỏ ô "Hàng có nhiều loại" — bật bằng + Thêm loại (Alt+A); tắt bằng nút cuối danh sách loại */
  const unvar = V && <button className="btn sm ghost mt-2" id="e-unvar" onClick={() => toggleVar(false)}>{isNew || !orig?.variants ? 'Bỏ nhiều loại (về hàng thường)' : 'Rã thành hàng thường…'}</button>;
  /* HHV-1 V1: hàng nhiều loại — khung 2 = Loại & giá (thuộc tính · chung · bảng loại); khung 6 = bán lẻ · đi kèm · rã */
  const chungBox = V && <ChungBox E={E} up={up} toast={toast} onTier={() => setTierK(null)} setCh={setCh} cm={cmSeg} unitsEd={unitsEd} />;
  /* CBX-1: combo — khung 2 Thành phần & giá (CbCard), lưu cùng hồ sơ · Đóng / Rã ngay trong hồ sơ (PackBox) */
  const setCbRows = (r: CbRow[]) => { setCbRows0(r); cbSync(E, r); setCbE([]); up(); };
  const onPack = async (m: 'd' | 'r') => { const w = m === 'd' ? 'Đóng' : 'Rã'; if (dirty() && !await sure(`${w} theo công thức đã lưu?`, { d: 'Hồ sơ có thay đổi chưa lưu, chưa tính vào lần này.', ok: w + ' theo bản đã lưu' })) return; setPk(m); };
  const okSync = () => { const s = P(E.id); if (s) { E.pAt = s.pAt; E.tA = s.tA; } up(); }; /* HHG-1: Đã duyệt giá → mốc mới vào bản đang sửa */
  const qcB = !E.svc && <QcBox E={E} up={up} toast={toast} />; /* QC-1 · HHD-1: quy cách đóng gói cạnh đơn vị (khung 2) */
  const k2 = V ? <div id="s-loai">{!isNew && <GdLine p={E} onOk={okSync} />}<VarList E={E} orig={orig} up={up} toast={toast} chungBox={chungBox} onTier={(k) => setTierK(k)} detail={detail} isNew={isNew} stk={vstk} setStk={setVstk} />{qcB}</div>
    : <>{!isNew && <GdLine p={E} onOk={okSync} /> /* HH-6 mốc đổi giá + lịch sử */}
      {E.cb && <Row lb="Thành phần" tid="r-cb"><CbCard E={E} rows={cbRows} setRows={setCbRows} up={up} mgr={pos.canCost} edit={role !== 'nv'} chu={role === 'chu'} isNew={isNew} err={cbE} onPack={onPack} /></Row>}
      <Row lb="Bảng giá" tid="r-gia"><PriceBlock von={pos.canCost} E={E} k={null} pf="" up={up} toast={toast} onTier={() => setTierK(null)} onRmGroup={rmGrp} onAddGroup={addGrp} noU={!!E.cb} mgr={role === 'chu' || role === 'nha'} />
        {!isNew && !E.cb && <RebaseBox E={E} orig={orig} up={up} />}
        <Items><Item k={<label htmlFor="e-floor">Giá sàn</label>}><input className="fld !h-8 !w-32 text-right" id="e-floor" inputMode="numeric" placeholder="chưa đặt" value={E.floor ? fmt(E.floor) : ''} onChange={(e) => set('floor', money(e.target.value))} />
          <span className="text-[11px] text-muted">dưới mức này cần PIN · gợi ý 85% = {fmt(r100((E.base || 0) * 0.85))}</span></Item></Items></Row>
      {kho(null, '', 'von')}{/* HHD-1 C1: vốn cạnh bảng giá */}
      {kgF !== 'svc' && <Row lb="Cân nặng" tid="r-kg"><div className="flex flex-col gap-1" data-testid="d-kg">{E.units.map((u, j) => (j && (u.w || !u.n) ? null : <div key={j} className="flex flex-wrap items-center gap-1 text-[12.5px]"><b>{u.n || '?'}</b>{kgCell(u, j)}</div>))}
        <span className="text-[11px] text-muted">Chỉ để chở / in, không đổi giá, tồn. Đơn vị phụ để trống = không bì.</span></div></Row>}{qcB}</>;
  const k4a = E.cb && !E.cb.pack ? <p className="text-[12px] text-muted m-0" data-testid="e-k4cb">Bán kèm: tồn theo thành phần · làm được <b className="text-fg">{canMake(E).n}</b> {mu} · vốn = tổng vốn thành phần lúc bán.</p>
    : E.cb && isNew ? <p className="text-[12px] text-muted m-0">Combo đóng sẵn mới: lưu xong bấm Đóng bộ ở khung 2.</p>
    : V ? <p className="text-[12px] text-muted m-0" data-testid="e-k4v">Cách tính vốn, tối thiểu chung: khung 2 › Chung cho mọi loại · tồn, vốn, tối thiểu từng loại: khung 2 › bảng loại › thẻ <b>Kho</b> (Alt+2).</p> : <div id="s-ton">{kho(null, '', 'kho')}</div>; /* HHD-1 C1: hàng mới nhập tồn đầu ở khung 4 */
  const k4 = <>{k4a}{!E.svc && !E.cb && <div className="mt-1.5" data-testid="e-kho-ke">{desc('shelf', 'Kệ', 'VD: Kệ A1')}<KeList /></div>}</>; /* HHD-1 C1: Kệ về khung Kho */
  /* HHD-1 C1: Thuộc combo · Dịch vụ gợi ý (trước ở khung Mã) */
  const bk = !V && ((!E.svc && !E.cb) || (!isNew && !E.cb && inCombos(E.id).length > 0)) ? <Row lb="Bán kèm" tid="e-bk"><Items>
        {!isNew && !E.cb && inCombos(E.id).length > 0 && <Item k="Có trong công thức"><div className="min-w-0"><CbIn pid={E.id} />
          {(E.st === 'ngung' || E.st === 'luu') && <div className="alert warn mt-1" data-testid="e-cb-warn">Đang nằm trong {inCombos(E.id).length} combo: {inCombos(E.id).map((b) => b.name).join(', ')}. Các combo này sẽ mang nhãn ⚠ thành phần ngừng bán.</div>}</div></Item>}
        {!E.svc && !E.cb && <Item k={<label htmlFor="e-sug">Dịch vụ gợi ý</label>}>{/* HH-5b b2: POS hiện nút ＋ dịch vụ này trên dòng hàng (không tự thêm) */}
          <select className="fld !h-8 !w-auto max-w-[220px]" id="e-sug" value={E.sug ?? ''} onChange={(e) => set('sug', e.target.value)} /* '' = bỏ (gửi lên để máy chủ xoá) */>
            <option value="">— không</option>{products.filter((p) => p.svc && p.st !== 'luu').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Item>}

</Items></Row> : null;
  const k6 = E.cb ? <div id="s-loai">{kem}</div> : V ? <div>{ban}{kem}{unvar}</div>
    : <div id="s-loai">{ban}{bk}{kem}
      <button className="block w-full text-left mt-3 border-2 border-dashed border-line text-add rounded-lg p-2.5 text-[13px] cursor-pointer hover:border-add hover:bg-soft" id="e-addv" onClick={() => toggleVar(true)}>+ Thêm loại: hàng có nhiều cỡ / màu / dung tích?<K>Alt+A</K></button></div>;
  const stT = V ? `${vkeys(E).length} loại` : `tồn ${qf(E.stock)} ${mu}`;
  const CARDS0: [number, string, ReactNode, ReactNode][] = [
    [1, 'Cơ bản', '', k1],
    [2, E.cb ? 'Công thức & giá' : V ? 'Loại & giá' : 'Đơn vị · giá · vốn', E.cb ? `${E.cb.items.length} thành phần · giá ${E.base ? fmt(E.base) : '—'}` : V ? `${vkeys(E).length} loại · giá ${priceTxt(E)}` : `giá lẻ ${E.base ? fmt(E.base) : '—'} / ${mu}${E.units.length > 1 ? ` · ${E.units.length} đơn vị` : ''}${E.floor ? ` · sàn ${fmt(E.floor)}` : ''} · vốn ${vonTxt(E)}${qcTxt(E, null, false) ? ' · quy cách ' + qcTxt(E, null, false) : ''}`, k2],
    [3, 'Mã & nhận diện', `${V ? 'mã từng loại: bảng loại · ' : ''}Mã số ${E.no || 'cấp khi lưu'} · ${E.barcode ? 'mã vạch ' + E.barcode : 'mã vạch tự sinh'} · ${E.brand || 'chưa có thương hiệu'}${E.spec ? ' · quy cách: ' + E.spec : ''}`, k3],
    [4, 'Kho', `${stT}${!V && E.min ? ` · tối thiểu ${qf(E.min)}` : ''}${E.shelf ? ' · kệ ' + E.shelf : ''}`, k4],
    [5, 'Bảo hành · serial', wr.k === 'none' ? `BH không${E.warrantyOwn ? '' : ' (theo nhóm)'}` : `BH ${wr.k === 'val' ? wr.text : effW || '—'}${E.warrantyOwn ? '' : ' (theo nhóm)'} · xe gửi NCC: ${xeTxt(effXe(E))} · ${E.ser ? 'ghi serial' : 'không serial'}`, k5],
    [6, E.cb ? 'Đi kèm' : V ? 'Bán lẻ · đi kèm' : 'Bán lẻ · đi kèm · loại', `${E.cut ? 'cắt lẻ' : 'không cắt lẻ'} · ${E.small != null ? 'có lượng nhỏ' : 'không lượng nhỏ'}${V ? ' · rã thành hàng thường' : ' · 1 loại'}`, k6],
    [7, 'Thông số', (() => { const t = tplOf(E.cat || 'khac'), n = Object.keys(E.ts ?? {}).length; return n ? Object.entries(E.ts!).slice(0, 3).map(([k, v]) => tsTxt(k, v)).join(' · ') + (n > 3 ? ` · +${n - 3}` : '') : t.length ? `chưa nhập (${t.length} trường theo nhóm)` : 'chưa có'; })(), <TsCard E={E} up={up} toast={toast} />]]; /* TS-1 */
  const CARDS = E.st === 'ncc' ? CARDS0.filter(([n]) => n !== 4) : CARDS0; /* HHD-1 đợt 2: hàng Chưa bán (NCC có) không tồn → ẩn khung Kho */
  return (
    <div ref={root} className="flex-1 min-h-0 flex flex-col overflow-auto md:overflow-hidden" data-testid="ed" data-pane={pane ? '' : undefined}>
      <div ref={hdr} className="sticky top-0 z-30 bg-surface border-b border-line shadow-[var(--sh)] px-2.5 py-1.5 shrink-0" data-testid="e-head">
        <div className="flex flex-wrap items-center gap-1.5">
          {pane ? <button className="btn sm ghost ib" data-testid="e-close" aria-label="Đóng khung hồ sơ (Esc)" title="Đóng khung · Esc" onClick={() => leave()}><X /></button>
            : <button className="btn sm" onClick={() => leave()}><ArrowLeft />Danh sách<K>Esc</K></button>}
          <h2 className={`flex-1 text-[15px] font-bold m-0 ${pane ? 'min-w-0 truncate' : 'min-w-[180px] max-[359px]:min-w-[120px]'}`} data-testid="e-sum" title={pane ? E.name || orig?.name : undefined}>{isNew ? (from ? 'Tạo giống · ' + P(from)?.name : 'Thêm hàng mới') : 'Hồ sơ · ' + (E.name || orig!.name)}
            <span className={`text-[12px] text-muted font-normal max-sm:hidden ${pane ? 'hidden' : ''}`}> {V ? `${vkeys(E).length} loại · tồn ${qf(stockSum(E))} ${mu} · giá ${priceTxt(E)}` : `tồn ${qf(E.stock)} ${mu} · giá ${E.base ? fmt(E.base) : '—'}`} · vốn {vonTxt(E)} · lãi {laiTxt(E)} · BH {werr ? '⚠' : wr.k === 'val' ? wr.text : wr.k === 'none' ? 'không' : effW || '—'}</span>
            {E.st === 'cho' && <span className="tag warn ml-2">Chờ duyệt · {E.by}</span>}{(() => { const nk = noCostKids(E), f2 = nk.length ? fl.filter((x) => !x.startsWith('chưa có vốn')) : fl; return <>{f2.length > 0 && <span className="tag warn ml-1">{f2.join(' · ')}</span>}
              {nk.map((c) => <button key={c.id} type="button" className="tag warn ml-1 cursor-pointer max-sm:min-h-11" data-testid="e-nck" title="Mở hồ sơ thành phần để điền vốn" onClick={() => onLeave(null, c.id)}>chưa có vốn: {c.name} ›</button>)}</>; })() /* CB-2 C4 */}</h2>
          {orig && <button className={`btn sm ${nchg ? '' : pane ? 'hidden' : 'max-md:hidden'}`} id="e-chg" disabled={!nchg} onClick={() => setChgOn(true)}>Xem thay đổi ({nchg})</button>}
          {pane && onFull && <button className="btn sm" data-testid="e-full" title="Mở cả trang (Alt+Enter)" aria-label="Mở cả trang" onClick={onFull}><Maximize2 aria-hidden /></button>}{/* HHO-1 C1: khung bên một hàng */}
          {!pane && !isNew && orig?.cb && (role === 'chu' || role === 'nha') && !rlWhy(P(orig.id) ?? orig) && <button className="btn sm max-md:hidden" data-testid="e-rl" title="Đóng sẵn chai / can từ công thức" onClick={() => setRl(true)}>Đóng sẵn chai / can ({rlOf(orig).length} cỡ)…</button>}{/* RLN-1 C4: hàng thường dùng khối Bán lẻ, công thức giữ nút này */}
          {/* HH-10 H5: In tem · Tạo giống · Nhập hàng · Tạo đợt kiểm gom vào ⋯ (thanh trên một dòng) */}
          {!isNew && <Drop right testid="e-more" title="In tem · Tạo giống · Nhập hàng · Tạo đợt kiểm" className="btn sm" label={<><MoreHorizontal aria-hidden /><span className="sr-only">Thêm việc</span></>}>
            <DItem testid="e-tem" onClick={() => setTem(true)}><Tag aria-hidden />In tem</DItem>
            <DItem testid="e-clone" k="Alt+C" onClick={() => onOpen(null, E.id)}><Copy aria-hidden />Tạo giống</DItem>
            {orig && (role === 'chu' || role === 'nha') && !rlWhy(P(orig.id) ?? orig) && <span className={orig.cb && !pane ? 'contents md:hidden' : 'contents'}><DItem testid="e-rl" onClick={() => setRl(true)}>{orig.cb ? 'Đóng sẵn chai / can' : 'Ra lẻ'} ({rlOf(orig).length} cỡ)…</DItem></span>}
            {onAct && role !== 'nv' && !E.svc && !E.cb && E.st !== 'ncc' && <>
            <DItem testid="e-pn" onClick={() => (dirty() ? toast('Lưu thay đổi trước khi nhập hàng') : onAct('pn', [E.id]))}>Nhập hàng…</DItem>
            {!MOCK && <DItem testid="e-kk" onClick={() => (dirty() ? toast('Lưu thay đổi trước khi tạo đợt kiểm') : onAct('kk', [E.id]))}>Tạo đợt kiểm…</DItem>}</>}</Drop>}
          {/* H10 / H11: hàng mới có Lưu & thêm mới (Alt+N) · Lưu & tạo bản sao (Ctrl+Shift+Enter); hiện thẳng để bấm phím được (wireframe vẽ trong menu ▾) */}
          <span className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:bg-surface max-md:border-t max-md:border-line max-md:p-1.5 flex gap-1.5 items-center" data-testid="e-savebar">{/* HHM-1 C1: một nút LƯU + Lưu ▾ · điện thoại dính đáy */}
            <button className="btn pri max-md:flex-1 max-md:min-h-11" id="e-save" onClick={() => save()}>{isNew ? 'THÊM HÀNG' : 'LƯU'}<kbd className={`max-md:hidden ml-1 ${pane ? 'hidden' : ''}`}>Ctrl+Enter</kbd></button>
            {isNew && <Drop right testid="e-savemore" title="Lưu & thêm mới (Alt+N) · Lưu & bản sao (Ctrl+Shift+Enter)" className="btn max-md:min-h-11" label={<>Lưu ▾</>}>
              <DItem testid="e-new" k="Alt+N" onClick={() => save('new')}>Lưu &amp; thêm mới</DItem>
              <DItem testid="e-copy" k="Ctrl+Shift+Enter" onClick={() => save('copy')}>Lưu &amp; bản sao</DItem></Drop>}</span>
        </div>
        {V && SL.lines.length > 0 && <div className="flex flex-wrap items-center gap-1.5 text-[12px] mt-1" data-testid="sb-st">{/* Hồ sơ v4 · T-4: sửa tồn nhiều loại → một phiếu */}
          Sửa tồn <b>{SL.lines.length}</b> loại → một <b>phiếu điều chỉnh</b>{isNew && <span className="text-muted">· lý do: Tồn khi tạo hàng</span>}
          {isNew && nVd > 0 && <span className="tag border-dashed" data-testid="sb-vd" title="Lưu vẫn được: các loại này chờ phiếu nhập đầu tiên mới có vốn bình quân">⚠ {nVd} loại có tồn chưa có vốn đầu</span>}
          {!isNew && <><span className="text-muted">· lý do (một lần cho cả phiếu)</span><Combo id="sb-why" label="Lý do sửa tồn" type="why" create free wrap="w-48" items={() => REASONS.map((r) => ({ v: r, t: r }))} value={why} onPick={setWhy} /></>}</div>}
        <div className={`relative ${pane ? '' : 'md:hidden'}`}>{/* HHO-1 C1: mục bị khuất → nút ‹ › ở mép */}
        {tov.l && <button type="button" tabIndex={-1} aria-hidden className="absolute left-0 inset-y-0 z-10 w-8 grid place-items-center bg-gradient-to-r from-surface from-60% to-transparent cursor-pointer" data-testid="e-tabs-l" onClick={() => tabsRef.current?.scrollBy({ left: -160, behavior: 'smooth' })}><ChevronLeft size={16} /></button>}
        {tov.r && <button type="button" tabIndex={-1} aria-hidden className="absolute right-0 inset-y-0 z-10 w-8 grid place-items-center bg-gradient-to-l from-surface from-60% to-transparent cursor-pointer" data-testid="e-tabs-r" onClick={() => tabsRef.current?.scrollBy({ left: 160, behavior: 'smooth' })}><ChevronRight size={16} /></button>}
        <div ref={tabsRef} onScroll={tabsOv} className="flex gap-1 overflow-x-auto mt-1 -mx-0.5 px-0.5 pb-0.5 [scrollbar-width:none]" role="group" aria-label="Nhảy tới mục" data-testid="e-tabs">{/* H4 / H5: thanh mục (khung phải · điện thoại dính trên) */}
          {CARDS.map(([n, t]) => <button key={n} type="button" data-tab={n} aria-current={curC === n ? 'true' : undefined} onClick={() => goC(n)}
            className={`shrink-0 rounded-full border px-2.5 min-h-8 max-md:min-h-11 text-[12px] whitespace-nowrap cursor-pointer ${curC === n ? 'border-primary bg-primary text-primary-fg font-semibold' : 'border-line bg-surface hover:bg-surface-2'}`}>{t}{miss[n] && <span className="ml-1 text-[10.5px] font-bold" data-cmiss>· thiếu</span>}</button>)}</div></div>
        {err && <div className="text-[12px] mt-1" id="e-err"><b>Chưa lưu được:</b> {err}</div>}
        {isNew && HB.length > 0 && <div className="text-[12px] text-muted mt-1" data-testid="e-batch">Lượt này đã thêm <b className="text-fg">{HB.length} hàng</b>: {HB.map((x, i) => <span key={x.id}>{i > 0 && ' · '}<button className="underline cursor-pointer" onClick={() => onOpen(x.id)}>{x.name}</button></span>)}</div>}
      </div>
      <div ref={body} className={`grid ${pane ? '' : 'md:grid-cols-[180px_minmax(0,1fr)]'} gap-3 p-2.5 max-md:pb-20 md:flex-1 md:min-h-0 md:overflow-y-auto`} data-testid="e-body">
        <nav className={`max-md:hidden ${pane ? '!hidden' : ''} sticky top-0 self-start flex flex-col gap-0.5 text-[12.5px]`} aria-label="Các khung hồ sơ" data-testid="e-toc">
          {CARDS.map(([n, t]) => <button key={n} type="button" className={`text-left rounded-md px-2 py-1.5 cursor-pointer ${curC === n ? "bg-primary text-primary-fg" : "hover:bg-surface-2"} ${op.includes(n) || n === 1 ? 'font-semibold' : curC === n ? '' : 'text-muted'}`} data-toc={n} aria-current={curC === n ? 'true' : undefined} onClick={() => goC(n)}>{n} · {t}{miss[n] && <span className="ml-1 text-[11px] font-bold" data-cmiss><span aria-hidden>●</span> thiếu</span>}<span className={`block text-[10.5px] font-normal ${curC === n ? '' : 'text-muted'}`}>Alt+{n}</span></button>)}
          <button type="button" className="btn sm mt-2" data-testid="e-all" aria-pressed={all} onClick={() => setAll(!all)}>{all ? 'Thu gọn khung' : 'Mở hết khung'}</button></nav>
        <div className="flex flex-col gap-2 min-w-0 max-w-[980px]">
          {CARDS.map(([n, t, sum, body]) => { const on = n === 1 || all || op.includes(n); return <section key={n} data-card={n} id={n === 2 ? 's-dv' : undefined} className="rounded-lg border border-line bg-surface min-w-0 scroll-mt-2">
            <h3 className="m-0"><button type="button" className="w-full flex items-center gap-2 text-left px-2.5 py-2 min-h-11 cursor-pointer disabled:cursor-default" disabled={n === 1} aria-expanded={on} data-testid={'card-' + n} onClick={() => tog(n)}>
              <b className="text-[14px] whitespace-nowrap">{n} · {t}</b>{!on && <span className="text-[12px] text-muted font-normal min-w-0 truncate flex-1" data-testid={'card-sum-' + n}>{sum}</span>}
              {n > 1 && <span className="ml-auto text-muted text-[12px] whitespace-nowrap">{on ? 'Thu ▴' : 'Mở ▸'}</span>}</button></h3>
            {on && <div className="px-2.5 pb-2.5 min-w-0">{body}</div>}</section>; })}
        </div>
      </div>
      {tem && orig && <TemModal rows={[{ pid: orig.id }]} onClose={() => setTem(false)} />}
      {ut && orig && P(orig.id) && <PrioModal ps={[P(orig.id)!]} onClose={() => setUt(false)} onDone={(m) => { setUt(false); setUtV((x) => x + 1); toast(m); }} />}
      {rl && orig && <RaLeBox pid={orig.id} toast={toast} onClose={() => setRl(false)} onSmall={() => { setSmOpen(true); setTimeout(() => document.querySelector<HTMLElement>('[data-testid=e-small-box] summary')?.scrollIntoView({ block: 'center' }), 50); }} />}
      {tierK !== undefined && <TierModal E={E} k={tierK} up={up} toast={toast} onClose={() => setTierK(undefined)} />}
      {split && orig && <SplitModal p={P(E.id)!} keys={split} role={role} dirty={dirty()} onClose={() => setSplit(null)} onDone={(r) => {
        const msg = `${r.all ? 'Đã rã' : 'Đã tách'} ${orig.name} → ${r.news.length} hàng thường · phiếu ${r.no}${r.backup ? ' · đã sao lưu' : ''}`;
        setSplit(null); undo(msg, () => { void undoSplit(r.no).then(() => toast('Đã hoàn tác ' + r.no), (e) => toast('Không hoàn tác được: ' + (e instanceof Error ? e.message : e))); });
        onLeave(null, r.all ? r.news[0]?.id : E.id); /* về danh sách: Hoàn tác (thông báo) áp ở danh sách */
      }} />}
      {mOn && orig && <MultiModal p={P(E.id)!} role={role} dirty={dirty()} onClose={() => setMOn(false)} onDone={(no) => { setMOn(false); toast(`Đã chuyển ${orig.name} thành hàng nhiều loại${no ? ' · phiếu ' + no : ''}`); onOpen(E.id); }} />}
      {pk && orig && <PackBox id={E.id} mode={pk} mgr={pos.canCost} onClose={() => setPk(null)} onDone={(no) => {
        setPk(null); const lv = P(E.id); if (lv) { E.stock = lv.stock; const o = JSON.parse(snap.current); o.stock = lv.stock; snap.current = JSON.stringify(o); } up(); toast(`${no} · tồn ${qf(E.stock)} ${mu}`); }} />}
      {chgOn && <ChgModal list={varChanges(E, orig)} onClose={() => setChgOn(false)} onSave={() => save()} />}
    </div>
  );
}

