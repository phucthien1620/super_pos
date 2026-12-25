/* R3 W4 ("đồng ý" 2026-11-29, r3.html): Báo cáo › Bộ ghim — mọi bộ (cả bộ tắt / ngoài lịch, ghi trạng thái), tính theo thành phần bộ HIỆN TẠI
   (máy chủ reports/pins). Cộng = hàng ở nhiều bộ tính một lần. Bấm bộ (Enter) → hộp Chi tiết: biểu đồ · Hàng · Không bán · Hoá đơn · Sửa bộ ghim. */
import { useState } from 'react';
import { pinned } from '../data/mock';
import { pinSched, pinShown } from '../lib/items';
import { fmt } from '../lib/pricing';
import { chg, pct, type Pins } from '../lib/report';
import { DetailModal, type DQ } from './Detail';
import { CARDS, Chg, L } from './ReportPage';

const TH = 'text-right font-medium px-2 whitespace-nowrap';
const N = ({ v }: { v: number }) => <span className="num whitespace-nowrap">{fmt(v)}</span>;
const dm = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
/* trạng thái như POS: lịch đúng → "theo lịch …" (đang hiện / ngoài lịch) · không lịch → đang bật / đang tắt */
export const pinSt = (id: string) => {
  const s = pinned.find((x) => x.id === id); if (!s) return { t: 'đã xoá', on: false };
  const c = pinSched(s), on = pinShown(s);
  if (c && c !== 'bad') return { t: `theo lịch ${s.from}–${s.to}${s.lunar ? ' ÂL' : ''} (${on ? 'đang hiện' : 'ngoài lịch, hiện lại ' + dm(c[0])})`, on };
  return { t: on ? 'đang bật' : 'đang tắt', on };
};

export function PinTab({ r, pvT, rng, onOpen }: { r: Pins; pvT: string; rng: { from: string; to: string; cuts?: string }; onOpen: (id: string) => void }) {
  const [dq, setDq] = useState<DQ | null>(null), t = r.tot, all = Math.max(1, r.all), sold = r.rows.filter((x) => x.dt).length;
  const rows = [...r.rows].sort((a, b) => +!a.dt - +!b.dt || b.dt - a.dt), mx = Math.max(1, ...rows.map((x) => x.dt));
  const open = (id: string, name: string) => { onOpen(id); setDq({ kind: 'pin', k: id, title: 'Bộ ghim ' + name, ...rng }); };
  if (!r.rows.length) return <p className="m-0 rounded-lg border border-line p-3" data-testid="pin-none">Chưa có bộ ghim nào. Tạo ở <a className="underline" href="#/hang-hoa?t=ghim">Hàng hoá › Bộ ghim</a>.</p>;
  return <>
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" data-testid="pin-cards">
      <div className="rounded-lg border border-line bg-surface px-2.5 py-2 min-w-0 col-span-2 sm:col-span-1" data-card="pdt"><div className="text-[11.5px] text-muted">Doanh thu từ hàng trong bộ ghim</div>
        <div className="text-[18px] font-bold num whitespace-nowrap">{fmt(t.dt)}</div><div className="text-[11.5px] text-muted">{Math.round(t.dt / all * 100)}% tổng doanh thu {pvT && <Chg v={chg(t.dt, t.pv)} />}</div></div>
      <div className="rounded-lg border border-line bg-surface px-2.5 py-2 min-w-0" data-card="plai"><div className="text-[11.5px] text-muted">Lãi</div><div className="text-[18px] font-bold num whitespace-nowrap">{fmt(t.lai)}</div><div className="text-[11.5px] text-muted">{pct(t.dt, t.lai)}{t.miss && ' ⚠'}</div></div>
      <div className="rounded-lg border border-line bg-surface px-2.5 py-2 min-w-0" data-card="pn"><div className="text-[11.5px] text-muted">Bộ có bán</div><div className="text-[18px] font-bold num">{sold} / {r.rows.length}</div><div className="text-[11.5px] text-muted">{t.hd} HĐ</div></div>
    </div>
    <div className="rounded-lg border border-line" data-testid="pin-tb"><table className={'w-full border-collapse text-[12.5px] ' + CARDS}>
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5">Bộ ghim</th><th className="text-left font-medium px-2">Trạng thái</th><th className={TH}>Số hàng</th>
        <th className={TH}>Doanh thu</th><th className="text-left font-medium px-2">Tỷ trọng</th><th className={TH}>Lãi</th><th className={TH}>%</th><th className={TH}>Số HĐ</th>{pvT && <th className={TH}>So {pvT}</th>}</tr></thead>
      <tbody>{rows.map((x) => { const st = pinSt(x.id);
        return <tr key={x.id} data-pin={x.id} tabIndex={0} title="Xem chi tiết (Enter)" onClick={() => open(x.id, x.name)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); open(x.id, x.name); } }}
          className={`border-b border-line cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2 ${x.dt ? '' : 'text-muted'}`}>
          <td className="px-2 py-1.5 min-w-[120px] max-sm:basis-full font-semibold [overflow-wrap:anywhere]">{x.name || '(chưa đặt tên)'}<span className="sm:hidden float-right font-normal text-muted">›</span></td>
          <td className="px-2 py-1.5"><span className={`tag ${st.on ? '' : 'border-dashed'} whitespace-normal`} data-st>{st.t}</span></td>
          <td className="px-2 text-right num"><L l="Số hàng" />{x.n}{x.dt > 0 && <span className="text-[11px] text-muted"> · bán {x.nh}</span>}</td>
          <td className="px-2 text-right"><L l="Doanh thu" /><N v={x.dt} /></td>
          <td className={`px-2 whitespace-nowrap num text-[11.5px] ${x.dt ? '' : 'max-sm:hidden'}`}><L l="Tỷ trọng" />{x.dt ? <>{Math.round(x.dt / all * 100)}%<i className="inline-block align-middle ml-1.5 h-1.5 rounded-sm" style={{ width: Math.round(48 * x.dt / mx), background: 'var(--series-1)' }} aria-hidden /></> : '—'}</td>
          <td className="px-2 text-right"><L l="Lãi" /><N v={x.lai} />{x.miss && ' ⚠'}</td><td className="px-2 text-right num"><L l="%" />{x.dt ? pct(x.dt, x.lai) : '—'}</td>
          <td className="px-2 text-right num"><L l="HĐ" />{x.hd}</td>
          {pvT && <td className={`px-2 text-right ${x.pv || x.dt ? '' : 'max-sm:hidden'}`}><L l={'So ' + pvT} />{x.pv ? <Chg v={chg(x.dt, x.pv)} /> : x.dt > 0 ? <span className="text-[11.5px] text-muted">mới</span> : '—'}</td>}</tr>; })}
        <tr data-testid="pin-sum"><td className="px-2 py-1.5 font-bold max-sm:basis-full" colSpan={3}>Cộng <span className="font-normal text-[11.5px] text-muted">(hàng ở nhiều bộ tính 1 lần)</span></td>
          <td className="px-2 text-right font-bold"><L l="Doanh thu" /><N v={t.dt} /></td><td className="px-2 num text-[11.5px]"><L l="Tỷ trọng" />{Math.round(t.dt / all * 100)}%</td><td className="px-2 text-right font-bold"><L l="Lãi" /><N v={t.lai} /></td>
          <td className="px-2 text-right num"><L l="%" />{pct(t.dt, t.lai)}</td><td className="px-2 text-right num"><L l="HĐ" />{t.hd}</td>{pvT && <td className="px-2 text-right"><Chg v={chg(t.dt, t.pv)} /></td>}</tr></tbody></table></div>
    <p className="text-[11.5px] text-muted m-0">Tính theo hàng / loại <b>hiện đang</b> trong bộ (bộ theo nhóm hàng = hàng thuộc nhóm đó).{r.nMulti > 0 && ` ${r.nMulti} hàng nằm ở 2 bộ trở lên: mỗi bộ đều tính, dòng Cộng chỉ tính một lần.`} Bấm bộ (Enter) → chi tiết.</p>
    {dq && <DetailModal q={dq} onClose={() => { setDq(null); onOpen(''); }} extra={<a className="btn sm self-start" data-testid="pin-edit" href="#/hang-hoa?t=ghim">Sửa bộ ghim</a>} />}
  </>;
}
