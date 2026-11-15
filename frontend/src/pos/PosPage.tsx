import { ChevronUp } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { byId, store } from '../data/mock';
import { apvOk, botOf, calc, fmt, groupOf, totals, unitOf } from '../lib/pricing';
import { norm, qtyQ } from '../lib/search';
import { openAsk } from '../lib/ask';
import { fullName, specMatch } from '../lib/variant';
import type { Invoice, Line, Product } from '../lib/types';
import { Cart } from './Cart';
import { PickModal, TmpModal } from './PrePrint';
import { CutModal } from './CutModal';
import { AmtPop } from './AmtPop';
import { hasAmt, parseQty } from '../lib/small';
import { NegModal } from './NegModal';
import { ShipModal } from './ShipModal';
import { PayModal, ReceiptModal, saleBody, saleErr, type Receipt } from './PayModal';
import { api, MOCK } from '../lib/api';
import { pend } from '../lib/mm';
import { BackModal, MmModal, sdDropped, SendModal } from './Mm';
import { post } from '../lib/sync';
import { SvcPick } from './SvcPick';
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
import { ProductPanel, useCatalog, type Undo } from './ProductPanel';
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
import { printAll, pvOn } from './prdocs';
import { RemModal } from './RemModal';
import { CopyModal, TplModal, TplSaveModal } from './TplModal';
import { PinSetModal } from './PinSetModal';
import { CbAskModal } from './CbAskModal';
import { cbAsk, mkFix, rbFix } from '../lib/combo';
import { ScNew } from '../svc/ScNew';
import { HoldModal } from './HoldModal';

type Dialog =
  | { k: 'cust'; tab?: 'cust' | 'buyer' | 'ref' } | { k: 'adhoc'; name?: string } | { k: 'newc' } | { k: 'debt'; cid?: string } | { k: 'note' } | { k: 'line'; key: number } | { k: 'var'; pid: string; pre?: number; q?: string; all?: boolean } | { k: 'del'; i: number } | { k: 'sup'; mode: 'cart' | 'hist'; focus: number }
  | { k: 'cut'; pid: string; key?: number; qty?: number } | { k: 'neg'; pid: string } | { k: 'ship' }
  | { k: 'pay' } | { k: 'pur'; init?: PurInit } | { k: 'docs' } | { k: 'coc'; no: string } | { k: 'prl'; line?: string; ph?: string } | { k: 'info'; pid: string; vid?: string | null; focus?: 'stock'; q?: string } | { k: 'ak'; pid: string } | { k: 'new'; name?: string } | { k: 'hist'; q?: string } | { k: 'card' } | { k: 'ret'; h: Invoice; edit?: boolean; pg?: string } | { k: 'refund' } | { k: 'cash' }
  | { k: 'rem' } | { k: 'mm' } | { k: 'send' } | { k: 'sdback' } | { k: 'copy' } | { k: 'tpl' } | { k: 'tsave' } | { k: 'pinset'; pid: string } | { k: 'pick' } | { k: 'tmp' } | { k: 'sc' } | { k: 'hold' };

export function PosPage() {
  const pos = usePos(), qc = useQueryClient();
  const cat = useCatalog();
  const [dlg, setDlg] = useState<Dialog | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [cartOpen, setCartOpen] = useState(false); /* < 1024px: giỏ là bottom-sheet */
  const search = useRef<HTMLInputElement>(null);
  const b = pos.bill, t = totals(b), close = () => setDlg(null);

  const guard = pos.guard;
  /* HH-5a: câu hỏi Đóng thêm / Rã bộ khi giỏ đổi (mọi cách thêm hàng); bớt SL bộ thì tự bớt phần đóng thêm */
  const ask = cbAsk(b.lines), askL = ask && b.lines.find((l) => l.key === ask.key);
  useEffect(() => { for (const l of b.lines) {
    const f = mkFix(b.lines, l); if (f !== l.mk) pos.lineAny(l.key, (y) => { y.mk = f || undefined; });
    const r = rbFix(b.lines, l); if (l.rb && r !== l.rb.n) pos.lineAny(l.key, (y) => { y.rb = r ? { id: l.rb!.id, n: r } : undefined; }); /* LT-1C1 */
  } }, [b.lines]); // eslint-disable-line react-hooks/exhaustive-deps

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
    if (Math.round(auto.total / l.qty) === Math.round(v)) { pos.setOverride(l.key, null); return; }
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
  useEffect(() => { const f = () => { const m = /[?&]sc=(new|hold)/.exec(location.hash); if (m) { history.replaceState(null, '', '#/'); setDlg({ k: m[1] === 'new' ? 'sc' : 'hold' }); } }; f(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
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
  const [amt, setAmt] = useState<{ pid: string; at?: DOMRect; pre?: string } | null>(null);
  const closeAmt = () => { setAmt(null); search.current?.focus(); };
  const quick = (p: Product, qty: number, unitTxt: string, code: string) => {
    let unit = p.saleUnit;
    if (unitTxt) {
      const u = p.units.find((x) => norm(x.n) === norm(unitTxt));
      /* UOM-06: không phải đơn vị của hàng thì thử chữ đo (200g*pu, 1 xị*xăng, 3 tấc*ống dẻo); sơn đong lẻ mở khung, điền sẵn lượng */
      const sm = u ? null : parseQty(p, `${qty} ${unitTxt}`);
      if (sm && sm.err === undefined && hasAmt(p)) {
        if (p.pour) { setAmt({ pid: p.id, pre: `${String(qty).replace('.', ',')} ${unitTxt}` }); return true; }
        if (pos.addSmall(p.id, `${String(qty).replace('.', ',')} ${unitTxt}`)) setUndo(null);
        return true;
      }
      if (sm?.err && /tính theo/.test(sm.err)) { pos.toast(sm.err); return false; }
      if (!u) { pos.toast(`${p.name} không có đơn vị "${unitTxt}" (có: ${p.units.map((x) => x.n).join(', ')})`); return false; }
      unit = u.n;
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
    if (why.length) pos.toast('Chưa thanh toán được: ' + why.join(' · ')); else setDlg({ k: 'pay' });
  };
  const delBill = (i: number) => (pos.bills[i].lines.length || pos.bills[i].ret ? setDlg({ k: 'del', i }) : (sdDropped(pos.bills[i]), pos.delBill(i)));
  /* P10 + P21: hoàn tất → ghi HĐ vào sổ (khách đưa, mệnh giá, tiền thối); P22 bill đổi hàng → phiếu trả DT-… gắn HĐ mới */
  const payTxt = (p: Receipt['pay']) => [...([['cash', 'Tiền mặt'], ['ck', 'CK'], ['card', 'Thẻ'], ['salary', 'Trừ lương'], ['debt', 'Ghi nợ']] as const).filter(([k]) => p[k] > 0).map(([k, n]) => `${n} ${fmt(p[k])}`),
    ...((p as typeof p & { cod?: number }).cod ? [`COD ${fmt((p as typeof p & { cod?: number }).cod!)}`] : [])].join(' · ') || '—';
  const record = (x: typeof b, no: string, pay: string, given: Invoice['given'], t?: Invoice['t'], more: Partial<Invoice> = {}) => pos.record({ ...more,
    no, cid: x.cust.id, name: x.cust.type === 'walk' ? (x.walkName ? 'Khách mua nhanh: ' + x.walkName : 'Khách mua nhanh') : x.cust.name, group: groupOf(x), pay, note: x.note || undefined, ret: x.ret?.hd,
    lines: x.lines.map((l) => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, total: calc(l, groupOf(x)).total })), given, t,
  });
  /* bước 7a: HĐ đã lưu máy chủ thì ghi sổ + đóng bill ngay khi lưu xong (tải lại trang không bán lại lần hai); hộp hoá đơn chỉ còn để xem / in */
  const done = (r: Receipt, view = false) => {
    const dt = r.bill.ret ? pos.retApply(r.bill.ret, 'khách bù ' + fmt(r.need), totals(r.bill).grand + r.bill.ret.total, r.retNo) : '';
    { const x = totals(r.bill); record(r.bill, r.no, payTxt(r.pay), r.pay.cash ? { cash: r.pay.cash, notes: r.notes, change: Math.max(0, r.change) } : null,
      { sub: x.sub, disc: x.disc, pts: x.pts, fee: x.fee, dep: x.dep, depNo: r.bill.src?.no, ret: x.ret, bot: -r.diff, total: r.need },
      { pays: r.pay, pr: !pvOn(), ...(r.bill.cust.type === 'walk' && r.bill.walkPhone.trim() ? { wnm: r.bill.walkName, wph: r.bill.walkPhone.trim() } : {}) }); }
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
    if (r.ship) pos.toast(`${t0} · ${r.bill.pg ? 'Đã cập nhật' : 'Đã lập'} phiếu giao ${r.ship}`, { label: 'Mở phiếu', ms: 10000, fn: () => { location.hash = '#/giao-nhan?pg=' + r.ship; } }); /* GP-3 */
    else pos.toast(t0);
  };
  /* P22 đổi hàng mà hàng mới ít hơn hàng trả: cửa hàng hoàn chênh (tiền mặt / CK / trừ nợ). Bản thật: máy chủ lập HĐ + phiếu trả */
  const refundDone = async (how: string) => {
    let hd = String(Date.now()).slice(-8), srv: string | undefined;
    if (!MOCK) {
      try {
        const res = await post<{ no: string; ret?: string }>('sales/invoices', saleBody(b, `${b.id}-${b.no}-r${Date.now().toString(36)}`, t.grand, { cash: 0, ck: 0, card: 0, salary: 0, debt: 0 }, { refundHow: how }, pos.cutPlans()));
        pos.cutLoad();
        hd = res.no; srv = res.ret;
      } catch (e) { pos.toast('Chưa lưu được: ' + saleErr(e, () => {})); return; }
    }
    const no = pos.retApply(b.ret!, how, t.grand + t.ret, srv);
    if (b.lines.length || srv) record(b, hd, `Đổi hàng ${no} · hoàn khách ${fmt(-t.grand)} (${how.toLowerCase()})`, null);
    close(); pos.delBill(pos.cur); pos.toast(`Phiếu ${no} · hoàn khách ${fmt(-t.grand)}đ (${how.toLowerCase()})`);
  };
  const retEdit = () => { const h = pos.hist.find((x) => x.no === b.ret?.hd); if (h) setDlg({ k: 'ret', h, edit: true }); };

  /* phím tắt (pages/pos.md): F2 tìm · F3 giữ xem vốn · F4 khách · F6 nhóm giá · F7 giữ bill · F8 giao · F9 thanh toán · Alt+P · Alt+1..9 */
  const alt: Record<string, () => void> = {
    o: () => setDlg({ k: 'hist' }), t: () => setDlg({ k: 'cash' }), d: () => setDlg({ k: 'debt' }), q: () => setDlg({ k: 'docs' }), n: () => setDlg({ k: 'pur' }),
    j: () => setDlg({ k: 'rem' }), w: () => setDlg({ k: 'mm' }), b: () => setDlg({ k: 'prl' }), k: () => setDlg({ k: 'tpl' }), s: () => supCart(), z: () => setDlg({ k: 'hold' }) /* GY-C1 · DV-7B */,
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
  const ak = (pid: string) => { if (kemOf(pid, true).length) setDlg({ k: 'ak', pid }); else pos.toast(byId(pid).name + ': chưa có hàng đi kèm'); };
  keys.current = (e) => {
    const k = e.key;
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^[a-z]$/i.test(k) && (e.defaultPrevented || keyBtn((e.shiftKey ? 'S' : '') + k.toLowerCase()))) return;
    if (k === 'F3') { e.preventDefault(); if (!e.repeat && pos.canSeeCost) pos.setCostHold(true); return; }
    if (e.altKey && k.toLowerCase() === 'v') { e.preventDefault(); pos.toggleCC(); return; }
    if (document.querySelector('[data-modal]') || receipt) return;
    const ctrl = e.ctrlKey || e.metaKey;
    /* KBD-09: Ctrl+S ở POS = giữ bill · KBD-01: Ctrl+Z hoàn tác lần thêm hàng (không giành Ctrl+Z khi đang gõ dở trong ô) */
    if (ctrl && k.toLowerCase() === 's') { e.preventDefault(); pos.holdBill(); return; }
    if (ctrl && k.toLowerCase() === 'z' && undo && !(typing() && (document.activeElement as HTMLInputElement).value)) { e.preventDefault(); undoAdd(); return; }
    if (e.altKey && k.toLowerCase() === 'h') { e.preventDefault(); toggleHist(); return; }
    if (e.altKey && k.toLowerCase() === 'r' && b.ret) { e.preventDefault(); pos.retFold(); return; } /* P22 đẩy ngăn kéo hàng trả ra / vào */
    /* U1 Alt+G: vào giỏ (↑↓ chọn dòng) · P16 Alt+I: hộp thông tin ô đang viền, chữ còn lại ở ô tìm thành bộ lọc loại ("ong 21 1.8" → lọc 21 1.8) */
    if (e.altKey && k.toLowerCase() === 'g') { e.preventDefault(); setCartOpen(true); setTimeout(() => document.getElementById('cart-lines')?.focus(), 30); return; }
    if (e.altKey && k.toLowerCase() === 'l') { const pid = document.querySelector<HTMLElement>('[data-pid][data-hl]')?.dataset.pid; if (pid) { e.preventDefault(); ak(pid); } return; } /* HH-7 hàng đi kèm của ô đang viền */
    if (e.altKey && k.toLowerCase() === 'i') {
      const pid = document.querySelector<HTMLElement>('[data-pid][data-hl]')?.dataset.pid; if (!pid) return; e.preventDefault(); const p = byId(pid);
      const nm = norm(p.name + ' ' + p.alias), rest = norm((qtyQ(cat.q) ?? { q: cat.q }).q).split(/\s+/).filter((t) => t && !nm.includes(t)).join(' ');
      setDlg({ k: 'info', pid: p.id, q: rest }); return;
    }
    const f: Record<string, () => void> = {
      F2: () => search.current?.focus(), F4: () => setDlg(e.shiftKey && b.cust.type !== 'walk' ? { k: 'card' } : { k: 'cust' }), F6: pos.cycleGroup, F7: pos.holdBill,
      F8: () => setDlg({ k: 'ship' }), F9: pay, F10: () => setDlg({ k: 'adhoc' }), /* DV-12C3 Thêm công */
    };
    if (f[k]) { e.preventDefault(); f[k](); }
    else if (k === '/' && !typing()) { e.preventDefault(); search.current?.focus(); }
    else if (e.altKey && k.toLowerCase() === 'p') { e.preventDefault(); if (!b.lines.length) pos.toast('Giỏ rỗng, chưa có gì để in'); else setDlg({ k: e.shiftKey ? 'pick' : 'tmp' }); } /* In tạm Alt+P · In soạn Alt+Shift+P */
    /* điện thoại: nút thanh trên nằm trong menu (ẩn) nên phím Alt vẫn phải chạy; Alt+S khi không có nút hiện */
    else if (e.altKey && !ctrl && alt[k.toLowerCase()] && !document.querySelector(`[data-k="${k.toLowerCase()}"]:not([disabled])`)?.getClientRects().length) { e.preventDefault(); alt[k.toLowerCase()](); }
    else if (e.altKey && /^[1-9]$/.test(k) && pos.bills[+k - 1]) { e.preventDefault(); pos.goBill(+k - 1); }
  };
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current(e);
    const up = (e: KeyboardEvent) => e.key === 'F3' && pos.setCostHold(false);
    document.addEventListener('keydown', down);
    document.addEventListener('keyup', up);
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up); };
  }, [pos.setCostHold]);

  usePageKeys([['F2 · /', 'Về ô tìm hàng', () => search.current?.focus()], ['SL*tên + Enter', 'Thêm hàng kèm số lượng (5*keo, 2 bịch*ốc, 3* + quét)'], ['↑ ↓ + Enter', 'Chọn ô đang viền trong kết quả tìm rồi thêm'],
    ['Ctrl+Z', 'Hoàn tác lần thêm gần nhất'], ['F3 (giữ)', 'Xem vốn / lãi'], ['F4', 'Chọn khách', () => setDlg({ k: 'cust' })], ['F6', 'Đổi nhóm giá'], ['F7 · Ctrl+S', 'Giữ bill', pos.holdBill], ['F8', 'Giao hàng', () => setDlg({ k: 'ship' })], ['F9', 'Thanh toán', pay], ['F10', 'Thêm công (dịch vụ)', () => setDlg({ k: 'adhoc' })],
    ['Ctrl+K', 'Ô lệnh: gõ tên việc là mở'], ['Alt+J', 'Việc cần làm: ↑↓ · Enter nút chính · Space chi tiết · L để sau'], ['Chuột phải / chạm giữ ô hàng', 'Thông tin · thương lượng · ghim · bớt 1'], ['Chuột phải tab bill', 'Sao chép giỏ'],
    ['Alt+1..9', 'Chuyển bill'], ['Alt+H', 'Bật/tắt tab khách từng mua', toggleHist], ['Alt+C', 'Ghi khách hỏi · hàng chưa có (ô tìm có chữ: chữ gõ điền sẵn)', () => openAsk({ kind: 't', name: (qtyQ(cat.q) ?? { q: cat.q }).q.trim() })],
    ['Alt+G', 'Vào giỏ (↑↓ chọn dòng)', () => { setCartOpen(true); setTimeout(() => document.getElementById('cart-lines')?.focus(), 30); }], ['Alt+I', 'Hộp thông tin của ô đang viền'], ['Alt+V', 'Vốn: mã chữ ↔ số'], ['Alt+R', 'Đổi hàng: mở / gập ngăn hàng trả'], ['Alt+S', 'Hỗ trợ giá (một bảng: giỏ hiện tại · khách từng mua; Alt+C / Alt+H đổi)'], ['Alt+K', 'Giỏ mẫu'], ['Alt+P', 'In bill tạm', () => (b.lines.length ? setDlg({ k: 'tmp' }) : pos.toast('Giỏ rỗng, chưa có gì để in'))], ['Alt+Shift+P', 'In phiếu soạn (không giá) trước khi thu tiền'],
    ['Alt+N', 'Nhập hàng'], ['Alt+Q', 'Báo giá · Đơn đặt'], ['Alt+D', 'Thu nợ'], ['Alt+B', 'Bảng giá theo dòng hàng (so các hãng)'],
    ['Alt+X', 'Popup chọn loại (hàng 2 thuộc tính): Danh sách ↔ Ma trận']]);

  /* S1: lệnh của POS trong ô Ctrl+K (cùng hành động với nút trên màn) */
  usePageCmds([['Việc cần làm · duyệt', 'Alt+J', alt.j], ['Hoá đơn · đổi / trả', 'Alt+O', alt.o], ['Thu / Chi ngoài bill', 'Alt+T', alt.t], ['Thu nợ', 'Alt+D', alt.d],
    ['Báo giá · Đơn đặt', 'Alt+Q', alt.q], ['Nhập hàng từ NCC', 'Alt+N', alt.n], ['Bảng giá theo dòng hàng', 'Alt+B', alt.b], ['Giỏ mẫu', 'Alt+K', alt.k],
    ['Hàng mới', '', () => setDlg({ k: 'new' })], ['Ghi khách hỏi · hàng chưa có', 'Alt+C', () => openAsk({ kind: 't', name: (qtyQ(cat.q) ?? { q: cat.q }).q.trim() })], ['Chọn khách', 'F4', () => setDlg({ k: 'cust' })], ['Thanh toán', 'F9', pay], ['Giữ bill', 'F7', pos.holdBill], ['Bill mới', '', pos.newBill],
    ['Giao hàng', 'F8', () => setDlg({ k: 'ship' })], ['Lưu thành báo giá / đơn đặt', '', () => (b.lines.length ? pos.toQuote(b) : pos.toast('Giỏ trống'))],
    ['Sao chép giỏ', '', () => (b.lines.length ? setDlg({ k: 'copy' }) : pos.toast('Giỏ trống'))], ['Lưu giỏ mẫu', '', () => (b.lines.length ? setDlg({ k: 'tsave' }) : pos.toast('Giỏ trống'))],
    ['Hỗ trợ giá', 'Alt+S', alt.s], ['Vào giỏ (chọn dòng bằng phím)', 'Alt+G', () => { setCartOpen(true); setTimeout(() => document.getElementById('cart-lines')?.focus(), 30); }],
    ...(pos.canCost ? [['Xem vốn / lãi', 'giữ F3', pos.toggleCost] as Cmd] : []),
  ] as Cmd[]);

  const handlers = {
    onCust: () => setDlg({ k: 'cust' }), onRole: (tab: 'buyer' | 'ref') => setDlg({ k: 'cust', tab }), onCard: () => setDlg({ k: 'card' }), onDebt: (cid: string) => setDlg({ k: 'debt', cid }), onNote: () => setDlg({ k: 'note' }), onLineNote: (l: Line) => setDlg({ k: 'line', key: l.key }),
    onEditLines: (pid: string) => setDlg({ k: 'var', pid }), onCut: (pid: string, key?: number) => setDlg({ k: 'cut', pid, key }), onShip: () => setDlg({ k: 'ship' }), onPrice: setPrice, onPay: pay, onSup: supCart,
    onApprove: (l: Line) => { const v = Math.round(calc(l, groupOf(b)).total / l.qty); guard(`Duyệt bán dưới giá sàn: ${byId(l.pid).name} ${fmt(v)}đ/${l.unit}.`, (tok, by) => pos.approve(l.key, tok, v, by), { line: { key: l.key, pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, v, old: l.override } }, 'gia_san'); },
    onInfo: (pid: string, vid: string | null, focus?: 'stock') => setDlg({ k: 'info', pid, vid, focus }), onAk: (pid: string) => ak(pid), onEsc: () => search.current?.focus(), onRetEdit: () => retEdit(),
    onCopy: () => setDlg({ k: 'copy' }), onTplSave: () => setDlg({ k: 'tsave' }), onPick: () => setDlg({ k: 'pick' }), onTmp: () => setDlg({ k: 'tmp' }), onSend: () => setDlg({ k: 'send' }), onSdBack: () => setDlg({ k: 'sdback' }),
    onReqCancel: (l: Line) => { if (!l.req || !confirm('Huỷ yêu cầu duyệt giá dòng này? Dòng về giá cũ.')) return; const r = l.req; pend.delete(r.id); void api.post('mm/req/' + r.id, { a: 'huy' }).catch(() => {}); pos.lineAny(l.key, (y) => { y.req = undefined; y.override = r.old; y.approved = false; }); },
  };

  const cw = useCartW();
  return (
    <div className="flex flex-col h-dvh">
        <TopBar onDocs={() => setDlg({ k: 'docs' })} onDebt={() => setDlg({ k: 'debt' })} onMenu={() => setDrawer(true)} onDelBill={delBill} onPur={() => setDlg({ k: 'pur' })} onHist={() => setDlg({ k: 'hist' })} onCash={() => setDlg({ k: 'cash' })} onRem={() => setDlg({ k: 'rem' })} onMm={() => setDlg({ k: 'mm' })}
          onCopy={(i) => { pos.goBill(i); if (pos.bills[i].lines.length) setDlg({ k: 'copy' }); }} />
        <main style={cw.style} className={`flex-1 min-h-0 grid pb-14 lg:pb-0 ${b.ret ? (b.ret.min ? 'lg:grid-cols-[minmax(0,1fr)_36px_var(--cw)]' : 'lg:grid-cols-[minmax(0,1fr)_250px_var(--cw)]') : 'lg:grid-cols-[minmax(0,1fr)_var(--cw)]'}`}>
          <ProductPanel ref={search} cat={cat} onTap={tap} onMulti={(pid, q, pre) => setDlg({ k: 'var', pid, q, pre })} onCut={(pid, key) => setDlg({ k: 'cut', pid, key })} onNego={nego} onAmt={(pid, el) => setAmt(amt?.pid === pid ? null : { pid, at: el.getBoundingClientRect() })} onInfo={(pid) => setDlg({ k: 'info', pid })} onAk={(pid) => ak(pid)} onNew={(name) => setDlg({ k: 'new', name })} onAdhoc={(name) => setDlg({ k: 'adhoc', name })}
            onQuick={quick} undo={undo?.bill === b.id ? undo : null} onUndo={undoAdd} onHist={histAdd} onSup={(i) => setDlg({ k: 'sup', mode: 'hist', focus: i })}
            onPrl={() => setDlg({ k: 'prl' })} onTpl={() => setDlg({ k: 'tpl' })} onPin={(pid) => setDlg({ k: 'pinset', pid })} onLine={(pid) => setDlg({ k: 'var', pid, all: true })} />
          {b.ret && <RetDrawer onEdit={retEdit} />}
          {cartOpen && <div className="lg:hidden fixed inset-0 z-30 bg-black/35" onClick={() => setCartOpen(false)} />}
          <aside aria-label="Giỏ hàng"
            className={`relative flex flex-col min-h-0 bg-surface max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:top-[8dvh] max-lg:z-[31] max-lg:rounded-t-xl max-lg:border-t max-lg:border-line max-lg:shadow-[var(--sh-lg)] ${cartOpen ? '' : 'max-lg:hidden'}`}>
            {cw.sep}
            <Cart {...handlers} onClose={() => setCartOpen(false)} />
          </aside>
        </main>

        {/* thanh tổng cố định đáy ở màn < 1024px */}
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-20 flex items-center gap-2 h-14 px-3 bg-surface border-t border-line">
          <button className="flex-1 min-w-0 text-left cursor-pointer" onClick={() => setCartOpen(true)} aria-label="Xem giỏ">
            <span className="block text-[11.5px] text-muted">Giỏ: {b.lines.length} dòng · {b.cust.name}</span>
            <b className="num text-[16px]">{b.ret && t.grand < 0 ? 'hoàn ' : ''}{fmt(Math.abs(botOf(t.grand)))}đ</b>
          </button>
          <button className="btn" onClick={() => setCartOpen(true)}><ChevronUp />Xem giỏ</button>
          <button className="btn pri" disabled={(!b.lines.length && !b.ret) || payBlock(b).length > 0} onClick={pay}>{b.ret && t.grand < 0 ? 'Hoàn khách' : 'Thanh toán'}</button>
        </div>

        <Drawer open={drawer} onClose={() => setDrawer(false)} />

        {dlg?.k === 'adhoc' && <SvcPick q0={dlg.name} me={store.user} onClose={close} />}
        {dlg?.k === 'cust' && <CustomerModal tab={dlg.tab} onClose={close} onNew={() => setDlg({ k: 'newc' })} />}
        {dlg?.k === 'newc' && <CustNewModal onClose={close} />}
        {dlg?.k === 'debt' && <DebtModal cid={dlg.cid} onClose={close} />}
        {dlg?.k === 'note' && <BillNoteModal onClose={close} />}
        {dlg?.k === 'line' && <LineNoteModal lineKey={dlg.key} onClose={close} />}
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
        {dlg?.k === 'tsave' && <TplSaveModal onClose={close} />}
        {dlg?.k === 'pinset' && <PinSetModal pid={dlg.pid} onClose={close} />}
        {amt && <AmtPop key={amt.pid} pid={amt.pid} at={amt.at} pre={amt.pre} onClose={closeAmt} />}
        {dlg?.k === 'cut' && <CutModal key={dlg.pid + (dlg.key ?? 'new')} pid={dlg.pid} lineKey={dlg.key} qty0={dlg.qty} onClose={close} onMore={() => setDlg({ k: 'cut', pid: dlg.pid })} askPin={pos.askPin} />}
        {dlg?.k === 'neg' && <NegModal pid={dlg.pid} onClose={close} onApply={setPrice} />}
        {dlg?.k === 'ship' && <ShipModal onClose={close} onPay={pay} />}
        {dlg?.k === 'pur' && <PurModal init={dlg.init} onClose={close} />}
        {dlg?.k === 'docs' && <DocsModal onClose={close} />}
        {dlg?.k === 'coc' && <CloseOrderModal no={dlg.no} onClose={close} />}
        {dlg?.k === 'ak' && <AkModal pid={dlg.pid} name={byId(dlg.pid).name} onClose={close} onAdd={(p, v) => { if (v || !p.variants) { if (v) pos.addLine(p.id, v, p.saleUnit, 1); else tap(p); pos.toast('Đã thêm ' + p.name); } else tap(p); }} />}
        {dlg?.k === 'info' && <InfoModal key={dlg.pid} pid={dlg.pid} vid0={dlg.vid} focus={dlg.focus} q0={dlg.q} onClose={close} onAdd={(p, vid) => (vid ? pos.addLine(p.id, vid, p.saleUnit, 1) : tap(p))} />}
        {dlg?.k === 'new' && <NewItemModal name0={dlg.name} onClose={close} onAdded={(p, add) => add && tap(p)} onLoai={(p, k) => pos.addLine(p.id, k, p.saleUnit, 1)} />}
        {dlg?.k === 'hist' && <HistModal q0={dlg.q} onClose={close} onRet={(h) => setDlg({ k: 'ret', h })} />}
        {dlg?.k === 'card' && <CustCard onClose={close} onCust={() => setDlg({ k: 'cust' })} onDebt={(cid) => setDlg({ k: 'debt', cid })} onHist={(no) => setDlg({ k: 'hist', q: no })} />}
        {dlg?.k === 'ret' && <RetModal h={dlg.h} pg={dlg.pg} edit={dlg.edit ? b.ret : undefined} onClose={() => (dlg.edit || dlg.pg ? close() : setDlg({ k: 'hist' }))} onDone={close} />}
        {dlg?.k === 'cash' && <CashModal onClose={close} />}
        {dlg?.k === 'refund' && <RefundModal onClose={close} onDone={refundDone} />}
        {dlg?.k === 'prl' && <PriceListModal line={dlg.line} ph={dlg.ph} onClose={close} />}
        {dlg?.k === 'pay' && <PayModal onClose={close} askPin={pos.askPin} onDone={(r) => { close(); setReceipt(r); if (r.saved) done(r, true); }} />}
        {ask && askL && !dlg && !amt && !receipt && <CbAskModal key={ask.key + ask.kind + ask.n} a={ask} l={askL}
          onYes={() => pos.lineAny(ask.key, (y) => { if (ask.kind === 'mk') y.mk = ask.n; else y.rb = { id: ask.id, n: (y.rb?.n ?? 0) + ask.n }; })}
          onNo={() => pos.lineAny(ask.key, (y) => { y.cbNo = ask.kind + ':' + y.qty; })} />}
        {pos.restored && !dlg && <DrfModal info={pos.restored} onClose={() => pos.setRestored(null)} />}
        {receipt && <ReceiptModal r={receipt} onNew={() => (receipt.saved ? (setReceipt(null), pos.toast('Bill mới')) : done(receipt))} />}
      </div>
  );
}

