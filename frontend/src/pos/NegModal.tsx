import { Lock, Scale, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { byId } from '../data/mock';
import { calc, costOf, floorOf, fmt, groupOf, r100, support, unitOf } from '../lib/pricing';
import type { Line } from '../lib/types';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { lineName, usePos } from './usePos';

/* NEG-01/04/06/07: thương lượng giá ngay trên POS, giá chốt áp thẳng vào dòng giỏ (qua onApply: dưới sàn thì hỏi PIN) */
export function NegModal({ pid, onClose, onApply }: { pid: string; onClose: () => void; onApply: (l: Line, v: number) => void }) {
  const pos = usePos(), b = pos.bill, g = groupOf(b);
  const [key, setKey] = useState(() => b.lines.find((l) => l.pid === pid)?.key);
  const [v, setV] = useState<number | null>(null);
  const l = b.lines.find((x) => x.key === key);
  if (!l) return null;

  const p = byId(l.pid), u = unitOf(p, l.unit, l.vid);
  const list = calc({ ...l, override: null }, g).unitPrice, floorU = Math.round(floorOf(p, l.vid) * u.f), costU = costOf(p, l.vid) * u.f;
  const pk = l.unit === p.units[0].n ? p.units.find((x) => x.fixed && x.f > 1) : undefined; /* NEG-04 */
  const marks: [string, number][] = [['Niêm yết', list], ['−2%', r100(list * 0.98)], ['−5%', r100(list * 0.95)], ['−10%', r100(list * 0.9)]];
  if (pos.canCost) marks.push(['Giá sàn', floorU]); /* INF-02: giá sàn chỉ Người nhà/Chủ thấy */
  /* PMM-05: thêm mốc giá gần nhất của khách + giá gợi ý giữ tỷ suất */
  const sp = support(b.cust, l, g);
  if (pos.canCost && sp.sug) marks.unshift(['Giữ tỷ suất', sp.sug]);
  if (sp.t) marks.unshift(['Gần nhất KH', sp.t.p]);
  const low = v != null && v < floorU;
  const pct = (x: number) => (x ? Math.round(((x - costU) * 100) / x) : 0);

  return (
    <Modal ce size="md" title={<span className="inline-flex items-center gap-2"><Scale className="size-4" />Thương lượng giá</span>} onClose={onClose}
      footer={<>
        {pk && <button className="btn" title="NEG-04: ép đơn giá lẻ về mức chia đều từ giá gói" onClick={() => setV(Math.round(pk.fixed! / pk.f))}>Ép đơn giá lẻ = {fmt(Math.round(pk.fixed! / pk.f))}</button>}
        <button className="btn" onClick={onClose}>Huỷ</button>
        <button className="btn pri xl" disabled={v == null} onClick={() => { onClose(); onApply(l, v!); }}>ÁP GIÁ VÀO DÒNG</button>
      </>}>
      <label className="lbl" htmlFor="ng-line">Dòng giỏ</label>
      <select id="ng-line" className="fld" value={l.key} onChange={(e) => { setKey(+e.target.value); setV(null); }}>
        {b.lines.map((y, i) => <option key={y.key} value={y.key}>{i + 1}. {lineName(y)} · {y.qty} {y.unit} · {fmt(calc(y, g).unitPrice)}đ{y.override != null ? ' (đã sửa)' : ''}</option>)}
      </select>

      <div className="grid gap-3 sm:grid-cols-2 mt-3">
        <div className="flex flex-col gap-2">
          <div className="rounded-lg border border-line p-2.5">
            <b>{lineName(l)}</b> · {l.qty} {l.unit} · nhóm <b>{g}</b><br />
            Giá niêm yết <b className="num">{fmt(list)}đ/{l.unit}</b> → <span className="num">{fmt(list * l.qty)}đ</span><br />
            {pos.canCost ? <>Giá sàn <b className="num">{fmt(floorU)}đ/{l.unit}</b></> : <span className="text-[11.5px] text-muted">Giá sàn: ẩn · dưới mức này sẽ cần PIN duyệt</span>}
          </div>
          {pos.canCost
            ? <div className="costbox num">Vốn <b>{fmt(costU)}</b>/{l.unit} · lãi niêm yết <b>{fmt(list - costU)} ({pct(list)}%)</b> · lãi ở giá sàn <b>{fmt(floorU - costU)} ({pct(floorU)}%)</b></div>
            : <div className="costbox inline-flex items-center gap-1.5"><Lock className="size-3.5" />Vốn/lãi chỉ Người nhà/Chủ xem</div>}
        </div>
        <div>
          <span className="lbl">Mốc giá gợi ý</span>
          <div className="grid grid-cols-3 gap-1.5">
            {marks.map(([n, x]) => (
              <button key={n} aria-pressed={v === x} onClick={() => setV(x)}
                className={`btn !h-auto py-1.5 flex-col !gap-0 ${v === x ? 'pri' : ''}`}><span className="text-[11px] opacity-80">{n}</span><b className="num">{fmt(x)}</b></button>
            ))}
          </div>
          <label className="lbl mt-2.5" htmlFor="ng-in">Hoặc nhập đơn giá khách trả (đ/{l.unit})</label>
          <NumInput id="ng-in" money className="fld text-right num touch-in" value={v} live={setV} onCommit={setV} />
        </div>
      </div>

      {v != null && (
        <div className={`mt-3 rounded-lg border p-2.5 ${low ? 'border-danger/45' : 'border-line bg-surface-2'}`} data-testid="neg-result">
          Giá thương lượng <b className="num text-[18px]">{fmt(v)}đ/{l.unit}</b> → <b className="num">{fmt(Math.round(v * l.qty))}đ</b>{' '}
          ({v < list ? 'giảm ' : 'tăng '}<span className="num">{fmt(Math.abs(Math.round((v - list) * l.qty)))}đ</span>)
          {pos.canCost && <><br />Lãi <span className={`num ${v < costU ? 'text-danger font-bold' : ''}`}>{fmt(Math.round((v - costU) * l.qty))}đ ({pct(v)}%){v < costU && ' · BÁN LỖ'}</span></>}
          {low && <div className="flex items-center gap-1.5 text-danger mt-1"><TriangleAlert className="size-4" /><b>Dưới giá sàn</b> · {pos.canCost ? 'bạn là Người nhà/Chủ nên tự duyệt' : 'cần PIN Người nhà/Chủ khi áp'}</div>}
        </div>
      )}
    </Modal>
  );
}
