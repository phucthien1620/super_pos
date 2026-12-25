/* Biểu đồ cột Báo cáo (R1, tách file R3): doanh thu (series-1) + lãi (series-2) một trục đồng; one = một chuỗi (tiền mua).
   R3: cột trái ghi số trục (cao nhất · ½ · 0); vùng chạm phủ cả cột (31 cột ở điện thoại rất mảnh). */
import { fmt } from '../lib/pricing';
import type { Hour } from '../lib/report';

export type Pt = { d: string; dt: number; lai?: number };
/* R3: một ngày → theo giờ (đủ giờ từ giờ bán đầu tới giờ bán cuối, giờ không bán = 0) */
export const hourPts = (hs: Hour[]): Pt[] => {
  if (!hs.length) return [];
  const m = new Map(hs.map((x) => [x.h, x])), a = hs[0].h, b = hs[hs.length - 1].h;
  return Array.from({ length: b - a + 1 }, (_, i) => { const x = m.get(a + i); return { d: String(a + i), dt: x?.dt ?? 0, lai: x?.lai ?? 0 }; });
};
const short = (v: number) => (v >= 1e6 ? (Math.round(v / 1e5) / 10).toString().replace('.', ',') + 'tr' : v >= 1e3 ? Math.round(v / 1e3) + 'k' : String(Math.round(v)));

export function Chart({ days: ds, week, sel, onSel, lab, one, h = 180 }: { days: Pt[]; week: boolean; sel: string | null; onSel: (d: string) => void; lab: (d: string) => string; one?: string; h?: number }) {
  const W = 600, H = h, P = 14, n = Math.max(1, ds.length), bw = W / n;
  const mx = Math.max(1, ...ds.map((x) => Math.max(x.dt, x.lai ?? 0))), y = (v: number) => H - Math.max(0, v) / mx * (H - P);
  const w = Math.max(1.5, Math.min(one ? 40 : 28, bw * (one ? 0.6 : 0.38)));
  return <div className="flex flex-col gap-1 min-w-0">
    <div className="flex items-center gap-3 text-[11.5px] text-muted" aria-hidden><span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-sm" style={{ background: 'var(--series-1)' }} />{one ?? 'Doanh thu'}</span>
      {!one && <span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-sm" style={{ background: 'var(--series-2)' }} />Lãi</span>}
      <span className="ml-auto num">cao nhất {fmt(mx)}</span></div>
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-1">
      <div className="relative text-[10.5px] text-muted num text-right w-9" style={{ height: H }} aria-hidden data-testid="rp-axis">
        <span className="absolute right-0 -translate-y-1/2" style={{ top: P }}>{short(mx)}</span>
        <span className="absolute right-0 -translate-y-1/2" style={{ top: y(mx / 2) }}>{short(mx / 2)}</span>
        <span className="absolute right-0 bottom-0">0</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full block" style={{ height: H }} role="img" aria-label={`Biểu đồ ${one ? one.toLowerCase() : 'doanh thu và lãi'} theo ${week ? 'tuần' : 'kỳ'}, xem số ở bảng bên dưới`} data-testid="rp-chart">
        {[0.5, 1].map((f) => <line key={f} x1={0} x2={W} y1={y(mx * f)} y2={y(mx * f)} stroke="var(--color-line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
        {ds.map((x, i) => { const x0 = i * bw + (bw - (one ? w : 2 * w + 2)) / 2;
          return <g key={x.d} data-bar={x.d} className="cursor-pointer" onMouseEnter={() => onSel(x.d)} onClick={() => onSel(x.d)}>
            <title>{`${lab(x.d)}: ${one ? one.toLowerCase() : 'doanh thu'} ${fmt(x.dt)}${one ? '' : ` · lãi ${fmt(x.lai ?? 0)}`}`}</title>
            <rect x={i * bw} y={0} width={bw} height={H} fill={sel === x.d ? 'var(--color-surface-2)' : 'transparent'} />
            <rect x={x0} y={y(x.dt)} width={w} height={H - y(x.dt)} rx={Math.min(2, w / 2)} fill="var(--series-1)" />
            {!one && <rect x={x0 + w + 2} y={y(x.lai ?? 0)} width={w} height={H - y(x.lai ?? 0)} rx={Math.min(2, w / 2)} fill="var(--series-2)" />}
          </g>; })}
        <line x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} stroke="var(--color-line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
    {ds.length > 1 && (ds.length <= 13 ? <div className="grid text-[10.5px] text-muted text-center ml-10" style={{ gridTemplateColumns: `repeat(${ds.length}, minmax(0, 1fr))` }}>{ds.map((x) => <span key={x.d} className="truncate">{lab(x.d).replace(' ÂL', '')}</span>)}</div>
      : <div className="flex justify-between text-[11px] text-muted num ml-10"><span>{lab(ds[0].d)}</span><span>{lab(ds[ds.length - 1].d)}</span></div>)}
  </div>;
}
