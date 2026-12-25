/* ô sửa tại chỗ dùng chung bảng Sản phẩm + Dòng hàng (ITM-13); nhãn vốn BQ / CĐ (ITM-19) */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ccNum, cf } from '../lib/cc';
import { chKey, flab, inherit, origOf, vkeys, vnE, type Ch, type Fld } from '../lib/items';
import { fmt } from '../lib/pricing';
import { costNoteOf, costRead, costU0, costUnits, r2, vnum } from '../lib/costUnit';
import { costNote } from '../lib/sync';
import { age } from '../lib/tgc';
import type { Product } from '../lib/types';
import { warParse, warShort } from '../lib/war';
import { parseMoney } from '../ui/NumInput';

/* ↑↓ Enter trong bảng: cùng cột, dòng trên/dưới (kể cả dòng loại đang mở) */
export function cellNav(e: KeyboardEvent<HTMLElement>) {
  const el = e.currentTarget, f = el.dataset.f;
  e.preventDefault();
  const all = [...(el.closest('table')?.querySelectorAll<HTMLElement>(`[data-f="${f}"]`) ?? [])], n = all[all.indexOf(el) + (e.key === 'ArrowUp' ? -1 : 1)];
  if (n) { n.focus(); n.scrollIntoView({ block: 'nearest' }); }
}

export const CTag = ({ cd }: { cd: boolean }) => <span className={`tag !h-4 !px-1 !text-[9.5px] font-bold ${cd ? 'solid' : ''}`} title={cd ? 'Vốn cố định: sửa được' : 'Vốn bình quân: tự tính từ phiếu nhập'}>{cd ? 'CĐ' : 'BQ'}</span>;
/* tối thiểu: hàng = 0 ẩn; loại (vk) = '' ẩn (theo mức chung), 0 hiện "0" (loại này không theo dõi) · vốn hiện mã chữ (P23) */
const show = (t: string, f: string, v: string | number, vk = false) => (t === 'w' ? (v === '' ? '' : warShort(String(v))) : t === 'm' ? (+v ? (f === 'cost' ? cf(+v) : fmt(+v)) : '') : t === 'n' ? (f === 'min' && (vk ? v === '' : !+v) ? '' : String(v).replace('.', ',')) : String(v));
/* ---------- ô sửa tại chỗ ---------- */
export function Cell({ p, k, f, t, ch, setCh, onEsc, w, list }: { p: Product; k: string | null; f: Fld; t: 'm' | 'n' | 't' | 'w'; ch: Record<string, Ch>; setCh: (key: string, c: Ch | null) => void; onEsc: () => void; w?: string; list?: string /* HH-6 ô Kệ: danh sách kệ đã có */ }) {
  const key = chKey(p.id, k, f), c = ch[key], o = origOf(p, k, f), num = t === 'm' || t === 'n';
  const vk = f === 'min' && !!k, val = c?.bad ? String(c.v) : show(t, f, c ? c.v : o, vk);
  const [txt, setTxt] = useState(val), foc = useRef(false), [hint, setHint] = useState('');
  useEffect(() => { if (!foc.current || (f === 'sz' && !c)) setTxt(val); }, [val]); // eslint-disable-line react-hooks/exhaustive-deps -- Kích thước: lưu xong hiện dạng chuẩn ngay cả khi con trỏ còn trong ô
  const ph = f === 'alias' ? '+ tên phụ' : f === 'sz' ? (k && p.sz?.length ? 'theo hàng' : '—') : t === 'w' ? warShort(inherit(p.cat || 'khac', 'war').v) : vk ? (p.min ? 'chung ' + String(p.min).replace('.', ',') : '—') : '—';
  const inp = <input className={`ci ${num ? 'n' : ''} ${t === 'w' ? 'w' : ''} ${f === 'name' ? 'nmi' : ''} ${c ? 'chg' : ''} ${c?.bad ? 'bad' : ''} ${w ?? ''}`} id={`c_${p.id}_${k ? vkeys(p).indexOf(k) : 'p'}_${f}`}
    data-f={f} list={list} inputMode={t === 'm' ? 'numeric' : t === 'n' ? 'decimal' : undefined} aria-label={`${flab(f)} ${p.name}${k ? ' ' + vnE(p, k) : ''}`} value={txt} placeholder={ph}
    title={f === 'sz' ? 'Kích thước (không in): gõ 30x62x17 · 30*62*17 · 38,5x68. Trống = chưa có' + (k ? ' (theo hàng)' : '') : t === 'w' ? 'Bảo hành: chữ mờ = theo nhóm. Gõ 12 (tháng) · 7n (ngày) · 1 năm · k = không · trống = theo nhóm' : vk ? 'Trống = theo mức chung của hàng · 0 = loại này không theo dõi' : f === 'cost' ? 'Gõ số hoặc mã chữ' : undefined}
    onFocus={(e) => { foc.current = true; e.target.select(); }}
    onChange={(e) => {
      const s = e.target.value; setTxt(s);
      if (t === 'w') { const r = warParse(s); if (r.k === 'err') { setCh(key, { pid: p.id, k, f, o, v: s, bad: true }); return; } setCh(key, { pid: p.id, k, f, o, v: r.k === 'inh' ? '' : r.k === 'none' ? 'Không' : r.text }); return; }
      if (f === 'cost') { /* VDV-1: "300000 thùng" · "300k t" → vốn theo đơn vị chính (2 số lẻ), ghi chú nhật ký "300.000/thùng" */
        const r = costRead(p, s, k);
        if (r && 'err' in r) { setHint(r.err); setCh(key, { pid: p.id, k, f, o, v: s, bad: true, msg: `vốn ${p.name}: ${r.err}` }); return; }
        setHint(r && r.u.f !== 1 ? `= ${vnum(r.v)}/${costUnits(p, k)[0].n} (${fmt(r.raw)}/${r.u.n})` : ''); costNote.set(p.id, costNoteOf(r));
        setCh(key, { pid: p.id, k, f, o, v: r ? r.v : 0 }); return;
      }
      const v = t === 'm' ? (parseMoney(s) || 0) : t === 'n' ? (s.trim() === '' ? (vk ? '' : 0) : +s.replace(',', '.')) : s;
      setCh(key, { pid: p.id, k, f, o, v });
    }}
    onBlur={() => { foc.current = false; setTxt(val); }}
    onKeyDown={(e) => {
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') && !e.ctrlKey && !e.metaKey && !e.altKey) { cellNav(e); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (c) { setCh(key, null); setTxt(show(t, f, o, vk)); setHint(''); if (f === 'cost') costNote.delete(p.id); } else onEsc(); }
    }} />;
  if (f !== 'cost' || !hint || !c) return inp;
  return <span className="inline-flex flex-col items-end min-w-0">{inp}<span className={`text-[10.5px] leading-tight num text-right ${c.bad ? 'text-danger' : 'text-muted'}`} role="status" data-testid="cost-hint">{hint}</span></span>;
}
/* ô vốn ở hồ sơ (P23): gõ số hoặc mã chữ; đang gõ giữ nguyên chữ, rời ô hiện lại theo chế độ (chữ / số) */
export function CostIn({ v, onV, className, ...rest }: { v: number | null | undefined; onV: (n: number | null) => void; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const val = v != null ? cf(v) : '', [txt, setTxt] = useState(val), foc = useRef(false);
  useEffect(() => { if (!foc.current) setTxt(val); }, [val]);
  return <input {...rest} className={className} inputMode="text" value={txt} title="Gõ số hoặc mã chữ"
    onFocus={(e) => { foc.current = true; e.target.select(); rest.onFocus?.(e); }} onChange={(e) => { setTxt(e.target.value); onV(e.target.value.trim() ? ccNum(e.target.value) : null); }}
    onBlur={() => { foc.current = false; setTxt(val); }} />;
}
/* VDV-1 ("đồng ý" 2026-11-24): ô vốn + ô chọn đơn vị (hàng ≥ 2 đơn vị; chọn sẵn đơn vị mua mặc định). Vốn LƯU theo đơn vị chính (2 số lẻ);
   ô hiện vốn theo đơn vị đang chọn, dòng dưới "= 12.500 / lon · 1 thùng = 24 lon". Gõ theo đơn vị khác → ghi chú nhật ký vốn ("310.000/thùng") */
export function CostU({ p, vid, v, onV, id, className, placeholder, label }: { p: Product; vid?: string | null; v: number | null | undefined; onV: (n: number | null) => void; id: string; className?: string; placeholder?: string; label?: string }) {
  const us = costUnits(p, vid), [un, setUn] = useState(() => costU0(p, vid).n), u = us.find((x) => x.n === un) ?? us[0], m = us[0].n, multi = us.length > 1;
  const shown = v != null ? r2(v * (u.f || 1)) : null;
  const put = (n: number | null) => { const x = n == null ? null : { raw: n, u, v: r2(n / (u.f || 1)) }; costNote.set(p.id, costNoteOf(x)); onV(x ? x.v : null); };
  return <>
    <CostIn className={className} id={id} aria-label={label} placeholder={placeholder} v={shown} onV={put} />
    {multi ? <><span aria-hidden>/</span><select className="fld !h-8 !w-auto max-w-[9rem]" id={id + '-u'} aria-label={(label ?? 'Vốn') + ': đơn vị'} value={u.n} onChange={(e) => setUn(e.target.value)}>
      {us.map((x) => <option key={x.n} value={x.n}>{x.n}{x.f !== 1 ? ` (${String(r2(x.f)).replace('.', ',')} ${m})` : ''}</option>)}</select></> : <>/{m}</>}
    {multi && u.f !== 1 && v != null && v > 0 && <span className="basis-full text-[11px] text-muted num" data-testid={id + '-eq'}>= {vnum(v)} / {m} · 1 {u.n} = {String(r2(u.f)).replace('.', ',')} {m}</span>}
  </>;
}
/* TGC-1 ("đồng ý" 2026-11-24): ngày đổi dưới giá lẻ / giá nhóm / vốn (Chủ / Người nhà; Cột › "Ngày đổi dưới giá", mặc định bật). Từ 90 ngày: "· cũ" + màu.
   "—" = chưa có nhật ký. Rê chuột: ngày giờ đầy đủ (+ nguồn với vốn) */
export const Dt = ({ iso, src, w }: { iso?: string; src?: string; w: string }) => { const a = age(iso);
  return <span className={`block text-[10.5px] leading-tight whitespace-nowrap ${a?.old ? 'font-bold text-warning' : 'text-muted'}`} data-dt={w} title={a ? `${w} đổi ${new Date(iso!).toLocaleString('vi-VN')}${src ? ' · ' + src : ''}` : `${w}: chưa có nhật ký đổi`}>{a ? a.full + (a.old ? ' · cũ' : '') : '—'}</span>; };

