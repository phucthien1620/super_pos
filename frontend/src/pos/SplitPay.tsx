/* DH-1 ("đồng ý" 2026-11-28, wireframe dot-1128.html DH-1): lấy một phần / giao sau ngay ở hộp thanh toán — dùng lại Đơn đặt (không thêm loại phiếu).
   Lập Đơn đặt cả giỏ (giữ tồn phần giao), tiền trả bây giờ = cọc; đợt 1 = phần lấy ngay (khách nhận ở quầy) nạp liền vào bill để thanh toán (trừ cọc);
   đợt 2 = phần giao sau (hẹn ngày; giao tận nơi / khách tới lấy). Giao lần sau ở trang Đơn đặt / Giao nhận / Việc cần làm như đơn thường. */
import { useState } from 'react';
import { byId } from '../data/mock';
import { asPart } from '../lib/small';
import { goDoc } from '../lib/go';
import { calc, fmt, groupOf, totals } from '../lib/pricing';
import { fullName } from '../lib/variant';
import { ApiErr, MOCK } from '../lib/api';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { usePos } from './usePos';
import type { LaterInit } from './LaterModal';

const tmr = () => { const d = new Date(Date.now() + 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function SplitPay({ init, onClose, onDone }: { init?: LaterInit /* PSD-1: từ hộp Lấy sau / Giao sau */; onClose: () => void; onDone: (close: boolean) => void }) {
  const pos = usePos(), b = pos.bill, g = groupOf(b), c = b.cust, a0 = c.addrs?.[0];
  const rows = b.lines.map((l) => ({ l, u: Math.round(calc(l, g).total / l.qty) }));
  const [later, setLater] = useState<number[]>(() => rows.map((r, i) => Math.min(r.l.qty, Math.max(0, init?.later[i] ?? 0))));
  const [mode, setMode] = useState<'ship' | 'pickup'>(init?.mode ?? 'ship'), [addr, setAddr] = useState(b.delivery.addr || a0?.addr || ''), [phone, setPhone] = useState(b.delivery.phone || a0?.phone || c.phone || '');
  const [when, setWhen] = useState(tmr()), [fee, setFee] = useState<number | null>(b.delivery.fee || null);
  const t = totals(b), disc = t.disc, sumOf = (k: 'now' | 'later') => rows.reduce((s, r, i) => s + r.u * (k === 'now' ? r.l.qty - later[i] : later[i]), 0);
  const nowA = sumOf('now'), laterA = sumOf('later'), all = nowA + laterA - disc;
  const [pay, setPay] = useState<number | null>(null), [depM, setDepM] = useState('Tiền mặt'), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const paid = pay ?? Math.max(0, nowA - disc), any = later.some((x) => x > 0), allLater = rows.every((r, i) => later[i] >= r.l.qty);
  const set = (f: (r: (typeof rows)[number]) => number) => setLater(rows.map(f));
  const go = async () => {
    if (busy) return;
    if (b.lines.some((l) => l.km)) { setErr('Giỏ có KM: bỏ KM trên dòng trước khi giao sau (KM ở đơn đặt chưa làm)'); return; } /* KM-1 đợt 3 */
    if (c.type === 'walk') { setErr('Khách mua nhanh: chọn / tạo khách (tên + SĐT) để lập đơn giao sau'); return; }
    if (!any) { setErr('Chưa có món giao sau: gõ SL ở cột Giao sau, hoặc thanh toán bình thường'); return; }
    if (!when) { setErr('Chọn ngày hẹn giao'); return; }
    if (mode === 'ship' && (!addr.trim() || !phone.trim())) { setErr('Giao tận nơi: cần địa chỉ và SĐT'); return; }
    if (paid > all) { setErr(`Trả bây giờ quá tổng đơn ${fmt(all)}đ`); return; }
    if (MOCK) { setErr('Lấy một phần / giao sau cần máy chủ (bản thật)'); return; }
    setBusy(true); setErr('');
    try {
      const lines = rows.map(({ l, u }) => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, price: u, ...(l.approved ? { ok: true, appr: l.appr } : {}), ...goDoc(l), ...asPart(byId(l.pid), l, l.qty) }));
      const recv = mode === 'ship' ? { mode, name: c.name, phone: phone.trim(), addr: addr.trim(), when, ...(fee ? { fee, feeBy: 'Khách' as const } : {}) } : { mode, when };
      const r = await pos.docCreate({ uid: `dh1-${b.id}-${Date.now().toString(36)}`, kind: 'order', cid: c.id, lines, free: [], disc: disc ? { ...b.discount } : undefined, recv, note: b.note, pos: true,
        dep: paid, depM, hold: true, remind: 0, b1: 'split', take: rows.map((r, i) => ({ i, qty: r.l.qty - later[i] })) });
      const d = r.doc;
      if (allLater) { pos.dropBill(b.id); pos.toast(`Đã lập ${d.no}: giao sau ${fmt(laterA)}đ${paid ? ` · cọc ${fmt(paid)}đ` : ''} · hẹn ${when.slice(8, 10)}/${when.slice(5, 7)}`); onDone(true); return; }
      pos.loadDoc(d, 1, b.id); /* đợt 1 = phần lấy ngay vào bill mới (trừ cọc), bỏ giỏ cũ */
      pos.toast(`Đã lập ${d.no} (giữ tồn phần giao sau) · thanh toán phần lấy ngay ${fmt(nowA)}đ, trừ cọc`);
      onDone(false); /* hộp Thanh toán mở lại theo bill mới (key = bill) */
    } catch (e) { setErr('Chưa lập được đơn: ' + (e instanceof ApiErr ? e.message : String(e))); setBusy(false); }
  };
  /* còn thu khi giao: cọc trừ bill lấy ngay trước (thiếu thì khách trả thêm ở quầy), phần dư trừ vào lần giao sau */
  const nowD = Math.max(0, nowA - disc), left = Math.max(0, laterA - (nowA > 0 ? 0 : disc) + (mode === 'ship' ? fee ?? 0 : 0) - Math.max(0, paid - nowD));
  return (
    <Modal ce size="lg" title={'Lấy sau / Giao sau · ' + c.name} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Quay lại</button><button className="btn pri xl flex-1 sm:flex-none" data-testid="sp-ok" disabled={busy} aria-busy={busy} onClick={() => void go()}>{busy ? 'ĐANG LẬP…' : allLater ? 'LẬP ĐƠN GIAO SAU' : 'LẬP ĐƠN · THANH TOÁN PHẦN LẤY NGAY'}</button></>}>
      <div className="flex flex-col gap-2 text-[12.5px]" data-testid="sp" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void go(); } }}>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Chọn nhanh">
          <button type="button" className="btn sm" onClick={() => set(() => 0)}>Lấy hết</button>
          <button type="button" className="btn sm" data-testid="sp-all" onClick={() => set((r) => r.l.qty)}>Giao hết</button></div>
        <div className="overflow-x-auto"><table className="w-full border-collapse min-w-[300px]"><thead><tr className="border-b border-line text-left text-[11.5px] text-muted">
          <th className="font-medium py-1">Hàng</th><th className="font-medium text-right">SL</th><th className="font-medium text-right">Lấy ngay</th><th className="font-medium text-right">Giao sau</th></tr></thead>
          <tbody>{rows.map(({ l, u }, i) => <tr key={l.key ?? i} className="border-b border-line" data-sp={i}>
            <td className="py-1 pr-1 min-w-0 [overflow-wrap:anywhere]">{fullName(l)}<div className="text-[11px] text-muted num">{fmt(u)}/{l.unit}</div></td>
            <td className="text-right num whitespace-nowrap">{l.qty} {l.unit}</td>
            <td className="text-right num"><b>{l.qty - later[i]}</b></td>
            <td className="text-right"><NumInput id={'sp-l-' + i} className="fld !h-8 !w-16 text-right num" aria-label={'Giao sau ' + fullName(l)} value={later[i]}
              live={(v) => setLater(later.map((x, j) => (j === i ? Math.min(l.qty, Math.max(0, v ?? 0)) : x)))} onCommit={(v) => setLater(later.map((x, j) => (j === i ? Math.min(l.qty, Math.max(0, v ?? 0)) : x)))} /></td></tr>)}</tbody></table></div>
        <div className="rounded-lg border border-line p-2 flex flex-col gap-1.5">
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Phần giao sau">{([['ship', 'Giao tận nơi'], ['pickup', 'Khách tới lấy sau']] as const).map(([k, n]) =>
            <button key={k} type="button" role="radio" aria-checked={mode === k} className={`btn sm ${mode === k ? 'pri' : ''}`} onClick={() => setMode(k)}>{n}</button>)}</div>
          {mode === 'ship' && <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] max-sm:grid-cols-1 gap-1.5">
            <input id="sp-addr" className="fld" aria-label="Địa chỉ giao" placeholder="Địa chỉ giao *" value={addr} onChange={(e) => setAddr(e.target.value)} />
            <input id="sp-ph" className="fld" inputMode="tel" aria-label="SĐT nhận" placeholder="SĐT *" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>}
          <div className="flex flex-wrap items-center gap-2"><label className="flex items-center gap-1.5">Hẹn ngày<input id="sp-when" type="date" className="fld !h-8 !w-auto" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
            {mode === 'ship' && <label className="flex items-center gap-1.5">Phí giao (khách chịu)<NumInput id="sp-fee" money className="fld !h-8 !w-24 text-right num" value={fee} onCommit={setFee} live={setFee} /></label>}</div>
        </div>
        <div className="rounded-lg border-2 border-line p-2 flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2"><b className="flex-1">Trả bây giờ</b>
            <NumInput id="sp-pay" money className="fld !h-9 !w-32 text-right num" aria-label="Trả bây giờ" value={paid} onCommit={setPay} live={setPay} />
            <select className="fld !h-9 !w-auto" aria-label="Hình thức trả" value={depM} onChange={(e) => setDepM(e.target.value)}><option>Tiền mặt</option><option>Chuyển khoản</option></select></div>
          <div className="flex flex-wrap gap-1"><button type="button" className="btn sm" onClick={() => setPay(all)}>Trả đủ {fmt(all)}</button>{nowA > 0 && <button type="button" className="btn sm" onClick={() => setPay(Math.max(0, nowA - disc))}>Đủ phần lấy ngay {fmt(Math.max(0, nowA - disc))}</button>}</div>
          <p className="m-0 text-muted" data-testid="sp-sum">Máy sẽ lập: <b className="text-fg">Đơn đặt</b> cả giỏ {fmt(all)}đ, cọc {fmt(paid)}đ ({depM.toLowerCase()})
            {nowA > 0 && <> · lần 1 lấy ngay <b className="text-fg">{fmt(nowA)}đ</b> (bill trừ cọc)</>} · lần 2 {mode === 'ship' ? 'giao' : 'khách lấy'} <b className="text-fg">{fmt(laterA)}đ</b> hẹn {when.slice(8, 10)}/{when.slice(5, 7)}
            {' '}→ còn thu khi {mode === 'ship' ? 'giao' : 'lấy'} <b className="text-fg" data-testid="sp-left">{fmt(left)}đ</b>. Hàng giao sau được giữ tồn.</p>
        </div>
        {err && <div className="alert bad" role="alert" data-testid="sp-err">{err}</div>}
      </div>
    </Modal>
  );
}
