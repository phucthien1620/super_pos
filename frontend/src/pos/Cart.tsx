import { sure } from '../ui/Sure';
import { CName } from '../ui/CName';
import { Wrench, UserSearch, Gift, Barcode, Phone, ClipboardPlus, BadgeDollarSign, Package, ClipboardList, Scissors, ChevronDown, Copy, Trash2, Ellipsis, FileText, Flag, History, Info, Minus, NotebookPen, Pause, Pencil, Plus, Printer, RotateCcw, Save, ShieldCheck, ShoppingCart, Split, StickyNote, TriangleAlert, Truck, UserPlus, Wallet, ArrowLeftRight, Link2, Image as ImageIcon, X, Inbox, Undo2 } from 'lucide-react';
import { Drop, Item } from '../ui/Drop';
import { useMq } from '../ui/useMq';
import { useEffect, useMemo, useRef, useState } from 'react';
import { byId, kmSets, pointRule, shop, walk } from '../data/mock';
import { phoneHi, phoneSuggest, type PhHit } from '../lib/pkh';
import { kgOn, kgSum, kgTxt } from '../lib/kg';
import { kmApply, kmCan, kmDrop, kmSwap, setTip } from '../lib/kmset';
import { onePct, useHh } from '../lib/hh';
import { kmOf, kmTxt, lvKey, billCost, botOf, botTargets, calc, canMake, costOf, fmt, fmtQ, groupOf, unitOf, payerOf, ptsOf, lineCost, packHint, quoteOf, ruleTxt, specV, suOf, support, svcParts, totals, unitsOf, xeOut } from '../lib/pricing';
import type { Line, Product } from '../lib/types';
import { NumInput } from '../ui/NumInput';
import { chipText, ml, planBad, r2, specOf } from '../lib/cut';
import { alTxt, fullName, noteMatch } from '../lib/variant';
import { buyTxt, lastBuy2 } from '../lib/buy';
import { GO } from '../lib/go';
import { amShow, anchors, baseUnit, famOf, hasAmt, mkOf, phOf, qtyTxt, rvOf, rvTxt, unitPx } from '../lib/small';
import { PickBox, PoBox } from './PickBox';
import { Nhac, nhacGo } from './Nhac';
import { isOff, useOff } from '../lib/off';
import { WalkHist } from './BglHost';
import { notesFor, payBlock, pickChanged, pmFor, usePos } from './usePos';
import { bqNote, custQuotes, ownIds } from '../lib/bgl';
import { dm, total as docTotal } from '../lib/docs';
import { cf } from '../lib/cc';
import { RetBody } from './RetDrawer';
import { chiaHoan } from '../lib/ret';
import { khTxt } from '../lib/band';
import { left, useMm } from '../lib/mm';
import { cbUnit, jobOf, kidKey, kidTxt, kqOf, nkOf, rj, showOf, usedOf } from '../lib/combo';
import { WhoModal } from './WhoModal';
import { K, Modal } from '../ui/Modal';
import { lineWar, NP } from './prdocs';
import { snTxt } from './SnModal';
import { chkNeed } from '../lib/chk';
import { leaveOk } from './LeaveBox';
import { kemOf } from '../lib/links';
import { mainImg } from '../items/Gallery';
import { udGross, udSplit } from '../lib/ud';

const TYPE = { than: ['Thân thiết', 'ok'], nv: ['Nhân viên', 'inf'], walk: ['Không lưu hồ sơ', ''] } as const;
const tr = (n: number) => (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const initials = (s: string) => s.split(/[\s–-]+/).filter((w) => /^\p{Lu}/u.test(w)).slice(0, 2).map((w) => w[0]).join('') || s[0];

export interface CartHandlers {
  onCust: () => void; onRole: (tab: 'buyer' | 'ref') => void; onCard: () => void; onDebt: (cid: string) => void; onNote: () => void; onLineNote: (l: Line) => void; onSn: (l: Line) => void; onEditLines: (pid: string) => void; onNeed: (pid: string, vid: string | null) => void; onCut: (pid: string, key?: number) => void; onShip: () => void;
  onPrice: (l: Line, v: number | null) => void; onSup: (i?: number) => void; onApprove: (l: Line) => void; onPay: () => void; onChk?: () => void /* PSD-1 W4 */; onLay?: () => void /* PKH-1 Lấy sau (Shift+F9) */; onClose?: () => void;
  onInfo: (pid: string, vid: string | null, focus?: 'stock') => void; onAk: (pid: string) => void; /* HH-7 hàng đi kèm */ onEsc: () => void; onRetEdit: () => void; onCopy: () => void; onTplSave: () => void; onKm: (l: Line) => void; /* KM-1 hộp KM dòng */
  onPick: () => void; onTmp: () => void; onSend: () => void; /* P18 Gửi bill sang quầy khác */ onSdBack: () => void; /* P20 trả đơn soạn về người soạn */ onReqCancel: (l: Line) => void; /* P19 huỷ xin duyệt dòng */
}

/* màn cảm ứng: Enter (✓ bàn phím ảo) xong thì rời ô — thu bàn phím, chạm lại ô là bôi đen cả số (còn ở trong ô thì số mới chèn vào giữa số cũ) */
const enterOut = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter' && !e.ctrlKey && matchMedia('(pointer: coarse)').matches) e.currentTarget.blur(); };

export function Cart(h: CartHandlers) {
  const offS = useOff(); /* OFF-1 */
  const pos = usePos(), b = pos.bill, c = b.cust, g = groupOf(b), t = totals(b), block = payBlock(b), net = botOf(t.grand), hq = useHh(b).data, [gv, setGv] = useState(false) /* PSD-1 W1 */; /* MHH-1 B2 */ /* Bớt lẻ: CẦN THU sau tự bớt số lẻ (giống hộp thanh toán) */
  /* UD-1: sửa mức hỗ trợ giao — giảm / bỏ ngay; tăng quá mức chương trình (và quá mức đã duyệt) → guard quyền KM (máy chủ kiểm lại) */
  const setUd = (v: number) => { const g0 = udGross(b.delivery), w = Math.max(0, Math.min(v, g0)), old = b.delivery.ud, lim = b.udq?.giao ?? 0;
    const ok = (tok?: string) => pos.edit((x) => { x.delivery = udSplit({ ...x.delivery, ud: { id: x.udq?.id ?? '', n: x.udq?.n || 'Hỗ trợ giao', v: w, ed: true, tok: tok ?? (old?.tok && w <= old.v ? old.tok : undefined) } }, udGross(x.delivery), x.udq); });
    if (w <= lim || (old?.tok && w <= old.v)) ok(); else pos.guard(`Hỗ trợ giao ${fmt(w)}đ (vượt mức chương trình ${fmt(lim)}đ)`, ok, undefined, 'km'); };
  const recent = b.lines.length ? [] : pos.hist.filter((x) => !x.day).slice(-3).reverse(); /* PSX-1: 3 hoá đơn hôm nay gần nhất (giỏ trống) */
  /* Bỏ người mua hộ / người giới thiệu ngay trên nhãn giỏ (trước chỉ bỏ được ở cuối hộp Khách hàng, khó thấy) */
  const rmRole = (k: 'buyer' | 'ref') => { const n = k === 'buyer' ? 'người mua hộ' : 'người giới thiệu';
    return <button className="tag cursor-pointer !px-1.5 !h-auto" data-testid={`c-rm-${k}`} aria-label={`Bỏ ${n}`} title={`Bỏ ${n}`}
      onClick={() => { pos.setBillRole(k, null); pos.toast(`Đã bỏ ${n}`); document.getElementById('q')?.focus(); }}><X className="!size-3.5" /></button>; };
  /* U1: dòng đang chọn (chạm dòng / ↑↓); nút thao tác chỉ hiện ở dòng này */
  const [sel, setSel] = useState<number | null>(null), [menu, setMenu] = useState<number | null>(null);
  const [who, setWho] = useState<{ key: number; k: string } | null>(null); /* HH-5b hộp Người làm của dòng công */
  /* POS-21: nút "Tới dòng" của dải Nhắc — chọn dòng, cuộn tới, nháy, con trỏ vào ô / nút cần xử lý */
  const goLine = (key: number, q: string) => { setSel(key); setTimeout(() => {
    const row = document.querySelector<HTMLElement>(`#cart-lines [data-testid=line][data-k="${key}"]`); if (!row) return;
    row.scrollIntoView({ block: 'center' }); row.classList.remove('cl-new'); void row.offsetWidth; row.classList.add('cl-new'); setTimeout(() => row.classList.remove('cl-new'), 1300);
    const t = row.querySelector<HTMLElement>(q); if (t) { t.focus(); if (t instanceof HTMLInputElement) t.select(); } else document.getElementById('cart-lines')?.focus(); }, 60); };
  const ptr = useRef(false); /* bấm chuột vào giỏ: không tự chọn dòng đầu (dòng nở ra đẩy dòng vừa bấm đi) */
  const on = b.lines.some((l) => l.key === sel) ? sel : null;
  /* POS-Q1 (1): quét / thêm hàng → giỏ cuộn tới dòng vừa vào (dòng mới hoặc dòng vừa tăng SL) + nháy nhẹ; không lấy con trỏ */
  const seen = useRef<{ id: number; m: Map<number, number> } | null>(null);
  useEffect(() => {
    const m = new Map(b.lines.map((l) => [l.key, l.qty])), o = seen.current; seen.current = { id: b.id, m };
    if (!o || o.id !== b.id) return;
    const hit = b.lines.filter((l) => !o.m.has(l.key) || l.qty > o.m.get(l.key)!);
    if (hit.length !== 1) return;
    const el = document.querySelector<HTMLElement>(`#cart-lines [data-k="${hit[0].key}"]`); if (!el) return;
    el.scrollIntoView({ block: 'nearest' }); el.classList.remove('cl-new'); void el.offsetWidth; el.classList.add('cl-new'); setTimeout(() => el.classList.remove('cl-new'), 1300);
  }, [b.lines, b.id]);
  const wl = who && b.lines.find((l) => l.key === who.key), wp = wl && svcParts(wl).find((s) => s.k === who.k);
  const keys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    /* POS-Q1 (2): đang ở ô gõ trong giỏ → Esc thoát về ô tìm để quét tiếp (ô số đang sửa dở: Esc đầu huỷ chữ, Esc sau về ô tìm) */
    if (e.target !== e.currentTarget) { if (e.key === 'Escape' && /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) { e.preventDefault(); (e.target as HTMLElement).blur(); h.onEsc(); } return; }
    const i = b.lines.findIndex((l) => l.key === on), n = b.lines.length, k = e.key;
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); h.onEsc(); return; }
    if (!n) return;
    if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); setSel(b.lines[i < 0 ? 0 : (i + (k === 'ArrowDown' ? 1 : n - 1)) % n].key); return; }
    if (on == null) return;
    if (k === '+' || k === '=') { e.preventDefault(); pos.stepQty(on, 1); }
    else if (k === '-') { e.preventDefault(); pos.stepQty(on, -1); }
    else if (k === 'Delete') { e.preventDefault(); pos.delLine(on); setSel(b.lines[i + 1]?.key ?? b.lines[i - 1]?.key ?? null); }
    else if (k === 'Enter') { e.preventDefault(); e.currentTarget.querySelector<HTMLInputElement>(`[data-k="${on}"] [aria-label="Đơn giá"]`)?.select(); }
    /* Dòng giỏ v3: M / phím Menu = menu ⋯ của dòng đang chọn; Alt+I · Alt+S theo dòng đang chọn (ghi trong menu) */
    else if ((k === 'm' || k === 'M' || k === 'ContextMenu') && !e.altKey && !e.ctrlKey) { e.preventDefault(); setMenu(on); }
    else if ((k === 'y' || k === 'Y') && !e.altKey && !e.ctrlKey) { e.preventDefault(); e.currentTarget.querySelector<HTMLElement>(`[data-ry="${on}"]`)?.click(); } /* TTN-1: ↺ về giá niêm yết (Alt+Y đã là Sổ chứng từ) */
    else if ((k === 'k' || k === 'K') && !e.altKey && !e.ctrlKey && b.lines[i].pid !== GO && b.lines[i].di == null) { e.preventDefault(); h.onKm(b.lines[i]); } /* KM-1 */
    else if (e.altKey && (k === 'g' || k === 'G')) { e.preventDefault(); e.stopPropagation(); pos.flipPk(on); } /* POS-5 */
    else if (e.altKey && /^[wc]$/i.test(k)) { /* HH-5b: Alt+W người làm của dòng công · Alt+C thêm dịch vụ gợi ý (chỉ khi đang ở giỏ) */
      const l = b.lines[i], p = byId(l.pid), s = svcParts(l)[0];
      if (k.toLowerCase() === 'w' && s) { e.preventDefault(); e.stopPropagation(); setWho({ key: l.key, k: s.k }); }
      if (k.toLowerCase() === 'c' && p.sug) { e.preventDefault(); e.stopPropagation(); pos.addLine(p.sug, null, suOf(byId(p.sug)), 1); }
    }
    else if (e.altKey && /^[isl]$/i.test(k)) {
      const l = b.lines[i]; if (k.toLowerCase() === 's' && !pos.canCost) return;
      e.preventDefault(); e.stopPropagation(); if (k.toLowerCase() === 'i') h.onInfo(l.pid, l.vid); else if (k.toLowerCase() === 'l') h.onAk(l.pid); else h.onSup(i);
    }
  };
  const conv = (cls: string) => <button id="b-conv" className={`btn ${cls} !h-[42px] flex-col !gap-0.5 !px-0 text-[11px] w-full`} title="Lưu thành báo giá / đơn đặt (giỏ này)" disabled={!b.lines.length} onClick={() => pos.toQuote(b)}><FileText />
    <span>{b.mk?.no ? (b.mk.kind === 'quote' ? 'Lưu phiên bản' : 'Lưu sửa đơn') : b.mk?.kind === 'order' ? 'Lưu đơn đặt' : 'Lưu báo giá'}</span></button>;
  const name = c.name;
  /* PKH-1 W2: × bỏ khách → khách mua nhanh (giá Lẻ), Hoàn tác; không bỏ khi bill theo phiếu (cọc / báo giá) hoặc có người mua hộ */
  const dropWhy = b.src ? `Bill theo ${b.src.kind === 'order' ? 'đơn đặt' : 'báo giá'} ${b.src.no} của khách này` : b.buyer ? 'Bill có người mua hộ: bỏ người mua hộ trước' : b.lines.some((l) => l.bq) ? 'Có dòng giá theo báo giá của khách' : '';
  const dropCust = () => { const prev = c; pos.setCust(walk); pos.toast(`Đã bỏ khách ${prev.name} · giá theo Lẻ`, { label: 'Hoàn tác', fn: () => pos.setCust(prev) }); };
  /* GIO-2 ("đồng ý" 2026-12-06, wireframe gio-2.html): điện thoại (< 640px) khối khách một hàng · khách mua nhanh: Tên · SĐT gập trong khung, chạm mở */
  const ph = useMq('(max-width: 639px)'), [wo, setWo] = useState(false), whoRef = useRef<HTMLButtonElement>(null), walkT = [b.walkName, b.walkPhone].map((x) => x.trim()).filter(Boolean).join(' · ');
  useEffect(() => setWo(false), [b.id]);
  const woDone = () => { setWo(false); setTimeout(() => whoRef.current?.focus(), 0); };

  return (
    <>
      <div className="px-3 py-2.5 border-b border-line">
        <div className="flex items-center gap-2">
          {ph ? <button ref={whoRef} id="c-name" data-testid="c-who" aria-expanded={c.type === 'walk' ? wo : undefined}
            className={`flex-1 min-w-0 min-h-11 flex flex-col justify-center rounded-lg border-[1.5px] ${c.type === 'walk' ? 'border-dashed' : ''} border-fg/60 px-2 py-0.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`}
            title={c.type === 'walk' ? 'Tên · SĐT người mua (giao, bảo hành)' : 'Thẻ khách — SĐT, địa chỉ, nợ, hoá đơn gần nhất (Shift+F4)'} onClick={c.type === 'walk' ? () => setWo(!wo) : h.onCard}>
            <b className={`text-[13px] ${c.type === 'walk' ? 'block truncate' : 'line-clamp-2 [overflow-wrap:anywhere]' /* KHG-1: tên · tên gợi nhớ tối đa 2 dòng */}`}>{c.type === 'walk' ? (walkT && !wo ? walkT : `${name} · Giá ${g}`) : <CName name={name} nick={c.nick} org={c.kind === 'tc'} />}</b>
            <span className="block truncate text-[11.5px] text-muted">{c.type === 'walk' ? (wo ? 'Tên · SĐT ▴' : walkT ? `${name} · Giá ${g}` : '+ Tên · SĐT (giao, bảo hành)')
              : <>{c.debt > 0 && <b className={c.debt >= c.limit ? 'text-danger' : 'text-fg'} data-testid="c-debt-t">Nợ {tr(c.debt)}/{tr(c.limit)}tr · </b>}Giá {g} · {TYPE[c.type][0]}{c.member ? ` · ${c.points} điểm` : ''}</>}</span>
          </button> : <>
          <span className="grid place-items-center size-7 rounded-full bg-primary/14 text-[11px] font-bold flex-none">{initials(name)}</span>
          <div className="flex-1 min-w-[64px]"> {/* giỏ hẹp 350 (1024): tên co lại, nút Thêm không lòi ra */}
            {/* Lát P · P-6: bấm tên khách = thẻ khách (Shift+F4); khách mua nhanh = chọn khách */}
            <button className="block max-w-full line-clamp-2 [overflow-wrap:anywhere] text-[13px] font-bold text-left underline decoration-dotted underline-offset-2 cursor-pointer" id="c-name" title={c.type === 'walk' ? 'Bấm: chọn khách (F4)' : 'Bấm: thẻ khách — SĐT, địa chỉ, nợ, hoá đơn gần nhất (Shift+F4)'}
              onClick={c.type === 'walk' ? h.onCust : h.onCard}>{c.type === 'walk' ? name : <CName name={name} nick={c.nick} org={c.kind === 'tc'} />}</button>
            <div className="flex gap-1 flex-wrap mt-1">
              <button className="tag solid" title="Đổi nhóm giá (F6)" onClick={pos.cycleGroup}>Giá {g}</button>
              <span className={`tag ${TYPE[c.type][1]}`}>{TYPE[c.type][0]}</span>
              {c.member && <span className="tag">Thành viên · {c.points} điểm</span>}
              {c.debt > 0 && <button className={`tag cursor-pointer ${c.debt >= c.limit ? 'bad' : 'warn'}`} data-testid="c-debt" title="Bấm: chi tiết nợ, thu nợ khách này (Alt+D)" onClick={() => h.onDebt(c.id)}><Wallet />Nợ {tr(c.debt)}/{tr(c.limit)}tr</button>}
            </div>
          </div></>}
          {/* PKH-1 W1 / W2: khách mua nhanh bỏ nút "Đổi" (trùng bấm tên) · khách có hồ sơ: Đổi + × bỏ khách */}
          {c.type === 'walk' ? <button className="btn sm max-sm:min-h-11 flex-none" id="c-pick" aria-label="Chọn khách" title="Chọn khách (F4)" onClick={h.onCust}><UserSearch className="min-[400px]:hidden" /><span className="max-[399px]:hidden">Chọn khách</span><span className="min-[400px]:hidden">Khách</span> <kbd className="hidden lg:inline">F4</kbd></button>
            : <><button className="btn sm max-sm:min-h-11" id="c-chg" onClick={h.onCust}>Đổi <kbd className="hidden lg:inline">F4</kbd></button>
              {!ph && <button className="btn sm ib max-sm:min-h-11 max-sm:min-w-11" id="c-drop" aria-label="Bỏ khách, về khách mua nhanh" title={dropWhy || 'Bỏ khách: về khách mua nhanh, giá theo Lẻ'} disabled={!!dropWhy} onClick={dropCust}><X /></button>}</>}
          {/* P7: Người mua hộ · Người giới thiệu · Ghi chú HĐ · Nhóm giá gộp vào "＋ Thêm ▾" */}
          <Drop right testid="c-more" title="Người mua hộ · Người giới thiệu · Ghi chú HĐ · Nhóm giá" className="btn ghost sm max-sm:min-h-11" label={<><Plus /><span className="max-[399px]:hidden">Thêm</span><ChevronDown className="!size-3" /></>}>
            <Item onClick={() => h.onRole('buyer')}><UserPlus />{b.buyer ? 'Đổi người mua hộ' : 'Người mua hộ'}</Item>
            <Item onClick={() => h.onRole('ref')}><UserPlus />{b.ref ? 'Đổi người giới thiệu' : 'Người giới thiệu'}</Item>
            <Item onClick={h.onNote}><StickyNote />{b.note ? 'Sửa ghi chú HĐ' : 'Ghi chú HĐ'}</Item>
            {c.type !== 'walk' && b.po === undefined && <Item onClick={() => { pos.edit((x) => { x.po = ''; }); setTimeout(() => document.getElementById('po-in')?.focus(), 50); }}><FileText />Số đơn khách</Item>}
            {c.type !== 'nv' && <Item k="F6" onClick={pos.cycleGroup}><ArrowLeftRight />Đổi nhóm giá</Item>}
            {ph && c.debt > 0 && <Item k="Alt+D" testid="c-debt-m" onClick={() => h.onDebt(c.id)}><Wallet />Chi tiết nợ · thu nợ</Item>}
            {ph && c.type !== 'walk' && <Item testid="c-drop-m" disabled={!!dropWhy} onClick={dropCust}><X />{dropWhy ? `Bỏ khách: ${dropWhy}` : 'Bỏ khách → khách mua nhanh'}</Item>}
          </Drop>
          {h.onClose && <button className="btn ghost ib lg:hidden" onClick={h.onClose} aria-label="Thu giỏ"><ChevronDown /></button>}
        </div>
        {c.type === 'walk' && (!ph || wo) && <WalkBox ph={ph} onDone={woDone} />}
        {c.type === 'walk' && <WalkHist key={b.id} />} {/* BGL-4 */}
        <Nhac goLine={goLine} onChk={h.onChk} onDebt={h.onDebt} onPick={h.onPick} /> {/* POS-21: dải Nhắc (tiền khách đưa, in soạn đã đổi, báo giá hết hạn, nợ tới hạn mức, lý do chặn THANH TOÁN) */}
        {/* KH-1: nhãn vai trò dòng riêng dưới khung khách, rộng hết giỏ, chữ dài xuống dòng (không cắt) · bấm mở đúng tab · hoa hồng chỉ Chủ / Người nhà thấy */}
        {(b.buyer || b.ref) && <div className="flex gap-1 flex-wrap mt-1.5" data-testid="c-roles">
          {b.buyer && <span className="inline-flex max-w-full items-stretch gap-0.5"><button className="tag cursor-pointer max-w-full text-left !whitespace-normal !h-auto" data-testid="c-buyer" onClick={() => h.onRole('buyer')}><span className="[overflow-wrap:anywhere]">Mua hộ: {b.buyer.name}{payerOf(b) === b.buyer && ' · chịu nợ'}{pos.role !== 'nv' && !!hq?.b && ` · hưởng ${fmt(hq.b)}`}</span></button>{rmRole('buyer')}</span>}
          {b.ref && <span className="inline-flex max-w-full items-stretch gap-0.5"><button className="tag cursor-pointer max-w-full text-left !whitespace-normal !h-auto" data-testid="c-ref" onClick={() => h.onRole('ref')}><span className="[overflow-wrap:anywhere]">Giới thiệu: {b.ref.name}{pos.role !== 'nv' && !!hq?.r && ` · HH ${onePct(hq, 'r') != null ? onePct(hq, 'r') + '% · ' : ''}${fmt(hq.r)}`}</span></button>{rmRole('ref')}</span>}
        </div>}
        <PickBox cp={payerOf(b).pick} /><PoBox cp={payerOf(b).pick} /> {/* NL-1C2 · C4 */}
        <BqBanner />
        {/* E1: giỏ đang lập phiếu mới / đang sửa phiếu có sẵn */}
        {b.mk && <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[12px]"><span className="tag inf" data-testid="c-mk">{b.mk.no ? `Đang sửa ${b.mk.no}${b.mk.kind === 'quote' ? ' → phiên bản mới' : ' · khách sửa đơn: dòng đã giao không xoá, không giảm dưới SL đã giao'}` : `Đang lập ${b.mk.kind === 'order' ? 'đơn đặt' : 'báo giá'} · chọn hàng rồi bấm Lưu`}</span>
          {b.mk.no && <button className="btn sm" id="mk-cancel" onClick={() => { const no = b.mk!.no; pos.dropBill(b.id); pos.toast(`Đã huỷ sửa ${no} · phiếu giữ nguyên`); }}>Huỷ sửa</button>}</div>}
        {b.delivery.on && (
          <div role="button" tabIndex={0} onClick={h.onShip} onKeyDown={(e) => e.key === 'Enter' && h.onShip()} title="Giao hàng · bấm để sửa (F8)"
            className="flex gap-1.5 items-start mt-2 px-2 py-1.5 rounded-md bg-surface-2 text-xs cursor-pointer border border-transparent hover:border-line" data-testid="ship-chip">
            <Truck className="size-[15px] mt-px flex-none" strokeWidth={1.75} />
            <div className="min-w-0"><b>Giao:</b> {b.delivery.name} {b.delivery.phone} · {b.delivery.addr}{' '}
              <span className="text-muted">· thu khách {fmt(b.delivery.feeBy === 'Khách' ? b.delivery.fee : 0)}đ{pos.canCost && xeOut(b.delivery) && ` · trả xe ${fmt(b.delivery.xfee ?? b.delivery.fee)}đ`}{b.delivery.cod && ' · COD'}</span></div>
          </div>
        )}
        {b.note ? (
          <div role="button" tabIndex={0} onClick={h.onNote} onKeyDown={(e) => e.key === 'Enter' && h.onNote()} title="Ghi chú cho cả hoá đơn · bấm để sửa"
            className="flex gap-1.5 items-start mt-2 px-2 py-1.5 rounded-md bg-surface-2 text-xs cursor-pointer border border-transparent hover:border-line">
            <StickyNote className="size-[15px] mt-px flex-none" strokeWidth={1.75} />
            <div className="min-w-0"><b>Ghi chú HĐ:</b> {b.note}{' '}
              <span className="text-muted">· {[b.noteOpts.bill && 'in trên bill', b.noteOpts.pick && 'phiếu soạn', b.noteOpts.ship && 'phiếu giao'].filter(Boolean).join(' + ') || 'không in'}</span></div>
          </div>
        ) : null}
        {b.ret && <details className="lg:hidden mt-1.5 rounded-md bg-surface-2 px-2 py-1" data-testid="ret-strip"><summary className="cursor-pointer font-semibold">↩ Trả {b.ret.rows.length} dòng −{fmt(b.ret.total)} ▾</summary><RetBody onEdit={h.onRetEdit} /></details>}
        {((b.pick && !pickChanged(b)) || b.tmpN) && <div className="flex flex-wrap gap-1 mt-1.5">
          {b.pick && !pickChanged(b) && <span className="tag" data-testid="c-pick"><ClipboardList />Đã in soạn {b.pick.at}</span>}
          {b.tmpN ? <span className="tag" data-testid="c-tmp"><Printer />Đã in tạm {b.tmpN} lần</span> : null}</div>}
        {b.sd && <div className="flex flex-wrap items-center gap-1 mt-1.5 text-[12px]" data-testid="c-sd"><span className="tag solid"><Inbox />Đơn soạn của {b.sd.user} · {b.sd.quay}{b.sd.msg && ` · “${b.sd.msg}”`}</span>
          <button className="btn sm" title="Phiếu soạn hàng không giá, để đi lấy hàng" onClick={h.onPick}><Printer />Phiếu soạn</button>
          <button className="btn sm ghost" data-testid="c-sd-back" title="Trả đơn về người soạn kèm lời nhắn" onClick={h.onSdBack}><Undo2 />Trả lại sửa</button></div>}
        {b.src && <div className="flex flex-wrap gap-1 mt-1.5" data-testid="bill-src"><span className="tag inf"><FileText />Lập từ {b.src.no}{b.src.batch ? ` · lần ${b.src.batch}` : ''}</span>
          {b.src.dep > 0 && <span className="tag">cọc còn {fmt(b.src.dep)}đ</span>}</div>}
      </div>

      <div id="cart-lines" tabIndex={0} className="@container flex-1 min-h-0 overflow-auto px-2 focus:outline-none" style={uwOf(b.lines)} onKeyDown={keys} onPointerDown={() => { ptr.current = true; setTimeout(() => { ptr.current = false; }); }}
        aria-label="Giỏ hàng: ↑↓ chọn dòng, + − số lượng, Delete xoá, Enter sửa giá, M menu thao tác, Esc về ô tìm"
        onFocus={(e) => { if (e.target === e.currentTarget && on == null && b.lines.length && !ptr.current) setSel(b.lines[0].key); }}>
        {!b.lines.length ? (
          <div className="grid grid-cols-1 place-items-center h-full text-muted text-center py-6" data-testid="cart-empty">
            {/* PSX-1 R3 (a): giỏ trống → gợi ý phím + 3 hoá đơn gần nhất (bấm = mở Hoá đơn đúng số: in lại · đổi / trả) */}
            <div className="max-w-[340px] w-full px-2"><ShoppingCart className="size-8 mx-auto mb-2" strokeWidth={1.5} />Quét mã hoặc chạm hàng để bắt đầu
              <div className="text-[11.5px] leading-relaxed mt-1.5"><b className="text-fg">5*keo</b> = thêm 5 · <kbd className="num">F4</kbd> đổi khách · <kbd className="num">F9</kbd> thanh toán · <kbd className="num">F1</kbd> phím tắt</div>
              {recent.length > 0 && <div className="mt-3 text-left text-[12px]" data-testid="cart-recent"><div className="text-[11px] font-semibold uppercase mb-1">Hoá đơn gần nhất</div>
                {recent.map((x) => <button key={x.no} className="flex w-full items-center gap-2 min-h-9 px-2 rounded-md border border-line bg-surface hover:bg-surface-2 cursor-pointer mb-1 text-fg" onClick={() => { location.hash = '#/?hd=' + x.no; }}>
                  <b className="num">{x.no}</b><span className="flex-1 min-w-0 truncate text-muted">{x.time} · {x.name}</span><span className="num">{fmt(x.lines.reduce((a, l) => a + l.total, 0))}</span></button>)}</div>}
            </div>
          </div>
        ) : b.lines.map((l, i) => <CartLine key={l.key} l={l} i={i} h={h} on={l.key === on} pick={() => setSel(l.key)} onWho={(k) => setWho({ key: l.key, k })}
          hh={b.buyer && pos.role !== 'nv' && hq?.lines?.length === b.lines.length ? { v: hq.lines[i]?.b, up: !!hq.raised?.includes(i) } : undefined}
          menu={menu === l.key} setMenu={(o) => { if (o) setSel(l.key); setMenu(o ? l.key : null); }} />)}
      </div>
      {wl && wp && <WhoModal title={wp.p.name} unit={wp.p.units[0].n} cur={wl.who?.[wp.k]} pay0={costOf(wp.p, null)} tm0={wl.who?.[wp.k]?.tm ?? (wp.p.sv?.t || null)} onClose={() => setWho(null)}
        onPick={(w) => { pos.edit((x) => { const y = x.lines.find((z) => z.key === wl.key); if (!y) return; const m = { ...y.who }, o = m[wp.k]; /* DV-12: đổi người → vốn tính lại theo người mới (bỏ vốn đã gõ) */
          if (w) m[wp.k] = w; else if (o?.tm != null) m[wp.k] = { w: '', n: '', tm: o.tm }; else delete m[wp.k]; y.who = m; }); setWho(null); document.getElementById('cart-lines')?.focus(); }} />}

      {/* GIO-1 (DUYỆT WIREFRAME 2026-12-06, gio-1.html W1–W3): phần tổng 3 dòng — tóm tắt (chạm = chi tiết) · chip Giảm / Điểm / Khách đưa / Hỗ trợ giá · Giao In Thêm + THANH TOÁN kèm số */}
      {(() => {
        const udv = b.delivery.on ? b.delivery.ud?.v ?? 0 : 0, udg = udGross(b.delivery), udLim = b.udq?.giao ?? 0; /* UD-1 */
        const pt = ptsOf(b), q = b.lines.reduce((a, l) => a + l.qty, 0), kg = !b.ret && b.lines.length > 0 && kgOn(shop.kgShow, 'pos') ? kgSum(b.lines) : null;
        const ps: [string, string, string, string?][] = [['Tạm tính', 'Tạm tính', fmt(t.sub + t.km)], ...(t.km > 0 ? [['KM', 'KM / tặng', '−' + fmt(t.km), 'c-km'] as [string, string, string, string]] : []),
          ...(t.disc > 0 ? [['Giảm', 'Giảm giá', '−' + fmt(t.disc)] as [string, string, string]] : []), ...(t.pts > 0 ? [['Điểm', 'Đổi điểm', '−' + fmt(t.pts)] as [string, string, string]] : []), ...(t.pmh > 0 ? [['Phiếu', `Phiếu mua hàng ${b.pmh!.code}`, '−' + fmt(t.pmh), 'c-pmh'] as [string, string, string, string]] : []),
          ...(t.fee + udv > 0 ? [['Phí giao', udv ? 'Phí giao' : 'Phí giao (khách chịu)', '+' + fmt(t.fee + udv)] as [string, string, string]] : []), ...(udv > 0 ? [['Hỗ trợ giao', `Cửa hàng hỗ trợ giao (${b.delivery.ud!.n})`, '−' + fmt(udv), 'c-ud'] as [string, string, string, string]] : []), ...(t.dep > 0 ? [['Trừ cọc', `Trừ cọc ${b.src!.no}`, '−' + fmt(t.dep)] as [string, string, string]] : []),
          ...(b.ret ? [['Hàng trả', `Hàng khách trả (HĐ ${b.ret.hd})`, '−' + fmt(b.ret.total)] as [string, string, string]] : []), ...(net !== t.grand ? [['Tự bớt lẻ', 'Tự bớt lẻ', fmt(net - t.grand), 't-bot'] as [string, string, string, string]] : [])];
        const need = !b.ret ? 'Cần thu' : t.grand >= 0 ? 'Khách bù thêm' : 'Cửa hàng hoàn';
        const chip = (on: boolean) => `btn sm !rounded-full !px-2.5 whitespace-nowrap flex-none max-sm:!min-h-11 ${on ? 'pri' : ''}`;
        const kgT = kg ? `~ ${kgTxt(kg.kg)}` : '';
        return <div className="flex flex-col gap-1.5 px-3 py-2 border-t border-line bg-surface-2 text-[12.5px]" data-testid="c-tot">
          {(b.lines.length > 0 || b.ret) && <Drop up wide testid="c-sum" title="Chi tiết tổng tiền" className="w-full flex items-center gap-2 min-h-8 max-sm:min-h-11 text-left rounded-md px-1 -mx-1 cursor-pointer hover:bg-surface focus-visible:outline-2 focus-visible:outline-fg"
            label={<><span className="text-muted num min-w-0" data-testid="c-count">{b.lines.length} dòng{Number.isInteger(q) && q !== b.lines.length ? ` · ${q} món` : ''}{kgT && <span data-testid="c-kg" title="Cân nặng chỉ để chở, không tính tiền"> · {kgT}</span>}</span>
              <span className="ml-auto flex flex-wrap justify-end gap-x-2 num text-right">{ps.map(([k, , v, id], j) => <span key={k} data-testid={id}>{k} {j ? v : <b className="text-fg">{v}</b>}</span>)}</span><ChevronDown className="size-4 flex-none -rotate-90" aria-hidden /></>}>
            <div className="p-1.5 flex flex-col gap-1 text-[13px]" data-testid="c-det">
              <div className="flex justify-between gap-2"><span>Tạm tính · {b.lines.length} dòng{Number.isInteger(q) && q !== b.lines.length ? ` · ${q} món` : ''}</span><span className="num">{fmt(t.sub + t.km)}</span></div>
              {ps.slice(1).map(([k, n, v]) => <Row key={k} k={n} v={v} />)}
              {kg && <div className="flex justify-between gap-2 text-muted text-[12px]"><span>Cân nặng (chỉ để chở)</span><span className="num">{kgTxt(kg.kg)}{kg.bi > 0 ? ` (gồm bì ${kgTxt(kg.bi)})` : ''}{kg.miss + kg.tay ? ` · ${kg.miss + kg.tay} dòng chưa có` : ''}</span></div>}
              <div className="flex justify-between gap-2 border-t border-line pt-1 font-bold"><span>{need}</span><span className="num">{fmt(Math.abs(net))}đ</span></div>
            </div>
          </Drop>}
          {pos.costOn && pos.seeLai && b.lines.length > 0 && (() => { const k = billCost(b);
            return <div className="costbox num !mt-0"><b>Vốn</b> {cf(k.cost)}{(k.feeIn > 0 || k.feeOut > 0) && <> · phí giao thu khách +{fmt(k.feeIn)}, trả xe ngoài −{fmt(k.feeOut)}</>} · <b>Lãi HĐ</b> <span className={k.prof < 0 ? 'text-danger font-bold' : 'font-bold'}>{k.prof >= 0 ? '+' : ''}{cf(k.prof)} ({k.pct}%)</span></div>; })()}
          {(b.lines.length > 0 || b.ret) && <div className="flex gap-1 flex-wrap max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:[scrollbar-width:none] -m-1 p-1" data-testid="c-chips">
            <Drop up wide testid="c-disc" title="Giảm giá cả bill" className={chip(t.disc > 0)} label={t.disc > 0 ? <span className="num">Giảm −{fmt(t.disc)}</span> : 'Giảm giá'}>
              {(close) => <div className="p-1.5 flex flex-col gap-2" role="group" aria-label="Giảm giá cả bill" onKeyDown={(e) => { if (e.key === 'Enter') { (e.target as HTMLElement).blur?.(); setTimeout(close, 0); } }}>
                <div className="flex items-center gap-1 flex-wrap"><span>Giảm</span>
                  <NumInput autoFocus money={b.discount.type === 'vnd'} value={b.discount.val || null} placeholder="0" aria-label="Giảm giá" className="fld !h-10 !w-32 text-right num touch-in" onCommit={(v) => pos.setDisc({ ...b.discount, val: v ?? 0 })} />
                  <select className="fld !h-10 !w-auto !px-1" aria-label="Kiểu giảm giá" value={b.discount.type} onChange={(e) => pos.edit((x) => { x.discount = { type: e.target.value as 'vnd' | 'pct', val: 0 }; })}>
                    <option value="vnd">đ</option><option value="pct">%</option></select></div>
                {net > 0 && botTargets(net).length > 0 && <div className="flex flex-wrap items-center gap-1 text-[12px]" data-testid="c-bot"><span className="text-muted">Bớt nhanh:</span>
                  {botTargets(net).map((x) => <button key={x} className="btn sm num min-h-10" data-bot={x} title="Điền số bớt vào ô Giảm giá" onClick={() => { const add = t.grand - x; pos.setDisc({ type: 'vnd', val: t.disc + add }, () => pos.toast(`Bớt ${fmt(add)}đ → thu ${fmt(x)}đ (ghi vào Giảm giá)`)); }}>→ {fmt(x)}</button>)}</div>}
                <div className="flex justify-between gap-2 text-[12.5px]"><span className="text-muted num">Tạm tính {fmt(t.sub)}{t.disc > 0 ? ` − ${fmt(t.disc)}` : ''}</span><b className="num">= {fmt(Math.abs(net))}</b></div>
                <div className="flex gap-1"><button type="button" className="btn sm min-h-10" disabled={!t.disc} onClick={() => { pos.setDisc({ ...b.discount, val: 0 }); close(); }}>Bỏ giảm</button>
                  <button type="button" className="btn sm pri min-h-10 ml-auto" onClick={close}>Xong<K>Enter</K></button></div>
              </div>}
            </Drop>
            {b.delivery.on && udg > 0 && (b.delivery.ud || udLim > 0) && <Drop up wide testid="c-udb" title="Ưu đãi đơn này: cửa hàng hỗ trợ phí giao" className={chip(udv > 0)} label={<span className="num">{udv > 0 ? `Ưu đãi −${fmt(udv)}` : 'Ưu đãi'}</span>}>
              {(close) => <div className="p-1.5 flex flex-col gap-2 text-[12.5px]" role="group" aria-label="Ưu đãi đơn này" onKeyDown={(e) => { if (e.key === 'Enter') { (e.target as HTMLElement).blur?.(); setTimeout(close, 0); } }}>
                <b>Ưu đãi đơn này{b.udq?.n ? ` · ${b.udq.n}` : ''}</b>
                <div className="flex items-center gap-1 flex-wrap"><label htmlFor="c-udv">Hỗ trợ giao</label>
                  <NumInput autoFocus id="c-udv" money value={udv || null} placeholder="0" className="fld !h-10 !w-32 text-right num touch-in" onCommit={(v) => setUd(v ?? 0)} />
                  <span className="text-muted num">/ phí giao {fmt(udg)}</span></div>
                <span className="text-muted num">Mức chương trình: {fmt(Math.min(udLim, udg))}. Giảm / bỏ làm ngay · tăng quá mức cần Người nhà / Chủ duyệt.</span>
                <div className="flex gap-1"><button type="button" className="btn sm min-h-10" disabled={!b.delivery.ud?.ed} onClick={() => { pos.edit((x) => { const { ud: _, ...d } = x.delivery; x.delivery = udSplit(d, udGross(x.delivery), x.udq); }); close(); }}>Về mức chương trình</button>
                  <button type="button" className="btn sm pri min-h-10 ml-auto" onClick={close}>Xong<K>Enter</K></button></div>
              </div>}
            </Drop>}
            {pt.member && <button className={chip(!!b.usePoints)} data-testid="c-pts" aria-pressed={!!b.usePoints} title={`${pt !== c ? pt.name + ': ' : ''}${pt.points} điểm = ${fmt(pt.points * pointRule.valuePerPoint)}đ · bấm để ${b.usePoints ? 'bỏ dùng' : 'dùng'}`}
              onClick={() => pos.edit((x) => { x.usePoints = !x.usePoints; })}>{b.usePoints ? <span className="num">Điểm −{fmt(t.pts)}</span> : 'Dùng điểm'}</button>}
            {!b.ret && b.lines.length > 0 && <button className={chip(!!b.given0)} id="c-give" title="Khách đưa tiền trước khi chọn xong (giữ trên bill, chưa vào sổ quỹ)" onClick={() => setGv(true)}>{b.given0 ? <span className="num">Khách đưa {fmt(b.given0.cash)}</span> : 'Khách đưa'}</button>}
            <button className={chip(false)} data-k="s" title="P6: một bảng Hỗ trợ giá, 2 chế độ: giỏ hiện tại · hàng khách từng mua (Alt+S)" onClick={() => h.onSup()}><BadgeDollarSign /><span>Hỗ trợ<span className="max-[359px]:hidden"> giá</span></span></button>
          </div>}
          {!b.ret && (b.udq?.phieu ?? 0) > 0 && <span className="text-[11.5px] num" data-testid="c-udph">{b.udPh === false ? 'Khách không lấy phiếu' : `Hoàn tất: tặng phiếu ${fmt(b.udq!.phieu!)} (${b.udq!.n})`}</span>}
          {!b.ret && b.udq?.next && <span className="text-[11.5px] text-muted num" data-testid="c-udnext">Mua thêm {fmt(b.udq.next.need)} để được {[b.udq.next.giao > 0 && `hỗ trợ giao tới ${fmt(b.udq.next.giao)}`, b.udq.next.phieu > 0 && `phiếu tới ${fmt(b.udq.next.phieu)}`].filter(Boolean).join(' + ')}</span>}
        </div>;
      })()}

      {gv && <GiveModal need={net} cur={b.given0?.cash} onClose={() => setGv(false)} onOk={(v) => { setGv(false); pos.edit((x) => { x.given0 = v ? { cash: v, notes: {} } : undefined; }); pos.toast(v ? `Giữ ${fmt(v)}đ khách đưa trên bill` : 'Bỏ ghi nhớ tiền khách đưa'); }} />}
      <div className="flex flex-col gap-2 px-3 py-2 border-t border-line">
        {b.psn && b.lines.length > 0 && h.onChk && <button className={`btn w-full max-sm:min-h-11 ${chkNeed(b) ? 'pri' : ''}`} id="c-chk" onClick={h.onChk}><ClipboardList />{chkNeed(b) ? `Đối chiếu soạn · ${b.psn}` : `Đã đối chiếu soạn ✓ · ${b.psn}`}</button>}
        {block.length > 0 && b.lines.length > 0 && (
          <button type="button" className="alert bad w-full text-left cursor-pointer !text-[12.5px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]" data-testid="c-block" title={block.join(' · ')} onClick={nhacGo}><TriangleAlert /><span>{isOff(offS) ? 'Chưa thanh toán được · đang mất kết nối máy chủ' : `Chưa thanh toán được · còn ${block.length} việc ở dải Nhắc ↑`}</span></button>
        )}
        {/* PSX-1 Giao · In ▾ · (Lưu nổi bật) · Thêm ▾ + GIO-1: cùng hàng với THANH TOÁN; PKH-1 Lấy sau / Giao sau (Shift+F9) vào Thêm ▾ (thiếu chỗ cạnh THANH TOÁN) */}
        <div className="flex gap-1 items-stretch" data-testid="acts4">
          <button className={`btn ghost !h-12 !w-11 flex-none flex-col !gap-0.5 !px-0 text-[10.5px] ${b.delivery.on ? 'on' : ''}`} title="Giao hàng (F8)" aria-pressed={b.delivery.on} onClick={h.onShip}><Truck /><span>{b.delivery.on ? 'Giao ✓' : 'Giao'}</span></button>
          <Drop up testid="b-print" title="In soạn (Alt+Shift+P) · In tạm (Alt+P)" className="btn ghost !h-12 !w-11 flex-col !gap-0.5 !px-0 text-[10.5px]" label={<><Printer /><span>In ▾</span></>}>
            <Item disabled={!b.lines.length} k="Alt+Shift+P" testid="b-pick" onClick={h.onPick}><ClipboardList />In soạn (không giá)</Item>
            <Item disabled={!b.lines.length} k="Alt+P" testid="b-tmp" onClick={h.onTmp}><Printer />In tạm (chưa thanh toán)</Item>
          </Drop>
          {b.mk && conv('pri !w-11 flex-none !h-12')}
          <MoreDrop h={h} />
          <button className="btn xl pri flex-1 min-w-0 !h-12 !px-2.5 flex-wrap content-center justify-between !gap-x-2 !gap-y-0 leading-tight max-[400px]:flex-col max-[400px]:items-start max-[400px]:justify-center" disabled={(!b.lines.length && !b.ret) || block.length > 0} onClick={h.onPay}
            title={block.join(' · ') || `${(!b.ret ? 'THANH TOÁN' : t.grand >= 0 ? 'KHÁCH BÙ THÊM' : 'HOÀN KHÁCH')} (F9)`} data-testid="b-pay">
            <span className="text-[13px] max-[400px]:text-[11.5px] whitespace-nowrap" data-testid="grand-lbl">{(!b.ret ? 'THANH TOÁN' : t.grand >= 0 ? 'KHÁCH BÙ THÊM' : b.pg && (!b.pgo || chiaHoan(-t.grand, b.pgo).hoan <= 0) ? 'TRỪ CHƯA THU' : 'HOÀN KHÁCH')}</span>
            <span className="num text-[20px] max-[400px]:text-[17px] font-extrabold whitespace-nowrap" data-testid="grand">{fmt(Math.abs(net))}đ</span>
            <kbd className="hidden lg:inline">F9</kbd>
          </button>
        </div>
      </div>
    </>
  );
}

/* HH-5b ô Người làm: chưa giao = viền đứt "＋ Người làm"; đã giao = "Làm: tên" */
function WhoBtn({ l, k, on }: { l: Line; k: string; on: (k: string) => void }) {
  const w = l.who?.[k];
  return <button className={`min-w-0 max-w-full truncate rounded-full border px-2 h-6 text-[11.5px] cursor-pointer bg-surface ${w ? 'border-line text-fg' : 'border-dashed border-muted text-muted'}`}
    data-who={`${l.key}:${k}`} title={(w ? 'Người làm: ' + w.n : 'Chưa giao thợ') + ' · Alt+W ở dòng đang chọn'} onClick={(e) => { e.stopPropagation(); on(k); }}>{w ? 'Làm: ' + w.n : '＋ Người làm'}</button>;
}

const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between items-center gap-2"><span>{k}</span><span className="num">{v}</span></div>;

/* POS-14: cột ĐVT giãn theo tên đơn vị dài nhất trong giỏ (ô chọn rộng theo lựa chọn dài nhất), đo chữ bằng canvas theo font ô chọn.
   Giỏ hẹp < 420px (điện thoại / máy 1024): ĐVT giãn tới mức còn chừa ô SL ≥ 84px (100cqw − 264px), không đủ thì cắt như cũ → kéo giỏ rộng ra. */
let cvx: CanvasRenderingContext2D | null | undefined;
const tw = (t: string) => {
  if (cvx === undefined) { cvx = document.createElement('canvas').getContext('2d'); if (cvx) cvx.font = "500 11.5px 'Be Vietnam Pro', system-ui, sans-serif"; }
  return cvx ? cvx.measureText(t).width : t.length * 7;
};
const uwOf = (ls: Line[]) => {
  const w = Math.ceil(Math.max(0, ...ls.flatMap((l) => unitsOf(byId(l.pid), l.vid).map((u) => tw(u.n)))) + 44); /* "/" + viền + đệm + mũi tên ô chọn */
  return { '--uw': Math.max(64, w) + 'px', '--uv': `max(58px, min(${w}px, calc(100cqw - 264px)))` } as React.CSSProperties;
};
function CartLine({ l, i, h, on, pick, menu, setMenu, onWho, hh }: { l: Line; i: number; h: CartHandlers; on: boolean; pick: () => void; menu: boolean; setMenu: (o: boolean) => void; onWho: (k: string) => void; hh?: { v?: [number, number]; up: boolean } }) {
  const pos = usePos(), b = pos.bill, p = byId(l.pid), r0 = calc(l, groupOf(b));
  /* LT-1C2 combo bán kèm: số bộ còn ghép được trừ cả thành phần các dòng khác trong giỏ đang dùng */
  const r = p.cb && !p.cb.pack ? (() => { const st = canMake(p, usedOf([...b.lines.filter((x) => x.key !== l.key), { ...l, qty: 0 }])).n; /* SX-1: tính cả phần trộn thêm của dòng này */ return { ...r0, stock: st, neg: r0.qtyBase > st, short: Math.max(0, r0.qtyBase - st) }; })() : r0;
  const notes = notesFor(b).filter((x) => noteMatch(x.n, l));
  const pm = pmFor(b, l);
  const us = unitsOf(p, l.vid), editable = !!p.variants || us.length > 1;
  /* UOM-06/10: dòng hàng bán lượng nhỏ: ô SL gõ chữ đo (200g, 1 xị); ô giá theo lượng khách mua (đ/xị, đ cho 200 g) */
  /* POS-3: dòng theo mốc (mk) = đơn vị nhỏ: ô SL là số mốc, ô giá là giá một mốc (đ/xị) · dòng "Lượng khác" (as, không mốc): lượng cố định, không ± */
  /* PH-1 A: dòng lượng nhỏ (trừ hàng cắt lẻ) ô SL = số phần, ô giá = giá một phần ("cho 1 xị") */
  const ph = phOf(l.as), phL = !!l.as && !pos.isCut(l.pid);
  const mk = mkOf(p, l), fix = !!l.as && !mk && !phL, pkh = packHint(l, groupOf(b));
  const small = !l.wu && (!!l.as || hasAmt(p)), am = phL ? { n: ph.n, per: ph.per, count: false } : mk ? { n: mk.n, per: mk.per, count: true } : l.as ? amShow(l.as, r.total) : null;
  const mpv = mk && [calc({ ...l, mp: false, override: null }, groupOf(b)).total / mk.n / ph.n, calc({ ...l, mp: true, override: null }, groupOf(b)).total / mk.n / ph.n];
  const mu = l.pour ? 'lít' : p.units[0].n, hot = !!mk && b.lines.some((x) => x.pid === l.pid && x.vid === l.vid && !x.as);
  const smTitle = anchors(p).map((a) => `từ ${qtyTxt(baseUnit(p), a.at)} +${String(Math.round(a.pct * 10) / 10).replace('.', ',')}%`).join(' · ');
  const go = l.pid === GO, full = fullName(l), tail = go ? '' : full.slice(p.name.length), spec = go ? '' : specV(p, l.vid); /* LV hàng gõ tay: tên = tên đã gõ */
  /* Dòng giỏ v3 (DUYỆT WIREFRAME POS · Dòng giỏ v3, 2026-10-20): hàng 3 ghi đủ chữ, dài thì xuống dòng = luật giá (chỉ khi khác giá thường của nhóm bill) · ⚠ chưa có giá nhóm
     · quy đổi "2 bó = 20 cây" (đơn vị khác đơn vị chính, để kiểm và soạn hàng) · đong lon đang khui · ≈ giá đơn vị chính. Rê chuột xem luật đủ (mốc lượng nhỏ) */
  const sm = /lượng nhỏ/i.test(r.rule), dflt = r.rule === 'Nhóm giá ' + groupOf(b), rt = ruleTxt(r.rule, groupOf(b), r.fb);
  const n3 = (x: number) => String(Math.round(x * 1000) / 1000).replace('.', ',');
  /* DG-1 ("đồng ý" 2026-11-22, dg-1.html): dòng lượng nhỏ / ghép / theo lượng → hàng 3 ghi giá đơn vị "45.000đ/lít" thay chữ lượng lặp + "Lượng nhỏ: theo giá …";
     chip "giá lượng nhỏ" khi đắt hơn giá 1 đơn vị gốc (rê / bấm / Tab + Enter xem cách tính); giỏ hẹp (< 480px, ô "cho …" dễ bị cắt) ghi kèm lượng */
  const dg = !go && r.isMain && !l.wu && (!!l.as || !!l.pour || (!!famOf(p) && Math.abs(l.qty - Math.round(l.qty)) > 1e-9)) && r.qtyBase > 0;
  const up = dg ? unitPx(r.total, r.qtyBase) : null, one = dg && l.override == null ? calc({ pid: l.pid, vid: l.vid, unit: l.unit, qty: 1, override: null, pour: l.pour }, groupOf(b)).total : 0;
  const dear = !!up && l.override == null && one > 0 && up.v > one + 0.5;
  const amt = l.as ?? (dg ? `${n3(r.qtyBase)} ${r.mainUnit}` : '');
  /* BGL-1 W6: ghi chú giá theo báo giá (nội bộ, không in bill) · hết hạn → Xin giữ giá báo (Chủ / Người nhà) · Bỏ giá báo · có BG ĐT chưa xác nhận */
  const bqNow = l.bq ? calc({ ...l, override: null }, groupOf(b)).unitPrice : 0, bqOn = !!l.bq && l.override === l.bq.p;
  const keep = () => { const q = l.bq!; pos.guard(`Giữ giá báo ${fmt(q.p)} của ${q.w} đã hết hạn`, (tok, by) => pos.lineAny(l.key, (y) => { y.bq = { ...q, keep: true }; y.override = q.p; y.approved = true; y.appr = tok; y.apv = q.p; y.apvBy = by; }), { lv: { [lvKey(l)]: q.p } }); };
  const bqEl = l.bq ? <span key="bq" data-testid="ln-bq" className="text-fg">{bqNote(l, bqNow, groupOf(b))}
    {l.bq.exp && !l.bq.keep && !l.bq.ref && <> <button className="btn sm !h-6" data-testid="bq-keep" onClick={(e) => { e.stopPropagation(); keep(); }}>Xin giữ giá báo</button></>}
    {' '}<button className="btn sm !h-6" data-testid="bq-drop" aria-label={'Bỏ giá báo giá dòng ' + full} onClick={(e) => { e.stopPropagation(); pos.lineAny(l.key, (y) => { if (y.bq && y.override === y.bq.p) { y.override = null; y.approved = false; } y.bq = undefined; y.bqx = 'no'; }); }}>Bỏ giá báo</button></span>
    : l.bqx ? <button key="bqx" className="tag cursor-pointer !h-6" data-testid="ln-bqx" title="Bấm để xem / chọn lại báo giá" onClick={(e) => { e.stopPropagation(); window.dispatchEvent(new CustomEvent('bq-ask', { detail: l.key })); }}>{l.bqx === 'no' ? 'Có báo giá · đang giá thường' : 'Có BG ĐT · chưa xác nhận'}</button> : null;
  /* HHM-1 B2 · B3: đơn vị phụ chưa có giá → nhãn + Tạm tính (giá chính × hệ số) · đã gõ giá → Lưu làm giá đơn vị (Chủ / Người nhà) */
  const rvU = rvOf(p), uf0 = unitOf(p, l.unit, l.vid).f, nopU = !go && l.override != null && calc({ ...l, override: null }, groupOf(b)).nop;
  const tam = r.nop ? calc({ pid: l.pid, vid: l.vid, unit: p.units[0].n, qty: uf0, override: null }, groupOf(b)).total : 0;
  const nopEl = r.nop ? <span key="nop" className="inline-flex flex-wrap items-center gap-1" data-testid="ln-nop"><b className="tag bad">Chưa có giá {l.unit} · gõ giá</b>
    {tam > 0 && <button className="btn sm !h-6" data-testid="ln-tam" onClick={(e) => { e.stopPropagation(); h.onPrice(l, tam); }}>Tạm tính {n3(uf0)} × {fmt(Math.round(tam / uf0))} = {fmt(tam)}</button>}</span>
    : nopU && pos.canCost ? <button key="ku" className="btn sm !h-6" data-testid="ln-keepu" onClick={(e) => { e.stopPropagation(); pos.keepUnit(l.key); }}>Lưu làm giá {l.unit}</button> : null;
  const r3 = [l.gk && <GkIn key="gk" l={l} />, nopEl, bqEl, !dflt && !go && !r.nop && !bqOn && rt.txt !== 'Giá sửa tay' && !(dg && (sm || /Đong lẻ/.test(rt.txt))) && rt.txt, /* GG-1: giá sửa tay không ghi chữ (viền cam ô giá đã báo) */ rt.warn && <b key="w" className="text-warning">{rt.warn}</b>,
    rvU && rvU.n !== l.unit && !l.as && <b key="rv" data-testid="ln-rv">{r.isMain ? `${n3(l.qty)} ${l.unit} ` : ''}{rvTxt(r.qtyBase, rvU)}</b>, /* QD-1: 3 kg ≈ 1,8 m */
    !r.isMain && !l.as && <b key="c" data-testid="ln-conv">{l.wm != null ? `Cắt ${n3(l.wm)} ${r.mainUnit}` : `${n3(l.qty)} ${l.unit} = ${n3(r.qtyBase)} ${r.mainUnit}`}</b>, /* POS-5b dòng cân: kho theo mét đã cắt */
    up && <b key="up" data-testid="ln-up">{ph.n <= 1 && amt && <span className="hidden @max-[479px]:inline font-normal" data-testid="ln-amt">{amt} · </span>}<span className="num">{up.apx ? '≈ ' : ''}{fmt(up.v)}đ/{r.mainUnit}</span></b>,
    up && sm && /\(bằng ([^)]+)\)/.test(rt.txt) && <b key="eq" data-testid="ln-eq">giá {/\((bằng [^)]+)\)/.exec(rt.txt)![1]}</b>, /* POS-6: chạm trần → đưa đủ 1 đơn vị */
    dear && <DgChip key="dg" txt={[`Giá 1 ${r.mainUnit}: ${fmt(one)}đ`, rt.txt, smTitle && `Mốc: ${smTitle}`, `${n3(r.qtyBase)} ${r.mainUnit} × ${fmt(up!.v)} ${up!.apx ? '≈' : '='} ${fmt(r.total)}`].filter(Boolean) as string[]} />,
    phL && ph.n > 1 && <b key="ph" data-testid="ln-phx">{l.as} · đong riêng</b>, /* PH-1: chia phần — người soạn cần */
    phL && !up && ph.n <= 1 && <b key="ph" data-testid="ln-phx">{l.as}</b>,
    (l.wu || l.wm != null) && <span key="wq" data-testid="ln-wq">cân rồi gõ số {l.unit}</span>,
    l.pkBy && <span key="by" data-testid="ln-pkby">duyệt: {l.pkBy}</span>,
    l.pour && `đong ${l.pour.size >= 10 ? 'thùng' : 'lon'} ${l.pour.size}L đang khui`,
    !r.isMain && <span key="p">≈ <span className="num font-semibold">{fmt(r.mainPrice)}đ/{r.mainUnit}</span></span>,
    /* GG-1: chip đổi giá chỉ ghi giá CÒN LẠI (giá đang áp đã ở ô giá); đậm = giỏ đã có dòng đơn vị chính (thay chữ "có dòng …") */
    mk && mpv && <button key="mp" className={`tag cursor-pointer !h-[22px] num ${hot ? 'solid' : ''}`} data-mp={l.key} data-testid="ln-mp" aria-pressed={!!l.mp}
      title={`Đổi sang ${l.mp ? 'giá ' + mk.per : 'theo giá ' + mu} ${fmt(mpv[l.mp ? 0 : 1])} (làm tròn lên 1.000đ)${hot ? ' · giỏ đã có dòng ' + mu : ''}`}
      aria-label={`Đổi sang ${l.mp ? 'giá ' + mk.per : 'theo giá ' + mu} ${fmt(mpv[l.mp ? 0 : 1])}${hot ? ', giỏ đã có dòng ' + mu : ''}`}
      onClick={(e) => { e.stopPropagation(); pos.flipMp(l.key); }}>⇄ {fmt(mpv[l.mp ? 0 : 1])}</button>].filter(Boolean);
  const sp = pm.length && pos.canCost ? support(b.cust, l, groupOf(b), 100, pm) : null;
  const war = lineWar(l), hasTags = go || !!l.ad || war !== 'Không' || pos.isCut(l.pid) || r.neg || !!l.req || !!l.rej || (r.below && l.approved && l.apv != null);

  /* Lát P2 (DUYỆT WIREFRAME Bán hàng · Lát P2, 2026-10-19): hàng 1 = tên · loại — quy cách (cả chiều ngang, cắt quy cách trước);
     hàng 2 = luật giá (chỉ khi khác giá thường) · [đơn giá] /[ĐVT] × [− SL +] = thành tiền — ô rộng cố định nên thẳng cột mọi dòng, Tab trái → phải.
     Điện thoại: hàng 2 = 4 ô số, luật giá (nếu có) xuống hàng 3. Nhãn một hàng riêng; dòng đang chọn thêm hàng nút.
     Dòng giỏ v3: ô trái đơn giá = giá cũ lần trước (↺); giỏ hẹp < 420px (như điện thoại) giá cũ xuống hàng riêng, ghi kèm ngày. Nút thao tác gom vào menu ⋯ góc phải hàng 1 */
  /* TTN-1: ↺ Về giá niêm yết (thay "Giá gốc" trong ⋯); dòng giá báo / giá chốt theo phiếu hỏi lại trước khi bỏ */
  const apx = l.override != null && !am && Math.abs(r.unitPrice * l.qty - r.total) >= 1;
  const back = !go && l.override != null && !l.rej ? /* hàng gõ tay: giá gõ là giá duy nhất, không có niêm yết */ calc({ ...l, override: null }, groupOf(b)) : null;
  const goBack = async () => {
    if (!back || back.nop) return;
    const why = l.bq && l.override === l.bq.p ? `giá báo ${l.bq.w}` : l.di != null ? 'giá chốt theo phiếu' : '';
    if (why && !await sure(`Bỏ ${why}?`, { d: `Dòng về giá niêm yết ${fmt(back.unitPrice)}.`, ok: 'Về giá niêm yết', no: 'Giữ giá này' })) return;
    pos.lineAny(l.key, (y) => { y.override = null; y.approved = false; if (y.bq && why) y.bq = undefined; });
  };
  if (on && back && !back.nop) r3.unshift(<span key="ny" data-testid="ln-ny" className="text-fg font-semibold">niêm yết <span className="num">{fmt(back.unitPrice)}</span></span>); /* GG-1: chỉ dòng đang chọn */
  const kh = khTxt(p, l.vid), kn = kemOf(p.id, true).length, mi = mainImg(p, l.vid);
  useMm(); /* P19: đếm ngược dòng chờ duyệt vẽ lại theo nhịp hỏi máy chủ */
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_96px_var(--uw,64px)_108px_84px] @max-[419px]:grid-cols-[84px_var(--uv,58px)_minmax(0,1fr)_78px] pointer-coarse:@max-[419px]:grid-cols-[96px_var(--uv,58px)_minmax(0,1fr)_92px] @max-[359px]:grid-cols-[80px_minmax(0,1fr)_auto] pointer-coarse:@max-[359px]:grid-cols-[96px_minmax(0,1fr)_auto] gap-x-1.5 gap-y-0.5 items-center relative px-1.5 py-1.5 border-b border-line cursor-pointer ${on ? 'bg-surface-2 shadow-[inset_3px_0_0_var(--color-primary)]' : ''} ${l.km?.par != null ? 'ml-3 border-l-2 border-l-warning bg-warning/5' : ''}`} data-kmc={l.km?.par != null ? l.km.par : undefined}
      data-testid="line" data-k={l.key} aria-selected={on} onClick={pick} onContextMenu={(e) => { e.preventDefault(); setMenu(true); }}>
      <div className={`col-span-full min-w-0 pr-8 flex items-baseline font-semibold text-[12.5px] ${on ? 'flex-wrap' : ''}`} title={full + (spec && !l.pour ? ' — ' + spec : '')} data-testid="ln-name">
        <span className={`min-w-0 ${on ? '' : 'truncate'}`}>{go ? full : p.name}</span>{tail && <span className="flex-none whitespace-pre">{tail}</span>}
        {alTxt(p, l.vid) && <span className="flex-none pl-1 font-normal text-[11px] text-muted whitespace-nowrap" data-testid="al">({alTxt(p, l.vid)})</span>}{/* HH-2: tên gọi khác, không in */}
        {/* POS đợt 3 · Đ3-2: ⓘ cách tính giá theo Khung & giá (rê chuột; không in bill) */}
        {kh && <span className="flex-none pl-1 font-normal text-muted cursor-help" data-testid="ln-kh" tabIndex={0} aria-label={kh} title={kh} onClick={(e) => { e.stopPropagation(); pos.toast(kh); }}>ⓘ</span>}
        {spec && !l.pour && <span className={`min-w-0 shrink-[1000] pl-1.5 font-normal text-[11.5px] text-muted ${on ? '' : 'truncate'}`} data-testid="ln-spec">{spec}</span>}
      </div>
      <div className={`min-w-0 flex justify-end @max-[419px]:justify-start @max-[419px]:col-span-full @max-[419px]:row-start-3 ${pm.length ? '' : '@max-[419px]:hidden'}`} data-testid="ln-d2">
        {/* PMM-05: giá cũ của khách lần trước (cảnh báo lỗ / vốn tăng); bấm mở bảng hỗ trợ giá ở dòng này */}
        {pm.length > 0 && <button className={`tag whitespace-nowrap ${pm[0].p === r.unitPrice ? 'solid' : sp?.loss ? 'bad' : ''}`} data-testid="ln-pm"
          title={`Giá cũ gần nhất ${fmt(pm[0].p)}đ (${pm[0].d}${pm[0].cho ? ' · ' + b.cust.name + ' mua hộ cho ' + pm[0].cho : ''})${sp?.loss ? ' · bán lỗ so vốn nay' : sp && sp.chg > 0.05 ? ' · ▲ vốn đã tăng' : ''}${pm.length > 1 ? ` · còn ${pm.length - 1} mức khác` : ''}. Bấm mở bảng hỗ trợ giá`}
          onClick={(e) => { e.stopPropagation(); h.onSup(i); }}><History />{fmt(pm[0].p)}{pm[0].cho && <span data-testid="ln-pm-cho">&nbsp;· cho {pm[0].cho}</span>}<span className="hidden @max-[419px]:inline">&nbsp;· {pm[0].d}</span>{pm[0].p === r.unitPrice ? ' ✔' : ''}{sp?.loss ? ' · lỗ' : sp && sp.chg > 0.05 ? <><span className="hidden @max-[419px]:inline">&nbsp;· vốn</span> ▲</> : ''}</button>}
      </div>
      <div className="relative min-w-0">{/* TTN-1: thành tiền gõ tay chia không chẵn → đơn giá hiện ≈ */}
      <NumInput money value={r.nop ? null : am ? Math.round(r.total / am.n) : r.unitPrice} placeholder={r.nop ? 'gõ giá' : undefined} aria-invalid={r.nop || undefined} aria-label={apx ? 'Đơn giá (khoảng, đã làm tròn)' : 'Đơn giá'} title={'Sửa giá trực tiếp (Enter)' + (am ? (am.count ? ' · giá mỗi ' + am.per : ' · giá cho ' + am.per) : '') + (apx ? ' · ≈ đã làm tròn, thành tiền giữ đúng số đã gõ' : '')}
        className={`w-full h-7 touch-in pointer-coarse:tracking-tight border rounded-md text-right px-1.5 ${back && !back.nop ? (apx ? '!pl-8 !pr-1' : '!pl-5 !pr-1') : apx ? 'pl-4' : ''} font-semibold text-[12px] num ${r.nop ? 'border-danger border-2 bg-surface' : l.override != null ? 'border-warning bg-warning/8' : 'border-line bg-surface'}`}
        onKeyDown={enterOut} onCommit={(v) => h.onPrice(l, v == null || !am ? v : (v * am.n) / l.qty)} />
      {back && !back.nop && <button type="button" className="hit absolute left-px inset-y-px w-[18px] grid place-items-center rounded-[5px] text-warning hover:bg-warning/20 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--focus)] peer" data-ry={l.key} data-testid="ln-back"
        aria-label={`Về giá niêm yết ${p.name} ${fmt(back.unitPrice)} / ${l.unit} (Y)`} onClick={(e) => { e.stopPropagation(); goBack(); }}><RotateCcw className="size-3.5" /></button>}
      {back && !back.nop && <span role="tooltip" data-testid="ln-backtip" className="hidden peer-hover:block peer-focus-visible:block absolute z-30 left-0 top-full mt-1 whitespace-nowrap rounded-md border border-line bg-surface px-2 py-0.5 text-[12px] text-text shadow-[var(--sh-lg)]">Niêm yết <b className="num">{fmt(back.unitPrice)}</b> · <kbd className="text-[10px]">Y</kbd></span>}
      {apx && <span className={`absolute ${back && !back.nop ? 'left-5' : 'left-1.5'} top-1/2 -translate-y-1/2 text-[12px] text-muted pointer-events-none`} aria-hidden data-testid="ln-apx">≈</span>}</div>
      <div className={`min-w-0 flex items-center gap-0.5 text-[11.5px] text-muted whitespace-nowrap ${!l.pour && us.length > 1 && !l.as ? '@max-[359px]:order-last @max-[359px]:col-span-full' : '@max-[359px]:hidden'}`} data-testid="ln-per">
        {!am && <span>/</span>}
        {!l.pour && us.length > 1 && !l.as /* dòng lượng nhỏ: đổi lượng ở ô SL, không đổi đơn vị */
          ? <select className="btn sm !h-7 !px-1 min-w-0 flex-1" aria-label="Đơn vị" value={l.unit} onChange={(e) => pos.setUnit(l.key, e.target.value)}>{us.map((u) => <option key={u.n} value={u.n}>{u.n}{u.f !== 1 && calc({ ...l, unit: u.n, qty: 1, override: null, as: null, mp: false }, groupOf(b)).nop ? ' · chưa có giá' : ''}</option>)}</select>
          : <span className="truncate">{am ? (am.count ? 'đ/' + am.per : 'cho ' + am.per) : l.unit}</span>}
      </div>
      <div className="flex items-center gap-1 min-w-0">
        <div className="flex flex-1 min-w-0 h-[28px] touch-44 border border-line rounded-lg overflow-hidden" data-testid="qbox">
          {!fix && <button className="w-7 flex-none bg-surface-2 hover:bg-line cursor-pointer grid place-items-center" aria-label="Giảm" onClick={() => pos.stepQty(l.key, -1)}><Minus className="size-3.5" /></button>}
          {fix ? <span className="flex-1 min-w-0 grid place-items-center font-bold text-[12.5px] num truncate px-1" data-testid="ln-fix" title={`Lượng ${l.as} gõ tay: muốn đổi lượng thì xoá dòng, chọn lại`}>{l.as}</span>
            : phL ? <input key={l.as!} defaultValue={String(ph.n)} aria-label="Số phần" data-testid="ln-ph" inputMode="numeric" title={`Số phần, mỗi phần ${ph.per} đong riêng · gõ lượng (VD 2 xị) để đổi lượng một phần`}
                className="flex-1 min-w-0 w-0 border-0 text-center font-bold text-[12.5px] num bg-surface touch-in"
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={(e) => { if (e.target.value.trim() !== String(ph.n)) pos.setQtyTxt(l.key, e.target.value); }} />
            : mk ? <NumInput value={mk.n} aria-label="Số lượng" title={'Số ' + mk.per} className="flex-1 min-w-0 w-0 border-0 text-center font-bold text-[12.5px] num bg-surface touch-in" onKeyDown={enterOut} onCommit={(v) => pos.setMk(l.key, v ?? 0)} />
            : small
            ? <input key={l.as ?? l.qty} defaultValue={l.as ?? String(l.qty).replace('.', ',')} aria-label="Số lượng" title="Gõ số hoặc lượng: 200g · 2 lạng · 1 xị · 500ml · 3 tấc"
                className="flex-1 min-w-0 w-0 border-0 text-center font-bold text-[12.5px] num bg-surface touch-in"
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={(e) => { if (e.target.value !== (l.as ?? String(l.qty).replace('.', ','))) pos.setQtyTxt(l.key, e.target.value); }} />
            : <NumInput value={l.qty} aria-label={l.wu || l.wm != null ? 'Số ' + l.unit + ' cân thật' : 'Số lượng'} data-wq={l.wu || l.wm != null ? l.key : undefined} className="flex-1 min-w-0 w-0 border-0 text-center font-bold text-[12.5px] num bg-surface touch-in" onKeyDown={enterOut} sync onCommit={(v) => pos.setQty(l.key, v ?? 0)} />}
          {!fix && <button className="w-7 flex-none bg-surface-2 hover:bg-line cursor-pointer grid place-items-center" aria-label="Tăng" onClick={() => pos.stepQty(l.key, 1)}><Plus className="size-3.5" /></button>}
        </div>
      </div>
      {/* TTN-1: gõ thành tiền → chốt đúng số đó, đơn giá = thành tiền ÷ SL (giá sàn / PIN như sửa đơn giá); SL 0 → khoá */}
      <NumInput money value={r.total} data-testid="ln-tot" aria-label="Thành tiền" disabled={!l.qty} title={l.qty ? 'Gõ thành tiền → đơn giá tự tính (Enter)' : 'Nhập SL trước'}
        className={`w-full min-w-0 @max-[359px]:w-[84px] pointer-coarse:@max-[359px]:w-[92px] h-7 touch-in border rounded-md text-right px-1.5 pointer-coarse:!px-1 pointer-coarse:tracking-tight font-bold text-[13.5px] num disabled:opacity-50 ${l.override != null ? 'border-warning bg-warning/8' : 'border-line bg-surface'}`}
        onKeyDown={enterOut} onCommit={(v) => { if (v && l.qty) h.onPrice(l, v / l.qty); }} />
      {r3.length > 0 && <div className="col-span-full relative text-[11.5px] text-muted leading-snug" data-testid="ln-r3" data-rule={r.rule}
        title={r.rule + (sm ? ` · Giá lượng nhỏ (UOM-16): ${smTitle}; giữa hai lượng nhanh theo giá lượng nhanh dưới, không đắt hơn lượng nhanh kế trên; từ 1 ${baseUnit(p)} trở lên: giá thường` : '')}>
        {r3.map((x, j) => <span key={j}>{j > 0 && (x as { key?: string }).key !== 'dg' && ' · '}{x}</span>)}{/* GG-1: icon (i) dính vào giá đơn vị, không chấm ngăn */}</div>}
      {(l.pk || l.wu || pkh) && <div className="col-span-full min-w-0 relative group/pk" data-testid="ln-pk">{/* POS-5: gợi ý giá gói, bấm / Alt+G mới áp · POS-5b: chữ ngắn, rê / Tab hiện giá tương đương */}
        <button className={`tag cursor-pointer !h-6 max-w-full ${l.pk || l.wu ? 'solid' : 'border-dashed'}`} data-pk={l.key} aria-pressed={!!(l.pk || l.wu)} aria-describedby={pkh && !l.pk ? 'pkt' + l.key : undefined}
          onClick={(e) => { e.stopPropagation(); pos.flipPk(l.key); }}>
          <Package /><span className="truncate">{l.pk || l.wu ? `Về giá ${l.wu?.unit ?? l.unit}` : `${pkh!.lab}: ${pos.canPk ? 'áp giá' : 'xin áp giá'} ${pkh!.un}${pos.canPk ? '' : ' (PIN)'} · −${fmt(pkh!.save)}đ`}</span><kbd className="text-[10px] opacity-70">Alt+G</kbd></button>
        {pkh && !l.pk && <div id={'pkt' + l.key} role="tooltip" data-testid="ln-pkt" className="hidden group-hover/pk:block group-focus-within/pk:block absolute left-0 top-full mt-0.5 z-20 bg-surface border border-fg rounded-md px-2 py-0.5 text-[11.5px] whitespace-nowrap shadow">{pkh.tip}</div>}</div>}
      {p.cb && <KidsLn l={l} p={p} onWho={onWho} />}
      {p.svc && <div className="col-span-full flex items-center gap-1.5 min-w-0 text-[11.5px] pl-2" data-testid="ln-svc"><WhoBtn l={l} k="" on={onWho} />
        {!p.base && !l.note && <span className="text-warning truncate">gõ nội dung ở Ghi chú · giá ở ô đơn giá</span>}</div>}
      {p.sug && !pos.bill.lines.some((x) => x.pid === p.sug) && <div className="col-span-full pl-2" data-testid="ln-sug">{/* HH-5b b2: dịch vụ gợi ý — bấm thêm dòng công, không tự thêm */}
        <button className="btn sm !h-6 !text-[11.5px]" data-sug={p.sug} title="Thêm dòng công gợi ý (Alt+C ở dòng đang chọn)" onClick={(e) => { e.stopPropagation(); pos.addLine(p.sug!, null, suOf(byId(p.sug!)), 1); }}>
          <Plus />{byId(p.sug).name}{on && <kbd className="hidden lg:inline">Alt+C</kbd>}</button></div>}
      {on && (kn > 0 || mi) && <div className="col-span-full flex flex-wrap gap-1.5 pl-2" data-testid="ln-ak">{/* HH-7: dòng đang chọn — hàng đi kèm (Alt+L) · ảnh (hộp thông tin) */}
        {kn > 0 && <button className="btn sm !h-6 !text-[11.5px]" data-ak={p.id} title="Hàng đi kèm (Alt+L)" onClick={(e) => { e.stopPropagation(); h.onAk(p.id); }}><Link2 />Đi kèm ({kn})<kbd className="hidden lg:inline">Alt+L</kbd></button>}
        {mi && <button className="btn sm !h-6 !text-[11.5px]" data-im={p.id} title="Ảnh · thông tin hàng (Alt+I)" onClick={(e) => { e.stopPropagation(); h.onInfo(l.pid, l.vid); }}><ImageIcon />Ảnh</button>}</div>}
      {(l.mk || l.rb || l.mkk) && <div className="col-span-full text-[11.5px] leading-snug" data-testid="ln-cb">
        {l.mkk ? <span className="tag" data-testid="ln-mkk">{byId(l.mkk.id).cb?.rls != null ? `làm tại chỗ ${fmtQ(l.mkk.n)} ${cbUnit(byId(l.mkk.id))}` /* CB-2 W4 */ : <>+ {jobOf(byId(l.mkk.id))[1].toLowerCase()} thêm {fmtQ(l.mkk.n)} {cbUnit(byId(l.mkk.id))} {byId(l.mkk.id).name}</>}</span>
          : l.mk ? <span className="tag">+ {jobOf(p)[1].toLowerCase()} thêm {l.mk} {cbUnit(p)}{p.cb?.job && p.cb.job !== 'db' ? '' : ' từ hàng lẻ'}</span> : <span className="tag">+ rã {l.rb!.n} bộ {byId(l.rb!.id).name}</span>}</div>}
      {hasTags && <div className="col-span-full flex flex-wrap items-center gap-1 text-[11px] pt-0.5" data-testid="ln-tags">
        {go && <span className="tag" data-testid="ln-go" title="Hàng gõ tay: không trừ kho, bill chỉ in tên">gõ tay</span>}
        {l.ad && <span className="tag" data-testid="ln-ad">ngoài danh mục{pos.role !== 'nv' && l.who?.['']?.pay == null && l.who?.['']?.v == null ? ' · vốn: bổ sung sau' : ''}</span>}
        {war !== 'Không' && <button type="button" className={`tag ok cursor-pointer ${l.wty != null ? 'font-semibold' : ''}`} data-testid="bh-tag" title="Đổi bảo hành dòng này" onClick={(e) => { e.stopPropagation(); h.onLineNote(l); }}><ShieldCheck />BH {war}{l.wty != null && ' · lần này'}</button>}
        {war !== 'Không' && (l.bh ? <button type="button" className="tag cursor-pointer max-w-full" data-testid="ln-sn" title="Sửa model / serial" onClick={(e) => { e.stopPropagation(); h.onSn(l); }}><span className="truncate">{snTxt(l.bh)}</span></button>
          : p.ser && <button type="button" className="tag border-dashed cursor-pointer" data-testid="ln-sn-add" title="Ghi model / serial (không bắt buộc)" onClick={(e) => { e.stopPropagation(); h.onSn(l); }}>＋ serial</button>)}{/* BH-5 */}
        {pos.isCut(l.pid) && (() => {
          const pl = pos.plans(l.pid).get(l.key)!, bad = planBad(pl);
          return <button className={`tag ${bad ? 'bad' : 'warn'}`} title="Kế hoạch cắt theo số lượng trong giỏ. Bấm để đổi" onClick={() => h.onCut(l.pid, l.key)}>
            {bad ? <TriangleAlert /> : <Scissors />}<span className="truncate">{l.unit !== p.units[0].n && `${ml(pl.q)} m · `}{chipText(pl)}</span></button>;
        })()}
        {/* P15: nhãn bán âm kho bấm = mở hộp thông tin hàng, con trỏ ở ô Tồn */}
        {/* P19: giá dòng chờ duyệt từ xa (chặn thanh toán) · bị từ chối / hết hạn → Gửi lại */}
        {l.req && <span className="tag warn" data-testid="ln-req">⏳ chờ {l.req.to} duyệt · còn {left(l.req.exp)}
          <button className="underline ml-1 cursor-pointer" onClick={(e) => { e.stopPropagation(); h.onReqCancel(l); }}>Huỷ</button></span>}
        {l.rej && <button className="tag bad" data-testid="ln-rej" title="Bấm để gửi lại yêu cầu (hoặc nhập PIN)" onClick={(e) => { e.stopPropagation(); h.onPrice(l, l.rej!.v); }}>
          {l.rej.het ? '⌛ Hết hạn, chưa ai duyệt' : `✖ ${l.rej.who} từ chối${l.rej.why ? ': ' + l.rej.why : ''}`} · Gửi lại</button>}
        {/* T5 · POS-10: mức đã duyệt (giữ ≥ mức này không hỏi lại; hạ thấp hơn phải duyệt lại) */}
        {r.below && l.approved && l.apv != null && !l.req && <span className="tag" data-testid="ln-apv" title="Giữ giá ≥ mức này không hỏi PIN lại; hạ thấp hơn phải duyệt lại">✔ Duyệt từ {fmt(l.apv)} · {l.apvBy || 'PIN'}</span>}
        {r.neg && <button className="tag warn" title={pos.canCost ? 'Bấm để sửa tồn (đếm thực tế)' : 'Bấm để xem tồn'} onClick={(e) => { e.stopPropagation(); h.onInfo(l.pid, l.vid, 'stock'); }}><TriangleAlert />tồn {r.stock}{r.held > 0 && ` (giữ ${r.held} chờ trả NCC)`} · thiếu {r.short} {r.mainUnit}</button>}
      </div>}
      {/* Dòng giỏ v3: mỗi ghi chú một dòng trọn, đủ chữ; ghi chú đặc thù kèm người ghi; cảnh báo chưa đọc viền đậm + nút Đã đọc */}
      {l.note && !go && <button className="col-span-full flex gap-1 items-start text-left text-[11.5px] text-info cursor-pointer hover:underline" data-testid="ln-note" title="Bấm để sửa ghi chú dòng"
        onClick={(e) => { e.stopPropagation(); h.onLineNote(l); }}><StickyNote className="size-3.5 mt-px flex-none" /><span><b>Ghi chú:</b> {l.note} <span className="text-muted whitespace-nowrap" data-testid="ln-np-t">· {(l.np ?? 'p') ? 'in: ' + NP.filter(([k]) => (l.np ?? 'p').includes(k)).map(([, n]) => n.replace('Phiếu ', '').replace('Bill khách', 'bill').toLowerCase()).join(' · ') : 'không in'}</span></span></button>}
      {notes.map((x) => { const w = x.n.level === 'warn' && !x.read; return (
        <div key={x.key} className={`col-span-full flex gap-1 items-start text-[11.5px] ${w ? 'border-2 border-danger rounded-md px-1.5 py-0.5 text-danger font-semibold' : 'text-info'}`} data-testid="ln-snote">
          <Flag className="size-3.5 mt-px flex-none" /><span className="min-w-0 flex-1">{x.n.text} <span className="font-normal text-muted">· {x.n.by}</span>{x.n.level === 'warn' && !w && ' ✔'}</span>
          {w && <button className="btn sm !h-6 flex-none" data-testid="ln-read" onClick={(e) => { e.stopPropagation(); pos.readNote(x.key); }}>Đã đọc</button>}
        </div>); })}
      {l.km && (() => { const v = kmOf(l, groupOf(b), r.total); return <div className="col-span-full flex flex-wrap items-center gap-1.5 text-[11.5px] pl-2 pr-1 py-0.5 rounded-md bg-warning/12 min-w-0" data-testid="ln-km">
        <span className="tag solid"><Gift />{l.km.set ? 'KM' : 'KM tay'}</span><span className="flex-1 min-w-0 [overflow-wrap:anywhere]">{kmTxt(l.km, v)}{l.km.by && l.km.ap ? ` · duyệt ${l.km.by}` : ''}</span>
        {!l.km.set && <button className="btn sm !h-6 max-sm:!h-11" data-testid="km-ed" onClick={(e) => { e.stopPropagation(); h.onKm(l); }}>Sửa</button>}
        {l.km.set && l.km.par != null && (kmSets.find((s) => s.id === l.km!.set)?.gifts[l.km.gi ?? 0]?.opts.length ?? 0) > 1 && <button className="btn sm !h-6 max-sm:!h-11" data-testid="km-swap" onClick={(e) => { e.stopPropagation(); pos.edit((y) => kmSwap(y, l)); }}>Đổi quà</button>}
        <button className="btn sm !h-6 max-sm:!h-11" data-testid="km-x" aria-label={'Bỏ KM dòng ' + p.name} onClick={(e) => { e.stopPropagation(); if (l.km?.set) pos.edit((y) => kmDrop(y, l)); else pos.lineAny(l.key, (y) => { y.km = undefined; }); }}>Bỏ</button></div>; })()}
      {kmCan(b, l).length > 0 && <div className="col-span-full flex flex-wrap gap-1.5 pl-2" data-testid="ln-kmadd">{/* KM-1: bộ KM chưa áp (bộ không tự áp / đã Bỏ) → bấm để áp */}
        {kmCan(b, l).map((s) => <button key={s.id} className="btn sm !h-6 max-sm:!h-11 !text-[11.5px] border-dashed" data-kmadd={s.id} title={setTip(s)} onClick={(e) => { e.stopPropagation(); pos.edit((y) => kmApply(y, l, s.id)); }}><Gift />+ KM: {s.n}</button>)}</div>}
      {hh && <HhLn l={l} v={hh.v} up={hh.up} />}
      <LnMenu l={l} i={i} h={h} open={menu} setOpen={setMenu} editable={editable} />
      {r.below && !l.approved && (
        <div className="col-span-full alert bad"><TriangleAlert /><div><b>Dưới giá sàn</b> · cần Người nhà/Chủ duyệt bằng PIN trước khi thanh toán
          <button className="btn sm ml-1.5" onClick={() => h.onApprove(l)}>Duyệt</button></div></div>
      )}
      {pos.costOn && (
        <div className="col-span-full costbox num">
          Vốn {pos.costTxt(p, l.vid)}/{p.units[0].n}{pos.seeLai && <>{pos.canCost && ` (${p.costAt})`} · Lãi dòng{' '}
          {(() => { const pr = r.total - kmOf(l, groupOf(b), r.total) - lineCost(l, groupOf(b)); /* KM-1 */ return <b className={pr < 0 ? 'text-danger' : ''}>{pr >= 0 ? '+' : ''}{cf(pr)}{pr < 0 ? ' (bán lỗ)' : ''}</b>; })()}
          {!go && pos.canCost && <>{' '}· Nhập gần nhất: {buyTxt(lastBuy2(p, l.vid))} ({p.lastAt} · {p.lastNcc}) · Báo NCC {cf(quoteOf(p, l.vid))}</>}</>}
        </div>
      )}
    </div>
  );
}

/* Dòng giỏ v3: một nút ⋯ góc phải hàng 1 (rê lên dòng thì hiện, dòng đang chọn luôn hiện). Rê lên ⋯ mở menu, rê ra tự ẩn sau ~0,5 giây (CSS .lnmore);
   chạm ⋯ / chuột phải dòng / phím M ở dòng đang chọn mở hẳn (open), con trỏ ở mục đầu: ↑↓ đi vòng, Enter bấm, Esc đóng về giỏ. Xoá dòng cuối, tách riêng */
/* MHH-1 B2: hưởng người mua hộ của dòng (Chủ / Người nhà) — sửa % tại chỗ: hạ tự do, tăng quá mức đặt ghi "tăng quá mức" (máy chủ ghi duyệt người lưu) */
/* HH-5a dòng con combo · HH-5b công trong combo có ô Người làm · SX-1: Q2 sửa SL thành phần (bán kèm) ngay trên dòng, W5 hiện theo món:
   Ẩn → nhân viên không có thành phần (máy chủ không gửi), Chủ / Người nhà bấm "Công thức ▸" mới hiện */
function KidsLn({ l, p, onWho }: { l: Line; p: Product; onWho: (k: string) => void }) {
  const pos = usePos(), [open, setOpen] = useState(false), [ed, setEd] = useState<Record<number, string>>({}), [kc, setKc] = useState<number | null>(null);
  const an = showOf(p) === 'an', mgr = pos.role !== 'nv', virt = !p.cb!.pack, edited = !!l.kq?.some((x) => x != null);
  if (!p.cb!.items.length) return null;
  /* W5 Ẩn: Chủ / Người nhà bấm Công thức mới thấy hết; thành phần cắt lẻ (W4) luôn hiện vì phải cắt */
  const vis = p.cb!.items.map((_, i) => i).filter((i) => !an || open || !mgr || byId(p.cb!.items[i].pid).cut);
  const set = (i: number, x: string) => {
    setEd((o) => { const c = { ...o }; delete c[i]; return c; });
    const n = x.trim() === '' ? null : Number(x.replace(',', '.'));
    if (n != null && !(n >= 0)) { pos.toast('SL thành phần không âm'); return; }
    pos.lineAny(l.key, (y) => { const k = [...(y.kq ?? Array<number | null>(nkOf(p)).fill(null))]; k[rj(p, i)] = n == null || Math.abs(n / l.qty - p.cb!.items[i].q) < 1e-9 ? null : n / l.qty; y.kq = k.some((v) => v != null) ? k : undefined; });
  };
  return <div className="col-span-full text-[11.5px] text-muted leading-snug" data-testid="ln-kids" onClick={(e) => e.stopPropagation()}>
    {vis.map((i) => { const k = p.cb!.items[i], c = byId(k.pid), tot = Math.round(kqOf(l, p, i) * l.qty * 1000) / 1000, nm = c.name + (k.vid ? ' ' + k.vid.replace(/-/g, '/') : '');
      const pl = c.cut && virt ? pos.plans(c.id).get(kidKey(l.key, rj(p, i))) : undefined;
      return <div key={i} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0 pl-2" title={kidTxt({ ...k, q: kqOf(l, p, i) }, l.qty)}>
        {virt && !c.svc ? <>· <input className={`fld !h-6 !w-14 !px-1 !text-[11.5px] text-right num ${l.kq?.[rj(p, i)] != null ? 'font-bold' : ''}`} inputMode="decimal" data-kq={i} aria-label={'SL ' + nm}
          value={ed[i] ?? fmtQ(tot)} onFocus={(e) => { setEd((o) => ({ ...o, [i]: fmtQ(tot) })); e.target.select(); }} onChange={(e) => setEd((o) => ({ ...o, [i]: e.target.value }))}
          onBlur={(e) => set(i, e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setEd((o) => { const c = { ...o }; delete c[i]; return c; }); (e.target as HTMLInputElement).blur(); } }} />
          <span className="truncate min-w-0">{k.unit} {nm}</span></> : <span className="truncate">· {kidTxt(k, l.qty)}</span>}
        {pl && <button className={`tag cursor-pointer max-w-full ${planBad(pl) ? 'bad' : 'warn'}`} data-kcut={i} title="Chọn đoạn dở / cuộn để cắt" onClick={() => setKc(i)}>
          {planBad(pl) ? <TriangleAlert /> : <Scissors />}<span className="truncate">{chipText(pl)}</span></button>}
        {c.svc && <WhoBtn l={l} k={k.pid} on={onWho} />}</div>; })}
    {(edited || an) && <div className="flex flex-wrap items-center gap-1.5 pl-2">{edited && <><span className="tag" data-testid="ln-kq">đã sửa SL thành phần</span>
      <button className="btn ghost sm !h-6 !px-1" onClick={() => pos.lineAny(l.key, (y) => { y.kq = undefined; })}>theo công thức</button></>}
      {an && mgr && <button className="btn ghost sm !h-6 !px-1" data-testid="ln-cong" onClick={() => setOpen(!open)}>{open ? 'Ẩn công thức' : 'Công thức ▸'}</button>}</div>}
    {kc != null && <KidCut l={l} p={p} i={kc} onClose={() => setKc(null)} />}
  </div>;
}

/* SX-1 W4: chọn đoạn cho thành phần cắt lẻ của món lắp — đoạn lẻ đủ dài, ít dư nhất trước; rồi cuộn nguyên. Độ dài sửa được (tận dụng đoạn lẻ: gõ độ dài thật ≤ đoạn).
   Phần dư thành đoạn dở mới. ↑↓ chuyển · Enter chọn · Esc đóng. */
function KidCut({ l, p, i, onClose }: { l: Line; p: Product; i: number; onClose: () => void }) {
  const pos = usePos(), k = p.cb!.items[i], c = byId(k.pid), ri = rj(p, i), f = unitOf(c, k.unit, null).f, keep = specOf(c).keep;
  const pl = pos.plans(c.id).get(kidKey(l.key, ri)), q = pl?.q ?? 0, [len, setLen] = useState(fmtQ(q));
  if (!pl) return null;
  const cur = l.kc?.[ri]?.src ?? (pl.mode === 'roll' ? 'roll' : pl.src?.id);
  const fits = pl.open.filter((r) => r.len >= q - 1e-9).sort((a, b) => a.len - q - (b.len - q));
  const pick = (src: string, res: number) => { pos.lineAny(l.key, (y) => { y.kc = { ...y.kc, [ri]: { src, why: '', keepOvr: res > 0 && res < keep } }; }); onClose(); };
  const setQ = (v: string) => { const n = Number(v.replace(',', '.')); if (!(n > 0)) { setLen(fmtQ(q)); return; }
    pos.lineAny(l.key, (y) => { const a = [...(y.kq ?? Array<number | null>(nkOf(p)).fill(null))]; a[ri] = Math.abs(n / f / l.qty - k.q) < 1e-9 ? null : n / f / l.qty; y.kq = a.some((x) => x != null) ? a : undefined; }); };
  const opt = (id: string, t: string, res: number, sub: string) => <button key={id} role="option" aria-selected={cur === id} data-ko={id}
    className={`flex items-center gap-2 text-left p-2 rounded-lg border cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary ${cur === id ? 'border-primary border-2 !p-[7px]' : 'border-line'}`}
    onClick={() => pick(id, res)}><span className="flex-1 min-w-0 [overflow-wrap:anywhere]"><b>{t}</b><span className="block text-[11.5px] text-muted">{sub}</span></span>
    {res > 0 && res < keep && <span className="tag warn flex-none">dư ngắn</span>}</button>;
  return (
    <Modal size="sm" title={<>Chọn đoạn · {c.name}</>} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng<K>Esc</K></button>}>
      <div data-testid="kcut" className="text-[12.5px] flex flex-col gap-2" onKeyDown={(e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; const bs = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=option]')], x = bs.indexOf(document.activeElement as HTMLElement);
        if (x < 0) return; e.preventDefault(); bs[(x + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length]?.focus(); }}>
        <label className="flex flex-wrap items-center gap-1.5">Cắt <input id="kc-len" className="fld !w-20 text-right num" inputMode="decimal" value={len} onFocus={(e) => e.target.select()}
          onChange={(e) => setLen(e.target.value)} onBlur={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} /> m {c.name}
          <span className="text-muted">(công thức {fmtQ(k.q * f * l.qty)} m · sửa được để tận dụng đoạn lẻ)</span></label>
        <span className="text-muted">Đoạn lẻ đủ dài (ít dư nhất trước), rồi cuộn nguyên:</span>
        <div className="flex flex-col gap-1" role="listbox" aria-label="Chọn đoạn">
          {fits.map((r) => opt(r.id, `${r.fresh ? 'Dư cuộn vừa khui' : 'Đoạn ' + r.id} · ${ml(r.len)} m`, r2(r.len - q), r2(r.len - q) > 0 ? `còn dư ${ml(r.len - q)} m thành đoạn dở` : 'cắt vừa hết đoạn'))}
          {pl.rolls > 0 && opt('roll', `Cuộn mới · còn ${pl.rolls} cuộn`, r2(specOf(c).roll - q), `dư ${ml(specOf(c).roll - q)} m thành đoạn dở`)}
          {!fits.length && !pl.rolls && <p className="text-danger m-0" role="alert">Không còn đoạn đủ {ml(q)} m và hết cuộn nguyên: sửa độ dài hoặc nhập thêm hàng.</p>}
        </div>
      </div>
    </Modal>
  );
}

function HhLn({ l, v, up }: { l: Line; v?: [number, number]; up: boolean }) {
  const pos = usePos(), [ed, setEd] = useState<string | null>(null), cur = l.hhp ?? v?.[0] ?? 0;
  const set = (x: string) => { setEd(null); const n = x.trim() === '' ? null : Number(x.replace(',', '.'));
    if (n != null && (!(n >= 0) || n > 100)) { pos.toast('% hưởng từ 0 tới 100'); return; }
    pos.edit((b) => { const y = b.lines.find((z) => z.key === l.key); if (y) y.hhp = n ?? undefined; }); };
  return <div className="col-span-full flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-muted" data-testid="ln-hh" onClick={(e) => e.stopPropagation()}>
    <span>Hưởng</span>
    <input className="fld !h-7 !w-14 !px-1 text-right num" inputMode="decimal" aria-label="% hưởng người mua hộ" value={ed ?? String(cur)} onFocus={(e) => { setEd(String(cur)); e.target.select(); }}
      onChange={(e) => setEd(e.target.value)} onBlur={(e) => set(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setEd(null); (e.target as HTMLInputElement).blur(); } }} />
    <span>% · <b className="num text-fg">{fmt(v?.[1] ?? 0)}</b></span>
    {l.hhp != null && <button className="btn ghost sm !h-6 !px-1" onClick={() => pos.edit((b) => { const y = b.lines.find((z) => z.key === l.key); if (y) y.hhp = undefined; })}>theo mức đặt</button>}
    {up && <span className="tag warn">tăng quá mức đặt</span>}
  </div>;
}

function LnMenu({ l, i, h, open, setOpen, editable }: { l: Line; i: number; h: CartHandlers; open: boolean; setOpen: (o: boolean) => void; editable: boolean }) {
  const pos = usePos(), box = useRef<HTMLSpanElement>(null), [up, setUp] = useState(false);
  /* gần đáy giỏ thì mở lên trên (không bị khung giỏ cắt) */
  const place = () => { const r = box.current!.getBoundingClientRect(), lim = box.current!.closest('#cart-lines')?.getBoundingClientRect().bottom ?? innerHeight; setUp(lim - r.bottom < 270 && r.top - 80 > 270); };
  useEffect(() => {
    if (!open) return;
    place(); box.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', out); return () => document.removeEventListener('mousedown', out);
  }, [open]);
  const keys = (e: React.KeyboardEvent) => {
    const it = [...box.current!.querySelectorAll<HTMLElement>('[role=menuitem]')], k = it.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); it[(k + (e.key === 'ArrowDown' ? 1 : it.length - 1)) % it.length]?.focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); document.getElementById('cart-lines')?.focus(); }
  };
  const go = (f: () => void) => () => { setOpen(false); f(); };
  return (
    <span ref={box} className="lnmore" data-open={open || undefined} data-testid="ln-acts" onClick={(e) => e.stopPropagation()} onMouseEnter={place} onKeyDown={keys}>
      <button type="button" className="btn sm ib !h-6 !min-w-8 !px-1.5" aria-haspopup="menu" aria-expanded={open} aria-label={`Thao tác dòng ${byId(l.pid).name} (M)`}
        title="Thao tác (M · chuột phải)" onClick={() => setOpen(!open)}><Ellipsis /></button>
      <span role="menu" data-testid="ln-more" className={`lnpop absolute z-30 right-0 ${up ? 'bottom-full mb-0.5' : 'top-full mt-0.5'} w-60 max-w-[85vw] p-1 flex flex-col bg-surface border border-line rounded-lg shadow-[var(--sh-lg)] text-[13px]`}>
        <Item onClick={go(() => h.onLineNote(l))}><NotebookPen />Ghi chú · bảo hành</Item>
        {l.pid !== GO && l.di == null && <Item k="K" onClick={go(() => h.onKm(l))}><Gift />KM / tặng</Item>}{/* KM-1 */}
        {lineWar(l) !== 'Không' && <Item onClick={go(() => h.onSn(l))}><Barcode />Model / serial</Item>}{/* BH-5 */}
        {editable && <Item onClick={go(() => h.onEditLines(l.pid))}><Pencil />Đổi loại / đơn vị</Item>}
        <Item k="Alt+I" onClick={go(() => h.onInfo(l.pid, l.vid))}><Info />Thông tin</Item>
        {l.pid !== GO && <Item onClick={go(() => h.onNeed(l.pid, l.vid))}><ClipboardPlus />Thêm vào Cần mua</Item>}{/* CM-1 */}
        {pos.canCost && <Item k="Alt+S" onClick={go(() => h.onSup(i))}><BadgeDollarSign />Hỗ trợ giá</Item>}
        {(() => { const mk = mkOf(byId(l.pid), l), mu = l.pour ? 'lít' : byId(l.pid).units[0].n; /* POS-3 */
          return mk && <Item onClick={go(() => { pos.flipMp(l.key); document.getElementById('cart-lines')?.focus(); })}><ArrowLeftRight />{l.mp ? 'Về giá ' + mk.per : 'Tính theo giá ' + mu}</Item>; })()}
        {l.pid !== GO && l.override != null && <Item k="Y" onClick={go(() => (document.querySelector<HTMLElement>(`[data-ry="${l.key}"]`)?.click()))}><RotateCcw />Về giá niêm yết</Item>}
        {l.pid !== GO && l.override != null && pos.canCost && <Item onClick={go(() => pos.keepPrice(l.key))}><Save />{unitOf(byId(l.pid), l.unit, l.vid).f !== 1 ? `Lưu làm giá ${l.unit}` : 'Lưu làm giá lẻ'}</Item>}
        <hr className="my-1 border-line border-dashed" />
        <Item k="Delete" onClick={go(() => { pos.delLine(l.key); document.getElementById('cart-lines')?.focus(); })}><Trash2 /><b>Xoá dòng</b></Item>
      </span>
    </span>
  );
}

/* DG-1 chip "giá lượng nhỏ": rê chuột / bấm / Tab + Enter mở hộp nhỏ ghi cách tính; Esc / rời chip đóng. Bấm không chọn dòng */
function DgChip({ txt }: { txt: string[] }) {
  const [o, setO] = useState(false);
  return <span className="inline-block ml-1 group/dg">
    <button type="button" className="hit inline-grid place-items-center align-middle size-[18px] rounded-full cursor-help hover:text-fg focus-visible:outline-2 focus-visible:outline-[var(--focus)]" data-testid="ln-dg"
      aria-label="Giá lượng nhỏ: xem cách tính" aria-expanded={o} onClick={(e) => { e.stopPropagation(); setO(!o); }} onBlur={() => setO(false)} onKeyDown={(e) => { if (e.key === 'Escape' && o) { e.stopPropagation(); setO(false); } }}><Info className="size-3.5" /></button>
    <span role="tooltip" data-testid="ln-dgtip" className={`${o ? 'block' : 'hidden'} group-hover/dg:block absolute z-30 left-0 top-full mt-1 w-[min(260px,100%)] rounded-lg border border-line bg-surface p-2 text-[12px] text-text shadow-[var(--sh-lg)] whitespace-normal`}>
      {txt.map((x, i) => <span key={i} className="block">{x}</span>)}</span>
  </span>;
}

/* BGL-1 W4 (R9 R18): giỏ có khách / người mua hộ có báo giá đang mở → Nạp cả báo giá · Xem · Ẩn (giỏ này) */
function BqBanner() {
  const pos = usePos(), b = pos.bill;
  if (b.src || b.mk || b.bqH) return null;
  const ids = ownIds(b), qs = custQuotes(pos.docs, ids);
  if (!qs.length) return null;
  const d = qs[0], nm = (id: string) => (id === b.cust.id ? b.cust : b.buyer)?.name.split(' – ')[0] ?? '';
  const exp = (d.expOff ?? 0) < 0 ? `hết hạn ${dm(d.expOff)}` : `còn ${d.expOff === 0 ? 'đến hết hôm nay' : d.expOff + ' ngày'}`, fr = d.free?.length ?? 0;
  return (
    <div className="flex flex-wrap items-center justify-between gap-1.5 mt-1.5 px-2 py-1 rounded-md border-2 border-fg bg-surface-2 text-[12px]" data-testid="c-bq">
      <span className="min-w-0 [overflow-wrap:anywhere]">{qs.length > 1 ? <b>{nm(d.cid)} có {qs.length} báo giá</b> : <><b>{nm(d.cid)} có báo giá {d.no}</b> · {d.staff} báo {dm(d.madeOff)} · {exp} · {d.lines.length + fr} món · <span className="num">{fmt(docTotal(d))}</span>{fr > 0 && ` · +${fr} món ngoài danh mục`}</>}</span>
      <span className="flex gap-1">
        {qs.length === 1 && <button className="btn sm pri" data-testid="c-bq-load" onClick={() => pos.loadDoc(d)}>Nạp cả báo giá</button>}
        <button className="btn sm" data-testid="c-bq-see" onClick={() => { location.hash = qs.length === 1 ? '#/bao-gia?sel=' + d.no : '#/bao-gia'; }}>Xem</button>
        <button className="btn sm" aria-label="Ẩn dải báo giá của giỏ này" data-testid="c-bq-hide" onClick={() => pos.billAny(b.id, (y) => { y.bqH = true; })}>Ẩn</button>
      </span>
    </div>
  );
}

/* PKH-1 W1: khách mua nhanh gõ thẳng Tên · SĐT ở đầu giỏ (không mở hộp)
   PKH-2 W1 ("đồng ý" 2026-12-02): gõ từ 6 số → gợi ý ≤ 20 khách (khớp mọi vị trí, mua gần nhất lên đầu) · ↑↓ Enter chọn · Esc / bấm ra ngoài đóng tạm, sửa số / bấm lại ô → hiện lại */
const ddmm = (n: number) => String(n % 100).padStart(2, '0') + '/' + String(Math.floor(n / 100)).padStart(2, '0');
function WalkBox({ ph, onDone }: { ph: boolean; onDone: () => void }) {
  const pos = usePos(), b = pos.bill, [open, setOpen] = useState(false), [act, setAct] = useState(0);
  const hits = useMemo(() => phoneSuggest(b.walkPhone), [b.walkPhone]), on = open && hits.length > 0, ac = Math.min(act, Math.max(0, hits.length - 1));
  const use = (h: PhHit) => {
    const x = h.c, t0 = totals(b).grand, t1 = totals({ ...b, cust: x, group: null }).grand, d = t1 - t0, typed = `${b.walkName} ${b.walkPhone}`.trim();
    setOpen(false); pos.setCust(x);
    if (typed) pos.edit((y) => { y.note = (y.note ? y.note + ' · ' : '') + 'Khách gõ: ' + typed; });
    pos.toast(`Đã dùng hồ sơ ${x.name}` + (d ? ` · giá theo ${x.group}: giỏ ${d < 0 ? 'giảm' : 'tăng'} ${fmt(Math.abs(d))}` : ''));
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!hits.length) return; e.preventDefault(); if (!on) { setOpen(true); return; } setAct((ac + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length); }
    else if (e.key === 'Enter' && on) { e.preventDefault(); e.stopPropagation(); use(hits[ac]); }
    else if (e.key === 'Escape' && on) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };
  const inp = 'fld !h-8 max-sm:!h-11 min-w-0';
  return <div className="mt-1.5 flex flex-col gap-1" data-testid="walk-box" onKeyDown={(e) => { if (ph && e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); onDone(); } }}>
    <div className="flex gap-1.5">
      <input className={inp + (ph ? ' flex-[3]' : ' flex-1')} autoFocus={ph} id="w-name" placeholder="Tên (giao, bảo hành)" aria-label="Tên người mua · ở giỏ" autoComplete="off" value={b.walkName} onChange={(e) => { const v = e.target.value; pos.edit((x) => { x.walkName = v; }); }} />
      <input className={inp + (ph ? ' flex-[2]' : ' flex-1')} id="w-phone" placeholder="SĐT" aria-label="Số điện thoại người mua · ở giỏ" inputMode="tel" autoComplete="off" value={b.walkPhone}
        role="combobox" aria-expanded={on} aria-controls="w-ph-ls" aria-autocomplete="list" aria-activedescendant={on ? 'w-ph-' + ac : undefined}
        onChange={(e) => { const v = e.target.value; setOpen(true); setAct(0); pos.edit((x) => { x.walkPhone = v; }); }} onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={key} />
      {ph && <button type="button" className="btn sm min-h-11 flex-none" id="w-done" onClick={onDone}>Xong</button>}
    </div>
    {on && <div className="border-2 border-fg rounded-lg max-h-[240px] overflow-auto bg-surface text-[12.5px]" id="w-ph-ls" role="listbox" aria-label="Khách có SĐT khớp" data-testid="ph-sug">
      {hits.map((h, i) => <div key={h.c.id} id={'w-ph-' + i} role="option" aria-selected={i === ac} data-testid="ph-opt" className={`flex flex-wrap items-center justify-between gap-x-2 px-2 py-1 min-h-8 max-sm:min-h-11 cursor-pointer border-b border-line last:border-b-0 ${i === ac ? 'bg-surface-2 outline outline-2 -outline-offset-2 outline-fg' : 'hover:bg-surface-2'}`}
        onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setAct(i)} onClick={() => use(h)}>
        <span className="min-w-0 break-words"><b>{h.c.name}</b> · <span className="num">{phoneHi(h.n, b.walkPhone).map(([t, m], j) => (m ? <b key={j} className="underline">{t}</b> : <span key={j}>{t}</span>))}</span></span>
        <span className="text-muted text-[11.5px]">{h.c.group}{h.c.debt > 0 ? ` · nợ ${fmt(h.c.debt)}` : ''}{h.lb ? ` · mua ${ddmm(h.lb)}` : ''}</span></div>)}
      <div className="px-2 py-1 text-[11px] text-muted">{hits.length >= 20 ? '20 khách gần nhất · gõ thêm số để lọc' : `${hits.length} khách`} · ↑↓ chọn · Enter dùng · Esc đóng</div>
    </div>}
  </div>;
}

/* PSD-1 W1 ("đồng ý" 2026-12-05): khách đưa tiền trước khi chọn xong → giữ trên bill (như "Khách mua thêm · giữ tiền đã đưa" ở Thanh toán), chưa vào sổ quỹ.
   Giỏ hiện "Đã đưa X · chưa thối Y / còn thiếu Y / đủ", tự tính lại khi thêm hàng; lần Thanh toán sau điền sẵn số tiền này */
function GiveModal({ need, cur, onClose, onOk }: { need: number; cur?: number; onClose: () => void; onOk: (v: number) => void }) {
  const [v, setV] = useState<number | null>(cur ?? null);
  const ok = () => { if (v != null && v >= 0) onOk(Math.round(v)); };
  return <Modal size="sm" title="Khách đưa trước" onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="gv-ok" disabled={v == null || (!v && !cur)} onClick={ok}>{v === 0 && cur ? 'BỎ GHI NHỚ' : 'GIỮ TIỀN'}</button></>}>
    <div className="flex flex-col gap-2" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } }}>
      <label className="lbl" htmlFor="gv-in">Số tiền khách đưa</label>
      <NumInput id="gv-in" money autoFocus className="fld !h-12 !text-[22px] font-bold text-right num" value={v} live={setV} onCommit={setV} />
      <div className="flex flex-wrap gap-1" role="group" aria-label="Chọn nhanh">
        {[200000, 500000, 1000000].map((x) => <button key={x} type="button" className="btn sm flex-1 num max-sm:min-h-11" onClick={() => setV(x)}>{x >= 1e6 ? fmt(x / 1e6) + 'tr' : fmt(x / 1000) + 'k'}</button>)}
        <button type="button" className="btn sm flex-1 max-sm:min-h-11" id="gv-du" onClick={() => setV(need)}>Đúng tiền</button></div>
      <p className="m-0 text-[12px] text-muted" data-testid="gv-sum">Cần thu {fmt(need)}đ{v != null && v > 0 ? (v > need ? ` · chưa thối ${fmt(v - need)}đ` : v < need ? ` · còn thiếu ${fmt(need - v)}đ` : ' · đủ') : ''}. Giữ trên bill, chưa vào sổ quỹ; khách mua thêm thì tự tính lại.</p>
    </div>
  </Modal>;
}

/* DV-19 W4: dòng sửa ngoài chưa có giá khách → gõ ngay (Chủ / Người nhà: Enter trống = gợi ý vốn · nhân viên: PIN Chủ / Người nhà) */
function GkIn({ l }: { l: Line }) {
  const pos = usePos(), mgr = pos.role !== 'nv', [v, setV] = useState<number | null>(null), g = l.gk!;
  const ok = () => { const x = v ?? (mgr ? g.v ?? null : null); if (x == null) { document.getElementById(`gk-${l.key}`)?.focus(); return; }
    pos.guard(`Giá khách ${g.n}: ${fmt(x)}đ · Chủ / Người nhà gõ giá (PIN)`, (tok, by) => pos.setOverride(l.key, x, true, tok, by)); };
  return <span className="inline-flex flex-wrap items-center gap-1" data-testid="ln-gk" onClick={(e) => e.stopPropagation()}><b className="tag bad">Chưa có giá khách</b>
    <NumInput id={`gk-${l.key}`} money className="fld !h-8 !w-28 text-right num" aria-label={`Giá khách ${g.n}`} placeholder={mgr && g.v != null ? fmt(g.v) : 'gõ giá'} title={mgr && g.v != null ? `Enter trống = gợi ý ${fmt(g.v)}đ (= vốn)` : undefined} value={v} live={setV} onCommit={setV}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); ok(); } }} />
    <button className="btn sm !h-8" data-testid="ln-gk-ok" onClick={ok}>{mgr ? 'Lấy giá' : 'Gõ giá (PIN)'}</button></span>;
}

/* POS-18: menu "Thêm" dùng chung cho cuối giỏ và thanh dưới điện thoại (một danh sách, không làm bản thứ hai) */
export function MoreDrop({ h, testid = 'b-more', className = 'btn ghost !h-12 !w-11 flex-col !gap-0.5 !px-0 text-[10.5px]' }: { h: Pick<CartHandlers, 'onLay' | 'onCopy' | 'onTplSave' | 'onSend'>; testid?: string; className?: string }) {
  const pos = usePos(), b = pos.bill, block = payBlock(b);
  return <Drop up testid={testid} title="Lấy sau / Giao sau · Giữ bill (hoặc bấm ＋ Bill mới: bill đang làm tự giữ) · Lưu báo giá · Báo giá ĐT · Tách bill · Sao chép giỏ · Lưu giỏ mẫu · Gửi quầy khác" className={className} label={<><Ellipsis /><span>Thêm</span></>}>
            {h.onLay && <Item id="b-lay2" k="Shift+F9" disabled={!b.lines.length || block.length > 0 || b.delivery.on || !!b.ret} onClick={h.onLay}><Package />{b.delivery.on ? 'Lấy sau (bill giao: dùng Giao)' : b.ret ? 'Lấy sau (không cho bill đổi trả)' : 'Lấy sau / Giao sau…'}</Item>}
            <Item k="F7 · Ctrl+S" testid="b-hold" onClick={pos.holdBill}><Pause />Giữ bill</Item>
            {b.src?.kind === 'order' && <Item testid="b-dpr" onClick={() => pos.setQsend({ no: b.src!.no, ch: 'in' })}><Printer />In phiếu đặt {b.src.no}</Item>} {/* DD-1 W3 */}
            {!b.mk && <Item disabled={!b.lines.length} testid="b-conv" onClick={() => pos.toQuote(b)}><FileText />Lưu báo giá</Item>}
            {!b.mk && !b.src && <Item disabled={!b.lines.length} testid="b-tel" onClick={() => window.dispatchEvent(new Event('bq-tel'))}><Phone />Báo giá ĐT (khách gọi điện)</Item>} {/* BGL-1 W2 */}
            {leaveOk(b) && <Item testid="b-leave" onClick={() => window.dispatchEvent(new Event('tv-leave'))}><Wrench />Khách để máy lại (thay vật tư)…</Item>} {/* DV-16 D7 W7 */}
            <Item disabled={!b.lines.length} onClick={() => pos.toast('Tách bill: làm ở vòng sau')}><Split />Tách sang bill khác</Item>
            <Item disabled={!b.lines.length} testid="b-copy" onClick={h.onCopy}><Copy />Sao chép giỏ</Item>
            <Item disabled={!b.lines.length} testid="b-tsave" onClick={h.onTplSave}><Save />Lưu giỏ mẫu</Item>
            <Item disabled={!b.lines.length} testid="b-send" onClick={h.onSend}><ArrowLeftRight />Gửi bill sang quầy khác…</Item>
          </Drop>;
}
