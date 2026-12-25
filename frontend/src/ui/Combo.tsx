/* UX-06 ô chọn có gõ tìm (thay mọi ô xổ xuống > 5 lựa chọn) — wireframe duyệt: docs/wireframes/_shared/cb.js.
   Bấm chuột / gõ / ↓ (Alt+↓ khi lazy): mở danh sách, mục dùng gần đây lên đầu · gõ: lọc không dấu, đảo từ · ↑↓ Enter chọn · Tab lấy mục đang sáng · Esc đóng (giữ lựa chọn cũ).
   lazy (ô trong bảng sửa tại chỗ): chỉ mở khi gõ / bấm / Alt+↓; ↑↓ Enter khi đóng = onNav (sang dòng), Esc khi đóng = onRevert.
   ≤ 5 lựa chọn cố định thì dùng Seg (nút bấm ngang). */
import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { norm, normRaw, tokens, viCmp } from '../lib/search';

export type CItem = { v: string; t: string; s?: string; k?: string; top?: boolean }; /* k: chữ để tìm / quét, không hiện (mã vạch) */
type Row = CItem & { rc?: boolean; create?: boolean };
const RECENT: Record<string, string[]> = {};

/* mỗi dòng giữ sẵn chữ đã chuẩn hoá [tên, chữ tìm, chữ số] (WeakMap, không qua bộ nhớ chung — 20.000 mã + loại làm bộ nhớ chung đầy, xoá, chuẩn hoá lại mỗi phím) */
const NX = new WeakMap<CItem, [string, string, string]>();
const nx = (x: CItem) => { let r = NX.get(x); if (!r) { const h = normRaw(`${x.t} ${x.s ?? ''} ${x.k ?? ''}`); r = [normRaw(x.t), h, h.replace(/\D/g, '')]; NX.set(x, r); } return r; };
const hit = (t: string[], x: CItem) => { const [, h, d] = nx(x); return t.every((w) => h.includes(w) || (/^\d+$/.test(w) && d.includes(w))); };
/* keep chỉ được dựa vào: chữ gõ có số, dài > 2, bắt đầu bằng "nhom" → cùng dấu hiệu thì lọc nối tiếp được */
const kSig = (s: string) => `${/\d/.test(s)}${s.trim().length > 2}${/^nh[oó]m\b/i.test(s.trim())}`;
/* như byRank (SCH-03) nhưng chỉ xếp đủ 60 dòng đầu (danh sách chỉ hiện 60); phần sau giữ thứ tự cũ */
/* 2026-11-23 (ô thêm bộ ghim 20.000 mã + loại giật): chỉ cần k dòng đầu theo tên → giữ k dòng nhỏ nhất (mỗi dòng so 1 lần với dòng cuối),
   không xếp cả nhóm hàng nghìn dòng bằng Collator mỗi phím. Phần còn lại giữ thứ tự cũ, nối sau */
function firstK(b: CItem[], k: number): CItem[] {
  if (b.length <= k) return b.sort((a, c) => viCmp(a.t, c.t));
  const top: CItem[] = [];
  for (const x of b) {
    if (top.length === k && viCmp(x.t, top[k - 1].t) >= 0) continue;
    let i = top.length; while (i > 0 && viCmp(x.t, top[i - 1].t) < 0) i--;
    top.splice(i, 0, x); if (top.length > k) top.pop();
  }
  const s = new Set(top); return [...top, ...b.filter((x) => !s.has(x))];
}
function top60(t: string[], hits: CItem[]): CItem[] {
  const B: CItem[][] = [[], [], [], []], all = t.join(' ');
  for (const x of hits) {
    const [n, h] = nx(x);
    let r = 3;
    if (n.startsWith(all)) r = 0; else if (t[0] && n.startsWith(t[0])) r = 1; else { let p = 0; r = t.every((w) => { const k = h.indexOf(w, p); if (k < 0) return false; p = k + w.length; return true; }) ? 2 : 3; }
    B[r].push(x);
  }
  const out: CItem[] = [];
  for (const b of B) { const k = 60 - out.length; out.push(...(k > 0 ? firstK(b, k) : b)); }
  return out;
}
export function Combo({ id, label, items, value, onPick, type, ph = 'Gõ để tìm…', lazy, create, free, className = '', wrap = '', onRevert, onNav, inputProps, text, keep }: {
  id: string; label: string; items: () => CItem[]; value: string; onPick: (v: string) => void; type?: string; ph?: string;
  lazy?: boolean; create?: boolean; free?: boolean; className?: string; wrap?: string;
  onRevert?: () => void; onNav?: (e: KeyboardEvent<HTMLInputElement>) => void; inputProps?: InputHTMLAttributes<HTMLInputElement> & Record<`data-${string}`, string>;
  keep?: (q: string, x: CItem) => boolean; /* BG-1: bỏ bớt dòng theo chữ gõ (VD dòng loại chỉ khi gõ có số) */
  text?: (v: string) => string | undefined; /* nhãn của giá trị lúc ô ĐÓNG — có thì không gọi items() khi đóng (bảng Hàng hoá: mỗi dòng một ô Nhóm) */
}) {
  const ref = useRef<HTMLInputElement>(null);
  const last = useRef<{ q: string; raw: string; all: CItem[]; hits: CItem[] } | null>(null);
  const [edit, setEdit] = useState<string | null>(null); /* chữ đang gõ; null = hiện nhãn của giá trị */
  const [open, setOpen] = useState<{ typed: boolean; act: number } | null>(null);
  const [, tick] = useState(0);
  /* người dùng 2026-11-20 "lưu / tìm ở Hàng hoá giật, chậm": trước đây mọi ô (cả ô đang đóng) dựng cả danh sách mỗi lần vẽ → bảng 20.000 mã treo 15 giây khi lưu.
     Giờ chỉ dựng danh sách khi ô mở; ô đóng chỉ tra nhãn (text, không có thì tìm trong items) */
  const need = !!open || edit != null || !text, all = need ? items() : [];
  const curT = need ? all.find((x) => x.v === value)?.t : text!(value);
  const shown = edit ?? (curT ?? (free ? value : ''));
  const q = open?.typed ? edit ?? '' : '', rk = RECENT[type ?? id] ?? [];
  let list: Row[] = [];
  if (!open) { /* ô đóng: không dựng danh sách */ }
  else if (q.trim()) { /* 20.000 mã + loại: gõ thêm chữ → lọc trong kết quả lần trước; chỉ xếp hạng đủ 60 dòng đầu */
    const nq = norm(q).trim(), pv = last.current, base = pv && pv.all === all && nq.startsWith(pv.q) && (!keep || kSig(pv.raw) === kSig(q)) ? pv.hits : all;
    const t = tokens(q), hits = base.filter((x) => (!keep || keep(q, x)) && hit(t, x));
    last.current = { q: nq, raw: q, all, hits };
    list = top60(t, hits);
  }
  else {
    const rec = rk.map((v) => all.find((x) => x.v === v && !x.top)).filter((x): x is CItem => !!x).map((x) => ({ ...x, rc: true }));
    list = [...all.filter((x) => x.top), ...rec, ...all.filter((x) => !x.top && !rk.includes(x.v) && (!keep || keep('', x)))];
  }
  if (open && create && q.trim() && !all.some((x) => norm(x.t) === norm(q.trim()))) list.push({ v: q.trim(), t: `＋ Tạo "${q.trim()}"`, create: true });
  const act = !open ? -1 : open.act < 0 ? Math.max(0, list.findIndex((x) => x.v === value)) : Math.min(open.act, list.length - 1); /* act -1 = mở bằng chuột / ↓: đứng ở giá trị đang chọn */

  const show = (typed: boolean) => setOpen({ typed, act: typed ? 0 : -1 });
  const close = () => { setOpen(null); setEdit(null); };
  const pick = (i: number) => {
    const x = list[i];
    if (!x) return;
    if (x.v) RECENT[type ?? id] = [x.v, ...rk.filter((y) => y !== x.v)].slice(0, 5);
    close(); onPick(x.v);
  };
  /* danh sách nổi bám theo ô khi cuộn / đổi cỡ */
  useEffect(() => {
    if (!open) return;
    const f = () => tick((n) => n + 1);
    addEventListener('scroll', f, true); addEventListener('resize', f);
    return () => { removeEventListener('scroll', f, true); removeEventListener('resize', f); };
  }, [!!open]);
  const lb = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { lb.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [act]);

  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' && (e.altKey || !lazy)) { e.preventDefault(); e.stopPropagation(); show(false); }
      else if (lazy && e.key === 'Escape' && onRevert) { e.preventDefault(); e.stopPropagation(); onRevert(); }
      else if (lazy && /^(ArrowUp|ArrowDown|Enter)$/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) onNav?.(e);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); const n = list.length; if (n) setOpen({ ...open, act: (act + (e.key === 'ArrowDown' ? 1 : -1) + n) % n }); }
    else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); e.stopPropagation(); if (act > -1) pick(act); else close(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') { if (open.typed && act > -1) pick(act); else close(); }
  };
  const r = open && ref.current?.getBoundingClientRect();
  const below = r ? innerHeight - r.bottom : 0, up = !!r && below < 200 && r.top > below, w = r ? Math.min(innerWidth - 8, Math.max(r.width, 320)) : 0; /* NH-2b: tên hàng dài xuống dòng, không cắt */
  const lid = id + '-l';
  return (
    <span className={`relative min-w-0 ${wrap}`}>
      <input ref={ref} id={id} className={`fld cbx ${className}`} role="combobox" aria-expanded={!!open} aria-autocomplete="list" aria-controls={lid} aria-label={label}
        aria-activedescendant={open && act > -1 ? `${lid}-${act}` : undefined} autoComplete="off" placeholder={ph} value={shown} {...inputProps}
        onFocus={(e) => e.target.select()}
        onClick={(e) => { if (open) return; show(false); const t = e.currentTarget, v0 = t.value; setTimeout(() => { if (document.activeElement === t && t.value === v0) t.select(); }); }} /* đã gõ (hoặc máy quét) trước khi hẹn giờ chạy thì không bôi đen, tránh mất chữ đầu */
        onChange={(e) => { setEdit(e.target.value); setOpen({ typed: true, act: 0 }); }}
        onKeyDown={key}
        onBlur={() => setTimeout(() => { if (document.activeElement !== ref.current) close(); }, 150)} />
      {open && r && createPortal(
        <div ref={lb} id={lid} role="listbox" aria-label={label} className="fixed z-[70] overflow-auto rounded-lg border border-line bg-surface shadow-[var(--sh-lg)] text-[12.5px] py-1"
          style={{ left: Math.max(4, Math.min(r.left, innerWidth - w - 4)), width: w, ...(up ? { bottom: innerHeight - r.top + 2 } : { top: r.bottom + 2 }), maxHeight: Math.max(140, Math.min(300, (up ? r.top : below) - 12)) }}>
          {list.slice(0, 60).map((x, i) => (
            <div key={x.v + i} id={`${lid}-${i}`} role="option" aria-selected={i === act} onMouseDown={(e) => { e.preventDefault(); pick(i); }}
              className={`flex justify-between gap-2 px-2.5 py-1.5 cursor-pointer ${i === act ? 'bg-primary text-primary-fg' : 'hover:bg-surface-2'} ${x.create ? 'font-semibold border-t border-dashed border-line' : ''}`}>
              <span className="min-w-0 [overflow-wrap:anywhere]" title={x.t}>{x.t}</span><span className={`text-[11px] truncate shrink-0 max-w-[40%] text-right ${i === act ? 'opacity-80' : 'text-muted'}`}>{x.s ?? ''}{x.rc ? ' · gần đây' : ''}</span>
            </div>
          ))}
          {list.length > 60 && <div className="px-2.5 py-1.5 text-muted text-[11.5px]">… còn {list.length - 60} mục, gõ thêm để lọc</div>}
          {!list.length && <div className="px-2.5 py-1.5 text-muted">Không có kết quả</div>}
        </div>, document.body)}
    </span>
  );
}

/* ≤ 5 lựa chọn cố định: nút bấm ngang, một chạm (UX-06) */
/* DV-4 nhóm chọn một (radiogroup): ← → đổi lựa chọn, Tab vào nút đang chọn (roving tabindex) */
/* FX-4 menu xổ neo theo nút: canh phải nút, chạm mép màn hình thì đẩy vào, không rơi ra ngoài */
export const popX = (el: Element | null | undefined, w = 256) => { const b = el?.getBoundingClientRect(); return b ? { left: Math.min(Math.max(8, b.right - w), innerWidth - w - 8) - b.left } : { right: 0 }; };
export function Radios<T extends string>({ opts, value, onPick, label, at }: { opts: [T, string][]; value: T; onPick: (v: T) => void; label: string; at: string }) {
  const key = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
    e.preventDefault(); const j = (i + d + opts.length) % opts.length; onPick(opts[j][0]);
    ((e.currentTarget.parentElement?.children[j]) as HTMLElement | undefined)?.focus();
  };
  return <span role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1">
    {opts.map(([v, t], i) => <button key={v} type="button" role="radio" aria-checked={v === value} tabIndex={v === value ? 0 : -1} {...{ [at]: v }}
      className={`btn sm whitespace-nowrap ${v === value ? 'pri' : ''}`} onClick={() => onPick(v)} onKeyDown={(e) => key(e, i)}>{t}</button>)}</span>;
}
export function Seg<T extends string>({ id, opts, value, onPick, label }: { id: string; opts: [T, string][]; value: T; onPick: (v: T) => void; label?: string }) {
  return (
    <span className="inline-flex flex-wrap gap-1" role="group" aria-label={label} id={id}>
      {opts.map(([v, t], i) => <button key={v} type="button" id={`${id}-${i}`} aria-pressed={v === value} className={`btn sm ${v === value ? 'pri' : ''}`} onClick={() => onPick(v)}>{t}</button>)}
    </span>
  );
}
