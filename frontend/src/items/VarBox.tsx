/* Hồ sơ v3 (DUYỆT WIREFRAME Hàng hoá · Hồ sơ v3, docs/wireframes/hang-hoa-ho-so-v3.html): cột phải của hàng nhiều loại.
   Dòng "Chung" (giá · kho dùng chung, nút Sửa → hộp 5 tick) · khối Khai loại (Khai.tsx) · Bảng loại: chip lọc theo thuộc tính (G-4)
   · Điền n loại (theo lọc) · Cột ▾ · bảng loại (tiêu đề đứng yên) · chi tiết ▸ = khối Giá · kho của hàng thường (ô chung mờ) + mô tả riêng + Tách ra hàng riêng.
   Ô mờ = theo chung; gõ = riêng loại này ●; ↺ = trả về chung; - = bỏ qua. Ô đã sửa so với lúc mở tô vàng + "cũ …". */
import { Fragment, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { applyPaste, cmOf, P, GR, grK, khuonOf, money, parseStk, pasteParse, qf, setSz, uniq, vkeys, vnE } from '../lib/items';
import { SzIn } from './SzTools';
import { fmtSz } from '../lib/size';
import { ccNum } from '../lib/cc';
import { CostIn } from './cells';
import { fmt, skuOf, tiersOf, tierN, unitsOf } from '../lib/pricing';
import { norm } from '../lib/search';
import type { ChF, Product, TStep, Tiers } from '../lib/types';
import { preFilter, specHit, specPre, vparts } from '../lib/variant';
import { Combo } from '../ui/Combo';
import { Modal } from '../ui/Modal';
import { cellPx, cmGet, cmKey, cmSet, DecIn, gsK, gsOf, Item, Items, n2, numv, ovE, PCell, sfx, tidy, tierTxt, UIn, UL, usePref } from './PriceBlock';
import { lab, specToks } from '../lib/attr';
import { HelpBtn } from '../ui/Help';
import { Khai } from './Khai';
import { Khung } from './Khung';
import { kHow, kPrice, kRowOf, kSplitKey, soIdx } from '../lib/khung';
import { Gallery, mainImg, Pic } from './Gallery';
import { usePos } from '../pos/usePos';

const CMN = { bq: 'Bình quân', cd: 'Cố định' } as const;
type FD = [ChF, string, 't' | 'n' | 'u' | 'g' | 'b' | 'c' | 'i'];
export const FS: FD[] = [['alias', 'Tên phụ', 't'], ['spec', 'Thông số', 't'], ['sz', 'Kích thước', 't'], ['u', 'Đơn vị quy đổi', 'u'], ['gp', 'Giá nhóm', 'g'], ['tier', 'Bậc thang', 'b'],
  ['cm', 'Cách tính vốn', 'c'], ['min', 'Tồn tối thiểu', 'n'], ['shelf', 'Kệ', 't'], ['img', 'Ảnh', 'i']];
const LB = Object.fromEntries(FS.map((f) => [f[0], f[1]])) as Record<ChF, string>;
export const chung = (E: Product, f: ChF) => E.ch?.[f] !== false;
/* số ô riêng ● của loại */
const nOv = (E: Product, k: string) => {
  const o = E.variants!.ov?.[k] ?? {};
  return Object.entries(o).reduce((n, [f, v]) => n + (f === 'ugp' ? Object.values(v as Record<string, Record<string, number>>).reduce((m, x) => m + Object.keys(x).length, 0)
    : v && typeof v === 'object' && !Array.isArray(v) && f !== 'tiers' ? Object.keys(v).length : 1), 0) + (E.variants!.min?.[k] != null ? 1 : 0);
};
const hasOv = (E: Product, f: ChF) => vkeys(E).some((k) => (f === 'min' ? E.variants!.min?.[k] != null : f === 'tier' ? E.variants!.ov?.[k]?.tiers != null : f === 'u' ? !!E.variants!.ov?.[k]?.u : f === 'gp' ? !!E.variants!.ov?.[k]?.gp : E.variants!.ov?.[k]?.[f as 'alias'] != null));

/* "Xem thay đổi": cũ → mới */
export function varChanges(E: Product, o: Product | null): string[] {
  if (!o) return [];
  const out: string[] = [], V = E.variants, OV = o.variants, mu = E.units[0].n, J = (x: unknown) => JSON.stringify(x ?? null);
  const show = (x: unknown) => x == null ? 'chung' : x === 0 || x === '' ? 'bỏ qua' : typeof x === 'number' ? fmt(x) : typeof x === 'string' ? x : JSON.stringify(x).replace(/["{}]/g, '').replace(/:/g, '=');
  if (!!V !== !!OV) out.push(`Hàng có nhiều loại: ${V ? 'bật' : 'tắt'}`);
  for (const [f, lb] of FS) if (chung(o, f) !== chung(E, f) && V) out.push(`Dùng chung · ${lb}: ${chung(E, f) ? 'bật' : 'tắt (mỗi loại tự điền)'}`);
  if (J(o.gp) !== J(E.gp)) out.push(`Nhóm giá: ${GR().filter((g) => o.gp?.[g]).join(', ') || '—'} → ${GR().filter((g) => E.gp?.[g]).join(', ') || '—'}${J(Object.keys(o.gp ?? {})) === J(Object.keys(E.gp ?? {})) ? ' (đổi giá / %)' : ''}`);
  if (J(o.units) !== J(E.units)) { const us = (p: Product) => p.units.map((u, i) => (i ? `${u.n}=${u.f ? n2(u.f) : 'mỗi loại'}${u.disc ? ' −' + n2(u.disc) + '%' : ''}` : u.n)).join(' · '); out.push(`Đơn vị: ${us(o)} → ${us(E)}`); }
  if (J(o.tiers) !== J(E.tiers)) out.push(`Bậc thang${V ? ' chung' : ''}: ${tierTxt(o.tiers)} → ${tierTxt(E.tiers)}`);
  if (!V) { if (o.base !== E.base) out.push(`Giá lẻ: ${fmt(o.base)} → ${fmt(E.base)}`); return out; }
  for (const k of vkeys(E)) {
    const n = vnE(E, k), a = OV?.ov?.[k] ?? {}, b = V.ov?.[k] ?? {};
    if (!OV || OV.stock[k] === undefined) { out.push(`Thêm loại ${n} · giá lẻ ${V.price[k] ? fmt(V.price[k]) : 'chưa có'}`); continue; }
    if (OV.price[k] !== V.price[k]) out.push(`${n} · giá lẻ: ${fmt(OV.price[k] ?? 0)} → ${fmt(V.price[k] ?? 0)}`);
    for (const g of new Set([...Object.keys(a.gp ?? {}), ...Object.keys(b.gp ?? {})])) if (a.gp?.[g] !== b.gp?.[g]) out.push(`${n} · giá ${g}: ${a.gp?.[g] === 0 ? 'không áp' : show(a.gp?.[g])} → ${b.gp?.[g] === 0 ? 'không áp' : show(b.gp?.[g])}`);
    for (const u of E.units.slice(1)) { const x = a.u?.[u.n], y = b.u?.[u.n]; if (x !== y) out.push(`${n} · ${u.n}: ${x == null ? 'chung' : x === 0 ? 'không dùng' : '= ' + n2(x) + ' ' + mu} → ${y == null ? 'chung' : y === 0 ? 'không dùng' : '= ' + n2(y) + ' ' + mu}`); }
    if (J(a.gx) !== J(b.gx)) out.push(`${n} · nhóm riêng: ${a.gx?.join(', ') || '—'} → ${b.gx?.join(', ') || '—'}`);
    if (J(a.ugp) !== J(b.ugp)) out.push(`${n} · giá đơn vị × nhóm: ${show(a.ugp)} → ${show(b.ugp)}`);
    if (J(a.tiers) !== J(b.tiers)) out.push(`${n} · bậc thang: ${a.tiers ? tierTxt(a.tiers) : 'chung'} → ${b.tiers ? tierTxt(b.tiers) : 'chung'}`);
    for (const f of ['alias', 'spec', 'shelf', 'cm'] as const) if (a[f] !== b[f]) out.push(`${n} · ${LB[f]}: ${show(a[f])} → ${show(b[f])}`);
    if (!!a.img !== !!b.img) out.push(`${n} · ảnh: ${a.img ? 'riêng' : 'ảnh hàng'} → ${b.img ? 'riêng' : 'ảnh hàng'}`);
    if (OV.min?.[k] !== V.min?.[k]) out.push(`${n} · tối thiểu: ${OV.min?.[k] ?? 'chung'} → ${V.min?.[k] ?? 'chung'}`);
  }
  for (const k of Object.keys(OV?.stock ?? {})) if (V.stock[k] === undefined) out.push(`Bỏ loại ${vnE(o, k)}`);
  return out;
}

/* ô một trường chữ / số của loại (mờ = chung; gõ = riêng ●; - = để trống) */
export function TCell({ E, k, f, id, up }: { E: Product; k: string; f: 'alias' | 'spec' | 'shelf' | 'min'; id: string; up: () => void }) {
  const V = E.variants!, isMin = f === 'min', ch = chung(E, f), n = vnE(E, k);
  const o = isMin ? V.min?.[k] : V.ov?.[k]?.[f], c = isMin ? (E.min || null) : (E[f] || null);
  const [txt, setTxt] = useState<string | null>(null);
  const set = (s: string) => {
    const x = s.trim();
    if (isMin) { V.min ??= {}; if (x === '' || (ch && +x.replace(',', '.') === c)) delete V.min[k]; else V.min[k] = /^[-—]$/.test(x) ? 0 : +x.replace(',', '.') || 0; }
    else { const w = ovE(E, k); if (x === '' || (ch && x === c)) delete w[f]; else w[f] = /^[-—]$/.test(x) ? '' : x; tidy(E, k); }
    up();
  };
  const own = o != null;
  return <span className="inline-flex items-center">
    <input className={`fld !h-7 ${isMin ? '!w-16 text-right' : f === 'spec' ? '!w-52 max-sm:!w-40' : '!w-28'} ${own && ch ? 'font-bold ov' : ''}`} id={id} data-col={f} autoComplete="off" inputMode={isMin ? 'decimal' : 'text'}
      aria-label={`${LB[f]} ${n}${own ? ' (riêng)' : ''}`} title="Gõ = riêng loại này · - = bỏ qua (để trống / không cảnh báo) · trống = theo chung"
      placeholder={ch ? (c == null || c === '' ? '(trống)' : String(c)) : 'mỗi loại'} value={txt ?? (own ? (o === '' || o === 0 ? '-' : String(o).replace('.', ',')) : '')}
      onChange={(e) => setTxt(e.target.value)} onBlur={() => { if (txt != null) { set(txt); setTxt(null); } }}
      onKeyDown={(e) => { if (e.key === 'Enter' && txt != null) { set(txt); setTxt(null); } }} />
    {own && ch && <button className="text-[12px] px-0.5 cursor-pointer" aria-label={`Trả ${LB[f]} ${n} về chung`} onClick={() => { if (isMin) delete V.min![k]; else { delete ovE(E, k)[f]; tidy(E, k); } up(); }}>↺</button>}
  </span>;
}

/* hộp bậc thang: mỗi nhóm giá một tab; bậc theo từng đơn vị; ô gõ tiền hoặc % (quy đổi hiện ngay) */
export function TierModal({ E, k, up, onClose, toast }: { E: Product; k: string | null; up: () => void; onClose: () => void; toast: (t: string) => void }) {
  const own = !!(k && E.variants?.ov?.[k]?.tiers != null), mu = E.units[0].n, gs = ['Lẻ', ...gsK(E, k)];
  const kk = k ?? (E.variants ? vkeys(E).find((x) => E.variants!.price[x]) ?? null : null);
  const [td, setTd] = useState<Tiers>(() => structuredClone(k ? tiersOf(E, k) : E.tiers ?? {})), [tg, setTg] = useState(0), [cp, setCp] = useState<string[]>([]);
  const g = gs[Math.min(tg, gs.length - 1)], L = td[g] ?? {};
  const put = (u: string, xs: TStep[]) => setTd({ ...td, [g]: { ...L, [u]: xs } });
  const ok = () => {
    const out: Tiers = {};
    for (const [gg, by] of Object.entries(td)) for (const [u, xs] of Object.entries(by)) { const v = xs.filter((x) => x.min > 0 && x.v > 0 && (x.t === 'đ' || x.v < 100)).sort((a, b) => a.min - b.min); if (v.length) (out[gg] ??= {})[u] = v; }
    if (k) ovE(E, k).tiers = out; else E.tiers = out;
    up(); onClose(); toast(`Bậc thang${k ? ' riêng ' + vnE(E, k) : ''}: ${tierTxt(out)}`);
  };
  return <Modal size="md" title={<>Bậc thang · {k ? vnE(E, k) : E.variants ? 'chung mọi loại' : E.name || 'hàng mới'} {k && <span className={`tag ${own ? 'solid' : ''}`}>{own ? '● riêng' : chung(E, 'tier') ? 'đang theo chung' : 'chưa có'}</span>}</>} onClose={onClose}
    footer={<>{own && <button className="btn" id="tr-reset" onClick={() => { delete ovE(E, k!).tiers; tidy(E, k!); up(); onClose(); }}>↺ Theo chung</button>}
      {k && <button className="btn" id="tr-none" onClick={() => { ovE(E, k).tiers = {}; up(); onClose(); }}>- Không bậc</button>}<span className="flex-1" />
      <button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="tr-ok" onClick={ok}>LƯU · Ctrl+Enter</button></>}>
    <div onKeyDown={(e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); ok(); }
      else if (e.altKey && /^[1-9]$/.test(e.key) && +e.key <= gs.length) { e.preventDefault(); setTg(+e.key - 1); }
    }}>
      <div className="flex flex-wrap items-center gap-1 mb-1.5" role="tablist">{gs.map((x, i) => <button key={x} role="tab" id={'tt-' + i} aria-selected={x === g} className={`btn sm ${x === g ? 'pri' : ''}`} onClick={() => setTg(i)}>{x} ({tierN(td, x)})</button>)}
        <span className="text-[11px] text-muted">Alt+1 / 2 / 3</span></div>
      {!k && E.variants && kk && <p className="text-[11.5px] text-muted my-1">Quy đổi ví dụ theo {vnE(E, kk)}. Bậc % áp cho mọi loại theo giá của loại.</p>}
      {UL(E, kk).map((u, j) => {
        const f = unitsOf(E, kk).find((x) => x.n === u.n)?.f; if (j && !f) return null;
        const ck = 'tier|' + cmKey(E, k, u.n, g), cm = j ? cmGet(ck) : 'row';
        const base = cellPx(E, kk, j, g), xs = L[u.n] ?? [];
        return <div key={u.n} className="border-b border-line py-1" data-testid={'tr-u' + j}><b>{u.n}</b>{j ? <span className="text-muted"> ({n2(f!)} {mu})</span> : null} <span className="text-[11.5px] text-muted">giá {g}: {base ? fmt(base) + 'đ' : '—'}</span>
          {xs.map((x, n) => {
            const price = x.t === '%' ? (base ? Math.round((base * (1 - x.v / 100)) / 100) * 100 : null) : x.v, pc = x.t === '%' ? x.v : base ? Math.round((1 - x.v / base) * 1000) / 10 : null;
            return <div key={n} className="flex flex-wrap items-center gap-1 ml-2 my-0.5">từ <DecIn className="fld !h-7 !w-16 text-right" id={`tr-min-${j}-${n}`} aria-label={`Từ số lượng ${u.n} bậc ${n + 1}`} v={x.min}
              set={(m) => put(u.n, xs.map((y, i) => (i === n ? { ...y, min: m ?? 0 } : y)))} /> {u.n} →
              <TVal x={x} id={`tr-v-${j}-${n}`} label={`Giá hoặc % bậc ${n + 1} ${u.n}`} f={j ? f! : 1} cm={cm} mu={mu} un={u.n} onCm={(m) => { cmSet(ck, m); setTd({ ...td }); }} onV={(y) => put(u.n, xs.map((z, i) => (i === n ? { ...z, ...y } : z)))} />
              <span className="text-[11.5px] text-muted" id={`tr-c-${j}-${n}`}>{x.t === '%' ? (price ? `= ${fmt(price)}đ/${u.n}` : '') : pc != null ? `= −${n2(pc)}%` : ''}{j && price ? ` · ${fmt(Math.round(price / f! / 100) * 100)}/${mu}` : ''}</span>
              <button className="btn sm ghost !h-6" aria-label={`Bỏ bậc ${n + 1} ${u.n}`} onClick={() => put(u.n, xs.filter((_, i) => i !== n))}>✕</button></div>;
          })}
          <button className="btn add sm ml-2" id={'tr-add-' + j} autoFocus={!j && !tierN(td)} onClick={() => { put(u.n, [...xs, { min: xs.length ? xs[xs.length - 1].min * 2 : j ? 2 : 10, v: 5, t: '%' }]); setTimeout(() => (document.getElementById(`tr-min-${j}-${xs.length}`) as HTMLInputElement | null)?.focus()); }}>+ bậc {u.n}</button></div>;
      })}
      <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[12px]"><span className="text-muted">Chép bậc của {g} sang:</span>
        {gs.filter((x) => x !== g).map((x) => <label key={x} className="inline-flex items-center gap-1"><input type="checkbox" className="trcp" value={x} checked={cp.includes(x)} onChange={(e) => setCp(e.target.checked ? [...cp, x] : cp.filter((y) => y !== x))} /> {x}</label>)}
        <button className="btn sm" id="tr-cp" disabled={!cp.length} onClick={() => { const n = { ...td }; cp.forEach((x) => { n[x] = structuredClone(L); }); setTd(n); setCp([]); toast(`Đã chép bậc ${g} sang ${cp.join(', ')}`); }}>Chép</button></div>
    </div>
  </Modal>;
}
/* ô giá trị của một bậc: gõ số = tiền, thêm % = % giảm */
/* ô giá trị của một bậc: gõ số = tiền, thêm % = % giảm; đơn vị phụ có nút /bó ⇄ /cây (G-1) và gõ kèm /đơn vị (G-3) */
function TVal({ x, id, label, f, cm, mu, un, onCm, onV }: { x: TStep; id: string; label: string; f: number; cm: 'row' | 'main'; mu: string; un: string; onCm: (m: 'row' | 'main') => void; onV: (y: Pick<TStep, 'v' | 't'>) => void }) {
  const [txt, setTxt] = useState<string | null>(null), sub = f !== 1;
  const go = () => {
    if (txt == null) return; let s = txt.trim(); setTxt(null);
    let m = cm; const q = sub ? sfx(s, mu, un) : null; if (q) { s = q.x; if (q.m) { m = q.m; onCm(q.m); } }
    onV(/%$/.test(s) ? { v: numv(s.replace(/[%−\-\s]/g, '')) ?? 0, t: '%' } : { v: money(s) * (m === 'main' && sub ? f : 1), t: 'đ' });
  };
  return <><input className="fld !h-7 !w-24 text-right" id={id} aria-label={label} title="Gõ số = tiền · thêm % = % giảm" value={txt ?? (x.t === '%' ? n2(x.v) + '%' : fmt(cm === 'main' && sub ? Math.round(x.v / f / 100) * 100 : x.v))}
    onChange={(e) => setTxt(e.target.value)} onBlur={go} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) go(); }} />
    {x.t === 'đ' && (sub ? <button type="button" className={`btn sm !h-6 !px-1 !text-[11px] ${cm === 'main' ? 'pri' : ''}`} id={id + '-m'} aria-pressed={cm === 'main'} aria-label={`${label}: gõ theo ${cm === 'main' ? 'giá 1 ' + mu : 'giá 1 ' + un} · bấm để đổi`} onClick={() => onCm(cm === 'main' ? 'row' : 'main')}>đ/{cm === 'main' ? mu : un}</button> : 'đ')}</>;
}

/* hộp "Chung": 5 trường giá · kho dùng chung (☑ chung = ô loại mờ; ☐ = mỗi loại tự điền, để trống được) */
export function ChungModal({ E, up, onClose, onTier, setCh, cm, unitsEd, toast }: {
  E: Product; up: () => void; onClose: () => void; onTier: () => void; setCh: (f: ChF, on: boolean) => void; cm: ReactNode; unitsEd: ReactNode; toast: (t: string) => void;
}) {
  const gs = gsOf(E), left = GR().filter((g) => !gs.includes(g));
  const row = (f: ChF, body: ReactNode) => <div className="grid grid-cols-[130px_minmax(0,1fr)] gap-2 items-start border-b border-line py-1.5" data-f={f}>
    <label className="inline-flex items-center gap-1.5 font-medium"><input type="checkbox" id={'ch-' + f} checked={chung(E, f)} onChange={(e) => setCh(f, e.target.checked)} /> {LB[f]}</label>
    <div className="min-w-0">{chung(E, f) ? body : <span className="text-[11.5px] text-muted italic">mỗi loại tự điền (để trống được) · thêm cột ở bảng loại</span>}</div></div>;
  return <Modal size="lg" title={'Giá · kho dùng chung · ' + (E.name || 'hàng mới')} onClose={onClose}
    footer={<><span className="flex-1" /><button className="btn pri" id="chung-ok" onClick={onClose}>XONG · Ctrl+Enter</button></>}>
    <div data-testid="chung-box" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); onClose(); } }}>
      <p className="text-[11.5px] text-muted mt-0">☑ chung = mọi loại dùng (gõ ở loại = riêng ●) · ☐ = mỗi loại tự điền · giá lẻ luôn riêng</p>
      {row('u', unitsEd)}
      {row('gp', <div className="flex flex-wrap items-center gap-1.5" data-testid="d-g">{!gs.length && <span className="text-[11.5px] text-muted">chưa có nhóm (mọi khách mua giá Lẻ)</span>}
        {gs.map((g, i) => <span key={g} className="inline-flex items-center gap-1">{g} −<DecIn className="fld !h-7 !w-14 text-right" id={'dg-' + i} aria-label={`% giảm ${g} chung`} v={E.gp![g].pct} placeholder={String(Math.round((1 - grK(g)) * 100))}
          set={(x) => { E.gp![g] = { pct: x ?? 0 }; up(); }} />% <button className="text-[11px] px-0.5 cursor-pointer" aria-label={'Bỏ nhóm ' + g} onClick={() => { delete E.gp![g]; up(); toast(`Bỏ nhóm ${g}: khách nhóm này mua giá Lẻ (chưa lưu)`); }}>✕</button></span>)}
        {left.length > 0 && <Combo id="d-gadd" label="Thêm nhóm giá chung" type="grp" ph="+ Nhóm giá ▾" wrap="w-44" value="" items={() => left.map((g) => ({ v: g, t: g, s: `gợi ý −${Math.round((1 - grK(g)) * 100)}%` }))}
          onPick={(g) => { if (!g) return; E.gp = { ...E.gp, [g]: { pct: Math.round((1 - grK(g)) * 100) } }; up(); toast(`Thêm nhóm ${g} cho mọi loại`); }} />}</div>)}
      {row('tier', <span>{tierTxt(E.tiers)} <button className="btn sm" id="d-tier" onClick={onTier}>Sửa</button></span>)}
      {row('min', <DecIn className="fld !h-7 !w-20 text-right" id="e-min" aria-label="Tồn tối thiểu chung" v={E.min || null} set={(x) => { E.min = x ?? 0; up(); }} />)}
      {row('cm', cm)}
    </div>
  </Modal>;
}

/* cột phải của hàng nhiều loại */
export function VarList({ E, orig, up, toast, onChung, onTier, detail, isNew, stk, setStk }: {
  E: Product; orig: Product | null; up: () => void; toast: (t: string) => void; onChung: () => void; onTier: (k: string) => void;
  detail: (k: string, i: number, pf: string) => ReactNode; isNew: boolean; stk: Record<string, string>; setStk: (m: Record<string, string>) => void;
}) {
  const V = E.variants!, A = V.attrs, OV = orig?.variants, mu = E.units[0].n, mgr = usePos().canCost;
  const [sel, setSel] = useState<Record<number, string[]>>({}), [q, setQ] = useState(''), [open, setOpen] = useState<Record<string, boolean>>({});
  const [paste, setPaste] = useState(false), [ptxt, setPtxt] = useState('');
  const [ff, setFf] = useState('p'), [fv, setFv] = useState(''), [colx, setColx] = usePref<string>('spos.hs.cols', '');
  const [sh] = usePref<'d' | 'p'>('spos.hs.sh', 'd');
  const all = vkeys(E), tk = specToks(q);
  /* O-1: từ số chưa khớp đúng loại nào → khớp đầu số (mờ, xếp dưới) */
  const pf = preFilter(all.filter((k) => A.every((_, i) => !sel[i]?.length || sel[i].includes(vparts(k)[i]))), tk, (k, t) => kHit(E, k, [t]), (k, t) => specPre(E, k, t)), ks = pf.list;
  const cdOf = (k: string) => (V.ov?.[k]?.cm ?? cmOf(E)) === 'cd', anyCd = all.some(cdOf), stN = 'Tồn'; /* V2-3: luôn là tồn hiện tại */
  /* Vốn đầu (DUYỆT WIREFRAME Hàng hoá · Vốn đầu, "đồng ý VD-1…VD-4"): hàng mới, loại vốn bình quân → vốn BQ khởi đầu của tồn gõ khi tạo (gửi kèm phiếu Tồn khi tạo hàng) */
  const anyVd = isNew && all.some((k) => !cdOf(k)), vcOn = anyCd || anyVd, vOk = (k: string) => cdOf(k) || isNew;
  const vcH = anyCd && anyVd ? 'Vốn CĐ / Vốn đầu' : anyCd ? 'Vốn CĐ' : 'Vốn đầu';
  const vIn = (k: string, n: string, id: string, cls: string, col?: string) => <CostIn className={cls} id={id} data-col={col} aria-label={(cdOf(k) ? 'Vốn cố định ' : 'Vốn đầu ') + n}
    placeholder={cdOf(k) || stk[k]?.trim() || V.stock[k] ? 'chưa có' : '—'} v={V.cost?.[k] ?? null} onV={(v) => { V.cost ??= {}; if (v) V.cost[k] = v; else delete V.cost[k]; up(); }} />;
  const [cnt, setCnt] = useState(false), [lim, setLim] = useState(40), si = soIdx(E), kh = si >= 0 ? A[si].kh : undefined;
  /* T-3: loại nằm trong Khung & giá → dòng dải + giá theo khung; sửa tay = ● riêng (ov.po), khung không đè */
  const kInfo = (k: string) => { if (!kh) return null; const { b, n } = kSplitKey(E, k), r = kRowOf(kh.rows, b, n); return r ? { r, b, n, p: kPrice(kh.rows, kh.rnd, b, n) } : null; };
  const g0 = gsOf(E)[0], cols = FS.filter(([f]) => (!chung(E, f) || hasOv(E, f) || colx.split(',').includes(f) || (f === 'sz' && !!khuonOf(E.cat).k) /* HH-1: nhóm có khuôn kích thước → hiện sẵn */) && !(f === 'gp' && !g0) && !(f === 'u' && chung(E, 'u') && !E.units[1]));
  const chTxt = () => {
    const a: string[] = [], tc = (t: Tiers | undefined) => tierTxt(t);
    a.push(chung(E, 'u') ? E.units.map((u, i) => (i ? `${u.n}=${u.f ? n2(u.f) : 'mỗi loại'}${u.disc ? ' −' + n2(u.disc) + '%' : ''}` : u.n)).join(' · ') : 'đơn vị: mỗi loại');
    a.push(!gsOf(E).length ? 'chưa có nhóm giá' : chung(E, 'gp') ? gsOf(E).map((g) => `${g} −${n2(E.gp![g].pct ?? Math.round((1 - grK(g)) * 100))}%${E.gp![g].pct == null ? ' (gợi ý)' : ''}`).join(' · ') : 'giá nhóm: mỗi loại');
    a.push(chung(E, 'tier') ? tc(E.tiers) : 'bậc: mỗi loại');
    a.push(chung(E, 'min') ? `tối thiểu ${E.min || '—'}` : 'tối thiểu: mỗi loại');
    a.push(chung(E, 'cm') ? `vốn ${E.costMode === 'cd' ? 'cố định' : E.costMode === 'bq' ? 'bình quân' : 'theo nhóm'}` : 'vốn: mỗi loại');
    return a.join(' · ');
  };
  const clr = () => { setSel({}); setQ(''); setTimeout(() => document.getElementById('v-q')?.focus()); };
  const fill = () => {
    if (!fv.trim()) { toast('Gõ giá trị để điền'); return; }
    if (ff === 's') { const x = parseStk(E, fv); if (!x || 'err' in x) { toast(`${stN}: ${x && 'err' in x ? x.err : 'gõ số'}`); return; } setStk({ ...stk, ...Object.fromEntries(ks.map((k) => [k, fv.trim()])) }); toast(`Đã điền ${stN} cho ${ks.length} loại${ks.length < all.length ? ' đang lọc' : ''} · LƯU để ra phiếu điều chỉnh`); return; }
    if (ff === 'v') { const v = ccNum(fv), n = ks.filter(vOk); V.cost ??= {}; for (const k of n) { if (v) V.cost[k] = v; else delete V.cost[k]; } up(); toast(`Đã điền ${anyVd ? (anyCd ? 'Vốn' : 'Vốn đầu') : 'Vốn cố định'} cho ${n.length} loại`); return; }
    for (const k of ks) {
      if (ff === 'p') { const v = money(fv); if (v) V.price[k] = v; }
      else if (ff === 'min') { V.min ??= {}; V.min[k] = /^[-—]$/.test(fv.trim()) ? 0 : numv(fv) ?? 0; }
      else { const w = ovE(E, k); w[ff as 'alias'] = /^[-—]$/.test(fv.trim()) ? '' : fv.trim(); }
    }
    up(); toast(`Đã điền ${ff === 'p' ? 'Giá lẻ' : LB[ff as ChF]} cho ${ks.length} loại${ks.length < all.length ? ' đang lọc' : ''}`);
  };
  /* Enter → cùng cột, loại dưới; Alt+→ / Alt+← mở / đóng chi tiết */
  const nav = (e: KeyboardEvent<HTMLTableElement>) => {
    const t = e.target as HTMLElement, tr = t.closest('tr[data-k]') as HTMLElement | null; if (!tr) return;
    const k = tr.dataset.k!;
    if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); setOpen({ ...open, [k]: e.key === 'ArrowRight' }); return; }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.altKey && t instanceof HTMLInputElement && t.dataset.col) { /* T-4: ←→ ở đầu / cuối ô = sang cột */
      const r = e.key === 'ArrowRight', at = t.selectionStart ?? 0; if (r ? at < t.value.length : at > 0) return;
      const cs = [...tr.querySelectorAll<HTMLInputElement>('input[data-col]')], nx = cs[cs.indexOf(t) + (r ? 1 : -1)]; if (nx) { e.preventDefault(); nx.focus(); nx.select(); } return;
    }
    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || !t.dataset.col) return;
    e.preventDefault(); const i = ks.indexOf(k), nx = ks[i + 1]; if (!nx) return;
    setTimeout(() => (document.querySelector(`[data-testid=v-t] tr[data-k="${CSS.escape(nx)}"] [data-col="${t.dataset.col}"]`) as HTMLInputElement | null)?.focus());
  };
  const cell = (k: string, i: number, f: ChF) => {
    if (f === 'alias' || f === 'spec' || f === 'shelf' || f === 'min') return <TCell E={E} k={k} f={f} id={`c-${f}-${i}`} up={up} />;
    if (f === 'u') return chung(E, 'u') ? <UIn E={E} k={k} j={1} pf="" up={up} tb /> /* đơn vị riêng: chỉ xem, sửa trong chi tiết ▸ */
      : <span className="text-[11.5px] text-muted whitespace-nowrap" id={'cs-u-' + i}>{UL(E, k).slice(1).map((u) => `${u.n}=${u.f ? n2(u.f) : '?'}`).join(' · ') || '—'}</span>;
    if (f === 'sz') return <SzIn id={'c-sz-' + i} tb label={'Kích thước riêng ' + vnE(E, k)} v={V.ov?.[k]?.sz} cat={E.cat} ph={E.sz?.length ? 'theo hàng: ' + fmtSz(E.sz) : '—'} onV={(v) => { setSz(E, k, v); up(); }} />; /* HH-1 */
    if (f === 'gp') return <PCell E={E} k={k} j={0} g={g0} id={'vg0-' + i} col="g0" sh={sh} up={up} toast={toast} />;
    const o = V.ov?.[k];
    if (f === 'tier') return <button className={`btn sm !h-7 ${o?.tiers != null ? 'pri sel-on' : ''}`} id={'ct-' + i} onClick={() => onTier(k)}>{o?.tiers != null ? `● riêng · ${tierN(o.tiers) ? tierN(o.tiers) + ' bậc' : 'không bậc'}` : chung(E, 'tier') ? 'chung' : 'không bậc'}</button>;
    if (f === 'cm') return <select className="fld !h-7 !w-auto" id={'cc-' + i} aria-label={'Cách tính vốn ' + vnE(E, k)} value={o?.cm ?? ''} onChange={(e) => { const w = ovE(E, k); if (e.target.value) w.cm = e.target.value as 'bq' | 'cd'; else delete w.cm; tidy(E, k); up(); }}>
      <option value="">{chung(E, 'cm') ? 'chung' : 'theo hàng'} ({CMN[cmOf(E)]})</option>
      {(['bq', 'cd'] as const).filter((x) => x !== cmOf(E) || x === o?.cm).map((x) => <option key={x} value={x}>● {x === 'bq' ? 'bình quân' : 'cố định'}</option>)}</select>;
    /* HH-7: bật ảnh riêng → 3 ảnh riêng của loại (loại đã lưu); tắt / chưa có ảnh riêng = dùng ảnh của hàng */
    const live = !isNew && orig?.variants?.stock[k] !== undefined ? P(E.id) ?? null : null, mi = live && mainImg(live);
    return <span className="inline-flex items-center gap-1.5 flex-wrap">
      <button className={`btn sm !h-7 ${o?.img ? 'pri sel-on' : ''}`} id={'ci-' + i} aria-pressed={!!o?.img} aria-label={'Ảnh riêng ' + vnE(E, k)} title="Ảnh riêng loại này (tắt: dùng ảnh của hàng)" onClick={() => { const w = ovE(E, k); if (w.img) delete w.img; else w.img = true; tidy(E, k); up(); }}>{o?.img ? '● ảnh riêng' : 'ảnh hàng'}</button>
      {o?.img ? (live ? <Gallery small p={live} v={k} mgr={mgr} toast={toast} onChange={() => { E.imgs = live.imgs; up(); }} /> : <span className="text-[11.5px] text-muted">lưu loại xong mới thêm ảnh</span>)
        : mi ? <span className="inline-flex items-center gap-1 opacity-50" title="Dùng ảnh của hàng"><Pic im={mi} className="w-8 h-8 rounded" /><span className="text-[11px]">theo hàng</span></span> : null}</span>;
  };
  return <div data-testid="v-list" data-help="list">
    <div className="flex items-start gap-2 border border-dashed border-line rounded-lg p-2 mb-2 text-[12.5px]" data-testid="chung"><span className="flex-1 min-w-0"><b>Chung:</b> <span id="chung-t">{chTxt()}</span></span>
      <button className="btn sm" id="b-chung" onClick={onChung}>Sửa</button></div>
    <Khai E={E} up={up} toast={toast} />
    <Khung E={E} up={up} toast={toast} />
    {!all.length ? A.length > 0 && !paste && <p className="text-[12px] text-muted my-1">Có sẵn bảng giá hãng / Excel? <button className="btn sm" id="e-paste-t" onClick={() => { setPaste(true); setTimeout(() => document.getElementById('e-paste')?.focus()); }}>Dán bảng giá…</button></p> : <>
    {/* Bảng loại · lọc gọn G-1 (DUYỆT WIREFRAME Hàng hoá · Bảng loại lọc gọn, 2026-10-25): chip lọc + Tìm loại + Bỏ lọc cùng hàng tiêu đề; hẹp thì tự xuống dòng */}
    <div className="flex flex-wrap items-start gap-x-2.5 gap-y-1 mt-1 mb-1" data-testid="l-head">
    <h3 className="flex items-center gap-1.5 text-[13.5px] font-bold m-0 min-h-7 whitespace-nowrap">Bảng loại <HelpBtn id="list" /><span id="f-cnt" className="text-[12px] font-normal inline-block tabular-nums" style={{ minWidth: String(all.length).length * 2 + 6 + 'ch' }} data-testid="v-n" title={ks.length === all.length ? 'Tất cả loại' : 'Đang lọc'}>{ks.length}/{all.length} loại</span></h3>
    <div className="flex flex-wrap items-center gap-1.5 text-[12px] flex-[1_1_300px] min-w-0" data-testid="f-bar">{A.map((a, i) => { /* G-4: chip lọc theo thuộc tính ở thanh lọc bảng loại */
      if (a.kind === 'so') return null; const vs = a.values.filter((v) => all.some((k) => vparts(k)[i] === v));
      return <span key={a.key ?? i} className="inline-flex flex-wrap items-center gap-1" data-testid={'vals-' + i}><span className="text-muted">{a.label}{i > 2 ? ' (thuộc tính 4)' : ''}:</span>
        {vs.map((v) => { const on = !!sel[i]?.includes(v), j = a.values.indexOf(v); return <button key={v} className={`rounded-full border px-2 py-0.5 cursor-pointer ${on ? 'sel-on' : 'border-line'}`} id={`vv-${i}-${j}`} aria-pressed={on}
          onClick={() => setSel({ ...sel, [i]: on ? sel[i].filter((x) => x !== v) : [...(sel[i] ?? []), v] })}>{lab(a, v)}</button>; })}</span>;
    })}
      <input className="fld !h-7 flex-[1_1_130px] min-w-[110px] max-w-60" id="v-q" placeholder="Tìm loại: 8, M8 30, phi 21 · Esc bỏ lọc" value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape' && (q || Object.values(sel).some((x) => x?.length))) { e.preventDefault(); e.stopPropagation(); clr(); } }} />
      <button className="btn sm" id="v-clr" data-k="b" title="Bỏ lọc tất cả, hiện mọi loại (Alt+B · Esc ở ô Tìm loại)" onClick={clr}>Bỏ lọc · Alt+B</button></div></div>
    <div className="flex flex-wrap items-center gap-1.5 my-1 text-[12.5px]" data-testid="fill"><span className="text-[12px] text-muted">Điền các loại đang lọc <b className="inline-block min-w-[5ch] tabular-nums">({ks.length})</b>:</span>
      <select className="fld !h-7 !w-auto" id="fill-f" aria-label="Trường điền hàng loạt" value={ff} onChange={(e) => setFf(e.target.value)}>
        {[['p', 'Giá lẻ'], ...(vcOn ? [['v', anyVd ? (anyCd ? 'Vốn (CĐ / đầu)' : 'Vốn đầu') : 'Vốn (cố định)']] : []), ['s', stN], ['alias', 'Tên phụ'], ['spec', 'Thông số'], ['min', 'Tồn tối thiểu'], ['shelf', 'Kệ']].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      <input className="fld !h-7 !w-24" id="fill-v" placeholder="giá trị / -" aria-label="Giá trị điền" value={fv} onChange={(e) => setFv(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); fill(); } }} />
      <button className="btn sm" id="fill-b" onClick={fill}>Điền</button><span className="flex-1" />
      <button className="btn sm" id="e-paste-t" data-k="d" aria-expanded={paste} onClick={() => { setPaste(!paste); setTimeout(() => document.getElementById('e-paste')?.focus()); }}>Dán bảng</button>
      <button className="btn sm" id="b-count" data-k="e" onClick={() => setCnt(true)}>Đếm nhanh</button>
      <details className="relative"><summary className="btn sm list-none cursor-pointer">Cột ▾</summary>
        <div className="absolute right-0 z-20 bg-surface border border-line rounded p-1.5 shadow-[var(--sh)] text-[12px] whitespace-nowrap">{FS.map(([f, lb]) => {
          const forced = !chung(E, f) || hasOv(E, f);
          return <label key={f} className="flex items-center gap-1.5"><input type="checkbox" id={'col-' + f} checked={cols.some((c) => c[0] === f)} disabled={forced}
            onChange={(e) => { const s = colx.split(',').filter((x) => x && x !== f); setColx((e.target.checked ? [...s, f] : s).join(',')); }} /> {lb}{forced ? ' (đang dùng)' : ''}</label>;
        })}</div></details>
    </div></>}
    {paste && (() => {
      const rows = pasteParse(E, ptxt), ok = rows.filter((r) => !r.err), nw = ok.filter((r) => !r.has).length, neu = uniq(ok.flatMap((r) => r.neu ?? []));
      return <div className="border border-dashed border-line rounded-lg p-2 mb-1.5" data-testid="e-pastebox">
        <label className="lbl" htmlFor="e-paste">Mỗi dòng một loại: {A.map((a) => a.label).join(' · ')} · giá · {stN.toLowerCase()} (giá, tồn tuỳ chọn; bỏ giá gõ -). VD 21 1.6 41000 25</label>
        <textarea className="fld" id="e-paste" rows={4} value={ptxt} onChange={(e) => setPtxt(e.target.value)} />
        <div className="text-[12.5px] max-h-40 overflow-auto border border-line rounded p-1.5 mt-1" data-testid="e-pv">{rows.length ? <><b>{ok.length} dòng đọc được: {nw} loại mới, {ok.length - nw} cập nhật giá</b>{rows.length - ok.length > 0 && <b> · {rows.length - ok.length} lỗi</b>}
          {neu.length > 0 && <div>Giá trị mới (thêm vào danh mục dùng chung): {neu.join(', ')}</div>}
          {rows.map((r) => <div key={r.n}>{r.err ? `⚠ dòng ${r.n}: ${r.err} — "${r.line}"` : `${r.has ? '↻' : '+'} ${vnE(E, r.k!)}${r.price ? ' · ' + fmt(r.price) + 'đ' : r.has ? '' : ' · chưa giá'}${r.st ? ` · ${stN.toLowerCase()} ${r.st}` : ''}`}</div>)}</> : <span className="text-muted">Chưa có dòng nào</span>}</div>
        <div className="flex gap-1.5 mt-1.5"><button className="btn pri" id="e-paste-go" onClick={() => { if (!ok.length) { toast('Chưa có dòng đọc được'); return; } const n = applyPaste(E, ok), ns = ok.filter((r) => r.st); if (ns.length) setStk({ ...stk, ...Object.fromEntries(ns.map((r) => [r.k!, r.st!])) }); setPaste(false); setPtxt(''); up(); toast(`Đã tạo ${n} loại mới, cập nhật ${ok.length - n} loại${ns.length ? ` · ${stN.toLowerCase()} ${ns.length} loại` : ''} · Lưu để áp`); }}>TẠO / CẬP NHẬT LOẠI</button>
          <button className="btn" onClick={() => setPaste(false)}>Đóng</button></div></div>;
    })()}
    {all.length > 0 && <>{/* O-3: cột cố định (không co giãn theo kết quả lọc) · tên loại dài cắt "…" */}
    <table className="vt stkh w-full table-fixed text-[12.5px] max-md:hidden" data-testid="v-t" onKeyDown={nav}><colgroup><col className="w-9" /><col /><col className="w-[120px]" />{cols.map(([f]) => <col key={f} className="w-[110px]" />)}{vcOn && <col className="w-[110px]" />}<col className="w-[130px]" /><col className="w-8" /></colgroup><thead><tr>
      <th className="w-8" /><th className="text-left">Loại</th><th className="nr">Giá lẻ/{mu}</th>
      {cols.map(([f, lb]) => <th key={f} className={f === 'u' || f === 'gp' || f === 'min' ? 'nr' : 'text-left'}>{f === 'u' ? (chung(E, 'u') ? E.units[1].n : 'Đơn vị') : f === 'gp' ? g0 : lb}{chung(E, f) ? '' : <span className="text-[10.5px] text-muted font-normal"> (mỗi loại)</span>}</th>)}
      {vcOn && <th className="nr" data-testid={anyVd ? 'vd-h' : undefined} title={anyVd ? 'Vốn bình quân khởi đầu của tồn gõ khi tạo hàng · trống = chờ phiếu nhập' : undefined}>{vcH}</th>}<th className="nr">{stN} ({mu})</th><th title="Số ô riêng">●</th></tr></thead>
      <tbody>{ks.slice(0, lim).map((k) => {
        const i = all.indexOf(k), n = vnE(E, k), ch = !!OV && OV.price[k] !== undefined && OV.price[k] !== V.price[k], c = nOv(E, k), ki = kInfo(k);
        return <Fragment key={k}><tr data-k={k} data-pre={pf.pre.has(k) || undefined} className={pf.pre.has(k) ? 'opacity-55' : ''} title={pf.pre.has(k) ? 'Khớp đầu số: gõ tiếp số để thu hẹp' : undefined}>
          <td><button className="btn sm !h-7 !px-1.5" id={'ex-' + i} aria-expanded={!!open[k]} aria-label={(open[k] ? 'Đóng' : 'Mở') + ' chi tiết ' + n} onClick={() => setOpen({ ...open, [k]: !open[k] })}>{open[k] ? '▾' : '▸'}</button></td>
          <td className="truncate" title={n}><b>{n}</b><span className="block text-[10.5px] text-muted truncate">{skuOf(E, k)}{ki && <> · <span data-testid="kh-how">{V.ov?.[k]?.po ? 'giá sửa tay' : kHow(ki.r, ki.n)}</span></>}</span></td>
          <td className="nr"><input className={`fld !h-7 !w-24 text-right ${ch ? 'chg' : ''} ${V.price[k] ? '' : 'need'}`} id={'vp-' + i} data-col="p" inputMode="numeric" aria-label={'Giá lẻ ' + n} placeholder="bắt buộc"
            value={V.price[k] ? fmt(V.price[k]) : ''} onChange={(e) => { V.price[k] = money(e.target.value); if (ki) ovE(E, k).po = true; up(); }} />
            {ki && !V.ov?.[k]?.po && ki.p != null && V.price[k] !== ki.p && <span className="tag ml-0.5 border-dashed" data-testid="v-off" title={`Theo khung: ${fmt(ki.p)}đ · bấm Xem trước & áp ở Khung & giá`}>≠ khung</span>}
            {ki && V.ov?.[k]?.po && <><span className="tag solid ml-0.5" data-testid="po">● riêng</span><button className="text-[12px] px-0.5 cursor-pointer" aria-label={'Trả giá ' + n + ' về theo khung'} onClick={() => { delete ovE(E, k).po; if (ki.p) V.price[k] = ki.p; tidy(E, k); up(); }}>↺</button></>}
            {ch && <span className="block text-[10.5px] text-muted">cũ <b className="text-fg">{fmt(OV!.price[k])}</b></span>}</td>
          {cols.map(([f]) => <td key={f} className={f === 'u' || f === 'gp' || f === 'min' ? 'nr' : ''}>{cell(k, i, f)}</td>)}
          {vcOn && <td className="nr">{vOk(k) ? vIn(k, n, 'vc-' + i, 'fld !h-7 !w-24 text-right', 'vc') : <span className="text-[11px] text-muted" title="Vốn bình quân tự tính từ phiếu nhập">BQ</span>}</td>}
          <td className="nr"><StkCell E={E} k={k} id={'vs-' + i} n={n} stk={stk} setStk={setStk} /></td><td className="nr">{c > 0 && <b>{c}</b>}</td></tr>
          {open[k] && <tr className="det"><td colSpan={5 + cols.length + (vcOn ? 1 : 0)} className="bg-[var(--bg2,#f5f5f5)] p-2"><div className="w-0 min-w-full overflow-x-auto">{detail(k, i, `d${i}-`)}</div></td></tr>}</Fragment>;
      })}
      {!ks.length && <tr><td colSpan={99} className="text-muted p-2">Không loại nào khớp lọc</td></tr>}</tbody></table>
    {pf.pre.size > 0 && <p className="text-[12px] text-muted my-1" data-testid="v-pre">{pf.pre.size} loại khớp đầu số (mờ, xếp dưới) · gõ tiếp số để thu hẹp</p>}
    {ks.length > lim && <div className="text-[12px] text-muted my-1" data-testid="v-more">Hiện {lim}/{ks.length} loại · lọc chip / gõ số để thu hẹp <button className="btn sm" id="v-more" onClick={() => setLim(lim + 200)}>Hiện thêm 200</button></div>}
    <div className="md:hidden flex flex-col gap-1.5" data-testid="v-cards">{ks.slice(0, lim).map((k) => {
      const i = all.indexOf(k), c = nOv(E, k);
      return <div key={k} className="border border-line rounded-lg p-1.5" data-k={k}><div className="flex flex-wrap items-center justify-between gap-1.5">
        <b>{vnE(E, k)}</b><span className="text-[12.5px]">{V.price[k] ? fmt(V.price[k]) + 'đ' : <b>chưa giá</b>} · tồn {n2(V.stock[k] ?? 0)}{stk[k] ? ' → ' + stk[k] : ''}{c ? ' · ● ' + c : ''}</span>
        <button className="btn sm" id={'cx-' + i} onClick={() => setOpen({ ...open, [k]: !open[k] })}>{open[k] ? 'Đóng' : 'Chi tiết'}</button></div>
        {open[k] && <div className="mt-1.5"><label className="lbl" htmlFor={`m${i}-p`}>Giá lẻ / {mu}</label><input className="fld" id={`m${i}-p`} inputMode="numeric" value={V.price[k] ? fmt(V.price[k]) : ''} onChange={(e) => { V.price[k] = money(e.target.value); up(); }} />
          {anyVd && !cdOf(k) && <><label className="lbl" htmlFor={`m${i}-vd`}>Vốn đầu / {mu} <span className="font-normal text-muted">(trống = chờ phiếu nhập)</span></label>{vIn(k, vnE(E, k), `m${i}-vd`, 'fld')}</>}
          {detail(k, i, `m${i}-`)}</div>}</div>;
    })}</div></>}
    {cnt && <CountModal E={E} stN={stN} isNew={isNew} onClose={() => setCnt(false)} onDone={(m) => { setCnt(false); setStk({ ...stk, ...m }); toast(`${Object.keys(m).length} loại đã đếm điền vào cột ${stN} · LƯU để ra phiếu điều chỉnh`); }} />}
    <p className="text-[11.5px] text-muted mt-1" data-testid="v-lg">mờ = theo chung · <b>đậm ●</b> = riêng · ↺ = về chung · <b>-</b> = bỏ qua · chi tiết: nút ? / F1</p>
  </div>;
}

/* T-4: loại khớp mọi từ đang gõ (ô Tìm loại, Đếm nhanh): phi 21, 21 1.6, b52 */
export const kHit = (E: Product, k: string, tk: string[]) => tk.every((t) => specHit(E, k, t) || vparts(k).some((v) => { const a = norm(v); return a === t || a.replace(/[^\d.,]/g, '').replace(',', '.') === t.replace(',', '.'); })
  || (/[^\d.,]/.test(t) && norm(`${vnE(E, k)} ${skuOf(E, k)}`).includes(t)));
/* T-4: ô tồn gõ thẳng ở bảng loại (2b5 = 2 bó 5 cây); trống = không đổi; dưới ô ghi cũ → mới (±) */
function StkCell({ E, k, id, n, stk, setStk }: { E: Product; k: string; id: string; n: string; stk: Record<string, string>; setStk: (m: Record<string, string>) => void }) {
  const cur = E.variants!.stock[k] ?? 0, s = stk[k] ?? '', x = parseStk(E, s), d = x && !('err' in x) ? Math.round((x.v - cur) * 1000) / 1000 : 0;
  return <><input className={`fld !h-7 !w-20 text-right ${d ? 'chg' : ''} ${x && 'err' in x ? 'bad' : ''}`} id={id} data-col="st" autoComplete="off" aria-label={'Tồn ' + n} placeholder={qf(cur)} value={s}
    title={x && 'err' in x ? x.err : 'Gõ tồn mới · 2b5 = 2 ' + (E.units[1]?.n ?? 'đơn vị phụ') + ' 5 ' + E.units[0].n + ' · trống = không đổi'}
    onChange={(e) => { const m = { ...stk }; if (e.target.value.trim()) m[k] = e.target.value; else delete m[k]; setStk(m); }} />
    {d !== 0 && <span className="block text-[10.5px] text-muted" data-testid="st-chg">{qf(cur)} → <b className="text-fg">{qf(x && !('err' in x) ? x.v : cur)}</b> ({d > 0 ? '+' : '−'}{qf(Math.abs(d))})</span>}</>;
}
/* T-4 · Đếm nhanh (Alt+E): gõ loại Enter → SL Enter → loại tiếp; trùng nhiều loại thì chọn bằng phím chữ / số hiện trên nút */
function CountModal({ E, stN, isNew, onClose, onDone }: { E: Product; stN: string; isNew: boolean; onClose: () => void; onDone: (m: Record<string, string>) => void }) {
  const [L, setL] = useState<[string, string][]>([]), [k, setK] = useState<string | null>(null), [amb, setAmb] = useState<[string, string][]>([]);
  const kq = useRef<HTMLInputElement>(null), qq = useRef<HTMLInputElement>(null), [msg, toast0] = useState('');
  const pick = (x: string) => { setK(x); setAmb([]); kq.current!.value = vnE(E, x); qq.current!.focus(); };
  /* nhãn chọn nhanh: chữ đầu của phần khác nhau nếu không trùng, không thì 1…9 */
  const keysOf = (ks: string[]): [string, string][] => {
    const j = vparts(ks[0]).findIndex((_, i) => new Set(ks.map((x) => vparts(x)[i])).size > 1), ch = ks.map((x) => norm(vparts(x)[j] ?? '')[0] ?? '');
    return ks.slice(0, 9).map((x, i) => [new Set(ch).size === ks.length && /[a-z]/.test(ch[i]) ? ch[i] : String(i + 1), x]);
  };
  const find = () => {
    const t = kq.current!.value, hit = vkeys(E).filter((x) => kHit(E, x, specToks(t)));
    if (!hit.length) { toast0(`Không có loại "${t}"`); return; }
    if (hit.length === 1) pick(hit[0]); else setAmb(keysOf(hit));
  };
  const add = () => {
    const q = qq.current!.value, x = parseStk(E, q);
    if (!k || !x || 'err' in x) { toast0(x && 'err' in x ? x.err : 'Gõ loại rồi SL'); return; }
    setL([[k, q.trim()], ...L.filter((y) => y[0] !== k)]); setK(null); kq.current!.value = ''; qq.current!.value = ''; kq.current!.focus();
  };
  return <Modal size="md" title={'Đếm nhanh · ' + (E.name || 'hàng mới')} onClose={onClose}
    footer={<><span className="flex-1" /><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="cn-ok" disabled={!L.length} onClick={() => onDone(Object.fromEntries(L))}>ĐIỀN VÀO CỘT {stN.toUpperCase()} · Ctrl+Enter</button></>}>
    <div className="text-[12.5px]" data-testid="cn">
      <p className="text-muted mt-0">Gõ loại (VD {vkeys(E)[0] ? vparts(vkeys(E)[0]).join(' ') : '21 1.6'}) Enter → SL Enter → loại tiếp theo.</p>
      <div className="flex gap-1.5"><input ref={kq} className="fld flex-1" id="cn-k" autoFocus autoComplete="off" placeholder="loại · Enter" aria-label="Loại cần đếm"
        onKeyDown={(e) => {
          const a = amb.find((x) => x[0] === e.key.toLowerCase());
          if (amb.length && a && !e.ctrlKey && !e.altKey) { e.preventDefault(); pick(a[1]); return; }
          if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); find(); }
        }} onChange={() => { setK(null); setAmb([]); }} />
        <input ref={qq} className="fld !w-28" id="cn-q" autoComplete="off" placeholder={'SL (' + E.units[0].n + ')'} aria-label="Số lượng đếm được" onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); add(); } }} /></div>
      {amb.length > 0 && <div className="alert warn my-1.5 flex flex-wrap gap-1" data-testid="cn-amb">Có {amb.length} loại:{amb.map(([c, x]) => <button key={x} className="btn sm" onClick={() => pick(x)}><kbd className="font-bold">{c.toUpperCase()}</kbd>&nbsp;{vnE(E, x)}</button>)}<span className="text-muted">gõ phím trên nút</span></div>}
      {msg && <p className="text-danger my-1" role="alert">{msg}</p>}
      <div className="border border-line rounded p-1.5 mt-1.5" data-testid="cn-l">{L.length ? <><b>{L.length} loại</b> · {L.map(([x, q]) => `${vnE(E, x)}: ${q}`).join(' · ')}<br /><span className="text-muted">Loại không gõ: {isNew ? 'tồn = 0' : 'giữ tồn cũ'}.</span></> : 'Chưa đếm loại nào.'}</div>
    </div>
  </Modal>;
}

/* ô mô tả riêng của loại trong chi tiết (tên phụ, thông số, kệ, ảnh) */
export function DescCells({ E, k, pf, up }: { E: Product; k: string; pf: string; up: () => void }) {
  const o = E.variants!.ov?.[k];
  return <Items>
    {(['alias', 'spec'] as const).map((f) => <Item key={f} k={LB[f]}><TCell E={E} k={k} f={f} id={pf + 'c-' + f} up={up} /></Item>)}
    <Item k="Ảnh"><button className={`btn sm ${o?.img ? 'pri' : ''}`} aria-pressed={o?.img} id={pf + 'ci'} onClick={() => { const w = ovE(E, k); if (w.img) delete w.img; else w.img = true; tidy(E, k); up(); }}>{o?.img ? '● ảnh riêng' : 'ảnh hàng'}</button></Item>
    <Item k={LB.shelf}><TCell E={E} k={k} f="shelf" id={pf + 'c-shelf'} up={up} /></Item>
    <Item k="Kích thước"><SzIn id={pf + 'c-sz'} label={'Kích thước riêng ' + vnE(E, k)} v={o?.sz} cat={E.cat} ph={E.sz?.length ? 'theo hàng: ' + fmtSz(E.sz) : 'VD 30x62x17'} onV={(v) => { setSz(E, k, v); up(); }} /></Item>
  </Items>;
}

/* U-3: bật / tắt chung đơn vị, đổi qua lại không mất dữ liệu. Trả câu báo.
   chung → riêng: chép đơn vị chung (theo hệ số của loại) vào từng loại; riêng → chung: gom tên, hệ số / % hay gặp nhất thành chung,
   loại khác thành ô riêng ●, loại không có đơn vị đó = "-" (không dùng) */
export function uSwitch(E: Product, on: boolean): string {
  const V = E.variants!, mu = E.units[0].n, ks = vkeys(E);
  if (!on) {
    for (const k of ks) {
      const o = ovE(E, k), us = unitsOf(E, k).slice(1).map((u) => ({ n: u.n, f: u.f, ...(u.disc ? { disc: u.disc } : {}) }));
      o.us = us;
      if (E.saleUnit !== mu && us.some((u) => u.n === E.saleUnit)) o.su = E.saleUnit;
      if (E.buyUnit !== mu && us.some((u) => u.n === E.buyUnit)) o.bu = E.buyUnit;
      delete o.u; tidy(E, k);
    }
    return 'Đơn vị: mỗi loại tự đặt — đã chép đơn vị chung vào từng loại';
  }
  const names: string[] = [], fs: Record<string, number[]> = {}, ds: Record<string, number[]> = {};
  for (const k of ks) for (const u of V.ov?.[k]?.us ?? []) { if (!names.includes(u.n)) names.push(u.n); (fs[u.n] ??= []).push(u.f); (ds[u.n] ??= []).push(u.disc ?? 0); }
  const most = (a: number[]) => { const c = new Map<number, number>(); a.forEach((x) => c.set(x, (c.get(x) ?? 0) + 1)); return [...c].sort((x, y) => y[1] - x[1])[0][0]; };
  const o0 = V.ov?.[ks[0]];
  E.units = [E.units[0], ...names.map((n) => ({ n, f: most(fs[n]), ...(most(ds[n]) ? { disc: most(ds[n]) } : {}) }))];
  E.saleUnit = o0?.su && names.includes(o0.su) ? o0.su : mu; E.buyUnit = o0?.bu && names.includes(o0.bu) ? o0.bu : mu;
  for (const k of ks) {
    const o = ovE(E, k), us = o.us ?? [], m: Record<string, number> = {};
    names.forEach((n, i) => { const u = us.find((y) => y.n === n); if (!u) m[n] = 0; else if (u.f !== E.units[i + 1].f) m[n] = u.f; });
    delete o.us; delete o.su; delete o.bu; if (Object.keys(m).length) o.u = m; tidy(E, k);
  }
  return 'Đơn vị: dùng chung — loại có hệ số khác thành ô riêng ●, loại không có đơn vị ghi "-"';
}

export function ChgModal({ list, onClose, onSave }: { list: string[]; onClose: () => void; onSave: () => void }) {
  return <Modal size="md" title={`Thay đổi chưa lưu (${list.length})`} onClose={onClose}
    footer={<><span className="flex-1" /><button className="btn" onClick={onClose}>Sửa tiếp</button><button className="btn pri" onClick={() => { onClose(); onSave(); }}>LƯU {list.length} THAY ĐỔI</button></>}>
    <ul className="text-[12.5px] pl-4 m-0" data-testid="chg-l">{list.map((x, i) => <li key={i}>{x}</li>)}</ul>
  </Modal>;
}
