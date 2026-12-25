/* UD-1 đợt 2 (ud-1.html 4b): Thanh toán — dùng phiếu mua hàng (gõ / quét mã, hoặc phiếu khách đang có) + tick "Tặng phiếu" của đơn này.
   Máy chủ kiểm lại lúc lưu HĐ (hết hạn · đơn chưa đủ · phiếu của khách khác · đã dùng). */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ticket, X } from 'lucide-react';
import { api, ApiErr, MOCK } from '../lib/api';
import { fmt, totals } from '../lib/pricing';
import { ddmmyy, vcSt, type Vc } from '../lib/ud';
import { printDoc, vcDoc } from './prdocs';
import { usePos } from './usePos';

export function VcBox({ later }: { later: boolean /* ghi nợ / COD: phiếu phát khi thu đủ */ }) {
  const pos = usePos(), b = pos.bill, t = totals(b), cid = b.cust.type === 'walk' ? '' : b.cust.id;
  const [code, setCode] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const mine = useQuery({ queryKey: ['vc', cid], enabled: !!cid && !MOCK && !b.ret, staleTime: 30_000,
    queryFn: () => api.get<{ vouchers: Vc[] }>('sales/vouchers?cid=' + encodeURIComponent(cid)) }).data?.vouchers
    .filter((x) => x.st === 'con' && x.exp >= new Date().toLocaleDateString('sv') && x.code !== b.pmh?.code) ?? [];
  const gift = !b.ret && (b.udq?.phieu ?? 0) > 0;
  if (MOCK || (b.ret && !b.pmh)) return null;
  const use = async (k: string) => {
    const c = k.trim().toUpperCase();
    if (!c) return;
    setBusy(true); setMsg('');
    try {
      const x = await api.get<Vc>(`sales/vouchers?code=${encodeURIComponent(c)}&cid=${encodeURIComponent(cid)}&sub=${t.sub}`);
      if (x.why) setMsg(`Phiếu ${x.code} ${x.why}`);
      else { pos.edit((y) => { y.pmh = { code: x.code, v: x.v }; }); setCode(''); pos.toast(`Dùng phiếu ${x.code} −${fmt(x.v)}đ`); }
    } catch (e) { setMsg(e instanceof ApiErr ? e.message : String(e)); }
    setBusy(false);
  };
  return <div className="rounded-lg border border-line px-2 py-1.5 mb-2 text-[12.5px] flex flex-col gap-1.5" data-testid="vc-box">
    {b.pmh ? <div className="flex items-center gap-2 num" data-testid="vc-on"><Ticket className="size-4 flex-none" aria-hidden /><span className="flex-1 min-w-0">Phiếu <b>{b.pmh.code}</b></span><b>−{fmt(t.pmh)}</b>
      <button type="button" className="btn sm touch-44" aria-label={`Bỏ phiếu ${b.pmh.code}`} onClick={() => pos.edit((y) => { y.pmh = undefined; })}><X className="size-4" /></button></div>
      : !b.ret && <div className="flex flex-wrap items-center gap-1.5">
        <label htmlFor="vc-code" className="flex-none">Phiếu mua hàng</label>
        <input id="vc-code" className="fld !h-9 flex-[1_1_120px] min-w-0 uppercase touch-in" autoComplete="off" placeholder="PMH…" value={code} maxLength={12}
          onChange={(e) => { setCode(e.target.value); setMsg(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); void use(code); } }} />
        <button type="button" className="btn sm max-sm:min-h-11" id="vc-ok" disabled={busy || !code.trim()} onClick={() => void use(code)}>Áp dụng</button>
        {mine.map((x) => <button key={x.code} type="button" className="btn sm max-sm:min-h-11 num" data-testid="vc-mine" title={`Hạn ${ddmmyy(x.exp)} · đơn từ ${fmt(x.min)}đ`} onClick={() => void use(x.code)}>
          {b.cust.name} có phiếu {fmt(x.v)} · Dùng</button>)}
      </div>}
    {msg && <span className="text-danger" role="alert" data-testid="vc-err">{msg}</span>}
    {gift && <label className="flex items-start gap-2 min-h-9 cursor-pointer" data-testid="vc-gift"><input type="checkbox" className="mt-0.5" id="vc-gift" checked={b.udPh !== false} onChange={(e) => pos.edit((y) => { y.udPh = e.target.checked ? undefined : false; })} />
      <span>Tặng phiếu <b className="num">{fmt(b.udq!.phieu!)}</b> ({b.udq!.n}){later ? ' — phát khi thu đủ (ghi nợ / COD)' : ' — in tờ riêng kèm hoá đơn'}. Bỏ tick = khách không lấy.</span></label>}
  </div>;
}

/* in lại phiếu (Sổ chứng từ / hồ sơ khách): máy chủ đếm lần in → tờ ghi "IN LẠI lần n", mã cũ */
export async function vcReprint(code: string, toast: (m: string) => void) {
  const x = await api.post<Vc>('sales/vouchers', { code });
  void printDoc(vcDoc(x, x.prn + 1), toast, { ref: 'pmh-' + x.code });
}

/* hồ sơ khách › Phiếu mua hàng */
export function VcList({ cid }: { cid: string }) {
  const pos = usePos();
  const q = useQuery({ queryKey: ['vc', cid], enabled: !MOCK, queryFn: () => api.get<{ vouchers: Vc[] }>('sales/vouchers?cid=' + encodeURIComponent(cid)) });
  const xs = q.data?.vouchers ?? [];
  if (MOCK) return <p className="text-muted m-0 p-3">Cần máy chủ.</p>;
  return <div className="overflow-auto p-3 min-w-0" data-testid="vc-list">
    {q.isLoading ? <p className="text-muted m-0">Đang tải…</p> : !xs.length ? <p className="text-muted m-0">Khách chưa có phiếu mua hàng.</p>
      : <table className="w-full text-[12.5px]"><thead><tr className="text-left text-muted"><th className="font-normal">Mã</th><th className="font-normal text-right">Giá trị</th><th className="font-normal">Hạn</th><th className="font-normal">Trạng thái</th><th><span className="sr-only">In lại</span></th></tr></thead>
        <tbody>{xs.map((x) => <tr key={x.code} className="border-t border-line" data-vc={x.code}>
          <td className="py-1 pr-2 num">{x.code}</td><td className="pr-2 num text-right">{fmt(x.v)}</td><td className="pr-2 num">{ddmmyy(x.exp)}</td>
          <td className="pr-2">{vcSt(x)}{x.used ? ` · ${x.used}` : ` · từ ${x.inv}`}</td>
          <td className="text-right">{x.st === 'con' && <button type="button" className="btn sm touch-44" aria-label={`In lại phiếu ${x.code}`} onClick={() => void vcReprint(x.code, pos.toast).catch((e) => pos.toast(e instanceof Error ? e.message : String(e)))}>In lại</button>}</td></tr>)}</tbody></table>}
  </div>;
}

/* quét mã PMH ở ô tìm POS: hỏi máy chủ; giỏ trống → gắn trước (kiểm đủ điều kiện lúc thanh toán) */
export async function vcScan(code: string, b: import('../lib/types').Bill, toast: (m: string) => void) {
  try {
    const cid = b.cust.type === 'walk' ? '' : b.cust.id, x = await api.get<Vc>(`sales/vouchers?code=${encodeURIComponent(code)}&cid=${encodeURIComponent(cid)}&sub=${b.lines.length ? totals(b).sub : 1e15}`);
    if (x.why) { toast(`Phiếu ${x.code} ${x.why}`); return null; }
    toast(`Dùng phiếu ${x.code} −${fmt(x.v)}đ` + (b.lines.length ? '' : ' · thêm hàng rồi thanh toán'));
    return { code: x.code, v: x.v };
  } catch (e) { toast(e instanceof ApiErr ? e.message : String(e)); return null; }
}
