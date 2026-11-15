import { BadgeDollarSign, Package, ClipboardList, Scissors, ChevronDown, Copy, Trash2, Ellipsis, FileText, Flag, History, Info, Minus, NotebookPen, Pause, Pencil, Plus, Printer, RotateCcw, Save, ShieldCheck, ShoppingCart, Split, StickyNote, TriangleAlert, Truck, UserPlus, Wallet, ArrowLeftRight, Link2, Image as ImageIcon, X } from 'lucide-react';
import { Drop, Item } from '../ui/Drop';
import { useEffect, useRef, useState } from 'react';
import { byId, pointRule, shop } from '../data/mock';
import { billCost, botOf, botTargets, calc, canMake, costOf, fmt, groupOf, hhOf, lastOf, payerOf, ptsOf, lineCost, packHint, quoteOf, ruleTxt, specV, suOf, support, svcParts, totals, unitsOf, xeOut } from '../lib/pricing';
import type { Line } from '../lib/types';
import { NumInput } from '../ui/NumInput';
import { chipText, ml, planBad } from '../lib/cut';
import { alTxt, fullName, noteMatch } from '../lib/variant';
import { amShow, anchors, baseUnit, hasAmt, mkOf, qtyTxt } from '../lib/small';
import { PickBox, PoBox } from './PickBox';
import { notesFor, payBlock, pickChanged, pmFor, usePos } from './usePos';
import { cf } from '../lib/cc';
import { RetBody } from './RetDrawer';
import { khTxt } from '../lib/band';
import { left, useMm } from '../lib/mm';
import { kidTxt, usedOf } from '../lib/combo';
import { WhoModal } from './WhoModal';
import { lineWar, NP } from './prdocs';
import { kemOf } from '../lib/links';
import { mainImg } from '../items/Gallery';

const TYPE = { than: ['Thân thiết', 'ok'], nv: ['Nhân viên', 'inf'], walk: ['Không lưu hồ sơ', ''] } as const;
const tr = (n: number) => (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const initials = (s: string) => s.split(/[\s–-]+/).filter((w) => /^\p{Lu}/u.test(w)).slice(0, 2).map((w) => w[0]).join('') || s[0];

export interface CartHandlers {
  onCust: () => void; onRole: (tab: 'buyer' | 'ref') => void; onCard: () => void; onDebt: (cid: string) => void; onNote: () => void; onLineNote: (l: Line) => void; onEditLines: (pid: string) => void; onCut: (pid: string, key?: number) => void; onShip: () => void;
  onPrice: (l: Line, v: number | null) => void; onSup: (i?: number) => void; onApprove: (l: Line) => void; onPay: () => void; onClose?: () => void;
  onInfo: (pid: string, vid: string | null, focus?: 'stock') => void; onAk: (pid: string) => void; /* HH-7 hàng đi kèm */ onEsc: () => void; onRetEdit: () => void; onCopy: () => void; onTplSave: () => void;
  onPick: () => void; onTmp: () => void; onSend: () => void; /* P18 Gửi bill sang quầy khác */ onSdBack: () => void; /* P20 trả đơn soạn về người soạn */ onReqCancel: (l: Line) => void; /* P19 huỷ xin duyệt dòng */
}

export function Cart(h: CartHandlers) {
  const pos = usePos(), b = pos.bill, c = b.cust, g = groupOf(b), t = totals(b), block = payBlock(b), net = botOf(t.grand); /* Bớt lẻ: CẦN THU sau tự bớt số lẻ (giống hộp thanh toán) */
  /* Bỏ người mua hộ / người giới thiệu ngay trên nhãn giỏ (trước chỉ bỏ được ở cuối hộp Khách hàng, khó thấy) */
  const rmRole = (k: 'buyer' | 'ref') => { const n = k === 'buyer' ? 'người mua hộ' : 'người giới thiệu';
    return <button className="tag cursor-pointer !px-1.5 !h-auto" data-testid={`c-rm-${k}`} aria-label={`Bỏ ${n}`} title={`Bỏ ${n}`}
      onClick={() => { pos.setBillRole(k, null); pos.toast(`Đã bỏ ${n}`); document.getElementById('q')?.focus(); }}><X className="!size-3.5" /></button>; };
  /* U1: dòng đang chọn (chạm dòng / ↑↓); nút thao tác chỉ hiện ở dòng này */
  const [sel, setSel] = useState<number | null>(null), [menu, setMenu] = useState<number | null>(null);
  const [who, setWho] = useState<{ key: number; k: string } | null>(null); /* HH-5b hộp Người làm của dòng công */
  const ptr = useRef(false); /* bấm chuột vào giỏ: không tự chọn dòng đầu (dòng nở ra đẩy dòng vừa bấm đi) */
  const on = b.lines.some((l) => l.key === sel) ? sel : null;
  const wl = who && b.lines.find((l) => l.key === who.key), wp = wl && svcParts(wl).find((s) => s.k === who.k);
  const keys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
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
  const later = (s: string) => () => pos.toast(s + ': làm ở vòng sau');
  const conv = (cls: string) => <button id="b-conv" className={`btn ${cls} !h-[42px] flex-col !gap-0.5 !px-0 text-[11px] w-full`} title="Lưu thành báo giá / đơn đặt (giỏ này)" disabled={!b.lines.length} onClick={() => pos.toQuote(b)}><FileText />
    <span>{b.mk?.no ? (b.mk.kind === 'quote' ? 'Lưu phiên bản' : 'Lưu sửa đơn') : b.mk?.kind === 'order' ? 'Lưu đơn đặt' : 'Lưu báo giá'}</span></button>;
  const name = c.type === 'walk' && (b.walkName || b.walkPhone) ? `Khách mua nhanh: ${b.walkName} ${b.walkPhone}`.trim() : c.name;

  return (
    <>
      <div className="px-3 py-2.5 border-b border-line">
        <div className="flex items-center gap-2">
          <span className="grid place-items-center size-7 rounded-full bg-primary/14 text-[11px] font-bold flex-none">{initials(name)}</span>
          <div className="flex-1 min-w-0">
            {/* Lát P · P-6: bấm tên khách = thẻ khách (Shift+F4); khách mua nhanh = chọn khách */}
            <button className="block max-w-full truncate max-sm:whitespace-normal max-sm:line-clamp-2 max-sm:[overflow-wrap:anywhere] text-[13px] font-bold text-left underline decoration-dotted underline-offset-2 cursor-pointer" id="c-name" title={c.type === 'walk' ? 'Bấm: chọn khách (F4)' : 'Bấm: thẻ khách — SĐT, địa chỉ, nợ, hoá đơn gần nhất (Shift+F4)'}
              onClick={c.type === 'walk' ? h.onCust : h.onCard}>{name}</button>
            <div className="flex gap-1 flex-wrap mt-1">
              <button className="tag solid" title="Đổi nhóm giá (F6)" onClick={pos.cycleGroup}>Giá {g}</button>
              <span className={`tag ${TYPE[c.type][1]}`}>{TYPE[c.type][0]}</span>
              {c.member && <span className="tag">Thành viên · {c.points} điểm</span>}
              {c.debt > 0 && <button className={`tag cursor-pointer ${c.debt >= c.limit ? 'bad' : 'warn'}`} data-testid="c-debt" title="Bấm: chi tiết nợ, thu nợ khách này (Alt+D)" onClick={() => h.onDebt(c.id)}><Wallet />Nợ {tr(c.debt)}/{tr(c.limit)}tr</button>}
            </div>
          </div>
          <button className="btn sm" onClick={h.onCust}>Đổi <kbd className="hidden lg:inline">F4</kbd></button>
          {/* P7: Người mua hộ · Người giới thiệu · Ghi chú HĐ · Nhóm giá gộp vào "＋ Thêm ▾" */}
          <Drop right testid="c-more" title="Người mua hộ · Người giới thiệu · Ghi chú HĐ · Nhóm giá" label={<><Plus />Thêm<ChevronDown className="!size-3" /></>}>
            <Item onClick={() => h.onRole('buyer')}><UserPlus />{b.buyer ? 'Đổi người mua hộ' : 'Người mua hộ'}</Item>
            <Item onClick={() => h.onRole('ref')}><UserPlus />{b.ref ? 'Đổi người giới thiệu' : 'Người giới thiệu'}</Item>
            <Item onClick={h.onNote}><StickyNote />{b.note ? 'Sửa ghi chú HĐ' : 'Ghi chú HĐ'}</Item>
            {c.type !== 'walk' && b.po === undefined && <Item onClick={() => { pos.edit((x) => { x.po = ''; }); setTimeout(() => document.getElementById('po-in')?.focus(), 50); }}><FileText />Số đơn khách</Item>}
            {c.type !== 'nv' && <Item k="F6" onClick={pos.cycleGroup}><ArrowLeftRight />Đổi nhóm giá</Item>}
          </Drop>
          {h.onClose && <button className="btn ghost ib lg:hidden" onClick={h.onClose} aria-label="Thu giỏ"><ChevronDown /></button>}
        </div>
        {/* KH-1: nhãn vai trò dòng riêng dưới khung khách, rộng hết giỏ, chữ dài xuống dòng (không cắt) · bấm mở đúng tab · hoa hồng chỉ Chủ / Người nhà thấy */}
        {(b.buyer || b.ref) && <div className="flex gap-1 flex-wrap mt-1.5" data-testid="c-roles">
          {b.buyer && <span className="inline-flex max-w-full items-stretch gap-0.5"><button className="tag cursor-pointer max-w-full text-left !whitespace-normal !h-auto" data-testid="c-buyer" onClick={() => h.onRole('buyer')}><span className="[overflow-wrap:anywhere]">Mua hộ: {b.buyer.name}{payerOf(b) === b.buyer && ' · chịu nợ'}</span></button>{rmRole('buyer')}</span>}
          {b.ref && <span className="inline-flex max-w-full items-stretch gap-0.5"><button className="tag cursor-pointer max-w-full text-left !whitespace-normal !h-auto" data-testid="c-ref" onClick={() => h.onRole('ref')}><span className="[overflow-wrap:anywhere]">Giới thiệu: {b.ref.name}{pos.role !== 'nv' && !!shop.hh && ` · HH ${shop.hh}% · ${fmt(hhOf(b, shop.hh))}`}</span></button>{rmRole('ref')}</span>}
        </div>}
        <PickBox cp={payerOf(b).pick} /><PoBox cp={payerOf(b).pick} /> {/* NL-1C2 · C4 */}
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
        {(b.pick || b.tmpN) && <div className="flex flex-wrap gap-1 mt-1.5">
          {b.pick && (pickChanged(b)
            ? <button className="tag warn cursor-pointer" data-testid="c-pick" title="Bấm: in phiếu soạn bổ sung (chỉ phần đổi)" onClick={h.onPick}><TriangleAlert />Đã đổi sau khi in soạn {b.pick.at} · in bổ sung</button>
            : <span className="tag" data-testid="c-pick"><ClipboardList />Đã in soạn {b.pick.at}</span>)}
          {b.tmpN ? <span className="tag" data-testid="c-tmp"><Printer />Đã in tạm {b.tmpN} lần</span> : null}</div>}
        {b.sd && <div className="flex flex-wrap items-center gap-1 mt-1.5 text-[12px]" data-testid="c-sd"><span className="tag solid">📥 Đơn soạn của {b.sd.user} · {b.sd.quay}{b.sd.msg && ` · “${b.sd.msg}”`}</span>
          <button className="btn sm" title="Phiếu soạn hàng không giá, để đi lấy hàng" onClick={h.onPick}>🖨 Phiếu soạn</button>
          <button className="btn sm ghost" data-testid="c-sd-back" title="Trả đơn về người soạn kèm lời nhắn" onClick={h.onSdBack}>↩ Trả lại sửa</button></div>}
        {b.src && <div className="flex flex-wrap gap-1 mt-1.5" data-testid="bill-src"><span className="tag inf"><FileText />Lập từ {b.src.no}{b.src.batch ? ` · đợt ${b.src.batch}` : ''}</span>
          {b.src.dep > 0 && <span className="tag">cọc còn {fmt(b.src.dep)}đ</span>}{b.src.exp && <span className="tag warn">báo giá hết hạn · giá tính lại</span>}</div>}
      </div>

      <div id="cart-lines" tabIndex={0} className="@container flex-1 min-h-0 overflow-auto px-2 focus:outline-none" style={uwOf(b.lines)} onKeyDown={keys} onPointerDown={() => { ptr.current = true; setTimeout(() => { ptr.current = false; }); }}
        aria-label="Giỏ hàng: ↑↓ chọn dòng, + − số lượng, Delete xoá, Enter sửa giá, M menu thao tác, Esc về ô tìm"
        onFocus={(e) => { if (e.target === e.currentTarget && on == null && b.lines.length && !ptr.current) setSel(b.lines[0].key); }}>
        {!b.lines.length ? (
          <div className="grid place-items-center h-full text-muted text-center py-10">
            <div><ShoppingCart className="size-8 mx-auto mb-2" strokeWidth={1.5} />Quét mã hoặc chạm hàng để bắt đầu</div>
          </div>
        ) : b.lines.map((l, i) => <CartLine key={l.key} l={l} i={i} h={h} on={l.key === on} pick={() => setSel(l.key)} onWho={(k) => setWho({ key: l.key, k })}
          menu={menu === l.key} setMenu={(o) => { if (o) setSel(l.key); setMenu(o ? l.key : null); }} />)}
      </div>
      {wl && wp && <WhoModal title={wp.p.name} unit={wp.p.units[0].n} cur={wl.who?.[wp.k]} pay0={costOf(wp.p, null)} tm0={wl.who?.[wp.k]?.tm ?? (wp.p.sv?.t || null)} onClose={() => setWho(null)}
        onPick={(w) => { pos.edit((x) => { const y = x.lines.find((z) => z.key === wl.key); if (!y) return; const m = { ...y.who }, o = m[wp.k]; /* DV-12: đổi người → vốn tính lại theo người mới (bỏ vốn đã gõ) */
          if (w) m[wp.k] = w; else if (o?.tm != null) m[wp.k] = { w: '', n: '', tm: o.tm }; else delete m[wp.k]; y.who = m; }); setWho(null); document.getElementById('cart-lines')?.focus(); }} />}

      <div className="flex flex-col gap-1 px-3 py-2 border-t border-line bg-surface-2 text-[12.5px]">
        <div className="flex justify-between items-center gap-2"><span>Tạm tính</span>
          <button className="btn ghost sm !h-6 ml-auto" data-k="s" title="P6: một bảng Hỗ trợ giá, 2 chế độ: giỏ hiện tại · hàng khách từng mua (Alt+S)" onClick={() => h.onSup()}><BadgeDollarSign />Hỗ trợ giá</button>
          <span className="num">{fmt(t.sub)}</span></div>
        <div className="flex justify-between items-center gap-2">
          <span>Giảm giá</span>
          <span className="flex items-center gap-1">
            <NumInput money={b.discount.type === 'vnd'} value={b.discount.val || null} placeholder="0" aria-label="Giảm giá"
              className="fld !h-7 !w-24 text-right num touch-in" onCommit={(v) => pos.edit((x) => { x.discount.val = v ?? 0; })} />
            <select className="fld !h-7 !w-auto !px-1" aria-label="Kiểu giảm giá" value={b.discount.type}
              onChange={(e) => pos.edit((x) => { x.discount = { type: e.target.value as 'vnd' | 'pct', val: 0 }; })}>
              <option value="vnd">đ</option><option value="pct">%</option>
            </select>
            <span className="num w-20 text-right">− {fmt(t.disc)}</span>
          </span>
        </div>
        {b.lines.length > 0 && net > 0 && botTargets(net).length > 0 && <div className="flex flex-wrap justify-end items-center gap-1 text-[11.5px]" data-testid="c-bot"><span className="text-muted">Bớt nhanh:</span>
          {botTargets(net).map((x) => <button key={x} className="btn sm !h-6 num" data-bot={x} title="Điền số bớt vào ô Giảm giá" onClick={() => { const add = t.grand - x; pos.edit((y) => { y.discount = { type: 'vnd', val: t.disc + add }; }); pos.toast(`Bớt ${fmt(add)}đ → thu ${fmt(x)}đ (ghi vào Giảm giá)`); }}>→ {fmt(x)}</button>)}</div>}
        {ptsOf(b).member && (
          <div className="flex justify-between items-center">
            <span>Đổi điểm <span className="text-muted">({ptsOf(b) !== c && ptsOf(b).name + ': '}{ptsOf(b).points} điểm = {fmt(ptsOf(b).points * pointRule.valuePerPoint)}đ)</span></span>
            <span className="flex items-center gap-1">
              <button className="btn ghost sm !h-6" onClick={() => pos.edit((x) => { x.usePoints = !x.usePoints; })}>{b.usePoints ? 'Bỏ dùng' : 'Dùng điểm'}</button>
              <span className="num">− {fmt(t.pts)}</span>
            </span>
          </div>
        )}
        {t.fee > 0 && <Row k="Phí giao (khách chịu)" v={'+ ' + fmt(t.fee)} />}
        {t.dep > 0 && <Row k={`Trừ cọc ${b.src!.no}`} v={'− ' + fmt(t.dep)} />}
        {b.ret && <Row k={`Hàng khách trả (HĐ ${b.ret.hd})`} v={'− ' + fmt(b.ret.total)} />}
        {net !== t.grand && <div className="flex justify-between items-center text-[11.5px] text-muted" data-testid="t-bot"><span>Tự bớt lẻ</span><span className="num">{fmt(net - t.grand)}</span></div>}
        <div className="flex justify-between items-center"><b data-testid="grand-lbl">{!b.ret ? 'CẦN THU' : t.grand >= 0 ? 'KHÁCH BÙ THÊM' : 'CỬA HÀNG HOÀN'}</b><span className="num text-[22px] font-extrabold" data-testid="grand">{fmt(Math.abs(net))}đ</span></div>
        {pos.costOn && b.lines.length > 0 && (() => {
          const k = billCost(b);
          return pos.canCost && <div className="costbox num"><b>Tổng vốn</b> {cf(k.cost)}{(k.feeIn > 0 || k.feeOut > 0) && <> · phí giao thu khách +{fmt(k.feeIn)}, trả xe ngoài −{fmt(k.feeOut)}</>} · <b>Lãi HĐ</b> <span className={k.prof < 0 ? 'text-danger font-bold' : 'font-bold'}>{k.prof >= 0 ? '+' : ''}{cf(k.prof)} ({k.pct}%)</span></div>;
        })()}
      </div>

      <div className="flex flex-col gap-2 px-3 py-2.5 border-t border-line">
        {/* DUYỆT WIREFRAME POS · Thanh toán · QR + Bớt lẻ + In soạn: cuối giỏ Giao · In soạn · In tạm · ⋯ Thêm (Giữ bill F7 / Ctrl+S và Lưu báo giá vào Thêm).
            Đang lập / sửa báo giá · đơn đặt: nút Lưu ra ngoài (nổi bật), In tạm vào Thêm */}
        <div className="grid grid-cols-4 gap-1" data-testid="acts4">
          <button className={`btn ghost !h-[42px] flex-col !gap-0.5 !px-0 text-[11px] w-full ${b.delivery.on ? 'on' : ''}`} title="Giao hàng (F8)" aria-pressed={b.delivery.on} onClick={h.onShip}><Truck /><span>{b.delivery.on ? 'Giao ✓' : 'Giao'}</span></button>
          <button className="btn ghost !h-[42px] flex-col !gap-0.5 !px-0 text-[11px] w-full" data-testid="b-pick" title="In phiếu soạn hàng (không giá) trước khi chốt giá, thu tiền (Alt+Shift+P)" disabled={!b.lines.length} onClick={h.onPick}><ClipboardList /><span>In soạn</span></button>
          {b.mk ? conv('pri') : <button className="btn ghost !h-[42px] flex-col !gap-0.5 !px-0 text-[11px] w-full" data-testid="b-tmp" title="In bill tạm có giá cho khách xem / kiểm (Alt+P)" disabled={!b.lines.length} onClick={h.onTmp}><Printer /><span>In tạm</span></button>}
          <Drop up right testid="b-more" title="Giữ bill · Lưu báo giá · Tách bill · Sao chép giỏ · Lưu giỏ mẫu" className="btn ghost !h-[42px] flex-col !gap-0.5 !px-0 text-[11px] w-full" label={<><Ellipsis /><span>Thêm</span></>}>
            <Item k="F7 · Ctrl+S" testid="b-hold" onClick={pos.holdBill}><Pause />Giữ bill</Item>
            {b.mk ? <Item disabled={!b.lines.length} k="Alt+P" testid="b-tmp" onClick={h.onTmp}><Printer />In bill tạm</Item>
              : <Item disabled={!b.lines.length} testid="b-conv" onClick={() => pos.toQuote(b)}><FileText />Lưu báo giá</Item>}
            <Item disabled={!b.lines.length} onClick={later('Tách bill')}><Split />Tách sang bill khác</Item>
            <Item disabled={!b.lines.length} testid="b-copy" onClick={h.onCopy}><Copy />Sao chép giỏ</Item>
            <Item disabled={!b.lines.length} testid="b-tsave" onClick={h.onTplSave}><Save />Lưu giỏ mẫu</Item>
            <Item disabled={!b.lines.length} testid="b-send" onClick={h.onSend}><ArrowLeftRight />Gửi bill sang quầy khác…</Item>
          </Drop>
        </div>
        <span className="text-[10.5px] text-muted lg:hidden">Giữ bill: ⋯ Thêm, hoặc bấm ＋ Bill mới (bill đang làm tự giữ)</span>
        {block.length > 0 && b.lines.length > 0 && (
          <div className="alert bad"><TriangleAlert /><span>Chưa thanh toán được: {block.join(' · ')}</span></div>
        )}
        <button className="btn xl pri w-full !h-12 justify-between" disabled={(!b.lines.length && !b.ret) || block.length > 0} onClick={h.onPay}
          title={block.join(' · ') || 'Thanh toán (F9)'}>
          {b.ret && t.grand < 0 ? 'HOÀN KHÁCH' : 'THANH TOÁN'} <span className="num opacity-85">{fmt(Math.abs(net))}đ</span> <kbd className="hidden lg:inline">F9</kbd>
        </button>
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
function CartLine({ l, i, h, on, pick, menu, setMenu, onWho }: { l: Line; i: number; h: CartHandlers; on: boolean; pick: () => void; menu: boolean; setMenu: (o: boolean) => void; onWho: (k: string) => void }) {
  const pos = usePos(), b = pos.bill, p = byId(l.pid), r0 = calc(l, groupOf(b));
  /* LT-1C2 combo bán kèm: số bộ còn ghép được trừ cả thành phần các dòng khác trong giỏ đang dùng */
  const r = p.cb && !p.cb.pack ? (() => { const st = canMake(p, usedOf(b.lines, l.key)).n; return { ...r0, stock: st, neg: r0.qtyBase > st, short: Math.max(0, r0.qtyBase - st) }; })() : r0;
  const notes = notesFor(b).filter((x) => noteMatch(x.n, l));
  const pm = pmFor(b, l);
  const us = unitsOf(p, l.vid), editable = !!p.variants || us.length > 1;
  /* UOM-06/10: dòng hàng bán lượng nhỏ: ô SL gõ chữ đo (200g, 1 xị); ô giá theo lượng khách mua (đ/xị, đ cho 200 g) */
  /* POS-3: dòng theo mốc (mk) = đơn vị nhỏ: ô SL là số mốc, ô giá là giá một mốc (đ/xị) · dòng "Lượng khác" (as, không mốc): lượng cố định, không ± */
  const mk = mkOf(p, l), fix = !!l.as && !mk, pkh = packHint(l, groupOf(b));
  const small = !l.wu && (!!l.as || hasAmt(p)), am = mk ? { n: mk.n, per: mk.per, count: true } : l.as ? amShow(l.as, r.total) : null;
  const mpv = mk && [calc({ ...l, mp: false, override: null }, groupOf(b)).total / mk.n, calc({ ...l, mp: true, override: null }, groupOf(b)).total / mk.n];
  const mu = l.pour ? 'lít' : p.units[0].n, hot = !!mk && b.lines.some((x) => x.pid === l.pid && x.vid === l.vid && !x.as);
  const smTitle = anchors(p).map((a) => `từ ${qtyTxt(baseUnit(p), a.at)} +${String(Math.round(a.pct * 10) / 10).replace('.', ',')}%`).join(' · ');
  const full = fullName(l), tail = full.slice(p.name.length), spec = specV(p, l.vid);
  /* Dòng giỏ v3 (DUYỆT WIREFRAME POS · Dòng giỏ v3, 2026-10-20): hàng 3 ghi đủ chữ, dài thì xuống dòng = luật giá (chỉ khi khác giá thường của nhóm bill) · ⚠ chưa có giá nhóm
     · quy đổi "2 bó = 20 cây" (đơn vị khác đơn vị chính, để kiểm và soạn hàng) · đong lon đang khui · ≈ giá đơn vị chính. Rê chuột xem luật đủ (mốc lượng nhỏ) */
  const sm = /lượng nhỏ/i.test(r.rule), dflt = r.rule === 'Nhóm giá ' + groupOf(b), rt = ruleTxt(r.rule, groupOf(b), r.fb);
  const n3 = (x: number) => String(Math.round(x * 1000) / 1000).replace('.', ',');
  const r3 = [!dflt && rt.txt, rt.warn && <b key="w" className="text-warning">{rt.warn}</b>,
    !r.isMain && !l.as && <b key="c" data-testid="ln-conv">{l.wm != null ? `Cắt ${n3(l.wm)} ${r.mainUnit}` : `${n3(l.qty)} ${l.unit} = ${n3(r.qtyBase)} ${r.mainUnit}`}</b>, /* POS-5b dòng cân: kho theo mét đã cắt */
    (l.wu || l.wm != null) && <span key="wq" data-testid="ln-wq">cân rồi gõ số {l.unit}</span>,
    l.pkBy && <span key="by" data-testid="ln-pkby">duyệt: {l.pkBy}</span>,
    l.pour && `đong ${l.pour.size >= 10 ? 'thùng' : 'lon'} ${l.pour.size}L đang khui`,
    !r.isMain && <span key="p">≈ <span className="num font-semibold">{fmt(r.mainPrice)}đ/{r.mainUnit}</span></span>].filter(Boolean);
  const sp = pm.length && pos.canCost ? support(b.cust, l, groupOf(b)) : null;
  const war = lineWar(l), hasTags = !!l.ad || war !== 'Không' || pos.isCut(l.pid) || r.neg || !!l.req || !!l.rej || (r.below && l.approved && l.apv != null);

  /* Lát P2 (DUYỆT WIREFRAME Bán hàng · Lát P2, 2026-10-19): hàng 1 = tên · loại — quy cách (cả chiều ngang, cắt quy cách trước);
     hàng 2 = luật giá (chỉ khi khác giá thường) · [đơn giá] /[ĐVT] × [− SL +] = thành tiền — ô rộng cố định nên thẳng cột mọi dòng, Tab trái → phải.
     Điện thoại: hàng 2 = 4 ô số, luật giá (nếu có) xuống hàng 3. Nhãn một hàng riêng; dòng đang chọn thêm hàng nút.
     Dòng giỏ v3: ô trái đơn giá = giá cũ lần trước (↺); giỏ hẹp < 420px (như điện thoại) giá cũ xuống hàng riêng, ghi kèm ngày. Nút thao tác gom vào menu ⋯ góc phải hàng 1 */
  const kh = khTxt(p, l.vid), kn = kemOf(p.id, true).length, mi = mainImg(p, l.vid);
  useMm(); /* P19: đếm ngược dòng chờ duyệt vẽ lại theo nhịp hỏi máy chủ */
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_80px_var(--uw,64px)_108px_84px] @max-[419px]:grid-cols-[72px_var(--uv,58px)_minmax(0,1fr)_78px] gap-x-1.5 gap-y-0.5 items-center relative px-1.5 py-1.5 border-b border-line cursor-pointer ${on ? 'bg-surface-2 shadow-[inset_3px_0_0_var(--color-primary)]' : ''}`}
      data-testid="line" data-k={l.key} aria-selected={on} onClick={pick} onContextMenu={(e) => { e.preventDefault(); setMenu(true); }}>
      <div className={`col-span-full min-w-0 pr-8 flex items-baseline font-semibold text-[12.5px] ${on ? 'flex-wrap' : ''}`} title={full + (spec && !l.pour ? ' — ' + spec : '')} data-testid="ln-name">
        <span className={`min-w-0 ${on ? '' : 'truncate'}`}>{p.name}</span>{tail && <span className="flex-none whitespace-pre">{tail}</span>}
        {alTxt(p, l.vid) && <span className="flex-none pl-1 font-normal text-[11px] text-muted whitespace-nowrap" data-testid="al">({alTxt(p, l.vid)})</span>}{/* HH-2: tên gọi khác, không in */}
        {/* POS đợt 3 · Đ3-2: ⓘ cách tính giá theo Khung & giá (rê chuột; không in bill) */}
        {kh && <span className="flex-none pl-1 font-normal text-muted cursor-help" data-testid="ln-kh" tabIndex={0} aria-label={kh} title={kh} onClick={(e) => { e.stopPropagation(); pos.toast(kh); }}>ⓘ</span>}
        {spec && !l.pour && <span className={`min-w-0 shrink-[1000] pl-1.5 font-normal text-[11.5px] text-muted ${on ? '' : 'truncate'}`} data-testid="ln-spec">— {spec}</span>}
      </div>
      <div className={`min-w-0 flex justify-end @max-[419px]:justify-start @max-[419px]:col-span-full @max-[419px]:row-start-3 ${pm.length ? '' : '@max-[419px]:hidden'}`} data-testid="ln-d2">
        {/* PMM-05: giá cũ của khách lần trước (cảnh báo lỗ / vốn tăng); bấm mở bảng hỗ trợ giá ở dòng này */}
        {pm.length > 0 && <button className={`tag whitespace-nowrap ${pm[0].p === r.unitPrice ? 'solid' : sp?.loss ? 'bad' : ''}`} data-testid="ln-pm"
          title={`Giá cũ gần nhất ${fmt(pm[0].p)}đ (${pm[0].d})${sp?.loss ? ' · bán lỗ so vốn nay' : sp && sp.chg > 0.05 ? ' · ▲ vốn đã tăng' : ''}${pm.length > 1 ? ` · còn ${pm.length - 1} mức khác` : ''}. Bấm mở bảng hỗ trợ giá`}
          onClick={(e) => { e.stopPropagation(); h.onSup(i); }}><History />{fmt(pm[0].p)}<span className="hidden @max-[419px]:inline">&nbsp;· {pm[0].d}</span>{pm[0].p === r.unitPrice ? ' ✔' : ''}{sp?.loss ? ' · lỗ' : sp && sp.chg > 0.05 ? <><span className="hidden @max-[419px]:inline">&nbsp;· vốn</span> ▲</> : ''}</button>}
      </div>
      <NumInput money value={am ? Math.round(r.total / am.n) : r.unitPrice} aria-label="Đơn giá" title={'Sửa giá trực tiếp (Enter)' + (am ? (am.count ? ' · giá mỗi ' + am.per : ' · giá cho ' + am.per) : '')}
        className={`w-full h-7 touch-in border rounded-md text-right px-1.5 font-semibold text-[12px] num ${l.override != null ? 'border-warning bg-warning/8' : 'border-line bg-surface'}`}
        onCommit={(v) => h.onPrice(l, v == null || !am ? v : (v * am.n) / l.qty)} />
      <div className="min-w-0 flex items-center gap-0.5 text-[11.5px] text-muted whitespace-nowrap" data-testid="ln-per">
        {!am && <span>/</span>}
        {!l.pour && us.length > 1 && !l.as /* dòng lượng nhỏ: đổi lượng ở ô SL, không đổi đơn vị */
          ? <select className="btn sm !h-7 !px-1 min-w-0 flex-1" aria-label="Đơn vị" value={l.unit} onChange={(e) => pos.setUnit(l.key, e.target.value)}>{us.map((u) => <option key={u.n}>{u.n}</option>)}</select>
          : <span className="truncate">{am ? (am.count ? 'đ/' + am.per : 'cho ' + am.per) : l.unit}</span>}
      </div>
      <div className="flex items-center gap-1 min-w-0"><span className="text-muted text-[12px]" aria-hidden>×</span>
        <div className="flex flex-1 min-w-0 h-[28px] touch-44 border border-line rounded-lg overflow-hidden" data-testid="qbox">
          {!fix && <button className="w-7 flex-none bg-surface-2 hover:bg-line cursor-pointer grid place-items-center" aria-label="Giảm" onClick={() => pos.stepQty(l.key, -1)}><Minus className="size-3.5" /></button>}
          {fix ? <span className="flex-1 min-w-0 grid place-items-center font-bold text-[12.5px] num truncate px-1" data-testid="ln-fix" title={`Lượng ${l.as} gõ tay: muốn đổi lượng thì xoá dòng, chọn lại`}>{l.as}</span>
            : mk ? <NumInput value={mk.n} aria-label="Số lượng" title={'Số ' + mk.per} className="flex-1 min-w-0 w-0 border-0 text-center font-bold text-[12.5px] num bg-surface touch-in" onCommit={(v) => pos.setMk(l.key, v ?? 0)} />
            : small
            ? <input key={l.as ?? l.qty} defaultValue={l.as ?? String(l.qty).replace('.', ',')} aria-label="Số lượng" title="Gõ số hoặc lượng: 200g · 2 lạng · 1 xị · 500ml · 3 tấc"
                className="flex-1 min-w-0 w-0 border-0 text-center font-bold text-[12.5px] num bg-surface touch-in"
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={(e) => { if (e.target.value !== (l.as ?? String(l.qty).replace('.', ','))) pos.setQtyTxt(l.key, e.target.value); }} />
            : <NumInput value={l.qty} aria-label={l.wu || l.wm != null ? 'Số ' + l.unit + ' cân thật' : 'Số lượng'} data-wq={l.wu || l.wm != null ? l.key : undefined} className="flex-1 min-w-0 w-0 border-0 text-center font-bold text-[12.5px] num bg-surface touch-in" onCommit={(v) => pos.setQty(l.key, v ?? 0)} />}
          {!fix && <button className="w-7 flex-none bg-surface-2 hover:bg-line cursor-pointer grid place-items-center" aria-label="Tăng" onClick={() => pos.stepQty(l.key, 1)}><Plus className="size-3.5" /></button>}
        </div>
      </div>
      <div className="flex items-center justify-between gap-1 min-w-0"><span className="text-muted text-[12px]" aria-hidden>=</span><b className="num text-[13px] text-right" data-testid="ln-tot">{fmt(r.total)}</b></div>
      {r3.length > 0 && <div className="col-span-full text-[11.5px] text-muted leading-snug" data-testid="ln-r3" data-rule={r.rule}
        title={r.rule + (sm ? ` · Giá lượng nhỏ (UOM-16): ${smTitle}; giữa hai mốc theo giá mốc dưới, không đắt hơn mốc kế trên; từ 1 ${baseUnit(p)} trở lên: giá thường` : '')}>
        {r3.map((x, j) => <span key={j}>{j > 0 && ' · '}{x}</span>)}</div>}
      {(l.pk || l.wu || pkh) && <div className="col-span-full min-w-0 relative group/pk" data-testid="ln-pk">{/* POS-5: gợi ý giá gói, bấm / Alt+G mới áp · POS-5b: chữ ngắn, rê / Tab hiện giá tương đương */}
        <button className={`tag cursor-pointer !h-6 max-w-full ${l.pk || l.wu ? 'solid' : 'border-dashed'}`} data-pk={l.key} aria-pressed={!!(l.pk || l.wu)} aria-describedby={pkh && !l.pk ? 'pkt' + l.key : undefined}
          onClick={(e) => { e.stopPropagation(); pos.flipPk(l.key); }}>
          <Package /><span className="truncate">{l.pk || l.wu ? `Về giá ${l.wu?.unit ?? l.unit}` : `${pkh!.lab}: ${pos.canPk ? 'áp giá' : 'xin áp giá'} ${pkh!.un}${pos.canPk ? '' : ' (PIN)'} · −${fmt(pkh!.save)}đ`}</span><kbd className="text-[10px] opacity-70">Alt+G</kbd></button>
        {pkh && !l.pk && <div id={'pkt' + l.key} role="tooltip" data-testid="ln-pkt" className="hidden group-hover/pk:block group-focus-within/pk:block absolute left-0 top-full mt-0.5 z-20 bg-surface border border-fg rounded-md px-2 py-0.5 text-[11.5px] whitespace-nowrap shadow">{pkh.tip}</div>}</div>}
      {mk && mpv && <div className="col-span-full flex flex-wrap items-center gap-1.5 min-w-0" data-testid="ln-mp">{/* POS-3: giá mốc ⇄ theo giá đơn vị chính (M → menu cũng có) */}
        <button className={`tag cursor-pointer !h-6 num ${hot ? 'solid' : ''}`} data-mp={l.key} aria-pressed={!!l.mp} title={`Đổi giá dòng: giá ${mk.per} ⇄ theo giá ${mu} (làm tròn lên 1.000đ)`}
          onClick={(e) => { e.stopPropagation(); pos.flipMp(l.key); }}>
          {l.mp ? <>theo giá {mu} <b>{fmt(mpv[1])}</b> ⇄ giá {mk.per} {fmt(mpv[0])}</> : <>giá {mk.per} <b>{fmt(mpv[0])}</b> ⇄ theo giá {mu} {fmt(mpv[1])}</>}</button>
        {hot && <span className="text-[11px] text-muted" data-testid="ln-hot">có dòng {mu}</span>}</div>}
      {p.cb && <div className="col-span-full text-[11.5px] text-muted leading-snug" data-testid="ln-kids">{/* HH-5a: dòng con combo · HH-5b: công trong combo có ô Người làm */}
        {p.cb.items.map((k, j) => <div key={j} className="flex items-center gap-1.5 min-w-0 pl-2" title={kidTxt(k, l.qty)}><span className="truncate">· {kidTxt(k, l.qty)}</span>
          {byId(k.pid).svc && <WhoBtn l={l} k={k.pid} on={onWho} />}</div>)}</div>}
      {p.svc && <div className="col-span-full flex items-center gap-1.5 min-w-0 text-[11.5px] pl-2" data-testid="ln-svc"><WhoBtn l={l} k="" on={onWho} />
        {!p.base && !l.note && <span className="text-warning truncate">gõ nội dung ở Ghi chú · giá ở ô đơn giá</span>}</div>}
      {p.sug && !pos.bill.lines.some((x) => x.pid === p.sug) && <div className="col-span-full pl-2" data-testid="ln-sug">{/* HH-5b b2: dịch vụ gợi ý — bấm thêm dòng công, không tự thêm */}
        <button className="btn sm !h-6 !text-[11.5px]" data-sug={p.sug} title="Thêm dòng công gợi ý (Alt+C ở dòng đang chọn)" onClick={(e) => { e.stopPropagation(); pos.addLine(p.sug!, null, suOf(byId(p.sug!)), 1); }}>
          <Plus />{byId(p.sug).name}{on && <kbd className="hidden lg:inline">Alt+C</kbd>}</button></div>}
      {on && (kn > 0 || mi) && <div className="col-span-full flex flex-wrap gap-1.5 pl-2" data-testid="ln-ak">{/* HH-7: dòng đang chọn — hàng đi kèm (Alt+L) · ảnh (hộp thông tin) */}
        {kn > 0 && <button className="btn sm !h-6 !text-[11.5px]" data-ak={p.id} title="Hàng đi kèm (Alt+L)" onClick={(e) => { e.stopPropagation(); h.onAk(p.id); }}><Link2 />Đi kèm ({kn})<kbd className="hidden lg:inline">Alt+L</kbd></button>}
        {mi && <button className="btn sm !h-6 !text-[11.5px]" data-im={p.id} title="Ảnh · thông tin hàng (Alt+I)" onClick={(e) => { e.stopPropagation(); h.onInfo(l.pid, l.vid); }}><ImageIcon />Ảnh</button>}</div>}
      {(l.mk || l.rb) && <div className="col-span-full text-[11.5px] leading-snug" data-testid="ln-cb">
        {l.mk ? <span className="tag">+ đóng thêm {l.mk} bộ từ hàng lẻ</span> : <span className="tag">+ rã {l.rb!.n} bộ {byId(l.rb!.id).name}</span>}</div>}
      {hasTags && <div className="col-span-full flex flex-wrap items-center gap-1 text-[11px] pt-0.5" data-testid="ln-tags">
        {l.ad && <span className="tag" data-testid="ln-ad">ngoài danh mục{pos.role !== 'nv' && l.who?.['']?.pay == null && l.who?.['']?.v == null ? ' · vốn: bổ sung sau' : ''}</span>}
        {war !== 'Không' && <button type="button" className={`tag ok cursor-pointer ${l.wty != null ? 'font-semibold' : ''}`} data-testid="bh-tag" title="Đổi bảo hành dòng này" onClick={(e) => { e.stopPropagation(); h.onLineNote(l); }}><ShieldCheck />BH {war}{l.wty != null && ' · lần này'}</button>}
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
      {l.note && <button className="col-span-full flex gap-1 items-start text-left text-[11.5px] text-info cursor-pointer hover:underline" data-testid="ln-note" title="Bấm để sửa ghi chú dòng"
        onClick={(e) => { e.stopPropagation(); h.onLineNote(l); }}><StickyNote className="size-3.5 mt-px flex-none" /><span><b>Ghi chú:</b> {l.note} <span className="text-muted whitespace-nowrap" data-testid="ln-np-t">· {(l.np ?? 'p') ? 'in: ' + NP.filter(([k]) => (l.np ?? 'p').includes(k)).map(([, n]) => n.replace('Phiếu ', '').replace('Bill khách', 'bill').toLowerCase()).join(' · ') : 'không in'}</span></span></button>}
      {notes.map((x) => { const w = x.n.level === 'warn' && !x.read; return (
        <div key={x.key} className={`col-span-full flex gap-1 items-start text-[11.5px] ${w ? 'border-2 border-danger rounded-md px-1.5 py-0.5 text-danger font-semibold' : 'text-info'}`} data-testid="ln-snote">
          <Flag className="size-3.5 mt-px flex-none" /><span className="min-w-0 flex-1">{x.n.text} <span className="font-normal text-muted">· {x.n.by}</span>{x.n.level === 'warn' && !w && ' ✔'}</span>
          {w && <button className="btn sm !h-6 flex-none" data-testid="ln-read" onClick={(e) => { e.stopPropagation(); pos.readNote(x.key); }}>Đã đọc</button>}
        </div>); })}
      <LnMenu l={l} i={i} h={h} open={menu} setOpen={setMenu} editable={editable} />
      {r.below && !l.approved && (
        <div className="col-span-full alert bad"><TriangleAlert /><div><b>Dưới giá sàn</b> · cần Người nhà/Chủ duyệt bằng PIN trước khi thanh toán
          <button className="btn sm ml-1.5" onClick={() => h.onApprove(l)}>Duyệt</button></div></div>
      )}
      {pos.costOn && (
        <div className="col-span-full costbox num">
          Vốn {pos.costTxt(p, l.vid)}/{p.units[0].n}{pos.canCost && <> ({p.costAt}) · Lãi dòng{' '}
          {(() => { const pr = r.total - lineCost(l, groupOf(b)); return <b className={pr < 0 ? 'text-danger' : ''}>{pr >= 0 ? '+' : ''}{cf(pr)}{pr < 0 ? ' (bán lỗ)' : ''}</b>; })()}
          {' '}· Nhập gần nhất {cf(lastOf(p, l.vid))} ({p.lastAt} · {p.lastNcc}) · Báo NCC {cf(quoteOf(p, l.vid))}</>}
        </div>
      )}
    </div>
  );
}

/* Dòng giỏ v3: một nút ⋯ góc phải hàng 1 (rê lên dòng thì hiện, dòng đang chọn luôn hiện). Rê lên ⋯ mở menu, rê ra tự ẩn sau ~0,5 giây (CSS .lnmore);
   chạm ⋯ / chuột phải dòng / phím M ở dòng đang chọn mở hẳn (open), con trỏ ở mục đầu: ↑↓ đi vòng, Enter bấm, Esc đóng về giỏ. Xoá dòng cuối, tách riêng */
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
        {editable && <Item onClick={go(() => h.onEditLines(l.pid))}><Pencil />Đổi loại / đơn vị</Item>}
        <Item k="Alt+I" onClick={go(() => h.onInfo(l.pid, l.vid))}><Info />Thông tin</Item>
        {pos.canCost && <Item k="Alt+S" onClick={go(() => h.onSup(i))}><BadgeDollarSign />Hỗ trợ giá</Item>}
        {(() => { const mk = mkOf(byId(l.pid), l), mu = l.pour ? 'lít' : byId(l.pid).units[0].n; /* POS-3 */
          return mk && <Item onClick={go(() => { pos.flipMp(l.key); document.getElementById('cart-lines')?.focus(); })}><ArrowLeftRight />{l.mp ? 'Về giá ' + mk.per : 'Tính theo giá ' + mu}</Item>; })()}
        {l.override != null && <Item onClick={go(() => pos.setOverride(l.key, null))}><RotateCcw />Giá gốc</Item>}
        {l.override != null && pos.canCost && <Item onClick={go(() => pos.keepPrice(l.key))}><Save />Lưu làm giá lẻ</Item>}
        <hr className="my-1 border-line border-dashed" />
        <Item k="Delete" onClick={go(() => { pos.delLine(l.key); document.getElementById('cart-lines')?.focus(); })}><Trash2 /><b>Xoá dòng</b></Item>
      </span>
    </span>
  );
}
