/* DV-11 Báo cáo › Dịch vụ (DUYỆT WIREFRAME DV-11, dv-11-12.html; máy chủ reports/svc.py): kỳ dùng chung của Báo cáo.
   C1 tổng quan (lãi "≈" khi còn dòng chưa có vốn → nút Bổ sung vốn) · C2 hiệu quả · C3 theo người sửa / nơi gửi · C4 bảo hành theo hàng · C5 tồn đọng (Enter / bấm mở phiếu).
   Bảng: điện thoại ≤ 640px thành thẻ (nhãn trước số), không cuộn ngang. */
import { useState } from 'react';
import { fmt } from '../lib/pricing';
import { SupModal } from './ReportPage';

export interface SvcRep {
  c1: { nhan: number; tra: number; giu: number; dt: number; cp: number; lai: number; miss: number; hang: number; bh: number; xe: number };
  c2: { tra: number | null; bg: number | null; tre: number; dong: number | null };
  c3: { k: string; n: number; thu: number; von: number; out: number | null; late: number | null; in: boolean }[];
  c4: { pid: string; name: string; ncc: string; sold: number; n: number; pct: number | null; cost: number }[];
  c5: { no: string; i: number; code: string; name: string; cust: string; st: string; days: number; tag: string }[]; n5: number;
}
const T = ({ k, v, s, id }: { k: string; v: React.ReactNode; s?: React.ReactNode; id?: string }) =>
  <div className="rounded-lg border border-line bg-surface px-2.5 py-2 min-w-0" data-card={id}><div className="text-[11.5px] text-muted [overflow-wrap:anywhere]">{k}</div>
    <div className="text-[18px] font-bold num whitespace-nowrap">{v}</div>{s != null && <div className="text-[11.5px] text-muted [overflow-wrap:anywhere]">{s}</div>}</div>;
const day = (v: number | null) => (v == null ? '—' : String(v).replace('.', ',') + ' ngày');
/* bảng → thẻ ở điện thoại: ô đầu là tên (cả dòng), ô sau có nhãn data-l */
const TB = 'w-full border-collapse text-[12.5px] max-sm:[&_thead]:hidden max-sm:[&_tbody]:block max-sm:[&_tr]:grid max-sm:[&_tr]:grid-cols-2 max-sm:[&_tr]:gap-x-2 max-sm:[&_tr]:py-1.5 max-sm:[&_td]:px-0 max-sm:[&_td:first-child]:col-span-full max-sm:[&_td:first-child]:font-semibold max-sm:[&_td]:!text-left';
const L = ({ l }: { l: string }) => <span className="sm:hidden text-muted text-[11px] font-normal">{l}: </span>;
const H = 'text-right font-medium px-2 py-1.5 whitespace-nowrap';
const D = 'px-2 py-1 text-right num';

export function SvcTab({ r }: { r: SvcRep }) {
  const c = r.c1, [sup, setSup] = useState(false);
  const open = (x: SvcRep['c5'][number]) => { location.hash = '#/dich-vu?sc=' + x.no; };
  return <>
    <b className="text-[13px]">C1 · Tổng quan</b>
    <div className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2" data-testid="dv-c1">
      <T id="nhan" k="Món nhận" v={fmt(c.nhan)} /><T id="tra" k="Món đã trả" v={fmt(c.tra)} /><T id="giu" k="Đang giữ (hiện tại)" v={fmt(c.giu)} />
      <T id="dt" k="Doanh thu dịch vụ" v={fmt(c.dt)} s="công, linh kiện, phí, tiền xe thu khách" />
      <T id="cp" k="Chi phí" v={fmt(c.cp)} s={<>vốn công + linh kiện; hãng / thợ ngoài {fmt(c.hang)}; BH đổi mới {fmt(c.bh)}; xe {fmt(c.xe)}</>} />
      <T id="lai" k="Lãi" v={(c.miss ? '≈ ' : '') + fmt(c.lai)} s={c.miss ? `còn ${c.miss} dòng chưa có vốn` : undefined} />
    </div>
    {c.miss > 0 && <div className="alert warn flex-wrap" data-testid="dv-miss"><span className="flex-1 min-w-[200px]">{c.miss} dòng dịch vụ trong kỳ chưa có vốn: lãi ghi "≈" (chưa trừ vốn các dòng này).</span>
      <button className="btn sm pri" data-testid="dv-sup" onClick={() => setSup(true)}>Bổ sung vốn</button></div>}
    <b className="text-[13px]">C2 · Hiệu quả</b>
    <div className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2" data-testid="dv-c2">
      <T k="Nhận → trả trung bình" v={day(r.c2.tra)} /><T k="Nhận → báo giá trung bình" v={day(r.c2.bg)} />
      <T k="Trả trễ hẹn" v={fmt(r.c2.tre) + ' món'} /><T k="Khách đồng ý báo giá" v={r.c2.dong == null ? '—' : r.c2.dong + '%'} />
    </div>
    <b className="text-[13px]">C3 · Theo người sửa / nơi gửi</b>
    {r.c3.length ? <div className="rounded-lg border border-line max-sm:border-0"><table className={TB} data-testid="dv-c3">
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5">Người / nơi</th><th className={H}>Món</th><th className={H}>Tiền công</th>
        <th className={H}>Vốn công / tiền hãng</th><th className={H}>Ngày ở ngoài TB</th><th className={H}>Quá hạn</th></tr></thead>
      <tbody>{r.c3.map((x) => <tr key={x.k} className="border-b border-line">
        <td className="px-2 py-1 [overflow-wrap:anywhere]">{x.k}<span className="text-muted font-normal text-[11.5px]"> · {x.in ? 'trong tiệm' : 'gửi ngoài'}</span></td>
        <td className={D} data-l="Món"><L l="Món" />{x.n}</td><td className={D} data-l="Tiền công"><L l="Tiền công" />{fmt(x.thu)}</td><td className={D} data-l={x.in ? 'Vốn công' : 'Tiền hãng'}><L l={x.in ? 'Vốn công' : 'Tiền hãng'} />{fmt(x.von)}</td>
        <td className={D} data-l="Ở ngoài TB"><L l="Ở ngoài TB" />{day(x.out)}</td><td className={D} data-l="Quá hạn"><L l="Quá hạn" />{x.late ?? '—'}</td></tr>)}</tbody></table></div>
      : <p className="m-0 text-muted text-[12.5px]">Chưa có công trong kỳ.</p>}
    <b className="text-[13px]">C4 · Bảo hành theo hàng</b>
    {r.c4.length ? <div className="rounded-lg border border-line max-sm:border-0"><table className={TB} data-testid="dv-c4">
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5">Hàng · NCC</th><th className={H}>Đã bán</th><th className={H}>Lần BH</th><th className={H}>Tỉ lệ BH</th><th className={H}>Chi phí BH</th></tr></thead>
      <tbody>{r.c4.map((x) => <tr key={x.pid} className="border-b border-line">
        <td className="px-2 py-1 [overflow-wrap:anywhere]">{x.name}{x.ncc && <span className="text-muted font-normal"> · {x.ncc}</span>}</td>
        <td className={D} data-l="Đã bán"><L l="Đã bán" />{fmt(x.sold)}</td><td className={D} data-l="Lần BH"><L l="Lần BH" />{x.n}</td><td className={D + ' font-bold'} data-l="Tỉ lệ"><L l="Tỉ lệ" />{x.pct == null ? '—' : String(x.pct).replace('.', ',') + '%'}</td>
        <td className={D} data-l="Chi phí BH"><L l="Chi phí BH" />{fmt(x.cost)}</td></tr>)}</tbody></table></div>
      : <p className="m-0 text-muted text-[12.5px]">Không có món bảo hành trong kỳ.</p>}
    <b className="text-[13px]">C5 · Tồn đọng ({r.n5} món đang giữ · lâu nhất trước · Enter mở phiếu)</b>
    <ul className="m-0 p-0 list-none rounded-lg border border-line divide-y divide-line" data-testid="dv-c5">
      {r.c5.map((x) => <li key={x.code} tabIndex={0} data-c5={x.code} onClick={() => open(x)} onKeyDown={(e) => e.key === 'Enter' && open(x)}
        className="px-2 py-1.5 min-h-11 flex flex-wrap items-center gap-x-2 gap-y-0.5 cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 min-w-0">
        <b className="num">{x.code}</b><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{x.name}{x.cust && ' · ' + x.cust}</span><span className="tag [overflow-wrap:anywhere] !h-auto min-h-5">{x.tag}</span></li>)}
      {!r.c5.length && <li className="px-2 py-2 text-muted text-[12.5px]">Không có món đang giữ.</li>}
    </ul>
    {sup && <SupModal onClose={() => setSup(false)} />}
  </>;
}
