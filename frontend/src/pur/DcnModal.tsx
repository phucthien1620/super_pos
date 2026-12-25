/* MH-9C6 (DUYỆT WIREFRAME mh-9.html, "đồng ý MH-9" 2026-11-14): phiếu điều chỉnh ĐCN… cho phiếu nhập NCC đã nhập kho.
   Không sửa đè phiếu gốc: sửa SL, đơn giá, CK dòng (VAT từng dòng nếu có) → xem trước tồn ± / công nợ ± → lý do bắt buộc → lưu.
   Giảm quá tồn hiện có → báo, không lưu. Chủ lưu thẳng; Người nhà cần PIN Chủ; nhân viên không có nút (máy chủ kiểm lại).
   NH-2 ("đồng ý" 2026-11-28): cột "Đổi sang hàng" — nhập nhầm mã: trừ kho món sai, cộng kho món đúng, giá giữ (nợ NCC không đổi).
   NH-2b (lỗi 2026-11-28): SL = 0 / nút "Bỏ dòng" = dòng nhân viên nhập thừa (trừ kho, bớt nợ NCC); tên hàng đúng hiện đủ dưới ô chọn.
   Bàn phím: Tab qua các ô, Ctrl+Enter lưu, Esc đóng. */
import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { byId } from '../data/mock';
import { ApiErr, MOCK } from '../lib/api';
import { fmt, stockOf, unitOf } from '../lib/pricing';
import { calc, fromTt, nameOf, type PLine, type Rc } from '../lib/pur';
import { Modal } from '../ui/Modal';
import { Combo } from '../ui/Combo';
import { cbOpts } from '../items/ComboBox';
import { fullName } from '../lib/variant';
import { unitsOf } from '../lib/pricing';
import { NumInput } from '../ui/NumInput';
import { PinModal } from '../pos/Modals';
import { usePos } from '../pos/usePos';

const n3 = (v: number) => String(Math.round(v * 1000) / 1000).replace('.', ',');

export function DcnModal({ r, onClose }: { r: Rc; onClose: () => void }) {
  const pos = usePos(), chu = pos.role === 'chu';
  const [to, setTo] = useState<Record<number, { pid: string; vid: string | null; unit: string }>>({}); /* NH-2 */
  const [ls, setLs] = useState<PLine[]>(() => r.lines.map((l) => ({ ...l }))), [why, setWhy] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [pin, setPin] = useState(false);
  const head = { dT: r.dT, dV: r.dV, fee: r.fee, feeTo: r.feeTo, feeBy: r.feeBy, vat: r.vat ? { m: r.vat.m, r: r.vat.r } : null };
  const c = calc({ ...head, lines: ls }), dn = c.payable - r.payable;
  const set = (i: number, x: Partial<PLine>) => { setLs(ls.map((l, j) => (j === i ? { ...l, ...(!('tt' in x) && ['qty', 'price', 'dT', 'dV'].some((k) => k in x) ? { tt: undefined } : {}), ...x } : l))); setErr(''); }; /* TTN-1: sửa SL / giá / CK → bỏ thành tiền chốt */
  const rows = ls.map((l, i) => {
    const o = r.lines[i], p = byId(l.pid), f = unitOf(p, l.unit, l.vid).f, dq = (l.qty - o.qty) * f, st = stockOf(p, l.vid);
    const t = to[i], tp = t && byId(t.pid), tq = t ? l.qty * unitOf(tp, t.unit, t.vid).f : 0, oq = t ? o.qty * unitOf(p, o.unit, o.vid).f : 0;
    return { l, o, p, dq: t ? 0 : dq, st, t, tp, tq, oq, bad: t ? st < oq : dq < 0 && st + dq < 0, ch: !!t || l.qty !== o.qty || l.price !== o.price || l.dV !== o.dV || l.dT !== o.dT || (l.tt ?? 0) !== (o.tt ?? 0) || (l.vr ?? 0) !== (o.vr ?? 0) };
  });
  const save = async (appr?: string) => {
    if (busy) return;
    const b = rows.find((x) => x.bad);
    if (b) { setErr(b.t ? `${nameOf(b.o)}: còn ${n3(b.st)}, cần trả ${n3(b.oq)} để đổi hàng (đã bán / xuất bớt): sửa SL hoặc kiểm kho trước` : `${nameOf(b.l)}: giảm ${n3(-b.dq)} quá tồn hiện có (${n3(b.st)})`); return; }
    if (rows.every((x) => !x.l.qty)) { setErr('Bỏ hết các dòng: dùng Trả NCC thay vì điều chỉnh'); return; }
    if (!rows.some((x) => x.ch)) { setErr('Chưa sửa dòng nào'); return; }
    if (!why.trim()) { setErr('Ghi lý do điều chỉnh'); document.getElementById('dc-why')?.focus(); return; }
    if (MOCK) { setErr('Phiếu điều chỉnh cần máy chủ (bản thật)'); return; }
    if (!chu && !appr) { setPin(true); return; }
    setBusy(true);
    try {
      const x = await pos.purDcn(r.no, { why: why.trim(), appr, lines: rows.map((y, i) => ({ y, i })).filter(({ y }) => y.ch).map(({ y, i }) => ({ i, qty: y.l.qty, price: y.l.price, dT: y.l.dT, dV: y.l.dV, ...(y.l.tt ? { tt: y.l.tt } : {}), ...(y.l.vr != null ? { vr: y.l.vr } : {}), ...(y.t ? { to: y.t } : {}) })) });
      pos.toast(`${x.no}: điều chỉnh ${r.no}${x.dn ? ` · công nợ ${x.dn > 0 ? '+' : '−'}${fmt(Math.abs(x.dn))}đ` : ''}`);
      onClose();
    } catch (e) { setErr('Chưa lưu được: ' + (e instanceof ApiErr ? e.message : String(e))); }
    finally { setBusy(false); }
  };
  const th = 'font-medium text-[11.5px] text-muted px-1 py-1';
  return (
    <Modal ce size="xl" title={<>Điều chỉnh phiếu nhập {r.no}<span className="ml-2 font-normal text-[11.5px] text-muted max-sm:hidden">Ctrl+Enter lưu · Esc đóng</span></>} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl flex-1 sm:flex-none" data-testid="dc-ok" disabled={busy} aria-busy={busy} onClick={() => void save()}>{busy ? 'ĐANG LƯU…' : 'LƯU PHIẾU ĐIỀU CHỈNH'}</button></>}>
      <div className="flex flex-col gap-2 text-[12.5px]" data-testid="dcn" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void save(); } }}>
        <p className="m-0 text-[11.5px] text-muted">Không sửa đè phiếu gốc: lưu thành phiếu ĐCN gắn với {r.no}. Đổi NCC: trả NCC rồi lập phiếu mới. Nhập nhầm mã: chọn "Đổi sang hàng" (giá giữ, nợ NCC không đổi).</p>
        <div className="overflow-x-auto"><table className="w-full border-collapse min-w-[600px]"><thead><tr className="border-b border-line text-left">
          <th className={th}>Hàng</th><th className={th}>Đổi sang hàng</th><th className={th + ' text-right'}>SL</th><th className={th + ' text-right'}>Đơn giá</th><th className={th + ' text-right'}>CK dòng</th><th className={th + ' text-right'}>Thành tiền</th>{r.vat?.m === 'dong' && <th className={th + ' text-right'}>VAT %</th>}<th className={th}>Chênh</th></tr></thead>
          <tbody>{rows.map(({ l, o, p, dq, bad, ch, t, tp, tq, oq }, i) => <tr key={i} className={`border-b border-line align-top ${ch ? 'bg-primary/5' : ''}`} data-dl={i}>
            <td className="py-1 px-1 min-w-[150px]"><b>{nameOf(l)}</b><div className="text-[11px] text-muted">gốc {n3(o.qty)} {o.unit} × {fmt(o.price)}{o.dV ? ` CK ${o.dT === '%' ? n3(o.dV) + '%' : fmt(o.dV) + 'đ'}` : ''}</div></td>
            <td className="py-1 px-1 min-w-[220px]">{(o as { kids?: unknown }).kids || o.ra ? <span className="text-[11px] text-muted">—</span> : <><Combo id={'dc-to-' + i} label={'Đổi ' + nameOf(o) + ' sang hàng'} type="item" ph="— giữ hàng này ▾" items={cbOpts} value={t ? t.pid + '|' + (t.vid ?? '') : ''} text={() => (t ? fullName({ pid: t.pid, vid: t.vid }) : '')}
              onPick={(v) => { const [pid, vid] = v.split('|'); if (!pid || (pid === o.pid && (vid || null) === (o.vid ?? null))) { const n = { ...to }; delete n[i]; setTo(n); return; } const q = byId(pid), us = unitsOf(q, vid || null); setTo({ ...to, [i]: { pid, vid: vid || null, unit: us.some((u) => u.n === o.unit) ? o.unit : q.buyUnit || us[0].n } }); setErr(''); }} />
              {t && <div className="text-[11px] mt-0.5 [overflow-wrap:anywhere]" data-to={i}>→ <b>{fullName({ pid: t.pid, vid: t.vid })}</b></div>}
              {t && <div className="flex items-center gap-1 mt-0.5"><select className="fld !h-7 !w-auto" aria-label="Đơn vị hàng đúng" value={t.unit} onChange={(e) => setTo({ ...to, [i]: { ...t, unit: e.target.value } })}>{unitsOf(tp!, t.vid).map((u) => <option key={u.n} value={u.n}>{u.n}</option>)}</select>
                <button type="button" className="btn ghost sm" onClick={() => { const n = { ...to }; delete n[i]; setTo(n); }}>Bỏ đổi</button></div>}</>}</td>
            <td className="py-1 px-1 text-right whitespace-nowrap"><NumInput id={'dc-q-' + i} className="fld !h-7 !w-14 text-right num" aria-label={'SL ' + nameOf(l)} value={l.qty} live={(v) => set(i, { qty: v ?? 0 })} onCommit={(v) => set(i, { qty: v ?? 0 })} /> <span className="text-[11px] text-muted">{l.unit}</span>
              {!o.ra && <div className="mt-0.5">{l.qty ? <button type="button" className="btn ghost sm" data-testid={'dc-rm-' + i} onClick={() => set(i, { qty: 0 })}>Bỏ dòng</button>
                : <button type="button" className="btn ghost sm" onClick={() => set(i, { qty: o.qty })}>Giữ lại</button>}</div>}</td>
            <td className="py-1 px-1 text-right"><NumInput money id={'dc-p-' + i} className="fld !h-7 !w-[90px] text-right num" aria-label={'Đơn giá ' + nameOf(l)} value={l.price} live={(v) => set(i, { price: v ?? 0 })} onCommit={(v) => set(i, { price: v ?? 0 })} /></td>
            <td className="py-1 px-1 text-right whitespace-nowrap"><NumInput money={l.dT === 'đ'} id={'dc-d-' + i} className="fld !h-7 !w-14 text-right num" aria-label={'CK dòng ' + nameOf(l)} value={l.dV} live={(v) => set(i, { dV: v ?? 0 })} onCommit={(v) => set(i, { dV: v ?? 0 })} /> <span className="text-[11px]">{l.dT}</span></td>
            <td className="py-1 px-1 text-right">{/* TTN-1 đợt 2: gõ thành tiền theo HĐ NCC → CK dòng / đơn giá tự tính */}
              <NumInput money id={'dc-t-' + i} className={`fld !h-7 !w-[96px] max-sm:!h-11 text-right num font-bold ${l.tt ? '!border-warning bg-warning/8' : ''}`} aria-label={'Thành tiền ' + nameOf(l)} value={c.rows[i].amt} disabled={!l.qty}
                title={l.qty ? 'Gõ thành tiền theo HĐ NCC → CK dòng / đơn giá tự tính' : 'SL 0'} onCommit={(v) => { if (v && l.qty) set(i, fromTt(l, v)); }} />
              {(l.price !== o.price || l.dT !== o.dT || l.dV !== o.dV || (l.tt ?? 0) !== (o.tt ?? 0)) && <button type="button" className="tag cursor-pointer !h-6 max-sm:!min-h-11 mt-0.5 whitespace-nowrap" data-testid={'dc-back-' + i}
                aria-label={'Về giá trên phiếu gốc ' + nameOf(l)} onClick={() => set(i, { price: o.price, dT: o.dT, dV: o.dV, tt: o.tt })}><RotateCcw />Về giá phiếu gốc</button>}</td>
            {r.vat?.m === 'dong' && <td className="py-1 px-1 text-right"><NumInput id={'dc-v-' + i} className="fld !h-7 !w-12 text-right num" aria-label={'VAT % ' + nameOf(l)} value={l.vr ?? 0} live={(v) => set(i, { vr: Math.min(100, v ?? 0) })} onCommit={(v) => set(i, { vr: Math.min(100, v ?? 0) })} /></td>}
            <td className="py-1 px-1 text-[11.5px]" data-d={i}>{t ? <span className={bad ? 'text-danger font-bold' : ''}>−{n3(oq)} {p.units[0].n} {nameOf(o)} · +{n3(tq)} {tp!.units[0].n} {fullName({ pid: t.pid, vid: t.vid })}{bad && ' · món sai không đủ tồn'}</span> : !l.qty ? <span className={bad ? 'text-danger font-bold' : ''}>bỏ dòng (nhập thừa) · tồn −{n3(-dq)} {p.units[0].n}{bad && ' · quá tồn'}</span> : dq ? <span className={bad ? 'text-danger font-bold' : ''}>tồn {dq > 0 ? '+' : '−'}{n3(Math.abs(dq))} {p.units[0].n}{bad && ' · quá tồn'}</span> : ch ? 'giá / CK' : ''}</td></tr>)}</tbody></table></div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 justify-end num">
          <span>Phải trả: {fmt(r.payable)} → <b>{fmt(c.payable)}</b></span>
          <span>Công nợ NCC: <b data-testid="dc-dn" className={dn ? '' : 'text-muted'}>{dn > 0 ? '+' : dn < 0 ? '−' : ''}{fmt(Math.abs(dn))}</b></span></div>
        <label className="flex flex-col gap-0.5"><span className="lbl !m-0">Lý do điều chỉnh *</span>
          <input id="dc-why" className="fld" placeholder="VD NCC giao thiếu 2 lon · gõ nhầm giá" value={why} onChange={(e) => { setWhy(e.target.value); setErr(''); }} /></label>
        {!chu && <p className="m-0 text-[11.5px] text-muted">Người nhà: lưu cần PIN Chủ.</p>}
        {err && <div className="alert bad" role="alert" data-testid="dc-err">{err}</div>}
      </div>
      {pin && <PinModal chu msg={`Điều chỉnh phiếu nhập ${r.no}: cần Chủ duyệt`} onOk={(tok) => { setPin(false); void save(tok ?? 'mock'); }} onClose={() => setPin(false)} />}
    </Modal>
  );
}
