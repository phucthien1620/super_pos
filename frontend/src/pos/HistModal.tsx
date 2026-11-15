import { phoneDup } from '../lib/party';
import { useEffect, useRef, useState } from 'react';
import { invDoc, printDoc } from './prdocs';
import { byId, customers, shop, walk } from '../data/mock';
import { cf } from '../lib/cc';
import { noDebt } from '../lib/payment';
import { costOf, fmt, totals, unitOf } from '../lib/pricing';
import { retCalc } from '../lib/ret';
import { kidRefund, kidTxt } from '../lib/combo';
import { match } from '../lib/search';
import type { Invoice, Ret } from '../lib/types';
import { fullName } from '../lib/variant';
import { Modal } from '../ui/Modal';
import { denTxt } from './PayModal';
import { usePos } from './usePos';
import { api, MOCK } from '../lib/api';
import { useQuery } from '@tanstack/react-query';
import { post } from '../lib/sync';
import { ShortModal, ShortTag, useShorts, type Short } from './ShortModal';

/* P10 (DUYỆT WIREFRAME POS bán hàng): Hoá đơn · Hôm nay / 7 ngày / 30 ngày; gõ khách / SĐT / số HĐ / tên hàng thì tìm MỌI ngày.
   P21: xem lại tiền khách đưa + mệnh giá + tiền thối. Sổ HĐ trong phiên (lưu máy chủ ở bước 7) */
/* POS-2 C4: vốn / lãi từng HĐ theo vốn lúc bán (máy chủ gửi c cho Chủ / Người nhà); dòng chưa có vốn lúc bán (HĐ cũ, bản dữ liệu giả) = vốn hiện tại, ghi "ước".
   Lãi HĐ = doanh thu (tạm tính − giảm − điểm − bớt lẻ + phí giao thu khách) − vốn − phí trả xe ngoài · như Lãi HĐ ở giỏ (billCost). */
export function invProfit(h: Invoice) {
  let est = false;
  const lc = h.lines.map((l) => { if (l.c != null) return l.c; est = true; const p = byId(l.pid); return p ? costOf(p, l.vid) * l.qty * unitOf(p, l.unit, l.vid).f : 0; });
  const t = h.t, sub = h.lines.reduce((s, l) => s + l.total, 0), rev = t ? t.sub - t.disc - t.pts - t.bot + t.fee : sub;
  const cost = lc.reduce((s, c) => s + c, 0), prof = rev - cost - (h.xf ?? 0);
  return { lc, cost, rev, prof, est, pct: rev ? Math.round((prof * 1000) / rev) / 10 : 0 };
}
const dmy = (day: number) => { const d = new Date(); d.setDate(d.getDate() - day); return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }); };
export const histDay = (h: Invoice) => (h.day ? dmy(h.day) + ' ' + h.time : 'hôm nay ' + h.time);
const total = (h: Invoice) => h.lines.reduce((s, l) => s + l.total, 0);
/* KN-1C2/C3: SĐT của HĐ — khách mua nhanh: số ghi lúc bán; khách có hồ sơ: số hồ sơ */
const phOf = (h: Invoice) => h.wph || customers.find((c) => c.id === h.cid)?.phone || '';

export function HistModal({ q0 = '', onClose, onRet }: { q0?: string; onClose: () => void; onRet: (h: Invoice) => void }) {
  const pos = usePos();
  const [per, setPer] = useState(0), [q, setQ] = useState(q0), [sel, setSel] = useState<string | null>(null), [bt, setBt] = useState<{ h?: Invoice; s?: Short } | null>(null);
  const shs = useShorts().data ?? [], shOf = (no: string) => shs.find((x) => x.hd === no && x.st === 'kiem') ?? shs.find((x) => x.hd === no); /* BH-1 */
  const list = pos.hist.filter((h) => (q.trim() ? true : h.day <= per) && match(q, `${h.no} ${h.name} ${phOf(h)} ${h.pay} ${h.lines.map((l) => { const p = byId(l.pid); return p.name + ' ' + p.alias; }).join(' ')}`)).reverse();
  const cur = list.find((h) => h.no === sel) ?? list[0];
  const today = pos.hist.filter((h) => !h.day);
  return (
    <Modal size="lg" title={`Hoá đơn · ${list.length} HĐ${q.trim() ? ' (mọi ngày)' : ''}`} onClose={onClose}>
      {pos.costOn && pos.canCost && (() => { const ks = today.map(invProfit), tr = ks.reduce((s, k) => s + k.rev, 0), tc = ks.reduce((s, k) => s + k.cost, 0), tp = ks.reduce((s, k) => s + k.prof, 0);
        return <div className="costbox num mb-2" data-testid="h-day"><b>Hôm nay:</b> doanh thu {fmt(tr)}đ · vốn {cf(tc)} · <b>lãi {cf(tp)} ({tr ? Math.round((tp * 100) / tr) : 0}%)</b> · theo vốn lúc bán{ks.some((k) => k.est) && ' (có HĐ ước theo vốn hiện tại)'}</div>; })()}
      <div className="grid gap-3 md:grid-cols-[300px_minmax(0,1fr)] h-full min-h-0">
        <div className="flex flex-col gap-1.5 min-h-0">
          <div className="flex gap-1" role="radiogroup" aria-label="Khoảng thời gian" data-testid="h-per">
            {([[0, 'Hôm nay'], [6, '7 ngày'], [29, '30 ngày']] as const).map(([d, t]) => <button key={d} role="radio" aria-checked={per === d && !q.trim()} className={`btn sm flex-1 ${per === d && !q.trim() ? 'pri' : ''}`} onClick={() => { setPer(d); setQ(''); }}>{t}</button>)}
          </div>
          <input className="fld" autoFocus aria-label="Tìm hoá đơn" placeholder="Tìm khách / SĐT / số HĐ / tên hàng (mọi ngày)" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-col overflow-auto min-h-0 max-md:max-h-[30dvh]" data-testid="h-list">
            {list.map((h) => (
              <button key={h.no} onClick={() => setSel(h.no)} className={`flex items-center gap-2 text-left p-2 border-b border-line cursor-pointer ${h === cur ? 'bg-primary/12' : 'hover:bg-surface-2'}`}>
                <span className="flex-1 min-w-0"><b>HĐ {h.no}</b> <span className="text-[11.5px] text-muted">· {histDay(h)}</span><span className="flex min-w-0 text-[11.5px] text-muted"><span className="truncate min-w-0" title={h.name}>{h.name}</span>{phOf(h) && <b className="flex-none whitespace-nowrap ml-1 text-fg num" data-testid="h-ph">· {phOf(h)}</b>}</span>{pos.rets.some((r) => r.hd === h.no) && <span className="tag warn ml-1">đã đổi / trả</span>}<ShortTag s={shOf(h.no)} /></span>
                <b className="num">{fmt(total(h))}</b>
              </button>
            ))}
            {!list.length && <p className="text-muted text-center py-6">Không có hoá đơn</p>}
          </div>
        </div>
        {cur ? <InvDetail cur={cur} acts={<>
          {cur.wph && !phoneDup(customers, cur.wph) && <a className="btn" data-testid="h-mk" href={'#/doi-tac?tao=' + cur.no} onClick={onClose} title="DT-1: khách lẻ có SĐT chưa thuộc hồ sơ nào">Tạo hồ sơ từ SĐT này</a>}
          <button className="btn" data-testid="h-again" title="POS-12: bill mới cùng khách, cùng hàng + SL, giá tính theo hiện tại" onClick={() => { onClose(); pos.buyAgain(cur); }}>Mua lại</button>
          {!MOCK && <button className="btn" data-testid="bth-open" title="BH-1: HĐ đã xong, khách gọi lại báo thiếu hàng" onClick={() => { const x = shOf(cur.no); setBt(x?.st === 'kiem' ? { s: x } : { h: cur }); }}>Khách báo thiếu</button>}
          <button className="btn pri" data-k="d" onClick={() => onRet(cur)}>Đổi / Trả</button></>} shorts={shs.filter((x) => x.hd === cur.no)} onShort={(x) => setBt({ s: x })} />
          : <p className="text-muted">Chọn một hoá đơn ở bên trái</p>}
      </div>
      {bt && <ShortModal h={bt.h} s={bt.s} onClose={() => setBt(null)} />}
    </Modal>
  );
}

/* chi tiết một HĐ (sổ Hoá đơn) · GN2-5: dùng lại ở hộp Xem HĐ chỉ xem (Giao nhận, Việc cần làm) */
function InvDetail({ cur, acts, shorts = [], onShort }: { cur: Invoice; acts?: React.ReactNode; shorts?: Short[]; onShort?: (s: Short) => void }) {
  const pos = usePos(), ret = pos.rets.filter((r) => r.hd === cur.no), show = pos.costOn && pos.canCost, k = invProfit(cur);
  return (
          <div className="min-w-0 flex flex-col gap-2" data-testid="h-detail">
            <div className="flex flex-wrap items-center gap-2"><div className="flex-1 min-w-0"><b className="text-[17px]">HĐ {cur.no}</b><br /><span className="text-[11.5px] text-muted">{histDay(cur)} · {cur.name}{phOf(cur) && <> · <span data-testid="h-dph">SĐT <b className="text-fg num">{phOf(cur)}</b></span></>} · nhóm giá {cur.group} · thu ngân {cur.by}</span></div>
              <button className="btn" data-testid="h-reprint" onClick={() => { const d = invDoc(cur); cur.pr = true; void printDoc(d, pos.toast).then((m) => m && pos.toast(m)); }}>{cur.pr === false ? 'In bill' : 'In lại'}</button>
              {acts}</div>
            <table className="w-full text-[12.5px] num" data-testid="h-lines"><thead><tr className="text-muted text-left"><th className="font-medium">Hàng</th><th className="font-medium">SL</th><th className={`font-medium text-right ${show ? 'max-sm:hidden' : ''}`}>Đơn giá</th><th className="font-medium text-right">Thành tiền</th>
              {show && <><th className="font-medium text-right">Vốn</th><th className="font-medium text-right">Lãi</th></>}</tr></thead>
              <tbody>{cur.lines.map((l, i) => <tr key={i} className="border-t border-line"><td>{fullName(l)}</td><td>{l.qty} {l.unit}</td><td className={`text-right ${show ? 'max-sm:hidden' : ''}`}>{fmt(l.total / l.qty)}</td><td className="text-right">{fmt(l.total)}</td>
                {show && <><td className="text-right" data-c>{cf(k.lc[i])}</td><td className={`text-right ${l.total - k.lc[i] < 0 ? 'text-danger' : ''}`} data-p>{cf(l.total - k.lc[i])}</td></>}</tr>)}</tbody></table>
            {cur.t && cur.t.total !== cur.t.sub && <div className="text-right text-[12px] text-muted num" data-testid="h-tot">Tạm tính {fmt(cur.t.sub)}{cur.t.disc > 0 && ` · giảm −${fmt(cur.t.disc)}`}{cur.t.pts > 0 && ` · điểm −${fmt(cur.t.pts)}`}{cur.t.fee > 0 && ` · phí giao +${fmt(cur.t.fee)}`}{cur.t.dep > 0 && ` · cọc −${fmt(cur.t.dep)}`}{cur.t.ret > 0 && ` · trả hàng −${fmt(cur.t.ret)}`}{cur.t.bot > 0 && ` · bớt lẻ −${fmt(cur.t.bot)}`}</div>}
            <div className="text-right"><b className="text-[17px] num">Tổng {fmt(cur.t?.total ?? total(cur))}đ</b></div>
            {/* POS-2 C4: Vốn HĐ · Lãi HĐ (vốn lúc bán) · phiếu trả: "sau trả" (vốn hàng trả = vốn lúc bán của dòng gốc) */}
            {show && <div className="costbox num" data-testid="h-cost"><b>Vốn HĐ</b> {cf(k.cost)}{k.est && <span className="tag ml-1" title="HĐ bán trước khi máy chủ lưu vốn từng dòng: tạm tính theo vốn hiện tại">vốn hiện tại (ước)</span>}
              {(cur.xf ?? 0) > 0 && <> · trả xe ngoài −{fmt(cur.xf!)}</>} · <b>Lãi HĐ <span className={k.prof < 0 ? 'text-danger' : ''}>{cf(k.prof)}</span> ({String(k.pct).replace('.', ',')}%)</b>
              {ret.length > 0 && (() => { const rf = ret.reduce((s, r) => s + r.refund, 0), known = ret.every((r) => r.c != null), rc = ret.reduce((s, r) => s + (r.c ?? 0), 0);
                return <><br />Phiếu trả: trả lại {fmt(rf)}đ{known ? <>, vốn hàng về {cf(rc)} → <b>sau trả: lãi {cf(k.prof - (rf - rc))}</b></> : ' (chưa có vốn hàng trả lúc bán)'}</>; })()}</div>}
            <div className="rounded-lg border border-line bg-surface-2 p-2 text-[12px]"><b>Thanh toán:</b> {cur.pay}
              {cur.given && <><br /><b>Khách đưa</b> {fmt(cur.given.cash)}{Object.keys(cur.given.notes).length > 0 && ` (${denTxt(cur.given.notes)})`} · <b>thối</b> {fmt(cur.given.change)}</>}</div>
            {cur.note && <div className="rounded-lg border border-line p-2 text-[12px]"><b>Ghi chú:</b> {cur.note}</div>}
            {cur.ret && <div className="text-[12px] text-muted">Đổi từ HĐ {cur.ret}</div>}
            {shorts.map((x) => <div key={x.id} className="alert warn" data-testid="bth-box"><span className="flex-1"><b>Khách báo thiếu</b> ({x.by}): {x.what}{x.note && ` · “${x.note}”`} → <b>{x.st === 'kiem' ? 'đang kiểm' : x.end}</b></span>
              {x.st === 'kiem' && onShort && <button className="btn sm pri" onClick={() => onShort(x)}>Xử lý</button>}</div>)}
            {ret.map((r) => <div key={r.no} className="alert warn"><span>Phiếu {r.no}: trả −{fmt(r.refund)}{r.ex ? ` · đổi lấy +${fmt(r.ex)}` : ''} ({r.how}) · {r.reason}</span></div>)}
          </div>
  );
}

/* GN2-5: Xem HĐ đè lên trang đang làm, chỉ xem + In lại (không Đổi / Trả, không Mua lại) */
/* DT-3 C1: Đối tác mở HĐ tại chỗ · HĐ ngoài sổ 90 ngày trên máy: tải riêng HĐ đó từ máy chủ · acts: nút thêm (Đổi / Trả ở POS) */
export function InvModal({ no, onClose, acts }: { no: string; onClose: () => void; acts?: React.ReactNode }) {
  const pos = usePos(), h0 = pos.hist.find((x) => x.no === no);
  const q = useQuery({ queryKey: ['inv1', no], enabled: !h0 && !MOCK, queryFn: () => api.get<{ invoices: Invoice[] }>('sales/invoices?no=' + encodeURIComponent(no)) });
  const h = h0 ?? q.data?.invoices[0];
  return (
    <Modal size="md" title={'Xem HĐ ' + no} onClose={onClose} footer={<button className="btn pri" autoFocus onClick={onClose}>Đóng · Esc</button>}>
      {h ? <InvDetail cur={h} acts={acts} /> : q.isLoading ? <p className="text-muted">Đang tải…</p> : <p className="text-muted" data-testid="inv-none">Không tìm thấy HĐ {no}.</p>}
    </Modal>
  );
}

/* P22 hộp TRẢ HÀNG chỉ để trả; "⇄ Đổi hàng" (Alt+D) → bill mới + ngăn kéo hàng trả cạnh giỏ. Mở lại từ ngăn kéo = sửa hàng trả. Quá hạn đổi / trả cần PIN */
const REASON = ['Đổi ý', 'Hàng lỗi', 'Nhầm loại', 'Khác'], BACK = [['kho', 'Nhập lại kho bán'], ['loi', 'Hàng lỗi – chờ xử lý']] as const;
export function RetModal({ h, edit, pg, onClose, onDone }: { h: Invoice; edit?: Ret; pg?: string; onClose: () => void; onDone: () => void }) {
  const pos = usePos(), c = customers.find((x) => x.id === h.cid) ?? walk, over = h.day > shop.retDays;
  const [rq, setRq] = useState<number[]>(() => edit?.rq ?? h.lines.map(() => 0));
  const [reason, setReason] = useState(edit?.reason ?? 'Đổi ý'), [back, setBack] = useState<Ret['back']>(edit?.back ?? 'kho'), [how, setHow] = useState('Tiền mặt');
  const r0 = retCalc(h, rq), box = useRef<HTMLDivElement>(null);
  /* HH-5a trả lẻ thành phần combo (chỉ trả, theo bản chụp lúc bán): kq SL theo "dòng:thành phần", km số hoàn sửa tay */
  const [kq, setKq] = useState<Record<string, number>>({}), [km, setKm] = useState<Record<string, number>>({});
  const kids = h.lines.flatMap((l, i) => (l.kids ?? []).map((kd, k) => {
    const id = `${i}:${k}`, n = kq[id] ?? 0, sug = kidRefund(l.total, l.qty, l.kids!, k, n);
    return { id, i, k, kd, n, sug, refund: n ? km[id] ?? sug : 0 };
  }));
  const kTot = kids.reduce((a, x) => a + x.refund, 0), r = { ...r0, total: r0.total + kTot };
  useEffect(() => { box.current?.querySelector<HTMLInputElement>('#rq-0')?.focus(); }, []);
  const gate = (msg: string, go: (tok?: string) => void) => (over && !edit ? pos.askPin(`HĐ ${h.no} đã ${h.day} ngày, quá hạn đổi / trả ${shop.retDays} ngày. ${msg}`, go, undefined, 'tra_han') : go());
  const [busy, setBusy] = useState(false);
  const only = () => gate('Trả hàng.', async (tok) => {
    const k = { hd: h.no, rq, reason, back, total: r.total, rows: r.rows.filter((x) => x.q > 0).map((x) => ({ pid: x.l.pid, vid: x.l.vid, unit: x.l.unit, qty: x.q, refund: x.refund })) };
    let srv: string | undefined;
    if (!MOCK) { /* bước 7a: phiếu trả lưu máy chủ (tồn về kho / hàng lỗi, hoàn tiền hoặc trừ nợ); quá hạn đổi trả: máy chủ kiểm mã duyệt */
      setBusy(true);
      try { srv = (await post<{ no: string }>('sales/returns', { hd: h.no, how, back, reason, appr: tok, rows: [...r.rows.map((x, i) => ({ i, qty: x.q, refund: x.refund })).filter((x) => x.qty > 0), ...kids.filter((x) => x.n > 0).map((x) => ({ i: x.i, k: x.k, qty: x.n, refund: x.refund }))] })).no; pos.cutLoad(); }
      catch (e) { setBusy(false); pos.toast('Chưa lưu được phiếu trả: ' + (e instanceof Error ? e.message : String(e))); return; }
    }
    const no = pos.retApply(k, how, 0, srv); onDone();
    pos.toast(`Phiếu ${no} · trả ${k.rows.length} dòng · hoàn khách ${fmt(k.total)}đ (${how.toLowerCase()}) · ${back === 'kho' ? 'đã nhập lại kho' : 'hàng lỗi chờ xử lý'}`);
  });
  const ex = () => gate('Đổi hàng.', (tok) => { pos.exchange(h, rq, reason, back, !!edit, tok, pg); onDone(); pos.toast(edit ? `Đã cập nhật hàng trả: −${fmt(r.total)}đ` : pg ? `Sửa đơn ${pg}: chọn hàng thêm cho vào giỏ${r.total > 0 ? ' · hàng bớt ở ngăn kéo cạnh giỏ' : ''} · lưu xong phiếu giao tự cập nhật` : 'Chọn hàng đổi cho vào giỏ như bán thường · hàng trả ở ngăn kéo cạnh giỏ'); });
  const chip = (on: boolean, t: string, f: () => void, dis = false) => <button key={t} className={`btn sm ${on ? 'pri' : ''}`} aria-pressed={on} disabled={dis} onClick={f}>{t}</button>;
  return (
    <Modal size="md" title={`${edit ? 'Sửa hàng trả' : pg ? `Sửa đơn ${pg}` : 'Trả hàng'} · HĐ ${h.no} · ${h.name} · ${histDay(h)}`} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Huỷ</button>
        {pg && !edit ? <button className="btn pri xl" id="rt-sua" onClick={ex} title="Tick món khách bớt (nếu có), rồi chọn hàng thêm trên giỏ">⇄ SỬA ĐƠN (bớt / thêm hàng)</button>
          : edit ? <button className="btn pri xl" disabled={!(r.total > 0) && !pos.bill.pg} onClick={ex}>CẬP NHẬT HÀNG TRẢ</button> : <>
          <button className="btn" data-k="d" disabled={!(r.total > 0) || kTot > 0} title={kTot > 0 ? 'Trả lẻ thành phần combo: chỉ trả · hoàn tiền' : 'Alt+D: chọn hàng đổi ngay trên giỏ rồi thanh toán như thường'} onClick={ex}>⇄ ĐỔI HÀNG</button>
          <button className="btn pri xl" disabled={!(r.total > 0) || busy} aria-busy={busy} onClick={only}>{busy ? 'ĐANG LƯU…' : 'CHỈ TRẢ · hoàn tiền'}</button></>}
      </>}>
      <div ref={box}>
        {over && !edit && <div className="alert warn mb-2" data-testid="rt-over"><span>HĐ đã <b>{h.day} ngày</b>, quá hạn đổi / trả {shop.retDays} ngày (Chủ đặt): cần PIN Người nhà / Chủ.</span></div>}
        <span className="text-[11.5px] text-muted">Tick dòng + gõ số lượng trả · hoàn theo giá đã bán</span>
        <div data-testid="rt-rows">
          {r.rows.map((x, i) => (
            <div key={i} className={`flex items-center gap-2 border-b border-line py-1.5 px-1 ${x.q > 0 ? 'bg-surface-2' : ''}`}>
              <label className="flex-1 min-w-0 flex gap-2 items-start"><input type="checkbox" className="mt-1" checked={x.q > 0} onChange={(e) => setRq(rq.map((v, j) => (j === i ? (e.target.checked ? x.l.qty : 0) : v)))} />
                <span><b>{fullName(x.l)}</b><br /><span className="text-[11.5px] text-muted num">đã mua {x.l.qty} {x.l.unit} × {fmt(x.l.total / x.l.qty)}</span>
                  {byId(x.l.pid).svc && <span className="block text-[11.5px] text-muted" data-testid="rt-svc">Công: mặc định không hoàn (đã làm). Tick = chưa làm → hoàn tiền công, bớt phải trả thợ.</span>}</span></label>
              <span className="text-[11.5px] text-muted">trả</span>
              <input id={'rq-' + i} className="fld !w-16 text-right font-bold num" inputMode="decimal" aria-label={'Số lượng trả ' + fullName(x.l)} value={rq[i] || ''}
                onChange={(e) => { const v = Math.min(x.l.qty, Math.max(0, parseFloat(e.target.value.replace(',', '.')) || 0)); setRq(rq.map((y, j) => (j === i ? v : y))); }} />
              <b className="num w-20 text-right">{x.q > 0 ? '−' + fmt(x.refund) : ''}</b>
            </div>
          ))}
          {kids.length > 0 && !edit && !pg && <div data-testid="rt-kids">{kids.map((x) => (
            <div key={x.id} className={`flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line py-1 pl-6 pr-1 text-[12.5px] ${x.n > 0 ? 'bg-surface-2' : ''}`} data-rk={x.id}>
              <span className="flex-1 min-w-[160px] text-muted">{x.kd.svc ? 'công chưa làm' : 'trả lẻ'}: <span className="text-fg">{kidTxt(x.kd, 1, x.kd.name)}</span> <span className="whitespace-nowrap">/ bộ</span></span>
              <input className="fld !w-16 !h-8 text-right num" inputMode="decimal" aria-label={'Trả lẻ ' + x.kd.name} value={x.n || ''}
                onChange={(e) => { const v = Math.min(x.kd.q * h.lines[x.i].qty, Math.max(0, parseFloat(e.target.value.replace(',', '.')) || 0)); setKq({ ...kq, [x.id]: v }); const m = { ...km }; delete m[x.id]; setKm(m); }} />
              {x.n > 0 && <span className="flex items-center gap-1 whitespace-nowrap"><input className="fld !w-24 !h-8 text-right num" inputMode="numeric" aria-label={'Hoàn ' + x.kd.name} value={fmt(x.refund)}
                onChange={(e) => setKm({ ...km, [x.id]: +e.target.value.replace(/\D/g, '') || 0 })} /><span className="text-[11px] text-muted num">gợi ý {fmt(x.sug)}</span></span>}
            </div>))}
            <p className="text-[11px] text-muted m-0 mt-1">Trả lẻ thành phần combo: hoàn gợi ý = giá combo × giá lẻ món đó ÷ tổng giá lẻ (sửa được) · hàng về kho lẻ.</p></div>}
        </div>
        <div className="grid gap-2 sm:grid-cols-2 mt-2">
          <div><span className="lbl">Lý do</span><div className="flex flex-wrap gap-1">{REASON.map((t) => chip(reason === t, t, () => setReason(t)))}</div></div>
          <div><span className="lbl">Hàng trả về</span><div className="flex flex-wrap gap-1">{BACK.map(([k, t]) => chip(back === k, t, () => setBack(k)))}</div></div>
        </div>
        <div className="flex justify-between items-baseline border-t-2 border-fg pt-1.5 mt-3" data-testid="rt-sum"><b>{edit ? 'TỔNG HÀNG TRẢ' : 'CỬA HÀNG HOÀN'}</b><b className="num text-[26px]">{fmt(r.total)}đ</b></div>
        {r.rows.some((x) => x.q > 0 && x.remain > 0 && x.refund < (x.q * x.l.total) / x.l.qty - 1) && <div className="text-[11.5px] text-muted">Phần khách giữ lại tính lại theo bậc giá (mua đủ số mới được giá sỉ).</div>}
        {!edit && <><span className="lbl mt-2">Chỉ trả: hoàn bằng</span>
          <div className="flex flex-wrap gap-1">{['Tiền mặt', 'Chuyển khoản', 'Trừ nợ'].map((t) => chip(how === t, t, () => setHow(t), t === 'Trừ nợ' && noDebt(c)))}</div>
          <p className="text-[11.5px] text-muted mb-0 mt-2">Khách muốn lấy hàng khác: bấm <b>⇄ ĐỔI HÀNG</b>, chọn hàng mới ngay trên giỏ rồi thanh toán như thường.</p></>}
        {pos.costOn && pos.canCost && <div className="costbox num mt-2">Vốn hàng trả {cf(r.rows.reduce((s, x) => s + costOf(byId(x.l.pid), x.l.vid) * x.q * unitOf(byId(x.l.pid), x.l.unit, x.l.vid).f, 0))}</div>}
      </div>
    </Modal>
  );
}

/* P22: hàng mới < hàng trả → HOÀN KHÁCH thay cho thu tiền */
export function RefundModal({ onClose, onDone }: { onClose: () => void; onDone: (how: string) => void }) {
  const pos = usePos(), b = pos.bill, c = b.cust, t = totals(b);
  const [how, setHow] = useState(b.pg ? 'Trừ COD' : 'Tiền mặt'); /* GN2-4: sửa đơn chưa giao → khách chưa trả phần này, trừ vào số thu khi giao */
  return (
    <Modal size="sm" title={`Hoàn khách · B${b.no} · đổi HĐ ${b.ret!.hd}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Quay lại</button><button className="btn pri xl" autoFocus data-testid="rf-ok" onClick={() => onDone(how)}>HOÀN {fmt(-t.grand)}đ</button></>}>
      <div className="flex justify-between"><span>Hàng mới</span><b className="num">{fmt(t.grand + t.ret)}</b></div>
      <div className="flex justify-between"><span>Hàng trả (HĐ {b.ret!.hd})</span><b className="num">−{fmt(t.ret)}</b></div>
      <div className="flex justify-between items-baseline border-t-2 border-fg pt-1.5 mt-2" data-testid="rf-sum"><b>HOÀN KHÁCH</b><b className="num text-[28px]">{fmt(-t.grand)}đ</b></div>
      <span className="lbl mt-3">Hoàn bằng</span>
      {b.pg && <p className="text-[12px] m-0 mb-1" data-testid="rf-cod">Đơn chưa giao: trừ vào số cần thu khi giao của phiếu {b.pg}, không hoàn tiền mặt.</p>}
      <div className="grid grid-cols-3 gap-1.5">{(b.pg ? ['Trừ COD'] : ['Tiền mặt', 'Chuyển khoản', 'Trừ nợ']).map((x) => <button key={x} className={`btn !h-11 ${how === x ? 'pri' : ''}`} aria-pressed={how === x} disabled={x === 'Trừ nợ' && noDebt(c)} onClick={() => setHow(x)}>{x}</button>)}</div>
    </Modal>
  );
}
