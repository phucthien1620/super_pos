/* Hồ sơ v3 (DUYỆT WIREFRAME Hàng hoá · Hồ sơ v3, docs/wireframes/hang-hoa-ho-so-v3.html): khối Giá · kho DÙNG CHUNG cho
   hàng thường (k = null, sửa thẳng) và chi tiết ▸ của một loại (k = mã loại; ô theo chung hiện mờ, gõ = riêng ●, ↺ = trả về).
   Ô giá: gõ số = tiền, thêm % = % giảm so với Lẻ cùng đơn vị, - = chưa có / không áp; nút /bó ⇄ /cây cạnh ô đơn vị phụ (G-1…G-3); "Hiện" đ | %.
   Bỏ tick chung đơn vị: dòng đơn vị là đơn vị riêng của loại (U-1…U-4) — tên, hệ số, % giảm, bán / mua sửa ngay trên dòng.
   Giá hiển thị tính bằng đúng hàm của POS (lib/pricing) trên bản đang sửa. */
import { ChevronRight } from 'lucide-react';
import { Fragment, useState, useEffect, useRef } from 'react';
import { GR, grK, money, unitItems, vkeys } from '../lib/items';
import { baseOf, costOf, fmt, gpOf, isNa, r100, tiersOf, tierN, unitFixed, unitsOf } from '../lib/pricing';
import type { InputHTMLAttributes, ReactNode } from 'react';
import type { Product, Tiers, Unit, VOv } from '../lib/types';
import { Combo } from '../ui/Combo';
import { rvTxt } from '../lib/small';

/* người dùng 2026-11-28 (lỗi): bỏ đơn vị chung → dọn mọi chỗ còn trỏ tên đó (hệ số / giá ĐV × nhóm / bậc thang / bán-mua mặc định của từng loại,
   bậc thang chung, bán-mua mặc định của hàng); trước chỉ xoá hệ số → loại có "mua mặc định = thùng" chặn lưu "chưa có hệ số đơn vị mua" */
/* đổi tên đơn vị chung: mọi chỗ trỏ tên cũ theo tên mới */
export function renUnit(E: Product, i: number, v: string) {
  const o = E.units[i].n;
  const mv = <T,>(r?: Record<string, T>) => { if (r && r[o] !== undefined) { r[v] = r[o]; delete r[o]; } }, tz = (t?: Tiers) => { for (const g of Object.values(t ?? {})) mv(g); };
  E.units[i].n = v;
  for (const x of Object.values(E.variants?.ov ?? {})) { mv(x.u); mv(x.ugp); tz(x.tiers); if (x.su === o) x.su = v; if (x.bu === o) x.bu = v; }
  tz(E.tiers);
  for (const b of E.bars ?? []) if (b.u === o) b.u = v;
  if (E.saleUnit === o) E.saleUnit = v;
  if (E.buyUnit === o) E.buyUnit = v;
}
export function dropUnit(E: Product, j: number) {
  const n = E.units[j].n, mu = E.units[0].n, tz = (t?: Tiers) => { for (const g of Object.values(t ?? {})) delete g[n]; };
  E.units.splice(j, 1);
  for (const x of Object.values(E.variants?.ov ?? {})) {
    delete x.u?.[n]; delete x.ugp?.[n]; tz(x.tiers);
    if (x.su === n) delete x.su;
    if (x.bu === n) delete x.bu;
  }
  tz(E.tiers);
  for (const b of E.bars ?? []) if (b.u === n) b.u = mu; /* như máy chủ: mã vạch của đơn vị đã bỏ → đơn vị chính */
  if (!E.units.some((y) => y.n === E.saleUnit)) E.saleUnit = mu;
  if (!E.units.some((y) => y.n === E.buyUnit)) E.buyUnit = mu;
}

export const n2 = (v: number) => String(v).replace('.', ',');
export const numv = (s: string) => { const t = s.trim().replace(',', '.'); return t === '' ? null : +t; };
/* ô số thập phân: giữ chữ đang gõ ("2," trước khi gõ "5") tới khi rời ô; trước đây đọc ngay ra số rồi ghi lại → mất dấu phẩy, không gõ được 2,5 */
export function DecIn({ v, set, ...rest }: { v: number | null | undefined; set: (x: number | null) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [t, setT] = useState<string | null>(null);
  return <input {...rest} inputMode="decimal" autoComplete="off" value={t ?? (v == null ? '' : n2(v))}
    onChange={(e) => { setT(e.target.value); set(numv(e.target.value)); }} onBlur={(e) => { setT(null); rest.onBlur?.(e); }} />;
}
export const ovE = (E: Product, k: string): VOv => ((E.variants!.ov ??= {})[k] ??= {});
/* dọn phần riêng rỗng để không gửi {} lên máy chủ (tiers {} giữ: = riêng không bậc) */
export const tidy = (E: Product, k: string) => {
  const o = E.variants?.ov?.[k]; if (!o) return;
  for (const f of ['u', 'gp', 'ugp'] as const) if (o[f] && !Object.keys(o[f]!).length) delete o[f];
  if (o.ugp) for (const [u, m] of Object.entries(o.ugp)) if (!Object.keys(m).length) delete o.ugp[u];
  if (o.ugp && !Object.keys(o.ugp).length) delete o.ugp;
  if (o.gx && !o.gx.length) delete o.gx;
  if (!Object.keys(o).length) delete E.variants!.ov![k];
};
/* H-6: tuỳ chọn nhớ theo từng máy */
const lsGet = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* chế độ riêng tư */ } };
export function usePref<T extends string>(k: string, d: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => lsGet(k, d) as T);
  return [v, (x: T) => { lsSet(k, x); setV(x); }];
}

/* nhóm giá của hàng (chung) và của loại (chung trừ nhóm riêng gx) */
export const gsOf = (E: Product) => GR().filter((g) => E.gp?.[g]);
export const gsK = (E: Product, k: string | null) => [...gsOf(E), ...(k ? (E.variants?.ov?.[k]?.gx ?? []).filter((g) => !E.gp?.[g]) : [])];
/* đơn vị của ngữ cảnh (dòng của bảng giá): hàng thường / chung → E.units; bỏ tick chung đơn vị → đơn vị chính chung + đơn vị riêng của loại */
export const ownU = (E: Product, k: string | null) => k != null && !!E.variants && E.ch?.u === false;
export const UL = (E: Product, k: string | null): Unit[] => (ownU(E, k) ? [E.units[0], ...(E.variants!.ov?.[k!]?.us ?? [])] : E.units);
/* G-1…G-3: ô giá đơn vị phụ gõ theo đơn vị của dòng ('row', mặc định) hoặc đơn vị chính × hệ số ('main'); nhớ theo ô, trên máy này (D-4) */
const CMK = 'spos.hs.cm';
const CM: Record<string, 'main'> = (() => { try { return JSON.parse(localStorage.getItem(CMK) ?? '{}'); } catch { return {}; } })();
export const cmKey = (E: Product, k: string | null, n: string, g: string) => `${E.id || 'new'}|${k ?? ''}|${n}|${g}`;
export const cmGet = (key: string): 'row' | 'main' => CM[key] ?? 'row';
export const cmSet = (key: string, m: 'row' | 'main') => { if (m === 'main') CM[key] = 'main'; else delete CM[key]; try { localStorage.setItem(CMK, JSON.stringify(CM)); } catch { /* chế độ riêng tư */ } };
/* "21000/cây" · "330000/bó": đơn vị gõ kèm sau số → chọn cách gõ của ô */
export const sfx = (x: string, mu: string, un: string): { x: string; m?: 'row' | 'main' } | null => {
  const r = /^(.*?)\s*\/\s*([^\d\s/][^/]*)$/.exec(x); if (!r) return null;
  const n = r[2].trim().toLowerCase();
  return { x: r[1].trim(), m: n === mu.toLowerCase() ? 'main' : n === un.toLowerCase() ? 'row' : undefined };
};
/* (1) hàng ngay ngắn: nhãn bên trái cùng cột, nội dung một dòng; cỡ điện thoại mỗi ô một dòng */
export const Row = ({ lb, tid, children }: { lb: string; tid?: string; children: ReactNode }) => <div className="grid grid-cols-[72px_minmax(0,1fr)] max-sm:grid-cols-1 gap-x-2.5 gap-y-1 border-t border-dashed border-line first:border-t-0 py-1.5" data-testid={tid} data-row={lb}>
  <span className="text-[12px] font-bold pt-1.5 max-sm:pt-0" data-lb>{lb}</span><div className="min-w-0">{children}</div></div>;
export const Items = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 max-sm:flex-col max-sm:items-stretch">{children}</div>;
export const Item = ({ k, tid, children }: { k: ReactNode; tid?: string; children: ReactNode }) => <span className="inline-flex items-center gap-1.5 text-[12.5px] max-sm:grid max-sm:grid-cols-[72px_minmax(0,1fr)]" data-testid={tid} data-it>
  <span className="text-[11.5px] text-muted whitespace-nowrap max-sm:whitespace-normal">{k}</span><span className="inline-flex flex-wrap items-center gap-1 min-w-0">{children}</span></span>;
export const tierTxt = (t: Tiers | undefined) => {
  const n = tierN(t);
  return !n ? 'không bậc' : ['Lẻ', ...GR()].filter((g) => tierN(t, g)).map((g) => `${g} ${tierN(t, g)}`).join(' · ') + ' bậc';
};

/* giá 1 đơn vị (dòng j của E.units) của loại k cho nhóm g, như POS (không bậc). null = loại không dùng đơn vị / chưa có giá */
export function cellPx(E: Product, k: string | null, j: number, g: string): number | null {
  const u = unitsOf(E, k).find((x) => x.n === UL(E, k)[j]?.n); if (!u) return null;
  const b = baseOf(E, k) || 0;
  if (!j) return g === 'Lẻ' ? b : gpOf(E, k, g);
  if (!ownU(E, k) && isNa(E, j, g)) return null;
  const fx = unitFixed(E, u, g, k);
  if (fx) return fx;
  if (!u.w) return null; /* HHM-1 B1: đơn vị phụ chưa có giá riêng / % giảm / "= giá × hệ số" → chưa có giá (POS hỏi giá) */
  const gm = g === 'Lẻ' ? b : gpOf(E, k, g);
  return gm == null ? null : r100(gm * u.f);
}
/* HHD-1 C3: đơn vị đầu tiên có giá Lẻ (đơn vị chính không bắt buộc có giá, chỉ cần ≥ 1 đơn vị) */
export const pricedJ = (E: Product, k: string | null = null) => UL(E, k).findIndex((_, j) => (cellPx(E, k, j, 'Lẻ') ?? 0) > 0);
/* giá tự tính (bỏ phần riêng của ô) để so: gõ đúng bằng giá tự tính = vẫn tự tính */
function autoPx(E: Product, k: string | null, j: number, g: string) {
  if (k == null) { const u = E.units[j], c = structuredClone(u); if (g === 'Lẻ') { delete c.fixed; delete c.disc; } else if (c.gp) delete c.gp[g]; const E2 = { ...E, units: E.units.map((x, i) => (i === j ? c : x)) }; return cellPx(E2, k, j, g); }
  const o = { ...(E.variants!.ov?.[k] ?? {}) };
  if (!j) { o.gp = { ...o.gp }; delete o.gp[g]; } else { o.ugp = structuredClone(o.ugp ?? {}); delete o.ugp[UL(E, k)[j].n]?.[g]; }
  return cellPx({ ...E, variants: { ...E.variants!, ov: { ...E.variants!.ov, [k]: o } } }, k, j, g);
}
const isOwn = (E: Product, k: string | null, j: number, g: string) => {
  const u = UL(E, k)[j];
  if (k == null) return j > 0 && (g === 'Lẻ' ? !!(u.fixed || u.disc) : u.gp?.[g] != null);
  const o = E.variants!.ov?.[k];
  return j ? o?.ugp?.[u.n]?.[g] != null : g !== 'Lẻ' && o?.gp?.[g] != null;
};
const naTog = (E: Product, j: number, g: string, on: boolean) => {
  const u = E.units[j];
  u.no = (u.no ?? []).filter((x) => x !== g);
  if (on) { u.no.push(g); if (j && g === 'Lẻ') { delete u.fixed; delete u.disc; } else if (j) delete u.gp?.[g]; }
  if (!u.no.length) delete u.no;
};

/* ghi một ô theo chuỗi gõ; trả lời nhắn (toast) hoặc '' */
export function setCell(E: Product, k: string | null, j: number, g: string, raw: string): string {
  const u = UL(E, k)[j], N = k == null, f = unitsOf(E, k).find((y) => y.n === u.n)?.f ?? u.f, mu = E.units[0].n, key = cmKey(E, k, u.n, g);
  let x = raw.trim();
  const sf = j ? sfx(x, mu, u.n) : null; if (sf) { x = sf.x; if (sf.m) cmSet(key, sf.m); } /* G-3: gõ kèm /đơn vị */
  const um = j ? cmGet(key) : 'row';
  const o = N ? null : ovE(E, k!);
  const clear = () => {
    if (N) { if (j && g === 'Lẻ') { delete u.fixed; delete u.disc; } else if (j) delete u.gp?.[g]; naTog(E, j, g, false); }
    else if (!j) delete o!.gp?.[g]; else delete o!.ugp?.[u.n]?.[g];
    if (!N) tidy(E, k!);
  };
  if (!j && g === 'Lẻ') { /* giá lẻ đơn vị chính: luôn là tiền */
    if (/%$/.test(x) || x === '-' || x === '—') return 'Giá lẻ đơn vị chính gõ bằng tiền';
    if (N) E.base = money(x); else E.variants!.price[k!] = money(x);
    return '';
  }
  if (x === '') { clear(); return ''; }
  if (x === '-' || x === '—') {
    if (N) naTog(E, j, g, true);
    else if (!j) (o!.gp ??= {})[g] = 0;
    else ((o!.ugp ??= {})[u.n] ??= {})[g] = 0;
    if (!N) tidy(E, k!);
    return N ? `${g} · ${u.n}: chưa có giá (không lên bảng giá, tem)` : !j ? `${g}: loại này không áp nhóm (khách ${g} mua giá Lẻ)` : `${g} · ${u.n}: loại này không bán giá này`;
  }
  const isP = /%$/.test(x), num = isP ? numv(x.replace(/[%−\-\s]/g, '')) ?? 0 : money(x) * (um === 'main' && j ? f : 1);
  const ref = g === 'Lẻ' ? (baseOf(E, k) || 0) * f : cellPx(E, k, j, 'Lẻ');
  if (isP && !ref) return 'Chưa có giá Lẻ để tính %';
  const m = isP ? r100(ref! * (1 - num / 100)) : num;
  if (N) {
    naTog(E, j, g, false);
    if (!j) E.gp![g] = isP ? { pct: num } : { p: m };
    else if (g === 'Lẻ') { if (isP) { u.disc = num; delete u.fixed; } else { u.fixed = m; delete u.disc; } }
    else (u.gp ??= {})[g] = m;
  } else if (!j) (o!.gp ??= {})[g] = m;
  else ((o!.ugp ??= {})[u.n] ??= {})[g] = m;
  if (j || !N) { if (isOwn(E, k, j, g) && m === autoPx(E, k, j, g)) clear(); else if (!N) tidy(E, k!); }
  const pc = ref ? Math.round((1 - m / ref) * 1000) / 10 : null;
  return `${g} · 1 ${u.n} = ${fmt(m)}đ${pc ? ` (${pc > 0 ? '−' : '+'}${n2(Math.abs(pc))}%)` : ''}${j ? ` · ${fmt(r100(m / f))}/${mu}` : ''}`;
}

/* một ô giá: commit khi rời ô / Enter (để gõ được "5%") */
export function PCell({ E, k, j, g, id, sh, up, toast, col }: { E: Product; k: string | null; j: number; g: string; id: string; sh: 'd' | 'p'; up: () => void; toast: (t: string) => void; col?: string }) {
  const N = k == null, u = UL(E, k)[j], f = unitsOf(E, k).find((y) => y.n === u.n)?.f ?? u.f, mu = E.units[0].n, na = isNa(E, j, g) && (N || !j), key = cmKey(E, k, u.n, g), um = j ? cmGet(key) : 'row';
  const v = cellPx(E, k, j, g), own = isOwn(E, k, j, g), main = !j && g === 'Lẻ';
  const ref = g === 'Lẻ' ? (j ? (baseOf(E, k) || 0) * f : null) : cellPx(E, k, j, 'Lẻ');
  /* % đã gõ (giá nhóm theo % của hàng thường, % giảm đơn vị) hiện đúng số đã gõ, không tính lùi từ giá đã làm tròn */
  const typed = N ? (!j && g !== 'Lẻ' ? E.gp?.[g]?.pct : j && g === 'Lẻ' && !u.fixed ? u.disc : undefined) : undefined;
  const pc = typed != null ? typed : v != null && ref ? Math.round((1 - v / ref) * 1000) / 10 : null;
  const off = !N && !j && g !== 'Lẻ' && E.variants!.ov?.[k!]?.gp?.[g] === 0, noU = !N && j > 0 && E.variants!.ov?.[k!]?.ugp?.[u.n]?.[g] === 0;
  const show = na || off || noU ? '—' : v == null || (main && !v) ? '' : sh === 'p' && pc != null && !main ? n2(pc) + '%' : fmt(um === 'main' && j ? r100(v / f) : v);
  const faded = !main && !own && !na && !(N && !j); /* hàng thường: giá nhóm ở đơn vị chính là giá đặt của hàng */
  const sub: string[] = [];
  if (na) sub.push(`chưa có giá · POS tính ${fmt(g === 'Lẻ' ? r100((baseOf(E, k) || 0) * f) : cellPx(E, k, j, 'Lẻ') ?? 0)} (giá lẻ)`);
  if (v != null && !na && !off && !noU) { if (sh === 'd' && pc) sub.push((pc > 0 ? '−' : '+') + n2(Math.abs(pc)) + '%'); if (sh === 'p' && pc != null && !main) sub.push(fmt(v)); if (j) sub.push(um === 'main' ? `= ${fmt(v)}/${u.n}` : `= ${fmt(r100(v / f))}/${mu}`); }
  const [txt, setTxt] = useState<string | null>(null);
  const commit = (s: string) => { setTxt(null); const m = setCell(E, k, j, g, s); up(); if (m) toast(m); };
  /* HHM-1 B1: ô Lẻ đơn vị phụ trống = chưa có giá · nút "= giá chính × hệ số" (dấu mul) · ↺ bỏ dấu về chưa có giá */
  const lu = UL(E, k)[j], nop = j > 0 && g === 'Lẻ' && v == null && !na && !off && !noU && !lu?.w, mulOn = j > 0 && g === 'Lẻ' && !!lu?.mul && !own;
  const setMul = (on: boolean) => { if (on) lu.mul = true; else delete lu.mul; up(); toast(on ? `${u.n} = giá ${mu} × ${n2(f)}` : `${u.n}: chưa có giá (POS hỏi giá)`); };
  const resetBtn = (own || off || noU || (N && na)) && !main && !(N && !j && !na);
  return <span className="inline-flex flex-col items-end">
    <span className="inline-flex items-center">
      <input className={`fld !h-7 !w-[92px] text-right ${own || (N && !j && !main) ? 'font-bold' : ''} ${own && !N ? 'ov' : ''} ${main && !v && !(N && pricedJ(E) > 0) ? 'need' : ''}`} id={id} data-col={col} inputMode="text" autoComplete="off"
        aria-label={`Giá ${g} 1 ${u.n}${N ? '' : ' (' + (own ? 'riêng' : 'theo chung') + ')'}`} title="Gõ số = tiền · thêm % = % giảm so với Lẻ · - = chưa có / không áp · xoá trống = tự tính"
        placeholder={nop ? 'chưa có giá' : faded ? show : main ? (N && pricedJ(E) > 0 ? 'chưa có giá' : 'bắt buộc') : ''} value={txt ?? (faded ? '' : show)}
        onFocus={(e) => e.target.select()} onChange={(e) => setTxt(e.target.value)} onBlur={() => { if (txt != null) commit(txt); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { if (!e.ctrlKey && !e.metaKey) e.preventDefault(); if (txt != null) commit(txt); } else if (e.key === 'Escape' && txt != null) { e.stopPropagation(); setTxt(null); } }} />
      {j > 0 && <button type="button" className={`btn sm !h-6 !px-1 !text-[11px] ml-0.5 ${um === 'main' ? 'pri' : ''}`} id={id + '-m'} aria-pressed={um === 'main'}
        aria-label={`Ô ${g} ${u.n}: đang gõ theo ${um === 'main' ? `giá 1 ${mu} × ${n2(f)}` : `giá 1 ${u.n}`} · bấm để đổi`} title={`Bấm (Space / Enter) đổi: gõ giá 1 ${u.n} ⇄ gõ giá 1 ${mu} rồi nhân hệ số · hoặc gõ kèm /${mu} hay /${u.n} sau số`}
        onClick={() => { cmSet(key, um === 'main' ? 'row' : 'main'); up(); }}>/{um === 'main' ? mu : u.n}</button>}
      {mulOn && !resetBtn && <button type="button" className="text-[12px] px-0.5 cursor-pointer" id={id + '-nomul'} aria-label={`Bỏ "= giá ${mu} × hệ số" của ${u.n}: chưa có giá`} title="Bỏ tự tính: chưa có giá (POS hỏi giá)" onClick={() => setMul(false)}>↺</button>}
      {resetBtn && <button className="text-[12px] px-0.5 cursor-pointer" aria-label={`Trả giá ${g} ${u.n}${N ? '' : ' ' + k} về tự tính`} title="Trả về tự tính / theo chung" onClick={() => { setCell(E, k, j, g, ''); up(); }}>↺</button>}
    </span>
    {nop && <button type="button" className="btn sm !h-6 !px-1.5 !text-[11px] mt-0.5" id={id + '-mul'} data-testid="pb-mul" title={`Điền sẵn: giá 1 ${mu} × ${n2(f)}`}
      onClick={() => setMul(true)}>= {mu} × {n2(f)}{baseOf(E, k) ? ` (${fmt(r100((baseOf(E, k) || 0) * f))})` : ''}</button>}
    {nop && <span className="tag bad !h-4 !px-1 text-[10.5px] mt-0.5" data-testid="pb-nop">chưa có giá</span>}
    {sub.length > 0 && <span className="text-[10.5px] text-muted whitespace-nowrap" id={id + '-s'}>{sub.join(' · ')}</span>}
  </span>;
}

/* tiêu đề cột nhóm: hàng thường ✕ = bỏ nhóm; loại: nhóm chung ✕ = không áp cho loại này, ↺ = áp lại; nhóm riêng ● ✕ = bỏ */
function GHead({ E, k, g, up, onRm }: { E: Product; k: string | null; g: string; up: () => void; onRm: (g: string) => void }) {
  if (g === 'Lẻ') return <>Lẻ</>;
  if (k == null) return <>{g} <button className="text-[11px] px-0.5 cursor-pointer" aria-label={`Bỏ nhóm giá ${g} khỏi hàng này`} onClick={() => onRm(g)}>✕</button></>;
  const o = E.variants!.ov?.[k], chung = !!E.gp?.[g], off = o?.gp?.[g] === 0;
  if (!chung) return <>{g} <b>●</b> <button className="text-[11px] px-0.5 cursor-pointer" aria-label={`Bỏ nhóm riêng ${g} của loại này`} onClick={() => { const x = ovE(E, k); x.gx = (x.gx ?? []).filter((n) => n !== g); delete x.gp?.[g]; for (const m of Object.values(x.ugp ?? {})) delete m[g]; tidy(E, k); up(); }}>✕</button></>;
  return <>{g} <span className="text-[10.5px] text-muted font-normal max-sm:hidden">{off ? '' : 'chung'}</span>{off && <b className="text-[10.5px]"> không áp</b>}{' '}
    {off ? <button className="text-[11px] px-0.5 cursor-pointer" aria-label={`Áp lại nhóm ${g} cho loại này`} onClick={() => { delete ovE(E, k).gp![g]; tidy(E, k); up(); }}>↺</button>
      : <button className="text-[11px] px-0.5 cursor-pointer" aria-label={`Không áp nhóm ${g} cho loại này`} onClick={() => { (ovE(E, k).gp ??= {})[g] = 0; up(); }}>✕</button>}</>;
}

/* HHO-2 C: bảng rộng hơn khung → mép phải mờ + nút › cuộn tới cột còn lại */
function XScroll({ children }: { children: ReactNode }) {
  const r = useRef<HTMLDivElement>(null), [more, setMore] = useState(false);
  useEffect(() => { const e = r.current!, f = () => setMore(e.scrollWidth - e.clientWidth - e.scrollLeft > 4), ro = new ResizeObserver(f); ro.observe(e); if (e.firstElementChild) ro.observe(e.firstElementChild); e.addEventListener('scroll', f, { passive: true }); return () => { ro.disconnect(); e.removeEventListener('scroll', f); }; }, []);
  return <div className="relative min-w-0"><div ref={r} className="overflow-x-auto">{children}</div>
    {more && <div className="absolute inset-y-0 right-0 w-14 flex items-start justify-end bg-gradient-to-l from-surface to-transparent pointer-events-none"><button type="button" className="btn sm !px-1.5 pointer-events-auto" data-testid="pt-more" aria-label="Xem các cột giá bên phải" title="Còn cột bên phải" onClick={() => r.current?.scrollBy({ left: 200, behavior: 'smooth' })}><ChevronRight size={14} /></button></div>}</div>;
}
/* bảng giá đơn vị × nhóm + gõ theo / hiện + thêm nhóm + bậc thang */
export function PriceBlock({ E, k, pf, up, toast, onTier, onRmGroup, onAddGroup, noU, von, mgr }: {
  E: Product; k: string | null; pf: string; up: () => void; toast: (t: string) => void; onTier: () => void; onRmGroup: (g: string) => void; onAddGroup: (g: string) => void; noU?: boolean /* CBX-1: combo một đơn vị */; von?: boolean /* HHD-1 C2: cột Vốn / đv + Lãi (Chủ / Người nhà) */; mgr?: boolean /* QD-1: Chủ / Người nhà bật quy đổi ngược */;
}) {
  const [sh, setSh] = usePref<'d' | 'p'>('spos.hs.sh', 'd');
  const N = k == null, V = E.variants, mu = E.units[0].n, gs = gsK(E, k), cols = ['Lẻ', ...gs], left = GR().filter((g) => !gs.includes(g) && (N || !E.gp?.[g]));
  const gId = (g: string) => (g === 'Lẻ' ? 'L' : String(GR().indexOf(g)));
  const cid = (j: number, g: string) => pf + (!j && g === 'Lẻ' ? 'e-base' : !j ? 'gp-' + gId(g) : g === 'Lẻ' ? 'u-p-' + j : `ug-${j}-${gId(g)}`);
  const unitName = (i: number, v: string) => { renUnit(E, i, v); up(); };
  const naCols = (j: number) => cols.filter((g) => j || g !== 'Lẻ'), rowNaAll = (j: number) => naCols(j).length > 0 && naCols(j).every((g) => isNa(E, j, g));
  const rowNa = (j: number) => { const on = !rowNaAll(j); naCols(j).forEach((g) => naTog(E, j, g, on)); up(); toast(`Dòng ${E.units[j].n}: ${on ? 'chưa có giá (—), không lên bảng giá' : 'máy tự tính lại'}`); };
  const own = !N && V!.ov?.[k!]?.u, t = N ? E.tiers : tiersOf(E, k), tOwn = !N && V!.ov?.[k!]?.tiers != null, OU = ownU(E, k), US = UL(E, k), o = OU ? ovE(E, k!) : null;
  /* đơn vị riêng của loại (U-1…U-4): tên, hệ số, % giảm, bán / mua mặc định, bỏ, thêm */
  const us = () => (o!.us ??= []);
  const vu = (j: number, v: string) => { /* đổi tên đơn vị riêng (hệ số, % giảm sửa thẳng qua DecIn) */
    const u = us()[j - 1], old = u.n;
    const n = v.trim(); if (!n || US.some((x, i) => i !== j && x.n === n)) { toast('Tên đơn vị trống hoặc trùng'); up(); return; } u.n = n; for (const x of ['su', 'bu'] as const) if (o![x] === old) o![x] = n; if (o!.ugp?.[old]) { o!.ugp[n] = o!.ugp[old]; delete o!.ugp[old]; }
    up();
  };
  const vuDel = (j: number) => { const n = us()[j - 1].n; us().splice(j - 1, 1); for (const x of ['su', 'bu'] as const) if (o![x] === n) delete o![x]; if (o!.ugp) delete o!.ugp[n]; tidy(E, k!); up(); toast(`Bỏ đơn vị ${n} của ${k} (giá đặt riêng theo đơn vị này bỏ theo, D-3)`); };
  const sbOn = (n: string, x: 'su' | 'bu') => (OU ? (o![x] ?? mu) === n : (x === 'su' ? E.saleUnit : E.buyUnit) === n);
  const sbSet = (n: string, x: 'su' | 'bu') => { if (OU) { if (n === mu) delete o![x]; else o![x] = n; tidy(E, k!); } else if (x === 'su') E.saleUnit = n; else E.buyUnit = n; up(); };
  const sb = (n: string, j: number) => (['su', 'bu'] as const).map((x) => <button key={x} type="button" className={`btn sm !h-6 !px-1.5 ${sbOn(n, x) ? 'pri' : ''}`} id={`${pf}u${x}${j}`} aria-pressed={sbOn(n, x)}
    aria-label={`${x === 'su' ? 'Bán' : 'Mua'} mặc định ${n}`} title={`Đơn vị ${x === 'su' ? 'bán' : 'mua'} mặc định`} onClick={() => sbSet(n, x)}>{x === 'su' ? 'bán' : 'mua'}</button>);
  return <div data-testid={pf + 'pt-box'}>
    <XScroll><table className="pm pmc w-auto" data-testid={pf + 'pt'}>
      <thead><tr><th className="text-left"><span className="inline-flex items-center gap-1 font-normal text-[11.5px] text-muted">Hiện
        <button className={`btn sm !h-6 ${sh === 'd' ? 'pri' : ''}`} id={pf + 'sh-d'} aria-pressed={sh === 'd'} onClick={() => setSh('d')}>đ</button>
        <button className={`btn sm !h-6 ${sh === 'p' ? 'pri' : ''}`} id={pf + 'sh-p'} aria-pressed={sh === 'p'} onClick={() => setSh('p')}>%</button></span></th>{cols.map((g) => <Fragment key={g}><th className="nr whitespace-nowrap"><GHead E={E} k={k} g={g} up={up} onRm={onRmGroup} /></th>{von && g === 'Lẻ' && <><th className="nr whitespace-nowrap font-normal text-[11.5px] text-muted">Vốn / đv</th><th className="nr whitespace-nowrap font-normal text-[11.5px] text-muted">Lãi</th></>}</Fragment>)}</tr></thead>
      <tbody>{US.map((u, j) => {
        const uf = unitsOf(E, k).find((x) => x.n === u.n)?.f;
        const lab = !j ? <span className="inline-flex items-center gap-1 whitespace-nowrap">{N ? <Combo id={pf + 'u-n-0'} label="Tên đơn vị chính" type="unit" create free ph="VD cái" wrap="w-20 flex-none" items={unitItems} value={u.n} onPick={(v) => unitName(0, v)} /> : <b>{u.n}</b>}
          <span className="text-[10.5px] text-muted">chính{!N && !OU ? `${E.saleUnit === u.n ? ' · bán' : ''}${E.buyUnit === u.n ? ' · mua' : ''}` : ''}</span>{OU && sb(u.n, 0)}</span>
          : OU ? <span className="inline-flex items-center gap-1 flex-nowrap">
            {/* tên: ô gợi ý như đơn vị chung; không gắn key theo giá trị (trước đây đổi tên / hệ số thì React dựng lại ô kế bên → Tab mất con trỏ) */}
            <Combo id={`${pf}un${j}`} text={(v) => v} label={`Tên đơn vị ${j} ${k}`} type="unit" create free ph="VD bó" wrap="w-20 flex-none" items={unitItems} value={u.n} onPick={(v) => { if (v.trim() !== u.n) vu(j, v); }} /> =
            <DecIn className={`fld !h-7 !w-14 text-right ${!u.f && sbOn(u.n, 'bu') ? 'need' : ''}`} id={`${pf}uf${j}`} placeholder="?" aria-label={`Hệ số ${u.n} ${k}`} v={u.f || null} set={(x) => { u.f = x ?? 0; up(); }} /> {mu} −
            <DecIn className="fld !h-7 !w-12 text-right" id={`${pf}ud${j}`} aria-label={`% giảm ${u.n} ${k}`} v={u.disc || null} placeholder="0" set={(x) => { if (x) u.disc = x; else delete u.disc; up(); }} />%
            {sb(u.n, j)}<button className="btn sm ghost !h-6 !px-1.5" id={`${pf}ux${j}`} aria-label={`Bỏ đơn vị ${u.n} của ${k}`} onClick={() => vuDel(j)}>✕</button></span>
          : N ? <span className="inline-flex items-center gap-1 flex-nowrap"><Combo id={pf + 'u-n-' + j} label={'Tên đơn vị ' + (j + 1)} type="unit" create free ph="VD bịch" wrap="w-20 flex-none" items={unitItems} value={u.n} onPick={(v) => unitName(j, v)} />
            = <DecIn className="fld !h-7 !w-14 text-right" id={pf + 'u-f-' + j} aria-label={'Hệ số ' + u.n} v={u.f || null} set={(x) => { u.f = x ?? 0; up(); }} /> {mu}</span>
          : <span className="inline-flex items-center gap-1 whitespace-nowrap">{u.n} = <UIn E={E} k={k!} j={j} pf={pf} up={up} /> {mu}</span>;
        const tools = N && <span className="inline-flex gap-0.5 ml-1">{sb(u.n, j)}
          {!j && mgr && <button type="button" id={pf + 'u-nkg'} className={`btn sm !h-6 !px-1.5 max-sm:!h-11 whitespace-nowrap ${u.nkg ? 'pri' : ''}`} aria-pressed={!!u.nkg} aria-label="NCC tính tiền theo kg"
            title="NKG-1: phiếu nhập hỏi số kg × giá/kg (thành tiền tự tính, giá mỗi đơn vị = thành tiền ÷ SL) · nhớ giá/kg lần trước · tồn, bán vẫn theo đơn vị này" onClick={() => { if (u.nkg) delete u.nkg; else u.nkg = true; up(); }}>NCC theo kg</button>}
          {j > 0 && <button type="button" id={pf + 'u-w-' + j} className={`btn sm !h-6 !px-1.5 ${u.w ? 'pri' : ''}`} aria-pressed={!!u.w} aria-label={'Đơn vị cân ' + u.n}
            title="POS-5b đơn vị cân (VD kg): POS áp giá thì đổi cả dòng sang đơn vị này, gõ số cân thật" onClick={() => { if (u.w) delete u.w; else u.w = true; up(); }}>cân</button>}
          {j > 0 && mgr && <button type="button" id={pf + 'u-rv-' + j} className={`btn sm !h-6 !px-1.5 max-sm:!h-11 ${u.rv ? 'pri' : ''}`} aria-pressed={!!u.rv} aria-label={'Quy đổi ngược theo ' + u.n}
            title={`QD-1: POS hiện 1 ${US[0].n} ≈ bao nhiêu ${u.n || 'đơn vị này'} (ô hàng, giỏ, Alt+I) · một đơn vị / hàng`} onClick={() => { const on = !!u.rv; E.units.forEach((x) => delete x.rv); if (!on) u.rv = true; up(); }}>ngược</button>}
          {j > 0 && u.rv && u.f > 0 && <span className="text-[11px] text-muted num whitespace-nowrap self-center" data-testid={pf + 'u-rv-t-' + j}>1 {US[0].n} {rvTxt(1, u)}</span>}
          {naCols(j).length > 0 && <button type="button" id={pf + 'u-na-' + j} className={`btn sm !h-6 !px-1.5 ${rowNaAll(j) ? 'pri' : ''}`} aria-pressed={rowNaAll(j)} aria-label={'Chưa có giá cả dòng ' + u.n} title="Đặt — (chưa có giá) cho mọi ô của dòng; bấm lại = máy tự tính" onClick={() => rowNa(j)}>—</button>}
          {j > 0 && <button className="btn sm ghost !h-6 !px-1.5" aria-label={'Bỏ đơn vị ' + u.n} onClick={() => { dropUnit(E, j); up(); }}>✕</button>}</span>;
        if (j && !uf) return <tr key={j}><td>{lab}{tools}</td><td colSpan={cols.length + (von ? 2 : 0)} className="text-[11.5px] text-muted">{own && own[u.n] === 0 ? `loại này không dùng ${u.n}` : <b className="text-fg">chưa có hệ số{sbOn(u.n, 'bu') ? ' (đơn vị mua: bắt buộc)' : ''}</b>}</td></tr>;
        return <tr key={j}><td>{lab}{tools}</td>{cols.map((g) => <Fragment key={g}><td data-l={'Giá ' + g} className={`nr ${N && isNa(E, j, g) ? 'na' : ''}`}><PCell E={E} k={k} j={j} g={g} id={cid(j, g)} sh={sh} up={up} toast={toast} /></td>{von && g === 'Lẻ' && <VonCells E={E} k={k} j={j} f={uf ?? u.f} pf={pf} />}</Fragment>)}</tr>;
      })}</tbody></table></XScroll>
    <div className="text-[11px] text-muted mt-0.5" data-testid={pf + 'pm-lg'}>Ô giá: <b className="text-fg">đậm</b> = giá đặt riêng · mờ = để trống, máy tự tính · gõ <b>5%</b> = giảm % so với Lẻ · gõ <b>-</b> = {N ? 'chưa có giá (không lên bảng giá, tem)' : 'không áp / không bán giá này'}</div>
    <div className="flex flex-wrap items-center gap-1.5 mt-1 mb-2 text-[12.5px]">
      {N && !noU && <button className="btn add sm" id={pf + 'u-add'} onClick={() => { E.units.push({ n: '', f: 10 }); up(); setTimeout(() => document.getElementById(pf + 'u-n-' + (E.units.length - 1))?.focus()); }}>+ Đơn vị phụ</button>}
      {OU && <button className="btn add sm" id={pf + 'uadd'} onClick={() => { let n = 'đv' + (US.length + 1); while (US.some((x) => x.n === n)) n += '+'; us().push({ n, f: 0 }); up(); setTimeout(() => (document.getElementById(`${pf}un${US.length}`) as HTMLInputElement | null)?.select()); }}>+ Đơn vị phụ</button>}
      {left.length > 0 && <Combo id={pf + 'g-add'} label={N ? 'Thêm nhóm giá' : 'Thêm nhóm giá riêng cho loại này'} type="grp" ph={N ? '+ Nhóm giá ▾' : '+ Nhóm riêng ▾'} wrap="w-44 max-w-full" value=""
        items={() => left.map((g) => ({ v: g, t: g, s: `gợi ý −${Math.round((1 - grK(g)) * 100)}%` }))} onPick={(g) => { if (g) onAddGroup(g); }} />}
      <span>Bậc thang: <b data-testid={pf + 'tt'}>{tierTxt(t)}</b>{tOwn ? ' ●' : ''}</span>
      <button className="btn sm" id={pf + 'tier'} onClick={onTier}>{N ? 'Sửa' : tOwn ? 'Sửa (riêng)' : 'Sửa · đang theo chung'}</button>
      {!gs.length && <span className="text-[11.5px] text-muted">Chưa có nhóm giá: mọi khách mua giá Lẻ.</span>}
    </div>
  </div>;
}

/* HHD-1 C2 ("đồng ý" 2026-12-02, wireframe hhd-1.html W2): vốn quy ra đơn vị của dòng (vốn đơn vị chính × hệ số) · lãi so với giá Lẻ của dòng;
   lỗ / dưới giá sàn (sàn theo đơn vị chính × hệ số) ghi bằng chữ, không chỉ màu */
export const vonU = (E: Product, k: string | null, f: number) => { const c = costOf(E, k) || (k == null ? E.cost0 || 0 : 0); return c > 0 ? r100(c * f) : null; };
export function laiOf(E: Product, k: string | null, j: number, f: number): { t: string; bad: boolean } | null {
  const v = cellPx(E, k, j, 'Lẻ'), c = vonU(E, k, f);
  if (!v || c == null) return null;
  const pc = Math.round(((v - c) / v) * 100);
  if (v < c) return { t: `lỗ ${pc}%`, bad: true };
  if (E.floor && v < r100(E.floor * f)) return { t: `${pc}% · dưới sàn`, bad: true };
  return { t: pc + '%', bad: false };
}
function VonCells({ E, k, j, f, pf }: { E: Product; k: string | null; j: number; f: number; pf: string }) {
  const c = vonU(E, k, f), l = laiOf(E, k, j, f);
  return <><td data-l="Vốn" className="nr num text-[12px] text-muted whitespace-nowrap" data-testid={`${pf}von-${j}`}>{c == null ? '—' : fmt(c)}</td>
    <td data-l="Lãi" className={`nr num text-[12px] whitespace-nowrap ${l?.bad ? 'text-danger font-bold' : ''}`} data-testid={`${pf}lai-${j}`}>{l ? l.t : '—'}</td></>;
}

/* ô hệ số đơn vị phụ của một loại (mờ = chung; - = không dùng; trống = chung) */
export function UIn({ E, k, j, pf, up, tb }: { E: Product; k: string; j: number; pf: string; up: () => void; tb?: boolean }) {
  const u = E.units[j], o = E.variants!.ov?.[k]?.u?.[u.n], c = E.ch?.u === false ? null : u.f || null, isO = o != null, i = vkeys(E).indexOf(k);
  const [txt, setTxt] = useState<string | null>(null); /* giữ chữ đang gõ ("4," trước khi gõ "8") */
  return <span className="inline-flex items-center">
    <input className={`fld !h-7 !w-14 text-right ${isO && c != null ? 'font-bold ov' : ''} ${!isO && c == null && u.n === E.buyUnit ? 'need' : ''}`} id={`${pf}cu${j}-${tb ? 't' + i : i}`} data-col={'u' + j} inputMode="decimal" autoComplete="off"
      aria-label={`Hệ số ${u.n} ${k}${isO ? ' (riêng)' : ' (chung)'}`} title={`Gõ số = riêng loại này · - = loại này không dùng ${u.n} · trống = theo chung`}
      placeholder={c == null ? (u.n === E.buyUnit ? 'bắt buộc' : 'mỗi loại') : n2(c)} value={txt ?? (isO ? (o === 0 ? '-' : n2(o!)) : '')} onBlur={() => setTxt(null)}
      onChange={(e) => { setTxt(e.target.value); const s = e.target.value.trim(), x = ovE(E, k); x.u ??= {}; const v = numv(s); if (s === '' || v === c) delete x.u[u.n]; else if (/^[-—]$/.test(s)) x.u[u.n] = 0; else if (v != null && v >= 0) x.u[u.n] = v; tidy(E, k); up(); }} />
    {isO && c != null && <button className="text-[12px] px-0.5 cursor-pointer" aria-label={`Trả ${u.n} ${k} về chung`} onClick={() => { delete ovE(E, k).u![u.n]; tidy(E, k); up(); }}>↺</button>}
    {o === 0 && <span className="text-[10.5px] text-muted ml-0.5">không dùng</span>}
  </span>;
}
