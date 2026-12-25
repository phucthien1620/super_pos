/* H8 danh sách mã vạch của hàng (k = '') hoặc một loại (DUYỆT WIREFRAME Hàng hoá 2026-10-11, hang-hoa.html barEdHtml / barAdd; đặt vào hàng "Mã" của Hồ sơ v3):
   mã hãng (quét / gõ + Enter, chọn đơn vị quét ra, bỏ được) · mã tự sinh (chỉ xem, cấp khi lưu).
   H7 + H8 ⋯ › Mã số & mã vạch (hang-hoa.html codeOpen): tiền tố, xem trước; chỉ áp cho mã cấp sau; chỉ Chủ. */
import { X } from 'lucide-react';
import { useState } from 'react';
import { products } from '../data/mock';
import { api, ApiErr, MOCK } from '../lib/api';
import { autoBar, barOk, barOwner, barsOf, codes, noNext, SRCN } from '../lib/bars';
import { vnE } from '../lib/items';
import { unitsOf } from '../lib/pricing';
import type { Product } from '../lib/types';
import { Modal } from '../ui/Modal';
import { ScanBtn } from '../ui/Scan';

export function BarEd({ E, k, pf, up }: { E: Product; k: string; pf: string; up: () => void }) {
  const [v, setV] = useState(''), [err, setErr] = useState(''), bs = barsOf(E, k), auto = bs.find((b) => b.src === 'auto'), us = unitsOf(E, k || null);
  const add = () => {
    const c = v.replace(/\s/g, ''), o = c && barOwner(products, c, E.id);
    if (!barOk(c)) { setErr('Mã vạch là 8–14 chữ số'); return; }
    if ((E.bars ?? []).some((b) => b.c === c)) { setErr('Mã này đã có ở hàng này'); return; }
    if (o) { setErr(`Trùng: mã đã thuộc ${o.p.name}${o.k ? ' ' + vnE(o.p, o.k) : ''}`); return; }
    E.bars = [...(E.bars ?? []), { c, u: us[0].n, k, src: 'hang' }]; setV(''); setErr(''); up();
  };
  return <div data-testid={pf + 'bars'} className="flex flex-col gap-1 mt-1">
    <table className="text-[12.5px] w-full max-w-[560px]"><thead><tr className="text-[11.5px] text-muted"><th className="text-left font-medium">Mã vạch</th><th className="text-left font-medium">Nguồn</th><th className="text-left font-medium">Quét ra</th><th /></tr></thead>
      <tbody>
        {bs.filter((b) => b.src !== 'auto').map((b) => <tr key={b.c} data-bc={b.c}>
          <td className="num"><b>{b.c}</b></td><td>{SRCN[b.src]}</td>
          <td><select className="fld !h-7 !w-auto" aria-label={'Đơn vị của mã ' + b.c} value={b.u} onChange={(e) => { b.u = e.target.value; up(); }}>{us.map((u) => <option key={u.n}>{u.n}</option>)}</select> 1 {b.u}</td>
          <td><button className="btn ghost ib sm" aria-label={'Bỏ mã ' + b.c} onClick={() => { E.bars = E.bars!.filter((x) => x !== b); up(); }}><X /></button></td></tr>)}
        <tr data-bc={auto?.c ?? ''}><td className="num"><b>{auto?.c ?? <span className="text-muted font-normal">cấp khi lưu</span>}</b></td>
          <td>tự sinh <span className="text-[11px] text-muted">(tiền tố {codes.barPre} + Mã số{k ? ' + số loại' : ''})</span></td><td>1 {us[0].n}</td><td className="text-[11px] text-muted">in tem nội bộ</td></tr>
      </tbody></table>
    <div className="flex flex-wrap items-center gap-2">
      <input className="fld !h-8 !w-56" id={pf + 'bar-in'} inputMode="numeric" autoComplete="off" placeholder="＋ Quét / gõ mã hãng · Enter" aria-label="Thêm mã hãng" value={v}
        onChange={(e) => { setV(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); add(); } }} />
      <ScanBtn className="!h-8" target={'#' + pf + 'bar-in'} once label="Quét mã hãng bằng camera" /> {/* QM-1 */}
      <span className="text-[11.5px] text-danger" id={pf + 'bar-err'} data-testid={pf + 'bar-err'} aria-live="polite">{err}</span>
    </div>
  </div>;
}

export function CodeModal({ onClose, toast }: { onClose: () => void; toast: (t: string) => void }) {
  const [n, setN] = useState(codes.noPre), [b, setB] = useState(codes.barPre), [busy, setBusy] = useState(false);
  const N = n.trim().toUpperCase(), B = b.trim(), e = [...(/^[A-Z]{1,4}$/.test(N) ? [] : ['Tiền tố Mã số: 1–4 chữ cái không dấu']), ...(/^\d{2,4}$/.test(B) ? [] : ['Tiền tố mã vạch: 2–4 chữ số'])];
  const nx = noNext(N), save = async () => {
    if (e.length || busy) return;
    setBusy(true);
    try {
      if (!MOCK) Object.assign(codes, await api.put<typeof codes>('catalog/settings/codes', { noPre: N, barPre: B }));
      else Object.assign(codes, { noPre: N, barPre: B });
      toast(`Đã lưu tiền tố: Mã số ${N} · mã vạch ${B} (áp cho hàng / loại tạo sau)`); onClose();
    } catch (x) { toast('Chưa lưu được: ' + (x instanceof ApiErr ? x.message : String(x))); setBusy(false); }
  };
  return <Modal ce fit size="sm" title="Mã số & mã vạch" onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="cf-go" disabled={!!e.length || busy} onClick={save}>LƯU</button></>}>
    <div data-testid="codecfg" className="flex flex-col gap-2 text-[12.5px]" onKeyDown={(x) => { if (x.key === 'Enter') { x.preventDefault(); void save(); } }}>
      <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-2">
        <div><label className="lbl" htmlFor="cf-no">Tiền tố Mã số (chữ, VD HH)</label><input className="fld" id="cf-no" maxLength={4} autoFocus value={n} onChange={(x) => setN(x.target.value)} /></div>
        <div><label className="lbl" htmlFor="cf-bar">Tiền tố mã vạch tự sinh (2–4 chữ số)</label><input className="fld" id="cf-bar" inputMode="numeric" maxLength={4} value={b} onChange={(x) => setB(x.target.value)} /></div>
      </div>
      <div className="alert" id="cf-pv" aria-live="polite">{e.length ? <b>{e.join(' · ')}</b> : <span>Hàng mới kế tiếp: Mã số <b data-testid="cf-no-pv">{nx}</b> · loại thứ 1: {nx}-01 · mã vạch <b data-testid="cf-bar-pv">{autoBar(B, nx)}</b>
        {B[0] !== '2' && <><br /><b data-testid="cf-warn">⚠ Tiền tố ngoài dải 200–299 (dải dùng nội bộ): có thể trùng mã vạch hàng thật của hãng.</b></>}</span>}</div>
      <p className="text-[11.5px] text-muted m-0">Mã vạch tự sinh = tiền tố + Mã số 5 chữ số + số thứ tự loại 3 chữ số (hàng một loại = 000) + đệm 0 + số kiểm tra: nhìn mã biết hàng nào. Đổi tiền tố <b>chỉ áp cho mã cấp sau</b>; mã đã in tem giữ nguyên. Máy luôn chặn trùng mã.</p>
    </div>
  </Modal>;
}
