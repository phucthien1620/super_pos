/* PUR-02..07, 13, 14 · hộp Nhập hàng dùng chung: popup trên POS (POS-09) và trang Mua hàng (wireframe duyệt: docs/wireframes/_shared/pur.js).
   Bàn phím: NCC → Enter (để trống = mua lẻ) → ô thêm hàng (SL*tên) → Enter → SL → Enter → giá → Enter → về ô tìm; Ctrl+Enter nhập kho, Ctrl+S lưu tạm (KBD).
   DRF: tự lưu nháp mỗi thay đổi (nhiều nháp), mở hộp mà đang có nháp thì hỏi tiếp tục / lập mới. */
import { AlT } from '../ui/AlT';
import { kidTxt } from '../lib/combo';
import { barsOf, noOf } from '../lib/bars';
import { Ban, Camera, ChevronDown, ChevronUp, Plus, Printer, Save, Tag, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { byId, products } from '../data/mock';
import { dm } from '../lib/docs';
import { buOf, fmt, pkey, skuOf, stockOf, suOf, unitOf, unitsOf } from '../lib/pricing';
import {
  bought, calc, cheaper, dateChk, debtOf, discFromNet, dmy, incoming, isoOff, lastBuy, memOf, nameOf, newLine, odSwap, offIso, overdue, sup, supLab, supName, supTxt, termTxt, waitingOrders, docPN, type Draft, type Dt, type PLine, type Po, type PurState, type Sug,
} from '../lib/pur';
import { saveSug, SugBox, SugBtns, sugMsg, useSugCfg } from './SugBox';
import { NewItemModal } from '../pos/NewItemModal';
import { byRank, match, norm, qtyQ } from '../lib/search';
import { ApiErr } from '../lib/api';
import * as Drafts from '../lib/drafts';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { PrintModal } from '../ui/Print';
import { DraftPick } from '../ui/DraftPick';
import { usePos } from '../pos/usePos';
import { PinModal } from '../pos/Modals';
import { phoneHit, phoneText, who } from '../lib/party';
import { SupNew } from './SupNew';
import { vn, vSearch } from '../lib/variant';
import { addLoai, askLoai } from '../lib/merge';
import type { Product } from '../lib/types';
import { specToks } from '../lib/attr';
import { HelpBtn } from '../ui/Help';
import { after, ckOf } from '../lib/ck';
import { CkProgress } from './CkTab';

/* items từ Cần mua (SRC-09): có sẵn SL dự kiến (buy, đơn vị mua) + giá dự kiến của NCC đã chọn thì dùng luôn */
export type PurInit = { po?: string; no?: string; sid?: string; items?: { pid: string; vid: string | null; qty: number; buy?: number; price?: number; dT?: Dt; dV?: number }[]; fresh?: boolean; draft?: string };
type Res = Awaited<ReturnType<ReturnType<typeof usePos>['purConfirm']>>;
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const blank = (): Draft => ({ no: null, from: null, sid: null, inv: '', invD: today(), ph: 0, note: '', lines: [], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt', short: 'open' });
const ck = (dT: string, v: number) => (dT === '%' ? String(v).replace('.', ',') + '%' : fmt(v) + 'đ');

const snap = (e: Draft) => JSON.stringify(e.lines) + e.sid + !!e.noSup;
const dTitle = (S: PurState, e: Draft) => `${e.sid ? sup(S, e.sid)!.name : e.noSup ? supName(S, { sid: null, place: e.place }) : 'Chưa chọn NCC'} · ${e.lines.length} dòng`;

/* MH-7: nhận hàng NCC gửi nhà xe, cửa hàng trả cước khi lấy → phí xe/người khác điền sẵn = cước (máy chủ lập phiếu chi như cũ) */
const xeFee = (o?: Po) => (o?.xe?.cuocBy === 'ch' && o.xe.cuoc ? { fee: o.xe.cuoc, feeTo: 'other' as const } : {});
const xeOf = (S: PurState, e: Draft) => S.po.find((x) => x.no === (e.from ?? S.rc.find((y) => y.no === e.no)?.from))?.xe;

export function PurModal({ init = {}, onClose, onDone }: { init?: PurInit; onClose: () => void; onDone?: (no: string) => void }) {
  const plain = !init.po && !init.no && !init.items && !init.draft && !init.fresh;
  const [cur, setCur] = useState<PurInit | null>(() => (plain && Drafts.list('pn').length ? null : init));
  const [, tick] = useState(0);
  if (cur) return <PurEditor key={JSON.stringify(cur)} init={cur} onClose={onClose} onDone={onDone} />;
  /* DRF-04: đang có nháp thì hỏi tiếp tục (Enter = nháp mới nhất) hay lập mới (Esc) */
  const ds = Drafts.list<Draft>('pn');
  if (!ds.length) { setCur({ ...init, fresh: true }); return null; }
  return <DraftPick title={`Nhập hàng · có ${ds.length} phiếu nháp`} list={ds} id="pn-cont" testid="pn-pick" onClose={onClose}
    onPick={(id) => setCur({ draft: id })} onNew={() => setCur({ ...init, fresh: true })} /* MH-5: mở từ thẻ NCC → Lập mới vẫn chọn sẵn NCC */ onDel={(id) => { Drafts.del(id); tick((x) => x + 1); }} />;
}

function PurEditor({ init, onClose, onDone }: { init: PurInit; onClose: () => void; onDone?: (no: string) => void }) {
  const pos = usePos(), S = pos.pur, mgr = pos.role !== 'nv';
  /* Lát C · B7: nợ cũ = nợ NCC đến trước ngày HĐ (sổ máy chủ / sổ giả); late = có chứng từ từ ngày HĐ trở đi */
  const [old, setOld] = useState<number | null>(null), [late, setLate] = useState(false), [pin, setPin] = useState(false);
  const did = useRef<string | null>(init.draft ?? null);
  const [e, setE] = useState<Draft>(() => {
    const d = init0();
    return init.draft || !d.sid || d.vat !== undefined ? d : { ...d, ...memOf(sup(S, d.sid)) }; /* MH-9C5: NCC đã chọn sẵn → VAT + CK phiếu như lần trước */
  });
  function init0(): Draft {
    if (init.draft) { const d = Drafts.get<Draft>(init.draft); if (d) { pos.toast('Đã mở nháp: ' + d.title); return d.data; } }
    if (init.po) {
      const o = S.po.find((x) => x.no === init.po)!;
      return { ...blank(), ...xeFee(o), from: o.no, sid: o.sid, lines: o.lines.filter((l) => l.qty > l.rec).map((l) => ({ ...newLine(S, o.sid, l.pid, l.vid, l.unit, l.qty - l.rec), price: l.price, ord: l.qty - l.rec })) };
    }
    if (init.no) {
      const r = S.rc.find((x) => x.no === init.no)!;
      return { ...blank(), ...xeFee(S.po.find((x) => x.no === r.from)), no: r.no, sid: r.sid, inv: r.inv, lines: r.lines.map((l) => (l.price ? l : { ...newLine(S, r.sid, l.pid, l.vid, l.unit, l.qty), ord: l.ord })) };
    }
    if (init.items) { const sid = init.sid ?? null; return { ...blank(), sid, lines: init.items.map((x) => { const p = byId(x.pid), l = newLine(S, sid, x.pid, x.vid, buOf(p, x.vid), x.buy || Math.max(1, Math.ceil(x.qty / unitOf(p, p.buyUnit, x.vid).f)));
      return x.price ? { ...l, price: x.price, dT: x.dT ?? '%', dV: x.dV ?? 0 } : l; }) }; }
    return { ...blank(), sid: init.sid ?? null }; /* Lát C: nút Nhập hàng ở thẻ NCC → chọn sẵn NCC */
  }
  const [sq, setSq] = useState(''), [shi, setShi] = useState(0), [sArrow, setSArrow] = useState(false), [f, setF] = useState(''), [hi, setHi] = useState(0);
  const [only, setOnly] = useState(false), [pick, setPick] = useState<Record<string, boolean>>({});
  /* PUR-16 lớp phủ "Từng mua": mở/đóng, ô lọc riêng, lọc Nên nhập / Tất cả, sắp xếp; UX-08 ghi chú thu gọn */
  const [bo, setBo] = useState(false), [bq, setBq] = useState(''), [bf, setBf] = useState<'nen' | 'all' | null>(null), [bs, setBs] = useState<'new' | 'n' | 'st'>('new'), [noteOn, setNoteOn] = useState(false);
  const ball = useRef<HTMLInputElement>(null);
  const [res, setRes] = useState<Res | null>(null), [sug, setSug] = useState<Sug[]>([]), [prt, setPrt] = useState(false), [cfg, setCfg] = useSugCfg();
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
  const setLine = (i: number, x: Partial<PLine>) => put({ lines: e.lines.map((l, j) => (j === i ? { ...l, ...x } : l)) });
  const c = calc(e), s = sup(S, e.sid);
  const sups = S.sup.filter((x) => !sq.trim() || match(sq, supTxt(x, phoneText(x)))).slice(0, 6); /* MH-9C1: tìm theo mã số, tên, tên gợi nhớ, SĐT */
  const [ns, setNs] = useState<string | null>(null); /* Lát D · T-7: popup NCC mới (tên điền sẵn) */
  const [nw, setNw] = useState<string | null>(null); /* L5: hộp Hàng mới (như POS), lưu xong vào thẳng phiếu */
  const addNew = (p: Product, vid: string | null) => { const at = e.lines.length; put({ lines: [...e.lines, newLine(S, e.sid, p.id, vid, buOf(p, vid), qq?.qty ?? 1)] }); setF(''); setHi(0); setWant('pn-q-' + at); };
  /* SCH-02: "SL*tên" · PUR-13: hàng từng mua của NCC lên đầu (nhãn "từng mua"), công tắc chỉ hàng NCC này */
  const qq = qtyQ(f), fq = (qq ? qq.q : f).trim(), fqs = specToks(fq).join(' '); /* Hồ sơ v4 · T-1: "phi 21" = Ø21 */
  const was = new Set(e.sid ? bought(S, e.sid).map((b) => pkey(b.pid, b.vid)) : []);
  const hits0 = !fq ? [] : products.filter((p) => p.st !== 'luu').flatMap((p) => (p.variants
    ? Object.keys(p.variants.price).sort((a, b) => a.localeCompare(b, 'und', { numeric: true })).map((k) => ({ p, vid: k as string | null, nm: nameOf({ pid: p.id, vid: k }) }))
    : [{ p, vid: null as string | null, nm: p.name }]).filter((x) => match(fqs, `${x.nm} ${x.vid ? vSearch(p, x.vid) : ''} ${p.alias} ${p.spec} ${barsOf(p, x.vid).map((b) => b.c).join(' ')} ${noOf(p, x.vid)} ${skuOf(p, x.vid)}`)))
    .map((x) => ({ ...x, was: was.has(pkey(x.p.id, x.vid)) })).filter((x) => !only || !e.sid || x.was);
  /* PUR-13 hàng từng mua lên đầu, sau đó theo SCH-03 */
  const hits = byRank(fq, hits0, (x) => x.p.name, (x) => x.nm).sort((a, b) => +b.was - +a.was).slice(0, 8);
  /* G3: tên giống hàng nhiều loại (kết quả tìm chưa có đúng loại đó) → thêm thành loại (chưa có giá lẻ, Chủ / Người nhà) rồi nhập · loại có sẵn → nhập loại đó */
  const ask0 = fq ? askLoai(fq) : null, ask = ask0 && !hits.some((h) => h.p.id === ask0.p.id && h.vid === ask0.k) ? ask0 : null, askOk = !!ask && (ask.has || mgr);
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
  const noSup = () => { put({ sid: null, noSup: true }); setSq(''); setWant('pn-place'); };
  const newSup = () => setNs(sq.trim());
  /* có SL ("5*…") thì thêm luôn và về ô tìm (Chủ: nhảy vào ô giá để kiểm giá) */
  /* G3: loại mới cần giá lẻ (máy chủ bắt buộc mọi loại có giá lẻ, Hồ sơ v3) → popup nhỏ hỏi giá rồi nhập */
  const [askP, setAskP] = useState<string | null>(null);
  const askGo = () => { const v = +(askP ?? '').replace(/\D/g, ''); if (!(v > 0)) { pos.toast('Gõ giá lẻ > 0'); return; } setAskP(null); add(hits.length, v); };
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
  const ok = async () => {
    if (busy) return;
    if (!e.sid && !e.noSup) { pos.toast('Chọn nhà cung cấp hoặc "Không chọn NCC · mua lẻ"'); setWant('pn-sup'); return; }
    if (!e.lines.length || e.lines.some((l) => !(l.qty > 0))) { pos.toast('Phiếu chưa có hàng hoặc có dòng SL bằng 0'); return; }
    if (mgr && !e.noSup && e.pay > c.payable) { pos.toast('Trả ngay lớn hơn số phải trả'); return; }
    /* Lát C · C-2: ngày HĐ không sau hôm nay; lùi quá 7 ngày cần PIN Chủ (máy chủ kiểm lại) */
    const dc = mgr ? dateChk(e.invD, pos.role) : '';
    if (dc && !(dc === 'pin' && e.dAppr)) { if (dc === 'pin') setPin(true); else pos.toast(dc); setWant('pn-invd'); return; }
    setBusy(true); setErr('');
    try {
      if (!mgr) { const no = await pos.purSubmit(e, uid.current); Drafts.del(did.current); pos.toast(`${no} đã gửi · chờ Chủ/Người nhà nhập giá`); onDone?.(no); onClose(); return; }
      const r = await pos.purConfirm(e, uid.current); Drafts.del(did.current); setRes(r); setSug(r.sug); onDone?.(r.no);
    } catch (x) { setErr('Chưa lưu được phiếu nhập: ' + (x instanceof ApiErr ? x.message : String(x))); }
    finally { setBusy(false); }
  };
  /* DRF-02: lưu tạm chủ động (Ctrl+S) → đóng, giữ nháp */
  const later = () => { persist(e); pos.toast(`Đã lưu tạm: ${dTitle(S, e)} · mở lại khi bấm Nhập hàng`); onClose(); };

  if (res) {
    /* H2: SL tem = SL nhận (đơn vị nhỏ nhất) */
    const tem = e.lines.filter((l) => l.pid && l.qty > 0 && !('free' in l && l.free)).map((l) => `${l.pid}${l.vid ? ':' + l.vid : ''}*${Math.round(l.qty * unitOf(byId(l.pid), l.unit, l.vid).f)}`);
    /* MH-8C2: LƯU = áp / giữ / để sau từng dòng; đóng hộp chưa LƯU = mọi dòng để sau (giữ giá đang sửa dở) */
    const save = () => { pos.toast(sugMsg(saveSug(pos, sug, cfg))); onClose(); };
    const close = () => { if (sug.length) { saveSug(pos, sug.map((r) => ({ ...r, st: 'sau' as const })), cfg); pos.toast(`${sug.length} gợi ý giá bán vào Việc cần làm`); } onClose(); };
    return (
      <Modal size="xxl" title={'Đã nhập kho · ' + res.no} onClose={close}
        footer={<><button className="btn" onClick={() => setPrt(true)}><Printer />In phiếu nhập</button>
          {tem.length > 0 && <a className="btn" data-testid="pn-tem" href={`#/hang-hoa?kind=sp&tem=${encodeURIComponent(tem.join(','))}`} onClick={close} title="Mở hộp In tem ở Hàng hoá, SL tem = SL nhận"><Tag />In tem ({tem.length} hàng)</a>}
          {sug.length ? <><button className="btn" onClick={close}>Đóng (để sau)</button><SugBtns rows={sug} set={setSug} cfg={cfg} onSave={save} /></> : <button className="btn pri xl" onClick={onClose}>XONG</button>}</>}>
        <div className="rounded-lg border border-line bg-surface-2 p-2.5" data-testid="pn-done">
          <b>{res.sup}</b> · {res.n} dòng đã cộng kho · phải trả <b className="num">{fmt(res.payable)}đ</b> · trả ngay {fmt(res.pay)}đ
          {res.payable > res.pay && <> · <b>ghi nợ NCC {fmt(res.payable - res.pay)}đ</b></>}. Giá vốn và giá nhập gần nhất đã cập nhật.
          {e.sid && <div data-testid="pn-done-debt">Công nợ {res.sup}: <b className="num">{fmt(res.d0)} → {fmt(res.d1)}đ</b></div>}
          {res.cds.length > 0 && <div>Chuyển sang vốn cố định: {res.cds.join(', ')}</div>}
          {res.holds.map((h) => <div key={h}>▸ {h}</div>)}
        </div>
        {sug.length > 0 && <>
          <h3 className="text-[13px] font-semibold mt-3 mb-1">Gợi ý giá bán mới · giá vốn lệch hơn 5% hoặc hàng chưa có giá bán</h3>
          <p className="text-[11.5px] text-muted m-0 mb-1.5">Mỗi dòng: <b>Áp</b> · <b>Giữ giá cũ</b>; sửa giá = Áp; chưa chọn = <b>Để sau</b> (vào Việc cần làm). Giá lẻ giữ biên lãi cũ rồi làm tròn.</p>
          <SugBox rows={sug} set={setSug} cfg={cfg} setCfg={setCfg} />
        </>}
        {prt && <PrintModal d={docPN(pos.pur, res.no, old ?? undefined)} onClose={() => setPrt(false)} onPrint={pos.toast} />}
      </Modal>
    );
  }

  const hasOrd = e.lines.some((l) => l.ord != null), short = e.lines.some((l) => l.ord != null && l.qty < l.ord);
  const owe = e.noSup ? 0 : Math.max(0, c.payable - e.pay), d0 = s ? debtOf(S, s.id) : 0, d1 = d0 + owe;
  const dc = mgr ? dateChk(e.invD, pos.role) : '', io = isoOff(e.invD) ?? 0;
  return (
    <Modal size="xxl" title={<>Nhập hàng · {e.no ?? 'phiếu mới'}{e.from && <span className="tag ml-1.5">từ {e.from}</span>}<span className="ml-2 font-normal text-[11.5px] text-muted max-sm:hidden">{e.no ? '' : 'tự lưu nháp · Ctrl+S lưu tạm · '}Ctrl+Enter {mgr ? 'nhập kho' : 'gửi'}</span> <HelpBtn id="pur" /></>}
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button>
        {!e.no && <button className="btn" data-save title="Lưu tạm thành nháp rồi đóng (Ctrl+S)" disabled={!e.sid && !e.noSup && !e.lines.length} onClick={later}><Save />Lưu tạm</button>}
        <button className="btn pri xl flex-1 sm:flex-none" disabled={!e.lines.length || busy} aria-busy={busy} onClick={ok} data-testid="pn-ok">{busy ? 'ĐANG LƯU…' : mgr ? `XÁC NHẬN NHẬP KHO · ${fmt(c.payable)}đ` : `GỬI CHỜ NHẬP GIÁ (${e.lines.length} dòng)`}</button></>}>
      {/* UX-08 ít cuộn: màn rộng 2 cột, trái = NCC + ô thêm hàng + bảng dòng (chỉ bảng cuộn), phải = tổng tiền + công nợ + ghi chú */}
      <div onKeyDown={(ev) => {
        if (ev.key === 'Escape' && bo) { ev.preventDefault(); ev.stopPropagation(); openBo(false); return; } /* Esc đóng lớp phủ trước hộp */
        if (ev.key === 'Enter' && ev.ctrlKey) { ev.preventDefault(); ok(); }
      }} className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:h-full lg:min-h-0" data-testid="pn-body">
        <div className="flex flex-col gap-2 min-w-0 lg:min-h-0" data-testid="pn-left">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_1fr_140px_auto] items-end">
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
            <div><label className="lbl" htmlFor="pn-inv">Số hoá đơn NCC</label><input id="pn-inv" className="fld" placeholder="VD 0001234" value={e.inv} onChange={(x) => put({ inv: x.target.value })} /></div>
            <div><label className="lbl" htmlFor="pn-invd">Ngày HĐ của NCC <span className="font-normal text-muted">(tính nợ, hạn trả)</span></label>
              <input id="pn-invd" type="date" className="fld" max={offIso(0)} value={e.invD} onChange={(x) => put({ invD: x.target.value, dAppr: undefined })} />
              {dc === 'pin' ? <div className="text-[11.5px] mt-0.5" data-testid="pn-dpin">Lùi quá 7 ngày: cần PIN Chủ {e.dAppr ? <b>✔ đã duyệt</b> : <button className="btn sm" onClick={() => setPin(true)}>Nhập PIN Chủ</button>}</div>
                : dc && <div className="text-[11.5px] text-danger font-semibold mt-0.5" data-testid="pn-derr">{dc}</div>}</div>
            <button className="btn" onClick={() => (e.ph < 3 ? put({ ph: e.ph + 1 }) : pos.toast('Tối đa 3 ảnh'))} title="Chụp/tải ảnh hoá đơn NCC"><Camera />Ảnh HĐ {e.ph}/3</button>
          </div>

          {/* PUR-16: ô thêm hàng + nút "Từng mua (n)"; danh sách là lớp phủ, không đẩy bảng */}
          <div className="relative">
            <div className="flex flex-wrap items-center gap-1.5">
              <input id="pn-f" className="fld flex-[1_1_240px] min-w-0" autoComplete="off" aria-label="Thêm hàng" placeholder={`Thêm hàng: gõ tên / mã SP / mã vạch hoặc quét · 5*tên = SL 5 · Enter thêm → SL → Enter${mgr ? ' → giá → Enter' : ''}`}
                value={f} onChange={(x) => { setF(x.target.value); setHi(0); setBo(false); }}
                onKeyDown={(ev) => { if (ev.key === 'Escape' && f) { ev.stopPropagation(); setF(''); return; } listKey(ev, hits.length + (askOk ? 1 : 0), hi, setHi, () => add(hi)); }} />
              {bl.length > 0 && <button id="pn-bo" className={`btn ${bo ? 'pri' : ''}`} data-k="t" aria-expanded={bo} title="Hàng từng mua của NCC này (Alt+T)" onClick={() => openBo(!bo)}>Từng mua ({bl.length}){bo ? <ChevronUp /> : <ChevronDown />}</button>}
              {s && <label className="flex items-center gap-1.5 text-[11.5px] text-muted whitespace-nowrap"><input id="pn-only" type="checkbox" checked={only} onChange={(x) => setOnly(x.target.checked)} />Chỉ hàng NCC này</label>}
            </div>
            {f.trim() && <div className="absolute left-0 right-0 top-full z-20 bg-surface shadow-[var(--sh-lg)] border border-line rounded-b-lg max-h-[min(420px,60vh)] overflow-auto" role="listbox" aria-label="Kết quả tìm hàng" data-testid="pn-hits">
              {hits.map((x, i) => { const inc = incoming(S, x.p.id, x.vid), lb = lastBuy(S, e.sid, x.p.id, x.vid, buOf(x.p, x.vid)), has = e.lines.some((l) => l.pid === x.p.id && l.vid === x.vid); return (
                <button key={pkey(x.p.id, x.vid)} role="option" aria-selected={i === hi} onMouseDown={(ev) => ev.preventDefault()} onClick={() => add(i)}
                  className={`flex w-full items-center gap-2 px-2 py-1.5 text-left cursor-pointer hover:bg-surface-2 ${i === hi ? 'bg-primary/10' : ''}`}>
                  <span className="flex-1 min-w-0">{x.was && <span className="tag mr-1">từng mua</span>}<b>{x.nm}</b> <span className="text-[11.5px] text-muted"><span className="num">{skuOf(x.p, x.vid)}</span> · {x.p.spec} · tồn {stockOf(x.p, x.vid)}{inc && ` · đang về ${inc.q} (${inc.po.no})`}{has && <b> · đã có trong phiếu</b>}</span></span>
                  {mgr ? <b className="num">{fmt(lb.price)}đ/{buOf(x.p, x.vid)}</b> : <span className="text-[11.5px] text-muted">mua theo {buOf(x.p, x.vid)}</span>}
                </button>); })}
              {ask && <button role="option" aria-selected={hi === hits.length} id="pn-ask" data-testid="nw-ask" onMouseDown={(ev) => ev.preventDefault()} onClick={() => add(hits.length)} disabled={!askOk}
                className={`flex w-full items-center gap-2 px-2 py-1.5 text-left cursor-pointer border-t border-line disabled:cursor-default ${hi === hits.length ? 'bg-primary/10' : 'hover:bg-surface-2'}`}>
                <span className="flex-1 min-w-0">{ask.has ? <>Nhập loại có sẵn <b>{ask.p.name} {vn(ask.p, ask.k)}</b> (tồn {ask.p.variants!.stock[ask.k] ?? 0})</>
                  : <>Thêm thành loại <b>{vn(ask.p, ask.k)}</b> của <b>{ask.p.name}</b> và nhập{!askOk && <span className="text-[11.5px] text-muted"> · nhờ Chủ / Người nhà</span>}</>}</span>
                {askOk && hi === hits.length && <span className="text-[11.5px] text-muted">Enter</span>}</button>}
              {!hits.length && <div className="flex items-center gap-2 px-2 py-1.5">Không có hàng khớp "{fq}"<span className="flex-1" /><button className="btn add sm" id="pn-new" onClick={() => setNw(fq)}>+ Tạo hàng mới</button></div>}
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
                  <button className="btn sm" onClick={() => openBo(false)}>Đóng · Esc</button>
                </div>
                {!bv.length && <div className="px-2 py-2 text-muted">Không có hàng khớp{bF === 'nen' && <> · <button className="btn sm" onClick={() => setBf('all')}>xem tất cả</button></>}</div>}
                {bv.map((b) => { const p = byId(b.pid), st = stockOf(p, b.vid); return (
                  <label key={bk(b)} className="flex items-center gap-2 px-2 py-1.5 border-b border-line cursor-pointer hover:bg-surface-2">
                    <input type="checkbox" aria-label={'Chọn ' + nameOf(b)} checked={!!pick[bk(b)]} onChange={(x) => setPick({ ...pick, [bk(b)]: x.target.checked })} />
                    <span className="flex-1 min-w-0"><b>{nameOf(b)}</b> <span className="text-[11.5px] text-muted"><span className="num">{skuOf(p, b.vid)}</span> · {b.qty} {b.unit}{mgr && ` × ${fmt(b.price)}${b.dV ? ' CK ' + ck(b.dT, b.dV) : ''}`} · {b.d} · {b.n} lần · tồn {st}</span>
                      {needOf(b) ? <span className="tag inf ml-1">trong Cần mua</span> : low(b) && <span className="tag warn ml-1">sắp hết</span>}</span>
                  </label>); })}
              </div>
            )}
          </div>

          <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-auto" data-testid="pn-tw"><table className="w-full text-[12.5px] border-collapse min-w-[760px] [&_th]:px-1 [&_td]:px-1" data-testid="pn-table">
            <thead className="sticky top-0 bg-surface z-10"><tr className="text-left text-[11.5px] text-muted border-b border-line">
              <th className="py-1.5 font-medium w-8">#</th><th className="font-medium">Hàng</th><th className="font-medium">ĐV</th>{hasOrd && <th className="font-medium text-right">Đặt</th>}<th className="font-medium text-right">SL nhận</th>
              {mgr ? <><th className="font-medium text-right">Đơn giá NCC</th><th className="font-medium text-right">CK dòng</th><th className="font-medium text-right">Giá sau CK</th><th className="font-medium text-right">Thành tiền</th>
                {e.vat?.m === 'dong' && <th className="font-medium text-right">VAT %</th>}
                <th className="font-medium text-right" title="Giá sau CK dòng − phần CK tổng đơn + phần phí chia cho dòng + VAT · dùng làm giá vốn, giá nhập gần nhất (PUR-17 · MH-9C4)">Giá nhập thực</th><th className="font-medium" title="Giá vốn theo đơn vị bán">Vốn cũ → mới</th></>
                : hasOrd && <th className="font-medium text-right">Thiếu</th>}
            </tr></thead>
            <tbody>
              {!e.lines.length && <tr><td colSpan={11} className="py-6 text-center text-muted">Chưa có hàng. Gõ vào ô trên hoặc quét mã vạch
                {S.need.length > 0 && <> · <button className="btn sm" onClick={() => put({ lines: S.need.map((x) => { const p = byId(x.pid); return newLine(S, e.sid, x.pid, x.vid, buOf(p, x.vid), Math.max(1, Math.ceil(x.qty / unitOf(p, buOf(p, x.vid), x.vid).f))); }) })}>nạp {S.need.length} hàng "Cần mua"</button></>}</td></tr>}
              {e.lines.map((l, i) => {
                const p = byId(l.pid), r = c.rows[i], lb = lastBuy(S, e.sid, l.pid, l.vid, l.unit), fs = unitOf(p, suOf(p, l.vid), l.vid).f, pct = Math.round(r.chg * 1000) / 10, dd = Math.round(r.realUnit - r.net);
                return (
                  <tr key={pkey(l.pid, l.vid) + l.unit} className="border-b border-line align-top">
                    <td className="py-1 text-center">{i + 1}<button className="btn ghost ib sm block mx-auto" aria-label={'Bỏ dòng ' + nameOf(l)} title="Bỏ dòng" onClick={() => put({ lines: e.lines.filter((_, j) => j !== i) })}><X /></button></td>
                    <td className="py-1.5 min-w-[170px]"><b>{nameOf(l)}<AlT pid={l.pid} vid={l.vid} /></b><div className="text-[11px] text-muted"><span className="num">{skuOf(p, l.vid)}</span> · tồn {stockOf(p, l.vid)} {p.units[0].n}</div>
                      {/* MH-9C5: nguồn giá ghi rõ: NCC này lần trước (giá + CK dòng của đúng NCC) hay giá nhập cuối của NCC khác */}
                      {mgr && <div className="text-[11px] text-muted" data-testid="pn-src">{'other' in lb && lb.other ? `giá nhập cuối · NCC khác (${lb.other})` : e.sid ? 'NCC này lần trước' : 'lần trước'}: {fmt(lb.price)}{lb.dV ? ' · CK ' + ck(lb.dT, lb.dV) : ''}{lb.d ? ' · ' + lb.d : ''}</div>}
                      {p.cb && <div className="flex flex-wrap items-center gap-1 mt-0.5" data-testid="pn-cb">{/* HH-5a: combo NCC → nhập dạng bộ / rã lẻ khi nhập (bộ bán kèm luôn rã lẻ) */}
                        <span className="tag">Combo</span>
                        <select className="fld !h-7 !w-auto text-[12px]" aria-label={'Cách nhập ' + nameOf(l)} disabled={!p.cb.pack} value={!p.cb.pack || l.ra ? 'ra' : 'bo'} onChange={(x) => setLine(i, { ra: x.target.value === 'ra' })}>
                          <option value="bo">Nhập dạng bộ</option><option value="ra">Rã lẻ khi nhập</option></select>
                        {(!p.cb.pack || l.ra) && <span className="text-[11px] text-muted">vào kho: {p.cb.items.map((k) => kidTxt(k, l.qty * unitOf(p, l.unit, l.vid).f)).join(' · ')}</span>}</div>}
                      {waitingOrders(pos.docs, l.pid, l.vid).map((w) => <span key={w.no} className="tag inf mt-0.5">giữ cho {w.no}: {w.q} {p.units[0].n}</span>)}
                      {mgr && !l.price && <div className="flex flex-wrap items-center gap-1 mt-0.5"><span className="tag">giá 0 = hàng tặng</span>
                        {/* MH-5: ghi chương trình KM của NCC (gợi ý) hoặc ghi chú tự do */}
                        <input className="fld !h-7 !w-[200px] max-w-full text-[12px]" list="pn-kml" data-testid="pn-km" aria-label={'Chương trình khuyến mại ' + nameOf(l)} placeholder="KM: chương trình / VD mua 10 tặng 1" value={l.km ?? ''} onChange={(x) => setLine(i, { km: x.target.value })} /></div>}
                      {(() => { const ch = mgr && e.sid && cheaper(S, e.sid, l.pid, l.vid, l.unit, r.net); return ch && <div className="text-[11px] text-warning mt-0.5" data-testid="pn-cheaper">{ch.name} {fmt(ch.net)} · {ch.d} (rẻ hơn {ch.pct}%)</div>; })()}</td>
                    <td className="py-1"><select className="fld !h-7 !w-auto max-w-[84px]" aria-label={'Đơn vị ' + nameOf(l)} value={l.unit}
                      onChange={(x) => { const b = lastBuy(S, e.sid, l.pid, l.vid, x.target.value); setLine(i, { unit: x.target.value, price: b.price, pE: false }); }}>
                      {unitsOf(p, l.vid).map((u) => <option key={u.n} value={u.n}>{u.n}{u.n === buOf(p, l.vid) ? ' ★' : ''}</option>)}</select>
                      {unitOf(p, l.unit, l.vid).f !== 1 && <div className="text-[11px] text-muted">= {String(unitOf(p, l.unit, l.vid).f).replace('.', ',')} {p.units[0].n}</div>}</td>
                    {hasOrd && <td className="py-1.5 text-right num">{l.ord ?? '—'}</td>}
                    <td className="py-1 text-right"><NumInput id={'pn-q-' + i} className="fld !h-7 !w-14 text-right num font-bold" aria-label={'SL nhận ' + nameOf(l)} value={l.qty}
                      live={(v) => setLine(i, { qty: v ?? 0 })} onCommit={(v) => setLine(i, { qty: v ?? 0 })} onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) setWant(mgr ? 'pn-p-' + i : 'pn-f'); }} /></td>
                    {mgr ? <>
                      <td className="py-1 text-right"><NumInput money id={'pn-p-' + i} className="fld !h-7 !w-[86px] text-right num" aria-label={'Đơn giá NCC ' + nameOf(l)} value={l.price}
                        live={(v) => setLine(i, { price: v ?? 0, pE: true })} onCommit={(v) => setLine(i, { price: v ?? 0, pE: true })} onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) setWant('pn-f'); }} /></td>
                      <td className="py-1 text-right whitespace-nowrap"><NumInput money={l.dT === 'đ'} id={'pn-d-' + i} className="fld !h-7 !w-12 text-right num" aria-label={'CK dòng ' + nameOf(l)} value={l.dV}
                        live={(v) => setLine(i, { dV: l.dT === '%' ? Math.min(100, v ?? 0) : v ?? 0, pE: true })} onCommit={(v) => setLine(i, { dV: v ?? 0, pE: true })} onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) setWant('pn-f'); }} />
                        <button className="btn sm ml-0.5 !w-7 !px-0" title="Đổi % / đ" aria-label={'Đổi kiểu CK dòng ' + (i + 1)} onClick={() => setLine(i, { dT: l.dT === '%' ? 'đ' : '%', dV: discFromNet({ price: l.price, dT: l.dT === '%' ? 'đ' : '%' }, r.net) })}>{l.dT}</button></td>
                      <td className="py-1 text-right"><NumInput money id={'pn-n-' + i} className="fld !h-7 !w-[86px] text-right num font-bold" aria-label={'Giá sau CK ' + nameOf(l)} value={r.net}
                        live={(v) => setLine(i, { dV: discFromNet(l, v ?? 0), pE: true })} onCommit={(v) => setLine(i, { dV: discFromNet(l, v ?? 0), pE: true })} onKeyDown={(ev) => { if (ev.key === 'Enter' && !ev.ctrlKey) setWant('pn-f'); }} /></td>
                      <td className="py-1.5 text-right num" data-testid={'pn-amt-' + i}>{fmt(r.amt)}</td>
                      {e.vat?.m === 'dong' && <td className="py-1 text-right"><NumInput id={'pn-vr-' + i} className="fld !h-7 !w-12 text-right num" aria-label={'VAT % ' + nameOf(l)} value={l.vr ?? 0}
                        live={(v) => setLine(i, { vr: Math.min(100, v ?? 0) })} onCommit={(v) => setLine(i, { vr: Math.min(100, v ?? 0) })} /></td>}
                      {/* PUR-17 giá nhập thực: rê chuột xem cách chia */}
                      <td className="py-1.5 text-right num" data-testid={'pn-real-' + i} title={`Giá sau CK ${fmt(r.net)}${r.odU ? ' − CK tổng ' + fmt(r.odU) : ''}${r.feeU ? ' + phí ' + fmt(r.feeU) : ''}${r.vatU ? ' + VAT ' + fmt(r.vatU) : ''} = ${fmt(r.realUnit)}`}>
                        <b>{fmt(r.realUnit)}</b><div className="text-[11px] text-muted">{dd ? <>{r.odU ? <div>−{fmt(r.odU)} CK tổng</div> : null}{r.feeU ? <div>+{fmt(r.feeU)} phí</div> : null}{r.vatU ? <div>+{fmt(r.vatU)} VAT</div> : null}</> : '= giá sau CK'}</div></td>
                      {/* PUR-18: CĐ ghi đè; BQ xem vốn gợi ý, chuyển CĐ ngay trên dòng */}
                      <td className="py-1 text-[11.5px]" data-testid={'pn-cost-' + i}>
                        <span className="whitespace-nowrap"><input type="checkbox" className="align-middle" aria-label={'Cập nhật giá vốn ' + nameOf(l)} title="Cập nhật giá vốn" checked={l.upd} onChange={(x) => setLine(i, { upd: x.target.checked })} />{' '}
                          <span className="num">{fmt(r.old * fs)} → <b>{fmt(r.neu * fs)}</b></span></span>{l.upd && !!r.old && <span className={`tag ml-1 ${Math.abs(r.chg) > 0.05 ? 'warn' : ''}`}>{pct > 0 ? '+' : ''}{String(pct).replace('.', ',')}%</span>}
                        <div className="text-muted">{!r.bq ? <><b>CĐ</b> · ghi đè</> : l.cd ? <><b>BQ → CĐ</b> khi lưu</> : <><b>BQ</b> · gợi ý</>}
                          {r.bq && l.upd && l.price > 0 && <button className="btn sm ml-1" data-testid={'pn-cd-' + i} onClick={() => setLine(i, { cd: !l.cd })}>{l.cd ? 'Bỏ, giữ BQ' : '→ CĐ ' + fmt(r.realBase * fs)}</button>}</div></td>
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
              <div className="flex items-center gap-1"><span className="flex-1">Phí vận chuyển</span>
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
              <div className="flex flex-wrap items-center gap-1 text-[11.5px] text-muted">Trả phí cho
                {(['other', 'ncc'] as const).map((k) => <button key={k} className={`btn sm ${e.feeTo === k ? 'pri' : ''}`} aria-pressed={e.feeTo === k} onClick={() => put({ feeTo: k })}>{k === 'other' ? 'xe/người khác' : 'NCC (trên HĐ)'}</button>)}
                <span>· phân bổ</span>{(['value', 'qty'] as const).map((k) => <button key={k} className={`btn sm ${e.feeBy === k ? 'pri' : ''}`} aria-pressed={e.feeBy === k} onClick={() => put({ feeBy: k })}>{k === 'value' ? 'giá trị' : 'SL'}</button>)}</div>
              <div className="flex justify-between items-baseline border-t border-line pt-1.5"><b>{e.noSup ? 'PHẢI TRẢ (mua lẻ)' : 'PHẢI TRẢ NCC'}</b><b className="num text-[20px]" data-testid="pn-payable">{fmt(c.payable)}đ</b></div>
              <div className="flex flex-wrap items-center gap-1"><span className="flex-1 whitespace-nowrap">Trả ngay</span>
                {e.noSup ? <span className="num font-bold" data-testid="pn-pay-fixed">{fmt(c.payable)} <span className="text-[11px] text-muted font-normal">(mua lẻ: trả đủ)</span></span>
                  : <NumInput money id="pn-pay" className="fld !h-7 !w-28 text-right num" aria-label="Trả ngay" value={e.pay} live={(v) => put({ pay: v ?? 0 })} onCommit={(v) => put({ pay: v ?? 0 })} />}
                <select className="fld !h-7 !w-auto" aria-label="Hình thức trả" value={e.payM} onChange={(x) => put({ payM: x.target.value as Draft['payM'] })}><option>Tiền mặt</option><option>Chuyển khoản</option></select>
                {!e.noSup && <button className="btn sm" data-k="d" onClick={() => put({ pay: c.payable })}>Trả đủ</button>}</div>
              {!s && <div className="flex justify-between"><span>Không ghi nợ</span><b className="num">0</b></div>}
            </div>
          )}
          {/* MH-5: chương trình CK của NCC đang chọn: đã nhập trong kỳ → sau phiếu này · mốc kế · còn thiếu */}
          {mgr && s && ckOf(S, s.id).length > 0 && <div className="rounded-lg border border-line p-2.5 flex flex-col gap-1 text-[12.5px]" data-testid="pn-ck"><b>Chiết khấu kỳ · {s.name}</b>
            {ckOf(S, s.id).map((p) => { const a = after(p, e, c); return <div key={p.id}><b className="text-[12px]">{p.name}</b><CkProgress p={p} e={a} now={a.now} /></div>; })}
            <datalist id="pn-kml">{ckOf(S, s.id).map((p) => <option key={p.id} value={p.name} />)}<option value="Mua 10 tặng 1" /></datalist></div>}
          {/* PUR-19 công nợ NCC trước → sau phiếu này */}
          {mgr && s && (
            <div className="rounded-lg border border-line p-2.5 flex flex-col gap-1 text-[12.5px]" data-testid="pn-debt">
              {/* Lát C · B7: Nợ cũ (đến trước ngày HĐ) + Phát sinh = Nợ sau HĐ — khớp sổ của NCC; dưới là nợ hiện tại sau phiếu */}
              <b>Công nợ {s.name} · theo ngày HĐ {dmy(e.invD)}</b>
              <div className="flex justify-between"><span>Nợ cũ <span className="text-muted">(đến trước {dmy(e.invD)})</span></span><b className="num" data-testid="pn-old">{old == null ? '…' : fmt(old)}</b></div>
              <div className="flex justify-between"><span>+ Phát sinh (phiếu này)</span><b className="num">{fmt(c.payable)}</b></div>
              <div className="flex justify-between items-baseline border-t border-line pt-1"><b>= Nợ sau HĐ</b><b className="num" data-testid="pn-after">{old == null ? '…' : fmt(old + c.payable)}</b></div>
              {late && <div className="text-[11.5px] text-muted" data-testid="pn-late">Có chứng từ sau ngày HĐ này: nợ hiện tại khác "Nợ sau HĐ".</div>}
              <div className="flex justify-between"><span>− Trả ngay</span><b className="num">{fmt(e.pay)}</b></div>
              <div className="flex justify-between items-baseline border-t border-dashed border-line pt-1"><span>Nợ hiện tại sau phiếu</span><b className="num text-[16px]" data-testid="pn-d1">{fmt(d1)}đ</b></div>
              <div className="text-[11.5px] text-muted">{overdue(S, s.id) ? <b className="text-danger">{overdue(S, s.id)} phiếu quá hạn</b> : 'Không phiếu quá hạn'}{owe > 0 && (s.nodue ? ' · NCC không tính hạn' : ` · phiếu này hạn ${dm(io + s.term)} (${s.term} ngày từ ngày HĐ)`)}{s.lim ? ` · hạn mức ${fmt(s.lim)}` : ''}</div>
              {!!s.lim && d1 > s.lim && <div className="alert bad" data-testid="pn-over">Vượt hạn mức nợ NCC {fmt(d1 - s.lim)}đ</div>}
            </div>
          )}
          {e.note || noteOn ? <div><label className="lbl" htmlFor="pn-note">Ghi chú phiếu</label><input id="pn-note" className="fld" placeholder="VD hàng giao thiếu 1 thùng, NCC hẹn bù" value={e.note} onChange={(x) => put({ note: x.target.value })} /></div>
            : <button className="btn sm ghost self-start" onClick={() => { setNoteOn(true); setWant('pn-note'); }}><Plus />Ghi chú phiếu</button>}
          {short && <div className="alert warn" role="radiogroup" aria-label="Phần thiếu"><div>Nhận thiếu so với {e.from}:{' '}
            {(['open', 'close'] as const).map((k) => <label key={k} className="inline-flex items-center gap-1 mr-2"><input type="radio" checked={e.short === k} onChange={() => put({ short: k })} />{k === 'open' ? 'giữ đơn mua chờ đợt sau' : 'đóng đơn mua'}</label>)}</div></div>}
          {!mgr && <div className="costbox">Bạn chỉ kiểm đếm số lượng (PUR-10). Phiếu gửi Chủ/Người nhà nhập giá rồi mới cộng kho.</div>}
          {err && <div className="alert bad" role="alert" data-testid="pn-err">{err}</div>}
        </div>
      </div>
      {ns != null && <SupNew name0={ns} onPick={pickSup} onClose={() => setNs(null)} />}
      {nw != null && <NewItemModal name0={nw} onClose={() => setNw(null)} onAdded={(p) => { setNw(null); addNew(p, null); }} onLoai={(p, k) => { setNw(null); addNew(p, k); }} />}
      {askP != null && ask && <Modal size="sm" title={`Thêm loại ${vn(ask.p, ask.k)} · ${ask.p.name}`} onClose={() => { setAskP(null); setWant('pn-f'); }}
        footer={<><button className="btn" onClick={() => { setAskP(null); setWant('pn-f'); }}>Huỷ</button><button className="btn pri" id="ask-ok" onClick={askGo}>Thêm loại và nhập · Enter</button></>}>
        <label className="lbl" htmlFor="ask-p">Giá lẻ / {ask.p.saleUnit} (đ) *</label>
        <input id="ask-p" className="fld" autoFocus inputMode="numeric" autoComplete="off" value={askP} onChange={(x) => setAskP(x.target.value)} onKeyDown={(x) => { if (x.key === 'Enter') { x.preventDefault(); askGo(); } }} />
        <p className="text-[11.5px] text-muted mt-1 mb-0">Mọi loại phải có giá lẻ. Giá nhập gõ ở dòng phiếu như thường.</p>
      </Modal>}
      {pin && <PinModal msg={`Ngày HĐ ${dmy(e.invD)} lùi quá 7 ngày: cần Chủ duyệt`} onOk={(tok) => put({ dAppr: tok ?? 'mock' })} onClose={() => setPin(false)} />}
    </Modal>
  );
}
