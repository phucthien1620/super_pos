import { soanTxt } from '../lib/soan';
import { CName, nickOf } from '../ui/CName';
import { phoneDup } from '../lib/party';
import { useEffect, useMemo, useRef, useState } from 'react';
import { invSale, invWar } from './prdocs';
import { ReprintModal } from './ReprintModal';
import { warSpan } from '../lib/war';
import { byId, customers, shop, walk } from '../data/mock';
import { cf } from '../lib/cc';
import { noDebt } from '../lib/payment';
import { costOf, fmt, specV, totals, unitOf } from '../lib/pricing';
import { chiaHoan, choNoi, intoWhy, retCalc, type Cho } from '../lib/ret';
import { kidRefund, kidTxt } from '../lib/combo';
import { match } from '../lib/search';
import { catItems, codeKeys, keyHit } from '../lib/scanq';
import { ScanBtn } from '../ui/Scan';
import { products } from '../data/mock';
import type { Invoice, Ret } from '../lib/types';
import { retCut } from '../lib/ud';
import { fullName } from '../lib/variant';
import { GO } from '../lib/go';
import { lnAmt, lnQ, phOf as phN } from '../lib/small';
import { K, Modal } from '../ui/Modal';
import { SrcBox } from '../pur/SrcBox';
import { Drop, Item } from '../ui/Drop';
import { PHONE, useMq } from '../ui/useMq';
import { ChevronLeft, IdCard, MoreHorizontal, PackageX, RotateCcw, UserPlus, UserRoundPen } from 'lucide-react';
import { CxModal } from './CxModal';
import { denTxt } from './PayModal';
import { usePos } from './usePos';
import { SnModal, snTxt } from './SnModal';
import { effWar, ROLES } from '../lib/items';
import { api, MOCK } from '../lib/api';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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

export function HistModal({ q0 = '', onClose, onRet }: { q0?: string; onClose: () => void; onRet: (h: Invoice, pre?: number[]) => void }) {
  const pos = usePos();
  const [per, setPer] = useState(0), [q, setQ] = useState(q0), [sel, setSel] = useState<string | null>(null), [bt, setBt] = useState<{ h?: Invoice; s?: Short } | null>(null), [cx, setCx] = useState<Invoice | null>(null);
  const shs = useShorts().data ?? [], shOf = (no: string) => shs.find((x) => x.hd === no && x.st === 'kiem') ?? shs.find((x) => x.hd === no); /* BH-1 */
  /* QS-1 C2: quét / gõ mã hàng (mã hãng, tự sinh, Mã số, Mã SP, mã loại) → HĐ có món đó; dòng khớp tô đậm, Trả hàng tick sẵn */
  const its = useMemo(() => catItems(products), []), ks = useMemo(() => codeKeys(its, q), [its, q]), hitL = (h: Invoice) => h.lines.flatMap((l, i) => (keyHit(ks, l.pid, l.vid) ? [i] : []));
  const list = pos.hist.filter((h) => (q.trim() ? true : h.day <= per) && (ks.size > 0 && hitL(h).length > 0 || match(q, `${h.no} ${h.tam ?? ''} ${h.name} ${nickOf(h.cid) ?? ''} ${phOf(h)} ${h.pay} ${h.lines.map((l) => { const p = byId(l.pid); return p.name + ' ' + p.alias; }).join(' ')}`))).reverse();
  const cur = list.find((h) => h.no === sel) ?? list[0], ph = useMq(PHONE), [det, setDet] = useState(false); /* HDX-1 R1 a: điện thoại danh sách ↔ chi tiết 2 màn */
  const today = pos.hist.filter((h) => !h.day);
  return (
    <Modal size="lg" title={`Hoá đơn · ${list.length} HĐ${q.trim() ? ' (mọi ngày)' : ''}`} onClose={onClose}>
      {pos.costOn && pos.canCost && (() => { const ks = today.map(invProfit), tr = ks.reduce((s, k) => s + k.rev, 0), tc = ks.reduce((s, k) => s + k.cost, 0), tp = ks.reduce((s, k) => s + k.prof, 0);
        return <div className="costbox num mb-2" data-testid="h-day"><b>Hôm nay:</b> doanh thu {fmt(tr)}đ · vốn {cf(tc)} · <b>lãi {cf(tp)} ({tr ? Math.round((tp * 100) / tr) : 0}%)</b> · theo vốn lúc bán{ks.some((k) => k.est) && ' (có HĐ ước theo vốn hiện tại)'}</div>; })()}
      <div className="grid gap-3 md:grid-cols-[300px_minmax(0,1fr)] h-full min-h-0">
        <div className={`flex flex-col gap-1.5 min-h-0 ${ph && det ? 'hidden' : ''}`}>
          <div className="flex gap-1" role="radiogroup" aria-label="Khoảng thời gian" data-testid="h-per">
            {([[0, 'Hôm nay'], [6, '7 ngày'], [29, '30 ngày']] as const).map(([d, t]) => <button key={d} role="radio" aria-checked={per === d && !q.trim()} className={`btn sm flex-1 ${per === d && !q.trim() ? 'pri' : ''}`} onClick={() => { setPer(d); setQ(''); }}>{t}</button>)}
          </div>
          <div className="flex gap-1"><input id="h-q" className="fld flex-1 min-w-0" autoFocus aria-label="Tìm hoá đơn" placeholder="Khách / SĐT / số HĐ / tên hàng / quét mã" value={q} onChange={(e) => setQ(e.target.value)} />
            <ScanBtn target="#h-q" once enter={false} items={() => its} /></div>
          <div className="flex flex-col overflow-auto min-h-0" data-testid="h-list">{/* HDX-1: mỗi HĐ 2 dòng (số HĐ + tổng · giờ + khách) + nhãn */}
            {list.map((h) => { const owe = /Ghi nợ ([\d.]+)/.exec(h.pay)?.[1];
              return <button key={h.no} onClick={() => { setSel(h.no); if (ph) setDet(true); }} aria-current={(!ph && h === cur) || undefined} className={`flex flex-col gap-0.5 text-left p-2 border-b border-line cursor-pointer min-w-0 ${!ph && h === cur ? 'bg-primary/12' : 'hover:bg-surface-2'}`}>
                <span className="flex items-baseline gap-2 min-w-0"><b className="flex-1 min-w-0 whitespace-nowrap">HĐ {h.no}</b><b className="num whitespace-nowrap">{fmt(total(h))}</b></span>
                <span className="flex min-w-0 text-[11.5px] text-muted"><span className="truncate min-w-0" title={`${histDay(h)} · ${h.name}`}>{histDay(h)} · <CName name={h.name} cid={h.cid} /></span>{phOf(h) && <b className="flex-none whitespace-nowrap ml-1 text-fg num" data-testid="h-ph">· {phOf(h)}</b>}</span>
                {(owe || h.tam || pos.rets.some((r) => r.hd === h.no) || shOf(h.no) || h.lines.some((l) => l.pid === GO)) && <span className="flex flex-wrap gap-1">{h.tam && <span className="tag" data-testid="h-tam" title={`Bán lúc mất kết nối · gửi lên ${h.gui}`}>số tạm {h.tam}</span>}{owe && <span className="tag bad">Nợ {owe}</span>}{h.lines.some((l) => l.pid === GO) && <span className="tag border-dashed" data-testid="h-hgo" title="HĐ có hàng gõ tay">có gõ tay</span>}{pos.rets.some((r) => r.hd === h.no) && <span className="tag warn">đã đổi / trả</span>}<ShortTag s={shOf(h.no)} /></span>}
              </button>; })}
            {!list.length && <p className="text-muted text-center py-6">Không có hoá đơn</p>}
            {!MOCK && <a className="text-[11.5px] text-muted underline px-2 py-2" href="#/so-chung-tu" data-testid="h-books" onClick={onClose}>Cũ hơn 30 ngày? Tìm trong Sổ chứng từ ›</a>}
          </div>
        </div>
        {ph && !det ? null : cur ? <InvDetail cur={cur} hl={ks.size ? hitL(cur) : undefined} back={ph ? () => setDet(false) : undefined} onRet={() => onRet(cur, ks.size ? hitL(cur) : undefined)} onAgain={() => { onClose(); pos.buyAgain(cur); }}
          more={<>{!MOCK && <Item testid="bth-open" onClick={() => { const x = shOf(cur.no); setBt(x?.st === 'kiem' ? { s: x } : { h: cur }); }}><PackageX />Khách báo thiếu hàng…</Item>}
            {!MOCK && <Item testid="h-cx" onClick={() => setCx(cur)}><UserRoundPen />Đổi khách…</Item>}
            {cur.wph && !phoneDup(customers, cur.wph) && <Item testid="h-mk" onClick={() => { onClose(); location.hash = '#/doi-tac?tao=' + cur.no; }}><UserPlus />Tạo hồ sơ khách từ SĐT</Item>}</>}
          shorts={shs.filter((x) => x.hd === cur.no)} onShort={(x) => setBt({ s: x })} />
          : <p className="text-muted">Chọn một hoá đơn ở bên trái</p>}
      </div>
      {bt && <ShortModal h={bt.h} s={bt.s} onClose={() => setBt(null)} />}
      {cx && <CxModal h={cx} onClose={() => setCx(null)} />}
    </Modal>
  );
}

/* chi tiết một HĐ (sổ Hoá đơn) · GN2-5: dùng lại ở hộp Xem HĐ chỉ xem (Giao nhận, Việc cần làm) */
/* BH-5 W5: model / serial dòng HĐ + "Ghi serial" sau khi bán (không đổi tiền / tồn / sổ; máy chủ ghi người + lúc sửa) */
/* BHI-1 W3: dòng có BH → "BH 12 tháng → 01/12/2027" (quá hạn ghi chữ "hết hạn") + ghi chú BH lưu lúc bán (chỉ xem) */
function BhCell({ h, l }: { h: Invoice; l: Invoice['lines'][number] }) {
  const w = byId(l.pid) ? invWar(l) : 'Không';
  if (w === 'Không') return null;
  const sp = warSpan(w, invSale(h));
  return <span className="block text-[11.5px] text-muted font-normal" data-testid="h-bh"><span className="tag !text-[11px]">BH {sp ? `${sp.text} → ${sp.to}${sp.exp ? ' · hết hạn' : ''}` : w}</span>
    {l.bh?.n && <i className="block text-fg [overflow-wrap:anywhere]" data-testid="h-bhn">Ghi chú BH: {l.bh.n}</i>}</span>;
}
function SnCell({ no, i, l }: { no: string; i: number; l: Invoice['lines'][number] }) {
  const pos = usePos(), [bh, setBh] = useState(l.bh), [o, setO] = useState(false), p = byId(l.pid);
  if (!p || (l.wty ?? effWar(p)) === 'Không') return null;
  const last = bh?.log?.at(-1);
  return <span className="block text-[11.5px] text-muted font-normal" data-testid="h-sn" data-i={i}>{snTxt(bh)}{' '}
    <button type="button" className="btn sm ghost !h-6 !px-1.5 text-fg" data-testid="h-sn-ed" onClick={() => setO(true)}>{bh?.m || bh?.sn?.length ? 'Sửa serial' : 'Ghi serial'}</button>
    {last && <span className="block" data-testid="h-sn-log">Sửa {new Date(last.at).toLocaleDateString('vi-VN')} bởi {last.by}: {last.t}</span>}
    {o && <SnModal pid={l.pid} name={fullName(l)} qty={l.qty} init={bh} hd={no} onClose={() => setO(false)} onSave={async (v) => {
      const r = MOCK ? { bh: { ...bh, ...v, log: [...(bh?.log ?? []), { by: ROLES[pos.role], at: new Date().toISOString(), t: snTxt(v) || 'xoá model / serial' }] } }
        : await api.post<{ bh: NonNullable<typeof bh> }>(`sales/invoices/${no}/sn`, { i, ...v });
      l.bh = r.bh; setBh(r.bh); pos.toast(`${no}: đã ghi model / serial`); }} />}</span>;
}

function InvDetail({ cur, acts, shorts = [], onShort, onRet, onAgain, more, back, hl }: { cur: Invoice; acts?: React.ReactNode; shorts?: Short[]; onShort?: (s: Short) => void; hl?: number[] /* QS-1 C2: dòng khớp mã quét */;
  onRet?: () => void; onAgain?: () => void; more?: React.ReactNode; back?: () => void }) {
  /* HDX-1 (DUYỆT WIREFRAME hdx-1.html, "đồng ý" 2026-11-24): đầu khung số HĐ + nhãn + Tổng to · bảng thông tin 2 cột · thanh nút Đổi / Trả · In lại · Mua lại · ⋯ ·
     bảng hàng (loại · thông số dòng xám, cột số không ngắt dòng; điện thoại mỗi món 2 dòng) · khối dưới theo thứ tự cố định. Dùng chung Giao nhận / Đối tác / Việc (InvModal). */
  const pos = usePos(), ret = pos.rets.filter((r) => r.hd === cur.no), show = pos.costOn && pos.canCost, k = invProfit(cur), ph = useMq(PHONE);
  const owe = /Ghi nợ ([\d.]+)/.exec(cur.pay)?.[1], cust = cur.cid && cur.cid !== 'walk' ? cur.cid : '';
  const [rp, setRp] = useState(false); /* BHI-1 W3: In lại… chọn phiếu / khổ trước khi in */
  const items = <>{ph && onAgain && <Item testid="h-again" onClick={onAgain}><RotateCcw />Mua lại</Item>}{more}{cust && <Item testid="h-cust" onClick={() => { location.hash = '#/doi-tac?kh=' + encodeURIComponent(cust); }}><IdCard />Mở thẻ khách</Item>}</>;
  const hasMore = (ph && !!onAgain) || !!more || !!cust;
  const bar = <div className={`flex flex-wrap items-center gap-1.5 ${ph && back ? 'sticky bottom-0 z-10 bg-surface border-t border-line -mx-3 px-3 py-2 mt-auto [&>.btn]:flex-1 [&>.btn]:!h-11' : ''}`} data-testid="h-acts">
    {onRet && <button className="btn pri" data-k="d" onClick={onRet}>Đổi / Trả<span className="max-sm:hidden"> · Alt+D</span></button>}
    <button className="btn" data-testid="h-reprint" aria-haspopup="dialog" onClick={() => setRp(true)}>{cur.pr === false ? 'In bill…' : 'In lại…'}</button>
    {rp && <ReprintModal h={cur} onClose={() => setRp(false)} />}
    {!ph && onAgain && <button className="btn" data-testid="h-again" title="POS-12: bill mới cùng khách, cùng hàng + SL, giá tính theo hiện tại" onClick={onAgain}>Mua lại</button>}
    {acts}
    {hasMore && <Drop right up={ph} testid="h-more" title="Khách báo thiếu · Tạo hồ sơ từ SĐT · Mở thẻ khách" className="btn" label={<MoreHorizontal aria-label="Thêm" />}>{items}</Drop>}
  </div>;
  return (
          <div className="min-w-0 flex flex-col gap-2" data-testid="h-detail">
            {back && <button className="btn ghost sm self-start" data-testid="h-back" onClick={back}><ChevronLeft />Danh sách</button>}
            <div className="flex items-start gap-2 flex-wrap" data-testid="h-head">
              <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1.5"><b className="text-[17px] whitespace-nowrap">HĐ {cur.no}</b>
                {owe && <span className="tag bad whitespace-nowrap" data-testid="h-owe">Ghi nợ {owe}</span>}{ret.length > 0 && <span className="tag whitespace-nowrap">Đã đổi / trả</span>}{cur.ret && <span className="tag whitespace-nowrap">Đổi từ HĐ {cur.ret}</span>}</div>
              <b className="text-[20px] num whitespace-nowrap" data-testid="h-total">{fmt(cur.t?.total ?? total(cur))}đ</b>
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[12.5px] m-0" data-testid="h-info">
              <dt className="text-muted whitespace-nowrap">Lúc</dt><dd className="m-0">{histDay(cur)}</dd>
              <dt className="text-muted whitespace-nowrap">Nhóm giá</dt><dd className="m-0">{cur.group}</dd>
              <dt className="text-muted whitespace-nowrap">Khách</dt><dd className="m-0 [overflow-wrap:anywhere]">{cur.name}{phOf(cur) && <> · <span data-testid="h-dph">SĐT <b className="text-fg num whitespace-nowrap">{phOf(cur)}</b></span></>}</dd>
              <dt className="text-muted whitespace-nowrap">Thu ngân</dt><dd className="m-0 [overflow-wrap:anywhere]">{cur.by}</dd>
            </dl>
            {!(ph && back) && bar}
            {ph ? <div className="flex flex-col" data-testid="h-lines">{cur.lines.map((l, i) => <div key={i} data-hl={hl?.includes(i) || undefined} className={`border-t border-line py-1.5 text-[13px] ${hl?.includes(i) ? 'bg-primary/12 font-bold' : ''}`}>
                <b className="font-semibold [overflow-wrap:anywhere]">{fullName(l)}</b>{l.pid === GO && <span className="tag ml-1 whitespace-nowrap" data-testid="h-go" title="Hàng gõ tay: không có trong danh mục, không trừ kho">gõ tay</span>}{l.vid && byId(l.pid) && specV(byId(l.pid), l.vid) && <span className="block text-[11.5px] text-muted">{specV(byId(l.pid), l.vid)}</span>}<SnCell no={cur.no} i={i} l={l} /><BhCell h={cur} l={l} />
                <span className="flex justify-between gap-2 num"><span className="min-w-0 text-muted">{lnAmt(l, l.total)}</span><b className="whitespace-nowrap">{fmt(l.total)}</b></span>
                {show && <span className="block text-[11.5px] text-muted num text-right">vốn {cf(k.lc[i])} · lãi {cf(l.total - k.lc[i])}</span>}</div>)}</div>
            : <table className="w-full text-[12.5px] num" data-testid="h-lines"><thead><tr className="text-muted text-left"><th className="font-medium">Hàng</th><th className="font-medium text-right">SL</th><th className="font-medium text-right">Đơn giá</th><th className="font-medium text-right">Thành tiền</th>
              {show && <><th className="font-medium text-right">Vốn</th><th className="font-medium text-right">Lãi</th></>}</tr></thead>
              <tbody>{cur.lines.map((l, i) => <tr key={i} data-hl={hl?.includes(i) || undefined} className={`border-t border-line align-top ${hl?.includes(i) ? 'bg-primary/12 font-bold' : ''}`}><td className="py-1 pr-2 [overflow-wrap:anywhere]">{fullName(l)}{l.pid === GO && <span className="tag ml-1 whitespace-nowrap" data-testid="h-go" title="Hàng gõ tay: không có trong danh mục, không trừ kho">gõ tay</span>}{l.vid && byId(l.pid) && specV(byId(l.pid), l.vid) && <span className="block text-[11.5px] text-muted">{specV(byId(l.pid), l.vid)}</span>}<SnCell no={cur.no} i={i} l={l} /><BhCell h={cur} l={l} /></td>
                <td className="py-1 text-right whitespace-nowrap">{lnQ(l)}</td><td className="py-1 text-right whitespace-nowrap pl-2">{phN(l.as).n > 1 ? fmt(l.total / phN(l.as).n) : fmt(l.total / l.qty) + (l.as ? '/' + l.unit : '')}</td><td className="py-1 text-right whitespace-nowrap pl-2">{fmt(l.total)}</td>
                {show && <><td className="text-right whitespace-nowrap pl-2" data-c>{cf(k.lc[i])}</td><td className={`text-right whitespace-nowrap pl-2 ${l.total - k.lc[i] < 0 ? 'text-danger' : ''}`} data-p>{cf(l.total - k.lc[i])}</td></>}</tr>)}</tbody></table>}
            {cur.t && cur.t.total !== cur.t.sub && <div className="text-right text-[12px] text-muted num" data-testid="h-tot">Tạm tính {fmt(cur.t.sub)}{cur.t.disc > 0 && ` · giảm −${fmt(cur.t.disc)}`}{cur.t.pts > 0 && ` · điểm −${fmt(cur.t.pts)}`}{cur.t.fee > 0 && ` · phí giao +${fmt(cur.t.fee)}`}{cur.t.dep > 0 && ` · cọc −${fmt(cur.t.dep)}`}{cur.t.ret > 0 && ` · trả hàng −${fmt(cur.t.ret)}`}{cur.t.bot > 0 && ` · bớt lẻ −${fmt(cur.t.bot)}`}</div>}
            <div className="text-right"><b className="text-[17px] num">Tổng {fmt(cur.t?.total ?? total(cur))}đ</b></div>
            <div className="rounded-lg border border-line bg-surface-2 p-2 text-[12px]"><b>Thanh toán:</b> {cur.pay}
              {cur.given && <><br /><b>Khách đưa</b> {fmt(cur.given.cash)}{Object.keys(cur.given.notes).length > 0 && ` (${denTxt(cur.given.notes)})`} · <b>thối</b> {fmt(cur.given.change)}</>}</div>
            {/* POS-2 C4: Vốn HĐ · Lãi HĐ (vốn lúc bán) · phiếu trả: "sau trả" (vốn hàng trả = vốn lúc bán của dòng gốc) */}
            {show && <div className="costbox num" data-testid="h-cost"><b>Vốn HĐ</b> {cf(k.cost)}{k.est && <span className="tag ml-1" title="HĐ bán trước khi máy chủ lưu vốn từng dòng: tạm tính theo vốn hiện tại">vốn hiện tại (ước)</span>}
              {(cur.xf ?? 0) > 0 && <> · trả xe ngoài −{fmt(cur.xf!)}</>} · <b>Lãi HĐ <span className={k.prof < 0 ? 'text-danger' : ''}>{cf(k.prof)}</span> ({String(k.pct).replace('.', ',')}%)</b>
              {ret.length > 0 && (() => { const rf = ret.reduce((s, r) => s + r.refund, 0), known = ret.every((r) => r.c != null), rc = ret.reduce((s, r) => s + (r.c ?? 0), 0);
                return <><br />Phiếu trả: trả lại {fmt(rf)}đ{known ? <>, vốn hàng về {cf(rc)} → <b>sau trả: lãi {cf(k.prof - (rf - rc))}</b></> : ' (chưa có vốn hàng trả lúc bán)'}</>; })()}</div>}
            {cur.note && <div className="rounded-lg border border-line p-2 text-[12px]"><b>Ghi chú:</b> {cur.note}</div>}
            {cur.cx?.map((x, i) => <div key={i} className="border-l-[3px] border-fg pl-2 text-[12px] [overflow-wrap:anywhere]" data-testid="h-cxlog">Đổi khách: {x.from} → <b>{x.to}</b> · "{x.why}" · {x.by}{x.ok && x.ok !== x.by ? ` (duyệt ${x.ok})` : ''} · {new Date(x.at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</div>)}
            {!!cur.soan?.who.length && <div className="text-[12px] text-muted" data-testid="h-soan">Người soạn (nội bộ): <b className="text-fg">{soanTxt(cur.soan)}</b>{cur.soan.hist?.length ? ' · đổi: ' + cur.soan.hist.join(' · ') : ''}</div>}
            {shorts.map((x) => <div key={x.id} className="alert warn" data-testid="bth-box"><span className="flex-1"><b>Khách báo thiếu</b> ({x.by}): {x.what}{x.note && ` · “${x.note}”`} → <b>{x.st === 'kiem' ? 'đang kiểm' : x.end}</b></span>
              {x.st === 'kiem' && onShort && <button className="btn sm pri" onClick={() => onShort(x)}>Xử lý</button>}</div>)}
            {ret.map((r) => <div key={r.no} className="alert warn"><span>Phiếu {r.no}: trả −{fmt(r.refund)}{r.ud && <span data-testid="h-retud">{(r.ud.vc ?? []).map((x) => x.st === 'huy' ? ` · huỷ phiếu ${x.code}` : ` · trừ phiếu ${x.code} ${fmt(x.cut)}`).join('')}{r.ud.ud ? ` · trừ hỗ trợ giao ${fmt(r.ud.ud)}` : ''}</span>}{r.ex ? ` · đổi lấy +${fmt(r.ex)}` : ''} ({r.how}) · {r.reason}</span></div>)}
            {ph && back && bar}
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
    <Modal size="md" title={'Xem HĐ ' + no} onClose={onClose} footer={<button className="btn pri" autoFocus onClick={onClose}>Đóng<K>Esc</K></button>}>
      {h ? <InvDetail cur={h} acts={acts} /> : q.isLoading ? <p className="text-muted">Đang tải…</p> : <p className="text-muted" data-testid="inv-none">Không tìm thấy HĐ {no}.</p>}
    </Modal>
  );
}

/* P22 hộp TRẢ HÀNG chỉ để trả; "⇄ Đổi hàng" (Alt+D) → bill mới + ngăn kéo hàng trả cạnh giỏ. Mở lại từ ngăn kéo = sửa hàng trả. Quá hạn đổi / trả cần PIN */
const REASON = ['Đổi ý', 'Hàng lỗi', 'Nhầm loại', 'Khác'], BACK = [['kho', 'Nhập lại kho bán'], ['loi', 'Hàng lỗi – chờ xử lý']] as const;
export function RetModal({ h, edit, pg, pre, onClose, onDone }: { h: Invoice; edit?: Ret; pg?: string; pre?: number[] /* QS-1 C2: dòng khớp mã quét, tick sẵn SL 1 */; onClose: () => void; onDone: () => void }) {
  const pos = usePos(), qc = useQueryClient(), c = customers.find((x) => x.id === h.cid) ?? walk, over = h.day > shop.retDays;
  const [rq, setRq] = useState<number[]>(() => edit?.rq ?? h.lines.map((l, i) => (pre?.includes(i) ? Math.min(1, l.qty) : 0)));
  /* QS-1 C2: quét mã trong hộp → tick dòng khớp (thêm 1, không quá SL đã mua) */
  const [sc, setSc] = useState(''), its = useMemo(() => catItems(products), []);
  const scan = () => {
    const ks = codeKeys(its, sc), i = h.lines.findIndex((l, j) => keyHit(ks, l.pid, l.vid) && rq[j] < l.qty), any = h.lines.some((l) => keyHit(ks, l.pid, l.vid));
    if (i >= 0) { setRq(rq.map((v, j) => (j === i ? Math.min(h.lines[i].qty, v + 1) : v))); pos.toast(`Trả ${fullName(h.lines[i])}: ${Math.min(h.lines[i].qty, rq[i] + 1)} ${h.lines[i].unit}`); }
    else pos.toast(any ? 'Đã trả hết số đã mua của món này' : `Mã ${sc.trim()} không có trong HĐ ${h.no}`);
    setSc('');
  };
  const [reason, setReason] = useState(edit?.reason ?? 'Đổi ý'), [back, setBack] = useState<Ret['back']>(edit?.back ?? 'kho'), [how, setHow] = useState('Tiền mặt');
  /* KM-1 đợt 3 W9: trả hàng chính kèm quà (dòng quà km.par) — mặc định khách trả cả quà (quà vào danh sách trả, hoàn 0đ) · giữ quà → trừ giá bán quà lúc bán vào tiền hoàn */
  const [giu, setGiu] = useState<Record<number, boolean>>({});
  const gifts = h.lines.map((l, j) => ({ l, j })).filter((x) => x.l.km?.par != null && x.l.km.par >= 0 && x.l.km.par < h.lines.length);
  const gN = (j: number) => { const g = h.lines[j], p = g.km!.par!, q = rq[p] ?? 0, pq = h.lines[p].qty; return q <= 0 ? 0 : q >= pq ? g.qty : Math.floor((g.qty * q) / pq + 1e-9); };
  const rqE = rq.map((v, j) => (h.lines[j].km?.par != null && !giu[h.lines[j].km!.par!] ? Math.max(v, gN(j)) : v));
  const ded = h.lines.map((_, i) => gifts.filter((g) => g.l.km!.par === i && giu[i]).reduce((a, g) => a + Math.round(((g.l.km!.v ?? 0) * gN(g.j)) / g.l.qty), 0));
  const rc = retCalc(h, rqE), r0 = { rows: rc.rows.map((x, i) => ({ ...x, refund: Math.max(0, x.refund - ded[i]) })), total: 0 }, box = useRef<HTMLDivElement>(null);
  r0.total = r0.rows.reduce((a, x) => a + x.refund, 0);
  const gDed = ded.reduce((a, x) => a + x, 0);
  /* HH-5a trả lẻ thành phần combo (chỉ trả, theo bản chụp lúc bán): kq SL theo "dòng:thành phần", km số hoàn sửa tay */
  const [kq, setKq] = useState<Record<string, number>>({}), [km, setKm] = useState<Record<string, number>>({}), [ng, setNg] = useState<{ pid: string; vid: string | null } | null>(null); /* NG-1 */
  const kids = h.lines.flatMap((l, i) => (l.kids ?? []).map((kd, k) => {
    const id = `${i}:${k}`, n = kq[id] ?? 0, sug = kidRefund(l.total, l.qty, l.kids!, k, n);
    return { id, i, k, kd, n, sug, refund: n ? km[id] ?? sug : 0 };
  }));
  const kTot = kids.reduce((a, x) => a + x.refund, 0), gross = r0.total + kTot;
  /* DTR-1: HĐ còn phiếu chờ khách lấy / chờ giao → trừ vào số chưa thu, đổi hàng gắn đúng phiếu đó (hỏi máy chủ lúc mở: máy khác có thể vừa giao) */
  const cq = useQuery({ queryKey: ['chotra', h.no], enabled: !MOCK, staleTime: 0, gcTime: 0, queryFn: () => api.get<{ pg: Cho | null; max: number }>('sales/ships?hd=' + encodeURIComponent(h.no)) });
  const max = MOCK ? Infinity : cq.data?.max ?? Infinity, gt = Math.min(gross, max), giam = gross - gt; /* DTR-2: bill có giảm giá → hoàn tối đa số khách đã trả */
  const cut = retCut(h, rqE, pos.rets, gt), r = { ...r0, total: gt - cut.cut }; /* UD-1 đợt 3: phiếu đã phát huỷ / trừ, trả hết đơn trừ hỗ trợ giao (máy chủ tính y hệt) */
  useEffect(() => { box.current?.querySelector<HTMLInputElement>('#rq-0')?.focus(); }, []);
  const cho = cq.data?.pg ?? null, wait = !MOCK && !cq.data, owe = cho && cho.left > 0 ? cho : null, ch = chiaHoan(r.total, cho);
  const pgA = pg ?? (cho?.st === 'cho' ? cho.no : undefined), ban = owe?.st === 'dang', noEx = !!owe && owe.st !== 'cho', rest = owe ? Math.max(0, owe.left - ch.tru) : 0;
  const gate = (msg: string, go: (tok?: string) => void) => (over && !edit ? pos.guard(`HĐ ${h.no} đã ${h.day} ngày, quá hạn đổi / trả ${shop.retDays} ngày. ${msg}`, go, undefined, 'tra_han') : go());
  const [busy, setBusy] = useState(false);
  const only = () => gate('Trả hàng.', async (tok) => {
    const k = { hd: h.no, rq: rqE, reason, back, total: r.total, ...(cut.vc.length || cut.cut ? { cut } : {}), rows: r.rows.filter((x) => x.q > 0).map((x) => ({ pid: x.l.pid, vid: x.l.vid, unit: x.l.unit, qty: x.q, refund: x.refund })) };
    let srv: string | undefined, hoan = k.total, txt = how;
    if (!MOCK) { /* bước 7a: phiếu trả lưu máy chủ (tồn về kho / hàng lỗi, hoàn tiền hoặc trừ nợ); quá hạn đổi trả: máy chủ kiểm mã duyệt */
      setBusy(true);
      try { const res = await post<{ no: string; refund?: number; hoan?: number; how?: string }>('sales/returns', { hd: h.no, how, back, reason, appr: tok, rows: [...r.rows.map((x, i) => ({ i, qty: x.q, refund: x.refund })).filter((x) => x.qty > 0), ...kids.filter((x) => x.n > 0).map((x) => ({ i: x.i, k: x.k, qty: x.n, refund: x.refund }))] }); srv = res.no; k.total = res.refund ?? k.total; hoan = res.hoan ?? k.total; txt = res.how ?? how; pos.cutLoad(); }
      catch (e) { setBusy(false); pos.toast('Chưa lưu được phiếu trả: ' + (e instanceof Error ? e.message : String(e))); return; }
    }
    const no = pos.retApply(k, txt, 0, srv); onDone();
    const tru = k.total - hoan, con = owe ? Math.max(0, owe.left - tru) : 0;
    if (cho) { void qc.invalidateQueries({ queryKey: ['ships'] }); void qc.invalidateQueries({ queryKey: ['ships-rem'] }); }
    pos.toast(`Phiếu ${no} · trả ${k.rows.length} dòng · ${tru > 0 ? `trừ ${fmt(tru)}đ chưa thu${con > 0 && !cho!.fail ? `, còn thu ${choNoi(cho)} ${fmt(con)}đ` : ''}${hoan > 0 ? ` · hoàn khách ${fmt(hoan)}đ (${how.toLowerCase()})` : ' · không hoàn tiền'}` : `hoàn khách ${fmt(hoan)}đ (${how.toLowerCase()})`} · ${back === 'kho' ? 'đã nhập lại kho' : 'hàng lỗi chờ xử lý'}`,
      con > 0 && cho?.how === 'lay' && cho.st === 'cho' ? { label: 'Mở gói · in lại tem', ms: 10000, fn: () => { dispatchEvent(new CustomEvent('ls-scan', { detail: cho.no })); } } : undefined);
  });
  /* TRG-1: giỏ đang mở có hàng → mặc định đổi vào chính bill đó (thanh toán một lần) */
  const b = pos.bill, why = edit || pgA ? 'x' : intoWhy(b, h), has = b.lines.length > 0, into = !why;
  const sw = has && into && b.cust.type === 'walk' && c.type !== 'walk', g0 = totals({ ...b, ret: undefined }).grand, g1 = sw ? totals({ ...b, ret: undefined, cust: c, group: null }).grand : g0;
  const ex = (inB = false) => gate('Đổi hàng.', (tok) => { pos.exchange(h, rqE, reason, back, !!edit, tok, pgA, inB, cho, max); onDone(); pos.toast(edit ? `Đã cập nhật hàng trả: −${fmt(r.total)}đ` : pgA ? `Sửa ${cho?.how === 'lay' ? 'gói' : 'đơn'} ${pgA}: chọn hàng thêm cho vào giỏ${r.total > 0 ? ' · hàng bớt ở ngăn kéo cạnh giỏ' : ''} · lưu xong phiếu tự cập nhật`
    : inB && has ? `Đã đổi vào B${b.no}: hàng trả −${fmt(r.total)}đ ở ngăn kéo cạnh giỏ${sw ? ` · B${b.no} chuyển sang ${c.name}${g1 !== g0 ? ` · giá giỏ tính lại: ${fmt(g0)} → ${fmt(g1)}` : ''}` : ''}` : 'Chọn hàng đổi cho vào giỏ như bán thường · hàng trả ở ngăn kéo cạnh giỏ'); });
  const exDis = !(r.total > 0) || kTot > 0 || gDed > 0 || noEx || wait, exT = noEx ? 'Khách chưa trả tiền HĐ này: chỉ trả hàng, rồi bán bill mới' : kTot > 0 || gDed > 0 ? 'Trả lẻ thành phần combo / khách giữ quà: chỉ trả · hoàn tiền' : 'Alt+D: chọn hàng đổi ngay trên giỏ rồi thanh toán như thường';
  const chip = (on: boolean, t: string, f: () => void, dis = false) => <button key={t} className={`btn sm ${on ? 'pri' : ''}`} aria-pressed={on} disabled={dis} onClick={f}>{t}</button>;
  return (
    <Modal size="md" title={`${edit ? 'Sửa hàng trả' : pg ? `Sửa đơn ${pg}` : 'Trả hàng'} · HĐ ${h.no} · ${h.name} · ${histDay(h)}`} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Huỷ</button>
        {pgA && !edit ? <>
          <button className={`btn ${pg ? '' : 'pri xl'}`} data-main={pg ? undefined : true} id="rt-only" disabled={!(gross > 0) || busy || wait} aria-busy={busy} onClick={only}>{busy ? 'ĐANG LƯU…' : `CHỈ TRẢ · ${ch.hoan > 0 ? `HOÀN ${fmt(ch.hoan)}đ` : ch.tru > 0 ? `TRỪ ${fmt(ch.tru)}đ` : 'bớt hàng'}`}</button>
          <button className={`btn ${pg ? 'pri xl' : ''}`} data-main={pg ? true : undefined} data-k="d" id="rt-sua" disabled={wait || kTot > 0 || gDed > 0} onClick={() => ex()} title="Alt+D: tick món khách bớt (nếu có), rồi chọn hàng thêm trên giỏ">⇄ {pg ? 'SỬA ĐƠN (bớt / thêm hàng)' : 'ĐỔI / THÊM HÀNG'}</button></>
          : edit ? <button className="btn pri xl" data-main disabled={wait || (!(r.total > 0) && !pos.bill.pg)} onClick={() => ex()}>CẬP NHẬT HÀNG TRẢ</button> : !has ? <>
          <button className="btn" data-k="d" disabled={exDis} title={exT} onClick={() => ex(into)}>⇄ ĐỔI HÀNG</button>
          <button className="btn pri xl" data-main disabled={!(gross > 0) || busy || wait || ban} aria-busy={busy} onClick={only}>{busy ? 'ĐANG LƯU…' : ch.tru > 0 && !ch.hoan ? 'CHỈ TRẢ · KHÔNG HOÀN TIỀN' : r.total > 0 ? `CHỈ TRẢ · HOÀN ${fmt(ch.hoan)}đ` : 'CHỈ TRẢ · hoàn tiền'}<span className="max-sm:hidden"> · Enter</span></button></> : <>
          {into ? <button className="btn" id="rt-new" disabled={exDis} title={exT} onClick={() => ex(false)}>Đổi ở bill mới</button>
            : <button className="btn" id="rt-into" disabled aria-describedby="rt-why">⇄ ĐỔI VÀO B{b.no}</button>}
          <button className="btn" id="rt-only" disabled={!(gross > 0) || busy || wait || ban} aria-busy={busy} onClick={only}>{busy ? 'ĐANG LƯU…' : owe && !ch.hoan ? 'CHỈ TRẢ · không hoàn tiền' : 'CHỈ TRẢ · hoàn tiền'}</button>
          <button className="btn pri xl" data-k="d" data-main id={into ? 'rt-into' : 'rt-new'} disabled={exDis} title={exT} onClick={() => ex(into)}>{into ? `⇄ ĐỔI VÀO B${b.no}` : '⇄ ĐỔI Ở BILL MỚI'}<span className="max-sm:hidden"> · Alt+D</span></button></>}
      </>}>
      <div ref={box}>
        {cho && !edit && (owe || cho.st === 'cho') && <div className={`alert ${owe ? 'warn' : ''} mb-2`} data-testid="rt-cho"><span>{ban ? <><b>Đang đi giao, chưa thu {fmt(owe!.left)}đ</b> ({cho.no}). Khách trả lại món nào thì ghi lúc người giao về ở Giao nhận.</>
          : cho.st !== 'cho' ? <><b>Giao thất bại, chưa thu {fmt(cho.left)}đ</b> ({cho.no}). Trả hàng chỉ nhận hàng về, không hoàn số chưa thu.</>
          : <><b>{cho.how === 'lay' ? 'Khách chưa lấy hàng' : 'Chưa giao hàng'} · {owe ? `chưa thu ${fmt(cho.left)}đ` : 'đã trả đủ tiền'}</b> ({cho.no}). {owe ? 'Hàng trả trừ vào số chưa thu. ' : ''}Đổi / thêm hàng thì máy cập nhật luôn phiếu này.</>}</span></div>}
        {cq.isError && <div className="alert bad mb-2" role="alert" data-testid="rt-err"><span className="flex-1">Chưa đọc được số tiền khách đã trả của HĐ này.</span><button className="btn sm max-sm:min-h-11" onClick={() => void cq.refetch()}>Thử lại</button></div>}
        {over && !edit && <div className="alert warn mb-2" data-testid="rt-over"><span>HĐ đã <b>{h.day} ngày</b>, quá hạn đổi / trả {shop.retDays} ngày (Chủ đặt): cần PIN Người nhà / Chủ.</span></div>}
        <div className="flex gap-1 mb-1"><input id="rt-scan" className="fld flex-1 min-w-0" autoComplete="off" aria-label="Quét mã hàng để tick dòng trả" placeholder="Quét / gõ mã hàng" value={sc}
          onChange={(e) => setSc(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && sc.trim()) { e.preventDefault(); scan(); } }} /><ScanBtn target="#rt-scan" items={() => its} /></div>
        <div className="flex flex-wrap items-center gap-2"><span className="text-[11.5px] text-muted flex-1 min-w-0">Tick dòng + gõ số lượng trả · hoàn theo giá đã bán<span className="max-sm:hidden"> · Enter sang dòng kế · Ctrl+Enter / dòng cuối = nút chính</span></span>
          <button type="button" className="btn sm max-sm:min-h-11" id="rt-all" onClick={() => { setRq(h.lines.map((l) => l.qty)); requestAnimationFrame(() => box.current?.closest('[data-modal]')?.querySelector<HTMLButtonElement>('[data-main]')?.focus()); }}>Trả hết</button></div>
        <div data-testid="rt-rows">
          {r.rows.map((x, i) => (
            <div key={i} className={`flex items-center gap-2 border-b border-line py-1.5 px-1 ${x.q > 0 ? 'bg-surface-2' : ''}`}>
              <label className="flex-1 min-w-0 flex gap-2 items-start"><input type="checkbox" className="mt-1" checked={x.q > 0} onChange={(e) => setRq(rq.map((v, j) => (j === i ? (e.target.checked ? x.l.qty : 0) : v)))} />
                <span><b>{fullName(x.l)}</b><br /><span className="text-[11.5px] text-muted num">đã mua {lnAmt(x.l, x.l.total)}</span>
                  {x.q > 0 && !byId(x.l.pid).svc && !byId(x.l.pid).cb && <button type="button" className="block text-[11.5px] underline text-muted" data-testid={'rt-ng-' + i} onClick={(e) => { e.preventDefault(); setNg({ pid: x.l.pid, vid: x.l.vid ?? null }); }}>Nguồn hàng (mua của ai)…</button>}
                  {byId(x.l.pid).svc && <span className="block text-[11.5px] text-muted" data-testid="rt-svc">Công: mặc định không hoàn (đã làm). Tick = chưa làm → hoàn tiền công, bớt phải trả thợ.</span>}</span></label>
              <span className="text-[11.5px] text-muted">trả</span>
              <input id={'rq-' + i} className="fld !w-16 text-right font-bold num" inputMode="decimal" aria-label={'Số lượng trả ' + fullName(x.l)} value={rqE[i] || ''}
                onChange={(e) => { const v = Math.min(x.l.qty, Math.max(0, parseFloat(e.target.value.replace(',', '.')) || 0)); setRq(rq.map((y, j) => (j === i ? v : y))); }}
                onKeyDown={(e) => { if (e.key !== 'Enter' || e.altKey) return; e.preventDefault(); /* POS-1 B2: Enter → dòng kế; dòng cuối / Ctrl+Enter → nút chính */
                  const nx = e.ctrlKey ? null : box.current?.querySelector<HTMLInputElement>('#rq-' + (i + 1)); if (nx) { nx.focus(); nx.select(); return; }
                  const m = box.current?.closest('[data-modal]')?.querySelector<HTMLButtonElement>('[data-main]'); if (m && !m.disabled) setTimeout(() => m.click()); }} />
              <b className="num w-20 text-right">{x.q > 0 ? '−' + fmt(x.refund) : ''}</b>
            </div>
          ))}
          {r.rows.map((x, i) => { const gs = gifts.filter((g) => g.l.km!.par === i); if (x.q <= 0 || !gs.length) return null; /* KM-1 W9 */
            return <div key={'km' + i} className="flex flex-col gap-1 border-b border-line py-1.5 pl-6 pr-1 text-[12.5px] bg-warning/8" data-testid={'rt-km-' + i}>
              <span><b>{fullName(x.l)}</b> kèm quà: {gs.map((g) => `${fullName(g.l)} ×${gN(g.j)}`).join(', ')}</span>
              <span className="flex flex-wrap gap-1" role="group" aria-label="Quà tặng khi trả">{chip(!giu[i], 'Khách trả cả quà', () => setGiu({ ...giu, [i]: false }))}{chip(!!giu[i], 'Khách giữ quà', () => setGiu({ ...giu, [i]: true }))}</span>
              {giu[i] && <span className="text-muted num" data-testid={'rt-kmded-' + i}>Trừ quà giữ lại (giá bán lúc bán): −{fmt(ded[i])}</span>}</div>; })}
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
        <div className="flex justify-between items-baseline border-t-2 border-fg pt-1.5 mt-3" data-testid="rt-sum"><b>{edit ? 'TỔNG HÀNG TRẢ' : 'CỬA HÀNG HOÀN'}</b><b className="num text-[26px]">{fmt(edit ? r.total : ch.hoan)}đ</b></div>
        {giam > 0 && <div className="alert mt-1 text-[12.5px]" data-testid="rt-giam"><span>Hàng trả {fmt(gross)}đ theo giá dòng, nhưng HĐ có giảm giá: chỉ hoàn tối đa <b className="num">{fmt(gt)}đ</b> khách đã trả (không hoàn {fmt(giam)}đ đã giảm).</span></div>}
        {owe && !edit && !ban && <div className="text-[12.5px] mt-1 grid gap-0.5" data-testid="rt-tru">
          <div className="flex justify-between gap-2"><span>Tiền hàng trả</span><span className="num">{fmt(ch.tru + ch.hoan)}</span></div>
          <div className="flex justify-between gap-2"><span>Trừ vào số chưa thu ({fmt(owe.left)})</span><span className="num font-semibold">−{fmt(ch.tru)}</span></div>
          {!owe.fail && <div className="flex justify-between gap-2 font-semibold"><span>Còn thu {choNoi(owe)}</span><span className="num" data-testid="rt-con">{fmt(rest)}đ</span></div>}</div>}
        {gross > 0 && (cut.vc.length > 0 || cut.ud > 0) && <div className="text-[12.5px] mt-1 grid gap-0.5" data-testid="rt-ud">{/* UD-1 đợt 3 */}
          <div className="flex justify-between text-muted"><span>Tiền hàng trả</span><span className="num">{fmt(gt)}</span></div>
          {cut.vc.map((x) => <div key={x.code} className="flex justify-between gap-2" data-vc={x.code}><span>Phiếu {x.code} {x.st === 'huy' ? 'chưa dùng → huỷ phiếu' : 'khách đã dùng → trừ'}</span><span className="num font-semibold">{x.st === 'tru' ? '−' + fmt(x.cut) : ''}</span></div>)}
          {cut.ud > 0 && <div className="flex justify-between gap-2"><span>Trả hết đơn → trừ hỗ trợ giao {h.t?.ud?.n ? `(${h.t.ud.n})` : ''}</span><span className="num font-semibold">−{fmt(cut.ud)}</span></div>}</div>}
        {r.rows.some((x) => x.q > 0 && x.remain > 0 && x.refund < (x.q * x.l.total) / x.l.qty - 1) && <div className="text-[11.5px] text-muted">Phần khách giữ lại tính lại theo bậc giá (mua đủ số mới được giá sỉ).</div>}
        {!edit && <>{(!owe || ch.hoan > 0) && <><span className="lbl mt-2">Chỉ trả: hoàn bằng</span>
          <div className="flex flex-wrap gap-1">{['Tiền mặt', 'Chuyển khoản', 'Trừ nợ'].map((t) => chip(how === t, t, () => setHow(t), t === 'Trừ nợ' && noDebt(c)))}</div></>}
          {noEx ? null : pgA ? <p className="text-[11.5px] text-muted mb-0 mt-2">Khách lấy thêm / đổi món khác: bấm <b>⇄ {pg ? 'SỬA ĐƠN' : 'ĐỔI / THÊM HÀNG'}</b>{has ? ' (mở bill riêng, bill đang bán giữ nguyên)' : ''}.</p> : !has ? <p className="text-[11.5px] text-muted mb-0 mt-2">Khách muốn lấy hàng khác: bấm <b>⇄ ĐỔI HÀNG</b>, chọn hàng mới ngay trên giỏ rồi thanh toán như thường.</p>
            : into ? <div className="alert mt-2 text-[12.5px]" data-testid="rt-into-note"><span>Bill đang mở <b>B{b.no}</b> có {b.lines.length} món ({fmt(g0)}đ){sw ? <> (khách mua nhanh). Đổi vào B{b.no} sẽ chuyển B{b.no} sang <b>{c.name}</b>; giá trong giỏ tính lại theo khách này.</> : <> của {b.cust.type === 'walk' ? 'khách mua nhanh' : b.cust.name}. Đổi vào B{b.no} thì thu hoặc hoàn một lần.</>}</span></div>
            : <p className="text-[12px] text-muted mb-0 mt-2" id="rt-why" data-testid="rt-why">Không đổi vào B{b.no} được: {why}</p>}</>}
        {pos.costOn && pos.canCost && <div className="costbox num mt-2">Vốn hàng trả {cf(r.rows.reduce((s, x) => s + costOf(byId(x.l.pid), x.l.vid) * x.q * unitOf(byId(x.l.pid), x.l.unit, x.l.vid).f, 0))}</div>}
      </div>
      {ng && <SrcBox pid={ng.pid} vid={ng.vid} q0={h.no} onClose={() => setNg(null)} />}
    </Modal>
  );
}

/* P22: hàng mới < hàng trả → HOÀN KHÁCH thay cho thu tiền */
export function RefundModal({ onClose, onDone }: { onClose: () => void; onDone: (how: string) => void }) {
  const pos = usePos(), b = pos.bill, c = b.cust, t = totals(b);
  const ch = !b.pg ? { tru: 0, hoan: -t.grand } : b.pgo ? chiaHoan(-t.grand, b.pgo) : { tru: -t.grand, hoan: 0 }; /* DTR-1 */
  const [how, setHow] = useState(ch.hoan > 0 ? 'Tiền mặt' : 'Trừ COD'); /* GN2-4: sửa đơn chưa giao → khách chưa trả phần này, trừ vào số thu khi giao */
  return (
    <Modal size="sm" title={`Hoàn khách · B${b.no} · đổi HĐ ${b.ret!.hd}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Quay lại</button><button className="btn pri xl" autoFocus data-testid="rf-ok" onClick={() => onDone(how)}>{ch.hoan > 0 ? `HOÀN ${fmt(ch.hoan)}đ` : `TRỪ ${fmt(ch.tru)}đ · KHÔNG HOÀN TIỀN`}</button></>}>
      <div className="flex justify-between"><span>Hàng mới</span><b className="num">{fmt(t.grand + t.ret)}</b></div>
      <div className="flex justify-between"><span>Hàng trả (HĐ {b.ret!.hd})</span><b className="num">−{fmt(t.ret)}</b></div>
      <div className="flex justify-between items-baseline border-t-2 border-fg pt-1.5 mt-2" data-testid="rf-sum"><b>HOÀN KHÁCH</b><b className="num text-[28px]">{fmt(ch.hoan)}đ</b></div>
      {b.pg && ch.tru > 0 && <div className="alert mt-2 text-[12.5px]" data-testid="rf-cod"><span><b>{b.pgo?.how === 'lay' ? 'Trừ số chưa thu' : 'Trừ COD'}:</b> khách chưa trả tiền phiếu {b.pg}{b.pgo && <> (chưa thu {fmt(b.pgo.left)}đ)</>} nên trừ {fmt(ch.tru)}đ vào số cần thu {choNoi(b.pgo)}{b.pgo && <>, còn <b className="num">{fmt(Math.max(0, b.pgo.left - ch.tru))}đ</b></>}{ch.hoan > 0 ? '. Phần khách đã trả mới hoàn.' : ', không hoàn tiền.'}</span></div>}
      {ch.hoan > 0 && <><span className="lbl mt-3">Hoàn bằng</span>
      <div className="grid grid-cols-3 gap-1.5">{['Tiền mặt', 'Chuyển khoản', 'Trừ nợ'].map((x) => <button key={x} className={`btn !h-11 ${how === x ? 'pri' : ''}`} aria-pressed={how === x} disabled={x === 'Trừ nợ' && noDebt(c)} onClick={() => setHow(x)}>{x}</button>)}</div></>}
    </Modal>
  );
}
