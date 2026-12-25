/* PSD-1 W2 ("đồng ý" 2026-12-05, wireframe psd-1.html, 3a): một nút, một hộp "Lấy sau / Giao sau" cho mọi khách — thay "Khách lấy sau" (LS-1) và "Lấy một phần / giao sau" (DH-1).
   Gõ SL lấy ngay từng dòng (mặc định 0) · phần còn lại: Khách tự đến lấy / Giao tận nơi · khách lẻ: tên + SĐT bắt buộc.
   Không thêm loại phiếu: lấy ngay 0 + khách tự đến lấy → Thanh toán bật "Khách lấy sau" (tem PG, quét tem như cũ) · còn lại → Đơn đặt giao sau (DH-1, giữ tồn).
   Tiền (Trả đủ / một phần / Thu khi lấy / Ghi nợ) chọn ở bước kế. Khách lẻ đi đường Đơn đặt → máy tạo / tìm hồ sơ khách theo SĐT. */
import { useState } from 'react';
import { customers } from '../data/mock';
import { api, ApiErr, MOCK } from '../lib/api';
import { isOff } from '../lib/off';
import { calc, fmt, groupOf } from '../lib/pricing';
import { custApply } from '../lib/sync';
import type { Customer } from '../lib/types';
import { fullName } from '../lib/variant';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { usePos } from './usePos';

export type LaterInit = { later: number[]; mode: 'ship' | 'pickup' };
const digits = (s: string) => s.replace(/\D/g, '');

export function LaterModal({ now0, onClose, onLay, onSplit }: { now0?: number[] /* PSD-1 W4: Lấy sau phần thiếu — lấy ngay = đã soạn */; onClose: () => void; onLay: () => void; onSplit: (x: LaterInit) => void }) {
  const pos = usePos(), b = pos.bill, g = groupOf(b), walk = b.cust.type === 'walk';
  const [now, setNow] = useState<number[]>(() => b.lines.map((l, i) => Math.min(l.qty, Math.max(0, now0?.[i] ?? 0))));
  const [mode, setMode] = useState<'pickup' | 'ship'>('pickup'), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const allLater = now.every((x) => x === 0), lay = allLater && mode === 'pickup';
  const setN = (i: number, v: number | null) => setNow(now.map((x, j) => (j === i ? Math.min(b.lines[i].qty, Math.max(0, v ?? 0)) : x)));
  const go = async () => {
    if (busy) return;
    if (b.lines.every((l, i) => now[i] >= l.qty)) { setErr('Khách lấy hết ngay: bấm Thanh toán bình thường'); return; }
    /* LS-2 (người dùng 2026-12-16): khách lẻ chỉ cần nhận dạng HOẶC SĐT; giao tận nơi vẫn bắt SĐT (người giao gọi) */
    if (walk && !b.walkName.trim() && !b.walkPhone.trim()) { setErr('Khách lẻ: ghi nhận dạng hoặc SĐT (in lên phiếu / tem)'); document.getElementById('lt-wnm')?.focus(); return; }
    const needPh = walk && !lay && mode === 'ship';
    if (needPh && digits(b.walkPhone).length < 9) { setErr('Giao tận nơi: cần SĐT khách để người giao gọi'); document.getElementById('lt-wph')?.focus(); return; }
    if (lay) { onLay(); return; }
    if (isOff()) { setErr('Đang mất kết nối: Đơn đặt giao sau cần máy chủ. Lấy sau cả giỏ: bấm "Để sau hết" + Khách tự đến lấy. Giao tận nơi ngay: đóng hộp, bấm Giao hàng (F8).'); return; } /* OFF-1 Đợt 4 */
    let c = b.cust;
    if (walk) { /* Đơn đặt cần hồ sơ khách: tìm theo SĐT, chưa có → tạo khách thân thiết (hạn mức 0) */
      const ph = digits(b.walkPhone), hit = ph.length >= 9 ? customers.find((x) => x.type !== 'walk' && digits(x.phone ?? '') === ph) : undefined; /* LS-2: không SĐT → hồ sơ mới theo nhận dạng */
      if (hit) c = hit;
      else {
        setBusy(true);
        try {
          const nc: Customer = { id: 'n' + Date.now().toString(36), name: b.walkName.trim() || b.walkPhone.trim(), type: 'than', member: false, group: 'Lẻ', phone: b.walkPhone.trim(), debt: 0, limit: 0, points: 0, notes: [], billOpts: { oldDebt: false, newDebt: false, curDebt: false, earn: true, curPts: true } };
          if (MOCK) customers.push(nc); else custApply(await api.post<Customer>('sales/customers', nc));
          c = customers[customers.length - 1];
        } catch (e) { setErr('Chưa tạo được hồ sơ khách: ' + (e instanceof ApiErr ? e.message : String(e))); setBusy(false); return; }
      }
      pos.setCust(c); pos.toast(`${hit ? 'Đã chọn' : 'Đã tạo'} hồ sơ khách ${c.name}${c.phone ? ' · ' + c.phone : ' (chưa có SĐT, bổ sung sau ở Khách hàng)'}`);
    }
    onSplit({ later: b.lines.map((l, i) => l.qty - now[i]), mode });
  };
  return (
    <Modal ce size="lg" title={'Lấy sau / Giao sau' + (walk ? '' : ' · ' + b.cust.name)} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn pri xl flex-1 sm:flex-none" id="lt-go" disabled={busy} aria-busy={busy} onClick={() => void go()}>{busy ? 'ĐANG TẠO KHÁCH…' : lay ? 'TIẾP: THANH TOÁN · IN TEM PG' : 'TIẾP: LẬP ĐƠN GIAO SAU'}</button></>}>
      <div className="flex flex-col gap-2 text-[12.5px]" data-testid="lt" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void go(); } }}>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Chọn nhanh"><button type="button" className="btn sm max-sm:min-h-11" id="lt-none" onClick={() => setNow(b.lines.map(() => 0))}>Để sau hết</button></div>
        <div className="overflow-x-auto"><table className="w-full border-collapse min-w-[280px]"><thead><tr className="border-b border-line text-left text-[11.5px] text-muted">
          <th className="font-medium py-1">Hàng</th><th className="font-medium text-right">Mua</th><th className="font-medium text-right">Lấy ngay</th><th className="font-medium text-right">Còn lại</th></tr></thead>
          <tbody>{b.lines.map((l, i) => <tr key={l.key ?? i} className="border-b border-line" data-lt={i}>
            <td className="py-1 pr-1 min-w-0 [overflow-wrap:anywhere]">{fullName(l)}<div className="text-[11px] text-muted num">{fmt(Math.round(calc(l, g).total / l.qty))}/{l.unit}</div></td>
            <td className="text-right num whitespace-nowrap">{l.qty} {l.unit}</td>
            <td className="text-right"><NumInput id={'lt-n-' + i} className="fld !h-8 max-sm:!h-11 !w-16 text-right num" aria-label={'Lấy ngay ' + fullName(l)} value={now[i]} live={(v) => setN(i, v)} onCommit={(v) => setN(i, v)} /></td>
            <td className="text-right num"><b>{l.qty - now[i]}</b></td></tr>)}</tbody></table></div>
        <div className="flex flex-wrap items-center gap-1.5"><b>Phần còn lại:</b><span className="flex flex-wrap gap-1" role="radiogroup" aria-label="Phần còn lại">{([['pickup', 'Khách tự đến lấy'], ['ship', 'Giao tận nơi']] as const).map(([k, n]) =>
          <button key={k} type="button" role="radio" id={'lt-m-' + k} aria-checked={mode === k} className={`btn sm max-sm:min-h-11 ${mode === k ? 'pri' : ''}`} onClick={() => setMode(k)}>{n}</button>)}</span></div>
        {walk && <div className="flex flex-wrap gap-1.5" data-testid="lt-walk">
          <input id="lt-wnm" className="fld !h-9 max-sm:!h-11 flex-[1_1_140px] min-w-0" autoComplete="off" aria-label="Nhận dạng khách (tên, đặc điểm)" placeholder="Nhận dạng: tên, áo xanh, xe tải…" value={b.walkName} onChange={(e) => pos.edit((x) => { x.walkName = e.target.value; })} onBlur={() => pos.edit(phMove)} />
          <input id="lt-wph" className="fld !h-9 max-sm:!h-11 flex-[1_1_140px] min-w-0" inputMode="tel" autoComplete="off" aria-label="SĐT khách" placeholder={mode === 'ship' && !lay ? 'SĐT *' : 'SĐT (tuỳ)'} value={b.walkPhone} onChange={(e) => pos.edit((x) => { x.walkPhone = e.target.value; })} />
          <span className="basis-full text-[11.5px] text-muted">Khách lẻ: ghi nhận dạng hoặc SĐT{lay ? ' (in lên tem PG)' : mode === 'ship' ? ' — giao tận nơi cần SĐT; máy tạo hồ sơ khách để theo dõi đơn' : ' — máy tạo hồ sơ khách để theo dõi đơn'}.</span></div>}
        <p className="m-0 text-muted" data-testid="lt-sum">{lay
          ? <>Cả giỏ để khách đến lấy: lập bill, soạn sẵn, <b className="text-fg">in tem PG</b> dán gói; quét tem ở POS khi khách đến. Tiền: Trả đủ / một phần / Thu khi lấy{walk ? '' : ' / Ghi nợ'} ở bước Thanh toán.</>
          : <>Lập <b className="text-fg">Đơn đặt</b> cả giỏ (giữ tồn phần còn lại){allLater ? '' : ', phần lấy ngay thanh toán liền'}; {mode === 'ship' ? 'giao tận nơi (địa chỉ, ngày giao, vào Giao nhận)' : 'khách tới lấy sau (hẹn ngày)'}. Tiền trả trước = cọc ở bước kế.</>}</p>
        {err && <div className="alert bad" role="alert" data-testid="lt-err">{err}</div>}
      </div>
    </Modal>
  );
}

/* LS-2: gõ toàn số (≥9) vào ô nhận dạng, ô SĐT trống → chuyển sang SĐT */
export const phMove = (x: { walkName: string; walkPhone: string }) => { const v = x.walkName.trim(); if (!x.walkPhone.trim() && /^[\d\s.+-]+$/.test(v) && digits(v).length >= 9) { x.walkPhone = v; x.walkName = ''; } };
