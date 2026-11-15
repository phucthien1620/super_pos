/* Hồ sơ hàng (ITM-04) · Hồ sơ v3 (DUYỆT WIREFRAME Hàng hoá · Hồ sơ v3, docs/wireframes/hang-hoa-ho-so-v3.html, 2026-10-18):
   2 cột cho MỌI hàng — trái = hàng là gì (ảnh chính + 2 ảnh nhỏ, tên, mã, nhóm, hãng, dòng hàng, tên phụ / thông số / kệ, bảo hành, serial);
   phải = giá · kho + Bán lẻ (cắt lẻ · lượng nhỏ) + Đi kèm — HH-8 (hàng thường: khối Giá · kho của chính hàng + "+ Thêm loại"; nhiều loại: dòng Chung + danh sách loại, chi tiết ▸ = cùng khối Giá · kho).
   Thanh trên cùng + tiêu đề bảng loại đứng yên khi cuộn; cỡ điện thoại 2 tab. Sửa trên bản sao, Lưu mới ghi vào kho hàng dùng chung. */
import { inCombos, kidTxt } from '../lib/combo';
import { CbIn } from './ComboBox';
import { kApply, kErr, khOf, kOffAll, kSort } from '../lib/khung';
import { ArrowLeft, Copy } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { products } from '../data/mock';
import {
  defCat, adjStock, allLines, autoCode, brands, codeSugsOf, usedCodes, catOf, cmOf, def, dupOf, flagsOf, HH, inherit, isLeaf, laiTxt, leafItems, money, noCost, P,
  parseStk, presetOf, priceTxt, qConv, qf, REASONS, ROLES, sameWar, ST, stockSum, syncVals, toCd, uniq, unitItems, vkeys, vnE, vonTxt, type Filt,
} from '../lib/items';
import { costOf, fmt, lastOf, over, pkey, r100, skuOf, unitsOf } from '../lib/pricing';
import type { ChF, Product, Role } from '../lib/types';
import { warParse } from '../lib/war';
import { Combo, Radios, Seg } from '../ui/Combo';
import { cf } from '../lib/cc';
import { CostIn, CTag } from './cells';
import { TemModal } from './TemModal';
import { WarBox } from './WarBox';
import { SzIn } from './SzTools';
import { nowTxt } from '../lib/merge';
import { SmallSec } from './SmallBox';
import { AskLoai, useAsk } from './MergeBox';
import { DecIn, Item, Items, ovE, PriceBlock, Row, tidy } from './PriceBlock';
import { ChgModal, chung, ChungModal, DescCells, TCell, TierModal, uSwitch, varChanges, VarList } from './VarBox';
import { MultiModal, SplitModal } from './SplitBox';
import { undoSplit } from '../lib/split';
import { smallOf } from '../lib/small';
import { CutBox } from './CutBox';
import { MOCK } from '../lib/api';
import { saved } from '../lib/sync';
import { barOwner, headOf, issue, noNext, noOf } from '../lib/bars';
import { BarEd } from './BarBox';
import { GdLine, KeList } from './KeBox';
import { Gallery } from './Gallery';
import { KemSec } from './KemBox';

type E = Product;
export const blank = (): E => ({ id: '', code: '', name: '', alias: '', spec: '', cat: '', barcode: '', brand: '', line: '', base: 0, floor: 0, stock: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái',
  warranty: 'Không', warrantyOwn: false, costR: 0, lastR: 0, quoteR: 0, quoteNcc: '—', costAt: '—', lastAt: '—', lastNcc: '', st: 'ban', min: 0, costMode: '', imgs: [], cut: null, ser: false, shelf: '', gp: {}, bars: [] });
const CMN = { bq: 'Bình quân', cd: 'Cố định' } as const;
/* H-1: danh sách ảnh (đầu = ảnh chính); dữ liệu giả lưu số ảnh */
const sj = (E: E) => JSON.stringify({ ...E, imgs: 0 }); /* HH-7: ảnh lưu ngay bằng lệnh riêng → không tính là thay đổi chưa lưu */
/* H10 + H11: hồ sơ Thêm hàng mới có LƯU & THÊM MỚI · LƯU & TẠO BẢN SAO (Ctrl+Shift+Enter). HB = các hàng đã thêm trong lượt này */
const HB: { id: string; name: string }[] = [];
let chain: { cat: string; copy: boolean } | null = null;
const Fld = ({ id, lb, children }: { id?: string; lb: ReactNode; children: ReactNode }) => <div className="min-w-0"><label className="lbl truncate" htmlFor={id}>{lb}</label>{children}</div>;

/* KH: mở hồ sơ kèm loại khách hỏi (k) / hàng mới từ món khách hỏi (name, ask) — ItemsPage đặt trước khi mở */
export const edPre: { v: { k?: string; name?: string; ask?: string } | null } = { v: null };
export function ItemEditor({ id, from, sec, role, toast, undo, f, onLeave, onOpen }: {
  id: string | null; from?: string; sec?: string; role: Role; toast: (t: string) => void; undo: (t: string, fn: () => void) => void; f: Filt;
  onLeave: (id: string | null, saved?: string) => void; onOpen: (id: string | null, from?: string) => void; goTab: (t: string) => void;
}) {
  const [tem, setTem] = useState(false); /* H2 In tem từ hồ sơ */
  const [pre0] = useState(() => { const x = edPre.v; edPre.v = null; return x; }); /* KH: mở từ Cần mua › Khách hỏi */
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
    if (pre0?.k && e.variants && e.variants.stock[pre0.k] === undefined) { e.variants.stock[pre0.k] = 0; syncVals(e); } /* KH: loại khách hỏi → thêm sẵn, gõ giá lẻ rồi lưu */
    if (!id && pre0?.name) { e.name = pre0.name; e.ask = pre0.ask; } /* KH: hàng mới từ món khách hỏi → máy chủ nối khi lưu */
    return e;
  });
  const orig = useRef(id ? structuredClone(P(id)!) : null).current, snap = useRef(sj(E)), warned = useRef(false);
  const [, tick] = useState(0), up = () => tick((n) => n + 1);
  /* tồn gõ trong hồ sơ (chuỗi thô, đọc theo đơn vị khi lưu) + lý do phiếu điều chỉnh */
  const [stk, setStk] = useState(''), [vstk, setVstk] = useState<Record<string, string>>({}), [why, setWhy] = useState(REASONS[0]);
  const [tierK, setTierK] = useState<string | null | undefined>(undefined), [chgOn, setChgOn] = useState(false), [chOn, setChOn] = useState(false), [tab, setTab] = useState<'hang' | 'gia'>(pre0?.k ? 'gia' : 'hang');
  const [werr, setWerr] = useState(false), [err, setErr] = useState(''), [smOpen, setSmOpen] = useState(E.small != null), [split, setSplit] = useState<string[] | null>(null), [mOn, setMOn] = useState(false);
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
  const save = (mode?: 'new' | 'copy') => {
    const er: string[] = [];
    if (!E.name.trim()) er.push('nhập tên hàng');
    if (werr) er.push('bảo hành gõ sai (VD 12, 7n, 1 năm, k)');
    if (!E.cat || !catOf(E.cat) || !isLeaf(catOf(E.cat)!.c)) er.push('chọn nhóm lá');
    if (E.units.some((u, i) => !String(u.n).trim() || (i && !(u.f > 0) && !V))) er.push('đơn vị phụ cần tên và hệ số > 0');
    if (uniq(E.units.map((u) => String(u.n).trim())).length !== E.units.length) er.push('tên đơn vị bị trùng');
    if ((E.cut || smallOf(E).length) && E.units.some((u) => u.f > 0 && u.f < 1)) er.push(`${E.cut ? 'hàng cắt lẻ' : 'hàng bán lượng nhỏ'} cần đơn vị đầu tiên là đơn vị bán nhỏ nhất (VD mét), đơn vị khác hệ số ≥ 1 (VD 1 kg = 5 m)`); /* CL-A */
    if (V) {
      /* Hồ sơ v3: bắt buộc chỉ còn giá lẻ + hệ số đơn vị mua (không có thì POS / phiếu nhập không tính được); thông tin riêng khác để trống được */
      if (!V.attrs.length || !Object.keys(V.stock).length) er.push('hàng nhiều loại: thêm thuộc tính và giá trị');
      const np = vkeys(E).filter((k) => !V.price[k]); if (np.length) er.push(`${np.length} loại thiếu giá lẻ: ${np.slice(0, 4).map((k) => vnE(E, k)).join(', ')}`);
      const bu0 = (k: string) => (chung(E, 'u') ? E.buyUnit : V.ov?.[k]?.bu ?? E.units[0].n); /* U-2: đơn vị mua mặc định của loại */
      { const miss = vkeys(E).filter((k) => bu0(k) !== E.units[0].n && !unitsOf(E, k).some((u) => u.n === bu0(k))); if (miss.length) er.push(`${miss.length} loại chưa có hệ số đơn vị mua "${bu0(miss[0])}": ${miss.slice(0, 4).map((k) => vnE(E, k)).join(', ')}`); }
    }
    const code = (E.code || '').trim() || autoCode(E.name, E.brand, E.id);
    if (products.some((p) => p.id !== E.id && p.code === code)) er.push(`mã SP ${code} đã có`);
    for (const b of E.bars ?? []) { const o = b.src !== 'auto' && barOwner(products, b.c, E.id); if (o) er.push(`mã vạch ${b.c} đã thuộc ${o.p.name}`); }
    const SL = stkL();
    if (SL.err) er.push('tồn ' + SL.err);
    if (SL.lines.length && !isNew && !why.trim()) er.push('chọn lý do chỉnh tồn');
    if (er.length) { setErr(er.join(' · ')); return; }
    /* O-2: Khung & giá còn loại chưa áp → hỏi; Huỷ = chỉ lưu khung (pend: máy chủ không tự áp, thanh ● chưa áp còn đó) */
    { const kh = V && khOf(E), n = kh && kh.rows.length && !kErr(kh.rows).length ? kOffAll(E) : 0;
      if (kh && n) { if (confirm(`Khung & giá còn ${n} loại chưa áp.\nOK = áp luôn rồi lưu · Huỷ = chỉ lưu khung, chưa áp`)) kApply(E, false); else kh.pend = true; } else if (kh) delete kh.pend; }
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
      E.id = 'p' + Date.now(); products.push(MOCK ? E : structuredClone(E)); /* bản thật: danh sách giữ bản sao, máy chủ từ chối thì hồ sơ còn nguyên E */
      if (MOCK) issue(E, products); /* H7 / H8: bản thật máy chủ cấp Mã số + mã tự sinh khi lưu */
      if (SL.lines.length) { no = 'ĐC-' + String(HH.adj.length + 1).padStart(4, '0'); HH.adj.push({ no, at: new Date().toISOString(), by, why: 'Tồn khi tạo hàng', lines: SL.lines.map((l) => ({ n: E.name + (l.k ? ' ' + vnE(E, l.k) : ''), o: 0, v: l.v })) }); }
    } else {
      /* giữ tồn đang có (bán / nhập trong lúc mở hồ sơ), không ghi đè bằng bản chụp lúc mở */
      const live = P(E.id)!;
      E.stock = live.stock;
      if (V && live.variants) for (const k of Object.keys(V.stock)) if (live.variants.stock[k] !== undefined) V.stock[k] = live.variants.stock[k];
      products[products.findIndex((p) => p.id === E.id)] = MOCK ? E : structuredClone(E);
      if (MOCK) issue(E, products);
      no = adjStock(SL.lines.map((l) => ({ pid: E.id, vid: l.k || null, v: l.v })), why.trim(), by);
    }
    const vd = isNew && V ? SL.lines.filter((l) => l.k && l.v > 0 && (V.ov?.[l.k]?.cm ?? cmOf(E)) !== 'cd' && V.cost?.[l.k]).length : 0;
    const nt = no ? ` · phiếu điều chỉnh${isNew && !MOCK ? '' : ' ' + no} (${SL.lines.length} dòng tồn · ${isNew ? 'Tồn khi tạo hàng' : why.trim()}${vd ? ` · vốn đầu ${vd} loại` : ''})` : ''; /* bản thật: số phiếu của hàng mới do máy chủ cấp khi gửi */
    const done = () => {
      toast(isNew ? `Đã thêm ${E.name} (${E.code})${nt}` : `Đã lưu ${E.name}${chg.length ? ` (${chg.length} thay đổi)` : ''}${nt}`);
      if (mode && isNew) { HB.push({ id: E.id, name: E.name }); chain = { cat: E.cat, copy: mode === 'copy' }; onOpen(null, mode === 'copy' ? E.id : undefined); return; }
      onLeave(null, E.id);
    };
    if (MOCK) { done(); return; }
    setErr('Đang lưu lên máy chủ…');
    void saved(E.id).then((m) => { if (m) setErr(`Máy chủ chưa lưu: ${m}. Dữ liệu vẫn giữ trong hồ sơ: sửa rồi Lưu lại (Ctrl+Enter).`); else done(); });
  };
  /* Esc = về danh sách (ô chọn / popup đang mở xử lý Esc trước); Ctrl+Enter = Lưu; Alt+A = thêm thuộc tính / thêm loại */
  const hk = useRef<(e: globalThis.KeyboardEvent) => void>(() => {});
  hk.current = (e) => {
    if (e.defaultPrevented || document.querySelector('[data-modal]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); save(e.shiftKey && isNew ? 'copy' : undefined); return; }
    if (e.altKey && (e.key === 'a' || e.key === 'A')) { e.preventDefault(); if (V) { setTab('gia'); setTimeout(() => document.getElementById('a-new')?.focus()); } else toggleVar(true); return; }
    if (e.key === 'Escape') { e.preventDefault(); leave(); }
  };
  const hdr = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: globalThis.KeyboardEvent) => hk.current(e);
    document.addEventListener('keydown', k);
    setTimeout(() => {
      if (sec?.startsWith('loai:')) setTab('gia');
      else if (sec && sec !== 'tt') { setTab('gia'); document.getElementById('s-' + sec)?.scrollIntoView(); }
      else { const n = document.getElementById('e-name') as HTMLInputElement | null; n?.focus(); n?.select(); }
    }, 20);
    return () => document.removeEventListener('keydown', k);
  }, []);
  /* cỡ điện thoại: hàng tab đứng yên ngay dưới thanh trên cùng */
  useEffect(() => { const h = hdr.current; if (h) h.parentElement!.style.setProperty('--edh', h.offsetHeight + 'px'); });

  const set = <K extends keyof E,>(k: K, v: E[K]) => { E[k] = v; up(); };
  const txt = (fid: string, lb: string, k: 'name' | 'alias' | 'spec' | 'shelf' | 'code' | 'barcode', ph = '') =>
    <Fld id={fid} lb={lb}><input className="fld" id={fid} value={String(E[k] ?? '')} placeholder={ph} onChange={(e) => set(k, e.target.value)} /></Fld>;
  const dup = dupOf(E.name, E.id), ask = useAsk(id ? '' : E.name); /* G3: chỉ khi tạo hàng mới */
  /* Lát 0 · 0-4: Mã SP gợi nhớ ≤ 8 ký tự theo tên + thương hiệu; ↓ ở ô trống nhận gợi ý đầu; mã đã có → báo + gợi ý khác */
  const cv = (E.code || '').trim(), sugs = codeSugsOf(E.name, E.brand, E.id), taken = !!cv && usedCodes(E.id).includes(cv);
  const codeFld = <Fld id="e-code" lb="Mã SP gợi nhớ">
    <input className={`fld ${taken ? 'bad' : ''}`} id="e-code" value={E.code ?? ''} placeholder={sugs[0] ?? 'tự sinh'} aria-invalid={taken} aria-describedby="e-csug"
      onChange={(e) => set('code', e.target.value)} onKeyDown={(e) => { if (e.key === 'ArrowDown' && !cv && sugs[0]) { e.preventDefault(); set('code', sugs[0]); } }} />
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
  const kho = (k: string | null, pf: string) => {
    const N = k == null, cur = N ? E.stock : V!.stock[k!] ?? 0, s = N ? stk : vstk[k!] ?? '', x = parseStk(E, s), sid = N ? 'e-stk' : pf + 'st';
    const pv = !x ? (isNew ? 'Để trống = tồn 0.' : 'Để trống = không đổi.') : 'err' in x ? <b className="text-danger">⚠ {x.err}</b>
      : <>→ <b className="text-fg">{qf(x.v)} {mu}</b>{qConv(E, x.v) && ` (${qConv(E, x.v)})`}{!isNew && x.v !== cur && <b className="text-fg"> ({x.v > cur ? '+' : '−'}{qf(Math.abs(Math.round((x.v - cur) * 1000) / 1000))})</b>} · lưu thành phiếu điều chỉnh.</>;
    const vcm = N ? cmOf(E) : (V!.ov?.[k!]?.cm ?? cmOf(E)), lg = HH.clog.filter((c) => c.pid === E.id && (N || c.k === k)).slice(-1)[0];
    return <>
      {N && <Row lb="Mã" tid="e-ma"><Items>
        <Item k="Mã số"><b className="num" data-testid="e-no" title="H7: máy cấp, không sửa · dùng cho Excel, tem nội bộ, quét ở POS">{E.no || <span className="font-normal text-muted">cấp khi lưu: {noNext()}</span>}</b></Item>
        <Item k={<label htmlFor="e-st">Trạng thái</label>}><select className="fld !h-8 !w-auto" id="e-st" value={E.st ?? 'ban'} onChange={(e) => set('st', e.target.value as E['st'])}>{Object.entries(ST).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Item>
        {!isNew && !E.cb && inCombos(E.id).length > 0 && <Item k="Thuộc combo"><div className="min-w-0"><CbIn pid={E.id} />
          {(E.st === 'ngung' || E.st === 'luu') && <div className="alert warn mt-1" data-testid="e-cb-warn">Đang nằm trong {inCombos(E.id).length} combo: {inCombos(E.id).map((b) => b.name).join(', ')}. Các combo này sẽ mang nhãn ⚠ thành phần ngừng bán.</div>}</div></Item>}
        {!E.svc && !E.cb && <Item k={<label htmlFor="e-sug">Dịch vụ gợi ý</label>}>{/* HH-5b b2: POS hiện nút ＋ dịch vụ này trên dòng hàng (không tự thêm) */}
          <select className="fld !h-8 !w-auto max-w-[220px]" id="e-sug" value={E.sug ?? ''} onChange={(e) => set('sug', e.target.value)} /* '' = bỏ (gửi lên để máy chủ xoá) */>
            <option value="">— không</option>{products.filter((p) => p.svc && p.st !== 'luu').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Item>}
        {E.cb && <Item k="Thành phần combo"><div className="min-w-0 text-[12.5px]" data-testid="e-kids">{E.cb.items.map((k, i) => <div key={i} className="truncate">{kidTxt(k)}</div>)}<span className="text-[11.5px] text-muted">Sửa ở Hàng hoá › nút Thành phần</span></div></Item>}
      </Items><BarEd E={E} k="" pf="e-" up={up} /></Row>}
      {E.svc ? <Row lb="Dịch vụ" tid="e-svc"><Items>{/* HH-5b: dịch vụ không tồn; vốn = trả đối tác ngoài mặc định (nhân viên làm = 0) */}
        <Item k="Kiểu hàng"><b>Dịch vụ (không tồn)</b>{!E.base && <span className="tag ml-1">gõ giá ở POS</span>}</Item>
        {role !== 'nv' && <Item k={<label htmlFor="e-svc-pay">Trả đối tác ngoài (mặc định)</label>}><CostIn className="fld !h-8 !w-28 text-right" id="e-svc-pay" placeholder="0" v={E.costFix ?? null} onV={(v) => set('costFix', v)} />/{mu}</Item>}
      </Items><div className="text-[11px] text-muted mt-1">Không vào Mua hàng / Cần mua / Kiểm kho. Đưa vào combo bán kèm được. Giá lẻ 0 = gõ nội dung (ghi chú) và giá trên dòng POS.</div></Row>
      : <Row lb="Kho" tid={N ? 'e-kho' : pf + 'kho'}><Items>
        <Item k={<label htmlFor={sid}>Tồn ({mu}) · đang {qf(cur)}{qConv(E, cur) && ` (${qConv(E, cur)})`}</label>}>
          <input className="fld !h-8 !w-32" id={sid} autoComplete="off" placeholder={isNew ? '0' : 'trống = không đổi'} value={s} readOnly={N && !!E.cut && (isNew || role !== 'nv')}
            title={N && E.cut ? (isNew ? 'Hàng cắt lẻ: tồn tự tính = cuộn nguyên × dài cuộn + đoạn dở (mục Hàng cắt lẻ)' : 'Hàng cắt lẻ: sửa tồn ở Sửa đoạn dở (mục Hàng cắt lẻ)') : undefined}
            onChange={(e) => { if (N) setStk(e.target.value); else { const n = { ...vstk }; if (e.target.value.trim()) n[k!] = e.target.value; else delete n[k!]; setVstk(n); } }} />
          {!isNew && <a className="text-[11.5px] underline whitespace-nowrap cursor-pointer" data-testid="e-tk" target="_blank" rel="noopener" title="Mở Thẻ kho ở tab mới (hộp này giữ nguyên chữ đang gõ)" href={`#/kho?tk=${encodeURIComponent(E.id)}${k ? '&vid=' + encodeURIComponent(k) : ''}`}>Thẻ kho ›</a>}</Item>
        {!isNew && (N || (SL.lines.length > 0 && vstk[k!] != null)) && <Item k={<label htmlFor={N ? 'e-why' : pf + 'why'}>Lý do</label>}><Combo id={N ? 'e-why' : pf + 'why'} label="Lý do chỉnh tồn" type="why" create free wrap="w-44" items={() => REASONS.map((r) => ({ v: r, t: r }))} value={why} onPick={setWhy} /></Item>}
        <Item k={<label htmlFor={N ? 'e-min' : pf + 'min'}>Tối thiểu</label>}>{N ? <DecIn className="fld !h-8 !w-20 text-right" id="e-min" v={E.min || null} set={(x) => set('min', x ?? 0)} /> : <TCell E={E} k={k!} f="min" id={pf + 'min'} up={up} />}</Item>
        <Item k="Vốn" tid={N ? 'e-cost' : pf + 'von'}>{N ? cmSeg : <select className="fld !h-8 !w-auto" id={pf + 'cc'} aria-label={'Cách tính vốn ' + vnE(E, k!)} value={V!.ov?.[k!]?.cm ?? ''} onChange={(e) => { const w = ovE(E, k!); if (e.target.value) w.cm = e.target.value as 'bq' | 'cd'; else delete w.cm; tidy(E, k!); up(); }}>
          <option value="">{chung(E, 'cm') ? `chung (${CMN[cmOf(E)]})` : `theo hàng (${CMN[cmOf(E)]})`}</option>
          {(['bq', 'cd'] as const).filter((x) => x !== cmOf(E) || x === V!.ov?.[k!]?.cm).map((x) => <option key={x} value={x}>● {x === 'bq' ? 'bình quân' : 'cố định'}</option>)}</select>} {/* bỏ lựa chọn trùng cách tính đang kế thừa */}
          {vcm === 'cd' ? <><CTag cd /><CostIn className="fld !h-8 !w-28 text-right" id={N ? 'e-cost' : pf + 'cost'} placeholder="chưa có" v={N ? (E.costFix != null ? E.costFix : nc ? null : costOf(E, null)) : V!.cost?.[k!] ?? null}
            onV={(v) => { if (N) set('costFix', v); else { V!.cost ??= {}; if (v) V!.cost[k!] = v; else delete V!.cost[k!]; up(); } }} />/{mu}</>
            : N && isNew ? <><CTag cd={false} /><CostIn className="fld !h-8 !w-28 text-right" id="e-cost0" aria-label="Vốn đầu" placeholder="vốn đầu" v={E.cost0 ?? null} onV={(v) => set('cost0', v || null)} />/{mu}</> /* vốn đầu: hàng mới BQ, đi kèm tồn khi tạo */
            : <><CTag cd={false} /><b>{nc ? 'chưa có' : cf(costOf(E, k)) + '/' + mu}</b></>}</Item>
      </Items>
        <div className="text-[11px] text-muted mt-1" id={N ? 'e-stk-pv' : pf + 'st-pv'} data-testid={N ? 'e-stk-pv' : undefined} aria-live="polite">{pv}</div>
        <div className="text-[11px] text-muted">{vcm === 'cd' ? `Vốn cố định: sửa tay, có nhật ký${lg ? ` · gần nhất ${lg.at} · ${lg.by} · ${cf(lg.o)} → ${cf(lg.v)}` : ''}` : N && isNew ? 'Vốn bình quân: vốn đầu tính cho tồn gõ lúc tạo (trống = chờ phiếu nhập đầu tiên), sau đó máy tự tính từ phiếu nhập' : 'Vốn bình quân: máy tự tính từ phiếu nhập'}
          {N && <> · Lần nhập gần nhất: {E.lastAt || '—'}{E.lastNcc ? ' · ' + E.lastNcc : ''}{E.lastAt && (over.last[pkey(E.id, null)] != null || (E.lastR && E.base)) ? ' · ' + cf(lastOf(E, null)) : ''}</>}</div>
      </Row>}
    </>;
  };
  const detail = (k: string, i: number, pf: string) => <div className="flex flex-col" data-testid={'det-' + i}>
    <Row lb="Bảng giá" tid={pf + 'r-gia'}><PriceBlock E={E} k={k} pf={pf} up={up} toast={toast} onTier={() => setTierK(k)} onRmGroup={() => {}} onAddGroup={(g) => addGx(k, g)} /></Row>
    {kho(k, pf)}
    <Row lb="Riêng" tid={pf + 'desc'}><DescCells E={E} k={k} pf={pf} up={up} /></Row>
    <Row lb="Mã" tid={pf + 'r-ma'}><Items><Item k="Mã SP">{skuOf(E, k)}</Item><Item k="Mã số"><b className="num" data-testid={pf + 'no'}>{noOf(E, k) || <span className="font-normal text-muted">cấp khi lưu</span>}</b></Item><span className="flex-1" />
      {!isNew && orig?.variants?.stock[k] !== undefined && <button className="btn sm" id={pf + 'split'} onClick={() => setSplit([k])}>Tách ra hàng riêng…</button>}</Items>
      <BarEd E={E} k={k} pf={pf} up={up} /></Row>
  </div>;

  /* ---------- vẽ ---------- */
  /* HH-7: khung ảnh làm việc trên hàng trong danh sách (ảnh lưu ngay ở máy chủ), hồ sơ đang sửa nhận lại imgs */
  const live = isNew ? null : P(E.id) ?? null;
  const gal = <div className="mb-2"><Gallery p={live} mgr={role !== 'nv'} toast={toast} onChange={() => { E.imgs = live?.imgs; up(); }}
    extra={V && <label className="flex items-center gap-1 mt-1"><input type="checkbox" id="ch-img" checked={chung(E, 'img')} onChange={(e) => setCh('img', e.target.checked)} /> ảnh dùng chung cho mọi loại</label>} /></div>;
  const desc = (fk: 'alias' | 'spec' | 'shelf', lb: string, ph: string) => <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-2 items-center py-0.5" data-f={fk}>
    <label className="flex items-center gap-1.5 text-[12.5px]" htmlFor={'e-' + fk}>{V && <input type="checkbox" id={'ch-' + fk} aria-label={lb + ' dùng chung'} checked={chung(E, fk)} onChange={(e) => setCh(fk, e.target.checked)} />}{lb}</label>
    {!V || chung(E, fk) ? <input className="fld" id={'e-' + fk} list={fk === 'shelf' ? 'ke-list' : undefined} autoComplete="off" value={String(E[fk] ?? '')} placeholder={ph} onChange={(e) => set(fk, e.target.value)} /> : <span className="text-[11.5px] text-muted italic">mỗi loại tự điền (để trống được) · cột ở bảng loại</span>}</div>;
  const effW = E.warrantyOwn ? E.warranty : war.v, wr = warParse(effW), fl = flagsOf(E), nchg = varChanges(E, orig).length;
  const left = <section className="min-w-0" data-testid="c-left" aria-label="Hàng">
    <h3 className="text-[14px] font-bold mb-1.5">Hàng{V && <span className="text-[11.5px] text-muted font-normal"> · ☑ chung = mọi loại dùng, ô của loại hiện mờ · ☐ = mỗi loại tự điền (để trống được)</span>}</h3>
    {E.merged && (() => { const t = nowTxt(E.id), tp = E.merged.pid; return <div className="alert warn mb-1.5 flex flex-wrap items-center gap-2 text-[12.5px]" data-testid="e-merged">Lưu trữ · đã gộp vào <b>{t ?? tp}</b> ({E.merged.no})
      {t && <button className="btn sm" id="e-merged-open" onClick={() => onLeave(null, tp)}>Mở hàng đích</button>}</div>; })()}
    {gal}
    {txt('e-name', 'Tên hàng *', 'name', 'VD: Ống PVC Hoa Sen')}
    {ask.a && <AskLoai a={ask.a} unit={E.units[0]?.n} mgr onOwn={ask.own} onUse={() => onOpen(ask.a!.p.id)}
      onAdd={() => { edPre.v = { k: ask.a!.k }; onOpen(ask.a!.p.id); toast(`Đã thêm loại ${vnE(ask.a!.p, ask.a!.k)} vào ${ask.a!.p.name}: gõ giá lẻ (tab Giá) rồi lưu`); }} />}
    {!ask.a && dup && <div className="alert warn mt-1.5 !py-1 flex items-center gap-1.5 text-[12px]" data-testid="e-dup" title="Khác hàng thì cứ lưu (ITM-03)"><span className="min-w-0 truncate">⚠ Giống <b>{dup.p.name}</b> ({Math.round(dup.s * 100)}%) · có thể đã có hàng này</span>
      <button className="btn sm shrink-0" id="dup-open" onClick={() => onLeave(null, dup.p.id)}>Mở hàng cũ</button></div>}
    <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-2 mt-1.5">{codeFld}
      <Fld id="e-cat" lb="Nhóm hàng *"><Combo id="e-cat" label="Nhóm hàng" type="cat" items={leafItems} value={E.cat} onPick={(v) => set('cat', v)} /><div className="text-[11.5px] text-muted mt-0.5 min-h-5">chỉ chọn nhóm lá</div></Fld>
      {V && <><Fld id="e-st" lb="Trạng thái hàng"><select className="fld" id="e-st" value={E.st ?? 'ban'} onChange={(e) => set('st', e.target.value as E['st'])}>{Object.entries(ST).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Fld><div className="max-sm:hidden" /></>}
      <Fld id="e-brand" lb="Thương hiệu"><Combo id="e-brand" label="Thương hiệu" type="brand" create free items={() => brands().map((b) => ({ v: b, t: b }))} value={E.brand} onPick={(v) => set('brand', v)} /></Fld>
      <Fld id="e-line" lb="Dòng hàng"><Combo id="e-line" label="Dòng hàng" type="line" create free ph="không thuộc dòng nào" items={() => allLines().map((b) => ({ v: b, t: b }))} value={E.line ?? ''} onPick={(v) => set('line', v)} /></Fld>
      <div className="col-span-full text-[11.5px] text-muted -mt-1">Dòng hàng: gom các hãng cùng loại để so giá ở POS</div></div>
    <div className="mt-1.5" data-testid="e-desc">{desc('alias', 'Tên phụ', 'tên lóng, tìm được')}{desc('spec', 'Thông số', 'VD: dài 4 m')}{desc('shelf', 'Kệ', 'VD: Kệ A1')}
      <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-2 items-start py-0.5" data-f="sz"><label className="text-[12.5px] pt-1.5" htmlFor="e-sz">Kích thước{V && <span className="block text-[10.5px] text-muted">chung · loại riêng ở ▸</span>}</label>
        <SzIn id="e-sz" label="Kích thước (không in)" v={E.sz} cat={E.cat} onV={(v) => set('sz', v)} /></div></div>
    <div className="border border-line rounded-lg p-2 mt-2" data-testid="e-wsr"><span className="lbl">Bảo hành · serial</span>
      <WarBox id="e-war" value={E.warrantyOwn ? E.warranty : ''} inh={'Theo nhóm: ' + war.v} inhVal={war.v} onChange={setWar} />
      <div className="text-[11px] text-muted mt-0.5">12 = 12 tháng · 7n = 7 ngày · 1 năm · k = không</div>
      {(() => { const iw = inherit(E.cat || 'khac', 'warN'); /* DV-4 điều kiện BH riêng: theo nhóm / ghi riêng, in dưới tên món */
        return <div className="mt-1.5 flex flex-col gap-1" data-testid="e-wn"><span className="flex flex-wrap items-center gap-1.5"><span className="text-[12.5px]">Điều kiện BH riêng</span>
          <Radios label="Điều kiện BH riêng" at="data-wn" value={E.warNoteOwn ? '1' : '0'} opts={[['0', 'Theo nhóm'], ['1', 'Ghi riêng']]} onPick={(v) => { E.warNoteOwn = v === '1'; if (v === '1' && !E.warNote) E.warNote = iw.v; up(); }} /></span>
          {E.warNoteOwn ? <input id="e-wn" className="fld" maxLength={150} aria-label="Điều kiện BH riêng của hàng" placeholder="VD: không BH khi cháy cuộn dây do điện yếu · trống = không có" value={E.warNote ?? ''} onChange={(e) => set('warNote', e.target.value)} />
            : <span className="text-[12px] text-muted" data-testid="e-wn-inh">{iw.v ? `Theo nhóm ${iw.from}: ${iw.v}` : 'Nhóm chưa ghi: chỉ in quy định chung'}</span>}</div>; })()}
      <label className="flex items-center gap-1.5 mt-1.5"><input type="checkbox" id="e-ser" checked={!!E.ser} onChange={(e) => set('ser', e.target.checked)} /> Quản lý số serial (WAR-04)</label>
      <label className="flex items-center gap-1.5 mt-1.5"><input type="checkbox" id="e-nopos" checked={!!E.nopos} onChange={(e) => set('nopos', e.target.checked)} /> Không bán ở POS</label>
      <div className="text-[11px] text-muted ml-6">ẩn khỏi lưới và ô tìm ở POS · vẫn có tồn, vẫn nhập hàng, vẫn nằm trong combo; bán combo vẫn trừ kho hàng này</div><KeList /></div>
  </section>;
  /* HH-8: cột phải thêm Bán lẻ (cắt lẻ · lượng nhỏ) + Đi kèm (dòng rộng) — chuyển từ cột trái */
  const ban = <Row lb="Bán lẻ" tid="r-ban">
    <label className="flex items-center gap-1.5 text-[12.5px]"><input type="checkbox" id="e-cut" checked={!!E.cut} onChange={(e) => set('cut', e.target.checked ? { roll: 100, keep: 1 } : null)} /> Hàng cắt lẻ (cuộn / tấm, bán theo mét, có đoạn dở)</label>
    {E.cut && <CutBox E={E} up={up} isNew={isNew} mgr={role !== 'nv'} setStk={setStk} toast={toast} />}{/* CL-2: cuộn nguyên + đoạn dở khi tạo hàng · Sửa đoạn dở */}
    <details className="mt-1.5" data-testid="e-small-box" open={smOpen} onToggle={(e) => setSmOpen(e.currentTarget.open)}><summary className="cursor-pointer text-[12.5px] font-medium">Bán lượng nhỏ</summary><SmallSec E={E} up={up} toast={toast} /></details></Row>;
  const kem = <Row lb="Đi kèm" tid="r-kem"><KemSec pid={isNew ? null : E.id} name={E.name} mgr={role !== 'nv'} toast={toast} /></Row>; // HH-7 hàng đi kèm (lưu ngay, không qua nút Lưu)
  /* HH-8C4: bỏ ô "Hàng có nhiều loại" — bật bằng + Thêm loại (Alt+A); tắt bằng nút cuối danh sách loại */
  const unvar = V && <button className="btn sm ghost mt-2" id="e-unvar" onClick={() => toggleVar(false)}>{isNew || !orig?.variants ? 'Bỏ nhiều loại (về hàng thường)' : 'Rã thành hàng thường…'}</button>;
  const right = <section className="min-w-0" data-testid="c-right" aria-label={V ? 'Loại hàng' : 'Giá · kho'}>
    {!isNew && <GdLine p={E} /> /* HH-6 mốc đổi giá + lịch sử */}
    {V ? <><VarList E={E} orig={orig} up={up} toast={toast} onChung={() => setChOn(true)} onTier={(k) => setTierK(k)} detail={detail} isNew={isNew} stk={vstk} setStk={setVstk} />
      {ban}{kem}{unvar}</>
      : <><h3 className="text-[14px] font-bold mb-1.5" id="s-dv">Giá · kho</h3>
        <Row lb="Bảng giá" tid="r-gia"><PriceBlock E={E} k={null} pf="" up={up} toast={toast} onTier={() => setTierK(null)} onRmGroup={rmGrp} onAddGroup={addGrp} />
          <Items><Item k={<label htmlFor="e-floor">Giá sàn</label>}><input className="fld !h-8 !w-32 text-right" id="e-floor" inputMode="numeric" placeholder="chưa đặt" value={E.floor ? fmt(E.floor) : ''} onChange={(e) => set('floor', money(e.target.value))} />
            <span className="text-[11px] text-muted">dưới mức này cần PIN · gợi ý 85% = {fmt(r100((E.base || 0) * 0.85))}</span></Item></Items></Row>
        <div id="s-ton">{kho(null, '')}</div>
        {ban}{kem}
        <button className="block w-full text-left mt-3 border-2 border-dashed border-line text-add rounded-lg p-2.5 text-[13px] cursor-pointer hover:border-add hover:bg-soft" id="e-addv" onClick={() => toggleVar(true)}>+ Thêm loại: hàng có nhiều cỡ / màu / dung tích? · Alt+A</button></>}
  </section>;
  const unitsEd = <div className="flex flex-col gap-1" data-testid="d-u">{E.units.map((u, j) => <div key={j} className="flex flex-wrap items-center gap-1">
    <Combo id={'u-n-' + j} label={'Tên đơn vị ' + (j + 1)} type="unit" create free ph="VD bịch" wrap="w-24 flex-none" items={unitItems} value={u.n} onPick={(v) => { const o = u.n; u.n = v; for (const x of Object.values(V?.ov ?? {})) if (x.u?.[o] != null) { x.u[v] = x.u[o]; delete x.u[o]; } if (E.saleUnit === o) E.saleUnit = v; if (E.buyUnit === o) E.buyUnit = v; up(); }} />
    {j ? <>= <DecIn className="fld !h-7 !w-14 text-right" id={'u-f-' + j} placeholder="mỗi loại" aria-label={'Hệ số chung ' + u.n} v={u.f || null} set={(x) => { u.f = x ?? 0; up(); }} /> {mu} · giảm
      <DecIn className="fld !h-7 !w-14 text-right" id={'u-d-' + j} aria-label={'% giảm ' + u.n} v={u.disc} placeholder="0" set={(v) => { if (v == null) delete u.disc; else u.disc = v; up(); }} />%</> : <span className="text-[11px] text-muted">chính</span>}
    <button type="button" className={`btn sm !h-6 !px-1.5 ${E.saleUnit === u.n ? 'pri' : ''}`} aria-pressed={E.saleUnit === u.n} aria-label={'Bán mặc định ' + u.n} onClick={() => set('saleUnit', u.n)}>bán</button>
    <button type="button" className={`btn sm !h-6 !px-1.5 ${E.buyUnit === u.n ? 'pri' : ''}`} aria-pressed={E.buyUnit === u.n} aria-label={'Mua mặc định ' + u.n} onClick={() => set('buyUnit', u.n)}>mua</button>
    {j > 0 && <button className="btn sm ghost !h-6 !px-1.5" aria-label={'Bỏ đơn vị ' + u.n} onClick={() => { const n = u.n; E.units.splice(j, 1); for (const x of Object.values(V?.ov ?? {})) delete x.u?.[n]; if (!E.units.some((y) => y.n === E.saleUnit)) E.saleUnit = mu; if (!E.units.some((y) => y.n === E.buyUnit)) E.buyUnit = mu; up(); }}>✕</button>}</div>)}
    <button className="btn add sm self-start" id="u-add" onClick={() => { E.units.push({ n: '', f: 0 }); up(); setTimeout(() => document.getElementById('u-n-' + (E.units.length - 1))?.focus()); }}>+ Đơn vị phụ</button></div>;
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-auto md:overflow-hidden" data-testid="ed">
      <div ref={hdr} className="sticky top-0 z-30 bg-surface border-b-2 border-fg px-2.5 py-1.5 shrink-0" data-testid="e-head">
        <div className="flex flex-wrap items-center gap-1.5">
          <button className="btn sm" onClick={() => leave()}><ArrowLeft />Danh sách · Esc</button>
          <h2 className="flex-1 min-w-[180px] text-[15px] font-bold m-0" data-testid="e-sum">{isNew ? (from ? 'Tạo giống · ' + P(from)?.name : 'Thêm hàng mới') : 'Hồ sơ · ' + (E.name || orig!.name)}
            <span className="text-[12px] text-muted font-normal max-sm:hidden"> {V ? `${vkeys(E).length} loại · tồn ${qf(stockSum(E))} ${mu} · giá ${priceTxt(E)}` : `tồn ${qf(E.stock)} ${mu} · giá ${E.base ? fmt(E.base) : '—'}`} · vốn {vonTxt(E)} · lãi {laiTxt(E)} · BH {werr ? '⚠' : wr.k === 'val' ? wr.text : wr.k === 'none' ? 'không' : effW || '—'}</span>
            {E.st === 'cho' && <span className="tag warn ml-2">Chờ duyệt · {E.by}</span>}{fl.length > 0 && <span className="tag warn ml-1">{fl.join(' · ')}</span>}</h2>
          {orig && <button className="btn sm" id="e-chg" disabled={!nchg} onClick={() => setChgOn(true)}>Xem thay đổi ({nchg})</button>}
          {!isNew && <button className="btn sm" data-testid="e-tem" onClick={() => setTem(true)}>🏷 In tem</button>}
          {!isNew && <button className="btn sm" data-k="c" onClick={() => onOpen(null, E.id)}><Copy />Tạo giống</button>}
          {/* H10 / H11: hàng mới có Lưu & thêm mới (Alt+N) · Lưu & tạo bản sao (Ctrl+Shift+Enter); hiện thẳng để bấm phím được (wireframe vẽ trong menu ▾) */}
          {isNew && <button className="btn sm" data-k="n" data-testid="e-new" title="Lưu rồi mở hồ sơ trống, giữ nhóm hàng" onClick={() => save('new')}>Lưu &amp; thêm mới</button>}
          {isNew && <button className="btn sm" data-testid="e-copy" title="Lưu rồi mở bản sao: giữ nhóm, đơn vị, giá, thuộc tính; xoá tên, mã, mã vạch, tồn" onClick={() => save('copy')}>Lưu &amp; bản sao · Ctrl+Shift+Enter</button>}
          <button className="btn pri sm" id="e-save" onClick={() => save()}>{isNew ? 'THÊM HÀNG' : 'LƯU'} · Ctrl+Enter</button>
        </div>
        {V && SL.lines.length > 0 && <div className="flex flex-wrap items-center gap-1.5 text-[12px] mt-1" data-testid="sb-st">{/* Hồ sơ v4 · T-4: sửa tồn nhiều loại → một phiếu */}
          Sửa tồn <b>{SL.lines.length}</b> loại → một <b>phiếu điều chỉnh</b>{isNew && <span className="text-muted">· lý do: Tồn khi tạo hàng</span>}
          {isNew && nVd > 0 && <span className="tag border-dashed" data-testid="sb-vd" title="Lưu vẫn được: các loại này chờ phiếu nhập đầu tiên mới có vốn bình quân">⚠ {nVd} loại có tồn chưa có vốn đầu</span>}
          {!isNew && <><span className="text-muted">· lý do (một lần cho cả phiếu)</span><Combo id="sb-why" label="Lý do sửa tồn" type="why" create free wrap="w-48" items={() => REASONS.map((r) => ({ v: r, t: r }))} value={why} onPick={setWhy} /></>}</div>}
        {err && <div className="text-[12px] mt-1" id="e-err"><b>Chưa lưu được:</b> {err}</div>}
        {isNew && HB.length > 0 && <div className="text-[12px] text-muted mt-1" data-testid="e-batch">Lượt này đã thêm <b className="text-fg">{HB.length} hàng</b>: {HB.map((x, i) => <span key={x.id}>{i > 0 && ' · '}<button className="underline cursor-pointer" onClick={() => onOpen(x.id)}>{x.name}</button></span>)}</div>}
      </div>
      <div className="md:hidden sticky z-20 flex gap-1 bg-surface p-1.5 border-b border-line" style={{ top: 'var(--edh, 64px)' }} role="tablist">
        <button className={`btn sm flex-1 ${tab === 'hang' ? 'pri' : ''}`} id="tab-hang" role="tab" aria-selected={tab === 'hang'} onClick={() => setTab('hang')}>Hàng</button>
        <button className={`btn sm flex-1 ${tab === 'gia' ? 'pri' : ''}`} id="tab-loai" role="tab" aria-selected={tab === 'gia'} onClick={() => setTab('gia')}>{V ? `Loại (${vkeys(E).length})` : 'Giá · kho'}</button>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-[400px_minmax(0,1fr)] max-lg:md:grid-cols-[330px_minmax(0,1fr)] gap-2.5 p-2.5 md:flex-1 md:min-h-0">
        <div className={`md:overflow-y-auto md:min-h-0 md:border md:border-line md:rounded-lg md:p-2 ${tab === 'hang' ? '' : 'max-md:hidden'}`} data-col="left">{left}</div>
        <div className={`md:overflow-auto md:min-h-0 md:border md:border-line md:rounded-lg md:p-2 ${tab === 'gia' ? '' : 'max-md:hidden'}`} data-col="right" id="s-loai">{right}</div>
      </div>
      {tem && orig && <TemModal rows={[{ pid: orig.id }]} onClose={() => setTem(false)} />}
      {tierK !== undefined && <TierModal E={E} k={tierK} up={up} toast={toast} onClose={() => setTierK(undefined)} />}
      {chOn && V && <ChungModal E={E} up={up} toast={toast} onClose={() => setChOn(false)} onTier={() => setTierK(null)} setCh={setCh} cm={cmSeg} unitsEd={unitsEd} />}
      {split && orig && <SplitModal p={P(E.id)!} keys={split} role={role} dirty={dirty()} onClose={() => setSplit(null)} onDone={(r) => {
        const msg = `${r.all ? 'Đã rã' : 'Đã tách'} ${orig.name} → ${r.news.length} hàng thường · phiếu ${r.no}${r.backup ? ' · đã sao lưu' : ''}`;
        setSplit(null); undo(msg, () => { void undoSplit(r.no).then(() => toast('Đã hoàn tác ' + r.no), (e) => toast('Không hoàn tác được: ' + (e instanceof Error ? e.message : e))); });
        onLeave(null, r.all ? r.news[0]?.id : E.id); /* về danh sách: Hoàn tác (thông báo) áp ở danh sách */
      }} />}
      {mOn && orig && <MultiModal p={P(E.id)!} role={role} dirty={dirty()} onClose={() => setMOn(false)} onDone={(no) => { setMOn(false); toast(`Đã chuyển ${orig.name} thành hàng nhiều loại${no ? ' · phiếu ' + no : ''}`); onOpen(E.id); }} />}
      {chgOn && <ChgModal list={varChanges(E, orig)} onClose={() => setChgOn(false)} onSave={() => save()} />}
    </div>
  );
}

