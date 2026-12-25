/* QC-1 ("đồng ý" 2026-11-29, wireframe qc-1.html W1): quy cách đóng gói NCC trong thẻ Kho & vốn — gõ theo bậc nhỏ → lớn (tối đa 4),
   máy cộng dồn · "Tạo đơn vị mua từ quy cách" · hàng nhiều loại: chung + loại riêng. Chỉ hiện ở mua hàng (không POS / bill / tem). */
import { X } from 'lucide-react';
import { vkeys, vnE } from '../lib/items';
import { qcTxt, qcUnits } from '../lib/qc';
import type { Product, Qc } from '../lib/types';
import { NumInput } from '../ui/NumInput';

function Levels({ id, mu, v, set }: { id: string; mu: string; v: Qc[]; set: (v: Qc[]) => void }) {
  const put = (i: number, x: Partial<Qc>) => set(v.map((y, j) => (j === i ? { ...y, ...x } : y)));
  return <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
    {v.map((x, i) => <span key={i} className="inline-flex items-center gap-1 whitespace-nowrap" data-qc={i}>
      <NumInput id={`${id}-q-${i}`} className="fld !h-8 !w-16 text-right num" aria-label={`Số ${i ? v[i - 1].n || 'bậc trước' : mu} trong 1 bậc ${i + 1}`} value={x.q || null} onCommit={(q) => put(i, { q: q ?? 0 })} live={(q) => put(i, { q: q ?? 0 })} />
      <span>{i ? v[i - 1].n || '…' : mu} /</span>
      <input id={`${id}-n-${i}`} className="fld !h-8 !w-20" maxLength={20} aria-label={`Tên bậc ${i + 1} (VD hộp, thùng, bao)`} placeholder="hộp" value={x.n} onChange={(e) => put(i, { n: e.target.value })} />
      <button type="button" className="btn ghost ib sm" aria-label={`Bỏ bậc ${i + 1}`} onClick={() => set(v.filter((_, j) => j !== i))}><X /></button>
      {i < v.length - 1 && <span className="text-muted">·</span>}</span>)}
    {v.length < 4 && <button type="button" className="btn sm !h-8" id={id + '-add'} onClick={() => set([...v, { q: 0, n: '' }])}>＋ bậc</button>}
  </span>;
}

export function QcBox({ E, up, toast }: { E: Product; up: () => void; toast: (m: string) => void }) {
  const mu = E.units[0].n, V = E.variants, ok = (v: Qc[]) => v.filter((x) => x.q > 0 && x.n.trim());
  const set = (v: Qc[]) => { E.qc = v.length ? v : null; up(); };
  const txt = qcTxt({ ...E, qc: ok(E.qc ?? []) });
  return (
    <div className="mt-2 pt-2 border-t border-dashed border-line flex flex-col gap-1.5 text-[12.5px]" data-testid="e-qc">
      <span><b>Quy cách đóng gói</b> <span className="text-[11.5px] text-muted">(của NCC · chỉ dùng khi mua hàng: phiếu nhập, đơn mua, kiểm đếm · không hiện POS, bill, tem)</span></span>
      <Levels id="e-qc" mu={mu} v={E.qc ?? []} set={set} />
      {txt && <span className="text-muted" data-testid="e-qc-txt">= {txt}</span>}
      {ok(E.qc ?? []).length > 0 && !V && <span className="flex flex-wrap items-center gap-1.5"><button type="button" className="btn sm" id="e-qc-unit" onClick={() => {
        E.qc = ok(E.qc ?? []); const a = qcUnits(E); up(); toast(a.length ? `Đã thêm đơn vị ${a.join(', ')} · đơn vị mua mặc định: ${E.buyUnit}` : `Đơn vị đã có · đơn vị mua mặc định: ${E.buyUnit}`); }}>Tạo đơn vị mua từ quy cách</button>
        <span className="text-[11.5px] text-muted">thêm đơn vị còn thiếu (hệ số cộng dồn) · không bắt buộc</span></span>}
      {V && vkeys(E).length > 0 && <div className="overflow-x-auto"><table className="pm" data-testid="e-qc-v"><thead><tr><th>Loại</th><th>Quy cách</th></tr></thead><tbody>
        {vkeys(E).map((k) => { const o = V.ov?.[k], own = !!o?.qc?.length; return <tr key={k} data-vk={k}><td className="whitespace-nowrap">{vnE(E, k)}</td><td>
          {own ? <Levels id={'e-qc-' + k} mu={mu} v={o!.qc!} set={(v) => { ((V.ov ??= {})[k] ??= {}).qc = v; if (!v.length) delete V.ov[k].qc; up(); }} />
            : <span className="inline-flex flex-wrap items-center gap-1.5"><span className="text-muted">theo chung</span>
              <button type="button" className="btn sm !h-7" data-qc-own={k} onClick={() => { ((V.ov ??= {})[k] ??= {}).qc = structuredClone(ok(E.qc ?? [])).length ? structuredClone(ok(E.qc ?? [])) : [{ q: 0, n: '' }]; up(); }}>Ghi riêng</button></span>}</td></tr>; })}
      </tbody></table></div>}
    </div>
  );
}
