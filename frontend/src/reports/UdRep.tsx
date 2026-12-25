/* UD-1 đợt 3 (wireframe ud-1.html mục 4 · Báo cáo › Ưu đãi): phiếu mua hàng phát trong kỳ theo trạng thái · hiệu quả quay lại · hỗ trợ giao · chi phí so với lãi.
   Lọc chương trình. Bấm dòng (Enter) → danh sách phiếu / HĐ. Chỉ Chủ / Người nhà (máy chủ reports/ud kiểm). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../lib/api';
import { fmt } from '../lib/pricing';

type St = 'all' | 'dung' | 'het' | 'huy' | 'con';
export interface UdRep {
  ph: Record<St, { n: number; v: number }>;
  back: { dt: number; lai: number; days: number | null; new: number; newBack: number };
  giao: { n: number; v: number }; cost: number; lai: number; pct: number | null; progs: string[];
  vcs: { code: string; v: number; st: Exclude<St, 'all'>; cn: string; inv: string; used: string; at: string; exp: string }[];
  hds: { no: string; d: string; giao: number }[];
}
const ROWS: [St, string][] = [['all', 'Đã phát'], ['dung', 'Khách quay lại dùng'], ['het', 'Hết hạn không dùng'], ['huy', 'Huỷ (trả hàng)'], ['con', 'Đang lưu hành (còn hạn, chưa dùng)']];
const dm = (s: string) => s.slice(8, 10) + '/' + s.slice(5, 7);

export function UdTab({ from, to }: { from: string; to: string }) {
  const [prog, setProg] = useState(''), [open, setOpen] = useState<St | 'giao' | ''>('');
  const r = useQuery({ queryKey: ['rep', 'ud', from, to, prog], queryFn: () => api.get<UdRep>(`reports/ud?from=${from}&to=${to}&prog=${encodeURIComponent(prog)}`), placeholderData: (x) => x }).data;
  if (!r) return null;
  const all = r.ph.all.v || 1, tog = (k: St | 'giao') => setOpen(open === k ? '' : k);
  const lr = (k: string, v: string, id?: string) => <div className="flex justify-between gap-2 py-0.5" data-u={id}><span className="min-w-0">{k}</span><b className="num whitespace-nowrap">{v}</b></div>;
  return <div className="flex flex-col gap-2" data-testid="rp-ud">
    <label className="flex items-center gap-2 text-[12.5px]">Chương trình
      <select className="fld !h-9 !w-auto max-w-full" value={prog} onChange={(e) => setProg(e.target.value)} data-testid="ud-prog"><option value="">Tất cả</option>{r.progs.map((p) => <option key={p}>{p}</option>)}</select></label>
    <div className="rounded-lg border border-line overflow-hidden">
      <table className="w-full border-collapse text-[12.5px] table-fixed">
        <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5">Phiếu mua hàng</th><th className="w-14 sm:w-20 text-right font-medium px-2">Số phiếu</th><th className="w-24 sm:w-28 text-right font-medium px-2">Tiền</th><th className="w-12 sm:w-16 text-right font-medium px-2">Tỷ lệ</th></tr></thead>
        <tbody>{ROWS.map(([k, t]) => <tr key={k} className="border-b border-line">
          <td className="px-2 py-0.5"><button type="button" className="text-left w-full min-h-9 pointer-coarse:min-h-11 cursor-pointer hover:underline focus-visible:outline-2 focus-visible:outline-[var(--focus)] rounded [overflow-wrap:anywhere]" aria-expanded={open === k} data-ud={k} onClick={() => tog(k)}>{t}</button></td>
          <td className="px-2 text-right num">{fmt(r.ph[k].n)}</td><td className="px-2 text-right num">{fmt(r.ph[k].v)}</td><td className="px-2 text-right num">{Math.round((r.ph[k].v / all) * 100)}%</td></tr>)}</tbody>
      </table>
      {open && open !== 'giao' && <ul className="m-0 p-2 list-none text-[12px] grid gap-1 bg-surface-2 max-h-72 overflow-auto" data-testid="ud-list">
        {r.vcs.filter((x) => open === 'all' || x.st === open).map((x) => <li key={x.code} className="[overflow-wrap:anywhere]"><b className="num">{x.code}</b> · {fmt(x.v)} · {x.cn || 'khách lẻ'} · phát {x.inv} {dm(x.at)}{x.used ? ` · dùng ${x.used}` : ` · hạn ${dm(x.exp)}`}</li>)}
        {!r.vcs.some((x) => open === 'all' || x.st === open) && <li className="text-muted">Không có phiếu</li>}</ul>}
    </div>
    <div className="grid gap-2 sm:grid-cols-2 text-[12.5px]">
      <div className="rounded-lg border border-line p-2"><b>Hiệu quả quay lại</b>
        {lr('Doanh thu các đơn dùng phiếu', fmt(r.back.dt), 'dt')}{lr('Lãi các đơn đó (sau trừ phiếu)', fmt(r.back.lai), 'lai')}
        {lr('Quay lại sau trung bình', r.back.days == null ? '—' : r.back.days + ' ngày')}{lr('Khách mới (đơn đầu) được phiếu → quay lại', `${r.back.newBack} / ${r.back.new}`)}</div>
      <div className="rounded-lg border border-line p-2"><b>Hỗ trợ giao</b>
        <button type="button" className="w-full text-left pointer-coarse:min-h-11 cursor-pointer hover:underline focus-visible:outline-2 focus-visible:outline-[var(--focus)] rounded" aria-expanded={open === 'giao'} data-ud="giao" onClick={() => tog('giao')}>{lr('Số đơn được hỗ trợ', fmt(r.giao.n))}</button>
        {lr('Tiền hỗ trợ', fmt(r.giao.v), 'giao')}
        {open === 'giao' && <ul className="m-0 p-1.5 list-none text-[12px] grid gap-0.5 bg-surface-2 rounded max-h-56 overflow-auto" data-testid="ud-hds">{r.hds.map((x) => <li key={x.no}>{x.no} · {dm(x.d)} · −{fmt(x.giao)}</li>)}{!r.hds.length && <li className="text-muted">Không có đơn</li>}</ul>}
        <b className="block mt-1.5">Tổng chi phí</b>{lr('Hỗ trợ giao + phiếu đã dùng', fmt(r.cost), 'cost')}{lr('So với lãi các đơn có ưu đãi', r.pct == null ? '—' : String(r.pct).replace('.', ',') + '%', 'pct')}</div>
    </div>
    <p className="m-0 text-[11.5px] text-muted">Phiếu tính theo ngày phát trong kỳ; hỗ trợ giao và phiếu đã dùng tính theo HĐ trong kỳ. Đơn chưa có vốn: lãi theo phần có vốn.</p>
  </div>;
}
