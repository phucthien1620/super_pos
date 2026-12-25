/* Thêm khách mới tại POS (DUYỆT WIREFRAME POS bán hàng: pos.html openNewCust) · bước 7a lưu máy chủ.
   Nhân viên ngoài: nhóm giá Lẻ, hạn mức 0 (máy chủ kiểm). SĐT trùng hồ sơ có sẵn: cảnh báo, bấm lần nữa mới tạo.
   Chưa làm: người giới thiệu (cùng phần Người mua hộ / giới thiệu trên POS).
   Lát D: 3 dòng SĐT [Nhãn][Tên người][Số] (nghi trùng xét mọi số); Nợ đầu kỳ (Chủ / Người nhà; Người nhà cần PIN Chủ) = phiếu điều chỉnh không ngày. */
import { Check, Building2, User } from 'lucide-react';
import { useState } from 'react';
import { customers } from '../data/mock';
import { api, ApiErr, MOCK } from '../lib/api';
import { isOff } from '../lib/off';
import { offJob } from '../lib/offq';
import { useSession } from '../auth/Auth';
import { GRA } from '../lib/items';
import { fmt } from '../lib/pricing';
import { custApply } from '../lib/sync';
import type { Customer } from '../lib/types';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { usePos } from './usePos';
import { PinModal } from './Modals';
import { PhonesEd } from '../ui/PhonesEd';
import { phoneDup, withPhones, type Phone } from '../lib/party';

const digits = (s: string) => s.replace(/\D/g, '');
const OPTS = { oldDebt: false, newDebt: false, curDebt: false, earn: true, curPts: true };

/* DT-1: pre = điền sẵn (Đối tác › Khách mới / tạo hồ sơ từ SĐT khách lẻ của HĐ); onMade = không gắn vào bill, trả hồ sơ cho màn gọi */
export function CustNewModal({ onClose, pre, onMade }: { onClose: () => void; pre?: { name: string; phone: string }; onMade?: (c: Customer) => void }) {
  const pos = usePos(), off = isOff() && !onMade, me = useSession().me, mgr = pos.canCost && !off /* OFF-1 Đợt 4: mất kết nối → nhóm Lẻ, hạn mức 0, không nợ đầu kỳ */, gs = GRA(), b = pos.bill, w = b.cust.type === 'walk';
  /* B5: khách mua nhanh đã gõ tên / SĐT → "lưu thành khách thân thiết" điền sẵn */
  const [f, setF] = useState({ name: pre ? pre.name : w ? b.walkName : '', nick: '', kind: 'cn' as 'cn' | 'tc', group: 'Lẻ', limit: 0, member: false, addr: '', fee: 0, d0: 0 });
  const [ps, setPs0] = useState<Phone[]>([{ n: pre ? pre.phone : w ? b.walkPhone : '', lb: 'Chính' }]);
  const [err, setErr] = useState(''), [dupOk, setDupOk] = useState(false), [busy, setBusy] = useState(false), [appr, setAppr] = useState<string>(), [pin, setPin] = useState(false);
  const set = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setErr(''); if ('d0' in x) setAppr(undefined); };
  const setPs = (x: Phone[]) => { setPs0(x); setErr(''); setDupOk(false); };
  const p0 = ps.find((p) => digits(p.n))?.n.trim() ?? '', ph = digits(p0);
  /* nghi trùng: số nào trong 3 số trùng (9 số cuối) hồ sơ có sẵn */
  const dup = ps.map((p) => (digits(p.n).length >= 6 ? phoneDup(customers, p.n) ?? customers.find((c) => digits(c.phone).length >= 6 && digits(c.phone).slice(-9) === digits(p.n).slice(-9)) : undefined)).find(Boolean);
  const save = async () => {
    if (!f.name.trim() && !ph) return setErr('Cần ít nhất tên hoặc SĐT.');
    if (dup && off) return setErr(`SĐT trùng "${dup.name}". Đang mất kết nối nên không tạo hồ sơ trùng số: chọn khách "${dup.name}" ở ô khách.`);
    if (dup && !dupOk) { setDupOk(true); return setErr(`SĐT có vẻ trùng "${dup.name}". Bấm "VẪN TẠO" nếu đúng là khách khác.`); }
    if (mgr && f.d0 && pos.role !== 'chu' && !appr) { setPin(true); return; }
    const c: Customer = withPhones({
      id: 'n' + Date.now().toString(36), name: f.name.trim() || 'Khách · ' + p0, ...(f.nick.trim() ? { nick: f.nick.trim() } : {}), ...(f.kind === 'tc' ? { kind: 'tc' as const } : {}), type: 'than' as const, member: f.member, group: mgr ? f.group : 'Lẻ',
      phone: p0, debt: 0, limit: mgr ? f.limit : 0, points: 0, notes: [], billOpts: OPTS,
      addrs: f.addr.trim() ? [{ addr: f.addr.trim(), recv: f.name.trim(), phone: p0, fee: f.fee, last: new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) }] : [],
    }, ps);
    let made = c;
    const d0 = mgr ? f.d0 : 0;
    if (off && me) { /* mã khách = số tạm; gửi bù trùng SĐT hồ sơ có sẵn thì máy chủ gắn vào hồ sơ đó */
      setBusy(true);
      try { const q = await offJob('khach', me, (tam) => { c.id = tam; return { body: c as unknown as Record<string, unknown>, cust: c.name }; }); made = customers.find((x) => x.id === q.tam) ?? c; }
      catch (e) { setBusy(false); return setErr('Chưa lưu được trên máy: ' + (e instanceof Error ? e.message : String(e))); }
    } else if (MOCK) { if (d0) { c.debt = d0; c.adjs = [{ no: 'DCK000001', d: null, amt: d0, why: 'Nợ đầu kỳ', by: pos.role === 'chu' ? 'Chủ' : 'Người nhà' }]; } customers.push(c); }
    else {
      setBusy(true);
      try { made = await api.post<Customer>('sales/customers', { ...c, ...(dup ? { dupOk: true } : {}), ...(d0 ? { d0, d0Appr: appr } : {}) }); custApply(made); made = customers.find((x) => x.id === made.id)!; }
      catch (e) { setBusy(false); if (e instanceof ApiErr && e.code === 'need_approval') setAppr(undefined); return setErr(e instanceof ApiErr ? e.message : String(e)); }
    }
    if (c.addrs!.length) pos.rememberAddr(made.id, c.addrs![0]);
    if (onMade) { onMade(made); pos.toast('Đã tạo hồ sơ ' + made.name); return; }
    pos.setCust(made); onClose();
    pos.toast(`Đã tạo khách thân thiết: ${made.name}${c.addrs!.length ? ' · đã nhớ địa chỉ' : ''}`);
  };
  const lbl = 'text-[12px] text-muted block mb-0.5';
  return (
    <Modal ce size="md" title="Thêm khách thân thiết (lưu hồ sơ)" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" disabled={busy} aria-busy={busy} onClick={save} data-testid="nc-save">{busy ? 'ĐANG LƯU…' : dupOk ? 'VẪN TẠO' : 'TẠO VÀ CHỌN KHÁCH'}</button></>}>
      {/* bố cục thẳng hàng: nhãn một dòng, mỗi hàng ô cùng cao; SĐT một lưới chung */}
      <div className="flex flex-col gap-2.5" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); save(); } }}>
        <div><label className={lbl} htmlFor="nc-n">Tên khách</label><input id="nc-n" className="fld" autoFocus placeholder="VD: Anh Hải – chủ thầu" value={f.name} onChange={(e) => set({ name: e.target.value })} /></div>
        {/* KHG-1: Cá nhân / Tổ chức + tên gợi nhớ; tên đơn vị, MST, địa chỉ đơn vị điền sau ở hồ sơ */}
        <div className="grid gap-2 grid-cols-[auto_minmax(0,1fr)] max-sm:grid-cols-1 items-end">
          <div className="inline-flex rounded-lg border border-line overflow-hidden self-end" role="group" aria-label="Loại khách" data-testid="nc-kind">
            {([['cn', 'Cá nhân', User], ['tc', 'Tổ chức', Building2]] as const).map(([k, n, I]) => <button key={k} type="button" data-v={k} aria-pressed={f.kind === k}
              className={`inline-flex items-center gap-1.5 min-h-10 px-3 text-[13px] cursor-pointer border-r border-line last:border-r-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${f.kind === k ? 'bg-fg text-bg font-bold' : 'bg-surface'}`}
              onClick={() => set({ kind: k })}><I className="size-4" aria-hidden />{n}</button>)}</div>
          <div><label className={lbl} htmlFor="nc-nick">Tên gợi nhớ <span className="text-[11px]">· không in</span></label><input id="nc-nick" className="fld" maxLength={40} placeholder="VD: Ba xe ben" value={f.nick} onChange={(e) => set({ nick: e.target.value })} /></div>
        </div>
        <div><span className={lbl}>SĐT <span className="text-[11px]">· tối đa 3 · nhãn gõ tự do · tên người giữ số tuỳ chọn</span></span><PhonesEd pre="nc" value={ps} onChange={setPs} /></div>
        <div className={`grid gap-2 grid-cols-2 ${mgr ? 'sm:grid-cols-3' : ''}`}>
          <div><label className={lbl} htmlFor="nc-g">Nhóm giá</label>
            <select id="nc-g" className="fld" disabled={!mgr} value={mgr ? f.group : 'Lẻ'} onChange={(e) => set({ group: e.target.value })}>{gs.map((g) => <option key={g}>{g}</option>)}</select></div>
          <div><label className={lbl} htmlFor="nc-lim">Hạn mức nợ (đ)</label>
            <NumInput id="nc-lim" money className="fld text-right num" disabled={!mgr} value={mgr ? f.limit : 0} onCommit={(v) => set({ limit: v ?? 0 })} /></div>
          {mgr && <div className="col-span-2 sm:col-span-1"><label className={lbl} htmlFor="nc-d0" title="Nợ cũ trước khi dùng máy">Nợ đầu kỳ (đ)</label>
            <input id="nc-d0" className="fld text-right num" inputMode="numeric" placeholder="0" value={f.d0 ? fmt(f.d0) : ''} onChange={(e) => set({ d0: Number(e.target.value.replace(/\D/g, '')) || 0 })} /></div>}
        </div>
        {mgr && pos.role !== 'chu' && f.d0 > 0 && <span className="text-[11.5px] text-muted" data-testid="nc-pin">Nợ đầu kỳ: Người nhà cần PIN Chủ {appr ? <b><Check className="inline size-3.5 align-[-2px]" aria-hidden /> đã duyệt</b> : <button className="btn sm" onClick={() => setPin(true)}>Nhập PIN Chủ</button>}</span>}
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.member} onChange={(e) => set({ member: e.target.checked })} /> Khách thành viên (tích điểm)</label>
        <div><span className={lbl}>Địa chỉ giao hàng đầu tiên <span className="text-[11px]">· tuỳ chọn, sẽ được nhớ</span></span>
          <div className="grid gap-2 grid-cols-[minmax(0,1fr)_120px] sm:grid-cols-[minmax(0,1fr)_200px]"><input className="fld" aria-label="Địa chỉ giao" placeholder="Địa chỉ" value={f.addr} onChange={(e) => set({ addr: e.target.value })} />
            <NumInput money className="fld text-right num" aria-label="Phí giao thương lượng" placeholder="Phí giao (đ)" value={f.fee || null} onCommit={(v) => set({ fee: v ?? 0 })} /></div></div>
      </div>
      {off && <p className="alert warn !block text-[12px] mb-0 mt-2" data-testid="nc-off">Đang mất kết nối: hồ sơ lưu trên máy, có mạng tự gửi lên. Khách mới chưa ghi nợ được. SĐT trùng hồ sơ có sẵn thì máy chủ gắn vào hồ sơ đó.</p>}
      <p className="text-[11.5px] text-muted mb-0 mt-2">Hạn mức nợ 0 = muốn ghi nợ phải có PIN Người nhà / Chủ.{mgr ? ' Nợ đầu kỳ = nợ cũ trước khi dùng máy.' : ' Nhóm giá, hạn mức: Người nhà / Chủ nhập.'} Tạo xong tự chọn làm khách của bill.</p>
      {pin && <PinModal msg={`Nợ đầu kỳ ${fmt(f.d0)}đ cho khách mới: cần Chủ duyệt`} onOk={(tok) => setAppr(tok ?? 'mock')} onClose={() => setPin(false)} />}
      {(err || dup) && <p className={`text-xs mt-1 mb-0 ${err ? 'text-danger' : 'text-muted'}`} role="alert" data-testid="nc-err">{err || `SĐT trùng hồ sơ "${dup!.name}"?`}</p>}
    </Modal>
  );
}
