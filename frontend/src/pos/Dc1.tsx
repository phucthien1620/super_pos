/* DC-1 ("đồng ý" 2026-11-22, wireframe dc-1.html bản 2): phần dùng chung cho Sổ nợ khách (CustLedger) và sổ nợ NCC (SupTab):
   cách xem Theo kỳ / Theo HĐ (phiếu nhập) còn nợ · công tắc Chi tiết hàng (chỉ hỏi máy chủ khi bật, theo lô) · dòng chi tiết dưới chứng từ ·
   bảng HĐ còn nợ (tick, chọn nhanh, các lần trả, nợ không gắn HĐ, trả trước còn dư) · nút Xuất Excel (Người nhà cần PIN Chủ, ghi nhật ký). */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, FileSpreadsheet } from 'lucide-react';
import { api, MOCK } from '../lib/api';
import { gach, goods, itRow, oName, payTxt, refTxt, restTxt, type DRef, type ORow, type OSt, type XRow } from '../lib/dc1';
import { fmt } from '../lib/pricing';
import { dmy } from '../lib/pur';
import { PinModal } from './Modals';
import { usePos } from './usePos';

export type Mode = 'ky' | 'hd' | 'bk';
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/* hỏi máy chủ chi tiết các chứng từ (300 / lần) — dùng khi in / xuất: luôn đủ chi tiết, không phụ thuộc đang mở trên màn */
export async function getDet(kind: 'kh' | 'ncc', id: string, refs: string[]) {
  const xs = [...new Set(refs.filter(Boolean))], out: Record<string, DRef> = {};
  if (MOCK) return out;
  for (let i = 0; i < xs.length; i += 300)
    Object.assign(out, (await api.get<{ d: Record<string, DRef> }>(`books/recons/${kind}/${encodeURIComponent(id)}/detail?refs=${encodeURIComponent(xs.slice(i, i + 300).join(','))}`)).d);
  return out;
}

/* chi tiết các chứng từ đang mở (hỏi máy chủ phần còn thiếu, 300 chứng từ / lần) */
export function useDet(kind: 'kh' | 'ncc', id: string, refs: string[], on: boolean, rv = 0) {
  const [m, setM] = useState<Record<string, DRef>>({}), asked = useRef(new Set<string>());
  useEffect(() => { asked.current = new Set(); setM({}); }, [kind, id, rv]);
  const key = on ? refs.filter((r) => r && !asked.current.has(r)).join(',') : '';
  useEffect(() => {
    if (!key || MOCK) return;
    const xs = key.split(',');
    xs.forEach((r) => asked.current.add(r));
    for (let i = 0; i < xs.length; i += 300) {
      api.get<{ d: Record<string, DRef> }>(`books/recons/${kind}/${encodeURIComponent(id)}/detail?refs=${encodeURIComponent(xs.slice(i, i + 300).join(','))}`)
        .then((r) => setM((o) => ({ ...o, ...r.d })), () => xs.slice(i, i + 300).forEach((r) => asked.current.delete(r)));
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return m;
}

/* DC-2 3a: mở / thu từng chứng từ + Mở hết */
export function useOpen(rv = 0) {
  const [all, setAll] = useState(false), [o, setO] = useState<Set<string>>(new Set());
  useEffect(() => { setAll(false); setO(new Set()); }, [rv]);
  const has = (r: string) => all || o.has(r);
  const tg = (r: string) => { if (all) { setAll(false); setO(new Set()); return; } const n = new Set(o); if (n.has(r)) n.delete(r); else n.add(r); setO(n); };
  return { all, has, tg, refs: (rs: string[]) => (all ? rs : rs.filter((r) => o.has(r))), toggleAll: () => { setAll(!all); setO(new Set()); } };
}
export function Cv({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <button type="button" className="btn ghost sm !px-0.5 !min-h-0 align-middle mr-1" aria-expanded={on} aria-label={(on ? 'Thu gọn ' : 'Mở ') + label} data-cv={label} onClick={onClick}>
    <ChevronRight className={`!w-4 !h-4 transition-transform ${on ? 'rotate-90' : ''}`} /></button>;
}

/* hàng chi tiết dưới một chứng từ: món thành bảng con cột thẳng · tóm tắt · phiếu thu khi xem một phần chỉ gạch HĐ của phần đó (S) + dòng mờ tổng phiếu */
export function DcSub({ r, cols, pad = '', S, name = '' }: { r?: DRef; cols: number; pad?: string; S?: string[]; name?: string }) {
  if (!r) return null;
  const t = refTxt(r, { S }), g = gach(r, S);
  return <tr className="bg-surface-2/60" data-testid="dc-sub"><td colSpan={cols} className={`px-1.5 pb-1.5 pt-0.5 text-[11.5px] text-muted [overflow-wrap:anywhere] ${pad}`}>
    {goods(r) && <table className="w-full max-w-[30rem] table-fixed border-collapse ml-3" data-testid="dc-its">{/* người dùng 2026-11-28: cột cố định (mọi chứng từ thẳng cột), hẹp hơn bảng chính — không lẫn với cột tiền của chứng từ */}
      <colgroup><col /><col className="w-[5.5rem]" /><col className="w-[6rem] max-sm:w-0" /><col className="w-[6.5rem]" /></colgroup>
      <thead><tr className="text-[10.5px]"><th className="text-left font-medium py-0.5">Hàng</th><th className="text-right font-medium px-1">SL</th><th className="text-right font-medium px-1 max-sm:hidden">Đơn giá</th><th className="text-right font-medium pl-1">Thành tiền</th></tr></thead>
      <tbody>{r.items.map((i, k) => { const x = itRow(i);
      return <tr key={k} className={`border-t border-dashed border-line ${i.x ? 'italic' : ''}`} data-testid="dc-it"><td className="pr-1 py-0.5 [overflow-wrap:anywhere]">{x[0]}</td>
        <td className="text-right num px-1 whitespace-nowrap">{x[1]}</td><td className="text-right num px-1 whitespace-nowrap max-sm:hidden">{x[2]}</td><td className="text-right num pl-1 whitespace-nowrap">{x[3]}</td></tr>; })}</tbody></table>}
    {t && <div className="pl-3 font-medium text-fg" data-testid="dc-sum">{t}</div>}
    {!!g?.rest && <div className="pl-3" data-testid="dc-rest">{restTxt(r, g.rest, name)}</div>}</td></tr>;
}

/* DC-2: 3 tab Sổ theo kỳ / HĐ (phiếu nhập) cần thanh toán / Bảng kê hàng — ←/→ chuyển tab */
export function DcBar({ m, setM, ncc, n }: { m: Mode; setM: (m: Mode) => void; ncc?: boolean; n?: number }) {
  const ks: [Mode, string][] = [['ky', 'Sổ theo kỳ'], ['hd', (ncc ? 'Phiếu nhập cần thanh toán' : 'HĐ cần thanh toán') + (n ? ` (${n})` : '')], ['bk', 'Bảng kê hàng']];
  return <div className="flex flex-wrap gap-0.5 border-b-2 border-fg" role="tablist" aria-label="Cách xem" data-testid="dc-bar" onKeyDown={(e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault(); const i = ks.findIndex((x) => x[0] === m), j = (i + (e.key === 'ArrowRight' ? 1 : ks.length - 1)) % ks.length;
    const el = e.currentTarget; setM(ks[j][0]); setTimeout(() => (el.querySelector(`[data-dm=${ks[j][0]}]`) as HTMLElement | null)?.focus());
  }}>
    {ks.map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={m === k} tabIndex={m === k ? 0 : -1} data-dm={k}
      className={`btn sm flex-auto !rounded-b-none ${m === k ? 'pri' : ''}`} onClick={() => setM(k)}>{t}</button>)}
  </div>;
}

/* Xuất Excel: Chủ xuất thẳng; Người nhà nhập PIN Chủ */
export function XlsBtn({ body, label = 'Xuất Excel', url = 'books/recons/xlsx' }: { body: () => Record<string, unknown> | null; label?: string; url?: string }) {
  const pos = usePos(), [pin, setPin] = useState(false);
  const go = async (appr?: string) => {
    if (pos.role !== 'chu' && !appr) { setPin(true); return; }
    const b = body();
    if (!b) return;
    try { const f = await api.download(url, 'doi-chieu.xlsx', { ...b, appr }); pos.toast(`Đã xuất ${f} · đã ghi nhật ký${appr ? ' (Chủ duyệt)' : ''}`); }
    catch (e) { pos.toast('Chưa xuất được: ' + msg(e)); }
  };
  return <>
    <button type="button" className="btn" data-testid="dc-xls" disabled={MOCK} title={MOCK ? 'Chỉ có ở bản máy chủ' : 'File Excel 2 trang: Đối chiếu + Chi tiết hàng'} onClick={() => void go()}><FileSpreadsheet />{label}</button>
    {pin && <PinModal chu msg="Người nhà xuất file Excel đối chiếu" onClose={() => setPin(false)} onOk={(t) => { setPin(false); void go(t); }} />}
  </>;
}

/* Theo HĐ (phiếu nhập) còn nợ: tick HĐ · chọn nhanh · các lần trả · chi tiết hàng khi bật. S = nhóm mua hộ đang lọc */
export function DcOwed({ kind, id, S, rv, act, sel, setSel }: { kind: 'kh' | 'ncc'; id: string; S?: string[]; rv?: number; act: (rows: ORow[], st: OSt, m: Record<string, DRef>) => ReactNode;
  sel: Set<string> | null; setSel: (s: Set<string> | null) => void /* DC-2: lựa chọn giữ ở trên để tab Bảng kê dùng */ }) {
  const [st, setSt] = useState<OSt | null>(null), [err, setErr] = useState(''), op = useOpen(rv);
  useEffect(() => {
    setSt(null); setErr('');
    if (MOCK) { setErr('Chỉ có ở bản máy chủ'); return; }
    api.get<OSt>(`books/recons/${kind}/${encodeURIComponent(id)}/owed`).then(setSt, (e) => setErr(msg(e)));
  }, [kind, id, rv]);
  const rows = (st?.rows ?? []).filter((o) => !S?.length || (o.g && S.includes(o.g)));
  const on = sel ?? new Set(rows.map((o) => o.no)), dm = useDet(kind, id, op.refs(rows.map((o) => o.no).filter(Boolean)), true, rv);
  const picked = rows.filter((o) => on.has(o.no));
  if (err) return <p className="text-[12.5px] text-muted m-0">{err}</p>;
  if (!st) return <span className="text-muted text-[12.5px]">Đang tải…</span>;
  const tg = (no: string) => { const n = new Set(on); if (n.has(no)) n.delete(no); else n.add(no); setSel(n); };
  const t = (k: 'total' | 'paid' | 'left') => picked.reduce((a, x) => a + x[k], 0), old = rows.filter((o) => o.no && o.age > 30);
  return <div className="flex flex-col gap-1.5" data-testid="dc-owed">
    <div className="flex flex-wrap items-center gap-1 text-[12px]"><span className="text-muted">Chọn nhanh:</span>
      <button type="button" className="btn sm" data-testid="dc-all" onClick={() => setSel(new Set(rows.map((o) => o.no)))}>Tất cả ({rows.length})</button>
      <button type="button" className="btn sm" data-testid="dc-old" disabled={!old.length} onClick={() => setSel(new Set(old.map((o) => o.no)))}>Quá 30 ngày ({old.length})</button>
      <button type="button" className="btn sm ghost" onClick={() => setSel(new Set())}>Bỏ chọn</button>
      <button type="button" className="btn sm ml-auto" data-testid="dc-openall" onClick={op.toggleAll}>{op.all ? 'Thu hết' : 'Mở hết'}</button></div>
    <div className="overflow-x-auto"><table className="w-full border-collapse text-[12.5px]"><thead><tr className="border-b border-line text-[11.5px] text-muted">
      <th className="w-7"><span className="sr-only">Chọn</span></th><th className="text-left py-1 px-1.5 font-medium">{kind === 'kh' ? 'HĐ' : 'Phiếu nhập'}</th><th className="text-left px-1.5 font-medium">Ngày</th>
      <th className="text-right px-1.5 font-medium max-sm:hidden">Quá hạn</th><th className="text-right px-1.5 font-medium">Tổng</th><th className="text-right px-1.5 font-medium">Đã trả</th><th className="text-right px-1.5 font-medium">Còn nợ</th></tr></thead>
      <tbody>{rows.map((o) => [
        <tr key={o.no || '_'} className="border-b border-line align-top" data-owed={o.no || '_'}>
          <td className="py-1.5 text-center"><input type="checkbox" className="w-4 h-4" aria-label={'Chọn ' + oName(o, kind)} checked={on.has(o.no)} onChange={() => tg(o.no)} /></td>
          <td className="py-1.5 px-1.5 [overflow-wrap:anywhere]">{o.no && <Cv on={op.has(o.no)} label={o.no} onClick={() => op.tg(o.no)} />}<b>{o.no || oName(o, kind)}</b>{o.inv && <span className="block text-[11px] text-muted">HĐ NCC {o.inv}</span>}{o.gn && !S?.length && <span className="block text-[11px] text-muted">{o.gn}</span>}</td>
          <td className="px-1.5 whitespace-nowrap">{o.d ? dmy(o.d) : '—'}</td><td className="text-right num px-1.5 max-sm:hidden">{o.no ? o.age + ' ngày' : ''}</td>
          <td className="text-right num px-1.5">{fmt(o.total)}</td><td className="text-right num px-1.5">{fmt(o.paid)}</td><td className="text-right num px-1.5 font-semibold">{fmt(o.left)}</td></tr>,
        o.pays.length > 0 && <tr key={o.no + 'p'} className="border-b border-line"><td /><td colSpan={6} className="px-1.5 pb-1.5 text-[11.5px] text-muted [overflow-wrap:anywhere]" data-testid="dc-pays">Đã trả: {payTxt(o)}</td></tr>,
        o.no && op.has(o.no) && dm[o.no] && <DcSub key={o.no + 'd'} r={{ ...dm[o.no], total: undefined }} cols={7} pad="pl-8" />])}
        {!rows.length && <tr><td colSpan={7} className="py-2 text-muted">Không có {kind === 'kh' ? 'HĐ' : 'phiếu nhập'} còn nợ</td></tr>}
        {!S?.length && st.credit < 0 && <tr className="border-b border-line" data-testid="dc-credit"><td /><td colSpan={5} className="py-1.5 px-1.5">Trả trước còn dư</td><td className="text-right num px-1.5">{fmt(st.credit)}</td></tr>}
        {!S?.length && st.other > 0 && <tr className="border-b border-line"><td /><td colSpan={5} className="py-1.5 px-1.5">Khác (trả hàng / điều chỉnh chưa gạch phiếu)</td><td className="text-right num px-1.5">{fmt(st.other)}</td></tr>}
        <tr className="font-bold" data-testid="dc-sel"><td /><td colSpan={3} className="py-1.5 px-1.5">Đã chọn {picked.length}{!S?.length && <span className="font-normal text-muted"> · cả sổ còn nợ {fmt(st.debt)}</span>}</td>
          <td className="text-right num px-1.5">{fmt(t('total'))}</td><td className="text-right num px-1.5">{fmt(t('paid'))}</td><td className="text-right num px-1.5">{fmt(t('left'))}</td></tr>
      </tbody></table></div>
    <div className="flex flex-wrap gap-1.5">{act(picked, st, dm)}</div>
  </div>;
}
export const xBody = (kind: 'kh' | 'ncc', id: string, title: string, sub: string[], rows: XRow[], head: number | null, end: number, o: { tag?: string; cols?: string[]; endName?: string } = {}) =>
  ({ kind, id, title, sub, rows, head, end, ...o });
