import { udGross, udSplit } from '../lib/ud';
import { ChevronDown, Truck } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api, MOCK } from '../lib/api';
import { isOff } from '../lib/off';
import type { Drv } from '../ship/ShipPage';
import { customers, drivers } from '../data/mock';
import { fmt, xeOut } from '../lib/pricing';
import type { Addr, Bill } from '../lib/types';
import { Modal, K } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { WhenBox } from '../ui/WhenBox';
import { whenTxt } from '../lib/when';
import { usePos } from './usePos';

const ddmm = (d: string) => d.split('/').reverse().join(''); /* dd/mm → mmdd để so sánh; dữ liệu giả bỏ qua năm */
const today = () => new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });

/* DLV-01/03/04/05/09: giao hàng cho bill, mở bằng F8 hoặc nút Giao */
/* F8-1: + Xe ngoài mới ngay trong hộp · F8-2: LƯU & THANH TOÁN (F9) = lưu rồi mở thẳng Thanh toán */
export function ShipModal({ onClose, onPay }: { onClose: () => void; onPay?: () => void }) {
  const pos = usePos(), b = pos.bill, c = b.cust, canSave = c.type !== 'walk';
  const list = canSave ? pos.addrs[c.id] ?? [] : [];
  /* lần đầu mở: gợi ý địa chỉ dùng gần nhất; khách mua nhanh lấy tên/SĐT đã ghi */
  const recent = [...list].sort((x, y) => ddmm(y.last).localeCompare(ddmm(x.last)))[0];
  const fresh = !b.delivery.addr && !b.delivery.name;
  /* HH-5b: bỏ "Khách / Cửa hàng chịu" → 2 ô Phí thu khách (0 = cửa hàng chịu hết) + Trả xe (xe ngoài); bill cũ "Cửa hàng chịu" = thu 0, trả xe = phí cũ */
  const [d, setD] = useState<Bill['delivery']>(() => b.delivery.feeBy === 'Cửa hàng' ? { ...b.delivery, feeBy: 'Khách', fee: 0, xfee: b.delivery.xfee ?? b.delivery.fee } : !fresh ? { ...b.delivery, fee: udGross(b.delivery) } /* UD-1: trong hộp sửa phí giao gốc */
    : recent ? { ...b.delivery, name: recent.recv, phone: recent.phone || c.phone, addr: recent.addr, fee: recent.fee } /* GN-5C1: địa chỉ nhớ không SĐT → số chính */
      : { ...b.delivery, name: c.type === 'walk' ? b.walkName : c.name, phone: c.type === 'walk' ? b.walkPhone : c.phone, fee: 30000, cod: c.type === 'walk' || b.delivery.cod } /* POS-1 A3: khách mua nhanh không ghi nợ → bật sẵn COD */);
  const [sel, setSel] = useState(() => String(Math.max(-1, list.findIndex((a) => a.addr === d.addr))));
  const [remember, setRemember] = useState(true);
  const up = (x: Partial<Bill['delivery']>) => setD({ ...d, ...x });
  /* Giao nhận: bản thật lấy người giao từ máy chủ (nhân viên + xe ngoài); chọn ở đây = người giao sẵn trên phiếu giao, để trống = chọn sau ở Giao nhận */
  const sq = useQuery({ queryKey: ['ship-drv'], queryFn: () => api.get<{ drivers: Drv[] }>('sales/ships?days=1'), enabled: !MOCK });
  const ds: { id: string; name: string; kind: string; phone?: string }[] = MOCK ? drivers : [{ id: '', name: '— chọn sau ở Giao nhận', kind: '' }, ...(sq.data?.drivers ?? []).map((x) => ({ id: x.id, name: x.name, kind: x.kind === 'xe' ? 'Xe ngoài' : 'Nhân viên', phone: x.phone }))];
  const outside = xeOut(d); /* xe ngoài / nhà xe (bản thật 'x:…') */
  const qc = useQueryClient(), [nx, setNx] = useState<{ name: string; phone: string; plate: string } | null>(null), [nxErr, setNxErr] = useState('');
  const addX = async () => {
    if (!nx?.name.trim()) { setNxErr('Gõ tên xe ngoài'); return; }
    try { const r = await api.post<{ id: string; drivers: Drv[] }>('sales/drivers', nx); qc.setQueryData(['ship-drv'], r); up({ driver: r.id }); setNx(null); setNxErr(''); pos.toast('Đã thêm xe ngoài ' + nx.name); }
    catch (e) { setNxErr(e instanceof Error ? e.message : String(e)); }
  };

  const pick = (v: string) => {
    setSel(v);
    const a = list[+v];
    up(a ? { name: a.recv, phone: a.phone, addr: a.addr, fee: a.fee } : { addr: '', fee: 0 });
  };
  /* GN-5C2: tối đa 2 số cho phiếu giao, lưu chung ô phone "số 1 · số 2" · C3: số mới → hồ sơ khách (tối đa 3) */
  const cr = customers.find((x) => x.id === c.id) ?? c, pl = canSave ? (cr.phones?.length ? cr.phones : cr.phone ? [{ n: cr.phone, lb: cr.phoneLabel || 'Chính' }] : []) : [];
  const phs = d.phone.split(' · '), setPh = (i: number, v: string | null) => { const a = [...phs]; if (v == null) a.splice(i, 1); else a[i] = v; up({ phone: a.join(' · ') }); };
  const dg = (x: string) => x.replace(/\D/g, ''), known = (x: string) => pl.some((p) => dg(p.n) === dg(x)), full = pl.length >= 3;
  const [sv, setSv] = useState([true, true]), [lo, setLo] = useState<{ i: number; at: number } | null>(null);
  /* POS-1 A1: khách mua nhanh gõ đủ SĐT → địa chỉ đã giao tới số đó (mới nhất trước); địa chỉ đang trống thì điền sẵn cái mới nhất */
  const p9 = canSave ? '' : dg(phs[0]).slice(-9);
  const hq = useQuery({ queryKey: ['ship-ph', p9], enabled: !MOCK && p9.length === 9, retry: false /* luôn tra lại khi mở hộp: vừa giao xong số này là có */, queryFn: () => api.get<{ addrs: Addr[] }>('sales/ships?ph=' + p9) });
  const ha = p9.length === 9 ? hq.data?.addrs ?? [] : [];
  const fill = useRef(''); /* chỉ tự điền một lần cho mỗi số */
  useEffect(() => { const a = ha[0]; if (!a || fill.current === p9) return; fill.current = p9; if (!d.addr.trim()) { setD((x) => ({ ...x, name: x.name.trim() ? x.name : a.recv, addr: a.addr, fee: a.fee })); pos.toast(`Đã điền địa chỉ giao lần trước tới ${phs[0].trim()}`); } }, [ha, p9]); // eslint-disable-line react-hooks/exhaustive-deps
  const ok = !!d.addr.trim() && !!phs[0].trim();
  const sp = udSplit({ ...d, on: true }, d.fee, b.udq); /* UD-1: xem trước phần cửa hàng hỗ trợ */
  const save = (then?: () => void) => {
    const dv = ds.find((x) => x.id && x.id === d.driver);
    const phone = phs.map((x) => x.trim()).filter(Boolean).join(' · ');
    pos.edit((x) => { x.delivery = udSplit({ ...d, phone, feeBy: 'Khách', xfee: outside ? d.xfee ?? null : null, on: true, drvName: dv ? [dv.name, dv.phone].filter(Boolean).join(' · ') : '' }, d.fee, x.udq); if (x.cust.type === 'walk') { x.walkName = d.name; x.walkPhone = phs[0].trim(); } });
    let msg = '';
    const nw = canSave ? phs.map((x) => x.trim()).filter((x, i) => sv[i] && dg(x).length >= 9 && !known(x)) : [];
    if (nw.length && !full) { const ps = [...pl, ...nw.map((n) => ({ n, lb: 'Giao hàng' }))].slice(0, 3); cr.phones = ps; cr.phone = ps[0].n; msg += ` · đã lưu ${ps.length - pl.length} SĐT vào hồ sơ`; }
    if (canSave && remember && d.addr.trim()) msg = pos.rememberAddr(c.id, { addr: d.addr.trim(), recv: d.name, phone, fee: d.fee, last: today() }) ? ' · đã cập nhật địa chỉ nhớ' : ' · đã nhớ địa chỉ mới';
    pos.toast(`Đã bật giao hàng, thu khách ${fmt(d.fee)}đ${d.when ? ' · hẹn ' + whenTxt(d.when) : ''}${msg}`);
    if (then) then(); else onClose();
  };
  const go = useRef<() => void>(() => {}); go.current = () => { if (ok && onPay) save(onPay); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'F9') { e.preventDefault(); e.stopPropagation(); go.current(); } }; document.addEventListener('keydown', k, true); return () => document.removeEventListener('keydown', k, true); }, []);
  const off = () => { pos.edit((x) => { x.delivery.on = false; }); pos.toast('Đã bỏ giao hàng'); onClose(); };

  return (
    <Modal ce size="md" title={<span className="inline-flex items-center gap-2"><Truck className="size-4" />Giao hàng cho bill</span>} onClose={onClose}
      footer={<>{b.delivery.on && <button className="btn" onClick={off}>Bỏ giao hàng</button>}
        <button className="btn" onClick={onClose}>Huỷ</button>
        <button className="btn" id="sh-ok" disabled={!ok} title={!ok ? 'Cần địa chỉ và SĐT người nhận' : undefined} onClick={() => save()}>LƯU</button>
        {onPay && <button className="btn pri xl" id="sh-pay" disabled={!ok} title={!ok ? 'Cần địa chỉ và SĐT người nhận' : 'Lưu giao hàng rồi mở Thanh toán'} onClick={() => save(onPay)}>LƯU &amp; THANH TOÁN<K>F9</K></button>}</>}>
      {canSave ? (
        <div className="mb-3">
          <label className="lbl" htmlFor="sh-sel">Địa chỉ đã nhớ của {c.name} ({list.length})</label>
          <select id="sh-sel" className="fld" value={sel} onChange={(e) => pick(e.target.value)}>
            <option value="-1">+ Địa chỉ mới</option>
            {list.map((a, i) => <option key={a.addr} value={i}>{a.addr} · phí {fmt(a.fee)}đ · dùng {a.last}</option>)}
          </select>
          <span className="text-[11.5px] text-muted">Chọn địa chỉ cũ sẽ điền sẵn người nhận, SĐT và phí giao đã thương lượng lần trước.</span>
        </div>
      ) : (
        <div className="rounded-lg border border-line bg-surface-2 p-2.5 mb-3 text-[11.5px]">Khách mua nhanh không lưu hồ sơ nên không nhớ được địa chỉ. Muốn nhớ cho lần sau, <b>lưu thành khách thân thiết</b> ở bước chọn khách.</div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <div data-testid="sh-phs"><label className="lbl" htmlFor="sh-p">SĐT *</label>
            {phs.map((p, i) => <div key={i} className={i ? 'mt-1.5' : ''}>
              <div className="relative flex gap-1.5 min-w-0">
                <input id={i ? 'sh-p2' : 'sh-p'} autoFocus={!i && fresh && !recent} aria-label={i ? 'SĐT 2' : undefined} className="fld flex-1 min-w-0" inputMode="tel" value={p} onChange={(e) => setPh(i, e.target.value)}
                  aria-expanded={lo?.i === i} onKeyDown={(e) => { if (pl.length && !lo && (e.key === 'ArrowDown' || e.key === 'Enter')) { e.preventDefault(); setLo({ i, at: Math.max(0, pl.findIndex((x) => dg(x.n) === dg(p))) }); } }} />
                {pl.length > 0 && <button type="button" className="btn flex-none whitespace-nowrap" data-testid="sh-pick" aria-haspopup="listbox" onClick={() => setLo(lo?.i === i ? null : { i, at: 0 })}><ChevronDown className="size-4" />Số của khách</button>}
                {i > 0 && <button type="button" className="btn flex-none" data-testid="sh-rm2" onClick={() => { setPh(i, null); setTimeout(() => document.getElementById('sh-add')?.focus()); }}>Bỏ</button>}
                {lo?.i === i && <div role="listbox" aria-label={'Số của ' + c.name} data-testid="sh-plist" className="absolute left-0 right-0 top-full mt-1 z-20 rounded-lg border border-line bg-surface shadow-[var(--sh)] p-1">
                  {pl.map((x, j) => <button key={x.n} type="button" role="option" aria-selected={j === lo.at} autoFocus={j === lo.at} tabIndex={-1}
                    className={`flex w-full justify-between gap-2 px-2 py-1.5 rounded-md text-left min-w-0 ${j === lo.at ? 'bg-primary/10 font-semibold' : 'hover:bg-surface-2'}`}
                    onClick={() => { setPh(i, x.n); setLo(null); document.getElementById(i ? 'sh-p2' : 'sh-p')?.focus(); }}
                    onKeyDown={(e) => {
                      if (/^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); const at = (lo.at + (e.key === 'ArrowDown' ? 1 : pl.length - 1)) % pl.length; setLo({ i, at }); (e.currentTarget.parentElement!.children[at] as HTMLElement).focus(); }
                      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setLo(null); document.getElementById(i ? 'sh-p2' : 'sh-p')?.focus(); }
                    }}><span className="num whitespace-nowrap">{x.n}</span><span className="text-muted truncate">{[x.lb, x.nm].filter(Boolean).join(' · ')}</span></button>)}
                </div>}
              </div>
              {canSave && dg(p).length >= 9 && !known(p) && (full ? <span className="text-[11.5px] text-muted" data-testid="sh-full">Số mới · hồ sơ đã đủ 3 số, không lưu vào hồ sơ</span>
                : <label className="flex gap-2 items-center text-[12px] mt-0.5"><input type="checkbox" data-testid="sh-sv" checked={sv[i]} onChange={(e) => setSv(sv.map((v, k) => (k === i ? e.target.checked : v)))} />Lưu vào hồ sơ khách (số mới)</label>)}
            </div>)}
            {phs.length < 2 && <button type="button" id="sh-add" className="btn sm mt-1.5" onClick={() => { up({ phone: d.phone + ' · ' }); setTimeout(() => document.getElementById('sh-p2')?.focus()); }}>+ SĐT</button>}
          </div>
          <div><label className="lbl" htmlFor="sh-n">Người nhận</label><input id="sh-n" className="fld" value={d.name} onChange={(e) => up({ name: e.target.value })} /></div>
          {ha.length > 0 && <div data-testid="sh-hist"><label className="lbl" htmlFor="sh-h">Đã giao tới số này ({ha.length})</label>
            <select id="sh-h" className="fld" value={Math.max(-1, ha.findIndex((a) => a.addr === d.addr))} onChange={(e) => { const a = ha[+e.target.value]; if (a) up({ name: d.name.trim() ? d.name : a.recv, addr: a.addr, fee: a.fee }); }}>
              <option value={-1}>+ Địa chỉ khác</option>
              {ha.map((a, i) => <option key={a.addr} value={i}>{a.addr} · phí {fmt(a.fee)}đ · {a.last}</option>)}</select></div>}
          <div><label className="lbl" htmlFor="sh-a">Địa chỉ *</label><textarea id="sh-a" className="fld" rows={2} value={d.addr} onChange={(e) => up({ addr: e.target.value })} /></div>
          <div><label className="lbl" htmlFor="sh-g">Ghi chú giao</label><input id="sh-g" className="fld" placeholder="VD: giao sau 5 giờ chiều" value={d.note} onChange={(e) => up({ note: e.target.value })} /></div>
          <WhenBox id="sh-when" w={d.when} on={(w) => up({ when: w })} />
        </div>
        <div className="flex flex-col gap-2">
          <div><label className="lbl" htmlFor="sh-d">Người giao</label>
            <select id="sh-d" className="fld" value={ds.some((x) => x.id === d.driver) ? d.driver : ''} onChange={(e) => { if (e.target.value === 'new') { setNx({ name: '', phone: '', plate: '' }); return; } up({ driver: e.target.value }); }}>
              {ds.map((x) => <option key={x.id} value={x.id}>{x.name}{x.kind && ` (${x.kind})`}</option>)}
              {!MOCK && !isOff() && <option value="new">+ Xe ngoài mới (tên, SĐT, biển số)…</option>}{/* OFF-1 Đợt 4: mất kết nối chỉ chọn người giao đã tải trước đó, hoặc chọn sau */}
            </select>
            {nx && <div className="grid grid-cols-3 max-sm:grid-cols-1 gap-1.5 mt-1.5" data-testid="sh-nx">{(['name', 'phone', 'plate'] as const).map((f, i) => <input key={f} id={'shx-' + f} className="fld" autoFocus={!i} placeholder={['Tên xe / tài xế *', 'SĐT', 'Biển số'][i]} aria-label={['Tên xe ngoài', 'SĐT xe ngoài', 'Biển số'][i]} value={nx[f]} onChange={(e) => setNx({ ...nx, [f]: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void addX(); } }} />)}
              {nxErr && <span className="col-span-full text-[12.5px] text-danger" role="alert">{nxErr}</span>}
              <button className="btn sm add col-span-full justify-self-start" id="shx-ok" onClick={() => void addX()}>Thêm xe ngoài</button></div>}</div>
          <div className="grid grid-cols-2 gap-2 items-end">
            <div className="min-w-0"><label className="lbl" htmlFor="sh-f">{sp.ud ? 'Phí giao' : 'Phí thu khách'}</label>
              <NumInput id="sh-f" money className="fld text-right num touch-in" value={d.fee} live={(v) => up({ fee: v ?? 0 })} onCommit={(v) => up({ fee: v ?? 0 })} /></div>
            {outside && pos.canCost && <div className="min-w-0"><label className="lbl" htmlFor="sh-x">Trả xe</label>
              <NumInput id="sh-x" money className="fld text-right num touch-in" value={d.xfee ?? d.fee} live={(v) => up({ xfee: v })} onCommit={(v) => up({ xfee: v })} /></div>}
          </div>
          {sp.ud && <div className="flex flex-col gap-0.5 rounded-lg border border-line p-2 num" data-testid="sh-ud">
            <div className="flex justify-between gap-2"><span className="min-w-0">Cửa hàng hỗ trợ ({sp.ud.n})</span><b className="whitespace-nowrap">−{fmt(sp.ud.v)}</b></div>
            <div className="flex justify-between gap-2"><span>Thu khách phí giao</span><b className="whitespace-nowrap" data-testid="sh-net">{fmt(sp.fee)}</b></div></div>}
          <span className="text-[11.5px] text-muted" data-testid="sh-fee">{d.fee ? 'Cộng vào bill.' : 'Thu khách 0 = cửa hàng chịu hết.'}
            {outside && pos.canCost && (() => { const x = (d.xfee ?? d.fee) - d.fee; return x > 0 ? <> <b className="whitespace-nowrap">Hỗ trợ phí giao −{fmt(x)}</b> (trả xe nhiều hơn thu khách).</> : x < 0 ? <> Chênh phí giao <span className="whitespace-nowrap">+{fmt(-x)}</span>.</> : ' Thu đủ trả xe.'; })()}</span>
          <label className="flex gap-2 items-center"><input type="checkbox" checked={d.cod} onChange={(e) => up({ cod: e.target.checked })} />Thu hộ khi giao (COD)</label>
          {d.cod && <span className="text-[11.5px] text-muted -mt-1" data-testid="sh-pre">Khách trả trước / cọc: nhập ở bước Thanh toán (F9), phần còn lại người giao thu.</span>}
          {canSave && <label className="flex gap-2 items-start rounded-lg border border-line p-2"><input type="checkbox" className="mt-0.5" checked={remember} onChange={(e) => setRemember(e.target.checked)} /><span><b>Ghi nhớ địa chỉ và phí giao này cho lần sau</b></span></label>}
        </div>
      </div>
      <p className="text-[11.5px] text-muted mb-0">Tồn kho trừ khi lưu bill. Lưu bill có giao sẽ tự lập phiếu giao ở màn Giao nhận.</p>
    </Modal>
  );
}
