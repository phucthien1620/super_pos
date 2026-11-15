/* Module Mua hàng (MOD-01 #3, wireframe duyệt: docs/wireframes/nhap-hang.html): phiếu nhập, đơn mua NCC, cần mua, công nợ NCC, trả NCC */
import { DateRange, inMr, mrTxt, useMr } from '../ui/DateRange';
import { PhoneBar, type PTag } from '../ui/PhoneBar';
import { useMq } from '../ui/useMq';
import { ArrowLeft, ClipboardCopy, HandCoins, Menu, PackagePlus, Printer, ShoppingCart, SlidersHorizontal, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { store } from '../data/mock';
import { dm } from '../lib/docs';
import { fmt } from '../lib/pricing';
import { dateChk, debtOf, dmy, docDM, docPC, docPN, docTN, nameOf, offIso, payMemo, payRows, poOpen, sup, supLab, supName, tnSt, type Draft, type PayAl, type Tn } from '../lib/pur';
import { DcnModal } from './DcnModal';
import { TNS, TnChip, TnDetail, TnGomModal, tnOpen } from './TnParts';
import { XeChip, XeModal } from './PoXe';
import * as Drafts from '../lib/drafts';
import { match } from '../lib/search';
import { Drawer } from '../pos/TopBar';
import { saveSug, SugBox, SugBtns, sugMsg, useSugCfg } from './SugBox';
import { usePos } from '../pos/usePos';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { PrintModal, type PrintDoc } from '../ui/Print';
import { NeedTab } from './NeedTab';
import { SupTab } from './SupTab';
import { PinModal } from '../pos/Modals';
import { PurModal, type PurInit } from './PurModal';
import { usePageKeys, KeysBtn } from '../ui/Keys';
import { ApiErr, MOCK } from '../lib/api';
import { XlBtn, XlExport, type XlCfg } from '../sys/XlMenu';
import { HelpBtn } from '../ui/Help';

const msg = (x: unknown) => (x instanceof ApiErr || x instanceof Error ? x.message : String(x));

type Tab = 'pn' | 'dm' | 'need' | 'debt' | 'tn';
/* BC-1C2: chữ nhãn lọc đang bật (điện thoại) */
const FL: Record<string, string> = Object.fromEntries([['wait', 'Chờ nhập giá'], ['owe', 'Còn nợ'], ['draft', 'Nháp'], ...TNS]);
const TABS: [Tab, string][] = [['pn', 'Phiếu nhập'], ['dm', 'Đơn mua NCC'], ['need', 'Cần mua'], ['debt', 'Nhà cung cấp'], ['tn', 'Trả NCC']]; /* Lát C: Công nợ NCC → Nhà cung cấp (hồ sơ · công nợ · sổ nợ) */
const busy = (st: string) => /Chờ|Đã gửi|xác nhận|Nhận một phần|nhà xe/.test(st);
const St = ({ st }: { st: string }) => <span className={`tag ${busy(st) ? 'warn' : st.startsWith('Hoàn tất') || st === 'Đã nhập' ? 'ok' : st === 'Đã huỷ' ? 'bad' : ''}`}>{st}</span>;
const Th = ({ children, r }: { children?: React.ReactNode; r?: boolean }) => <th className={`py-1.5 px-1.5 font-medium text-[11.5px] text-muted ${r ? 'text-right' : 'text-left'}`}>{children}</th>;
const Td = ({ children, r, b }: { children?: React.ReactNode; r?: boolean; b?: boolean }) => <td className={`py-1.5 px-1.5 ${r ? 'text-right num' : ''} ${b ? 'font-bold' : ''}`}>{children}</td>;
const KV = ({ k, children }: { k: string; children: React.ReactNode }) => <><div className="text-muted">{k}</div><div className="min-w-0">{children}</div></>;

export function PurPage() {
  const pos = usePos(), S = pos.pur, mgr = pos.role !== 'nv';
  const [tab, setTab] = useState<Tab>(() => (/[?&](?:ck|ncc)=/.test(location.hash) ? 'debt' : /[?&]need=1/.test(location.hash) ? 'need' : 'pn')) /* R1: Báo cáo › Dưới tối thiểu → Cần mua */ /* MH-5: từ Việc cần làm → NCC › Chiết khấu kỳ */, [q, setQ] = useState(''), [f, setF] = useState('all');
  const [sel, setSel] = useState<string | null>(null), [det, setDet] = useState(false), [drawer, setDrawer] = useState(false);
  const [pn, setPn] = useState<PurInit | null>(null), [prt, setPrt] = useState<PrintDoc | null>(null);
  const [dlg, setDlg] = useState<{ k: 'pay'; sid: string; nos?: string[] } | { k: 'ret'; no: string } | { k: 'dcn'; no: string } | { k: 'sug' } | { k: 'xe'; no: string | null } | null>(null);
  const [, tick] = useState(0);
  const [asg, setAsg] = useState(S.sup[0]?.id ?? '');
  const [pick, setPick] = useState<Record<string, boolean>>({}), [xlSel, setXlSel] = useState(false), picked = Object.keys(pick).filter((k) => pick[k]);
  usePageKeys([['N', 'Nhập hàng (khi không gõ trong ô)'], ['Alt+B', 'Cần mua: phiếu báo kho'], ['Alt+G / Alt+L', 'Cần mua: gom theo NCC / lập đơn mua'], ['Alt+T', 'Trong hộp nhập: hàng từng mua của NCC'], ['Alt+M', 'Trong hộp nhập: không chọn NCC · mua lẻ'], ['Alt+D', 'Trong hộp nhập: trả đủ'], ['Ctrl+S', 'Trong hộp nhập: lưu tạm']]);
  const phone = useMq(); /* BC-1C2 */
  const tabs = TABS.filter(([k]) => mgr || ['pn', 'dm', 'need', 'tn'].includes(k)); /* MH-2: nhân viên gom + đóng gói phiếu trả */
  const [gom, setGom] = useState<{ t?: Tn } | null>(null);
  const t = tabs.some(([k]) => k === tab) ? tab : 'pn';
  const go = (k: Tab, s: string | null = null) => { setTab(k); setSel(s); setQ(''); setF('all'); setDet(!!s); setPick({}); };
  const open = (init: PurInit) => setPn(init);
  /* DT-1: Đối tác › NCC › Trả nợ / Nhập hàng → #/mua-hang?ncc=<NCC>&do=pay|pn[&nos=…] */
  useEffect(() => {
    const h = location.hash, sid = /[?&]ncc=([\w-]+)/.exec(h)?.[1], d = /[?&]do=(pay|pn)/.exec(h)?.[1], nos = /[?&]nos=([\w,-]+)/.exec(h)?.[1]?.split(',');
    if (!sid) return;
    history.replaceState(null, '', '#/mua-hang');
    if (d === 'pay') setDlg({ k: 'pay', sid, nos }); else if (d === 'pn') open({ sid });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /* MH-8C3: Việc cần làm › Giá bán → #/mua-hang?sug=1 mở hộp gợi ý (chờ danh sách nạp xong) */
  useEffect(() => { if (mgr && S.sug.length && /[?&]sug=1/.test(location.hash)) { history.replaceState(null, '', '#/mua-hang'); setDlg({ k: 'sug' }); } }, [S.sug.length]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Lát C · B8: từ Sổ chứng từ — #/mua-hang?no=PN… / TN… chọn đúng phiếu */
  useEffect(() => { const m = /[?&]no=([\w-]+)/.exec(location.hash); if (m) { const no = m[1], lay = /[?&]lay=1/.test(location.hash); history.replaceState(null, '', '#/mua-hang'); go(S.tn.some((x) => x.no === no) ? 'tn' : S.po.some((x) => x.no === no) ? 'dm' : 'pn', no); if (lay) open({ po: no }); } }, []); /* MH-7: Việc cần làm "Đã lấy" → đơn mua + hộp Nhận hàng */ // eslint-disable-line react-hooks/exhaustive-deps
  /* B7: bản in phiếu nhập có Nợ cũ (trước ngày HĐ) — bản thật lấy từ sổ máy chủ */
  const printPN = async (no: string) => {
    const r = S.rc.find((x) => x.no === no)!;
    try { setPrt(docPN(S, no, r.sid && !MOCK ? (await pos.purLedger(r.sid, r.invD ?? offIso(r.off))).head : undefined)); }
    catch (e) { pos.toast('Chưa in được: ' + msg(e)); }
  };
  /* PUR-02: phím N mở hộp Nhập hàng (khi không gõ trong ô nào) */
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.altKey && !(document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement || document.activeElement instanceof HTMLSelectElement) && !document.querySelector('[data-modal]')) { e.preventDefault(); setPn({}); } };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, []);
  /* MH-3 lọc ngày; ponytail: lọc trên máy vì danh sách mua hàng tải đủ một lần — lên hàng nghìn phiếu thì chuyển lọc sang máy chủ (purchase.state from/to) */
  const [mr, setMr] = useMr('pur');
  const cnt: Record<Tab, number> = { pn: S.rc.filter((r) => r.st === 'Chờ nhập giá').length, dm: S.po.filter(poOpen).length, need: S.need.length + (mgr ? S.counts.filter((c) => c.st === 'cho').length : 0), debt: S.sup.filter((s) => debtOf(S, s.id) > 0).length, tn: S.tn.filter(tnOpen).length };

  /* danh sách + chi tiết theo tab */
  let rows: { id: string; top: React.ReactNode; sub: React.ReactNode; right?: React.ReactNode }[] = [], detail: React.ReactNode = null, tools: React.ReactNode = null;
  let xl: XlCfg | null = null, dr: React.ReactNode = null, acts: React.ReactNode = null; /* BC-1C2: nút thêm mới tách khỏi nút lọc (điện thoại: vào ⋯) */ /* MH-3 thanh lọc ngày (ngoài nhóm nút lọc trạng thái) */ /* Excel từng danh mục (T-3/T-5): phiếu nhập / đơn mua chỉ xuất, chọn bằng ô tick */
  if (t === 'pn' && f === 'draft') {
    /* DRF-04: bộ lọc Nháp: phiếu nhập đang lưu tạm (kho nháp dùng chung) */
    const ds = Drafts.list<Draft>('pn');
    rows = ds.map((d) => { const l = Drafts.left(d); return { id: d.id, top: <b>{d.title}</b>, sub: `${Drafts.when(d)} · ${d.by} · ${d.quay}`, right: l != null ? <span className={`tag ${l <= 3 ? 'bad' : ''}`}>còn {l} ngày</span> : undefined }; });
    tools = <>{(mgr ? [['all', 'Tất cả'], ['wait', 'Chờ nhập giá'], ['owe', 'Còn nợ'], ['draft', `Nháp (${ds.length})`]] : [['all', 'Tất cả'], ['draft', `Nháp (${ds.length})`]]).map(([k, n]) => <button key={k} role="radio" aria-checked={f === k} className={`btn sm ${f === k ? 'pri' : ''}`} onClick={() => setF(k)}>{n}</button>)}</>;
    const d = ds.find((x) => x.id === sel) ?? ds[0];
    if (d) detail = <>
      <div className="flex items-center gap-2 flex-wrap"><b className="text-[18px]">Nháp · {d.title}</b><span className="tag warn">Nháp</span></div>
      <div className="text-[12.5px] text-muted">Lưu {Drafts.when(d)} · {d.by} · {d.quay}. Nháp chưa cộng kho, chưa ghi nợ, chưa có số phiếu (DRF-03).</div>
      <table className="w-full text-[12.5px] border-collapse"><thead><tr className="border-b border-line"><Th>Hàng</Th><Th>SL</Th>{mgr && <Th r>Đơn giá</Th>}</tr></thead>
        <tbody>{d.data.lines.map((l, i) => <tr key={i} className="border-b border-line"><Td>{nameOf(l)}</Td><Td>{l.qty} {l.unit}</Td>{mgr && <Td r>{fmt(l.price)}</Td>}</tr>)}</tbody></table>
      <div className="flex gap-1.5 flex-wrap"><button className="btn pri xl" onClick={() => open({ draft: d.id })}>TIẾP TỤC NHÁP</button>
        <button className="btn ghost" onClick={() => { Drafts.del(d.id); setSel(null); tick((x) => x + 1); }}>Xoá nháp</button></div>
    </>;
  } else if (t === 'pn') {
    const all = f === 'wait' || f === 'owe'; /* MH-3: việc còn phải làm hiện đủ mọi ngày */
    const l = S.rc.filter((r) => (mgr || r.st === 'Chờ nhập giá') && (f !== 'wait' || r.st === 'Chờ nhập giá') && (f !== 'owe' || (r.st === 'Đã nhập' && r.payable > r.paid))
      && (all || r.st === 'Chờ nhập giá' || inMr(mr, r.off))
      && match(q, `${r.no} ${supName(S, r)} ${r.inv} ${r.lines.map(nameOf).join(' ')}`));
    rows = l.map((r) => ({ id: r.no, top: <><b>{r.no}</b> · {supName(S, r)}</>, sub: <>{mgr && r.st === 'Đã nhập' && r.payable > r.paid && <b className="text-danger">Còn nợ {fmt(r.payable - r.paid)}đ · </b>}{`${dm(r.off)} · ${r.lines.length} dòng${mgr && r.st === 'Đã nhập' ? ` · ${fmt(r.payable)}đ` : ''}`}</>, right: <St st={r.st} /> }));
    const nd = Drafts.list('pn').length;
    tools = mgr ? <>{[['all', 'Tất cả'], ['wait', 'Chờ nhập giá'], ['owe', 'Còn nợ'], ['draft', `Nháp (${nd})`]].map(([k, n]) => <button key={k} role="radio" aria-checked={f === k} className={`btn sm ${f === k ? 'pri' : ''}`} onClick={() => setF(k)}>{n}</button>)}</>
      : <><span className="text-[11.5px] text-muted">Nhân viên: chỉ thấy phiếu chờ nhập giá, không thấy giá</span><button role="radio" aria-checked={false} className="btn sm" onClick={() => setF('draft')}>Nháp ({nd})</button></>;
    dr = mgr && (all ? <span className="text-[11.5px] text-muted" data-testid="mr-off">Chờ nhập giá / Còn nợ: hiện đủ mọi ngày (việc còn phải làm).</span> : <DateRange m={mr} set={setMr} note="phiếu chờ nhập giá luôn hiện" />);
    xl = { kind: 'pn', title: 'Phiếu nhập', unit: 'phiếu', all: S.rc.length, filt: l.length < S.rc.length ? l.map((r) => r.no) : null, /* MH-3: gồm lọc ngày */ sel: picked, dates: true, sups: S.sup.map((x) => [x.id, x.name]) };
    const r = S.rc.find((x) => x.no === (sel ?? l[0]?.no)), pr = r && mgr && r.st === 'Đã nhập';
    if (r) detail = <>
      <div className="flex items-center gap-2 flex-wrap"><b className="text-[18px]">{r.no}</b><St st={r.st} />{r.dcn?.length ? <span className="tag warn" data-testid="pn-dcn-tag">đã điều chỉnh</span> : null}</div>
      <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[12.5px]">
        <KV k="NCC">{r.sid ? `${supLab(sup(S, r.sid)!)} · ${sup(S, r.sid)!.phone}` : <>{supName(S, r)} <span className="text-muted">· không chọn NCC</span></>}</KV><KV k="Số HĐ NCC">{r.inv || '—'}{r.invD && <> · ngày HĐ {dmy(r.invD)}</>} · {r.ph ?? 0} ảnh</KV><KV k="Người nhập">{r.by} · {dm(r.off)}</KV>
        {r.from && <KV k="Theo đơn mua">{r.from}</KV>}{r.note && <KV k="Ghi chú">{r.note}</KV>}
      </div>
      <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse min-w-[560px]"><thead><tr className="border-b border-line"><Th>Hàng</Th><Th>SL</Th>{pr && <><Th r>Đơn giá</Th><Th r>CK</Th><Th r>Giá sau CK</Th><Th r>Giá nhập thực</Th><Th r>Thành tiền</Th></>}{r.lines.some((l) => l.ret) && <Th r>Đã trả NCC</Th>}</tr></thead>
        <tbody>{r.lines.map((l, i) => <tr key={i} className="border-b border-line"><Td>{nameOf(l)}</Td><Td>{l.qty} {l.unit}</Td>{pr && <><Td r>{fmt(l.price)}</Td><Td r>{l.dV ? (l.dT === '%' ? String(l.dV).replace('.', ',') + '%' : fmt(l.dV) + 'đ') : ''}</Td><Td r>{fmt(l.net ?? 0)}</Td><Td r>{fmt(l.real ?? 0)}</Td><Td r b>{fmt((l.net ?? 0) * l.qty)}</Td></>}{l.ret ? <Td r>{l.ret}</Td> : null}</tr>)}</tbody></table></div>
      {mgr && !r.sid && <div className="flex flex-wrap items-center gap-1.5" data-testid="assign"><span className="text-[12px] text-muted">Gán NCC sau (chỉ đổi NCC, không đổi số liệu):</span>
        <select className="fld !w-auto !h-8" aria-label="NCC để gán" value={asg || S.sup[0]?.id} onChange={(e) => setAsg(e.target.value)}>{S.sup.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <button className="btn" onClick={() => { const id = asg || S.sup[0]?.id; if (id) pos.purAssign(r.no, id).then(() => pos.toast(`${r.no}: đã gán NCC ${sup(S, id)!.name} (vào lịch sử hàng từng mua của NCC)`), (x) => pos.toast('Chưa gán được NCC: ' + msg(x))); }}>Gán NCC cho phiếu</button></div>}
      {pr && <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 text-[12.5px] ml-auto w-full max-w-[360px]">
        <span className="text-muted">Tiền hàng (sau CK dòng)</span><b className="num text-right">{fmt(r.goods)}</b><span className="text-muted">CK tổng đơn</span><b className="num text-right">−{fmt(r.od)}</b>
        <span className="text-muted">Phí vận chuyển {r.feeTo === 'ncc' ? '(NCC)' : '(xe ngoài, phân bổ vốn)'}</span><b className="num text-right">{fmt(r.fee)}</b>
        {r.vat && <><span className="text-muted">VAT {r.vat.m === 'hd' ? r.vat.r + '% cả HĐ' : 'từng dòng'} (vào giá nhập thực)</span><b className="num text-right" data-testid="pn-det-vat">+{fmt(r.vat.amt)}</b></>}
        <b>{r.sid ? 'PHẢI TRẢ NCC' : 'PHẢI TRẢ (mua lẻ)'}</b><b className="num text-right text-[18px]">{fmt(r.payable)}</b><span className="text-muted">Đã trả</span><b className="num text-right">{fmt(r.paid)}</b>
        <span className="text-muted">Còn nợ</span><b className="num text-right">{fmt(Math.max(0, r.payable - r.paid))}{r.payable > r.paid && (r.dueOff == null ? ' · không tính hạn' : ' · hạn ' + dm(r.dueOff))}</b></div>}
      {pr && r.dcn?.length ? <div className="flex flex-col text-[12.5px]" data-testid="pn-dcn"><b className="text-[12px]">Phiếu điều chỉnh · {r.dcn.length}</b>
        {r.dcn.map((a) => <div key={a.no} className="flex gap-2 border-b border-line py-1"><span className="flex-1 min-w-0">{a.no} · {dm(a.off)} · {a.why} · {a.by}</span><b className="num">{a.dn > 0 ? '+' : a.dn < 0 ? '−' : ''}{fmt(Math.abs(a.dn))}</b></div>)}</div> : null}
      <div className="flex gap-1.5 flex-wrap">
        {r.st === 'Chờ nhập giá' ? (mgr ? <button className="btn pri xl" onClick={() => open({ no: r.no })}>NHẬP GIÁ & XÁC NHẬN NHẬP KHO</button> : <span className="text-muted text-[12px]">Chờ Chủ/Người nhà nhập giá. Kho chưa cộng.</span>)
          : mgr && <><button className="btn" onClick={() => void printPN(r.no)}><Printer />In phiếu nhập</button><button className="btn" onClick={() => setDlg({ k: 'ret', no: r.no })}><Undo2 />Trả hàng NCC</button>
            {r.sid && r.payable > r.paid && <button className="btn" data-testid="pn-pay" onClick={() => setDlg({ k: 'pay', sid: r.sid!, nos: [r.no] })}><HandCoins />Trả nợ NCC</button>}
            {r.sid && <button className="btn" data-testid="pn-dcn-open" onClick={() => setDlg({ k: 'dcn', no: r.no })}><SlidersHorizontal />Điều chỉnh phiếu</button>}</>}
      </div>
    </>;
  } else if (t === 'dm') {
    const l = S.po.filter((o) => (poOpen(o) || inMr(mr, o.off)) && match(q, `${o.no} ${sup(S, o.sid)!.name} ${o.lines.map(nameOf).join(' ')}`)); /* MH-3: đơn đang đặt luôn hiện đủ */
    rows = l.map((o) => ({ id: o.no, top: <><b>{o.no}</b> · {sup(S, o.sid)!.name}</>, right: <St st={o.st} />,
      sub: <>{poOpen(o) && o.lines.length > 0 && o.expOff < 0 && <b className="text-danger">Trễ giao {-o.expOff} ngày · </b>}{`đặt ${dm(o.off)} · ${o.lines.length ? 'cần ' + dm(o.expOff) : 'chưa có hàng (gửi không theo đơn)'}${o.forDoc ? ' · cho ' + o.forDoc : ''}`}{o.xe && <span className="flex mt-0.5 min-w-0"><XeChip o={o} /></span>}</> }));
    acts = mgr && <><button className="btn add" data-close onClick={() => go('need')}>+ Tạo đơn mua từ "Cần mua"</button>
      <button className="btn add" data-close data-testid="po-xe-new" onClick={() => setDlg({ k: 'xe', no: null })}>+ Hàng về nhà xe</button></>;
    dr = <DateRange m={mr} set={setMr} note="đơn đang đặt luôn hiện đủ" />;
    xl = { kind: 'po', title: 'Đơn mua NCC', unit: 'đơn', all: S.po.length, filt: l.length < S.po.length ? l.map((o) => o.no) : null, sel: picked, dates: true, sups: S.sup.map((x) => [x.id, x.name]) };
    const o = S.po.find((x) => x.no === (sel ?? l[0]?.no));
    const setSt = (st: string) => pos.purPoSt(o!.no, st).then(() => pos.toast(`${o!.no}: ${st}`), (x) => pos.toast('Chưa đổi được trạng thái: ' + msg(x)));
    if (o) detail = <>
      <div className="flex items-center gap-2 flex-wrap"><b className="text-[18px]">{o.no}</b><St st={o.st} /></div>
      <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[12.5px]">
        <KV k="NCC">{sup(S, o.sid)!.name} · {sup(S, o.sid)!.phone}</KV><KV k="Đặt / cần">{dm(o.off)} → {dm(o.expOff)}</KV>
        {o.forDoc && <KV k="Cho đơn khách">{o.forDoc} (hàng về tự giữ chỗ)</KV>}{o.recs && <KV k="Đã nhận bằng">{o.recs.join(', ')}</KV>}
        {o.xe && <KV k="Nhà xe"><span data-testid="po-xe-det"><b>{o.xe.xeName}</b>{o.xe.xePhone && <> · <a className="underline whitespace-nowrap" href={'tel:' + o.xe.xePhone.replace(/\s/g, '')}>{o.xe.xePhone}</a></>}{o.xe.ben && ` · ${o.xe.ben}`}
          {' · '}<span className="whitespace-nowrap">gửi {dmy(o.xe.d)}</span> · <span className="whitespace-nowrap">{o.xe.k} kiện</span>{o.xe.bn && ` · ${o.xe.bn}`}
          {mgr && <> · cước <span className="num whitespace-nowrap">{fmt(o.xe.cuoc ?? 0)}đ</span> ({o.xe.cuocBy === 'ncc' ? 'NCC đã trả' : 'cửa hàng trả khi lấy'})</>}{o.xe.lay && <b> · đã lấy, chờ nhập giá</b>}</span></KV>}
      </div>
      <table className="w-full text-[12.5px] border-collapse"><thead><tr className="border-b border-line"><Th>Hàng</Th><Th r>Đặt</Th><Th r>Đã nhận</Th><Th r>Còn lại</Th>{mgr && <Th r>Giá dự kiến</Th>}</tr></thead>
        <tbody>{o.lines.map((l, i) => <tr key={i} className="border-b border-line"><Td>{nameOf(l)}</Td><Td r>{l.qty} {l.unit}</Td><Td r>{l.rec}</Td><Td r b>{Math.max(0, l.qty - l.rec)}</Td>{mgr && <Td r>{fmt(l.price)}</Td>}</tr>)}</tbody></table>
      <div className="flex gap-1.5 flex-wrap">
        {poOpen(o) && !o.xe?.lay && <button className="btn pri xl" data-testid="po-recv" onClick={() => open({ po: o.no })}><PackagePlus />{o.xe ? 'ĐÃ LẤY HÀNG Ở XE → NHẬN HÀNG' : `NHẬN HÀNG (${mgr ? 'kiểm đếm + giá' : 'kiểm đếm'})`}</button>}
        {mgr && poOpen(o) && !o.xe?.lay && <button className="btn" data-testid="po-xe-btn" onClick={() => setDlg({ k: 'xe', no: o.no })}>{o.xe ? 'Sửa thông tin gửi xe' : 'NCC đã gửi xe'}</button>}
        {mgr && <><button className="btn" onClick={() => setPrt(docDM(S, o.no))}><Printer />In</button>
          <button className="btn" onClick={() => { void navigator.clipboard?.writeText(`Đơn mua ${o.no} · ${store.name}\n${o.lines.map((l) => `- ${nameOf(l)}: ${l.qty - l.rec} ${l.unit}`).join('\n')}\nCần trước ${dm(o.expOff)}`); pos.toast('Đã sao chép nội dung gửi Zalo'); }}><ClipboardCopy />Sao chép gửi Zalo</button>
          {o.st === 'Đã gửi' && <button className="btn" onClick={() => setSt('NCC xác nhận')}>NCC đã xác nhận</button>}
          {poOpen(o) && o.st !== 'Nhận một phần' && !o.xe && <button className="btn ghost" onClick={() => setSt('Đã huỷ')}>Huỷ đơn mua</button>}</>}
      </div>
    </>;
  } else if (t === 'tn') {
    /* MH-2: lọc theo bước (số phiếu); phiếu còn dở luôn hiện đủ, không bị lọc ngày giấu đi. Nhân viên: Đang gom / Đã đóng gói, không giá */
    const ss = mgr ? TNS : TNS.slice(0, 2), vis = S.tn.filter((x) => (f === 'all' || tnSt(x) === f) && (tnOpen(x) || inMr(mr, x.off)) && match(q, `${x.no} ${supName(S, x)} ${x.from} ${[...x.lines, ...(x.items ?? [])].map(nameOf).join(' ')}`));
    rows = vis.map((x) => ({ id: x.no, top: <><b>{x.no}</b> · {supName(S, x)}</>, sub: `${dm(x.off)}${x.from ? ' · từ ' + x.from : ''} · ${x.why}`, right: <span className="text-right">{mgr && x.val != null && <b className="num block">{fmt(x.val)}</b>}<TnChip t={x} /></span> }));
    tools = <>{[['all', 'Tất cả'] as [string, string], ...ss].map(([k, n]) => <button key={k} role="radio" aria-checked={f === k} className={`btn sm ${f === k ? 'pri' : ''}`} onClick={() => { setF(k); setSel(null); }}>{n} ({S.tn.filter((x) => k === 'all' || tnSt(x) === k).length})</button>)}
      </>;
    acts = <button className="btn add" data-close data-testid="pn-ret" onClick={() => setGom({})}>+ Trả NCC</button>;
    dr = <DateRange m={mr} set={setMr} note="phiếu còn dở luôn hiện" />;
    const x = vis.find((y) => y.no === sel) ?? vis[0];
    if (x) detail = <TnDetail key={x.no} t={x} onEdit={() => setGom({ t: x })} onPrint={() => setPrt(docTN(S, x.no))} onStep={(st) => { if (f !== 'all') setF(st); setSel(x.no); }} />;
  }
  const cur = rows.find((r) => r.id === sel) ?? rows[0];

  return (
    <div className="flex flex-col h-dvh">
      <header className="flex items-center gap-2 h-12 px-2.5 bg-surface border-b border-line flex-none">
        <button className="btn ghost ib" onClick={() => setDrawer(true)} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
        <span className="grid place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold">SP</span>
        <b className="text-[13px] whitespace-nowrap">Mua hàng<span className="max-[760px]:hidden"> · Nhập hàng</span></b>
        <span className="flex-1" />
        <button className="btn pri" onClick={() => open({})} title="Phím N"><PackagePlus />Nhập hàng <kbd className="max-[760px]:hidden">N</kbd></button>
        <a className="btn" href="#/"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a>
      </header>
      <div className="flex items-center gap-1 px-2.5 border-b border-line bg-surface overflow-x-auto [scrollbar-width:none]" role="tablist">
        {tabs.map(([k, n]) => (
          <button key={k} role="tab" aria-selected={t === k} onClick={() => go(k)}
            className={`flex flex-none items-center gap-1.5 h-10 touch-44 px-3 border-b-2 text-[12.5px] whitespace-nowrap cursor-pointer ${t === k ? 'border-primary font-semibold' : 'border-transparent text-muted hover:text-fg'}`}>
            {n}{cnt[k] > 0 && <span className="tag">{cnt[k]}</span>}
          </button>
        ))}
      </div>
      {mgr && S.sug.length > 0 && <div className="alert warn mx-2.5 mt-2"><div className="flex-1"><b>{S.sug.length} gợi ý giá bán</b> chờ duyệt (giá vốn lệch &gt; 5%)</div><button className="btn sm" onClick={() => setDlg({ k: 'sug' })}>Xem và áp giá</button></div>}

      {t === 'need' ? <NeedTab onOpen={open} /> : t === 'debt' ? <SupTab onPay={(sid, nos) => setDlg({ k: 'pay', sid, nos })} onPn={(sid) => open({ sid })} onPrint={setPrt} onOpen={(no) => go('pn', no)} /> : <>
        {phone ? <div className="px-2.5 pt-2"><PhoneBar n={rows.length} unit="phiếu" onClear={() => { setF('all'); setMr({ k: '30' }); }}
          search={<input className="fld flex-1 min-w-0 touch-in" aria-label="Tìm" placeholder="Tìm số phiếu, NCC, hàng" value={q} onChange={(e) => setQ(e.target.value)} />}
          tags={[...(f !== 'all' ? [['f', FL[f] ?? f, () => setF('all')] as PTag] : []), ...(dr && mr.k !== '30' && !(t === 'pn' && (f === 'wait' || f === 'owe')) ? [['mr', 'Ngày: ' + mrTxt(mr), () => setMr({ k: '30' })] as PTag] : [])]}
          filters={() => <>{tools && <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Lọc">{tools}</div>}{dr}{!tools && !dr && <span className="text-muted">Tab này không có lọc</span>}</>}
          tools={acts || (mgr && xl) ? <>{acts}{mgr && xl && <XlBtn {...xl} />}</> : undefined}
          right={mgr && xl && picked.length > 0 && <button className="btn sm" id="pn-selxl" onClick={() => setXlSel(true)}>Xuất {picked.length} {xl.unit}</button>} />
          {mgr && xl && xlSel && <XlExport cfg={xl} sc="sel" onClose={() => setXlSel(false)} />}</div>
        : <div className="flex flex-wrap items-center gap-2 px-2.5 py-2">
          <input className="fld !w-auto flex-1 min-w-[200px] touch-in" aria-label="Tìm" placeholder="Tìm số phiếu, NCC, số HĐ, tên hàng" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Lọc">{tools}{acts}</div>{dr}
          {mgr && xl && <>{picked.length > 0 && <span className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-2 px-2 py-0.5 text-[12.5px]" data-testid="pn-selbar">
            <b>{picked.length} {xl.unit} đã chọn</b><button className="btn sm" id="pn-selxl" onClick={() => setXlSel(true)}>Xuất Excel</button><button className="btn sm ghost" onClick={() => setPick({})}>Bỏ chọn</button></span>}
            <XlBtn {...xl} />{xlSel && <XlExport cfg={xl} sc="sel" onClose={() => setXlSel(false)} />}</>}
        </div>}
        <main className="flex-1 min-h-0 grid lg:grid-cols-[340px_minmax(0,1fr)] border-t border-line">
          <div className={`overflow-auto lg:border-r border-line ${det ? 'max-lg:hidden' : ''}`} aria-label="Danh sách">
            {!rows.length && <div className="text-center text-muted py-10">Không có phiếu</div>}
            {rows.map((r) => <div key={r.id} className="flex items-stretch border-b border-line">
              {mgr && xl && <label className="grid place-items-center pl-2.5 cursor-pointer"><input type="checkbox" data-testid="pn-pick" aria-label={`Chọn ${r.id} để xuất Excel`} checked={!!pick[r.id]} onChange={(e) => setPick({ ...pick, [r.id]: e.target.checked })} /></label>}
              <button onClick={() => { setSel(r.id); setDet(true); }} aria-current={cur?.id === r.id}
                className={`flex flex-1 min-w-0 items-start gap-2 text-left px-3 py-2 cursor-pointer hover:bg-surface-2 ${cur?.id === r.id ? 'bg-primary/8 shadow-[inset_3px_0_0_var(--primary)]' : ''}`}>
                <span className="flex-1 min-w-0">{r.top}<span className="block text-[11.5px] text-muted">{r.sub}</span></span>{r.right}
              </button></div>)}
          </div>
          <section className={`overflow-auto p-3 flex flex-col gap-3 ${det ? '' : 'max-lg:hidden'}`} aria-label="Chi tiết" data-testid="pur-detail">
            <button className="btn ghost sm lg:hidden self-start" onClick={() => setDet(false)}><ArrowLeft />Danh sách</button>
            {detail ?? <div className="text-muted">Chọn một mục bên trái</div>}
          </section>
        </main>
      </>}

      <Drawer open={drawer} onClose={() => setDrawer(false)} />
      {pn && <PurModal init={pn} onClose={() => setPn(null)} onDone={(no) => { setTab('pn'); setF('all'); setSel(no); setDet(true); }} />}
      {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
      {dlg?.k === 'pay' && <PayDebtModal sid={dlg.sid} nos={dlg.nos} onClose={() => setDlg(null)} onPrint={setPrt} />}
      {dlg?.k === 'xe' && <XeModal o={dlg.no ? S.po.find((x) => x.no === dlg.no) ?? null : null} onClose={() => setDlg(null)} onDone={(no) => go('dm', no)} />}
      {dlg?.k === 'dcn' && (() => { const x = S.rc.find((y) => y.no === dlg.no); return x && <DcnModal r={x} onClose={() => setDlg(null)} />; })()}
      {dlg?.k === 'ret' && <ReturnModal no={dlg.no} onClose={() => setDlg(null)} onDone={(no) => go('tn', no)} />}
      {dlg?.k === 'sug' && <SugModal onClose={() => setDlg(null)} />}
      {gom && <TnGomModal t={gom.t} onClose={() => setGom(null)} onDone={(no) => { setTab('tn'); setF(gom.t ? f : 'gom'); setSel(no); setDet(true); }} />}
    </div>
  );
}

/* PUR-08: trả nợ NCC, chuyển khoản có VietQR động (CRM-03). TN-2 (2026-10-25): 2 chế độ [Gạch nợ cũ trước | Theo phiếu nhập] (Alt+G / Alt+T).
   Theo phiếu: tick = điền đủ còn nợ, sửa nhỏ = trả một phần (P-1), không quá còn nợ (P-2); nợ chung là một dòng; điện thoại mỗi phiếu một thẻ (P-3).
   nos = mở từ phiếu nhập / tab Công nợ → chế độ Theo phiếu, tick sẵn */
function PayDebtModal({ sid, nos, onClose, onPrint }: { sid: string; nos?: string[]; onClose: () => void; onPrint: (d: PrintDoc) => void }) {
  const pos = usePos(), s = sup(pos.pur, sid)!, owe = debtOf(pos.pur, sid), rows = payRows(pos.pur, sid);
  const [doc, setDoc] = useState(!!nos?.length), [sel, setSel] = useState<Record<string, number>>(() => Object.fromEntries(rows.filter((r) => nos?.includes(r.no)).map((r) => [r.no, r.left])));
  const [amt, setAmt] = useState(owe), [m, setM] = useState<'Tiền mặt' | 'Chuyển khoản'>('Chuyển khoản'), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  /* Lát C · B7 · C-2: ngày trên phiếu (mặc định hôm nay, không sau hôm nay; lùi quá 7 ngày cần PIN Chủ) */
  const [d, setD] = useState(offIso(0)), [appr, setAppr] = useState<string | undefined>(), [pin, setPin] = useState(false), dc = dateChk(d, pos.role);
  const al: PayAl[] = rows.filter((r) => sel[r.no] != null).map((r) => ({ no: r.no, amt: sel[r.no] })), tot = doc ? al.reduce((a, x) => a + x.amt, 0) : amt;
  const [rv, setRv] = useState(0); /* ô bị hạ về số còn nợ → vẽ lại ô cho hiện đúng số */
  const tick = (no: string, left: number, on: boolean) => { const n = { ...sel }; if (on) n[no] = left; else delete n[no]; setSel(n); };
  const put = (no: string, left: number, v: number | null) => {
    if ((v ?? 0) > left) { pos.toast(`${no || 'Nợ chung'}: còn nợ ${fmt(left)}đ, không trả quá (muốn trả trước dùng "Gạch nợ cũ trước")`); setRv(rv + 1); }
    const n = { ...sel }, x = Math.min(v ?? 0, left); if (x > 0) n[no] = x; else delete n[no]; setSel(n);
  };
  const ok = async () => {
    if (busy) return;
    if (doc ? !al.length : !(amt > 0) || amt > owe) { pos.toast(doc ? 'Tick ít nhất một phiếu cần trả' : 'Số tiền không hợp lệ (tối đa bằng số nợ)'); return; }
    if (dc && !(dc === 'pin' && appr)) { if (dc === 'pin') setPin(true); else pos.toast(dc); return; }
    setBusy(true); setErr('');
    try {
      const before = pos.pur, pc = await pos.purPay(sid, tot, m, d, appr, doc ? al : undefined);
      pos.toast(`${pc.no}: đã trả ${fmt(pc.amt)}đ${pc.al && doc ? ` · gạch ${pc.al.length} phiếu` : ''}`); onClose();
      onPrint(docPC({ ...before, pc: [pc, ...before.pc] }, pc.no));
    } catch (x) { setErr('Chưa lưu được: ' + msg(x)); setBusy(false); }
  };
  const ck = (r: (typeof rows)[number]) => <input type="checkbox" className="size-4" aria-label={'Trả ' + r.name} checked={sel[r.no] != null} onChange={(e) => tick(r.no, r.left, e.target.checked)} />;
  const inp = (r: (typeof rows)[number]) => <NumInput key={r.no + '|' + rv} money id={'pd-a-' + (r.no || 'open')} className="fld !h-8 !w-32 text-right num" aria-label={'Trả lần này ' + r.name} placeholder="0"
    value={sel[r.no] ?? null} onCommit={(v) => put(r.no, r.left, v)} />;
  const due = (r: (typeof rows)[number]) => (r.due == null ? '—' : r.due < 0 ? <><b>{dm(r.due)}</b> <span className="tag">quá hạn</span></> : dm(r.due));
  return (
    <Modal size={doc ? 'lg' : undefined} title={<>Trả nợ NCC · {s.name} <HelpBtn id="pay" /></>} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" disabled={busy} aria-busy={busy} data-testid="pay-ok" onClick={ok}>{busy ? 'ĐANG LƯU…' : `XÁC NHẬN ĐÃ TRẢ ${doc ? al.length + ' PHIẾU · ' : ''}${fmt(tot)}đ`}</button></>}>
      {err && <div className="alert bad mb-2" role="alert">{err}</div>}
      <div className="flex gap-1.5 mb-2" role="radiogroup" aria-label="Cách trả" data-testid="pay-mode">
        <button role="radio" aria-checked={!doc} id="pm-old" data-k="g" className={`btn sm ${!doc ? 'pri' : ''}`} onClick={() => setDoc(false)}>Gạch nợ cũ trước · Alt+G</button>
        <button role="radio" aria-checked={doc} id="pm-doc" data-k="t" className={`btn sm ${doc ? 'pri' : ''}`} onClick={() => setDoc(true)}>Theo phiếu nhập · Alt+T</button></div>
      {doc && <>
        <div className="max-sm:hidden overflow-x-auto"><table className="w-full text-[12.5px] border-collapse" data-testid="pd-t"><thead><tr className="border-b border-line text-left"><th /><th>Phiếu</th><th>Ngày HĐ</th><th>Hạn trả</th><th className="text-right">Phải trả còn</th><th className="text-right">Trả lần này</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.no || 'open'} className="border-b border-line" data-testid="pd-row"><td className="py-1">{ck(r)}</td><td><b>{r.name}</b>{r.sub && <span className="block text-[11px] text-muted">{r.sub}</span>}</td>
            <td>{r.inv ? dmy(r.inv) : '—'}</td><td>{due(r)}</td><td className="text-right num"><b>{fmt(r.left)}</b></td><td className="text-right">{inp(r)}</td></tr>)}
            <tr data-testid="pd-tot"><td colSpan={5} className="py-1"><b>Tổng trả {al.length} phiếu</b></td><td className="text-right num"><b>{fmt(tot)}</b></td></tr></tbody></table></div>
        <div className="sm:hidden flex flex-col gap-1.5" data-testid="pd-cards">{rows.map((r) => <div key={r.no || 'open'} className="border border-line rounded-lg p-2 text-[12.5px]" data-testid="pd-row">
          <label className="flex items-center gap-2">{ck(r)}<b>{r.name}</b><span className="text-muted text-[11px]">{r.sub}</span></label>
          <div className="text-muted">Ngày HĐ {r.inv ? dmy(r.inv) : '—'} · hạn {due(r)} · còn nợ <b className="text-fg num">{fmt(r.left)}</b></div>
          <div className="flex items-center gap-2 mt-1">Trả lần này {inp(r)}</div></div>)}
          <b data-testid="pd-tot2">Tổng trả {al.length} phiếu: {fmt(tot)}đ</b></div>
        <p className="text-[11.5px] text-muted mt-1">Tick = trả đủ còn nợ, sửa nhỏ lại được · không trả quá còn nợ · chi tiết: ? / F1</p>
      </>}
      <div className="grid gap-4 sm:grid-cols-2 mt-1">
        <div className="flex flex-col gap-2">
          <div><span className="lbl">Còn nợ</span><b className="num text-[20px]">{fmt(owe)}đ</b></div>
          {!doc && <div><label className="lbl" htmlFor="pay-a">Số tiền trả (gạch nợ cũ trước)</label><NumInput money autoFocus id="pay-a" className="fld text-right num font-bold" value={amt} live={(v) => setAmt(v ?? 0)} onCommit={(v) => setAmt(v ?? 0)} onKeyDown={(e) => e.key === 'Enter' && ok()} /></div>}
          <div><label className="lbl" htmlFor="pay-d">Ngày phiếu</label><input id="pay-d" type="date" className="fld" max={offIso(0)} value={d} onChange={(e) => { setD(e.target.value); setAppr(undefined); }} />
            {dc === 'pin' ? <div className="text-[11.5px] mt-0.5" data-testid="pay-dpin">Lùi quá 7 ngày: cần PIN Chủ {appr ? <b>✔ đã duyệt</b> : <button className="btn sm" onClick={() => setPin(true)}>Nhập PIN Chủ</button>}</div>
              : dc && <div className="text-[11.5px] text-danger font-semibold mt-0.5" data-testid="pay-derr">{dc}</div>}</div>
          <div role="radiogroup" aria-label="Hình thức"><span className="lbl">Hình thức</span><div className="flex gap-1.5">{(['Tiền mặt', 'Chuyển khoản'] as const).map((k) => <button key={k} role="radio" aria-checked={m === k} className={`btn flex-1 ${m === k ? 'pri' : ''}`} onClick={() => setM(k)}>{k}</button>)}</div></div>
        </div>
        {m === 'Chuyển khoản' ? <div className="flex gap-2.5 items-start">
          <div className="size-28 flex-none rounded border-2 border-fg bg-[repeating-linear-gradient(90deg,var(--text)_0_4px,transparent_4px_8px)] opacity-80" aria-label="Mã VietQR (giả)" role="img" />
          <div className="text-[12px]">VietQR động (CRM-03)<br /><b>{s.bank || 'NCC chưa có tài khoản'}</b><br />Số tiền: <b className="num">{fmt(tot)}đ</b><br />Nội dung: <span data-testid="pay-memo">{payMemo(doc ? al : null, s.name)}</span></div>
        </div> : <div className="costbox">Lập phiếu chi tiền mặt, ghi sổ quỹ (CSH-02).</div>}
      </div>
      {pin && <PinModal msg={`Ngày phiếu ${dmy(d)} lùi quá 7 ngày: cần Chủ duyệt`} onOk={(tok) => setAppr(tok ?? 'mock')} onClose={() => setPin(false)} />}
    </Modal>
  );
}

/* PUR-09: trả hàng NCC theo giá nhập thực của phiếu gốc */
function ReturnModal({ no, onClose, onDone }: { no: string; onClose: () => void; onDone: (no: string) => void }) {
  const pos = usePos(), r = pos.pur.rc.find((x) => x.no === no)!;
  const [q, setQ] = useState(() => r.lines.map(() => 0)), [how, setHow] = useState<'debt' | 'cash'>(r.sid ? 'debt' : 'cash'), [why, setWhy] = useState('Hàng lỗi');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const val = r.lines.reduce((a, l, i) => a + q[i] * Math.round(l.real ?? l.net ?? l.price), 0);
  const ok = async () => {
    if (busy) return;
    setBusy(true); setErr('');
    try { const tn = await pos.purReturn(no, q, how, why); pos.toast(`${tn.no}: trả ${fmt(tn.val)}đ · ${tn.how === 'debt' ? 'đã trừ nợ NCC' : 'NCC hoàn tiền'}`); onClose(); onDone(tn.no); }
    catch (x) { setErr('Chưa lưu được: ' + msg(x)); setBusy(false); }
  };
  return (
    <Modal title={'Trả hàng NCC · từ ' + no} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" disabled={!val || busy} aria-busy={busy} data-testid="tn-ok" onClick={ok}>{busy ? 'ĐANG LƯU…' : 'LẬP PHIẾU TRẢ NCC'}</button></>}>
      {err && <div className="alert bad mb-2" role="alert">{err}</div>}
      <table className="w-full text-[12.5px] border-collapse"><thead><tr className="border-b border-line"><Th>Hàng</Th><Th r>Đã nhập</Th><Th r>Giá nhập thực</Th><Th r>SL trả</Th></tr></thead>
        <tbody>{r.lines.map((l, i) => <tr key={i} className="border-b border-line"><Td>{nameOf(l)}</Td><Td r>{l.qty} {l.unit}{l.ret ? ` (đã trả ${l.ret})` : ''}</Td><Td r>{fmt(l.real ?? l.net ?? 0)}</Td>
          <td className="text-right py-1"><NumInput className="fld !h-7 !w-20 text-right num" aria-label={'SL trả ' + nameOf(l)} value={q[i]} onCommit={(v) => setQ(q.map((x, j) => (j === i ? Math.max(0, Math.min(l.qty - (l.ret ?? 0), v ?? 0)) : x)))} /></td></tr>)}</tbody></table>
      <div className="grid gap-3 sm:grid-cols-2 mt-3">
        <div role="radiogroup" aria-label="Lý do"><span className="lbl">Lý do</span><div className="flex flex-wrap gap-1">{['Hàng lỗi', 'Giao thừa', 'Sai quy cách', 'Khác'].map((w) => <button key={w} role="radio" aria-checked={why === w} className={`btn sm ${why === w ? 'pri' : ''}`} onClick={() => setWhy(w)}>{w}</button>)}</div></div>
        <div role="radiogroup" aria-label="Xử lý tiền"><span className="lbl">Xử lý tiền</span><div className="flex gap-1">{(r.sid ? [['debt', 'Trừ vào nợ NCC'], ['cash', 'NCC hoàn tiền']] as const : [['cash', 'NCC hoàn tiền']] as const).map(([k, n]) => <button key={k} role="radio" aria-checked={how === k} className={`btn sm ${how === k ? 'pri' : ''}`} onClick={() => setHow(k)}>{n}</button>)}</div></div>
      </div>
      <p className="mt-3">Giá trị trả: <b className="num text-[18px]">{fmt(val)}đ</b> <span className="text-[11.5px] text-muted">(theo giá nhập thực của phiếu gốc · trừ kho ngay)</span></p>
    </Modal>
  );
}

/* PUR-06 · MH-8C3: gợi ý giá bán để sau (Mua hàng · Việc cần làm) — cùng bảng với hộp Đã nhập kho, xử lý từng phần, đóng hộp = giữ nguyên chờ */
function SugModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), [g, setG] = useState(pos.pur.sug), [cfg, setCfg] = useSugCfg();
  const save = () => { pos.toast(sugMsg(saveSug(pos, g, cfg))); onClose(); };
  const close = () => { saveSug(pos, g.map((r) => ({ ...r, st: 'sau' as const })), cfg); onClose(); }; /* giữ giá đang sửa dở */
  return (
    <Modal size="xxl" title={`Gợi ý giá bán mới · ${g.length} hàng`} onClose={close} footer={<><button className="btn" onClick={close}>Đóng (để sau)</button><SugBtns rows={g} set={setG} cfg={cfg} onSave={save} /></>}>
      <SugBox rows={g} set={setG} cfg={cfg} setCfg={setCfg} from />
    </Modal>
  );
}
