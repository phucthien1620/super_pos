import { VcBox } from './VcBox';
import type { Vc } from '../lib/ud';
import { bqSend } from '../lib/bgl';
import { kmApply, kmCan, kmxIds } from '../lib/kmset';
import { soanOf } from '../lib/soan';
import { waitLink, type Doc } from '../lib/docs';
import { nlNeed } from '../lib/pick';
import { mpSfx, noPin } from '../lib/small';
import { cf } from '../lib/cc';
import { ChevronDown, ChevronUp, Minus, Plus, Printer, ClipboardList } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { warSpan } from '../lib/war';
import { phoneMatch, ph9 } from '../lib/pkh';
import { qrSvg, vietqr, type Bank } from '../lib/vietqr';
import { byId, pointRule, shop, store } from '../data/mock';
import { layNext, lsAmt, lsPrint, lsSt, setLsAmt, setLsSt } from './lsTem';
import { computePay, earnPoints, noDebt, type Inputs, type Method } from '../lib/payment';
import { billCost, botOf, botTargets, calc, fmt, groupOf, khLine, kmOf, payerOf, ptsOf, totals } from '../lib/pricing';
import type { Bill, Customer, Product } from '../lib/types';
import { api, ApiErr, MOCK } from '../lib/api';
import { offBan, offCan, offNow, useOff, whenAt } from '../lib/off';
import { peek } from '../lib/offdb';
import { offSell, offWhy } from '../lib/offq';
import { useSession } from '../auth/Auth';
import { custApply, post } from '../lib/sync';
import { mm } from '../lib/mm';
import { K, Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { billDoc, docOpt, hasGift, hasWar, lineWar, payRows, printAll, printDoc, PRINTS, pvOn, qrDoc, reFoot } from './prdocs';
import { loadCfg, Sheet } from '../ui/Print';
import { useHh } from '../lib/hh';
import { lineName, payBlock, pickChanged, usePos } from './usePos';
import { choNoi } from '../lib/ret';
import { SplitPay } from './SplitPay';
import { LaterModal, phMove, type LaterInit } from './LaterModal';

const DEN = [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000];
const DOCS = [['bill', 'Bill khách'], ['pick', 'Phiếu soạn hàng (nội bộ)'], ['ship', 'Phiếu giao hàng'], ['war', 'Phiếu bảo hành'], ['km', 'Phiếu quà tặng'], ['pmh', 'Phiếu mua hàng']] as const;
type Size = 'K80' | 'A5' | 'A4';
const OPTS = [['oldDebt', 'Nợ cũ'], ['newDebt', 'Phát sinh bill này'], ['curDebt', 'Nợ hiện tại'], ['earn', 'Điểm tích bill này'], ['curPts', 'Điểm hiện tại']] as const;
type OptKey = (typeof OPTS)[number][0];

let invoiceSeq = 25100612;

export interface Receipt {
  no: string; bill: Bill; need: number; diff: number; pay: Inputs; change: number; earn: number; ptsUsed: number;
  opts: Record<OptKey, boolean>; docs: string;
  notes: Record<number, number>; given: boolean; /* P21: mệnh giá khách đưa (lưu cùng HĐ) · in "Khách đưa · Thối lại" */
  prints?: { k: keyof typeof PRINTS; size: Size; n: number }[]; /* bước 8 · L4: phiếu in sau thanh toán (theo P14) */
  tam?: string; /* OFF-1 Đợt 2: số tạm, bill đang lưu trên máy này */
  ckWait?: boolean; /* P12: chuyển khoản chưa thấy tiền về → Việc cần làm › Chuyển khoản chờ */
  ship?: string; /* GP-3: số phiếu giao máy chủ vừa lập */
  ph?: import('../lib/ud').Vc; /* UD-1 đợt 2 phiếu mua hàng vừa phát (st cho = phát khi thu đủ) */
  qrDebt?: boolean; /* In QR trả nợ trên bill (có ghi nợ + có tài khoản nhận) */
  kmg?: boolean; /* KM-1 (người dùng 2026-11-30): in giá trị quà 0đ cho lần in này (thiếu = theo Mẫu phiếu) */
  bhn?: boolean; /* BHI-1 đã lưu ghi chú BH dòng (tick Phiếu bảo hành) */
  warl?: boolean; /* POS đợt 24/10 · C12: in dòng bảo hành trên bill (tắt: chỉ ghi "Kèm phiếu bảo hành") */
  retNo?: string; saved?: boolean; /* bước 7a: phiếu trả (đổi hàng) do máy chủ cấp · đã lưu máy chủ */
  cuts?: Record<number, string>; /* IN-6: cách cắt chụp lúc bấm hoàn tất (trước khi trừ đoạn) cho phiếu soạn in kèm */
}

/* bước 7a: hoá đơn gửi máy chủ (S1: máy chủ kiểm giá sàn, hạn mức, tổng tiền). refundHow: đổi hàng mà cửa hàng hoàn chênh */
/* SX-1 W4: kế hoạch cắt thành phần của món lắp (khoá l.key + (j+1)/100) → {j: kế hoạch} */
const kcutOf = (cuts: Record<number, unknown>, key: number) => {
  const o = Object.fromEntries(Object.entries(cuts).filter(([k]) => Math.floor(+k) === key && +k !== key).map(([k, v]) => [Math.round((+k - key) * 100) - 1, v]));
  return Object.keys(o).length ? o : undefined;
};
export function saleBody(b: Bill, uid: string, need: number, pay: Inputs, extra: Record<string, unknown> = {}, cuts: Record<number, unknown> = {}) {
  const g = groupOf(b), t = totals(b);
  return {
    uid, cid: b.cust.id, walk: b.cust.type === 'walk' ? { name: b.walkName, phone: b.walkPhone } : {}, group: g, note: b.note, nship: !!(b.note && b.noteOpts.ship),
    lines: b.lines.map((l) => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, ...((x) => ({ total: x - kmOf(l, g, x), ...(l.km ? { km: { ...l.km, by: undefined, v: kmOf(l, g, x), par: l.km.par == null ? undefined : b.lines.findIndex((y) => y.key === l.km!.par) } } : {}) /* KM-1 đợt 2: par = vị trí dòng hàng */ }))(calc(l, g).total), kh: khLine(l, g), note: l.note, np: l.np, wty: l.wty, ...(l.bh ? { bh: l.bh } : {}), bhn: l.bhn || undefined, as: l.as ? l.as + mpSfx(byId(l.pid), l) : l.as, pour: l.pour, appr: l.appr, cost: l.gc, pk: l.pk || undefined, pka: l.pka, wm: l.wm, di: l.di, cut: cuts[l.key], mk: l.mk, rb: l.rb, mkk: l.mkk, kq: l.kq && Array.from({ length: l.kq.length }, (_, j) => l.kq![j] ?? null), kcut: kcutOf(cuts, l.key), who: l.who, ad: l.ad || undefined, ...bqSend(l) /* BGL-1 */ })),
    discount: b.discount, discAppr: b.dap?.tok, udAppr: b.delivery.ud?.tok, pmh: b.pmh?.code, ...(b.udPh === false ? { udPh: false } : {}), kmx: kmxIds(b), usePoints: b.usePoints, delivery: b.delivery, dep: t.dep, src: b.src ? { no: b.src.no, batch: b.src.batch } : null, sd: b.sd?.id,
    ret: b.ret && { hd: b.ret.hd, back: b.ret.back, reason: b.ret.reason, appr: b.ret.appr, rows: b.ret.rq.map((q, i) => ({ i, qty: q })).filter((x) => x.qty > 0).map((x, k) => ({ ...x, refund: b.ret!.rows[k].refund })) },
    need, pay, pg: b.pg, sc: b.sc, buyer: b.buyer?.id, ref: b.ref?.id, payer: b.buyer && b.payer === 'buyer' ? 'buyer' : undefined, ptsTo: b.ptsTo === 'other' ? 'other' : undefined, pick: b.nl, po: b.po?.trim() || undefined, soan: soanOf(b) /* PS-1 nội bộ */,
    ...(b.lines.some((l) => l.hhp != null) ? { hhp: Object.fromEntries(b.lines.flatMap((l, i) => (l.hhp != null ? [[String(i), l.hhp]] : []))) } : {}), ...extra,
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
  const me = useSession().me, offS = useOff(), off = offCan(offS), [tam, setTam] = useState(''); /* OFF-1 Đợt 2 */
  useEffect(() => { if (off && offS.dev) void peek(offS.dev.no, offS.meta?.seq ?? 0).then(setTam); }, [off]); // eslint-disable-line react-hooks/exhaustive-deps
  const pos = usePos(), b = pos.bill, c = payerOf(b) /* KH-1C2 bên chịu nợ */, t = totals(b);
  /* LS-1: khách lấy sau — soạn sẵn, in tem; phần chưa trả thu khi khách đến lấy (như COD, không ghi nợ) */
  const [lay, setLay] = useState(() => { const on = (!!b.src && b.src.no === layNext.no) || (layNext.now && !b.delivery.on); layNext.no = ''; layNext.now = false; return { on, k: 1, slot: '', when: '', amt: lsAmt(), tt: lsSt() }; });
  const layOn = (v: boolean) => { setLay({ ...lay, on: v }); setPrint((x) => ({ ...x, bill: { ...x.bill, on: !v } })); if (v && pm !== 'debt' && r.paid === 0) setPm('debt'); };
  const [lt, setLt] = useState(false); /* PSD-1 W2 */
  const cod = (b.delivery.on && b.delivery.cod) || lay.on; /* Giao nhận: phần chưa trả = COD (thu khi giao / khi khách lấy) */
  const ly = lay.on || b.pgo?.how === 'lay', cu = b.pg ? b.pgo?.left ?? 0 : 0; /* DTR-1: sửa gói chờ lấy · cu = số HĐ cũ chưa thu */
  const codL = ly ? 'Thu khi khách lấy' : 'Thu khi giao (COD)';
  useEffect(() => { /* FX-2: máy quầy khác có thể vừa đổi hạn mức / thu nợ → đọc lại khách từ máy chủ; lỗi mạng thì dùng số đang có (máy chủ vẫn kiểm khi lưu HĐ) */
    if (!MOCK && c.type !== 'walk') void api.get<Customer>('sales/customers/' + encodeURIComponent(c.id)).then((x) => { custApply(x); pos.custRefresh(); }, () => {});
  }, [c.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { mm.paying = b.id; return () => { mm.paying = null; }; }, [b.id]); /* P18: đang thu tiền bill này → máy khác không nhận được */
  const ms: [Method, string, boolean?][] = [['cash', 'Tiền mặt'], ['ck', 'Chuyển khoản'], ['card', 'Thẻ'], cod ? ['debt', codL] as [Method, string] : ['debt', 'Ghi nợ', noDebt(c)], ...(c.type === 'nv' ? [['salary', 'Trừ lương', off] as [Method, string, boolean]] : [])];
  const last = c.type === 'walk' ? walkPay : c.lastPay;
  const [pm, setPm] = useState<Method>(b.given0 && !cod ? 'cash' : cod ? 'debt' : last && ms.some((m) => m[0] === last && !m[2]) ? last : 'cash'); /* bill giao có COD: mở sẵn "Thu khi giao (COD)" */
  const [mix, setMix] = useState(false), [phmNo, setPhmNo] = useState(false); /* PKH-2: "Vẫn bán khách mua nhanh" chỉ cho lần thanh toán này */
  const [given, setGiven] = useState<number | null>(b.given0?.cash ?? null); /* tiền mặt khách đưa; null = đưa đủ · PKH-1: bill đang giữ tiền đã đưa → điền sẵn */
  const [amt, setAmt] = useState<number | null>(null); /* chuyển khoản / thẻ / trừ lương (một hình thức); null = đủ */
  const [mp, setMp] = useState<Inputs>({ cash: 0, ck: 0, card: 0, salary: 0, debt: 0 }); /* trả kết hợp */
  const [notes, setNotes] = useState<Record<number, number>>(b.given0?.notes ?? {});
  const [denOpen, setDenOpen] = useState(false);
  const [debtOk, setDebtOk] = useState(false), [feeTok, setFeeTok] = useState<string>(), [pickTok, setPickTok] = useState<string>(); /* NL-1C2 */
  const [pickOk, setPickOk] = useState(''), [feeOk, setFeeOk] = useState(0); /* RS-3: Chủ / Người nhà bấm Duyệt (nhớ đúng việc đã duyệt; việc đổi thì hỏi lại) */
  const [tab, setTab] = useState<'pay' | 'prt'>('pay'); /* tab Thanh toán | In bill (Alt+I) */
  const [bk, setBk] = useState(bankDef), [qrDebt, setQrDebt] = useState(false);
  const [opts, setOpts] = useState<Record<OptKey, boolean>>({ ...c.billOpts });
  const [showGiven, setShowGiven] = useState(true); /* IN-8: mặc định in "Tiền mặt (đưa …)" + Thối lại khi khách đưa dư */
  const [ckWait, setCkWait] = useState(false), [sp, setSp] = useState<boolean | LaterInit>(false); /* DH-1 · PSD-1: SL giao sau điền sẵn từ hộp Lấy sau / Giao sau */
  /* bước 7a: lưu máy chủ — uid giữ nguyên khi bấm lại (mạng chập chờn không tạo 2 HĐ), nút bận trong lúc gửi */
  const uid = useRef(`${b.id}-${b.no}-${Date.now().toString(36)}`), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [debtTok, setDebtTok] = useState<string>();
  const [print, setPrint] = useState<Record<(typeof DOCS)[number][0], { on: boolean; size: Size; n: number }>>({
    bill: { on: !lay.on, size: 'K80', n: 1 }, pick: { on: b.delivery.on && !(b.pick && !pickChanged(b)), size: 'K80', n: 1 }, /* đã in soạn, giỏ không đổi: không in lại */ ship: { on: b.delivery.on && b.pgo?.how !== 'lay', size: 'A5', n: 1 }, war: { on: hasWar(b), size: 'A5', n: 1 }, km: { on: false, size: 'K80', n: 1 }, pmh: { on: true, size: 'K80', n: 1 } /* UD-1 đợt 2: chỉ in khi máy chủ phát phiếu */, /* KM-1 đợt 2: phiếu quà tặng riêng (bill có quà mới hiện) */ /* C12: bill có hàng bảo hành → tự tick (bỏ tick được) */
  });
  const [warl, setWarl] = useState(() => loadCfg()['Bill khách']?.show?.warl ?? true);
  /* TKM-1 K6: dòng đủ điều kiện bộ KM (bộ tắt "Tự áp") mà chưa áp, người bán chưa bấm Bỏ → nhắc, không chặn */
  const [kmSkip, setKmSkip] = useState(false), kmNo = kmSkip ? [] : b.lines.flatMap((l) => kmCan(b, l).filter((s) => !(b.kmx ?? []).some((x) => x.startsWith(`${l.key}|${s.id}|`))).map((s) => ({ l, s })));
  const [kmg, setKmg] = useState(() => loadCfg()['Bill khách']?.show?.kmg ?? true), gift0 = b.lines.some((l) => l.km && kmOf(l, groupOf(b)) > 0 && kmOf(l, groupOf(b)) >= calc(l, groupOf(b)).total); /* KM-1: bill có quà 0đ */
  const [askPh] = useState(() => c.type === 'walk' && hasWar(b) && !b.walkPhone.trim()); /* DV-C2C6: khách mua nhanh mua hàng có BH, chưa ghi SĐT → nhắc (không bắt buộc) */ /* C12: mặc định theo Mẫu in › Bill khách, đổi cho lần in này */

  const zero: Inputs = { cash: 0, ck: 0, card: 0, salary: 0, debt: 0 };
  /* MHH-1 B2 · Q1: Trừ ngay tiền hưởng người mua hộ — chỉ khi người mua hộ trả tiền / chịu nợ; bill vẫn đủ giá, phần trừ là một dòng thanh toán "hh" (không in) */
  const canNow = !!b.buyer && c === b.buyer && !cod && !off, [now, setNow] = useState<boolean | null>(null), hq = useHh(b, !!now);
  useEffect(() => { if (now == null && hq.data) setNow(canNow && hq.data.how === 'ngay'); }, [hq.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const H = now && canNow ? hq.data?.b ?? 0 : 0;
  const needAll = botOf(t.grand) - H; /* Bớt lẻ: mọi hình thức trả (trừ ngay: phần còn lại sau tiền hưởng) */
  const p: Inputs = mix ? mp : pm === 'cash' ? { ...zero, cash: given ?? needAll } : pm === 'debt' ? (cod ? { ...mp, debt: 0, salary: 0 } /* COD-1: khách trả trước / cọc, phần còn lại thu khi giao */ : zero) : { ...zero, [pm]: amt ?? needAll };
  const pay0 = (x: Inputs) => (H ? computePay(needAll, x, c, 0, cod) : computePay(t.grand, x, c, undefined, cod));
  const r0 = pay0(p), r = H ? { ...r0, diff: botOf(t.grand) - t.grand } : r0, payOut = { ...(cod ? { ...p, debt: 0, cod: r.debt } : { ...p, debt: r.debt }), ...(H ? { hh: H } : {}) };
  const exact = !mix && pm === 'cash' && given == null;
  const choose = (m: Method) => { if (ms.find((x) => x[0] === m)?.[2]) return; if (m === 'debt' && cod && (mix || pm !== 'debt')) setMp(zero); setPm(m); setMix(false); setGiven(null); setAmt(null); setNotes({}); };
  const setNote = (v: number, q: number) => {
    const n = { ...notes }; if (q > 0) n[v] = q; else delete n[v];
    const sum = Object.entries(n).reduce((s, [k, x]) => s + +k * x, 0);
    setNotes(n); if (mix) setMp((x) => ({ ...x, cash: sum })); else setGiven(sum || null);
  };
  const rest = (m: Method) => setMp((x) => { const others = Object.entries(x).reduce((s, [k, v]) => s + (k === m ? 0 : v), 0); return { ...x, [m]: Math.max(0, pay0({ ...x, [m]: 0 }).need - others) }; });
  const startMix = () => { setMp(p); setMix(true); };
  /* Bớt nhanh: điền đúng số vào ô Giảm giá của giỏ (một cơ chế với Giảm giá; giá sàn / quyền như cũ) */
  const botTo = (x: number) => {
    const add = t.grand - x; pos.setDisc({ type: 'vnd', val: t.disc + add }, () => { setAmt(null); setGiven(null); pos.toast(`Bớt ${fmt(add)}đ → thu ${fmt(x)}đ (ghi vào Giảm giá)`); });
  };
  const bank = banks()[bk] ?? banks()[0];
  const memo = off ? tam : 'HD B' + b.no; /* OFF-1: nội dung chuyển khoản = số tạm */
  const qrPrint = () => { if (bank && p.ck > 0) void printDoc(qrDoc(bank, p.ck, memo), pos.toast).then((m) => m && pos.toast(m)); };
  /* khối QR chuyển khoản: mã VietQR có sẵn số tiền + nội dung; chưa khai tài khoản thì báo (không có QR) */
  const ckw = off ? <div className="alert warn !block" data-testid="py-ckoff">Máy không tự biết tiền đã về. Xem điện thoại nhận tiền trước khi giao hàng. Bill ghi "chờ đối soát".</div> : <label className="flex items-center gap-2 min-h-8 cursor-pointer text-[12.5px]" title="P12: hoá đơn vẫn hoàn tất; khoản này vào Việc cần làm › Chuyển khoản chờ"><input type="checkbox" checked={ckWait} onChange={(e) => setCkWait(e.target.checked)} data-testid="py-ckw" />Chưa thấy tiền về, đối soát sau</label>;
  const qrBox = (v: number) => !bank ? (<>
    <div className="alert warn mt-2 !block" data-testid="pay-nobank">Chưa khai tài khoản nhận chuyển khoản. {pos.role === 'chu' ? <a className="underline" href="#/mau-in">Khai ở Hệ thống › Mẫu in › Thông tin cửa hàng</a> : 'Nhờ Chủ khai ở Hệ thống › Mẫu in › Thông tin cửa hàng'}.</div>
    {v > 0 && ckw}</>
  ) : v > 0 ? (
    <div className="flex gap-3 items-start mt-2 text-[12.5px] max-sm:flex-col max-sm:items-center max-sm:text-center" data-testid="pay-qrbox">
      <div className="flex-none border-2 border-fg rounded-md p-1 bg-white" data-testid="pay-qrimg" data-qr={vietqr(bank, v, memo)} dangerouslySetInnerHTML={{ __html: qrSvg(vietqr(bank, v, memo), 150) }} />
      <div className="flex flex-col gap-1 min-w-0">
        <span className="text-[11.5px] text-muted">Khách mở app ngân hàng, quét mã: tự điền số tiền + nội dung</span>
        <b className="num text-[22px]" data-testid="pay-qr">{fmt(v)}đ</b><span>Nội dung <b>"{memo}"</b></span>
        {banks().length > 1 ? <select className="fld !h-8" aria-label="Tài khoản nhận" data-testid="pay-bank" value={bk} onChange={(e) => setBk(+e.target.value)}>{banks().map((x, i) => <option key={i} value={i}>{x.bank} · {x.no}</option>)}</select>
          : <span className="text-[11.5px]">{bank.bank} · {bank.no}</span>}
        <span className="text-[11.5px]">Chủ TK: <b>{bank.name}</b></span>
        <button type="button" className="btn sm" disabled={off} data-k="q" data-testid="pay-qrprint" title="In phiếu QR khổ K80 cho khách quét tại quầy (Alt+Q)" onClick={qrPrint}><Printer />In QR cho khách<K>Alt+Q</K></button>
        <span className="text-[11.5px] text-muted">Thấy tiền về trên app ngân hàng thì bấm HOÀN TẤT.</span>
        {ckw}
      </div></div>
  ) : <p className="text-[11.5px] text-muted mt-1.5 mb-0">Nhập số tiền chuyển khoản để hiện mã QR.</p>;

  const limitBad = r.debtErr === 'limit' && !debtOk;
  const why: React.ReactNode[] = [];
  if (r.change < 0 && !r.debtAuto) why.push(`Khách còn thiếu ${fmt(-r.change)}đ${noDebt(c) ? ' (khách mua nhanh không ghi nợ)' : ''}`);
  if (r.debtErr === 'none') why.push('Khách mua nhanh không được ghi nợ');
  if (limitBad) why.push(<>Nợ {fmt(c.debt)} + bill này {fmt(r.debt)} vượt hạn mức {fmt(c.limit)}đ. {off && !pos.can('no_vuot') ? <span data-testid="py-lim">Thu bớt ít nhất <b>{fmt(r.curDebt - c.limit)}đ</b>, hoặc chờ có máy chủ để Chủ duyệt.</span> : <button className="btn sm" onClick={() => (pos.can('no_vuot') ? setDebtOk(true) : askPin('Vượt hạn mức nợ. Cần Người nhà/Chủ duyệt.', (tok) => { setDebtOk(true); setDebtTok(tok); }))}>{pos.can('no_vuot') ? 'Duyệt vượt hạn mức' : 'Người nhà / Chủ duyệt (PIN)'}</button>}</>);
  /* NL-1C2 người lấy hàng (máy chủ kiểm lại): ghi nợ phải chọn người; người chỉ lấy hàng đã trả / vượt hạn mức mỗi lần / người lạ → PIN (Chủ / Người nhà đang đăng nhập: tự duyệt) */
  const nlw = nlNeed(c.pick, b.nl, r.debt);
  if (c.pick?.po && !b.po?.trim()) why.push(<span data-testid="po-need">Khách này bắt buộc Số đơn khách (ô "Số đơn khách" ở giỏ)</span>); /* NL-1C4 */
  if (nlw === 'chon') why.push(<span data-testid="nl-need">Ghi nợ: chọn người lấy hàng (ô "Người lấy" ở giỏ)</span>);
  else if (nlw && pos.role === 'nv' && !pickTok) why.push(<span data-testid="nl-need">{nlw}. <button className="btn sm" disabled={off} data-testid="nl-pin" onClick={() => askPin(nlw + '.', (tok) => setPickTok(tok))}>Người nhà / Chủ duyệt (PIN)</button></span>);
  else if (nlw && pos.role !== 'nv' && pickOk !== nlw) why.push(<span data-testid="nl-need">{noPin(nlw)}{r.debt > 0 ? ` · nợ ${fmt(r.debt)}đ` : ''}. <button className="btn sm" data-testid="nl-ok" onClick={() => setPickOk(nlw)}>Duyệt</button></span>);
  /* DV-4: dòng phí trả sửa bớt dưới mức phải thu → nhân viên cần PIN (máy chủ kiểm lại) */
  const feeLow = b.lines.filter((l) => l.feeMin != null && calc(l, groupOf(b)).total < l.feeMin).length;
  if (feeLow && !pos.can('bot_phi') && !feeTok) why.push(<>Bớt phí kiểm tra / bảo hành ({feeLow} dòng) cần Người nhà / Chủ duyệt. <button className="btn sm" data-testid="fee-pin" onClick={() => askPin('Bớt phí kiểm tra / bảo hành. Cần Người nhà/Chủ duyệt.', (tok) => setFeeTok(tok))}>Người nhà / Chủ duyệt (PIN)</button></>);
  else if (feeLow && pos.role !== 'nv' && feeOk !== feeLow) why.push(<>Bớt phí kiểm tra / bảo hành dưới mức phải thu ({feeLow} dòng). <button className="btn sm" data-testid="fee-ok" onClick={() => setFeeOk(feeLow)}>Duyệt</button></>);
  payBlock(b).forEach((x) => why.push(x));
  if (lay.on && b.cust.type === 'walk' && !b.walkName.trim() && !b.walkPhone.trim()) why.push(<span data-testid="ls-need">Khách lấy sau: ghi nhận dạng hoặc SĐT khách (in lên tem)</span>);
  if (now && canNow && (hq.isFetching || hq.data?.b == null)) why.push('Đang tính tiền hưởng trừ ngay…');
  const ok = !why.length;
  /* BG-2 ("đồng ý" 2026-11-28): khách có báo giá đã chốt, chờ lập bill, mà bill này không nạp từ báo giá nhưng có đủ món của nó → nhắc gắn HĐ vào báo giá */
  const bgW = !b.src && b.cust.type !== 'walk' ? pos.docs.find((d) => waitLink(d) && d.cid === b.cust.id && d.lines.some((l) => (l.cq ?? l.qty) > 0)
    && d.lines.filter((l) => (l.cq ?? l.qty) > 0).every((l) => b.lines.some((x) => x.pid === l.pid && (x.vid ?? null) === (l.vid ?? null)))) : undefined;
  const [bgOn, setBgOn] = useState(true);

  /* GN2-6: np = LƯU · không in (Ctrl+Enter) — lưu hoá đơn y như HOÀN TẤT nhưng không gửi phiếu in nào */
  const finish = async (np = false) => {
    if (!ok || busy) return;
    if (!mix) { if (c.type === 'walk') walkPay = pm; else c.lastPay = pm; }
    const paidReal = p.cash + p.ck + p.card, cuts = pos.cutsOf(b.lines);
    let no = String(++invoiceSeq), retNo: string | undefined, ship: string | undefined, ph: Vc | undefined;
    const rc = (x: Partial<Receipt>): Receipt => ({
      no, retNo, ship, ph, saved: !MOCK, cuts, bill: structuredClone(b), need: r.need + H, diff: r.diff, pay: payOut, change: r.change,
      earn: earnPoints(ptsOf(b).member, paidReal, r.need), ptsUsed: t.pts / pointRule.valuePerPoint, opts, notes, given: showGiven, ckWait: ckWait && p.ck > 0, qrDebt: qrDebt && r.debt > 0 && !!bank, warl, kmg, bhn: print.war.on,
      docs: np ? 'không in' : DOCS.filter(([k]) => print[k].on).map(([k, n]) => `${n} (${print[k].size} × ${print[k].n})`).join(' · ') || 'không in',
      prints: np ? [] : DOCS.filter(([k]) => print[k].on).map(([k]) => ({ k, size: print[k].size, n: print[k].n })), ...x,
    });
    if (!MOCK) {
      setBusy(true); setErr('');
      const body = saleBody(print.war.on ? b : { ...b, lines: b.lines.map(({ bhn: _, ...l }) => l) } /* BHI-1 bỏ tick Phiếu BH: không lưu ghi chú */, uid.current, r.need + H, payOut, { ...(H ? { hhNow: true } : {}), ...(lay.on ? { lay: { k: lay.k, slot: lay.slot.trim(), when: lay.when } } : {}), debtAppr: debtTok, pickAppr: pickTok, ...(b.sc ? { sc: { ...b.sc, appr: feeTok } } : {}), lastPay: mix ? undefined : pm, given: p.cash ? { cash: p.cash, notes, change: Math.max(0, r.change) } : null, ckWait: (off || ckWait) && p.ck > 0 }, pos.cutPlans());
      /* OFF-1 Đợt 2: lưu trên máy này với đúng uid đã thử gửi → máy chủ có ghi rồi thì lần gửi bù vẫn ra một HĐ */
      const local = async () => {
        if (!me) throw new Error('Chưa đăng nhập');
        const q = await offSell(b.id, (tm) => ({ uid: uid.current, by: me.id, who: me.name, need: r.need, pay: payOut, change: Math.max(0, r.change), cust: c.type === 'walk' ? b.walkName || 'Khách mua nhanh' : c.name, eff: pos.offEff(b, c.id, r.debt),
          body: { ...body, ckWait: p.ck > 0, lines: body.lines.map((l, i) => ({ ...l, nm: lineName(b.lines[i]) })) }, r: rc({ no: tm, tam: tm, ckWait: p.ck > 0, prints: [] }) }));
        pos.cutLoad(); pos.custRefresh(); onDone(q.r!);
      };
      if (off) { try { await local(); } catch (e) { setBusy(false); setErr('Máy không ghi được bill xuống đĩa: ' + (e instanceof Error ? e.message : String(e)) + '. Chưa bán, giỏ còn nguyên.'); } return; }
      const tiep = offBan(offNow()) && !offWhy(b).length && !lay.on && !H; /* mất máy chủ đúng lúc bấm: chờ tối đa 8 giây rồi lưu trên máy */
      try {
        const go = post<{ no: string; ret?: string; doc?: Doc; docs?: Doc[]; ship?: string; ph?: Vc }>('sales/invoices', body);
        const res = await (tiep ? Promise.race([go, new Promise<never>((_, bad) => setTimeout(() => bad(new ApiErr('offline', 'Máy chủ không trả lời trong 8 giây')), 8000))]) : go);
        no = res.no; retNo = res.ret; ship = res.ship; ph = res.ph;
        if (lay.on && ship) void lsPrint({ no: ship, name: b.cust.type === 'walk' ? b.walkName : b.cust.name, phone: b.cust.type === 'walk' ? b.walkPhone : b.cust.phone ?? '', k: lay.k, left: (payOut as { cod?: number }).cod ?? 0, slot: lay.slot, by: store.user }, lay.amt, pos.toast, lay.tt);
        res.docs?.forEach((x) => pos.docPut(x)); /* BGL-1: báo giá lấy giá theo dòng → đã chốt */
        if (res.doc) pos.docPut(res.doc); /* bước 7c: phiếu gốc (SL chốt / đã giao / cọc) do máy chủ cập nhật cùng lần lưu */
        pos.cutLoad(); /* 7d: đoạn dở / cuộn nguyên sau khi máy chủ cắt */
        if (bgOn && bgW) { const inv = res.no; void pos.docAct(bgW.no, { a: 'link', inv }).then(() => pos.toast(`${bgW.no}: đã gắn ${inv}`), (e) => pos.toast(`Chưa gắn ${bgW.no}: ` + (e instanceof Error ? e.message : String(e)))); } /* BG-2 */
      } catch (e) {
        if (tiep && e instanceof ApiErr && e.code === 'offline') { try { await local(); return; } catch { /* không ghi được đĩa: báo lỗi như cũ, bấm lại cùng uid */ } }
        setBusy(false);
        if (e instanceof ApiErr && e.code === 'cut_changed') { const { pid, ...c } = e.details as { pid: string } & NonNullable<Product['cut']>; pos.cutLoad({ [pid]: c }); }
        setErr(saleErr(e, () => { pos.edit((x) => x.lines.forEach((l) => { if (l.approved) { l.approved = false; l.appr = undefined; } })); setDebtOk(false); setDebtTok(undefined); setFeeTok(undefined); setPickTok(undefined); }));
        return;
      }
    }
    onDone(rc({}));
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;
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
  /* GN2-6: Ctrl+Enter = lưu không in — bắt trước phím chung "Ctrl+Enter = nút chính" (ui/Keys). Nút "LƯU · không in" bỏ (người dùng 2026-11-20: hộp in sau HOÀN TẤT đã hỏi in hay không), phím giữ */
  const save = useRef<(e: KeyboardEvent) => void>(() => {});
  save.current = (e) => {
    if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || document.querySelectorAll('[data-modal]').length > 1) return;
    e.preventDefault(); e.stopPropagation(); if (!ok) return;
    (document.activeElement as HTMLElement)?.blur?.(); setTimeout(() => void finishRef.current(true)); /* sau phím: hộp hoá đơn không nhận nhầm Enter */
  };
  useEffect(() => { const f = (e: KeyboardEvent) => save.current(e); document.addEventListener('keydown', f, true); return () => document.removeEventListener('keydown', f, true); }, []);

  const big = (lb: string, v: number, bad = false) => <div className={`flex justify-between items-baseline border-t-2 ${bad ? 'border-dashed border-danger' : 'border-fg'} pt-1.5 mt-2`} data-testid="pay-change"><b>{lb}</b><b className={`num text-[28px] ${bad ? 'text-danger' : ''}`}>{fmt(v)}đ</b></div>;
  const field = (m: Method, label: string, v: number | null, set: (x: number | null) => void, ph?: string) => (
    <div className="flex items-center gap-2 mt-2">
      <label className="w-[96px] flex-none text-[12.5px] text-muted" htmlFor={'py-' + m}>{label}</label>
      <NumInput id={'py-' + m} money autoFocus={!mix && (pm === m || (cod && pm === 'debt' && m === 'cash')) /* POS-1 A4: COD → con trỏ ở ô trả trước */} className="fld !h-12 !text-[22px] font-bold text-right num touch-in" value={v} placeholder={ph}
        live={(x) => { set(x); if (m === 'cash') setNotes({}); }} onCommit={set} />
      {mix && <button className="btn sm flex-none" onMouseDown={(e) => e.preventDefault()} onClick={() => rest(m)}>＋ phần còn thiếu</button>}
    </div>
  );
  const pv = (k: OptKey) => opts[k];
  const prSum = `In: ${DOCS.filter(([k]) => print[k].on).map(([k, n]) => `${n.replace(' (nội bộ)', '')} ${print[k].size} × ${print[k].n}`).join(' · ') || 'không in'} · ${pv('oldDebt') || pv('newDebt') || pv('curDebt') ? 'hiện nợ' : 'ẩn nợ'}, ${pv('earn') || pv('curPts') ? 'hiện điểm' : 'ẩn điểm'}${showGiven ? ', in tiền khách đưa' : ''}${qrDebt && r.debt > 0 ? ', QR trả nợ' : ''}`;

  return (
    <Modal size="md" title={<>{'Thanh toán · ' + c.name}{off && <> <span className="tag warn max-sm:hidden" data-testid="py-off">Mất máy chủ · lưu trên máy</span></>}</>} onClose={onClose}
      footer={<div className="w-full flex flex-col gap-2">
        {b.lines.some((l) => l.bqx === true) && <div className="alert warn !block" role="status" data-testid="pay-bqx"><b>{b.lines.filter((l) => l.bqx === true).length} dòng có báo giá ĐT chưa xác nhận</b> (đang tính giá thường). Đóng hộp, bấm nhãn "Có BG ĐT · chưa xác nhận" trên dòng giỏ để hỏi khách.</div>}
        {bgW && <label className="alert warn !flex items-start gap-2 cursor-pointer" data-testid="pay-bg"><input type="checkbox" className="mt-1" checked={bgOn} onChange={(e) => setBgOn(e.target.checked)} />
          <span>Khách có <b>{bgW.no}</b> đã chốt, chờ lập bill · bill này có đủ món của báo giá → <b>gắn HĐ này vào {bgW.no}</b> (hết chờ lập bill)</span></label>}
        {kmNo.length > 0 && <div className="alert warn !block" role="status" data-testid="pay-kmno"><b>KM chưa áp:</b>{kmNo.map(({ l, s }) => <div key={l.key + s.id} className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 [overflow-wrap:anywhere]">{byId(l.pid).name} · bộ "{s.n}" (khách đủ điều kiện)</span>
          <button type="button" className="btn sm max-sm:min-h-11" data-kmno={s.id} onClick={() => pos.edit((y) => { const z = y.lines.find((x) => x.key === l.key); if (z) kmApply(y, z, s.id); })}>Áp ngay</button></div>)}
          <button type="button" className="btn sm mt-1 max-sm:min-h-11" data-testid="pay-kmno-x" onClick={() => setKmSkip(true)}>Bỏ qua</button></div>}
        {!ok && <div className="alert bad !block" role="status" data-testid="pay-why"><b>Chưa hoàn tất được:</b>{why.map((x, i) => <div key={i}>{x}</div>)}</div>}
        {err && <div className="alert bad !block" role="alert" data-testid="pay-err"><b>Chưa lưu được hoá đơn:</b> {err}</div>}
        {/* tóm tắt in nằm ngay trên HOÀN TẤT, tab nào cũng thấy; bấm = sang tab In bill */}
        <button type="button" className="w-full text-left rounded-lg border border-dashed border-line px-2 py-1 text-[11.5px] cursor-pointer hover:border-fg" data-testid="pay-print" title="Bấm: tab In bill (Alt+I)" onClick={() => setTab('prt')}>{off ? 'Chưa in được khi mất kết nối · có máy chủ lại thì in ở Hoá đơn, tìm bằng số tạm' : prSum}</button>
        <div className="flex flex-wrap justify-end gap-2 items-center"><span className="text-[11px] text-muted mr-auto max-lg:hidden">Alt+1…{ms.length} hình thức · Alt+K kết hợp · Alt+I in · Enter hoàn tất · Ctrl+Enter lưu không in</span>
          <button className="btn" onClick={onClose}>Quay lại</button>
          <button id="py-ok" className="btn pri xl" disabled={!ok || busy} aria-busy={busy} onClick={() => void finish()}>{busy ? 'ĐANG LƯU…' : r.debtAuto ? `${cod ? (ly ? 'THU KHI LẤY' : 'THU KHI GIAO') : 'GHI NỢ'} ${fmt(r.debtAuto)} & HOÀN TẤT` : 'HOÀN TẤT'}{off && !busy && ' · LƯU TRÊN MÁY'}{/* người dùng 2026-12-16: COD không ghi "ghi nợ" (dễ hiểu lầm) */}{!busy && <span className="max-sm:hidden"> · Enter</span>}</button></div>
      </div>}>
      <div className="flex gap-1 border-b-2 border-fg -mt-1 mb-2" role="tablist" aria-label="Thanh toán / In bill">
        {([['pay', 'Thanh toán'], ['prt', 'In bill']] as const).map(([k, n]) => <button key={k} type="button" role="tab" id={'py-t-' + k} aria-selected={tab === k}
          className={`btn !rounded-b-none !border-b-0 ${tab === k ? 'pri' : 'ghost'}`} aria-pressed={tab === k} onClick={() => setTab(k)}>{n}{k === 'prt' && <span className="text-[10.5px] opacity-70">· Alt+I</span>}</button>)}
      </div>
      <div role="tabpanel" hidden={tab !== 'pay'} data-testid="pay-tab">
      {/* PKH-1 W4 lớp 2: khách mua nhanh có SĐT trùng hồ sơ (chưa bấm "Không phải") → nhắc lại, không chặn */}
      {b.cust.type === 'walk' && ph9(b.walkPhone) && !phmNo && (() => { const ms = phoneMatch(b.walkPhone); return ms.length > 0 && <div className="alert warn !block mb-2 text-[12.5px]" role="status" data-testid="pay-phm">
        <b>SĐT {b.walkPhone} là của {ms.map((x) => x.name).join(' / ')}</b> — bán khách mua nhanh thì không cộng điểm, không ghi nợ, không theo giá nhóm của khách.
        <div className="flex flex-wrap gap-1.5 mt-1">{ms.map((x) => <button key={x.id} type="button" className="btn sm pri max-sm:min-h-11" data-testid="pay-phm-use" onClick={() => { pos.setCust(x); onClose(); pos.toast(`Đã dùng hồ sơ ${x.name} · xem lại giá rồi thanh toán`); }}>Dùng hồ sơ {x.name}</button>)}
          <button type="button" className="btn sm max-sm:min-h-11" data-testid="pay-phm-no" onClick={() => setPhmNo(true)}>Vẫn bán khách mua nhanh</button></div></div>; })()}
      {off && r.debt > 0 && c.type !== 'walk' && <div className="alert !block !border-line mb-2" data-testid="py-debtoff"><b>{c.name}</b> · nợ lúc {whenAt(offS.meta!.at)} cộng bill máy này vừa ghi: {fmt(c.debt)}đ<br />Thêm bill này: <b>{fmt(r.curDebt)}đ / hạn mức {fmt(c.limit)}đ</b></div>}
      {!b.delivery.on && <div className="rounded-lg border border-line px-2 py-1.5 mb-2 text-[12.5px]" data-testid="ls-box">
        <div className="flex flex-wrap items-center gap-2"><b>Nhận hàng</b>
          <span className="inline-flex rounded-lg border border-line overflow-hidden" role="radiogroup" aria-label="Nhận hàng">
            {([[false, 'Lấy ngay'], [true, lay.on ? 'Khách lấy sau' : 'Lấy sau / Giao sau…']] as const).map(([v, t]) => <button key={String(v)} type="button" role="radio" aria-checked={lay.on === v} data-testid={v ? 'ls-on' : 'ls-off'}
              className={`btn sm !rounded-none !border-0 max-sm:min-h-11 ${lay.on === v ? 'pri' : ''}`} onClick={() => (v && !lay.on && !b.src && !b.mk ? setLt(true) /* PSD-1 W2: một hộp Lấy sau / Giao sau */ : layOn(v))}>{t}</button>)}
          </span>{lay.on && <span className="text-muted">soạn sẵn · in tem dán gói · quét tem khi khách đến</span>}</div>
        {lay.on && <div className="flex flex-wrap items-end gap-2 mt-1.5">
          <label className="flex flex-col gap-0.5 text-[11.5px] text-muted">Số kiện<NumInput id="ls-k" className="fld !h-9 !w-16 text-right num text-fg" value={lay.k} onCommit={(v) => setLay({ ...lay, k: Math.max(1, Math.min(99, Math.round(v ?? 1))) })} /></label>
          <label className="flex flex-col gap-0.5 text-[11.5px] text-muted flex-[1_1_130px] min-w-0">Để ở (tuỳ)<input id="ls-slot" className="fld !h-9 text-fg" maxLength={60} placeholder="VD kệ chờ lấy A2" value={lay.slot} onChange={(e) => setLay({ ...lay, slot: e.target.value })} /></label>
          <label className="flex flex-col gap-0.5 text-[11.5px] text-muted">Hẹn lấy (tuỳ)<input id="ls-when" type="date" className="fld !h-9 !w-auto text-fg" value={lay.when} onChange={(e) => setLay({ ...lay, when: e.target.value })} /></label>
          <label className="inline-flex items-center gap-1.5 min-h-9 max-sm:min-h-11 cursor-pointer"><input type="checkbox" id="ls-tt" className="size-4" checked={lay.tt} onChange={(e) => { setLay({ ...lay, tt: e.target.checked }); setLsSt(e.target.checked); }} />Đã / chưa TT trên tem</label>
          <label className={`inline-flex items-center gap-1.5 min-h-9 max-sm:min-h-11 cursor-pointer ${lay.tt ? '' : 'opacity-50'}`}><input type="checkbox" id="ls-amt" className="size-4" disabled={!lay.tt} checked={lay.amt} onChange={(e) => { setLay({ ...lay, amt: e.target.checked }); setLsAmt(e.target.checked); }} />Số tiền chưa TT trên tem</label>
        </div>}
        {lay.on && b.cust.type === 'walk' && <div className="flex flex-wrap gap-1.5 mt-1.5" data-testid="ls-walk">
          <input id="ls-wnm" className="fld !h-9 flex-[1_1_140px] min-w-0" autoComplete="off" aria-label="Nhận dạng khách (in lên tem)" placeholder="Nhận dạng: tên, áo xanh, xe tải…" value={b.walkName} onChange={(e) => { const v = e.target.value; pos.edit((x) => { x.walkName = v; }); }} onBlur={() => pos.edit(phMove)} />
          <input id="ls-wph" className="fld !h-9 flex-[1_1_140px] min-w-0" inputMode="tel" autoComplete="off" aria-label="SĐT khách (in 4 số cuối lên tem)" placeholder="SĐT (tuỳ)" value={b.walkPhone} onChange={(e) => { const v = e.target.value; pos.edit((x) => { x.walkPhone = v; }); }} />
          <span className="basis-full text-[11.5px] text-muted">Nhận dạng hoặc SĐT (một trong hai) để in lên tem.</span></div>}
      </div>}
      {askPh && <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-dashed border-line px-2 py-1.5 mb-2 text-[12.5px]" data-testid="py-ph">
        <span className="flex-[1_1_100%]">Hàng có bảo hành: ghi SĐT để tra BH sau <span className="text-muted">(không bắt buộc)</span></span>
        <input id="py-wph" className="fld !h-9 flex-[1_1_140px] min-w-0" inputMode="tel" autoComplete="off" aria-label="SĐT khách mua nhanh (tra bảo hành)" placeholder="SĐT khách" value={b.walkPhone}
          onChange={(e) => { const v = e.target.value; pos.edit((x) => { x.walkPhone = v; }); }} />
        <input id="py-wnm" className="fld !h-9 flex-[1_1_140px] min-w-0" autoComplete="off" aria-label="Tên khách mua nhanh" placeholder="Tên (tuỳ)" value={b.walkName}
          onChange={(e) => { const v = e.target.value; pos.edit((x) => { x.walkName = v; }); }} /></div>}
      {b.buyer && (pos.role === 'nv' || (hq.data?.b ?? 0) > 0) && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line px-2 py-1.5 mb-2 text-[12.5px]" role="radiogroup" aria-label="Tiền hưởng người mua hộ" data-testid="py-hh">
        <span className="flex-[1_1_100%] text-muted">Tiền hưởng {b.buyer.name}{pos.role !== 'nv' && hq.data?.b != null && <> · <b className="num text-fg">{fmt(hq.data.b)}đ</b></>}</span>
        <label className="inline-flex items-center gap-1.5 min-h-9 cursor-pointer"><input type="radio" name="py-hh" id="py-hh-sau" checked={!now || !canNow} onChange={() => setNow(false)} />Hưởng sau <span className="text-muted">· cộng vào sổ</span></label>
        <label className={`inline-flex items-center gap-1.5 min-h-9 ${canNow ? 'cursor-pointer' : 'opacity-50'}`}><input type="radio" name="py-hh" id="py-hh-ngay" disabled={!canNow} checked={!!now && canNow} onChange={() => setNow(true)} />Trừ ngay
          <span className="text-muted">· {canNow ? 'người mua hộ đưa ít hơn' : 'chỉ khi người mua hộ trả tiền / chịu nợ'}</span></label>
        {H > 0 && <span className="flex-[1_1_100%] flex justify-between num" data-testid="py-hh-now"><span>Trừ tiền hưởng</span><b>−{fmt(H)}đ</b></span>}
        {H > 0 && <span className="flex-[1_1_100%] text-[11.5px] text-muted">Bill in cho khách vẫn đủ giá {fmt(botOf(t.grand))}đ, không ghi tiền hưởng.</span>}</div>}
      {(!off || b.pmh) && <VcBox later={r.debt > 0 || !!cod} />}
      <div className="flex justify-between items-baseline"><b>{cu > 0 ? (b.ret ? 'THU THÊM (chênh lệch)' : 'THU THÊM') : 'CẦN THU'}</b><span className="num text-[34px] font-extrabold leading-tight" data-testid="pay-need">{fmt(r.need)}đ</span></div>
      {cu > 0 && <div className="alert warn !block my-1.5 text-[12.5px]" data-testid="pay-cu">
        <div className="flex justify-between gap-2"><span>HĐ cũ chưa thu ({b.pg})</span><b className="num">{fmt(cu)}đ</b></div>
        <div className="flex justify-between gap-2"><span>Còn thu {choNoi(b.pgo)} (cả HĐ cũ)</span><b className="num text-[17px]" data-testid="pay-cu-con">{fmt(cu + Math.max(0, r.debt))}đ</b></div></div>}
      {r.need > 0 && botTargets(r.need).length > 0 && <div className="flex flex-wrap justify-end items-center gap-1 text-[11.5px]" data-testid="pay-bot"><span className="text-muted">Bớt nhanh:</span>
        {botTargets(r.need).map((x, i) => <button key={x} type="button" className="btn sm num" data-bot={x} data-k={i ? undefined : 'b'} title={i ? undefined : 'Alt+B'} onClick={() => botTo(x)}>→ {fmt(x)}</button>)}</div>}
      <div className="text-[11.5px] text-muted num">
        Tạm tính {fmt(t.sub + t.km)}{t.km > 0 && <> · KM / tặng −{fmt(t.km)}</>}{t.disc > 0 && <> · giảm −{fmt(t.disc)}</>}{t.pts > 0 && <> · đổi điểm −{fmt(t.pts)}</>}{t.fee > 0 && <> · phí giao +{fmt(t.fee)}</>}{t.dep > 0 && <> · trừ cọc {b.src!.no} −{fmt(t.dep)}</>}
        {r.diff !== 0 && <> · tự bớt lẻ {fmt(r.diff)}</>}{b.src && b.src.dep > t.dep && <><br /><b>Cọc dư {fmt(b.src.dep - t.dep)}đ</b>: hoàn khách khi lập bill cuối</>}
      </div>

      <div className="grid gap-1.5 mt-3" style={{ gridTemplateColumns: `repeat(${ms.length}, minmax(0,1fr))` }} role="radiogroup" aria-label="Hình thức thanh toán">
        {ms.map(([m, n, dis], i) => (
          <button key={m} role="radio" aria-checked={!mix && pm === m} data-pm={m} disabled={dis} title={dis ? (m === 'salary' ? 'Cần máy chủ · đang mất kết nối' : 'Khách mua nhanh không ghi nợ') : `Alt+${i + 1}`}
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
        {/* PKH-1 W4: khách đã đưa tiền, muốn mua thêm → giữ số tiền trên bill (chưa vào sổ quỹ), về giỏ */}
        {given != null && !lay.on && <button type="button" className="btn w-full mt-1.5 max-sm:min-h-11" id="py-keep" onClick={() => { const g = given; pos.edit((x) => { x.given0 = { cash: g, notes }; }); onClose(); pos.toast(`Giữ ${fmt(g)}đ khách đã đưa trên bill · thêm hàng rồi thanh toán lại`); }}>Khách mua thêm · giữ tiền đã đưa</button>}
      </> : pm === 'debt' && cod ? <>
        {/* COD-1 ("duyệt COD-1 code thẳng" 2026-12-16): khách trả trước / cọc ngay trong lựa chọn COD (không phải bấm Trả kết hợp); để trống = 0 */}
        <div className="rounded-lg border border-line p-2 mt-2" data-testid="pay-pre"><b className="text-[12.5px]">Khách trả trước / cọc <span className="font-normal text-muted">(để trống = 0)</span></b>
          {field('cash', 'Tiền mặt', mp.cash || null, (x) => setMp((y) => ({ ...y, cash: x ?? 0 })))}
          {field('ck', 'Chuyển khoản', mp.ck || null, (x) => setMp((y) => ({ ...y, ck: x ?? 0 })))}
          {field('card', 'Thẻ', mp.card || null, (x) => setMp((y) => ({ ...y, card: x ?? 0 })))}
          {mp.ck > 0 && qrBox(mp.ck)}
        </div>
        <p className="mt-2 mb-0 text-[12.5px]" data-testid="pay-cod">{r.debt <= 0 ? <>Khách trả đủ: không còn thu {ly ? 'khi lấy' : 'khi giao'}.</> : ly ? <>Thu <b>{fmt(r.debt)}đ</b> khi khách đến lấy (quét tem ở POS). Không ghi nợ khách.</> : <>Người giao thu <b>{fmt(r.debt)}đ</b> khi giao (theo dõi ở Giao nhận, nộp lại vào Sổ quỹ). Không ghi nợ khách.</>}</p>
      </>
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

      {!mix && pm === 'debt' ? (cod && r.paid - r.debtAuto > 0 ? (r.debtAuto ? big(`TRẢ TRƯỚC ${fmt(r.paid - r.debtAuto)} · ${ly ? 'THU KHI LẤY' : 'NGƯỜI GIAO THU'}`, r.debtAuto) : big(r.change > 0 ? 'TRẢ ĐỦ · THỐI LẠI' : 'TRẢ ĐỦ · KHÔNG THU KHI GIAO', r.change))
        : big(cod ? (ly ? 'THU KHI KHÁCH LẤY TOÀN BỘ' : 'THU KHI GIAO (COD) TOÀN BỘ') : 'GHI NỢ TOÀN BỘ', r.debtAuto)) : exact ? big('Khách đưa đủ · không thối', 0) : r.debtAuto ? big(cod ? (ly ? 'THIẾU → THU KHI KHÁCH LẤY' : 'THIẾU → THU KHI GIAO (COD)') : 'THIẾU → TỰ GHI NỢ', r.debtAuto) : r.change >= 0 ? big('THỐI LẠI', r.change) : big('CÒN THIẾU', -r.change, true)}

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
      <div className="text-[11.5px] text-muted mt-1" data-testid="pay-debtln">{cod ? <>Không ghi nợ {c.name}{r.debt > 0 && <> · {ly ? 'thu khi khách lấy' : 'người giao thu'} <b className="num">{fmt(r.debt)}đ</b></>}</> : <>Công nợ {c.name}: {r.debt > 0 && !r.debtErr ? `sau bill này ${fmt(r.curDebt)} / hạn mức ${fmt(c.limit)} ✔` : noDebt(c) ? 'không ghi nợ' : `không ghi nợ thêm · đang nợ ${fmt(c.debt)}`}</>}</div>

      </div>
      {/* tab In bill: đủ tuỳ chọn, không phải cuộn (thay "✎ Đổi" mở cuối hộp) */}
      <div role="tabpanel" hidden={tab !== 'prt'} className="grid gap-2 sm:grid-cols-2 text-[11.5px]" data-testid="pay-prt">
        <div className="rounded-lg border border-line p-2 flex flex-col gap-0.5"><b>Nội dung bill khách</b>
          {OPTS.map(([k, l]) => <label key={k} className="flex gap-2"><input type="checkbox" checked={opts[k]} onChange={(e) => setOpts({ ...opts, [k]: e.target.checked })} />{l}</label>)}
          <label className="flex gap-2"><input type="checkbox" checked={showGiven} onChange={(e) => setShowGiven(e.target.checked)} />In "Khách đưa · Thối lại"</label>
          <label className="flex gap-2" title="Khách nợ: in mã QR đúng số nợ của bill để khách chuyển khoản trả sau"><input type="checkbox" data-testid="pay-qrdebt" checked={qrDebt} disabled={!bank} onChange={(e) => setQrDebt(e.target.checked)} />In QR trả nợ trên bill (khi có ghi nợ){!bank && ' · chưa khai tài khoản'}</label>
          {gift0 && <label className="flex gap-2" data-testid="py-kmg" title="Mặc định theo Mẫu phiếu › Bill khách; đổi cho lần in này"><input type="checkbox" id="op-kmg" checked={kmg} onChange={(e) => setKmg(e.target.checked)} />In giá trị quà tặng 0đ <span className="text-muted">(tắt: ghi "Quà tặng" 0đ)</span></label>}
          {hasWar(b) && <label className="flex gap-2" data-testid="py-warl" title="Mặc định do Chủ đặt ở Mẫu in › Bill khách; đổi cho lần in này"><input type="checkbox" id="op-warl" checked={warl} onChange={(e) => setWarl(e.target.checked)} />In dòng bảo hành trên bill <span className="text-muted">(tắt: bill chỉ ghi "Kèm phiếu bảo hành")</span></label>}</div>
        {!shop.store?.name && <div className="alert warn !block sm:col-span-2" data-testid="py-noshop">Chưa khai <b>Thông tin cửa hàng</b>: bill không có tên / địa chỉ / SĐT cửa hàng. {pos.role === 'chu' ? <a className="underline" href="#/mau-in">Khai ở Mẫu in › Thông tin cửa hàng</a> : 'Báo Chủ khai ở Mẫu in.'}</div>}
        <div className="rounded-lg border border-line p-2 flex flex-col gap-1.5"><b>Phiếu in · khổ giấy · số bản</b>
          {DOCS.filter(([k]) => k !== 'pmh' && (k !== 'km' || hasGift(b))).map(([k, name]) => {
            const o = print[k], up = (x: Partial<typeof o>) => setPrint({ ...print, [k]: { ...o, ...x } });
            return (<Fragment key={k}>
              <div className="flex items-center gap-1.5">
                <label className="flex-1 flex gap-2"><input type="checkbox" checked={o.on} onChange={(e) => up({ on: e.target.checked })} />{name}</label>
                <select className="fld !w-[68px] !h-7 !px-1" aria-label={'Khổ ' + name} value={o.size} onChange={(e) => up({ size: e.target.value as Size })}><option>K80</option><option>A5</option><option>A4</option></select>
                <input className="fld !w-12 !h-7 !px-1 text-center" type="number" min={1} aria-label={'Số bản ' + name} value={o.n} onChange={(e) => up({ n: Math.max(1, +e.target.value || 1) })} />
              </div>
              {k === 'war' && o.on && <BhNotes b={b} />}</Fragment>
            );
          })}
          {b.pick && <span data-testid="pay-pickd"><ClipboardList className="inline size-4 mr-1 align-[-3px]" aria-hidden />Đã in soạn lúc {b.pick.at}{pickChanged(b) ? ' · giỏ đã đổi sau đó' : ' · giỏ không đổi nên bỏ tick Phiếu soạn'}</span>}
          <span className="text-muted">In qua Print Agent trên máy chính (K80 → máy in bill; A5 / A4 → máy in giấy). Chọn máy in ở Hệ thống › Mẫu in.</span></div>
      </div>
      {sp && <SplitPay init={sp === true ? undefined : sp} onClose={() => setSp(false)} onDone={(cl) => { setSp(false); if (cl) onClose(); }} />}
      {lt && <LaterModal onClose={() => setLt(false)} onLay={() => { setLt(false); layOn(true); }} onSplit={(x) => { setLt(false); setSp(x); }} />}
    </Modal>
  );
}

/* IN-7 (DUYỆT WIREFRAME IN-7 · in-7.html, "đồng ý IN-7C1…C4"): HĐ đã lưu. Trái: đúng bản sẽ in (Sheet, cùng mẫu với lệnh in), mỗi phiếu một thẻ (← →);
   phải: tick phiếu · khổ · số bản · nội dung bill (bản xem đổi ngay). Bật "Xem trước khi in": Enter = IN & BILL MỚI, Esc = bill mới không in.
   Tắt: đã gửi in lúc hoàn tất → In lại + BILL MỚI như cũ */
export function ReceiptModal({ r, onNew }: { r: Receipt; onNew: () => void }) {
  const pos = usePos(), b = r.bill, c = b.cust, [pv] = useState(pvOn);
  const [opts, setOpts] = useState(r.opts), [ph, setPh] = useState(() => loadCfg()['Bill khách']?.show?.ph ?? true);
  const [ps, setPs] = useState(() => DOCS.filter(([k]) => (k !== 'war' || hasWar(b)) && (k !== 'km' || hasGift(b)) && (k !== 'ship' || b.delivery.on) && (k !== 'pmh' || r.ph?.st === 'con')).map(([k, name]) => {
    const x = r.prints?.find((p) => p.k === k);
    return { k, name: name.replace(' (nội bộ)', ''), on: !!x, size: x?.size ?? (k === 'war' ? 'A5' : 'K80') as Size, n: x?.n ?? 1 };
  }));
  const [see, setSee] = useState(false); /* người dùng 2026-11-20: nút "Xem bill in" — xem bill khách đúng khổ dù đang không tick in */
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
      <button className="btn mr-auto" data-testid="rcp-see" onClick={() => setSee(true)}>Xem bill in</button>
      <button className="btn" data-testid="rcp-skip" onClick={skip}>Bill mới, không in</button>
      <button className="btn pri xl" data-testid="rcp-go" autoFocus onClick={go}>{on.length ? 'IN & BILL MỚI' : 'BILL MỚI'} <kbd className="kbd max-sm:hidden">Enter</kbd></button></> : <>
      <button className="btn mr-auto" data-testid="rcp-see" onClick={() => setSee(true)}>Xem bill in</button>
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
          {see && (() => { const sz = ps.find((x) => x.k === 'bill')?.size ?? 'K80', d = billDoc(r, opts); return (
            <Modal size="lg" title={`Xem bill in · HĐ ${r.no} · ${sz}`} onClose={() => setSee(false)} footer={<button className="btn pri" autoFocus onClick={() => setSee(false)}>Đóng<K>Esc</K></button>}>
              <div className="overflow-auto max-w-full border border-line rounded-md bg-white p-1" data-testid="rcp-see-doc"><Sheet d={d} size={sz} opt={{ ...docOpt(d), ph }} /></div>
            </Modal>); })()}
          <p className="text-[11.5px] text-muted m-0" data-testid="rcp-saved">{r.saved ? `Đã lưu máy chủ: HĐ ${r.no}, trừ tồn, công nợ, điểm.` : 'Dữ liệu giả: nợ, điểm và sổ HĐ chưa được ghi lại sau bill.'}</p>
        </div>
      </div>
    </Modal>
  );
}

/* BHI-1 W2: tick Phiếu bảo hành → ghi chú BH từng dòng có BH (tuỳ, ≤ 200, lưu kèm HĐ, in dưới tên hàng) · Enter sang ô kế */
function BhNotes({ b }: { b: Bill }) {
  const pos = usePos(), ls = b.lines.filter((l) => lineWar(l) !== 'Không'), d0 = new Date();
  return <div className="flex flex-col gap-1 pl-2 border-l-2 border-line" data-testid="py-bhn"><span className="text-muted">Ghi chú BH (tuỳ, lưu kèm HĐ, in dưới tên hàng)</span>
    {ls.map((l) => { const sp = warSpan(lineWar(l), d0), nm = lineName(l);
      return <label key={l.key} className="grid gap-0.5 min-w-0"><span className="min-w-0 truncate"><b>{nm}</b> · {sp ? `${sp.text} → ${sp.to}` : lineWar(l)}</span>
        <input className="fld max-sm:!h-11" data-bhn maxLength={200} aria-label={'Ghi chú BH ' + nm} placeholder="VD: bảo hành tại nhà khách" value={l.bhn ?? ''}
          onChange={(e) => pos.setLineBhn(l.key, e.target.value)} onKeyDown={(e) => { if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopPropagation(); /* không để Enter = HOÀN TẤT của hộp */
            const xs = [...document.querySelectorAll<HTMLInputElement>('[data-bhn]')]; xs[xs.indexOf(e.currentTarget) + 1]?.focus(); }} /></label>; })}
  </div>;
}
