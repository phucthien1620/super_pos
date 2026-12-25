/* Báo giá · Đặt hàng (DUYỆT WIREFRAME Báo giá · Đặt hàng: docs/wireframes/bao-gia.html). E1: lập / sửa hàng ở giỏ POS (#/?new=… · #/?edit=…);
   trang này theo dõi, gửi khách (C4 · C5), ghi kết quả, đơn đặt: tiền (D1), giao hàng + thu cọc (Q5 · B3), trễ hẹn (D3). Bước 7c: dữ liệu ở máy chủ. */
import { Drop, Item } from '../ui/Drop';
import { goTo, ItemLink } from '../ui/Go';
import { askTxt } from '../ui/Sure';
import { Empty } from '../ui/Empty';
import { bgDays, telStats } from '../lib/bgl';
import { mainImg, Pic } from '../items/Gallery';
import { nb } from '../lib/nb';
import { ArrowLeft, Ban, Clock, ClipboardCopy, ClipboardList, CreditCard, Ellipsis, FileText, Menu, Package, Pause, Pencil, Play, Plus, Printer, ShoppingCart, Truck, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { quoteRules } from '../data/docs';
import { byId, customers, products, shop, walk } from '../data/mock';
import { Modal, K } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { docCust,
  age, CALLS, CH, callDue, closedVal, delivered, dm, dmIso, docTot, evalOf, expired, fuTxt, isOpen, isoToday, lateB, lineName, nearExp, needFollow, ordMoney, orderLate,
  depLeft, orderVals, recvOf, recvTxt, remain, reservedOf, sentInfo, shipLike, sumLines, total, waitLink, type Batch, type Doc, docQ, type DocLine,
} from '../lib/docs';
import { costOf, fmt, lvKey, stockOf, unitOf } from '../lib/pricing';
import { match } from '../lib/search';
import { asPart } from '../lib/small';
import { goDoc } from '../lib/go';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { keyBtn, usePageKeys, KeysBtn } from '../ui/Keys';
import { PhoneBar, PRadio } from '../ui/PhoneBar';
import { useMq } from '../ui/useMq';
import { BatchModal, CloseOrderModal, DocPick, DepModal, EvalBox, RecvModal, ResultModal } from './DocModals';
import { sumDoc } from './sumDoc';
import { PrintModal } from '../ui/Print';
import { PurModal, type PurInit } from '../pur/PurModal';

type Tab = 'quote' | 'order' | 'eval';
type Dlg = { k: 'res' | 'batch' | 'dep' | 'close' | 'telp'; no: string } | { k: 'recv'; no: string; n?: number };
const custOf = (d: Doc) => docCust(d); /* BGL-1 · BGL-3 */
const FILTERS: Record<'quote' | 'order', [string, string][]> = {
  quote: [['all', 'Tất cả'], ['open', 'Đang mở'], ['follow', 'Cần theo dõi / hết hạn'], ['won', 'Đã chốt'], ['lost', 'Không chốt'], ['tel', 'Báo giá ĐT']],
  order: [['all', 'Tất cả'], ['open', 'Đang giữ / giao dở'], ['follow', 'Treo lâu / trễ hẹn'], ['won', 'Hoàn tất'], ['lost', 'Đã huỷ / chốt thiếu']],
};

export function Status({ d }: { d: Doc }) {
  const ok = ['Chốt toàn phần', 'Hoàn tất', 'Giao một phần'].includes(d.status), dash = ['Không chốt', 'Đã huỷ', 'Chưa gửi'].includes(d.status), lb = lateB(d);
  return (
    <span className="inline-flex gap-1 flex-wrap">
      <span className={`tag ${ok ? 'ok' : dash ? 'bad' : ''}`}>{d.status}</span>
      {callDue(d) && <span className="tag warn">đến hẹn gọi lại</span>}
      {expired(d) && <span className="tag bad">HẾT HẠN</span>}
      {waitLink(d) ? <span className="tag warn">chờ lập bill/đơn</span> : nearExp(d) && !expired(d) && <span className="tag warn">sắp hết hạn</span>}
      {lb.length ? <span className="tag bad">trễ hẹn giao lần {lb.map((b) => b.n).join(', ')}</span> : orderLate(d) && <span className="tag warn">treo {age(d)} ngày</span>}
    </span>
  );
}

export function DocsPage() {
  const pos = usePos();
  const [tab, setTab] = useState<Tab>('quote'), [q, setQ] = useState(''), [f, setF] = useState('all');
  const [sel, setSel] = useState<string | null>(() => /[?&]sel=([\w-]+)/.exec(location.hash)?.[1] ?? null), [det, setDet] = useState(() => /[?&]sel=/.test(location.hash));
  const [dlg, setDlg] = useState<Dlg | null>(null), [drawer, setDrawer] = useState(false);
  const close = () => setDlg(null);
  useEffect(() => { const d = pos.docs.find((x) => x.no === sel); if (d && d.kind !== tab && tab !== 'eval') setTab(d.kind); }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps
  usePageKeys([['Alt+Z / Alt+P', 'Báo giá đang xem: Chép gửi Zalo / In'], ['Alt+G', 'Đơn đang xem: Giao hàng'], ['Ctrl+Enter', 'Nút chính của hộp']]);

  const of = (k: 'quote' | 'order') => pos.docs.filter((d) => d.kind === k);
  const nOpen = (k: 'quote' | 'order') => { const n = of(k).filter(isOpen).length; return n > 99 ? '99+' : String(n); }; /* BG-T1 */
  const tk = tab === 'eval' ? 'quote' : tab;
  const list = of(tk).filter((d) => {
    if (!match(q, `${d.no} ${custOf(d).name} ${custOf(d).phone} ${d.tel?.ph ?? ''} ${d.tel?.note ?? ''} ${d.note ?? ''} ${d.lines.map(lineName).join(' ')} ${(d.free ?? []).map((x) => x.name).join(' ')}`)) return false;
    if (f === 'tel') return !!d.tel;
    if (f === 'open') return isOpen(d);
    if (f === 'follow') return needFollow(d) || expired(d) || orderLate(d);
    if (f === 'won') return d.status.startsWith('Chốt') || d.status === 'Hoàn tất';
    if (f === 'lost') return ['Không chốt', 'Đã huỷ', 'Đã chốt thiếu'].includes(d.status);
    return true;
  }).reverse();
  const cur = list.find((d) => d.no === sel) ?? list[0], phone = useMq(); /* BC-1C2 */
  const newBtn = <a className="btn pri whitespace-nowrap" id={'new-' + tk[0]} href={`#/?new=${tk}`} title="E1: chọn hàng ở giỏ POS (bill mới), rồi bấm Lưu trên giỏ"><Plus size={16} />Lập {tk === 'quote' ? 'báo giá' : 'đơn đặt'}<span className="max-[760px]:hidden">&nbsp;ở POS</span></a>;
  const go = (t: Tab) => { setTab(t); setF('all'); setSel(null); setDet(false); };
  const fq = of('quote').filter((d) => needFollow(d) || expired(d)).length, lo = of('order').filter(orderLate).length;
  /* C2: tạo đơn đặt từ báo giá = cùng hộp lập phiếu, chế độ Đơn đặt (đã ghi kết quả: SL chốt, QUO-13) */
  const toOrder = (d: Doc) => {
    const dec = !isOpen(d);
    pos.setQdoc({ kind: 'order', from: d.no, cid: d.cid, note: d.note, disc: d.disc, recv: d.recv, free: (d.free ?? []).filter((l) => !dec || (l.cq ?? 0) > 0),
      lines: d.lines.filter((l) => !dec || (l.cq ?? 0) > 0).map((l) => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: dec ? l.cq! : l.qty, price: l.price, ok: true, ...(l.pk ? { pk: true } : {}), ...goDoc(l), ...asPart(byId(l.pid), l, dec ? l.cq! : l.qty) })),
      then: (n) => { setTab('order'); setF('all'); setSel(n.no); } });
  };
  /* Alt+Z / Alt+P / Alt+G cho phiếu đang xem */
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!e.altKey || !cur || document.querySelector('[data-modal]')) return;
      const x = e.key.toLowerCase();
      if (e.defaultPrevented || keyBtn(x)) return; /* PK-2: nút cùng chữ đang hiện được ưu tiên */
      if (x === 'z') { e.preventDefault(); pos.setQsend({ no: cur.no, ch: 'zalo' }); }
      else if (x === 'p') { e.preventDefault(); pos.setQsend({ no: cur.no, ch: 'in' }); }
      else if (x === 'g' && cur.kind === 'order' && isOpen(cur)) { e.preventDefault(); setDlg({ k: 'batch', no: cur.no }); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  return (
    <div className="flex flex-col h-dvh">
      <header className="flex items-center gap-2 h-12 px-2.5 bg-surface border-b border-line flex-none">
        <button className="btn ghost ib" onClick={() => setDrawer(true)} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
        <span className="grid place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold">SP</span>
        <b className="text-[13px]">Báo giá · Đặt hàng</b>
        <span className="flex-1" />
        <a className="btn" href="#/"><ShoppingCart />Bán hàng</a>
      </header>

      <div className="flex items-center gap-1 px-2.5 border-b border-line bg-surface overflow-x-auto [scrollbar-width:none]" role="tablist">
        {/* BG-T1: tab chỉ đếm phiếu còn mở (tối đa 99+); tổng số phiếu ở đầu danh sách */}
        {([['quote', FileText, 'Báo giá', nOpen('quote'), fq ? `${fq} cần theo dõi` : ''], ['order', Package, 'Đơn đặt', nOpen('order'), lo ? `${lo} treo lâu / trễ hẹn` : ''], ['eval', FileText, 'Đánh giá khách', null, '']] as const).map(([k, I, n, c, badge]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => go(k)}
            className={`flex flex-none items-center gap-1.5 h-10 touch-44 px-3 border-b-2 text-[12.5px] whitespace-nowrap cursor-pointer ${tab === k ? 'border-primary font-semibold' : 'border-transparent text-muted hover:text-fg'}`}>
            <I className="size-4" strokeWidth={1.75} />{n}{c != null && <span data-testid={'tab-n-' + k}> · {c} mở</span>}{badge && <span className="tag warn">{badge}</span>}
          </button>
        ))}
      </div>

      {tab === 'eval' ? <EvalTab /> : <>
        {phone ? <div className="px-2.5 pt-2"><PhoneBar n={list.length} unit="phiếu" onClear={() => setF('all')} right={newBtn}
          search={<input className="fld flex-1 min-w-0 touch-in" aria-label="Tìm phiếu" placeholder="Tìm số phiếu, khách, SĐT, hàng" value={q} onChange={(e) => setQ(e.target.value)} />}
          tags={f !== 'all' ? [['f', FILTERS[tk].find((x) => x[0] === f)?.[1] ?? f, () => setF('all')]] : []}
          filters={() => <div role="radiogroup" aria-label="Lọc" className="grid grid-cols-2 gap-1">{FILTERS[tk].map(([k, l]) => <PRadio key={k} on={f === k} onPick={() => setF(k)} data-f={k}>{l}</PRadio>)}</div>} /></div>
        : <div className="flex flex-wrap items-center gap-2 px-2.5 py-2">
          <input className="fld !w-auto flex-1 min-w-[200px] touch-in" aria-label="Tìm phiếu" placeholder="Tìm số phiếu / khách / SĐT / tên hàng (đảo từ cũng được)" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex gap-1 max-sm:w-full max-sm:order-3 max-sm:overflow-x-auto max-sm:[scrollbar-width:none] sm:flex-wrap" role="radiogroup" aria-label="Lọc">
            {FILTERS[tk].map(([k, l]) => <button key={k} role="radio" aria-checked={f === k} className={`btn sm flex-none ${f === k ? 'pri' : ''}`} onClick={() => setF(k)}>{l}</button>)}
          </div>
          {newBtn}
        </div>}

        <main className="flex-1 min-h-0 grid lg:grid-cols-[340px_minmax(0,1fr)] border-t border-line">
          <div className={`overflow-auto lg:border-r border-line ${det ? 'max-lg:hidden' : ''}`} aria-label="Danh sách phiếu">
            <div className="px-3 py-1 text-[11.5px] text-muted border-b border-line" data-testid="doc-total">{list.length < of(tk).length ? `${fmt(list.length)} / ` : ''}Tổng {fmt(of(tk).length)} phiếu</div>
            {!list.length && <Empty testid="doc-none" title={q.trim() ? `Không có phiếu khớp "${q.trim()}"` : f !== 'all' ? 'Không có phiếu trong phạm vi đang lọc' : tk === 'quote' ? 'Chưa có báo giá' : 'Chưa có đơn đặt'} act={q.trim() || f !== 'all' ? <button className="btn" data-testid="doc-unf" onClick={() => { setQ(''); setF('all'); }}>Bỏ lọc, xem tất cả</button> : undefined}>{!q.trim() && f === 'all' && 'Chọn hàng vào giỏ ở POS rồi bấm Lưu thành báo giá hoặc đơn đặt.'}</Empty>}
            {list.map((d) => (
              <button key={d.no} onClick={() => { setSel(d.no); setDet(true); }} aria-current={cur?.no === d.no}
                className={`flex w-full items-start gap-2 text-left px-3 py-2 border-b border-line cursor-pointer hover:bg-surface-2 ${cur?.no === d.no ? 'bg-primary/8 shadow-[inset_3px_0_0_var(--primary)]' : ''}`}>
                <span className="flex-1 min-w-0">
                  <b>{d.no}</b>{d.ver > 1 && <span className="text-[11px] text-muted"> v{d.ver}</span>} · {custOf(d).name}
                  <span className="block text-[11.5px] text-muted">{dm(d.madeOff)}{d.kind === 'quote' ? nb(` → hạn ${dm(d.expOff)}${sentInfo(d)}`) : (d.dep ? ` · cọc ${fmt(d.dep)}` : ' · chưa cọc') + (delivered(d) ? ` · giao ${Math.round((orderVals(d).got * 100) / orderVals(d).tot)}%` : '')}</span>
                  <span className="block mt-1"><Status d={d} /></span>
                </span>
                <b className="num">{fmt(docTot(d))}</b>
              </button>
            ))}
          </div>
          <section className={`overflow-auto p-3 ${det ? '' : 'max-lg:hidden'}`} aria-label="Chi tiết phiếu">
            <button className="btn ghost sm lg:hidden mb-2" onClick={() => setDet(false)}><ArrowLeft />Danh sách</button>
            {!cur ? <div className="text-muted">Chọn một phiếu bên trái</div>
              : cur.kind === 'quote' ? <QuoteDetail d={cur} open={setDlg} toOrder={toOrder} /> : <OrderDetail d={cur} open={setDlg} />}
          </section>
        </main>
      </>}

      <Drawer open={drawer} onClose={() => setDrawer(false)} />
      {dlg?.k === 'res' && <ResultModal no={dlg.no} onClose={close} onOrder={() => { const d = pos.docs.find((x) => x.no === dlg.no); if (d) toOrder(d); }} />}
      {dlg?.k === 'batch' && <BatchModal no={dlg.no} onClose={close} />}
      {dlg?.k === 'telp' && <TelPrice no={dlg.no} onClose={close} />}
      {dlg?.k === 'recv' && <RecvModal no={dlg.no} n={dlg.n} onClose={close} />}
      {dlg?.k === 'dep' && <DepModal no={dlg.no} onClose={close} />}
      {dlg?.k === 'close' && <CloseOrderModal no={dlg.no} onClose={close} />}
    </div>
  );
}

/* TOIUU-1: tên khách có hồ sơ → Đối tác, có nút về phiếu */
const CustLink = ({ c, no }: { c: { id: string; name: string; type?: string }; no: string }) => (c.id === 'walk' || c.type === 'walk' ? <b>{c.name}</b>
  : <button type="button" className="font-bold underline text-left cursor-pointer" data-testid="go-cust" title="Mở hồ sơ khách" onClick={() => goTo('#/doi-tac?kh=' + encodeURIComponent(c.id), no, '#/bao-gia?sel=' + no)}>{c.name}</button>);
const KV = ({ k, children }: { k: string; children: React.ReactNode }) => <><div className="text-muted">{k}</div><div className="min-w-0">{children}</div></>;
const Th = ({ children, r }: { children?: React.ReactNode; r?: boolean }) => <th className={`py-1.5 px-1.5 font-medium text-[11.5px] text-muted ${r ? 'text-right' : 'text-left'}`}>{children}</th>;
const Td = ({ children, r, b }: { children?: React.ReactNode; r?: boolean; b?: boolean }) => <td className={`py-1.5 px-1.5 ${r ? 'text-right num' : ''} ${b ? 'font-bold' : ''}`}>{children}</td>;

/* C4: khung Theo dõi ngay dưới nút thao tác: 3 dòng mới nhất, ghi chú + hẹn gọi lại */
function FuBox({ d }: { d: Doc }) {
  const pos = usePos(), op = isOpen(d), fs = [...(d.follow ?? [])].reverse();
  const [t, setT] = useState(''), [call, setCall] = useState(0);
  const add = () => { if (!t.trim() && !call) return; void pos.docAct(d.no, { a: 'follow', t: t.trim(), call }).then((r) => { setT(''); setCall(0); pos.toast('Đã ghi theo dõi' + (r.doc.callOff ? ' · hẹn gọi lại ' + dm(r.doc.callOff) : '')); }, (e) => pos.toast(String(e.message ?? e))); };
  return (
    <div className="rounded-lg border border-line p-2.5" data-testid="q-fu">
      <b className="text-[12px]">Theo dõi</b> <span className="text-[11.5px] text-muted">{d.sent ? `Đã gửi ${CH[d.sent.ch]} ${dm(d.sent.off)}` : 'Chưa gửi khách'}{op && d.callOff != null && <> · {callDue(d) ? <b>đến hẹn gọi lại ({dm(d.callOff)})</b> : 'hẹn gọi lại ' + dm(d.callOff)}</>}</span>
      {fs.slice(0, 3).map((x, i) => <div key={i} className="text-[12px] text-muted">{fuTxt(x)}</div>)}
      {fs.length > 3 && <details><summary className="text-[11.5px] text-muted cursor-pointer">Xem thêm {fs.length - 3} dòng</summary>{fs.slice(3).map((x, i) => <div key={i} className="text-[12px] text-muted">{fuTxt(x)}</div>)}</details>}
      {op && <div className="flex flex-wrap gap-1.5 mt-1.5"><input id="fu" className="fld flex-[1_1_200px]" aria-label="Ghi theo dõi" placeholder="Ví dụ: đã gọi, khách hẹn thứ 6" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) add(); }} />
        <select id="fu-call" className="fld !w-auto" aria-label="Hẹn gọi lại" value={call} onChange={(e) => setCall(+e.target.value)}>{CALLS.map((n) => <option key={n} value={n}>{n ? `Hẹn gọi lại sau ${n} ngày` : 'Không hẹn'}</option>)}</select>
        <button className="btn" onClick={add}>Ghi</button></div>}
    </div>
  );
}

function QuoteDetail({ d, open, toOrder }: { d: Doc; open: (x: Dlg) => void; toOrder: (d: Doc) => void }) {
  const [lk, setLk] = useState<string | null>(null);
  const link = () => { const inv = (lk ?? '').trim(); if (!inv) return; void pos.docAct(d.no, { a: 'link', inv }).then(() => { setLk(null); pos.toast(`${d.no}: đã gắn ${inv.toUpperCase()} · hết chờ lập bill`); }, (e) => pos.toast('Chưa gắn được: ' + (e instanceof Error ? e.message : String(e)))); };
  const pos = usePos(), c = custOf(d), op = isOpen(d), decided = !op;
  const rows = [...d.lines.map((l) => ({ ...l, name: lineName(l), free: false })), ...(d.free ?? []).map((l) => ({ ...l, free: true }))];
  return (
    <div className="flex flex-col gap-3" data-testid="detail">
      <div>
        <div className="flex items-center gap-2 flex-wrap"><b className="text-[18px]">{d.no}</b><span className="text-muted text-[11.5px]">phiên bản {d.ver}</span><Status d={d} /></div>
        <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1 mt-2 text-[12.5px]">
          {d.tel ? <KV k="Gọi điện"><b>{c.name}</b>{d.tel.name && ' · khách gọi ĐT'}{d.tel.ph && <> · <a className="num underline whitespace-nowrap" data-testid="q-ph" href={'tel:' + d.tel.ph}>{c.phone}</a></>}{d.tel.note && <> · "{d.tel.note}"</>} · báo lúc {d.tel.at}</KV>
            : <KV k="Khách"><CustLink c={c} no={d.no} /> · {c.phone} · nhóm giá {c.group}</KV>}
          <KV k="Lập">{dm(d.madeOff)} · {d.staff}</KV>
          <KV k="Hiệu lực đến">{dm(d.expOff)}{expired(d) && <b className="text-danger"> (đã hết hạn: lập bill sẽ tính lại giá)</b>}</KV>
          {d.note && <KV k="Điều kiện">{d.note}</KV>}
          <KV k="Nhận hàng"><span data-testid="q-recv">{recvTxt(d.recv ?? { mode: 'pickup' })}</span></KV>
          {!!d.disc?.val && <KV k="Giảm tổng">{d.disc.type === 'pct' ? d.disc.val + '%' : fmt(d.disc.val) + 'đ'} · mang sang bill / đơn như giảm giá bill</KV>}
        </div>
      </div>
      <div className="flex gap-1.5 flex-wrap">
        {op && <>
          <button className="btn pri" onClick={() => pos.loadDoc(d)} title="Mở POS và nạp báo giá vào giỏ (kèm giảm tổng + phí giao)"><ShoppingCart />Khách chốt: lập bill ở POS</button>
          {d.tel && <><button className="btn" data-testid="q-tel-price" onClick={() => open({ k: 'telp', no: d.no })}><Pencil />Sửa giá</button>
            <button className="btn" data-testid="q-tel-void" onClick={async () => { const why = await askTxt('Huỷ báo giá điện thoại: lý do', 'Báo nhầm', { ok: 'Huỷ báo giá', no: 'Không huỷ' }); if (why != null) void pos.docAct(d.no, { a: 'void', why }).then(() => pos.toast(`Đã huỷ ${d.no}`), (e) => pos.toast(String(e instanceof Error ? e.message : e))); }}><Ban />Huỷ báo giá ĐT</button></>}
          {!d.tel && <button className="btn" id="q-order" onClick={() => toOrder(d)} title="Mở hộp lập phiếu ở chế độ Đơn đặt: cọc, giữ hàng, lần giao đầu"><Package />Tạo đơn đặt</button>}
          <button className="btn" onClick={() => open({ k: 'res', no: d.no })}>Ghi nhận kết quả</button>
        </>}
        {waitLink(d) && <><button className="btn pri" onClick={() => pos.loadDoc(d)}><ShoppingCart />Lập bill phần chốt ở POS</button><button className="btn" onClick={() => toOrder(d)}><Package />Tạo đơn đặt từ phần chốt</button></>}
        {/* BG-2: đã bán ở HĐ lập riêng (gõ lại hàng ở POS) → gắn HĐ, hết "chờ lập bill" */}
        {!d.bill && (waitLink(d) || isOpen(d)) && (lk == null ? null
          : <span className="inline-flex flex-wrap items-center gap-1"><input id="q-link-inv" className="fld !h-9 !w-36" autoFocus placeholder="Số HĐ, VD HD000290" aria-label="Số hoá đơn đã bán" value={lk}
            onChange={(e) => setLk(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); link(); } if (e.key === 'Escape') { e.stopPropagation(); setLk(null); } }} />
            <button className="btn pri" id="q-link-ok" disabled={!lk.trim()} onClick={link}>Gắn</button><button className="btn ghost" onClick={() => setLk(null)}>Huỷ</button></span>)}
        <button className="btn" id="q-zalo" data-k="z" title="Chữ gọn để dán Zalo (Q1) · Alt+Z" onClick={() => pos.setQsend({ no: d.no, ch: 'zalo' })}><ClipboardCopy />Chép gửi Zalo</button>
        {/* TOIUU-1: việc ít dùng vào Thêm ▾ (như Đơn đặt) */}
        <Drop label={<><Ellipsis />Thêm</>} className="btn" testid="q-more" title="Sửa trong giỏ · gia hạn · gắn HĐ · in">
          <Item id="q-print" k="Alt+P" onClick={() => pos.setQsend({ no: d.no, ch: 'in' })}><Printer />In A5/A4</Item>
          {op && !d.tel && <Item id="q-edit" onClick={() => { location.hash = `#/?edit=${d.no}`; }}><Pencil />Sửa trong giỏ (tạo v{d.ver + 1})</Item>}
          {op && <Item id="q-ext" onClick={() => void pos.docAct(d.no, { a: 'extend' }).then((r) => pos.toast(`${d.no} gia hạn đến ${dm(r.doc.expOff)}`), (e) => pos.toast('Chưa gia hạn được: ' + (e instanceof Error ? e.message : String(e))))}><Clock />Gia hạn +{quoteRules.validDays} ngày</Item>}
          {!d.bill && (waitLink(d) || op) && <Item id="q-link" onClick={() => setLk('')}><FileText />Đã bán ở HĐ khác…</Item>}
        </Drop>
      </div>
      <FuBox d={d} />
      {waitLink(d) && <div className="alert warn" data-testid="wait-link"><div><b>Chờ lập bill/đơn (QUO-13).</b> Khách đã chốt nhưng chưa lập bill hay đơn đặt. Chọn một trong hai nút trên; phiếu nằm trong "Cần theo dõi" tới khi lập.</div></div>}
      {!d.tel && <EvalBox cid={d.cid} />}
      <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse min-w-[480px]">
        <thead><tr className="border-b border-line"><Th>#</Th><Th>Hàng</Th><Th r>SL báo</Th><Th r>Đơn giá</Th><Th r>Thành tiền</Th>{decided && <Th r>SL chốt</Th>}</tr></thead>
        <tbody>
          {rows.map((l, i) => (
            <tr key={i} className="border-b border-line"><Td>{i + 1}</Td><Td>{!l.free && <LnPic pid={(l as { pid?: string }).pid} vid={(l as { vid?: string | null }).vid} />}{l.name}{l.free && <span className="tag ml-1">hàng tự do · chạy hàng</span>}</Td>{(() => { const x = l.free ? { q: `${l.qty} ${l.unit}`, price: l.price, amt: Math.round(l.price * l.qty) } : docQ(l as DocLine); return <><Td r>{x.q}</Td><Td r>{fmt(x.price)}</Td><Td r>{fmt(x.amt)}</Td></>; })()}{decided && <Td r b>{l.cq ?? '—'}</Td>}</tr>
          ))}
          {sumLines(d).map(([k, v]) => <tr key={k} data-testid="q-sum"><td colSpan={4} className={`py-1 px-1.5 text-right ${k === 'TỔNG' ? 'font-bold' : ''}`}>{k}</td><Td r b={k === 'TỔNG'}>{v}</Td>{decided && <Td r b>{k === 'TỔNG' ? fmt(closedVal(d)) : ''}</Td>}</tr>)}
        </tbody>
      </table></div>
      {decided && <div className="rounded-lg bg-surface-2 border border-line p-2.5"><b>Kết quả:</b> {d.status}{d.closedOff != null && ` · ngày ${dm(d.closedOff)}`}{d.why && <> · lý do: <b>{d.why}</b></>}{d.wish && ` · ${d.wish}`}{d.bill && ` · bill ${d.bill}`}{d.toOrder && ` · đơn ${d.toOrder}`}
        {pos.canCost && closedVal(d) < total(d) && <div className="text-[11.5px] text-muted">Giá trị chốt {fmt(closedVal(d))} / báo {fmt(total(d))}đ</div>}</div>}
      {d.versions && <div className="costbox"><b>Lịch sử phiên bản (QUO-02)</b>{d.versions.map((v) => <div key={v.v}>v{v.v} · {dm(v.off)} · <span className="num">{fmt(v.total)}đ</span> · {v.note}{v.v === d.ver && ' · hiện tại'}</div>)}</div>}
    </div>
  );
}

/* D1: tiền của đơn sau giảm — tổng · đã giao · còn lại · cọc còn · khách còn phải trả (phí giao tính theo từng đợt) */
function MoneyBox({ d }: { d: Doc }) {
  const m = ordMoney(d), R = ({ k, v, c = '' }: { k: string; v: React.ReactNode; c?: string }) => <div className={`flex justify-between gap-2 ${c}`}><span>{k}</span><b className="num">{v}</b></div>;
  return (
    <div className="rounded-lg border-2 border-line p-2.5 flex flex-col gap-0.5 text-[12.5px] flex-[0_1_300px] min-w-[min(240px,100%)]" data-testid="o-money">
      {m.disc > 0 && <><R k="Tiền hàng" v={fmt(m.sub)} c="text-[12px]" /><R k={d.disc!.type === 'pct' ? `Giảm ${d.disc!.val}% (mỗi bill giao)` : 'Giảm (trừ ở bill giao đầu)'} v={'−' + fmt(m.disc)} c="text-[12px]" /></>}
      <R k="Tổng đơn" v={fmt(m.tot)} /><R k="Đã giao" v={fmt(m.got)} /><R k="Còn lại chưa giao" v={fmt(m.rest)} /><R k={'Cọc còn' + (d.dep ? ` (${d.depM ?? 'Tiền mặt'})` : '')} v={m.dep ? '−' + fmt(m.dep) : '0'} />
      <div className="flex justify-between items-baseline border-t border-line pt-1 mt-0.5"><b>KHÁCH CÒN PHẢI TRẢ</b><b className="num text-[17px]" data-testid="o-pay">{fmt(m.pay)}</b></div>
      <span className="text-[11px] text-muted">{m.over > 0 && <b>Cọc dư {fmt(m.over)}đ → hoàn khách khi lập bill cuối. </b>}{shipLike(recvOf(d)) && '+ phí giao tính theo từng lần. '}{d.dep ? `Đã cọc ${fmt(d.dep)}, đã trừ bill / xử lý ${fmt(d.depUsed ?? 0)}.` : 'Chưa cọc.'}</span>
    </div>
  );
}

/* HH-7: ảnh nhỏ (200px) trước tên dòng hàng · không ảnh: không chừa chỗ · không in */
function LnPic({ pid, vid }: { pid?: string; vid?: string | null }) {
  const p = pid ? products.find((x) => x.id === pid) : undefined, im = p && mainImg(p, vid);
  return im ? <Pic im={im} className="inline-block align-middle size-7 rounded mr-1.5" /> : null;
}

function OrderDetail({ d, open }: { d: Doc; open: (x: Dlg) => void }) {
  const pos = usePos(), c = custOf(d), op = isOpen(d), v = orderVals(d), [more, setMore] = useState(false), [bx, setBx] = useState<number | null>(null);
  const [sum, setSum] = useState(false), [pur, setPur] = useState<PurInit | null>(null), [pk, setPk] = useState(false); /* BH-3 in tổng hợp · BH-4 nhập mã hàng tạm (mua lẻ) */
  const cost = d.lines.reduce((s, l) => s + costOf(byId(l.pid), l.vid) * l.qty * unitOf(byId(l.pid), l.unit, l.vid).f, 0), tot = docTot(d);
  const bAmt = (b: Batch) => b.lines.reduce((s, x) => s + Math.round(d.lines[x.i].price * x.qty), 0), bt = d.batches?.find((x) => x.n === bx);
  const act = (a: string, t: string) => { setMore(false); void pos.docAct(d.no, { a }).then(() => pos.toast(t), (e) => pos.toast(String(e.message ?? e))); };
  const mi = (t: React.ReactNode, f: () => void) => <button className="btn justify-start" role="menuitem" onClick={() => { setMore(false); f(); }}>{t}</button>;
  return (
    <div className="flex flex-col gap-3" data-testid="detail">
      <div className="flex flex-wrap gap-3 items-start">
        <div className="flex-[1_1_320px] min-w-0">
          <div className="flex items-center gap-2 flex-wrap"><b className="text-[18px]">{d.no}</b>{d.ver > 1 && <span className="text-muted text-[11.5px]">v{d.ver}</span>}<Status d={d} /></div>
          <div className="grid grid-cols-[100px_minmax(0,1fr)] gap-x-3 gap-y-1 mt-2 text-[12.5px]">
            <KV k="Khách"><CustLink c={c} no={d.no} /> · {c.phone}</KV>
            <KV k="Lập">{dm(d.madeOff)} · {d.staff}{d.from && ` · từ ${d.from}`}</KV>
            <KV k="Treo">{op ? <>{age(d)} ngày · nhắc mỗi {d.remind || '—'} ngày{orderLate(d) && <b className="text-warning"> · đến hạn nhắc</b>}</> : 'đã đóng'}</KV>
            <KV k="Giữ hàng">{d.hold ? 'Đang giữ phần chưa giao' : 'Không giữ'}</KV>
            <KV k="Nhận hàng"><span data-testid="recv">{recvTxt(recvOf(d))}</span>{op && <button className="btn sm ml-1.5" onClick={() => open({ k: 'recv', no: d.no })}>Đổi cách nhận</button>}</KV>
            <KV k="Tiến độ">{(d.batches ?? []).length ? <div className="flex flex-wrap gap-1" data-testid="o-chips">{d.batches!.map((b) => { const ok = b.st === 'Đã giao', late = !ok && b.due && b.due < isoToday(); return (
              <button key={b.n} id={'bc-' + b.n} aria-expanded={bx === b.n} className={`btn sm ${ok ? '' : late ? '!border-danger' : 'border-dashed'} ${bx === b.n ? 'pri' : ''}`} onClick={() => setBx(bx === b.n ? null : b.n)}>
                Lần {b.n} {dm(b.off)}{ok ? ` ✔ ${fmt(bAmt(b))}` : `${late ? ' · trễ hẹn' : ' · chờ giao'}${b.due ? ' ' + dmIso(b.due) : ''}`}</button>); })}</div> : <span className="text-muted">Chưa giao lần nào</span>}</KV>
            {d.note && <KV k="Ghi chú">{d.note}</KV>}
            {d.why && <KV k="Xử lý">{d.why}</KV>}
          </div>
        </div>
        <MoneyBox d={d} />
      </div>
      {/* Q5: 3 nút chính + ⋯ (Gia hạn nhắc, Bỏ / giữ hàng, Chốt thiếu, In phiếu đặt, Huỷ) */}
      <div className="flex gap-1.5 flex-wrap items-start" data-testid="o-acts">
        {op && <><button className="btn pri" id="o-ship" data-k="g" onClick={() => open({ k: 'batch', no: d.no })}><Truck />Giao / lấy lần này<K>Alt+G</K></button>
          <button className="btn" id="o-pick" title="Phiếu soạn hàng (không giá) phần còn lại đang có hàng · người soạn nội bộ" onClick={() => setPk(true)}><ClipboardList />In phiếu soạn</button>
          <a className="btn" id="o-edit" href={`#/?edit=${d.no}`} title="E1: nạp đơn vào giỏ POS để sửa hàng (dòng đã giao không xoá / không giảm dưới SL đã giao)"><Pencil />Khách sửa đơn</a>
          <button className="btn" id="o-dep" onClick={() => open({ k: 'dep', no: d.no })}><CreditCard />Thu cọc</button></>}
        <span className="relative"><button className="btn" id="o-more" aria-haspopup="menu" aria-expanded={more} onClick={() => setMore(!more)}><Ellipsis />Thêm</button>
          {more && <div className="absolute z-20 mt-1 flex flex-col gap-1 p-1.5 bg-surface border border-line rounded-lg shadow-[var(--sh-lg)] min-w-[220px]" role="menu" data-testid="o-menu" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setMore(false); } }}>
            {op && orderLate(d) && !lateB(d).length && mi(<><Clock />Gia hạn nhắc</>, () => act('snooze', `Nhắc lại sau ${d.remind} ngày`))}
            {op && mi(d.hold ? <><Play />Bỏ giữ hàng</> : <><Pause />Giữ hàng</>, () => act('hold', d.hold ? `Đã bỏ giữ hàng ${d.no}` : `Đã giữ hàng cho ${d.no}`))}
            {op && delivered(d) && mi(<><Undo2 />Chốt thiếu (không giao nốt)</>, () => open({ k: 'close', no: d.no }))}
            {mi(<><Printer />In phiếu đặt</>, () => pos.setQsend({ no: d.no, ch: 'in' }))}
            {mi(<><FileText />In tổng hợp</>, () => setSum(true))}
            {op && !delivered(d) && mi(<><Ban />Huỷ đơn</>, () => open({ k: 'close', no: d.no }))}
            {(d.status === 'Hoàn tất' || d.status === 'Đã chốt thiếu') && depLeft(d) > 0 && mi(<><Undo2 />Xử lý cọc dư {fmt(depLeft(d))}đ</>, () => open({ k: 'close', no: d.no }))}
          </div>}</span>
      </div>
      {bt && <div className="rounded-lg border border-line bg-surface-2 p-2.5 text-[12.5px]" data-testid="o-batch"><b>Lần {bt.n}</b> · {dm(bt.off)} · <span className={`tag ${bt.st === 'Đã giao' ? 'ok' : ''}`}>{bt.st}</span>{bt.bill && ` · bill ${bt.bill}`} · <b className="num">{fmt(bAmt(bt))}đ</b>
        <div className="text-[11.5px] text-muted">{recvTxt(recvOf(d, bt))}{bt.recv && bt.st !== 'Đã giao' && <b> (riêng lần này)</b>}</div>
        <div className="text-[11.5px] text-muted">{bt.lines.map((x) => `${lineName(d.lines[x.i])} × ${x.qty} ${d.lines[x.i].unit}`).join(' · ')}</div>
        {bt.st !== 'Đã giao' && op && <div className="flex flex-wrap gap-1 mt-1.5"><button className="btn sm pri" onClick={() => pos.loadDoc(d, bt.n)}>Lập bill lần này</button>
          <button className="btn sm" onClick={() => open({ k: 'recv', no: d.no, n: bt.n })}>Đổi cách nhận</button>
          <button className="btn sm ghost" onClick={() => void pos.docAct(d.no, { a: 'batchDel', n: bt.n }).then(() => { setBx(null); pos.toast(`Đã huỷ lần ${bt.n}`); })}>Huỷ lần</button></div>}</div>}
      <div className="overflow-x-auto" data-testid="o-tbl"><table className="w-full text-[12.5px] border-collapse min-w-[640px]">
        <thead><tr className="border-b border-line"><Th>Hàng</Th><Th r>Đặt</Th><Th r>Đã giao</Th><Th r>Còn lại</Th><Th r>Đơn giá</Th><Th r>Còn lại (đ)</Th><Th r>Tồn · giữ · khả dụng</Th></tr></thead>
        <tbody>
          {d.lines.map((l, i) => {
            const p = byId(l.pid), st = stockOf(p, l.vid), res = reservedOf(pos.docs, l.pid, l.vid), rem = remain(l), f = unitOf(p, l.unit, l.vid).f;
            const short = Math.max(0, rem * f - (st - res + (d.hold ? rem * f : 0)));
            return (
              <tr key={i} className="border-b border-line align-top" data-testid={l.tmp ? 'o-free' : undefined}><Td><LnPic pid={l.pid} vid={l.vid} /><ItemLink pid={l.tmp ? null : l.pid} label={d.no} back={'#/bao-gia?sel=' + d.no}>{lineName(l)}</ItemLink>{l.tmp && <div className="text-[11.5px] text-muted"><span className="tag">{nb('mua ngoài · ' + l.tmp)}</span>{l.at && ` · mua ở ${l.at}`}</div>}</Td>
                <Td r>{nb(docQ(l).q)}</Td><Td r>{l.dq ?? 0}</Td><Td r b>{rem}</Td><Td r>{fmt(l.price)}</Td><Td r>{fmt(Math.round(l.price * rem))}</Td>
                <Td r>{nb(`${st} · ${res} · ${st - res} ${p.units[0].n}`)}{op && rem > 0 && short > 0 && (l.tmp
                  ? <div className="flex flex-wrap justify-end items-center gap-1 mt-0.5"><span className="tag warn" data-testid="o-run">Chạy hàng: chưa mua</span>{pos.canCost && <button className="btn sm" data-testid="o-got" onClick={() => setPur({ items: [{ pid: l.pid, vid: null, qty: short, ...(p.costFix ? { buy: p.costFix } : {}) }], fresh: true })}>Đã mua về · nhập</button>}</div>
                  : <div><span className="tag warn">thiếu {short} · đã báo Cần mua</span></div>)}{l.tmp && rem > 0 && short <= 0 && <div><span className="tag ok">đã mua về</span></div>}</Td></tr>
            );
          })}
          <tr><td colSpan={5} className="py-1.5 px-1.5 text-right font-bold">Tổng</td><Td r b>{fmt(v.rest)}</Td><td /></tr>
        </tbody>
      </table></div>
      {sum && <PrintModal d={sumDoc(d)} onClose={() => setSum(false)} onPrint={pos.toast} />}
      {pk && <DocPick d={d} onClose={() => setPk(false)} />}
      {pur && <PurModal init={pur} onClose={() => setPur(null)} onDone={() => pos.toast('Đã nhập hàng mua ngoài · giao được ở lần tới')} />}
      {(d.log ?? []).length > 0 && <div className="costbox" data-testid="log"><b>Lịch sử thay đổi (ORD-12/13)</b>{[...d.log!].reverse().map((x, i) => <div key={i}>{fuTxt(x)}{x.by && ` · ${x.by}`}</div>)}</div>}
      {pos.canCost && <div className="costbox num">Cả đơn: vốn {fmt(cost)} · lãi dự kiến <b>{fmt(tot - cost)}đ ({tot ? Math.round(((tot - cost) * 100) / tot) : 0}%)</b></div>}
    </div>
  );
}

/* QEV: đánh giá khách theo lịch sử báo giá (chỉ Người nhà / Chủ, QEV-06); nhãn là gợi ý, không chặn bán */
function EvalTab() {
  const pos = usePos(), r = quoteRules;
  if (!pos.canCost) return <div className="alert warn m-3"><div>Đánh giá khách chỉ Người nhà và Chủ xem (QEV-06).</div></div>;
  const ids = [...new Set(pos.docs.filter((d) => d.kind === 'quote' && d.cid && !d.tel).map((d) => d.cid))], ts = telStats(pos.docs);
  return (
    <div className="p-3 overflow-auto" data-testid="eval">
      <BgDaysBox />
      <p className="text-[12.5px] mt-0" data-testid="tel-stats"><b>BG ĐT: {ts.n} báo · {ts.won} chốt</b> <span className="text-muted">(báo giá qua điện thoại không khách: không tính vào tỷ lệ chốt của khách)</span></p>
      <p className="text-[12px] text-muted mt-0">Nhãn chỉ là gợi ý, không chặn bán hay đổi giá (QEV-02). Ngưỡng: từ {r.minQuotes} báo giá; tỷ lệ chốt ≥ {r.good}% là "Tốt", &lt; {r.low}% là "Thấp". Tỷ lệ tính trên báo giá đã có kết quả.</p>
      <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse min-w-[760px]">
        <thead><tr className="border-b border-line"><Th>Khách</Th><Th r>Số BG</Th><Th r>Đang mở</Th><Th r>Tỷ lệ chốt</Th><Th r>Theo giá trị</Th><Th r>Theo số lượng</Th><Th r>Chốt sau TB</Th><Th>Lý do không chốt</Th><Th>Nhãn</Th></tr></thead>
        <tbody>{ids.map((id) => { const c = customers.find((x) => x.id === id) ?? walk, e = evalOf(pos.docs, id), qs = pos.docs.filter((d) => d.kind === 'quote' && d.cid === id);
          return <tr key={id} className="border-b border-line"><Td><b>{c.name}</b>{qs.filter((d) => d.wish).map((d) => <div key={d.no} className="text-[11.5px] text-muted">{d.no}: {d.wish}</div>)}</Td><Td r>{e.n}</Td><Td r>{qs.filter(isOpen).length}</Td><Td r>{e.rate}%</Td><Td r>{e.rateVal}%</Td><Td r>{e.rateQty}%</Td><Td r>{e.days != null ? e.days + ' ngày' : '—'}</Td><Td>{e.why.join(', ') || '—'}</Td>
            <Td><span className={`tag ${e.label === 'Tốt' ? 'ok' : e.label === 'Thấp' ? 'bad' : ''}`}>{e.label}</span></Td></tr>; })}</tbody>
      </table></div>
      <p className="text-[11.5px] text-muted">Báo cáo tỷ lệ chốt theo nhân viên lập, nhóm hàng, người giới thiệu (QEV-05) nằm ở phân hệ Báo cáo.</p>
    </div>
  );
}

/* BGL-1 R12: sửa giá báo giá ĐT (báo nhầm) → phiên bản mới + lịch sử; dưới giá sàn: duyệt như POS */
function TelPrice({ no, onClose }: { no: string; onClose: () => void }) {
  const pos = usePos(), d = pos.docs.find((x) => x.no === no)!, [ps, setPs] = useState(() => d.lines.map((l) => l.price)), [busy, setBusy] = useState(false);
  const save = (appr?: string) => { setBusy(true); void pos.docAct(no, { a: 'price', p: ps, ...(appr ? { appr } : {}) }).then(() => { pos.toast(`${no}: đã sửa giá`); onClose(); },
    (e) => { setBusy(false); const m = e instanceof Error ? e.message : String(e); if (/duyệt|PIN|sàn/i.test(m)) pos.guard('Giá dưới giá sàn trong báo giá ĐT', (t) => save(t), { lv: Object.fromEntries(d.lines.map((l, i) => [lvKey(l), ps[i]])) }, 'gia_san'); else pos.toast(m); }); };
  return (
    <Modal ce fit size="sm" title={`Sửa giá ${no}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" data-testid="telp-ok" disabled={busy || ps.every((p, i) => p === d.lines[i].price)} onClick={() => save()}>LƯU GIÁ MỚI</button></>}>
      {d.lines.map((l, i) => <label key={i} className="flex items-center justify-between gap-2 py-1 border-b border-line text-[12.5px]"><span className="min-w-0 [overflow-wrap:anywhere]">{lineName(l)} · {l.qty} {l.unit}</span>
        <NumInput money className="fld !w-28 text-right num" aria-label={'Giá ' + lineName(l)} value={ps[i]} live={(v) => setPs(ps.map((x, j) => (j === i ? v ?? 0 : x)))} onCommit={(v) => setPs(ps.map((x, j) => (j === i ? v ?? 0 : x)))} /></label>)}
    </Modal>
  );
}

/* BGL-1 W7: hạn báo giá mặc định (Chủ đổi; lưu cấu hình cửa hàng) */
function BgDaysBox() {
  const pos = usePos(), chu = pos.role === 'chu', [v, setV] = useState(bgDays()), K = [['le', 'Khách lẻ có tên / SĐT', 1, 30], ['quen', 'Khách quen · thợ · thầu', 1, 30], ['off', 'Nhãn "hết hạn" còn hiện trên lưới', 0, 7]] as const;
  const up = (x: Partial<typeof v>) => { const n = { ...v, ...x }; setV(n); shop.bg = n; };
  return (
    <div className="rounded-lg border border-line p-2.5 mb-3 text-[12.5px] flex flex-wrap gap-x-4 gap-y-2 items-center" data-testid="bg-days"><b>Hạn báo giá mặc định</b>{!chu && <span className="text-muted">(chỉ Chủ sửa)</span>}
      <label className="flex items-center gap-1.5">Gọi điện, không tên<select className="fld !w-auto !h-8" disabled={!chu} value={v.tel} onChange={(e) => up({ tel: +e.target.value })}><option value={0}>Hôm nay</option><option value={1}>Hết ngày mai</option><option value={3}>3 ngày</option></select></label>
      {K.map(([k, t, lo, hi]) => <label key={k} className="flex items-center gap-1.5">{t}<input type="number" className="fld !w-16 !h-8 text-right" min={lo} max={hi} disabled={!chu} value={v[k]} onChange={(e) => up({ [k]: Math.min(hi, Math.max(lo, Math.round(+e.target.value || lo))) })} /> ngày</label>)}
    </div>
  );
}

