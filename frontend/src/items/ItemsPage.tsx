/* Module Hàng hoá (MOD-01 #5, brd.md 4.30 ITM-01..22) — wireframe duyệt 2026-10-08: docs/wireframes/hang-hoa.html.
   Tab Sản phẩm: bảng toàn chiều rộng sửa tại chỗ (ITM-01/13/16), xem nhanh (ITM-15), thao tác hàng loạt (ITM-11), hồ sơ trang riêng (ItemEditor).
   Các tab khác ở ItemTabs.tsx. Dữ liệu = kho hàng dùng chung với POS (sửa ở đây POS thấy ngay). */
import { tbC } from '../ui/tab';
import { sure } from '../ui/Sure';
import { PrioModal } from '../pos/PrioModal';
import { fmtD, prioLive, prioOn, prioSave } from '../lib/prio';
/* UT-1 C4a: dấu cờ ở ô tên (bảng Hàng hoá) · rê chuột thấy lời gợi ý + ngày tự gỡ */
const prioAt = (p: Product, k?: string) => (prioOn(p, k) ? { 'data-prio': '', title: ['Ưu tiên bán', p.prio!.why, p.prio!.until && 'tự gỡ ' + fmtD(p.prio!.until)].filter(Boolean).join(' · ') } : {});
import { parseQty, qtyTxt } from '../ui/NumInput';
import { KmSetModal } from './KmSetModal';
import { Gift } from 'lucide-react';
import { CompareModal } from './TsCompare';
import { fLabel, tsKeys, tsTxt } from '../lib/ts';
import { useGrow } from '../ui/grow';
import { Thumb } from './Gallery';
import { ArrowLeft, Check, Eye, ImagePlus, Info, Menu, MoreHorizontal, PanelRight, Pencil, Plus, ScanBarcode, ShoppingCart, Tag, Truck, X } from 'lucide-react';
import { ccPct, cf } from '../lib/cc';
import { smTxt } from './SmallBox';
import { Fragment, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { attrDefs, catVer, customers, pinned, products, store } from '../data/mock';
import { stockVer } from '../lib/sync';
import { costAt, groupAt, priceAt } from '../lib/tgc';
import { lowToNeed } from '../lib/pur';
import {
  applyCh, bgNew, catOf, flat, bkNew, bkRows, brands, catItems, chErrors, chKey, cmOf, def, effWar, flab, flagsOf, GR, grK, gpTxt, HH, inherit, laiTxt, lastOf, leafItems, lowKs, lowOf, lowV,
  noCost, P, pathOf, temAll, temOf, temSet, pGroups, sortBy, SRT, gdTxt, dmyOf, type Srt, priceTxt, scaleUnits, REASONS, ROLES, skuE, spList, spHit, warmSearch, pText, ST, stMatch, cbParts, stockSum, toCd, vHits, vkeys, vnE, nat, vonTxt, allLines, szAll, type Bg, type Bk, type Ch, type Filt, qf } from '../lib/items';
import { canMake, costOf, fmt, GM, r100, specV, stockOf, tierN } from '../lib/pricing';
import { PackBox, CbIn } from './ComboBox';
import { MixList } from './MixList';
import { SvcBox } from './SvcBox';
import { SvcTab } from './SvcTab';
import type { Product } from '../lib/types';
import { kgBi, kgFrom, kgOf, kgTxt } from '../lib/kg';
import { KgTach } from './KgTach';
import { warParse, warShort } from '../lib/war';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { Combo, popX, Seg } from '../ui/Combo';
import { keyBtn, useHardKeys, usePageKeys, KeysBtn } from '../ui/Keys';
import { keysHelp, Modal, K, Need } from '../ui/Modal';
import { Drop, Item } from '../ui/Drop';
import { ScanBtn } from '../ui/Scan';
import { catItems as scanItems, exactFast } from '../lib/scanq';
import { edPre, ItemEditor } from './ItemEditor';
import { TemModal, type TemRow } from './TemModal';
import { SrcBox } from '../pur/SrcBox';
import { AttrTab, BrandTab, CatTab, dmPre, LineTab, PinTab, type TabApi } from './ItemTabs';
import { WarBox } from './WarBox';
import { SzFilter, SzFlag, TachModal } from './SzTools';
import { MergeBox, RenModal, SugList, undoGh, useSug } from './MergeBox';
import type { Sug } from '../lib/merge';
import { PinModal } from '../pos/Modals';
import { szSort } from '../lib/size';
import { Cell, cellNav, CTag, Dt } from './cells';
import { CodeModal } from './BarBox';
import { barsOf, SRCN } from '../lib/bars';
import { CodeShow } from '../pos/ProductPanel';
import { XlBtn, XlExport, type XlCfg } from '../sys/XlMenu';
import { MOCK } from '../lib/api';
import { inCombos, jobOf, kidTxt } from '../lib/combo';
import { lab } from '../lib/attr';
import { type Sc, SpPhoneBar, SpRows } from './SpPhone';
import { useMq } from '../ui/useMq';
import { reprint, rpWhy } from '../data/mock';
import { alTxt, vnQ } from '../lib/variant';
import { priceOk, temSkip } from '../lib/hh6';
import { kkPre } from '../lib/kho';
import { PurModal, type PurInit } from '../pur/PurModal';
import { rlAsk, rlOf } from '../lib/rl';
import { RlPriceBox } from './RlPriceBox';
import { KeBox, KeList, KeMove, PromoteBox } from './KeBox';

type Tab = 'sp' | 'tt' | 'dong' | 'nhom' | 'ghim' | 'dv' | 'th';
const TABS: [Tab, string, string][] = [['sp', 'Sản phẩm', 'Hàng mới'], ['tt', 'Thuộc tính dùng chung', 'Thuộc tính mới'], ['dong', 'Dòng hàng', 'Dòng hàng mới'], ['nhom', 'Nhóm hàng', 'Nhóm cấp 1'], ['ghim', 'Bộ ghim', 'Bộ ghim mới'], ['dv', 'Dịch vụ', 'Dịch vụ mới'], ['th', 'Thương hiệu', 'Hàng mới'] /* HHO-2 D: thương hiệu tạo khi gõ ở hồ sơ hàng (máy chủ không lưu riêng) */]; /* DV-12C1 tab Dịch vụ (Alt+6) · HH-9C3 Thương hiệu (Alt+7) */
const COLDEF: [string, string][] = [['cat', 'Nhóm (sửa tại ô)'], ['von', 'Vốn'], ['lai', 'Lãi %'], ['min', 'Tối thiểu'], ['ke', 'Kệ'], ['kt', 'Kích thước'], ['bh', 'BH'], ['brand', 'Thương hiệu'], ['line', 'Dòng hàng'], ['no', 'Mã số'], ['bar', 'Mã vạch'], ['unit', 'Đơn vị'], ['lnho', 'Lượng nhỏ'], ['kg', 'Cân nặng tịnh · bì'], ['gd', 'Giá đổi (lúc đổi giá bán)']];
/* HH-10 H3: mặc định Hàng · Giá lẻ · Tồn · Lãi (khoá v2: mọi máy về mặc định mới một lần) · Nhóm vào dòng phụ dưới tên */
const COLS0: Record<string, number> = { cat: 0, von: 0, lai: 1, min: 0, ke: 0, kt: 0, bh: 0, brand: 0, line: 0, no: 0, bar: 0, unit: 0, lnho: 0, kg: 0 };
const CHD: Record<string, string> = { nm: 'Hàng', cat: 'Nhóm', base: 'Giá lẻ', von: 'Vốn', lai: 'Lãi %', stock: 'Tồn', min: 'Tối thiểu', ke: 'Kệ', kt: 'Kích thước', bh: 'BH', brand: 'Thương hiệu', line: 'Dòng hàng', no: 'Mã số', bar: 'Mã vạch', unit: 'Đơn vị', lnho: 'Lượng nhỏ', kg: 'Cân nặng tịnh · bì', gd: 'Giá đổi', sold: 'Đã bán', act: '' };
const NR = new Set(['base', 'von', 'lai', 'stock', 'min']);
/* HH-6: Đang bán thay Tất cả (Ngừng bán chỉ ở lọc riêng) · Giá chưa đổi · Không bán POS · Hàng tạm */
const STF: [Filt['st'], string][] = [['all', 'Đang bán'], ['cho', 'Chờ duyệt'], ['low', 'Sắp hết (dưới tối thiểu)'], ['tron', 'Cần trộn / ra lẻ'], ['tem', 'Cần in lại tem kệ'], ['gia', 'Giá chưa đổi'], ['ncc', 'Vốn cũ hơn giá báo NCC'], ['nocost', 'Chưa có vốn'], ['noprice', 'Chưa có giá'], ['nokg', 'Chưa có cân nặng'], ['tam', 'Hàng tạm'], ['nb', 'Chưa bán (NCC có)'], ['nopos', 'Không bán POS · vật tư'], ['prio', 'Có cờ ưu tiên'], ['cb', 'Công thức'], ['rl', 'Ra lẻ'], ['incb', 'Có trong công thức'], ['ngung', 'Ngừng bán'], ['luu', 'Lưu trữ']];
/* HHX-1 (DUYỆT WIREFRAME hhx-1.html, "đồng ý" 2026-11-24): tầng chính chỉ trạng thái bán · việc cần làm gom vào "Cần làm ▾" · kiểu hàng vào Lọc ▾ */
const ST_MAIN = ['all', 'cho', 'tam', 'ngung', 'luu'], ST_TODO = ['low', 'tron', 'tem', 'gia', 'ncc', 'nocost', 'noprice', 'nokg'], ST_KIND = ['cb', 'incb', 'rl', 'nopos', 'prio'];
/* HH-10 H2: thanh việc cần làm (thay "Cần làm ▾") — chip có số, bấm lọc, bấm lại bỏ lọc · điện thoại 2 chip đầu + "+n" */
const TK: Record<string, string> = { low: 'sắp hết', tron: 'cần trộn / ra lẻ', tem: 'cần in lại tem', gia: 'giá chưa đổi', ncc: 'vốn cũ hơn giá NCC', nocost: 'chưa vốn', noprice: 'chưa giá', nokg: 'chưa cân nặng' };
function TaskBar({ f, n, phone, onPick, cls = 'mb-1.5' }: { f: Filt; n: Record<string, number>; phone: boolean; onPick: (k: Filt['st']) => void; cls?: string }) {
  const [all, setAll] = useState(false);
  const ks = ST_TODO.filter((k) => n[k] || f.st === k), tot = ks.reduce((t, k) => t + (n[k] ?? 0), 0);
  if (!ks.length) return null;
  const vis = phone && !all ? ks.filter((k, i) => i < 2 || f.st === k) : ks, more = ks.length - vis.length;
  return <div className={`flex flex-wrap items-center gap-1.5 text-[12.5px] ${cls}`} role="group" aria-label="Việc cần làm" data-testid="tk-bar">
    <b className="whitespace-nowrap" data-testid="todo-n">{tot} việc</b>
    {vis.map((k) => <button key={k} data-testid={'tk-' + k} aria-pressed={f.st === k} title={f.st === k ? 'Bấm lại để bỏ lọc' : 'Lọc: ' + TK[k]}
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 min-h-8 touch-44 cursor-pointer whitespace-nowrap ${f.st === k ? 'border-primary bg-primary text-primary-fg font-bold' : 'border-line bg-surface hover:bg-surface-2'}`}
      onClick={() => onPick(k as Filt['st'])}><b className="num">{n[k] ?? 0}</b>{TK[k]}{f.st === k && <X size={13} aria-hidden />}</button>)}
    {more > 0 && <button className="btn sm ghost" data-testid="tk-more" aria-label={`Xem thêm ${more} việc`} onClick={() => setAll(true)}>+{more}</button>}
  </div>;
}
const SUBT = ['nhom', 'th', 'dong', 'tt', 'ghim'] as const; /* HHO-1 A1: tab con của Danh mục (thứ tự hiện) */
const SVC_SYS = ['dv-khac', 'dv-phikt', 'dv-phibh'];
/* HHO-1 A2: một kiểu tab đang chọn (gạch chân đậm) cho tab chính, tab con, trạng thái bán */
const Nn = ({ n }: { n: number }) => <span className="num text-[11.5px] font-normal text-muted" data-testid="tab-n">{n.toLocaleString('vi-VN')}</span>;
const ls = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const lsSet = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* chế độ riêng tư */ } };
export function ItemsPage() {
  const pos = usePos(), mgr = pos.role !== 'nv', chu = pos.role === 'chu', by = ROLES[pos.role];
  const [tk, tick] = useState(0), re = () => tick((n) => n + 1);
  const [cmp, setCmp] = useState(false); /* TS-1 */
  const [dmLast, setDmLast] = useState<Tab>('nhom'), [back, setBack] = useState<{ t: Tab; id: string } | null>(null); /* HHO-1 A1 tab con mở gần nhất · C3 đường về Danh mục */
  const [tab, setTab] = useState<Tab>(() => { const t = new URLSearchParams(location.hash.split('?')[1] ?? '').get('t'); return TABS.some((x) => x[0] === t) ? t as Tab : 'sp'; }); /* R3: #/hang-hoa?t=ghim (Báo cáo › Sửa bộ ghim) */
  const [ed, setEd] = useState<{ id: string | null; from?: string; sec?: string; n: number } | null>(null);
  const [q, setQ] = useState(''), [f, setF] = useState<Filt>(() => ({ st: new URLSearchParams(location.hash.split('?')[1] ?? '').get('st') === 'nokg' ? 'nokg' : 'all', cat: '', brand: '', line: '' })); /* CN-1 Cài đặt › xem hàng chưa có cân nặng */
  /* HH-10 H4: khung hồ sơ bên phải (≥ 1100px) theo dòng đang chọn · pd = khung có thay đổi chưa lưu */
  const [pn, setPn] = useState<{ id: string; n: number } | null>(null), pd = useRef<() => boolean>(() => false), wide = useMq('(min-width: 1100px)');
  /* HHP-1 ("đồng ý" 2026-12-09): khung bên bật / tắt (Alt+H) + kéo rộng hẹp — mỗi máy nhớ */
  const [side, setSide0] = useState(() => localStorage.getItem('spos.hh.side') !== '0'), [sw, setSw0] = useState(() => +(localStorage.getItem('spos.hh.sw') ?? '') || 460);
  const swMax = () => Math.round(innerWidth * 0.6), setSw = (v: number) => { const x = Math.max(360, Math.min(swMax(), Math.round(v))); setSw0(x); try { localStorage.setItem('spos.hh.sw', String(x)); } catch { /* riêng tư */ } };
  const [sel, setSel] = useState(''), [ch, setChs] = useState<Record<string, Ch>>({}), [chv, setChv] = useState(false), [why, setWhy] = useState(REASONS[0]);
  const [exp, setExp] = useState<Record<string, boolean>>({}), [pick, setPick] = useState<Record<string, boolean>>({}), [qv, setQv] = useState<string | null>(null);
  /* H2: #/hang-hoa?tem=pid:loại*SL,…&kind=sp|ke (từ Nhập hàng / hộp thông tin POS) mở hộp In tem */
  const [tem, setTem] = useState<{ rows: TemRow[]; kind?: 'sp' | 'ke'; lot?: string; from?: string; km?: boolean } | null>(() => {
    const u = new URLSearchParams(location.hash.split('?')[1] ?? ''), t = u.get('tem');
    if (!t) return null;
    const rows = t.split(',').map((s) => { const [a, b = ''] = s.split('*'), [n, un] = b.split('@'), [pid, k] = a.split(':'); return { pid, k: k || null, n: +n || 1, ...(un ? { u: un } : {}) }; }).filter((r) => P(r.pid)); /* TEM-2: @đơn vị nhập */
    return rows.length ? { rows, kind: (u.get('kind') as 'sp' | 'ke') || undefined, lot: u.get('lot') || undefined /* NG-1 mã lô của phiếu nhập */, from: u.get('from') || undefined } : null;
  });
  const [cbd, setCbd] = useState<{ k: 'pk'; id: string; mode: 'd' | 'r'; n?: number } | null>(null); /* HH-5a · SX-2 n = số gợi ý */
  /* CBX-1: combo mới / sửa thành phần = hộp Hàng hoá, khung 2 Thành phần & giá (bỏ hộp Combo riêng) */
  /* HHG-1 W2 ("đồng ý" 2026-12-05): chọn nhiều / hồ sơ → Nhập hàng (phiếu nhập điền sẵn) · Tạo đợt kiểm (trang Kho, phạm vi = các hàng). Bỏ qua hàng không quản lý tồn */
  const [pnx, setPnx] = useState<PurInit['items'] | null>(null);
  const act = (k: 'pn' | 'kk', ids: string[]) => {
    const ok = ids.map((id) => P(id)).filter((p): p is Product => !!p && !p.svc && !p.cb && !['ncc', 'tam', 'luu'].includes(p.st ?? '')), skip = ids.length - ok.length;
    if (!ok.length) { pos.toast('Các hàng đã chọn không quản lý tồn (dịch vụ / combo / chưa bán / lưu trữ)'); return; }
    if (skip) pos.toast(`Bỏ qua ${skip} hàng không quản lý tồn (dịch vụ / combo / chưa bán / lưu trữ)`);
    if (k === 'pn') setPnx(ok.flatMap((p): NonNullable<PurInit['items']> => (p.variants ? vkeys(p).map((vid) => ({ pid: p.id, vid, qty: 1 })) : [{ pid: p.id, vid: null, qty: 1 }])));
    else { kkPre.v = { picks: ok.map((p) => [p.id, ''] as [string, string]) }; location.hash = '#/kho'; }
  };
  const cbNew = () => { if (MOCK) { pos.toast('Combo cần máy chủ (bản dữ liệu giả chưa có)'); return; } edPre.v = { cb: true }; openEd(null); };
  const [svd, setSvd] = useState<boolean | string>(false); /* HH-5b Dịch vụ mới · DV-12C1 id = sửa */
  const [pop, setPop] = useState(''), [dlg, setDlg] = useState<'bk' | 'bg' | 'mv' | 'wb' | 'cmb' | 'gm' | 'min' | 'code' | 'tach' | 'kgt' | 'gop' | 'kms' | 'kmp' | null>(null), [ghUndo, setGhUndo] = useState(''), [drawer, setDrawer] = useState(false);
  /* BC-1C1: điện thoại ≤ 760px: danh sách gọn + Lọc / ⋯ / Chọn; tên phụ dưới tên (máy nhớ) */
  const narrow = useMq(), [view, setView0] = useState<string>(() => ls('spos.hh.view', 'ds')), phone = narrow && view !== 'bang', [pickOn, setPickOn] = useState(false), [al, setAl0] = useState<boolean>(() => ls('spos.hh.al', false));
  const setAl = (v: boolean) => { setAl0(v); lsSet('spos.hh.al', v); };
  /* QS-1 C1 (người dùng 2026-12-14 "quét là tick chọn", code thẳng): bật "Quét để chọn" → quét đúng một mã (súng / camera) = tick hàng đó, xoá ô tìm, không lọc */
  const [scp, setScp0] = useState<boolean>(() => ls('spos.hh.scp', false));
  const setScp = (v: boolean) => { setScp0(v); lsSet('spos.hh.scp', v); if (v) { setPickOn(true); setQ(''); setTimeout(() => searchRef.current?.focus()); } };
  const [scn, setScn] = useState<string[]>([]), [fl, setFl] = useState({ id: '', n: 0 });
  const scanPick = (c: string) => {
    const ids = [...new Set(exactFast(products, catVer() + '|' + products.length, c).map((x) => x.id))].filter((id) => P(id));
    if (!ids.length) return false;
    const nw = ids.filter((id) => !pick[id]), n = Object.values(pick).filter(Boolean).length + nw.length, nm = ids.map((id) => `${P(id)!.name} · ${P(id)!.code}`).join(', ');
    if (nw.length) setPick({ ...pick, ...Object.fromEntries(nw.map((id) => [id, true])) });
    /* QS-1b (người dùng 2026-12-14 duyệt "đưa lên đầu"): hàng vừa quét lên đầu danh sách, mới nhất trên cùng, nháy nền */
    setScn((x) => [...ids, ...x.filter((id) => !ids.includes(id))]); setFl((x) => ({ id: ids[0], n: x.n + 1 })); setSel(ids[0]);
    setTimeout(() => document.querySelector(`#sp-t tr[data-id="${CSS.escape(ids[0])}"], #sp-l [data-id="${CSS.escape(ids[0])}"]`)?.scrollIntoView({ block: 'nearest' }), 50);
    pos.toast(nw.length ? `Đã chọn: ${nm} · ${n} hàng đang chọn` : `Lưu ý: ${nm} đã chọn rồi · ${n} hàng đang chọn`);
    return true;
  };
  /* HH-6 Xếp theo (máy nhớ) · hộp Chuyển kệ / Quản lý kệ / Thành hàng bán */
  const [srt, setSrt0] = useState<Srt>(() => ls('spos.hh.srt2', 'tao')), setSrt = (v: Srt) => { setSrt0(v); lsSet('spos.hh.srt2', v); }; /* HHM-1 A0: mặc định Mới tạo (khoá mới: mọi máy đổi một lần) */
  const [kd, setKd] = useState<'mv' | 'qk' | null>(null), [prm, setPrm] = useState<string | null>(null);
  const setView = (v: string) => { setView0(v); lsSet('spos.hh.view', v); setPop(''); setPickOn(false); };
  const [cols, setCols0] = useState<Record<string, number>>(() => ls('spos.hh.cols.v2', COLS0));
  const [dens, setDens0] = useState<'gon' | 'thoang'>(() => ls('spos.hh.dens.v1', matchMedia('(pointer: coarse)').matches ? 'thoang' : 'gon'));
  const setCol = (k: string, on: boolean) => { const c = { ...cols, [k]: on ? 1 : 0 }; setCols0(c); lsSet('spos.hh.cols.v2', c); };
  const setDens = (d: 'gon' | 'thoang') => { setDens0(d); lsSet('spos.hh.dens.v1', d); };
  /* lỗi 2026-12-05: điện thoại — thanh chọn dính đáy (nhiều nút, xuống 3–4 hàng) cao hơn chỗ chừa 112px → che dòng hàng, không bấm chọn được. Chừa đúng chiều cao thật */
  const [selH, setSelH] = useState(0);
  const undo = (t: string, fn: () => void) => pos.toast(t, { label: 'Hoàn tác', fn: () => { fn(); re(); pos.toast('Đã hoàn tác'); } });
  /* hiện đúng một hàng (theo Mã SP, lọc theo trạng thái của hàng) thay vì xoá tìm + cuộn tới giữa 20.000 dòng */
  const showOne = (id: string) => { const p = P(id); setF({ st: p?.st === 'luu' ? 'luu' : p?.st === 'ngung' ? 'ngung' : 'all', cat: '', brand: '', line: '' }); setQ(p?.code ?? ''); };
  const tabApi: TabApi = { re, toast: pos.toast, undo, role: pos.role, openSp: (id: string) => { setTab('sp'); showOne(id); setSel(id); focusRow(id); }, /* không bung cả danh sách rồi cuộn tới (xem showOne) */
    filterSp: (x: Partial<Filt>) => { const b = { t: tab, id: x.cat || x.brand || x.line || x.av?.key || '' }; setTab('sp'); setF({ st: 'all', cat: '', brand: '', line: '', ...x }); setQ(''); setBack(b); }, ch, setCh: (k: string, c: Ch | null) => setCh(k, c), chu };
  const searchRef = useRef<HTMLInputElement>(null);
  useHardKeys(!ed && tab === 'sp' ? ['v', 'e', 'c', 'i'] : ['v']); /* Alt+E/C/I chỉ ở bảng Sản phẩm (hồ sơ có nút riêng, VD Tạo giống Alt+C) */
  usePageKeys([['Alt+1..5', 'Chuyển tab'], ['↑ ↓ · J K', 'Lên / xuống dòng (khung hồ sơ bên phải theo)'], ['Enter · Alt+Enter', 'Mở hồ sơ ở khung phải · mở cả trang'], ['Alt+H', 'Bật / tắt khung bên (tắt: Enter mở cả trang)'], ['E', 'Sửa nhanh giá lẻ dòng đang chọn'], ['N', 'Hàng mới'], ['Space', 'Chọn / bỏ chọn dòng'], ['Esc', 'Đóng khung hồ sơ'], ['Alt+V', 'Vốn, lãi: mã chữ ↔ số (tự về chữ sau 30 giây)'], ['Alt+A', 'Thêm mới theo tab'], ['/', 'Về ô tìm (Esc xoá ô tìm) · tab Dòng hàng: ô Tìm dòng hàng (↑↓ Enter mở)'], ['↑ ↓ trong ô tìm', 'Chọn hàng · Enter mở hồ sơ'], ['Alt+E · Alt+C', 'Hồ sơ hàng đang đứng · Tạo giống hàng này'],
    ['Alt+I', 'Xem nhanh hàng đang đứng (Esc đóng)'], ['Ô BH', 'Gõ 12 (tháng) · 7n (ngày) · 1 năm · k = không · trống = theo nhóm'], ['Gõ vào ô trong bảng', 'Sửa nhanh; ↑ ↓ / Enter sang dòng; Esc trả giá trị cũ'],
    ['Alt+↓', 'Mở ô chọn trong bảng (nhóm)'], ['Ctrl+Enter', 'Lưu thay đổi nhanh / Lưu hồ sơ'], ['Esc (hồ sơ)', 'Về danh sách, đúng dòng đang đứng'], ['Lưới loại', 'Gõ giá = có loại · Space = có/không · mũi tên di chuyển · Enter xuống']]);

  /* Kích thước: Lọc kích thước (Alt+K) · sắp xếp cột (↑ nhỏ trước, ↓ lớn trước, chưa có luôn cuối) */
  const [szF, setSzF] = useState(false), [szs, setSzs] = useState<0 | 1 | -1>(0);
  const szToggle = () => { if (szF) setF({ ...f, sz: undefined, szNo: undefined, szRv: undefined }); setSzF(!szF); if (!szF) setTimeout(() => document.getElementById('szf-o0')?.focus(), 30); };
  /* G2 Gợi ý sắp xếp (Chủ): bật thì danh sách thẻ thay bảng; Đồng ý → popup Gộp điền sẵn · Chuẩn cách viết → popup đổi tên */
  const [sugOn, setSugOn] = useState(false), [sug, sugLoad] = useSug(chu), [pre, setPre] = useState<Sug | null>(null), [ren, setRen] = useState<Sug | null>(null);
  const merged = (no: string, t: string) => { setDlg(null); setPre(null); setPick({}); re(); void sugLoad(); pos.toast(t, { label: 'Hoàn tác', fn: () => setGhUndo(no) }); };
  /* người dùng 2026-11-20 "tìm hàng giật > 5 giây" (20.000 mã): chữ gõ hiện ngay, bảng lọc theo chữ trễ (useDeferredValue); lượt vẽ gấp ngay sau phím
     dùng lại kết quả lọc cũ (không lọc 20.000 mã hai lần mỗi phím). Lượt vẽ khác (dữ liệu đổi, lọc, sắp xếp) luôn lọc lại → không lỗi thời */
  const spKeep = useRef<ReactNode>(null);
  /* ô tìm Sản phẩm nằm trong phần giữ nguyên khi ẩn → tự gỡ / gắn id "q" theo tab (tab khác có ô tìm id q riêng) */
  useEffect(() => { const e = searchRef.current; if (e) { if (tab === 'sp') e.id = 'q'; else e.removeAttribute('id'); } }, [tab]);
  /* 2026-11-23: nhớ 2 kết quả gần nhất theo khoá — lượt vẽ nền (chữ mới) bị phím sau cắt ngang không làm lượt vẽ gấp (chữ cũ) lọc lại 20.000 mã */
  useEffect(() => { warmSearch(); }, []);
  const dq = useDeferredValue(q), memo = useRef<{ k: string; l: Product[]; ng: number }[]>([]);
  /* người dùng 2026-11-21 "ra / vào nhóm hàng vẫn chậm": bảng Sản phẩm giữ lại (ẩn) khi sang tab khác — không lọc / sắp 20.000 mã, không dựng lại dòng */
  /* lọc lại khi chữ / lọc / sắp / dữ liệu đổi (tk = trang vẽ lại sau sửa, catVer = danh mục đổi); về lại tab Sản phẩm mà không đổi gì → dùng lại */
  const mk = JSON.stringify([dq, f, srt, tk, catVer(), stockVer()]);
  let hit = memo.current.find((m) => m.k === mk);
  if (!hit && tab === 'sp') { hit = { k: mk, l: sortBy(spList(dq, f).filter((p) => !p.svc), srt) /* DV-12C1: dịch vụ ở tab riêng */, ng: dq.trim() && f.st === 'all' ? spHit(dq, { ...f, st: 'ngung' }).length : 0 }; memo.current = [hit, ...memo.current].slice(0, 2); }
  const mm = hit ?? memo.current[0] ?? { l: [], ng: 0 };
  /* người dùng 2026-11-23 "sau khi tick chọn cho lọc lại phần đã tick chọn": Chỉ xem đã chọn = mọi hàng đã tick (kể cả tick ở lượt tìm khác);
     bỏ tick khi đang lọc vẫn giữ dòng tới khi tắt lọc (không mất chỗ khi đang rà) · Bỏ chọn hết → tự về danh sách thường */
  const [only, setOnly] = useState<string[] | null>(null) /* hàng đang tick lúc bấm lọc (bỏ tick trước khi lọc thì không hiện — người dùng 2026-12-09) */, onlyL = only && Object.values(pick).some(Boolean) ? only.map((id) => P(id)).filter((p): p is Product => !!p) : [], onlyOn = onlyL.length > 0;
  const list0 = onlyOn ? onlyL : mm.l, sz1 = (p: Product) => szAll(p).find((v) => v?.length) ?? null;
  /* RL-1 W1: không gõ tìm → cỡ ra lẻ gom dưới dòng nguồn (▸ mở); gõ tìm thì cỡ hiện thẳng */
  /* quét-chọn 20k: gom cỡ ra lẻ / xếp cỡ chỉ tính lại khi danh sách lọc đổi, không mỗi lần tick */
  const list2 = useMemo(() => { const rlIn = dq.trim() ? null : new Set(list0.map((p) => p.id)), list1 = rlIn ? list0.filter((p) => !(p.cb?.rls && rlIn.has(p.cb.rls))) : list0;
    return szs ? [...list1].sort((a, b) => szSort(sz1(a), sz1(b), szs)) : list1; }, [list0, dq, szs]); // eslint-disable-line react-hooks/exhaustive-deps
  /* QS-1b: Quét để chọn bật → khối "Vừa quét" ở đầu (kể cả hàng bộ lọc đang che), bỏ tick thì rời khối, tắt thì về thứ tự cũ */
  const scnL = scp && !onlyOn ? scn.filter((id) => pick[id]).map((id) => P(id)).filter((p): p is Product => !!p) : [], scnS = new Set(scnL.map((p) => p.id));
  const sc = scnL.length ? { s: scnS, fl } : undefined;
  const scK = scnL.map((p) => p.id).join(); /* khối Vừa quét đổi thì mới dựng lại danh sách */
  const list = useMemo(() => (scnL.length ? [...scnL, ...list2.filter((p) => !scnS.has(p.id))] : list2), [list2, scK]); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = useMemo(() => list.map((p) => p.id), [list]), cur = ids.includes(sel) ? sel : ids[0] ?? '';
  /* số đếm 14 chip trạng thái (14 × 20.000 mã) chỉ tính lại khi dữ liệu / mốc giá đổi — không tính lại mỗi phím gõ / đổi tab */
  const stK = JSON.stringify([tk, catVer(), stockVer(), f.gm, reprint.length]);
  const cbs = useMemo(cbParts, [stK]), rps = useMemo(temSet, [stK]); /* PERF-1: số đếm chip lọc · HHO-2 E: duyệt cả kho nên chỉ dựng lại khi dữ liệu đổi */ // eslint-disable-line react-hooks/exhaustive-deps
  const stC = useRef<{ k: string; n: Record<string, number> } | null>(null);
  if (tab === 'sp' && stC.current?.k !== stK) stC.current = { k: stK, n: Object.fromEntries(STF.map(([k]) => [k, products.filter((p) => stMatch(p, k, f.gm, cbs, rps)).length])) };
  /* HHX-1 B: lọc phụ đang bật (Nhóm có ô riêng nên không tính) */
  const fChips: [string, string, () => void][] = [
    ...(f.brand ? [['brand', 'Thương hiệu: ' + f.brand, () => setF({ ...f, brand: '' })] as [string, string, () => void]] : []),
    ...(f.line ? [['line', 'Dòng hàng: ' + f.line, () => setF({ ...f, line: '' })] as [string, string, () => void]] : []),
    ...(szF ? [['sz', 'Kích thước', () => szToggle()] as [string, string, () => void]] : []),
    ...(ST_KIND.includes(f.st) ? [['kind', 'Kiểu: ' + STF.find((x) => x[0] === f.st)![1], () => setF({ ...f, st: 'all' })] as [string, string, () => void]] : []),
    ...(f.ke ? [['ke', 'Kệ: ' + f.ke, () => setF({ ...f, ke: undefined })] as [string, string, () => void]] : []),
  ], nFilt = fChips.length;
  const clearFilt = () => { setF({ ...f, brand: '', line: '', ke: undefined, sz: undefined, szNo: undefined, szRv: undefined, st: ST_KIND.includes(f.st) ? 'all' : f.st }); setSzF(false); };
  const picked = Object.keys(pick).filter((id) => pick[id] && P(id));
  const [utPs, setUtPs] = useState<string[] | null>(null); /* UT-1 cắm cờ nhiều hàng */
  /* HHO-1 A1: số trên tab (tính lại khi dữ liệu đổi, không mỗi phím gõ) */
  const cnK = `${tk}|${catVer()}|${products.length}|${pinned.length}|${attrDefs.length}|${stockVer()}`;
  const cn = useMemo((): Record<string, number> => { let sp = 0, dv = 0, all = 0, cho = 0; for (const p of products) { if (p.st === 'luu') continue; all++; if (!p.svc) { sp++; if (p.st === 'cho') cho++; } else if (!SVC_SYS.includes(p.id)) dv++; }
    return { all, cho, sp, dv, nhom: flat().length, th: brands().length, dong: allLines().length, tt: attrDefs.filter((a) => !a.arch).length, ghim: pinned.length }; }, [cnK]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const el = document.getElementById('selbar'); if (!phone || !el) return; const ro = new ResizeObserver(() => setSelH(el.offsetHeight)); ro.observe(el); return () => ro.disconnect(); }, [phone, pickOn, picked.length > 0]);
  const keList = useMemo(() => <KeList />, [cnK]); /* gợi ý kệ quét cả kho: chỉ dựng lại khi dữ liệu đổi, không mỗi lần tick */
  const gdOn = !!cols.gd || srt === 'gia' || f.st === 'gia', ngN = onlyOn ? 0 : mm.ng;
  /* HH-9C1: Sắp hết → Cần mua (mọi vai trò, như ghi Cần mua ở Kiểm kho) */
  const toNeed = (ids: string[]) => {
    const r = lowToNeed(pos.pur.need, ids.map((id) => P(id)!).filter(Boolean), store.user);
    if (r.n) pos.setPur((s) => ({ ...s, need: r.need }));
    pos.toast(r.n ? `Đã đưa ${r.n} hàng vào Cần mua${r.had ? ` · ${r.had} hàng đã có` : ''} · SL gợi ý = tối thiểu × 2 − tồn (sửa ở Mua hàng › Cần mua)` : 'Các hàng này đã có trong Cần mua');
  };
  /* HH-9C2: bỏ qua tem kệ tất cả (hỏi lại, Enter / Esc) */
  const skipAll = async () => { const ids = [...new Set(temAll().map((r) => r.pid))]; if (ids.length && await sure(`Bỏ qua in lại tem kệ cho ${ids.length} hàng?`, { d: 'Đổi giá / kệ lần sau hàng lại vào danh sách.', ok: 'Bỏ qua' })) void skipTem(ids); };
  const skipTem = async (ids: string[]) => { const ks = reprint.filter((x) => ids.includes(x.split('|')[0])); try { await temSkip(ks); re(); pos.toast(`Bỏ qua tem ${ids.length} hàng (ghi nhật ký) · đổi giá / kệ lần sau sẽ lại vào danh sách`); } catch (e) { pos.toast('Chưa bỏ qua được: ' + (e instanceof Error ? e.message : String(e))); } };
  /* Excel từng danh mục (T-5): Sản phẩm = danh mục hàng (+ tồn đầu khi nhập); hàng nhiều loại xuất nguyên hàng (D-2, máy chủ theo mã hàng) */
  const [xlSel, setXlSel] = useState(false);
  const xlSp: XlCfg = { kind: 'dm', title: 'Hàng hoá · Sản phẩm', unit: 'hàng', all: cn.all, /* quét-chọn 20k: không lọc lại cả kho mỗi lần tick */ tpl: true, imp: ['dm', 'ton'],
    filt: q || f.cat || f.brand || f.line || f.av || f.st !== 'all' ? list.map((p) => p.id) : null, sel: picked };
  const chs = Object.values(ch);
  const setCh = (key: string, c: Ch | null) => setChs((x) => { const y = { ...x }; if (c && String(c.v) !== String(c.o)) y[key] = c; else if (c?.bad) y[key] = c; else delete y[key]; return y; });
  function focusRow(id: string, flash = false) { setTimeout(() => { const r = document.getElementById(`c_${id}_p_name`); if (r) { r.focus(); r.scrollIntoView({ block: 'nearest' }); }
    if (flash) { const rs = document.querySelectorAll<HTMLElement>(`[data-id="${CSS.escape(id)}"]`); rs.forEach((e) => { e.dataset.flash = ''; }); setTimeout(() => rs.forEach((e) => { delete e.dataset.flash; }), 2000); } /* HHM-1 A3: dòng vừa lưu viền vàng 2 giây */
  }, 30); }
  /* KH: #/hang-hoa?ed=pid&addv=loại (Thêm thành loại) · ?new=tên&ask=mã (Thêm thành hàng mới) từ Cần mua › Khách hỏi */
  useEffect(() => {
    const u = new URLSearchParams(location.hash.split('?')[1] ?? ''), ed = u.get('ed'), nw = u.get('new');
    if (ed && P(ed) && u.get('ban')) { edPre.v = { ban: true }; openEd(ed); pos.toast('Bắt đầu bán: đã chuyển Đang bán · gõ giá ở khung 2 rồi Lưu'); } /* HHD-1 đợt 2 */
    else if (ed && P(ed)) { edPre.v = { k: u.get('addv') ?? undefined }; openEd(ed); if (u.get('addv')) pos.toast('Gõ giá lẻ cho loại khách hỏi (tab Loại) rồi lưu'); }
    else if (nw != null) { edPre.v = { name: nw, ask: u.get('ask') ?? undefined, base: +(u.get('gia') ?? 0) || undefined }; openEd(null); } /* LV-C3 &gia= giá gần nhất của hàng gõ tay */
    if (ed || nw != null) history.replaceState(null, '', '#/hang-hoa');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const openEd = (id: string | null, from?: string, sec?: string) => {
    if (id && chs.some((c) => c.pid === id)) { pos.toast('Hàng này có thay đổi nhanh chưa lưu: lưu hoặc bỏ ở thanh dưới trước'); return; }
    setQv(null); setEd({ id, from, sec, n: Date.now() });
  };
  const chSave = () => {
    const err = chErrors(chs);
    if (err.length) { setChv(true); pos.toast('Chưa lưu được: ' + err.join(' · ')); return; }
    if (chs.some((c) => c.f === 'stock') && !why.trim()) { pos.toast('Chọn lý do chỉnh tồn'); return; }
    const no = applyCh(chs, why, by), n = chs.length, ns = chs.filter((c) => c.f === 'stock').length;
    setChs({}); setChv(false);
    pos.toast(`Đã lưu ${n} thay đổi` + (no ? ` · phiếu điều chỉnh ${no} (${ns} dòng tồn · ${why})` : ''));
  };
  const approve = (p: Product) => { if (noCost(p)) { pos.toast('Bổ sung giá vốn trước khi duyệt'); openEd(p.id, undefined, 'ton'); return; } p.st = 'ban'; delete p.by; re(); pos.toast('Đã duyệt ' + p.name); };
  const stMany = async (st: 'ban' | 'ngung' | 'luu') => { /* BH-4 lọc Mua ngoài (tạm): Chuyển thành hàng bán (giữ lịch sử) · Lưu trữ */
    setPop('');
    const ps = picked.map(P) as Product[], old = ps.map((p) => p.st), snap = pinned.map((x) => [...x.items]), idset = ps.map((p) => p.id);
    const cbs = st !== 'ban' ? [...new Set(ps.flatMap((p) => inCombos(p.id).map((b) => b.name)))] : []; /* HH-5a: cảnh báo combo có thành phần ngừng bán */
    if (cbs.length && !await sure(`${ST[st]} ${ps.length} hàng?`, { d: `Hàng chọn đang nằm trong ${cbs.length} combo: ${cbs.join(', ')}.\nCác combo này sẽ mang nhãn ⚠ thành phần ngừng bán.`, ok: ST[st], bad: true })) return;
    ps.forEach((p) => { p.st = st; });
    /* lưu trữ: tự gỡ khỏi bộ ghim (PNS-10) */
    if (st === 'luu') pinned.forEach((x) => { x.items = x.items.filter((it) => !(it[0] !== 'c' && idset.includes(it.slice(2).split('|')[0]))); });
    setPick({});
    undo(`${ps.length} hàng: ${ST[st]}${st === 'luu' ? ' (đã gỡ khỏi bộ ghim)' : ''}`, () => { ps.forEach((p, i) => { p.st = old[i]; }); pinned.forEach((x, i) => { x.items = snap[i]; }); });
  };

  /* HHO-2 A: việc cho các hàng đã chọn, chia nhóm (menu máy tính · tấm Thao tác điện thoại) */
  const selTem = () => setTem({ rows: picked.map((pid) => ({ pid })) });
  const selOk = async () => { const n0 = picked.length; if (!await sure(`Ghi "Đã duyệt giá" cho ${n0} hàng?`, { d: 'Ghi ngày hôm nay cho mọi loại. Giá không đổi.', ok: `Duyệt giá ${n0} hàng` })) return;
    void priceOk(picked.map((pid) => ({ pid }))).then((n) => { pos.toast(`Đã duyệt giá ${n0} hàng (${n} dòng)`); re(); }, (e) => pos.toast('Không ghi được: ' + (e instanceof Error ? e.message : String(e)))); };
  type SelIt = { id: string; t: ReactNode; f: () => void; off?: boolean; k?: string; tid?: string };
  const selGrps = (): { k: string; n: string; its: SelIt[] }[] => {
    const on = <T,>(c: unknown, x: T): T[] => (c ? [x] : []);
    return [
      { k: 'gia', n: 'Giá', its: [{ id: 'sel-gp', t: 'Giá nhóm…', f: () => setDlg('bg') }, ...on(mgr, { id: 'sel-ok', t: 'Đã duyệt giá…', f: () => void selOk() }), ...on(mgr, { id: 'sel-km', t: 'Gắn / bỏ bộ KM…', f: () => setDlg('kmp') }), { id: 'sel-cm', t: 'Đổi cách tính vốn…', f: () => setDlg('cmb') }] },
      { k: 'kho', n: 'Kho', its: [...on(phone, { id: 'sel-tem2', t: 'In tem…', f: selTem }), ...on(mgr && phone, { id: 'sel-pn', t: 'Nhập hàng', f: () => act('pn', picked) }), ...on(mgr && !MOCK, { id: 'sel-kk', t: 'Tạo đợt kiểm', f: () => act('kk', picked) }), { id: 'sel-ke', t: 'Chuyển kệ…', f: () => setKd('mv') },
        { id: 'sel-min', t: 'Tồn tối thiểu…', f: () => setDlg('min') }, ...on(picked.some((id) => lowOf(P(id)!)), { id: 'sel-need', t: 'Đưa vào Cần mua', f: () => { toNeed(picked); setPick({}); } }),
        ...on(picked.some((id) => temOf(P(id)!, rps)), { id: 'sel-tsk', t: 'Bỏ qua tem', f: () => { void skipTem(picked).then(() => setPick({})); } })] },
      { k: 'pl', n: 'Phân loại', its: [{ id: 'sel-mv', t: 'Chuyển nhóm…', f: () => setDlg('mv') }, ...on(chu, { id: 'sel-gop', t: 'Gộp hàng…', k: 'Alt+G', f: () => setDlg('gop') }), ...on(mgr, { id: 'sel-ut', t: 'Cắm cờ ưu tiên…', f: () => setUtPs(picked) }),
        ...on(mgr && picked.some((id) => prioLive(P(id)!)), { id: 'sel-utoff', t: 'Gỡ cờ ưu tiên', f: () => void prioSave(picked, false).then(() => { pos.toast(`Đã gỡ cờ ${picked.length} hàng`); re(); }, (e) => pos.toast('Chưa gỡ được: ' + (e instanceof Error ? e.message : String(e)))) }), { id: 'sel-war', t: 'Đặt bảo hành…', f: () => setDlg('wb') }] },
      { k: 'kh', n: 'Khác', its: [...on(!onlyOn, { id: 'sel-only', t: 'Chỉ xem đã chọn', f: () => setOnly(picked) }), { id: 'sel-cmp', t: <>So sánh <span className="text-[11.5px] text-muted">2–4 hàng</span></>, off: picked.length < 2 || picked.length > 4, f: () => setCmp(true) },
        ...on(pos.role !== 'nv', { id: 'sel-xl', tid: 'sel-xl', t: 'Xuất Excel…', f: () => setXlSel(true) }),
        ...(f.st === 'tam' ? [{ id: 'sel-luu', t: 'Lưu trữ', f: () => void stMany('luu') }] /* HH-6: thành hàng bán từng hàng (nút trên dòng: cấp mã chuẩn mới) */
          : f.st === 'ngung' || f.st === 'luu' ? [{ id: 'sel-ban', t: f.st === 'luu' ? 'Khôi phục' : 'Bán lại', f: () => void stMany('ban') }]
            : [{ id: 'sel-ngung', t: 'Ngừng bán', f: () => void stMany('ngung') }, { id: 'sel-luu', t: 'Lưu trữ', f: () => void stMany('luu') }])] },
    ];
  };
  const selIt = (x: SelIt) => <Item key={x.id} id={x.id} testid={x.tid} k={phone ? undefined : x.k} disabled={x.off} onClick={x.f}>{x.t}</Item>;

  /* phím của trang (ô / popup tự xử lý trước thì preventDefault, trang bỏ qua) */
  const hk = useRef<(e: globalThis.KeyboardEvent) => void>(() => {});
  hk.current = (e) => {
    if (e.defaultPrevented) return;
    /* QS-1: Quét để chọn bật → ký tự gõ / súng quét khi focus không ở ô nhập đi vào ô tìm (không thành phím tắt bảng: E, N, Enter mở hàng…) */
    if (tab === 'sp' && scp && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '') && !document.querySelector('[data-modal]') && !ed && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) { e.preventDefault(); const el = searchRef.current; if (el) { el.value += e.key; el.focus(); } return; } /* ô quét không qua state: không vẽ lại trang mỗi ký tự */
    if (!mgr) return;
    if (e.altKey && !e.ctrlKey && /^[a-z]$/i.test(e.key) && keyBtn(e.key.toLowerCase())) return; /* PK-2: nút cùng chữ đang hiện được ưu tiên */
    if (e.altKey && !e.ctrlKey && e.key.toLowerCase() === 'v') { e.preventDefault(); pos.toggleCC(); return; }
    const modal = document.querySelector('[data-modal]'), typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '');
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !modal) { if (!ed && chs.length) { e.preventDefault(); chSave(); } return; }
    if (modal || ed) return;
    if (e.altKey && /^[1-7]$/.test(e.key)) { e.preventDefault(); go(TABS[+e.key - 1][0]); return; }
    if (tab === 'sp' && chu && picked.length && e.altKey && !e.ctrlKey && e.key.toLowerCase() === 'g') { e.preventDefault(); setDlg('gop'); return; } /* HHO-2 A: Gộp hàng nằm trong menu Phân loại */
    if (tab === 'sp' && e.altKey && !e.ctrlKey && /^[nks]$/i.test(e.key)) { /* HHX-1: Combo mới / Lọc kích thước / Gợi ý sắp xếp nằm trong menu → phím vẫn chạy */
      const k = e.key.toLowerCase();
      if (k === 'n') { e.preventDefault(); cbNew(); return; }
      if (k === 'k') { e.preventDefault(); szToggle(); return; }
      if (k === 's' && chu) { e.preventDefault(); setSugOn(!sugOn); if (!sugOn) void sugLoad(); return; }
    }
    if (e.key === '/' && !typing) { e.preventDefault(); (tab === 'dong' ? document.getElementById('ln-q') : tab === 'dv' ? document.getElementById('dv-q') : tab === 'th' ? document.getElementById('br-q') : searchRef.current)?.focus(); return; } /* tab Dòng hàng: ô Tìm dòng hàng */
    if (tab === 'sp' && e.altKey && !e.ctrlKey && /^[eci]$/i.test(e.key)) {
      const tr = (document.activeElement as HTMLElement | null)?.closest?.('#sp-t tr[data-id]') as HTMLElement | null, id = tr?.dataset.id ?? cur;
      if (!id) return;
      e.preventDefault();
      if (/e/i.test(e.key)) openEd(id); else if (/i/i.test(e.key)) { setSel(id); setQv((x) => (x === id ? null : id)); } else openEd(null, id);
      return;
    }
    /* HH-10 H7: phím bảng (focus không ở ô nhập / nút / khung phải): ↑↓ J K dòng · Enter khung phải (Alt+Enter cả trang) · E sửa giá · N hàng mới · Space chọn · Esc đóng khung */
    const ae = document.activeElement as HTMLElement | null, inPane = !!ae?.closest('[data-testid=hh-pane]'), onCtl = /BUTTON|A|SUMMARY/.test(ae?.tagName ?? '');
    if (tab === 'sp' && !typing && !inPane && !e.ctrlKey && !e.metaKey && !pop) {
      const i = ids.indexOf(cur), mv = (d: number) => { const id = ids[Math.max(0, Math.min(ids.length - 1, i + d))]; if (id) { setSel(id); setTimeout(() => document.querySelector(`#sp-t tr[data-id="${CSS.escape(id)}"], #sp-l [data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }), 0); } };
      if (!e.altKey && (e.key === 'ArrowDown' || e.key === 'j' || e.key === 'J')) { e.preventDefault(); mv(1); return; }
      if (!e.altKey && (e.key === 'ArrowUp' || e.key === 'k' || e.key === 'K')) { e.preventDefault(); mv(-1); return; }
      if (e.key === 'Enter' && cur && (e.altKey || !onCtl)) { e.preventDefault(); if (e.altKey || !wide || phone || !side) openEd(cur); else pnTo(cur); return; }
      if (!e.altKey && (e.key === 'e' || e.key === 'E') && cur) { const c = document.getElementById(`c_${cur}_p_base`) as HTMLInputElement | null; if (c) { e.preventDefault(); c.focus(); c.select?.(); } return; }
      if (!e.altKey && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); openEd(null); return; }
      if (e.key === ' ' && cur && !onCtl) { e.preventDefault(); setPick({ ...pick, [cur]: !pick[cur] }); return; }
    }
    if (e.key === 'Escape' && paneOn && !inPane && !typing && !pop && !qv) { e.preventDefault(); pnClose(); return; }
    if (e.key === 'Escape' && (pop || (qv && !typing))) { e.preventDefault(); setPop(''); setQv(null); }
  };
  useEffect(() => { const k = (e: globalThis.KeyboardEvent) => hk.current(e); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, []);
  useEffect(() => { if (!pop) return; const c = (e: MouseEvent) => { if (!e.composedPath().some((n) => n instanceof Element && n.matches('[data-pop], [data-modal]'))) setPop(''); /* đường đi lúc bấm (nút menu Excel đã gỡ khỏi trang khi tới đây) · hộp mở từ ⋯ nằm ngoài khung ⋯: không đóng ⋯ (đóng thì hộp mất theo) */ }; document.addEventListener('click', c); return () => document.removeEventListener('click', c); }, [pop]);
  /* dòng đang đứng theo ô đang sửa */
  useEffect(() => {
    const fi = (e: FocusEvent) => { const tr = (e.target as HTMLElement).closest?.('#sp-t tr[data-id]') as HTMLElement | null; if (tr?.dataset.id) { setSel(tr.dataset.id); setQv((x) => (x && x !== tr.dataset.id ? tr.dataset.id! : x)); } };
    document.addEventListener('focusin', fi); return () => document.removeEventListener('focusin', fi);
  }, []);
  const go = (t: Tab) => { setTab(t); setQ(''); setQv(null); setPn(null); setBack(null); if ((SUBT as readonly string[]).includes(t)) setDmLast(t); };
  const inDm = (SUBT as readonly string[]).includes(tab);
  const paneOn = !!pn && side && wide && !phone && tab === 'sp' && !ed && !!P(pn.id);
  const pnTo = (id: string) => { if (pn?.id === id) return; if (pd.current()) { pos.toast('Khung hồ sơ có thay đổi chưa lưu: Ctrl+Enter lưu · Esc bỏ'); return; } pd.current = () => false; setPn({ id, n: Date.now() }); };
  const pnClose = (id?: string) => { setPn(null); pd.current = () => false; const r = id ?? pn?.id; if (r) { setSel(r); focusRow(r); } };
  useEffect(() => { if (paneOn && cur && cur !== pn!.id) pnTo(cur); }, [cur]); /* ↑ ↓ / bấm dòng khác → khung theo */
  const add = () => { if (tab === 'dv') setSvd(true); else if (tab === 'sp' || tab === 'th') openEd(null); else window.dispatchEvent(new CustomEvent('hh-add', { detail: tab })); };

  if (!mgr) return (
    <Shell onMenu={() => setDrawer(true)} drawer={<Drawer open={drawer} onClose={() => setDrawer(false)} />}>
      <div className="m-3 alert warn">Nhân viên ngoài không vào Hàng hoá (MOD-01). Xem tồn ở Kho; tạo hàng mới tại POS (chờ duyệt, A7).</div>
    </Shell>
  );
  /* HHM-1 A2: mở hộp Hàng hoá thì danh sách chỉ ẩn (không gỡ) → Lưu / Esc quay về ngay, không dựng lại 20.000 mã */
  const edV = ed && (
    <Shell onMenu={() => setDrawer(true)} drawer={<Drawer open={drawer} onClose={() => setDrawer(false)} />}>
      <ItemEditor key={ed.n} id={ed.id} from={ed.from} sec={ed.sec} role={pos.role} toast={pos.toast} undo={undo} f={f} onAct={act}
        onOpen={(id, from) => setEd({ id, from, n: Date.now() })}
        onLeave={(id, saved) => {
          setEd(null);
          /* người dùng 2026-11-20 "lưu bị giật, chậm, lỗi trang": trước đây lưu xong xoá ô tìm + bỏ lọc rồi cuộn tới dòng vừa sửa → vẽ tới ~18.000 dòng (20.000 mã) → treo / sập.
             Giờ: hàng còn trong danh sách đang xem thì giữ nguyên ô tìm / lọc; không còn (đổi tên, đổi nhóm…) thì tìm đúng hàng đó theo Mã SP */
          if (saved) { setTab('sp'); if (!spHit(q, f).some((p) => p.id === saved)) showOne(saved); }
          if (id ?? saved) { setSel((id ?? saved)!); focusRow((id ?? saved)!, !!saved); }
        }}
        goTab={(t, id) => { setEd(null); if (id) dmPre.v = { t, id }; go(t as Tab); if (t === 'tt' && !id) setTimeout(() => window.dispatchEvent(new CustomEvent('hh-add', { detail: 'tt' })), 30); }} />
      <ChBar chs={chs} chv={chv} setChv={setChv} why={why} setWhy={setWhy} onDrop={() => { setChs({}); }} onSave={chSave} />
    </Shell>
  );

  const cho = cn.cho, t = TABS.find((x) => x[0] === tab)!;
  /* QS-1b: Quét để chọn bật → ô #q tự giữ chữ (không qua state): súng gõ 12–13 ký tự không vẽ lại trang 12–13 lần (20.000 mã, máy yếu);
     Enter: khớp mã → tick, xoá ô · không khớp → lọc theo chữ như tìm thường (sửa / xoá chữ lọc lại, người dùng 2026-12-15) · Esc xoá ô và bỏ lọc */
  const scanBox = <input key="scp" ref={searchRef} id="q" aria-label="Quét / gõ mã để tick chọn" className="fld flex-[1_1_220px] min-w-0" autoComplete="off" defaultValue={q}
    placeholder={narrow ? 'Quét mã…' : 'Quét / gõ mã rồi Enter → tick chọn hàng'}
    onChange={(e) => { if (q) setQ(e.target.value); }} /* đang lọc theo chữ (Enter không khớp mã) → sửa / xoá chữ lọc lại ngay, xoá hết = về tất cả; đang quét (chưa lọc) không vẽ lại mỗi ký tự */
    onKeyDown={(e) => {
      const el = e.currentTarget, v = el.value;
      if (e.key === 'Escape' && (v || q)) { e.preventDefault(); e.stopPropagation(); el.value = ''; setQ(''); return; }
      if (e.key === 'Enter' && v.trim()) { e.preventDefault(); if (scanPick(v)) { el.value = ''; if (q) setQ(''); } else setQ(v); }
    }} />;
  const searchBox = <>{tab === 'sp' && scp ? scanBox : <input key="q" ref={searchRef} id={tab === 'sp' ? 'q' : undefined} aria-label="Tìm hàng" className="fld flex-[1_1_220px] min-w-0" autoComplete="off" placeholder={narrow ? "Tìm hàng…" : "Tìm: tên, tên phụ, mã SP, mã vạch, thương hiệu… ( / )"} value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && (q || qv || pop)) { e.preventDefault(); e.stopPropagation(); if (q) setQ(''); else { setQv(null); setPop(''); } return; }
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = ids.indexOf(cur), n = ids[Math.max(0, Math.min(ids.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) { setSel(n); setTimeout(() => document.querySelector('#sp-t tr.on')?.scrollIntoView({ block: 'nearest' })); } }
                if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { const id = dq === q ? cur : sortBy(spList(q, f).filter((p) => !p.svc), srt)[0]?.id; if (id) { e.preventDefault(); openEd(id); } } /* bảng chưa theo kịp chữ mới (quét nhanh + Enter): lọc theo chữ mới nhất */ /* Ctrl+Enter ở ô tìm = lưu thay đổi nhanh (trước đây lỡ mở hồ sơ) */
              }} />}
    {/* QM-1: quét bằng camera = tìm theo mã (chỉ lọc, không mở hồ sơ) */}
    <ScanBtn target="#q" once={!scp} enter={scp} items={() => scanItems(products)} />
    {tab === 'sp' && <button type="button" id="b-scp" className={`btn flex-none ${narrow ? 'ib' : 'sm'} ${scp ? 'pri' : ''}`} aria-pressed={scp} aria-label="Quét để chọn: quét mã = tick hàng"
      title="Bật: quét mã (súng / camera) = tick chọn hàng, không lọc danh sách" onClick={() => setScp(!scp)}><ScanBarcode />{!narrow && !paneOn && 'Quét để chọn'}</button>}</>;
  const tools = <>
    <button className="btn" data-close onClick={cbNew}><Plus size={16} />Công thức mới</button>
    <button className="btn" data-close onClick={() => (MOCK ? pos.toast('Dịch vụ cần máy chủ (bản dữ liệu giả chưa có)') : setSvd(true))}><Plus size={16} />Dịch vụ mới</button>
    <XlBtn {...xlSp} />
    {chu && <button className="btn" data-close aria-pressed={sugOn} onClick={() => { setSugOn(!sugOn); if (!sugOn) void sugLoad(); }}>Gợi ý sắp xếp ({sug?.sug.length ?? '…'})</button>}
    <button className="btn" data-close onClick={() => setDlg('gm')}>Nhóm giá…</button>
    {mgr && <button className="btn" data-close onClick={() => setDlg('kms')}><Gift size={16} />Bộ KM…</button>}
    <button className="btn" data-close onClick={() => setDlg('tach')}>Tách kích thước từ Thông số / Tên…</button>
    {mgr && <button className="btn" data-close onClick={() => setDlg('kgt')}>Tách cân nặng từ Thông số / Tên…</button>}
    {chu && <button className="btn" data-close onClick={() => setDlg('code')}>Mã số &amp; mã vạch…</button>}
    <button className="btn" data-close onClick={() => setKd('qk')}>Quản lý kệ…</button>
    <button className="btn" data-close data-testid="t-al" aria-pressed={al} onClick={() => setAl(!al)}>{al ? 'Ẩn' : 'Hiện'} tên phụ dưới tên hàng</button>
    <button className="btn" data-close data-testid="t-sp" aria-pressed={!!cols.sp} onClick={() => setCol('sp', !cols.sp)}>{cols.sp ? 'Ẩn' : 'Hiện'} thông số nối liền tên</button>
    <button className="btn" data-close data-testid="v-bang" onClick={() => setView('bang')}>Xem dạng bảng (sửa nhanh)</button>
  </>;
  return (<>{edV}<div className={ed ? 'hidden' : 'contents'} data-testid="hh-main">
    <Shell onMenu={() => setDrawer(true)} drawer={<Drawer open={drawer} onClose={() => setDrawer(false)} />} tabs={
      narrow ? <Drop testid="tab-ph" title="Sản phẩm · Danh mục · Dịch vụ" className="btn sm whitespace-nowrap font-semibold max-w-full min-w-0" label={<><span className="truncate min-w-0" title={t[1]}>{inDm && <span className="font-normal text-muted max-[379px]:hidden">Danh mục › </span>}{t[1]}</span><span className="flex-none">▾</span></>}>{/* lỗi 2026-12-12: 390px "Thuộc tính dùng chung" đè nút + mới → co lại, cắt "…" */}{/* HHX-1 đợt 2 F: điện thoại một nút chọn tab · HHO-1 A1: "Danh mục ›" cho biết đang ở tab con */}
        {(['sp', ...SUBT, 'dv'] as Tab[]).map((k) => { const n = TABS.find((x) => x[0] === k)![1]; return <Item key={k} testid={'tab-' + k} onClick={() => go(k)}>{(SUBT as readonly string[]).includes(k) && <span className="text-muted">Danh mục › </span>}{tab === k ? <b>{n}</b> : n} <Nn n={cn[k]} />{k === 'sp' && cho > 0 && <span className="tag !h-4 !px-1 ml-0.5">{cho}</span>}</Item>; })}
      </Drop> : <div role="tablist" aria-label="Hàng hoá" className="flex items-center gap-0.5 min-w-0 -mb-0.5">{/* HHX-1 A: Sản phẩm · Danh mục · Dịch vụ (Alt+1…7 như cũ) · HHO-1 A1/A2: gạch chân, có số; Danh mục mở tab con gần nhất */}
        <button role="tab" aria-selected={tab === 'sp'} title="Alt+1" className={tbC(tab === 'sp')} onClick={() => go('sp')}>Sản phẩm <Nn n={cn.sp} />{cho > 0 && <span className="tag !h-4 !px-1 ml-0.5" title="Chờ duyệt">{cho}</span>}</button>
        <button role="tab" data-testid="tab-dm" aria-selected={inDm} title="Nhóm hàng · Thương hiệu · Dòng hàng · Thuộc tính · Bộ ghim" className={tbC(inDm)} onClick={() => go(inDm ? tab : dmLast)}>Danh mục</button>
        <button role="tab" aria-selected={tab === 'dv'} title="Alt+6" className={tbC(tab === 'dv')} onClick={() => go('dv')}>Dịch vụ <Nn n={cn.dv} /></button>
      </div>} sub={!narrow && inDm && <nav role="tablist" aria-label="Danh mục" data-testid="dm-sub" className="flex items-center gap-0.5 px-2.5 bg-surface border-b border-line overflow-x-auto flex-none">
        {SUBT.map((k) => { const i = TABS.findIndex((x) => x[0] === k); return <button key={k} role="tab" data-testid={'tab-' + k} aria-selected={tab === k} title={'Alt+' + (i + 1)} className={tbC(tab === k)} onClick={() => go(k)}>{TABS[i][1]} <Nn n={cn[k]} /></button>; })}
      </nav>} add={t[2] ? <span className="inline-flex">{/* HHX-1 A: + Hàng mới bấm thẳng (Alt+A) · ▾ Combo mới (Alt+N), Dịch vụ mới */}
        <button className={`btn pri ${tab === 'sp' && mgr && !narrow ? '!rounded-r-none' : ''}`} data-k="a" aria-label={t[2]} onClick={add}><Plus size={16} /><span className="whitespace-nowrap max-[379px]:sr-only">{narrow && tab !== 'sp' ? 'Mới' : t[2]}</span></button>{/* điện thoại: "+ Mới" chừa chỗ cho tên tab */}
        {tab === 'sp' && mgr && !narrow && <Drop right testid="b-new-more" title="Tạo khác: Combo, Dịch vụ" className="btn pri !rounded-l-none !px-2 border-l border-l-white/40" label={<span aria-label="Tạo khác">▾</span>}>
          <Item testid="b-cb" k="Alt+N" onClick={cbNew}><Plus />Công thức mới</Item>
          <Item testid="b-svc" onClick={() => (MOCK ? pos.toast('Dịch vụ cần máy chủ (bản dữ liệu giả chưa có)') : setSvd(true))}><Plus />Dịch vụ mới</Item>
        </Drop>}</span> : undefined} narrow={narrow} more={<>
          {mgr && tab === 'sp' && <Item testid="b-cb-ph" onClick={cbNew}><Plus />Công thức mới</Item>}
          {mgr && tab === 'sp' && <Item testid="b-svc-ph" onClick={() => (MOCK ? pos.toast('Dịch vụ cần máy chủ (bản dữ liệu giả chưa có)') : setSvd(true))}><Plus />Dịch vụ mới</Item>}</>}>
      <div className="flex-1 min-h-0 flex">
      <div className={`flex-1 min-w-0 min-h-0 overflow-auto p-2.5 ${chs.length || (phone && (pickOn || picked.length)) ? 'pb-28' : ''}`} style={phone && (pickOn || picked.length) && selH ? { paddingBottom: selH + 12 } : undefined}>
        <div hidden={tab !== 'sp'} data-sp-wrap>{/* người dùng 2026-11-21 "từ bộ ghim qua sản phẩm (và ngược lại) rất lâu": ở tab khác giữ nguyên phần tử đã dựng → React bỏ qua cả bảng ẩn (không đếm chip 20.000 mã, không vẽ lại dòng) */}
          {tab !== 'sp' && spKeep.current ? spKeep.current : (spKeep.current = <>
          {phone ? <SpPhoneBar srt={srt} setSrt={setSrt} search={searchBox} f={f} setF={setF} stf={STF} n={list.length} pickOn={pickOn} setPickOn={(v) => { setPickOn(v); if (!v) setPick({}); }} tools={tools}
            onSz={() => { setSzF(true); setTimeout(() => document.getElementById('szf-o0')?.focus(), 30); }}
            extra={f.st === 'tem' && temAll().length > 0 && <button className="btn sm" data-testid="tem-all" onClick={() => setTem({ rows: temAll(), kind: 'ke' })}>In tem kệ ({temAll().length})</button>} />
          : <div className="flex flex-wrap items-center gap-1.5 mb-1.5 pointer-fine:[&_.btn.sm]:h-8" data-testid="sp-tools">{/* HHO-1 B2: mọi nút cao bằng ô tìm (32px) */}
            {back && <button className="btn sm flex-none" id="hh-back" title="Về đúng dòng ở Danh mục" onClick={() => { dmPre.v = back; go(back.t); }}><ArrowLeft aria-hidden />{TABS.find((x) => x[0] === back.t)![1]}</button>}{/* HHO-1 C3 */}
            {searchBox}
            <Combo id="f-cat" text={(v) => (v ? catOf(v)?.c.name : 'Mọi nhóm')} label="Lọc nhóm" type="cat" wrap="flex-[0_1_180px]" items={() => [{ v: '', t: 'Mọi nhóm', top: true }, ...catItems()]} value={f.cat} onPick={(v) => setF({ ...f, cat: v })} />
            {/* HHX-1 B: Lọc ▾ gom thương hiệu · dòng hàng · kích thước · kiểu hàng (R1 b: Nhóm để ngoài) */}
            <Drop wide testid="b-filter" title="Lọc: thương hiệu, dòng hàng, kích thước, kiểu hàng" className={`btn sm ${nFilt ? 'pri' : ''}`} label={<>Lọc ▾{nFilt > 0 && <b className="ml-0.5 num" data-testid="filt-n">{nFilt}</b>}</>}>
              <div className="flex flex-col gap-1.5 p-1.5 text-[12.5px]" onKeyDown={(e) => e.stopPropagation()}>
                <label className="flex items-center gap-2">Thương hiệu<Combo id="f-brand" text={(v) => v || 'Mọi thương hiệu'} label="Lọc thương hiệu" type="brand" wrap="flex-1 min-w-0" items={() => [{ v: '', t: 'Mọi thương hiệu', top: true }, ...brands().map((b) => ({ v: b, t: b }))]} value={f.brand} onPick={(v) => setF({ ...f, brand: v })} /></label>
                <label className="flex items-center gap-2">Dòng hàng<Combo id="f-line" text={(v) => v || 'Mọi dòng hàng'} label="Lọc dòng hàng" type="line" wrap="flex-1 min-w-0" items={() => [{ v: '', t: 'Mọi dòng hàng', top: true }, ...allLines().map((b) => ({ v: b, t: b }))]} value={f.line} onPick={(v) => setF({ ...f, line: v })} /></label>
                <button className={`btn sm ${szF ? 'pri' : ''}`} id="b-szf" data-close aria-expanded={szF} title="Lọc kích thước (Alt+K): so sánh từng số theo khuôn của nhóm" onClick={szToggle}>Lọc kích thước<K>Alt+K</K></button>
                <span className="text-[11.5px] text-muted mt-1">Kiểu hàng</span>
                <span className="flex flex-wrap gap-1">{STF.filter(([k]) => ST_KIND.includes(k)).map(([k, n]) => <button key={k} data-close data-testid={'st-' + k} aria-pressed={f.st === k} className={`btn sm ${f.st === k ? 'pri' : ''}`} onClick={() => { setF({ ...f, st: f.st === k ? 'all' : k }); setPick({}); }}>{n}{(stC.current?.n[k] ?? 0) > 0 && <b className="ml-1 num">{stC.current?.n[k]}</b>}</button>)}</span>
                {nFilt > 0 && <button className="btn sm ghost" data-close onClick={clearFilt}>Bỏ hết lọc</button>}
              </div>
            </Drop>
            <label className="inline-flex items-center gap-1 text-[12.5px] whitespace-nowrap"><span className={paneOn ? 'sr-only' : ''}>Xếp:</span><select id="f-srt" className="fld !h-8 !w-auto !py-0" value={srt} onChange={(e) => setSrt(e.target.value as Srt)}>{SRT.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            <span className="relative inline-flex items-center gap-1.5" data-pop>
              {wide && !phone && <button className="btn sm" id="b-side" data-k="h" aria-pressed={side} title="Khung sửa nhanh bên phải: bấm dòng mở hồ sơ ở khung (Alt+H bật / tắt)"
                aria-label="Khung bên" onClick={() => { if (side && pd.current()) { pos.toast('Khung hồ sơ có thay đổi chưa lưu: Ctrl+Enter lưu · Esc bỏ'); return; } const v = !side; setSide0(v); try { localStorage.setItem('spos.hh.side', v ? '1' : '0'); } catch { /* riêng tư */ } if (!v) { setPn(null); pd.current = () => false; } else if (cur) pnTo(cur); }}><PanelRight aria-hidden />{!paneOn && <span className="max-2xl:sr-only">Khung bên</span>}</button>}
              <button className="btn sm" id="b-cols" aria-haspopup="true" aria-expanded={pop === 'cols'} onClick={() => setPop(pop === 'cols' ? '' : 'cols')}>Cột ▾</button>
              {pop === 'cols' && <div style={popX(document.getElementById('b-cols'), 240)} className={`absolute top-[calc(100%+4px)] z-30 w-60 rounded-lg border border-line bg-surface shadow-[var(--sh-lg)] p-2 flex flex-col gap-1 text-[12.5px]`} data-testid="pop-cols" role="group" aria-label="Chọn cột">
                <b>Cột hiển thị</b>
                <label className="flex items-center gap-2 min-h-7"><input type="checkbox" id="col-al" checked={al} onChange={(e) => setAl(e.target.checked)} /> Tên phụ (tên lóng) dưới tên hàng</label>
                <label className="flex items-center gap-2 min-h-7"><input type="checkbox" id="col-sp" checked={!!cols.sp} onChange={(e) => setCol('sp', e.target.checked)} /> Thông số nối liền tên hàng / tên loại</label>
                {mgr && <label className="flex items-center gap-2 min-h-7"><input type="checkbox" id="col-tg" checked={cols.tg !== 0} onChange={(e) => setCol('tg', e.target.checked)} /> Ngày đổi dưới giá (giá lẻ, giá nhóm, vốn)</label>}{/* người dùng 2026-11-21 */}{/* người dùng 2026-11-19: tìm ở Cột không thấy */}
                {[...COLDEF, ...GR().map((g) => ['g:' + g, 'Giá ' + g] as [string, string])].map(([k, n], i) => <Fragment key={k}>{i === COLDEF.length && <span className="text-[11px] text-muted">Giá theo nhóm (ITM-17)</span>}
                  <label className="flex items-center gap-2 min-h-7"><input type="checkbox" id={'col-' + k.replace(/[^\w:]/g, '_')} checked={!!cols[k]} onChange={(e) => setCol(k, e.target.checked)} /> {n}</label></Fragment>)}
                <span className="text-[11px] text-muted">Hàng (kèm mã, nhóm), Giá lẻ, Tồn luôn hiện · Lãi tự ẩn khi chưa hàng nào có vốn. Nhớ trên máy này.</span>
              </div>}
            </span>
            <span className="relative" data-pop>
              <button className="btn sm" id="b-more" aria-haspopup="true" aria-label="Thêm: Excel, gợi ý sắp xếp, nhóm giá, kệ, mã số, mật độ bảng" aria-expanded={pop === 'more'} onClick={() => setPop(pop === 'more' ? '' : 'more')}>⋯</button>
              {pop === 'more' && <div style={popX(document.getElementById('b-more'), 240)} className={`absolute top-[calc(100%+4px)] z-30 w-60 rounded-lg border border-line bg-surface shadow-[var(--sh-lg)] p-2 flex flex-col gap-1.5 text-[12.5px]`} data-testid="pop-more">
                <XlBtn {...xlSp} />
                {chu && <button className={`btn sm ${sugOn ? 'pri' : ''}`} id="b-sug" aria-pressed={sugOn} title="Gợi ý sắp xếp (Alt+S): gộp hàng lẻ, nghi trùng, chuẩn cách viết"
                  onClick={() => { setPop(''); setSugOn(!sugOn); if (!sugOn) void sugLoad(); }}>Gợi ý sắp xếp ({sug?.sug.length ?? '…'})<K>Alt+S</K></button>}
                <button className="btn sm" onClick={() => { setPop(''); setDlg('gm'); }}>Nhóm giá…</button>
                {mgr && <button className="btn sm" id="b-kms" onClick={() => { setPop(''); setDlg('kms'); }}>Bộ KM…</button>}
                <button className="btn sm" id="b-qk" onClick={() => { setPop(''); setKd('qk'); }}>Quản lý kệ…</button>
                <button className="btn sm" id="b-tach" onClick={() => { setPop(''); setDlg('tach'); }}>Tách kích thước từ Thông số / Tên…</button>
                {mgr && <button className="btn sm" id="b-kgt" onClick={() => { setPop(''); setDlg('kgt'); }}>Tách cân nặng từ Thông số / Tên…</button>}
                {chu && <button className="btn sm" id="b-codecfg" onClick={() => { setPop(''); setDlg('code'); }}>Mã số &amp; mã vạch…</button>}
                {narrow && <button className="btn sm" data-testid="v-ds" onClick={() => setView('ds')}>Xem dạng danh sách gọn</button>}
                <span className="text-[11px] text-muted">Mật độ bảng</span>
                <Seg id="dens" opts={[['gon', 'Gọn'], ['thoang', 'Thoáng (cảm ứng)']]} value={dens} onPick={setDens} />
              </div>}
            </span>
          </div>}
          {!phone && nFilt > 0 && <div className="flex flex-wrap items-center gap-1.5 mb-1" data-testid="filt-chips">{/* HHX-1 B: lọc đang bật, bấm × bỏ từng cái */}
            {fChips.map(([k, t, x]) => <span key={k} className="inline-flex items-center gap-0.5 rounded-full border border-line bg-surface pl-2.5 text-[12px] max-w-full" data-fc={k} data-testid={k === 'ke' ? 'f-ke' : undefined}><span className="truncate">{t}</span>
              <button className="grid place-items-center size-7 rounded-full cursor-pointer hover:bg-surface-2" aria-label={'Bỏ lọc ' + t} onClick={x}><X size={14} /></button></span>)}
            <button className="btn sm ghost" data-testid="filt-clear" onClick={clearFilt}>Bỏ hết lọc</button></div>}
          {phone && !(picked.length || pickOn) && <TaskBar f={f} n={stC.current?.n ?? {}} phone onPick={(k) => { setF({ ...f, st: f.st === k ? 'all' : k }); setPick({}); }} />}
          <div className={phone ? (pickOn || picked.length ? 'fixed inset-x-0 bottom-0 z-20 bg-surface border-t border-line p-1.5' : 'hidden') : 'flex flex-wrap items-center gap-x-1 min-h-9 mb-1'} id="selbar">
            {picked.length || (phone && pickOn) ? <div className="flex flex-wrap items-center gap-1.5 w-full rounded-lg border border-line bg-surface-2 px-2 py-1" data-testid="selbar">
              <b className="text-[12.5px] whitespace-nowrap" data-testid="sel-n">{picked.length} hàng<span className="max-[760px]:hidden"> đã chọn</span></b>
              {onlyOn && <button className="btn sm pri" id="sel-only" aria-pressed onClick={() => setOnly(null)}>Xem tất cả</button>}
              <fieldset className="contents" disabled={!picked.length}>
              {/* HHO-2 A: 3 việc hay dùng để thẳng, còn lại chia 4 nhóm; điện thoại gom hết vào tấm "Thao tác" */}
              <button className="btn sm" id="sel-price" onClick={() => setDlg('bk')}>Đổi giá lẻ</button>
              <button className="btn sm max-[359px]:hidden" id="sel-tem" onClick={selTem}><Tag size={14} />In tem</button>
              {mgr && !phone && <button className="btn sm" id="sel-pn" title="Mở phiếu nhập điền sẵn các hàng đã chọn" onClick={() => act('pn', picked)}><Truck size={14} />Nhập hàng</button>}
              {f.st === 'tam' && picked.length === 1 && P(picked[0])?.st === 'tam' && <button className="btn sm" id="sel-pro" onClick={() => setPrm(picked[0])}>Thành hàng bán</button>}
              {phone ? <Drop up right testid="sel-act" className="btn sm" label="Thao tác ▾">{selGrps().map((g) => <Fragment key={g.k}><span className="lbl !m-0 px-2.5 pt-2" role="presentation">{g.n}</span>{g.its.map(selIt)}</Fragment>)}</Drop>
                : selGrps().map((g) => <Drop key={g.k} testid={'selm-' + g.k} className="btn sm" label={g.n + ' ▾'}>{g.its.map(selIt)}</Drop>)}
              </fieldset>
              <button className="btn sm ghost ml-auto" id="sel-x" onClick={() => { setPick({}); if (phone) { setPickOn(false); setTimeout(() => document.getElementById('b-pick')?.focus(), 30); } }} aria-label="Bỏ chọn">{phone ? <X size={16} /> : 'Bỏ chọn'}</button>
            </div> : <span className="flex flex-wrap items-center" role="group" aria-label="Lọc trạng thái" data-testid="sp-st">
              {STF.filter(([k]) => ST_MAIN.includes(k)).map(([k, n], i) => { const c = stC.current?.n[k] ?? 0; return <Fragment key={k}>{i > 0 && <span className="text-muted text-[11px] px-0.5" aria-hidden>·</span>}
                <button aria-pressed={f.st === k} className={`px-1.5 h-8 touch-44 text-[12.5px] border-b-2 cursor-pointer ${f.st === k ? 'border-primary text-soft-ink font-bold' : 'border-transparent text-muted hover:text-fg'}`} onClick={() => { setF({ ...f, st: k }); setPick({}); }}>{n}{c > 0 && <b className="ml-1 text-fg">{c}</b>}</button></Fragment>; })}
              {f.st === 'gia' && <select id="f-gm" aria-label="Giá chưa đổi quá" className="fld !h-8 !w-auto !py-0 ml-1.5" value={f.gm ?? 6} onChange={(e) => setF({ ...f, gm: +e.target.value })}>{[3, 6, 12].map((m) => <option key={m} value={m}>quá {m} tháng</option>)}</select>}
              {f.st === 'tem' && temAll().length > 0 && <button className="btn sm ml-1.5" data-testid="tem-all" onClick={() => setTem({ rows: temAll(), kind: 'ke' })}><Tag size={14} />In tem kệ cho tất cả ({temAll().length})</button>}
              {f.st === 'tem' && mgr && temAll().length > 0 && <button className="btn sm ml-1.5" data-testid="tem-skip-all" onClick={() => void skipAll()}>Bỏ qua tất cả</button>}
              {f.st === 'low' && list.length > 0 && <button className="btn sm ml-1.5" data-testid="low-need" onClick={() => toNeed(list.map((p) => p.id))}><ShoppingCart size={14} />Đưa tất cả vào Cần mua ({list.length})</button>}
              {f.ke && phone && <span className="inline-flex items-center gap-0.5 ml-1.5" data-testid="f-ke"><span className="tag">Kệ: {f.ke}</span>
                <button className="btn sm ghost !px-1.5" aria-label="Bỏ lọc kệ" title="Bỏ lọc kệ" onClick={() => setF({ ...f, ke: undefined })}><X /></button></span>}
              {f.av && <span className="inline-flex items-center gap-0.5 ml-1.5" data-testid="f-av"><span className="tag">Thuộc tính: {def(f.av.key)?.label}{f.av.v != null && ' = ' + lab(def(f.av.key), f.av.v)}</span>
                <button className="btn sm ghost !px-1.5" aria-label="Bỏ lọc thuộc tính" title="Bỏ lọc thuộc tính" onClick={() => setF({ ...f, av: undefined })}><X /></button></span>}
            </span>}
            {!phone && !picked.length && <TaskBar cls="ml-auto" f={f} n={stC.current?.n ?? {}} phone={false} onPick={(k) => { setF({ ...f, st: f.st === k ? 'all' : k }); setPick({}); }} />}{/* HHO-1 B1: việc cần làm cùng hàng với trạng thái bán */}
          </div>
          {szF && <SzFilter f={f} setF={setF} n={list.length} szs={szs} onSzs={() => setSzs(szs === 1 ? -1 : 1)} />}
          {sugOn && sug && <SugList r={sug} onOk={(x) => (x.t === 'ren' ? setRen(x) : setPre(x))} onSkip={(x) => { void sugLoad({ skip: x.sig }); pos.toast('Đã bỏ qua gợi ý (máy nhớ)'); }} onReset={() => void sugLoad({ reset: true })} />}
          {scnL.length > 0 && f.st !== 'tron' && !(sugOn && sug) && <div className="flex items-center gap-1.5 px-2 py-1 text-[12.5px] font-semibold text-primary" data-testid="scn-bar"><ScanBarcode className="size-4 flex-none" />Vừa quét ({scnL.length}) · ở đầu danh sách, mới nhất trên cùng</div>}
          {f.st === 'tron' ? <MixList onMix={(id, n) => setCbd({ k: 'pk', id, mode: 'd', n })} onTem={(rows, lot) => setTem({ rows: rows.map((r) => ({ pid: r.pid, n: r.n })), kind: 'sp', lot, from: lot })} /> /* SX-2 W3 */
            : !(sugOn && sug) && (phone ? <SpRows ver={stK} rps={rps} sc={sc} list={list} pickOn={pickOn} pick={pick} setPick={setPick} onOpen={(id) => openEd(id, undefined, P(id)?.cb ? 'dv' : undefined) /* CB-2 C6: công thức mở thẳng khung Công thức */} al={al} sp={!!cols.sp} gd={srt === 'gia' || f.st === 'gia'} tg={mgr && cols.tg !== 0} /> : <SpTable sc={sc} onRow={(id) => { setSel(id); if (wide && side) pnTo(id); }} al={al} gdOn={gdOn} mode={f.st === 'tem' ? 'tem' : f.st === 'tam' ? 'tam' : ''} onSkip={(id) => void skipTem([id])} onPromote={setPrm} szs={szs} onSzs={() => setSzs(szs === 1 ? -1 : 1)} q={dq} list={list} cols={cols} dens={dens} cur={cur} ch={ch} setCh={setCh} exp={exp} setExp={setExp} pick={pick} setPick={setPick} qv={qv} setQv={setQv}
            onCb={(id, mode) => (mode ? setCbd({ k: 'pk', id, mode }) : openEd(id, undefined, 'dv'))} mgr={mgr}
            onOpen={openEd} onApprove={approve} search={() => searchRef.current?.focus()} onBq={(p) => pos.toast(`Vốn bình quân tự tính từ phiếu nhập. Chuyển "${p.name}" sang cố định để sửa?`, { label: 'Chuyển sang cố định', fn: () => {
              const o = JSON.stringify([p.costMode, p.costFix, p.variants?.cost ?? null]); toCd(p); re();
              setTimeout(() => undo('Đã chuyển sang vốn cố định: ' + p.name, () => { const x = JSON.parse(o); p.costMode = x[0]; p.costFix = x[1]; if (p.variants) p.variants.cost = x[2] ?? undefined; }), 10);
            } })} />)}
          {ngN > 0 && <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] mt-1.5" data-testid="ng-hint">{ngN} hàng ngừng bán cũng khớp<button className="btn sm" id="ng-x" onClick={() => setF({ ...f, st: 'ngung' })}>Xem</button></div>}
          {keList}
          <p className={`text-[11.5px] text-muted mt-1.5 ${phone ? 'hidden' : ''}`} data-testid="sp-help">Gõ thẳng vào ô để sửa · Ctrl+Enter lưu · Esc trả giá trị cũ · sửa tồn tạo phiếu điều chỉnh có lý do · <button className="underline cursor-pointer" onClick={() => keysHelp.open()}>Phím tắt ?</button></p>
        </>)}</div>
        {tab === 'sp' ? null : tab === 'dv' ? <SvcTab mgr={mgr} onOpen={(id) => setSvd(id)} onNew={mgr ? () => (MOCK ? pos.toast('Dịch vụ cần máy chủ (bản dữ liệu giả chưa có)') : setSvd(true)) : undefined} /> : tab === 'tt' ? <AttrTab api={tabApi} /> : tab === 'dong' ? <LineTab api={tabApi} /> : tab === 'th' ? <BrandTab api={tabApi} /> : tab === 'nhom' ? <CatTab api={tabApi} /> : <PinTab api={tabApi} />}
      </div>
      {paneOn && <div role="separator" aria-orientation="vertical" aria-label="Kéo đổi bề rộng khung hồ sơ (← → · bấm đúp về mặc định)" aria-valuenow={sw} aria-valuemin={360} aria-valuemax={swMax()} tabIndex={0} id="hh-split"
        className="w-1.5 flex-none cursor-col-resize bg-surface-2 hover:bg-fg/30 focus-visible:bg-fg/40 focus-visible:outline-2 focus-visible:outline-fg touch-none"
        onDoubleClick={() => setSw(460)} onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setSw(sw + (e.key === 'ArrowLeft' ? 40 : -40)); } }}
        onPointerDown={(e) => { e.preventDefault(); const x0 = e.clientX, w0 = sw, el = e.currentTarget; el.setPointerCapture(e.pointerId);
          const mv = (ev: PointerEvent) => setSw(w0 + x0 - ev.clientX), up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); };
          el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); }} />}
      {paneOn && <aside style={{ width: Math.min(sw, swMax()) }} className="flex-none border-l border-line bg-surface shadow-[var(--sh-lg)] flex flex-col min-h-0" aria-label="Hồ sơ hàng" data-testid="hh-pane">
        <ItemEditor key={pn!.n} id={pn!.id} role={pos.role} toast={pos.toast} undo={undo} f={f} onAct={act} pane dirtyRef={pd}
          onFull={() => { if (pd.current()) { pos.toast('Lưu thay đổi trước (Ctrl+Enter) rồi mở cả trang'); return; } const id = pn!.id; setPn(null); openEd(id); }}
          onOpen={(id, from) => { setPn(null); setEd({ id, from, n: Date.now() }); }}
          onLeave={(id, saved) => { if (saved && saved === pn!.id) { re(); setPn({ id: saved, n: Date.now() }); pd.current = () => false; } else if (saved && P(saved)) { setSel(saved); setPn({ id: saved, n: Date.now() }); pd.current = () => false; } else pnClose(id ?? undefined); }}
          goTab={(t, id) => { setPn(null); if (id) dmPre.v = { t, id }; go(t as Tab); }} />
      </aside>}
      </div>
      {!ed && <ChBar chs={chs} chv={chv} setChv={setChv} why={why} setWhy={setWhy} onDrop={() => { const n = chs.length; setChs({}); setChv(false); pos.toast(`Đã bỏ ${n} thay đổi`); }} onSave={chSave} />}
      {xlSel && <XlExport cfg={xlSp} sc="sel" onClose={() => setXlSel(false)} />}
      {cmp && <CompareModal items={picked.slice(0, 4).map((pid) => ({ pid, vid: null }))} onClose={() => setCmp(false)} />}
      {utPs && <PrioModal ps={utPs.map((id) => P(id)!).filter(Boolean)} onClose={() => setUtPs(null)} onDone={(m) => { setUtPs(null); re(); pos.toast(m); }} />}
      {tem && <TemModal rows={tem.rows} kind={tem.kind} lot={tem.lot} from={tem.from} km={tem.km} onClose={() => { setTem(null); re(); if (location.hash.includes('?tem=')) history.replaceState(null, '', '#/hang-hoa'); }} />}
      {pnx && <PurModal init={{ items: pnx }} onClose={() => setPnx(null)} onDone={(no) => { setPnx(null); pos.toast('Đã lưu phiếu nhập ' + no); re(); }} />}
      {dlg === 'bk' && <BkModal ids={picked} onClose={() => setDlg(null)} undo={undo} />}
      {dlg === 'bg' && <BgModal ids={picked} onClose={() => setDlg(null)} undo={undo} />}
      {dlg === 'mv' && <MvModal ids={picked} onClose={() => setDlg(null)} undo={(t, fn) => { setPick({}); undo(t, fn); }} />}
      {dlg === 'wb' && <WbModal ids={picked} onClose={() => setDlg(null)} undo={undo} />}
      {dlg === 'cmb' && <CmbModal ids={picked} onClose={() => setDlg(null)} undo={undo} />}
      {dlg === 'min' && <MinModal ids={picked} onClose={() => setDlg(null)} undo={undo} />}
      {dlg === 'code' && <CodeModal onClose={() => { setDlg(null); re(); }} toast={pos.toast} />}
      {dlg === 'gop' && <MergeBox ids={picked} mgr={mgr} onClose={() => setDlg(null)} onDone={merged} />}
      {pre && <MergeBox ids={pre.ids} pre={pre} mgr={mgr} onClose={() => setPre(null)} onDone={merged} />}
      {ren && <RenModal s={ren} onClose={() => setRen(null)} onSave={(rs) => {
        applyCh(rs.map((x) => ({ pid: x.id, k: null, f: 'name' as const, o: x.old, v: x.new })), '', by); setRen(null); re(); void sugLoad();
        undo(`Đã đổi tên ${rs.length} hàng`, () => { for (const x of rs) { const p = P(x.id); if (p) p.name = x.old; } setTimeout(() => void sugLoad(), 500); });
      }} />}
      {ghUndo && <PinModal chu msg={'Hoàn tác ' + ghUndo + ' (phiếu ngược, hàng cũ bán lại)'} onClose={() => setGhUndo('')} onOk={(tk) => { const n = ghUndo; setGhUndo(''); void undoGh(n, tk, pos.toast).then(() => { re(); void sugLoad(); }); }} />}
      {dlg === 'kgt' && <KgTach ps={list} onClose={() => setDlg(null)} onDone={(m, fn) => { re(); undo(m, fn); }} />}
      {dlg === 'tach' && <TachModal ps={list} onClose={() => setDlg(null)} onDone={(m, fn) => { re(); undo(m, fn); }} />}
      {svd && <SvcBox id={typeof svd === 'string' ? svd : undefined} mgr={mgr} onClose={() => setSvd(false)} onSaved={(id) => { setSvd(false); re(); setSel(id); pos.toast('Đã lưu dịch vụ ' + (P(id)?.name ?? '')); }} />}
      {cbd?.k === 'pk' && <PackBox id={cbd.id} mode={cbd.mode} mgr={mgr} n0={cbd.n} onClose={() => setCbd(null)} onDone={(no) => { setCbd(null); re(); pos.toast(`${no} · đã ${(cbd.mode === 'd' ? jobOf(P(cbd.id)!)[1] : jobOf(P(cbd.id)!)[2]).toLowerCase()}`); }} />}
      {kd === 'mv' && <KeMove ids={picked} onClose={() => setKd(null)} onDone={(t) => { setKd(null); setPick({}); re(); pos.toast(t); }} />}
      {kd === 'qk' && <KeBox onClose={() => { setKd(null); re(); }} toast={pos.toast} onPick={(k) => { setKd(null); setF({ st: 'all', cat: '', brand: '', line: '', ke: k }); setQ(''); }} />}
      {prm && P(prm) && <PromoteBox p={P(prm)!} onClose={() => setPrm(null)} onDone={(id, t) => { setPrm(null); setF({ ...f, st: 'all' }); setSel(id); re(); pos.toast(t); focusRow(id); }} />}
      {rlAsk.v && !ed && <RlPriceBox src0={rlAsk.v.src0} id={rlAsk.v.id} toast={pos.toast} onClose={() => { rlAsk.v = null; re(); }} />}
      {(dlg === 'kms' || dlg === 'kmp') && <KmSetModal pick={dlg === 'kmp' ? picked : undefined} toast={pos.toast} onClose={() => { setDlg(null); re(); }}
        onTem={(ids) => { const rows = ids.filter((id) => { const p = P(id); return p && p.st !== 'luu'; }).map((pid) => ({ pid })); setDlg(null); if (rows.length) setTem({ rows, kind: 'ke', km: true }); }} />}
      {dlg === 'gm' && <GmModal chu={chu} onClose={() => { setDlg(null); re(); }} toast={pos.toast} undo={undo} />}
    </Shell></div></>
  );
}

function Shell({ children, onMenu, drawer, tabs, sub, add, narrow = false, more }: { children: ReactNode; onMenu: () => void; drawer: ReactNode; tabs?: ReactNode; sub?: ReactNode; add?: ReactNode; narrow?: boolean; more?: ReactNode }) {
  const pos = usePos();
  return (
    <div className="flex flex-col h-dvh">
      <header className="flex flex-wrap items-center gap-x-2 max-[760px]:gap-x-1 min-h-12 px-2.5 py-0.5 bg-surface border-b border-line flex-none">
        <button className="btn ghost ib" onClick={onMenu} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
        <b className={`text-[15px] mr-1 whitespace-nowrap ${narrow ? 'sr-only' : ''}`}>Hàng hoá</b>{/* điện thoại: ẩn chữ (tên tab đã cho biết đang ở đâu), trình đọc màn hình vẫn đọc */}
        <div className={narrow ? 'flex-1 min-w-0' : 'flex-1 min-w-0 max-xl:order-last max-xl:basis-full max-xl:pb-1'}>{tabs}</div>{/* người dùng 2026-11-20: < 1280px thẻ Sản phẩm / Thuộc tính… xuống dòng riêng (không bị nút đầu trang bóp) · HHX-1 đợt 2 F: điện thoại một dòng */}
        {add}
        {narrow ? <Drop right testid="hh-more" title="Thêm ảnh nhanh · Vốn · Bán hàng" className="btn ib" label={<MoreHorizontal aria-label="Thêm" />}>
          {more}
          <Item testid="b-anh" onClick={() => { location.hash = '#/hang-hoa/anh'; }}><ImagePlus />Thêm ảnh nhanh</Item>
          {pos.canCost && <Item testid="b-cc" onClick={pos.toggleCC}><Eye />Vốn: {pos.ccNum ? 'SỐ (bấm về chữ)' : 'mã chữ (bấm xem số)'}</Item>}
          <Item testid="b-ban" onClick={() => { location.hash = '#/'; }}><ShoppingCart />Bán hàng</Item>
        </Drop> : <>
        <a className="btn sm" href="#/hang-hoa/anh" data-testid="b-anh" title="ANH-1: tìm / quét hàng, thêm ảnh bằng kéo thả · Ctrl+V · chụp" aria-label="Thêm ảnh nhanh"><ImagePlus /><span className="max-lg:hidden">Thêm ảnh nhanh</span></a>
        {pos.canCost && <button className="btn sm" id="b-cc" aria-pressed={pos.ccNum} title="Vốn, giá nhập, lãi hiện mã chữ; Alt+V hiện số 30 giây" onClick={pos.toggleCC}>Vốn: {pos.ccNum ? 'SỐ' : <><span className="max-[760px]:hidden">mã </span>chữ</>}<span className="max-sm:hidden text-muted font-normal">· Alt+V</span></button>}
        <a className="btn" href="#/"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a>
        </>}
      </header>
      {sub}
      {children}
      {drawer}
    </div>
  );
}

/* ---------- bảng Sản phẩm: mỗi hàng một dòng (ITM-01/16) ---------- */
function SpTable({ sc, onRow, al, gdOn, mode, onSkip, onPromote, szs, onSzs, q, list, cols, dens, cur, ch, setCh, exp, setExp, pick, setPick, qv, setQv, onOpen, onApprove, onBq, search, onCb, mgr }: {
  onRow: (id: string) => void; /* H4 bấm một lần vào dòng = chọn + mở khung phải */
  sc?: Sc; al: boolean; gdOn: boolean; mode: '' | 'tem' | 'tam'; onSkip: (id: string) => void; onPromote: (id: string) => void; /* HH-6 */
  onCb: (id: string, mode?: 'd' | 'r') => void; mgr: boolean;
  szs: 0 | 1 | -1; onSzs: () => void; list: Product[]; cols: Record<string, number>; dens: string; cur: string; ch: Record<string, Ch>; setCh: (key: string, c: Ch | null) => void;
  exp: Record<string, boolean>; setExp: (x: Record<string, boolean>) => void; pick: Record<string, boolean>; setPick: (x: Record<string, boolean>) => void;
  qv: string | null; setQv: (x: string | null) => void; onOpen: (id: string | null, from?: string, sec?: string) => void; onApprove: (p: Product) => void; onBq: (p: Product) => void; search: () => void; q: string;
}) {
  const sx = usePos().can('sx'); /* SX-1 Q5: nhân viên được tick Trộn / chia gói */
  const on = (k: string) => !!cols[k];
  const tg = mgr && cols.tg !== 0; /* TGC-1 */
  const lai = on('lai') && list.some((p) => laiTxt(p) !== '—'); /* H3: cột Lãi toàn "—" (chưa hàng nào có vốn / nhân viên) tự ẩn */
  const cs = ['nm', ...(on('cat') ? ['cat'] : []), 'base', ...(gdOn ? ['gd'] : []), ...GR().map((g) => 'g:' + g).filter(on), ...(on('von') ? ['von'] : []), 'stock', ...(lai ? ['lai'] : []), ...(mode === 'tam' ? ['sold'] : []), ...['min', 'ke', 'kt', 'bh', 'brand', 'line', 'no', 'bar', 'unit', 'lnho', 'kg'].filter(on), 'act'];
  const allOn = list.length > 0 && list.every((p) => pick[p.id]), rps = mode === 'tem' ? temSet() : undefined;
  const grow = useGrow(list.length, `${q}|${list.length}|${list[0]?.id}`, list.findIndex((p) => p.id === cur)); /* PERF-1 */
  const esc = () => { if (qv) setQv(null); else search(); };
  const vonCell = (p: Product, k: string | null) => {
    const cd = cmOf(p) === 'cd';
    if (p.variants && !k) return <span className="cw"><span className="text-muted text-[11.5px]">{vonTxt(p)}</span><CTag cd={cd} /></span>;
    if (k && !p.variants!.price[k]) return <span className="text-muted">—</span>;
    if (cd) return <span className="cw"><Cell p={p} k={k} f="cost" t="m" ch={ch} setCh={setCh} onEsc={esc} /><CTag cd /></span>;
    return <span className="cw"><button className="lkv" onClick={() => onBq(p)} title="Vốn bình quân: tự tính. Bấm để chuyển sang cố định">{noCost(p) ? '—' : cf(costOf(p, k))}</button><CTag cd={false} /></span>;
  };
  const td = (p: Product): Record<string, ReactNode> => {
    const V = p.variants, ks = V ? vkeys(p) : [], low = lowOf(p), lk = V ? lowKs(p).length : 0, fl = flagsOf(p), ck = chKey(p.id, null, 'cat');
    const r: Record<string, ReactNode> = {
      nm: <td className="nm" data-l=""><span className="nmr" {...prioAt(p)}>
        <input type="checkbox" aria-label={'Chọn ' + p.name} checked={!!pick[p.id]} onChange={(e) => setPick({ ...pick, [p.id]: e.target.checked })} />
        <Thumb p={p} c="size-7" />
        {V && <button className="btn sm ghost !h-6 !px-1" id={'xp_' + p.id} aria-expanded={!!exp[p.id]} aria-label={`${exp[p.id] ? 'Thu' : 'Mở'} ${ks.length} loại của ${p.name}`} onClick={() => setExp({ ...exp, [p.id]: !exp[p.id] })}>{exp[p.id] ? '▾' : '▸'}{ks.length}</button>}
        <Cell p={p} k={null} f="name" t="t" ch={ch} setCh={setCh} onEsc={esc} />
        {cols.sp && p.spec ? <span className="text-[12px] text-muted [overflow-wrap:anywhere]" data-testid="sp-in">· {p.spec}</span> : null}
        <span className="sub">{p.code}{!on('cat') && catOf(p.cat) && <> · {catOf(p.cat)!.c.name}</>}</span><CodeShow p={p} q={q} text={pText(p)} /* HH-3 */ />
        {fl.length > 0 && <span className="flg" data-testid="flags" tabIndex={0} aria-label={`${fl.length} việc cần làm: ${fl.join(' · ')}`} title={fl.join(' · ')}>{fl.length === 1 ? fl[0].replace("chưa có ", "chưa ") : `${fl.length} việc`}</span>}{/* HH-10 A4: nhãn chữ thay "!1" */}
        {p.nopos && <span className="flex flex-wrap gap-1 mt-0.5"><span className="tag" data-testid="nopos-tag">không bán POS</span></span>}
        {p.svc && <span className="flex flex-wrap gap-1 mt-0.5" data-testid="sv-tag"><span className="tag">Dịch vụ{!p.base && ' · gõ giá'}</span></span>}
        {(() => { const n = rlOf(p), h = n.filter((x) => stockOf(x, null) <= 0).length, k = 'rl:' + p.id; return n.length > 0 && <span className="flex flex-wrap gap-1 mt-0.5">
          <button className="tag cursor-pointer !h-auto" data-testid="rl-x" aria-expanded={!!exp[k]} title="Mở / thu các cỡ ra lẻ (→ / ←)" onClick={() => setExp({ ...exp, [k]: !exp[k] })}
            onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); setExp({ ...exp, [k]: e.key === 'ArrowRight' }); } }}>{exp[k] ? '▾' : '▸'} {n.length} cỡ ra lẻ{h ? ` · ${h} hết` : ''}</button></span>; })()}
        {p.cb?.rls ? <span className="flex flex-wrap gap-1 mt-0.5" data-testid="rl-tag"><span className="tag">Ra lẻ · {p.cb.rln || 'cỡ'} · từ {P(p.cb.rls)?.name ?? p.cb.rls}</span></span>
        : p.cb && <span className="flex flex-wrap gap-1 mt-0.5" data-testid="cb-tag"><span className="tag">Công thức · {p.cb.pack ? 'làm sẵn' : 'làm khi bán'}{p.cb.show === 'an' ? ' · bí mật' : ''}</span>
          {p.cb.items.some((k) => P(k.pid)?.st === 'ngung') && <span className="tag warn" data-testid="cb-off">⚠ thành phần ngừng bán</span>}</span>}</span>
        {al && <span className="block pl-11 max-sm:pl-0" data-testid="al-row">{/* HH-6: tên phụ dưới tên, sửa tại ô như các ô khác (lưu ở thanh dưới) */}<Cell p={p} k={null} f="alias" t="t" ch={ch} setCh={setCh} onEsc={esc} w="ali" /></span>}</td>,
      cat: <td data-l="Nhóm" className="cc"><Combo id={'cat_' + p.id} label={'Nhóm của ' + p.name} type="cat" lazy ph="chọn nhóm" className={`ci ${ch[ck] ? 'chg' : ''}`} items={leafItems} text={(v) => catOf(v)?.c.name} value={String(ch[ck]?.v ?? p.cat)}
        inputProps={{ 'data-f': 'cat' }} onNav={cellNav} onPick={(v) => setCh(ck, { pid: p.id, k: null, f: 'cat', o: p.cat, v })} onRevert={() => (ch[ck] ? setCh(ck, null) : esc())} /></td>,
      base: <td data-l="Giá lẻ" className="nr">{V ? <span className="text-muted text-[11.5px]">{priceTxt(p)}</span> : <Cell p={p} k={null} f="base" t="m" ch={ch} setCh={setCh} onEsc={esc} />}{tg && !V && <Dt iso={priceAt(p, null)} w="Giá lẻ" />}</td>,
      von: <td data-l="Vốn" className="nr">{vonCell(p, null)}{tg && !V && <Dt iso={costAt(p, null)?.[0]} src={costAt(p, null)?.[1]} w="Vốn" />}</td>,
      lai: <td data-l="Lãi %" className="nr text-[11.5px] text-muted">{laiTxt(p)}</td>,
      /* U2 (bước 5): hàng nhiều loại không cộng tồn Ø21 với Ø90 → "n loại · m sắp hết", bấm xổ từng loại (tồn + tối thiểu) */
      stock: <td data-l={`Tồn (${p.units[0].n})`} className="nr">{p.svc ? <span className="text-muted" title="Dịch vụ: không tồn">—{mgr && !['dv-khac', 'dv-phikt', 'dv-phibh'].includes(p.id) && (!p.base || p.costFix == null) && <span className="tag warn ml-1 whitespace-nowrap" data-testid="svc-norule" title="LT-1C3: dịch vụ cần Tiền công khách trả + Vốn công">Chưa có quy định</span>}</span> : p.cb ? (() => { const m = canMake(p); /* HH-5a: bán kèm = số bộ ghép được; đóng sẵn = tồn riêng + ghép thêm */
        return p.cb.pack ? <span className="cw flex-col !items-end"><Cell p={p} k={null} f="stock" t="n" ch={ch} setCh={setCh} onEsc={esc} /><span className="text-[11px] text-muted whitespace-nowrap">ghép thêm được {m.n}</span></span>
          : <span className="inline-flex flex-col items-end" data-testid="cb-st"><b className="num whitespace-nowrap">{m.n} bộ</b><span className="text-[11px] text-muted max-w-[110px] truncate" title={'ít nhất: ' + m.lim}>ít nhất: {m.lim}</span></span>; })() : V ? <button className="vsum" data-testid="vsum" aria-expanded={!!exp[p.id]} title="Xem tồn, tối thiểu từng loại" onClick={() => setExp({ ...exp, [p.id]: !exp[p.id] })}>
        {ks.length} loại{lk > 0 && <span className="block"> · <b className="text-danger">{lk} sắp hết</b></span>}</button> : <span className="cw !gap-1">{p.stock <= 0 ? <span className="tag bad" data-testid="tn-het">Hết</span> : low && <span className="tag warn" data-testid="tn-low">Sắp hết</span>}{/* HH-10 A5 */}<Cell p={p} k={null} f="stock" t="n" ch={ch} setCh={setCh} onEsc={esc} /></span>}</td>,
      min: <td data-l="Tối thiểu" className={`nr ${low && !V ? 'lowc' : ''}`} title={V ? 'Mức chung: loại để trống dùng mức này; mức riêng từng loại ở dòng loại (▸)' : low ? 'Dưới tồn tối thiểu' : undefined}><span className="cw"><Cell p={p} k={null} f="min" t="n" ch={ch} setCh={setCh} onEsc={esc} />{low && !V && <b data-testid="low" aria-label="dưới tồn tối thiểu">↓</b>}</span></td>,
      ke: <td data-l="Kệ" className="kc"><Cell p={p} k={null} f="shelf" t="t" ch={ch} setCh={setCh} onEsc={esc} list="ke-list" /></td>,
      gd: <td data-l="Giá đổi" className="text-[11.5px] whitespace-nowrap" data-gd>{gdTxt(p)}</td>,
      sold: <td data-l="Đã bán" className="text-[11.5px] whitespace-nowrap" data-testid="sold">{p.sold ?? 0} lần{p.lastSold ? ' · gần nhất ' + dmyOf(p.lastSold) : ''}</td>,
      kt: <td data-l="Kích thước" className="kc"><span className="cw"><Cell p={p} k={null} f="sz" t="t" ch={ch} setCh={setCh} onEsc={esc} /><SzFlag p={p} k={null} /></span></td>,
      bh: <td data-l="Bảo hành"><Cell p={p} k={null} f="war" t="w" ch={ch} setCh={setCh} onEsc={esc} /></td>,
      brand: <td data-l="Thương hiệu">{p.brand || '—'}</td>,
      line: <td data-l="Dòng hàng" className="text-[11.5px]">{p.line || '—'}</td>,
      no: <td data-l="Mã số" className="text-[11.5px] num">{p.no || '—'}</td>,
      bar: <td data-l="Mã vạch" className="text-[11.5px] num">{V ? `${(p.bars ?? []).length} mã (theo loại)` : barsOf(p, '').map((b) => <span key={b.c} className="block">{b.c}{b.src !== 'hang' && <span className="tag !h-4 !px-1 ml-1">{SRCN[b.src]}</span>}</span>)}{!V && !barsOf(p, '').length && '—'}</td>,
      unit: <td data-l="Đơn vị" className="text-[11.5px]">{p.units.map((u, i) => u.n + (i ? ' ' + u.f : '')).join(' · ')}</td>,
      lnho: <td data-l="Lượng nhỏ" className="text-[11.5px]">{smTxt(p)}</td>,
      kg: kgTd(p, null),
      act: <td className="act">
        {mode === 'tem' && rpWhy[p.id + '|'] && <span className="tag !h-auto whitespace-normal mr-1" data-testid="rp-why">{rpWhy[p.id + '|']}</span>}
        {mode === 'tem' && temOf(p, rps) && <button className="btn sm !h-6" data-testid="tem-skip" title="Không in lại tem kệ này (đổi giá / kệ lần sau sẽ lại vào danh sách)" onClick={() => onSkip(p.id)}>Bỏ qua</button>}
        {mode === 'tam' && p.st === 'tam' && <button className="btn sm !h-6" data-testid="tmp-pro" onClick={() => onPromote(p.id)}>Thành hàng bán…</button>}
        {p.cb && mgr && <button className="btn sm !h-6" data-testid="cb-ed-btn" title="Sửa thành phần, giá, đóng sẵn" onClick={() => onCb(p.id)}>Thành phần</button>}
        {p.cb?.pack && (mgr || sx) && <button className="btn sm !h-6" data-testid="cb-db" onClick={() => onCb(p.id, 'd')}>{jobOf(p)[0]}</button>}
        {p.cb?.pack && mgr && p.cb.back !== false && <button className="btn sm !h-6" data-testid="cb-rb" onClick={() => onCb(p.id, 'r')}>{jobOf(p)[2]}</button>}
        {p.st === 'cho' && <button className="btn sm !h-6" title="Duyệt hàng (cần giá vốn)" aria-label={'Duyệt ' + p.name} onClick={() => onApprove(p)}><Check /></button>}
        <span className="inline-flex items-center gap-1 whitespace-nowrap align-middle">{/* HHO-1 B3: ⓘ + Sửa không tách hàng */}<button className="btn sm ghost !h-6 !px-1.5 ic" id={'qv_' + p.id} title="Xem nhanh (Alt+I)" aria-label={'Xem nhanh ' + p.name} aria-expanded={qv === p.id} onClick={() => setQv(qv === p.id ? null : p.id)}><Info /></button>
        <button className="btn sm !h-6 !px-1.5" data-testid="r-ed" title="Hồ sơ đầy đủ (Alt+E · nhấp đúp)" aria-label={'Mở hồ sơ ' + p.name} onClick={() => onOpen(p.id)}><Pencil size={13} aria-hidden />Sửa</button></span></td>,
    };
    for (const g of GR()) r['g:' + g] = <td data-l={'Giá ' + g} className="nr">{V ? <span className="text-muted text-[11.5px]">{gpTxt(p, g)}</span> : <Cell p={p} k={null} f={`g:${g}`} t="m" ch={ch} setCh={setCh} onEsc={esc} />}{tg && !V && <Dt iso={groupAt(p, null)} w={'Giá ' + g} />}</td>;
    return r;
  };
  const vtd = (p: Product, k: string): Record<string, ReactNode> => ({
    nm: <td className="nm" data-l=""><span className="nmr pl-7 max-sm:pl-0" {...prioAt(p, k)}>↳ <b>{vnQ(p, k, q)}{vnQ(p, k, q) === vnE(p, k) && alTxt(p, k) && <span className="font-normal text-muted" data-testid="al"> ({alTxt(p, k)})</span>}</b>{cols.sp && specV(p, k) && <span className="text-[12px] text-muted font-normal [overflow-wrap:anywhere]" data-testid="sp-in"> · {specV(p, k)}</span>}<span className="sub">{skuE(p, k)}{!p.variants!.stock[k] && !p.variants!.price[k] ? ' · rỗng' : ''}</span></span></td>,
    base: <td data-l="Giá lẻ" className="nr"><Cell p={p} k={k} f="base" t="m" ch={ch} setCh={setCh} onEsc={esc} />{tg && <Dt iso={priceAt(p, k)} w="Giá lẻ" />}</td>,
    von: <td data-l="Vốn" className="nr">{vonCell(p, k)}{tg && p.variants!.price[k] > 0 && <Dt iso={costAt(p, k)?.[0]} src={costAt(p, k)?.[1]} w="Vốn" />}</td>,
    lai: <td data-l="Lãi %" className="nr text-[11.5px] text-muted">{p.variants!.price[k] ? laiTxt(p, k) : '—'}</td>,
    stock: <td data-l="Tồn" className="nr"><Cell p={p} k={k} f="stock" t="n" ch={ch} setCh={setCh} onEsc={esc} /></td>,
    /* VAR-09: ô trống = mức chung (chữ mờ "chung 10"), 0 = loại này không theo dõi */
    min: <td data-l="Tối thiểu" className={`nr ${lowV(p, k) ? 'lowc' : ''}`}><span className="cw"><Cell p={p} k={k} f="min" t="n" ch={ch} setCh={setCh} onEsc={esc} />{lowV(p, k) && <b data-testid="low" aria-label="dưới tồn tối thiểu">↓</b>}</span></td>,
    kt: <td data-l="Kích thước" className="kc"><span className="cw"><Cell p={p} k={k} f="sz" t="t" ch={ch} setCh={setCh} onEsc={esc} /><SzFlag p={p} k={k} /></span></td>,
    kg: kgTd(p, k),
  });
  /* CN-1 W2: tịnh (sửa tại chỗ khi phải gõ tay) · bì đơn vị phụ; tự tính thì chỉ xem */
  const kgTd = (p: Product, k: string | null) => {
    const fr = kgFrom(p, k), V = !k && !!p.variants && fr === 'tay';
    const bi = p.units.slice(1).map((u) => [u.n, kgBi(kgOf(p, k), u.f, u.kgb)] as const).filter(([, b]) => b != null && b >= 0);
    return <td data-l="Cân nặng" className="text-[11.5px]" data-testid="kg-c">{fr === 'svc' ? '—' : fr !== 'tay' ? <span className="text-muted">{kgOf(p, k) == null ? 'tự cộng · thiếu' : (fr === 'cb' ? 'tự cộng ' : '') + kgTxt(kgOf(p, k)!)}</span>
      : V ? <span className="text-muted">theo loại{(() => { const n = vkeys(p).filter((x) => kgOf(p, x) == null).length; return n ? <b className="text-danger"> · {n} chưa có</b> : null; })()}</span>
      : <span className="cw"><Cell p={p} k={k} f="kg" t="t" ch={ch} setCh={setCh} onEsc={esc} w="!w-16" /><span className="text-muted whitespace-nowrap">kg/{p.units[0].n}</span></span>}
      {!k && bi.length > 0 && <span className="block text-muted whitespace-nowrap">{bi.map(([n, b]) => `bì ${n} ${kgTxt(b!).replace(' kg', '')}`).join(' · ')}</span>}</td>;
  };
  return (
    <div className={`qtw ${dens === 'gon' ? 'dense' : ''}`}>
      <table className="qt" id="sp-t" data-testid="sp-t" onClick={(e) => { const t = e.target as HTMLElement; if (t.closest('input,button,select,textarea,a,label,[role=combobox],[role=listbox]')) return; const tr = t.closest('tr[data-id]') as HTMLElement | null; if (tr) onRow(tr.dataset.id!); }} onDoubleClick={(e) => { if ((e.target as HTMLElement).closest('input,button')) return; const tr = (e.target as HTMLElement).closest('tr[data-id]') as HTMLElement | null; if (tr) onOpen(tr.dataset.id!); }}>
        <thead><tr>{cs.map((c) => c === 'nm'
          ? <th key={c} title="Gõ thẳng vào tên để sửa tại chỗ"><span className="nmr"><input type="checkbox" aria-label="Chọn tất cả trong danh sách" checked={allOn} onChange={(e) => setPick(Object.fromEntries(list.map((p) => [p.id, e.target.checked])))} /> Hàng</span></th>
          : <th key={c} className={NR.has(c) || c.startsWith('g:') ? 'nr' : ''} title={c === 'kt' ? 'Kích thước (không in lên tem)' : c === 'bh' ? 'Bảo hành: gõ 12 (tháng) · 7n (ngày) · 1 năm · k = không · trống = theo nhóm' : c === 'lai' ? '(giá lẻ − vốn) ÷ vốn' : undefined}>{c === 'kt' ? <button className="btn sm ghost !h-6 !px-1" id="sort-sz" aria-label={'Sắp xếp theo kích thước' + (szs ? (szs === 1 ? ', đang tăng dần' : ', đang giảm dần') : '')} title="Sắp xếp theo số thứ nhất rồi thứ hai…; chưa có kích thước luôn cuối" onClick={onSzs}>Kích thước {szs === 1 ? '↑' : szs === -1 ? '↓' : '↕'}</button> : CHD[c] ?? 'Giá ' + c.slice(2)}{c === 'stock' && <Pencil className="inline size-3 ml-0.5" aria-label="sửa được" />}</th>)}</tr></thead>
        <tbody>
          {grow.up > 0 && <tr><td colSpan={cs.length}><button className="btn ghost w-full" data-testid="grow-up" onClick={grow.addUp}>↑ Xem {grow.up} hàng phía trên</button></td></tr>}{/* HHM-1 A1 */}
          {list.slice(grow.s, grow.n).map((p) => { const a = td(p), fl = sc?.fl.id === p.id; return <Fragment key={p.id + (fl ? '#' + sc!.fl.n : '')}>
            <tr data-id={p.id} {...(sc?.s.has(p.id) ? { 'data-scn': '' } : {})} className={`${p.id === cur ? 'on' : ''} ${fl ? 'cl-new' : ''}`}>{cs.map((c) => <Fragment key={c}>{a[c]}</Fragment>)}</tr>
            {p.variants && (exp[p.id] ? vkeys(p) : vHits(q, p) ?? []).map((k) => { const b = vtd(p, k); return <tr key={k} className="vc" data-id={p.id} data-vid={k}>{cs.map((c) => <Fragment key={c}>{b[c] ?? <td />}</Fragment>)}</tr>; })}
            {exp['rl:' + p.id] && !q.trim() && rlOf(p).map((z) => { const b = td(z); return <tr key={'rl' + z.id} className={`vc ${z.id === cur ? 'on' : ''}`} data-id={z.id} data-rl={p.id}>{cs.map((c) => <Fragment key={c}>{b[c]}</Fragment>)}</tr>; })}
            {qv === p.id && <tr className="qv" data-testid="qv"><td colSpan={cs.length}><QuickView p={p} onOpen={onOpen} onClose={() => setQv(null)} /></td></tr>}
          </Fragment>; })}
          {grow.more && <tr><td colSpan={cs.length}><button ref={grow.ref} className="btn ghost w-full" data-testid="grow-more" onClick={grow.add}>Xem thêm · còn {grow.left} hàng</button></td></tr>}
          {!list.length && <tr><td colSpan={cs.length}><div className="py-8 text-center text-muted">Không có hàng nào</div></td></tr>}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- ITM-15 xem nhanh: khung ngay dưới dòng ---------- */
function QuickView({ p, onOpen, onClose }: { p: Product; onOpen: (id: string | null, from?: string, sec?: string) => void; onClose: () => void }) {
  const [tb, setTb] = useState(0), [mode, setMode] = useState<'gia' | 'von'>('gia'), [ng, setNg] = useState(false); /* NG-1 tra nguồn */
  const V = p.variants, mu = p.units[0].n, fl = flagsOf(p), gs = pGroups(p), cd = cmOf(p) === 'cd';
  const kv = (k: string, v: ReactNode) => <div><span className="block text-[11px] font-bold text-muted">{k}</span>{v}</div>;
  const war = effWar(p), wr = warParse(war);
  return <div className="whitespace-normal">
    <div className="flex flex-wrap items-center gap-2 mb-1.5"><b>{p.name}</b><span className="text-muted text-[11.5px]">{p.code} · {pathOf(p.cat)}</span>
      {fl.length > 0 && <span className="tag warn" data-testid="qv-flags">Cần làm: {fl.join(' · ')}</span>}<span className="flex-1" />
      <button className="btn sm" onClick={() => onOpen(p.id)}><Pencil />Hồ sơ<K>Alt+E</K></button>{!V && !p.svc && !p.cb && <button className="btn sm" id="qv-ng" onClick={() => setNg(true)} title="NG-1: món này mua của ai (mã lô trên tem / HĐ bán)">Nguồn hàng</button>}<button className="btn sm ghost" onClick={onClose}>✕ Đóng<K>Esc</K></button></div>
    {ng && <SrcBox pid={p.id} vid={null} onClose={() => setNg(false)} />}
    <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-x-4 gap-y-1.5 text-[12.5px]" data-testid="qv-body">
      {kv('Thông tin', <>Mã số: <span className="num" data-testid="qv-no">{p.no || '—'}</span><br />Mã vạch: <span className="num">{V ? `${(p.bars ?? []).length} mã (theo loại)` : barsOf(p, '').map((b) => b.c).join(' · ') || '—'}</span><br />Quy cách (chữ): {p.spec || '—'}<br />Hãng: {p.brand || '—'}{p.line ? ' · dòng ' + p.line : ''}<br />Kệ: {p.shelf || '—'}</>)}
      {kv('Đơn vị quy đổi', <>{p.units.map((u, i) => <div key={i}>{i ? `${u.n} = ${u.f} ${mu}` + (V ? (u.disc ? ` · giảm ${u.disc}%` : '') : `: ${fmt(u.fixed || r100(p.base * u.f))}đ${u.fixed ? '' : ' (tự tính)'}`) : `${mu} (chính)`}</div>)}<span className="text-muted text-[11.5px]">Bán mặc định: {p.saleUnit} · mua: {p.buyUnit}</span></>)}
      {kv('Giá theo nhóm (ITM-17)', <>{gs.length ? gs.map((g) => <div key={g}>{g}: {gpTxt(p, g)}</div>) : <>Chỉ giá lẻ <span className="text-muted">(nhóm khác mua giá lẻ)</span></>}{!V && <div>Giá sàn: {p.floor ? fmt(p.floor) : '—'}</div>}<div>Bậc thang: {tierN(p.tiers) ? tierN(p.tiers) + ' bậc' : 'không'}</div></>)}
      {kv('Bảo hành · serial', <>{wr.k === 'val' ? wr.text : wr.k === 'none' ? 'Không bảo hành' : war}{p.warrantyOwn ? '' : <span className="text-muted"> (theo nhóm)</span>}<br />Serial: {p.ser ? 'có' : 'không'}<br />Cắt lẻ: {p.cut ? `cuộn ${p.cut.roll} m` : 'không'}</>)}
      {(() => { const ks = tsKeys(p).filter((x) => tsTxt(x, p.ts?.[x])); return kv('Thông số', <div data-testid="qv-ts">{ks.length ? <>{ks.slice(0, 8).map((x) => <div key={x}>{fLabel(x)}: <span className="num">{tsTxt(x, p.ts![x])}</span></div>)}{ks.length > 8 && <span className="text-muted">+{ks.length - 8} dòng (mở hồ sơ)</span>}</> : <span className="text-muted">chưa có</span>}</div>); })()}
      {kv('Tồn · vốn', <>Tồn {qf(stockSum(p))} {mu}{p.min ? ' · tối thiểu ' + p.min : ''}<br />Vốn: {vonTxt(p)} <CTag cd={cd} /><br />Lãi: {laiTxt(p)}</>)}
      {p.cb && kv('Thành phần combo', <div data-testid="qv-kids">{p.cb.items.map((k, i) => <div key={i}>{kidTxt(k)}</div>)}</div>)}
      {!p.cb && inCombos(p.id).length > 0 && kv('Có trong công thức', <CbIn pid={p.id} />)}
    </div>
    {V && (() => {
      const A = V.attrs, tabs = A[2] ? nat(A[2].values) : [null], t = tabs[Math.min(tb, tabs.length - 1)], rows = nat(A[0].values), cols = A[1] ? nat(A[1].values) : [null] /* người dùng 2026-11-28: theo thứ tự tự nhiên */, ks = vkeys(p);
      const key = (r: string, c: string | null) => [r, ...(c == null ? [] : [c]), ...(t == null ? [] : [t])].join('-');
      const cell = (k: string) => {
        if (V.stock[k] === undefined) return <td key={k} className="text-center text-muted" title="không có loại này">—</td>;
        const pr = V.price[k], st = V.stock[k];
        const top = mode === 'von' ? (pr && !noCost(p) ? cf(costOf(p, k)) + ' ' + (cd ? 'CĐ' : 'BQ') : '—') : pr ? fmt(pr) : !st ? 'rỗng' : 'chưa giá';
        const bot = mode === 'von' ? (pr && !noCost(p) ? 'lãi ' + laiTxt(p, k) : '') : `tồn ${st}${st <= 0 ? ' · hết' : lowV(p, k) ? ' · sắp hết' : ''}`;
        return <td key={k} className="p-0"><button className="w-full min-h-9 px-2 py-1 text-right hover:bg-surface-2 cursor-pointer" aria-label={vnE(p, k)} onClick={() => onOpen(p.id, undefined, 'loai:' + k)}>{top}<small className="block !static whitespace-nowrap text-[10.5px] text-muted">{bot}</small></button></td>;
      };
      return <div className="mt-2 pt-1.5 border-t border-dashed border-line" data-testid="qv-var">
        <div className="flex flex-wrap items-center gap-1"><b>Loại ({ks.length})</b>{A[2] && <><span className="text-muted text-[11.5px]">{A[2].label}:</span>{tabs.map((x, i) => <button key={x} id={'qvt-' + i} aria-pressed={i === tb} className={`btn sm ${i === tb ? 'pri' : ''}`} onClick={() => setTb(i)}>{lab(A[2], x)} <span className="opacity-75">{ks.filter((k) => k.split('-')[2] === x).length}</span></button>)}</>}
          <span className="flex-1" /><Seg id="qvm" opts={[['gia', 'Giá · tồn'], ['von', 'Vốn · lãi']]} value={mode} onPick={setMode} /></div>
        <div className="max-h-64 overflow-auto border border-line rounded mt-1"><table className="vg text-[12.5px]">
          <thead><tr><th>{A[0].label}{A[1] ? ' ╲ ' + A[1].label : ''}</th>{cols.map((c) => <th key={String(c)}>{c == null ? (mode === 'von' ? 'Vốn' : 'Giá') : lab(A[1], c)}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r}><th>{lab(A[0], r)}</th>{cols.map((c) => cell(key(r, c)))}</tr>)}</tbody></table></div>
      </div>;
    })()}
  </div>;
}

/* ---------- thanh thay đổi chưa lưu (dùng chung tab Sản phẩm + Dòng hàng) ---------- */
function ChBar({ chs, chv, setChv, why, setWhy, onDrop, onSave }: { chs: Ch[]; chv: boolean; setChv: (v: boolean) => void; why: string; setWhy: (v: string) => void; onDrop: () => void; onSave: () => void }) {
  if (!chs.length) return null;
  const st = chs.filter((c) => c.f === 'stock').length;
  const sh = (c: Ch, v: string | number) => c.f === 'war' ? (v === '' ? 'theo nhóm' : c.bad && v === c.v ? `"${v}" ⚠ gõ sai` : String(v)) : c.f === 'cat' ? lastOf(String(v)) : c.f === 'cost' ? (+v ? cf(+v) : '—') : c.f === 'base' || c.f.startsWith('g:') ? (+v ? fmt(+v) + 'đ' : '—') : c.f === 'min' && c.k && v === '' ? 'theo mức chung' : c.f === 'name' || c.f === 'alias' || c.f === 'shelf' ? `"${v}"` : String(v).replace('.', ',');
  return (
    <div role="region" aria-label="Thay đổi chưa lưu" className="fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center gap-2 border-t-2 border-fg bg-surface px-3 py-2 max-h-[60dvh] overflow-auto shadow-[var(--sh-lg)]">
      <b data-testid="ch-n">{chs.length} thay đổi chưa lưu</b>
      <button className="btn sm" id="ch-view" aria-expanded={chv} onClick={() => setChv(!chv)}>{chv ? 'Ẩn' : 'Xem'} cũ → mới</button>
      {st > 0 && <><span className="text-[11.5px] text-muted">Lý do chỉnh tồn ({st} dòng, vào phiếu điều chỉnh):</span>
        <Combo id="ch-why" label="Lý do chỉnh tồn" type="why" create free wrap="w-56 max-sm:w-full" items={() => REASONS.map((x) => ({ v: x, t: x }))} value={why} onPick={setWhy} /></>}
      <span className="flex-1" />
      <button className="btn" onClick={onDrop}>Bỏ tất cả</button>
      <button className="btn pri min-w-[200px]" id="ch-save" onClick={onSave}>LƯU<K>Ctrl+Enter</K></button>
      {chv && <div className="basis-full max-h-[30dvh] overflow-auto border-t border-dashed border-line pt-1 text-[12.5px]" data-testid="ch-list">
        {chs.map((c) => { const p = P(c.pid)!; const x = c.f === 'stock' ? ` (${+c.v - +c.o > 0 ? '+' : ''}${String(Math.round((+c.v - +c.o) * 1000) / 1000).replace('.', ',')})` : c.f === 'base' && +c.v && +c.v < costOf(p, c.k) ? ` ⚠ dưới vốn ${cf(costOf(p, c.k))}` : '';
          return <div key={chKey(c.pid, c.k, c.f)} className="py-0.5 border-b border-line"><b>{p.name}{c.k ? ' ' + vnE(p, c.k) : ''}</b> · {flab(c.f)}: {sh(c, c.o)} → <b>{sh(c, c.v)}</b>{x}</div>; })}
      </div>}
    </div>
  );
}

/* ---------- hộp thao tác hàng loạt (ITM-11, ITM-17, ITM-19, ITM-14) ---------- */
const Th = ({ children, r }: { children?: ReactNode; r?: boolean }) => <th className={`py-1 px-1.5 text-[11.5px] font-medium text-muted ${r ? 'text-right' : 'text-left'}`}>{children}</th>;
type Undo = (t: string, fn: () => void) => void;
function BkModal({ ids, onClose, undo }: { ids: string[]; onClose: () => void; undo: Undo }) {
  const [bk, setBk] = useState<Bk>({ how: 'pct', val: '', rnd: 500 }), [off, setOff] = useState<Record<number, boolean>>({});
  const rows = bkRows(ids), on = rows.filter((r, i) => !off[i] && bkNew(r, bk) !== (r.k ? r.p.variants!.price[r.k] : r.p.base));
  const rd = (v: number) => Math.max(0, Math.round(v / bk.rnd) * bk.rnd || Math.round(v / 100) * 100);
  const apply = () => {
    /* lỗi 2026-12-05: trước chỉ đổi giá đơn vị chính → hộp / thùng có giá riêng giữ giá cũ (giống lỗi Áp giá sau nhập hàng). Nay đổi cùng tỷ lệ + giá sàn; Hoàn tác trả cả */
    const snap = new Map<Product, string>(), sv = (p: Product) => { if (!snap.has(p)) snap.set(p, JSON.stringify({ base: p.base, floor: p.floor, units: p.units, variants: p.variants && { price: p.variants.price, ov: p.variants.ov } })); };
    let n = 0;
    rows.forEach((r, i) => { if (off[i]) return; const o = r.k ? r.p.variants!.price[r.k] : r.p.base, v = bkNew(r, bk); if (v === o) return; sv(r.p); n++;
      scaleUnits(r.p, r.k, o, v, rd);
      if (r.k) r.p.variants!.price[r.k] = v; else { if (o && r.p.floor) r.p.floor = r100((r.p.floor * v) / o); r.p.base = v; } });
    onClose(); undo(`Đã áp giá mới cho ${n} dòng`, () => snap.forEach((j, p) => { const x = JSON.parse(j); Object.assign(p, { base: x.base, floor: x.floor, units: x.units }); if (p.variants && x.variants) Object.assign(p.variants, x.variants); }));
  };
  return <Modal ce fit size="lg" title={`Đổi giá lẻ · ${ids.length} hàng đã chọn (${rows.length} dòng kể cả loại)`} onClose={onClose}
    footer={<><Need t={!on.length && (bk.val.trim() ? 'Giá mới bằng giá cũ ở mọi dòng' : 'Gõ mức đổi trước')} /><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="bk-go" disabled={!on.length} onClick={apply}>ÁP GIÁ MỚI{on.length > 0 && ` ${on.length} DÒNG`}<K>Ctrl+Enter</K></button></>}>
    <div className="flex flex-wrap items-center gap-1.5">
      <Seg id="bk-how" opts={[['pct', 'Tăng/giảm %'], ['vnd', 'Tăng/giảm đ'], ['mg', 'Theo vốn: lãi %']]} value={bk.how} onPick={(how) => setBk({ ...bk, how })} />
      <input className="fld !w-24 text-right" id="bk-val" autoFocus inputMode="decimal" aria-label="Mức đổi" placeholder={bk.how === 'vnd' ? '+2000' : bk.how === 'pct' ? '+5' : '30'} value={bk.val} onChange={(e) => setBk({ ...bk, val: e.target.value })} />
      <span className="text-[11.5px] text-muted">Làm tròn</span>
      <Seg id="bk-rnd" opts={[['100', '100'], ['500', '500'], ['1000', '1.000']]} value={String(bk.rnd) as '100'} onPick={(v) => setBk({ ...bk, rnd: +v })} />
    </div>
    <table className="w-full text-[12.5px] border-collapse mt-2" data-testid="bk-rows"><thead><tr className="border-b border-line"><Th /><Th>Hàng / loại</Th><Th r>Vốn</Th><Th r>Giá lẻ cũ → mới</Th><Th r>Lãi cũ → mới</Th></tr></thead>
      <tbody>{rows.map((r, i) => { const o = r.k ? r.p.variants!.price[r.k] : r.p.base, n = bkNew(r, bk), c = costOf(r.p, r.k), m = (x: number) => (x ? Math.round(((x - c) * 100) / x) : 0), chg = n !== o;
        return <tr key={i} className={`border-b border-line ${chg ? '' : 'text-muted'}`}><td><input type="checkbox" aria-label={'Áp cho ' + r.n} checked={!off[i]} onChange={(e) => setOff({ ...off, [i]: !e.target.checked })} /></td><td>{r.n}{chg && (() => { const us = scaleUnits(r.p, r.k, o, n, rd, false); return us.length ? <small className="block text-muted" data-testid="bk-u">kèm giá riêng {us.join(', ')}</small> : null; })()}</td><td className="text-right num">{c ? cf(c) : '—'}</td>
          <td className="text-right num">{fmt(o)}{chg && <> → <b>{fmt(n)}</b></>}</td><td className="text-right num">{ccPct(m(o))}{chg && <> → <b>{ccPct(m(n))}</b>{n < c && <span className="tag bad ml-1">dưới vốn</span>}</>}</td></tr>; })}</tbody></table>
    <p className="text-[11.5px] text-muted mt-1">Báo giá / đơn đặt đã gửi giữ giá cũ. Luật 3 (đồng giá dải thông số) và 4 (công thức): vòng sau.</p>
  </Modal>;
}
function BgModal({ ids, onClose, undo }: { ids: string[]; onClose: () => void; undo: Undo }) {
  const [bg, setBg] = useState<Bg>({ g: GR()[0], how: 'le', val: '', rnd: 100 });
  const rows = ids.map(P).filter((p): p is Product => !!p && p.st !== 'luu');
  const n = rows.filter((p) => { const r = bgNew(p, bg); return !r.same && !r.skip && JSON.stringify(r.x) !== JSON.stringify(p.gp?.[bg.g] ?? null); }).length;
  const apply = () => {
    const snap: [Product, string][] = [];
    for (const p of rows) { const r = bgNew(p, bg); if (r.same || r.skip) continue; snap.push([p, JSON.stringify({ gp: p.gp ?? {}, units: p.units })]); p.gp ??= {}; if (r.x) p.gp[bg.g] = r.x; else { delete p.gp[bg.g]; p.units.forEach((u) => { if (u.gp) delete u.gp[bg.g]; if (u.gd) delete u.gd[bg.g]; }); } }
    onClose(); undo(`${bg.how === 'rm' ? 'Đã bỏ giá ' : 'Đã đặt giá '}${bg.g} cho ${snap.length} hàng`, () => snap.forEach(([p, s]) => { const o = JSON.parse(s); p.gp = o.gp; p.units = o.units; }));
  };
  return <Modal ce fit size="lg" title={`Giá nhóm · ${rows.length} hàng đã chọn`} onClose={onClose}
    footer={<><Need t={!n && (bg.how === 'rm' ? `Không hàng nào có giá ${bg.g}` : bg.val.trim() ? 'Không hàng nào đổi giá' : 'Gõ mức % trước')} /><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="bg-go" disabled={!n} onClick={apply}>ÁP{n > 0 && ` CHO ${n} HÀNG`}<K>Ctrl+Enter</K></button></>}>
    <div className="flex flex-wrap items-center gap-1.5"><span className="text-[11.5px] text-muted">Nhóm</span>
      <Combo id="bg-g" label="Nhóm giá" type="grp" wrap="w-40" items={() => GR().map((g) => ({ v: g, t: g }))} value={bg.g} onPick={(g) => setBg({ ...bg, g })} />
      <Seg id="bg-how" opts={[['le', 'Giá lẻ −%'], ['von', 'Vốn +%'], ['rm', 'Bỏ nhóm']]} value={bg.how} onPick={(how) => setBg({ ...bg, how })} />
      {bg.how !== 'rm' && <><input className="fld !w-20 text-right" id="bg-val" inputMode="decimal" aria-label="Mức %" placeholder={bg.how === 'le' ? String(Math.round((1 - grK(bg.g)) * 100)) : '30'} value={bg.val} onChange={(e) => setBg({ ...bg, val: e.target.value })} /> %
        <span className="text-[11.5px] text-muted">Làm tròn</span><Seg id="bg-rnd" opts={[['100', '100'], ['500', '500'], ['1000', '1.000']]} value={String(bg.rnd) as '100'} onPick={(v) => setBg({ ...bg, rnd: +v })} /></>}
    </div>
    <table className="w-full text-[12.5px] border-collapse mt-2" data-testid="bg-rows"><thead><tr className="border-b border-line"><Th>Hàng</Th><Th r>Giá lẻ</Th><Th r>Vốn</Th><Th r>{bg.g} cũ → mới</Th></tr></thead>
      <tbody>{rows.map((p) => { const r = bgNew(p, bg); return <tr key={p.id} className="border-b border-line"><td>{p.name}</td><td className="text-right num">{p.variants ? priceTxt(p) : p.base ? fmt(p.base) : '—'}</td><td className="text-right num">{vonTxt(p)}</td>
        <td className="text-right num">{gpTxt(p, bg.g)}{r.skip ? <span className="text-muted"> · {r.skip}</span> : r.same ? null : <> → <b>{r.t}</b>{r.x?.p && !noCost(p) && r.x.p < costOf(p, null) && <span className="tag bad ml-1">dưới vốn</span>}</>}</td></tr>; })}</tbody></table>
    <p className="text-[11.5px] text-muted mt-1">Hàng không có giá {bg.g} thì khách nhóm này mua giá lẻ (ITM-17). Báo giá / đơn đặt đã gửi giữ giá cũ.</p>
  </Modal>;
}
function MvModal({ ids, onClose, undo }: { ids: string[]; onClose: () => void; undo: Undo }) {
  const [to, setTo] = useState('');
  const go = () => {
    if (!to) return;
    const ps = ids.map(P) as Product[], old = ps.map((p) => p.cat);
    ps.forEach((p) => { p.cat = to; }); onClose(); undo(`Đã chuyển ${ps.length} hàng → ${pathOf(to)}`, () => ps.forEach((p, i) => { p.cat = old[i]; }));
  };
  return <Modal ce fit sheet size="sm" title={`Chuyển ${ids.length} hàng sang nhóm`} onClose={onClose} footer={<><Need t={!to && 'Chọn nhóm đích trước'} /><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" disabled={!to} onClick={go}>CHUYỂN {ids.length} HÀNG<K>Ctrl+Enter</K></button></>}>
    <label className="lbl" htmlFor="mv-cat">Nhóm lá (gõ tìm)</label>
    <Combo id="mv-cat" label="Nhóm đích" type="cat" items={leafItems} text={(v) => catOf(v)?.c.name} value={to} onPick={setTo} />
    <p className="text-[11.5px] text-muted mt-1.5">Hàng đổi nhóm thì cách tính vốn / bảo hành kế thừa theo nhóm mới (trừ hàng đặt riêng).</p>
  </Modal>;
}
function WbModal({ ids, onClose, undo }: { ids: string[]; onClose: () => void; undo: Undo }) {
  const [wb, setWb] = useState(''), [bad, setBad] = useState(false);
  const rows = ids.map(P).filter((p): p is Product => !!p && p.st !== 'luu'), wTxt = (v: string, p: Product) => (v === '' ? `theo nhóm (${warShort(inherit(p.cat || 'khac', 'war').v)})` : v === 'Không' ? 'không' : v);
  const n = rows.filter((p) => (p.warrantyOwn ? p.warranty : '') !== wb).length;
  const apply = () => {
    const snap: [Product, boolean | undefined, string][] = [];
    for (const p of rows) { if ((p.warrantyOwn ? p.warranty : '') === wb) continue; snap.push([p, p.warrantyOwn, p.warranty]); p.warrantyOwn = wb !== ''; if (wb) p.warranty = wb; }
    onClose(); undo(`Đã đặt bảo hành ${wb === '' ? 'theo nhóm' : wb === 'Không' ? 'không' : wb} cho ${snap.length} hàng`, () => snap.forEach(([p, o, w]) => { p.warrantyOwn = o; p.warranty = w; }));
  };
  return <Modal ce fit size="lg" title={`Đặt bảo hành · ${rows.length} hàng đã chọn`} onClose={onClose}
    footer={<><Need t={bad ? 'Thời hạn gõ chưa đúng' : !n && 'Chọn thời hạn khác hiện tại'} /><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="wb-go" disabled={bad || !n} onClick={apply}>{bad ? 'GÕ LẠI THỜI HẠN' : `ÁP${n ? ` CHO ${n} HÀNG` : ''}`}<K>Ctrl+Enter</K></button></>}>
    <WarBox id="wb" value={wb} inh="Theo nhóm" onChange={(v) => { if (v === null) { setBad(true); return; } setBad(false); setWb(v); }} />
    <table className="w-full text-[12.5px] border-collapse mt-2" data-testid="wb-rows"><thead><tr className="border-b border-line"><Th>Hàng</Th><Th>Nhóm</Th><Th>Hiện tại</Th><Th>Mới</Th></tr></thead>
      <tbody>{rows.map((p) => { const o = p.warrantyOwn ? p.warranty : '', c = o !== wb; return <tr key={p.id} className={`border-b border-line ${c ? '' : 'text-muted'}`}><td>{p.name}</td><td className="text-muted">{lastOf(p.cat)}</td><td>{wTxt(o, p)}</td><td>{c ? <>→ <b>{wTxt(wb, p)}</b></> : 'giữ nguyên'}</td></tr>; })}</tbody></table>
    <p className="text-[11.5px] text-muted mt-1">Chỉ đổi cấu hình hàng; hồ sơ bảo hành của hàng đã bán giữ nguyên (WAR-02). Không cần PIN, có Hoàn tác (UX-04).</p>
  </Modal>;
}
const CMN: Record<string, string> = { bq: 'Bình quân', cd: 'Cố định' };
function CmbModal({ ids, onClose, undo }: { ids: string[]; onClose: () => void; undo: Undo }) {
  const [cm, setCm] = useState<'' | 'bq' | 'cd'>('cd');
  const rows = ids.map(P).filter((p): p is Product => !!p && p.st !== 'luu');
  const apply = () => {
    const snap: [Product, string][] = [];
    for (const p of rows) { snap.push([p, JSON.stringify([p.costMode, p.costFix, p.variants?.cost ?? null])]); const inh = inherit(p.cat || 'khac', 'cost').v, n = cm || inh; if (n === 'cd' && cmOf(p) !== 'cd') toCd(p); p.costMode = cm === inh ? '' : cm; }
    onClose(); undo(`Đã đổi cách tính vốn ${snap.length} hàng → ${cm ? CMN[cm] : 'theo nhóm'}`, () => snap.forEach(([p, s]) => { const o = JSON.parse(s); p.costMode = o[0]; p.costFix = o[1]; if (p.variants) p.variants.cost = o[2] ?? undefined; }));
  };
  return <Modal ce fit size="lg" title={`Đổi cách tính vốn · ${rows.length} hàng`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="cmb-go" onClick={apply}>ĐỔI {rows.length} HÀNG<K>Ctrl+Enter</K></button></>}>
    <Seg id="cmb" opts={[['', 'Theo nhóm'], ['bq', 'Bình quân'], ['cd', 'Cố định']]} value={cm} onPick={setCm} />
    <table className="w-full text-[12.5px] border-collapse mt-2" data-testid="cmb-rows"><thead><tr className="border-b border-line"><Th>Hàng</Th><Th>Hiện tại</Th><Th>Mới</Th><Th r>Vốn</Th></tr></thead>
      <tbody>{rows.map((p) => { const o = cmOf(p), n = cm || inherit(p.cat || 'khac', 'cost').v; return <tr key={p.id} className="border-b border-line"><td>{p.name}</td><td>{CMN[o]}{p.costMode ? '' : ' (nhóm)'}</td>
        <td>{o === n && !!p.costMode === !!cm ? 'giữ nguyên' : <>→ <b>{CMN[n]}</b>{cm ? '' : ' (nhóm)'}</>}</td><td className="text-right num">{vonTxt(p)}{n === 'cd' && o !== 'cd' && <span className="text-muted"> (làm giá cố định khởi đầu)</span>}</td></tr>; })}</tbody></table>
    <p className="text-[11.5px] text-muted mt-1">Đổi cách tính không làm sai lãi các hoá đơn cũ (vốn chốt vào từng dòng lúc bán).</p>
  </Modal>;
}
/* ITM-11 danh sách nhóm giá: thêm / đổi tên / bỏ; hệ số chỉ là gợi ý; chỉ Chủ */
/* tồn tối thiểu hàng loạt (bước 5, Sửa khác ▾): đặt mức chung; loại đã đặt mức riêng giữ nguyên; có Hoàn tác */
function MinModal({ ids, onClose, undo }: { ids: string[]; onClose: () => void; undo: Undo }) {
  const [v, setV] = useState(''), n = parseQty(v) ?? NaN, bad = v.trim() === '' || Number.isNaN(n) || n < 0;
  const apply = () => {
    if (bad) return;
    const ps = ids.map(P).filter((p): p is Product => !!p), old = ps.map((p) => p.min);
    ps.forEach((p) => { p.min = n; });
    onClose(); undo(`Đã đặt tối thiểu ${v} cho ${ps.length} hàng`, () => ps.forEach((p, i) => { p.min = old[i]; }));
  };
  return <Modal ce fit sheet size="sm" title={`Tồn tối thiểu · ${ids.length} hàng`} onClose={onClose}
    footer={<><Need t={bad && 'Gõ mức tối thiểu trước'} /><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="mn-go" disabled={bad} onClick={apply}>ĐẶT CHO {ids.length} HÀNG<K>Ctrl+Enter</K></button></>}>
    <label className="lbl" htmlFor="mn-v">Mức tối thiểu (theo đơn vị chính; 0 = không theo dõi)</label>
    <input className="fld" id="mn-v" autoFocus inputMode="decimal" value={v} onChange={(e) => setV(qtyTxt(e, v))} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) apply(); }} />
    <p className="text-[11.5px] text-muted mt-1.5">Dưới mức → "Sắp hết" và vào Cần mua. Hàng nhiều loại: đặt <b>mức chung</b>; loại đã đặt mức riêng giữ nguyên (sửa ở dòng loại ▸).</p>
  </Modal>;
}
function GmModal({ chu, onClose, toast, undo }: { chu: boolean; onClose: () => void; toast: (t: string) => void; undo: Undo }) {
  const [, tick] = useState(0), [nw, setNw] = useState('');
  const use = (g: string) => products.filter((p) => p.gp?.[g]).length, kh = (g: string) => customers.filter((c) => c.group === g).length;
  const ren = (i: number, v: string) => {
    v = v.trim(); const o = HH.groups[i].n;
    if (!v || v === o) return;
    if (GR().includes(v) || v === 'Lẻ') { toast('Tên trùng'); tick((x) => x + 1); return; }
    HH.groups[i].n = v;
    for (const p of products) {
      if (p.gp?.[o]) { p.gp[v] = p.gp[o]; delete p.gp[o]; }
      for (const u of p.units) for (const m of [u.gp, u.gd]) if (m?.[o] != null) { m[v] = m[o]; delete m[o]; }
      const ren = (m?: Record<string, number>) => { if (m?.[o] != null) { m[v] = m[o]; delete m[o]; } };
      const renT = (t?: Record<string, unknown>) => { if (t?.[o] != null) { t[v] = t[o]; delete t[o]; } }; /* Hồ sơ v3: bậc thang theo nhóm */
      renT(p.tiers);
      for (const x of Object.values(p.variants?.ov ?? {})) { ren(x.gp); renT(x.tiers); for (const m of Object.values(x.ugp ?? {})) ren(m); if (x.gx) x.gx = x.gx.map((n) => (n === o ? v : n)); } /* phần riêng từng loại */
    }
    /* ITM-23: khách đang thuộc nhóm cũ đổi theo, không thì âm thầm bị tính giá lẻ */
    const nk = kh(o); for (const c of customers) if (c.group === o) c.group = v;
    if (GM[o] != null) { GM[v] = GM[o]; delete GM[o]; }
    tick((x) => x + 1); toast(`Đổi tên nhóm ${o} → ${v} (mọi hàng${nk ? `, ${nk} khách` : ''})`);
  };
  const addG = () => { const n = nw.trim(); if (!n || n === 'Lẻ' || GR().includes(n)) { toast(n ? `Nhóm "${n}" đã có` : 'Gõ tên nhóm'); return; } HH.groups.push({ n, k: 1 }); setNw(''); toast(`Đã thêm nhóm ${n} (hệ số gợi ý 100%, sửa được)`); };
  return <Modal fit title="Nhóm giá" onClose={onClose}>
    <p className="text-[12px] text-muted mt-0">Mỗi hàng chỉ có các nhóm nó cần; hàng không có giá nhóm thì khách nhóm đó mua <b>giá lẻ</b>. Hệ số là <b>gợi ý</b> khi thêm nhóm cho hàng, không tự áp.{!chu && <b> Chỉ Chủ đổi được.</b>}</p>
    <table className="w-full text-[12.5px] border-collapse" data-testid="gm-rows"><thead><tr className="border-b border-line"><Th>Nhóm</Th><Th r>Hệ số gợi ý</Th><Th r>Số hàng có giá</Th><Th r>Số khách</Th><Th /></tr></thead>
      <tbody><tr className="border-b border-line"><td className="py-1">Lẻ</td><td className="text-right">100%</td><td className="text-right">mọi hàng</td><td className="text-right">{kh('Lẻ')}</td><td /></tr>
        {HH.groups.map((g, i) => { const n = use(g.n), nc = kh(g.n); return <tr key={g.n + i} className="border-b border-line">
          <td className="py-1"><input className="fld !w-36" aria-label={'Tên nhóm ' + g.n} defaultValue={g.n} disabled={!chu} onBlur={(e) => ren(i, e.target.value)} /></td>
          <td className="text-right"><input className="fld !w-16 text-right" aria-label={'Hệ số ' + g.n} defaultValue={Math.round(g.k * 100)} disabled={!chu} onBlur={(e) => { g.k = (+e.target.value || 100) / 100; }} />%</td>
          <td className="text-right">{n}</td><td className="text-right">{nc}</td>
          <td>{chu && <button className="btn sm ghost" aria-label={'Bỏ nhóm ' + g.n} disabled={n + nc > 0} title={n ? `${n} hàng đang có giá nhóm này: bỏ ở các hàng trước (Giá nhóm… → Bỏ nhóm)` : nc ? `${nc} khách đang thuộc nhóm này: đổi nhóm khách trước` : undefined}
            onClick={() => { const x = HH.groups.splice(i, 1)[0]; tick((v) => v + 1); undo('Đã bỏ nhóm ' + x.n, () => HH.groups.splice(i, 0, x)); }}>✕</button>}</td></tr>; })}</tbody></table>
    {chu && <div className="flex gap-1.5 mt-2"><input className="fld !w-48" id="gm-new" placeholder="Tên nhóm mới, VD Công trình" value={nw} onChange={(e) => setNw(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addG(); } }} /><button className="btn sm" onClick={addG}>＋ Thêm nhóm</button></div>}
  </Modal>;
}
