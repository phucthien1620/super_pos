/* UT-1 C4b (DUYỆT WIREFRAME ut-1b.html W1 / W2): Báo cáo › Bán chạy / chậm › khối "Hàng có cờ ưu tiên" —
   hàng đang có cờ: bán từ ngày cắm tới hôm nay so với cùng số ngày ngay trước ngày cắm (máy chủ reports/prio). Không theo kỳ ở trên. */
import { useQuery } from '@tanstack/react-query';
import { products } from '../data/mock';
import { api } from '../lib/api';
import { qf } from '../lib/items';
import { fmtD } from '../lib/prio';
import { fmt } from '../lib/pricing';
import { vn } from '../lib/variant';
import { CARDS } from './ReportPage';

type Row = { pid: string; name: string; vs?: string[]; why?: string; until?: string; by?: string; at: string; days: number; q: number; q0: number; dt: number; unit: string; stock: number };
const L = ({ l }: { l: string }) => <span className="sm:hidden text-muted text-[11px] mr-1">{l}</span>;
/* so với trước: mũi tên + chữ (không chỉ màu) */
export const cmpTxt = (q: number, q0: number) => (q0 <= 0 ? null : (q >= q0 ? '↑ ' : '↓ ') + Math.round((Math.abs(q - q0) * 100) / q0) + '%');

export function PrioRep() {
  const r = useQuery({ queryKey: ['rep', 'prio'], queryFn: () => api.get<{ rows: Row[] }>('reports/prio') });
  const rows = r.data?.rows ?? [];
  const go = (pid: string) => { location.hash = '#/hang-hoa?ed=' + encodeURIComponent(pid); };
  return <section className="min-w-0 flex flex-col gap-1.5 lg:col-span-2" data-testid="rp-prio">
    <b className="text-[13px]">Hàng có cờ ưu tiên{r.data && <span className="font-normal text-muted"> · {rows.length} hàng · tính từ ngày cắm tới hôm nay (không theo kỳ ở trên)</span>}</b>
    <div className="rounded-lg border border-line"><table className={'w-full border-collapse text-[12.5px] ' + CARDS}>
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5">Hàng</th><th className="text-left font-medium px-2 whitespace-nowrap">Cắm</th>
        <th className="text-right font-medium px-2 whitespace-nowrap">Bán từ ngày cắm</th><th className="text-right font-medium px-2 whitespace-nowrap">Doanh thu</th><th className="text-right font-medium px-2 whitespace-nowrap">So với trước</th><th className="text-right font-medium px-2">Tồn</th></tr></thead>
      <tbody>{rows.map((x) => { const p = products.find((y) => y.id === x.pid), c = cmpTxt(x.q, x.q0);
        return <tr key={x.pid} data-prow={x.pid} tabIndex={0} title="Mở hồ sơ hàng (Enter)" onClick={() => go(x.pid)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); go(x.pid); } }}
          className="border-b border-line cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2">
          <td className="px-2 py-1.5 min-w-[180px] max-sm:basis-full [overflow-wrap:anywhere]"><b>{x.name}</b>{x.vs?.length ? <span className="text-muted"> · Loại: {x.vs.map((k) => (p ? vn(p, k) : k)).join(', ')}</span> : null}
            {(x.why || x.until) && <span className="block text-[11.5px] text-muted">{[x.why, x.until && 'tự gỡ ' + fmtD(x.until)].filter(Boolean).join(' · ')}</span>}</td>
          <td className="px-2 whitespace-nowrap"><L l="Cắm" />{fmtD(x.at)}{x.by && ' · ' + x.by}<span className="block text-[11.5px] text-muted max-sm:inline max-sm:ml-1">{x.days} ngày</span></td>
          <td className="px-2 text-right whitespace-nowrap num"><L l="Bán" />{qf(x.q)} {x.unit}</td>
          <td className="px-2 text-right whitespace-nowrap num"><L l="Doanh thu" />{fmt(x.dt)}</td>
          <td className="px-2 text-right whitespace-nowrap" data-testid="rp-pcmp"><L l="So với trước" />{c ? <><b>{c}</b><span className="block text-[11.5px] text-muted max-sm:inline max-sm:ml-1">{x.days} ngày trước: {qf(x.q0)} {x.unit}</span></> : <span className="text-muted">chưa có bán trước đó</span>}</td>
          <td className="px-2 text-right whitespace-nowrap num"><L l="Tồn" />{qf(x.stock)}</td></tr>; })}
        {r.data && !rows.length && <tr><td colSpan={6} className="px-2 py-3 text-muted">Chưa có hàng cắm cờ · cắm ở Alt+I (POS) hoặc Hàng hoá › chọn hàng › Cắm cờ…</td></tr>}
        {r.isError && <tr><td colSpan={6} className="px-2 py-3 text-muted">Chưa tải được: {String((r.error as Error)?.message ?? '')}</td></tr>}</tbody></table></div>
    <span className="text-[11.5px] text-muted">Bấm hàng (Enter) → mở hồ sơ. Doanh thu đã trừ hàng khách trả · cờ chỉ cho vài loại: chỉ tính các loại đó.</span>
  </section>;
}
