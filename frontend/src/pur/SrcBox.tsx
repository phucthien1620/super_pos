/* NG-1 ("đồng ý NG-1" 2026-11-25, ng-1.html): Tra nguồn hàng — món này mua của ai.
   Gõ mã lô trên tem (L0123 / L0123·261125: chắc chắn) · số HĐ bán (máy đoán nhập trước bán trước) · để trống = mọi lần nhập.
   Nhân viên ngoài thấy NCC + số phiếu, không có giá nhập (máy chủ không gửi). Trả NCC → hộp Trả NCC điền sẵn NCC + hàng. */
import { useEffect, useState } from 'react';
import { byId } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { dmy } from '../lib/pur';
import { buyNum, buyTxt, type Buy2 } from '../lib/buy';
import { cf } from '../lib/cc';
import { fmtQ } from '../lib/pricing';
import { fullName } from '../lib/variant';
import { usePos } from '../pos/usePos';
import { K, Modal } from '../ui/Modal';

type SRow = { no: string; lot: string; d: string; qty: number; sid: string | null; sup: string; price?: number; unit?: string; g?: Buy2 };
type Hit = Partial<SRow> & { how: 'lot' | 'hd'; sold?: { no: string; d: string }; kind?: string; alt?: SRow | null };
type Res = { rows: SRow[]; hit: Hit | null; err?: string };
const dd = (iso?: string) => (iso ? dmy(iso) : '');

export function SrcBox({ pid, vid, q0 = '', onClose }: { pid: string; vid: string | null; q0?: string; onClose: () => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv', p = byId(pid), u0 = p?.units[0]?.n ?? '';
  const [q, setQ] = useState(q0), [r, setR] = useState<Res | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const load = async (x: string) => {
    if (MOCK) { setErr('Tra nguồn cần máy chủ (bản dữ liệu giả chưa có phiếu nhập thật)'); return; }
    setBusy(true); setErr('');
    try { setR(await api.get<Res>('purchase/src?' + new URLSearchParams({ pid, vid: vid ?? '', q: x.trim() }))); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  useEffect(() => { void load(q0); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const h = r?.hit, tn = (sid: string) => `#/mua-hang?tn=${encodeURIComponent(sid)}&pid=${encodeURIComponent(pid)}${vid ? '&vid=' + encodeURIComponent(vid) : ''}`;
  /* GN-1: giá NCC tăng / giảm so lần nhập liền trước (rows mới nhất trước) */
  const up = (i: number) => { const a = r?.rows[i]?.g, b = r?.rows.slice(i + 1).find((x) => x.g)?.g, o = b && (b.n ?? b.v), d = a && o ? Math.round(((a.n ?? a.v) / o - 1) * 1000) / 10 : 0;
    return d ? <span className={`ml-1 text-[11px] font-semibold whitespace-nowrap ${d > 0 ? 'text-danger' : 'text-success'}`} data-testid="ng-up">{d > 0 ? '▲' : '▼'}{String(Math.abs(d)).replace('.', ',')}%</span> : null; };
  const acts = (x: Partial<SRow>) => <div className="flex flex-wrap gap-1.5 mt-1">
    {x.sid && <a className="btn pri max-sm:flex-1 max-sm:!min-h-11" id="ng-tn" href={tn(x.sid)} onClick={onClose}>Trả NCC</a>}
    {x.no && <a className="btn max-sm:flex-1 max-sm:!min-h-11" id="ng-pn" href={'#/mua-hang?no=' + x.no} onClick={onClose}>Mở phiếu nhập</a>}</div>;
  return <Modal size="lg" title={`Tra nguồn · ${fullName({ pid, vid })}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng<K>Esc</K></button>}>
    <div className="flex flex-col gap-2 min-w-0" data-testid="ng">
      <form className="flex flex-wrap gap-1.5 items-center" onSubmit={(e) => { e.preventDefault(); void load(q); }}>
        <input id="ng-q" className="fld flex-[1_1_200px] min-w-0" autoFocus aria-label="Mã lô trên tem hoặc số HĐ bán" placeholder="Mã lô trên tem (L0123) hoặc số HĐ bán" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" id="ng-go" disabled={busy}>Tra<K>Enter</K></button>
        <span className="basis-full text-[11.5px] text-muted">Mã lô in trên tem: L + số phiếu nhập + ngày (L0123·261125) — gõ L0123 là đủ. Không có tem: gõ số HĐ bán, máy đoán theo nhập trước bán trước.</span>
      </form>
      {(err || r?.err) && <div className="alert warn !block text-[12.5px]" role="alert" data-testid="ng-err">{err || r?.err}</div>}
      {h && <div className="rounded-lg border-2 border-line p-2 flex flex-col gap-0.5 text-[12.5px] min-w-0" data-testid="ng-hit">
        <span className={`tag self-start ${h.how === 'lot' ? '' : 'warn'}`}>{h.how === 'lot' ? 'theo mã lô trên tem · chắc chắn' : `máy đoán theo nhập trước bán trước · HĐ ${h.sold?.no} bán ${dd(h.sold?.d)}`}</span>
        {h.kind ? <span>Món bán nằm trong <b>{h.kind}</b> {h.no} {dd(h.d)} — không rõ NCC.</span>
          : !h.no ? <span>Sổ kho chưa đủ để đoán (hàng có từ trước khi dùng máy).</span>
          : <><b className="text-[15px] [overflow-wrap:anywhere]" data-testid="ng-sup">{h.sup}</b>
            <span>Phiếu nhập <b>{h.no}</b> · {dd(h.d)} · {fmtQ(h.qty ?? 0)} {u0} · lô {h.lot}</span>
            {mgr && h.price != null && <span data-testid="ng-buy">{h.g ? <>{buyTxt(h.g)} / {u0}</> : <>Giá nhập {cf(h.price)}{h.unit ? '/' + h.unit : ''}</>}</span>}
            {acts(h)}</>}
        {h.alt && <span className="text-muted" data-testid="ng-alt">Hoặc {h.alt.no} · {h.alt.sup} ({dd(h.alt.d)})</span>}
      </div>}
      {r && <><b className="text-[13px]">Mọi lần nhập món này ({r.rows.length})</b>
        {!r.rows.length ? <p className="text-[12.5px] text-muted m-0">Chưa có phiếu nhập nào của món này.</p> : <>
          <div className="overflow-auto max-h-[40vh] border border-line rounded-lg max-sm:hidden"><table className="stk w-full text-[12.5px]" data-testid="ng-rows"><thead><tr className="text-left text-[11.5px] text-muted">
            <th className="px-2 py-1 font-medium">Ngày</th><th className="px-2 py-1 font-medium">Phiếu</th><th className="px-2 py-1 font-medium">NCC</th><th className="px-2 py-1 font-medium text-right">SL</th>{mgr && <><th className="px-2 py-1 font-medium text-right whitespace-nowrap" title="Giá trên hoá đơn NCC, sau chiết khấu dòng · ▲▼ so lần nhập liền trước">Giá NCC / {u0}</th><th className="px-2 py-1 font-medium text-right whitespace-nowrap" title="Giá NCC − CK cả phiếu + phí vận chuyển + VAT, chia cho cả hàng tặng">Có chi phí / {u0}</th></>}<th className="px-2 py-1 font-medium">Mã lô</th></tr></thead>
            <tbody>{r.rows.map((x, i) => <tr key={x.no + i} data-no={x.no} className={`border-t border-line ${h?.no === x.no ? 'gx-chg' : ''}`}>
              <td className="px-2 py-1 whitespace-nowrap">{dd(x.d)}</td><td className="px-2 py-1"><a className="underline" href={'#/mua-hang?no=' + x.no} onClick={onClose}>{x.no}</a></td>
              <td className="px-2 py-1 [overflow-wrap:anywhere]">{x.sup}</td><td className="px-2 py-1 text-right num">{fmtQ(x.qty)} {u0}</td>{mgr && <><td className="px-2 py-1 text-right num" data-testid="ng-n">{x.g ? <span title={buyTxt(x.g)}>{cf(buyNum(x.g).n)}</span> : '—'}{up(i)}{x.unit && x.unit !== u0 && !!x.price && <span className="block text-[11px] text-muted whitespace-nowrap">HĐ {cf(x.price)}/{x.unit}</span>}</td>
                <td className="px-2 py-1 text-right num" data-testid="ng-v">{x.g ? cf(buyNum(x.g).v) : '—'}{x.g?.w && <span className="block text-[11px] text-muted">{x.g.w}</span>}</td></>}
              <td className="px-2 py-1 num whitespace-nowrap">{x.lot}</td></tr>)}</tbody></table></div>
          <div className="sm:hidden flex flex-col gap-1.5" data-testid="ng-cards">{r.rows.map((x, i) => <button key={x.no + i} type="button" data-no={x.no} className={`text-left rounded-lg border border-line p-2 text-[12.5px] min-h-11 ${h?.no === x.no ? 'gx-chg' : ''}`} onClick={() => { setQ(x.lot.split('·')[0]); void load(x.lot); }}>
            <span className="flex justify-between gap-2"><span>{dd(x.d)} · {x.no}</span><span className="num">{fmtQ(x.qty)} {u0}</span></span>
            <span className="block text-muted [overflow-wrap:anywhere]">{x.sup} · {x.lot}</span>
            {mgr && x.g && <span className="block num [overflow-wrap:anywhere]" data-testid="ng-buy">{buyTxt(x.g)} / {u0}{up(i)}</span>}</button>)}</div></>}</>}
    </div>
  </Modal>;
}
