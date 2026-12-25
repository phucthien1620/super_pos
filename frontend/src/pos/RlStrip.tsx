import { useRef, useState } from 'react';
import type { Product } from '../lib/types';
import { calc, fmt, groupOf, groupPrice, stockOf } from '../lib/pricing';
import { dmOf, rlOf } from '../lib/rl';
import { anchors, baseUnit, parseQty, qtyTxt } from '../lib/small';
import { usePos } from './usePos';

/* RLN-2 (DUYỆT WIREFRAME rln-2.html, "duyệt và code thẳng" 2026-12-23): dải giá bán lẻ trong ô hàng.
   Thứ tự: cỡ có sẵn → lượng nhanh → nguyên đơn vị lớn → Khác…; giá tính bằng đúng hàm của giỏ (theo nhóm giá khách) — bấm là vào giỏ đúng số đó.
   Hàng nhiều loại / đong lẻ sơn không có dải (cần chọn loại trước: bấm ô). */
type Opt = { k: 'sz' | 'q' | 'big'; l: string; pr: number; go: () => void; off?: boolean; warn?: string; id?: string; at?: number };

export function rlStripOk(p: Product) { return !p.variants && !p.pour && (rlOf(p).length > 0 || anchors(p).length > 0); }

export function RlStrip({ p, max, onAmt }: { p: Product; max: number; onAmt: (el: Element, inp: boolean) => void }) {
  const pos = usePos(), g = groupOf(pos.bill), bu = baseUnit(p), boss = pos.role !== 'nv';
  const [ok, setOk] = useState(''), t = useRef(0);
  const one = (q: number) => { const s = qtyTxt(bu, q), r = parseQty(p, s); return r.err === undefined ? calc({ pid: p.id, vid: null, unit: p.units[0].n, qty: r.qty, override: null, as: r.as ?? s }, g).total : 0; };
  const os: Opt[] = [];
  for (const z of rlOf(p).sort((a, b) => dmOf(a) - dmOf(b))) {
    const pr = groupPrice(z, null, g, 1).price, l = z.cb?.rln || z.name, d = one(dmOf(z)) - pr;
    os.push({ k: 'sz', l, pr, id: z.id, off: stockOf(z, null) <= 0, warn: boss && d > 0 ? `${l} rẻ hơn ${/kg|g/.test(bu) ? 'cân' : 'đong'} ${qtyTxt(bu, dmOf(z))} ${fmt(d)}đ` : undefined,
      go: () => { pos.addLine(z.id, null, z.units[0].n, 1); pos.toast(`Đã thêm ${l} × ${p.name} · ${fmt(pr)}đ`); } });
  }
  for (const a of anchors(p)) { const q = qtyTxt(bu, a.at); os.push({ k: 'q', l: q, pr: one(a.at), at: a.at, go: () => pos.addSmall(p.id, q) }); }
  const big = !p.nopos ? [...p.units].sort((a, b) => b.f - a.f).find((u) => u.f > 1) : undefined;
  const bt = big ? calc({ pid: p.id, vid: null, unit: big.n, qty: 1, override: null }, g).total : 0;
  if (big && bt > 0) os.push({ k: 'big', l: `${big.n} ${String(big.f).replace('.', ',')} ${bu}`, pr: bt, go: () => { pos.addLine(p.id, null, big.n, 1); pos.toast(`Đã thêm 1 ${big.n} × ${p.name} · ${fmt(bt)}đ`); } });
  /* RLN-3 C (DUYỆT WIREFRAME rln-3.html, "duyệt và code thẳng" 2026-12-24): 2 cột Đong sẵn | Lượng nhỏ; tên trên, giá dưới; mỗi cột tối đa max nút + "+n"; Nguyên + Khác… hàng cuối; "×n" = đang có trong giỏ */
  const inCart = (o: Opt) => o.k === 'sz' ? pos.bill.lines.filter((l) => l.pid === o.id).reduce((a, l) => a + l.qty, 0)
    : o.k === 'q' ? pos.bill.lines.filter((l) => l.pid === p.id && !l.vid && l.as && Math.abs((l.step?.q ?? -1) - o.at!) < 1e-6).reduce((a, l) => a + Math.round(l.qty / o.at!), 0) : 0;
  const C = 'relative flex flex-col items-start justify-center min-w-0 min-h-10 max-sm:min-h-11 pointer-coarse:min-h-11 px-2 py-0.5 rounded-md border text-[12px] leading-tight text-left cursor-pointer hover:border-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary data-[ok]:bg-fg data-[ok]:text-bg motion-reduce:data-[ok]:bg-surface-2 motion-reduce:data-[ok]:text-fg';
  const D = 'flex items-center justify-center min-h-9 max-sm:min-h-11 pointer-coarse:min-h-11 px-2 rounded-md border border-dashed border-line bg-surface text-[12px] cursor-pointer hover:border-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary';
  const K = { sz: 'border-fg bg-surface', q: 'border-line bg-surface-2', big: 'border-line bg-surface' } as const;
  const btn = (o: Opt) => { const n = inCart(o); return (
    <button key={o.k + o.l} type="button" data-rk={o.k} data-ok={ok === o.k + o.l || undefined} className={`${C} ${K[o.k]} ${o.off ? '!text-muted !border-line bg-surface-2' : ''} ${n ? 'pr-8' : ''}`}
      aria-label={`Thêm ${o.l} ${p.name} ${fmt(o.pr)} đồng${o.off ? ', hết, ra lẻ khi bán' : ''}${n ? `, trong giỏ ${n}` : ''}`} title={(o.warn ? o.warn + ' · ' : '') + (o.off ? 'Hết · bấm vẫn bán (ra lẻ ngay khi bán)' : `Bấm: thêm ${o.l} vào giỏ`)}
      onClick={() => { o.go(); setOk(o.k + o.l); clearTimeout(t.current); t.current = window.setTimeout(() => setOk(''), 600); }}>
      <span className="max-w-full [overflow-wrap:anywhere]">{o.l}</span>
      {o.off ? <span className="text-[11px]">hết</span> : <b className="num text-[13px]">{fmt(o.pr)}</b>}
      {n > 0 && <span className="absolute top-1 right-1 px-1.5 rounded-full border border-current bg-surface text-fg text-[11px] font-bold leading-4" data-testid="rl-n" aria-hidden>×{String(n).replace('.', ',')}</span>}
      {o.warn && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-warning border-2 border-surface" data-testid="rl-warn" aria-hidden />}
    </button>); };
  const cols = (['sz', 'q'] as const).map((k) => ({ k, l: k === 'sz' ? 'Đong sẵn' : 'Lượng nhỏ', o: os.filter((o) => o.k === k) })).filter((c) => c.o.length), two = cols.length > 1;
  const bo = os.find((o) => o.k === 'big');
  return (
    <div className={`grid ${two ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5 border-t border-dashed border-line pt-1.5`} data-testid="rl-strip" aria-label={'Giá bán lẻ ' + p.name} role="group"
      onClick={(e) => e.stopPropagation()}>
      {cols.map((c) => { const more = c.o.length - Math.min(max, c.o.length); return (
        <div key={c.k} className={two ? 'flex flex-col gap-1 min-w-0' : 'grid grid-cols-[repeat(auto-fill,minmax(min(96px,100%),1fr))] gap-1 min-w-0'} data-testid={'rl-c-' + c.k} role="group" aria-label={c.l}>
          <span className={`text-[10.5px] font-bold uppercase tracking-wide text-muted ${two ? '' : 'col-span-full'}`} aria-hidden>{c.l}</span>
          {c.o.slice(0, max).map(btn)}
          {more > 0 && <button type="button" className={`${D} font-bold`} data-testid="rl-more" aria-label={`Thêm ${more} ${c.l.toLowerCase()}, mở khung Chọn lượng ${p.name}`} onClick={(e) => onAmt(e.currentTarget, false)}>+{more}</button>}
        </div>); })}
      <div className="col-span-full flex flex-wrap gap-1">
        {bo && <button type="button" data-rk="big" data-ok={ok === bo.k + bo.l || undefined} className={`${D} flex-[1_1_110px] !border-solid data-[ok]:bg-fg data-[ok]:text-bg`} aria-label={`Thêm ${bo.l} ${p.name} ${fmt(bo.pr)} đồng`} title={`Bấm: thêm ${bo.l} vào giỏ`}
          onClick={() => { bo.go(); setOk(bo.k + bo.l); clearTimeout(t.current); t.current = window.setTimeout(() => setOk(''), 600); }}><span className="[overflow-wrap:anywhere]">{bo.l} · <b className="num">{fmt(bo.pr)}</b></span></button>}
        <button type="button" className={`${D} flex-[1_1_90px]`} data-testid="rl-oth" aria-label={`Lượng khác ${p.name}: gõ lượng`} onClick={(e) => onAmt(e.currentTarget, true)}>Khác…</button>
      </div>
    </div>
  );
}
