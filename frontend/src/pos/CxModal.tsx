/* HD-DK1 (DUYỆT WIREFRAME hd-dk1.html 2026-12-12): đổi khách của HĐ đã bán — chọn khách có hồ sơ + lý do; nợ còn của HĐ + điểm chuyển sổ (máy chủ),
   giá đã bán giữ nguyên. Máy chủ chặn HĐ đã đổi / trả, dùng điểm / phiếu, từ báo giá / đơn đặt, mua hộ / giới thiệu, nợ đã thu một phần → hiện lý do + cách làm. */
import { useMemo, useState } from 'react';
import { CName } from '../ui/CName';
import { customers } from '../data/mock';
import { api, ApiErr } from '../lib/api';
import { phoneText, custKey } from '../lib/party';
import { fmt } from '../lib/pricing';
import { match } from '../lib/search';
import { custPull, type Sales } from '../lib/sync';
import type { Customer, Invoice } from '../lib/types';
import { Modal } from '../ui/Modal';
import { usePos } from './usePos';

const WALK = { id: 'walk', name: 'Khách mua nhanh', group: 'Lẻ', member: false, phone: '', debt: 0, type: 'walk' } as unknown as Customer;

export function CxModal({ h, onClose }: { h: Invoice; onClose: () => void }) {
  const pos = usePos();
  const [q, setQ] = useState(''), [act, setAct] = useState(0), [nc, setNc] = useState<Customer | null>(null), [why, setWhy] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  /* CX-2 ("duyệt CX-2 code thẳng" 2026-12-15): HĐ của khách có hồ sơ → lựa chọn đầu "Khách mua nhanh" (tên / SĐT tuỳ chọn); HĐ có ghi nợ: chặn */
  const [wn, setWn] = useState(''), [wp, setWp] = useState('');
  const all = useMemo(() => [...(h.cid !== 'walk' && match(q, 'khách mua nhanh khách lẻ') ? [WALK] : []),
    ...customers.filter((c) => c.type !== 'walk' && c.id !== h.cid && match(q, `${custKey(c)} ${phoneText(c)}`))], [q, h.cid]);
  const list = all.slice(0, 30), ac = Math.min(act, Math.max(0, list.length - 1));
  const owe = /Ghi nợ ([\d.]+)/.exec(h.pay)?.[1] ?? '0', grp = nc && nc.group !== h.group, wk = nc?.id === 'walk', wBad = wk && owe !== '0';
  const pick = (c: Customer) => { setNc(c); setErr(''); setTimeout(() => document.getElementById(c.id === 'walk' ? 'cx-wn' : 'cx-why')?.focus()); };
  const key = (e: React.KeyboardEvent) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) { e.preventDefault(); const n = (ac + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length; setAct(n); document.querySelector(`[data-cx="${n}"]`)?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && list[ac]) { e.preventDefault(); e.stopPropagation(); pick(list[ac]); }
  };
  const save = () => {
    if (!nc || !why.trim() || busy || wBad) return;
    const go = async (appr?: string) => {
      setBusy(true); setErr('');
      try {
        const r = await api.post<Sales>(`sales/invoices/${encodeURIComponent(h.no)}/cust`, { cid: nc.id, why: why.trim(), appr, ...(wk ? { name: wn.trim(), phone: wp.trim() } : {}) });
        pos.liveSales(r.invoices, []);
        void api.get<Customer[]>('sales/customers').then(custPull, () => {});
        pos.toast(`${h.no}: đã đổi khách → ${nc.name}`); onClose();
      } catch (e) {
        if (e instanceof ApiErr && e.code === 'need_approval') pos.guard(`Đổi khách HĐ ${h.no} → ${nc.name}`, (tok) => void go(tok));
        else setErr(e instanceof Error ? e.message : String(e));
        setBusy(false);
      }
    };
    void go();
  };
  return (
    <Modal ce size="sm" title={`Đổi khách · HĐ ${h.no} · ${fmt(h.t?.total ?? h.lines.reduce((s, l) => s + l.total, 0))}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" data-testid="cx-ok" disabled={!nc || !why.trim() || busy || wBad} onClick={save}>ĐỔI KHÁCH</button></>}>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] max-sm:grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[12.5px] m-0 border border-line rounded-lg p-2" data-testid="cx-cmp">
        <dt className="text-muted">Khách</dt><dd className="m-0 [overflow-wrap:anywhere]">{h.name}{h.wph ? ` · ${h.wph}` : ''}</dd><dd className="m-0 max-sm:col-start-2 [overflow-wrap:anywhere]">→ <b>{nc?.name ?? 'chưa chọn'}</b></dd>
        <dt className="text-muted">Nhóm giá</dt><dd className="m-0">{h.group}</dd><dd className="m-0 max-sm:col-start-2">→ {nc?.group ?? '—'}</dd>
        <dt className="text-muted whitespace-nowrap">Nợ của HĐ</dt><dd className="m-0 num">{owe}</dd><dd className="m-0 max-sm:col-start-2 num">→ {wk ? (wBad ? 'không ghi nợ được' : '0') : nc ? owe : '—'}</dd>
        <dt className="text-muted">Điểm</dt><dd className="m-0">{h.cid === 'walk' ? '—' : 'trừ điểm HĐ này'}</dd><dd className="m-0 max-sm:col-start-2">→ {wk ? 'không cộng' : nc ? (nc.member ? 'cộng theo tiền thực trả' : 'không phải thành viên · không cộng') : '—'}</dd>
      </dl>
      {nc ? <div className="flex flex-wrap items-center gap-2 mt-2 text-[12.5px]"><span className="flex-1 min-w-0 [overflow-wrap:anywhere]">Khách mới: <b data-testid="cx-new">{nc.name}</b>{!wk && <> · {nc.phone || '—'}</>}</span>
        <button className="btn sm" onClick={() => { setNc(null); setTimeout(() => document.getElementById('cx-q')?.focus()); }}>Chọn lại</button>
        {wk && <div className="basis-full grid grid-cols-2 max-sm:grid-cols-1 gap-2" data-testid="cx-walk">
          <label className="flex flex-col gap-0.5 min-w-0">Tên (tuỳ chọn)<input id="cx-wn" className="fld" maxLength={60} value={wn} onChange={(e) => setWn(e.target.value)} placeholder="vd: Chú Năm" /></label>
          <label className="flex flex-col gap-0.5 min-w-0">SĐT (tuỳ chọn)<input id="cx-wp" className="fld num" inputMode="tel" maxLength={20} value={wp} onChange={(e) => setWp(e.target.value)} /></label></div>}</div>
        : <>
          <input id="cx-q" className="fld mt-2" autoFocus placeholder="Gõ tên / SĐT khách mới · ↑↓ Enter chọn" aria-label="Tìm khách mới" value={q} onChange={(e) => { setQ(e.target.value); setAct(0); }} onKeyDown={key} />
          <div className="mt-1.5 flex flex-col gap-1 max-h-56 overflow-auto" role="listbox" aria-label="Khách" data-testid="cx-list">
            {list.map((c, i) => <button key={c.id} role="option" aria-selected={i === ac} data-cx={i} onClick={() => pick(c)} onMouseMove={() => setAct(i)}
              className={`text-left p-2 rounded-lg border border-line cursor-pointer min-w-0 min-h-11 ${i === ac ? 'bg-surface-2 outline outline-2 outline-fg' : 'hover:bg-surface-2'}`}>
              <b className="[overflow-wrap:anywhere]"><CName name={c.name} nick={c.nick} org={c.kind === 'tc'} /></b>{c.member && <span className="tag ml-1">Thành viên</span>}
              <span className="block text-[11.5px] text-muted">{c.id === 'walk' ? 'khách lẻ không lưu hồ sơ · không ghi nợ, không tích điểm' : `${c.phone || '—'} · giá ${c.group}${c.debt > 0 ? ` · đang nợ ${fmt(c.debt)}` : ''}`}</span></button>)}
            {!list.length && <p className="text-muted m-0 text-[12.5px]">Không có khách. Khách chưa có hồ sơ: tạo ở Đối tác trước.</p>}
            {all.length > list.length && <p className="text-muted text-[11.5px] m-0">… còn {all.length - list.length} khách · gõ thêm để lọc</p>}
          </div></>}
      <label className="flex flex-col gap-0.5 text-[12.5px] mt-2">Lý do (bắt buộc)<input id="cx-why" className="fld" maxLength={100} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="vd: quên chọn khách"
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }} /></label>
      {wBad && <div className="alert bad mt-2" role="alert" data-testid="cx-wbad"><div>HĐ có ghi nợ <b className="num">{owe}</b>: khách mua nhanh không ghi nợ được. Chọn khách có hồ sơ đúng, hoặc trả hàng HĐ này rồi bán lại.</div></div>}
      {wk && !wBad && <p className="text-[11.5px] text-muted mt-2 mb-0" data-testid="cx-wnote">Điểm tích của HĐ trừ khỏi {h.name} · HĐ không còn trong "Khách từng mua" của {h.name}.</p>}
      {grp && <div className="alert warn mt-2" data-testid="cx-grp"><div>Khách mới ở nhóm giá <b>{nc!.group}</b>: giá đã bán <b>giữ nguyên</b>, không tính lại.</div></div>}
      {err && <div className="alert bad mt-2" role="alert" data-testid="cx-err"><div className="[overflow-wrap:anywhere]">{err}</div></div>}
      {pos.role === 'nv' && <p className="text-[11.5px] text-muted mt-2 mb-0">Nhân viên: bấm Đổi khách → nhập PIN Chủ / Người nhà.</p>}
    </Modal>
  );
}
