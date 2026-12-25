import { sure } from '../ui/Sure';
import { CmpTray, cmpTog } from '../items/TsCompare';
import { layNext } from './lsTem';
import { claim, useTabSt } from '../lib/tablock';
import { KmModal } from './KmModal';
import { LayHost } from './LayHost';
import { VeHost } from '../ship/VeHost';
import { LeaveHost } from './LeaveBox';
import { BglHost } from './BglHost';
import { ShoppingCart, Truck, UserSearch, UserCheck } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { byId, store } from '../data/mock';
import { apvOk, botOf, calc, fmt, groupOf, kmOf, ptsOf, totals, unitOf } from '../lib/pricing';
import { chiaHoan } from '../lib/ret';
import { norm, qtyQ } from '../lib/search';
import { openAsk } from '../lib/ask';
import { fullName, specMatch } from '../lib/variant';
import type { Invoice, Line, Product } from '../lib/types';
import { nhacGo } from './Nhac';
import { onBack } from '../ui/back';
import { Cart, MoreDrop } from './Cart';
import { PickModal, TmpModal } from './PrePrint';
import { CutModal } from './CutModal';
import { AmtPop } from './AmtPop';
import { anchors, famOf, hasAmt, mpSfx, parseQty } from '../lib/small';
import { NegModal } from './NegModal';
import { ShipModal } from './ShipModal';
import { PayModal, ReceiptModal, saleBody, saleErr, type Receipt } from './PayModal';
import { LaterModal, type LaterInit } from './LaterModal';
import { ChkModal } from './ChkModal';
import { SplitPay } from './SplitPay';
import { api, MOCK, tokenNow } from '../lib/api';
import { pend } from '../lib/mm';
import { BackModal, MmModal, sdDropped, SendModal } from './Mm';
import { post } from '../lib/sync';
import { udApply, udLines, type UdQ } from '../lib/ud';
import { SvcPick } from './SvcPick';
import { GoModal, goAdd, goPinMsg } from './GoModal';
import { SnModal } from './SnModal';
import { BillNoteModal, CustomerModal, DelBillModal, DrfModal, LineNoteModal } from './Modals';
import { CustNewModal } from './CustNew';
import { DebtModal } from './DebtModal';
import { CustCard } from './CustCard';
import { VariantModal } from './VariantModal';
import { InfoModal } from './InfoModal';
import { AkModal } from './AkModal';
import { kemOf } from '../lib/links';
import { useCartW } from './CartW';
import { NewItemModal } from './NewItemModal';
import { HistModal, RefundModal, RetModal } from './HistModal';
import { CashModal } from './CashModal';
import { RetDrawer } from './RetDrawer';
import { KVN, kvOf, ProductPanel, useCatalog, type Undo } from './ProductPanel';
import { SupModal } from './SupModal';
import { PriceListModal } from './PriceListModal';
import { Drawer, TopBar } from './TopBar';
import { histOf, payBlock, usePos, type Hist } from './usePos';
import { PurModal, type PurInit } from '../pur/PurModal';
import { DocsModal } from './DocsModal';
import { CloseOrderModal } from '../docs/DocModals';
import { depLeft } from '../lib/docs';
import { keyBtn, typing, useHardKeys, usePageKeys } from '../ui/Keys';
import { usePageCmds, type Cmd } from '../ui/CmdK';
import { lineWar, printAll, pvOn } from './prdocs';
import { RemModal } from './RemModal';
import { CopyModal, TplModal, TplSaveModal } from './TplModal';
import { CmModal } from './CmModal';
import { PinSetModal } from './PinSetModal';
import { CbAskModal } from './CbAskModal';
import { cbAsk, isVirt, mkFix, rbFix } from '../lib/combo';
import { ScNew } from '../svc/ScNew';
import { HoldModal } from './HoldModal';
import { isOff, offNow, useOff } from '../lib/off';
import { laterN, laterSend } from '../lib/offprint';
import { NEED, OffChip, OffDone, useOffBar, VonBox } from './Off';
import { onSent } from '../lib/offq';

type Dialog =
  | { k: 'cust'; tab?: 'cust' | 'buyer' | 'ref' } | { k: 'adhoc'; name?: string } | { k: 'go'; name?: string; price?: number; qty?: number } | { k: 'newc'; pre?: { name: string; phone: string } } | { k: 'debt'; cid?: string } | { k: 'note' } | { k: 'line'; key: number } | { k: 'km'; key: number } | { k: 'sn'; key: number } | { k: 'var'; pid: string; pre?: number; q?: string; all?: boolean } | { k: 'del'; i: number } | { k: 'sup'; mode: 'cart' | 'hist'; focus: number }
  | { k: 'cut'; pid: string; key?: number; qty?: number } | { k: 'neg'; pid: string } | { k: 'ship' }
  | { k: 'pay' } | { k: 'later'; now0?: number[] } | { k: 'chk' } | { k: 'split'; init: LaterInit } | { k: 'pur'; init?: PurInit } | { k: 'docs' } | { k: 'coc'; no: string } | { k: 'prl'; line?: string; ph?: string } | { k: 'info'; pid: string; vid?: string | null; focus?: 'stock' | 'ts'; q?: string } | { k: 'ak'; pid: string } | { k: 'new'; name?: string } | { k: 'hist'; q?: string } | { k: 'card' } | { k: 'ret'; h: Invoice; edit?: boolean; pg?: string; pre?: number[] } | { k: 'refund' } | { k: 'cash' }
  | { k: 'rem' } | { k: 'mm' } | { k: 'send' } | { k: 'sdback' } | { k: 'copy' } | { k: 'tpl' } | { k: 'tsave' } | { k: 'pinset'; pid: string } | { k: 'pick' } | { k: 'tmp' } | { k: 'sc' } | { k: 'hold' } | { k: 'cm'; pid?: string; vid?: string | null };

const OFF_W = new Set(['pur', 'new', 'ret', 'refund', 'cash', 'send', 'sdback', 'sc', 'coc', 'split', 'pinset']) /* Đợt 4: newc · debt · later · cm làm được khi mất kết nối */, OFF_R = new Set(['hist', 'docs', 'rem', 'mm', 'hold', 'tpl', 'tsave']);

export function PosPage() {
  const pos = usePos(), qc = useQueryClient(), tab = useTabSt(); /* lỗi 2 tab cùng máy (người dùng 2026-11-30) */
  useEffect(() => { if (!tab.on && !tab.live) { if (tab.seen) void pos.retakeBills(); else claim(); } }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const cat = useCatalog();
  const offS = useOff(); const offBar = useOffBar(); /* OFF-1: mất / có máy chủ → vẽ lại nút Thanh toán, dải trạng thái */
  useEffect(() => { if (!isOff(offS) && tokenNow() && laterN()) void laterSend().then((n) => { if (n) pos.toast(`Đã gửi ${n} lệnh "In khi có mạng" tới máy in chính`); }); }, [offS.lost, offS.mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const [dlg, setDlg0] = useState<Dialog | null>(null);
  /* OFF-1 1F: hộp phải ghi / hỏi máy chủ → báo lý do thay vì mở ra rồi lỗi. Vào bằng mã: cả các hộp tra cứu (không có số liệu trên máy) */
  const setDlg: typeof setDlg0 = (d) => { const k = d && typeof d === 'object' ? d.k : ''; if (k && isOff() && (OFF_W.has(k) || (offNow().mode && OFF_R.has(k)))) { pos.toast(NEED); return; } setDlg0(d); };
  const [receipt, setReceipt] = useState<Receipt | null>(null), [offR, setOffR] = useState<Receipt | null>(null); /* OFF-1 Đợt 2: bill vừa lưu trên máy */
  onSent.f = () => { pos.cutLoad(); pos.custRefresh(); };
  const [drawer, setDrawer] = useState(false);
  const [cartOpen, setCartOpen] = useState(false); /* < 1024px: giỏ là bottom-sheet */
  useEffect(() => (cartOpen ? onBack(() => setCartOpen(false)) : undefined), [cartOpen]); /* POS-22 A: Back thu giỏ */
  /* POS-18 C: bàn phím ảo mở (visualViewport thấp hơn cửa sổ > 150px) → ẩn thanh dưới, không che kết quả tìm. Máy quét bluetooth không bật bàn phím ảo → thanh vẫn hiện */
  const [vkb, setVkb] = useState(false);
  useEffect(() => { const v = window.visualViewport; if (!v) return; const f = () => setVkb(innerHeight - v.height > 150); f(); v.addEventListener('resize', f); return () => v.removeEventListener('resize', f); }, []);
  const search = useRef<HTMLInputElement>(null);
  /* người dùng 2026-11-20: F2 / "/" về ô tìm VÀ tô đen chữ cũ → súng quét / gõ thay luôn, không phải xoá tay */
  const findQ = () => { const el = search.current; if (!el) return; el.focus(); el.select(); };
  const b = pos.bill, t = totals(b), close = () => setDlg(null);

  const guard = pos.guard;
  /* HH-5a: câu hỏi Đóng thêm / Rã bộ khi giỏ đổi (mọi cách thêm hàng); bớt SL bộ thì tự bớt phần đóng thêm */
  const ask = cbAsk(b.lines), askL = ask && b.lines.find((l) => l.key === ask.key);
  useEffect(() => { for (const l of b.lines) {
    const f = mkFix(b.lines, l); if (f !== l.mk) pos.lineAny(l.key, (y) => { y.mk = f || undefined; });
    const r = rbFix(b.lines, l); if (l.rb && r !== l.rb.n) pos.lineAny(l.key, (y) => { y.rb = r ? { id: l.rb!.id, n: r } : undefined; }); /* LT-1C1 */
  } }, [b.lines]); // eslint-disable-line react-hooks/exhaustive-deps
  /* CB-2 W4: hết chai / can sẵn (cỡ đóng sẵn của công thức) → không hỏi, tự làm tại chỗ phần thiếu (dòng giỏ ghi "làm tại chỗ N") */
  const autoMk = !!ask && ask.kind === 'mkk' && byId(ask.id)?.cb?.rls != null;
  useEffect(() => { if (autoMk && ask) pos.lineAny(ask.key, (y) => { y.mkk = { id: ask.id, n: ask.n }; }); }, [autoMk, ask?.key, ask?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  /* UD-1: giỏ đổi → hỏi máy chủ mức ưu đãi (chờ 400ms), hỗ trợ giao tự chia lại; bill khác / máy giả thì thôi */
  const udSig = MOCK || b.ret ? '' : JSON.stringify(udLines(b)), udG = b.delivery.on ? b.delivery.ud?.v ?? 0 : 0; /* đợt 2: hỗ trợ giao đang áp → phần quỹ còn lại ra phiếu */
  useEffect(() => { const id = b.id;
    if (udSig === '' || udSig === '[]') { if (b.udq || b.delivery.ud) pos.edit((x) => { if (x.id === id) { x.udq = null; x.delivery = udApply(x.delivery, null); } }); return; }
    const tm = setTimeout(() => { post<UdQ>('sales/ud', { lines: JSON.parse(udSig), giao: udG }).catch(() => null).then((q0) => pos.edit((x) => {
      const q = q0 && Object.keys(q0).length ? q0 : null; /* không có chương trình = không ưu đãi */
      if (x.id !== id || (JSON.stringify(x.udq ?? null) === JSON.stringify(q) && JSON.stringify(udApply(x.delivery, q)) === JSON.stringify(x.delivery))) return false;
      x.udq = q; x.delivery = udApply(x.delivery, q); })); }, 400);
    return () => clearTimeout(tm); }, [udSig, udG, b.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = (p: Product, unit?: string) => {
    if (p.variants) { setDlg({ k: 'var', pid: p.id }); return; }
    if (pos.isCut(p.id)) { setDlg({ k: 'cut', pid: p.id }); return; } /* CUT-08: nhập số mét, mỗi lần một đoạn mới */
    pos.addLine(p.id, null, unit ?? p.saleUnit, 1);
  };
  /* NEG-07: chưa có trong giỏ thì thêm 1 đơn vị đang chọn rồi mở thương lượng; hàng nhiều loại chọn loại trước */
  const nego = (p: Product, unit?: string) => {
    if (!b.lines.some((l) => l.pid === p.id)) {
      if (p.variants) { pos.toast('Hàng nhiều loại: chọn loại và số lượng rồi bấm thương lượng lại'); setDlg({ k: 'var', pid: p.id }); return; }
      if (pos.isCut(p.id)) { pos.toast('Hàng cắt lẻ: chọn đoạn cắt rồi bấm thương lượng lại'); setDlg({ k: 'cut', pid: p.id }); return; }
      pos.addLine(p.id, null, unit ?? p.saleUnit, 1);
    }
    setDlg({ k: 'neg', pid: p.id });
  };
  const setPrice = (l: Line, v: number | null) => {
    if (v == null) return;
    const p = byId(l.pid), auto = calc({ ...l, override: null }, groupOf(b));
    if (Math.abs(auto.total - v * l.qty) < 0.5) { pos.setOverride(l.key, null); return; } /* TTN-1: so thành tiền (đơn giá có thể lẻ khi gõ thành tiền) */
    /* T5 · POS-10 duyệt theo mức: giữ ≥ mức đã duyệt không hỏi lại; hạ thấp hơn mức đã duyệt → PIN lại (mã duyệt mới ghi mức mới) */
    if (v / unitOf(p, l.unit, l.vid).f < auto.floor && !apvOk(l, v)) /* giá sàn theo đơn vị gốc (dòng đong lẻ: theo lít) */
      guard(`Giá ${fmt(v)}đ/${l.unit} thấp hơn ${l.approved && l.apv != null ? `mức đã duyệt ${fmt(l.apv)}đ` : 'giá sàn'}. Cần PIN Người nhà/Chủ.`, (tok, by) => pos.setOverride(l.key, v, true, tok, by),
        { line: { key: l.key, pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, v, old: l.override } }, 'gia_san'); /* QNV · P19: gửi xin duyệt thì dòng chờ duyệt tại chỗ */
    else pos.setOverride(l.key, v);
  };
  /* SCH-02: thêm hàng với SL đã gõ; trả false nếu không thêm. Hàng ma trận gõ đủ thông số (hoặc mã từng loại) ra đúng 1 loại thì thêm thẳng,
     chưa đủ thì mở popup chọn loại điền sẵn SL; hàng cắt lẻ mở hộp cắt lẻ điền sẵn số mét */
  const [undo, setUndo] = useState<Undo | null>(null);
  /* DV-C1: menu "Tiếp nhận sửa / BH" (#/?sc=new) mở hộp tiếp nhận ngay trên POS */
  useEffect(() => { const f = () => { if (/[?&]pur=1/.test(location.hash)) { history.replaceState(null, '', '#/'); setDlg({ k: 'pur' }); return; } /* PSX-1: menu chính › Nhập hàng trên POS */ const m = /[?&]sc=(new|hold)/.exec(location.hash); if (m) { history.replaceState(null, '', '#/'); setDlg({ k: m[1] === 'new' ? 'sc' : 'hold' }); } }; f(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 10000); return () => clearTimeout(t); }, [undo]);
  /* E1 · Phần B: từ trang Báo giá — #/?new=quote|order bill mới đang lập phiếu · #/?edit=số phiếu nạp phiếu vào giỏ để sửa · #/?doc=số&batch=n lập bill phiếu / đợt */
  useEffect(() => {
    const go = () => {
      const h = location.hash, nw = /[?&]new=(quote|order)/.exec(h), ed = /[?&]edit=([\w-]+)/.exec(h), dc = /[?&]doc=([\w-]+)/.exec(h), bt = /[?&]batch=(\d+)/.exec(h);
      const hd = /[?&]hd=([\w-]+)/.exec(h); /* Lát C · B8: từ Sổ chứng từ — mở Hoá đơn lọc đúng số (in lại · đổi / trả) */
      if (hd) { history.replaceState(null, '', '#/'); setDlg({ k: 'hist', q: hd[1] }); return; }
      const tra = /[?&]tra=([\w-]+)/.exec(h); /* DT-3 C1: Đối tác › popup HĐ › Đổi / Trả → hộp trả đúng HĐ */
      if (tra) { history.replaceState(null, '', '#/'); const inv = pos.hist.find((x) => x.no === tra[1]); if (inv) setDlg({ k: 'ret', h: inv }); else setDlg({ k: 'hist', q: tra[1] }); return; }
      const su = /[?&]sua=([\w-]+)/.exec(h), pg = /[?&]pg=([\w-]+)/.exec(h); /* GN2-4: Giao nhận › Sửa đơn → hộp đổi hàng của HĐ, gắn phiếu giao */
      if (su && pg) { history.replaceState(null, '', '#/'); const inv = pos.hist.find((x) => x.no === su[1]); if (inv) setDlg({ k: 'ret', h: inv, pg: pg[1] }); else pos.toast(`Không thấy HĐ ${su[1]} trong sổ 90 ngày`); return; }
      if (!nw && !ed && !dc) return;
      history.replaceState(null, '', '#/');
      if (nw) pos.posNew(nw[1] as 'quote' | 'order');
      else if (ed) pos.posEdit(ed[1]);
      else { const d = pos.docs.find((x) => x.no === dc![1]); if (d) pos.loadDoc(d, bt ? +bt[1] : undefined); }
    };
    go(); addEventListener('hashchange', go); return () => removeEventListener('hashchange', go);
  }, [pos.docs.length, pos.hist.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const added = (u: Omit<Undo, 'bill'>) => { setUndo({ ...u, bill: b.id }); pos.toast(`Đã thêm ${u.t} · Ctrl+Z hoàn tác`); };
  /* UOM-13 khung chọn lượng nhỏ (◔ / Alt+M / gõ 1 xị*sơn kova) */
  const [amt, setAmt] = useState<{ pid: string; at?: DOMRect; pre?: string; inp?: boolean } | null>(null);
  const closeAmt = () => { setAmt(null); search.current?.focus(); };
  const quick = (p: Product, qty: number, unitTxt: string, code: string) => {
    let unit = p.saleUnit;
    if (unitTxt) {
      const u = p.units.find((x) => norm(x.n) === norm(unitTxt));
      /* UOM-06: không phải đơn vị của hàng thì thử chữ đo (200g*pu, 1 xị*xăng, 3 tấc*ống dẻo); sơn đong lẻ mở khung, điền sẵn lượng */
      const sm = u ? null : parseQty(p, `${qty} ${unitTxt}`);
      /* HHU-1: hàng nhiều loại bán lượng nhỏ — "200g" = 0,2 kg (đơn vị chính), chọn loại như thường; giá lượng nhỏ tính theo mốc (lib/pricing) */
      if (sm && sm.err === undefined && p.variants && !p.pour && famOf(p) && anchors(p).length) { qty = sm.qty; unitTxt = ''; }
      else if (sm && sm.err === undefined && hasAmt(p)) {
        if (p.pour) { setAmt({ pid: p.id, pre: `${String(qty).replace('.', ',')} ${unitTxt}` }); return true; }
        if (pos.addSmall(p.id, `${String(qty).replace('.', ',')} ${unitTxt}`)) setUndo(null);
        return true;
      }
      if (sm?.err && /tính theo/.test(sm.err)) { pos.toast(sm.err); return false; }
      if (!u && unitTxt) { pos.toast(`${p.name} không có đơn vị "${unitTxt}" (có: ${p.units.map((x) => x.n).join(', ')})`); return false; }
      if (u) unit = u.n; else unit = p.units[0].n;
    }
    const sq = String(qty).replace('.', ',');
    if (p.variants) {
      /* VAR-05: gõ đủ thông số (mọi thuộc tính) hoặc mã loại ra đúng 1 loại thì thêm thẳng; chưa đủ thì mở popup, ô lọc điền sẵn phần thông số */
      const { specs, hits } = specMatch(p, code);
      if (hits.length === 1) { pos.addLine(p.id, hits[0], unit, qty); added({ pid: p.id, vid: hits[0], unit, qty, t: `${sq} ${unit} × ${fullName({ pid: p.id, vid: hits[0] })}` }); return true; }
      setDlg({ k: 'var', pid: p.id, pre: qty, q: specs.join(' ') }); pos.toast(`Chọn loại ${p.name} · SL ${sq} điền sẵn`); return true;
    }
    if (pos.isCut(p.id)) { setDlg({ k: 'cut', pid: p.id, qty }); return true; }
    pos.addLine(p.id, null, unit, qty); added({ pid: p.id, vid: null, unit, qty, t: `${sq} ${unit} × ${p.name}` });
    return true;
  };
  const undoAdd = () => { if (!undo) return; pos.undoAdd(undo); pos.toast('Đã hoàn tác: ' + undo.t); setUndo(null); };
  /* PMM-04: chạm ô hàng khách từng mua = thêm 1 đúng loại + đơn vị lần trước */
  const histAdd = (x: Hist, qty = 1) => {
    if (pos.isCut(x.pid)) { setDlg({ k: 'cut', pid: x.pid }); return; }
    pos.addLine(x.pid, x.vid, x.unit, qty);
    pos.toast(`Đã thêm ${String(qty).replace('.', ',')} ${x.unit} ${fullName(x)} (như lần trước)`);
  };
  const toggleHist = () => { if (!cat.toggleHist(histOf(b).length > 0) && cat.tab !== 'hist') pos.toast('Khách này chưa có lịch sử mua (khách mua nhanh không lưu)'); };
  /* P6: một bảng Hỗ trợ giá; Alt+S / nút cạnh Tạm tính tự chọn chế độ: đang ở tab khách từng mua (hoặc giỏ trống) → hàng khách từng mua */
  const supCart = (i?: number) => {
    const hn = histOf(b).length;
    if (i == null && hn && (cat.tab === 'hist' || !b.lines.length)) setDlg({ k: 'sup', mode: 'hist', focus: 0 });
    else if (b.lines.length) setDlg({ k: 'sup', mode: 'cart', focus: i ?? 0 });
    else pos.toast('Giỏ trống');
  };
  const pay = () => {
    const why = payBlock(b);
    if (!b.lines.length && !b.ret) return;
    if (b.ret && t.grand < 0) { setDlg({ k: 'refund' }); return; } /* P22: hàng mới < hàng trả → hoàn khách */
    if (why.length) { pos.toast('Chưa thanh toán được: ' + why.join(' · ')); if (innerWidth < 1024) setCartOpen(true); /* POS-18 B: điện thoại mở giỏ — khung lý do ở cuối giỏ */
      const k = b.lines.find((l) => calc(l, groupOf(b)).nop)?.key; /* HHM-1 B2: nhảy tới dòng chưa có giá */
      if (k != null) { setTimeout(() => document.querySelector<HTMLInputElement>(`[data-testid=line][data-k="${k}"] input[aria-label="Đơn giá"]`)?.focus(), 250); } /* điện thoại: mở giỏ trước */
      else setTimeout(nhacGo, 250); /* POS-21: con trỏ vào nút dòng đỏ đầu tiên của dải Nhắc */
    } else setDlg({ k: 'pay' });
  };
  /* PKH-1: Lấy sau (Shift+F9) = Thanh toán bật sẵn "Khách lấy sau" */
  const payLay = () => { if (b.delivery.on || b.ret) { pos.toast(b.delivery.on ? 'Bill có giao hàng: không lấy sau' : 'Bill đổi / trả: không lấy sau'); return; } layNext.now = !!b.lines.length && !payBlock(b).length; /* chỉ bật khi hộp chắc chắn mở (giỏ trống / bị chặn: không để sót cờ cho lần F9 sau) */ pay(); };
  /* PSD-1 W2: nút "Lấy sau / Giao sau" (Shift+F9) → hộp chung; cả giỏ để sau + khách tự đến lấy = Thanh toán bật "Khách lấy sau" (payLay), còn lại = Đơn đặt giao sau (DH-1) */
  const later = () => {
    if (b.delivery.on || b.ret) { pos.toast(b.delivery.on ? 'Bill có giao hàng: dùng Giao' : 'Bill đổi / trả: không lấy sau'); return; }
    if (!b.lines.length) return;
    if (payBlock(b).length) { pay(); return; } /* bị chặn: báo lý do như Thanh toán */
    if (b.src || b.mk) { payLay(); return; } /* bill từ đơn đặt / đang sửa phiếu: như cũ */
    setDlg({ k: 'later' });
  };
  /* PSD-1 W4: quét mã phiếu soạn ở ô tìm (ProductPanel) → bill đó + khung Đối chiếu soạn */
  useEffect(() => { const f = () => setDlg({ k: 'chk' }); addEventListener('psd-chk', f); return () => removeEventListener('psd-chk', f); }, []);
  const payR = useRef(() => {}); payR.current = () => pay(); /* UD-1 đợt 2: quét phiếu mua hàng → Thanh toán */
  useEffect(() => { const f = () => payR.current(); addEventListener('pos-pay', f); return () => removeEventListener('pos-pay', f); }, []);
  const delBill = (i: number) => (pos.bills[i].lines.length || pos.bills[i].ret ? setDlg({ k: 'del', i }) : (sdDropped(pos.bills[i]), pos.delBill(i)));
  /* P10 + P21: hoàn tất → ghi HĐ vào sổ (khách đưa, mệnh giá, tiền thối); P22 bill đổi hàng → phiếu trả DT-… gắn HĐ mới */
  const payTxt = (p: Receipt['pay']) => [...([['cash', 'Tiền mặt'], ['ck', 'CK'], ['card', 'Thẻ'], ['salary', 'Trừ lương'], ['debt', 'Ghi nợ']] as const).filter(([k]) => p[k] > 0).map(([k, n]) => `${n} ${fmt(p[k])}`),
    ...((p as typeof p & { cod?: number }).cod ? [`COD ${fmt((p as typeof p & { cod?: number }).cod!)}`] : [])].join(' · ') || '—';
  const record = (x: typeof b, no: string, pay: string, given: Invoice['given'], t?: Invoice['t'], more: Partial<Invoice> = {}, bhn = false) => pos.record({ ...more,
    no, cid: x.cust.id, name: x.cust.type === 'walk' ? (x.walkName ? 'Khách mua nhanh: ' + x.walkName : 'Khách mua nhanh') : x.cust.name, group: groupOf(x), pay, note: x.note || undefined, ret: x.ret?.hd,
    lines: x.lines.map((l) => { const g = groupOf(x), tt = calc(l, g).total, v = kmOf(l, g, tt), w = lineWar(l), bh = { ...l.bh, ...(bhn && l.bhn && w !== 'Không' ? { n: l.bhn } : {}) };
      return { pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, ...(l.as ? { as: l.as + mpSfx(byId(l.pid), l) } : {}), total: tt - v, ...(l.km ? { km: { ...l.km, v } } : {}), wty: w, ...(Object.keys(bh).length ? { bh } : {}) }; }), given, t, /* BHI-1: như máy chủ chốt (thời hạn, serial, ghi chú BH) */
    d: ((n) => `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`)(new Date()),
  });
  /* bước 7a: HĐ đã lưu máy chủ thì ghi sổ + đóng bill ngay khi lưu xong (tải lại trang không bán lại lần hai); hộp hoá đơn chỉ còn để xem / in */
  const done = (r: Receipt, view = false) => {
    const dt = r.bill.ret ? pos.retApply(r.bill.ret, 'khách bù ' + fmt(r.need), totals(r.bill).grand + r.bill.ret.total, r.retNo) : '';
    { const x = totals(r.bill); record(r.bill, r.no, payTxt(r.pay), r.pay.cash ? { cash: r.pay.cash, notes: r.notes, change: Math.max(0, r.change) } : null,
      { sub: x.sub, km: x.km || undefined, disc: x.disc, pts: x.pts, fee: x.fee, dep: x.dep, depNo: r.bill.src?.no, ret: x.ret, bot: -r.diff, total: r.need },
      { pays: r.pay, pr: !pvOn(), ...(r.bill.cust.type === 'walk' && r.bill.walkPhone.trim() ? { wnm: r.bill.walkName, wph: r.bill.walkPhone.trim() } : {}) }, !!r.bhn); }
    /* bước 8 · L4: in theo lựa chọn ở hộp thanh toán; in lỗi thì HĐ vẫn đã lưu, máy quầy báo + In lại. Phiếu bảo hành chỉ khi có hàng bảo hành.
       IN-7: bật "Xem trước khi in" → không in ở đây, hộp Hoàn tất gửi in khi bấm IN & BILL MỚI */
    if (!pvOn()) printAll(r, r.prints ?? [], pos.toast);
    if (r.ship) void qc.invalidateQueries({ queryKey: ['ships-rem'] }); /* GP-1: số Việc cập nhật ngay */
    /* P12: chuyển khoản chưa thấy tiền về → Việc cần làm › Chuyển khoản chờ (chỉ Chủ / Người nhà thấy, G3; bản thật máy chủ giữ danh sách) */
    if (r.ckWait && pos.canCost) pos.remAdd({ id: 'ck' + r.no, kind: 'Chuyển khoản', code: 'HĐ ' + r.no, who: r.bill.cust.type === 'walk' ? r.bill.walkName || 'Khách mua nhanh' : r.bill.cust.name, amt: r.pay.ck, cid: r.bill.cust.id,
      info: `${fmt(r.pay.ck)}đ · ${new Date().toTimeString().slice(0, 5)} · nội dung "HD B${r.bill.no}" · chưa thấy tiền về` });
    if (!view) setReceipt(null);
    if (r.bill.src?.kind === 'order') coc.current = r.bill.src.no; /* A7: bill giao đủ mà cọc còn dư → hỏi ngay cách trả lại */
    pos.finishBill(r.no);
    const t0 = dt ? `Đã đổi hàng: phiếu ${dt} gắn HĐ ${r.no}` : view ? `Đã lưu HĐ ${r.no}` : 'Bill mới';
    if (r.ship && r.bill.pgo?.how === 'lay') pos.toast(`${t0} · Đã cập nhật gói ${r.ship}`, layToast(r.ship)); /* DTR-1 */
    else if (r.ship) pos.toast(`${t0} · ${r.bill.pg ? 'Đã cập nhật' : 'Đã lập'} phiếu giao ${r.ship}`, { label: 'Mở phiếu', ms: 10000, fn: () => { location.hash = '#/giao-nhan?pg=' + r.ship; } }); /* GP-3 */
    else pos.toast(t0);
  };
  /* DTR-1: sửa gói chờ lấy xong → mở ngay hộp Khách lấy hàng (thu đủ số mới, in lại tem) */
  const layToast = (no: string) => ({ label: 'Mở gói · thu / in lại tem', ms: 10000, fn: () => { dispatchEvent(new CustomEvent('ls-scan', { detail: no })); } });
  /* P22 đổi hàng mà hàng mới ít hơn hàng trả: cửa hàng hoàn chênh (tiền mặt / CK / trừ nợ). Bản thật: máy chủ lập HĐ + phiếu trả */
  const refundDone = async (how: string) => {
    const ch = !b.pg ? { tru: 0, hoan: -t.grand } : b.pgo ? chiaHoan(-t.grand, b.pgo) : { tru: -t.grand, hoan: 0 }, con = Math.max(0, (b.pgo?.left ?? 0) - ch.tru); /* DTR-1 */
    const kq = [ch.tru > 0 && `trừ ${fmt(ch.tru)}đ chưa thu${b.pgo ? ` (còn thu ${fmt(con)}đ)` : ''}`, ch.hoan > 0 && `hoàn khách ${fmt(ch.hoan)}đ (${how.toLowerCase()})`].filter(Boolean).join(' · ');
    let hd = String(Date.now()).slice(-8), srv: string | undefined;
    if (!MOCK) {
      try {
        const res = await post<{ no: string; ret?: string }>('sales/invoices', saleBody(b, `${b.id}-${b.no}-r${Date.now().toString(36)}`, t.grand, { cash: 0, ck: 0, card: 0, salary: 0, debt: 0 }, { refundHow: how }, pos.cutPlans()));
        pos.cutLoad();
        hd = res.no; srv = res.ret;
      } catch (e) { pos.toast('Chưa lưu được: ' + saleErr(e, () => {})); return; }
    }
    const no = pos.retApply(b.ret!, how, t.grand + t.ret, srv);
    if (b.lines.length || srv) record(b, hd, `Đổi hàng ${no} · ${kq}`, null);
    close(); pos.nextBill(pos.cur); pos.toast(`Phiếu ${no} · ${kq}`, con > 0 && b.pgo?.how === 'lay' ? layToast(b.pgo.no) : undefined);
    if (b.pg) void qc.invalidateQueries({ queryKey: ['ships-rem'] });
  };
  const retEdit = () => { const h = pos.hist.find((x) => x.no === b.ret?.hd); if (h) setDlg({ k: 'ret', h, edit: true }); };

  /* phím tắt (pages/pos.md): F2 tìm · F3 giữ xem vốn · F4 khách · F6 nhóm giá · F7 giữ bill · F8 giao · F9 thanh toán · Alt+P · Alt+1..9 */
  const alt: Record<string, () => void> = {
    o: () => setDlg({ k: 'hist' }), t: () => setDlg({ k: 'cash' }), d: () => setDlg({ k: 'debt' }), q: () => setDlg({ k: 'docs' }), n: () => setDlg({ k: 'pur' }),
    j: () => setDlg({ k: 'rem' }), w: () => setDlg({ k: 'mm' }), b: () => setDlg({ k: 'prl' }), k: () => setDlg({ k: 'tpl' }), s: () => supCart(), z: () => setDlg({ k: 'hold' }) /* GY-C1 · DV-7B */, y: () => { location.hash = '#/so-chung-tu'; } /* PSX-1: Sổ CT trong Tra cứu ▾ */, x: () => goIn() /* PSX-1: Hàng gõ tay trong Thêm ▾ */,
  };
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  const coc = useRef('');
  useEffect(() => {
    const d = coc.current && pos.docs.find((x) => x.no === coc.current);
    if (!d || d.status !== 'Hoàn tất') return;
    coc.current = '';
    if (depLeft(d) > 0) setDlg({ k: 'coc', no: d.no });
  }, [pos.docs]);
  useHardKeys(['v', 'h', 'r', 'g', 'i', 'p', 'l']); /* PK-2: chữ Alt màn này tự bắt; nút cùng chữ đang hiện thì nhường (bảng phím tắt + e2e phim báo trùng) */
  /* LV hàng gõ tay: ô tìm "tên=giá" thêm thẳng (nhân viên vượt 500.000đ → hộp để xin PIN); không giá / Sửa đơn vị → hộp */
  const goIn = (x?: { name: string; qty: number; price?: number; open?: boolean }) => {
    if (x?.price && !x.open && goAdd(pos, x.name, x.qty, 'cái', x.price) !== 'pin') return;
    if (x?.price && !x.open) pos.toast(goPinMsg(x.name, x.price, x.qty));
    setDlg({ k: 'go', name: x?.name, price: x?.price, qty: x?.qty });
  };
  const ak = (pid: string) => { if (kemOf(pid, true).length) setDlg({ k: 'ak', pid }); else pos.toast(byId(pid).name + ': chưa có hàng đi kèm'); };
  keys.current = (e) => {
    const k = e.key;
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^[a-z]$/i.test(k) && (e.defaultPrevented || keyBtn((e.shiftKey ? 'S' : '') + k.toLowerCase()))) return;
    if (k === 'F3') { e.preventDefault(); if (!e.repeat && pos.canSeeCost) pos.setCostHold(true); return; }
    if (e.altKey && k.toLowerCase() === 'v') { e.preventDefault(); pos.toggleCC(); return; }
    if (document.querySelector('[data-modal]') || receipt || offR) return;
    const ctrl = e.ctrlKey || e.metaKey;
    /* KBD-09: Ctrl+S ở POS = giữ bill · KBD-01: Ctrl+Z hoàn tác lần thêm hàng (không giành Ctrl+Z khi đang gõ dở trong ô) */
    /* người dùng 2026-11-28: ở POS (không hộp nào mở) quét / gõ khi con trỏ không ở ô gõ nào → về ô tìm, chữ cũ tô đen, ký tự vào ô tìm (không chặn phím: trình duyệt gõ vào ô vừa nhận con trỏ).
       Chừa giỏ hàng (+ − M Delete), menu, danh sách đang mở; phím cách để bấm nút */
    /* POS-Q1 (3): con trỏ đang ở giỏ (bấm vùng trống / chọn dòng) mà gõ chữ số / chữ cái không phải phím của giỏ (+ − M Y K) → cũng về ô tìm (quét tiếp được) */
    const inCart = !!(document.activeElement as HTMLElement | null)?.closest?.('#cart-lines'), cartKey = /^[+\-=mykMYK]$/.test(k);
    if (!ctrl && !e.altKey && k.length === 1 && k !== ' ' && k !== '/' && !typing() && !(document.activeElement as HTMLElement | null)?.closest?.('[role=menu],[role=listbox],[contenteditable=true]') && (!inCart || (/^[0-9a-z]$/i.test(k) && !cartKey))) { findQ(); return; }
    if (ctrl && k.toLowerCase() === 's') { e.preventDefault(); pos.holdBill(); return; }
    if (ctrl && k.toLowerCase() === 'z' && undo && !(typing() && (document.activeElement as HTMLInputElement).value)) { e.preventDefault(); undoAdd(); return; }
    if (e.altKey && k.toLowerCase() === 'h') { e.preventDefault(); toggleHist(); return; }
    if (e.altKey && k.toLowerCase() === 'r' && b.ret) { e.preventDefault(); pos.retFold(); return; } /* P22 đẩy ngăn kéo hàng trả ra / vào */
    /* U1 Alt+G: vào giỏ (↑↓ chọn dòng) · P16 Alt+I: hộp thông tin ô đang viền, chữ còn lại ở ô tìm thành bộ lọc loại ("ong 21 1.8" → lọc 21 1.8) */
    if (e.altKey && k.toLowerCase() === 'g') { e.preventDefault(); setCartOpen(true); setTimeout(() => document.getElementById('cart-lines')?.focus(), 30); return; }
    if (e.altKey && k.toLowerCase() === 'l') { const pid = document.querySelector<HTMLElement>('[data-pid][data-hl]')?.dataset.pid; if (pid) { e.preventDefault(); ak(pid); } return; } /* HH-7 hàng đi kèm của ô đang viền */
    if (e.altKey && e.shiftKey && k.toLowerCase() === 's') { /* 2026-11-30: ô đang viền → thêm / bỏ so sánh */
      const pid = document.querySelector<HTMLElement>('[data-pid][data-hl]')?.dataset.pid; if (!pid) return; e.preventDefault(); const p = byId(pid);
      if (p.svc || isVirt(p)) pos.toast(p.name + ': dịch vụ / bộ bán kèm không so sánh'); else cmpTog(p, pos.toast); return;
    }
    if (e.altKey && k.toLowerCase() === 'i') {
      const pid = document.querySelector<HTMLElement>('[data-pid][data-hl]')?.dataset.pid; if (!pid) return; e.preventDefault(); const p = byId(pid);
      const nm = norm(p.name + ' ' + p.alias), rest = norm((qtyQ(cat.q) ?? { q: cat.q }).q).split(/\s+/).filter((t) => t && !nm.includes(t)).join(' ');
      setDlg({ k: 'info', pid: p.id, q: rest }); return;
    }
    const f: Record<string, () => void> = {
      F2: findQ, F4: () => setDlg(e.shiftKey && b.cust.type !== 'walk' ? { k: 'card' } : { k: 'cust' }), F6: pos.cycleGroup, F7: pos.holdBill,
      F8: () => setDlg({ k: 'ship' }), F9: () => (e.shiftKey ? later() : pay()), F10: () => setDlg({ k: 'adhoc' }), /* DV-12C3 Thêm công */
    };
    if (f[k]) { e.preventDefault(); f[k](); }
    else if (k === '/' && !typing()) { e.preventDefault(); findQ(); }
    else if (e.altKey && k.toLowerCase() === 'p') { e.preventDefault(); if (!b.lines.length) pos.toast('Giỏ rỗng, chưa có gì để in'); else setDlg({ k: e.shiftKey ? 'pick' : 'tmp' }); } /* In tạm Alt+P · In soạn Alt+Shift+P */
    /* điện thoại: nút thanh trên nằm trong menu (ẩn) nên phím Alt vẫn phải chạy; Alt+S khi không có nút hiện */
    else if (e.altKey && !ctrl && alt[k.toLowerCase()] && !document.querySelector(`[data-k="${k.toLowerCase()}"]:not([disabled])`)?.getClientRects().length) { e.preventDefault(); alt[k.toLowerCase()](); }
    else if (e.altKey && /^[1-9]$/.test(k) && pos.bills[+k - 1]) { e.preventDefault(); pos.goBill(+k - 1); }
  };
  /* POS-Q1 (2): đang ở ô gõ trong giỏ mà máy quét bắn mã (≥ 3 ký tự, mỗi ký tự cách < 35ms) → trả ô về giá trị trước khi quét, chuyển mã sang ô tìm để Enter thêm hàng.
     ponytail: nhận máy quét theo nhịp phím; máy quét chậm (> 35ms / ký tự) thì vẫn gõ vào ô — khi đó Esc về ô tìm */
  useEffect(() => {
    let t0 = 0, buf = '', snap: { el: HTMLInputElement; v: string } | null = null;
    const put = (el: HTMLInputElement, v: string) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    let run: { el: HTMLInputElement; v: string; k: string } | null = null; /* lỗi 2026-12-21: máy quét chậm hơn 35ms/ký tự gõ "BXCQH25" vào ô SL dòng khác → ô số bỏ chữ còn "25", Enter chốt 25 */
    const cap = (e: KeyboardEvent) => {
      const el = e.target as HTMLInputElement;
      if (el instanceof HTMLInputElement && el.closest('#cart-lines') && e.key === 'Enter' && run?.el === el && search.current) {
        const code = run.k.trim(), v0 = run.v; run = null;
        if (code.length >= 4 && /[a-z]/i.test(code.replace(/^[\d.,\s]*(k|tr|t)?[\d\s]*$/i, ''))) { /* có chữ cái (trừ 70k / 1tr5 ở ô tiền) = mã quét, ô số không nhận chữ */
          e.preventDefault(); e.stopImmediatePropagation(); const q = search.current;
          put(el, v0); el.blur(); q.focus(); put(q, code);
          setTimeout(() => q.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })), 0);
          return;
        }
      }
      if (el instanceof HTMLInputElement && el.closest('#cart-lines') && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) { if (run?.el !== el) run = { el, v: el.value, k: '' }; run.k += e.key; }
      else if (e.key !== 'Shift') run = null;
      if (!(el instanceof HTMLInputElement) || !el.closest('#cart-lines') || e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey) { t0 = 0; return; }
      const now = e.timeStamp, fast = t0 && now - t0 < 35; t0 = now;
      if (!fast) { buf = e.key; snap = { el, v: el.value }; return; }
      buf += e.key;
      if (buf.length < 3 || !snap || snap.el !== el || !search.current) return;
      e.preventDefault(); const code = buf, q = search.current; t0 = 0; buf = '';
      put(el, snap.v); snap = null; el.blur(); q.focus(); put(q, code);
    };
    document.addEventListener('keydown', cap, true);
    return () => document.removeEventListener('keydown', cap, true);
  }, []);
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current(e);
    const up = (e: KeyboardEvent) => e.key === 'F3' && pos.setCostHold(false);
    document.addEventListener('keydown', down);
    document.addEventListener('keyup', up);
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up); };
  }, [pos.setCostHold]);

  /* POS-19 B ("duyệt POS-19 code thẳng" 2026-12-17): bảng phím chia nhóm (cột 4), Phím F lên đầu; In bảng phím ở hộp Phím tắt */
  const gF = 'Phím F', gB = 'Bán và giỏ', gK = 'Khách', gI = 'In', gT = 'Tra cứu · sổ', gX = 'Khác';
  const toCart = () => { setCartOpen(true); setTimeout(() => document.getElementById('cart-lines')?.focus(), 30); };
  usePageKeys([['F1', 'Trợ giúp của khối đang đứng / bảng phím này', undefined, gF], ['F2 · /', 'Về ô tìm hàng, tô đen chữ cũ (quét / gõ là thay luôn)', findQ, gF], ['F3 (giữ)', 'Xem vốn / lãi', undefined, gF], ['F4', 'Chọn khách (Shift+F4: thẻ khách)', () => setDlg({ k: 'cust' }), gF], ['F6', 'Đổi nhóm giá', pos.cycleGroup, gF],
    ['F7 · Ctrl+S', 'Giữ bill', pos.holdBill, gF], ['F8', 'Giao hàng', () => setDlg({ k: 'ship' }), gF], ['F9', 'Thanh toán', pay, gF], ['Shift+F9', 'Lấy sau / Giao sau', later, gF], ['F10', 'Thêm công (dịch vụ)', () => setDlg({ k: 'adhoc' }), gF],
    ['SL*tên + Enter', 'Thêm hàng kèm số lượng (5*keo, 2 bịch*ốc, 3* + quét)', undefined, gB], ['↑ ↓ + Enter', 'Chọn ô đang viền trong kết quả tìm rồi thêm', undefined, gB], ['Ctrl+Z', 'Hoàn tác lần thêm gần nhất', undefined, gB],
    ['Alt+G', 'Vào giỏ (↑↓ chọn dòng)', toCart, gB], ['Y (đang chọn dòng giỏ)', 'Về giá niêm yết (bỏ giá sửa tay)', undefined, gB], ['Alt+S', 'Hỗ trợ giá (một bảng: giỏ hiện tại · khách từng mua; Alt+C / Alt+H đổi)', undefined, gB], ['Alt+K', 'Giỏ mẫu', undefined, gB],
    ['Alt+R', 'Đổi hàng: mở / gập ngăn hàng trả', undefined, gB], ['Alt+1..9', 'Chuyển bill', undefined, gB], ['Chuột phải tab bill', 'Sao chép giỏ', undefined, gB], ['Alt+X', 'Popup chọn loại (hàng 2 thuộc tính): Danh sách ↔ Ma trận', undefined, gB],
    ['Chuột phải / chạm giữ ô hàng', 'Thông tin · thương lượng · ghim · bớt 1', undefined, gB], ['Alt+I', 'Hộp thông tin của ô đang viền', undefined, gB], ['Alt+Shift+S', 'Thêm / bỏ ô đang viền khỏi so sánh', undefined, gB],
    ['Alt+H', 'Bật/tắt tab khách từng mua', toggleHist, gK], ['Alt+C', 'Ghi khách hỏi · hàng chưa có (ô tìm có chữ: chữ gõ điền sẵn)', () => openAsk({ kind: 't', name: (qtyQ(cat.q) ?? { q: cat.q }).q.trim() }), gK], ['Alt+D', 'Thu nợ', undefined, gK],
    ['Alt+P', 'In bill tạm', () => (b.lines.length ? setDlg({ k: 'tmp' }) : pos.toast('Giỏ rỗng, chưa có gì để in')), gI], ['Alt+Shift+P', 'In phiếu soạn (không giá) trước khi thu tiền', undefined, gI],
    ['Alt+N', 'Nhập hàng', undefined, gT], ['Alt+Q', 'Báo giá · Đơn đặt', undefined, gT], ['Alt+B', 'Bảng giá theo dòng hàng (so các hãng)', undefined, gT], ['Alt+V', 'Vốn: mã chữ ↔ số', undefined, gT],
    ['Ctrl+K', 'Ô lệnh: gõ tên việc là mở', undefined, gX], ['Alt+J', 'Việc cần làm: ↑↓ · Enter nút chính · Space chi tiết · L để sau', undefined, gX]]);

  /* S1: lệnh của POS trong ô Ctrl+K (cùng hành động với nút trên màn) · POS-19 A: đủ việc của màn bán, cột 4 từ khoá tìm, cột 5 lý do chưa làm được (lệnh mờ) */
  const empty = !b.lines.length ? 'giỏ trống' : '', layWhy = empty || (b.delivery.on ? 'bill có giao hàng (dùng Giao)' : b.ret ? 'bill đổi / trả' : '');
  const inCart = (sel: string) => () => { setCartOpen(true); setTimeout(() => document.querySelector<HTMLElement>(sel)?.click(), 60); }; /* điện thoại: giỏ là tấm trượt → mở rồi bấm nút trong giỏ */
  usePageCmds([['Việc cần làm · duyệt', 'Alt+J', alt.j, 'viec can lam duyet cho duyet'], ['Tới nhắc đầu tiên trong giỏ', '', () => { if (innerWidth < 1024) setCartOpen(true); setTimeout(() => { if (!nhacGo()) pos.toast('Giỏ không có nhắc nào'); }, 250); }, 'nhac nho canh bao'], ['Hoá đơn · đổi / trả', 'Alt+O', alt.o, 'tra hang doi hang in lai hoa don cu tim hoa don'], ['Thu / Chi ngoài bill', 'Alt+T', alt.t, 'phieu thu phieu chi so quy'], ['Thu nợ', 'Alt+D', alt.d, 'tra no thu tien no cong no'],
    ['Báo giá · Đơn đặt', 'Alt+Q', alt.q, 'bao gia don dat hang coc'], ['Nhập hàng từ NCC', 'Alt+N', alt.n, 'nhap hang mua hang nha cung cap'], ['Bảng giá theo dòng hàng', 'Alt+B', alt.b, 'so gia cac hang'], ['Giỏ mẫu', 'Alt+K', alt.k, 'gio mau mau don'], ['Thêm vào Cần mua', 'Alt+Shift+M', () => setDlg({ k: 'cm' }), 'can mua het hang dat them'],
    ['Hàng mới', '', () => setDlg({ k: 'new' }), 'tao hang them hang moi'], ['Ghi khách hỏi · hàng chưa có', 'Alt+C', () => openAsk({ kind: 't', name: (qtyQ(cat.q) ?? { q: cat.q }).q.trim() }), 'khach hoi chua co hang'], ['Chọn khách', 'F4', () => setDlg({ k: 'cust' }), 'khach hang tim khach doi khach'],
    ['Thanh toán', 'F9', pay, 'tinh tien thu tien hoan tat', !b.ret ? empty : ''], ['Lấy sau / Giao sau', 'Shift+F9', later, 'khach lay sau de lai gui lai giao sau', layWhy], ['Giữ bill', 'F7 · Ctrl+S', pos.holdBill, 'tam dung cat bill'], ['Bill mới', '', pos.newBill, 'them bill tao bill'],
    ['Xoá bill đang làm', '', () => delBill(pos.cur), 'huy bill bo bill'], ...pos.bills.map((x, i) => [`Chuyển sang bill B${x.no}`, i < 9 ? `Alt+${i + 1}` : '', () => pos.goBill(i), 'chuyen bill doi bill', i === pos.cur ? 'đang ở bill này' : ''] as Cmd),
    ['Giao hàng', 'F8', () => setDlg({ k: 'ship' }), 'giao hang ship cod dia chi'], ['Đổi nhóm giá', 'F6', pos.cycleGroup, 'gia si gia le nhom gia bang gia'], ['Thêm công (dịch vụ)', 'F10', () => setDlg({ k: 'adhoc' }), 'cong tho dich vu sua chua lap dat'],
    ['Giảm giá cả bill', '', inCart('[data-testid=c-disc]'), 'bot chiet khau giam gia bot le', empty], ['Khách đưa tiền trước', '', inCart('#c-give'), 'khach dua tien truoc giu tien', empty || (b.ret ? 'bill đổi / trả' : '')],
    ['Dùng điểm', '', inCart('[data-testid=c-pts]'), 'diem tich diem doi diem thanh vien', empty || (!ptsOf(b).member ? 'khách không phải thành viên' : '')], ['Ghi chú hoá đơn', '', () => setDlg({ k: 'note' }), 'ghi chu hoa don note'],
    ['Người mua hộ', '', () => setDlg({ k: 'cust', tab: 'buyer' }), 'mua ho nguoi mua ho'], ['Người giới thiệu', '', () => setDlg({ k: 'cust', tab: 'ref' }), 'gioi thieu nguoi gioi thieu hoa hong'],
    ['In bill tạm', 'Alt+P', () => setDlg({ k: 'tmp' }), 'in tam in bill bao gia nhanh', empty], ['In phiếu soạn (không giá)', 'Alt+Shift+P', () => setDlg({ k: 'pick' }), 'in soan phieu soan soan hang', empty],
    ['Lưu thành báo giá / đơn đặt', '', () => pos.toQuote(b), 'luu bao gia', empty], ['Báo giá ĐT (khách gọi điện)', '', () => window.dispatchEvent(new Event('bq-tel')), 'bao gia dien thoai khach goi', empty || (b.mk || b.src ? 'bill đang theo phiếu' : '')],
    ['Gửi bill sang quầy khác', '', () => setDlg({ k: 'send' }), 'gui bill quay khac chuyen quay', empty], ['Sao chép giỏ', '', () => setDlg({ k: 'copy' }), 'sao chep gio copy', empty], ['Lưu giỏ mẫu', '', () => setDlg({ k: 'tsave' }), 'luu gio mau', empty],
    ['Hỗ trợ giá', 'Alt+S', alt.s, 'ho tro gia gia cu khach tung mua'], ['Vào giỏ (chọn dòng bằng phím)', 'Alt+G', toCart, 'vao gio chon dong'], ['Về ô tìm hàng', 'F2 · /', findQ, 'tim hang quet ma'],
    ...(['tn', 'chu', 'kh'] as const).map((k) => [`Kiểu ô hàng: ${KVN[k]}`, '', () => { cat.setKv(k); pos.toast('Kiểu ô hàng: ' + KVN[k]); }, 'kieu o hang hien thi o hang', kvOf() === k ? 'đang dùng' : ''] as Cmd), /* POS-20 */
    ['Tab khách từng mua', 'Alt+H', toggleHist, 'khach tung mua lich su mua hang'], ['Ngăn hàng trả (đổi hàng)', 'Alt+R', () => pos.retFold(), 'hang tra doi hang ngan', !b.ret ? 'bill không có hàng trả' : ''],
    ...(pos.canEye ? [['Xem vốn / lãi', 'giữ F3', pos.toggleCost, 'von lai loi nhuan'] as Cmd] : []), ...(pos.canCost ? [['Vốn: mã chữ ↔ số', 'Alt+V', pos.toggleCC, 'ma von chu so'] as Cmd] : []),
  ] as Cmd[]);

  const handlers = {
    onCust: () => setDlg({ k: 'cust' }), onRole: (tab: 'buyer' | 'ref') => setDlg({ k: 'cust', tab }), onCard: () => setDlg({ k: 'card' }), onDebt: (cid: string) => setDlg({ k: 'debt', cid }), onNote: () => setDlg({ k: 'note' }), onLineNote: (l: Line) => setDlg({ k: 'line', key: l.key }), onSn: (l: Line) => setDlg({ k: 'sn', key: l.key }),
    onEditLines: (pid: string) => setDlg({ k: 'var', pid }), onNeed: (pid: string, vid: string | null) => setDlg({ k: 'cm', pid, vid }), onCut: (pid: string, key?: number) => setDlg({ k: 'cut', pid, key }), onShip: () => setDlg({ k: 'ship' }), onPrice: setPrice, onPay: pay, onLay: later, onSup: supCart,
    onApprove: (l: Line) => { const v = Math.round(calc(l, groupOf(b)).total / l.qty); guard(`Duyệt bán dưới giá sàn: ${byId(l.pid).name} ${fmt(v)}đ/${l.unit}.`, (tok, by) => pos.approve(l.key, tok, v, by), { line: { key: l.key, pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, v, old: l.override } }, 'gia_san'); },
    onInfo: (pid: string, vid: string | null, focus?: 'stock') => setDlg({ k: 'info', pid, vid, focus }), onAk: (pid: string) => ak(pid), onEsc: () => search.current?.focus(), onRetEdit: () => retEdit(),
    onCopy: () => setDlg({ k: 'copy' }), onTplSave: () => setDlg({ k: 'tsave' }), onKm: (l: Line) => setDlg({ k: 'km', key: l.key }), onPick: () => setDlg({ k: 'pick' }), onChk: () => setDlg({ k: 'chk' }), onTmp: () => setDlg({ k: 'tmp' }), onSend: () => setDlg({ k: 'send' }), onSdBack: () => setDlg({ k: 'sdback' }),
    onReqCancel: async (l: Line) => { if (!l.req || !await sure('Huỷ yêu cầu duyệt giá dòng này?', { d: 'Dòng về giá cũ.', ok: 'Huỷ yêu cầu', no: 'Chờ duyệt tiếp' })) return; const r = l.req; pend.delete(r.id); void api.post('mm/req/' + r.id, { a: 'huy' }).catch(() => {}); pos.lineAny(l.key, (y) => { y.req = undefined; y.override = r.old; y.approved = false; }); },
  };

  const cw = useCartW();
  return (
    <div className="flex flex-col h-dvh">
        {!tab.on && tab.live && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-labelledby="tl-t" data-testid="tab-lock">
          <div className="w-full max-w-md rounded-xl bg-surface border border-line p-4 flex flex-col gap-3 shadow-[var(--sh-lg)]">
            <b id="tl-t" className="text-[15px]">Giỏ hàng đang dùng ở tab khác</b>
            <p className="m-0 text-[13px]">Máy này đang mở Bán hàng ở một tab khác. Tab này tạm dừng để giỏ không bị lệch (bill đã thanh toán ở tab kia hiện lại).</p>
            <p className="m-0 text-[12px] text-muted">Bấm nút dưới: tab này nạp giỏ mới nhất và dùng tiếp; tab kia sẽ tạm dừng.</p>
            <button className="btn pri min-h-11" autoFocus data-testid="tab-take" onClick={() => void pos.retakeBills()}>Dùng giỏ ở tab này</button>
          </div></div>}
        <TopBar onDocs={() => setDlg({ k: 'docs' })} onDebt={() => setDlg({ k: 'debt' })} onMenu={() => setDrawer(true)} onDelBill={delBill} onPur={() => setDlg({ k: 'pur' })} onHist={() => setDlg({ k: 'hist' })} onCash={() => setDlg({ k: 'cash' })} onRem={() => setDlg({ k: 'rem' })} onMm={() => setDlg({ k: 'mm' })}
          onCopy={(i) => { pos.goBill(i); if (pos.bills[i].lines.length) setDlg({ k: 'copy' }); }} />
        <main style={cw.style} className={`flex-1 min-h-0 grid ${offBar && !vkb ? 'pb-[112px]' : 'pb-14'} lg:pb-0 ${b.ret ? (b.ret.min ? 'lg:grid-cols-[minmax(0,1fr)_36px_var(--cw)]' : 'lg:grid-cols-[minmax(0,1fr)_250px_var(--cw)]') : 'lg:grid-cols-[minmax(0,1fr)_var(--cw)]'}`}>
          <ProductPanel ref={search} cat={cat} onTap={tap} onMulti={(pid, q, pre) => setDlg({ k: 'var', pid, q, pre })} onCut={(pid, key) => setDlg({ k: 'cut', pid, key })} onNego={nego} onAmt={(pid, el, inp) => setAmt(amt?.pid === pid && !inp ? null : { pid, at: el.getBoundingClientRect(), inp })} onInfo={(pid, vid, focus) => setDlg({ k: 'info', pid, vid, focus })} onAk={(pid) => ak(pid)} onNew={(name) => setDlg({ k: 'new', name })} onAdhoc={(name) => setDlg({ k: 'adhoc', name })} onGo={goIn}
            onQuick={quick} undo={undo?.bill === b.id ? undo : null} onUndo={undoAdd} onHist={histAdd} onSup={(i) => setDlg({ k: 'sup', mode: 'hist', focus: i })}
            onPrl={() => setDlg({ k: 'prl' })} onTpl={() => setDlg({ k: 'tpl' })} onCm={() => setDlg({ k: 'cm' })} onPin={(pid) => setDlg({ k: 'pinset', pid })} onLine={(pid) => setDlg({ k: 'var', pid, all: true })} />
          {b.ret && <RetDrawer onEdit={retEdit} />}
          {cartOpen && <div className="lg:hidden fixed inset-0 z-30 bg-black/35" onClick={() => setCartOpen(false)} />}
          <aside aria-label="Giỏ hàng"
            className={`relative flex flex-col min-h-0 bg-surface max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:top-[8dvh] max-lg:z-[31] max-lg:rounded-t-xl max-lg:border-t max-lg:border-line max-lg:shadow-[var(--sh-lg)] ${cartOpen ? '' : 'max-lg:hidden'}`}>
            {cw.sep}
            <Cart {...handlers} onClose={() => setCartOpen(false)} />
          </aside>
        </main>

        {/* POS-18 ("duyệt code thẳng" 2026-12-16): thanh dưới < 1024px = Giỏ · Khách · Giao · Thêm · THANH TOÁN + tổng — làm việc hay dùng không phải mở giỏ trước.
            Nút ô 44px (chạm), chữ nhỏ dưới biểu tượng như hàng nút cuối giỏ; tên nhãn / title khác nút trong giỏ để không trùng bộ chọn. */}
        {(() => { const ico = 'btn ghost !h-12 !w-11 min-[400px]:!w-12 flex-none flex-col !gap-0.5 !px-0 text-[10.5px]', walkC = b.cust.type === 'walk', g = Math.abs(botOf(t.grand)),
          lbl = !b.ret ? 'THANH TOÁN' : t.grand >= 0 ? 'KHÁCH BÙ THÊM' : 'HOÀN KHÁCH';
          return <>{offBar && !vkb && <div className="lg:hidden fixed inset-x-0 bottom-14 z-20 h-14 px-2 py-1.5 bg-surface border-t border-line" data-testid="off-bar"><OffChip bar /></div>}<div className={`lg:hidden fixed inset-x-0 bottom-0 z-20 ${vkb ? 'hidden' : 'flex'} items-center gap-1 h-14 px-2 bg-surface border-t border-line`} data-testid="m-bot">
            <button className={ico} onClick={() => setCartOpen(true)} aria-label="Xem giỏ" title={`Xem giỏ · ${b.lines.length} dòng`} data-testid="m-bar"><ShoppingCart /><span className="num">Giỏ {b.lines.length}</span></button>
            <button className={`${ico} ${walkC ? '' : 'on'}`} onClick={handlers.onCust} aria-label={walkC ? 'Khách: chọn' : `Khách: ${b.cust.name} · đổi`} data-testid="m-cust">
              {walkC ? <UserSearch /> : <UserCheck />}<span className="block w-full truncate px-0.5">{walkC ? 'Khách' : b.cust.name}</span></button>
            <button className={`${ico} ${b.delivery.on ? 'on' : ''}`} onClick={handlers.onShip} aria-pressed={b.delivery.on} aria-label="Giao hàng" data-testid="m-ship"><Truck /><span>{b.delivery.on ? 'Giao ✓' : 'Giao'}</span></button>
            <MoreDrop h={handlers} testid="m-more" className={ico} />
            <button className="btn pri flex-1 min-w-0 !h-12 !px-2 flex-col items-end justify-center !gap-0 leading-tight" disabled={!b.lines.length && !b.ret} onClick={pay}
              aria-label={`${lbl[0] + lbl.slice(1).toLowerCase()} ${fmt(g)}đ`} data-testid="m-pay">{/* chưa thanh toán được: vẫn bấm được → mở giỏ + khung lý do (pay) */}
              <span className="text-[11px] whitespace-nowrap">{lbl}</span><b className="num text-[17px] max-[359px]:text-[15px] font-extrabold max-w-full truncate">{fmt(g)}đ</b></button>
          </div></>; })()}

        <Drawer open={drawer} onClose={() => setDrawer(false)} />

        <VonBox />{/* OFF-2 */}
        {dlg?.k === 'go' && <GoModal name0={dlg.name} price0={dlg.price ?? null} qty0={dlg.qty} onClose={close} />}
        {dlg?.k === 'adhoc' && <SvcPick q0={dlg.name} me={store.user} onClose={close} />}
        {dlg?.k === 'cust' && <CustomerModal tab={dlg.tab} onClose={close} onNew={(pre) => setDlg({ k: 'newc', pre })} />}
        {dlg?.k === 'newc' && <CustNewModal pre={dlg.pre} onClose={close} />}
        {dlg?.k === 'debt' && <DebtModal cid={dlg.cid} onClose={close} />}
        {dlg?.k === 'note' && <BillNoteModal onClose={close} />}
        {dlg?.k === 'line' && <LineNoteModal lineKey={dlg.key} onClose={close} />}
        {dlg?.k === 'km' && <KmModal lineKey={dlg.key} onClose={close} />}
        {dlg?.k === 'sn' && (() => { const l = pos.bill.lines.find((x) => x.key === dlg.key); return l && <SnModal pid={l.pid} name={fullName(l)} qty={l.qty} init={l.bh}
          others={pos.bill.lines.filter((x) => x.key !== l.key).flatMap((x) => x.bh?.sn ?? [])} onSave={(v) => pos.setLineBh(l.key, v)} onClose={close} />; })()}
        {dlg?.k === 'var' && <VariantModal pid={dlg.pid} pre={dlg.pre} q={dlg.q} all={dlg.all} onClose={close} onPrl={(line, ph) => setDlg({ k: 'prl', line, ph })} />}
        {dlg?.k === 'del' && <DelBillModal bill={pos.bills[dlg.i]} onOk={() => { sdDropped(pos.bills[dlg.i]); pos.delBill(dlg.i); pos.toast(`Đã xoá B${pos.bills[dlg.i].no}${pos.bills[dlg.i].sd ? ` · đơn soạn đã trả về ${pos.bills[dlg.i].sd!.user}` : ''}`); }} onClose={close} />}
        {dlg?.k === 'sup' && <SupModal key={dlg.mode} mode={dlg.mode} focus={dlg.focus} onClose={close} onCut={(pid, qty) => setDlg({ k: 'cut', pid, qty })} onMode={(mode) => setDlg({ k: 'sup', mode, focus: 0 })} />}
        {dlg?.k === 'mm' && <MmModal onClose={close} />}
        {dlg?.k === 'send' && <SendModal onClose={close} />}
        {dlg?.k === 'sdback' && pos.bill.sd && <BackModal id={pos.bill.sd.id} who={pos.bill.sd.user} onClose={close} />}
        {dlg?.k === 'sc' && <ScNew onClose={close} />}
        {dlg?.k === 'hold' && <HoldModal onClose={close} onNew={() => setDlg({ k: 'sc' })} />}
        {dlg?.k === 'rem' && <RemModal onClose={close} onInfo={(pid) => setDlg({ k: 'info', pid })} onPur={(init) => setDlg({ k: 'pur', init })} />}
        {dlg?.k === 'copy' && <CopyModal onClose={close} />}
        {dlg?.k === 'pick' && <PickModal onClose={close} />}
        {dlg?.k === 'tmp' && <TmpModal onClose={close} />}
        {dlg?.k === 'tpl' && <TplModal onClose={close} />}
        {dlg?.k === 'cm' && <CmModal pid0={dlg.pid} vid0={dlg.vid} onClose={close} />}{/* CM-1 */}
        {dlg?.k === 'tsave' && <TplSaveModal onClose={close} />}
        {dlg?.k === 'pinset' && <PinSetModal pid={dlg.pid} onClose={close} />}
        {amt && <AmtPop key={amt.pid + (amt.inp ? ':i' : '')} pid={amt.pid} at={amt.at} pre={amt.pre} inp={amt.inp} onClose={closeAmt} />}
        {dlg?.k === 'cut' && <CutModal key={dlg.pid + (dlg.key ?? 'new')} pid={dlg.pid} lineKey={dlg.key} qty0={dlg.qty} onClose={close} onMore={() => setDlg({ k: 'cut', pid: dlg.pid })} askPin={pos.askPin} />}
        {dlg?.k === 'neg' && <NegModal pid={dlg.pid} onClose={close} onApply={setPrice} />}
        {dlg?.k === 'ship' && <ShipModal onClose={close} onPay={pay} />}
        {dlg?.k === 'pur' && <PurModal init={dlg.init} onClose={close} />}
        {dlg?.k === 'docs' && <DocsModal onClose={close} />}
        {dlg?.k === 'coc' && <CloseOrderModal no={dlg.no} onClose={close} />}
        <BglHost /><LayHost /><VeHost /><LeaveHost />{/* BGL-1 giá theo báo giá */}
        {dlg?.k === 'ak' && <AkModal pid={dlg.pid} name={byId(dlg.pid).name} onClose={close} onAdd={(p, v) => { if (v || !p.variants) { if (v) pos.addLine(p.id, v, p.saleUnit, 1); else tap(p); pos.toast('Đã thêm ' + p.name); } else tap(p); }} />}
        {dlg?.k === 'info' && <InfoModal key={dlg.pid} pid={dlg.pid} vid0={dlg.vid} focus={dlg.focus} q0={dlg.q} onClose={close} onAdd={(p, vid) => (vid ? pos.addLine(p.id, vid, p.saleUnit, 1) : tap(p))} onNeed={(pid, vid) => setDlg({ k: 'cm', pid, vid })} />}
        <CmpTray group={groupOf(pos.bill)} onAdd={(p, vid) => { if (vid) pos.addLine(p.id, vid, p.saleUnit, 1); else tap(p); pos.toast('Đã thêm ' + p.name); }} />{/* TS-1 khay so sánh */}
        {dlg?.k === 'new' && <NewItemModal name0={dlg.name} onClose={close} onAdded={(p, add) => add && tap(p)} onLoai={(p, k) => pos.addLine(p.id, k, p.saleUnit, 1)} />}
        {dlg?.k === 'hist' && <HistModal q0={dlg.q} onClose={close} onRet={(h, pre) => setDlg({ k: 'ret', h, pre })} />}
        {dlg?.k === 'card' && <CustCard onClose={close} onCust={() => setDlg({ k: 'cust' })} onDebt={(cid) => setDlg({ k: 'debt', cid })} onHist={(no) => setDlg({ k: 'hist', q: no })} />}
        {dlg?.k === 'ret' && <RetModal h={dlg.h} pg={dlg.pg} pre={dlg.pre} edit={dlg.edit ? b.ret : undefined} onClose={() => (dlg.edit || dlg.pg ? close() : setDlg({ k: 'hist' }))} onDone={close} />}
        {dlg?.k === 'cash' && <CashModal onClose={close} />}
        {dlg?.k === 'refund' && <RefundModal onClose={close} onDone={refundDone} />}
        {dlg?.k === 'prl' && <PriceListModal line={dlg.line} ph={dlg.ph} onClose={close} />}
        {dlg?.k === 'chk' && <ChkModal onClose={close} onPay={() => setDlg({ k: 'pay' })} onPick={() => setDlg({ k: 'pick' })} onLater={(now) => setDlg({ k: 'later', now0: now })} />}
        {dlg?.k === 'later' && <LaterModal now0={dlg.now0} onClose={close} onLay={() => { close(); payLay(); }} onSplit={(x) => setDlg({ k: 'split', init: x })} />}
        {dlg?.k === 'split' && <SplitPay init={dlg.init} onClose={close} onDone={(cl) => (cl ? close() : setDlg({ k: 'pay' }))} />}
        {dlg?.k === 'pay' && <PayModal key={b.id} onClose={close} askPin={pos.askPin} onDone={(r) => { close(); if (r.tam) { setOffR(r); pos.finishBill(); return; } setReceipt(r); if (r.saved) done(r, true); }} />}
        {ask && askL && !autoMk && !dlg && !amt && !receipt && <CbAskModal key={ask.key + ask.kind + ask.n} a={ask} l={askL}
          onYes={() => pos.lineAny(ask.key, (y) => { if (ask.kind === 'mk') y.mk = ask.n; else if (ask.kind === 'mkk') y.mkk = { id: ask.id, n: ask.n }; else y.rb = { id: ask.id, n: (y.rb?.n ?? 0) + ask.n }; })}
          onNo={() => pos.lineAny(ask.key, (y) => { y.cbNo = ask.kind + ':' + y.qty; })} />}
        {pos.restored && !dlg && <DrfModal info={pos.restored} onClose={() => pos.setRestored(null)} />}
        {offR && <OffDone r={offR} toast={pos.toast} onNew={() => { setOffR(null); pos.toast('Bill mới'); }} />}
        {receipt && <ReceiptModal r={receipt} onNew={() => (receipt.saved ? (setReceipt(null), pos.toast('Bill mới')) : done(receipt))} />}
      </div>
  );
}

