/* POS đợt 3 · Đ3-2 bán theo dải (DUYỆT WIREFRAME POS đợt 24/10, pos.html bandOpen): gõ mã dải trùng nhiều loại / loại đã hết → hộp chọn nhanh.
   Chữ đầu chọn loại (T Trơn · R Răng), 1 / 2 lấy số gần còn hàng cùng nhánh, Esc huỷ. */
import { settings } from '../data/mock';
import { bandKey, bandNear, type Hit } from '../lib/band';
import { fmt, groupPrice } from '../lib/pricing';
import { soIdx } from '../lib/khung';
import { vn, vparts } from '../lib/variant';
import { Modal } from '../ui/Modal';

export function BandModal({ hits, qty, g, onPick, onClose }: { hits: Hit[]; qty: number; g: string; onPick: (h: Hit) => void; onClose: () => void }) {
  const st = (h: Hit) => h.p.variants!.stock[h.k] ?? 0, pre = !!hits[0]?.pre; /* O-1: chỉ khớp đầu số → không phím chữ, không số gần */
  const near = pre ? [] : hits.filter((h) => !(st(h) > 0)).flatMap((h) => bandNear(h.p, h.k).map((k) => ({ p: h.p, k })));
  const nl = (h: Hit) => { const ps = vparts(h.k), si = soIdx(h.p); return ps.filter((_, j) => j !== si).join(' ') + ps[si]; };
  const key = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const h = /^[a-z]$/i.test(e.key) && !pre ? hits.find((x) => hits.length > 1 && bandKey(hits, x) === e.key.toUpperCase() && (st(x) > 0 || settings.allowNegative))
      : /^[1-9]$/.test(e.key) ? near[+e.key - 1] : undefined;
    if (h) { e.preventDefault(); onPick(h); }
  };
  const first = hits.findIndex((h) => st(h) > 0);
  return (
    <Modal size="sm" title={`Chọn loại · ${String(qty).replace('.', ',')} ${hits[0].p.saleUnit}`} onClose={onClose}>
      <div onKeyDown={key} data-testid="band">
        {pre && <div className="alert warn !block mb-2" data-testid="band-pre">Chưa có số đúng · {hits.length} loại có số bắt đầu bằng số đã gõ. Gõ đủ số ở ô tìm để chọn thẳng.</div>}
        {hits.map((h, i) => { const k = hits.length > 1 && !pre ? bandKey(hits, h) : '', s = st(h);
          return <div key={h.p.id + h.k} className="flex items-center gap-2 mb-1.5">
            <button className={`btn ${s > 0 ? 'pri' : ''}`} data-testid="band-pick" data-key={k} autoFocus={i === (first < 0 ? -1 : first)} disabled={!(s > 0) && !settings.allowNegative} onClick={() => onPick(h)}>
              {k && <kbd>{k}</kbd>}{h.p.name} {vn(h.p, h.k)}</button>
            <span className="text-[12px] text-muted num">{fmt(groupPrice(h.p, h.k, g, 1).price)}đ · {s > 0 ? 'tồn ' + s : <><b className="text-warning">hết</b>{settings.allowNegative && ' (bán âm)'}</>}</span>
          </div>; })}
        {near.length > 0 && <div className="alert warn !block mt-2" data-testid="band-near"><b>Số gần còn hàng:</b>{' '}
          {near.map((x, i) => <button key={x.k} className="btn sm mr-1" data-near={i + 1} autoFocus={first < 0 && !i} onClick={() => onPick(x)}><kbd>{i + 1}</kbd>{nl(x)} ({st(x)})</button>)}</div>}
        <p className="text-[11.5px] text-muted mt-2 mb-0">{hits.length > 1 && !pre && `Gõ chữ đầu để chọn (${hits.map((x) => bandKey(hits, x) + ' ' + vparts(x.k)[0]).join(' · ')})`}
          {near.length > 0 && `${hits.length > 1 ? ' · ' : ''}gõ ${near.map((_, i) => i + 1).join(' / ')} lấy số gần`} · Esc huỷ</p>
      </div>
    </Modal>
  );
}
