/* Module Hàng hoá (MOD-01 #5, brd.md 4.30 ITM-01..22) — wireframe duyệt 2026-10-08: docs/wireframes/hang-hoa.html.
   Tab Sản phẩm: bảng toàn chiều rộng sửa tại chỗ (ITM-01/13/16), xem nhanh (ITM-15), thao tác hàng loạt (ITM-11), hồ sơ trang riêng (ItemEditor).
   Các tab khác ở ItemTabs.tsx. Dữ liệu = kho hàng dùng chung với POS (sửa ở đây POS thấy ngay). */
import { useGrow } from '../ui/grow';
import { mainImg, Pic } from './Gallery';
import { Check, Info, Menu, Pencil, Plus, ShoppingCart, Tag, X } from 'lucide-react';
import { ccPct, cf } from '../lib/cc';
import { smTxt } from './SmallBox';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { customers, pinned, products, store } from '../data/mock';
import { lowToNeed } from '../lib/pur';
import {
  applyCh, bgNew, bkNew, bkRows, brands, catItems, chErrors, chKey, cmOf, def, effWar, flab, flagsOf, GR, grK, gpTxt, HH, inherit, laiTxt, lastOf, leafItems, lowKs, lowOf, lowV,
  noCost, P, pathOf, temAll, temOf, pGroups, sortBy, SRT, gdTxt, dmyOf, type Srt, priceTxt, REASONS, ROLES, skuE, spList, pText, ST, stMatch, cbParts, stockSum, toCd, vHits, vkeys, vnE, vonTxt, allLines, szAll, type Bg, type Bk, type Ch, type Filt, } from '../lib/items';
import { canMake, costOf, fmt, GM, r100, tierN } from '../lib/pricing';
import { ComboBox, PackBox, CbIn } from './ComboBox';
import { SvcBox } from './SvcBox';
import { SvcTab } from './SvcTab';
import type { Product } from '../lib/types';
import { warParse, warShort } from '../lib/war';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { Combo, popX, Seg } from '../ui/Combo';
import { keyBtn, useHardKeys, usePageKeys, KeysBtn } from '../ui/Keys';
import { Modal } from '../ui/Modal';
import { edPre, ItemEditor } from './ItemEditor';
import { TemModal, type TemRow } from './TemModal';
import { AttrTab, BrandTab, CatTab, LineTab, PinTab, type TabApi } from './ItemTabs';
import { WarBox } from './WarBox';
import { SzFilter, SzFlag, TachModal } from './SzTools';
import { MergeBox, RenModal, SugList, undoGh, useSug } from './MergeBox';
import type { Sug } from '../lib/merge';
import { PinModal } from '../pos/Modals';
import { szSort } from '../lib/size';
import { Cell, cellNav, CTag } from './cells';
import { CodeModal } from './BarBox';
import { barsOf, SRCN } from '../lib/bars';
import { CodeShow } from '../pos/ProductPanel';
import { XlBtn, XlExport, type XlCfg } from '../sys/XlMenu';
import { MOCK } from '../lib/api';
import { inCombos, kidTxt } from '../lib/combo';
import { lab } from '../lib/attr';
import { SpPhoneBar, SpRows } from './SpPhone';
import { useMq } from '../ui/useMq';
import { reprint } from '../data/mock';
import { alTxt } from '../lib/variant';
import { temSkip } from '../lib/hh6';
import { KeBox, KeList, KeMove, PromoteBox } from './KeBox';

type Tab = 'sp' | 'tt' | 'dong' | 'nhom' | 'ghim' | 'dv' | 'th';
const TABS: [Tab, string, string][] = [['sp', 'Sản phẩm', 'Hàng mới'], ['tt', 'Thuộc tính dùng chung', 'Thuộc tính mới'], ['dong', 'Dòng hàng', 'Dòng hàng mới'], ['nhom', 'Nhóm hàng', 'Nhóm cấp 1'], ['ghim', 'Bộ ghim', 'Bộ ghim mới'], ['dv', 'Dịch vụ', 'Dịch vụ mới'], ['th', 'Thương hiệu', '']]; /* DV-12C1 tab Dịch vụ (Alt+6) · HH-9C3 Thương hiệu (Alt+7) */
const COLDEF: [string, string][] = [['von', 'Vốn'], ['lai', 'Lãi %'], ['min', 'Tối thiểu'], ['ke', 'Kệ'], ['kt', 'Kích thước'], ['bh', 'BH'], ['brand', 'Thương hiệu'], ['line', 'Dòng hàng'], ['no', 'Mã số'], ['bar', 'Mã vạch'], ['unit', 'Đơn vị'], ['lnho', 'Lượng nhỏ'], ['gd', 'Giá đổi (lúc đổi giá bán)']];
const COLS0: Record<string, number> = { von: 1, lai: 1, min: 1, ke: 1, kt: 1, bh: 1, brand: 0, line: 0, no: 0, bar: 0, unit: 0, lnho: 0 };
const CHD: Record<string, string> = { nm: 'Hàng', cat: 'Nhóm', base: 'Giá lẻ', von: 'Vốn', lai: 'Lãi %', stock: 'Tồn', min: 'Tối thiểu', ke: 'Kệ', kt: 'Kích thước', bh: 'BH', brand: 'Thương hiệu', line: 'Dòng hàng', no: 'Mã số', bar: 'Mã vạch', unit: 'Đơn vị', lnho: 'Lượng nhỏ', gd: 'Giá đổi', sold: 'Đã bán', act: '' };
const NR = new Set(['base', 'von', 'lai', 'stock', 'min']);
/* HH-6: Đang bán thay Tất cả (Ngừng bán chỉ ở lọc riêng) · Giá chưa đổi · Không bán POS · Hàng tạm */
const STF: [Filt['st'], string][] = [['all', 'Đang bán'], ['cho', 'Chờ duyệt'], ['low', 'Sắp hết (dưới tối thiểu)'], ['tem', 'Cần in lại tem kệ'], ['gia', 'Giá chưa đổi'], ['nocost', 'Chưa có vốn'], ['noprice', 'Chưa có giá'], ['tam', 'Hàng tạm'], ['nopos', 'Không bán POS'], ['cb', 'Combo'], ['incb', 'Thuộc combo'], ['ngung', 'Ngừng bán'], ['luu', 'Lưu trữ']];
const ls = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const lsSet = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* chế độ riêng tư */ } };
export function ItemsPage() {
  const pos = usePos(), mgr = pos.role !== 'nv', chu = pos.role === 'chu', by = ROLES[pos.role];
  const [, tick] = useState(0), re = () => tick((n) => n + 1);
  const [tab, setTab] = useState<Tab>('sp');
  const [ed, setEd] = useState<{ id: string | null; from?: string; sec?: string; n: number } | null>(null);
  const [q, setQ] = useState(''), [f, setF] = useState<Filt>({ st: 'all', cat: '', brand: '', line: '' });
  const [sel, setSel] = useState(''), [ch, setChs] = useState<Record<string, Ch>>({}), [chv, setChv] = useState(false), [why, setWhy] = useState(REASONS[0]);
  const [exp, setExp] = useState<Record<string, boolean>>({}), [pick, setPick] = useState<Record<string, boolean>>({}), [qv, setQv] = useState<string | null>(null);
  /* H2: #/hang-hoa?tem=pid:loại*SL,…&kind=sp|ke (từ Nhập hàng / hộp thông tin POS) mở hộp In tem */
  const [tem, setTem] = useState<{ rows: TemRow[]; kind?: 'sp' | 'ke' } | null>(() => {
    const u = new URLSearchParams(location.hash.split('?')[1] ?? ''), t = u.get('tem');
    if (!t) return null;
    const rows = t.split(',').map((s) => { const [a, n] = s.split('*'), [pid, k] = a.split(':'); return { pid, k: k || null, n: +n || 1 }; }).filter((r) => P(r.pid));
    return rows.length ? { rows, kind: (u.get('kind') as 'sp' | 'ke') || undefined } : null;
  });
  const [cbd, setCbd] = useState<{ k: 'ed'; id?: string } | { k: 'pk'; id: string; mode: 'd' | 'r' } | null>(null); /* HH-5a */
  const cbNew = () => (MOCK ? pos.toast('Combo cần máy chủ (bản dữ liệu giả chưa có)') : setCbd({ k: 'ed' }));
  const [svd, setSvd] = useState<boolean | string>(false); /* HH-5b Dịch vụ mới · DV-12C1 id = sửa */
  const [pop, setPop] = useState(''), [dlg, setDlg] = useState<'bk' | 'bg' | 'mv' | 'wb' | 'cmb' | 'gm' | 'min' | 'code' | 'tach' | 'gop' | null>(null), [ghUndo, setGhUndo] = useState(''), [drawer, setDrawer] = useState(false);
  /* BC-1C1: điện thoại ≤ 760px: danh sách gọn + Lọc / ⋯ / Chọn; tên phụ dưới tên (máy nhớ) */
  const narrow = useMq(), [view, setView0] = useState<string>(() => ls('spos.hh.view', 'ds')), phone = narrow && view !== 'bang', [pickOn, setPickOn] = useState(false), [al, setAl0] = useState<boolean>(() => ls('spos.hh.al', false));
  const setAl = (v: boolean) => { setAl0(v); lsSet('spos.hh.al', v); };
  /* HH-6 Xếp theo (máy nhớ) · hộp Chuyển kệ / Quản lý kệ / Thành hàng bán */
  const [srt, setSrt0] = useState<Srt>(() => ls('spos.hh.srt', 'ten')), setSrt = (v: Srt) => { setSrt0(v); lsSet('spos.hh.srt', v); };
  const [kd, setKd] = useState<'mv' | 'qk' | null>(null), [prm, setPrm] = useState<string | null>(null);
  const setView = (v: string) => { setView0(v); lsSet('spos.hh.view', v); setPop(''); setPickOn(false); };
  const [cols, setCols0] = useState<Record<string, number>>(() => ls('spos.hh.cols.v1', COLS0));
  const [dens, setDens0] = useState<'gon' | 'thoang'>(() => ls('spos.hh.dens.v1', matchMedia('(pointer: coarse)').matches ? 'thoang' : 'gon'));
  const setCol = (k: string, on: boolean) => { const c = { ...cols, [k]: on ? 1 : 0 }; setCols0(c); lsSet('spos.hh.cols.v1', c); };
  const setDens = (d: 'gon' | 'thoang') => { setDens0(d); lsSet('spos.hh.dens.v1', d); };
  const undo = (t: string, fn: () => void) => pos.toast(t, { label: 'Hoàn tác', fn: () => { fn(); re(); pos.toast('Đã hoàn tác'); } });
  const tabApi: TabApi = { re, toast: pos.toast, undo, role: pos.role, openSp: (id: string) => { setTab('sp'); setF({ st: 'all', cat: '', brand: '', line: '' }); setQ(''); setSel(id); focusRow(id); },
    filterSp: (x: Partial<Filt>) => { setTab('sp'); setF({ st: 'all', cat: '', brand: '', line: '', ...x }); setQ(''); }, ch, setCh: (k: string, c: Ch | null) => setCh(k, c), chu };
  const searchRef = useRef<HTMLInputElement>(null);
  useHardKeys(!ed && tab === 'sp' ? ['v', 'e', 'c', 'i'] : ['v']); /* Alt+E/C/I chỉ ở bảng Sản phẩm (hồ sơ có nút riêng, VD Tạo giống Alt+C) */
  usePageKeys([['Alt+1..5', 'Chuyển tab'], ['Alt+V', 'Vốn, lãi: mã chữ ↔ số (tự về chữ sau 30 giây)'], ['Alt+A', 'Thêm mới theo tab'], ['/', 'Về ô tìm (Esc xoá ô tìm) · tab Dòng hàng: ô Tìm dòng hàng (↑↓ Enter mở)'], ['↑ ↓ trong ô tìm', 'Chọn hàng · Enter mở hồ sơ'], ['Alt+E · Alt+C', 'Hồ sơ hàng đang đứng · Tạo giống hàng này'],
    ['Alt+I', 'Xem nhanh hàng đang đứng (Esc đóng)'], ['Ô BH', 'Gõ 12 (tháng) · 7n (ngày) · 1 năm · k = không · trống = theo nhóm'], ['Gõ vào ô trong bảng', 'Sửa nhanh; ↑ ↓ / Enter sang dòng; Esc trả giá trị cũ'],
    ['Alt+↓', 'Mở ô chọn trong bảng (nhóm)'], ['Ctrl+Enter', 'Lưu thay đổi nhanh / Lưu hồ sơ'], ['Esc (hồ sơ)', 'Về danh sách, đúng dòng đang đứng'], ['Lưới loại', 'Gõ giá = có loại · Space = có/không · mũi tên di chuyển · Enter xuống']]);

  /* Kích thước: Lọc kích thước (Alt+K) · sắp xếp cột (↑ nhỏ trước, ↓ lớn trước, chưa có luôn cuối) */
  const [szF, setSzF] = useState(false), [szs, setSzs] = useState<0 | 1 | -1>(0);
  /* G2 Gợi ý sắp xếp (Chủ): bật thì danh sách thẻ thay bảng; Đồng ý → popup Gộp điền sẵn · Chuẩn cách viết → popup đổi tên */
  const [sugOn, setSugOn] = useState(false), [sug, sugLoad] = useSug(chu), [pre, setPre] = useState<Sug | null>(null), [ren, setRen] = useState<Sug | null>(null);
  const merged = (no: string, t: string) => { setDlg(null); setPre(null); setPick({}); re(); void sugLoad(); pos.toast(t, { label: 'Hoàn tác', fn: () => setGhUndo(no) }); };
  const list0 = tab === 'sp' ? sortBy(spList(q, f).filter((p) => !p.svc), srt) : [] /* DV-12C1: dịch vụ ở tab riêng */, sz1 = (p: Product) => szAll(p).find((v) => v?.length) ?? null;
  const list = szs ? [...list0].sort((a, b) => szSort(sz1(a), sz1(b), szs)) : list0;
  const ids = list.map((p) => p.id), cur = ids.includes(sel) ? sel : ids[0] ?? '';
  const cbs = cbParts(); /* PERF-1: số đếm chip lọc */
  const picked = Object.keys(pick).filter((id) => pick[id] && P(id));
  const gdOn = !!cols.gd || srt === 'gia' || f.st === 'gia', ngN = tab === 'sp' && q.trim() && f.st === 'all' ? spList(q, { ...f, st: 'ngung' }).length : 0;
  /* HH-9C1: Sắp hết → Cần mua (mọi vai trò, như ghi Cần mua ở Kiểm kho) */
  const toNeed = (ids: string[]) => {
    const r = lowToNeed(pos.pur.need, ids.map((id) => P(id)!).filter(Boolean), store.user);
    if (r.n) pos.setPur((s) => ({ ...s, need: r.need }));
    pos.toast(r.n ? `Đã đưa ${r.n} hàng vào Cần mua${r.had ? ` · ${r.had} hàng đã có` : ''} · SL gợi ý = tối thiểu × 2 − tồn (sửa ở Mua hàng › Cần mua)` : 'Các hàng này đã có trong Cần mua');
  };
  /* HH-9C2: bỏ qua tem kệ tất cả (hỏi lại, Enter / Esc) */
  const skipAll = () => { const ids = [...new Set(temAll().map((r) => r.pid))]; if (ids.length && confirm(`Bỏ qua in lại tem kệ cho ${ids.length} hàng? Đổi giá / kệ lần sau hàng lại vào danh sách.`)) void skipTem(ids); };
  const skipTem = async (ids: string[]) => { const ks = reprint.filter((x) => ids.includes(x.split('|')[0])); try { await temSkip(ks); re(); pos.toast(`Bỏ qua tem ${ids.length} hàng (ghi nhật ký) · đổi giá / kệ lần sau sẽ lại vào danh sách`); } catch (e) { pos.toast('Chưa bỏ qua được: ' + (e instanceof Error ? e.message : String(e))); } };
  /* Excel từng danh mục (T-5): Sản phẩm = danh mục hàng (+ tồn đầu khi nhập); hàng nhiều loại xuất nguyên hàng (D-2, máy chủ theo mã hàng) */
  const [xlSel, setXlSel] = useState(false);
  const xlSp: XlCfg = { kind: 'dm', title: 'Hàng hoá · Sản phẩm', unit: 'hàng', all: products.filter((p) => p.st !== 'luu').length, tpl: true, imp: ['dm', 'ton'],
    filt: q || f.cat || f.brand || f.line || f.av || f.st !== 'all' ? list.map((p) => p.id) : null, sel: picked };
  const chs = Object.values(ch);
  const setCh = (key: string, c: Ch | null) => setChs((x) => { const y = { ...x }; if (c && String(c.v) !== String(c.o)) y[key] = c; else if (c?.bad) y[key] = c; else delete y[key]; return y; });
  function focusRow(id: string) { setTimeout(() => { const r = document.getElementById(`c_${id}_p_name`); if (r) { r.focus(); r.scrollIntoView({ block: 'nearest' }); } }, 30); }
  /* KH: #/hang-hoa?ed=pid&addv=loại (Thêm thành loại) · ?new=tên&ask=mã (Thêm thành hàng mới) từ Cần mua › Khách hỏi */
  useEffect(() => {
    const u = new URLSearchParams(location.hash.split('?')[1] ?? ''), ed = u.get('ed'), nw = u.get('new');
    if (ed && P(ed)) { edPre.v = { k: u.get('addv') ?? undefined }; openEd(ed); pos.toast('Gõ giá lẻ cho loại khách hỏi (tab Loại) rồi lưu'); }
    else if (nw != null) { edPre.v = { name: nw, ask: u.get('ask') ?? undefined }; openEd(null); }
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
  const stMany = (st: 'ban' | 'ngung' | 'luu') => { /* BH-4 lọc Mua ngoài (tạm): Chuyển thành hàng bán (giữ lịch sử) · Lưu trữ */
    setPop('');
    const ps = picked.map(P) as Product[], old = ps.map((p) => p.st), snap = pinned.map((x) => [...x.items]), idset = ps.map((p) => p.id);
    const cbs = st !== 'ban' ? [...new Set(ps.flatMap((p) => inCombos(p.id).map((b) => b.name)))] : []; /* HH-5a: cảnh báo combo có thành phần ngừng bán */
    if (cbs.length && !confirm(`Hàng chọn đang nằm trong ${cbs.length} combo: ${cbs.join(', ')}.\nCác combo này sẽ mang nhãn ⚠ thành phần ngừng bán. Vẫn tiếp tục?`)) return;
    ps.forEach((p) => { p.st = st; });
    /* lưu trữ: tự gỡ khỏi bộ ghim (PNS-10) */
    if (st === 'luu') pinned.forEach((x) => { x.items = x.items.filter((it) => !(it[0] !== 'c' && idset.includes(it.slice(2).split('|')[0]))); });
    setPick({});
    undo(`${ps.length} hàng: ${ST[st]}${st === 'luu' ? ' (đã gỡ khỏi bộ ghim)' : ''}`, () => { ps.forEach((p, i) => { p.st = old[i]; }); pinned.forEach((x, i) => { x.items = snap[i]; }); });
  };

  /* phím của trang (ô / popup tự xử lý trước thì preventDefault, trang bỏ qua) */
  const hk = useRef<(e: globalThis.KeyboardEvent) => void>(() => {});
  hk.current = (e) => {
    if (e.defaultPrevented || !mgr) return;
    if (e.altKey && !e.ctrlKey && /^[a-z]$/i.test(e.key) && keyBtn(e.key.toLowerCase())) return; /* PK-2: nút cùng chữ đang hiện được ưu tiên */
    if (e.altKey && !e.ctrlKey && e.key.toLowerCase() === 'v') { e.preventDefault(); pos.toggleCC(); return; }
    const modal = document.querySelector('[data-modal]'), typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '');
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !modal) { if (!ed && chs.length) { e.preventDefault(); chSave(); } return; }
    if (modal || ed) return;
    if (e.altKey && /^[1-7]$/.test(e.key)) { e.preventDefault(); go(TABS[+e.key - 1][0]); return; }
    if (e.key === '/' && !typing) { e.preventDefault(); (tab === 'dong' ? document.getElementById('ln-q') : tab === 'dv' ? document.getElementById('dv-q') : tab === 'th' ? document.getElementById('br-q') : searchRef.current)?.focus(); return; } /* tab Dòng hàng: ô Tìm dòng hàng */
    if (tab === 'sp' && e.altKey && !e.ctrlKey && /^[eci]$/i.test(e.key)) {
      const tr = (document.activeElement as HTMLElement | null)?.closest?.('#sp-t tr[data-id]') as HTMLElement | null, id = tr?.dataset.id ?? cur;
      if (!id) return;
      e.preventDefault();
      if (/e/i.test(e.key)) openEd(id); else if (/i/i.test(e.key)) { setSel(id); setQv((x) => (x === id ? null : id)); } else openEd(null, id);
      return;
    }
    if (e.key === 'Escape' && (pop || (qv && !typing))) { e.preventDefault(); setPop(''); setQv(null); }
  };
  useEffect(() => { const k = (e: globalThis.KeyboardEvent) => hk.current(e); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, []);
  useEffect(() => { if (!pop) return; const c = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('[data-pop]')) setPop(''); }; document.addEventListener('click', c); return () => document.removeEventListener('click', c); }, [pop]);
  /* dòng đang đứng theo ô đang sửa */
  useEffect(() => {
    const fi = (e: FocusEvent) => { const tr = (e.target as HTMLElement).closest?.('#sp-t tr[data-id]') as HTMLElement | null; if (tr?.dataset.id) { setSel(tr.dataset.id); setQv((x) => (x && x !== tr.dataset.id ? tr.dataset.id! : x)); } };
    document.addEventListener('focusin', fi); return () => document.removeEventListener('focusin', fi);
  }, []);
  const go = (t: Tab) => { setTab(t); setQ(''); setQv(null); };
  const add = () => { if (tab === 'dv') setSvd(true); else if (tab === 'sp') openEd(null); else window.dispatchEvent(new CustomEvent('hh-add', { detail: tab })); };

  if (!mgr) return (
    <Shell onMenu={() => setDrawer(true)} drawer={<Drawer open={drawer} onClose={() => setDrawer(false)} />}>
      <div className="m-3 alert warn">Nhân viên ngoài không vào Hàng hoá (MOD-01). Xem tồn ở Kho; tạo hàng mới tại POS (chờ duyệt, A7).</div>
    </Shell>
  );
  if (ed) return (
    <Shell onMenu={() => setDrawer(true)} drawer={<Drawer open={drawer} onClose={() => setDrawer(false)} />}>
      <ItemEditor key={ed.n} id={ed.id} from={ed.from} sec={ed.sec} role={pos.role} toast={pos.toast} undo={undo} f={f}
        onOpen={(id, from) => setEd({ id, from, n: Date.now() })}
        onLeave={(id, saved) => {
          setEd(null);
          if (saved) { setQ(''); setF({ st: P(saved)?.st === 'luu' ? 'luu' : P(saved)?.st === 'ngung' ? 'ngung' : 'all', cat: '', brand: '', line: '' }); setTab('sp'); }
          if (id ?? saved) { setSel((id ?? saved)!); focusRow((id ?? saved)!); }
        }}
        goTab={(t) => { setEd(null); go(t as Tab); if (t === 'tt') setTimeout(() => window.dispatchEvent(new CustomEvent('hh-add', { detail: 'tt' })), 30); }} />
      <ChBar chs={chs} chv={chv} setChv={setChv} why={why} setWhy={setWhy} onDrop={() => { setChs({}); }} onSave={chSave} />
    </Shell>
  );

  const cho = products.filter((p) => p.st === 'cho' && !p.svc).length, t = TABS.find((x) => x[0] === tab)!;
  const searchBox = <input ref={searchRef} id="q" aria-label="Tìm hàng" className="fld flex-[1_1_220px] min-w-0" autoComplete="off" placeholder="Tìm: tên, tên phụ, mã SP, mã vạch, thương hiệu… ( / )" value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && (q || qv || pop)) { e.preventDefault(); e.stopPropagation(); if (q) setQ(''); else { setQv(null); setPop(''); } return; }
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = ids.indexOf(cur), n = ids[Math.max(0, Math.min(ids.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) { setSel(n); setTimeout(() => document.querySelector('#sp-t tr.on')?.scrollIntoView({ block: 'nearest' })); } }
                if (e.key === 'Enter' && cur && !e.ctrlKey && !e.metaKey) { e.preventDefault(); openEd(cur); } /* Ctrl+Enter ở ô tìm = lưu thay đổi nhanh (trước đây lỡ mở hồ sơ) */
              }} />;
  const tools = <>
    <button className="btn" data-close onClick={cbNew}><Plus size={16} />Combo mới</button>
    <button className="btn" data-close onClick={() => (MOCK ? pos.toast('Dịch vụ cần máy chủ (bản dữ liệu giả chưa có)') : setSvd(true))}><Plus size={16} />Dịch vụ mới</button>
    <XlBtn {...xlSp} />
    {chu && <button className="btn" data-close aria-pressed={sugOn} onClick={() => { setSugOn(!sugOn); if (!sugOn) void sugLoad(); }}>Gợi ý sắp xếp ({sug?.sug.length ?? '…'})</button>}
    <button className="btn" data-close onClick={() => setDlg('gm')}>Nhóm giá…</button>
    <button className="btn" data-close onClick={() => setDlg('tach')}>Tách kích thước từ Thông số / Tên…</button>
    {chu && <button className="btn" data-close onClick={() => setDlg('code')}>Mã số &amp; mã vạch…</button>}
    <button className="btn" data-close onClick={() => setKd('qk')}>Quản lý kệ…</button>
    <button className="btn" data-close data-testid="t-al" aria-pressed={al} onClick={() => setAl(!al)}>{al ? 'Ẩn' : 'Hiện'} tên phụ dưới tên hàng</button>
    <button className="btn" data-close data-testid="v-bang" onClick={() => setView('bang')}>Xem dạng bảng (sửa nhanh)</button>
  </>;
  return (
    <Shell onMenu={() => setDrawer(true)} drawer={<Drawer open={drawer} onClose={() => setDrawer(false)} />} tabs={
      <div role="tablist" className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none]">
        {TABS.map(([k, n], i) => <button key={k} role="tab" aria-selected={tab === k} title={`Alt+${i + 1}`} className={`btn sm ${tab === k ? 'pri' : 'ghost'}`} onClick={() => go(k)}>{n}{k === 'sp' && cho > 0 && <span className="tag !h-4 !px-1 ml-0.5">{cho}</span>}</button>)}
      </div>} add={t[2] ? <button className="btn pri" data-k="a" onClick={add}><Plus size={16} /><span className="whitespace-nowrap">{t[2]}</span></button> : undefined}>
      <div className={`flex-1 min-h-0 overflow-auto p-2.5 ${chs.length || (phone && (pickOn || picked.length)) ? 'pb-28' : ''}`}>
        {tab === 'sp' ? <>
          {phone ? <SpPhoneBar srt={srt} setSrt={setSrt} search={searchBox} f={f} setF={setF} stf={STF} n={list.length} pickOn={pickOn} setPickOn={(v) => { setPickOn(v); if (!v) setPick({}); }} tools={tools}
            onSz={() => { setSzF(true); setTimeout(() => document.getElementById('szf-o0')?.focus(), 30); }}
            extra={f.st === 'tem' && temAll().length > 0 && <button className="btn sm" data-testid="tem-all" onClick={() => setTem({ rows: temAll(), kind: 'ke' })}>In tem kệ ({temAll().length})</button>} />
          : <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
            {searchBox}
            <label className="inline-flex items-center gap-1 text-[12.5px] whitespace-nowrap">Xếp:<select id="f-srt" className="fld !h-8 !w-auto !py-0" value={srt} onChange={(e) => setSrt(e.target.value as Srt)}>{SRT.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            <label className="inline-flex items-center gap-1.5 text-[12.5px] whitespace-nowrap min-h-8 cursor-pointer"><input type="checkbox" id="t-al-d" checked={al} onChange={(e) => setAl(e.target.checked)} />Tên phụ dưới tên</label>
            <Combo id="f-cat" label="Lọc nhóm" type="cat" wrap="flex-[0_1_165px] max-sm:flex-[1_1_45%]" items={() => [{ v: '', t: 'Mọi nhóm', top: true }, ...catItems()]} value={f.cat} onPick={(v) => setF({ ...f, cat: v })} />
            <Combo id="f-brand" label="Lọc thương hiệu" type="brand" wrap="flex-[0_1_165px] max-sm:flex-[1_1_45%]" items={() => [{ v: '', t: 'Mọi thương hiệu', top: true }, ...brands().map((b) => ({ v: b, t: b }))]} value={f.brand} onPick={(v) => setF({ ...f, brand: v })} />
            <Combo id="f-line" label="Lọc dòng hàng" type="line" wrap="flex-[0_1_165px] max-sm:flex-[1_1_45%]" items={() => [{ v: '', t: 'Mọi dòng hàng', top: true }, ...allLines().map((b) => ({ v: b, t: b }))]} value={f.line} onPick={(v) => setF({ ...f, line: v })} />
            <button className={`btn sm ${szF ? 'pri' : ''}`} id="b-szf" data-k="k" aria-expanded={szF} title="Lọc kích thước (Alt+K): so sánh từng số theo khuôn của nhóm"
              onClick={() => { if (szF) setF({ ...f, sz: undefined, szNo: undefined, szRv: undefined }); setSzF(!szF); if (!szF) setTimeout(() => document.getElementById('szf-o0')?.focus(), 30); }}>Lọc kích thước</button>
            {chu && <button className={`btn sm ${sugOn ? 'pri' : ''}`} id="b-sug" data-k="s" aria-pressed={sugOn} title="Gợi ý sắp xếp (Alt+S): gộp hàng lẻ, nghi trùng, chuẩn cách viết"
              onClick={() => { setSugOn(!sugOn); if (!sugOn) void sugLoad(); }}>Gợi ý sắp xếp ({sug?.sug.length ?? '…'})</button>}
            {mgr && <button className="btn sm" id="b-cb" data-k="n" title="Combo mới (Alt+N): bán kèm hoặc đóng sẵn" onClick={cbNew}><Plus size={16} />Combo mới · Alt+N</button>}
            {mgr && <button className="btn sm" id="b-svc" title="Dịch vụ mới: công lắp / sửa, phí gửi… (không tồn)" onClick={() => (MOCK ? pos.toast('Dịch vụ cần máy chủ (bản dữ liệu giả chưa có)') : setSvd(true))}><Plus size={16} />Dịch vụ mới</button>}
            <XlBtn {...xlSp} />
            <span className="relative" data-pop>
              <button className="btn sm" id="b-cols" aria-haspopup="true" aria-expanded={pop === 'cols'} onClick={() => setPop(pop === 'cols' ? '' : 'cols')}>Cột ▾</button>
              {pop === 'cols' && <div style={popX(document.getElementById('b-cols'), 240)} className={`absolute top-[calc(100%+4px)] z-30 w-60 rounded-lg border border-line bg-surface shadow-[var(--sh-lg)] p-2 flex flex-col gap-1 text-[12.5px]`} data-testid="pop-cols" role="group" aria-label="Chọn cột">
                <b>Cột hiển thị</b>
                {[...COLDEF, ...GR().map((g) => ['g:' + g, 'Giá ' + g] as [string, string])].map(([k, n], i) => <Fragment key={k}>{i === COLDEF.length && <span className="text-[11px] text-muted">Giá theo nhóm (ITM-17)</span>}
                  <label className="flex items-center gap-2 min-h-7"><input type="checkbox" id={'col-' + k.replace(/[^\w:]/g, '_')} checked={!!cols[k]} onChange={(e) => setCol(k, e.target.checked)} /> {n}</label></Fragment>)}
                <span className="text-[11px] text-muted">Hàng, Nhóm, Giá lẻ, Tồn luôn hiện. Nhớ trên máy này (ITM-16).</span>
              </div>}
            </span>
            <span className="relative" data-pop>
              <button className="btn sm" id="b-more" aria-haspopup="true" aria-label="Thêm: nhóm giá, mã số, mật độ bảng" aria-expanded={pop === 'more'} onClick={() => setPop(pop === 'more' ? '' : 'more')}>⋯</button>
              {pop === 'more' && <div style={popX(document.getElementById('b-more'), 240)} className={`absolute top-[calc(100%+4px)] z-30 w-60 rounded-lg border border-line bg-surface shadow-[var(--sh-lg)] p-2 flex flex-col gap-1.5 text-[12.5px]`} data-testid="pop-more">
                <button className="btn sm" onClick={() => { setPop(''); setDlg('gm'); }}>Nhóm giá…</button>
                <button className="btn sm" id="b-qk" onClick={() => { setPop(''); setKd('qk'); }}>Quản lý kệ…</button>
                <button className="btn sm" id="b-tach" onClick={() => { setPop(''); setDlg('tach'); }}>Tách kích thước từ Thông số / Tên…</button>
                {chu && <button className="btn sm" id="b-codecfg" onClick={() => { setPop(''); setDlg('code'); }}>Mã số &amp; mã vạch…</button>}
                {narrow && <button className="btn sm" data-testid="v-ds" onClick={() => setView('ds')}>Xem dạng danh sách gọn</button>}
                <span className="text-[11px] text-muted">Mật độ bảng</span>
                <Seg id="dens" opts={[['gon', 'Gọn'], ['thoang', 'Thoáng (cảm ứng)']]} value={dens} onPick={setDens} />
              </div>}
            </span>
          </div>}
          <div className={phone ? (pickOn || picked.length ? 'fixed inset-x-0 bottom-0 z-20 bg-surface border-t border-line p-1.5' : 'hidden') : 'flex flex-wrap items-center gap-x-1 min-h-9 mb-1'} id="selbar">
            {picked.length || (phone && pickOn) ? <div className="flex flex-wrap items-center gap-1.5 w-full rounded-lg border border-line bg-surface-2 px-2 py-1" data-testid="selbar">
              <b className="text-[12.5px] whitespace-nowrap" data-testid="sel-n">{picked.length} hàng đã chọn</b>
              <fieldset className="contents" disabled={!picked.length}>
              <button className="btn sm" id="sel-price" onClick={() => setDlg('bk')}>Đổi giá lẻ…</button>
              <button className="btn sm" id="sel-gp" onClick={() => setDlg('bg')}>Giá nhóm…</button>
              <button className="btn sm" id="sel-mv" onClick={() => setDlg('mv')}>Chuyển nhóm…</button>
              <button className="btn sm" id="sel-tem" onClick={() => setTem({ rows: picked.map((pid) => ({ pid })) })}><Tag size={14} />In tem…</button>
              <button className="btn sm" id="sel-ke" onClick={() => setKd('mv')}>Chuyển kệ…</button>
              {f.st === 'tam' && picked.length === 1 && P(picked[0])?.st === 'tam' && <button className="btn sm" id="sel-pro" onClick={() => setPrm(picked[0])}>Thành hàng bán…</button>}
              {picked.some((id) => lowOf(P(id)!)) && <button className="btn sm" id="sel-need" onClick={() => { toNeed(picked); setPick({}); }}>Đưa vào Cần mua</button>}
              {picked.some((id) => temOf(P(id)!)) && <button className="btn sm" id="sel-tsk" onClick={() => { void skipTem(picked).then(() => setPick({})); }}>Bỏ qua tem</button>}
              {chu && <button className="btn sm" id="sel-gop" data-k="g" title="Gộp hàng (Alt+G): hàng lẻ vào hàng nhiều loại · thành hàng nhiều loại mới · gộp trùng" onClick={() => setDlg('gop')}>Gộp hàng… · Alt+G</button>}
              {pos.role !== 'nv' && <button className="btn sm" id="sel-xl" data-testid="sel-xl" onClick={() => setXlSel(true)}>Xuất Excel</button>}
              {/* H3 (bước 5): nút hay dùng + Sửa khác ▾ · H2 In tem (bước 8) */}
              <span className="relative" data-pop>
                <button className="btn sm" id="sel-more" aria-haspopup="true" aria-expanded={pop === 'selm'} onClick={() => setPop(pop === 'selm' ? '' : 'selm')}>Sửa khác ▾</button>
                {pop === 'selm' && <div className={`absolute left-0 ${phone ? 'bottom-[calc(100%+4px)]' : 'top-[calc(100%+4px)]'} z-30 w-56 rounded-lg border border-line bg-surface shadow-[var(--sh-lg)] p-2 flex flex-col gap-1.5`} data-testid="pop-selm">
                  <button className="btn sm" id="sel-war" onClick={() => { setPop(''); setDlg('wb'); }}>Đặt bảo hành…</button>
                  <button className="btn sm" id="sel-cm" onClick={() => { setPop(''); setDlg('cmb'); }}>Đổi cách tính vốn…</button>
                  <button className="btn sm" id="sel-min" onClick={() => { setPop(''); setDlg('min'); }}>Tồn tối thiểu…</button>
                  {f.st === 'tam' ? <button className="btn sm ghost" onClick={() => stMany('luu')}>Lưu trữ</button> /* HH-6: thành hàng bán từng hàng (nút trên dòng: cấp mã chuẩn mới) */
                  : f.st === 'ngung' || f.st === 'luu' ? <button className="btn sm" onClick={() => stMany('ban')}>{f.st === 'luu' ? 'Khôi phục' : 'Bán lại'}</button>
                    : <><button className="btn sm ghost" onClick={() => stMany('ngung')}>Ngừng bán</button><button className="btn sm ghost" onClick={() => stMany('luu')}>Lưu trữ</button></>}
                </div>}
              </span>
              </fieldset>
              <button className="btn sm ghost" id="sel-x" onClick={() => { setPick({}); if (phone) { setPickOn(false); setTimeout(() => document.getElementById('b-pick')?.focus(), 30); } }}>Bỏ chọn</button>
            </div> : <span className="flex flex-wrap items-center" role="group" aria-label="Lọc trạng thái" data-testid="sp-st">
              {STF.map(([k, n], i) => { const c = products.filter((p) => stMatch(p, k, f.gm, cbs)).length; return <Fragment key={k}>{i > 0 && <span className="text-muted text-[11px] px-0.5" aria-hidden>·</span>}
                <button aria-pressed={f.st === k} className={`px-1.5 h-8 touch-44 text-[12.5px] border-b-2 cursor-pointer ${f.st === k ? 'border-primary text-soft-ink font-bold' : 'border-transparent text-muted hover:text-fg'}`} onClick={() => { setF({ ...f, st: k }); setPick({}); }}>{n}{c > 0 && <b className="ml-1 text-fg">{c}</b>}</button></Fragment>; })}
              {f.st === 'gia' && <select id="f-gm" aria-label="Giá chưa đổi quá" className="fld !h-8 !w-auto !py-0 ml-1.5" value={f.gm ?? 6} onChange={(e) => setF({ ...f, gm: +e.target.value })}>{[3, 6, 12].map((m) => <option key={m} value={m}>quá {m} tháng</option>)}</select>}
              {f.st === 'tem' && temAll().length > 0 && <button className="btn sm ml-1.5" data-testid="tem-all" onClick={() => setTem({ rows: temAll(), kind: 'ke' })}><Tag size={14} />In tem kệ cho tất cả ({temAll().length})</button>}
              {f.st === 'tem' && mgr && temAll().length > 0 && <button className="btn sm ml-1.5" data-testid="tem-skip-all" onClick={skipAll}>Bỏ qua tất cả</button>}
              {f.st === 'low' && list.length > 0 && <button className="btn sm ml-1.5" data-testid="low-need" onClick={() => toNeed(list.map((p) => p.id))}><ShoppingCart size={14} />Đưa tất cả vào Cần mua ({list.length})</button>}
              {f.ke && <span className="inline-flex items-center gap-0.5 ml-1.5" data-testid="f-ke"><span className="tag">Kệ: {f.ke}</span>
                <button className="btn sm ghost !px-1.5" aria-label="Bỏ lọc kệ" title="Bỏ lọc kệ" onClick={() => setF({ ...f, ke: undefined })}><X /></button></span>}
              {f.av && <span className="inline-flex items-center gap-0.5 ml-1.5" data-testid="f-av"><span className="tag">Thuộc tính: {def(f.av.key)?.label}{f.av.v != null && ' = ' + lab(def(f.av.key), f.av.v)}</span>
                <button className="btn sm ghost !px-1.5" aria-label="Bỏ lọc thuộc tính" title="Bỏ lọc thuộc tính" onClick={() => setF({ ...f, av: undefined })}><X /></button></span>}
            </span>}
          </div>
          {szF && <SzFilter f={f} setF={setF} n={list.length} szs={szs} onSzs={() => setSzs(szs === 1 ? -1 : 1)} />}
          {sugOn && sug && <SugList r={sug} onOk={(x) => (x.t === 'ren' ? setRen(x) : setPre(x))} onSkip={(x) => { void sugLoad({ skip: x.sig }); pos.toast('Đã bỏ qua gợi ý (máy nhớ)'); }} onReset={() => void sugLoad({ reset: true })} />}
          {!(sugOn && sug) && (phone ? <SpRows list={list} pickOn={pickOn} pick={pick} setPick={setPick} onOpen={(id) => openEd(id)} al={al} gd={srt === 'gia' || f.st === 'gia'} /> : <SpTable al={al} gdOn={gdOn} mode={f.st === 'tem' ? 'tem' : f.st === 'tam' ? 'tam' : ''} onSkip={(id) => void skipTem([id])} onPromote={setPrm} szs={szs} onSzs={() => setSzs(szs === 1 ? -1 : 1)} q={q} list={list} cols={cols} dens={dens} cur={cur} ch={ch} setCh={setCh} exp={exp} setExp={setExp} pick={pick} setPick={setPick} qv={qv} setQv={setQv}
            onCb={(id, mode) => setCbd(mode ? { k: 'pk', id, mode } : { k: 'ed', id })} mgr={mgr}
            onOpen={openEd} onApprove={approve} search={() => searchRef.current?.focus()} onBq={(p) => pos.toast(`Vốn bình quân tự tính từ phiếu nhập. Chuyển "${p.name}" sang cố định để sửa?`, { label: 'Chuyển sang cố định', fn: () => {
              const o = JSON.stringify([p.costMode, p.costFix, p.variants?.cost ?? null]); toCd(p); re();
              setTimeout(() => undo('Đã chuyển sang vốn cố định: ' + p.name, () => { const x = JSON.parse(o); p.costMode = x[0]; p.costFix = x[1]; if (p.variants) p.variants.cost = x[2] ?? undefined; }), 10);
            } })} />)}
          {ngN > 0 && <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] mt-1.5" data-testid="ng-hint">{ngN} hàng ngừng bán cũng khớp<button className="btn sm" id="ng-x" onClick={() => setF({ ...f, st: 'ngung' })}>Xem</button></div>}
          <KeList />
          <p className={`text-[11.5px] text-muted mt-1.5 ${phone ? 'hidden' : ''}`}>Gõ thẳng vào ô để sửa (tên, nhóm, giá lẻ, tồn, tối thiểu, kệ, BH); lưu một lượt ở thanh dưới (Ctrl+Enter); Esc trong ô = trả giá trị cũ. Nút xem nhanh / Alt+I · nút hồ sơ / Alt+E / nhấp đúp mở hồ sơ. Sửa tồn (Chủ, Người nhà) tạo <b>phiếu điều chỉnh có lý do</b>, ghi người sửa (INV-05).</p>
        </> : tab === 'dv' ? <SvcTab mgr={mgr} onOpen={(id) => setSvd(id)} /> : tab === 'tt' ? <AttrTab api={tabApi} /> : tab === 'dong' ? <LineTab api={tabApi} /> : tab === 'th' ? <BrandTab api={tabApi} /> : tab === 'nhom' ? <CatTab api={tabApi} /> : <PinTab api={tabApi} />}
      </div>
      <ChBar chs={chs} chv={chv} setChv={setChv} why={why} setWhy={setWhy} onDrop={() => { const n = chs.length; setChs({}); setChv(false); pos.toast(`Đã bỏ ${n} thay đổi`); }} onSave={chSave} />
      {xlSel && <XlExport cfg={xlSp} sc="sel" onClose={() => setXlSel(false)} />}
      {tem && <TemModal rows={tem.rows} kind={tem.kind} onClose={() => { setTem(null); re(); if (location.hash.includes('?tem=')) history.replaceState(null, '', '#/hang-hoa'); }} />}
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
      {dlg === 'tach' && <TachModal ps={list} onClose={() => setDlg(null)} onDone={(m, fn) => { re(); undo(m, fn); }} />}
      {svd && <SvcBox id={typeof svd === 'string' ? svd : undefined} mgr={mgr} onClose={() => setSvd(false)} onSaved={(id) => { setSvd(false); re(); setSel(id); pos.toast('Đã lưu dịch vụ ' + (P(id)?.name ?? '')); }} />}
      {cbd?.k === 'ed' && <ComboBox id={cbd.id} mgr={mgr} onClose={() => setCbd(null)} onSaved={(id) => { setCbd(null); re(); setSel(id); pos.toast('Đã lưu combo ' + (P(id)?.name ?? '')); }} />}
      {cbd?.k === 'pk' && <PackBox id={cbd.id} mode={cbd.mode} mgr={mgr} onClose={() => setCbd(null)} onDone={(no) => { setCbd(null); re(); pos.toast(`${no} · ${cbd.mode === 'd' ? 'đã đóng bộ' : 'đã rã bộ'}`); }} />}
      {kd === 'mv' && <KeMove ids={picked} onClose={() => setKd(null)} onDone={(t) => { setKd(null); setPick({}); re(); pos.toast(t); }} />}
      {kd === 'qk' && <KeBox onClose={() => { setKd(null); re(); }} toast={pos.toast} onPick={(k) => { setKd(null); setF({ st: 'all', cat: '', brand: '', line: '', ke: k }); setQ(''); }} />}
      {prm && P(prm) && <PromoteBox p={P(prm)!} onClose={() => setPrm(null)} onDone={(id, t) => { setPrm(null); setF({ ...f, st: 'all' }); setSel(id); re(); pos.toast(t); focusRow(id); }} />}
      {dlg === 'gm' && <GmModal chu={chu} onClose={() => { setDlg(null); re(); }} toast={pos.toast} undo={undo} />}
    </Shell>
  );
}

function Shell({ children, onMenu, drawer, tabs, add }: { children: ReactNode; onMenu: () => void; drawer: ReactNode; tabs?: ReactNode; add?: ReactNode }) {
  const pos = usePos();
  return (
    <div className="flex flex-col h-dvh">
      <header className="flex flex-wrap items-center gap-x-2 max-[760px]:gap-x-1 min-h-12 px-2.5 bg-surface border-b border-line flex-none">
        <button className="btn ghost ib" onClick={onMenu} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
        <b className="text-[15px] mr-1 whitespace-nowrap">Hàng hoá</b>
        <div className="flex-1 min-w-0 max-[760px]:order-last max-[760px]:basis-full max-[760px]:pb-1">{tabs}</div>
        {add}
        {pos.canCost && <button className="btn sm" id="b-cc" aria-pressed={pos.ccNum} title="Vốn, giá nhập, lãi hiện mã chữ; Alt+V hiện số 30 giây" onClick={pos.toggleCC}>Vốn: {pos.ccNum ? 'SỐ' : <><span className="max-[760px]:hidden">mã </span>chữ</>}<span className="max-sm:hidden text-muted font-normal">· Alt+V</span></button>}
        <a className="btn" href="#/"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a>
      </header>
      {children}
      {drawer}
    </div>
  );
}

/* ---------- bảng Sản phẩm: mỗi hàng một dòng (ITM-01/16) ---------- */
function SpTable({ al, gdOn, mode, onSkip, onPromote, szs, onSzs, q, list, cols, dens, cur, ch, setCh, exp, setExp, pick, setPick, qv, setQv, onOpen, onApprove, onBq, search, onCb, mgr }: {
  al: boolean; gdOn: boolean; mode: '' | 'tem' | 'tam'; onSkip: (id: string) => void; onPromote: (id: string) => void; /* HH-6 */
  onCb: (id: string, mode?: 'd' | 'r') => void; mgr: boolean;
  szs: 0 | 1 | -1; onSzs: () => void; list: Product[]; cols: Record<string, number>; dens: string; cur: string; ch: Record<string, Ch>; setCh: (key: string, c: Ch | null) => void;
  exp: Record<string, boolean>; setExp: (x: Record<string, boolean>) => void; pick: Record<string, boolean>; setPick: (x: Record<string, boolean>) => void;
  qv: string | null; setQv: (x: string | null) => void; onOpen: (id: string | null, from?: string, sec?: string) => void; onApprove: (p: Product) => void; onBq: (p: Product) => void; search: () => void; q: string;
}) {
  const on = (k: string) => !!cols[k];
  const cs = ['nm', 'cat', 'base', ...(gdOn ? ['gd'] : []), ...GR().map((g) => 'g:' + g).filter(on), ...['von', 'lai'].filter(on), 'stock', ...(mode === 'tam' ? ['sold'] : []), ...['min', 'ke', 'kt', 'bh', 'brand', 'line', 'no', 'bar', 'unit', 'lnho'].filter(on), 'act'];
  const allOn = list.length > 0 && list.every((p) => pick[p.id]);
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
      nm: <td className="nm" data-l=""><span className="nmr">
        <input type="checkbox" aria-label={'Chọn ' + p.name} checked={!!pick[p.id]} onChange={(e) => setPick({ ...pick, [p.id]: e.target.checked })} />
        <span className={`flg ${fl.length ? 'on' : ''}`} {...(fl.length ? { 'data-testid': 'flags', tabIndex: 0, role: 'img', 'aria-label': `${fl.length} việc cần làm: ${fl.join(' · ')}`, title: fl.join(' · ') } : {})}>{fl.length ? '!' + fl.length : ''}</span>
        <span className="flex-none size-7" data-img={mainImg(p) ? 1 : undefined}>{mainImg(p) && <Pic im={mainImg(p)!} className="size-7 rounded" />}</span>{/* HH-7 ảnh 200px, ô cố định: tên thẳng cột */}
        {V && <button className="btn sm ghost !h-6 !px-1" id={'xp_' + p.id} aria-expanded={!!exp[p.id]} aria-label={`${exp[p.id] ? 'Thu' : 'Mở'} ${ks.length} loại của ${p.name}`} onClick={() => setExp({ ...exp, [p.id]: !exp[p.id] })}>{exp[p.id] ? '▾' : '▸'}{ks.length}</button>}
        <Cell p={p} k={null} f="name" t="t" ch={ch} setCh={setCh} onEsc={esc} />
        <span className="sub">{p.code}</span><CodeShow p={p} q={q} text={pText(p)} /* HH-3 */ />
        {p.nopos && <span className="flex flex-wrap gap-1 mt-0.5"><span className="tag" data-testid="nopos-tag">không bán POS</span></span>}
        {p.svc && <span className="flex flex-wrap gap-1 mt-0.5" data-testid="sv-tag"><span className="tag">Dịch vụ{!p.base && ' · gõ giá'}</span></span>}
        {p.cb && <span className="flex flex-wrap gap-1 mt-0.5" data-testid="cb-tag"><span className="tag">Combo · {p.cb.pack ? 'đóng sẵn' : 'bán kèm'}</span>
          {p.cb.items.some((k) => P(k.pid)?.st === 'ngung') && <span className="tag warn" data-testid="cb-off">⚠ thành phần ngừng bán</span>}</span>}</span>
        {al && <span className="block pl-11 max-sm:pl-0" data-testid="al-row">{/* HH-6: tên phụ dưới tên, sửa tại ô như các ô khác (lưu ở thanh dưới) */}<Cell p={p} k={null} f="alias" t="t" ch={ch} setCh={setCh} onEsc={esc} w="ali" /></span>}</td>,
      cat: <td data-l="Nhóm" className="cc"><Combo id={'cat_' + p.id} label={'Nhóm của ' + p.name} type="cat" lazy ph="chọn nhóm" className={`ci ${ch[ck] ? 'chg' : ''}`} items={leafItems} value={String(ch[ck]?.v ?? p.cat)}
        inputProps={{ 'data-f': 'cat' }} onNav={cellNav} onPick={(v) => setCh(ck, { pid: p.id, k: null, f: 'cat', o: p.cat, v })} onRevert={() => (ch[ck] ? setCh(ck, null) : esc())} /></td>,
      base: <td data-l="Giá lẻ" className="nr">{V ? <span className="text-muted text-[11.5px]">{priceTxt(p)}</span> : <Cell p={p} k={null} f="base" t="m" ch={ch} setCh={setCh} onEsc={esc} />}</td>,
      von: <td data-l="Vốn" className="nr">{vonCell(p, null)}</td>,
      lai: <td data-l="Lãi %" className="nr text-[11.5px] text-muted">{laiTxt(p)}</td>,
      /* U2 (bước 5): hàng nhiều loại không cộng tồn Ø21 với Ø90 → "n loại · m sắp hết", bấm xổ từng loại (tồn + tối thiểu) */
      stock: <td data-l={`Tồn (${p.units[0].n})`} className="nr">{p.svc ? <span className="text-muted" title="Dịch vụ: không tồn">—{mgr && !['dv-khac', 'dv-phikt', 'dv-phibh'].includes(p.id) && (!p.base || p.costFix == null) && <span className="tag warn ml-1 whitespace-nowrap" data-testid="svc-norule" title="LT-1C3: dịch vụ cần Tiền công khách trả + Vốn công">Chưa có quy định</span>}</span> : p.cb ? (() => { const m = canMake(p); /* HH-5a: bán kèm = số bộ ghép được; đóng sẵn = tồn riêng + ghép thêm */
        return p.cb.pack ? <span className="cw flex-col !items-end"><Cell p={p} k={null} f="stock" t="n" ch={ch} setCh={setCh} onEsc={esc} /><span className="text-[11px] text-muted whitespace-nowrap">ghép thêm được {m.n}</span></span>
          : <span className="inline-flex flex-col items-end" data-testid="cb-st"><b className="num whitespace-nowrap">{m.n} bộ</b><span className="text-[11px] text-muted max-w-[160px] truncate" title={'ít nhất: ' + m.lim}>ít nhất: {m.lim}</span></span>; })() : V ? <button className="vsum" data-testid="vsum" aria-expanded={!!exp[p.id]} title="Xem tồn, tối thiểu từng loại" onClick={() => setExp({ ...exp, [p.id]: !exp[p.id] })}>
        {ks.length} loại{lk > 0 && <span className="block"> · <b className="text-danger">{lk} sắp hết</b></span>}</button> : <Cell p={p} k={null} f="stock" t="n" ch={ch} setCh={setCh} onEsc={esc} />}</td>,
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
      act: <td className="act">
        {mode === 'tem' && temOf(p) && <button className="btn sm !h-6" data-testid="tem-skip" title="Không in lại tem kệ này (đổi giá / kệ lần sau sẽ lại vào danh sách)" onClick={() => onSkip(p.id)}>Bỏ qua</button>}
        {mode === 'tam' && p.st === 'tam' && <button className="btn sm !h-6" data-testid="tmp-pro" onClick={() => onPromote(p.id)}>Thành hàng bán…</button>}
        {p.cb && mgr && <button className="btn sm !h-6" data-testid="cb-ed-btn" title="Sửa thành phần, giá, đóng sẵn" onClick={() => onCb(p.id)}>Thành phần</button>}
        {p.cb?.pack && mgr && <><button className="btn sm !h-6" data-testid="cb-db" onClick={() => onCb(p.id, 'd')}>Đóng bộ</button><button className="btn sm !h-6" data-testid="cb-rb" onClick={() => onCb(p.id, 'r')}>Rã bộ</button></>}
        {p.st === 'cho' && <button className="btn sm !h-6" title="Duyệt hàng (cần giá vốn)" aria-label={'Duyệt ' + p.name} onClick={() => onApprove(p)}><Check /></button>}
        <button className="btn sm ghost !h-6 !px-1.5 ic" id={'qv_' + p.id} title="Xem nhanh (Alt+I)" aria-label={'Xem nhanh ' + p.name} aria-expanded={qv === p.id} onClick={() => setQv(qv === p.id ? null : p.id)}><Info /></button>
        <button className="btn sm ghost !h-6 !px-1.5 ic" title="Hồ sơ đầy đủ (Alt+E · nhấp đúp)" aria-label={'Mở hồ sơ ' + p.name} onClick={() => onOpen(p.id)}><Pencil /></button></td>,
    };
    for (const g of GR()) r['g:' + g] = <td data-l={'Giá ' + g} className="nr">{V ? <span className="text-muted text-[11.5px]">{gpTxt(p, g)}</span> : <Cell p={p} k={null} f={`g:${g}`} t="m" ch={ch} setCh={setCh} onEsc={esc} />}</td>;
    return r;
  };
  const vtd = (p: Product, k: string): Record<string, ReactNode> => ({
    nm: <td className="nm" data-l=""><span className="nmr pl-7 max-sm:pl-0">↳ <b>{vnE(p, k)}{alTxt(p, k) && <span className="font-normal text-muted" data-testid="al"> ({alTxt(p, k)})</span>}</b><span className="sub">{skuE(p, k)}{!p.variants!.stock[k] && !p.variants!.price[k] ? ' · rỗng' : ''}</span></span></td>,
    base: <td data-l="Giá lẻ" className="nr"><Cell p={p} k={k} f="base" t="m" ch={ch} setCh={setCh} onEsc={esc} /></td>,
    von: <td data-l="Vốn" className="nr">{vonCell(p, k)}</td>,
    lai: <td data-l="Lãi %" className="nr text-[11.5px] text-muted">{p.variants!.price[k] ? laiTxt(p, k) : '—'}</td>,
    stock: <td data-l="Tồn" className="nr"><Cell p={p} k={k} f="stock" t="n" ch={ch} setCh={setCh} onEsc={esc} /></td>,
    /* VAR-09: ô trống = mức chung (chữ mờ "chung 10"), 0 = loại này không theo dõi */
    min: <td data-l="Tối thiểu" className={`nr ${lowV(p, k) ? 'lowc' : ''}`}><span className="cw"><Cell p={p} k={k} f="min" t="n" ch={ch} setCh={setCh} onEsc={esc} />{lowV(p, k) && <b data-testid="low" aria-label="dưới tồn tối thiểu">↓</b>}</span></td>,
    kt: <td data-l="Kích thước" className="kc"><span className="cw"><Cell p={p} k={k} f="sz" t="t" ch={ch} setCh={setCh} onEsc={esc} /><SzFlag p={p} k={k} /></span></td>,
  });
  return (
    <div className={`qtw ${dens === 'gon' ? 'dense' : ''}`}>
      <table className="qt" id="sp-t" data-testid="sp-t" onDoubleClick={(e) => { if ((e.target as HTMLElement).closest('input,button')) return; const tr = (e.target as HTMLElement).closest('tr[data-id]') as HTMLElement | null; if (tr) onOpen(tr.dataset.id!); }}>
        <thead><tr>{cs.map((c) => c === 'nm'
          ? <th key={c}><span className="nmr"><input type="checkbox" aria-label="Chọn tất cả trong danh sách" checked={allOn} onChange={(e) => setPick(Object.fromEntries(list.map((p) => [p.id, e.target.checked])))} /> Hàng <span className="text-muted font-normal">(tên sửa tại chỗ)</span></span></th>
          : <th key={c} className={NR.has(c) || c.startsWith('g:') ? 'nr' : ''} title={c === 'bh' ? 'Bảo hành: gõ 12 (tháng) · 7n (ngày) · 1 năm · k = không · trống = theo nhóm' : c === 'lai' ? '(giá lẻ − vốn) ÷ vốn' : undefined}>{c === 'kt' ? <button className="btn sm ghost !h-6 !px-1" id="sort-sz" aria-label={'Sắp xếp theo kích thước' + (szs ? (szs === 1 ? ', đang tăng dần' : ', đang giảm dần') : '')} title="Sắp xếp theo số thứ nhất rồi thứ hai…; chưa có kích thước luôn cuối" onClick={onSzs}>Kích thước {szs === 1 ? '↑' : szs === -1 ? '↓' : '↕'}</button> : CHD[c] ?? 'Giá ' + c.slice(2)}{c === 'kt' && <span className="font-normal text-muted"> (không in)</span>}{c === 'stock' && <Pencil className="inline size-3 ml-0.5" aria-label="sửa được" />}</th>)}</tr></thead>
        <tbody>
          {list.slice(0, grow.n).map((p) => { const a = td(p); return <Fragment key={p.id}>
            <tr data-id={p.id} className={p.id === cur ? 'on' : ''}>{cs.map((c) => <Fragment key={c}>{a[c]}</Fragment>)}</tr>
            {p.variants && (exp[p.id] ? vkeys(p) : vHits(q, p) ?? []).map((k) => { const b = vtd(p, k); return <tr key={k} className="vc" data-id={p.id} data-vid={k}>{cs.map((c) => <Fragment key={c}>{b[c] ?? <td />}</Fragment>)}</tr>; })}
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
  const [tb, setTb] = useState(0), [mode, setMode] = useState<'gia' | 'von'>('gia');
  const V = p.variants, mu = p.units[0].n, fl = flagsOf(p), gs = pGroups(p), cd = cmOf(p) === 'cd';
  const kv = (k: string, v: ReactNode) => <div><span className="block text-[11px] font-bold text-muted">{k}</span>{v}</div>;
  const war = effWar(p), wr = warParse(war);
  return <div className="whitespace-normal">
    <div className="flex flex-wrap items-center gap-2 mb-1.5"><b>{p.name}</b><span className="text-muted text-[11.5px]">{p.code} · {pathOf(p.cat)}</span>
      {fl.length > 0 && <span className="tag warn" data-testid="qv-flags">Cần làm: {fl.join(' · ')}</span>}<span className="flex-1" />
      <button className="btn sm" onClick={() => onOpen(p.id)}><Pencil />Hồ sơ · Alt+E</button><button className="btn sm ghost" onClick={onClose}>✕ Đóng · Esc</button></div>
    <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-x-4 gap-y-1.5 text-[12.5px]" data-testid="qv-body">
      {kv('Thông tin', <>Mã số: <span className="num" data-testid="qv-no">{p.no || '—'}</span><br />Mã vạch: <span className="num">{V ? `${(p.bars ?? []).length} mã (theo loại)` : barsOf(p, '').map((b) => b.c).join(' · ') || '—'}</span><br />Thông số: {p.spec || '—'}<br />Hãng: {p.brand || '—'}{p.line ? ' · dòng ' + p.line : ''}<br />Kệ: {p.shelf || '—'}</>)}
      {kv('Đơn vị quy đổi', <>{p.units.map((u, i) => <div key={i}>{i ? `${u.n} = ${u.f} ${mu}` + (V ? (u.disc ? ` · giảm ${u.disc}%` : '') : `: ${fmt(u.fixed || r100(p.base * u.f))}đ${u.fixed ? '' : ' (tự tính)'}`) : `${mu} (chính)`}</div>)}<span className="text-muted text-[11.5px]">Bán mặc định: {p.saleUnit} · mua: {p.buyUnit}</span></>)}
      {kv('Giá theo nhóm (ITM-17)', <>{gs.length ? gs.map((g) => <div key={g}>{g}: {gpTxt(p, g)}</div>) : <>Chỉ giá lẻ <span className="text-muted">(nhóm khác mua giá lẻ)</span></>}{!V && <div>Giá sàn: {p.floor ? fmt(p.floor) : '—'}</div>}<div>Bậc thang: {tierN(p.tiers) ? tierN(p.tiers) + ' bậc' : 'không'}</div></>)}
      {kv('Bảo hành · serial', <>{wr.k === 'val' ? wr.text : wr.k === 'none' ? 'Không bảo hành' : war}{p.warrantyOwn ? '' : <span className="text-muted"> (theo nhóm)</span>}<br />Serial: {p.ser ? 'có' : 'không'}<br />Cắt lẻ: {p.cut ? `cuộn ${p.cut.roll} m` : 'không'}</>)}
      {kv('Tồn · vốn', <>Tồn {stockSum(p)} {mu}{p.min ? ' · tối thiểu ' + p.min : ''}<br />Vốn: {vonTxt(p)} <CTag cd={cd} /><br />Lãi: {laiTxt(p)}</>)}
      {p.cb && kv('Thành phần combo', <div data-testid="qv-kids">{p.cb.items.map((k, i) => <div key={i}>{kidTxt(k)}</div>)}</div>)}
      {!p.cb && inCombos(p.id).length > 0 && kv('Thuộc combo', <CbIn pid={p.id} />)}
    </div>
    {V && (() => {
      const A = V.attrs, tabs = A[2] ? A[2].values : [null], t = tabs[Math.min(tb, tabs.length - 1)], rows = A[0].values, cols = A[1] ? A[1].values : [null], ks = vkeys(p);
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
      <button className="btn pri min-w-[200px]" id="ch-save" onClick={onSave}>LƯU · Ctrl+Enter</button>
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
  const apply = () => {
    const snap: [typeof rows[0], number][] = [];
    rows.forEach((r, i) => { if (off[i]) return; const o = r.k ? r.p.variants!.price[r.k] : r.p.base, v = bkNew(r, bk); if (v === o) return; snap.push([r, o]); if (r.k) r.p.variants!.price[r.k] = v; else r.p.base = v; });
    onClose(); undo(`Đã áp giá mới cho ${snap.length} dòng`, () => snap.forEach(([r, o]) => { if (r.k) r.p.variants!.price[r.k] = o; else r.p.base = o; }));
  };
  return <Modal size="lg" title={`Đổi giá lẻ · ${ids.length} hàng đã chọn (${rows.length} dòng kể cả loại)`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="bk-go" disabled={!on.length} onClick={apply}>ÁP GIÁ MỚI {on.length} DÒNG</button></>}>
    <div className="flex flex-wrap items-center gap-1.5">
      <Seg id="bk-how" opts={[['pct', 'Tăng/giảm %'], ['vnd', 'Tăng/giảm đ'], ['mg', 'Theo vốn: lãi %']]} value={bk.how} onPick={(how) => setBk({ ...bk, how })} />
      <input className="fld !w-24 text-right" id="bk-val" autoFocus inputMode="decimal" aria-label="Mức đổi" placeholder={bk.how === 'vnd' ? '+2000' : bk.how === 'pct' ? '+5' : '30'} value={bk.val} onChange={(e) => setBk({ ...bk, val: e.target.value })} />
      <span className="text-[11.5px] text-muted">Làm tròn</span>
      <Seg id="bk-rnd" opts={[['100', '100'], ['500', '500'], ['1000', '1.000']]} value={String(bk.rnd) as '100'} onPick={(v) => setBk({ ...bk, rnd: +v })} />
    </div>
    <table className="w-full text-[12.5px] border-collapse mt-2" data-testid="bk-rows"><thead><tr className="border-b border-line"><Th /><Th>Hàng / loại</Th><Th r>Vốn</Th><Th r>Giá lẻ cũ → mới</Th><Th r>Lãi cũ → mới</Th></tr></thead>
      <tbody>{rows.map((r, i) => { const o = r.k ? r.p.variants!.price[r.k] : r.p.base, n = bkNew(r, bk), c = costOf(r.p, r.k), m = (x: number) => (x ? Math.round(((x - c) * 100) / x) : 0), chg = n !== o;
        return <tr key={i} className={`border-b border-line ${chg ? '' : 'text-muted'}`}><td><input type="checkbox" aria-label={'Áp cho ' + r.n} checked={!off[i]} onChange={(e) => setOff({ ...off, [i]: !e.target.checked })} /></td><td>{r.n}</td><td className="text-right num">{c ? cf(c) : '—'}</td>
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
  return <Modal size="lg" title={`Giá nhóm · ${rows.length} hàng đã chọn`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="bg-go" disabled={!n} onClick={apply}>ÁP CHO {n} HÀNG</button></>}>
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
  return <Modal size="sm" title={`Chuyển ${ids.length} hàng sang nhóm`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" disabled={!to} onClick={go}>CHUYỂN</button></>}>
    <label className="lbl" htmlFor="mv-cat">Nhóm lá (gõ tìm)</label>
    <Combo id="mv-cat" label="Nhóm đích" type="cat" items={leafItems} value={to} onPick={setTo} />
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
  return <Modal size="lg" title={`Đặt bảo hành · ${rows.length} hàng đã chọn`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="wb-go" disabled={bad || !n} onClick={apply}>{bad ? 'GÕ LẠI THỜI HẠN' : `ÁP CHO ${n} HÀNG`}</button></>}>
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
  return <Modal size="lg" title={`Đổi cách tính vốn · ${rows.length} hàng`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="cmb-go" onClick={apply}>ÁP</button></>}>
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
  const [v, setV] = useState(''), n = +v.replace(',', '.'), bad = v.trim() === '' || Number.isNaN(n) || n < 0;
  const apply = () => {
    if (bad) return;
    const ps = ids.map(P).filter((p): p is Product => !!p), old = ps.map((p) => p.min);
    ps.forEach((p) => { p.min = n; });
    onClose(); undo(`Đã đặt tối thiểu ${v} cho ${ps.length} hàng`, () => ps.forEach((p, i) => { p.min = old[i]; }));
  };
  return <Modal size="sm" title={`Tồn tối thiểu · ${ids.length} hàng`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="mn-go" disabled={bad} onClick={apply}>ÁP</button></>}>
    <label className="lbl" htmlFor="mn-v">Mức tối thiểu (theo đơn vị chính; 0 = không theo dõi)</label>
    <input className="fld" id="mn-v" autoFocus inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) apply(); }} />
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
  return <Modal title="Nhóm giá" onClose={onClose}>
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
