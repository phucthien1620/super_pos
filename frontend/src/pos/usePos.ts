import { isOff, offNow, useOff, vonAsk, vonHave } from '../lib/off';
import { effOf, offWhy } from '../lib/offq';
import { cutPids } from '../lib/combo';
import { put as offPut } from '../lib/offdb';
import { chkNeed } from '../lib/chk';
import { docPk } from '../lib/soan';
import { claim, tabOn, useTabSt } from '../lib/tablock';
import { kmDrop, kmFix } from '../lib/kmset';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { kidCuts, snapOf } from '../lib/combo';
import { iso, join } from '../lib/when';
import { nowOf } from '../lib/merge';
import { docs0 } from '../data/docs';
import { dayDue, type Due } from '../lib/due';
import type { Perm } from '../lib/perms';

/* RS-3: việc vượt quy định trong lúc bán: Chủ / Người nhà phải thấy + bấm Duyệt (không PIN). Việc mà bấm nút đã là quyết định (phiếu chi, cọc…) thì làm thẳng */
type CmItem = { pid: string; vid: string | null; qty: number; why: string; note: string; add?: boolean; cnt?: number | null };
type CmUndo = { pid: string; vid: string | null; prev: Need | null };
const SELF = new Set<Perm>(['gia_san', 'giam_no', 'hoan_thieu', 'doan_do', 'tra_han']);
import { age, applyBill, depLeft, dm, dmIso, docRows, dueDays, nearDue, recvOf, remain, reservedOf, RECV, total as docTotal, type Doc, type DocLine } from '../lib/docs';
import { docWhy, noAns, type DocWhy } from '../lib/docTask';
import { GRA, noCost, onSale } from '../lib/items';
import { addrs as addrs0, byId, customers, hist0, products, shop, store, walk } from '../data/mock';
import { retPack, type Cho } from '../lib/ret';
import { retCut } from '../lib/ud';
import { ccView, cf, costCodeOf } from '../lib/cc';
import { api, MOCK } from '../lib/api';
import { applyCuts, cutRows, inBase, ml, planList, specOf, type Cut, type Rem } from '../lib/cut';
import { isRl, rlSrc } from '../lib/rl';
import { asPart, baseUnit, mkAs, mkOf, parseQty, phAs, phOf, pourSize, pourTake, qtyTxt } from '../lib/small';
import { calc, costOf, discOf, fmt, groupOf, packHint, QS, r3, setHold, stockOf, suOf, totals, unitOf, unitsOf } from '../lib/pricing';
import type { Addr, Bill, Bq, CashDoc, Customer, Invoice, Line, Note, Product, Ret, Role, Who } from '../lib/types';
import type { Order, PinRq, Saved } from '../lib/mm';
import * as Drafts from '../lib/drafts';
import type { ToastMsg } from '../ui/Toast';
import { fullName, noteKey, noteMatch } from '../lib/variant';
import { GO, goDoc, goLine, goName } from '../lib/go';
import { adjDebt, applyEff, confirm, debtOf, ledgerMock, payByDoc, payDebt, pur0, returnTo, submit, sugSrv, type SrvCost, type BkItem, type Draft, type Dt, type GhRes, type Need, type Led, type Po, type PayAl, type PurState, type Quote, type SupAdj, type Tn, type Voucher } from '../lib/pur';
import { phonesOf, withPhones, type Phone } from '../lib/party';
import { cbase0Of, custApply, custSaved, post, prodPut, purPost, push, type CashSrv, type PurSrv } from '../lib/sync';
import * as Ops from '../lib/docOps';
import { billLk, code, feeDue, feeMien, gkDue, itName, SHUT, xeDue, type Recv, type Sc, type ScItem } from '../lib/sc';
import { closeMock, type Rcn, type RRow, type RState } from '../lib/recon';
import { pmOf } from '../lib/bgl';

/* Lát E · bản dữ liệu giả: biên bản chốt giữ trong bộ nhớ; sổ khách = nợ trước đây + phiếu điều chỉnh gần nhất */
const RMOCK: Rcn[] = [];
function custRowsMock(c?: Customer): RRow[] {
  if (!c) return [];
  const adj = (c.adjs ?? []).map((a) => ({ d: a.d, k: 'dc', ref: a.no, inc: Math.max(a.amt, 0), dec: Math.max(-a.amt, 0), why: a.why }));
  const rest = c.debt - adj.reduce((x, r) => x + r.inc - r.dec, 0);
  return [...(rest ? [{ d: null, k: 'dau', ref: 'dau', inc: Math.max(rest, 0), dec: Math.max(-rest, 0) }] : []), ...adj].sort((a, b) => (a.d ?? '').localeCompare(b.d ?? ''));
}

let seq = 1, remSeq = 141, ccT = 0, dtSeq = 2;
const cseq = { thu: 1, chi: 3 };
/* MHG-1 B1 ("đồng ý MHG-1" 2026-11-25, thay P17 đếm tăng trong ngày): số bill mới = số nhỏ nhất còn trống trong các bill đang mở trên máy này
   (1, 2, 6 → 3, 4, 5, 7; xong bill 3 → bill sau lại là 3). want = giữ số cũ khi còn trống (bill giữ / lưu tạm lấy lại).
   OPEN cập nhật mỗi lượt vẽ usePosState; cấp số thì ghi luôn vào OPEN để hai bill tạo liền nhau không trùng. HĐ đã bán vẫn có số HĐ riêng. */
const OPEN = { nos: [] as number[] };
function billNo(want?: number) {
  const used = new Set(OPEN.nos);
  let n = want && want > 0 && !used.has(want) ? want : 1;
  if (n !== want) while (used.has(n)) n++;
  OPEN.nos.push(n);
  return n;
}
const blank = (): Bill => ({
  id: 0, no: 0, lines: [], cust: walk, group: null, held: false, walkName: '', walkPhone: '',
  discount: { type: 'vnd', val: 0 }, delivery: { on: false, name: '', phone: '', addr: '', note: '', driver: 'd1', fee: 0, feeBy: 'Khách', cod: false }, usePoints: false,
  note: '', noteOpts: { bill: true, pick: true }, read: {},
});
export const newBill = (): Bill => ({ ...blank(), id: seq++, no: billNo() });
export const sampleBill = (): Bill => ({ ...blank(), id: -1, no: 12 }); /* Mẫu in: bill mẫu, không tăng số bill trong ngày */
/* Lát V: loại không dùng đơn vị này (VD mũi khoan 14mm không bán hộp) → về đơn vị đầu tiên loại đó có */
const newLine = (pid: string, vid: string | null, unit: string, qty: number): Line =>
  ({ key: seq++, pid, vid, unit: unitOf(byId(pid), unit, vid).n, qty, override: null, approved: false, note: '' });
/* POS-12 / POS-13: dòng mang sang bill khác: hàng / loại / đơn vị / SL (cả lượng nhỏ, đong lẻ); giá tính lại (bỏ giá sửa tay, giá đã duyệt PIN), hàng cắt lẻ chọn lại đoạn */
export const carry = (l: Pick<Line, 'pid' | 'vid' | 'unit' | 'qty' | 'as' | 'step' | 'pour' | 'mp'>): Line =>
  ({ ...newLine(l.pid, l.vid, l.unit, l.qty), ...(l.as ? { as: l.as, ...(l.step ? { step: l.step } : {}) } : {}) /* POS-6: không tự đặt step = lượng (step là mốc đã chọn); thiếu thì đọc theo chữ lượng */, ...(l.pour ? { pour: l.pour } : {}), ...(l.mp ? { mp: true } : {}) });

/* P20 đơn soạn → bill (chưa vào giỏ: no = 0, dùng để in phiếu soạn trước khi nhận): giá tự tính theo nhóm giá khách.
   Khách mới = tên + SĐT khách mua nhanh · khách mua nhanh có nhãn = nhãn bill · sơn đong lẻ (đơn vị lít) = dòng đong từ lon đang khui */
export function sdFill(o: Order, b: Bill = blank()): Bill {
  const c = o.sd!.cust;
  if (c && 'id' in c) b.cust = customers.find((x) => x.id === c.id) ?? walk;
  else if (c && 'isNew' in c) { b.walkName = c.name; b.walkPhone = c.phone; }
  else if (c?.label) b.label = c.label;
  b.lines = o.sd!.lines.flatMap((l) => {
    const p = products.find((x) => x.id === l.pid); if (!p) return [];
    const pour = !!p.pour && !!l.vid && l.unit === 'lít';
    return [{ ...carry({ pid: l.pid, vid: l.vid, unit: pour ? p.units[0].n : l.unit, qty: l.qty, as: l.as ?? (pour ? qtyTxt('lít', l.qty) : null), ...(pour ? { pour: { size: pourSize(p, l.vid!) } } : {}) }), note: l.note }];
  });
  b.sd = { id: o.id, user: o.from.user, quay: o.from.quay, msg: o.msg };
  return b;
}

/* RMD-04 Việc cần làm: việc theo dõi / cần duyệt; "để sau n ngày" nhớ ở máy (ponytail: localStorage; lưu máy chủ cùng T1) */
export type LinePr = Pick<Line, 'override' | 'approved' | 'appr' | 'apv' | 'apvBy'>; /* POS-23 */
export type CutEx = { unit?: string; wm?: number; pka?: string; pkBy?: string }; /* CL-4: đơn vị / số mét cắt / mã duyệt của dòng cắt lẻ */
export type RemKind = 'Đặt hàng' | 'Báo giá' | 'Giao hàng' | 'Sửa chữa' | 'Chạy hàng' | 'Hàng chờ duyệt' | 'Bán âm kho' | 'Chuyển khoản' | 'CK giao hàng' | 'Báo thiếu' | 'Trả NCC' | 'CK NCC' | 'Chưa giao thợ' | 'Nhà xe' | 'Hỏi hãng' | 'Đang ở ngoài' | 'Kiểm kệ' | 'Tiền hãng' | 'Giá khách' | 'Chờ báo giá' | 'Gửi ngoài' | 'Chưa kiểm' | 'Chờ đóng gói' | 'Chờ gửi đi' | 'Xong · gọi khách' | 'Giá bán' | 'Chờ lấy' | 'Trả trước NCC' | 'Phiếu sắp hết hạn' | 'Khách đang chờ' | 'Đang ở NCC' | 'Bill gửi bù';
export interface Task { id: string; kind: RemKind; code: string; who: string; info: string; pid?: string; doc?: string; amt?: number; cid?: string; hd?: string; sh?: number /* BH-1 báo thiếu */; tn?: string /* MH-2 phiếu trả dừng lâu */; wk?: number /* HH-5b việc công chưa giao thợ (sổ công) */; wq?: number; wpay?: number; ckSid?: string /* MH-5 mở NCC › Chiết khấu kỳ */; tel?: [string, string][] /* MH-6 nút gọi */; run?: { pid: string; qty: number; buy?: number } /* BH-4 Chạy hàng */;
  due?: Due /* TRE: hạn với khách / NCC — đã trễ (đỏ) / sắp trễ (vàng); không hẹn thì bỏ trống */;
  dw?: DocWhy; bn?: number /* BDH-1 C3: lý do việc của báo giá / đơn đặt · lần giao */; ng?: string /* NV-6 người làm việc này (lọc, in phiếu việc) */ }
const SNZ = 'spos.snooze.v1';
const snz0 = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(SNZ) ?? '{}'); } catch { return {}; } };
const REM0: Task[] = [
  { id: 'r2', kind: 'Giao hàng', code: 'GH-0021', who: 'Anh Tùng', info: 'Đang giao · COD 286.000 · xe ngoài chưa nộp tiền' },
  { id: 'r3', kind: 'Sửa chữa', code: 'TN-0011', who: 'Chú Ba', info: 'Đã xong · khách chưa lấy 6 ngày' },
  { id: 'r5', kind: 'Chạy hàng', code: 'CH-0004', who: 'Chú Ba', info: 'Đang đi mua · cọc 500.000' },
  { id: 'a2', kind: 'Bán âm kho', code: 'Keo dán ống PVC', who: 'HĐ 25100611 · Lan', info: 'Bán 3 lon khi máy ghi tồn 1', pid: 'keo' },
  { id: 'k1', kind: 'Chuyển khoản', code: 'HĐ 25100608', who: 'Anh Tùng', info: '1.250.000đ · 14:20 · nội dung "HD B4" · chưa thấy tiền về', amt: 1250000, cid: 'c1' },
];

/* Cảnh báo ghi chú khách × hàng có trong giỏ; CNT-13: chỉ ghi chú khớp phạm vi loại của dòng, đã đọc tính theo từng ghi chú */
export function notesFor(b: Bill) { /* KH-1C4: cả ghi chú của người mua hộ */
  return [b.cust, b.buyer].filter((c): c is Customer => !!c).flatMap((c) => (c.notes ?? [])
    .filter((n) => b.lines.some((l) => noteMatch(n, l)))
    .map((n) => { const key = c.id + ':' + noteKey(n); return { n, key, read: !!b.read[key], who: c.name }; }));
}
/* Lý do chặn THANH TOÁN (pages/pos.md · Nhấn mạnh) */
export function payBlock(b: Bill) {
  const g = groupOf(b);
  const below = b.lines.filter((l) => calc(l, g).below && !l.approved && !l.req).length, wait = b.lines.filter((l) => l.req).length;
  const unread = notesFor(b).filter((x) => x.n.level === 'warn' && !x.read).length, nop = b.lines.filter((l) => calc(l, g).nop).length /* HHM-1 B2 · R1 a */, gk = b.lines.filter((l) => l.gk).length /* DV-19 */;
  return [...(isOff() ? offWhy(b) : []) /* OFF-1 */, chkNeed(b) && 'chưa đối chiếu soạn (quét mã phiếu soạn hoặc bấm Đối chiếu soạn)', nop && `${nop} dòng chưa có giá (gõ giá)`, gk && `${gk} dòng sửa ngoài chưa có giá khách (gõ giá)`, wait && `${wait} dòng chờ duyệt từ xa`, below && `${below} dòng dưới giá sàn chưa duyệt`, unread && `${unread} cảnh báo ghi chú chưa đọc`].filter(Boolean) as string[];
}

/* DRF-08: các bill đang mở tự lưu như nháp (kho nháp dùng chung); tải lại / mất điện vẫn còn. ?fresh để mở POS trống.
   Lưu kèm giá tự tính từng dòng + tổng để khi mở lại báo chênh lệch (DRF-05) */
const savedOf = (b: Bill): Saved => ({ ...b, cust: b.cust.id, lines: b.lines.map((l) => ({ ...l, auto: unitAuto(b, l) })), tot: totals(b).grand });
const unitAuto = (b: Bill, l: Line) => calc({ ...l, override: null }, groupOf(b)).unitPrice;
/* P18 nhận bill máy khác / bill gửi tới: số bill, mã dòng mới của máy này; bỏ mã duyệt (ký cho người kia), dòng chờ duyệt về giá cũ */
export function fromSaved(x: Saved): Bill {
  const { tot: _t, ...rest } = x;
  return { ...rest, id: seq++, no: billNo(x.no), held: false, cust: customers.find((c) => c.id === x.cust) ?? walk,
    lines: x.lines.map(({ auto: _a, appr: _p, req, rej: _r, apv: _v, apvBy: _w, ...l }) => ({ ...l, key: seq++, approved: false, ...(req ? { override: req.old } : {}) })) };
}
/* OFF-1 Đợt 2: giỏ đang mở lúc mất kết nối, giữ trên đĩa máy này. full = đủ mọi giỏ của máy (không phải trang mở lại bằng mã mà chưa đọc được nháp máy chủ) */
export interface OffBills { full: boolean; cur: number; bills: Saved[] }
function restore(o?: OffBills) {
  const d = o ? { id: '', kind: '', title: '', at: Date.now(), by: store.user, quay: store.quay, data: o } : !/[?&]fresh/.test(location.search) ? Drafts.get<{ bills: Saved[]; cur: number }>(Drafts.BILLS) : null;
  if (!d || !d.data.bills.some((b) => b.lines.length)) return null;
  const changes: string[] = [];
  const bills = d.data.bills.map((x, k): Bill => {
    const { tot, ...rest } = x, b: Bill = { ...rest, no: x.no ?? 0, cust: customers.find((c) => c.id === x.cust) ?? walk, lines: x.lines.map(({ auto: _a, ...l }) => l) };
    x.lines.forEach((l) => { if (l.override == null && l.auto != null) { const now = unitAuto(b, l); if (now !== l.auto) changes.push(`B${x.no ?? k + 1} · ${lineName(l)}: ${fmt(l.auto)} → ${fmt(now)}đ/${l.unit}`); } });
    if (tot != null && totals(b).grand !== tot) changes.push(`Tổng B${x.no ?? k + 1}: ${fmt(tot)} → ${fmt(totals(b).grand)}đ`);
    return b;
  });
  seq = Math.max(seq, ...bills.flatMap((b) => [b.id, ...b.lines.map((l) => l.key)])) + 1;
  OPEN.nos = []; for (const b of bills) b.no = billNo(b.no); /* MHG-1 B1: giữ số cũ, trùng / thiếu → số trống */
  return { bills, cur: Math.min(d.data.cur, bills.length - 1), info: { when: Drafts.when(d), by: d.by, quay: d.quay, n: bills.filter((b) => b.lines.length).length, changes } };
}

export function usePosState() {
  const [boot] = useState(restore);
  const [restored, setRestored] = useState(boot?.info ?? null);
  const [bills, setBills] = useState<Bill[]>(() => boot?.bills ?? [newBill()]);
  OPEN.nos = bills.map((b) => b.no); /* MHG-1 B1 */
  const [cur, setCur] = useState(boot?.cur ?? 0);
  const [role, setRole] = useState<Role>('chu');
  const [perms, setPerms] = useState<string[]>([]); /* QNV: mã quyền Chủ tick cho nhân viên (máy chủ vẫn kiểm từng lệnh) */
  const [costLock, setCostLock] = useState(false);
  const [costHold, setCostHold] = useState(false);
  const [, setCcNum] = useState(false), ccNum = ccView.num; /* VON-1: đọc thẳng (cài đặt cửa hàng tải về sau vẫn đúng); state chỉ để vẽ lại */ /* P23 Alt+V: vốn hiện số (tạm) thay mã chữ */
  /* đoạn dở còn trên kệ + số cuộn nguyên, theo mặt hàng · bước 7d: bản thật lấy từ máy chủ (cutLoad), bản giả từ dữ liệu mẫu */
  const [rm, setRm] = useState<Record<string, Rem[]>>(() => Object.fromEntries(products.filter((p) => p.remnants).map((p) => [p.id, p.remnants!])));
  const [rolls, setRolls] = useState<Record<string, number>>(() => Object.fromEntries(products.filter((p) => p.remnants).map((p) => [p.id, 3])));
  const [addrs, setAddrs] = useState<Record<string, Addr[]>>(addrs0);
  /* báo giá / đơn đặt: trong phiên (lưu máy chủ ở bước 7); phiếu mẫu chỉ ở bản dữ liệu giả (bản thật: hàng mẫu không có trên máy chủ → trắng màn) */
  const [docs, setDocs] = useState<Doc[]>(() => (MOCK ? docs0 : []));
  const [pin, setPin] = useState<{ msg: string; ok: (tok?: string) => void; rq?: PinRq; self?: boolean } | null>(null);
  /* Mua hàng (PUR): dùng chung POS + trang Mua hàng; phiếu nháp nằm trong kho nháp (DRF) */
  /* bước 7b: bản thật nạp từ máy chủ sau đăng nhập; phiếu báo kho / kiểm đếm (7d) chưa có mẫu ở bản thật */
  const [qdoc, setQdoc] = useState<Ops.QPre | null>(null);
  const nBills = useRef(0);
  const tabNow = useTabSt();
  const openIds = useRef<number[]>([]); /* bill có hàng lần trước: có bill biến mất (thanh toán / xoá) thì gửi nháp ngay */
  /* C4: sau khi lưu / từ chi tiết phiếu: Chép Zalo hoặc In (= đã gửi khách); undo = Mở lại giỏ (C3) */
  const [qsend, setQsend] = useState<{ no: string; ch: 'zalo' | 'in'; undo?: (() => void) | null; title?: string; after?: () => void /* DD-1: in phiếu đặt xong mới mở bill đợt 1 */ } | null>(null);
  const [pur, setPur] = useState<PurState>(() => (MOCK ? pur0 : { ...pur0, sup: [], rc: [], po: [], need: [], pc: [], tn: [], quotes: [], open: {}, credit: {}, counts: [] }));
  const purR = useRef(pur); purR.current = pur; /* Lát E bản giả: sổ NCC mới nhất ngay sau khi ghi (chưa kịp vẽ lại) */
  /* Cần mua / báo giá NCC: sửa ở máy (NeedTab) → gửi cả danh sách khi khác bản máy chủ (như cấu hình danh mục) */
  const board = useRef<{ need: string; quotes: string; sug: string } | null>(null);
  /* máy chủ bỏ khoá giá trị null (Cần mua: vid null = hàng một loại) → đưa về null để so x.vid === vid đúng (HH-9C1: không thêm trùng) */
  /* CM-3: đang gửi bảng (Cần mua / báo giá / gợi ý) lên máy chủ → bản tải về lúc đó có thể cũ hơn máy này: giữ bảng của máy này
     (gửi xong máy chủ đổi phiên bản → Live tải lại khớp) */
  const sending = useRef<Record<string, number>>({});
  const purLoad = (x: PurSrv) => { x = { ...x }; for (const k of ['need', 'quotes', 'sug'] as const) if (sending.current[k]) delete x[k];
    if (x.need) x = { ...x, need: x.need.map((n) => ({ ...n, vid: n.vid ?? null })) }; board.current = { ...board.current!, ...(x.need && { need: JSON.stringify(x.need) }), ...(x.quotes && { quotes: JSON.stringify(x.quotes) }), ...(x.sug !== undefined || !board.current ? { sug: JSON.stringify(x.sug ?? []) } : {}) }; setPur((s) => ({ ...s, ...x })); };
  const purSrv = async <T,>(path: string, body: unknown, put = false) => { const r = await purPost<T>(path, body, put); purLoad(r.pur); return r; };
  useEffect(() => {
    const b = board.current;
    if (MOCK || !b) return;
    for (const k of (role === 'nv' ? ['need'] : ['need', 'quotes', 'sug']) as ('need' | 'quotes' | 'sug')[]) { /* MH-8C3: gợi ý giá để sau lưu máy chủ */
      const v = JSON.stringify(pur[k]);
      if (v !== b[k]) { b[k] = v; sending.current[k] = (sending.current[k] ?? 0) + 1; api.put('purchase/board/' + k, pur[k]).finally(() => { sending.current[k]--; }).catch((e) => setToastMsg({ t: 'Chưa lưu được ' + (k === 'need' ? 'Cần mua' : k === 'sug' ? 'gợi ý giá bán' : 'báo giá NCC') + ': ' + (e as Error).message, k: Date.now() })); }
    }
  }, [pur.need, pur.quotes, pur.sug]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { QS.list = pur.quotes; QS.sup = Object.fromEntries(pur.sup.map((x) => [x.id, x.name])); }, [pur.quotes, pur.sup]); /* GP-C3 NCC báo thật */
  const [toastMsg, setToastMsg] = useState<ToastMsg | null>(null);
  /* P10 sổ hoá đơn · P22 phiếu trả · P11 phiếu thu / chi: trong phiên (lưu máy chủ ở bước 7); HĐ mẫu chỉ ở bản dữ liệu giả */
  const [hist, setHist] = useState<Invoice[]>(() => (MOCK ? structuredClone(hist0) : []));
  const [rets, setRets] = useState<{ no: string; hd: string; refund: number; ex: number; how: string; back: Ret['back']; reason: string; c?: number | null /* POS-2 C4: vốn hàng trả lúc bán */; rows?: { i: number; qty: number; k?: number }[]; ud?: { vc?: { code: string; st: string; cut: number }[]; ud?: number } /* UD-1 đợt 3 */ }[]>([]);
  const [cash, setCash] = useState<CashDoc[]>([]);
  /* RMD-04: việc trong phiên (P12 chuyển khoản chờ đối soát; bản dữ liệu giả có thêm việc mẫu) + việc suy ra (phiếu cần theo dõi, hàng chờ duyệt) */
  const [rems, setRems] = useState<Task[]>(() => (MOCK ? structuredClone(REM0) : []));
  const [snooze, setSnooze] = useState(snz0);
  useEffect(() => {
    if (!tabOn()) return; /* tab khác cùng máy đang giữ giỏ: không ghi đè nháp (bill đã bán ở tab kia hiện lại) */
    const open = bills.filter((b) => b.lines.length), ids = open.map((b) => b.id), gone = openIds.current.some((id) => !ids.includes(id)); openIds.current = ids;
    if (!open.length) { Drafts.del(Drafts.BILLS, gone); return; }
    const data = { cur, bills: bills.map(savedOf) };
    Drafts.save('pos', Drafts.BILLS, `${open.length} bill đang mở`, data, gone);
  }, [bills, cur, tabNow.on]); // tabNow: vừa nhận giữ giỏ → ghi nháp ngay
  /* OFF-1 Đợt 2: mất kết nối thì nháp máy chủ không ghi được → giữ giỏ trên đĩa máy này (tắt máy, mở lại còn) */
  const offO = useOff(), offN = isOff(offO) && !!offO.dev, whole = useRef(false);
  useEffect(() => {
    if (MOCK || !offN || !tabOn()) return;
    const tm = setTimeout(() => void offPut('bills', { full: whole.current || Drafts.ready(), cur, bills: bills.map(savedOf) } satisfies OffBills).catch(() => {}), 300);
    return () => clearTimeout(tm);
  }, [bills, cur, offN, tabNow.on]);

  const bill = bills[Math.min(cur, bills.length - 1)];
  nBills.current = bills.length;
  const fresh = (x: Bill) => { const c = customers.find((y) => y.id === x.cust.id); return c ? { ...x, cust: { ...c } } : x; };
  const canCost = role !== 'nv';
  const can = (k: Perm) => role !== 'nv' || perms.includes(k); /* QNV: Chủ / Người nhà luôn được; nhân viên khi được tick */
  /* OFF-1 Đợt 2: hỏi PIN người khác cần máy chủ → nói rõ thay vì mở hộp rồi lỗi (Chủ / Người nhà tự duyệt thì vẫn được) */
  const pinAsk = (x: NonNullable<typeof pin>) => { if (isOff() && !x.self) toast('Đang mất kết nối nên không xin duyệt được: ' + x.msg.replace(/ ?Cần .*$/, '')); else setPin(x); };
  const canPk = can('goi'); /* POS-5b: áp giá gói ngay; còn lại PIN */
  /* P23: nhân viên ngoài xem vốn dạng mã chữ khi Chủ cho (bản thật: máy chủ gửi costCode) */
  const canSeeCost = canCost || shop.cc.nv || products.some((p) => 'costCode' in p);
  const off = useOff(), vonOff = vonHave(off), seeLai = canCost || off.von; /* OFF-2: máy Chủ chỉ định, vào bằng mã → mở vốn bằng mật khẩu riêng; chỉ xem vốn + lãi, quyền vẫn là nhân viên */
  const costOn = (canSeeCost || off.von) && (costLock || costHold);
  useEffect(() => { setCostLock(off.von); setCostHold(false); }, [off.von]);
  const setNum = (v: boolean) => { ccView.num = v; setCcNum(ccView.num); clearTimeout(ccT); if (ccView.flip) ccT = window.setTimeout(() => { ccView.flip = false; setCcNum(ccView.num); }, 30000); }; /* VON-1: đảo tạm 30 giây rồi về mặc định cửa hàng */

  /* sửa bill đang mở: bản sao sâu rồi sửa trực tiếp (giống wireframe), không đụng bill khác */
  /* fn trả false = không đổi gì → giữ nguyên bill (không kích lưu nháp, UD-1 hỏi ưu đãi không đổi) */
  const edit = (fn: (b: Bill) => void | false) =>
    setBills((bs) => bs.map((x) => (x.id === bill.id ? (() => { const y = structuredClone(x); if (fn(y) === false) return x; kmFix(y, newLine); return y; })() : x))); /* KM-1 đợt 2: quà theo bộ KM */
  const editLine = (key: number, fn: (l: Line, b: Bill) => void) =>
    edit((b) => { const l = b.lines.find((x) => x.key === key); if (l) fn(l, b); });

  const toast = (t: string, act?: ToastMsg['act'], act2?: ToastMsg['act2']) => setToastMsg({ t, k: Date.now(), act, act2 });
  /* RLN-1: cỡ ra lẻ (chai / túi đóng sẵn) chỉ bán nguyên: lượng lẻ phải tính ở hàng nguồn, không thì 0,5 chai rẻ hơn 0,5 lít nguồn */
  const rlQ = (pid: string, q: number) => {
    const p = byId(pid);
    if (!isRl(p) || q <= 0 || Number.isInteger(r3(q))) return r3(q);
    const n = Math.max(1, Math.round(q)), s = rlSrc(p);
    toast(`${p.name} bán nguyên ${p.units[0].n}: đã làm tròn ${n}${s ? ` · muốn lượng lẻ thì chọn ${s.name}` : ''}`);
    return n;
  };

  /* tính lại mỗi lần gọi: danh mục (hàng chờ duyệt) nạp từ máy chủ sau lần vẽ đầu */
  /* BDH-1 C3: việc báo giá / đơn đặt theo lý do (lib/docTask) — SĐT khách hiện trên dòng (gọi được trên điện thoại) */
  const docTasks = (): Task[] => {
    const now = Date.now(), off = shop.bg?.off ?? 3;
    const av = (d: Doc) => (l: DocLine) => { const p = byId(l.pid), f = unitOf(p, l.unit, l.vid).f; return Math.floor((stockOf(p, l.vid) - reservedOf(docs, l.pid, l.vid) + (d.hold ? remain(l) * f : 0)) / f); };
    return docs.flatMap((d): Task[] => {
      const r = docWhy(d, now, av(d));
      if (!r) return [];
      const c = customers.find((x) => x.id === d.cid), tot = fmt(docTotal(d)) + 'đ', na = noAns(d), bt = d.batches?.find((b) => b.n === r.bn);
      const info = {
        won: 'Khách đã chốt, chưa lập bill · ' + tot, exp: `Hết hạn ${dm(d.expOff ?? 0)} · ${tot} · máy tự đóng sau ${dm((d.expOff ?? 0) + off)}`,
        unsent: `Lập ${d.mk ? d.mk.slice(11, 16) : ''} · chưa gửi khách · ${tot}`, call: `Tới hẹn gọi lại · ${tot} · hạn ${dm(d.expOff ?? 0)}`, near: `Sắp hết hạn ${dm(d.expOff ?? 0)} · ${tot}`,
        over: `Giao xong · cọc dư ${fmt(depLeft(d))}đ`, late: `Lần ${r.bn} hẹn ${dmIso(bt?.due)} · trễ hẹn`, due: `Lần ${r.bn} hẹn ${dmIso(bt?.due)}`,
        arrived: 'Hàng đã về: ' + d.lines.filter((l) => l.wt && remain(l) > 0).map((l) => byId(l.pid)?.name ?? l.pid).join(', '),
        stale: `Treo ${age(d)} ngày · ${d.status}${depLeft(d) ? ' · cọc ' + fmt(depLeft(d)) : ''}`,
      }[r.w] + (na ? ` · gọi không được ${na} lần` : '');
      return [{ id: 'd' + d.no, kind: d.kind === 'quote' ? 'Báo giá' : 'Đặt hàng', code: d.no, who: c?.name.split(' – ')[0] ?? 'Khách', doc: d.no, dw: r.w, bn: r.bn, info,
        due: nearDue(d) ? dayDue(dueDays(d)!, d.kind === 'quote' ? 'Hết hạn' : 'Trễ giao', d.kind === 'quote' ? 'Hết hạn hôm nay' : 'Giao hôm nay') : undefined,
        ...(c && phonesOf(c).length ? { tel: phonesOf(c).map((x): [string, string] => [x.lb || 'SĐT', x.n]) } : {}) }];
    });
  };
  const remList = (): Task[] => [
    ...docTasks(),
    ...products.filter((p) => p.st === 'cho' || (canCost && p.st === 'ban' && !!p.by && noCost(p))).map((p): Task => ({ id: 'p' + p.id, kind: 'Hàng chờ duyệt', code: p.name, who: p.by ? p.by + ' tạo' : 'Nhân viên tạo', info: `Giá lẻ ${fmt(p.base)} · ${p.st === 'ban' ? 'đang bán · ' : ''}${noCost(p) ? 'chưa có vốn' : 'đã có vốn'}`, pid: p.id })), /* QNV hang_moi: nhân viên tạo bán ngay → nhắc điền vốn */
    ...(canCost && pur.sug.length ? [{ id: 'sug', kind: 'Giá bán', code: `${pur.sug.length} gợi ý giá bán`, who: [...new Set(pur.sug.map((x) => x.no))].join(', '), info: 'Vốn lệch > 5% sau phiếu nhập · áp / giữ giá cũ từng dòng' } as Task] : []), /* MH-8C3 */
    ...rems,
  ].filter((r) => !(snooze[r.id] > Date.now()));

  return {
    bills, bill, cur, role, remList, snz: snooze /* DV-18: để sau theo dòng phiếu */,
    /* G7 (bản thật): sau đăng nhập + nạp kho nháp máy chủ → khôi phục bill đang mở của máy này (giỏ đang trống) */
    restoreBills(merge = false, o?: OffBills) { /* merge: giỏ lập lúc mất kết nối (OFF-1) → nối sau các giỏ đã lưu ở máy chủ */
      const now = bills.filter((b) => b.lines.length);
      /* Đợt 2: giỏ trên đĩa máy này đủ và mới hơn nháp máy chủ (nháp đó có thể còn bill đã bán lúc mất kết nối) → thay hẳn */
      if (o?.full) { if (now.length) merge = false; else { const xs = o.bills.filter((b) => b.lines.length); if (xs.length) Drafts.save('pos', Drafts.BILLS, `${xs.length} bill đang mở`, { cur: 0, bills: xs }, true); else Drafts.del(Drafts.BILLS, true); } }
      else if (o && !now.length && o.bills.some((b) => b.lines.length)) { const x = restore(o); if (x) { now.push(...x.bills.filter((b) => b.lines.length)); merge = true; } }
      if (now.length && !merge) { setBills([...bills]); return; } /* giỏ đang mở trong trang là mới nhất → ghi lại nháp (có thể chưa gửi được lúc mất máy chủ) */
      const r = restore(); if (!r) { if (now.length && !bills.some((b) => b.lines.length)) { setBills(now); setCur(0); } return; }
      if (now.length) { const add = now.map((b) => ({ ...fresh(b), id: seq++, no: billNo(b.no), lines: b.lines.map((l) => ({ ...l, key: seq++ })) })); setBills([...r.bills, ...add]); setCur(r.bills.length); setRestored(r.info); return; }
      setBills(r.bills); setCur(r.cur); setRestored(r.info);
    },
    /* OFF-1 Đợt 2: vào bằng mã mất kết nối → mở lại giỏ giữ trên đĩa (trang đang có giỏ thì giỏ trong trang mới hơn) */
    offRestore(o?: OffBills) {
      if (bills.some((b) => b.lines.length)) return;
      whole.current = !!o?.full;
      const r = o && restore(o); if (r) { setBills(r.bills); setCur(r.cur); setRestored(r.info); }
    },
    offEff: (b: Bill, cid: string, debt: number) => effOf(b, cid, debt, rm, rolls),
    /* TT-2: gộp giá trị thuộc tính xong (không tải lại trang) → đổi mã loại các dòng giỏ đang mở theo mã mới; trả số dòng đã đổi */
    vidMap(f: (pid: string, vid: string) => string) {
      let n = 0;
      const nb = bills.map((b) => { let ch = false; const lines = b.lines.map((l) => { if (!l.vid) return l; const v = f(l.pid, l.vid); if (v === l.vid) return l; ch = true; n++; return { ...l, vid: v }; }); return ch ? { ...b, lines } : b; });
      if (n) setBills(nb);
      return n;
    },
    /* tab bị tab khác nhận giỏ → "Dùng giỏ ở tab này": nạp nháp giỏ mới nhất (máy chủ) thay giỏ cũ trong tab, rồi giữ giỏ */
    async retakeBills() {
      await Drafts.pull('pos');
      const r = restore(); openIds.current = [];
      if (r) { setBills(r.bills); setCur(r.cur); } else { setBills([newBill()]); setCur(0); }
      claim();
    },
    /* RMD-04: bỏ việc khỏi danh sách (nút chính) hoặc để sau n ngày; trả hàm hoàn tác */
    remDone(r: Task) { const i = rems.findIndex((x) => x.id === r.id); if (i >= 0) setRems((x) => x.filter((y) => y.id !== r.id)); return () => { if (i >= 0) setRems((x) => [...x.slice(0, i), r, ...x.slice(i)]); }; },
    remLater(r: Task, days: number) {
      const put = (v: Record<string, number>) => { setSnooze(v); try { localStorage.setItem(SNZ, JSON.stringify(v)); } catch { /* riêng tư */ } };
      const old = snooze; put({ ...snooze, [r.id]: Date.now() + days * 864e5 }); return () => put(old);
    },
    remAdd: (r: Task) => setRems((x) => [...x, r]),
    /* POS-12: nhân bản giỏ sang bill mới (mặc định không giữ khách) · ↻ Mua lại HĐ cũ */
    copyBill(keepCust: boolean) {
      const b = newBill(); b.lines = bill.lines.map(carry);
      if (keepCust) { b.cust = bill.cust; b.group = bill.group; b.walkName = bill.walkName; b.walkPhone = bill.walkPhone; }
      setBills([...bills, b]); setCur(bills.length);
      return b;
    },
    /* DT-1 Đối tác › Bán cho khách này: giỏ đang trống thì đổi khách, có hàng thì mở bill mới */
    sellTo(c: Customer) {
      if (!bill.lines.length && !bill.ret) edit((b) => { b.cust = c; b.group = null; b.walkName = ''; b.walkPhone = ''; });
      else { const b = newBill(); b.cust = c; setBills([...bills, b]); setCur(bills.length); }
      location.hash = '#/';
    },
    buyAgain(h: Invoice) {
      const b = newBill(); b.cust = customers.find((c) => c.id === h.cid) ?? walk;
      b.lines = h.lines.map((l) => carry({ ...l, as: null }));
      setBills([...bills, b]); setCur(bills.length);
      toast(`Mua lại HĐ ${h.no}: B${b.no} · ${b.lines.length} dòng, giá tính theo hiện tại`);
    },
    /* POS-13: thêm / thay giỏ bằng các dòng giỏ mẫu; newOne = bill mới cùng khách (Q2 lập báo giá) */
    putLines(ls: Line[], how: 'add' | 'replace' | 'new') {
      if (how === 'new') { const b = newBill(); b.cust = bill.cust; b.group = bill.group; b.lines = ls; setBills([...bills, b]); setCur(bills.length); return b; }
      edit((b) => { b.lines = how === 'replace' ? ls : [...b.lines, ...ls]; });
      return null;
    },
    /* P5 + Q2: giỏ → nháp báo giá rồi mở hộp lập báo giá (trang Báo giá · Đặt hàng); giá theo nhóm giá khách, giá sửa tay giữ */
    /* C1 · C2 · E1 (Phần B đã duyệt): "Lưu báo giá" mở HỘP LẬP PHIẾU ngay trên POS, nạp sẵn giỏ: khách, dòng + giá đang hiện (giá sửa tay / đã duyệt PIN giữ),
       giảm bill → giảm tổng, giao hàng của bill → Nhận hàng. Giỏ đang sửa phiếu có sẵn (mk.no): dòng + giảm lấy từ giỏ, phần còn lại lấy từ phiếu */
    toQuote(b: Bill, kind?: 'quote' | 'order') {
      if (b.lines.some((l) => l.km)) { toast('Giỏ có KM: bỏ KM trên dòng trước khi lưu báo giá / đơn đặt (KM ở phiếu chưa làm)'); return; } /* KM-1 đợt 3 */
      const g = groupOf(b), walkIn = b.cust.type === 'walk', dv = b.delivery, mk = b.mk;
      const lines = b.lines.map((l) => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, price: Math.round(calc(l, g).total / l.qty), ok: l.approved || undefined, appr: l.appr, oi: l.oi, dq: l.dq, ...(l.pk ? { pk: true } : {}), pka: l.pka, ...goDoc(l), ...asPart(byId(l.pid), l, l.qty) }));
      const disc = b.discount.val ? { ...b.discount } : undefined;
      if (mk?.no) { const d = docs.find((x) => x.no === mk.no)!; setQdoc({ kind: d.kind, no: d.no, pos: b.id, cid: d.cid, g: b.group, lines, disc, recv: d.recv, free: d.free, note: d.note }); return; }
      setQdoc({ kind: kind ?? mk?.kind ?? 'quote', pos: b.id, cid: walkIn ? 'new' : b.cust.id, nn: walkIn ? b.walkName : '', np: walkIn ? b.walkPhone : '', g: b.group, note: b.note, lines, disc,
        recv: dv.on ? { mode: 'ship', name: dv.name, phone: dv.phone, addr: dv.addr, fee: dv.fee, feeBy: dv.feeBy } : { mode: 'pickup' } });
    },
    qdoc, setQdoc, qsend, setQsend,
    /* E1: nạp phiếu vào giỏ để sửa hàng (trang Báo giá ?edit= hoặc hộp phiếu trên POS). Đơn đặt: oi = vị trí dòng, dq = đã giao (kiểm khi lưu, ORD-12) */
    posEdit(no: string) {
      const d = docs.find((x) => x.no === no); if (!d) return;
      const b = newBill(); b.cust = customers.find((c) => c.id === d.cid) ?? walk; b.mk = { kind: d.kind, no };
      if (d.disc?.val) b.discount = { ...d.disc };
      b.lines = d.lines.map((l, i) => ({ ...newLine(l.pid, l.vid, l.unit, l.qty), override: l.price, approved: true, oi: i, dq: l.dq ?? 0, ...(l.pk ? { pk: true } : {}), ...goLine(l), ...asPart(byId(l.pid), l, l.qty) }));
      b.note = d.note ?? '';
      if (bill && !bill.lines.length) setBills(bills.map((x) => (x.id === bill.id ? b : x))); else { setBills([...bills, b]); setCur(bills.length); }
      location.hash = '#/';
      toast(`Đã nạp ${no} vào giỏ để sửa · sửa hàng xong bấm "${d.kind === 'quote' ? 'Lưu phiên bản' : 'Lưu sửa đơn'}"`);
    },
    /* ?new=quote|order: bill mới đang lập phiếu, chọn hàng rồi bấm Lưu trên giỏ */
    posNew(kind: 'quote' | 'order') {
      const b = newBill(); b.mk = { kind };
      if (bill && !bill.lines.length) setBills(bills.map((x) => (x.id === bill.id ? { ...x, mk: { kind } } : x))); else { setBills([...bills, b]); setCur(bills.length); }
      toast(`Chọn hàng cho ${kind === 'order' ? 'đơn đặt' : 'báo giá'} mới, rồi bấm "${kind === 'order' ? 'Lưu đơn đặt' : 'Lưu báo giá'}" trên giỏ`);
    },
    /* bỏ bill (sau khi lưu phiếu từ giỏ, huỷ sửa phiếu); trả hàm mở lại giỏ (C3) */
    dropBill(id: number) {
      const old = bills.find((b) => b.id === id); if (!old) return () => {};
      const rest = bills.filter((b) => b.id !== id);
      OPEN.nos = rest.map((b) => b.no); setBills(rest.length ? rest : [newBill()]); /* MHG-1 B1: số bill vừa xong thành trống */ setCur(Math.max(0, Math.min(cur, rest.length - 1)));
      return () => { setBills((bs) => [...bs, old]); setCur(nBills.current); }; /* bill mở lại nằm cuối danh sách lúc bấm */
    },
    loadDocs(ds: Doc[]) { setDocs(ds); },
    docPut(d: Doc) { setDocs((ds) => (ds.some((x) => x.no === d.no) ? ds.map((x) => (x.no === d.no ? d : x)) : [...ds, d])); },
    /* bước 7c: thao tác phiếu — bản thật máy chủ kiểm và trả phiếu mới (V1); bản giả chạy lib/docOps.ts */
    async docCreate(b: Ops.NewDoc) {
      const r = MOCK ? Ops.create(docs, b, store.user) : await post<Ops.Res>('docs', b);
      prodPut(r.prods);
      setDocs((ds) => [...ds.filter((x) => x.no !== r.doc.no && x.no !== r.quote?.no), ...(r.quote ? [r.quote] : []), r.doc]);
      if (MOCK && r.doc.kind === 'order') this.needAdd(r.doc, [...docs, r.doc]);
      return r;
    },
    async docVersion(no: string, b: Ops.NewDoc & { why?: string }) {
      const r = MOCK ? Ops.version(docs.find((x) => x.no === no)!, b) : await post<Ops.Res>(`docs/${no}/version`, b);
      this.docPut(r.doc); return r;
    },
    async docEdit(no: string, b: { lines: (Ops.NewDoc['lines'][number] & { oi?: number })[]; why: string; note?: string; disc?: Doc['disc']; appr?: string }) {
      const r = MOCK ? Ops.orderEdit(docs.find((x) => x.no === no)!, b, store.user) : await post<Ops.Res>(`docs/${no}/edit`, b);
      this.docPut(r.doc); return r;
    },
    async docAct(no: string, b: Ops.Act) {
      const r = MOCK ? Ops.act(docs.find((x) => x.no === no)!, b, store.user) : await post<Ops.Res>(`docs/${no}/act`, b);
      this.docPut(r.doc); return r;
    },
    /* V4 (bản giả): đơn thiếu tồn → Cần mua; bản thật máy chủ tự thêm */
    needAdd(d: Doc, all: Doc[]) {
      const sh = Ops.shortOf(all, d); if (!sh.length) return;
      setPur((s) => { const need = [...s.need]; for (const { l, short } of sh) { const x = need.find((y) => y.pid === l.pid && y.vid === l.vid); if (x) x.qty = Math.max(x.qty, short); else need.push({ pid: l.pid, vid: l.vid, qty: short, src: 'Từ đơn đặt thiếu hàng · ' + d.no, asks: 0, by: store.user }); } return { ...s, need }; });
    },
    rm, rolls, addrs, docs, pin, setPin, restored, setRestored, hist, rets, cash,
    /* P11 phiếu thu / chi · bước 7d: sổ quỹ máy chủ (bản giả đánh số ở máy) */
    async addCash(d: Omit<CashDoc, 'no' | 'by' | 'at'>, appr?: string) {
      if (MOCK) { const no = (d.kind === 'chi' ? 'PC-' : 'PT-') + String(++cseq[d.kind]).padStart(4, '0'); setCash((x) => [...x, { ...d, no, by: store.user, at: new Date().toTimeString().slice(0, 5) }]); return no; }
      const r = await api.post<CashSrv & { doc: CashDoc }>('cash', { ...d, appr, uid: `${store.user}-${Date.now().toString(36)}` });
      this.loadCash(r); return r.doc.no;
    },
    /* bước 7d: phiếu thu / chi hôm nay + CK chờ đối soát (P12, chỉ Chủ / Người nhà) từ máy chủ */
    loadCash(x: CashSrv) {
      setCash(x.docs);
      if (x.ck) setRems((rs) => [...rs.filter((r) => r.kind !== 'Chuyển khoản'), ...x.ck!.map((c): Task => ({ id: 'ck' + c.no, kind: 'Chuyển khoản', code: 'HĐ ' + c.no, who: c.who, amt: c.amt, cid: c.cid, info: `${fmt(c.amt)}đ · ${c.at} · chưa thấy tiền về` }))]);
    },
    /* P12 đối soát: ok = tiền đã về; không = chuyển thành nợ khách. Bản thật không hoàn tác (sổ chỉ ghi thêm) */
    async ckDone(r: Task, ok: boolean) {
      if (MOCK) return this.remDone(r);
      const x = await api.post<CashSrv & { cust?: Customer }>('cash/ck/' + r.code.replace('HĐ ', ''), { ok });
      custApply(x.cust); setBills((bs) => bs.map(fresh)); this.loadCash(x);
      return null;
    },
    /* P22 ghi phiếu trả DT-…: hàng về kho bán (hàng lỗi để riêng), cộng tiền đã trả của HĐ. ponytail: tồn sửa ở máy như bán hàng (sổ kho máy chủ ở bước 3b) */
    retApply(k: Ret, how: string, ex = 0, srv?: string) {
      const no = srv ?? 'DT-' + String(++dtSeq).padStart(4, '0');
      if (k.back === 'kho' && !srv) for (const x of k.rows) { const p = byId(x.pid), q = x.qty * unitOf(p, x.unit, x.vid).f; if (x.vid) p.variants!.stock[x.vid] = (p.variants!.stock[x.vid] ?? 0) + q; else p.stock += q; }
      setRets((r) => [...r, { no, hd: k.hd, refund: k.total, ex, how, back: k.back, reason: k.reason, rows: k.rq.map((qty, i) => ({ i, qty })).filter((x) => x.qty > 0), ...(k.cut?.cut || k.cut?.vc.length ? { ud: { vc: k.cut.vc, ud: k.cut.ud } } : {}) }]);
      return no;
    },
    /* ⇄ Đổi hàng: bill mới của khách đó (nhóm giá theo HĐ) mang ngăn kéo hàng trả; đang ở bill đổi thì chỉ cập nhật */
    exchange(h: Invoice, rq: number[], reason: string, back: Ret['back'], upd = false, tok?: string, pg?: string, into = false, cho?: Cho | null, max = Infinity) {
      const ret: Ret = { ...retPack(h, rq, reason, back), min: upd ? bill.ret?.min : false, appr: tok ?? (upd ? bill.ret?.appr : undefined) };
      if (ret.total > max) { ret.giam = ret.total - max; ret.total = max; } /* DTR-2 */
      const cut = retCut(h, rq, rets, ret.total); /* UD-1 đợt 3: máy chủ trừ y hệt vào tiền hàng trả */
      if (cut.cut || cut.vc.length) { ret.cut = cut; ret.total -= cut.cut; }
      if (upd) { edit((b) => { b.ret = rq.some((q) => q > 0) ? ret : undefined; }); return; }
      const c = customers.find((x) => x.id === h.cid) ?? walk;
      /* TRG-1 đổi vào bill đang mở (HistModal intoWhy đã kiểm): giỏ trống = như bill mới · khách mua nhanh → khách của HĐ (giá giỏ tính lại như chọn khách) */
      if (into) { edit((b) => { if (!b.lines.length) { b.cust = c; b.group = h.group; } else if (b.cust.type === 'walk' && c.type !== 'walk') { b.cust = c; b.group = null; b.nl = undefined; b.po = undefined; b.walkName = ''; b.walkPhone = ''; }
        b.label = b.label || 'đổi HĐ ' + h.no; b.ret = ret; }); return; }
      const b = newBill(); b.cust = c; b.group = h.group; b.label = 'đổi HĐ ' + h.no; b.ret = ret;
      /* GN2-4 Sửa đơn từ phiếu giao Chờ giao: không trả món nào = chỉ thêm hàng · giao theo phiếu cũ, phần mua thêm thu khi giao (COD) */
      if (pg) { b.pg = pg; b.pgo = cho ?? undefined; b.label = cho?.how === 'lay' ? `sửa gói ${pg}` : `sửa đơn ${pg}`; if (!rq.some((q) => q > 0)) b.ret = undefined; b.walkName = h.cid === 'walk' ? h.name.replace(/^Khách mua nhanh:? ?/, '') : '';
        b.delivery = { ...b.delivery, on: true, cod: true, fee: 0, name: h.name, addr: (cho?.how === 'lay' ? 'khách đến lấy · gói ' : 'theo phiếu giao ') + pg }; }
      setBills([...bills, b]); setCur(bills.length);
    },
    retFold: () => edit((b) => { if (b.ret) b.ret.min = !b.ret.min; }),
    /* bước 7a: sổ HĐ, phiếu trả, địa chỉ nhớ lấy từ máy chủ sau đăng nhập */
    loadSales(h: Invoice[], r: typeof rets, a: Record<string, Addr[]>) { setHist(h); setRets(r); setAddrs(a); },
    /* CN-1: HĐ mới / có trả hàng từ máy khác → thay theo số HĐ; khách (nợ, điểm) mới nhất vào bill đang mở */
    liveSales(h: Invoice[], r: typeof rets) {
      const by = <T extends { no: string }>(xs: T[], ys: T[]) => [...xs.filter((x) => !ys.some((y) => y.no === x.no)), ...ys];
      setHist((x) => by(x, h)); setRets((x) => by(x, r)); setBills((bs) => bs.map(fresh));
    },
    /* P10: ghi HĐ vừa bán vào sổ (P21: khách đưa + mệnh giá + tiền thối) */
    record(inv: Omit<Invoice, 'day' | 'time' | 'by'>) { setHist((x) => [...x, { ...inv, lines: inv.lines.map((l) => ({ ...l, kids: l.kids ?? snapOf(byId(l.pid)) })), day: 0, time: new Date().toTimeString().slice(0, 5), by: store.user }]); },
    pur, setPur,
    purLoad,
    /* xác nhận nhập kho: bản thật máy chủ tính lại vốn / tồn / nợ (M1); kết quả hiển thị (giữ hàng cho đơn khách, gợi ý giá bán) tính ở máy trước khi vốn đổi */
    async purConfirm(e: Draft, uid: string, drf?: string | null) {
      const loc = confirm(pur, e, docs, MOCK ? (role === 'chu' ? 'Chủ' : 'Lan') : store.user);
      if (MOCK) { applyEff(loc.effs); setPur(loc.st); return loc.res; }
      const r = await purSrv<{ no: string; cost?: SrvCost[] }>('purchase/receipts', { ...e, uid, drf });
      return { ...loc.res, no: r.no, sug: r.cost ? sugSrv(loc.res.sug, r.cost, r.no) : loc.res.sug.map((g) => ({ ...g, no: r.no })), /* MHG-1 A1 */ d1: e.sid ? debtOf({ ...pur, ...r.pur }, e.sid) : 0 };
    },
    /* CM-1 / CM-2 thêm một món hoặc cả lượt (items ≤ 100, máy chủ một giao dịch) vào Cần mua từ POS (máy chủ gộp: giữ số lớn hơn / add cộng thêm; cnt = tồn đếm tuỳ ý) · undo = trả dòng về như trước */
    async purNeedAdd(b: CmItem | { items: CmItem[] } | { undo: CmUndo | CmUndo[] }) {
      return purSrv<{ row?: Need; prev?: Need | null; res?: { row: Need; prev: Need | null }[] }>('purchase/need/add', b);
    },
    /* MH-10 bỏ dòng Cần mua (lý do, nhật ký máy chủ) · undo = lấy lại các dòng vừa bỏ. Trả các dòng đã bỏ / lấy lại */
    async purNeedDrop(xs: Need[], why: string, undo = false): Promise<Need[]> {
      if (MOCK) { const k = (x: Need) => x.pid + '|' + (x.vid ?? ''), ks = new Set(xs.map(k)); setPur((s) => ({ ...s, need: undo ? [...s.need, ...xs.filter((x) => !s.need.some((y) => k(y) === k(x)))] : s.need.filter((x) => !ks.has(k(x))) })); return xs; }
      const r = await purSrv<{ rows: Need[] }>('purchase/need/drop', undo ? { undo: xs } : { rows: xs.map((x) => ({ pid: x.pid, vid: x.vid })), why });
      return r.rows.map((x) => ({ ...x, vid: x.vid ?? null }));
    },
    /* MH-9C6 phiếu điều chỉnh ĐCN cho phiếu nhập (máy chủ tính tồn, vốn, nợ; trả trạng thái mua hàng + hàng đổi) */
    async purDcn(no: string, body: { why: string; appr?: string; lines: { i: number; qty: number; price: number; dT: Dt; dV: number; vr?: number; to?: { pid: string; vid: string | null; unit: string } }[] }) {
      return purSrv<{ no: string; dn: number }>('purchase/receipts/' + encodeURIComponent(no) + '/dcn', body);
    },
    async purSubmit(e: Draft, uid: string, drf?: string | null) { if (MOCK) { const r = submit(pur, e); setPur(r.st); return r.no; } return (await purSrv<{ no: string }>('purchase/receipts', { ...e, uid, drf })).no; },
    /* Lát C · B7: d = ngày trên phiếu (yyyy-mm-dd), dAppr = mã duyệt PIN Chủ khi lùi quá 7 ngày */
    /* TN-1: docs = trả theo phiếu nhập (gạch đúng phiếu chọn); không có = gạch nợ cũ trước */
    async purPay(sid: string, amt: number, m: string, d?: string, dAppr?: string, docs?: PayAl[]) {
      if (MOCK) { const r = docs ? payByDoc(pur, sid, docs, m, d) : payDebt(pur, sid, amt, m, d); setPur(r.st); return r.pc; }
      return (await purSrv<{ pc: Voucher }>('purchase/pays', { sid, m, d, dAppr, ...(docs ? { docs } : { amt }) })).pc;
    },
    /* NCT-1 7a thu tiền NCC (NCC nợ cửa hàng): phiếu thu PT vào sổ quỹ + sổ nợ NCC (máy chủ kiểm quyền, tối đa số NCC nợ) */
    async purCollect(sid: string, amt: number, m: string, note: string, d?: string, dAppr?: string) {
      return (await purSrv<{ pt: { no: string; sid: string; amt: number; m: string; d: number; note: string; left: number; by: string } }>('purchase/collect', { sid, amt, m, note, d, dAppr })).pt;
    },
    /* NCT-1 8a NCC giảm giá HĐ (phiếu GH): máy chủ chia phần giảm vào vốn, gạch nợ HĐ trước */
    async purGh(no: string, t: Dt, v: number, why: string) { return purSrv<GhRes>('purchase/receipts/' + encodeURIComponent(no) + '/gh', { t, v, why }); },
    /* sổ nợ NCC theo ngày chứng từ: from / to yyyy-mm-dd (to trống = hôm nay) */
    async purLedger(sid: string, from?: string | null, to?: string | null): Promise<Led> {
      if (MOCK) return ledgerMock(pur, sid, from, to);
      return api.get<Led>(`purchase/suppliers/${encodeURIComponent(sid)}/ledger?` + new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }));
    },
    /* hồ sơ NCC sửa tại ô (Chủ / Người nhà; máy chủ kiểm) */
    async purSupSave(id: string, patch: Partial<PurState['sup'][number]>) {
      const cur = pur.sup.find((x) => x.id === id)!, next = patch.phones ? withPhones({ ...cur, ...patch }, patch.phones) : { ...cur, ...patch };
      if (!MOCK) Object.assign(next, await api.put<PurState['sup'][number]>('purchase/suppliers/' + encodeURIComponent(id), next));
      setPur((s) => ({ ...s, sup: s.sup.map((x) => (x.id === id ? next : x)) }));
      return next;
    },
    async purReturn(no: string, qtys: number[], how: 'debt' | 'cash', why: string) {
      if (MOCK) { const r = returnTo(pur, no, qtys, how, why); applyEff(r.effs); setPur(r.st); return r.tn; }
      return (await purSrv<{ tn: Tn }>('purchase/returns', { no, qtys, how, why })).tn;
    },
    /* MH-2 Trả NCC theo bước: no = null → lưu phiếu Đang gom (mới / sửa: body.no) · có no → chuyển bước {do, …}. Máy chủ kiểm quyền, tồn, giá */
    async purTn(no: string | null, body: Record<string, unknown>) {
      const r = await purSrv<{ tn: Tn; hold: Record<string, number> }>(no ? 'purchase/tns/' + encodeURIComponent(no) : 'purchase/tns', body);
      setHold(r.hold);
      return r.tn;
    },
    /* NCC mới gõ ở hộp Nhập hàng: tên trước, Chủ bổ sung SĐT / tài khoản sau */
    /* T-7: NCC mới (kèm SĐT, hạn TT, nợ đầu kỳ = phiếu DC không ngày; Người nhà gửi mã duyệt Chủ d0Appr) */
    async purSup(name: string, more: { phones?: Phone[]; term?: number; d0?: number; d0Appr?: string; contact?: string; addr?: string; note?: string } = {}) {
      if (MOCK) {
        const id = 's' + (pur.sup.length + 1);
        let st: PurState = { ...pur, sup: [...pur.sup, withPhones({ id, name, phone: '', bank: '', term: more.term || 30, contact: more.contact, addr: more.addr, note: more.note }, more.phones ?? [])] };
        if (more.d0) st = adjDebt(st, id, more.d0, null, 'Nợ đầu kỳ', role === 'chu' ? 'Chủ' : 'Người nhà').st;
        setPur(st); return id;
      }
      const x = await api.post<PurState['sup'][number]>('purchase/suppliers', { name, ...more });
      if (more.d0) await this.purReload(); else setPur((s) => ({ ...s, sup: [...s.sup, x] }));
      return x.id;
    },
    async purReload() { purLoad(await api.get<PurSrv>('purchase')); },
    /* MH-5: chương trình CK NCC theo kỳ (path '' | '/<id>' | '/<id>/close'); máy chủ trả lại cả trạng thái mua hàng */
    async purCk(path: string, body: unknown, put = false) { return purSrv<{ id?: number; ref?: string }>('purchase/cks' + path, body, put); },
    /* Lát D · D-2: phiếu điều chỉnh nợ NCC (d null = nợ đầu kỳ) */
    async purAdj(sid: string, amt: number, d: string | null, why: string, appr?: string): Promise<SupAdj> {
      if (MOCK) { const r = adjDebt(pur, sid, amt, d, why, role === 'chu' ? 'Chủ' : 'Người nhà'); purR.current = r.st; setPur(r.st); return r.dc; }
      return (await purSrv<{ dc: SupAdj }>('purchase/adjs', { sid, amt, why, appr, ...(d ? { d } : { dau: true }) })).dc;
    },
    /* Lát D · D-1: sửa SĐT khách (mọi vai trò; máy chủ ghi nhật ký) */
    async custPhones(cid: string, ps: Phone[]) {
      const c = customers.find((x) => x.id === cid); if (!c) return;
      Object.assign(c, withPhones(c, ps));
      if (!MOCK) await push();
      setBills((bs) => bs.map(fresh));
    },
    /* POS-2 C2: sửa địa chỉ / lưu nhóm giá vào hồ sơ ngay trên thẻ khách: gửi thẳng máy chủ (lỗi → báo, không đổi gì); appr = mã duyệt PIN Chủ khi nhân viên đổi nhóm giá */
    async custSave(cid: string, patch: Partial<Customer>, appr?: string) {
      const c = customers.find((x) => x.id === cid); if (!c) return;
      if (MOCK) Object.assign(c, patch);
      else custSaved(await api.put<Customer>('sales/customers/' + encodeURIComponent(cid), { ...c, ...patch, ...(appr ? { grpAppr: appr } : {}), base0: cbase0Of(c) }));
      setBills((bs) => bs.map(fresh));
    },
    /* Lát D · D-2: phiếu điều chỉnh nợ khách (DCK…); giảm gạch HĐ cũ trước (máy chủ) */
    async custAdj(cid: string, amt: number, d: string | null, why: string, appr?: string) {
      const c = customers.find((x) => x.id === cid); if (!c) return '';
      let no: string;
      if (MOCK) { no = 'DCK' + String((c.adjs?.length ?? 0) + 1).padStart(6, '0'); c.debt += amt; c.adjs = [{ no, d, amt, why, by: role === 'chu' ? 'Chủ' : 'Người nhà' }, ...(c.adjs ?? [])].slice(0, 3); }
      else { const r = await post<{ no: string; cust: Customer }>('sales/adjs', { cid, amt, why, appr, ...(d ? { d } : { dau: true }) }); custApply(r.cust); no = r.no; }
      setBills((bs) => bs.map(fresh)); return no;
    },
    /* Lát E: sổ nợ đủ + các lần chốt đối chiếu (NCC / khách); chốt = máy chủ tự tính lại, khoá kỳ đã chốt. Bản giả: chốt ở trình duyệt, không khoá */
    async rcnGet(kind: 'ncc' | 'kh', id: string): Promise<RState> {
      if (!MOCK) return api.get<RState>(`books/recons/${kind}/${encodeURIComponent(id)}`);
      return { rows: kind === 'ncc' ? ledgerMock(purR.current, id).rows : custRowsMock(customers.find((x) => x.id === id)), list: RMOCK.filter((x) => x.kind === kind && x.id === id) };
    },
    async rcnClose(kind: 'ncc' | 'kh', id: string, to: string, amt: number, who: string, note: string, appr?: string): Promise<Rcn> {
      if (!MOCK) return api.post<Rcn>('books/recons', { kind, id, to, amt, who, note, appr });
      const r = closeMock(await this.rcnGet(kind, id), kind, id, to, amt, who, note, role === 'chu' ? 'Chủ' : 'Người nhà', RMOCK.length + 1);
      RMOCK.unshift(r); return r;
    },
    /* SRC-11 · INV-15 (bước 7d · G6): phiếu báo kho + xử lý món lệch ở máy chủ; bản giả chạy lib/pur.ts */
    async purCount(d: { shelf: string; items: BkItem[] }) {
      const r = await purSrv<{ no: string; kh: number; ch: number; nd: number }>('purchase/counts', d); setPur((x) => ({ ...x, bk: null })); return r;
    },
    async purCountAct(ids: number[], a: 'duyet' | 'bo' | 'lai' | 'sua' | 'kk' /* HHG-1 W4: đếm lại = đợt kiểm, trả số đợt */, why = '', cnt?: number, x?: { who: number[]; note: string }) {
      return (await purSrv<{ adj?: string }>('purchase/counts/act', { a, why, cnt, ids, ...x })).adj ?? '';
    },
    /* người dùng 2026-12-08: Chủ / Người nhà bỏ yêu cầu đếm lại (đã đếm cách khác / không cần nữa) → giữ tồn máy */
    async purRcBo(keys: { pid: string; vid: string | null }[], why = '') {
      if (MOCK) { setPur((s) => ({ ...s, recount: s.recount.filter((r) => !keys.some((k) => k.pid === r.pid && k.vid === r.vid)) })); return; }
      await purSrv('purchase/counts/act', { a: 'rc_bo', keys, why });
    },
    async purAssign(no: string, sid: string) { if (MOCK) setPur((s) => ({ ...s, rc: s.rc.map((r) => (r.no === no ? { ...r, sid, place: undefined } : r)) })); else await purSrv(`purchase/receipts/${no}/sup`, { sid }, true); },
    /* MH-7 NCC đã gửi nhà xe / bỏ gửi xe (off) / no = 'moi' + sid: đơn rỗng. Bản giả không có nhà xe */
    async purPrepay(body: Record<string, unknown>) { if (MOCK) throw new Error('Trả trước NCC cần máy chủ'); return purSrv<{ pc: string; po: string }>('purchase/prepay', body); }, /* PTT-1 */
    async purPoXe(no: string, body: Record<string, unknown>) { if (MOCK) throw new Error('Bản dữ liệu giả chưa có nhà xe (cần máy chủ)'); return (await purSrv<{ no: string }>(`purchase/orders/${no}/xe`, body)).no; },
    /* MH-11: xử lý phần thiếu đơn mua (chuyển Cần mua / bỏ mua) · {undo: k} hoàn tác */
    async purPoShort(no: string, body: { lines: { i: number; a: 'need' | 'bo' }[]; why?: string } | { undo: string }) {
      if (MOCK) throw new Error('Xử lý phần thiếu cần máy chủ (bản thật)');
      return purSrv<{ k?: string; st?: string }>('purchase/orders/' + no + '/short', body);
    },
    async purPoSt(no: string, st: string) { if (MOCK) setPur((s) => ({ ...s, po: s.po.map((x) => (x.no === no ? { ...x, st } : x)) })); else await purSrv('purchase/orders/' + no, { st }, true); },
    /* lập đơn mua từ Cần mua: r = orderNeeds (tính ở máy); bản thật gửi đơn mới + Cần mua còn lại, số đơn do máy chủ cấp */
    async purOrder(r: { st: PurState; nos: string[] }) {
      if (MOCK) { setPur(r.st); return r.nos; }
      const add = r.st.po.filter((o) => !pur.po.includes(o));
      const x = await purSrv<{ nos: string[] }>('purchase/orders', { orders: add.map((o: Po) => ({ sid: o.sid, expOff: o.expOff, forDoc: o.forDoc, lines: o.lines })), need: r.st.need });
      return x.nos.map((no, i) => `${no} (${pur.sup.find((y) => y.id === add[i].sid)?.name})`);
    },
    /* PIN Người nhà/Chủ (bản giả kiểm ở trình duyệt; bản thật kiểm ở backend) */
    askPin: (msg: string, ok: (tok?: string, by?: string) => void, rq?: PinRq, k?: Perm) => (k && role === 'nv' && perms.includes(k) ? ok(undefined, store.user) : pinAsk({ msg, ok, rq })), /* QNV k: nhân viên được tick → làm thẳng */
    /* Nhân viên ngoài cần PIN; Người nhà/Chủ làm thẳng */
    guard: (msg: string, ok: (tok?: string, by?: string) => void, rq?: PinRq, k?: Perm) => (role !== 'nv' ? (k && SELF.has(k) ? pinAsk({ msg, ok, rq, self: true }) : ok(undefined, store.user))
      : k && perms.includes(k) ? ok(undefined, store.user) : pinAsk({ msg, ok, rq })), /* RS-3: Chủ / Người nhà làm việc vượt quy định trong lúc bán → hộp Duyệt (không PIN) */ /* tok: mã duyệt dùng một lần (S1) · rq: dòng giá (P19 chờ duyệt tại dòng) */
    /* KM-1: Giảm giá bill vượt bớt lẻ → nhân viên chưa có quyền KM cần PIN (máy chủ kiểm lại); mức đã duyệt giữ, hạ thấp không hỏi lại */
    setDisc(d: Bill['discount'], done?: () => void) {
      const v = discOf(totals(bill).sub, d), lim = shop.bot ?? 1000;
      const ok = (tok?: string) => { edit((x) => { x.discount = d; if (v > lim && !(x.dap && v <= x.dap.v)) x.dap = { v, tok }; }); done?.(); };
      if (v <= lim || bill.src || (bill.dap && v <= bill.dap.v) || role !== 'nv' || perms.includes('km')) ok();
      else pinAsk({ msg: `Giảm giá bill ${fmt(v)}đ (vượt bớt lẻ ${fmt(lim)}đ)`, ok });
    },
    setDoc: (no: string, fn: (d: Doc) => Doc) => setDocs((ds) => ds.map((d) => (d.no === no ? fn(d) : d))),
    addDoc: (d: Doc) => setDocs((ds) => [...ds, d]),
    /* DLV-09: trùng địa chỉ (không phân biệt hoa thường) thì cập nhật, không thì thêm mới */
    rememberAddr(cid: string, a: Addr) {
      const list = addrs[cid] ?? [], same = (x: Addr) => x.addr.trim().toLowerCase() === a.addr.trim().toLowerCase();
      const next = list.some(same) ? list.map((x) => (same(x) ? a : x)) : [...list, a], c = customers.find((x) => x.id === cid);
      if (c) c.addrs = next; /* bước 7a: gửi máy chủ cùng hồ sơ khách */
      setAddrs({ ...addrs, [cid]: next });
      return list.some(same);
    },
    isCut: (pid: string) => !!rm[pid],
    /* kế hoạch cắt của mọi dòng cùng hàng trong bill (kể cả dòng nháp chưa vào giỏ) */
    plans: (pid: string, draft?: Line, ls = bill.lines) => planList([...inBase(byId(pid), [...ls.filter((l) => l.pid === pid), ...(draft ? [draft] : [])]), ...kidCuts(ls, pid)], rm[pid] ?? [], rolls[pid] ?? 0, specOf(byId(pid))), /* SX-1 W4: + đoạn cắt của món lắp, sau dòng cắt thường (máy chủ cùng thứ tự) */
    /* CL-4: dòng giữ đơn vị khách mua (ex.unit); đơn vị cân: wm = số mét cắt, pka / pkBy = mã duyệt (POS-5b) */
    addCutLine: (pid: string, qty: number, cut: Cut, ex?: CutEx) => edit((b) => { b.lines.push({ ...newLine(pid, null, ex?.unit ?? byId(pid).units[0].n, qty), cut, wm: ex?.wm, pka: ex?.pka, pkBy: ex?.pkBy }); }),
    setCut: (key: number, cut: Cut, qty?: number, ex?: CutEx) => editLine(key, (l) => {
      l.cut = cut;
      if (qty) { const un = ex?.unit ?? byId(l.pid).units[0].n; if (un !== l.unit) { l.override = null; l.approved = false; } l.qty = qty; l.unit = un; l.wm = ex?.wm; l.pka = ex?.pka; l.pkBy = ex?.pkBy; l.wu = undefined; }
    }),
    async addRem(pid: string, len: number, appr?: string) {
      if (!MOCK) { const r = await post<{ id: string }>('inventory/rem', { pid, len, appr }); this.cutLoad(); return r.id; }
      const id = '#R-0' + remSeq++;
      setRm((x) => ({ ...x, [pid]: [...(x[pid] ?? []), { id, len }] }));
      return id;
    },
    /* bước 7d: đoạn dở + cuộn nguyên theo danh mục máy chủ (sau đăng nhập, sau bán / trả, khi máy chủ báo đoạn đã đổi) */
    cutLoad(srv?: Record<string, NonNullable<Product['cut']>>) {
      if (MOCK) return;
      for (const [pid, c] of Object.entries(srv ?? {})) { const p = products.find((y) => y.id === pid); if (p) p.cut = c; }
      const ps = products.filter((p) => p.cut);
      setRm(Object.fromEntries(ps.map((p) => [p.id, p.cut!.rem ?? []]))); setRolls(Object.fromEntries(ps.map((p) => [p.id, p.cut!.rolls ?? 0])));
    },
    /* IN-6: cách cắt từng dòng (theo key) để in phiếu soạn — mỗi đoạn một dòng; bán theo cân thêm "(cân rồi cắt ≈ n m)" đầu tiên.
       lines = dòng của bill bất kỳ (giỏ đang mở, đơn soạn); tính trên đoạn dở / cuộn hiện có của máy này */
    cutsOf(lines: Line[]): Record<number, string> {
      const out: Record<number, string> = {};
      for (const pid of cutPids(lines).filter((x) => rm[x])) {
        const p = byId(pid), ls = lines.filter((l) => l.pid === pid);
        for (const [key, pl] of planList([...inBase(p, ls), ...kidCuts(lines, pid)], rm[pid] ?? [], rolls[pid] ?? 0, specOf(p))) {
          const l = ls.find((x) => x.key === key);
          if (!l) { const k = Math.floor(key); out[k] = [out[k], `${p.name} ${ml(pl.q)} m:`, ...cutRows(pl).map((x) => x.t)].filter(Boolean).join('\n'); continue; } /* W4 đoạn của món lắp: in dưới dòng món */
          const w = l.wm != null || unitOf(p, l.unit, l.vid).w;
          out[key] = [...(w ? [`(cân rồi cắt ≈ ${ml(pl.q)} m)`] : []), ...cutRows(pl).map((x) => x.t)].join('\n');
        }
      }
      return out;
    },
    /* G4: kế hoạch cắt quầy đang thấy, gửi kèm HĐ để máy chủ áp đúng (không tự chọn lại) */
    cutPlans() {
      const out: Record<number, unknown> = {};
      for (const pid of cutPids(bill.lines).filter((p) => rm[p])) {
        for (const [key, pl] of this.plans(pid)) out[key] = { mode: pl.mode, q: pl.q, src: pl.src?.id, use: pl.use, n: pl.n, extra: pl.extra };
      }
      return out;
    }, canCost, canPk, can, setPerms, canSeeCost: canSeeCost || vonOff, canEye: canCost || vonOff, seeLai, costOn, costLock, toastMsg, edit, toast, ccNum,
    /* P23 Alt+V: đổi chữ ↔ số (Chủ / Người nhà), tự về chữ sau 30 giây hoặc khi đổi khách */
    /* GP-C2: báo giá NCC máy chủ vừa trả (ghi một dòng) → nạp, không gửi lại cả bảng */
    quoteLoad(qs: Quote[]) { if (board.current) board.current.quotes = JSON.stringify(qs); setPur((s) => ({ ...s, quotes: qs })); },
    toggleCC() { if (!canCost) return; const so = shop.cc.show === 'so'; setNum(!ccNum); toast(!ccNum ? 'Vốn / giá nhập: hiện SỐ' + (so ? '' : ' (tự về chữ sau 30 giây · Alt+V)') : 'Vốn / giá nhập: hiện MÃ CHỮ' + (so ? ' (tự hiện số lại sau 30 giây · Alt+V)' : '')); },
    /* vốn để hiện: Chủ / Người nhà theo chữ / số; nhân viên ngoài (bản thật) theo chuỗi chữ máy chủ gửi */
    costTxt: (p: Product, vid: string | null, f = 1) => (seeLai || MOCK ? cf(costOf(p, vid) * f) : costCodeOf(p, vid)),
    setCostHold: (v: boolean) => { if (v && vonHave() && !offNow().von) vonAsk(true); else setCostHold(v); }, setToastMsg,
    setRole: (r: Role) => { setRole(r); if (r === 'nv') { setCostLock(false); setCostHold(false); } },
    toggleCost: () => { if (vonHave() && !offNow().von) vonAsk(true); else setCostLock((v) => !v); },

    /* DV-C1 trả khách hàng sửa có tiền: bill mới của khách, dòng công (dịch vụ gõ giá, người làm theo phiếu) + linh kiện (trừ kho khi lập HĐ); HĐ đóng các món */
    scBill(s: Sc, its: ScItem[], scans: Record<string, string>, names: Record<string, string>, recv?: Recv) {
      /* FX-1: linh kiện đã ngừng bán / lưu trữ → máy chủ từ chối bill; báo trước, chưa đưa vào giỏ */
      const off = its.flatMap(billLk).filter((x) => x.pid).map((x) => products.find((p) => p.id === x.pid)).filter((p) => !p || !onSale(p));
      if (off.length) { toast(`Linh kiện ${off.map((p) => p?.name ?? '?').join(', ')} đã ngừng bán / lưu trữ: chuyển lại "Đang bán" ở Hàng hoá rồi trả khách`); return false; }
      const b = newBill(), dv = products.find((p) => p.id === 'dv-khac') ?? products.find((p) => p.svc && !p.base);
      b.cust = customers.find((c) => c.id === s.cid) ?? walk; b.label = 'trả sửa ' + s.no; b.sc = { no: s.no, items: its.map((x) => x.i), scans, recv, left: s.items.filter((x) => !SHUT.includes(x.st) && !its.some((y) => y.i === x.i)).map((x) => `${code(s.no, x.i)} ${itName(x)}`) };
      if (b.cust.id === walk.id) { b.walkName = s.name; b.walkPhone = s.phone; }
      for (const it of its) {
        const n0 = b.lines.length, c = code(s.no, it.i);
        {
          if (it.kind === 'sc' && it.cong && dv) b.lines.push({ ...newLine(dv.id, null, dv.saleUnit, 1), override: it.cong, note: `Sửa ${c} · ${itName(it)}`.slice(0, 200), ...(it.who ? { who: { '': { w: it.who, n: names[it.who] ?? '', ...(it.tm ? { tm: it.tm } : {}) } } } : {}) /* DV-12C6 phút sửa */ });
          for (const x of billLk(it)) {
            if (x.pid && x.gia != null) { b.lines.push({ ...newLine(x.pid, x.vid, x.unit, x.q), override: x.gia, note: `Giá báo ${c}`.slice(0, 200) }); continue; } /* DV-13C3 đúng đơn giá đã báo */
            if (!x.pid) { /* DV-10C5 linh kiện mua ngoài: dòng gõ giá (không trừ tồn) như "Công ngoài danh mục"; vốn trống → Bổ sung vốn */
              if (dv) b.lines.push({ ...newLine(dv.id, null, dv.saleUnit, x.q), override: x.gia ?? 0, approved: true, ad: true, note: `LK mua ngoài: ${x.name} (${x.unit}) · ${c}`.slice(0, 200), ...(x.von != null ? { who: { '': { w: '', n: '', pay: x.von } } } : {}) /* tiền trả / đơn vị (máy chủ nhân SL) */ });
              continue;
            }
            const l = b.lines.find((y) => y.pid === x.pid && y.vid === x.vid && y.unit === x.unit && y.override == null); if (l) l.qty = r3(l.qty + x.q); else b.lines.push(newLine(x.pid, x.vid, x.unit, x.q));
          }
        }
        /* DV-4: phí kiểm tra / phí BH theo luật (máy chủ kiểm lại; bớt dưới mức cần PIN) · miễn thì HĐ ghi "Đã miễn" */
        const fee = feeDue(it), fp = products.find((p) => p.id === (it.kind === 'bh' ? 'dv-phibh' : 'dv-phikt'));
        if (fee && fp) b.lines.push({ ...newLine(fp.id, null, fp.saleUnit, 1), override: fee, feeMin: fee, note: `${fp.name} ${c} · ${itName(it)}`.slice(0, 200) });
        if (feeMien(it)) (b.sc.mien ??= []).push({ c, v: it.fee! });
        if (xeDue(it) && dv) b.lines.push({ ...newLine(dv.id, null, dv.saleUnit, 1), override: xeDue(it), approved: true, note: `Tiền xe gửi sửa ngoài ${c} · ${itName(it)}`.slice(0, 200) }); /* DV-10C2 */
        /* DV-19 W4 (a): công / từng vật tư NCC dòng riêng theo giá khách (máy chủ gắn vốn theo ghi chú) · chưa gõ giá → dòng 0đ chờ gõ ngay trên giỏ */
        if (dv) for (const x of gkDue(it)) b.lines.push({ ...newLine(dv.id, null, dv.saleUnit, 1), override: x.k ?? 0, approved: true, note: (x.t === 'c' ? `Sửa ${c} · ${itName(it)}` : `Vật tư ${c} · ${x.n} × ${x.q}`).slice(0, 200),
          ...(x.k == null ? { gk: { n: x.t === 'c' ? `Công sửa ngoài ${c}` : x.n, ...(x.v != null ? { v: x.v } : {}) } } : {}) });
        if (it.wn && b.lines[n0]) b.lines[n0].wn = it.wn; /* điều kiện BH riêng in dưới dòng đầu của món */
      }
      setBills([...bills, b]); setCur(bills.length);
      return true;
    },
    addLine(pid: string, vid: string | null, unit: string, qty: number) {
      edit((b) => {
        const l = b.lines.find((x) => x.pid === pid && x.vid === vid && x.unit === unit && x.override == null && !x.as && x.km?.par == null); /* KM-1: không cộng vào dòng quà */
        if (l) l.qty = rlQ(pid, l.qty + qty); else b.lines.push(newLine(pid, vid, unit, rlQ(pid, qty)));
      });
    },
    /* PMM-05: thêm hàng kèm giá chọn từ bảng hỗ trợ giá; giá khác thì tách dòng riêng (giá sửa tay) */
    addPriced(pid: string, vid: string | null, unit: string, qty: number, price: number | null, approved = false, tok?: string, by?: string) {
      edit((b) => {
        const l = b.lines.find((x) => x.pid === pid && x.vid === vid && x.unit === unit && x.override === price && !x.as && x.km?.par == null);
        if (l) { l.qty = rlQ(pid, l.qty + qty); if (approved) { l.approved = true; l.appr = tok; l.apv = price ?? undefined; l.apvBy = by; } } else b.lines.push({ ...newLine(pid, vid, unit, rlQ(pid, qty)), override: price, approved, appr: approved ? tok : undefined, ...(approved && price != null ? { apv: price, apvBy: by } : {}) });
      });
    },
    /* SCH-02 hoàn tác: chỉ trừ đúng phần vừa thêm, không đụng các sửa khác trong giỏ */
    undoAdd(u: { bill: number; pid: string; vid: string | null; unit: string; qty: number }) {
      setBills((bs) => bs.map((x) => {
        if (x.id !== u.bill) return x;
        const y = structuredClone(x), l = y.lines.find((z) => z.pid === u.pid && z.vid === u.vid && z.unit === u.unit && z.override == null && !z.as && z.km?.par == null);
        if (l) { l.qty = r3(l.qty - u.qty); if (l.qty <= 0) y.lines.splice(y.lines.indexOf(l), 1); }
        return y;
      }));
    },
    /* UOM-15 · POS-3: chọn mốc (1 xị, 100 g) = dòng theo mốc; chọn lại đúng mốc đó → cộng vào dòng có sẵn (1 xị → 2 xị). "Lượng khác" (150 g) không khớp mốc
       → dòng riêng, lượng cố định. vid có = sơn đong lẻ (VAR-10, qty là lít) */
    addSmall(pid: string, s: string, vid?: string | null) {
      const p = byId(pid), r = parseQty(p, s);
      if (r.err !== undefined || !(r.qty > 0)) { toast(r.err ?? 'Gõ lượng, VD 150g · 7 lạng'); return false; }
      const as = r.as ?? (r.qty < 1 || p.pour ? qtyTxt(baseUnit(p), r.qty) : null), v = vid ?? null;
      const mk = as ? mkOf(p, { qty: r.qty, as }) : null;
      /* RLN-3 D ("duyệt và code thẳng" 2026-12-24, chốt "từng phần"): chọn lại cùng mốc = dòng cũ thêm 1 phần (như ＋ trên dòng: "1 xị × 2 phần" = 2 × giá 1 xị).
         Không gộp: hàng cắt lẻ (mỗi khúc 1 dòng · POS-6), đong sơn, dòng sửa giá tay */
      const per = mk ? mkAs(p, mk.a, mk.n) : as, same = per && !p.pour && !this.isCut(pid) ? bill.lines.find((l) => l.pid === pid && (l.vid ?? null) === v && l.override == null && !l.pour && l.as && phOf(l.as).per === per && Math.abs(l.qty / phOf(l.as).n - r.qty) < 1e-6) : undefined;
      if (same) { const n = phOf(same.as!).n + 1; this.setPh(same.key, n); toast(`Đã thêm ${per} × ${p.name} · thành ${phAs(per!, n)}`); return true; }
      /* POS-6: mỗi lần chọn mốc = một dòng riêng (hàng cắt lẻ: một khúc riêng); muốn cắt liền thì ＋ trên dòng */
      const msg = `Đã thêm ${mk ? mkAs(p, mk.a, mk.n) : as ?? s} × ${p.name}${v ? ' ' + v.replace('-', '/') + (p.pour ? ' (đong từ lon đang khui)' : '') : ''} · dòng riêng${this.isCut(pid) ? ' (khúc riêng)' : ''}`;
      edit((b) => { b.lines.push({ ...newLine(pid, v, p.pour ? p.units[0].n : r.unit ?? suOf(p, v), r.qty), as: mk ? mkAs(p, mk.a, mk.n) : as, step: mk ? { q: mk.a.at, as: mkAs(p, mk.a, 1) } : { q: r.qty, as }, ...(p.pour && v ? { pour: { size: pourSize(p, v) } } : {}) }); });
      toast(msg);
      return true;
    },
    /* UOM-06: ô số lượng hiểu chữ đo (200g, 1 xị, 3 tấc) và đơn vị của hàng (2 can) */
    setQtyTxt(key: number, s: string) {
      const l = bill.lines.find((x) => x.key === key); if (!l) return;
      if (l.as && !this.isCut(l.pid) && /^\s*\d+\s*$/.test(s)) { this.setPh(key, +s); return; } /* PH-1: dòng lượng nhỏ gõ số = số phần */
      const p = byId(l.pid), r = parseQty(p, s);
      if (r.err !== undefined) { toast(r.err); return; }
      edit((b) => {
        const y = b.lines.find((x) => x.key === key)!;
        if (!(r.qty > 0)) { b.lines = b.lines.filter((x) => x.key !== key); return; }
        if (r.unit && r.unit !== y.unit && !y.pour && unitsOf(p, y.vid).some((u) => u.n === r.unit)) { y.unit = r.unit; y.override = null; y.approved = false; }
        y.qty = r3(r.qty); y.as = r.as ?? (y.pour ? qtyTxt('lít', r.qty) : null); y.step = undefined; y.mp = undefined;
      });
    },
    /* POS-3: ô số lượng dòng theo mốc = số mốc (2 → 2 xị); 0 = xoá dòng */
    setMk(key: number, n: number) {
      const l = bill.lines.find((x) => x.key === key); if (!l) return;
      const p = byId(l.pid), mk = mkOf(p, l); if (!mk) return;
      n = Math.round(n);
      edit((b) => {
        if (n <= 0) { b.lines = b.lines.filter((x) => x.key !== key); return; }
        const y = b.lines.find((x) => x.key === key)!;
        y.qty = r3(n * mk.a.at); y.as = mkAs(p, mk.a, n); y.step = { q: mk.a.at, as: mkAs(p, mk.a, 1) };
      });
    },
    /* PH-1 A: số phần của dòng lượng nhỏ (mỗi phần giữ lượng một phần, đong riêng); 0 = xoá dòng */
    setPh(key: number, n: number) {
      const l = bill.lines.find((x) => x.key === key); if (!l?.as) return;
      const ph = phOf(l.as), one = l.qty / ph.n; n = Math.round(n);
      edit((b) => {
        if (n <= 0) { b.lines = b.lines.filter((x) => x.key !== key); return; }
        const y = b.lines.find((x) => x.key === key)!;
        y.qty = r3(one * n); y.as = phAs(ph.per, n);
      });
    },
    /* ＋ / − : dòng lượng nhỏ ± 1 phần (PH-1; hàng cắt lẻ: bước 1 mốc, cắt liền) · dòng "Lượng khác" hàng cắt lẻ lượng cố định · dòng thường ±1 */
    stepQty(key: number, d: 1 | -1) {
      const l = bill.lines.find((x) => x.key === key); if (!l) return;
      if (!l.as) { this.setQty(key, l.qty + d); return; }
      if (!this.isCut(l.pid)) { this.setPh(key, phOf(l.as).n + d); return; }
      const mk = mkOf(byId(l.pid), l);
      if (!mk) { toast(`Lượng ${l.as} gõ tay: muốn đổi lượng thì xoá dòng, chọn lại`); return; }
      this.setMk(key, mk.n + d);
      if (this.isCut(l.pid) && mk.n + d > 0) toast(`${byId(l.pid).name}: ${mkAs(byId(l.pid), mk.a, mk.n + d)} · cắt liền một khúc`); /* POS-6 */
    },
    /* POS-3: dòng theo mốc đổi giá mốc ⇄ theo giá đơn vị chính */
    flipMp(key: number) {
      const l = bill.lines.find((x) => x.key === key); if (!l) return;
      const p = byId(l.pid), mk = mkOf(p, l); if (!mk) return;
      const g = groupOf(bill), o = calc(l, g).total, nl = { ...l, mp: !l.mp, override: null }, t = calc(nl, g).total, mu = l.pour ? 'lít' : p.units[0].n;
      edit((b) => { const y = b.lines.find((x) => x.key === key)!; y.mp = !l.mp || undefined; y.override = null; y.approved = false; });
      toast(`${p.name} ${l.as}: ${fmt(o)} → ${fmt(t)}đ` + (nl.mp ? ` (theo giá ${mu}, làm tròn lên 1.000đ)` : ' (giá lượng nhỏ)'));
    },
    /* giảm 1 ở dòng cuối của hàng đó (bấm số trên ô hàng) */
    tileDec(pid: string) {
      edit((b) => {
        const l = b.lines.filter((x) => x.pid === pid).pop();
        if (!l) return;
        l.qty = r3(l.qty - 1);
        if (l.qty <= 0) b.lines.splice(b.lines.indexOf(l), 1);
      });
    },
    /* thay toàn bộ dòng của một mặt hàng (popup chọn loại · đơn vị) */
    /* POS-23: pr = giá sửa trong hộp chọn loại (override + mức đã duyệt dưới sàn); không truyền pr = giữ như cũ */
    replaceLines(pid: string, rows: { key?: number; vid: string | null; unit: string; qty: number; pr?: LinePr }[]) {
      edit((b) => {
        const old = b.lines.filter((l) => l.pid === pid);
        const keep = rows.map((r) => {
          const o = old.find((l) => l.key === r.key);
          const y = !o ? newLine(pid, r.vid, r.unit, r.qty) : o.unit !== r.unit ? { ...o, override: null, approved: false } : { ...o };
          if (o) { y.unit = r.unit; y.qty = r.qty; }
          if (r.pr) Object.assign(y, r.pr);
          return y;
        });
        const at = b.lines.findIndex((l) => l.pid === pid);
        const rest = b.lines.filter((l) => l.pid !== pid);
        rest.splice(at < 0 ? rest.length : at, 0, ...keep);
        b.lines = rest;
      });
    },
    setQty: (key: number, v: number) => {
      const l0 = bill.lines.find((l) => l.key === key), drop = !!l0?.pk && v > 0 && !packHint({ ...l0, qty: r3(v) }, groupOf(bill)); /* POS-5: dưới một gói → tự bỏ */
      edit((b) => {
        const i = b.lines.findIndex((l) => l.key === key);
        if (i < 0) return;
        if (v > 0) { b.lines[i].qty = rlQ(b.lines[i].pid, v); if (drop) b.lines[i].pk = undefined; if (b.lines[i].km?.par != null) b.lines[i].kmEd = true; /* KM-1: sửa SL quà → giữ */ }
        else if (b.lines[i].km?.set) kmDrop(b, b.lines[i]); else b.lines.splice(i, 1);
      });
      if (drop) toast(`Dưới một gói: đã bỏ giá gói ${byId(l0!.pid).name}`);
    },
    /* POS-5: áp ⇄ bỏ giá gói của dòng (nút gợi ý · Alt+G); chỉ áp khi đủ gói và rẻ hơn.
       POS-5b: đơn vị "Cân" → cả dòng sang kg ước tính, con trỏ vào ô SL để gõ số cân thật (hàng cắt lẻ: kho trừ số mét đã cắt) · nhân viên chưa có quyền → PIN */
    flipPk(key: number) {
      const l = bill.lines.find((x) => x.key === key); if (!l) return;
      const name = byId(l.pid).name;
      if (l.pk || l.wu) {
        editLine(key, (y) => { if (y.wu) { y.unit = y.wu.unit; y.qty = y.wu.qty; y.override = null; y.approved = false; } y.pk = y.wu = y.wm = y.pka = y.pkBy = undefined; });
        toast(`Về giá ${l.wu?.unit ?? l.unit}: ${name}`); return;
      }
      const h = packHint(l, groupOf(bill));
      if (!h) { toast(`${name}: chưa đủ gói hoặc giá gói không rẻ hơn`); return; }
      const go = (tok?: string, by?: string) => {
        editLine(key, (y) => {
          if (h.w) { const p = byId(y.pid); y.wu = { unit: y.unit, qty: y.qty }; if (p.cut) y.wm = y.qty * unitOf(p, y.unit, y.vid).f; y.unit = h.w.n; y.qty = h.w.q; y.override = null; y.approved = false; }
          else y.pk = true;
          y.pka = tok; y.pkBy = by;
        });
        toast(`Đã áp giá ${h.un}: ${name} · ${h.lab}${by ? ' · duyệt: ' + by : ''}${h.w ? ' · cân rồi gõ số ' + h.w.n : ` · rẻ hơn ${fmt(h.save)}đ`}`);
        if (h.w) setTimeout(() => { const e = document.querySelector<HTMLInputElement>(`[data-wq="${key}"]`); e?.focus(); e?.select(); }, 60);
      };
      if (canPk) go(); else pinAsk({ msg: `Áp giá ${h.un}: ${name} · ${h.lab} · rẻ hơn ${fmt(h.save)}đ`, ok: go });
    },
    /* POS-5b: chọn đơn vị "Cân" ở ô đơn vị cũng cần quyền như áp giá kg (C6) */
    setUnit: (key: number, u: string) => {
      const l = bill.lines.find((x) => x.key === key); if (!l) return;
      const x = unitsOf(byId(l.pid), l.vid).find((z) => z.n === u), w = !!x?.w && x.f !== 1;
      const go = (tok?: string, by?: string) => editLine(key, (y) => { y.unit = u; y.override = null; y.approved = false; y.wu = y.wm = undefined; y.pka = w ? tok : undefined; y.pkBy = w ? by : undefined; });
      if (w && !canPk) pinAsk({ msg: `Bán theo ${u}: ${byId(l.pid).name}`, ok: go }); else go();
    },
    /* T5: approved = true → mức đã duyệt = v (by = người duyệt); không truyền approved = giữ duyệt cũ (giá vẫn ≥ mức) */
    setOverride: (key: number, v: number | null, approved?: boolean, tok?: string, by?: string) =>
      editLine(key, (l) => { l.override = v; if (l.gk && v != null && (role !== 'nv' || tok)) l.gk = undefined; /* DV-19: nhân viên gõ giá khách qua PIN */ if (approved != null) { l.approved = approved; l.appr = approved ? tok : undefined; l.apv = approved && v != null ? v : undefined; l.apvBy = approved ? by : undefined; } if (v == null) { l.approved = false; l.appr = undefined; l.apv = undefined; } }),
    delLine: (key: number) => edit((b) => { const l = b.lines.find((x) => x.key === key); if (l?.km?.par != null) kmDrop(b, l); else b.lines = b.lines.filter((x) => x.key !== key); }), /* KM-1: xoá quà = Bỏ (không tự thêm lại) */
    /* P19: dòng ở bất kỳ bill nào (kết quả duyệt từ xa về khi đang ở bill khác) */
    /* BGL-1 R17: thêm các món còn lại của báo giá đã xác nhận (đã gắn giá báo, không hỏi lại) */
    bqAdd: (id: number, ls: { pid: string; vid: string | null; unit: string; qty: number; bq: Bq }[]) => setBills((bs) => bs.map((b) => (b.id !== id ? b : {
      ...b, lines: [...b.lines, ...ls.map((x) => ({ ...newLine(x.pid, x.vid, x.unit, x.qty), bq: x.bq }))], bqS: [...new Set([...(b.bqS ?? []), ...ls.map((x) => `${x.pid}|${x.vid ?? ''}|${x.unit}`)])] }))),
    billAny: (id: number, fn: (b: Bill) => void) => setBills((bs) => bs.map((b) => (b.id === id ? (() => { const y = structuredClone(b); fn(y); return y; })() : b))), /* BGL-1 */
    lineAny: (key: number, fn: (l: Line) => void) => setBills((bs) => bs.map((b) => (b.lines.some((l) => l.key === key) ? (() => { const y = { ...b, lines: b.lines.map((l) => (l.key === key ? (() => { const z = structuredClone(l); fn(z); return z; })() : l)) }; kmFix(y, newLine); return y; })() : b))),
    /* P18: nhận bill máy khác / bill gửi tới → bill mới trên máy này · bill của máy này đã bị máy khác nhận → bỏ khỏi giỏ */
    takeBill(x: Saved | Bill) { const b = typeof x.cust === 'object' ? x as Bill : fromSaved(x as Saved), keep = bills.filter((y) => y.lines.length || y.ret || y.mk); setBills([...keep, b]); setCur(keep.length); return b; }, /* bill trống bỏ đi · Bill = đơn soạn đã dựng (sdFill) */
    moveOut(id: number) {
      const old = bills.find((b) => b.id === id); if (!old) return null;
      const rest = bills.filter((b) => b.id !== id);
      OPEN.nos = rest.map((b) => b.no); setBills(rest.length ? rest : [newBill()]); /* MHG-1 B1: số bill vừa xong thành trống */ setCur(Math.max(0, Math.min(cur, rest.length - 1)));
      return old;
    },
    setLineBh: (key: number, bh: Line['bh']) => editLine(key, (l) => { if (bh && (bh.m || bh.sn?.length)) l.bh = bh; else delete l.bh; }), /* BH-5 */
    setLineBhn: (key: number, n: string) => editLine(key, (l) => { if (n.trim()) l.bhn = n.slice(0, 200); else delete l.bhn; }), /* BHI-1 ghi chú BH dòng */
    setLineNote: (key: number, note: string, wty?: string, np?: string) => editLine(key, (l) => { l.note = note; if (wty === undefined) delete l.wty; else l.wty = wty; if (np === undefined || np === 'p') delete l.np; else l.np = np; }), /* GY-C3: wty = bảo hành riêng dòng */
    approve: (key: number, tok?: string, v?: number, by?: string) => editLine(key, (l) => { l.approved = true; l.appr = tok; l.apv = v; l.apvBy = by; }),
    /* P15: dòng đã sửa giá → lưu giá đó làm giá lẻ của hàng (Chủ / Người nhà; máy chủ kiểm quyền), dòng bỏ giá tay; hoàn tác 10 giây */
    /* HHM-1 B3: giá vừa gõ cho đơn vị phụ chưa có giá → lưu làm giá đơn vị đó (hàng một loại: giá riêng · nhiều loại: giá Lẻ riêng của loại) */
    keepUnit(key: number) {
      const l = bill.lines.find((x) => x.key === key); if (!l || l.override == null) return;
      const p = byId(l.pid), un = l.unit, v = Math.round(l.override), ov = l.override, ap = l.approved;
      const u = p.units.find((x) => x.n === un), o = l.vid ? (p.variants!.ov ??= {})[l.vid] ??= {} : null;
      const old = o ? o.ugp?.[un]?.['Lẻ'] : u?.fixed;
      const put = (x: number | undefined) => { if (o) { const g = ((o.ugp ??= {})[un] ??= {}); if (x == null) delete g['Lẻ']; else g['Lẻ'] = x; } else if (u) { if (x == null) delete u.fixed; else u.fixed = x; } };
      put(v); editLine(key, (y) => { y.override = null; y.approved = false; });
      toast(`Đã lưu giá ${lineName(l)}: ${fmt(v)}đ/${un}`, { label: 'Hoàn tác', ms: 10000, fn: () => { put(old); editLine(key, (y) => { y.override = ov; y.approved = ap; }); } });
    },
    keepPrice(key: number) {
      const l = bill.lines.find((x) => x.key === key); if (!l || l.override == null) return;
      /* người dùng 2026-11-25: dòng đơn vị phụ (thùng) → lưu làm giá riêng của đơn vị đó. Trước: quy về giá đơn vị chính → thùng có giá riêng / % giảm
         thì giá mới không áp, còn giá lon bị đổi theo */
      if (unitOf(byId(l.pid), l.unit, l.vid).f !== 1) { this.keepUnit(key); return; }
      const p = byId(l.pid), v = Math.round(l.override / unitOf(p, l.unit, l.vid).f), old = l.vid ? p.variants!.price[l.vid] : p.base, ov = l.override, ap = l.approved;
      const put = (x: number) => { if (l.vid) p.variants!.price[l.vid] = x; else p.base = x; };
      put(v); editLine(key, (y) => { y.override = null; y.approved = false; });
      toast(`Đã lưu giá lẻ ${lineName(l)}: ${fmt(old)} → ${fmt(v)}đ/${p.units[0].n}`, { label: 'Hoàn tác', ms: 10000, fn: () => { put(old); editLine(key, (y) => { y.override = ov; y.approved = ap; }); } });
    },

    newBill() { setBills([...bills, newBill()]); setCur(bills.length); },
    /* P17: nhãn gợi nhớ ngắn cho tab bill (nhấp đúp tab) */
    setLabel: (i: number, label: string) => setBills((bs) => bs.map((b, k) => (k === i ? { ...b, label: label.trim().slice(0, 16) } : b))),
    goBill(i: number) { setCur(i); setBills(bills.map((b, k) => (k === i && b.held ? { ...b, held: false } : b))); },
    holdBill() {
      if (!bill.lines.length) { toast('Giỏ rỗng, không cần giữ'); return; }
      setBills([...bills.map((b) => (b.id === bill.id ? { ...b, held: true, heldAt: new Date().toTimeString().slice(0, 5) } : b)), newBill()]);
      setCur(bills.length);
      toast('Đã giữ bill');
    },
    /* POS-06: nạp báo giá / đơn đặt (một đợt hoặc phần còn lại) vào bill mới; đã có bill mở cho phiếu này thì chuyển sang */
    loadDoc(d: Doc, batch?: number, drop?: number) {
      /* BH-4: báo giá có hàng tự do → máy chủ đổi sang mã hàng tạm (một lần) rồi nạp như dòng thường */
      if (!MOCK && d.kind === 'quote' && d.free?.length) {
        void post<Ops.Res>(`docs/${d.no}/tmp`, {}).then((r) => { prodPut(r.prods); this.docPut(r.doc); this.loadDoc(r.doc, batch, drop); }, (e) => toast('Chưa nạp được hàng tự do: ' + (e instanceof Error ? e.message : String(e))));
        return;
      }
      const bs = bills.filter((x) => x.id !== drop); /* drop: giỏ vừa lưu thành đơn (đợt 1 lấy / giao ngay) — bỏ trong cùng lần, không bị nạp lại */
      const open = bs.findIndex((b) => b.src?.no === d.no && b.src.batch === batch);
      if (open >= 0) { setBills(bs); setCur(open); location.hash = '#/'; toast(`${d.no} đang mở ở B${bs[open].no}`); return; }
      const b = newBill(), exp = d.kind === 'quote' && d.expOff != null && d.expOff < 0;
      b.cust = customers.find((c) => c.id === d.cid) ?? walk;
      if (d.tel && b.cust.type === 'walk') { b.walkName = d.tel.name ?? ''; b.walkPhone = d.tel.ph ?? ''; } /* BGL-3 */
      b.lines = docRows(d, batch).map((r) => {
        const l = d.lines[r.i];
        return { ...newLine(l.pid, l.vid, l.unit, r.qty), override: exp ? null : l.price, approved: !exp, di: r.i, ...(l.pk ? { pk: true } : {}), ...goLine(l), ...asPart(byId(l.pid), l, r.qty) };
      });
      /* B2: giảm tổng mang sang như giảm bill · đơn đặt: % áp mỗi bill giao, số tiền chỉ bill giao đầu */
      if (d.disc?.val && !(d.kind === 'order' && d.disc.type !== 'pct' && d.lines.some((l) => l.dq))) b.discount = { ...d.disc };
      /* lập bill ngay đợt mới: cọc vừa thu (keep) để dành cho đợt sau */
      const bt = d.batches?.find((x) => x.n === batch);
      b.src = { no: d.no, kind: d.kind, batch, dep: d.kind === 'order' ? Math.max(0, depLeft(d) - (bt?.keep ?? 0)) : 0, exp };
      if (d.kind === 'order') { const pk = docPk(d.no); b.lines.forEach((l) => { if (l.di != null && pk.m[l.di]) l.soan = pk.m[l.di]; }); if (pk.hist.length) b.pkH = [...pk.hist]; } /* PS-1: người soạn đã giao ở trang đơn */
      const rv = recvOf(d, bt);
      if (rv.mode === 'ship') b.delivery = { ...b.delivery, on: true, name: rv.name ?? '', phone: rv.phone ?? '', addr: rv.addr ?? '', fee: rv.fee ?? 0, feeBy: rv.feeBy ?? 'Khách', when: join(bt?.due || rv.when || (rv.wt ? iso(new Date()) : ''), rv.wt ?? '') };
      /* ORD-13 lấy hộ: ghi người nhận để đối chiếu; bill ẩn nợ/điểm (PRT-03) */
      if (d.kind === 'order' && rv.mode !== 'pickup' && rv.mode !== 'ship') b.note = `${RECV[rv.mode]}: ${rv.name ?? ''}${rv.phone ? ' · ' + rv.phone : ''}${rv.addr ? ' · ' + rv.addr : ''}`;
      if (rv.mode === 'proxy') b.cust = { ...b.cust, billOpts: { oldDebt: false, newDebt: false, curDebt: false, earn: false, curPts: false } };
      setBills([...bs, b]); setCur(bs.length); location.hash = '#/';
      const old = d.lines.reduce((s, l, i) => s + Math.round(l.price * (docRows(d, batch).find((r) => r.i === i)?.qty ?? 0)), 0);
      toast(exp ? `${d.no} đã hết hạn: giá tính lại theo hiện tại (${fmt(old)} → ${fmt(totals(b).sub)}đ). Muốn giữ giá cũ: sửa giá dòng hoặc gia hạn`
        : `Đã nạp ${d.no}${batch ? ' · lần ' + batch : ''}${b.src.dep ? ` · cọc còn ${fmt(b.src.dep)}đ trừ khi thanh toán` : ''}${d.lines.some((l) => l.tmp) ? ' · có hàng mua ngoài (mã tạm): nhập trước khi giao' : ''}`);
    },
    /* hoàn tất bill đang mở: phiếu gốc cập nhật theo SL thực bán; bỏ bill khỏi danh sách (sổ HĐ, nợ, điểm, kho: backend làm sau) */
    finishBill(no?: string) {
      const s = bill.src;
      if (s && no && MOCK) { /* bản thật: máy chủ cập nhật phiếu cùng lần lưu HĐ (PayModal nhận phiếu mới) */
        setDocs((ds) => ds.map((d) => {
          if (d.no !== s.no) return d;
          const sold = bill.lines.filter((l) => l.di != null).map((l) => {
            const p = byId(l.pid);
            return { i: l.di!, qty: r3((l.qty * unitOf(p, l.unit, l.vid).f) / unitOf(p, d.lines[l.di!].unit, d.lines[l.di!].vid).f) };
          });
          return applyBill(d, sold, no, totals(bill).dep, s.batch);
        }));
      }
      /* VAR-10: trừ lít ở lon đang khui, hết thì tự khui lon mới (bản thật: máy chủ trừ, POS nhận tồn + lít còn từ máy chủ) */
      const msg = MOCK ? bill.lines.filter((l) => l.pour && l.vid).flatMap((l) => pourTake(byId(l.pid), l.vid!, l.qty)) : [];
      if (msg.length) setTimeout(() => toast(msg.join(' · ')), 600);
      for (const pid of MOCK ? Object.keys(rm) : []) { /* bản thật: máy chủ trừ đoạn / khui cuộn cùng lần lưu HĐ (cutLoad) */
        const ls = bill.lines.filter((l) => l.pid === pid);
        if (!ls.length) continue;
        const r = applyCuts(inBase(byId(pid), ls), rm[pid], rolls[pid] ?? 0, () => '#R-0' + remSeq++, specOf(byId(pid)));
        setRm((x) => ({ ...x, [pid]: r.rem })); setRolls((x) => ({ ...x, [pid]: r.rolls }));
      }
      this.nextBill(cur);
    },
    /* người dùng 2026-11-20: thanh toán xong → bill đó thành bill mới trống ngay tại chỗ (không nhảy sang bill khác đang mở) */
    nextBill(i: number) { OPEN.nos = bills.filter((_, k) => k !== i).map((b) => b.no); /* MHG-1 B1: xong B2 → bill mới tại chỗ lại là B2 */ setBills(bills.map((b, k) => (k === i ? newBill() : fresh(b)))); setCur(i); },
    /* bước 7a: bill đang mở của khách nhận nợ / điểm mới (sau thu nợ, trả hàng) */
    custRefresh: () => setBills((bs) => bs.map(fresh)),
    delBill(i: number) {
      const rest = bills.filter((_, k) => k !== i).map(fresh); /* bill khác của cùng khách nhận nợ / điểm mới từ máy chủ */
      OPEN.nos = rest.map((b) => b.no); setBills(rest.length ? rest : [newBill()]); /* MHG-1 B1: số bill vừa xong thành trống */
      setCur(Math.max(0, Math.min(i < cur ? cur - 1 : cur, rest.length - 1)));
    },

    /* KH-1C1 người mua hộ / giới thiệu (hộp chọn khách đã chặn trùng vai); bỏ người mua hộ thì nợ + điểm về khách hàng */
    /* DV-12C3 hộp Thêm công: dòng công + người làm / thời gian / vốn (máy chủ tính lại) · công ngoài danh mục (LT-1C3) = dịch vụ gõ giá của hệ thống, tên ở ghi chú */
    addSvc: (pid: string, o: { who: Who; price?: number | null; note?: string; ad?: boolean; ok?: boolean }) => edit((b) => {
      b.lines.push({ ...newLine(pid, null, byId(pid).saleUnit, 1), ...(o.price != null ? { override: o.price, approved: !!o.ok } : {}), ...(o.note ? { note: o.note } : {}), ...(o.ad ? { ad: true } : {}), who: { '': o.who } });
    }),
    /* LV hàng gõ tay: cùng tên (không phân biệt hoa thường) + giá + đơn vị thì cộng SL · tok = mã duyệt dòng > 500.000đ (nhân viên, máy chủ kiểm) */
    addGo: (name: string, qty: number, unit: string, price: number, tok?: string, gc?: number | null) => edit((b) => { /* LV-2 gc: vốn gõ / đơn vị (Chủ / Người nhà) */
      const l = goFind(b, name, unit, price);
      if (l) { l.qty = r3(l.qty + qty); if (tok) l.appr = tok; if (gc != null) l.gc = gc; }
      else b.lines.push({ ...newLine(GO, null, 'cái', qty), unit: unit.trim().slice(0, 20) || 'cái', override: price, approved: true, note: name.trim().slice(0, 200), np: '', ...(tok ? { appr: tok } : {}), ...(gc != null ? { gc } : {}) });
    }),
    setBillRole: (k: 'buyer' | 'ref', c: Customer | null) => edit((b) => { b[k] = c; if (k === 'buyer' && !c) { b.payer = 'cust'; b.ptsTo = 'payer'; b.nl = undefined; } }),
    setCust: (c: Customer) => { setNum(shop.cc.show === 'so'); edit((b) => { b.cust = c; b.group = null; b.nl = undefined; b.po = undefined; if (c.type !== 'walk') { b.walkName = ''; b.walkPhone = ''; } }); },
    cycleGroup() {
      if (bill.cust.type === 'nv') { toast('Nhân viên: bảng giá nhân viên (khoá)'); return; }
      const gs = GRA(), next = gs[(gs.indexOf(groupOf(bill)) + 1) % gs.length];
      edit((b) => { b.group = next; });
      toast('Nhóm giá: ' + next);
    },
    readNote: (key: string) => edit((b) => { b.read[key] = true; }),
    /* CNT-13: sửa ghi chú đặc thù của khách (giả lập máy chủ: sửa hồ sơ khách dùng chung, mọi bill của khách thấy ngay) */
    setNotes(cid: string, fn: (ns: Note[]) => Note[]) {
      const c = customers.find((x) => x.id === cid);
      if (!c) return;
      c.notes = fn(c.notes);
      setBills((bs) => bs.map((b) => (b.cust.id === cid ? { ...b, cust: { ...b.cust, notes: c.notes } } : b)));
    },
  };
}

export type Pos = ReturnType<typeof usePosState>;
export const PosCtx = createContext<Pos | null>(null);
export const usePos = () => useContext(PosCtx)!;

/* Khoá giá cũ theo khách (giá đã bán lần trước) */
export const pmFor = (b: Bill, l: Line) => pmOf(b.cust, b.buyer, `${l.pid}|${l.vid ?? ''}|${l.unit}`); /* GMH-1 */
export const lineName = (l: Pick<Line, 'pid' | 'vid' | 'pour'> & { note?: string }) => fullName(l) + (l.pour ? ' · đong lẻ' : '');
/* In soạn: khoá dòng theo hàng | loại | đơn vị (| đong); so với lần in để biết thêm / đổi SL / bỏ */
export const goFind = (b: Bill, name: string, unit: string, price: number) => { const k = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  return b.lines.find((x) => x.pid === GO && k(x.note) === k(name) && x.override === price && x.unit === (unit.trim() || 'cái')); };
/* PS-1 · DD-1 W5: giỏ dựng tạm để in phiếu soạn từ trang đơn đặt (không vào POS): các dòng đơn với SL đợt kế, người soạn đã nhớ theo số đơn */
export function docPickBill(d: Doc, rows: { i: number; qty: number }[]): Bill {
  const b: Bill = { ...blank(), id: -1, no: 0 } /* không phải giỏ thật: không tăng số bill, phiếu không ghi "Bill B…" */, pk = docPk(d.no);
  b.cust = customers.find((c) => c.id === d.cid) ?? walk;
  b.lines = rows.filter((r) => r.qty > 0).map((r) => { const l = d.lines[r.i]; return { ...newLine(l.pid, l.vid, l.unit, r.qty), di: r.i, ...(pk.m[r.i] ? { soan: pk.m[r.i] } : {}) }; });
  b.src = { no: d.no, kind: 'order', batch: (d.batches?.length ?? 0) + 1, dep: 0, exp: false };
  b.delivery = { ...b.delivery, on: recvOf(d).mode === 'ship' };
  if (pk.hist.length) b.pkH = [...pk.hist];
  return b;
}
export const pickKey = (l: Pick<Line, 'pid' | 'vid' | 'unit' | 'pour'> & { note?: string }) => `${l.pid}|${l.pid === GO ? goName(l.note).replace(/\|/g, '/') : l.vid ?? ''}|${l.unit}${l.pour ? '|đong' : ''}`; /* LV: hàng gõ tay theo tên gõ */
/* IN-6: cách cắt đã in theo khoá phiếu soạn (gộp các dòng cùng khoá) — phiếu bổ sung ghi "(bỏ cách cắt lần trước: …)" */
/* hàng cắt lẻ trong bill: dòng bán thẳng + thành phần cắt của món lắp (SX-1 W4) */
export const pickCuts = (b: Bill, cuts: Record<number, string>) => b.lines.reduce<Record<string, string>>((o, l) => { const t = cuts[l.key]?.split('\n').filter((x) => !x.startsWith('(')).join(' · '); if (t) { const k = pickKey(l); o[k] = o[k] ? o[k] + ' · ' + t : t; } return o; }, {});
export const pickSnap = (b: Bill) => b.lines.reduce<Record<string, number>>((o, l) => { const k = pickKey(l); o[k] = (o[k] ?? 0) + l.qty; return o; }, {});
export function pickDiff(b: Bill) {
  if (!b.pick) return [];
  const a = b.pick.snap, c = pickSnap(b), out: { k: string; t: 'thêm' | 'đổi' | 'bỏ'; q: number; from?: number }[] = [];
  for (const k of Object.keys(c)) if (!(k in a)) out.push({ k, t: 'thêm', q: c[k] }); else if (a[k] !== c[k]) out.push({ k, t: 'đổi', q: c[k], from: a[k] });
  for (const k of Object.keys(a)) if (!(k in c)) out.push({ k, t: 'bỏ', q: a[k] });
  return out;
}
export const pickChanged = (b: Bill) => pickDiff(b).length > 0;

/* PMM-04: hàng khách từng mua (theo hàng | loại | đơn vị), xếp gần nhất hoặc mua nhiều nhất; khách mua nhanh không có */
export type Hist = { k: string; pid: string; vid: string | null; unit: string; last: { p: number; d: string; q: number; at?: string /* ISO đủ năm */ }; n: number; sq: number };
/* KTM-1: so ngày đủ năm (at); bản cũ chỉ có dd/mm → coi như năm nay */
const dn = (x: { d: string; at?: string }) => { if (x.at) return +x.at.slice(0, 10).replace(/-/g, ''); const [a, m] = x.d.split('/'); return new Date().getFullYear() * 10000 + +m * 100 + +a; };
export function histOf(b: Bill, sort: 'recent' | 'most' = 'recent'): Hist[] {
  const pm = b.cust.type === 'walk' ? undefined : b.cust.pm;
  if (!pm) return [];
  /* Gộp hàng: hàng đã gộp tính vào hàng / loại đích (máy chủ nối sẵn trong last_prices; bản dữ liệu giả nối ở đây) */
  const by: Record<string, Hist['last'][]> = {};
  for (const [k, a] of Object.entries(pm)) { const [p0, v0, u] = k.split('|'), t = nowOf(p0, v0 || null), kk = t ? `${t.p.id}|${t.k}|${u}` : k; by[kk] = t ? [...(by[kk] ?? []), ...a].sort((x, y) => dn(y) - dn(x)) : [...(by[kk] ?? []), ...a]; }
  return Object.entries(by).filter(([, a]) => a.length).map(([k, a]) => {
    const [pid, vid, unit] = k.split('|');
    return { k, pid, vid: vid || null, unit, last: a[0], n: a.length, sq: a.reduce((s, x) => s + x.q, 0) };
  }).sort((x, y) => (sort === 'most' ? y.n - x.n || y.sq - x.sq : dn(y.last) - dn(x.last)));
}
