/* ô sửa tại chỗ dùng chung bảng Sản phẩm + Dòng hàng (ITM-13); nhãn vốn BQ / CĐ (ITM-19) */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ccNum, cf } from '../lib/cc';
import { chKey, flab, inherit, origOf, vkeys, vnE, type Ch, type Fld } from '../lib/items';
import { fmt } from '../lib/pricing';
import type { Product } from '../lib/types';
import { warParse, warShort } from '../lib/war';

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
  const [txt, setTxt] = useState(val), foc = useRef(false);
  useEffect(() => { if (!foc.current || (f === 'sz' && !c)) setTxt(val); }, [val]); // eslint-disable-line react-hooks/exhaustive-deps -- Kích thước: lưu xong hiện dạng chuẩn ngay cả khi con trỏ còn trong ô
  const ph = f === 'alias' ? '+ tên phụ' : f === 'sz' ? (k && p.sz?.length ? 'theo hàng' : '—') : t === 'w' ? warShort(inherit(p.cat || 'khac', 'war').v) : vk ? (p.min ? 'chung ' + String(p.min).replace('.', ',') : '—') : '—';
  return <input className={`ci ${num ? 'n' : ''} ${t === 'w' ? 'w' : ''} ${f === 'name' ? 'nmi' : ''} ${c ? 'chg' : ''} ${c?.bad ? 'bad' : ''} ${w ?? ''}`} id={`c_${p.id}_${k ? vkeys(p).indexOf(k) : 'p'}_${f}`}
    data-f={f} list={list} inputMode={t === 'm' ? 'numeric' : t === 'n' ? 'decimal' : undefined} aria-label={`${flab(f)} ${p.name}${k ? ' ' + vnE(p, k) : ''}`} value={txt} placeholder={ph}
    title={f === 'sz' ? 'Kích thước (không in): gõ 30x62x17 · 30*62*17 · 38,5x68. Trống = chưa có' + (k ? ' (theo hàng)' : '') : t === 'w' ? 'Bảo hành: chữ mờ = theo nhóm. Gõ 12 (tháng) · 7n (ngày) · 1 năm · k = không · trống = theo nhóm' : vk ? 'Trống = theo mức chung của hàng · 0 = loại này không theo dõi' : f === 'cost' ? 'Gõ số hoặc mã chữ' : undefined}
    onFocus={(e) => { foc.current = true; e.target.select(); }}
    onChange={(e) => {
      const s = e.target.value; setTxt(s);
      if (t === 'w') { const r = warParse(s); if (r.k === 'err') { setCh(key, { pid: p.id, k, f, o, v: s, bad: true }); return; } setCh(key, { pid: p.id, k, f, o, v: r.k === 'inh' ? '' : r.k === 'none' ? 'Không' : r.text }); return; }
      const v = t === 'm' ? (f === 'cost' ? ccNum(s) : +s.replace(/\D/g, '') || 0) : t === 'n' ? (s.trim() === '' ? (vk ? '' : 0) : +s.replace(',', '.')) : s;
      setCh(key, { pid: p.id, k, f, o, v });
    }}
    onBlur={() => { foc.current = false; setTxt(val); }}
    onKeyDown={(e) => {
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') && !e.ctrlKey && !e.metaKey && !e.altKey) { cellNav(e); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (c) { setCh(key, null); setTxt(show(t, f, o, vk)); } else onEsc(); }
    }} />;
}
/* ô vốn ở hồ sơ (P23): gõ số hoặc mã chữ; đang gõ giữ nguyên chữ, rời ô hiện lại theo chế độ (chữ / số) */
export function CostIn({ v, onV, className, ...rest }: { v: number | null | undefined; onV: (n: number | null) => void; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const val = v != null ? cf(v) : '', [txt, setTxt] = useState(val), foc = useRef(false);
  useEffect(() => { if (!foc.current) setTxt(val); }, [val]);
  return <input {...rest} className={className} inputMode="text" value={txt} title="Gõ số hoặc mã chữ"
    onFocus={(e) => { foc.current = true; e.target.select(); rest.onFocus?.(e); }} onChange={(e) => { setTxt(e.target.value); onV(e.target.value.trim() ? ccNum(e.target.value) : null); }}
    onBlur={() => { foc.current = false; setTxt(val); }} />;
}
