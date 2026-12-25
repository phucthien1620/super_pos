/* DV-16 D7 (dv-16.html W7) "Khách để máy lại": bill đang có vật tư + công (Thêm công · F10) → phiếu Thay vật tư ở Dịch vụ, bill được bỏ (chưa thu tiền nên không huỷ HĐ nào).
   Vật tư giữ đơn giá trên bill (giá đã báo khách), công cộng lại thành tiền công, người làm của dòng công đầu thành người thay. Thay ngay khách đứng chờ: bán như cũ.
   Mở bằng sự kiện 'tv-leave' (Thêm ▾ trên giỏ); máy chủ svc.create kiểm lại (tên + SĐT + tình trạng, vật tư đang bán). */
import { useEffect, useState } from 'react';
import { byId } from '../data/mock';
import { api } from '../lib/api';
import { sendPrint } from '../lib/printq';
import { calc, fmt, groupOf } from '../lib/pricing';
import { nameOf } from '../lib/pur';
import type { Sc } from '../lib/sc';
import type { Bill } from '../lib/types';
import { Modal } from '../ui/Modal';
import { usePos } from './usePos';
import { HenChips, henOut, type HK } from '../svc/HenChips';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
/* dòng chuyển được: hàng thường (không cắt / đong / bộ / khuyến mãi) hoặc công; trả lý do cho dòng không chuyển được */
export const leaveOk = (b: Bill) => b.lines.some((l) => byId(l.pid)?.svc) && !b.mk && !b.ret && !b.src;
const bad = (b: Bill) => b.lines.filter((l) => !byId(l.pid)?.svc && (l.cut || l.pour || l.mk || l.rb || l.mkk || l.kq || l.km || l.ad || l.req)).map((l) => nameOf(l));

export function LeaveHost() {
  const [on, setOn] = useState(false);
  useEffect(() => { const f = () => setOn(true); addEventListener('tv-leave', f); return () => removeEventListener('tv-leave', f); }, []);
  return on ? <LeaveBox onClose={() => setOn(false)} /> : null;
}

function LeaveBox({ onClose }: { onClose: () => void }) {
  const pos = usePos(), b = pos.bill, g = groupOf(b), w0 = b.cust.type === 'walk';
  const tot = (l: Bill['lines'][number]) => calc(l, g).total;
  const sv = b.lines.filter((l) => byId(l.pid)?.svc), vt = b.lines.filter((l) => !byId(l.pid)?.svc), wk = sv.map((l) => l.who?.['']).find((x) => x?.w);
  const cong = sv.reduce((a, l) => a + tot(l), 0), sum = cong + vt.reduce((a, l) => a + tot(l), 0), no = bad(b);
  const [name, setName] = useState(''), [tt, setTt] = useState(''), [hk, setHk] = useState<HK>('mai'), [hd, setHd] = useState(''); /* HEN-1 */
  const [cn, setCn] = useState(w0 ? b.walkName : b.cust.name), [ph, setPh] = useState(w0 ? b.walkPhone : b.cust.phone ?? '');
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy) return;
    const miss = (t: string, id: string) => { setErr(t); document.getElementById(id)?.focus(); };
    if (no.length) return setErr(`Dòng không chuyển được (bỏ khỏi bill hoặc bán riêng): ${no.join(', ')}`);
    if (!name.trim()) return miss('Ghi tên máy khách để lại', 'lv-n');
    if (!tt.trim()) return miss('Ghi tình trạng khi nhận (bằng chứng khi trả)', 'lv-t');
    if (!cn.trim() || !ph.replace(/\D/g, '')) return miss('Nhập tên + SĐT khách (để báo xong, nhắc lấy)', !cn.trim() ? 'lv-cn' : 'lv-ph');
    setBusy(true); setErr('');
    try {
      const lk = vt.map((l) => ({ pid: l.pid, vid: l.vid, unit: l.unit, q: l.qty, gia: Math.round(tot(l) / l.qty) }));
      const s = await api.post<Sc>('svc/sc', { cid: w0 ? '' : b.cust.id, name: cn.trim(), phone: ph.trim(), ...henOut(hk, hd),
        items: [{ name: name.trim(), kind: 'tv', tt: tt.trim(), lk, amts: vt.map(tot), cong, ...(wk ? { who: wk.w, ...(wk.tm ? { tm: wk.tm } : {}) } : {}) }] });
      const { tnHtml, tnMay } = await import('../svc/scPrint');
      if (tnMay() === 'k80') void sendPrint({ html: tnHtml(s), dev: 'k80', title: 'phiếu tiếp nhận ' + s.no, ref: s.no }, pos.toast).then(pos.toast, () => pos.toast(`${s.no}: phiếu tiếp nhận chưa in được · in lại trên phiếu`));
      pos.dropBill(b.id); onClose();
      pos.toast(`${s.no}: khách để máy lại · Thay vật tư ${fmt(sum)}đ (thu khi trả máy) · bill đã chuyển thành phiếu`);
      location.hash = '#/dich-vu?sc=' + s.no;
    } catch (e) { setBusy(false); setErr(msg(e)); }
  };
  return <Modal ce fit size="sm" title="Khách để máy lại · Thay vật tư" onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="lv-ok" disabled={busy} aria-busy={busy} onClick={() => void save()}>LƯU PHIẾU THAY VẬT TƯ <kbd className="max-sm:hidden">Ctrl+Enter</kbd></button></>}>
    <div className="flex flex-col gap-2 text-[12.5px]" data-testid="lv-box" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void save(); } }}>
      {err && <div className="alert bad" role="alert">{err}</div>}
      <div className="rounded-lg border border-line p-2 flex flex-col gap-0.5" data-testid="lv-lines">
        {vt.map((l) => <div key={l.key} className="flex gap-2 min-w-0"><span className="flex-1 min-w-0 break-words">{nameOf(l)} × {l.qty} {l.unit}</span><span className="num whitespace-nowrap">{fmt(tot(l))}</span></div>)}
        {sv.length > 0 && <div className="flex gap-2 min-w-0"><span className="flex-1 min-w-0 break-words">Tiền công ({sv.length} dòng){wk?.n ? ' · ' + wk.n : ''}</span><span className="num whitespace-nowrap">{fmt(cong)}</span></div>}
        <div className="flex gap-2 border-t border-line pt-0.5 font-bold"><span className="flex-1">Khách trả khi lấy</span><span className="num" data-testid="lv-sum">{fmt(sum)}đ</span></div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-0.5 min-w-0">Tên máy *<input id="lv-n" className="fld" autoFocus maxLength={200} placeholder="VD: máy khoan bê tông" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="flex flex-col gap-0.5 min-w-0">Tình trạng khi nhận *<input id="lv-t" className="fld" maxLength={200} placeholder="trầy, móp, đủ / thiếu…" value={tt} onChange={(e) => setTt(e.target.value)} /></label>
        <label className="flex flex-col gap-0.5 min-w-0">Khách *<input id="lv-cn" className="fld" maxLength={80} value={cn} onChange={(e) => setCn(e.target.value)} /></label>
        <label className="flex flex-col gap-0.5 min-w-0">SĐT *<input id="lv-ph" className="fld" inputMode="tel" maxLength={20} value={ph} onChange={(e) => setPh(e.target.value)} /></label>
      </div>
      <HenChips id="lv-hk" k={hk} d={hd} set={(k, d) => { setHk(k); setHd(d); }} />
      <span className="text-[11.5px] text-muted">Bill chưa thu tiền: chuyển thành phiếu, tồn kho trừ và công vào sổ khi trả máy. Ảnh tình trạng chụp trên phiếu ở Dịch vụ.</span>
    </div>
  </Modal>;
}
