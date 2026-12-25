/* HHD-1 đợt 2 ("đồng ý" 2026-12-02, wireframe hhd-1.html W4): hàng "Chưa bán (NCC có)" — NCC + giá NCC báo (ghi vào báo giá NCC, hạn 365 ngày), lưu ngay */
import { liveMoney } from '../ui/NumInput';
import { useState } from 'react';
import type { Product } from '../lib/types';
import { fmt } from '../lib/pricing';
import { money } from '../lib/items';
import { sup, type Quote } from '../lib/pur';
import { srvPost } from '../lib/sync';
import { usePos } from '../pos/usePos';

export function NccBox({ E, isNew }: { E: Product; isNew: boolean }) {
  const pos = usePos(), S = pos.pur, q = S.quotes.find((x) => x.pid === E.id && !x.vid), u = E.buyUnit || E.units[0].n;
  const [sid, setSid] = useState(q?.sid ?? ''), [pr, setPr] = useState(q ? fmt(q.price) : ''), [busy, setBusy] = useState(false);
  const save = async () => {
    const price = money(pr);
    if (!sid || !(price > 0)) { pos.toast('Chọn NCC và gõ giá NCC báo'); return; }
    setBusy(true);
    try { pos.quoteLoad(await srvPost<Quote[]>('purchase/quote', { sid, pid: E.id, vid: null, unit: u, price, exp: 365 })); pos.toast(`Đã ghi giá ${sup(S, sid)?.name ?? 'NCC'} báo ${fmt(price)}đ / ${u}`); }
    catch (e) { pos.toast('Chưa lưu được giá NCC: ' + (e instanceof Error ? e.message : String(e))); } finally { setBusy(false); }
  };
  if (isNew || !E.id) return <p className="text-[11.5px] text-muted m-0" data-testid="e-ncc">Lưu hàng xong mới ghi NCC và giá NCC báo.</p>;
  return <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]" data-testid="e-ncc">
    <label className="flex items-center gap-1">NCC<select className="fld !h-8 !w-auto max-w-[200px]" id="e-ncc-s" value={sid} onChange={(e) => setSid(e.target.value)}>
      <option value="">— chọn</option>{S.sup.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label className="flex items-center gap-1">Giá NCC báo<input className="fld !h-8 !w-28 text-right num" id="e-ncc-p" inputMode="numeric" value={pr} onChange={(e) => setPr(liveMoney(e.target.value))} />/ {u}</label>
    <button type="button" className="btn sm max-sm:min-h-11" id="e-ncc-ok" disabled={busy} onClick={() => void save()}>Ghi giá NCC</button>
    <span className="basis-full text-[11px] text-muted">Không cần giá bán · không tồn · không vào Kho, Kiểm kho, Cần mua. POS gõ tìm thấy, bấm = ghi khách hỏi.</span>
  </div>;
}
