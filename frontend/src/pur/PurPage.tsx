/* Module Mua hàng (MOD-01 #3, wireframe duyệt: docs/wireframes/nhap-hang.html): phiếu nhập, đơn mua NCC, cần mua, công nợ NCC, trả NCC */
import { QcSub } from './QcSub';
import { P } from '../lib/items';
import { DateRange, inMr, mrTxt, useMr } from '../ui/DateRange';
import { PhoneBar, type PTag } from '../ui/PhoneBar';
import { useMq } from '../ui/useMq';
import { ArrowLeft, BadgePercent, CheckCheck, ClipboardCopy, HandCoins, Menu, MoreHorizontal, PackagePlus, Printer, ShoppingCart, SlidersHorizontal, Tag, Truck, Undo2, X, Check } from 'lucide-react';
import { Drop, Item } from '../ui/Drop';
import { useEffect, useState } from 'react';
import { shopName } from '../data/mock';
import { dm } from '../lib/docs';
import { buOf, fmt } from '../lib/pricing';
import { ckN, poDraft, poLeft, temOf } from '../lib/pur';
import { TemModal } from '../items/TemModal';
import { dateChk, debtOf, dmy, docDM, docPC, docPN, docTN, nameOf, nameSp, offIso, payMemo, payRows, poOpen, preLeft, sup, supLab, supName, tnSt, tnKind, type TnKind, type Draft, type PayAl, type Po, type Tn, type TnItem } from '../lib/pur';
import { DcnModal } from './DcnModal';
import { GhModal } from './NctModals';
import { PoShort } from './PoShort';
import { TNS, TnChip, TnDetail, TnGomModal, tnOpen } from './TnParts';
import { SupPick } from './SupPick';
import { XeChip, XeModal } from './PoXe';
import { LayModal, poTot, PrepayModal } from './Prepay';
import * as Drafts from '../lib/drafts';
import { match } from '../lib/search';
import { Drawer } from '../pos/TopBar';
import { SugModal } from './SugBox';
import { usePos } from '../pos/usePos';
import { Modal, Need, K } from '../ui/Modal';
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
import { Empty } from '../ui/Empty';
import { ItemLink } from '../ui/Go';
import { sure } from '../ui/Sure';

const msg = (x: unknown) => (x instanceof ApiErr || x instanceof Error ? x.message : String(x));

type Tab = 'pn' | 'dm' | 'need' | 'debt' | 'tn';
/* BC-1C2: chữ nhãn lọc đang bật (điện thoại) */
const FL: Record<string, string> = Object.fromEntries([['wait', 'Chờ nhập giá'], ['owe', 'Còn nợ'], ['due', 'Nợ đến hạn'], ['thieu', 'Còn thiếu'], ['tre', 'Trễ giao'], ['pre', 'Đã trả trước'], ['draft', 'Nháp'], ...TNS]);
const SH: Record<Tab, string> = { pn: 'Phiếu', dm: 'Đơn mua', need: 'Cần mua', debt: 'NCC', tn: 'Trả NCC' }; /* MH-13 W3: chữ ngắn tab điện thoại */
const TABS: [Tab, string][] = [['pn', 'Phiếu nhập'], ['dm', 'Đơn mua NCC'], ['need', 'Cần mua'], ['debt', 'Nhà cung cấp'], ['tn', 'Trả NCC']]; /* Lát C: Công nợ NCC → Nhà cung cấp (hồ sơ · công nợ · sổ nợ) */
/* MH-12 (wireframe mh-11.html W4 · W5): đơn còn thiếu (đã nhận ít nhất một phiếu, còn món chờ) · đơn trễ · phiếu nợ đến hạn */
const poThieu = (o: Po) => poOpen(o) && (o.recs?.length ?? 0) > 0 && o.lines.some((l) => poLeft(l) > 0);
const poTre = (o: Po) => poOpen(o) && o.lines.length > 0 && o.expOff < 0;
const dueR = (r: { st: string; payable: number; paid: number; dueOff?: number }) => r.st === 'Đã nhập' && r.payable > r.paid && r.dueOff != null && r.dueOff <= 0;
const busy = (st: string) => /Chờ|Đã gửi|xác nhận|Nhận một phần|nhà xe/.test(st);
const St = ({ st }: { st: string }) => <span className={`tag ${busy(st) ? 'warn' : st.startsWith('Hoàn tất') || st === 'Đã nhập' ? 'ok' : st === 'Đã huỷ' ? 'bad' : ''}`}>{st}</span>;
const Th = ({ children, r }: { children?: React.ReactNode; r?: boolean }) => <th className={`py-1.5 px-1.5 font-medium text-[11.5px] text-muted ${r ? 'text-right' : 'text-left'}`}>{children}</th>;
const Td = ({ children, r, b }: { children?: React.ReactNode; r?: boolean; b?: boolean }) => <td className={`py-1.5 px-1.5 ${r ? 'text-right num' : ''} ${b ? 'font-bold' : ''}`}>{children}</td>;
/* MH-13 W3: hàng nút chi tiết — điện thoại dính đáy khung chi tiết */
const ACT = 'flex gap-1.5 flex-wrap max-lg:sticky max-lg:bottom-0 max-lg:-mx-3 max-lg:-mb-3 max-lg:px-3 max-lg:py-2 max-lg:bg-surface max-lg:border-t max-lg:border-line max-lg:z-10';
const cN = (n: number) => (n > 0 ? ' ' + n : ''); /* MH-13: số trên nút lọc chỉ khi > 0 */
const KV = ({ k, children }: { k: string; children: React.ReactNode }) => <><div className="text-muted">{k}</div><div className="min-w-0">{children}</div></>;

export function PurPage() {
  const pos = usePos(), S = pos.pur, mgr = pos.role !== 'nv';
  const [tab, setTab] = useState<Tab>(() => (/[?&](?:ck|ncc)=/.test(location.hash) ? 'debt' : /[?&]need=1/.test(location.hash) ? 'need' : 'pn')) /* R1: Báo cáo › Dưới tối thiểu → Cần mua */ /* MH-5: từ Việc cần làm → NCC › Chiết khấu kỳ */, [q, setQ] = useState(''), [f, setF] = useState('all'), [kf, setKf] = useState<'all' | TnKind>('all') /* MH-15 đợt 2: lọc Trả / Đổi / Sửa */;
  const [sel, setSel] = useState<string | null>(null), [det, setDet] = useState(false), [drawer, setDrawer] = useState(false);
  const [pn, setPn] = useState<PurInit | null>(null), [prt, setPrt] = useState<PrintDoc | null>(null);
  const [tm, setTm] = useState<ReturnType<typeof temOf>>(null); /* TEM-2: In tem lại ngay tại Mua hàng */
  const [dlg, setDlg] = useState<{ k: 'pay'; sid: string; nos?: string[] } | { k: 'ret'; no: string } | { k: 'dcn'; no: string } | { k: 'gh'; no: string } /* NCT-1 */ | { k: 'sug' } | { k: 'xe'; no: string | null } | { k: 'pp'; sid: string; po?: string } | { k: 'lay'; no: string } | null>(null);
  const [, tick] = useState(0);
  const [asg, setAsg] = useState(S.sup[0]?.id ?? '');
  const [pick, setPick] = useState<Record<string, boolean>>({}), [xlSel, setXlSel] = useState(false), picked = Object.keys(pick).filter((k) => pick[k]);
  const [pk, setPk] = useState(false); /* MH-13: ô tick xuất Excel chỉ hiện khi bấm "Chọn" (Esc thoát) */
  useEffect(() => { if (!pk) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[data-modal]')) { setPk(false); setPick({}); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [pk]);
  usePageKeys([['N', 'Nhập hàng (khi không gõ trong ô)'], ['Alt+B', 'Cần mua: phiếu báo kho'], ['Alt+G / Alt+L', 'Cần mua: gom theo NCC / lập đơn mua'], ['Alt+T', 'Trong hộp nhập: hàng từng mua của NCC'], ['Alt+M', 'Trong hộp nhập: không chọn NCC · mua lẻ'], ['Alt+D', 'Trong hộp nhập: trả đủ'], ['Ctrl+S', 'Trong hộp nhập: lưu tạm']]);
  const phone = useMq(); /* BC-1C2 */
  const tabs = TABS.filter(([k]) => mgr || ['pn', 'dm', 'need', 'tn'].includes(k)); /* MH-2: nhân viên gom + đóng gói phiếu trả */
  const [gom, setGom] = useState<{ t?: Tn; pre?: { sid: string; items: TnItem[] } } | null>(null);
  const t = tabs.some(([k]) => k === tab) ? tab : 'pn';
  const go = (k: Tab, s: string | null = null) => { setTab(k); if (k !== 'debt') setNcc(null); setSel(s); setQ(''); setF('all'); setDet(!!s); setPick({}); setPk(false); };
  const open = (init: PurInit) => setPn(init);
  const [ncc, setNcc] = useState<string | null>(null); /* TOIUU-1: bấm tên NCC ở phiếu → đúng hồ sơ NCC */
  const supBtn = (sid: string, n: string) => (mgr ? <button type="button" className="underline text-left cursor-pointer" data-testid="go-ncc" title="Mở hồ sơ NCC" onClick={() => { setNcc(sid); go('debt'); }}>{n}</button> : <>{n}</>);
  /* DT-1: Đối tác › NCC › Trả nợ / Nhập hàng → #/mua-hang?ncc=<NCC>&do=pay|pn[&nos=…] */
  useEffect(() => {
    const h = location.hash, sid = /[?&]ncc=([\w-]+)/.exec(h)?.[1], d = /[?&]do=(pay|pn|lt)/.exec(h)?.[1], nos = /[?&]nos=([\w,-]+)/.exec(h)?.[1]?.split(',');
    if (!sid) return;
    history.replaceState(null, '', '#/mua-hang');
    if (d === 'pay') setDlg({ k: 'pay', sid, nos }); else if (d === 'pn' || d === 'lt') open({ sid, late: d === 'lt' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /* MH-8C3: Việc cần làm › Giá bán → #/mua-hang?sug=1 mở hộp gợi ý (chờ danh sách nạp xong) */
  useEffect(() => { if (mgr && S.sug.length && /[?&]sug=1/.test(location.hash)) { history.replaceState(null, '', '#/mua-hang'); setDlg({ k: 'sug' }); } }, [S.sug.length]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Lát C · B8: từ Sổ chứng từ — #/mua-hang?no=PN… / TN… chọn đúng phiếu */
  /* PTT-1: chạy lại khi đổi hash lúc đang ở trang + đợi dữ liệu mua hàng tải xong (tải lại trang: chưa có đơn thì chưa chọn) */
  const [, dBump] = useState(0); /* NHK-1: nạp phiếu tạm máy khác (đơn mua đang kiểm dở) khi mở trang */
  useEffect(() => { void Drafts.pull('pn').then((ch) => { if (ch) dBump((x) => x + 1); }); }, []);
  const [hk, setHk] = useState(location.hash), ready = S.po.length + S.rc.length + S.tn.length > 0;
  useEffect(() => { const f = () => setHk(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => { const m = /[?&]no=([\w-]+)/.exec(hk); if (m && ready) { const no = m[1], lay = /[?&]lay=1/.test(location.hash); history.replaceState(null, '', '#/mua-hang'); go(S.tn.some((x) => x.no === no) ? 'tn' : S.po.some((x) => x.no === no) ? 'dm' : 'pn', no); if (lay) open({ po: no }); } }, [hk, ready]); /* MH-7: Việc cần làm "Đã lấy" → đơn mua + hộp Nhận hàng */ // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (/[?&]need=1/.test(hk)) go('need'); }, [hk]); // eslint-disable-line react-hooks/exhaustive-deps -- đang đứng sẵn ở Mua hàng vẫn mở đúng tab
  /* MH-12 W9: từ Đối tác › NCC → #/mua-hang?tab=dm&f=thieu&q=<tên NCC> */
  useEffect(() => { const u = new URLSearchParams(hk.split('?')[1] ?? ''), tb = u.get('tab') as Tab | null; if (!tb || !TABS.some(([k]) => k === tb)) return; history.replaceState(null, '', '#/mua-hang'); go(tb); setF(u.get('f') || 'all'); setQ(u.get('q') ?? ''); }, [hk]); // eslint-disable-line react-hooks/exhaustive-deps
  /* NG-1: Tra nguồn hàng → #/mua-hang?tn=<NCC>&pid=…&vid=… mở hộp Trả NCC điền sẵn NCC + hàng (lý do Hàng lỗi) */
  useEffect(() => {
    const u = new URLSearchParams(hk.split('?')[1] ?? ''), sid = u.get('tn'), pid = u.get('pid');
    if (!sid || (pid && !P(pid))) return;
    history.replaceState(null, '', '#/mua-hang'); const vid = u.get('vid') || null;
    setTab('tn'); setGom({ pre: { sid, items: pid ? [{ pid, vid, unit: buOf(P(pid)!, vid), qty: 1 }] : [] } }); /* MH-15: không pid = Nhà cung cấp › Trả hàng */
  }, [hk]); // eslint-disable-line react-hooks/exhaustive-deps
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
  let rows: { id: string; top: React.ReactNode; sub: React.ReactNode; right?: React.ReactNode; amt?: React.ReactNode }[] = [] /* MH-13 W1: hàng trên số · tên … tiền; hàng dưới ngày · trạng thái … nợ */, detail: React.ReactNode = null, tools: React.ReactNode = null;
  let xl: XlCfg | null = null, dr: React.ReactNode = null, acts: React.ReactNode = null; /* BC-1C2: nút thêm mới tách khỏi nút lọc (điện thoại: vào ⋯) */ /* MH-3 thanh lọc ngày (ngoài nhóm nút lọc trạng thái) */ /* Excel từng danh mục (T-3/T-5): phiếu nhập / đơn mua chỉ xuất, chọn bằng ô tick */
  if (t === 'pn' && f === 'draft') {
    /* DRF-04: bộ lọc Nháp: phiếu nhập đang lưu tạm (kho nháp dùng chung) */
    const ds = Drafts.list<Draft>('pn');
    rows = ds.map((d) => { const l = Drafts.left(d); return { id: d.id, top: <b>{d.title}</b>, sub: `${Drafts.when(d)} · ${d.by} · ${d.quay}`, right: l != null ? <span className={`tag ${l <= 3 ? 'bad' : ''}`}>còn {l} ngày</span> : undefined }; });
    tools = <>{(mgr ? [['all', 'Tất cả'], ['wait', 'Chờ nhập giá'], ['owe', 'Còn nợ'], ['draft', 'Nháp' + cN(ds.length)]] : [['all', 'Tất cả'], ['draft', 'Nháp' + cN(ds.length)]]).map(([k, n]) => <button key={k} role="radio" aria-checked={f === k} className={`btn sm ${f === k ? 'pri' : ''}`} onClick={() => setF(k)}>{n}</button>)}</>;
    const d = ds.find((x) => x.id === sel) ?? ds[0];
    if (d) detail = <>
      <div className="flex items-center gap-2 flex-wrap"><b className="text-[18px]">Nháp · {d.title}</b><span className="tag warn">Nháp</span></div>
      <div className="text-[12.5px] text-muted">Lưu {Drafts.when(d)} · {d.by} · {d.quay}. Nháp chưa cộng kho, chưa ghi nợ, chưa có số phiếu (DRF-03).</div>
      <table className="w-full text-[12.5px] border-collapse"><thead><tr className="border-b border-line"><Th>Hàng</Th><Th>SL</Th>{mgr && <Th r>Đơn giá</Th>}</tr></thead>
        <tbody>{d.data.lines.map((l, i) => <tr key={i} className="border-b border-line"><Td>{nameSp(l)}<QcSub l={l} /></Td><Td>{l.qty} {l.unit}</Td>{mgr && <Td r>{fmt(l.price)}</Td>}</tr>)}</tbody></table>
      <div className="flex gap-1.5 flex-wrap"><button className="btn pri xl" onClick={() => open({ draft: d.id })}>TIẾP TỤC NHÁP</button>
        <button className="btn ghost" data-testid="dr-del" onClick={() => void sure(`Xoá nháp ${d.title}?`, { d: `${d.data.lines.length} dòng đã gõ sẽ mất, không lấy lại được.`, ok: 'Xoá nháp', bad: true }).then((y) => { if (!y) return; Drafts.del(d.id); setSel(null); tick((x) => x + 1); })}>Xoá nháp</button></div>
    </>;
  } else if (t === 'pn') {
    const all = f === 'wait' || f === 'owe' || f === 'due'; /* MH-3: việc còn phải làm hiện đủ mọi ngày */
    const l = S.rc.filter((r) => (mgr || r.st === 'Chờ nhập giá') && (f !== 'wait' || r.st === 'Chờ nhập giá') && (f !== 'owe' || (r.st === 'Đã nhập' && r.payable > r.paid)) && (f !== 'due' || dueR(r))
      && (all || r.st === 'Chờ nhập giá' || inMr(mr, r.off))
      && match(q, `${r.no} ${supName(S, r)} ${r.inv} ${r.lines.map(nameOf).join(' ')}`));
    rows = l.map((r) => ({ id: r.no, top: <><b>{r.no}</b> · {supName(S, r)}</>, amt: mgr && r.st === 'Đã nhập' ? fmt(r.payable) : undefined,
      sub: <>{`${dm(r.off)} · ${r.lines.length} dòng `}{r.st !== 'Đã nhập' && <St st={r.st} />}</>, right: mgr && r.st === 'Đã nhập' && r.payable > r.paid ? <b className="text-danger num whitespace-nowrap">Nợ {fmt(r.payable - r.paid)}</b> : undefined }));
    const nd = Drafts.list('pn').length;
    tools = mgr ? <>{[['all', 'Tất cả'], ['wait', 'Chờ nhập giá' + cN(cnt.pn)], ['owe', 'Còn nợ' + cN(S.rc.filter((x) => x.st === 'Đã nhập' && x.payable > x.paid).length)], ['due', 'Nợ đến hạn' + cN(S.rc.filter(dueR).length)], ['draft', 'Nháp' + cN(nd)]].map(([k, n]) => <button key={k} role="radio" aria-checked={f === k} className={`btn sm ${f === k ? 'pri' : ''}`} onClick={() => setF(k)}>{n}</button>)}</>
      : <><span className="text-[11.5px] text-muted">Nhân viên: chỉ thấy phiếu chờ nhập giá, không thấy giá</span><button role="radio" aria-checked={false} className="btn sm" onClick={() => setF('draft')}>Nháp{cN(nd)}</button></>;
    dr = mgr && (all ? <span className="text-[11.5px] text-muted" data-testid="mr-off">Chờ nhập giá / Còn nợ: hiện đủ mọi ngày (việc còn phải làm).</span> : <DateRange m={mr} set={setMr} note="phiếu chờ nhập giá luôn hiện" compact={!phone} />);
    xl = { kind: 'pn', title: 'Phiếu nhập', unit: 'phiếu', all: S.rc.length, filt: l.length < S.rc.length ? l.map((r) => r.no) : null, /* MH-3: gồm lọc ngày */ sel: picked, dates: true, sups: S.sup.map((x) => [x.id, x.name]) };
    const r = S.rc.find((x) => x.no === (sel ?? l[0]?.no)), pr = r && mgr && r.st === 'Đã nhập';
    if (r) detail = <>
      <div className="flex items-center gap-2 flex-wrap"><b className="text-[18px]">{r.no}</b><St st={r.st} />{r.dcn?.length ? <span className="tag warn" data-testid="pn-dcn-tag">đã điều chỉnh</span> : null}{r.late && <span className="tag" data-testid="pn-late-tag">hàng tặng · {r.late}</span>}
        {mgr && r.gh?.length ? <span className="tag warn" data-testid="pn-gh-tag">đã giảm {fmt(r.gh.reduce((a, g) => a + g.amt, 0))} · {r.gh.map((g) => g.no).join(', ')}</span> : null}</div>
      <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[12.5px]">
        <KV k="NCC">{r.sid ? <>{supBtn(r.sid, supLab(sup(S, r.sid)!))}{sup(S, r.sid)!.phone && ` · ${sup(S, r.sid)!.phone}`}</> : <>{supName(S, r)} <span className="text-muted">· không chọn NCC</span></>}</KV><KV k="Số HĐ NCC">{r.inv || '—'}{r.invD && <> · ngày HĐ {dmy(r.invD)}</>} · {r.ph ?? 0} ảnh</KV><KV k="Người nhập">{r.by} · {dm(r.off)}</KV>
        {r.from && <KV k="Theo đơn mua">{(() => { const po = S.po.find((x) => x.no === r.from), n = po && poOpen(po) ? po.lines.filter((l) => poLeft(l) > 0).length : 0; /* MH-12 W6 */
          return <button type="button" className="underline text-left" data-testid="pn-from" onClick={() => go('dm', r.from!)}>{r.from}{n > 0 && <b className="text-danger"> · còn thiếu {n} món → xem / xử lý</b>}</button>; })()}</KV>}{r.note && <KV k="Ghi chú">{r.note}</KV>}
      </div>
      {(() => { /* MH-13 W2: bỏ cột toàn trống (CK) và cột trùng số cột trước (Giá sau CK = Đơn giá, Giá nhập thực = Giá sau CK); điện thoại mỗi dòng một thẻ */
        const ck = r.lines.some((l) => l.dV), nt = r.lines.some((l) => (l.net ?? 0) !== l.price), cp = (l: (typeof r.lines)[number]) => Math.round(((l.real ?? 0) * l.qty) / ((l.qty + (l.tg ?? 0)) || 1)) /* GN-1: có chi phí, chia cả hàng tặng */, rl = r.lines.some((l) => cp(l) !== (l.net ?? 0)), rt = r.lines.some((l) => l.ret);
        const nm = (l: (typeof r.lines)[number]) => <><ItemLink pid={l.pid} label={r.no} back={'#/mua-hang?no=' + r.no}>{nameSp(l)}</ItemLink><QcSub l={l} />{l.km && <span className="block text-[11px] text-muted">KM: {l.km}</span>}</>;
        const ckT = (l: (typeof r.lines)[number]) => (l.dV ? (l.dT === '%' ? String(l.dV).replace('.', ',') + '%' : fmt(l.dV) + 'đ') : '');
        if (phone) return <div className="flex flex-col gap-1.5" data-testid="pn-cards">{r.lines.map((l, i) => <div key={i} className="border border-line rounded-lg p-2 text-[12.5px]">
          <div className="font-semibold">{nm(l)}</div>
          <div className="flex items-baseline gap-2 text-muted"><span className="flex-1 min-w-0 num">{l.qty} {l.unit}{pr && <> × {fmt(l.net ?? 0)}</>}{!!l.tg && <span data-testid="pn-det-tg"> · + tặng {l.tg}</span>}{l.ret ? ` · đã trả ${l.ret}` : ''}</span>{pr && <b className="num text-fg">{fmt((l.net ?? 0) * l.qty)}</b>}</div>
          {pr && (ck || rl) && <div className="text-[11.5px] text-muted num">{ck && ckT(l) && <>giá {fmt(l.price)} − CK {ckT(l)} · </>}{rl && <>có chi phí {fmt(cp(l))}</>}</div>}</div>)}</div>;
        return <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse"><thead><tr className="border-b border-line"><Th>Hàng</Th><Th r>SL</Th>{pr && <><Th r>Đơn giá</Th>{ck && <Th r>CK</Th>}{nt && <Th r>Giá NCC sau CK</Th>}{rl && <Th r>Có chi phí</Th>}<Th r>Thành tiền</Th></>}{rt && <Th r>Đã trả NCC</Th>}</tr></thead>
          <tbody>{r.lines.map((l, i) => <tr key={i} className="border-b border-line"><Td>{nm(l)}</Td><Td r>{l.qty} {l.unit}{!!l.tg && <span className="block text-[11px]" data-testid="pn-det-tg">+ tặng {l.tg}</span>}</Td>{pr && <><Td r>{fmt(l.price)}</Td>{ck && <Td r>{ckT(l)}</Td>}{nt && <Td r>{fmt(l.net ?? 0)}</Td>}{rl && <Td r>{fmt(cp(l))}</Td>}<Td r b>{fmt((l.net ?? 0) * l.qty)}</Td></>}{rt && <Td r>{l.ret || ''}</Td>}</tr>)}</tbody></table></div>; })()}
      {mgr && !r.sid && <div className="flex flex-wrap items-center gap-1.5" data-testid="assign"><span className="text-[12px] text-muted">Gán NCC sau (chỉ đổi NCC, không đổi số liệu):</span>
        <div className="w-[260px] max-w-full"><SupPick id="pn-asg" sid={asg || S.sup[0]?.id || ''} onPick={setAsg} ph="NCC để gán" /></div>
        <button className="btn" onClick={() => { const id = asg || S.sup[0]?.id; if (id) pos.purAssign(r.no, id).then(() => pos.toast(`${r.no}: đã gán NCC ${sup(S, id)!.name} (vào lịch sử hàng từng mua của NCC)`), (x) => pos.toast('Chưa gán được NCC: ' + msg(x))); }}>Gán NCC cho phiếu</button></div>}
      {pr && <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 text-[12.5px] ml-auto w-full max-w-[360px]">
        <span className="text-muted">Tiền hàng (sau CK dòng)</span><b className="num text-right">{fmt(r.goods)}</b>{r.od > 0 && <><span className="text-muted">CK tổng đơn</span><b className="num text-right">−{fmt(r.od)}</b></>}
        {r.fee > 0 && <><span className="text-muted">Phí vận chuyển {r.feeTo === 'ncc' ? '(NCC)' : '(xe ngoài, phân bổ vốn)'}</span><b className="num text-right">{fmt(r.fee)}</b></>}
        {r.vat && <><span className="text-muted">VAT {r.vat.m === 'hd' ? r.vat.r + '% cả HĐ' : 'từng dòng'} (vào giá có chi phí)</span><b className="num text-right" data-testid="pn-det-vat">+{fmt(r.vat.amt)}</b></>}
        <b>{r.sid ? 'PHẢI TRẢ NCC' : 'PHẢI TRẢ (mua lẻ)'}</b><b className="num text-right text-[18px]">{fmt(r.payable)}</b>{r.paid > 0 && <><span className="text-muted">Đã trả</span><b className="num text-right">{fmt(r.paid)}</b></>}
        {r.payable > r.paid ? <><b>Còn nợ</b><b className="num text-right text-danger">{fmt(r.payable - r.paid)}{r.dueOff == null ? ' · không tính hạn' : ' · hạn ' + dm(r.dueOff)}</b></> : <span className="col-span-2 text-right text-success font-semibold">Đã trả đủ</span>}</div>}
      {pr && r.dcn?.length ? <div className="flex flex-col text-[12.5px]" data-testid="pn-dcn"><b className="text-[12px]">Phiếu điều chỉnh · {r.dcn.length}</b>
        {r.dcn.map((a) => <div key={a.no} className="flex gap-2 border-b border-line py-1"><span className="flex-1 min-w-0">{a.no} · {dm(a.off)} · {a.why} · {a.by}</span><b className="num">{a.dn > 0 ? '+' : a.dn < 0 ? '−' : ''}{fmt(Math.abs(a.dn))}</b></div>)}</div> : null}
      {pr && r.gh?.length ? <div className="flex flex-col text-[12.5px]" data-testid="pn-gh"><b className="text-[12px]">NCC giảm giá HĐ · {r.gh.length}</b>
        {r.gh.map((g) => <div key={g.no} className="flex gap-2 border-b border-line py-1"><span className="flex-1 min-w-0">{g.no} · {dm(g.off)} · {g.why} · {g.by}</span><b className="num">−{fmt(g.amt)}</b></div>)}</div> : null}
      <div className={ACT}>
        {r.st === 'Chờ nhập giá' ? (mgr ? <button className="btn pri xl" onClick={() => open({ no: r.no })}>NHẬP GIÁ & XÁC NHẬN NHẬP KHO</button> : <span className="text-muted text-[12px]">Chờ Chủ/Người nhà nhập giá. Kho chưa cộng.</span>)
          : mgr && <>{/* MH-12 W6 · MH-13 W2: Trả nợ là nút chính (khi còn nợ) + In + ⋯ */}
            {r.sid && r.payable > r.paid && <button className="btn pri max-lg:flex-1" data-testid="pn-pay" onClick={() => setDlg({ k: 'pay', sid: r.sid!, nos: [r.no] })}><HandCoins />Trả nợ {fmt(r.payable - r.paid)}</button>}
            <button className="btn" onClick={() => void printPN(r.no)}><Printer />In<span className="max-sm:hidden"> phiếu nhập</span></button>
            {r.sid && !r.late && <button className="btn max-lg:hidden" data-testid="pn-gh-btn" onClick={() => setDlg({ k: 'gh', no: r.no })}><BadgePercent />NCC giảm giá HĐ…</button>}
            {(() => { const t = temOf(r.no, r.lines.map((l) => ({ ...l, free: !l.price })), new Date(Date.now() + r.off * 864e5)); /* TEM-2: in lại tem theo phiếu (mã lô của phiếu) */
              return <Drop label={<><MoreHorizontal />Thêm</>} className="btn" testid="pn-more" title="Trả hàng NCC · Điều chỉnh phiếu · In tem lại">
                <Item testid="pn-ret" onClick={() => (r.sid ? setGom({ pre: { sid: r.sid, items: r.lines.filter((l) => l.pid && l.qty > 0).map((l) => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: 0 })) } }) /* MH-15 W3: một hộp Trả NCC, điền sẵn món của phiếu (SL 0) */ : setDlg({ k: 'ret', no: r.no }) /* mua lẻ (không NCC): trả theo phiếu, NCC hoàn tiền */)}><Undo2 />Trả hàng NCC</Item>
                {r.sid && <Item testid="pn-dcn-open" onClick={() => setDlg({ k: 'dcn', no: r.no })}><SlidersHorizontal />Điều chỉnh phiếu</Item>}
                {r.sid && !r.late && <Item testid="pn-gh-open" onClick={() => setDlg({ k: 'gh', no: r.no })}><BadgePercent />NCC giảm giá HĐ…</Item>}
                {t && <Item testid="pn-retem" onClick={() => setTm(t)}><Tag />In tem lại</Item>}</Drop>; })()}</>}
      </div>
    </>;
  } else if (t === 'dm') {
    const isPre = (o: Po) => poOpen(o) && preLeft(o) > 0; /* PTT-1 lọc nhanh đã trả trước · chờ hàng */
    const l = S.po.filter((o) => (poOpen(o) || inMr(mr, o.off)) && (f !== 'pre' || isPre(o)) && (f !== 'thieu' || poThieu(o)) && (f !== 'tre' || poTre(o)) && match(q, `${o.no} ${sup(S, o.sid)!.name} ${o.lines.map(nameOf).join(' ')}`)); /* MH-3: đơn đang đặt luôn hiện đủ */
    const fb = (k: string, n: string, c: number, tid: string) => <button key={k} className={`btn sm ${f === k ? 'pri' : ''}`} aria-pressed={f === k} data-testid={tid} onClick={() => { setF(f === k ? 'all' : k); setSel(null); }}>{n}{cN(c)}</button>;
    tools = <>{fb('thieu', 'Còn thiếu', S.po.filter(poThieu).length, 'po-f-thieu')}{fb('tre', 'Trễ giao', S.po.filter(poTre).length, 'po-f-tre')}</>; /* MH-12 W5 */
    if (mgr) tools = <>{tools}<button className={`btn sm ${f === 'pre' ? 'pri' : ''}`} aria-pressed={f === 'pre'} data-testid="po-f-pre" onClick={() => { setF(f === 'pre' ? 'all' : 'pre'); setSel(null); }}>Đã trả trước · chờ hàng{cN(S.po.filter(isPre).length)}</button></>;
    rows = l.map((o) => ({ id: o.no, top: <><b>{o.no}</b> · {sup(S, o.sid)!.name}</>, right: <St st={o.st} />, amt: mgr && o.lines.length ? fmt(poTot(o)) : undefined,
      sub: <>{poOpen(o) && (() => { const d = poDraft(o.no); if (!d) return null; const k = ckN(d.data.lines); return <b data-testid="po-kd-tag">đang kiểm dở {k.n}/{k.t} · </b>; })() /* NHK-1 */}{poThieu(o) && <b data-testid="po-thieu-tag">thiếu {o.lines.filter((l) => poLeft(l) > 0).length} món · </b>}{mgr && poOpen(o) && preLeft(o) > 0 && <b data-testid="po-pre-tag">Trả trước {fmt(preLeft(o))} · </b>}{o.xe?.hen && !o.xe.lay && o.xe.hen < offIso(0) && <b className="text-danger">Nhà xe trễ · </b>}{poOpen(o) && o.lines.length > 0 && o.expOff < 0 && <b className="text-danger">Trễ giao {-o.expOff} ngày · </b>}{`đặt ${dm(o.off)} · ${o.lines.length ? 'cần ' + dm(o.expOff) : 'chưa có hàng (gửi không theo đơn)'}${o.forDoc ? ' · cho ' + o.forDoc : ''}`}{o.xe && <span className="flex mt-0.5 min-w-0"><XeChip o={o} /></span>}</> }));
    acts = mgr && <><button className="btn add" data-close onClick={() => go('need')}>+ Tạo đơn mua từ "Cần mua"</button>
      <button className="btn add" data-close data-testid="po-xe-new" onClick={() => setDlg({ k: 'xe', no: null })}>+ Hàng về nhà xe</button></>;
    dr = <DateRange m={mr} set={setMr} note="đơn đang đặt luôn hiện đủ" compact={!phone} />;
    xl = { kind: 'po', title: 'Đơn mua NCC', unit: 'đơn', all: S.po.length, filt: l.length < S.po.length ? l.map((o) => o.no) : null, sel: picked, dates: true, sups: S.sup.map((x) => [x.id, x.name]) };
    const o = S.po.find((x) => x.no === (sel ?? l[0]?.no));
    const setSt = (st: string) => pos.purPoSt(o!.no, st).then(() => pos.toast(`${o!.no}: ${st}`), (x) => pos.toast('Chưa đổi được trạng thái: ' + msg(x)));
    if (o) detail = <>
      <div className="flex items-center gap-2 flex-wrap"><b className="text-[18px]">{o.no}</b><St st={o.st} />
        {mgr && o.pre && preLeft(o) > 0 && <span className="tag warn" data-testid="po-pre">{poOpen(o) ? `Đã trả trước ${fmt(o.pre[0])} · chờ hàng` : `NCC giữ ${fmt(preLeft(o))} (trừ lần nhập sau)`}</span>}</div>
      {mgr && o.pre && poOpen(o) && (() => { /* PTT-1 C2: Đã trả trước → NCC gửi nhà xe → Đã nhận ở nhà xe → Nhập kho */
        const at = o.xe?.lay ? 2 : o.xe ? 1 : 0;
        return <ol className="flex flex-wrap gap-x-1.5 gap-y-1 items-center text-[12px] m-0 p-0 list-none" aria-label="Các bước hàng về" data-testid="po-flow">
          {['Đã trả trước', 'NCC gửi nhà xe', 'Đã nhận ở nhà xe', 'Nhập kho'].map((t, i) => <li key={t} aria-current={i === at + 1 ? 'step' : undefined}
            className={`rounded-full border px-2 py-0.5 whitespace-nowrap ${i <= at ? 'bg-primary text-primary-fg border-primary' : i === at + 1 ? 'border-fg font-bold' : 'border-line text-muted'}`}>{i <= at ? '✓ ' : ''}{t}</li>)}</ol>; })()}
      <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[12.5px]">
        <KV k="NCC">{supBtn(o.sid, sup(S, o.sid)!.name)}{sup(S, o.sid)!.phone && ` · ${sup(S, o.sid)!.phone}`}</KV><KV k="Đặt / cần">{dm(o.off)} → {dm(o.expOff)}</KV>
        {o.forDoc && <KV k="Cho đơn khách">{o.forDoc} (hàng về tự giữ chỗ)</KV>}{o.recs && <KV k="Đã nhận bằng">{o.recs.join(', ')}</KV>}
        {o.xe && <KV k="Nhà xe"><span data-testid="po-xe-det"><b>{o.xe.xeName}</b>{o.xe.xePhone && <> · <a className="hit underline whitespace-nowrap" href={'tel:' + o.xe.xePhone.replace(/\s/g, '')}>{o.xe.xePhone}</a></>}{o.xe.ben && ` · ${o.xe.ben}`}
          {' · '}<span className="whitespace-nowrap">gửi {dmy(o.xe.d)}</span> · <span className="whitespace-nowrap">{o.xe.k} kiện</span>{o.xe.bn && ` · ${o.xe.bn}`}
          {mgr && <> · cước <span className="num whitespace-nowrap">{fmt(o.xe.cuoc ?? 0)}đ</span> ({o.xe.cuocBy === 'ncc' ? 'NCC đã trả' : 'cửa hàng trả khi lấy'})</>}{o.xe.hen && <span className="whitespace-nowrap"> · hẹn tới {dmy(o.xe.hen)}{!o.xe.lay && o.xe.hen < offIso(0) && <b className="text-danger"> (trễ)</b>}</span>}
          {o.xe.lay && <b> · đã lấy{o.xe.layBy ? ` (${o.xe.layBy}${o.xe.layK != null ? ', ' + o.xe.layK + ' kiện' : ''})` : ''}, chờ nhập{o.xe.layK != null && o.xe.layK < o.xe.k ? ` · thiếu ${o.xe.k - o.xe.layK} kiện` : ''}</b>}</span></KV>}
      </div>
      {o.recs?.length || o.lines.some((l) => l.xs?.length) ? <PoShort key={o.no} o={o} mgr={mgr && poOpen(o)} onOpen={(no) => go('pn', no)} /> /* MH-11 */
        : <table className="w-full text-[12.5px] border-collapse"><thead><tr className="border-b border-line"><Th>Hàng</Th><Th r>Đặt</Th><Th r>Đã nhận</Th><Th r>Còn lại</Th>{mgr && <Th r>Giá dự kiến</Th>}</tr></thead>
        <tbody>{o.lines.map((l, i) => <tr key={i} className="border-b border-line"><Td><ItemLink pid={l.pid} label={o.no} back={'#/mua-hang?no=' + o.no}>{nameSp(l)}</ItemLink><QcSub l={l} /></Td><Td r>{l.qty} {l.unit}</Td><Td r>{l.rec}</Td><Td r b>{Math.max(0, l.qty - l.rec)}</Td>{mgr && <Td r>{fmt(l.price)}</Td>}</tr>)}</tbody></table>}
      {mgr && o.pre && <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 text-[12.5px] ml-auto min-w-[220px]" data-testid="po-tot">
        <span>Tổng đơn</span><b className="num text-right">{fmt(poTot(o))}</b><span>Đã trả trước</span><b className="num text-right">−{fmt(o.pre[0])}</b>
        {o.pre[1] > 0 && <><span className="text-muted">đã trừ vào phiếu nhập</span><span className="num text-right text-muted">{fmt(o.pre[1])}</span></>}
        <span>Còn phải trả</span><b className="num text-right">{fmt(Math.max(0, poTot(o) - o.pre[0]))}</b></div>}
      <div className={ACT}>
        {poOpen(o) && (!o.xe?.lay || !!o.xe.layBy /* PTT-1: đã nhận ở nhà xe, chưa nhập kho (khác MH-7: nhân viên đã gửi phiếu chờ giá) */) && <button className="btn pri xl" data-testid="po-recv" onClick={() => open({ po: o.no })}><PackagePlus />{poDraft(o.no) ? 'TIẾP TỤC KIỂM HÀNG' : o.xe ? 'ĐÃ LẤY HÀNG Ở XE → NHẬN HÀNG' : `NHẬN HÀNG (${mgr ? 'kiểm đếm + giá' : 'kiểm đếm'})`}</button>}
        {poOpen(o) && (() => { const d = poDraft(o.no); if (!d) return null; const k = ckN(d.data.lines); /* NHK-1 W1 */
          return <span className="tag self-center !h-auto py-0.5" data-testid="po-kd">Đang kiểm dở · {k.n}/{k.t} dòng · {d.by} · lưu {new Date(d.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>; })()}
        {mgr && poOpen(o) && o.xe && !o.xe.lay && <button className="btn" data-testid="po-lay" onClick={() => setDlg({ k: 'lay', no: o.no })}>Đã nhận ở nhà xe…</button>}
        {mgr && <><button className="btn" onClick={() => setPrt(docDM(S, o.no))}><Printer />In</button>
          <Drop label={<><MoreHorizontal />Thêm</>} className="btn" testid="po-more" up title="Gửi Zalo · NCC xác nhận · trả trước · gửi xe · huỷ đơn">
            <Item testid="po-zalo" onClick={() => { void navigator.clipboard?.writeText(`Đơn mua ${o.no}${shopName() ? ' · ' + shopName() : ''}\n${o.lines.filter((l) => poLeft(l) > 0).map((l) => `- ${nameSp(l)}: ${poLeft(l)} ${l.unit}`).join('\n')}\nCần trước ${dm(o.expOff)}`); pos.toast('Đã sao chép nội dung gửi Zalo'); }}><ClipboardCopy />Sao chép gửi Zalo</Item>
            {o.st === 'Đã gửi' && <Item testid="po-xn" onClick={() => setSt('NCC xác nhận')}><CheckCheck />NCC đã xác nhận</Item>}
            {poOpen(o) && <Item testid="po-pp" onClick={() => setDlg({ k: 'pp', sid: o.sid, po: o.no })}><HandCoins />Trả trước…</Item>}
            {poOpen(o) && !o.xe?.lay && <Item testid="po-xe-btn" onClick={() => setDlg({ k: 'xe', no: o.no })}><Truck />{o.xe ? 'Sửa thông tin gửi xe' : 'NCC đã gửi xe'}</Item>}
            {poOpen(o) && o.st !== 'Nhận một phần' && !o.xe && <Item testid="po-huy" onClick={() => void sure(`Huỷ đơn mua ${o.no}?`, { d: preLeft(o) > 0 ? `Đã trả trước ${fmt(preLeft(o))}đ: số này thành "NCC đang giữ tiền tiệm", tự trừ lần nhập sau.` : 'Đơn chưa nhận hàng nào. Kho và công nợ không đổi.', ok: 'Huỷ đơn mua', no: 'Không huỷ', bad: true }).then((y) => { if (y) void setSt('Đã huỷ'); })}><X />Huỷ đơn mua</Item>}
          </Drop></>}
      </div>
    </>;
  } else if (t === 'tn') {
    /* MH-2: lọc theo bước (số phiếu); phiếu còn dở luôn hiện đủ, không bị lọc ngày giấu đi. Nhân viên: Đang gom / Đã đóng gói, không giá */
    const ss = mgr ? TNS : TNS.slice(0, 2), vis = S.tn.filter((x) => (f === 'all' || tnSt(x) === f) && (kf === 'all' || tnKind(x) === kf) && (tnOpen(x) || inMr(mr, x.off)) && match(q, `${x.no} ${supName(S, x)} ${x.from} ${[...x.lines, ...(x.items ?? [])].map(nameOf).join(' ')}`));
    rows = vis.map((x) => ({ id: x.no, top: <><b>{x.no}</b>{tnKind(x) !== 'tra' && <span className="tag ml-1" data-testid="tn-kt">NCC {tnKind(x) === 'doi' ? 'đổi' : 'sửa'}</span>} · {supName(S, x)}</>, amt: mgr && x.val != null ? fmt(x.val) : undefined, sub: `${dm(x.off)}${x.from ? ' · từ ' + x.from : ''} · ${x.why}`, right: <TnChip t={x} /> }));
    tools = <>{[['all', 'Tất cả'] as [string, string], ...ss].map(([k, n]) => <button key={k} role="radio" aria-checked={f === k} className={`btn sm ${f === k ? 'pri' : ''}`} onClick={() => { setF(k); setSel(null); }}>{n}{k === 'all' ? '' : cN(S.tn.filter((x) => tnSt(x) === k).length)}</button>)}
      {S.tn.some((x) => tnKind(x) !== 'tra') && <span role="radiogroup" aria-label="Cách xử lý" className="inline-flex flex-wrap gap-1" data-testid="tn-kf"><span className="text-muted text-[12px] self-center">·</span>
        {([['all', 'Trả / Đổi / Sửa'], ['tra', 'Trả'], ['doi', 'Đổi'], ['sua', 'Sửa']] as const).map(([k, n]) => <button key={k} role="radio" aria-checked={kf === k} data-kf={k} className={`btn sm ${kf === k ? 'pri' : ''}`} onClick={() => { setKf(k); setSel(null); }}>{n}</button>)}</span>}
      </>;
    acts = <button className="btn add" data-close data-testid="pn-ret" onClick={() => setGom({})}>+ Trả NCC</button>;
    dr = <DateRange m={mr} set={setMr} note="phiếu còn dở luôn hiện" compact={!phone} />;
    const x = vis.find((y) => y.no === sel) ?? vis[0];
    if (x) detail = <TnDetail key={x.no} t={x} onEdit={() => setGom({ t: x })} onPrint={() => setPrt(docTN(S, x.no))} onStep={(st) => { if (f !== 'all') setF(st); setSel(x.no); }} />;
  }
  const cur = rows.find((r) => r.id === sel) ?? rows[0];
  /* TOIUU-1: danh sách trống nói vì sao + nút làm tiếp (đang lọc → Bỏ lọc; chưa có gì → tạo) */
  const flt = !!q.trim() || f !== 'all' || kf !== 'all' || !(mr.k === 'chon' && !mr.a && !mr.b) && (t === 'pn' ? S.rc : t === 'dm' ? S.po : S.tn).length > 0;
  const none = <Empty testid="pur-none" title={flt ? (q.trim() ? `Không có phiếu khớp "${q.trim()}"` : 'Không có phiếu trong phạm vi đang lọc') : t === 'dm' ? 'Chưa có đơn mua' : t === 'tn' ? 'Chưa có phiếu trả NCC' : 'Chưa có phiếu nhập'}
    act={flt ? <button className="btn" data-testid="pur-unf" onClick={() => { setQ(''); setF('all'); setKf('all'); setMr({ k: 'chon' }); /* không ngày = mọi ngày */ }}>Bỏ lọc, xem tất cả</button>
      : t === 'dm' ? mgr && <button className="btn pri" onClick={() => go('need')}>Tạo từ Cần mua</button> : t === 'tn' ? <button className="btn pri" onClick={() => setGom({})}>Trả NCC</button> : <button className="btn pri" onClick={() => open({})}><PackagePlus />Nhập hàng</button>}>
    {flt ? 'Đang lọc theo chữ tìm, trạng thái hoặc ngày.' : t === 'dm' ? 'Chọn món ở Cần mua, máy gom theo NCC thành đơn.' : t === 'tn' ? 'Trả hàng lỗi / thừa, trừ công nợ hoặc NCC hoàn tiền.' : 'Nhập kho xong, phiếu hiện ở đây kèm công nợ NCC.'}</Empty>;
  /* MH-12 W4 · MH-13: Việc mua hàng — bấm = mở đúng tab + bộ lọc; mục 0 ẩn; nhân viên chỉ Chờ nhập giá / Trả NCC dở.
     Máy tính: nằm ở hàng 2 thanh lọc (tab Cần mua / NCC: một hàng riêng); điện thoại: trong bảng Lọc */
  const vx = ([['pn', 'wait', 'Chờ nhập giá', S.rc.filter((r) => r.st === 'Chờ nhập giá').length, true], ['dm', 'tre', 'Đơn trễ', S.po.filter(poTre).length, false], ['dm', 'thieu', 'Đơn còn thiếu', S.po.filter(poThieu).length, false],
    ['tn', 'all', 'Trả NCC dở', S.tn.filter(tnOpen).length, true], ['pn', 'due', 'Nợ đến hạn', S.rc.filter(dueR).length, false]] as [Tab, string, string, number, boolean][]).filter(([, , , n, nv]) => n > 0 && (mgr || nv));
  const viec = vx.length > 0 && <div className={`flex items-center gap-1 text-[12px] min-w-0 ${t === 'need' || t === 'debt' ? 'px-2.5 py-1.5 border-b border-line bg-surface overflow-x-auto [scrollbar-width:none]' : 'flex-wrap'}`} data-testid="pur-viec" role="group" aria-label="Việc mua hàng">
    <span className="whitespace-nowrap text-muted">Việc mua hàng:</span>{vx.map(([k, fk, n, c]) => <button key={k + fk} type="button" data-viec={fk} data-close className={`btn sm flex-none ${t === k && f === fk ? 'pri' : ''}`} onClick={() => { go(k); setF(fk); }}>{n} {c}</button>)}</div>;
  const pkBtn = mgr && xl && <button type="button" className={`btn sm ${pk ? 'pri' : ''}`} id="pn-selmode" aria-pressed={pk} data-close onClick={() => { setPk(!pk); setPick({}); }}>{pk ? 'Xong chọn' : 'Chọn'}</button>;

  return (
    <div className="flex flex-col h-dvh">
      <header className="flex items-center gap-2 h-12 px-2.5 bg-surface border-b border-line flex-none">
        <button className="btn ghost ib" onClick={() => setDrawer(true)} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
        <span className="grid max-sm:hidden place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold">SP</span>
        <b className="text-[13px] whitespace-nowrap">Mua hàng<span className="max-[760px]:hidden"> · Nhập hàng</span></b>
        <span className="flex-1" />
        <button className="btn pri flex-none" onClick={() => open({})} title="Phím N" aria-label="Nhập hàng"><PackagePlus /><span className="max-[399px]:hidden">Nhập hàng</span><span className="min-[400px]:hidden">Nhập</span> <kbd className="max-[760px]:hidden">N</kbd></button>
        <a className="btn" href="#/"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a>
      </header>
      <div className={phone ? 'grid grid-flow-col auto-cols-fr px-1 border-b border-line bg-surface' : 'flex items-center gap-1 px-2.5 border-b border-line bg-surface overflow-x-auto [scrollbar-width:none]'} role="tablist">
        {tabs.map(([k, n]) => (
          <button key={k} role="tab" aria-selected={t === k} aria-label={n + (cnt[k] > 0 ? ' ' + cnt[k] : '')} onClick={() => go(k)}
            className={phone ? `relative grid place-items-center min-w-0 h-11 px-1 border-b-2 text-[12px] cursor-pointer transition-colors ${t === k ? 'border-primary text-primary font-semibold' : 'border-transparent text-muted'}`
              : `flex flex-none items-center gap-1.5 h-10 touch-44 px-3 border-b-2 text-[12.5px] whitespace-nowrap cursor-pointer transition-colors ${t === k ? 'border-primary font-semibold' : 'border-transparent text-muted hover:text-fg'}`}>
            {phone ? <span className="text-center leading-[1.15] break-words max-w-full">{SH[k]}</span> : n}
            {cnt[k] > 0 && (phone ? <span className="absolute top-0 right-0 min-w-4 h-4 px-1 rounded-full bg-surface border border-line text-fg font-bold text-[10px] leading-4 num" aria-hidden>{cnt[k]}</span> : <span className="tag">{cnt[k]}</span>)}
          </button>
        ))}
      </div>
      {(t === 'need' || t === 'debt') && !phone && viec}
      {mgr && S.sug.length > 0 && <div className="alert warn mx-2.5 mt-2"><div className="flex-1"><b>{S.sug.length} gợi ý giá bán</b> chờ duyệt (giá vốn lệch &gt; 5%)</div><button className="btn sm" onClick={() => setDlg({ k: 'sug' })}>Xem và áp giá</button></div>}

      {t === 'need' ? <NeedTab onOpen={open} /> : t === 'debt' ? <SupTab key={ncc ?? ''} sid0={ncc} onPay={(sid, nos) => setDlg({ k: 'pay', sid, nos })} onPre={(sid) => setDlg({ k: 'pp', sid })} onPn={(sid, late) => open({ sid, late })} onPrint={setPrt} onOpen={(no) => go('pn', no)} onGo={(k, fk, qq) => { go(k); setF(fk); setQ(qq); }} /> : <>
        {phone ? <div className="px-2.5 pt-2"><PhoneBar n={rows.length} unit="phiếu" onClear={() => { setF('all'); setKf('all'); setMr({ k: '30' }); }}
          search={<input className="fld flex-1 min-w-0 touch-in" aria-label="Tìm" placeholder="Tìm số phiếu, NCC, hàng" value={q} onChange={(e) => setQ(e.target.value)} />}
          tags={[...(f !== 'all' ? [['f', FL[f] ?? f, () => setF('all')] as PTag] : []), ...(t === 'tn' && kf !== 'all' ? [['kf', { tra: 'Trả', doi: 'NCC đổi', sua: 'NCC sửa' }[kf], () => setKf('all')] as PTag] : []), ...(dr && mr.k !== '30' && !(t === 'pn' && (f === 'wait' || f === 'owe' || f === 'due')) ? [['mr', 'Ngày: ' + mrTxt(mr), () => setMr({ k: '30' })] as PTag] : [])]}
          filters={(close) => <>{tools && <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Lọc">{tools}</div>}{dr}{viec && <div onClick={(e) => { if ((e.target as HTMLElement).closest('[data-close]')) close(); }}>{viec}</div>}{!tools && !dr && !viec && <span className="text-muted">Tab này không có lọc</span>}</>}
          tools={acts || (mgr && xl) ? <>{acts}{pkBtn}{mgr && xl && <XlBtn {...xl} />}</> : undefined}
          right={mgr && xl && picked.length > 0 && <button className="btn sm" id="pn-selxl" onClick={() => setXlSel(true)}>Xuất {picked.length} {xl.unit}</button>} />
          {mgr && xl && xlSel && <XlExport cfg={xl} sc="sel" onClose={() => setXlSel(false)} />}</div>
        : <div className="flex flex-col gap-1.5 px-2.5 py-2">{/* MH-13 W1: 2 hàng — tìm + lọc + nút tạo · ngày + việc + Chọn + Excel */}
          <div className="flex flex-wrap items-center gap-1.5">
            <input className="fld !w-auto flex-1 min-w-[200px] max-w-[420px] touch-in" aria-label="Tìm" placeholder="Tìm số phiếu, NCC, số HĐ, tên hàng" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Lọc">{tools}</div>
            {acts && <div className="flex flex-wrap items-center gap-1 ml-auto">{acts}</div>}
          </div>
          {(dr || viec || (mgr && xl)) && <div className="flex flex-wrap items-center gap-1.5">
            {dr && <div className="flex-none">{dr}</div>}{viec}<span className="flex-1" />
            {mgr && xl && <>{picked.length > 0 && <span className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-2 px-2 py-0.5 text-[12.5px]" data-testid="pn-selbar">
              <b>{picked.length} {xl.unit} đã chọn</b><button className="btn sm" id="pn-selxl" onClick={() => setXlSel(true)}>Xuất Excel</button><button className="btn sm ghost" onClick={() => setPick({})}>Bỏ chọn</button></span>}
              {pkBtn}<XlBtn {...xl} />{xlSel && <XlExport cfg={xl} sc="sel" onClose={() => setXlSel(false)} />}</>}
          </div>}
        </div>}
        <main className="flex-1 min-h-0 grid lg:grid-cols-[340px_minmax(0,1fr)] border-t border-line">
          <div className={`overflow-auto lg:border-r border-line ${det ? 'max-lg:hidden' : ''}`} aria-label="Danh sách">
            {!rows.length && none}
            {rows.map((r) => <div key={r.id} className="flex items-stretch border-b border-line [content-visibility:auto] [contain-intrinsic-size:auto_60px]">{/* MH-13: hàng nghìn phiếu — phần ngoài màn không vẽ */}
              {mgr && xl && pk && <label className="grid flex-none w-11 place-items-center cursor-pointer"><input type="checkbox" data-testid="pn-pick" aria-label={`Chọn ${r.id} để xuất Excel`} checked={!!pick[r.id]} onChange={(e) => setPick({ ...pick, [r.id]: e.target.checked })} /></label>}
              <button onClick={() => { setSel(r.id); setDet(true); }} aria-current={cur?.id === r.id}
                className={`flex flex-col flex-1 min-w-0 gap-0.5 text-left px-3 py-2 min-h-14 cursor-pointer hover:bg-surface-2 transition-colors ${cur?.id === r.id ? 'bg-primary/8 shadow-[inset_3px_0_0_var(--primary)]' : ''}`}>
                <span className="flex w-full items-baseline gap-2 min-w-0"><span className="flex-1 min-w-0 truncate">{r.top}</span>{r.amt != null && <b className="num whitespace-nowrap">{r.amt}</b>}</span>
                <span className="flex w-full items-start gap-2 min-w-0 text-[11.5px] text-muted"><span className="flex-1 min-w-0">{r.sub}</span>{r.right && <span className="flex-none text-right">{r.right}</span>}</span>
              </button></div>)}
          </div>
          <section className={`overflow-auto p-3 flex flex-col gap-3 ${det ? '' : 'max-lg:hidden'}`} aria-label="Chi tiết" data-testid="pur-detail">
            <button className="btn ghost sm lg:hidden self-start" onClick={() => setDet(false)}><ArrowLeft />Danh sách</button>
            {detail ?? (t === 'tn' ? <div className="m-auto max-w-[360px] text-center flex flex-col items-center gap-2 border border-dashed border-line rounded-xl p-6" data-testid="tn-empty">{/* MH-13 W6 */}
              <b>Chưa có phiếu trả NCC{f !== 'all' ? ' ở bước này' : ''}</b><span className="text-[12.5px] text-muted">Trả hàng lỗi / thừa cho NCC, trừ vào công nợ hoặc NCC hoàn tiền.</span>
              <button className="btn pri" onClick={() => setGom({})}>+ Trả NCC</button></div> : <div className="text-muted max-lg:hidden">{rows.length ? 'Chọn một mục bên trái' : 'Chi tiết phiếu hiện ở đây'}</div>)}
          </section>
        </main>
      </>}

      <Drawer open={drawer} onClose={() => setDrawer(false)} />
      {pn && <PurModal init={pn} onClose={() => setPn(null)} onDone={(no) => { setTab('pn'); setF('all'); setSel(no); setDet(true); }} />}
      {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
      {dlg?.k === 'pay' && <PayDebtModal sid={dlg.sid} nos={dlg.nos} onClose={() => setDlg(null)} onPrint={setPrt} />}
      {dlg?.k === 'pp' && <PrepayModal sid={dlg.sid} po={dlg.po} onClose={() => setDlg(null)} />}{/* PTT-1 */}
      {dlg?.k === 'lay' && S.po.find((x) => x.no === dlg.no) && <LayModal o={S.po.find((x) => x.no === dlg.no)!} onClose={() => setDlg(null)} />}
      {dlg?.k === 'xe' && <XeModal o={dlg.no ? S.po.find((x) => x.no === dlg.no) ?? null : null} onClose={() => setDlg(null)} onDone={(no) => go('dm', no)} />}
      {tm && <TemModal rows={tm.rows} kind="sp" lot={tm.lot} from={tm.from} onClose={() => setTm(null)} />}
      {dlg?.k === 'gh' && (() => { const x = S.rc.find((y) => y.no === dlg.no); return x && <GhModal r={x} onClose={() => setDlg(null)} onPrint={setPrt} />; })()}
      {dlg?.k === 'dcn' && (() => { const x = S.rc.find((y) => y.no === dlg.no); return x && <DcnModal r={x} onClose={() => setDlg(null)} />; })()}
      {dlg?.k === 'ret' && <ReturnModal no={dlg.no} onClose={() => setDlg(null)} onDone={(no) => go('tn', no)} />}
      {dlg?.k === 'sug' && <SugModal onClose={() => setDlg(null)} />}
      {gom && <TnGomModal t={gom.t} pre={gom.pre} onClose={() => setGom(null)} onDone={(no) => { setTab('tn'); setF(gom.t ? f : 'gom'); setSel(no); setDet(true); }} />}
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
    <Modal ce fit size={doc ? 'lg' : undefined} title={<>Trả nợ NCC · {s.name} <HelpBtn id="pay" /></>} onClose={onClose} footer={<><Need t={doc && !al.length && 'Tick ít nhất một phiếu cần trả'} /><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" disabled={busy || (doc && !al.length)} aria-busy={busy} data-testid="pay-ok" onClick={ok}>{busy ? 'ĐANG LƯU…' : `XÁC NHẬN ĐÃ TRẢ ${doc ? al.length + ' PHIẾU · ' : ''}${fmt(tot)}đ`}</button></>}>
      {err && <div className="alert bad mb-2" role="alert">{err}</div>}
      <div className="flex gap-1.5 mb-2" role="radiogroup" aria-label="Cách trả" data-testid="pay-mode">
        <button role="radio" aria-checked={!doc} id="pm-old" data-k="g" className={`btn sm ${!doc ? 'pri' : ''}`} onClick={() => setDoc(false)}>Gạch nợ cũ trước<K>Alt+G</K></button>
        <button role="radio" aria-checked={doc} id="pm-doc" data-k="t" className={`btn sm ${doc ? 'pri' : ''}`} onClick={() => setDoc(true)}>Theo phiếu nhập<K>Alt+T</K></button></div>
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
            {dc === 'pin' ? <div className="text-[11.5px] mt-0.5" data-testid="pay-dpin">Lùi quá 7 ngày: cần PIN Chủ {appr ? <b><Check className="inline size-3.5 align-[-2px]" aria-hidden /> đã duyệt</b> : <button className="btn sm" onClick={() => setPin(true)}>Nhập PIN Chủ</button>}</div>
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
    <Modal ce fit title={'Trả hàng NCC · từ ' + no} onClose={onClose}
      footer={<><Need t={!val && 'Gõ số lượng trả ở ít nhất một dòng'} /><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" disabled={!val || busy} aria-busy={busy} data-testid="tn-ok" onClick={ok}>{busy ? 'ĐANG LƯU…' : `LẬP PHIẾU TRẢ${val ? ' ' + fmt(val) + 'đ' : ' NCC'}`}</button></>}>
      {err && <div className="alert bad mb-2" role="alert">{err}</div>}
      <table className="w-full text-[12.5px] border-collapse"><thead><tr className="border-b border-line"><Th>Hàng</Th><Th r>Đã nhập</Th><Th r>Giá nhập thực</Th><Th r>SL trả</Th></tr></thead>
        <tbody>{r.lines.map((l, i) => <tr key={i} className="border-b border-line"><Td>{nameSp(l)}<QcSub l={l} /></Td><Td r>{l.qty} {l.unit}{l.ret ? ` (đã trả ${l.ret})` : ''}</Td><Td r>{fmt(l.real ?? l.net ?? 0)}</Td>
          <td className="text-right py-1"><NumInput className="fld !h-7 !w-20 text-right num" aria-label={'SL trả ' + nameOf(l)} value={q[i]} onCommit={(v) => setQ(q.map((x, j) => (j === i ? Math.max(0, Math.min(l.qty - (l.ret ?? 0), v ?? 0)) : x)))} /></td></tr>)}</tbody></table>
      <div className="grid gap-3 sm:grid-cols-2 mt-3">
        <div role="radiogroup" aria-label="Lý do"><span className="lbl">Lý do</span><div className="flex flex-wrap gap-1">{['Hàng lỗi', 'Giao thừa', 'Sai quy cách', 'Khác'].map((w) => <button key={w} role="radio" aria-checked={why === w} className={`btn sm ${why === w ? 'pri' : ''}`} onClick={() => setWhy(w)}>{w}</button>)}</div></div>
        <div role="radiogroup" aria-label="Xử lý tiền"><span className="lbl">Xử lý tiền</span><div className="flex gap-1">{(r.sid ? [['debt', 'Trừ vào nợ NCC'], ['cash', 'NCC hoàn tiền']] as const : [['cash', 'NCC hoàn tiền']] as const).map(([k, n]) => <button key={k} role="radio" aria-checked={how === k} className={`btn sm ${how === k ? 'pri' : ''}`} onClick={() => setHow(k)}>{n}</button>)}</div></div>
      </div>
      <p className="mt-3">Giá trị trả: <b className="num text-[18px]">{fmt(val)}đ</b> <span className="text-[11.5px] text-muted">(theo giá nhập thực của phiếu gốc · trừ kho ngay)</span></p>
    </Modal>
  );
}

