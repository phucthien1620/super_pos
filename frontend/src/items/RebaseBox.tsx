/* HHU-1 ("đồng ý" 2026-11-28, wireframe dot-1128.html HHU-1): đổi đơn vị chính khi còn tồn → quy đổi (máy chủ lập phiếu điều chỉnh "Đổi đơn vị chính":
   tồn × hệ số, vốn ÷ hệ số, mức tối thiểu và mốc lượng nhỏ theo hệ số) thay vì bắt tồn về 0. "Đặt làm đơn vị chính" trên đơn vị phụ: đảo hệ số sẵn.
   Đơn vị phụ đang giá cố định mà giá chính / đơn vị chính đổi → hỏi theo giá chính × hệ số hay giữ (lỗi người dùng 100g → kg, giá lượng nhỏ không theo). */
import { useState } from 'react';
import { fmt, r100 } from '../lib/pricing';
import type { Product } from '../lib/types';

const n3 = (v: number) => String(Math.round(v * 1000) / 1000).replace('.', ',');
const same = (a?: string, b?: string) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
export const stockAll = (p: Product) => (p.variants ? Object.values(p.variants.stock).reduce((a, x) => a + (x || 0), 0) : p.stock || 0);
/* hàng đã có tồn mà đơn vị chính đổi tên → cần hệ số (baseF = 1 đơn vị cũ bằng bao nhiêu đơn vị mới) */
export const rebaseNeed = (E: Product & { baseF?: number }, orig: Product | null) => !!orig && !same(orig.units[0].n, E.units[0].n) && stockAll(orig) !== 0;

export function RebaseBox({ E, orig, up }: { E: Product & { baseF?: number }; orig: Product | null; up: () => void }) {
  const [keep, setKeep] = useState<string[]>([]);
  if (!orig) return null;
  const ob = orig.units[0].n, nu = E.units[0].n, need = rebaseNeed(E, orig), st = stockAll(orig);
  const inNew = E.units.find((u) => same(u.n, ob));
  if (need && E.baseF == null && inNew?.f) E.baseF = inNew.f; /* đơn vị cũ còn trong danh sách → hệ số có sẵn */
  const x = E.baseF ? 1 / E.baseF : 0;
  /* đơn vị phụ giá cố định: khi đổi đơn vị chính / giá chính → hỏi */
  const fx = E.units.slice(1).filter((u) => u.fixed && !keep.includes(u.n) && (need || orig.base !== E.base));
  const toMain = (j: number) => { /* đặt đơn vị phụ j làm đơn vị chính: hệ số chia cho f của nó, đơn vị cũ thành đơn vị phụ */
    const f = E.units[j].f; if (!(f > 0)) return;
    E.units = [E.units[j], ...E.units.filter((_, i) => i !== j)].map((u, i) => ({ ...u, f: i ? Math.round((u.f / f) * 1e6) / 1e6 : 1, ...(u === E.units[0] && !u.fixed ? { mul: true } : {}) })); /* đơn vị chính cũ thành phụ: theo giá chính × hệ số (không để "chưa có giá") */
    E.saleUnit = E.units.some((u) => u.n === E.saleUnit) ? E.saleUnit : E.units[0].n; E.baseF = undefined; up();
  };
  return (
    <div className="flex flex-col gap-1.5 mt-1.5 text-[12.5px]" data-testid="hhu">
      {E.units.length > 1 && !need && <div className="flex flex-wrap items-center gap-1"><span className="text-muted">Đổi đơn vị chính:</span>
        {E.units.slice(1).map((u, i) => u.f > 0 && <button key={u.n} type="button" className="btn sm !h-7" data-main={u.n} onClick={() => toMain(i + 1)}>Đặt {u.n} làm chính</button>)}</div>}
      {need && <div className="alert warn !block" data-testid="hhu-conv">Đổi đơn vị chính <b>{ob} → {nu}</b>: 1 {nu} ={' '}
        <input className="fld !h-7 !w-20 text-right num" id="hhu-x" inputMode="decimal" aria-label={`1 ${nu} bằng bao nhiêu ${ob}`} defaultValue={x ? n3(x) : ''}
          onChange={(e) => { const v = +e.target.value.replace(',', '.'); E.baseF = v > 0 ? 1 / v : undefined; up(); }} /> {ob}
        {x > 0 ? <> · tồn {n3(st)} {ob} → <b data-testid="hhu-st">{n3(st / x)} {nu}</b>. Máy lập phiếu điều chỉnh "Đổi đơn vị chính"; vốn, mức tối thiểu, mốc lượng nhỏ quy đổi theo (không phải về 0).</>
          : <b className="text-danger"> · nhập hệ số để quy đổi tồn</b>}</div>}
      {fx.map((u) => { const j = E.units.indexOf(u), v = r100((E.base || 0) * u.f); return (
        <div key={u.n} className="alert warn !block" data-testid="hhu-fix">Đơn vị phụ <b>{u.n}</b> đang <b>giá cố định {fmt(u.fixed!)}</b> (không theo giá chính) →{' '}
          <button type="button" className="btn sm !h-7" data-hhu="mul" onClick={() => { const c = { ...E.units[j], mul: true }; delete c.fixed; delete c.disc; E.units = E.units.map((y, i) => (i === j ? c : y)); up(); }}>Theo giá chính × {n3(u.f)} = {fmt(v)}</button>{' '}
          <button type="button" className="btn sm !h-7" onClick={() => setKeep([...keep, u.n])}>Giữ {fmt(u.fixed!)}</button></div>); })}
    </div>
  );
}
