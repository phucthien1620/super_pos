/* VL-1: dòng nhãn bán hàng theo loại — dùng chung hộp chọn loại (VariantModal) và ô con của loại trên lưới POS (KidTile) */
import { agoTxt, dmyOf, qf } from '../lib/items';
import { fmt, groupPrice, unitOf } from '../lib/pricing';
import { manyLv, sk, whenTxt, type Sold, type Today } from '../lib/sold';
import type { Product } from '../lib/types';

/* VL-1 ("duyệt VL-1, code thẳng" 2026-12-15): như ô hàng POS, theo từng loại · theo menu Hiển thị (số bán hôm nay · giá vừa bán khách mua nhanh · ngày đổi giá) */
export function vInfo(o: { hn: boolean; vb: boolean; pd: boolean }, s: Sold, p: Product, k: string, g: string, walk: boolean, nv: boolean) {
  const t = o.hn ? s.today.get(sk(p.id, k)) : undefined, x = o.vb && walk ? s.walk.get(sk(p.id, k)) : undefined;
  let vb: { same: boolean; q: string; pu: number; w: string; tip: string } | undefined;
  if (x) { let cur = 0; try { cur = groupPrice(p, k, g, 1).price; } catch { /* hàng lỗi giá */ }
    const pu = Math.round(x.pb * (unitOf(p, x.unit, k).f || 1));
    vb = { same: Math.abs(x.pb - cur) < 1, q: `${qf(x.q)} ${x.unit}`, pu, w: whenTxt(x), tip: `${x.no} · ${x.by} · ${qf(x.q)} ${x.unit} × ${fmt(pu)}` }; }
  const pd = o.pd && !nv ? p.tA?.[k]?.[0] || '' : '';
  return { t, n: t ? t.q - t.ret : 0, vb, lvs: t && manyLv(t) ? t : undefined, pd };
}
export const dd = (iso: string) => { const d = new Date(iso), z = (n: number) => String(n).padStart(2, '0'); return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${z(d.getFullYear() % 100)}`; }; /* không dùng toLocaleDateString: 100 loại × Intl chậm */
export function VInfoLine({ p, i, onLv }: { p: Product; i: ReturnType<typeof vInfo>; onLv: (t: Today) => void }) {
  const { t, vb, lvs, pd } = i, mu = p.units[0].n;
  if (!t && !vb && !pd) return null;
  return <span className="flex flex-wrap gap-1 mt-0.5 text-[11px] font-normal" data-testid="v-info">
    {t && <span className="px-1 rounded bg-fg/[0.07] text-fg/80 num" data-testid="v-hn" title={`Hôm nay: ${qf(t.q)} ${mu} · ${t.nos.length} HĐ${t.ret ? ` · trả ${qf(t.ret)}` : ''}`}>Hôm nay {qf(i.n)}{t.ret ? ` · trả ${qf(t.ret)}` : ''}</span>}
    {vb && <span className={`px-1 rounded [overflow-wrap:anywhere] ${vb.same ? 'bg-fg/[0.07] text-fg/80' : 'bg-warning/20 text-fg font-semibold ring-1 ring-warning'}`} data-testid="v-vb" data-same={vb.same || undefined}
      title={vb.tip}>Vừa bán <span className="num">{vb.q}</span>{vb.same ? '' : ' × ' + fmt(vb.pu)} · {vb.w}</span>}
    {lvs && <button type="button" className="px-1 rounded border border-dashed border-current cursor-pointer" data-testid="v-lv" aria-haspopup="dialog" onClick={(e) => { e.stopPropagation(); onLv(lvs); }}>
      {new Set(lvs.lv.map((v) => v.grp + v.pb)).size} giá: {fmt(Math.min(...lvs.lv.map((v) => v.pb)))}–{fmt(Math.max(...lvs.lv.map((v) => v.pb)))} ▾</button>}
    {pd && <span className="text-muted" data-testid="v-pd" title={'Giá lẻ đổi lần cuối ' + dmyOf(pd)}><span className="whitespace-nowrap">Giá đổi <span className="num text-fg/80">{dd(pd)}</span></span> · <span className="whitespace-nowrap">{agoTxt(pd)}</span></span>}
  </span>;
}
