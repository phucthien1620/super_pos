import type { Doc } from '../lib/docs';
import { nlNeed } from '../lib/pick';
import { mpSfx, noPin } from '../lib/small';
import { cf } from '../lib/cc';
import { ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { qrSvg, vietqr, type Bank } from '../lib/vietqr';
import { byId, pointRule, shop } from '../data/mock';
import { computePay, earnPoints, noDebt, type Inputs, type Method } from '../lib/payment';
import { billCost, botOf, botTargets, calc, fmt, groupOf, khLine, payerOf, ptsOf, totals } from '../lib/pricing';
import type { Bill, Customer, Product } from '../lib/types';
import { api, ApiErr, MOCK } from '../lib/api';
import { custApply, post } from '../lib/sync';
import { mm } from '../lib/mm';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { billDoc, docOpt, hasWar, payRows, printAll, printDoc, PRINTS, pvOn, qrDoc, reFoot } from './prdocs';
import { loadCfg, Sheet } from '../ui/Print';
import { payBlock, pickChanged, usePos } from './usePos';

const DEN = [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000];
const DOCS = [['bill', 'Bill khách'], ['pick', 'Phiếu soạn hàng (nội bộ)'], ['ship', 'Phiếu giao hàng'], ['war', 'Phiếu bảo hành']] as const;
type Size = 'K80' | 'A5' | 'A4';
const OPTS = [['oldDebt', 'Nợ cũ'], ['newDebt', 'Phát sinh bill này'], ['curDebt', 'Nợ hiện tại'], ['earn', 'Điểm tích bill này'], ['curPts', 'Điểm hiện tại']] as const;
type OptKey = (typeof OPTS)[number][0];

let invoiceSeq = 25100612;

export interface Receipt {
  no: string; bill: Bill; need: number; diff: number; pay: Inputs; change: number; earn: number; ptsUsed: number;
  opts: Record<OptKey, boolean>; docs: string;
  notes: Record<number, number>; given: boolean; /* P21: mệnh giá khách đưa (lưu cùng HĐ) · in "Khách đưa · Thối lại" */
  prints?: { k: keyof typeof PRINTS; size: Size; n: number }[]; /* bước 8 · L4: phiếu in sau thanh toán (theo P14) */
  ckWait?: boolean; /* P12: chuyển khoản chưa thấy tiền về → Việc cần làm › Chuyển khoản chờ */
  ship?: string; /* GP-3: số phiếu giao máy chủ vừa lập */
  qrDebt?: boolean; /* In QR trả nợ trên bill (có ghi nợ + có tài khoản nhận) */
  warl?: boolean; /* POS đợt 24/10 · C12: in dòng bảo hành trên bill (tắt: chỉ ghi "Kèm phiếu bảo hành") */
  retNo?: string; saved?: boolean; /* bước 7a: phiếu trả (đổi hàng) do máy chủ cấp · đã lưu máy chủ */
  cuts?: Record<number, string>; /* IN-6: cách cắt chụp lúc bấm hoàn tất (trước khi trừ đoạn) cho phiếu soạn in kèm */
}

/* bước 7a: hoá đơn gửi máy chủ (S1: máy chủ kiểm giá sàn, hạn mức, tổng tiền). refundHow: đổi hàng mà cửa hàng hoàn chênh */
export function saleBody(b: Bill, uid: string, need: number, pay: Inputs, extra: Record<string, unknown> = {}, cuts: Record<number, unknown> = {}) {
  const g = groupOf(b), t = totals(b);
  return {
    uid, cid: b.cust.id, walk: b.cust.type === 'walk' ? { name: b.walkName, phone: b.walkPhone } : {}, group: g, note: b.note, nship: !!(b.note && b.noteOpts.ship),
    lines: b.lines.map((l) => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, total: calc(l, g).total, kh: khLine(l, g), note: l.note, np: l.np, wty: l.wty, as: l.as ? l.as + mpSfx(byId(l.pid), l) : l.as, pour: l.pour, appr: l.appr, pk: l.pk || undefined, pka: l.pka, wm: l.wm, di: l.di, cut: cuts[l.key], mk: l.mk, rb: l.rb, who: l.who, ad: l.ad || undefined })),
    discount: b.discount, usePoints: b.usePoints, delivery: b.delivery, dep: t.dep, src: b.src ? { no: b.src.no, batch: b.src.batch } : null, sd: b.sd?.id,
    ret: b.ret && { hd: b.ret.hd, back: b.ret.back, reason: b.ret.reason, appr: b.ret.appr, rows: b.ret.rq.map((q, i) => ({ i, qty: q })).filter((x) => x.qty > 0).map((x, k) => ({ ...x, refund: b.ret!.rows[k].refund })) },
    need, pay, pg: b.pg, sc: b.sc, buyer: b.buyer?.id, ref: b.ref?.id, payer: b.buyer && b.payer === 'buyer' ? 'buyer' : undefined, ptsTo: b.ptsTo === 'other' ? 'other' : undefined, pick: b.nl, po: b.po?.trim() || undefined, ...extra,
  };
}
/* lỗi lưu hoá đơn: mã duyệt hết hạn / đã dùng → bỏ duyệt các dòng để quầy duyệt lại */
export function saleErr(e: unknown, unApprove: () => void) {
  if (e instanceof ApiErr && e.code === 'need_approval' && /giá sàn/.test(e.message)) unApprove();
  return e instanceof Error ? e.message : String(e);
}

/* P13 (DUYỆT WIREFRAME POS bán hàng): MỘT cột theo đúng thứ tự làm: cần thu → hình thức (nhớ theo khách, Alt+1…5) → khách đưa / QR / thẻ / nợ → THỐI LẠI
   → in (P14, một dòng) → lý do chưa hoàn tất (ngay trên nút) → HOÀN TẤT (Enter). "⇄ Trả kết hợp" (Alt+K) mới hiện đủ ô */
let walkPay: Method = 'cash';
export const codOf = (r: Receipt) => (r.pay as Receipt['pay'] & { cod?: number }).cod ?? 0; /* phần thu khi giao (COD) của bill đã lưu */
export const denTxt = (n: Record<number, number>) => Object.keys(n).map(Number).sort((a, b) => b - a).map((v) => `${n[v]}×${v >= 1000 ? fmt(v / 1000) + 'k' : fmt(v)}`).join(', ');
/* Thanh toán · QR: tài khoản nhận (Chủ khai ở Mẫu in › Thông tin cửa hàng), mặc định trước */
export const banks = (): Bank[] => shop.store?.banks ?? [];
const bankDef = () => Math.max(0, banks().findIndex((x) => x.def));
const roundUps = (need: number) => [...new Set([10000, 50000, 100000, 200000, 500000].map((x) => Math.ceil(need / x) * x).filter((v) => v > need))].slice(0, 4);

export function PayModal({ onClose, onDone, askPin }: { onClose: () => void; onDone: (r: Receipt) => void; askPin: (msg: string, ok: (tok?: string) => void) => void }) {
  const pos = usePos(), b = pos.bill, c = payerOf(b) /* KH-1C2 bên chịu nợ */, t = totals(b), cod = b.delivery.on && b.delivery.cod; /* Giao nhận: phần chưa trả = COD (thu khi giao) */
  useEffect(() => { /* FX-2: máy quầy khác có thể vừa đổi hạn mức / thu nợ → đọc lại khách từ máy chủ; lỗi mạng thì dùng số đang có (máy chủ vẫn kiểm khi lưu HĐ) */
    if (!MOCK && c.type !== 'walk') void api.get<Customer>('sales/customers/' + encodeURIComponent(c.id)).then((x) => { custApply(x); pos.custRefresh(); }, () => {});
  }, [c.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { mm.paying = b.id; return () => { mm.paying = null; }; }, [b.id]); /* P18: đang thu tiền bill này → máy khác không nhận được */
  const ms: [Method, string, boolean?][] = [['cash', 'Tiền mặt'], ['ck', 'Chuyển khoản'], ['card', 'Thẻ'], cod ? ['debt', 'Thu khi giao (COD)'] as [Method, string] : ['debt', 'Ghi nợ', noDebt(c)], ...(c.type === 'nv' ? [['salary', 'Trừ lương'] as [Method, string]] : [])];
  const last = c.type === 'walk' ? walkPay : c.lastPay;
  const [pm, setPm] = useState<Method>(cod ? 'debt' : last && ms.some((m) => m[0] === last && !m[2]) ? last : 'cash'); /* bill giao có COD: mở sẵn "Thu khi giao (COD)" */
  const [mix, setMix] = useState(false);
  const [given, setGiven] = useState<number | null>(null); /* tiền mặt khách đưa; null = đưa đủ */
  const [amt, setAmt] = useState<number | null>(null); /* chuyển khoản / thẻ / trừ lương (một hình thức); null = đủ */
  const [mp, setMp] = useState<Inputs>({ cash: 0, ck: 0, card: 0, salary: 0, debt: 0 }); /* trả kết hợp */
  const [notes, setNotes] = useState<Record<number, number>>({});
  const [denOpen, setDenOpen] = useState(false);
  const [debtOk, setDebtOk] = useState(false), [feeTok, setFeeTok] = useState<string>(), [pickTok, setPickTok] = useState<string>(); /* NL-1C2 */
  const [pickOk, setPickOk] = useState(''), [feeOk, setFeeOk] = useState(0); /* RS-3: Chủ / Người nhà bấm Duyệt (nhớ đúng việc đã duyệt; việc đổi thì hỏi lại) */
  const [tab, setTab] = useState<'pay' | 'prt'>('pay'); /* tab Thanh toán | In bill (Alt+I) */
  const [bk, setBk] = useState(bankDef), [qrDebt, setQrDebt] = useState(false);
  const [opts, setOpts] = useState<Record<OptKey, boolean>>({ ...c.billOpts });
  const [showGiven, setShowGiven] = useState(true); /* IN-8: mặc định in "Tiền mặt (đưa …)" + Thối lại khi khách đưa dư */
  const [ckWait, setCkWait] = useState(false);
  /* bước 7a: lưu máy chủ — uid giữ nguyên khi bấm lại (mạng chập chờn không tạo 2 HĐ), nút bận trong lúc gửi */
  const uid = useRef(`${b.id}-${b.no}-${Date.now().toString(36)}`), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [debtTok, setDebtTok] = useState<string>();
  const [print, setPrint] = useState<Record<(typeof DOCS)[number][0], { on: boolean; size: Size; n: number }>>({
    bill: { on: true, size: 'K80', n: 1 }, pick: { on: b.delivery.on && !(b.pick && !pickChanged(b)), size: 'K80', n: 1 }, /* đã in soạn, giỏ không đổi: không in lại */ ship: { on: b.delivery.on, size: 'A5', n: 1 }, war: { on: hasWar(b), size: 'A5', n: 1 }, /* C12: bill có hàng bảo hành → tự tick (bỏ tick được) */
  });
  const [warl, setWarl] = useState(() => loadCfg()['Bill khách']?.show?.warl ?? true);
  const [askPh] = useState(() => c.type === 'walk' && hasWar(b) && !b.walkPhone.trim()); /* DV-C2C6: khách mua nhanh mua hàng có BH, chưa ghi SĐT → nhắc (không bắt buộc) */ /* C12: mặc định theo Mẫu in › Bill khách, đổi cho lần in này */

  const zero: Inputs = { cash: 0, ck: 0, card: 0, salary: 0, debt: 0 };
  const needAll = botOf(t.grand); /* Bớt lẻ: mọi hình thức trả */
  const p: Inputs = mix ? mp : pm === 'cash' ? { ...zero, cash: given ?? needAll } : pm === 'debt' ? zero : { ...zero, [pm]: amt ?? needAll };
  const r = computePay(t.grand, p, c, undefined, cod), payOut = cod ? { ...p, debt: 0, cod: r.debt } : { ...p, debt: r.debt };
  const exact = !mix && pm === 'cash' && given == null;
  const choose = (m: Method) => { if (ms.find((x) => x[0] === m)?.[2]) return; setPm(m); setMix(false); setGiven(null); setAmt(null); setNotes({}); };
  const setNote = (v: number, q: number) => {
    const n = { ...notes }; if (q > 0) n[v] = q; else delete n[v];
    const sum = Object.entries(n).reduce((s, [k, x]) => s + +k * x, 0);
    setNotes(n); if (mix) setMp((x) => ({ ...x, cash: sum })); else setGiven(sum || null);
  };
  const rest = (m: Method) => setMp((x) => { const others = Object.entries(x).reduce((s, [k, v]) => s + (k === m ? 0 : v), 0); return { ...x, [m]: Math.max(0, computePay(t.grand, { ...x, [m]: 0 }, c).need - others) }; });
  const startMix = () => { setMp(p); setMix(true); };
  /* Bớt nhanh: điền đúng số vào ô Giảm giá của giỏ (một cơ chế với Giảm giá; giá sàn / quyền như cũ) */
  const botTo = (x: number) => {
    const add = t.grand - x; pos.edit((y) => { y.discount = { type: 'vnd', val: t.disc + add }; }); setAmt(null); setGiven(null);
    pos.toast(`Bớt ${fmt(add)}đ → thu ${fmt(x)}đ (ghi vào Giảm giá)`);
  };
  const bank = banks()[bk] ?? banks()[0];
  const qrPrint = () => { if (bank && p.ck > 0) void printDoc(qrDoc(bank, p.ck, 'HD B' + b.no), pos.toast).then((m) => m && pos.toast(m)); };
  /* khối QR chuyển khoản: mã VietQR có sẵn số tiền + nội dung; chưa khai tài khoản thì báo (không có QR) */
  const ckw = <label className="flex items-center gap-2 min-h-8 cursor-pointer text-[12.5px]" title="P12: hoá đơn vẫn hoàn tất; khoản này vào Việc cần làm › Chuyển khoản chờ"><input type="checkbox" checked={ckWait} onChange={(e) => setCkWait(e.target.checked)} data-testid="py-ckw" />Chưa thấy tiền về, đối soát sau</label>;
  const qrBox = (v: number) => !bank ? (<>
    <div className="alert warn mt-2 !block" data-testid="pay-nobank">Chưa khai tài khoản nhận chuyển khoản. {pos.role === 'chu' ? <a className="underline" href="#/mau-in">Khai ở Hệ thống › Mẫu in › Thông tin cửa hàng</a> : 'Nhờ Chủ khai ở Hệ thống › Mẫu in › Thông tin cửa hàng'}.</div>
    {v > 0 && ckw}</>
  ) : v > 0 ? (
    <div className="flex gap-3 items-start mt-2 text-[12.5px] max-sm:flex-col max-sm:items-center max-sm:text-center" data-testid="pay-qrbox">
      <div className="flex-none border-2 border-fg rounded-md p-1 bg-white" data-testid="pay-qrimg" data-qr={vietqr(bank, v, 'HD B' + b.no)} dangerouslySetInnerHTML={{ __html: qrSvg(vietqr(bank, v, 'HD B' + b.no), 150) }} />
      <div className="flex flex-col gap-1 min-w-0">
        <span className="text-[11.5px] text-muted">Khách mở app ngân hàng, quét mã: tự điền số tiền + nội dung</span>
        <b className="num text-[22px]" data-testid="pay-qr">{fmt(v)}đ</b><span>Nội dung <b>"HD B{b.no}"</b></span>
        {banks().length > 1 ? <select className="fld !h-8" aria-label="Tài khoản nhận" data-testid="pay-bank" value={bk} onChange={(e) => setBk(+e.target.value)}>{banks().map((x, i) => <option key={i} value={i}>{x.bank} · {x.no}</option>)}</select>
          : <span className="text-[11.5px]">{bank.bank} · {bank.no}</span>}
        <span className="text-[11.5px]">Chủ TK: <b>{bank.name}</b></span>
        <button type="button" className="btn sm" data-k="q" data-testid="pay-qrprint" title="In phiếu QR khổ K80 cho khách quét tại quầy (Alt+Q)" onClick={qrPrint}>🖨 In QR cho khách · Alt+Q</button>
        <span className="text-[11.5px] text-muted">Thấy tiền về trên app ngân hàng thì bấm HOÀN TẤT.</span>
        {ckw}
      </div></div>
  ) : <p className="text-[11.5px] text-muted mt-1.5 mb-0">Nhập số tiền chuyển khoản để hiện mã QR.</p>;

  const limitBad = r.debtErr === 'limit' && !debtOk;
  const why: React.ReactNode[] = [];
  if (r.change < 0 && !r.debtAuto) why.push(`Khách còn thiếu ${fmt(-r.change)}đ${noDebt(c) ? ' (khách mua nhanh không ghi nợ)' : ''}`);
  if (r.debtErr === 'none') why.push('Khách mua nhanh không được ghi nợ');
  if (limitBad) why.push(<>Nợ {fmt(c.debt)} + bill này {fmt(r.debt)} vượt hạn mức {fmt(c.limit)}đ. <button className="btn sm" onClick={() => (pos.can('no_vuot') ? setDebtOk(true) : askPin('Vượt hạn mức nợ. Cần Người nhà/Chủ duyệt.', (tok) => { setDebtOk(true); setDebtTok(tok); }))}>{pos.can('no_vuot') ? 'Duyệt vượt hạn mức' : 'Người nhà / Chủ duyệt (PIN)'}</button></>);
  /* NL-1C2 người lấy hàng (máy chủ kiểm lại): ghi nợ phải chọn người; người chỉ lấy hàng đã trả / vượt hạn mức mỗi lần / người lạ → PIN (Chủ / Người nhà đang đăng nhập: tự duyệt) */
  const nlw = nlNeed(c.pick, b.nl, r.debt);
  if (c.pick?.po && !b.po?.trim()) why.push(<span data-testid="po-need">Khách này bắt buộc Số đơn khách (ô "Số đơn khách" ở giỏ)</span>); /* NL-1C4 */
  if (nlw === 'chon') why.push(<span data-testid="nl-need">Ghi nợ: chọn người lấy hàng (ô "Người lấy" ở giỏ)</span>);
  else if (nlw && pos.role === 'nv' && !pickTok) why.push(<span data-testid="nl-need">{nlw}. <button className="btn sm" data-testid="nl-pin" onClick={() => askPin(nlw + '.', (tok) => setPickTok(tok))}>Người nhà / Chủ duyệt (PIN)</button></span>);
  else if (nlw && pos.role !== 'nv' && pickOk !== nlw) why.push(<span data-testid="nl-need">{noPin(nlw)}{r.debt > 0 ? ` · nợ ${fmt(r.debt)}đ` : ''}. <button className="btn sm" data-testid="nl-ok" onClick={() => setPickOk(nlw)}>Duyệt</button></span>);
  /* DV-4: dòng phí trả sửa bớt dưới mức phải thu → nhân viên cần PIN (máy chủ kiểm lại) */
  const feeLow = b.lines.filter((l) => l.feeMin != null && calc(l, groupOf(b)).total < l.feeMin).length;
  if (feeLow && !pos.can('bot_phi') && !feeTok) why.push(<>Bớt phí kiểm tra / bảo hành ({feeLow} dòng) cần Người nhà / Chủ duyệt. <button className="btn sm" data-testid="fee-pin" onClick={() => askPin('Bớt phí kiểm tra / bảo hành. Cần Người nhà/Chủ duyệt.', (tok) => setFeeTok(tok))}>Người nhà / Chủ duyệt (PIN)</button></>);
  else if (feeLow && pos.role !== 'nv' && feeOk !== feeLow) why.push(<>Bớt phí kiểm tra / bảo hành dưới mức phải thu ({feeLow} dòng). <button className="btn sm" data-testid="fee-ok" onClick={() => setFeeOk(feeLow)}>Duyệt</button></>);
  payBlock(b).forEach((x) => why.push(x));
  const ok = !why.length;

  /* GN2-6: np = LƯU · không in (Ctrl+Enter) — lưu hoá đơn y như HOÀN TẤT nhưng không gửi phiếu in nào */
  const finish = async (np = false) => {
    if (!ok || busy) return;
    if (!mix) { if (c.type === 'walk') walkPay = pm; else c.lastPay = pm; }
    const paidReal = p.cash + p.ck + p.card, cuts = pos.cutsOf(b.lines);
    let no = String(++invoiceSeq), retNo: string | undefined, ship: string | undefined;
    if (!MOCK) {
      setBusy(true); setErr('');
      try {
        const res = await post<{ no: string; ret?: string; doc?: Doc; ship?: string }>('sales/invoices', saleBody(b, uid.current, r.need, payOut, { debtAppr: debtTok, pickAppr: pickTok, ...(b.sc ? { sc: { ...b.sc, appr: feeTok } } : {}), lastPay: mix ? undefined : pm, given: p.cash ? { cash: p.cash, notes, change: Math.max(0, r.change) } : null, ckWait: ckWait && p.ck > 0 }, pos.cutPlans()));
        no = res.no; retNo = res.ret; ship = res.ship;
        if (res.doc) pos.docPut(res.doc); /* bước 7c: phiếu gốc (SL chốt / đã giao / cọc) do máy chủ cập nhật cùng lần lưu */
        pos.cutLoad(); /* 7d: đoạn dở / cuộn nguyên sau khi máy chủ cắt */
      } catch (e) {
        setBusy(false);
        if (e instanceof ApiErr && e.code === 'cut_changed') { const { pid, ...c } = e.details as { pid: string } & NonNullable<Product['cut']>; pos.cutLoad({ [pid]: c }); }
        setErr(saleErr(e, () => { pos.edit((x) => x.lines.forEach((l) => { if (l.approved) { l.approved = false; l.appr = undefined; } })); setDebtOk(false); setDebtTok(undefined); setFeeTok(undefined); setPickTok(undefined); }));
        return;
      }
    }
    onDone({
      no, retNo, ship, saved: !MOCK, cuts, bill: structuredClone(b), need: r.need, diff: r.diff, pay: payOut, change: r.change,
      earn: earnPoints(ptsOf(b).member, paidReal, r.need), ptsUsed: t.pts / pointRule.valuePerPoint, opts, notes, given: showGiven, ckWait: ckWait && p.ck > 0, qrDebt: qrDebt && r.debt > 0 && !!bank, warl,
      docs: np ? 'không in' : DOCS.filter(([k]) => print[k].on).map(([k, n]) => `${n} (${print[k].size} × ${print[k].n})`).join(' · ') || 'không in',
      prints: np ? [] : DOCS.filter(([k]) => print[k].on).map(([k]) => ({ k, size: print[k].size, n: print[k].n })),
    });
  };
  /* Alt+1…5 hình thức · Enter hoàn tất (trừ khi đang ở nút / ô chọn) */
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (document.querySelectorAll('[data-modal]').length > 1) return;
    if (e.altKey && /^[1-9]$/.test(e.key)) { const m = ms[+e.key - 1]; if (m) { e.preventDefault(); choose(m[0]); } return; }
    if (e.altKey && /^i$/i.test(e.key)) { e.preventDefault(); e.stopPropagation(); setTab((x) => (x === 'pay' ? 'prt' : 'pay')); return; }
    const a = document.activeElement?.tagName ?? '';
    if (e.key === 'Enter' && !e.ctrlKey && !e.altKey && !/^(BUTTON|SELECT|TEXTAREA|A)$/.test(a) && ok) { e.preventDefault(); (document.activeElement as HTMLElement)?.blur?.(); setTimeout(() => document.getElementById('py-ok')?.click()); }
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f); }, []);
  /* GN2-6: Ctrl+Enter = LƯU · không in — bắt trước phím chung "Ctrl+Enter = nút chính" (ui/Keys) */
  const save = useRef<(e: KeyboardEvent) => void>(() => {});
  save.current = (e) => {
    if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || document.querySelectorAll('[data-modal]').length > 1) return;
    e.preventDefault(); e.stopPropagation(); if (!ok) return;
    (document.activeElement as HTMLElement)?.blur?.(); setTimeout(() => document.getElementById('py-save')?.click()); /* sau phím: hộp hoá đơn không nhận nhầm Enter */
  };
  useEffect(() => { const f = (e: KeyboardEvent) => save.current(e); document.addEventListener('keydown', f, true); return () => document.removeEventListener('keydown', f, true); }, []);

  const big = (lb: string, v: number, bad = false) => <div className={`flex justify-between items-baseline border-t-2 ${bad ? 'border-dashed border-danger' : 'border-fg'} pt-1.5 mt-2`} data-testid="pay-change"><b>{lb}</b><b className={`num text-[28px] ${bad ? 'text-danger' : ''}`}>{fmt(v)}đ</b></div>;
  const field = (m: Method, label: string, v: number | null, set: (x: number | null) => void, ph?: string) => (
    <div className="flex items-center gap-2 mt-2">
      <label className="w-[96px] flex-none text-[12.5px] text-muted" htmlFor={'py-' + m}>{label}</label>
      <NumInput id={'py-' + m} money autoFocus={!mix && pm === m} className="fld !h-12 !text-[22px] font-bold text-right num touch-in" value={v} placeholder={ph}
        live={(x) => { set(x); if (m === 'cash') setNotes({}); }} onCommit={set} />
      {mix && <button className="btn sm flex-none" onMouseDown={(e) => e.preventDefault()} onClick={() => rest(m)}>＋ phần còn thiếu</button>}
    </div>
  );
  const pv = (k: OptKey) => opts[k];
  const prSum = `In: ${DOCS.filter(([k]) => print[k].on).map(([k, n]) => `${n.replace(' (nội bộ)', '')} ${print[k].size} × ${print[k].n}`).join(' · ') || 'không in'} · ${pv('oldDebt') || pv('newDebt') || pv('curDebt') ? 'hiện nợ' : 'ẩn nợ'}, ${pv('earn') || pv('curPts') ? 'hiện điểm' : 'ẩn điểm'}${showGiven ? ', in tiền khách đưa' : ''}${qrDebt && r.debt > 0 ? ', QR trả nợ' : ''}`;

  return (
    <Modal size="md" title={'Thanh toán · ' + c.name} onClose={onClose}
      footer={<div className="w-full flex flex-col gap-2">
        {!ok && <div className="alert bad !block" role="status" data-testid="pay-why"><b>Chưa hoàn tất được:</b>{why.map((x, i) => <div key={i}>{x}</div>)}</div>}
        {err && <div className="alert bad !block" role="alert" data-testid="pay-err"><b>Chưa lưu được hoá đơn:</b> {err}</div>}
        {/* tóm tắt in nằm ngay trên HOÀN TẤT, tab nào cũng thấy; bấm = sang tab In bill */}
        <button type="button" className="w-full text-left rounded-lg border border-dashed border-line px-2 py-1 text-[11.5px] cursor-pointer hover:border-fg" data-testid="pay-print" title="Bấm: tab In bill (Alt+I)" onClick={() => setTab('prt')}>{prSum}</button>
        <div className="flex flex-wrap justify-end gap-2 items-center"><span className="text-[11px] text-muted mr-auto max-lg:hidden">Alt+1…{ms.length} hình thức · Alt+K kết hợp · Alt+I in · Enter hoàn tất</span>
          <button className="btn" onClick={onClose}>Quay lại</button>
          <button id="py-save" className="btn" disabled={!ok || busy} title="Lưu hoá đơn, không in gì" onClick={() => void finish(true)}>LƯU · không in<span className="max-sm:hidden"> · Ctrl+Enter</span></button>
          <button id="py-ok" className="btn pri xl" disabled={!ok || busy} aria-busy={busy} onClick={() => void finish()}>{busy ? 'ĐANG LƯU…' : r.debtAuto ? `GHI NỢ ${fmt(r.debtAuto)} & HOÀN TẤT` : 'HOÀN TẤT & IN'}{!busy && <span className="max-sm:hidden"> · Enter</span>}</button></div>
      </div>}>
      <div className="flex gap-1 border-b-2 border-fg -mt-1 mb-2" role="tablist" aria-label="Thanh toán / In bill">
        {([['pay', 'Thanh toán'], ['prt', 'In bill']] as const).map(([k, n]) => <button key={k} type="button" role="tab" id={'py-t-' + k} aria-selected={tab === k}
          className={`btn !rounded-b-none !border-b-0 ${tab === k ? 'pri' : 'ghost'}`} aria-pressed={tab === k} onClick={() => setTab(k)}>{n}{k === 'prt' && <span className="text-[10.5px] opacity-70">· Alt+I</span>}</button>)}
      </div>
      <div role="tabpanel" hidden={tab !== 'pay'} data-testid="pay-tab">
      {askPh && <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-dashed border-line px-2 py-1.5 mb-2 text-[12.5px]" data-testid="py-ph">
        <span className="flex-[1_1_100%]">Hàng có bảo hành: ghi SĐT để tra BH sau <span className="text-muted">(không bắt buộc)</span></span>
        <input id="py-wph" className="fld !h-9 flex-[1_1_140px] min-w-0" inputMode="tel" autoComplete="off" aria-label="SĐT khách mua nhanh (tra bảo hành)" placeholder="SĐT khách" value={b.walkPhone}
          onChange={(e) => { const v = e.target.value; pos.edit((x) => { x.walkPhone = v; }); }} />
        <input id="py-wnm" className="fld !h-9 flex-[1_1_140px] min-w-0" autoComplete="off" aria-label="Tên khách mua nhanh" placeholder="Tên (tuỳ)" value={b.walkName}
          onChange={(e) => { const v = e.target.value; pos.edit((x) => { x.walkName = v; }); }} /></div>}
      <div className="flex justify-between items-baseline"><b>CẦN THU</b><span className="num text-[34px] font-extrabold leading-tight" data-testid="pay-need">{fmt(r.need)}đ</span></div>
      {r.need > 0 && botTargets(r.need).length > 0 && <div className="flex flex-wrap justify-end items-center gap-1 text-[11.5px]" data-testid="pay-bot"><span className="text-muted">Bớt nhanh:</span>
        {botTargets(r.need).map((x, i) => <button key={x} type="button" className="btn sm num" data-bot={x} data-k={i ? undefined : 'b'} title={i ? undefined : 'Alt+B'} onClick={() => botTo(x)}>→ {fmt(x)}</button>)}</div>}
      <div className="text-[11.5px] text-muted num">
        Tạm tính {fmt(t.sub)}{t.disc > 0 && <> · giảm −{fmt(t.disc)}</>}{t.pts > 0 && <> · đổi điểm −{fmt(t.pts)}</>}{t.fee > 0 && <> · phí giao +{fmt(t.fee)}</>}{t.dep > 0 && <> · trừ cọc {b.src!.no} −{fmt(t.dep)}</>}
        {r.diff !== 0 && <> · tự bớt lẻ {fmt(r.diff)}</>}{b.src && b.src.dep > t.dep && <><br /><b>Cọc dư {fmt(b.src.dep - t.dep)}đ</b>: hoàn khách khi lập bill cuối</>}
      </div>

      <div className="grid gap-1.5 mt-3" style={{ gridTemplateColumns: `repeat(${ms.length}, minmax(0,1fr))` }} role="radiogroup" aria-label="Hình thức thanh toán">
        {ms.map(([m, n, dis], i) => (
          <button key={m} role="radio" aria-checked={!mix && pm === m} data-pm={m} disabled={dis} title={dis ? 'Khách mua nhanh không ghi nợ' : `Alt+${i + 1}`}
            className={`btn !h-[52px] flex-col !gap-0 max-sm:!px-1 max-sm:text-[12.5px] max-sm:whitespace-normal max-sm:leading-tight text-center ${!mix && pm === m ? 'pri' : ''}`} aria-pressed={!mix && pm === m} onClick={() => choose(m)}><span className="text-[10px] opacity-70">Alt+{i + 1}</span>{n}</button>
        ))}
      </div>

      {mix ? <>
        {field('cash', 'Tiền mặt', mp.cash || null, (x) => setMp((y) => ({ ...y, cash: x ?? 0 })))}
        {field('ck', 'Chuyển khoản', mp.ck || null, (x) => setMp((y) => ({ ...y, ck: x ?? 0 })))}
        {field('card', 'Thẻ', mp.card || null, (x) => setMp((y) => ({ ...y, card: x ?? 0 })))}
        {c.type === 'nv' && field('salary', 'Trừ lương', mp.salary || null, (x) => setMp((y) => ({ ...y, salary: x ?? 0 })))}
        {mp.ck > 0 && qrBox(mp.ck)}
        <div className="text-[11.5px] text-muted mt-1 num" data-testid="pay-left">Đã nhập {fmt(r.paid - r.debtAuto)} / {fmt(r.need)}đ</div>
      </> : pm === 'cash' ? <>
        {field('cash', 'Khách đưa', given, (x) => setGiven(x || null), 'để trống = đưa đủ')}
        <div className="flex flex-wrap gap-1 mt-1.5" data-testid="pay-quick">
          <button className={`btn sm flex-1 ${exact ? 'on' : ''}`} onClick={() => { setGiven(null); setNotes({}); }}>Đủ tiền</button>
          {roundUps(r.need).map((v) => <button key={v} className="btn sm flex-1 num" onClick={() => { setGiven(v); setNotes({}); }}>{fmt(v / 1000)}k</button>)}
        </div>
      </> : pm === 'debt' && cod ? <p className="mt-2 mb-0 text-[12.5px]" data-testid="pay-cod">Người giao thu <b>{fmt(r.debt)}đ</b> khi giao (theo dõi ở Giao nhận, nộp lại vào Sổ quỹ). Không ghi nợ khách.</p>
      : pm === 'debt' ? (
        <div className="mt-2 text-[12.5px]" data-testid="pay-dbar">
          <div className="num">Nợ cũ <b>{fmt(c.debt)}</b> + bill này <b>{fmt(r.debt)}</b> = <b>{fmt(r.curDebt)}</b> / hạn mức {fmt(c.limit)}</div>
          <div className="flex h-3 mt-1 rounded-full border border-line overflow-hidden" aria-hidden><i className="bg-muted/50" style={{ width: Math.min(100, (c.debt * 100) / (c.limit || 1)) + '%' }} /><i className={r.curDebt > c.limit ? 'bg-danger' : 'bg-fg'} style={{ width: Math.max(0, Math.min(100, (r.curDebt * 100) / (c.limit || 1)) - Math.min(100, (c.debt * 100) / (c.limit || 1))) + '%' }} /></div>
        </div>
      ) : <>
        {field(pm, pm === 'ck' ? 'Chuyển khoản' : pm === 'card' ? 'Thẻ' : 'Trừ lương', amt ?? needAll, setAmt)}
        {pm === 'ck' && qrBox(p.ck)}
        {pm === 'card' && <p className="text-[12px] text-muted mt-1.5 mb-0">Quẹt thẻ trên máy POS ngân hàng đúng số tiền rồi bấm HOÀN TẤT.</p>}
      </>}

      {!mix && pm === 'debt' ? big(cod ? 'THU KHI GIAO (COD) TOÀN BỘ' : 'GHI NỢ TOÀN BỘ', r.debtAuto) : exact ? big('Khách đưa đủ · không thối', 0) : r.debtAuto ? big(cod ? 'THIẾU → THU KHI GIAO (COD)' : 'THIẾU → TỰ GHI NỢ', r.debtAuto) : r.change >= 0 ? big('THỐI LẠI', r.change) : big('CÒN THIẾU', -r.change, true)}

      {(mix || pm === 'cash') && <div className="rounded-lg border border-line p-2 mt-2">
        <div className="flex items-center gap-2">
          <b className="flex-1 text-[11.5px]">Mệnh giá khách đưa (lưu cùng hoá đơn){Object.keys(notes).length ? ' · ' + denTxt(notes) : ''}</b>
          <button className="btn sm" aria-expanded={denOpen} onClick={() => setDenOpen(!denOpen)}>{denOpen ? <ChevronUp /> : <ChevronDown />}Mệnh giá</button>
        </div>
        {denOpen && <div className="grid grid-cols-3 gap-1.5 mt-2">
          {DEN.map((v) => (
            <div key={v} className={`rounded-md border p-1 text-center ${notes[v] ? 'border-primary border-2' : 'border-line'}`}>
              <b className="num text-[12px]">{v >= 1000 ? fmt(v / 1000) + 'k' : v}</b>
              <div className="flex items-center justify-between">
                <button className="btn ghost ib sm !h-6 !w-6" aria-label={`Bớt tờ ${fmt(v)}`} onClick={() => setNote(v, (notes[v] ?? 0) - 1)}><Minus /></button>
                <span className="num text-[12px]">{notes[v] ?? 0}</span>
                <button className="btn ghost ib sm !h-6 !w-6" aria-label={`Thêm tờ ${fmt(v)}`} onClick={() => setNote(v, (notes[v] ?? 0) + 1)}><Plus /></button>
              </div>
            </div>
          ))}
        </div>}
      </div>}

      <div className="flex justify-end mt-2"><button className={`btn sm ${mix ? 'pri' : ''}`} data-k="k" aria-pressed={mix} title="Alt+K: chia nhiều hình thức" onClick={() => (mix ? choose(pm) : startMix())}>⇄ Trả kết hợp</button></div>
      <div className="text-[11.5px] text-muted mt-1">Công nợ {c.name}: {r.debt > 0 && !r.debtErr ? `sau bill này ${fmt(r.curDebt)} / hạn mức ${fmt(c.limit)} ✔` : noDebt(c) ? 'không ghi nợ' : `không ghi nợ thêm · đang nợ ${fmt(c.debt)}`}</div>

      </div>
      {/* tab In bill: đủ tuỳ chọn, không phải cuộn (thay "✎ Đổi" mở cuối hộp) */}
      <div role="tabpanel" hidden={tab !== 'prt'} className="grid gap-2 sm:grid-cols-2 text-[11.5px]" data-testid="pay-prt">
        <div className="rounded-lg border border-line p-2 flex flex-col gap-0.5"><b>Nội dung bill khách</b>
          {OPTS.map(([k, l]) => <label key={k} className="flex gap-2"><input type="checkbox" checked={opts[k]} onChange={(e) => setOpts({ ...opts, [k]: e.target.checked })} />{l}</label>)}
          <label className="flex gap-2"><input type="checkbox" checked={showGiven} onChange={(e) => setShowGiven(e.target.checked)} />In "Khách đưa · Thối lại"</label>
          <label className="flex gap-2" title="Khách nợ: in mã QR đúng số nợ của bill để khách chuyển khoản trả sau"><input type="checkbox" data-testid="pay-qrdebt" checked={qrDebt} disabled={!bank} onChange={(e) => setQrDebt(e.target.checked)} />In QR trả nợ trên bill (khi có ghi nợ){!bank && ' · chưa khai tài khoản'}</label>
          {hasWar(b) && <label className="flex gap-2" data-testid="py-warl" title="Mặc định do Chủ đặt ở Mẫu in › Bill khách; đổi cho lần in này"><input type="checkbox" id="op-warl" checked={warl} onChange={(e) => setWarl(e.target.checked)} />In dòng bảo hành trên bill <span className="text-muted">(tắt: bill chỉ ghi "Kèm phiếu bảo hành")</span></label>}</div>
        {!shop.store?.name && <div className="alert warn !block sm:col-span-2" data-testid="py-noshop">Chưa khai <b>Thông tin cửa hàng</b>: bill không có tên / địa chỉ / SĐT cửa hàng. {pos.role === 'chu' ? <a className="underline" href="#/mau-in">Khai ở Mẫu in › Thông tin cửa hàng</a> : 'Báo Chủ khai ở Mẫu in.'}</div>}
        <div className="rounded-lg border border-line p-2 flex flex-col gap-1.5"><b>Phiếu in · khổ giấy · số bản</b>
          {DOCS.map(([k, name]) => {
            const o = print[k], up = (x: Partial<typeof o>) => setPrint({ ...print, [k]: { ...o, ...x } });
            return (
              <div key={k} className="flex items-center gap-1.5">
                <label className="flex-1 flex gap-2"><input type="checkbox" checked={o.on} onChange={(e) => up({ on: e.target.checked })} />{name}</label>
                <select className="fld !w-[68px] !h-7 !px-1" aria-label={'Khổ ' + name} value={o.size} onChange={(e) => up({ size: e.target.value as Size })}><option>K80</option><option>A5</option><option>A4</option></select>
                <input className="fld !w-12 !h-7 !px-1 text-center" type="number" min={1} aria-label={'Số bản ' + name} value={o.n} onChange={(e) => up({ n: Math.max(1, +e.target.value || 1) })} />
              </div>
            );
          })}
          {b.pick && <span data-testid="pay-pickd">📋 Đã in soạn lúc {b.pick.at}{pickChanged(b) ? ' · giỏ đã đổi sau đó' : ' · giỏ không đổi nên bỏ tick Phiếu soạn'}</span>}
          <span className="text-muted">In qua Print Agent trên máy chính (K80 → ZY307; A5 / A4 → máy in giấy). Chọn máy in ở Hệ thống › Mẫu in.</span></div>
      </div>
    </Modal>
  );
}

/* IN-7 (DUYỆT WIREFRAME IN-7 · in-7.html, "đồng ý IN-7C1…C4"): HĐ đã lưu. Trái: đúng bản sẽ in (Sheet, cùng mẫu với lệnh in), mỗi phiếu một thẻ (← →);
   phải: tick phiếu · khổ · số bản · nội dung bill (bản xem đổi ngay). Bật "Xem trước khi in": Enter = IN & BILL MỚI, Esc = bill mới không in.
   Tắt: đã gửi in lúc hoàn tất → In lại + BILL MỚI như cũ */
export function ReceiptModal({ r, onNew }: { r: Receipt; onNew: () => void }) {
  const pos = usePos(), b = r.bill, c = b.cust, [pv] = useState(pvOn);
  const [opts, setOpts] = useState(r.opts), [ph, setPh] = useState(() => loadCfg()['Bill khách']?.show?.ph ?? true);
  const [ps, setPs] = useState(() => DOCS.filter(([k]) => (k !== 'war' || hasWar(b)) && (k !== 'ship' || b.delivery.on)).map(([k, name]) => {
    const x = r.prints?.find((p) => p.k === k);
    return { k, name: name.replace(' (nội bộ)', ''), on: !!x, size: x?.size ?? (k === 'war' ? 'A5' : 'K80') as Size, n: x?.n ?? 1 };
  }));
  const on = ps.filter((x) => x.on), [tab, setTab] = useState(0), ti = Math.min(tab, Math.max(0, on.length - 1)), cur = on[ti];
  const docOf = (k: (typeof DOCS)[number][0]) => (k === 'bill' ? billDoc(r, opts) : PRINTS[k](r));
  const hasPh = (c.type === 'walk' ? b.walkPhone : c.phone ?? '').trim() !== '';
  const up = (i: number, x: Partial<(typeof ps)[number]>) => setPs(ps.map((p, j) => (j === i ? { ...p, ...x } : p)));
  const go = () => {
    if (pv && on.length) { printAll(r, on, pos.toast, opts, { ph }); const h = pos.hist.find((x) => x.no === r.no); if (h) h.pr = true; }
    onNew();
  };
  const skip = () => { onNew(); pos.toast(`HĐ ${r.no} chưa in · in ở Sổ HĐ`); };
  const tabKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); if (pv) go(); return; }
    if (!/^Arrow(Left|Right)$/.test(e.key) || on.length < 2) return;
    e.preventDefault(); const n = (ti + (e.key === 'ArrowRight' ? 1 : on.length - 1)) % on.length; setTab(n);
    setTimeout(() => document.querySelector<HTMLElement>(`[data-testid=rcp-tab][data-k="${on[n].k}"]`)?.focus());
  };
  return (
    <Modal size="xl" title={pv ? `Đã lưu HĐ ${r.no} · chưa in` : `Đã lưu HĐ ${r.no} · đã gửi in`} onClose={pv ? skip : onNew} footer={pv ? <>
      <button className="btn" data-testid="rcp-skip" onClick={skip}>Bill mới, không in</button>
      <button className="btn pri xl" data-testid="rcp-go" autoFocus onClick={go}>{on.length ? 'IN & BILL MỚI' : 'BILL MỚI'} <kbd className="kbd max-sm:hidden">Enter</kbd></button></> : <>
      <button className="btn" data-testid="rcp-reprint" onClick={() => { const x = on.find((p) => p.k === 'bill'); void printDoc({ ...billDoc(r, opts), foot: reFoot() }, pos.toast, { size: x?.size, opt: { ph } }).then((m) => m && pos.toast(m)); }}>In lại</button>
      <button className="btn pri xl" autoFocus onClick={onNew}>BILL MỚI</button></>}>
      {/* Enter ở bất kỳ đâu trong hộp (trừ ô gõ số / chọn khổ / nút khác) = IN & BILL MỚI */}
      <div className="grid gap-4 md:grid-cols-[auto_minmax(0,1fr)] min-w-0" onKeyDown={(e) => { const t = e.target as HTMLElement;
        if (pv && e.key === 'Enter' && !e.defaultPrevented && !/^(SELECT|BUTTON|A|TEXTAREA)$/.test(t.tagName) && !(t instanceof HTMLInputElement && t.type !== 'checkbox')) { e.preventDefault(); go(); } }}>
        <div className="min-w-0">
          {on.length > 0 ? <>
            <div className="flex flex-wrap gap-1 mb-2" role="tablist" aria-label="Phiếu sẽ in">
              {on.map((x, i) => <button key={x.k} role="tab" data-testid="rcp-tab" data-k={x.k} aria-selected={i === ti} tabIndex={i === ti ? 0 : -1}
                className={`btn sm whitespace-nowrap ${i === ti ? 'pri' : ''}`} onClick={() => setTab(i)} onKeyDown={tabKey}>{x.name} · {x.size}</button>)}
            </div>
            <div className="overflow-auto max-w-full border border-line rounded-md bg-white p-1 shadow-[var(--sh)]" data-testid="receipt" data-doc={cur.k} role="tabpanel">
              <Sheet d={docOf(cur.k)} size={cur.size} opt={{ ...docOpt(docOf(cur.k)), ph }} />
            </div>
          </> : <p className="text-muted text-[12.5px] m-0" data-testid="receipt">Phiếu sẽ in: không in (tick phiếu bên phải để in). Enter chỉ mở bill mới.</p>}
        </div>
        <div className="flex flex-col gap-2 text-[12.5px] min-w-0">
          <div className="rounded-lg border border-line p-2.5"><b className="text-success">Đã thanh toán</b> · bill {r.no} · {fmt(r.need)}đ{r.change > 0 && <> · thối {fmt(r.change)}đ</>}
            <div className="num text-[11.5px]">{payRows(r.pay, r.change, false).map(([l, n]) => `${l === 'Thu hộ (COD)' ? 'Thu khi giao (COD)' : l} ${fmt(n)}`).join(' · ')}</div></div>
          <div className="rounded-lg border border-line p-2.5 flex flex-col gap-1.5" data-testid="rcp-docs"><b>Phiếu sẽ in{pv ? ' (đổi được, bản xem đổi ngay)' : ''}</b>
            {ps.map((x, i) => (
              <div key={x.k} className="flex items-center gap-1.5 min-w-0">
                <label className="flex-1 flex gap-2 min-w-0"><input type="checkbox" checked={x.on} disabled={!pv} onChange={(e) => up(i, { on: e.target.checked })} /><span className="truncate">{x.name}</span></label>
                <select className="fld !w-[68px] !h-7 !px-1" aria-label={'Khổ ' + x.name} value={x.size} disabled={!pv} onChange={(e) => up(i, { size: e.target.value as Size })}><option>K80</option><option>A5</option><option>A4</option></select>
                <input className="fld !w-12 !h-7 !px-1 text-center" type="number" min={1} aria-label={'Số bản ' + x.name} value={x.n} disabled={!pv} onChange={(e) => up(i, { n: Math.max(1, +e.target.value || 1) })} />
              </div>))}
          </div>
          {(hasPh || c.type === 'than' || c.type === 'nv') && <div className="rounded-lg border border-line p-2.5 text-[12px]"><b>Nội dung bill</b>
            {hasPh && <label className="flex gap-2"><input type="checkbox" data-testid="rcp-ph" checked={ph} onChange={(e) => setPh(e.target.checked)} />SĐT khách</label>}
            {(c.type === 'than' || c.type === 'nv') && OPTS.map(([k, l]) => <label key={k} className="flex gap-2"><input type="checkbox" checked={opts[k]} onChange={(e) => setOpts({ ...opts, [k]: e.target.checked })} />{l}</label>)}</div>}
          {pos.canCost && (() => { const k = billCost(b); return <div className="costbox num"><b>Tổng vốn</b> {cf(k.cost)} · <b>Lãi HĐ</b> {k.prof >= 0 ? '+' : ''}{cf(k.prof)} ({k.pct}%)</div>; })()}
          {r.earn > 0 && <div className="rounded-lg border border-line p-2.5">Điểm tích bill này: <b>+{r.earn}</b></div>}
          {b.delivery.on && <div className="rounded-lg border border-line p-2.5">Giao: {b.delivery.name} {b.delivery.phone} · {b.delivery.addr} · phí {fmt(b.delivery.fee)}đ ({b.delivery.feeBy} chịu){b.delivery.cod && ' · COD'}<br />{r.ship ? <span className="text-[11.5px]">Đã lập phiếu giao <b>{r.ship}</b> · <a className="btn sm !h-6" data-testid="rcp-ship" href={'#/giao-nhan?pg=' + r.ship}>Mở phiếu</a></span>
            : <span className="text-[11.5px] text-muted">Đã tạo phiếu soạn và phiếu giao.</span>}</div>}
          {pv && <p className="text-[11.5px] text-muted m-0">Bill chưa in vẫn in sau được ở Sổ HĐ (bản đầu, không ghi "BẢN IN LẠI").</p>}
          <p className="text-[11.5px] text-muted m-0" data-testid="rcp-saved">{r.saved ? `Đã lưu máy chủ: HĐ ${r.no}, trừ tồn, công nợ, điểm.` : 'Dữ liệu giả: nợ, điểm và sổ HĐ chưa được ghi lại sau bill.'}</p>
        </div>
      </div>
    </Modal>
  );
}
