/* Lát P · P-1 / P-2 (DUYỆT WIREFRAME Bán hàng · Lát P, 2026-10-18; wireframe pos.html): hộp chọn loại chia theo hàng.
   Hàng 1 (đầu hộp): tên · nhóm giá (F6, chỉ để xem; THÊM mới áp cho bill — A1) · [Chỉ hàng này | ⇄ Cả dòng hàng · n hãng] (Alt+L — A3) · Bảng giá · Ma trận.
   Hàng 2 (lọc): ô lọc + "chỉ còn hàng"; mỗi thuộc tính 1 dòng chip cuộn ngang ‹ › (R-1), tối đa 3 dòng + "Lọc thêm" (R-2); chip gạch = hết hàng.
   Hàng 3: bảng Loại · (Hãng) · Giá · Tồn · SL · ĐV · Thành tiền (D2), tiêu đề đứng yên (R-3), chỉ loại có thật; dòng đang đứng mở dòng phụ bậc thang +
   giá đơn vị phụ của đúng loại (Alt+T). Chân: "Đã chọn …" (bấm = chỉ hiện loại đã chọn) + THÊM / CẬP NHẬT GIỎ.
   Cả dòng hàng: hàng cùng Dòng hàng có cùng bộ thuộc tính; chip / cột "Hàng" (POS đợt 24/10: chữ phân biệt giữa các hàng; Chủ bật / tắt chip: shop.brandChips); thuộc tính kiểu Số không có dòng chip; ★ rẻ nhất cùng thông số;
   hàng khác bộ thuộc tính ghi "không so được"; mỗi dòng giỏ thuộc đúng hàng của hãng. Ma trận (Alt+X) giữ như VAR-04/06 */
import { ArrowLeftRight, ChevronLeft, ChevronRight, Ellipsis, Flag, Grid3x3, List, Minus, Plus, Table2, X } from 'lucide-react';
import { lowV, GRA } from '../lib/items';
import { cf } from '../lib/cc';
import { Fragment, useEffect, useRef, useState } from 'react';
import { byId, settings, shop } from '../data/mock';
import { calc, costOf, fmt, groupOf, groupPrice, lastOf, quoteOf, r3, skuOf, specV, suOf, tiersOf, unitOf, unitsOf } from '../lib/pricing';
import { norm, qtyQ } from '../lib/search';
import type { Product } from '../lib/types';
import { alOf, alTxt, attrs, brandOf, hangCut, hangLab, mateWord, mates, misfits, natural, noteMatch, noteScope, PREMAX, specHit, specPre, stars, valsAs, vn, vparts } from '../lib/variant';
import { useQuery } from '@tanstack/react-query';
import { askApi, openAsk } from '../lib/ask';
import { Modal } from '../ui/Modal';
import { usePos } from './usePos';
import { lab } from '../lib/attr';
import { specToks } from '../lib/attr';
import { fmtSz, szOf } from '../lib/size';

type Row = { id: number; key?: number; pid: string; vid: string | null; unit: string; t: string };
let rid = 0;
const num = (t: string) => parseFloat(t.replace(',', '.')) || 0;
const txt = (n: number) => String(n).replace('.', ',');

/* Danh sách ↔ Ma trận: mỗi quầy nhớ lần xem trước (máy này); hướng ma trận: phiên này → mặc định Chủ đặt → thuộc tính nhiều giá trị làm hàng.
   ponytail: mặc định của Chủ lưu localStorage giả lập máy chủ; chuyển về backend (dùng chung mọi quầy) khi có API */
const VIEW = 'spos.varview.v1', AX = 'spos.varax.v1';
let view0: string | null = null;
const viewGet = () => { if (view0 == null) try { view0 = localStorage.getItem(VIEW); } catch { /* chế độ riêng tư */ } return view0 ?? 'list'; };
const viewSet = (v: string) => { view0 = v; try { localStorage.setItem(VIEW, v); } catch { /* bỏ qua */ } };
type Ax = { r: number; c: number };
const axSess: Record<string, Ax> = {};
const axStore = (): Record<string, Ax> => { try { return JSON.parse(localStorage.getItem(AX) || '{}'); } catch { return {}; } };
function axOf(p: Product): Ax {
  const A = attrs(p), x = axSess[p.id] ?? axStore()[p.id];
  if (x && x.r < A.length && x.c < A.length && x.r !== x.c) return x;
  const o = A.map((_, i) => i).sort((i, j) => A[j].values.length - A[i].values.length || i - j);
  return { r: o[0], c: o[1] ?? -1 };
}
/* dòng phụ: bậc thang theo nhóm đang xem + giá đơn vị phụ, của đúng loại (Hồ sơ v3: bậc thang / đơn vị riêng từng loại — B6).
   DUYỆT WIREFRAME POS · Hộp chọn loại · dòng bậc thang: loại không bậc + không đơn vị phụ → '' (không mở dòng phụ, bỏ chữ "không bậc thang") */
const tierTxt = (p: Product, k: string, g: string) => {
  const tl = Object.entries(tiersOf(p, k)[g] ?? {}).flatMap(([u, xs]) => xs.map((x) => `từ ${txt(x.min)} ${u}: ${x.t === '%' ? '−' + txt(x.v) + '%' : fmt(x.v)}`));
  return tl.length ? 'bậc thang ' + tl.join(' · ') : '';
};
function subTxt(p: Product, k: string, g: string) {
  const us = unitsOf(p, k), a: string[] = [], tt = tierTxt(p, k, g);
  if (tt) a.push(tt);
  us.slice(1).forEach((u) => a.push(`${u.n} (${txt(u.f)} ${us[0].n}) ${fmt(calc({ pid: p.id, vid: k, unit: u.n, qty: 1, override: null }, g).unitPrice)}`));
  return a.join(' · ');
}
const scr = (e: React.MouseEvent, d: number) => { const s = (e.currentTarget.parentElement as HTMLElement).querySelector('[data-scr]'); if (s) s.scrollLeft += d * 220; };

export function VariantModal({ pid, pre, q: q0 = '', all: all0 = false, onClose, onPrl }: { pid: string; pre?: number; q?: string; all?: boolean; onClose: () => void; onPrl?: (line: string, ph: string) => void }) {
  const pos = usePos(), b = pos.bill, p = byId(pid), A = attrs(p), two = A.length === 2, M = p.variants ? mates(p) : [];
  /* KH: số lần khách hỏi các loại chưa có của hàng này (ô "—" hiện "hỏi n") */
  const aq = useQuery({ queryKey: ['asks', 0], queryFn: () => askApi.list(0), enabled: !!p.variants, staleTime: 30_000 });
  const asks = (k: string) => aq.data?.find((r) => r.st === 'mo' && r.kind === 'v' && r.pid === pid && r.vk === k)?.all ?? 0;
  /* POS đợt 24/10 · cột / chip "Hàng" thay Hãng / Thương hiệu: chỉ chữ phân biệt (C-1 · C-2) */
  const hl = (x: Product) => hangLab(x, M), mw = M.length > 1 ? mateWord(M) : 'hãng';
  const [all, setAll] = useState(all0 && M.length > 1);
  const [loaded, setLoaded] = useState<string[]>(() => (all0 && M.length > 1 ? M.map((x) => x.id) : [pid]));
  const orig = b.lines.filter((l) => loaded.includes(l.pid));
  const [rows, setRows] = useState<Row[]>(() => {
    const ls = b.lines.filter((l) => (all0 && M.length > 1 ? M.some((x) => x.id === l.pid) : l.pid === pid));
    return ls.length ? ls.map((l) => ({ id: rid++, key: l.key, pid: l.pid, vid: l.vid, unit: l.unit, t: txt(l.qty) })) : p.variants ? [] : [{ id: rid++, pid, vid: null, unit: p.saleUnit, t: '1' }];
  });
  const [tx, setTx] = useState<Record<string, string>>({}); /* chữ đang gõ ở dòng chưa chọn (vd "0,") */
  const [q, setQ] = useState(q0), [lf, setLf] = useState<Record<number, string>>({}), [br, setBr] = useState('');
  const [inst, setInst] = useState(false), [more, setMore] = useState(false), [only, setOnly] = useState(false), [sub, setSub] = useState(true), [cur, setCur] = useState('');
  const g0 = groupOf(b), [gv, setGv] = useState(g0), g = gv; /* A1: nhóm đang xem; bill đổi khi THÊM */
  const [mx, setMx] = useState(() => two && !all && viewGet() === 'mx');
  const [open, setOpen] = useState(!p.variants || mx);
  const [ax, setAx] = useState(() => axOf(p));
  const fRef = useRef<HTMLInputElement>(null);
  const preT = txt(pre ?? 1);
  const id = (q: string, k: string | null) => q + '|' + k;

  const row = (k: string, qid = pid) => rows.find((r) => r.pid === qid && r.vid === k);
  /* chọn loại k của hàng qid; vừa bỏ dòng trong giỏ cùng loại thì lấy lại đúng dòng đó (không thành "mới") */
  const put = (rs: Row[], k: string, t: string, unit?: string, qid = pid): Row[] => {
    const r = rs.find((x) => x.pid === qid && x.vid === k);
    if (r) return rs.map((x) => (x === r ? { ...x, t, unit: unit ?? x.unit } : x));
    const o = orig.find((l) => l.pid === qid && l.vid === k && !rs.some((x) => x.key === l.key));
    return [...rs, { id: rid++, key: o?.key, pid: qid, vid: k, unit: unit ?? o?.unit ?? suOf(byId(qid), k), t }];
  };
  const setK = (k: string, t: string, qid = pid) => {
    if (num(t) > 0) { setRows(put(rows, k, t, undefined, qid)); setTx({ ...tx, [id(qid, k)]: '' }); }
    else { setRows(rows.filter((r) => !(r.pid === qid && r.vid === k))); setTx({ ...tx, [id(qid, k)]: t }); }
  };
  const step = (k: string, d: number, qid = pid) => {
    const r = row(k, qid);
    if (!r) { if (d > 0) setRows(put(rows, k, preT, undefined, qid)); return; }
    const n = r3(num(r.t) + d);
    if (n <= 0) { setRows(rows.filter((x) => x !== r)); setTx({ ...tx, [id(qid, k)]: '' }); } else setRows(put(rows, k, txt(n), undefined, qid));
  };
  const toggleAll = (on: boolean) => {
    if (on && M.length < 2) return;
    if (on) {
      const add = b.lines.filter((l) => M.some((x) => x.id === l.pid) && !loaded.includes(l.pid));
      setRows([...rows, ...add.map((l) => ({ id: rid++, key: l.key, pid: l.pid, vid: l.vid, unit: l.unit, t: txt(l.qty) }))]);
      setLoaded([...new Set([...loaded, ...M.map((x) => x.id)])]); setMx(false); setOpen(false);
    }
    setAll(on); setBr(''); setLf({}); setCur('');
    pos.toast(on ? `Cả dòng hàng ${p.line}: ${M.length} ${mw} · ★ = rẻ nhất cùng thông số` : 'Chỉ ' + p.name);
    setTimeout(() => fRef.current?.focus());
  };

  const nNew = rows.filter((r) => r.key == null).length;
  const nEdit = rows.filter((r) => { const o = orig.find((l) => l.key === r.key); return o && (o.qty !== num(r.t) || o.unit !== r.unit); }).length;
  const nDel = orig.filter((l) => !rows.some((r) => r.key === l.key)).length;
  const can = (rows.length > 0 || nDel > 0) && rows.every((r) => num(r.t) > 0);
  const label = orig.length ? `CẬP NHẬT GIỎ${nNew ? ` · +${nNew} mới` : ''}${nEdit ? ` · ${nEdit} sửa` : ''}${nDel ? ` · −${nDel} bỏ` : ''}` : `THÊM ${rows.length} DÒNG VÀO GIỎ`;
  const rc = (r: Row) => calc({ pid: r.pid, vid: r.vid, unit: r.unit, qty: num(r.t), override: null }, g);
  const sum = rows.reduce((s, r) => s + rc(r).total, 0);
  const save = () => {
    for (const qid of [...new Set([...loaded, ...rows.map((r) => r.pid)])]) pos.replaceLines(qid, rows.filter((r) => r.pid === qid).map((r) => ({ key: r.key, vid: r.vid, unit: r.unit, qty: num(r.t) })));
    if (g !== g0) pos.edit((x) => { x.group = g; });
    pos.toast(`Đã cập nhật giỏ: +${nNew} mới · ${nEdit} sửa · −${nDel} bỏ${g !== g0 ? ` · Bill: ${g0} → ${g}` : ''}`);
    onClose();
  };
  const grpNext = () => { if (b.cust.type === 'nv') return; const gs = GRA(); setGv(gs[(gs.indexOf(gv) + 1) % gs.length]); };

  /* hàng 3: loại có thật của hàng / cả dòng hàng, theo giá trị rồi theo hãng */
  const stockOf = (qp: Product, k: string) => qp.variants?.stock[k];
  const canSell = (qp: Product, k: string) => stockOf(qp, k) !== undefined && (stockOf(qp, k)! > 0 || settings.allowNegative);
  const items = p.variants ? (all ? M : [p]).flatMap((qp) => Object.keys(qp.variants!.stock).map((k) => ({ p: qp, k, v: valsAs(p, qp, k) })))
    .sort((x, y) => { for (let i = 0; i < x.v.length; i++) { const c = x.v[i].localeCompare(y.v[i], 'vi', { numeric: true }); if (c) return c; } return brandOf(x.p).localeCompare(brandOf(y.p)); }) : [];
  const qq = qtyQ(q), toks = specToks(qq ? qq.q : q);
  /* từ trùng giá trị thuộc tính ("inox", "m8") chỉ so với thuộc tính, không so tên / hãng ("Inox Việt"); số chỉ khớp đúng giá trị (4 ≠ 14) */
  const valTok = new Set(toks.filter((t) => items.some((it) => specHit(it.p, it.k, t))));
  const brandsOn = shop.brandChips !== false;
  type It = (typeof items)[number];
  const pass = (it: It, skip?: number | 'br') => {
    if (skip !== 'br' && all && br && hl(it.p) !== br) return false;
    if (it.v.some((v, i) => skip !== i && lf[i] && v !== lf[i])) return false;
    if (inst && !((stockOf(it.p, it.k) ?? 0) > 0)) return false;
    if (only && !row(it.k, it.p.id)) return false;
    return toks.every((t) => specHit(it.p, it.k, t) || (looseT.has(t) && specPre(it.p, it.k, t)) || (!valTok.has(t) && /[^\d.]/.test(t) && norm(`${it.p.name} ${it.p.alias} ${it.p.brand} ${vn(it.p, it.k)} ${skuOf(it.p, it.k)}`).includes(t)));
  };
  /* O-1: từ số chưa khớp đúng loại nào → khớp đầu số; loại khớp đầu số xếp dưới, mờ */
  const looseT = new Set(toks.filter((t) => /^\d+$/.test(t) && !valTok.has(t)));
  const preIt = (it: It) => toks.some((t) => looseT.has(t) && !specHit(it.p, it.k, t));
  const ks0 = items.filter((it) => pass(it)), ks = [...ks0.filter((it) => !preIt(it)), ...ks0.filter(preIt).slice(0, PREMAX)], sell = ks.filter((it) => canSell(it.p, it.k)), star = all ? stars(items, g) : new Set<string>();
  const hasSz = items.some((it) => !!szOf(it.p, it.k)?.length); /* Kích thước: cột chỉ hiện khi có loại có kích thước */
  const curId = cur; /* chỉ dòng con trỏ thật sự đứng (ô lọc = không dòng nào; trước đây mặc định dòng đầu) */
  const chipRows = [...(all && brandsOn ? [{ i: 'br' as const, label: 'Hàng', pre: '', vals: [...new Set(items.map((it) => hl(it.p)))] }] : []),
    ...A.flatMap((a, i) => (a.kind === 'so' ? [] /* thuộc tính kiểu Số: không dòng chip, gõ số ở ô lọc */ : [{ i, label: a.label, pre: a.pre ?? '', vals: natural([...new Set(items.map((it) => it.v[i]))]) }]))];

  const go = (i: number) => { const n = document.getElementById('vr-' + i) as HTMLInputElement | null; if (!n) return false; n.focus(); n.select(); return true; };
  const back = () => { fRef.current?.focus(); fRef.current?.select(); };
  /* Enter ở chỗ không phải ô nhập / nút (bảng, ô xổ đơn vị, vùng trống sau khi bấm chuột) và "/" khi không gõ → về ô lọc (trước chỉ Enter ở ô SL) */
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement, typing = /^(INPUT|TEXTAREA)$/.test(t.tagName), inBox = t === document.body || !!t.closest?.('[data-modal]');
      if (!inBox || document.querySelectorAll('[data-modal]').length > 1) return; /* hộp con (ghi chú, bảng giá…) đang mở: để hộp đó xử lý */
      if ((e.key === 'Enter' && !typing && !/^(BUTTON|A)$/.test(t.tagName)) || (e.key === '/' && !typing)) { e.preventDefault(); back(); }
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  });
  const esc = (e: React.KeyboardEvent) => { if (!q) return false; e.preventDefault(); e.stopPropagation(); setQ(''); back(); return true; };
  const keyF = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { esc(e); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); go(0); return; }
    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (!qq) { go(0); return; }
    if (sell.length !== 1) { pos.toast(sell.length ? `Còn ${sell.length} loại khớp: gõ thêm thông số${all ? ' hoặc tên hãng' : ''}` : 'Không có loại nào khớp'); return; }
    const it = sell[0], u = qq.unit && unitsOf(it.p, it.k).find((x) => norm(x.n) === norm(qq.unit)), t = txt(qq.qty);
    setRows(put(rows, it.k, t, u ? u.n : undefined, it.p.id)); setQ('');
    pos.toast(`Đã chọn ${t} ${u ? u.n : row(it.k, it.p.id)?.unit ?? suOf(it.p, it.k)} × ${all ? hl(it.p) + ' ' : ''}${vn(it.p, it.k)} · gõ tiếp loại khác, Ctrl+Enter thêm vào giỏ`);
  };
  const keyRow = (e: React.KeyboardEvent<HTMLInputElement>, i: number, k: string, qid: string) => {
    if (e.key === 'Escape') { esc(e); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); go(i + 1); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); if (!go(i - 1)) back(); return; }
    if (e.key === '+' || e.key === '-') { e.preventDefault(); step(k, e.key === '+' ? 1 : -1, qid); requestAnimationFrame(() => go(i)); return; }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (!e.currentTarget.value && pre) setK(k, preT, qid); back(); }
  };

  /* ghi chú đặc thù: mọi loại → đầu popup; gắn riêng loại → dưới dòng (Ma trận: ⚑ trên ô + liệt kê đầu popup) */
  const notes = b.cust.notes.filter((n) => n.pid === pid);
  const rowNotes = (qid: string, k: string) => b.cust.notes.filter((n) => n.pid === qid && (n.vid || n.at) && noteMatch(n, { pid: qid, vid: k }));
  const costTxt = (qp: Product, k: string) => { const s = groupPrice(qp, k, g, 1).price, c = costOf(qp, k); return pos.canCost ? `V ${cf(c)} · L ${s ? Math.round(((s - c) * 100) / s) : 0}% · NK ${cf(lastOf(qp, k))} · NCC ${cf(quoteOf(qp, k))}` : 'V ' + pos.costTxt(qp, k); };
  const toggleView = () => { const v = !mx; viewSet(v ? 'mx' : 'list'); setMx(v); setOpen(v); };
  const putAx = (x: Ax) => { axSess[pid] = x; setAx(x); };
  const ph0 = lf[0] || (vparts(rows.find((r) => r.vid && r.pid === pid)?.vid)[0] ?? '');
  const stock = p.variants?.stock ?? {};
  const list = !!p.variants && !mx;
  const names = rows.map((r) => { const qp = byId(r.pid); return (r.vid ? (all && r.pid !== pid ? hl(qp) + ' ' : '') + vn(qp, r.vid) : qp.name) + '×' + r.t; });

  const tools = <>
    <label className="inline-flex items-center gap-1 text-[12px] text-muted font-normal" title="Xem giá theo nhóm (F6); bấm THÊM mới đổi nhóm giá của bill">Nhóm giá
      <select id="v-g" className="fld !h-8 !w-auto" aria-label="Nhóm giá" value={gv} disabled={b.cust.type === 'nv'} onChange={(e) => setGv(e.target.value)}>
        {GRA().map((x) => <option key={x}>{x}</option>)}</select><kbd className="max-sm:hidden">F6</kbd>
      {gv !== g0 && <span className="tag solid" data-testid="v-gnote">bill {g0} → {gv} khi THÊM</span>}</label>
    {M.length > 1 && <span className="inline-flex" data-testid="v-all">
      <button className={`btn sm rounded-r-none ${all ? '' : 'pri'}`} aria-pressed={!all} onClick={() => toggleAll(false)}>Chỉ hàng này</button>
      <button className={`btn sm rounded-l-none ${all ? 'pri' : ''}`} aria-pressed={all} data-k="l" title={`So các hãng cùng dòng ${p.line} (Alt+L)`} onClick={() => toggleAll(!all)}><ArrowLeftRight />Cả dòng hàng · {M.length} {mw}</button></span>}
    <span className="flex-1 max-sm:hidden" />
    {p.line && onPrl && <button className="btn sm max-sm:hidden" data-testid="v-prl" title={`Bảng giá tư vấn các hãng cùng dòng ${p.line} (in cho khách)`} onClick={() => onPrl(p.line!, ph0)}><Table2 />Bảng giá</button>}
    {two && !all && <button className="btn sm max-sm:hidden" data-k="x" data-testid="v-view" title="Đổi cách xem (Alt+X)" onClick={toggleView}>{mx ? <><List />Danh sách</> : <><Grid3x3 />Ma trận</>}</button>}
  </>;
  const menu = ((p.line && onPrl) || (two && !all)) ? <details className="relative sm:hidden" data-testid="v-menu"><summary className="btn ghost ib sm list-none" aria-label="Thêm"><Ellipsis /></summary>
    <div className="absolute right-0 top-full z-20 flex flex-col gap-1 p-1 bg-surface border border-line rounded-md shadow-[var(--sh-lg)] whitespace-nowrap">
      {p.line && onPrl && <button className="btn sm" onClick={() => onPrl(p.line!, ph0)}><Table2 />Bảng giá</button>}
      {two && !all && <button className="btn sm" onClick={toggleView}>{mx ? <><List />Danh sách</> : <><Grid3x3 />Ma trận</>}</button>}</div></details> : null;

  let vi = 0;
  return (
    <Modal size="lg" title={all ? `${p.line} · ${M.length} ${mw} · chọn loại` : `${p.name} · chọn loại`} onClose={onClose} tools={p.variants ? tools : undefined} menu={p.variants ? menu : undefined}
      footer={<>
        {p.variants && <button className={`btn mr-auto max-w-[60%] max-sm:max-w-full truncate ${only ? 'pri' : ''}`} data-testid="v-sum" aria-pressed={list ? only : open}
          title={list ? 'Bấm: chỉ hiện loại đã chọn' : 'Mở / thu khung Đã chọn'} onClick={() => (list ? setOnly(!only) : setOpen(!open))}>
          Đã chọn {rows.length} loại{names.length ? ': ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '') : ''} · <span className="num">{fmt(sum)}đ</span> {(list ? only : open) ? '▾' : '▴'}</button>}
        <button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" disabled={!can} onClick={save}>{label}</button></>}>
      <div className={list ? 'flex flex-col h-full min-h-0 gap-1.5' : ''} onKeyDown={(e) => { if (e.key === 'F6') { e.preventDefault(); grpNext(); } }}>
        {notes.filter((n) => mx || !p.variants || !(n.vid || n.at)).map((n) => (
          <div key={n.text} className={`alert ${n.level === 'warn' ? 'bad' : 'warn'} mb-1.5 flex-none`}><Flag /><div><b>Ghi chú {b.cust.name}</b>{p.variants && <span className="tag ml-1">{noteScope(n)}</span>}: "{n.text}"</div></div>
        ))}

        {!p.variants ? (
          <div className="rounded-lg border border-line p-2 mb-2"><b>{p.name}</b><div className="text-[11.5px] text-muted">{p.spec} · tồn {p.stock}</div></div>
        ) : mx ? (() => {
          const rv = natural(A[ax.r].values), cv = natural(A[ax.c].values), hdr = (i: number, v: string) => <>{lab(A[i], v)}{alOf(A[i], v) && <span className="font-normal whitespace-nowrap" data-testid="al"> ({alOf(A[i], v)})</span>}</>; /* HH-2 */
          const key = (d: string, t: string) => { const a: string[] = []; a[ax.r] = d; a[ax.c] = t; return a.join('-'); };
          return <>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11.5px] text-muted flex-1">Hàng: {A[ax.r].label} · Cột: {A[ax.c].label} · chạm ô để chọn, − + trong ô đổi SL</span>
              {pos.role === 'chu' && (
                <details className="relative">
                  <summary className="btn ghost ib sm list-none" aria-label="Thêm" title="Thêm"><Ellipsis /></summary>
                  <button className="btn sm absolute right-0 top-full z-10 whitespace-nowrap shadow-[var(--sh-lg)]" onClick={(e) => {
                    try { localStorage.setItem(AX, JSON.stringify({ ...axStore(), [pid]: ax })); } catch { /* bỏ qua */ }
                    (e.currentTarget.parentElement as HTMLDetailsElement).open = false;
                    pos.toast(`Đã đặt hướng ma trận mặc định cho ${p.name} (mọi quầy)`);
                  }}>Đặt hướng này làm mặc định (mọi quầy)</button>
                </details>
              )}
            </div>
            {/* KH-5: khung cuộn 2 chiều, dòng tiêu đề cột dính trên, cột tiêu đề hàng dính trái, ô góc dính cả hai */}
            <div className="overflow-auto max-h-[min(60vh,520px)] border border-line rounded-lg" data-testid="v-scr">
            <div className="grid gap-1 p-1 w-max min-w-full" data-testid="v-grid" style={{ gridTemplateColumns: `56px repeat(${cv.length}, minmax(64px,1fr))` }}>
              <button className="btn sm !h-auto sticky top-0 left-0 z-[3]" title="Đảo hàng ↔ cột" aria-label="Đảo hàng cột" data-testid="v-swap" onClick={() => { putAx({ r: ax.c, c: ax.r }); pos.toast('Đã đảo hàng ↔ cột'); }}><ArrowLeftRight /></button>
              {cv.map((t) => <div key={t} data-c={t} className="sticky top-0 z-[2] bg-surface-2 border-b-2 border-fg text-center text-[11.5px] font-semibold text-muted py-1">{hdr(ax.c, t)}</div>)}
              {rv.map((d) => [
                <div key={d} data-r={d} className="sticky left-0 z-[1] bg-surface-2 border-r-2 border-fg grid place-items-center text-[11.5px] font-semibold text-muted">{hdr(ax.r, d)}</div>,
                ...cv.map((t) => {
                  const k = key(d, t), s = stock[k], r = row(k), low = s != null && s <= 5, fl = rowNotes(pid, k);
                  const flag = fl.length > 0 && <Flag className="absolute top-0.5 right-0.5 size-3" aria-label={'Ghi chú: ' + fl.map((n) => n.text).join(' · ')} />;
                  const cost = pos.costOn && s !== undefined && <span className="block text-[10px] text-muted num">{costTxt(p, k)}</span>;
                  if (s === undefined) { const n = asks(k), nm = p.name + ' ' + vn(p, k); /* KH: loại chưa có → khách hỏi (đã hỏi: +1 ngay) */
                    return <button key={k} data-ask={k} className="grid place-items-center min-h-12 rounded-md border border-dashed border-line text-[10.5px] text-muted text-center cursor-pointer hover:border-muted"
                      title="Chưa có loại này · bấm = khách hỏi" aria-label={`${vn(p, k)}: chưa có · khách hỏi${n ? `, đã hỏi ${n} lần` : ''}`} onClick={() => openAsk({ kind: 'v', pid, vk: k, name: nm, quick: n > 0 })}>
                      —{n > 0 && <span className="tag !text-[10px] !px-1" data-testid="v-asked">hỏi {n}</span>}</button>; }
                  if (s <= 0 && !settings.allowNegative) return <div key={k} className="grid place-items-center min-h-12 rounded-md border border-line text-muted text-[11px]">0 · hết</div>;
                  if (!r) return (
                    <button key={k} data-vid={k} onClick={() => step(k, 1)} aria-label={`${vn(p, k)}, tồn ${s}`} title={szOf(p, k) ? 'Kích thước ' + fmtSz(szOf(p, k)) : undefined}
                      className={`relative min-h-12 touch-44 rounded-md border px-1 py-1 text-[11.5px] cursor-pointer hover:border-muted ${low ? 'border-warning/50 text-warning' : 'border-line'}`}>
                      {flag}<span className="num">{s}</span>{s <= 0 ? <><br />bán âm</> : low ? <><br />sắp hết</> : null}{cost}
                    </button>
                  );
                  return (
                    <div key={k} data-vid={k} className="relative min-h-12 rounded-md border-2 border-primary px-1 py-0.5 text-center">
                      {flag}<span className="text-[10px] text-muted">tồn {s}{r.key != null ? ' · trong giỏ' : ''}</span>
                      <div className="flex items-center justify-between gap-0.5">
                        <button className="btn ghost ib sm !h-6 !w-6" aria-label="Giảm 1" onClick={() => step(k, -1)}><Minus /></button>
                        <b className="num text-[12px]">{r.t}{r.unit !== suOf(p, r.vid) ? ' ' + r.unit : ''}</b>
                        <button className="btn ghost ib sm !h-6 !w-6" aria-label="Tăng 1" onClick={() => step(k, 1)}><Plus /></button>
                      </div>
                      {cost}
                    </div>
                  );
                }),
              ])}
            </div></div>
          </>;
        })() : <>
          {/* hàng 2 · lọc */}
          <div className="flex-none rounded-lg border border-line bg-surface-2 p-1.5" data-testid="v-flt">
            <div className="flex items-center gap-2">
              <input ref={fRef} id="v-f" className="fld !h-9 !text-[14px] flex-1 min-w-0" autoFocus autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={keyF} onFocus={() => setCur('')}
                aria-label="Lọc loại" placeholder={`Lọc: gõ thông số${all ? ' hoặc hãng (hoa sen 21 1.6)' : ' (m8 30 inox)'} · 10*… + Enter = chọn luôn SL 10`} />
              <label className="inline-flex items-center gap-1 text-[12px] whitespace-nowrap"><input type="checkbox" id="v-inst" checked={inst} onChange={(e) => setInst(e.target.checked)} /> chỉ còn hàng</label>
            </div>
            {(more ? chipRows : chipRows.slice(0, 3)).map((cr) => {
              const curV = cr.i === 'br' ? br : lf[cr.i] ?? '';
              return <div key={cr.label} className="flex items-center gap-1 mt-1 min-w-0" data-testid="v-chips">
                <span className="text-[11.5px] text-muted w-24 max-sm:w-16 flex-none truncate">{cr.label}</span>
                <button className="btn ghost ib sm flex-none" tabIndex={-1} aria-label="Cuộn trái" onClick={(e) => scr(e, -1)}><ChevronLeft /></button>
                <div className="flex gap-1 flex-nowrap overflow-x-auto flex-1 min-w-0 [scrollbar-width:none]" data-scr>
                  {['', ...cr.vals].map((v) => {
                    const on = curV === v, m = v ? items.filter((it) => (cr.i === 'br' ? hl(it.p) === v : it.v[cr.i] === v) && pass(it, cr.i)) : [], live = !v || m.some((it) => (stockOf(it.p, it.k) ?? 0) > 0);
                    const n = v ? rows.filter((r) => r.vid && (cr.i === 'br' ? hl(byId(r.pid)) === v : valsAs(p, byId(r.pid), r.vid)[cr.i] === v)).length : 0;
                    return <button key={v} className={`btn sm flex-none ${on ? 'pri' : ''} ${live ? '' : 'line-through text-muted border-dashed'}`} aria-pressed={on} title={live ? '' : m.length ? 'hết hàng' : 'không có loại khớp lọc'}
                      onClick={() => { if (cr.i === 'br') setBr(on ? '' : v); else setLf({ ...lf, [cr.i]: on && v ? '' : v }); back(); }}>{v ? cr.pre + v : 'Tất cả'}{n > 0 && <b className="num">•{n}</b>}</button>;
                  })}
                </div>
                <button className="btn ghost ib sm flex-none" tabIndex={-1} aria-label="Cuộn phải" onClick={(e) => scr(e, 1)}><ChevronRight /></button>
              </div>;
            })}
            {chipRows.length > 3 && <button className="btn ghost sm mt-1" id="v-more" onClick={() => setMore(!more)}>{more ? '− Thu lọc' : `+ Lọc thêm (${chipRows.length - 3})`}</button>}
          </div>
          {all && misfits(p).length > 0 && <div className="flex-none text-[11.5px] text-muted border border-dashed border-line rounded px-2 py-0.5" data-testid="v-bad">Không so được (khác thuộc tính): {misfits(p).map((x) => `${x.name} (${attrs(x).map((a) => a.label).join(' × ')})`).join(', ')}</div>}
          {/* hàng 3 · bảng loại */}
          <div className="flex-1 min-h-0 overflow-auto border border-line rounded-lg">
            <table className="vtb stk w-full text-[13px]" data-testid="v-list"><thead><tr>
              <th>Loại</th>{all && <th className="max-sm:hidden">Hàng</th>}{hasSz && <th className="max-sm:hidden">Kích thước</th>}<th className="nr">Giá</th><th className="nr">Tồn</th><th>SL</th><th>ĐV</th><th className="nr max-sm:hidden">Thành tiền</th></tr></thead>
              <tbody>{ks.map((it) => {
                const qp = it.p, k = it.k, s = stockOf(qp, k)!, r = row(k, qp.id), ok = canSell(qp, k), u = unitOf(qp, r?.unit ?? suOf(qp, k), k).n, i = ok ? vi++ : -1, us = unitsOf(qp, k), rid0 = id(qp.id, k);
                const one = calc({ pid: qp.id, vid: k, unit: u, qty: 1, override: null }, g), tot = r ? rc(r).total : 0;
                return <Fragment key={rid0}><tr data-vid={k} data-pid={qp.id} className={`vtr ${r ? 'sel' : ''} ${ok ? '' : 'no'} ${curId === rid0 ? 'cur' : ''} ${preIt(it) ? 'opacity-55' : ''}`} data-pre={preIt(it) || undefined} title={preIt(it) ? 'Khớp đầu số: gõ tiếp số để thu hẹp' : undefined} onClick={() => setCur(rid0)}>
                  <td className="vn" title={skuOf(qp, k)}><b>{vn(qp, k)}</b>{alTxt(qp, k) && <span className="text-[11px] text-muted whitespace-nowrap" data-testid="al"> ({alTxt(qp, k)})</span>}{specV(qp, k) && specV(qp, k) !== qp.spec && <span className="block text-[11px] text-muted font-normal [overflow-wrap:anywhere]" data-testid="v-spec">{specV(qp, k)}</span>}{hasSz && szOf(qp, k) && <span className="sm:hidden block text-[11px] num text-muted">{fmtSz(szOf(qp, k))}</span>}{all && <span className="text-[11.5px] text-muted sm:hidden" title={qp.name}> {hangCut(hl(qp))}</span>}{r?.key != null && <span className="tag ml-1">trong giỏ</span>}
                    {pos.costOn && <div className="vcs text-[11px] text-muted num">{costTxt(qp, k)}</div>}
                    {rowNotes(qp.id, k).map((n) => <div key={n.text} className={`vnote text-[12px] ${n.level === 'warn' ? 'text-danger' : ''}`}><Flag className="inline size-3 mr-1" /><b>{b.cust.name}</b>: {n.text}{n.level === 'warn' && <span className="tag bad ml-1">Cảnh báo</span>}</div>)}</td>
                  {all && <td className="font-semibold max-sm:hidden" data-testid="v-hang" title={qp.name}>{hangCut(hl(qp))}</td>}
                  {hasSz && <td className="num text-[12px] max-sm:hidden" data-testid="v-sz">{fmtSz(szOf(qp, k))}</td>}
                  <td className="nr num">{fmt(one.unitPrice)}{(() => { const tt = tierTxt(qp, k, g); return tt && <span className="tag !px-1 !py-0 ml-1 text-[10px] font-bold cursor-help" data-testid="v-bac" title={tt}>bậc</span>; })()}{star.has(rid0) && <b className="pst" title="Rẻ nhất trong các hãng cùng thông số"> ★</b>}</td>
                  <td className="nr num text-[12px]">{s <= 0 ? (ok ? <>0 · <b className="text-warning">âm</b></> : <b>hết</b>) : lowV(qp, k) ? <><b className="text-warning">{s}</b> · sắp hết</> : s}</td>
                  {ok ? <>
                    <td className="vqt"><span className="inline-flex items-center gap-1">
                      <button className="btn ib sm max-sm:hidden" tabIndex={-1} aria-label="Giảm 1" title="Giảm 1 (−)" onClick={() => step(k, -1, qp.id)}><Minus /></button>
                      <input id={'vr-' + i} className="fld !w-16 !h-8 text-right font-bold num touch-in" inputMode="decimal" autoComplete="off" aria-label={'SL ' + (all ? hl(qp) + ' ' : '') + vn(qp, k)} data-vid={k} data-pid={qp.id}
                        value={r?.t ?? tx[rid0] ?? ''} placeholder={pre ? preT : ''} onFocus={() => setCur(rid0)} onChange={(e) => setK(k, e.target.value.replace(/[^\d.,]/g, ''), qp.id)} onKeyDown={(e) => keyRow(e, i, k, qp.id)} />
                      <button className="btn ib sm max-sm:hidden" tabIndex={-1} aria-label="Tăng 1" title="Tăng 1 (+)" onClick={() => step(k, 1, qp.id)}><Plus /></button></span></td>
                    <td>{us.length > 1
                      ? <select className="fld vu !h-8 !w-auto max-w-28" tabIndex={-1} aria-label={'Đơn vị ' + vn(qp, k)} value={u} onChange={(e) => setRows(put(rows, k, r?.t ?? preT, e.target.value, qp.id))}>
                        {us.map((x) => <option key={x.n} value={x.n}>{x.n}{x.f !== 1 ? ` (${String(x.f).replace('.', ',')})` : ''}</option>)}</select>
                      : <span className="text-[11.5px] text-muted">{u}</span>}</td>
                    <td className="nr num max-sm:hidden">{r && <b>{fmt(tot)}</b>}</td>
                  </> : <td colSpan={3} className="text-[11.5px] text-muted">hết hàng · không bán âm</td>}
                </tr>
                  {sub && curId === rid0 && subTxt(qp, k, g) && <tr className="vsub" data-testid="v-sub"><td colSpan={7 + +hasSz} className="text-[12px]">▸ <b>{all ? hl(qp) + ' ' : ''}{vn(qp, k)}</b>: {subTxt(qp, k, g)} <span className="text-muted">(Alt+T ẩn)</span></td></tr>}
                </Fragment>;
              })}
                {!all && <tr><td colSpan={7 + +hasSz}><button className="btn add sm" id="v-ask" onClick={() => openAsk({ kind: 'v', pid, name: p.name })}>+ Khách hỏi loại chưa có…</button></td></tr>}
                {!ks.length && <tr><td colSpan={7 + +hasSz} className="text-muted text-center py-4">{only ? 'Chưa chọn loại nào' : 'Không có loại khớp: bấm "Tất cả" hoặc xoá ô lọc (Esc)'}</td></tr>}</tbody></table>
          </div>
          {ks.some(preIt) && <p className="flex-none text-[12px] text-muted m-0" data-testid="v-pre">{ks.filter(preIt).length} loại khớp đầu số (mờ, xếp dưới) · gõ tiếp số để thu hẹp</p>}
          <p className="flex-none text-[11.5px] text-muted m-0 flex flex-wrap items-center gap-2"><span className="max-sm:hidden">↓ xuống bảng · gõ số = SL · + − tăng giảm · Enter / / về ô lọc · Ctrl+Enter thêm vào giỏ{all ? ' · ★ = rẻ nhất trong các hãng cùng thông số' : ''}</span>
            <button className="btn ghost sm" id="v-subt" data-k="t" onClick={() => setSub(!sub)}>{sub ? 'Ẩn' : 'Hiện'} dòng bậc thang</button></p>
        </>}

        {/* hàng không có loại / Ma trận: khung Đã chọn (sửa SL, ĐVT) giữ như trước */}
        {(open || !p.variants) && !list && (
          <div className="mt-2 rounded-lg border border-line p-2 flex flex-col gap-1.5" data-testid="v-sel">
            <b>Đã chọn {rows.length} {p.variants ? 'loại' : 'dòng'}{nDel ? ` · ${nDel} sẽ bỏ` : ''}</b>
            {!rows.length && <div className="text-muted">Chưa chọn loại nào.</div>}
            {rows.map((r, i) => {
              const c = rc(r), rp = byId(r.pid);
              return (
                <div key={r.id} className="vsr">
                  <b className="vsn min-w-0">{r.vid ? vn(rp, r.vid) : rp.name} <span className={`tag ${r.key != null ? '' : 'inf'}`}>{r.key != null ? 'trong giỏ' : 'mới'}</span></b>
                  <input id={'vq-' + i} className="fld text-right font-bold num" inputMode="decimal" autoComplete="off" aria-label="Số lượng" value={r.t}
                    onChange={(e) => setRows(rows.map((x) => (x === r ? { ...x, t: e.target.value.replace(/[^\d.,]/g, '') } : x)))} />
                  <select className="fld" aria-label="Đơn vị" value={r.unit} onChange={(e) => setRows(rows.map((x) => (x === r ? { ...x, unit: e.target.value } : x)))}>
                    {unitsOf(rp, r.vid).map((u) => <option key={u.n} value={u.n}>{u.n}{u.f !== 1 ? ` (${String(u.f).replace('.', ',')})` : ''}{u.n === suOf(rp, r.vid) ? ' · bán mặc định' : ''}</option>)}
                  </select>
                  <span className="vst text-[11.5px] num"><b>{fmt(c.total)}đ</b>{!c.isMain && <span className="text-muted"> · ≈ {fmt(c.mainPrice)}đ/{c.mainUnit}</span>}
                    {c.neg && <span className="tag warn ml-1">bán âm: thiếu {c.short}</span>}</span>
                  <button className="btn ghost ib sm" aria-label="Bỏ loại này" onClick={() => setRows(rows.filter((x) => x !== r))}><X /></button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
