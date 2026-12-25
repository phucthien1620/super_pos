/* PUR-02..07, 13, 14 · hộp Nhập hàng dùng chung: popup trên POS (POS-09) và trang Mua hàng (wireframe duyệt: docs/wireframes/_shared/pur.js).
   Bàn phím: NCC → Enter (để trống = mua lẻ) → ô thêm hàng (SL*tên) → Enter → SL → Enter → giá → Enter → về ô tìm; Ctrl+Enter nhập kho, Ctrl+S lưu tạm (KBD).
   DRF: tự lưu nháp mỗi thay đổi (nhiều nháp), mở hộp mà đang có nháp thì hỏi tiếp tục / lập mới. */
import { sure } from '../ui/Sure';
import { AlT } from '../ui/AlT';
import { kidTxt } from '../lib/combo';
import { barsOf, noOf, scanFix } from '../lib/bars';
import { Ban, Camera, ChevronDown, ChevronUp, Plus, Printer, RotateCcw, Save, Settings2, Tag, X, Check } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, Fragment } from 'react';
import { byId, products, store } from '../data/mock';
import { dm } from '../lib/docs';
import { buOf, fmt, pkey, skuOf, specV, stockOf, unitOf, unitsOf } from '../lib/pricing';
import { vnum } from '../lib/costUnit';
import {
  aliasV, bought, calc, fromTt, kgFix, lastKg, nkgOf, cheaper, dateChk, debtOf, discFromNet, dmy, incoming, isoOff, lastBuy, memOf, nameOf, nameSp, newLine, odSwap, offIso, overdue, poOpen, preLeft, sup, supLab, supName, supTxt, termTxt, waitingOrders, docPN, type Draft, type Dt, type PLine, type Po, type PurState, type Sug,
  temOf,
  poLeft, chua, ckN, poDraft,
} from '../lib/pur';
import { saveSug, SugBox, SugBtns, sugMsg, useSugCfg, useSugDrop } from './SugBox';
import { NewItemModal, type PurX } from '../pos/NewItemModal';
import { byRank, match, norm, qtyQ } from '../lib/search';
import { ApiErr } from '../lib/api';
import * as Drafts from '../lib/drafts';
import { K, Modal } from '../ui/Modal';
import { ScanBtn } from '../ui/Scan';
import { catItems } from '../lib/scanq';
import { liveMoney, NumInput, parseMoney } from '../ui/NumInput';
import { PrintModal } from '../ui/Print';
import { TemModal } from '../items/TemModal';
import { TnGomModal } from './TnParts';
import { DraftPick } from '../ui/DraftPick';
import { useMq } from '../ui/useMq';
import { qcConv, qcTxt } from '../lib/qc';
import { usePos } from '../pos/usePos';
import { PinModal } from '../pos/Modals';
import { phoneHit, phoneText, who } from '../lib/party';
import { SupNew } from './SupNew';
import { vn, vnQ, vSearch } from '../lib/variant';
import { addLoai, askLoai } from '../lib/merge';
import type { Product } from '../lib/types';
import { specToks } from '../lib/attr';
import { HelpBtn } from '../ui/Help';
import { after, ckOf } from '../lib/ck';
import { CkProgress } from './CkTab';

/* NH-2 kiểm đếm theo đơn mua: Đủ / Thiếu n / Dư n / Không giao (SL nhận so với SL đặt còn lại) */
/* NCT-1: đơn có tặng (otg) → đủ khi cả SL mua và SL tặng khớp */
const mkOf = (l: { qty: number; ord?: number; cnt?: boolean; tg?: number; otg?: number }) => (l.ord == null ? undefined : chua(l) ? 'chua' : l.qty === l.ord && (l.tg ?? 0) >= (l.otg ?? 0) ? 'du' : l.qty === 0 ? 'khong' : l.qty < l.ord || (l.tg ?? 0) < (l.otg ?? 0) ? 'thieu' : 'thua');
/* items từ Cần mua (SRC-09): có sẵn SL dự kiến (buy, đơn vị mua) + giá dự kiến của NCC đã chọn thì dùng luôn */
export type PurInit = { late?: boolean /* NCT-1 nhận hàng tặng đến sau */; resume?: boolean; again?: number /* NHK-1 */; po?: string; no?: string; sid?: string; items?: { pid: string; vid: string | null; qty: number; buy?: number; price?: number; dT?: Dt; dV?: number }[]; fresh?: boolean; draft?: string };
type Res = Awaited<ReturnType<ReturnType<typeof usePos>['purConfirm']>>;
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const blank = (): Draft => ({ no: null, from: null, sid: null, inv: '', invD: today(), ph: 0, note: '', lines: [], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt', short: 'open' });
const ck = (dT: string, v: number) => (dT === '%' ? String(v).replace('.', ',') + '%' : fmt(v) + 'đ');

const snap = (e: Draft) => JSON.stringify(e.lines) + e.sid + !!e.noSup;
const dTitle = (S: PurState, e: Draft) => `${e.sid ? sup(S, e.sid)!.name : e.noSup ? supName(S, { sid: null, place: e.place }) : 'Chưa chọn NCC'} · ${e.lines.length} dòng${e.from ? ` · từ đơn ${e.from}` : ''}`; /* NHK-1 */

/* MH-7: nhận hàng NCC gửi nhà xe, cửa hàng trả cước khi lấy → phí xe/người khác điền sẵn = cước (máy chủ lập phiếu chi như cũ) */
const xeFee = (o?: Po) => (o?.xe?.cuocBy === 'ch' && o.xe.cuoc ? { fee: o.xe.cuoc, feeTo: 'other' as const } : {});
const xeOf = (S: PurState, e: Draft) => S.po.find((x) => x.no === (e.from ?? S.rc.find((y) => y.no === e.no)?.from))?.xe;

export function PurModal({ init = {}, onClose, onDone }: { init?: PurInit; onClose: () => void; onDone?: (no: string) => void }) {
  const plain = !init.po && !init.no && !init.items && !init.draft && !init.fresh && !init.late; /* NCT-1: nhận hàng tặng luôn mở phiếu mới */
  /* HHG-1 W2: Hàng hoá › chọn nhiều › Nhập hàng (n): có phiếu nháp (không phải phiếu nhận từ đơn mua) → hỏi thêm vào nháp hay lập mới */
  const addTo = !!init.items && !init.draft && !init.fresh, dl = () => Drafts.list<Draft>('pn').filter((d) => !addTo || !d.data?.from);
  /* NHK-1: nhận hàng từ đơn mua đã có phiếu tạm → mở thẳng phiếu tạm đó (chờ nạp nháp máy chủ như hộp chọn nháp) */
  const viaPo = (i: PurInit): PurInit => { const d = i.po ? poDraft(i.po) : undefined; return d ? { draft: d.id, resume: true } : i; };
  const [cur, setCur] = useState<PurInit | null>(() => (((plain || addTo) && dl().length) || init.po ? null : init));
  const [, tick] = useState(0), [fresh, setFresh] = useState(!!cur);
  /* người dùng 2026-11-24: máy khác vừa nhập / xoá nháp → nạp lại danh sách trước khi hỏi "Tiếp tục nháp?" (chờ tối đa 1,5 giây, mạng chậm thì dùng danh sách đang có) */
  useEffect(() => { if (fresh) return; const t = setTimeout(() => setFresh(true), 1500); void Drafts.pull('pn').finally(() => { clearTimeout(t); setFresh(true); tick((x) => x + 1); }); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (cur) return <PurEditor key={JSON.stringify(cur)} init={cur} onClose={onClose} onDone={onDone} onRestart={(po) => setCur({ po, again: Date.now() })} />;
  /* DRF-04: đang có nháp thì hỏi tiếp tục (Enter = nháp mới nhất) hay lập mới (Esc) */
  if (!fresh) return null;
  if (init.po) { setCur(viaPo(init)); return null; }
  const ds = dl();
  if (!ds.length) { setCur({ ...init, fresh: true }); return null; }
  return <DraftPick title={addTo ? `Nhập ${new Set(init.items!.map((x) => x.pid)).size} hàng · thêm vào phiếu nháp hay lập mới` : `Nhập hàng · có ${ds.length} phiếu nháp`} list={ds} id="pn-cont" testid="pn-pick" onClose={onClose}
    onPick={(id) => setCur(addTo ? { draft: id, items: init.items } : { draft: id })} onNew={() => setCur({ ...init, fresh: true })} /* MH-5: mở từ thẻ NCC → Lập mới vẫn chọn sẵn NCC */ onDel={(id) => { Drafts.del(id); tick((x) => x + 1); }} />;
}

function PurEditor({ init, onClose, onDone, onRestart }: { init: PurInit; onClose: () => void; onDone?: (no: string) => void; onRestart?: (po: string) => void }) {
  const pos = usePos(), S = pos.pur, mgr = pos.role !== 'nv';
  /* Lát C · B7: nợ cũ = nợ NCC đến trước ngày HĐ (sổ máy chủ / sổ giả); late = có chứng từ từ ngày HĐ trở đi */
  const [old, setOld] = useState<number | null>(null), [late, setLate] = useState(false), [pin, setPin] = useState(false);
  const did = useRef<string | null>(init.draft ?? null);
  const [dm0] = useState(() => (init.draft ? Drafts.get<Draft>(init.draft) : null)); /* NHK-1: phiếu tạm đang tiếp (giờ lưu, người, quầy) */
  const [askC, setAskC] = useState(false);
  const [e, setE] = useState<Draft>(() => {
    const d = init0();
    return init.draft || !d.sid || d.vat !== undefined ? d : { ...d, ...memOf(sup(S, d.sid)) }; /* MH-9C5: NCC đã chọn sẵn → VAT + CK phiếu như lần trước */
  });
  function init0(): Draft {
    if (init.draft) { const d = Drafts.get<Draft>(init.draft); if (d) {
      if (!init.items) { pos.toast('Đã mở nháp: ' + d.title); return d.data; }
      const has = new Set(d.data.lines.map((l) => l.pid + '|' + (l.vid ?? ''))), add = init.items.filter((x) => !has.has(x.pid + '|' + (x.vid ?? '')));
      pos.toast(`Đã thêm ${add.length} dòng vào nháp ${d.title}${add.length < init.items.length ? ` (${init.items.length - add.length} dòng đã có)` : ''}`);
      return { ...d.data, lines: [...d.data.lines, ...add.map((x) => newLine(S, d.data.sid, x.pid, x.vid, buOf(byId(x.pid), x.vid), 1))] }; } }
    if (init.po) {
      const o = S.po.find((x) => x.no === init.po)!;
      return { ...blank(), ...xeFee(o), from: o.no, sid: o.sid, lines: o.lines.filter((l) => poLeft(l) > 0).map((l) => ({ ...newLine(S, o.sid, l.pid, l.vid, l.unit, poLeft(l)), qty: 0 /* NHK-1: đếm từ 0 */, price: l.price, ord: poLeft(l), ...(l.tg && (l.tg - (l.rtg ?? 0)) > 0 ? { otg: l.tg - (l.rtg ?? 0) } : {}) })) };
    }
    if (init.no) {
      const r = S.rc.find((x) => x.no === init.no)!;
      return { ...blank(), ...xeFee(S.po.find((x) => x.no === r.from)), no: r.no, sid: r.sid, inv: r.inv, lines: r.lines.map((l) => (l.price ? l : { ...newLine(S, r.sid, l.pid, l.vid, l.unit, l.qty), ord: l.ord })) };
    }
    if (init.items) { const sid = init.sid ?? null; return { ...blank(), sid, lines: init.items.map((x) => { const p = byId(x.pid), l = newLine(S, sid, x.pid, x.vid, buOf(p, x.vid), x.buy || Math.max(1, Math.ceil(x.qty / unitOf(p, p.buyUnit, x.vid).f)));
      return x.price ? { ...l, price: x.price, dT: x.dT ?? '%', dV: x.dV ?? 0 } : l; }) }; }
    if (init.late) return { ...blank(), sid: init.sid ?? null, late: 'Hàng tặng NCC' }; /* NCT-1 tặng đến sau: phiếu 0đ */
    return { ...blank(), sid: init.sid ?? null }; /* Lát C: nút Nhập hàng ở thẻ NCC → chọn sẵn NCC */
  }
  const [sq, setSq] = useState(''), [shi, setShi] = useState(0), [sArrow, setSArrow] = useState(false), [f, setF] = useState(''), [hi, setHi] = useState(0);
  const [only, setOnly] = useState(false), [pick, setPick] = useState<Record<string, boolean>>({});
  /* PUR-16 lớp phủ "Từng mua": mở/đóng, ô lọc riêng, lọc Nên nhập / Tất cả, sắp xếp; UX-08 ghi chú thu gọn */
  const [bo, setBo] = useState(false), [bq, setBq] = useState(''), [bf, setBf] = useState<'nen' | 'all' | null>(null), [bs, setBs] = useState<'new' | 'n' | 'st'>('new'), [noteOn, setNoteOn] = useState(false);
  const ball = useRef<HTMLInputElement>(null);
  const [res, setRes] = useState<Res | null>(null), [sug, setSug] = useState<Sug[]>([]), [prt, setPrt] = useState(false), [tm, setTm] = useState(false), [tnq, setTnq] = useState(false) /* MH-12 W8 */, [cfg, setCfg] = useSugCfg();
  const [kd, setKd] = useState(false); /* NH-2 phiếu kiểm đếm */
  const ph = useMq('(max-width: 639px)'), [hdO, setHdO] = useState(false), [feeO, setFeeO] = useState(false); /* NH-3: điện thoại gói đầu phiếu · ⚙ phí vận chuyển */
  const dropSug = useSugDrop(pos, sug, setSug);
  /* bước 7b: lưu máy chủ — uid giữ nguyên khi bấm lại (mạng chập chờn không nhập kho 2 lần), nút bận trong lúc gửi, lỗi hiện tại hộp */
  const uid = useRef(Date.now().toString(36) + Math.random().toString(36).slice(2, 8)), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [want, setWant] = useState<string | null>(e.sid || e.noSup ? 'pn-f' : 'pn-sup');
  /* DRF-02: tự lưu nháp mỗi thay đổi; nạp sẵn từ đơn mua / Cần mua mà chưa sửa thì không tạo nháp; phiếu đã có số (chờ giá) thì không */
  const e0 = useRef(init.draft ? null : snap(e));
  const persist = (x: Draft) => {
    if (x.no) return;
    if (x.sid || x.noSup || x.lines.length) did.current = Drafts.save('pn', did.current, dTitle(S, x), x);
    else { Drafts.del(did.current); did.current = null; } /* xoá hết nội dung thì bỏ nháp */
  };
  useEffect(() => { if (!res && snap(e) !== e0.current) { e0.current = null; persist(e); } }, [e]);
  /* chuyển ô ngay sau khi vẽ lại để gõ liền sau Enter không lọt ký tự */
  useLayoutEffect(() => { if (!want) return; const x = document.getElementById(want) as HTMLInputElement | null; x?.focus(); x?.select?.(); setWant(null); }, [want]);

  const put = (x: Partial<Draft>) => { setE({ ...e, ...x }); setErr(''); };
  const setLine = (i: number, x: Partial<PLine>) => put({ lines: e.lines.map((l, j) => { if (j !== i) return l; const n = { ...l, ...(!('tt' in x) && ['qty', 'price', 'dT', 'dV'].some((k) => k in x) ? { tt: undefined } : {}), ...x }; return n.kg && n.pk ? { ...n, ...kgFix(n) } : n; }) }); /* TTN-1: sửa SL / giá / CK → bỏ thành tiền chốt · NKG-1: dòng theo cân tính lại từ kg × giá/kg */
  const c = calc(e), s = sup(S, e.sid);
  const poF = e.from ? S.po.find((x) => x.no === e.from) : undefined, preA = mgr && poF && poOpen(poF) ? Math.min(preLeft(poF), c.payable) : 0; /* PTT-1: phần trả trước trừ vào phiếu này */
  const sups = S.sup.filter((x) => !sq.trim() || match(sq, supTxt(x, phoneText(x)))).slice(0, 6); /* MH-9C1: tìm theo mã số, tên, tên gợi nhớ, SĐT */
  const [ns, setNs] = useState<string | null>(null); /* Lát D · T-7: popup NCC mới (tên điền sẵn) */
  const [nw, setNw] = useState<string | null>(null); /* L5: hộp Hàng mới (như POS), lưu xong vào thẳng phiếu */
  const news = useRef(new Set<string>()); /* MH-14: hàng tạo trong phiếu này → tag "mới" */
  const addNew = (p: Product, vid: string | null, x?: PurX) => {
    const at = e.lines.length, l = newLine(S, e.sid, p.id, vid, x?.unit ?? buOf(p, vid), x?.qty ?? qq?.qty ?? 1);
    news.current.add(p.id);
    setE((d) => ({ ...d, lines: [...d.lines, x?.price != null ? { ...l, price: x.price, pE: true } : l] })); setErr(''); setF(''); setHi(0); setWant(x ? 'pn-f' : 'pn-q-' + at);
  };
  /* SCH-02: "SL*tên" · PUR-13: hàng từng mua của NCC lên đầu (nhãn "từng mua"), công tắc chỉ hàng NCC này */
  const qq = qtyQ(f), fq = scanFix(products, (qq ? qq.q : f).trim()) /* QVN-1: mã quét bị bộ gõ tiếng Việt đổi chữ */, fqs = specToks(fq).join(' '); /* Hồ sơ v4 · T-1: "phi 21" = Ø21 */
  const was = new Set(e.sid ? bought(S, e.sid).map((b) => pkey(b.pid, b.vid)) : []);
  const hits0 = !fq ? [] : products.filter((p) => p.st !== 'luu').flatMap((p) => (p.variants
    ? Object.keys(p.variants.price).sort((a, b) => a.localeCompare(b, 'und', { numeric: true })).map((k) => ({ p, vid: k as string | null, nm: nameOf({ pid: p.id, vid: k }) }))
    : [{ p, vid: null as string | null, nm: p.name }]).filter((x) => match(fqs, `${x.nm} ${x.vid ? vSearch(p, x.vid) : ''} ${aliasV(p, x.vid)} ${p.alias} ${specV(p, x.vid)} ${p.spec} ${barsOf(p, x.vid).map((b) => b.c).join(' ')} ${noOf(p, x.vid)} ${skuOf(p, x.vid)}`)))
    .map((x) => ({ ...x, was: was.has(pkey(x.p.id, x.vid)) })).filter((x) => !only || !e.sid || x.was);
  /* PUR-13 hàng từng mua lên đầu, sau đó theo SCH-03 */
  const hits = byRank(fq, hits0, (x) => x.p.name, (x) => x.nm).sort((a, b) => +b.was - +a.was).slice(0, 8);
  /* G3: tên giống hàng nhiều loại (kết quả tìm chưa có đúng loại đó) → thêm thành loại (chưa có giá lẻ, Chủ / Người nhà) rồi nhập · loại có sẵn → nhập loại đó */
  const ask0 = fq ? askLoai(fq) : null, ask = ask0 && !hits.some((h) => h.p.id === ask0.p.id && h.vid === ask0.k) ? ask0 : null, askOk = !!ask && (ask.has || mgr);
  const nIx = hits.length + (ask ? 1 : 0); /* MH-14: chỉ số dòng "+ Tạo hàng mới «…»" (cuối cùng) */
  /* dòng hỏi đứng cuối danh sách (↑↓ tới được), cả khi có kết quả gần giống */
  const bk = (b: { pid: string; vid: string | null; unit: string }) => `${pkey(b.pid, b.vid)}|${b.unit}`;
  const bl = e.sid ? bought(S, e.sid).filter((b) => !e.lines.some((l) => bk(l) === bk(b))) : [];
  /* Nên nhập = trong Cần mua hoặc sắp hết; mặc định lọc Nên nhập khi có */
  const needOf = (b: { pid: string; vid: string | null }) => S.need.some((x) => x.pid === b.pid && x.vid === b.vid);
  const low = (b: { pid: string; vid: string | null }) => stockOf(byId(b.pid), b.vid) < 15;
  const nen = (b: { pid: string; vid: string | null }) => needOf(b) || low(b);
  const bF = bf ?? (bl.some(nen) ? 'nen' : 'all');
  const bv = bl.filter((b) => (bF === 'all' || nen(b)) && (!bq.trim() || match(bq, `${nameOf(b)} ${skuOf(byId(b.pid), b.vid)}`)));
  if (bs === 'n') bv.sort((a, b) => b.n - a.n); else if (bs === 'st') bv.sort((a, b) => stockOf(byId(a.pid), a.vid) - stockOf(byId(b.pid), b.vid));
  const nPick = bl.filter((b) => pick[bk(b)]).length, vPick = bv.filter((b) => pick[bk(b)]).length;
  useEffect(() => { if (ball.current) ball.current.indeterminate = vPick > 0 && vPick < bv.length; });
  const addPicked = () => {
    put({ lines: [...e.lines, ...bl.filter((b) => pick[bk(b)]).map((b) => {
      const p = byId(b.pid), nd = S.need.find((x) => x.pid === b.pid && x.vid === b.vid);
      return newLine(S, e.sid, b.pid, b.vid, b.unit, nd ? Math.max(1, Math.ceil(nd.qty / unitOf(p, b.unit, b.vid).f)) : b.qty);
    })] });
    setPick({}); setBo(false); setWant('pn-f');
  };
  const openBo = (v: boolean) => { setBo(v); setF(''); setWant(v ? 'pn-bq' : 'pn-f'); };

  const pickSup = (id: string) => {
    /* đổi / chọn lại NCC: chỉ điền lại giá dòng chưa gõ tay, NCC mới không có giá (0) thì giữ giá đang có */
    put({ ...memOf(sup(S, id)), sid: id, noSup: false, lines: e.lines.map((l) => { if (l.ord != null || l.pE) return l; const b = lastBuy(S, id, l.pid, l.vid, l.unit); return b.price ? { ...l, price: b.price, dT: b.dT, dV: b.dV, vr: 'vr' in b ? b.vr : l.vr } : l; }) });
    setSq(''); setSArrow(false); setWant('pn-f');
  };
  /* PUR-14: không chọn NCC · mua lẻ (chợ, tiệm khác…) */
  const noSup = () => { put({ sid: null, noSup: true }); setSq(''); setHdO(true); setWant('pn-place'); }; /* điện thoại: mở đầu phiếu để con trỏ vào được Nơi mua */
  const newSup = () => setNs(sq.trim());
  /* có SL ("5*…") thì thêm luôn và về ô tìm (Chủ: nhảy vào ô giá để kiểm giá) */
  /* G3: loại mới cần giá lẻ (máy chủ bắt buộc mọi loại có giá lẻ, Hồ sơ v3) → popup nhỏ hỏi giá rồi nhập */
  const [askP, setAskP] = useState<string | null>(null);
  const askGo = () => { const v = parseMoney(askP ?? ''); if (!(v > 0)) { pos.toast('Gõ giá lẻ > 0'); return; } setAskP(null); add(hits.length, v); };
  const add = (i: number, price?: number) => {
    let x: { p: Product; vid: string | null } | undefined = hits[i];
    if (!x && ask && askOk) {
      if (!ask.has) { if (price == null) { setAskP(''); return; } addLoai(ask.p, ask.k, price); pos.toast(`Đã thêm loại ${vn(ask.p, ask.k)} vào ${ask.p.name} · giá lẻ ${fmt(price)}đ`); }
      x = { p: ask.p, vid: ask.k };
    }
    if (!x) { if (fq) pos.toast(`Không có hàng khớp "${fq}"`); return; }
    let unit = buOf(x.p, x.vid);
    if (qq?.unit) { const u = unitsOf(x.p, x.vid).find((y) => norm(y.n) === norm(qq.unit)); if (!u) { pos.toast(`${x.p.name} không có đơn vị "${qq.unit}"`); return; } unit = u.n; }
    const k = e.lines.findIndex((l) => l.pid === x.p.id && l.vid === x.vid && l.unit === unit);
    if (k < 0) put({ lines: [...e.lines, newLine(S, e.sid, x.p.id, x.vid, unit, qq?.qty ?? 1)] });
    else if (qq) { setLine(k, { qty: Math.round((e.lines[k].qty + qq.qty) * 1000) / 1000 }); pos.toast('Đã có trong phiếu: cộng thêm ' + qq.qty); }
    else pos.toast('Đã có trong phiếu: sửa số lượng');
    const at = k >= 0 ? k : e.lines.length;
    setF(''); setHi(0); setWant(qq ? (mgr ? 'pn-p-' + at : 'pn-f') : 'pn-q-' + at);
  };
  const listKey = (ev: React.KeyboardEvent, n: number, at: number, set: (v: number) => void, pick: () => void) => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (n) set((at + (ev.key === 'ArrowDown' ? 1 : n - 1)) % n); }
    else if (ev.key === 'Enter' && !ev.ctrlKey) { ev.preventDefault(); pick(); }
  };
  useEffect(() => {
    if (!mgr || !e.sid || !e.invD || isoOff(e.invD) == null) { setOld(null); setLate(false); return; }
    let live = true;
    pos.purLedger(e.sid, e.invD).then((l) => { if (live) { setOld(l.head); setLate(l.rows.length > 0); } }, () => { if (live) setOld(null); });
    return () => { live = false; };
  }, [e.sid, e.invD, S.rc, S.pc]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (e.late != null && e.lines.some((l) => l.price || l.dV)) put({ lines: e.lines.map((l) => ({ ...l, price: 0, dV: 0 })) }); }, [e.late, e.lines]); // eslint-disable-line react-hooks/exhaustive-deps
  const ok = async (force = false) => {
    if (busy) return;
    const nc = e.lines.filter(chua).length; /* NHK-1: còn dòng chưa đếm → hỏi một lần */
    if (nc && !force) { setAskC(true); setTimeout(() => document.getElementById('pn-ask-back')?.focus(), 30); return; }
    if (!e.sid && !e.noSup) { pos.toast('Chọn nhà cung cấp hoặc "Không chọn NCC · mua lẻ"'); setWant('pn-sup'); return; }
    /* NH-2: dòng của đơn mua đánh dấu "Không giao" (SL 0) không vào phiếu — vẫn còn chờ trên đơn mua */
    const eo = { ...e, lines: e.lines.filter((l) => !(l.ord != null && l.qty === 0)).map((l) => (e.late ? { ...l, price: 0, dT: '%' as const, dV: 0, km: l.km || e.late } : l)), ...(e.late ? { km: e.late, sid: e.sid, pay: 0, fee: 0, dV: 0 } : {}) };
    if (e.late && !e.sid) { pos.toast('Nhận hàng tặng: chọn NCC'); setWant('pn-sup'); return; } /* NCT-1 */
    if (!eo.lines.length || eo.lines.some((l) => !(l.qty > 0))) { pos.toast('Phiếu chưa có hàng hoặc có dòng SL bằng 0'); return; }
    if (mgr && !e.noSup && e.pay > c.payable) { pos.toast('Trả ngay lớn hơn số phải trả'); return; }
    if (mgr && preA > 0 && e.pay > c.payable - preA) { pos.toast(`Đơn ${e.from} đã trả trước: trả ngay tối đa ${fmt(c.payable - preA)}đ`); return; } /* PTT-1 */
    /* Lát C · C-2: ngày HĐ không sau hôm nay; lùi quá 7 ngày cần PIN Chủ (máy chủ kiểm lại) */
    const dc = mgr ? dateChk(e.invD, pos.role) : '';
    if (dc && !(dc === 'pin' && e.dAppr)) { if (dc === 'pin') setPin(true); else pos.toast(dc); setWant('pn-invd'); return; }
    setBusy(true); setErr('');
    try {
      if (!mgr) { const no = await pos.purSubmit(eo, uid.current, did.current); Drafts.del(did.current, true); pos.toast(`${no} đã gửi · chờ Chủ/Người nhà nhập giá`); onDone?.(no); onClose(); return; }
      const r = await pos.purConfirm(eo, uid.current, did.current); Drafts.del(did.current, true); /* người dùng 2026-11-24: máy chủ đã xoá nháp cùng phiếu; xoá ngay trên máy (không chờ 1 giây) */ setRes(r); setSug(r.sug); onDone?.(r.no);
    } catch (x) { setErr('Chưa lưu được phiếu nhập: ' + (x instanceof ApiErr ? x.message : String(x))); }
    finally { setBusy(false); }
  };
  /* DRF-02: lưu tạm chủ động (Ctrl+S) → đóng, giữ nháp */
  const later = () => { persist(e); pos.toast(`Đã lưu tạm: ${dTitle(S, e)} · mở lại khi bấm Nhập hàng`); onClose(); };

  if (res) {
    /* H2 · TEM-2: SL tem = SL nhận theo đơn vị đã nhập (đổi đơn vị tem trong hộp In tem → SL tự quy đổi) */
    const tem = temOf(res.no, e.lines.map((l) => ({ ...l, free: 'free' in l && !!l.free })));
    /* MH-8C2: LƯU = áp / giữ / để sau từng dòng; đóng hộp chưa LƯU = mọi dòng để sau (giữ giá đang sửa dở) */
    const save = () => { pos.toast(sugMsg(saveSug(pos, sug, cfg))); onClose(); };
    const close = () => { if (sug.length) { saveSug(pos, sug.map((r) => ({ ...r, st: 'sau' as const })), cfg); pos.toast(`${sug.length} gợi ý giá bán vào Việc cần làm`); } onClose(); };
    return (
      <Modal size="xxl" title={'Đã nhập kho · ' + res.no} onClose={close}
        footer={<><button className="btn" onClick={() => setPrt(true)}><Printer />In phiếu nhập</button>
          {tem && <button className="btn" data-testid="pn-tem" onClick={() => setTm(true)} title="SL tem = SL nhận theo đơn vị nhập"><Tag />In tem ({tem.rows.length} dòng)</button>}
          {e.sid && mgr && <button className="btn" data-testid="pn-loi" title="Mở hộp Trả NCC điền sẵn NCC + các món của phiếu (SL 1, sửa / bỏ món), lý do Hàng lỗi" onClick={() => setTnq(true)}>Có hàng lỗi? Trả NCC…</button>}
          {sug.length ? <><button className="btn" onClick={close}>Đóng (để sau)</button><SugBtns rows={sug} set={setSug} cfg={cfg} onSave={save} /></> : <button className="btn pri xl" onClick={onClose}>XONG</button>}</>}>
        <div className="rounded-lg border border-line bg-surface-2 p-2.5" data-testid="pn-done">
          <b>{res.sup}</b> · {res.n} dòng đã cộng kho · phải trả <b className="num">{fmt(res.payable)}đ</b> · trả ngay {fmt(res.pay)}đ
          {res.payable > res.pay && <> · <b>ghi nợ NCC {fmt(res.payable - res.pay)}đ</b></>}. Giá vốn và giá nhập gần nhất đã cập nhật.
          {e.sid && <div data-testid="pn-done-debt">Công nợ {res.sup}: <b className="num">{fmt(res.d0)} → {fmt(res.d1)}đ</b></div>}
          {res.cds.length > 0 && <div>Chuyển sang vốn cố định: {res.cds.join(', ')}</div>}
          {res.holds.map((h) => <div key={h}>▸ {h}</div>)}
        </div>
        {mgr && !e.late && (() => { /* GN-1: hai giá từng món vừa nhập; có chi phí chia cả hàng tặng */
          const rs = e.lines.map((l, i) => ({ l, n: c.rows[i].net, v: Math.round(c.rows[i].real / ((l.qty + (l.tg ?? 0)) || 1)) })).filter((x) => x.l.qty > 0);
          return <div className="mt-3" data-testid="pn-done-gia"><h3 className="text-[13px] font-semibold mb-1">Giá nhập từng món</h3>
            <div className="overflow-auto max-h-[34vh] border border-line rounded-lg"><table className="stk w-full text-[12.5px]"><thead><tr className="text-left text-[11.5px] text-muted">
              <th className="px-2 py-1 font-medium">Hàng</th><th className="px-2 py-1 font-medium text-right" title="Giá trên hoá đơn NCC, sau chiết khấu dòng">Giá NCC</th><th className="px-2 py-1 font-medium text-right" title="Giá NCC − CK cả phiếu + phí vận chuyển + VAT, chia cho cả hàng tặng">Có chi phí</th></tr></thead>
              <tbody>{rs.map(({ l, n, v }, i) => <tr key={i} className="border-t border-line align-top"><td className="px-2 py-1 [overflow-wrap:anywhere]">{nameSp(l)} <span className="text-muted whitespace-nowrap">/ {l.unit}</span></td>
                <td className="px-2 py-1 text-right num">{fmt(n)}</td><td className="px-2 py-1 text-right num"><b>{fmt(v)}</b>{v !== n && <span className="block text-[11px] text-muted whitespace-nowrap">{v > n ? '+' : '−'}{fmt(Math.abs(v - n))}</span>}</td></tr>)}</tbody></table></div></div>; })()}
        {sug.length > 0 && <>
          <h3 className="text-[13px] font-semibold mt-3 mb-1">Gợi ý giá bán mới · giá vốn lệch hơn 5% hoặc hàng chưa có giá bán</h3>
          <p className="text-[11.5px] text-muted m-0 mb-1.5">Mỗi dòng: <b>Áp</b> · <b>Giữ giá cũ</b>; sửa giá = Áp; chưa chọn = <b>Để sau</b> (vào Việc cần làm). Giá lẻ giữ biên lãi cũ rồi làm tròn.</p>
          <SugBox rows={sug} set={setSug} cfg={cfg} setCfg={setCfg} onDrop={dropSug} />
        </>}
        {prt && <PrintModal d={docPN(pos.pur, res.no, old ?? undefined)} onClose={() => setPrt(false)} onPrint={pos.toast} />}
        {tnq && e.sid && <TnGomModal pre={{ sid: e.sid, items: e.lines.filter((l) => l.pid && l.qty > 0).map((l) => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: 1 })) }} onClose={() => setTnq(false)} onDone={(no) => pos.toast(`${no}: đang gom hàng lỗi · xem ở Mua hàng › Trả NCC`)} />}
        {tm && tem && <TemModal rows={tem.rows} kind="sp" lot={tem.lot} from={tem.from} onClose={() => setTm(false)} />}
      </Modal>
    );
  }

  const hasOrd = e.lines.some((l) => l.ord != null), short = e.lines.some((l) => l.ord != null && l.qty < l.ord);
  const lech = e.lines.filter((l) => l.ord != null && l.qty !== l.ord && !chua(l)), ckp = ckN(e.lines), nChua = ckp.t - ckp.n; /* NH-2: tổng kết lệch trước khi nhập */
  const owe = e.noSup ? 0 : Math.max(0, c.payable - preA - e.pay), d0 = s ? debtOf(S, s.id) : 0, d1 = d0 + owe + preA; /* PTT-1: nợ hiện tại đã trừ tiền trả trước chờ hàng */
  const dc = mgr ? dateChk(e.invD, pos.role) : '', io = isoOff(e.invD) ?? 0;
  return (
    <Modal size="xxl" title={<>{e.late ? 'Nhận hàng tặng NCC' : 'Nhập hàng'} · {e.no ?? 'phiếu mới'}{e.from && <span className="tag ml-1.5">từ {e.from}</span>}<span className="ml-2 font-normal text-[11.5px] text-muted max-sm:hidden">{e.no ? '' : 'tự lưu nháp · Ctrl+S lưu tạm · '}Ctrl+Enter {mgr ? 'nhập kho' : 'gửi'}</span> <HelpBtn id="pur" /></>}
      onClose={onClose}
      footer={<>{ph && mgr && e.lines.length > 0 && <button type="button" className="basis-full flex items-baseline gap-2 text-left text-[12.5px] min-h-9 cursor-pointer" data-testid="pn-sumbar" aria-label="Xem CK, phí, VAT, trả ngay"
          onClick={() => { const t = document.querySelector('[data-testid=pn-tot]'); t?.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => document.getElementById('pn-pay')?.focus({ preventScroll: true }), 350); }}>
          {/* MH-13 W7: điện thoại — thanh tổng luôn thấy; chạm → cuộn tới khung tổng (CK · phí · VAT · trả ngay) */}
          <span className="flex-1 min-w-0 truncate text-muted">{e.lines.length} dòng{owe > 0 ? <> · <b className="text-danger">nợ {fmt(owe)}</b></> : ''} · CK, phí, trả ngay ▴</span><b className="num text-[15px]">{fmt(c.payable)}đ</b></button>}
        <button className="btn" onClick={onClose}>Đóng</button>
        {hasOrd && <button className="btn" data-testid="pn-kd" title="NH-2: in phiếu kiểm đếm (SL đặt, ô SL đếm trống, ghi chú; không giá) để đếm trên giấy" onClick={() => setKd(true)}><Printer />In phiếu kiểm đếm</button>}
        {!e.no && <button className="btn" data-save title="Lưu tạm thành nháp rồi đóng (Ctrl+S)" disabled={!e.sid && !e.noSup && !e.lines.length} onClick={later}><Save />Lưu tạm</button>}
        <button className="btn pri xl flex-1 sm:flex-none max-sm:!whitespace-normal max-sm:!h-auto max-sm:min-h-11 max-sm:py-1 min-w-0" disabled={!e.lines.length || busy} aria-busy={busy} onClick={() => void ok()} data-testid="pn-ok">{busy ? 'ĐANG LƯU…' : mgr ? (ph ? 'NHẬP KHO' : `XÁC NHẬN NHẬP KHO · ${fmt(c.payable)}đ`) : `GỬI CHỜ NHẬP GIÁ (${e.lines.length} dòng)`}</button></>}>
      {/* UX-08 ít cuộn: màn rộng 2 cột, trái = NCC + ô thêm hàng + bảng dòng (chỉ bảng cuộn), phải = tổng tiền + công nợ + ghi chú */}
      <div onKeyDown={(ev) => {
        if (ev.key === 'Escape' && bo) { ev.preventDefault(); ev.stopPropagation(); openBo(false); return; } /* Esc đóng lớp phủ trước hộp */
        if (ev.key === 'Enter' && ev.ctrlKey) { ev.preventDefault(); ok(); }
      }} className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:h-full lg:min-h-0" data-testid="pn-body">
        <div className="flex flex-col gap-2 min-w-0 lg:min-h-0" data-testid="pn-left">
          {/* NHK-1 W2: đang tiếp phiếu tạm của đơn mua · máy khác vừa lưu (≤ 2 phút) → báo đang kiểm */}
          {init.resume && dm0 && e.from && <div className="alert warn !block text-[12.5px]" role="status" data-testid="pn-resume">
            Đang tiếp phiếu tạm lưu <b>{new Date(dm0.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · {dm0.by}</b> (giá, SL đã gõ giữ nguyên).{' '}
            <button type="button" className="btn sm max-sm:min-h-11" data-testid="pn-restart" onClick={() => void sure(`Bắt đầu lại phiếu nhận ${e.from}?`, { d: 'SL đã đếm sẽ xoá, giá lấy lại theo đơn mua.', ok: 'Bắt đầu lại', no: 'Đếm tiếp', bad: true }).then((y) => { if (y) { Drafts.del(did.current, true); onRestart?.(e.from!); } })}>Bắt đầu lại…</button>
            {dm0.quay !== store.quay && Date.now() - dm0.at < 120e3 && <div className="mt-1" data-testid="pn-other"><b>{dm0.by} đang kiểm phiếu này trên {dm0.quay || 'máy khác'}</b> · sửa cùng lúc thì lần lưu sau đè lần trước.</div>}</div>}
          {ckp.t > 0 && <div className="flex flex-wrap items-center gap-2 text-[12.5px]" data-testid="pn-ckp">
            <b className="num">Đã đếm {ckp.n}/{ckp.t} dòng</b>
            <span className="flex-1 min-w-[80px] h-2 rounded-full bg-surface-2 border border-line overflow-hidden" aria-hidden="true"><span className="block h-full bg-success" style={{ width: `${(ckp.n / ckp.t) * 100}%` }} /></span>
            {nChua > 0 && <button type="button" className="btn sm max-sm:min-h-11" data-testid="pn-du-all" onClick={() => put({ lines: e.lines.map((l) => (chua(l) ? { ...l, qty: l.ord!, cnt: true } : l)) })}>Đủ cho {nChua} dòng chưa đếm</button>}</div>}
          {ph && (s || e.noSup) && !hdO ? <button type="button" className="text-left rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 cursor-pointer" data-testid="pn-hd-sum" onClick={() => setHdO(true)}>
            {s ? <span data-testid="pn-sup-on"><b>{supLab(s)}</b> <span className="text-muted text-[11.5px]">{termTxt(s)}</span></span> : <b data-testid="pn-nosup">Mua lẻ / không NCC{e.place ? ' · ' + e.place : ''}</b>}<span className="block text-[11.5px] text-muted">HĐ {e.inv || '—'} · {dmy(e.invD)} · ảnh {e.ph}/3{dc ? ' · ⚠ ngày HĐ' : ''} · chạm để sửa</span></button> :
          <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-end" data-testid="pn-hd">
            <div className="min-w-0">
              <span className="lbl">Nhà cung cấp{!s && !e.noSup && ' · để trống + Enter = mua lẻ không NCC'}</span>
              {e.noSup ? (
                <div className="flex flex-wrap items-center gap-1.5 px-2 py-1 rounded-lg border border-warning/45 bg-warning/8" data-testid="pn-nosup">
                  <b className="whitespace-nowrap">Mua lẻ / không NCC</b>
                  <input id="pn-place" className="fld !h-7 flex-[1_1_160px] min-w-[140px]" placeholder="Nơi mua (tuỳ chọn), VD Chợ Kim Biên" value={e.place ?? ''}
                    onChange={(x) => put({ place: x.target.value })} onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) { ev.preventDefault(); setWant('pn-f'); } }} />
                  <button className="btn sm" onClick={() => { put({ noSup: false }); setWant('pn-sup'); }}>Chọn NCC</button>
                </div>
              ) : s ? (
                <div className="flex items-center gap-2 h-8 px-2 rounded-lg border border-line bg-surface-2 min-w-0" data-testid="pn-sup-on">
                  <span className="truncate flex-1"><b>{supLab(s)}</b> <span className="text-muted text-[11.5px]">{s.phone} · {termTxt(s)}</span></span>
                  {!e.from && <button className="btn ghost sm" onClick={() => { put({ sid: null }); setWant('pn-sup'); }}>Đổi</button>}
                </div>
              ) : <div className="relative">
                <input id="pn-sup" className="fld" autoComplete="off" placeholder="Gõ tên / SĐT NCC · Enter chọn" value={sq} onChange={(x) => { setSq(x.target.value); setShi(0); }}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter' && !ev.ctrlKey && !sq.trim() && !sArrow) { ev.preventDefault(); noSup(); return; }
                    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') setSArrow(true);
                    listKey(ev, sups.length, shi, setShi, () => (sups[shi] ? pickSup(sups[shi].id) : sq.trim() && newSup()));
                  }} />
                {(sq || !e.lines.length) && <div className="absolute left-0 right-0 top-full z-20 bg-surface shadow-[var(--sh-lg)] border border-line rounded-b-lg max-h-56 overflow-auto" role="listbox" aria-label="Nhà cung cấp">
                  {sups.map((x, i) => <button key={x.id} role="option" aria-selected={i === shi} onMouseDown={(ev) => ev.preventDefault()} onClick={() => pickSup(x.id)}
                    className={`flex w-full gap-2 px-2 py-1.5 text-left cursor-pointer hover:bg-surface-2 ${i === shi ? 'bg-primary/10 font-semibold' : ''}`}><span className="flex-1 min-w-0">{supLab(x)} <span className="text-muted text-[11.5px]">{x.phone}</span>{(() => { const h = phoneHit(sq, x); return h && <span className="tag ml-1">khớp: {who(h)} {h.n}</span>; })()}</span>{mgr && <span className="num text-[11.5px] text-muted">nợ {fmt(debtOf(S, x.id))}</span>}</button>)}
                  <button data-k="n" data-testid="pn-supnew" className="w-full px-2 py-1.5 text-left cursor-pointer hover:bg-surface-2 border-t border-line" onMouseDown={(ev) => ev.preventDefault()} onClick={newSup}><Plus className="inline size-3.5 mr-1 align-[-2px]" />NCC mới{sq.trim() ? ` "${sq.trim()}"` : ''} <span className="text-muted text-[11px]">Alt+N</span></button>
                  <button data-k="m" className="w-full px-2 py-1.5 text-left cursor-pointer hover:bg-surface-2 border-t border-line" onMouseDown={(ev) => ev.preventDefault()} onClick={noSup}><Ban className="inline size-3.5 mr-1 align-[-2px]" />Không chọn NCC · mua lẻ (chợ, tiệm khác…)</button>
                </div>}
              </div>}
            </div>
            <div><label className="lbl whitespace-nowrap" htmlFor="pn-inv">Số HĐ NCC</label><input id="pn-inv" className="fld" placeholder="VD 0001234" value={e.inv} onChange={(x) => put({ inv: x.target.value })} /></div>
            <div><label className="lbl whitespace-nowrap" htmlFor="pn-invd" title="Ngày trên hoá đơn của NCC: tính nợ, hạn trả">Ngày HĐ NCC <span className="font-normal text-muted" aria-hidden>ⓘ</span></label>
              <input id="pn-invd" type="date" className="fld" max={offIso(0)} value={e.invD} onChange={(x) => put({ invD: x.target.value, dAppr: undefined })} />
              {dc === 'pin' ? <div className="text-[11.5px] mt-0.5" data-testid="pn-dpin">Lùi quá 7 ngày: cần PIN Chủ {e.dAppr ? <b><Check className="inline size-3.5 align-[-2px]" aria-hidden /> đã duyệt</b> : <button className="btn sm" onClick={() => setPin(true)}>Nhập PIN Chủ</button>}</div>
                : dc && <div className="text-[11.5px] text-danger font-semibold mt-0.5" data-testid="pn-derr">{dc}</div>}</div>
            <button className="btn" onClick={() => (e.ph < 3 ? put({ ph: e.ph + 1 }) : pos.toast('Tối đa 3 ảnh'))} title="Chụp/tải ảnh hoá đơn NCC"><Camera />Ảnh HĐ {e.ph}/3</button>
          </div>}

          {/* PUR-16: ô thêm hàng + nút "Từng mua (n)"; danh sách là lớp phủ, không đẩy bảng */}
          <div className="relative">
            <div className="flex flex-wrap items-center gap-1.5">
              <input id="pn-f" className="fld flex-[1_1_240px] min-w-0" autoComplete="off" aria-label="Thêm hàng" placeholder={`Thêm hàng: gõ tên / mã SP / mã vạch hoặc quét · 5*tên = SL 5 · Enter thêm → SL → Enter${mgr ? ' → giá → Enter' : ''}`}
                value={f} onChange={(x) => { setF(x.target.value); setHi(0); setBo(false); }}
                onKeyDown={(ev) => { if (ev.key === 'Escape' && f) { ev.stopPropagation(); setF(''); return; } listKey(ev, nIx + 1, hi, setHi, () => (hi === nIx ? setNw(fq) : add(hi))); }} />
              {/* QM-1: camera → "1*mã" + Enter: thêm dòng, quét lại món đã có = cộng 1 · mã lạ → Hàng mới (mã vào ô Mã vạch) */}
              <ScanBtn target="#pn-f" prefix="1*" onNew={(c) => setNw(c)} items={() => catItems(products.filter((p) => p.st !== 'luu'))} />
              <button type="button" className="btn add max-sm:min-h-11" id="pn-nw" data-k="n" title="Hàng mới vào thẳng phiếu (Alt+N)" onClick={() => setNw(fq)}><Plus />Hàng mới</button>
              {bl.length > 0 && <button id="pn-bo" className={`btn ${bo ? 'pri' : ''}`} data-k="t" aria-expanded={bo} title="Hàng từng mua của NCC này (Alt+T)" onClick={() => openBo(!bo)}>Từng mua ({bl.length}){bo ? <ChevronUp /> : <ChevronDown />}</button>}
              {s && <label className="flex items-center gap-1.5 text-[11.5px] text-muted whitespace-nowrap"><input id="pn-only" type="checkbox" checked={only} onChange={(x) => setOnly(x.target.checked)} />Chỉ hàng NCC này</label>}
            </div>
            {f.trim() && <div className="absolute left-0 right-0 top-full z-20 bg-surface shadow-[var(--sh-lg)] border border-line rounded-b-lg max-h-[min(420px,60vh)] overflow-auto" role="listbox" aria-label="Kết quả tìm hàng" data-testid="pn-hits">
              {hits.map((x, i) => { const inc = incoming(S, x.p.id, x.vid), lb = lastBuy(S, e.sid, x.p.id, x.vid, buOf(x.p, x.vid)), has = e.lines.some((l) => l.pid === x.p.id && l.vid === x.vid); return (
                <button key={pkey(x.p.id, x.vid)} role="option" aria-selected={i === hi} onMouseDown={(ev) => ev.preventDefault()} onClick={() => add(i)}
                  className={`flex w-full items-center gap-2 px-2 py-1.5 text-left cursor-pointer hover:bg-surface-2 ${i === hi ? 'bg-primary/10' : ''}`}>
                  <span className="flex-1 min-w-0">{x.was && <span className="tag mr-1">từng mua</span>}<b>{x.vid && vnQ(x.p, x.vid, fq) !== vn(x.p, x.vid) ? x.p.name + ' ' + vnQ(x.p, x.vid, fq) /* TT-1: gõ tên khác → "DN15 = Ø21" */ : x.nm}{specV(x.p, x.vid) && <span className="font-normal" data-testid="pn-hsp"> · {specV(x.p, x.vid)}</span>}</b>{/* MHG-1 C1 */}
                    <span className="block text-[11.5px] text-muted">{aliasV(x.p, x.vid) && <span data-testid="pn-hal">tên phụ: {aliasV(x.p, x.vid)} · </span>}<span className="num">{skuOf(x.p, x.vid)}</span> · tồn {stockOf(x.p, x.vid)}{inc && ` · đang về ${inc.q} (${inc.po.no})`}{has && <b> · đã có trong phiếu</b>}</span></span>
                  {mgr ? <b className="num">{fmt(lb.price)}đ/{buOf(x.p, x.vid)}</b> : <span className="text-[11.5px] text-muted">mua theo {buOf(x.p, x.vid)}</span>}
                </button>); })}
              {ask && <button role="option" aria-selected={hi === hits.length} id="pn-ask" data-testid="nw-ask" onMouseDown={(ev) => ev.preventDefault()} onClick={() => add(hits.length)} disabled={!askOk}
                className={`flex w-full items-center gap-2 px-2 py-1.5 text-left cursor-pointer border-t border-line disabled:cursor-default ${hi === hits.length ? 'bg-primary/10' : 'hover:bg-surface-2'}`}>
                <span className="flex-1 min-w-0">{ask.has ? <>Nhập loại có sẵn <b>{ask.p.name} {vn(ask.p, ask.k)}</b> (tồn {ask.p.variants!.stock[ask.k] ?? 0})</>
                  : <>Thêm thành loại <b>{vn(ask.p, ask.k)}</b> của <b>{ask.p.name}</b> và nhập{!askOk && <span className="text-[11.5px] text-muted"> · nhờ Chủ / Người nhà</span>}</>}</span>
                {askOk && hi === hits.length && <span className="text-[11.5px] text-muted">Enter</span>}</button>}
              {/* MH-14 W1: dòng tạo luôn ở cuối kết quả (↓ tới rồi Enter); không khớp gì → chọn sẵn */}
              <button role="option" aria-selected={hi === nIx} id="pn-new" data-testid="pn-new" onMouseDown={(ev) => ev.preventDefault()} onClick={() => setNw(fq)}
                className={`flex w-full items-center gap-2 px-2 py-1.5 max-sm:min-h-11 text-left cursor-pointer border-t border-line ${hi === nIx ? 'bg-primary/10' : 'hover:bg-surface-2'}`}>
                <span className="flex-1 min-w-0">{!hits.length && <span className="block text-[11.5px] text-muted">Không có hàng khớp "{fq}"</span>}<Plus className="inline size-3.5 mr-1 align-[-2px]" />Tạo hàng mới <b>«{fq}»</b> và nhập</span>
                {hi === nIx && <span className="text-[11.5px] text-muted">Enter</span>}</button>
            </div>}
            {bo && s && !f.trim() && (
              <div className="absolute left-0 right-0 top-full z-20 bg-surface shadow-[var(--sh-lg)] border border-line rounded-b-lg max-h-[min(420px,60vh)] overflow-auto" data-testid="pn-bought">
                <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5 sticky top-0 bg-surface-2 border-b border-line">
                  <input ref={ball} id="pn-ball" type="checkbox" aria-label="Chọn / bỏ chọn tất cả đang hiện" checked={!!bv.length && vPick === bv.length}
                    onChange={(x) => setPick({ ...pick, ...Object.fromEntries(bv.map((b) => [bk(b), x.target.checked])) })} />
                  <b className="text-[12px]">Từng mua của {s.name}</b>
                  <input id="pn-bq" aria-label="Lọc hàng từng mua" className="fld !h-7 flex-[1_1_140px] min-w-[120px]" placeholder="Lọc trong danh sách…" value={bq} onChange={(x) => setBq(x.target.value)} />
                  <span className="inline-flex" role="radiogroup" aria-label="Lọc">{([['nen', `Nên nhập ${bl.filter(nen).length}`], ['all', `Tất cả ${bl.length}`]] as const).map(([k, n]) => <button key={k} role="radio" aria-checked={bF === k} className={`btn sm ${bF === k ? 'pri' : ''}`} onClick={() => setBf(k)}>{n}</button>)}</span>
                  <span className="inline-flex" role="radiogroup" aria-label="Sắp xếp">{([['new', 'Gần nhất'], ['n', 'Hay mua'], ['st', 'Tồn ít']] as const).map(([k, n]) => <button key={k} role="radio" aria-checked={bs === k} className={`btn sm ${bs === k ? 'pri' : ''}`} onClick={() => setBs(k)}>{n}</button>)}</span>
                  {nPick > 0 && <button id="pn-pnone" className="btn sm ghost" onClick={() => setPick({})}>Bỏ chọn ({nPick})</button>}
                  <button id="pn-addpick" className="btn sm pri" disabled={!nPick} onClick={addPicked}>Thêm {nPick} dòng</button>
                  <button className="btn sm" onClick={() => openBo(false)}>Đóng<K>Esc</K></button>
                </div>
                {!bv.length && <div className="px-2 py-2 text-muted">Không có hàng khớp{bF === 'nen' && <> · <button className="btn sm" onClick={() => setBf('all')}>xem tất cả</button></>}</div>}
                {bv.map((b) => { const p = byId(b.pid), st = stockOf(p, b.vid); return (
                  <label key={bk(b)} className="flex items-center gap-2 px-2 py-1.5 border-b border-line cursor-pointer hover:bg-surface-2">
                    <input type="checkbox" aria-label={'Chọn ' + nameOf(b)} checked={!!pick[bk(b)]} onChange={(x) => setPick({ ...pick, [bk(b)]: x.target.checked })} />
                    <span className="flex-1 min-w-0"><b>{nameSp(b)}</b> <span className="text-[11.5px] text-muted"><span className="num">{skuOf(p, b.vid)}</span> · {b.qty} {b.unit}{mgr && ` × ${fmt(b.price)}${b.dV ? ' CK ' + ck(b.dT, b.dV) : ''}`} · {b.d} · {b.n} lần · tồn {st}</span>
                      {needOf(b) ? <span className="tag inf ml-1">trong Cần mua</span> : low(b) && <span className="tag warn ml-1">sắp hết</span>}</span>
                  </label>); })}
              </div>
            )}
          </div>

          {e.late != null && <div className="alert warn !flex flex-wrap items-center gap-2 text-[12.5px]" data-testid="pn-lt">{/* NCT-1 tặng đến sau (9a) */}
            <b>Hàng tặng đến sau · phiếu 0đ</b><label className="flex items-center gap-1 flex-[1_1_220px] min-w-0">Chương trình<input id="pn-lt-km" className="fld !h-8 max-sm:!h-11 min-w-0 flex-1" list="pn-kml" maxLength={120} value={e.late} onChange={(x) => put({ late: x.target.value })} /></label>
            <span className="basis-full text-[11.5px]">Không tính tiền, không ghi nợ. Vốn bình quân tồn hiện có chia lại cho cả phần tặng.</span></div>}
          <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-auto" data-testid="pn-tw"><table className="w-full text-[12.5px] border-collapse sm:min-w-[720px] [&_th]:px-1 [&_td]:px-1 max-sm:block max-sm:[&>tbody]:flex max-sm:[&>tbody]:flex-col max-sm:[&>tbody]:gap-2" data-testid="pn-table">
            <thead className="sticky top-0 bg-surface z-10 max-sm:hidden"><tr className="text-left text-[11.5px] text-muted border-b border-line">
              <th className="py-1.5 font-medium w-8">#</th><th className="font-medium">Hàng</th><th className="font-medium">ĐV</th>{hasOrd && <th className="font-medium text-right">Đặt</th>}<th className="font-medium text-right">SL nhận</th><th className="font-medium text-right" title="SL NCC tặng kèm: cộng tồn, không tính tiền, vốn chia cho cả phần tặng">Tặng</th>
              {mgr ? <><th className="font-medium text-right">Đơn giá NCC</th><th className="font-medium text-right">CK dòng</th><th className="font-medium text-right">Giá sau CK</th><th className="font-medium text-right">Thành tiền</th>
                {e.vat?.m === 'dong' && <th className="font-medium text-right">VAT %</th>}
                <th className="font-medium" title="Giá vốn theo đơn vị nhập · dưới giá sau CK: giá nhập thực khi có CK tổng / phí / VAT (PUR-17)">Vốn → mới</th></>
                : hasOrd && <th className="font-medium text-right">Thiếu</th>}
            </tr></thead>
            <tbody>
              {!e.lines.length && <tr className="max-sm:block"><td colSpan={11} className="max-sm:block py-6 text-center text-muted">Chưa có hàng. Gõ vào ô trên hoặc quét mã vạch
                {S.need.length > 0 && <> · <button className="btn sm" onClick={() => put({ lines: S.need.map((x) => { const p = byId(x.pid); return newLine(S, e.sid, x.pid, x.vid, buOf(p, x.vid), Math.max(1, Math.ceil(x.qty / unitOf(p, buOf(p, x.vid), x.vid).f))); }) })}>nạp {S.need.length} hàng "Cần mua"</button></>}</td></tr>}
              {e.lines.map((l, i) => {
                const p = byId(l.pid), r = c.rows[i], lb = lastBuy(S, e.sid, l.pid, l.vid, l.unit), fs = unitOf(p, l.unit, l.vid).f, /* người dùng 2026-11-24: vốn theo đơn vị nhập đang chọn (trước: đơn vị bán) */ m0 = p.units[0].n, pct = Math.round(r.chg * 1000) / 10, dd = Math.round(r.realUnit - r.net);
                return (
                  <tr key={pkey(l.pid, l.vid) + l.unit} className={`border-b border-line align-top max-sm:relative max-sm:grid max-sm:grid-cols-3 max-sm:gap-x-1.5 max-sm:gap-y-1 max-sm:border max-sm:rounded-lg max-sm:p-2 ${l.ord == null || chua(l) ? '' : l.qty === l.ord ? 'pn-ok' : 'pn-lech'}`} data-mk={mkOf(l)}>
                    <td className="py-1 text-center max-sm:absolute max-sm:right-1 max-sm:top-1 max-sm:p-0"><span className="max-sm:hidden">{i + 1}</span><button className="btn ghost ib sm block mx-auto" aria-label={'Bỏ dòng ' + nameOf(l)} title="Bỏ dòng" onClick={() => put({ lines: e.lines.filter((_, j) => j !== i) })}><X /></button></td>
                    <td className="py-1.5 min-w-[160px] max-sm:col-span-3 max-sm:min-w-0 max-sm:pr-8"><b className="[overflow-wrap:anywhere]">{nameSp(l)}<AlT pid={l.pid} vid={l.vid} />{news.current.has(l.pid) && <span className="tag ml-1" data-testid="pn-mnew">mới</span>}</b>
                      {/* NH-3: ⓘ = nguồn giá (MH-9C5 NCC này lần trước / giá nhập cuối NCC khác) · đang về — rê / bấm / Tab+Enter */}
                      {mgr && <details className="inline-block relative align-middle ml-1 group/i" data-testid={'pn-i-' + i}><summary className="list-none cursor-pointer rounded-full border border-line text-muted text-[10.5px] leading-[15px] w-[17px] text-center hover:text-fg [&::-webkit-details-marker]:hidden" aria-label={'Thông tin giá nhập ' + nameOf(l)}>i</summary>
                        <div className="absolute left-0 top-full mt-1 z-30 w-[min(280px,80vw)] rounded-lg border border-line bg-surface p-2 text-[12px] shadow-[var(--sh-lg)] flex flex-col gap-0.5">
                          <span data-testid="pn-src">{'other' in lb && lb.other ? `giá nhập cuối · NCC khác (${lb.other})` : e.sid ? 'NCC này lần trước' : 'lần trước'}: {fmt(lb.price)}{lb.dV ? ' · CK ' + ck(lb.dT, lb.dV) : ''}{lb.d ? ' · ' + lb.d : ''}</span>
                          <span>Tồn {stockOf(p, l.vid)} {p.units[0].n}{(() => { const inc = incoming(S, l.pid, l.vid); return inc ? ` · đang về ${inc.q} (${inc.po.no})` : ''; })()}</span></div></details>}
                      <div className="text-[11px] text-muted"><span className="num">{skuOf(p, l.vid)}</span>{qcTxt(p, l.vid) && <> · <span data-testid={'pn-qc-' + i} className="text-fg/80">{qcTxt(p, l.vid)}</span></>} · tồn {stockOf(p, l.vid)} {p.units[0].n}</div>
                      {p.cb && <div className="flex flex-wrap items-center gap-1 mt-0.5" data-testid="pn-cb">{/* HH-5a: combo NCC → nhập dạng bộ / rã lẻ khi nhập (bộ bán kèm luôn rã lẻ) */}
                        <span className="tag">Công thức</span>
                        <select className="fld !h-7 !w-auto text-[12px]" aria-label={'Cách nhập ' + nameOf(l)} disabled={!p.cb.pack} value={!p.cb.pack || l.ra ? 'ra' : 'bo'} onChange={(x) => setLine(i, { ra: x.target.value === 'ra' })}>
                          <option value="bo">Nhập dạng bộ</option><option value="ra">Rã lẻ khi nhập</option></select>
                        {(!p.cb.pack || l.ra) && <span className="text-[11px] text-muted">vào kho: {p.cb.items.map((k) => kidTxt(k, l.qty * unitOf(p, l.unit, l.vid).f)).join(' · ')}</span>}</div>}
                      {waitingOrders(pos.docs, l.pid, l.vid).map((w) => <span key={w.no} className="tag inf mt-0.5">giữ cho {w.no}: {w.q} {p.units[0].n}</span>)}
                      {mgr && (!l.price || !!l.tg) && <div className="flex flex-wrap items-center gap-1 mt-0.5"><span className="tag">{l.price ? `tặng ${l.tg}` : 'giá 0 = hàng tặng'}</span>
                        {/* MH-5: ghi chương trình KM của NCC (gợi ý) hoặc ghi chú tự do */}
                        <input className="fld !h-7 !w-[200px] max-w-full text-[12px]" list="pn-kml" data-testid="pn-km" aria-label={'Chương trình khuyến mại ' + nameOf(l)} placeholder="KM: chương trình / VD mua 10 tặng 1" value={l.km ?? ''} onChange={(x) => setLine(i, { km: x.target.value })} /></div>}
                      {(() => { const ch = mgr && e.sid && cheaper(S, e.sid, l.pid, l.vid, l.unit, r.net); return ch && <span className="tag warn mt-0.5 !h-auto whitespace-normal" data-testid="pn-cheaper" title={`${ch.name} ${fmt(ch.net)} · ${ch.d}`}>{ch.name} rẻ hơn {ch.pct}% · {fmt(ch.net)}</span>; })()}
                      {mgr && nkgOf(l.pid) && (() => { /* NKG-1: NCC tính tiền theo kg — Cân [kg] × [giá/kg] = thành tiền · kg / đv · giá / đv; giá/kg trống → lấy lần trước; lệch > 15% kg / đv so lần trước → nhắc */
                        const lk = lastKg(S, e.sid, l.pid, l.vid), fl = unitOf(p, l.unit, l.vid).f, kpu = l.kg && l.qty ? l.kg / l.qty : 0, lkpu = lk ? lk.kpb * fl : 0, off = !!kpu && !!lkpu && Math.abs(kpu / lkpu - 1) > 0.15;
                        const n2 = (x: number) => String(Math.round(x * 100) / 100).replace('.', ','), set = (o: Partial<PLine>) => { if ((o.kg ?? l.kg) && !(o.pk ?? l.pk) && lk) o.pk = lk.pk; setLine(i, o); };
                        return <div className="mt-1 flex flex-wrap items-center gap-1 text-[12px]" data-testid={'pn-kg-' + i}>
                          <span className="text-muted">Cân</span><NumInput id={'pn-kg-' + i} className="fld !h-7 !w-16 text-right num max-sm:!h-11" aria-label={'Số kg ' + nameOf(l)} placeholder="kg" value={l.kg ?? null}
                            onCommit={(v) => set({ kg: v && v > 0 ? v : undefined })} onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) setWant('pn-pk-' + i); }} />kg ×
                          <NumInput money id={'pn-pk-' + i} className="fld !h-7 !w-[84px] text-right num max-sm:!h-11" aria-label={'Giá/kg ' + nameOf(l)} placeholder={lk ? fmt(lk.pk) : 'giá/kg'} value={l.pk ?? null}
                            onCommit={(v) => set({ pk: v && v > 0 ? v : undefined })} onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) setWant('pn-f'); }} />đ/kg
                          {l.kg && l.pk ? <span className="num" data-testid={'pn-kgt-' + i}>= <b>{fmt(Math.round(l.kg * l.pk))}</b>{l.qty ? <> · {n2(kpu)} kg/{l.unit} · <b>{fmt(Math.round((l.kg * l.pk) / l.qty))}</b>đ/{l.unit}</> : ''}</span> : <span className="text-muted">NCC tính tiền theo kg</span>}
                          {lk && <span className="basis-full text-[11px] text-muted num" data-testid={'pn-kgl-' + i}>lần trước {fmt(lk.pk)}đ/kg · {n2(lkpu)} kg/{l.unit} ({lk.d})</span>}
                          {off && <span className="tag warn !h-auto whitespace-normal" data-testid={'pn-kgw-' + i}>{n2(kpu)} kg/{l.unit}: lệch {Math.round((kpu / lkpu - 1) * 100)}% so lần trước · kiểm lại số {l.unit} / số cân</span>}
                        </div>; })()}</td>
                    <td className="py-1 max-sm:before:content-['ĐV'] max-sm:before:block max-sm:before:text-[11px] max-sm:before:text-muted"><select className="fld !h-7 !w-auto max-w-[84px]" aria-label={'Đơn vị ' + nameOf(l)} value={l.unit}
                      onChange={(x) => { const b = lastBuy(S, e.sid, l.pid, l.vid, x.target.value); setLine(i, { unit: x.target.value, price: b.price, pE: false }); }}>
                      {unitsOf(p, l.vid).map((u) => <option key={u.n} value={u.n}>{u.n}{u.n === buOf(p, l.vid) ? ' ★' : ''}</option>)}</select>
                      {unitOf(p, l.unit, l.vid).f !== 1 && <div className="text-[11px] text-muted">= {String(unitOf(p, l.unit, l.vid).f).replace('.', ',')} {p.units[0].n}</div>}</td>
                    {hasOrd && <td className="py-1.5 text-right num max-sm:text-left max-sm:before:content-['Đặt'] max-sm:before:block max-sm:before:text-[11px] max-sm:before:text-muted" data-testid={'pn-ord-' + i}>{l.ord ?? '—'}{!!l.otg && <span className="block text-[11px]">+ tặng {l.otg}</span>}</td>}
                    <td className="py-1 text-right max-sm:text-left max-sm:before:content-['SL'] max-sm:before:block max-sm:before:text-[11px] max-sm:before:text-muted"><NumInput id={'pn-q-' + i} className="fld !h-7 !w-14 text-right num font-bold" aria-label={'SL nhận ' + nameOf(l)} value={l.qty}
                      live={(v) => setLine(i, { qty: v ?? 0, cnt: true })} onCommit={(v) => setLine(i, { qty: v ?? 0, cnt: v != null || !!l.cnt })} data-ord={l.ord ?? undefined} onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) setWant(mgr ? 'pn-p-' + i : 'pn-f'); }} />
                      {qcConv(p, l.vid, l.unit, l.qty) && <div className="text-[11px] text-muted" data-testid={'pn-qcv-' + i}>{qcConv(p, l.vid, l.unit, l.qty)!.split(/ (?==)/).map((x, j) => <Fragment key={j}>{j ? ' ' : ''}<span className="whitespace-nowrap">{x}</span></Fragment>)}</div>}{/* xuống dòng giữa các đoạn "= …" (quy cách nhiều tầng không ép bảng rộng) */}
                      {l.ord != null && <div className="flex flex-wrap justify-end gap-0.5 mt-0.5" role="group" aria-label={'Kiểm đếm ' + nameOf(l)} data-testid={'pn-mk-' + i}>
                        {mkOf(l) === 'thieu' || mkOf(l) === 'thua' ? <span className="tag bad !h-auto" data-mk-t>{mkOf(l) === 'thieu' ? `Thiếu ${String(l.ord - l.qty).replace('.', ',')}` : `Dư ${String(l.qty - l.ord).replace('.', ',')}`}</span> : null}
                        <button type="button" className={`btn sm !h-6 !px-1.5 ${mkOf(l) === 'du' ? 'pri' : ''}`} aria-pressed={mkOf(l) === 'du'} data-mk-b="du" onClick={() => setLine(i, { qty: l.ord!, cnt: true, ...(l.otg ? { tg: l.otg } : {}) })}>Đủ</button>
                        <button type="button" className={`btn sm !h-6 !px-1.5 ${mkOf(l) === 'khong' ? 'pri' : ''}`} aria-pressed={mkOf(l) === 'khong'} data-mk-b="khong" onClick={() => setLine(i, { qty: 0, cnt: true })}>Không giao</button>{mkOf(l) === 'chua' && <span className="text-[11px] text-muted self-center" data-mk-t>chưa đếm</span>}</div>}</td>
                    <td className="py-1 text-right max-sm:text-left max-sm:before:content-['Tặng'] max-sm:before:block max-sm:before:text-[11px] max-sm:before:text-muted"><NumInput id={'pn-tg-' + i} className="fld !h-7 !w-12 text-right num" aria-label={'SL tặng ' + nameOf(l)} placeholder="0" value={l.tg ?? null}
                      live={(v) => setLine(i, { tg: v && v > 0 ? v : undefined })} onCommit={(v) => setLine(i, { tg: v && v > 0 ? v : undefined })} /></td>
                    {mgr ? <>
                      <td className="py-1 text-right max-sm:text-left max-sm:before:content-['Đơn_giá_NCC'] max-sm:before:block max-sm:before:text-[11px] max-sm:before:text-muted"><NumInput money id={'pn-p-' + i} className="fld !h-7 !w-[86px] text-right num" aria-label={'Đơn giá NCC ' + nameOf(l)} value={l.price} disabled={!!(l.kg && l.pk)}
                        live={(v) => setLine(i, { price: v ?? 0, pE: true })} onCommit={(v) => setLine(i, { price: v ?? 0, pE: true })} onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) setWant('pn-f'); }} /></td>
                      <td className="py-1 text-right sm:whitespace-nowrap max-sm:text-left max-sm:before:content-['CK_dòng'] max-sm:before:block max-sm:before:text-[11px] max-sm:before:text-muted"><NumInput money={l.dT === 'đ'} id={'pn-d-' + i} className="fld !h-7 !w-12 text-right num" aria-label={'CK dòng ' + nameOf(l)} disabled={!!(l.kg && l.pk)} value={l.dV}
                        live={(v) => setLine(i, { dV: l.dT === '%' ? Math.min(100, v ?? 0) : v ?? 0, pE: true })} onCommit={(v) => setLine(i, { dV: v ?? 0, pE: true })} onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) setWant('pn-f'); }} />
                        <button className="btn sm ml-0.5 !w-7 !px-0" title="Đổi % / đ" aria-label={'Đổi kiểu CK dòng ' + (i + 1)} onClick={() => setLine(i, { dT: l.dT === '%' ? 'đ' : '%', dV: discFromNet({ price: l.price, dT: l.dT === '%' ? 'đ' : '%' }, r.net) })}>{l.dT}</button></td>
                      <td className="py-1 text-right max-sm:text-left max-sm:before:content-['Sau_CK'] max-sm:before:block max-sm:before:text-[11px] max-sm:before:text-muted"><NumInput money id={'pn-n-' + i} className="fld !h-7 !w-[86px] text-right num font-bold" aria-label={'Giá sau CK ' + nameOf(l)} value={r.net} disabled={!!(l.kg && l.pk)}
                        live={(v) => setLine(i, { dV: discFromNet(l, v ?? 0), pE: true })} onCommit={(v) => setLine(i, { dV: discFromNet(l, v ?? 0), pE: true })} onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) setWant('pn-f'); }} />
                        {/* PUR-17 · NH-3: giá nhập thực chỉ hiện khi khác giá sau CK (CK tổng / phí / VAT) */}
                        <div className="text-[11px] text-muted num" data-testid={'pn-real-' + i} title={`Giá sau CK ${fmt(r.net)}${r.odU ? ' − CK tổng ' + fmt(r.odU) : ''}${r.feeU ? ' + phí ' + fmt(r.feeU) : ''}${r.vatU ? ' + VAT ' + fmt(r.vatU) : ''} = ${fmt(r.realUnit)}`}>
                          {dd ? <>thực <b className="text-fg">{fmt(r.realUnit)}</b>{r.odU ? ` −${fmt(r.odU)} CK tổng` : ''}{r.feeU ? ` +${fmt(r.feeU)} phí` : ''}{r.vatU ? ` +${fmt(r.vatU)} VAT` : ''}</> : ''}</div></td>
                      <td className="py-1 text-right max-sm:text-left max-sm:before:content-['Thành_tiền'] max-sm:before:block max-sm:before:text-[11px] max-sm:before:text-muted">{/* TTN-1: gõ thành tiền theo HĐ NCC */}
                        <NumInput money id={'pn-t-' + i} data-testid={'pn-amt-' + i} className={`fld !h-7 !w-[80px] text-right num font-bold max-sm:!h-11 max-sm:!w-full ${l.tt ? '!border-warning bg-warning/8' : ''}`} aria-label={'Thành tiền ' + nameOf(l)} value={r.amt} disabled={!l.qty || !!(l.kg && l.pk)} title={l.qty ? 'Gõ thành tiền theo HĐ NCC → CK dòng / đơn giá tự tính' : 'Nhập SL trước'}
                          onCommit={(v) => { if (v && l.qty) setLine(i, fromTt(l, v)); }} onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) setWant('pn-f'); }} />
                        {lb.price > 0 && !(l.kg && l.pk) && (l.tt || (l.pE && (l.price !== lb.price || l.dT !== lb.dT || l.dV !== lb.dV))) && (
                          <button type="button" className="tag cursor-pointer !h-auto min-h-6 max-sm:!min-h-11 mt-0.5 !whitespace-normal text-left max-w-full sm:max-w-[80px]" data-testid={'pn-back-' + i} aria-label={`Về giá lần trước ${nameOf(l)} ${fmt(lb.price)}`} title={`Về giá NCC lần trước ${fmt(lb.price)}${lb.dV ? ' · CK ' + (lb.dT === '%' ? String(lb.dV).replace('.', ',') + '%' : fmt(lb.dV)) : ''}`}
                            onClick={() => setLine(i, { price: lb.price, dT: lb.dT, dV: lb.dV, tt: undefined })}><RotateCcw />Về giá lần trước</button>)}</td>
                      {e.vat?.m === 'dong' && <td className="py-1 text-right"><NumInput id={'pn-vr-' + i} className="fld !h-7 !w-12 text-right num" aria-label={'VAT % ' + nameOf(l)} value={l.vr ?? 0}
                        live={(v) => setLine(i, { vr: Math.min(100, v ?? 0) })} onCommit={(v) => setLine(i, { vr: Math.min(100, v ?? 0) })} /></td>}

                      {/* PUR-18: CĐ ghi đè; BQ xem vốn gợi ý, chuyển CĐ ngay trên dòng */}
                      <td className="py-1 text-[11.5px] max-sm:col-span-3 max-sm:border-t max-sm:border-dashed max-sm:border-line max-sm:pt-1" data-testid={'pn-cost-' + i}>
                        <span className="whitespace-nowrap"><input type="checkbox" className="align-middle" aria-label={'Cập nhật giá vốn ' + nameOf(l)} title="Cập nhật giá vốn" checked={l.upd} onChange={(x) => setLine(i, { upd: x.target.checked })} />{' '}
                          <span className="num">{fmt(r.old * fs)} → <b>{fmt(r.neu * fs)}</b></span></span>{fs !== 1 && <span className="text-muted whitespace-nowrap">/{l.unit}</span>}{l.upd && !!r.old && <span className={`tag ml-1 ${Math.abs(r.chg) > 0.05 ? 'warn' : ''}`}>{pct > 0 ? '+' : ''}{String(pct).replace('.', ',')}%</span>}
                        {fs !== 1 && <div className="text-muted num" data-testid={'pn-cost-eq-' + i}><span className="whitespace-nowrap">= {r.bq && !l.cd ? fmt(r.neu) : vnum(r.neu)}</span><wbr />/{m0}</div>}
                        <div className="text-muted">{!r.bq ? <><b>CĐ</b> · ghi đè</> : l.cd ? <><b>BQ → CĐ</b> khi lưu</> : <><b>BQ</b> · gợi ý</>}
                          {r.bq && l.upd && l.price > 0 && <button className="btn sm ml-1 !whitespace-normal !h-auto min-h-7 text-left" data-testid={'pn-cd-' + i} onClick={() => setLine(i, { cd: !l.cd })}>{l.cd ? 'Bỏ, giữ BQ' : '→ CĐ ' + fmt(r.realBase * fs) + (fs !== 1 ? '/' + l.unit : '')}</button>}</div></td>
                    </> : hasOrd && <td className="py-1.5 text-right num">{l.ord != null && l.ord > l.qty ? l.ord - l.qty : ''}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        </div>

        <div className="flex flex-col gap-2 lg:min-h-0 lg:overflow-auto" data-testid="pn-right">
          {mgr && (
            <div className="rounded-lg border border-line p-2.5 flex flex-col gap-1.5 text-[12.5px]" data-testid="pn-tot">
              <div className="flex justify-between"><span>Tiền hàng (sau CK dòng)</span><b className="num">{fmt(c.goods)}</b></div>
              <div className="flex items-center gap-1"><span className="flex-1">CK tổng đơn</span>
                <NumInput money={e.dT === 'đ'} id="pn-od" className="fld !h-7 !w-20 text-right num" aria-label="CK tổng đơn" value={e.dV} live={(v) => put({ dV: v ?? 0 })} onCommit={(v) => put({ dV: v ?? 0 })} />
                <button className="btn sm !w-7 !px-0" aria-label="Đổi kiểu CK tổng đơn" onClick={() => put(odSwap(e, c.goods))}>{e.dT}</button><b className="num w-[72px] text-right">−{fmt(c.od)}</b></div>
              <div className="flex items-center gap-1"><span className="flex-1 inline-flex items-center gap-0.5 whitespace-nowrap">Phí VC<button type="button" className={`btn ghost ib sm !h-6 !w-6 ${feeO ? 'on' : ''}`} id="pn-feeo" aria-expanded={feeO} aria-label="Phí vận chuyển: trả phí cho / phân bổ" title="Phí vận chuyển · trả phí cho · phân bổ" onClick={() => setFeeO(!feeO)}><Settings2 /></button></span>
                <NumInput money id="pn-fee" className="fld !h-7 !w-20 text-right num" aria-label="Phí vận chuyển" value={e.fee} live={(v) => put({ fee: v ?? 0 })} onCommit={(v) => put({ fee: v ?? 0 })} /><b className="num w-[72px] text-right">{e.feeTo === 'ncc' ? '+' + fmt(c.fee) : '0'}</b></div>
              {/* MH-9C4: tick VAT từng phiếu · cả HĐ (một %) / từng dòng (% ở dòng); C5 nhớ theo NCC */}
              <div className="flex flex-wrap items-center gap-1" data-testid="pn-vatbox">
                <label className="flex items-center gap-1 flex-1 whitespace-nowrap"><input id="pn-vat" type="checkbox" className="size-4" checked={!!e.vat} onChange={(x) => put({ vat: x.target.checked ? { m: 'hd', r: 8 } : null })} />Có VAT</label>
                {e.vat && <><span className="inline-flex" role="radiogroup" aria-label="Cách tính VAT">{(['hd', 'dong'] as const).map((k) => <button key={k} role="radio" aria-checked={e.vat!.m === k} data-vm={k} className={`btn sm ${e.vat!.m === k ? 'pri' : ''}`}
                  onClick={() => put({ vat: { ...e.vat!, m: k }, lines: k === 'dong' ? e.lines.map((l) => ({ ...l, vr: l.vr ?? e.vat!.r })) : e.lines })}>{k === 'hd' ? 'cả HĐ' : 'từng dòng'}</button>)}</span>
                  {e.vat.m === 'hd' && <NumInput id="pn-vr" className="fld !h-7 !w-12 text-right num" aria-label="VAT % cả HĐ" value={e.vat.r} live={(v) => put({ vat: { ...e.vat!, r: Math.min(100, v ?? 0) } })} onCommit={(v) => put({ vat: { ...e.vat!, r: Math.min(100, v ?? 0) } })} />}
                  {e.vat.m === 'hd' && <span>%</span>}<b className="num ml-auto w-[72px] text-right" data-testid="pn-vt">+{fmt(c.vat)}</b></>}</div>
              {s?.mem && <div className="text-[11px] text-muted" data-testid="pn-mem">Nhớ theo NCC: {s.mem.vat ? `có VAT ${s.mem.vat.m === 'hd' ? s.mem.vat.r + '% cả HĐ' : 'từng dòng'}` : 'không VAT'}{s.mem.dV ? ` · CK phiếu ${ck(s.mem.dT, s.mem.dV)}` : ''}</div>}
              {xeOf(S, e) && <div className="text-[11.5px]" data-testid="pn-xe">Gửi xe <b>{xeOf(S, e)!.xeName}</b> · {xeOf(S, e)!.cuocBy === 'ncc' ? 'NCC đã trả cước' : <>cước <span className="num whitespace-nowrap">{fmt(xeOf(S, e)!.cuoc ?? 0)}đ</span> điền sẵn · lưu xong tự lập phiếu chi</>}</div>}
              {!feeO ? <span className="text-[11px] text-muted -mt-1" data-testid="pn-feet">{e.feeTo === 'other' ? 'xe/người khác' : 'NCC (trên HĐ)'} · phân bổ theo {e.feeBy === 'value' ? 'giá trị' : 'SL'}</span>
              : <div className="flex flex-wrap items-center gap-1 text-[11.5px] text-muted">Trả phí cho
                {(['other', 'ncc'] as const).map((k) => <button key={k} className={`btn sm ${e.feeTo === k ? 'pri' : ''}`} aria-pressed={e.feeTo === k} onClick={() => put({ feeTo: k })}>{k === 'other' ? 'xe/người khác' : 'NCC (trên HĐ)'}</button>)}
                <span>· phân bổ</span>{(['value', 'qty'] as const).map((k) => <button key={k} className={`btn sm ${e.feeBy === k ? 'pri' : ''}`} aria-pressed={e.feeBy === k} onClick={() => put({ feeBy: k })}>{k === 'value' ? 'giá trị' : 'SL'}</button>)}</div>}
              <div className="flex justify-between items-baseline border-t border-line pt-1.5"><b>{e.noSup ? 'PHẢI TRẢ (mua lẻ)' : 'PHẢI TRẢ NCC'}</b><b className="num text-[20px]" data-testid="pn-payable">{fmt(c.payable)}đ</b></div>
              {preA > 0 && <div className="flex flex-col gap-0.5" data-testid="pn-pre"><div className="flex justify-between"><span>Trừ trả trước <span className="text-muted">({e.from})</span></span><b className="num">−{fmt(preA)}</b></div>
                <div className="flex justify-between"><b>Còn phải trả</b><b className="num">{fmt(c.payable - preA)}</b></div>
                {poF && preLeft(poF) > c.payable && <div className="alert warn !py-1 text-[12px]" data-testid="pn-pre-du">Đã trả trước {fmt(preLeft(poF))}đ, phiếu này {fmt(c.payable)}đ: {e.short === 'close' || !e.lines.some((l) => l.ord != null && l.qty < l.ord) ? <>đóng đơn thì <b>NCC đang giữ {fmt(preLeft(poF) - c.payable)}đ</b>, tự trừ lần nhập sau</> : <>còn {fmt(preLeft(poF) - c.payable)}đ chờ hàng còn lại</>}</div>}</div>}
              <div className="flex flex-wrap items-center gap-1"><span className="flex-1 whitespace-nowrap">Trả ngay</span>
                {e.noSup ? <span className="num font-bold" data-testid="pn-pay-fixed">{fmt(c.payable)} <span className="text-[11px] text-muted font-normal">(mua lẻ: trả đủ)</span></span>
                  : <NumInput money id="pn-pay" className="fld !h-7 !w-28 text-right num" aria-label="Trả ngay" value={e.pay} live={(v) => put({ pay: v ?? 0 })} onCommit={(v) => put({ pay: v ?? 0 })} />}
                <select className="fld !h-7 !w-auto" aria-label="Hình thức trả" value={e.payM} onChange={(x) => put({ payM: x.target.value as Draft['payM'] })}><option>Tiền mặt</option><option>Chuyển khoản</option></select>
                {!e.noSup && <button className="btn sm" data-k="d" onClick={() => put({ pay: c.payable - preA })}>Trả đủ</button>}</div>
              {!s && <div className="flex justify-between"><span>Không ghi nợ</span><b className="num">0</b></div>}
            </div>
          )}
          {/* MH-5: chương trình CK của NCC đang chọn: đã nhập trong kỳ → sau phiếu này · mốc kế · còn thiếu */}
          {mgr && s && ckOf(S, s.id).length > 0 && <div className="rounded-lg border border-line p-2.5 flex flex-col gap-1 text-[12.5px]" data-testid="pn-ck"><b>Chiết khấu kỳ · {s.name}</b>
            {ckOf(S, s.id).map((p) => { const a = after(p, e, c); return <div key={p.id}><b className="text-[12px]">{p.name}</b><CkProgress p={p} e={a} now={a.now} /></div>; })}
            <datalist id="pn-kml">{ckOf(S, s.id).map((p) => <option key={p.id} value={p.name} />)}<option value="Mua 10 tặng 1" /></datalist></div>}
          {/* PUR-19 công nợ NCC trước → sau phiếu này */}
          {mgr && s && (
            <details className="rounded-lg border border-line p-2.5 text-[12.5px] [&[open]>div]:flex" data-testid="pn-debt">
              {/* NH-3: gọn 1 dòng (nợ sau phiếu · vượt hạn mức), bấm mở bảng · Lát C · B7: Nợ cũ (đến trước ngày HĐ) + Phát sinh = Nợ sau HĐ */}
              <summary className="cursor-pointer flex flex-wrap items-baseline gap-x-1.5" data-testid="pn-debt-sum"><span>Nợ sau phiếu</span><b className="num">{fmt(d1)}đ</b>
                {!!s.lim && d1 > s.lim ? <span className="text-danger font-semibold" data-testid="pn-over">⚠ vượt hạn mức {fmt(d1 - s.lim)}đ</span> : overdue(S, s.id) ? <span className="text-danger font-semibold">⚠ {overdue(S, s.id)} phiếu quá hạn</span> : null}
                <span className="text-muted text-[11.5px] ml-auto">chi tiết ▸</span></summary>
              <div className="hidden flex-col gap-1 mt-1.5">
              <b>Công nợ {s.name} · theo ngày HĐ {dmy(e.invD)}</b>
              <div className="flex justify-between"><span>Nợ cũ <span className="text-muted">(đến trước {dmy(e.invD)})</span></span><b className="num" data-testid="pn-old">{old == null ? '…' : fmt(old)}</b></div>
              <div className="flex justify-between"><span>+ Phát sinh (phiếu này)</span><b className="num">{fmt(c.payable)}</b></div>
              <div className="flex justify-between items-baseline border-t border-line pt-1"><b>= Nợ sau HĐ</b><b className="num" data-testid="pn-after">{old == null ? '…' : fmt(old + c.payable)}</b></div>
              {late && <div className="text-[11.5px] text-muted" data-testid="pn-late">Có chứng từ sau ngày HĐ này: nợ hiện tại khác "Nợ sau HĐ".</div>}
              <div className="flex justify-between"><span>− Trả ngay</span><b className="num">{fmt(e.pay)}</b></div>
              <div className="flex justify-between items-baseline border-t border-dashed border-line pt-1"><span>Nợ hiện tại sau phiếu</span><b className="num text-[16px]" data-testid="pn-d1">{fmt(d1)}đ</b></div>
              <div className="text-[11.5px] text-muted">{overdue(S, s.id) ? <b className="text-danger">{overdue(S, s.id)} phiếu quá hạn</b> : 'Không phiếu quá hạn'}{owe > 0 && (s.nodue ? ' · NCC không tính hạn' : ` · phiếu này hạn ${dm(io + s.term)} (${s.term} ngày từ ngày HĐ)`)}{s.lim ? ` · hạn mức ${fmt(s.lim)}` : ''}</div>
              </div>
            </details>
          )}
          {e.note || noteOn ? <div><label className="lbl" htmlFor="pn-note">Ghi chú phiếu</label><input id="pn-note" className="fld" placeholder="VD hàng giao thiếu 1 thùng, NCC hẹn bù" value={e.note} onChange={(x) => put({ note: x.target.value })} /></div>
            : <button className="btn sm ghost self-start" onClick={() => { setNoteOn(true); setWant('pn-note'); }}><Plus />Ghi chú phiếu</button>}
          {lech.length > 0 && <div className="rounded-lg border-2 border-line p-2 text-[12.5px]" data-testid="pn-lech"><b>Lệch {lech.length} dòng so với {e.from}:</b>{' '}
            {lech.map((l) => `${nameOf(l)} ${l.qty === 0 ? 'không giao' : l.qty < l.ord! ? 'thiếu ' + String(l.ord! - l.qty).replace('.', ',') : 'dư ' + String(l.qty - l.ord!).replace('.', ',')} ${l.unit}`).join(' · ')}
            {lech.some((l) => l.qty === 0) && <span className="text-muted"> · dòng không giao không vào phiếu (vẫn chờ trên đơn mua)</span>}</div>}
          {short && <div className="alert warn" role="radiogroup" aria-label="Phần thiếu"><div>Nhận thiếu so với {e.from}:{' '}
            {(['open', 'close', 'need'] as const).map((k) => <label key={k} className="inline-flex items-center gap-1 mr-2 min-h-8 cursor-pointer"><input type="radio" name="pn-short" data-short={k} checked={e.short === k} onChange={() => put({ short: k })} />{k === 'open' ? 'giữ đơn mua chờ đợt sau' : k === 'close' ? 'đóng đơn mua' : 'đóng đơn, đưa phần thiếu vào Cần mua (đặt nơi khác)'}</label>)}</div></div>}
          {!mgr && <div className="costbox">Bạn chỉ kiểm đếm số lượng (PUR-10). Phiếu gửi Chủ/Người nhà nhập giá rồi mới cộng kho.</div>}
          {askC && nChua > 0 && <div className="alert bad !block" role="alertdialog" aria-label="Còn dòng chưa đếm" data-testid="pn-ask"><b>{nChua} dòng chưa đếm</b> sẽ ghi <b>Không giao</b>{e.from ? ` (đơn ${e.from} vẫn chờ phần còn lại)` : ''}.
            <div className="flex flex-wrap gap-1.5 mt-1.5"><button type="button" className="btn sm pri max-sm:min-h-11" id="pn-ask-back" onClick={() => { setAskC(false); const j = e.lines.findIndex(chua); if (j >= 0) setWant('pn-q-' + j); }}>Quay lại đếm</button>
              <button type="button" className="btn sm max-sm:min-h-11" data-testid="pn-ask-go" onClick={() => { setAskC(false); void ok(true); }}>Vẫn nhập {e.lines.length - nChua} dòng</button></div></div>}
          {err && <div className="alert bad" role="alert" data-testid="pn-err">{err}</div>}
        </div>
      </div>
      {ns != null && <SupNew name0={ns} onPick={pickSup} onClose={() => setNs(null)} />}
      {nw != null && <NewItemModal name0={nw} pur={{ qty: qq?.qty ?? 1, no: e.no ?? undefined }} onClose={() => setNw(null)} onAdded={(p, _a, x) => addNew(p, null, x)} onLoai={(p, k) => { setNw(null); addNew(p, k); }} />}
      {askP != null && ask && <Modal ce fit sheet size="sm" title={`Thêm loại ${vn(ask.p, ask.k)} · ${ask.p.name}`} onClose={() => { setAskP(null); setWant('pn-f'); }}
        footer={<><button className="btn" onClick={() => { setAskP(null); setWant('pn-f'); }}>Huỷ</button><button className="btn pri" id="ask-ok" onClick={askGo}>Thêm loại và nhập<K>Enter</K></button></>}>
        <label className="lbl" htmlFor="ask-p">Giá lẻ / {ask.p.saleUnit} (đ) *</label>
        <input id="ask-p" className="fld" autoFocus inputMode="numeric" autoComplete="off" value={askP} onChange={(x) => setAskP(liveMoney(x.target.value))} onKeyDown={(x) => { if (x.key === 'Enter') { x.preventDefault(); askGo(); } }} />
        <p className="text-[11.5px] text-muted mt-1 mb-0">Mọi loại phải có giá lẻ. Giá nhập gõ ở dòng phiếu như thường.</p>
      </Modal>}
      {pin && <PinModal msg={`Ngày HĐ ${dmy(e.invD)} lùi quá 7 ngày: cần Chủ duyệt`} onOk={(tok) => put({ dAppr: tok ?? 'mock' })} onClose={() => setPin(false)} />}
      {kd && <PrintModal d={{ type: 'Phiếu kiểm đếm', title: 'PHIẾU KIỂM ĐẾM', no: e.from ?? '', date: new Date().toLocaleDateString('vi-VN'), def: 'A5', opts: ['sub', 'sign', 'store'],
        parties: [['Nhà cung cấp', s?.name ?? '—'], ['Theo đơn mua', e.from ?? '—']],
        cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'Đặt' }, { k: 'dem', t: 'Đếm' }, { k: 'gc', t: 'Ghi chú' }],
        lines: e.lines.map((l) => ({ name: nameOf(l), sub: [byId(l.pid).spec, qcTxt(byId(l.pid), l.vid) && 'quy cách ' + qcTxt(byId(l.pid), l.vid)].filter(Boolean).join(' · '), q: `${String(l.ord ?? l.qty).replace('.', ',')} ${l.unit}${qcConv(byId(l.pid), l.vid, l.unit, l.ord ?? l.qty) ? ' (' + qcConv(byId(l.pid), l.vid, l.unit, l.ord ?? l.qty).slice(2) + ')' : ''}`, dem: '______', gc: '__________', l80: `Đặt ${String(l.ord ?? l.qty).replace('.', ',')} ${l.unit} · Đếm ______` })),
        notes: 'Đếm thật trên hàng nhận, ghi số đếm được; thiếu / dư / không giao ghi vào Ghi chú.', signs: ['Người giao hàng', 'Người đếm'] }} onClose={() => setKd(false)} onPrint={pos.toast} />}
    </Modal>
  );
}
