/* PSD-1 W4 ("đồng ý" 2026-12-05, wireframe psd-1.html, 6a bắt buộc): Đối chiếu soạn — quét mã phiếu soạn ở POS (hoặc nút "Đối chiếu soạn" trên giỏ) → khung này.
   Đã soạn bắt đầu trống ("chưa đối chiếu") · quét mã hàng +1 (mã thùng +1 thùng) · gõ số · "Đủ" · "Khớp hết". Màu + chữ: ✓ Đủ / Thiếu n / Dư n.
   Dòng lệch chọn: Sửa đơn theo soạn (SL bill = đã soạn; 0 → bỏ dòng) · Giữ đơn, soạn bổ sung (bill vẫn chờ, in phiếu bổ sung) · Lấy sau phần thiếu (hộp Lấy sau / Giao sau).
   THANH TOÁN chỉ bật khi mọi dòng xong; "Để sau" giữ kết quả trên bill. Giỏ đổi sau khi đối chiếu → đối chiếu lại (lib/chk sig). */
import { sure } from '../ui/Sure';
import { useState } from 'react';
import { byId, products } from '../data/mock';
import { findBar, noOf } from '../lib/bars';
import { chkLeft, HOWS, rowSt, sigOf, type Chk, type ChkHow } from '../lib/chk';
import { unitOf } from '../lib/pricing';
import type { Line } from '../lib/types';
import { fullName } from '../lib/variant';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { usePos } from './usePos';

const q3 = (n: number) => String(Math.round(n * 1000) / 1000).replace('.', ',');
/* mã quét → hàng · loại · đơn vị (mã vạch, Mã số hàng / loại, Mã SP) */
function hitOf(c: string) {
  const C = c.trim().toUpperCase(); if (!C) return null;
  const b = findBar(products, c.trim()); if (b) return { pid: b.p.id, k: b.k, u: b.u as string | undefined };
  for (const p of products) {
    if (p.no === C || p.code === C) return { pid: p.id, k: null, u: undefined };
    const k = Object.keys(p.variants?.stock ?? {}).find((x) => noOf(p, x) === C); if (k) return { pid: p.id, k, u: undefined };
  }
  return null;
}

export function ChkModal({ onClose, onPay, onPick, onLater }: { onClose: () => void; onPay: () => void; onPick: () => void; onLater: (now: number[]) => void }) {
  const pos = usePos(), b = pos.bill;
  const [c, setC] = useState<Chk>(() => ({ q: { ...b.chk?.q }, how: { ...b.chk?.how } }));
  const [scan, setScan] = useState(''), [ask, setAsk] = useState<{ pid: string; k: string | null; u?: string } | null>(null), [msg, setMsg] = useState('');
  const setQ = (l: Line, v: number | null) => setC((x) => { const q = { ...x.q }; if (v == null) delete q[l.key]; else q[l.key] = Math.max(0, v); return { ...x, q }; });
  const setHow = (l: Line, h: ChkHow | '') => setC((x) => { const how = { ...x.how }; if (h) how[l.key] = h; else delete how[l.key]; return { ...x, how }; });
  const left = chkLeft(b, c), n = b.lines.length, ok = n - left;
  const doScan = () => {
    const h = hitOf(scan); setScan('');
    if (!h) { setMsg(`Không tìm thấy mã "${scan.trim()}"`); return; }
    const ls = b.lines.filter((l) => l.pid === h.pid && (l.vid ?? null) === (h.k ?? null)), l = ls.find((x) => !h.u || x.unit === h.u) ?? ls[0];
    if (!l) { setAsk(h); setMsg(''); return; }
    const p = byId(l.pid), step = h.u ? unitOf(p, h.u, l.vid).f / unitOf(p, l.unit, l.vid).f : 1;
    setQ(l, (c.q[l.key] ?? 0) + step); setMsg(`+${q3(step)} ${l.unit} · ${fullName(l)}`);
  };
  const save = (x: Chk) => pos.edit((y) => { y.chk = x; });
  const later = () => { save(c); onClose(); };
  const done = async () => {
    if (left) return;
    const giu = b.lines.some((l) => rowSt(l, c).k !== 'du' && c.how[l.key] === 'giu'), sau = b.lines.some((l) => rowSt(l, c).k === 'thieu' && c.how[l.key] === 'sau');
    if (giu) { save({ ...c, ok: false }); onClose(); pos.toast('Giữ đơn: in phiếu soạn bổ sung phần thiếu, soạn xong đối chiếu lại'); onPick(); return; }
    const drop = b.lines.filter((l) => rowSt(l, c).k !== 'du' && c.how[l.key] === 'sua' && !c.q[l.key]);
    if (drop.length && !await sure(`Bỏ ${drop.length} dòng soạn 0 khỏi bill?`, { d: drop.map(fullName).join(', '), ok: `Bỏ ${drop.length} dòng`, no: 'Xem lại' })) return;
    const now = b.lines.map((l) => (rowSt(l, c).k === 'thieu' && c.how[l.key] === 'sau' ? c.q[l.key] : l.qty));
    pos.edit((y) => {
      y.lines = y.lines.flatMap((l) => { const s = rowSt(l, c); if (s.k === 'du' || c.how[l.key] !== 'sua') return [l]; const v = c.q[l.key] ?? 0; return v > 0 ? [{ ...l, qty: v }] : []; });
      y.chk = { ...c, ok: true, sig: sigOf(y) };
    });
    onClose();
    if (sau) onLater(now); else onPay();
  };
  return (
    <Modal size="lg" title={`Đối chiếu soạn · ${b.psn ?? ''} · Bill B${b.no}`} onClose={later}
      footer={<><button className="btn" id="ck-later" onClick={later}>Để sau</button>
        <button className="btn pri xl flex-1 sm:flex-none" id="ck-go" disabled={left > 0} aria-disabled={left > 0} onClick={done}>{left ? `THANH TOÁN (còn ${left} dòng)` : b.lines.some((l) => rowSt(l, c).k !== 'du' && c.how[l.key] === 'giu') ? 'LƯU · IN SOẠN BỔ SUNG' : 'THANH TOÁN'}</button></>}>
      <div className="flex flex-col gap-2 text-[12.5px]" data-testid="ck">
        <div className="flex flex-wrap items-center gap-2"><span className="tag solid" data-testid="ck-n">Đã đối chiếu {ok}/{n} dòng</span>
          <span className="flex-1 min-w-[80px] h-2 rounded bg-surface-2 overflow-hidden" aria-hidden="true"><i className="block h-full bg-success" style={{ width: `${n ? (ok * 100) / n : 0}%` }} /></span>
          <button type="button" className="btn sm max-sm:min-h-11" id="ck-all" onClick={() => setC((x) => ({ ...x, q: Object.fromEntries(b.lines.map((l) => [l.key, l.qty])) }))}>Khớp hết</button></div>
        <input className="fld max-sm:!h-11" id="ck-scan" autoFocus autoComplete="off" aria-label="Quét mã hàng đã soạn" placeholder="Quét mã hàng: +1 dòng đó (mã thùng: +1 thùng)" value={scan}
          onChange={(e) => setScan(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); doScan(); } }} />
        {msg && <span className="text-muted" role="status" data-testid="ck-msg">{msg}</span>}
        {ask && <div className="alert warn !flex flex-wrap items-center gap-2" role="alert" data-testid="ck-ask">Quét <b>{byId(ask.pid)?.name}</b>: không có trong đơn.
          <button type="button" className="btn sm max-sm:min-h-11" id="ck-add" onClick={() => { const p = byId(ask.pid); pos.addLine(ask.pid, ask.k, ask.u ?? p.saleUnit, 1); setAsk(null); setMsg('Đã thêm vào bill — đếm dòng mới ở dưới'); }}>Thêm vào bill</button>
          <button type="button" className="btn sm max-sm:min-h-11" onClick={() => setAsk(null)}>Bỏ qua</button></div>}
        <div className="flex flex-col border-t border-line">{b.lines.map((l) => { const s = rowSt(l, c), v = c.q[l.key];
          return <div key={l.key} data-ck={l.key} data-st={s.k} className={`grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_64px_88px_minmax(0,auto)] items-center gap-x-2 gap-y-1 py-1.5 border-b border-line ${s.k === 'du' ? 'bg-success/10' : s.k === 'chua' ? '' : 'bg-warning/15'}`}>
            <span className="min-w-0 [overflow-wrap:anywhere] px-1">{fullName(l)}<span className="block text-[11px] text-muted">{noOf(byId(l.pid), l.vid)}</span></span>
            <span className="text-right num whitespace-nowrap">Đặt <b>{q3(l.qty)}</b> {l.unit}</span>
            <NumInput id={'ck-q-' + l.key} className="fld !h-9 max-sm:!h-11 !w-20 text-right num" aria-label={'Đã soạn ' + fullName(l)} placeholder="0" value={v ?? null} live={(x) => setQ(l, x)} onCommit={(x) => setQ(l, x)} />
            <span className="flex flex-wrap items-center gap-1 justify-end">
              {s.k === 'chua' ? <><button type="button" className="btn sm max-sm:min-h-11" data-ck-du={l.key} onClick={() => setQ(l, l.qty)}>Đủ</button><span className="text-muted">chưa đối chiếu</span></>
                : s.k === 'du' ? <span className="tag" data-testid="ck-du">✓ Đủ</span>
                  : <><span className="tag solid">{s.k === 'thieu' ? 'Thiếu' : 'Dư'} {q3(Math.abs(s.d))}</span>
                    <select className="fld !h-9 max-sm:!h-11 !w-auto" aria-label={'Xử lý dòng lệch ' + fullName(l)} data-ck-how={l.key} value={c.how[l.key] ?? ''} onChange={(e) => setHow(l, e.target.value as ChkHow | '')}>
                      <option value="">Chọn cách xử lý…</option>{HOWS.filter(([k]) => s.k === 'thieu' || k !== 'sau').map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></>}
            </span></div>; })}</div>
        <p className="m-0 text-[11.5px] text-muted">Bắt buộc trước Thanh toán khi bill đã in phiếu soạn. "Để sau" giữ kết quả; giỏ đổi thì đối chiếu lại.</p>
      </div>
    </Modal>
  );
}
