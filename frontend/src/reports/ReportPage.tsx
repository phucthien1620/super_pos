/* R1 ☰ › Báo cáo #/bao-cao (DUYỆT WIREFRAME R1 bao-cao.html, "đồng ý R-C1"): chỉ Chủ / Người nhà. 4 tab Doanh thu · lãi · Bán chạy / chậm · Công nợ ·
   Quỹ & tồn; kỳ dùng chung (Hôm nay mặc định); Xuất Excel (Người nhà cần PIN Chủ) · In A4. Máy chủ reports/* tính thẳng từ HĐ / sổ.
   GY-C2 ("đồng ý GY-C1…C4", gop-y-1.html phần 2 + 6): kỳ Năm nay / Năm trước dương lịch / âm lịch (cột theo tháng) · chia theo Khách hàng / Nhóm khách ·
   tab Mua hàng (theo NCC / nhóm hàng).
   R2 ("đồng ý R2-C1…C3", bao-cao-2.html · t121): chia theo Thương hiệu ở Doanh thu / Mua ("Chưa có thương hiệu" cuối; bấm dòng doanh thu → Bán chạy / chậm lọc sẵn) · lọc Thương hiệu ở Bán chạy / chậm (cả hai danh sách).
   Biểu đồ: 2 chuỗi cùng đơn vị đồng (một trục), màu --series-1 / --series-2 đã chạy kiểm màu người mù màu cả nền sáng / tối; chạm cột → số + chọn dòng bảng. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, Menu, Printer, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { api, ApiErr, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import { dmy } from '../lib/pur';
import { fold } from '../lib/codes';
import { KYS, kyRange, kyYear, pct, yearTxt, type Buy, type Debts, type Items, type Ky, type Over, type Sales, type Slow } from '../lib/report';
import { PinModal } from '../pos/Modals';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { KeysBtn, usePageKeys } from '../ui/Keys';
import { PrintModal, type PrintDoc } from '../ui/Print';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { SvcTab, type SvcRep } from './SvcRep';

type Tab = 'dt' | 'mua' | 'hang' | 'no' | 'tq' | 'dv';
const TABS: [Tab, string, string][] = [['dt', 'Doanh thu · lãi', 'Doanh thu'], ['mua', 'Mua hàng', 'Mua'], ['hang', 'Bán chạy / chậm', 'Hàng'], ['no', 'Công nợ', 'Nợ'], ['tq', 'Quỹ & tồn', 'Quỹ'], ['dv', 'Dịch vụ', 'Dịch vụ']]; /* DV-11 */
const XT: Record<Tab, string> = { dt: 'sales', mua: 'buy', hang: 'items', no: 'debts', tq: 'overview', dv: 'svc' };
const BYS: [Sales['by'], string][] = [['ngay', 'Ngày'], ['nhom', 'Nhóm hàng'], ['th', 'Thương hiệu'], ['nguoi', 'Người bán'], ['tt', 'Hình thức thanh toán'], ['khach', 'Khách hàng'], ['nhomk', 'Nhóm khách']];
const WALK = 'Khách mua nhanh';
const MBYS: [Buy['by'], string][] = [['ncc', 'Theo NCC'], ['nhom', 'Nhóm hàng'], ['th', 'Thương hiệu']];
const msg = (e: unknown) => (e instanceof ApiErr ? e.message : String(e));
const qs = (o: Record<string, string | number>) => new URLSearchParams(Object.entries(o).map(([k, v]) => [k, String(v)])).toString();
const N = ({ v }: { v: number }) => <span className="num whitespace-nowrap">{fmt(v)}</span>;
const Card = ({ k, v, s, id }: { k: string; v: React.ReactNode; s?: React.ReactNode; id?: string }) =>
  <div className="rounded-lg border border-line bg-surface px-2.5 py-2 min-w-0" data-card={id}><div className="text-[11.5px] text-muted truncate" title={k}>{k}</div>
    <div className="text-[18px] font-bold num whitespace-nowrap">{v}</div>{s != null && <div className="text-[11.5px] text-muted">{s}</div>}</div>;
const Chips = <T extends string | number>({ v, set, opts, lb, id }: { v: T; set: (x: T) => void; opts: [T, string][]; lb: string; id: string }) =>
  <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={lb} data-testid={id}>{opts.map(([k, n]) =>
    <button key={k} role="radio" aria-checked={v === k} data-v={k} className={`btn sm whitespace-nowrap ${v === k ? 'pri' : ''}`} onClick={() => set(k)}>{n}</button>)}</div>;

export function ReportPage() {
  const pos = usePos(), mgr = pos.role !== 'nv';
  const [tab, setTab] = useState<Tab>('dt'), [ky, setKy] = useState<Ky>('hn'), [cf, setCf] = useState(''), [ct, setCt] = useState('');
  const [by, setBy] = useState<Sales['by']>('ngay'), [sort, setSort] = useState<'dt' | 'sl' | 'lai'>('dt'), [cat, setCat] = useState(''), [brand, setBrand] = useState(''), [days, setDays] = useState(30);
  const [al, setAl] = useState(false), [mby, setMby] = useState<Buy['by']>('ncc');
  const [drawer, setDrawer] = useState(false), [pin, setPin] = useState(false), [prt, setPrt] = useState<PrintDoc | null>(null);
  const year = ky === 'nn' || ky === 'nt' ? kyYear(ky, al) : null, [from, to] = year ? [year.from, year.to] : kyRange(ky, cf, ct), on = !MOCK && mgr;
  const cut: Record<string, string> = year ? { cuts: year.cuts.join(',') } : {}, lab = (d: string) => (year ? year.lab[year.cuts.indexOf(d)] ?? dmy(d) : dmy(d));
  const q = <T,>(k: string, path: string, p: Record<string, string | number>, en: boolean) => useQuery({ queryKey: ['rep', k, p], queryFn: () => api.get<T>(`reports/${path}?${qs(p)}`), enabled: on && en, placeholderData: (x) => x }); // eslint-disable-line react-hooks/rules-of-hooks
  const sales = q<Sales>('s', 'sales', { from, to, by, ...cut }, tab === 'dt');
  const buy = q<Buy>('b', 'buy', { from, to, by: mby, ...cut }, tab === 'mua');
  const items = q<Items>('i', 'items', { from, to, sort, cat, brand }, tab === 'hang');
  const slow = q<Slow>('w', 'slow', { days, cat, brand }, tab === 'hang');
  const debts = q<Debts>('d', 'debts', {}, tab === 'no');
  const over = q<Over>('o', 'overview', { from, to }, tab === 'tq');
  const svc = q<SvcRep>('v', 'svc', { from, to }, tab === 'dv');
  const err = [sales, buy, items, slow, debts, over, svc].find((x) => x.isError)?.error;
  usePageKeys([['Alt+1 … Alt+6', 'Đổi tab báo cáo']]);
  const xls = async (appr?: string) => {
    if (pos.role !== 'chu' && !appr) { setPin(true); return; }
    try { const f = await api.download('reports/xlsx', `bao-cao-${XT[tab]}.xlsx`, { tab: XT[tab], from, to, by: tab === 'mua' ? mby : by, ...cut, kyl: kyTxt, sort, cat, brand, days, appr }); pos.toast(`Đã xuất ${f} · đã ghi nhật ký${appr ? ' (Chủ duyệt)' : ''}`); }
    catch (e) { pos.toast('Chưa xuất được: ' + msg(e)); }
  };
  const kyTxt = year ? yearTxt(year) : `${dmy(from)}${from !== to ? ' → ' + dmy(to) : ''}`;
  const print = () => {
    const base = { def: 'A4' as const, opts: ['store' as const] };
    if (tab === 'dt' && sales.data) { const s = sales.data, c = s.cards;
      setPrt({ ...base, type: 'Báo cáo doanh thu', title: 'BÁO CÁO DOANH THU · LÃI', date: kyTxt, cols: [{ k: 'k', t: BYS.find((b) => b[0] === s.by)![1], main: true }, { k: 'dt', t: 'Doanh thu', m: true }, { k: 'lai', t: 'Lãi', m: true }, { k: 'hd', t: 'Số HĐ', r: true }],
        lines: s.rows.map((r) => ({ k: s.by === 'ngay' ? lab(r.k) : r.k, dt: r.dt, lai: r.lai, hd: r.hd, l80: '' })),
        totals: [['Doanh thu thuần', c.dt], ['Lãi gộp ' + pct(c.dt, c.lai), c.lai, 'big'], ['Số HĐ', c.hd], ['Hàng trả', c.ret]] }); }
    else if (tab === 'mua' && buy.data) { const b = buy.data, c = b.cards;
      setPrt({ ...base, type: 'Báo cáo mua hàng', title: 'BÁO CÁO MUA HÀNG', date: kyTxt, cols: [{ k: 'k', t: MBYS.find((x) => x[0] === b.by)![1].replace('Theo ', ''), main: true }, { k: 'pn', t: 'Số PN', r: true }, { k: 'mua', t: 'Giá trị mua', m: true }, { k: 'tra', t: 'Trả hàng', m: true }, { k: 'thuan', t: 'Mua thuần', m: true }],
        lines: b.rows.map((r) => ({ k: r.k, pn: r.pn, mua: r.mua, tra: r.tra, thuan: r.thuan, l80: '' })), totals: [['Tổng mua', c.mua], ['Trả hàng NCC', c.tra], ['Đã trả tiền', c.paid], ['Nợ NCC hiện tại', c.no, 'big']] }); }
    else if (tab === 'hang' && items.data) setPrt({ ...base, type: 'Báo cáo bán chạy', title: 'HÀNG BÁN CHẠY' + [brand, cat].filter(Boolean).map((x) => ' · ' + x.toUpperCase()).join(''), date: kyTxt,
      cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL', r: true }, { k: 'dt', t: 'Doanh thu', m: true }, { k: 'lai', t: 'Lãi', m: true }],
      lines: items.data.rows.map((r) => ({ name: r.name, q: `${fmt(r.q)} ${r.unit}`, dt: r.dt, lai: r.lai, l80: '' })) });
    else if (tab === 'no' && debts.data) { const d = debts.data;
      setPrt({ ...base, type: 'Báo cáo công nợ', title: 'CÔNG NỢ', date: 'hiện tại', cols: [{ k: 'name', t: 'Khách', main: true }, { k: 'age', t: 'HĐ nợ cũ nhất', r: true }, { k: 'debt', t: 'Nợ', m: true }],
        lines: d.kh.top.map((r) => ({ name: r.name, age: r.age + ' ngày', debt: r.debt, l80: '' })), totals: [['Khách nợ tiệm', d.kh.total, 'big'], ['Tiệm nợ NCC', d.ncc.total], ['NCC quá hạn', d.ncc.over]] }); }
    else if (tab === 'tq' && over.data) { const o = over.data;
      setPrt({ ...base, type: 'Báo cáo quỹ & tồn', title: 'QUỸ & TỒN', date: kyTxt, totals: [['Tiền mặt', o.cash.tm], ['Ngân hàng', o.cash.nh], ['Thu trong kỳ', o.thu], ['Chi trong kỳ', o.chi], ['Giá trị tồn (vốn)', o.stock, 'big']] }); }
  };
  return (
    <div className="flex flex-col h-dvh" onKeyDown={(e) => { const i = +e.key - 1; if (e.altKey && i >= 0 && i < TABS.length) { e.preventDefault(); setTab(TABS[i][0]); } }}>
      <header className="flex items-center gap-2 h-12 px-2.5 bg-surface border-b border-line flex-none">
        <button className="btn ghost ib" onClick={() => setDrawer(true)} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
        <span className="grid place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold max-sm:hidden">SP</span>
        <b className="text-[13px] whitespace-nowrap max-sm:hidden">Báo cáo</b>
        <div className="flex gap-1 min-w-0 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Báo cáo">{TABS.map(([k, n, sh]) =>
          <button key={k} role="tab" data-tab={k} aria-selected={tab === k} aria-label={n} className={`btn sm whitespace-nowrap flex-none ${tab === k ? 'pri' : ''}`} onClick={() => setTab(k)}><span className="max-sm:hidden">{n}</span><span className="sm:hidden">{sh}</span></button>)}</div>
        <span className="flex-1" /><a className="btn flex-none" href="#/" aria-label="Bán hàng"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a>
      </header>
      <div className="flex-1 min-h-0 overflow-auto p-2.5 flex flex-col gap-2.5 [&>*]:shrink-0" data-testid="rp" /* GY-C2: khung bảng cuộn ngang không bị co dọc (dòng bị che ở điện thoại) */>
        {!mgr ? <p className="border-2 border-line rounded-lg p-3 m-0" data-testid="rp-nv">Báo cáo có vốn, lãi: chỉ Chủ / Người nhà.</p>
          : MOCK ? <p className="text-muted m-0" data-testid="rp-mock">Báo cáo cần máy chủ (bản thật).</p> : <>
          <div className={`flex flex-wrap items-center gap-1.5 ${tab === 'no' ? 'opacity-50' : ''}`}>
            <Chips id="rp-ky" lb="Kỳ" v={ky} set={setKy} opts={KYS} />
            {year && <Chips id="rp-lich" lb="Lịch" v={al ? 'al' : 'dl'} set={(v) => setAl(v === 'al')} opts={[['dl', 'Dương lịch'], ['al', 'Âm lịch']]} />}
            {ky === 'tc' && <><label className="text-[12px] inline-flex items-center gap-1">Từ <input type="date" id="rp-f" className="fld !h-8 !w-auto" max={to} value={cf || from} onChange={(e) => setCf(e.target.value)} /></label>
              <label className="text-[12px] inline-flex items-center gap-1">đến <input type="date" id="rp-t" className="fld !h-8 !w-auto" min={from} value={ct || to} onChange={(e) => setCt(e.target.value)} /></label></>}
            <span className="flex-1" />
            <button className="btn sm" data-testid="rp-xls" onClick={() => void xls()}><FileSpreadsheet />Xuất Excel</button>
            <button className="btn sm" data-testid="rp-print" onClick={print}><Printer />In A4</button>
          </div>
          <span className="text-[11.5px] text-muted" data-testid="rp-kyl">{tab === 'no' ? 'Công nợ: số hiện tại (kỳ không áp dụng)' : tab === 'hang' ? `Bán chạy: ${kyTxt} · bán chậm tính từ hôm nay lùi N ngày` : 'Kỳ: ' + kyTxt + (year ? ` · ${year.cuts.length} tháng` : '')}</span>
          {err && <p className="alert bad m-0" role="alert">{msg(err)}</p>}
          {tab === 'dt' && sales.data && <SalesTab s={sales.data} by={by} setBy={setBy} lab={year ? lab : undefined} onBrand={(b) => { setBrand(b); setCat(''); setTab('hang'); pos.toast('Bán chạy / chậm · thương hiệu ' + b); }} />}
          {tab === 'dt' && <HhTable from={from} to={to} />}
          {tab === 'mua' && buy.data && <BuyTab b={buy.data} by={mby} setBy={setMby} lab={year ? lab : undefined} />}
          {tab === 'hang' && <HangTab it={items.data} sl={slow.data} sort={sort} setSort={setSort} cat={cat} setCat={setCat} brand={brand} setBrand={setBrand} days={days} setDays={setDays} />}
          {tab === 'no' && debts.data && <NoTab d={debts.data} />}
          {tab === 'tq' && over.data && <TqTab o={over.data} />}
          {tab === 'dv' && svc.data && <SvcTab r={svc.data} />}
        </>}
      </div>
      {pin && <PinModal chu msg="Người nhà xuất file Excel" onClose={() => setPin(false)} onOk={(t) => { setPin(false); void xls(t); }} />}
      {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
      <Drawer open={drawer} onClose={() => setDrawer(false)} />
    </div>
  );
}

const TH = 'text-right font-medium px-2 whitespace-nowrap';
/* KH-1C6 Hoa hồng giới thiệu theo kỳ: mỗi người một dòng (đã trừ trả hàng), còn = tổng mọi kỳ − đã trả; Enter / bấm → hồ sơ tab Mua hộ / Giới thiệu.
   Điện thoại: ẩn cột số HĐ / tiền hàng, ghi nhỏ dưới tên. Không có ai trong kỳ thì không hiện. */
interface HhRow { cid: string; name: string; n: number; goods: number; hh: number; paid: number; left: number }
function HhTable({ from, to }: { from: string; to: string }) {
  const d = useQuery({ queryKey: ['rep', 'hh', from, to], queryFn: () => api.get<{ rows: HhRow[] }>(`sales/hh?from=${from}&to=${to}`), placeholderData: (x) => x }).data;
  if (!d?.rows.length) return null;
  const go = (r: HhRow) => { location.hash = `#/doi-tac?kh=${encodeURIComponent(r.cid)}&sub=role`; };
  return <section className="flex flex-col gap-1" data-testid="rp-hh"><b className="text-[13px]">Hoa hồng giới thiệu</b>
    <div className="overflow-x-auto rounded-lg border border-line"><table className="w-full border-collapse text-[12.5px]">
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5">Người giới thiệu</th><th className={TH + ' max-sm:hidden'}>Số HĐ</th>
        <th className={TH + ' max-sm:hidden'}>Tiền hàng</th><th className={TH}>Hoa hồng</th><th className={TH}>Đã trả</th><th className={TH}>Còn</th></tr></thead>
      <tbody>{d.rows.map((r) => <tr key={r.cid} data-hh={r.cid} tabIndex={0} onClick={() => go(r)} onKeyDown={(e) => e.key === 'Enter' && go(r)}
        className="border-b border-line cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2">
        <td className="px-2 py-1.5 min-w-0 [overflow-wrap:anywhere]">{r.name}<span className="sm:hidden block text-[11px] text-muted num">{r.n} HĐ · {fmt(r.goods)}</span></td>
        <td className="px-2 text-right num max-sm:hidden">{r.n}</td><td className="px-2 text-right max-sm:hidden"><N v={r.goods} /></td>
        <td className="px-2 text-right"><N v={r.hh} /></td><td className="px-2 text-right"><N v={r.paid} /></td><td className="px-2 text-right font-bold"><N v={r.left} /></td></tr>)}</tbody></table></div>
    <p className="text-[11.5px] text-muted m-0">Hoa hồng đã trừ phần hàng trả. "Còn" tính mọi kỳ. Bấm dòng (Enter) → hồ sơ tab Mua hộ / Giới thiệu.</p></section>;
}
/* HM-1C4 Bổ sung vốn (chỉ Chủ): mọi dòng HĐ thiếu vốn (mọi kỳ) gộp theo hàng + đơn vị, điền sẵn vốn hiện tại, trống = bỏ qua;
   xem trước lãi từng hàng ("lỗ" khi vốn > giá bán) + "Lãi tăng" dưới bảng; Enter lưu, Esc đóng. HĐ không sửa. */
interface SupRow { k: string; pid: string; name: string; unit: string; n: number; q: number; rev: number; cur: number | null; nos: string[]; tm?: number; whoName?: string }
/* HM-1C4 · DV-12C4: dòng công (k L…) kèm người làm + thời gian, vốn điền sẵn = gợi ý theo thời gian; Người nhà chốt được dòng công, vốn hàng chỉ Chủ */
export function SupModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), qc = useQueryClient(), [v, setV] = useState<Record<string, number | null>>({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const d = useQuery({ queryKey: ['rep', 'sup'], queryFn: () => api.get<{ rows: SupRow[] }>('reports/sup') });
  const chu = pos.role === 'chu', all = d.data?.rows ?? [], rows = chu ? all : all.filter((r) => r.k.startsWith('L')), val = (r: SupRow) => (r.k in v ? v[r.k] : r.cur);
  const lai = (r: SupRow) => { const c = val(r); return c == null ? null : r.rev - c * r.q; };
  const add = rows.reduce((a, r) => a + (lai(r) ?? 0), 0), n = rows.filter((r) => val(r) != null).length;
  const save = async () => {
    if (!n) { setErr('Chưa điền vốn hàng nào'); return; }
    setBusy(true); setErr('');
    try { const r = await api.post<{ n: number }>('reports/sup', { rows: rows.map((x) => ({ k: x.k, cost: val(x) })) }); pos.toast(`Đã bổ sung vốn ${r.n} dòng HĐ · lãi tăng ${fmt(add)}đ · HĐ không sửa, đã ghi nhật ký`); void qc.invalidateQueries({ queryKey: ['rep'] }); onClose(); }
    catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  return <Modal size="lg" title="Bổ sung vốn · dòng HĐ đã bán thiếu vốn" onClose={onClose}
    footer={<>{err && <span className="mr-auto text-[12.5px] text-danger" role="alert">{err}</span>}<button className="btn" onClick={onClose}>Đóng</button>
      <button className="btn pri" id="sup-ok" data-save disabled={busy || !rows.length} onClick={() => void save()}>Lưu {n} hàng · Enter</button></>}>
    <div className="flex flex-col gap-2 text-[12.5px]" data-testid="sup" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).matches('input')) { e.preventDefault(); void save(); } }}>
      <p className="m-0 text-muted">Mọi kỳ. Ô vốn điền sẵn vốn hiện tại (theo đơn vị bán; dòng công: phút × lương / giờ người làm), sửa được; để trống = bỏ qua. HĐ không sửa, vốn ở Hàng hoá không đổi.{!chu && all.length > rows.length && ` Còn ${all.length - rows.length} hàng thiếu vốn: chỉ Chủ bổ sung.`}</p>
      {d.isError && <p className="alert bad m-0">{msg(d.error)}</p>}
      {d.data && !rows.length && <p className="m-0">Không còn dòng HĐ nào thiếu vốn.</p>}
      {/* điện thoại: mỗi hàng một thẻ — tên dòng riêng, dưới là SL · ô vốn · lãi (không bóp cột tên) */}
      {!!rows.length && <div className="rounded-lg border border-line" role="table" aria-label="Dòng thiếu vốn">
        <div role="row" className="grid grid-cols-[minmax(0,1fr)_72px_96px_118px_96px] max-sm:hidden gap-x-2 px-2 py-1.5 text-[11.5px] text-muted border-b border-line">
          <span role="columnheader">Hàng</span><span role="columnheader" className="text-right">SL</span><span role="columnheader" className="text-right">Doanh thu</span>
          <span role="columnheader" className="text-right">Vốn / đv</span><span role="columnheader" className="text-right">Lãi</span></div>
        {rows.map((r) => { const l = lai(r); return <div key={r.k} role="row" data-sup={r.k}
          className="grid grid-cols-[minmax(0,1fr)_72px_96px_118px_96px] max-sm:grid-cols-[auto_minmax(0,1fr)_auto] gap-x-2 gap-y-1 items-center px-2 py-1.5 border-b border-line last:border-0">
          <span role="cell" className="min-w-0 [overflow-wrap:anywhere] max-sm:col-span-full"><b>{r.name}</b><span className="block text-[11px] text-muted">{r.whoName != null && <span data-testid="sup-tm">{r.whoName || 'chưa giao thợ'} · {r.tm ? r.tm + ' phút' : 'chưa ghi thời gian'} · </span>}{r.n} dòng · {r.nos.join(', ')}{r.n > r.nos.length && '…'}<span className="sm:hidden"> · doanh thu {fmt(r.rev)}</span></span></span>
          <span role="cell" className="text-right num whitespace-nowrap max-sm:text-left">{fmt(r.q)} {r.unit}</span><span role="cell" className="text-right max-sm:hidden"><N v={r.rev} /></span>
          <span role="cell"><NumInput money className="fld !h-8 text-right num w-full" aria-label={'Vốn / ' + r.unit + ' ' + r.name} placeholder="vốn / đv" value={val(r)} live={(x) => setV((o) => ({ ...o, [r.k]: x }))} onCommit={(x) => setV((o) => ({ ...o, [r.k]: x }))} /></span>
          <span role="cell" className={`text-right num whitespace-nowrap ${l != null && l < 0 ? 'font-bold' : ''}`} data-lai>{l == null ? <span className="text-muted">lãi —</span> : <><span className="sm:hidden text-muted font-normal">lãi </span>{fmt(l)}{l < 0 && ' · lỗ'}</>}</span></div>; })}
      </div>}
      {!!rows.length && <p className="m-0 text-right" data-testid="sup-add">Lãi tăng <b className="num">{fmt(add)}đ</b> ({n} / {rows.length} hàng có vốn)</p>}
    </div>
  </Modal>;
}
const hit = (q: string, ...xs: (string | undefined)[]) => { const k = fold(q).toLowerCase().replace(/\s/g, ''); return !k || xs.some((x) => fold(x).toLowerCase().replace(/\s/g, '').includes(k)); };
function SalesTab({ s, by, setBy, lab: lab0, onBrand }: { s: Sales; by: Sales['by']; setBy: (b: Sales['by']) => void; lab?: (d: string) => string; onBrand: (b: string) => void }) {
  const c = s.cards, [sel, setSel] = useState<string | null>(null), [miss, setMiss] = useState(false), [sup, setSup] = useState(false), chu = usePos().role === 'chu';
  const lab = lab0 ?? ((d: string) => (s.week ? 'tuần ' : '') + dmy(d));
  const cur = s.days.find((x) => x.d === sel);
  return <>
    <div className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2" data-testid="rp-cards">
      <Card id="dt" k="Doanh thu thuần" v={fmt(c.dt)} s={<>sau trừ hàng trả <N v={c.ret} /></>} />
      <Card id="lai" k="Lãi gộp" v={fmt(c.lai)} s={pct(c.dt, c.lai) + ' doanh thu'} />
      <Card id="hd" k="Số HĐ" v={fmt(c.hd)} /><Card id="avg" k="Trung bình / HĐ" v={fmt(c.avg)} />
      <Card id="giam" k="Giảm giá đã cho" v={fmt(c.giam)} /><Card id="no" k="Bán ghi nợ" v={fmt(c.no)} s="chưa thu" />
    </div>
    {s.nMiss > 0 && <div className="alert warn flex-wrap" data-testid="rp-miss"><span className="flex-1 min-w-[200px]">{s.nMiss} dòng HĐ trong kỳ chưa có vốn: lãi của các dòng này chưa tính.</span>
      <button className="btn sm" data-testid="rp-miss-b" onClick={() => setMiss(!miss)}>{miss ? 'Ẩn' : 'Xem danh sách'}</button>
      <button className="btn sm pri" id="rp-sup" data-testid="rp-sup" onClick={() => setSup(true)}>Bổ sung vốn{!chu && ' (dòng công)'}</button>
      {miss && <div className="basis-full min-w-0 w-full flex flex-col" data-testid="rp-missl">{s.miss.map((m, i) => <div key={m.no + i} className="flex items-center gap-2 py-1 border-t border-line text-[12.5px]">
        <span className="flex-1 min-w-0 truncate"><b className="whitespace-nowrap">{m.no}</b> · {m.name}</span><a className="btn sm" href={'#/hang-hoa?ed=' + encodeURIComponent(m.pid)}>Nhập vốn</a></div>)}</div>}</div>}
    {sup && <SupModal onClose={() => { setSup(false); setTimeout(() => (document.getElementById('rp-sup') ?? document.querySelector<HTMLElement>('[data-tab=dt]'))?.focus(), 300); }} />}
    <Chart days={s.days} week={s.week} sel={sel} onSel={setSel} lab={lab} />
    <div className="text-[12.5px] min-h-5" aria-live="polite" data-testid="rp-tip">{cur ? <>{lab(cur.d)}: doanh thu <N v={cur.dt} /> · lãi <N v={cur.lai} /></> : <span className="text-muted">Rê chuột / chạm cột để xem số.</span>}</div>
    <div className="flex flex-wrap items-center gap-1.5"><span className="text-[12px] text-muted">Chia theo:</span><Chips id="rp-by" lb="Chia theo" v={by} set={setBy} opts={BYS} /></div>
    {s.by === 'khach' || s.by === 'nhomk' ? <CustTable s={s} setBy={setBy} /> :
    <div className="overflow-x-auto rounded-lg border border-line" data-testid="rp-tb"><table className="w-full border-collapse text-[12.5px]">
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5 whitespace-nowrap">{s.by === 'ngay' && lab0 ? 'Tháng' : BYS.find((b) => b[0] === s.by)![1]}</th>
        <th className={TH}>Doanh thu</th><th className={TH}>Lãi</th><th className={TH}>%</th><th className={TH}>Số HĐ</th></tr></thead>
      <tbody>{s.rows.map((r) => { const day = s.by === 'ngay', th = s.by === 'th', on = day && sel === r.k, go = day ? () => setSel(r.k) : th ? () => onBrand(r.k) : undefined;
        return <tr key={r.k} data-row={r.k} aria-selected={day ? on : undefined} onClick={go} tabIndex={th ? 0 : undefined} title={th ? `Xem hàng ${r.k} ở Bán chạy / chậm` : undefined}
          onKeyDown={th ? (e) => { if (e.key === 'Enter') { e.preventDefault(); onBrand(r.k); } } : undefined}
          className={`border-b border-line ${go ? 'cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2' : ''} ${on ? 'bg-primary/10' : ''}`}>
          <td className={`px-2 py-1.5 ${th ? 'min-w-[120px]' : 'whitespace-nowrap'}`}>{day ? lab(r.k) : r.k}</td><td className="px-2 text-right whitespace-nowrap"><N v={r.dt} />{th && <i className="hidden sm:inline-block align-middle ml-1.5 h-1.5 rounded-sm" style={{ width: Math.round(48 * Math.max(0, r.dt) / Math.max(1, ...s.rows.map((x) => x.dt))), background: 'var(--series-1)' }} aria-hidden />}</td><td className="px-2 text-right"><N v={r.lai} /></td>
          <td className="px-2 text-right num">{pct(r.dt, r.lai)}</td><td className="px-2 text-right num">{fmt(r.hd)}</td></tr>; })}
        <tr data-testid="rp-sum"><td className="px-2 py-1.5 font-bold">Cộng</td><td className="px-2 text-right font-bold"><N v={c.dt} /></td><td className="px-2 text-right font-bold"><N v={c.lai} /></td>
          <td className="px-2 text-right num">{pct(c.dt, c.lai)}</td><td className="px-2 text-right num">{fmt(c.hd)}</td></tr></tbody></table></div>}
  </>;
}

/* GY-C2 chia theo khách (tìm tên / SĐT, lọc nhóm, xếp theo cột) · nhóm khách (bấm dòng → bảng khách lọc nhóm đó). Lãi: khách có dòng chưa có vốn "— ⚠",
   nhóm có khách như vậy: số (chỉ phần đã có vốn) + ⚠. Cộng = thẻ khi không lọc. */
function CustTable({ s, setBy }: { s: Sales; setBy: (b: Sales['by']) => void }) {
  const ck = s.by === 'khach', [g, setG] = useState(''), [kq, setKq] = useState(''), [srt, setSrt] = useState<'dt' | 'lai' | 'hd'>('dt');
  const gof = (r: Sales['rows'][number]) => (r.walk ? WALK : r.grp ?? '');
  const grs = [...new Set(s.rows.filter((r) => !r.walk).map(gof))].sort((a, b) => a.localeCompare(b, 'vi'));
  const nul = (r: Sales['rows'][number]) => ck && r.miss; /* lãi không có số */
  const L = s.rows.filter((r) => !ck || ((!g || gof(r) === g) && hit(kq, r.k, r.ph)))
    .sort((a, b) => (srt === 'lai' ? (nul(b) ? -Infinity : b.lai) - (nul(a) ? -Infinity : a.lai) : b[srt] - a[srt]));
  const filt = ck && (!!g || !!kq.trim()), sum = (k: 'dt' | 'lai' | 'hd' | 'no') => (filt ? L.reduce((a, r) => a + (r[k] ?? 0), 0) : k === 'no' ? L.reduce((a, r) => a + (r.no ?? 0), 0) : s.cards[k]);
  const th = (k: typeof srt, n: string) => <th className={TH}><button className="cursor-pointer font-medium" data-s={k} aria-pressed={srt === k} onClick={() => setSrt(k)}>{n}{srt === k ? ' ↓' : ''}</button></th>;
  const go = (r: Sales['rows'][number]) => { if (!ck) { setG(r.k); setBy('khach'); } else if (!r.walk && r.cid) location.hash = '#/doi-tac?kh=' + encodeURIComponent(r.cid); };
  return <>
    {ck && <div className="flex flex-wrap items-center gap-1.5"><span className="text-[12px] text-muted">Nhóm:</span><Chips id="rp-g" lb="Lọc nhóm khách" v={g} set={setG} opts={[['', 'Tất cả'], ...grs.map((x): [string, string] => [x, x]), [WALK, WALK]]} />
      <input id="rp-kq" className="fld !h-8 flex-1 min-w-[160px]" aria-label="Tìm khách" placeholder="Tìm khách: tên · SĐT" value={kq} onChange={(e) => setKq(e.target.value)} /></div>}
    <div className="overflow-x-auto rounded-lg border border-line" data-testid="rp-tb"><table className="w-full border-collapse text-[12.5px]">
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5 whitespace-nowrap">{ck ? 'Khách' : 'Nhóm khách'}</th>
        {th('hd', 'Số HĐ')}{th('dt', 'Doanh thu')}{th('lai', 'Lãi')}<th className={TH}>% lãi</th><th className={TH}>Nợ hiện tại</th></tr></thead>
      <tbody>{L.map((r) => <tr key={r.cid ?? r.k} data-row={r.k} onClick={() => go(r)} className={`border-b border-line ${ck && r.walk ? '' : 'cursor-pointer hover:bg-surface-2'}`}>
          <td className="px-2 py-1.5 max-w-[260px] truncate" title={r.k}>{r.k}{!ck && !r.walk && <span className="text-muted"> ({r.n} khách)</span>}</td>
          <td className="px-2 text-right num">{fmt(r.hd)}</td><td className="px-2 text-right"><N v={r.dt} /></td>
          <td className="px-2 text-right whitespace-nowrap" data-miss={r.miss || undefined} title={r.miss ? 'Có dòng HĐ chưa có vốn: lãi dòng đó chưa tính' : undefined}>{nul(r) ? <span className="text-muted">— ⚠</span> : <><N v={r.lai} />{r.miss && ' ⚠'}</>}</td>
          <td className="px-2 text-right num">{nul(r) ? '—' : pct(r.dt, r.lai)}</td><td className="px-2 text-right">{r.no == null ? <span className="text-muted">—</span> : <N v={r.no} />}</td></tr>)}
        {!L.length && <tr><td colSpan={6} className="px-2 py-3 text-muted">{s.rows.length ? 'Không có khách khớp.' : 'Chưa bán hàng trong kỳ.'}</td></tr>}
        <tr data-testid="rp-sum"><td className="px-2 py-1.5 font-bold whitespace-nowrap">Cộng{filt && ' (đang lọc)'}</td><td className="px-2 text-right num font-bold">{fmt(sum('hd'))}</td>
          <td className="px-2 text-right font-bold"><N v={sum('dt')} /></td><td className="px-2 text-right font-bold"><N v={sum('lai')} /></td><td className="px-2 text-right num">{pct(sum('dt'), sum('lai'))}</td>
          <td className="px-2 text-right font-bold"><N v={sum('no')} /></td></tr></tbody></table></div>
    <p className="text-[11.5px] text-muted m-0">{ck ? 'Bấm dòng → hồ sơ Đối tác. "— ⚠": khách có dòng HĐ chưa có vốn.' : 'Bấm dòng → bảng khách của nhóm đó. "⚠": nhóm có dòng chưa có vốn, lãi chỉ cộng phần đã có vốn.'}</p>
  </>;
}

/* GY-C2 tab Mua hàng: thẻ · biểu đồ tiền mua · theo NCC (tìm tên / SĐT, bấm → Đối tác › NCC) hoặc theo nhóm hàng (tính theo dòng phiếu nhập) */
function BuyTab({ b, by, setBy, lab: lab0 }: { b: Buy; by: Buy['by']; setBy: (x: Buy['by']) => void; lab?: (d: string) => string }) {
  const c = b.cards, [sel, setSel] = useState<string | null>(null), [mq, setMq] = useState('');
  const lab = lab0 ?? ((d: string) => (b.week ? 'tuần ' : '') + dmy(d)), cur = b.days.find((x) => x.d === sel), nh = b.by !== 'ncc';
  const L = nh ? b.rows : b.rows.filter((r) => hit(mq, r.k, r.ph)), filt = !nh && !!mq.trim();
  const sum = (k: 'pn' | 'mua' | 'tra' | 'thuan' | 'paid' | 'no') => L.reduce((a, r) => a + (r[k] ?? 0), 0), th0 = sum('thuan') || 1;
  return <>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="rp-mc">
      <Card id="mua" k="Tổng mua" v={fmt(c.mua)} s={`${fmt(c.pn)} phiếu nhập`} /><Card id="tra" k="Trả hàng NCC" v={fmt(c.tra)} />
      <Card id="paid" k="Đã trả tiền" v={fmt(c.paid)} s="trong kỳ" /><Card id="mno" k="Nợ NCC hiện tại" v={fmt(c.no)} s="không theo kỳ" />
    </div>
    <Chart days={b.days.map((x) => ({ d: x.d, dt: x.mua }))} week={b.week} sel={sel} onSel={setSel} lab={lab} one="Tiền mua" />
    <div className="text-[12.5px] min-h-5" aria-live="polite" data-testid="rp-mtip">{cur ? <>{lab(cur.d)}: mua <N v={cur.mua} /></> : <span className="text-muted">Rê chuột / chạm cột để xem số.</span>}</div>
    <div className="flex flex-wrap items-center gap-1.5"><span className="text-[12px] text-muted">Chia theo:</span><Chips id="rp-mby" lb="Chia tiền mua" v={by} set={setBy} opts={MBYS} />
      {!nh && <input id="rp-mq" className="fld !h-8 flex-1 min-w-[160px]" aria-label="Tìm NCC" placeholder="Tìm NCC: tên · SĐT" value={mq} onChange={(e) => setMq(e.target.value)} />}</div>
    <div className="overflow-x-auto rounded-lg border border-line" data-testid="rp-mtb"><table className="w-full border-collapse text-[12.5px]">
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5 whitespace-nowrap">{by === 'th' ? 'Thương hiệu' : nh ? 'Nhóm hàng' : 'NCC'}</th><th className={TH}>{by === 'th' ? 'Số PN có hãng' : nh ? 'Số PN có nhóm' : 'Số PN'}</th>
        <th className={TH}>Giá trị mua</th><th className={TH}>Trả hàng</th><th className={TH}>Mua thuần ↓</th>{nh ? <th className={TH}>% mua thuần</th> : <><th className={TH}>Đã trả trong kỳ</th><th className={TH}>Nợ hiện tại</th></>}</tr></thead>
      <tbody>{L.map((r) => { const go = !nh && !r.le && r.sid;
        return <tr key={r.sid ?? r.k} data-row={r.k} onClick={go ? () => { location.hash = '#/doi-tac?ncc=' + r.sid; } : undefined} className={`border-b border-line ${go ? 'cursor-pointer hover:bg-surface-2' : ''}`}>
          <td className="px-2 py-1.5 max-w-[240px] truncate" title={r.k}>{r.k}</td><td className="px-2 text-right num">{fmt(r.pn)}</td><td className="px-2 text-right"><N v={r.mua} /></td>
          <td className="px-2 text-right">{r.tra ? <N v={r.tra} /> : <span className="text-muted">—</span>}</td><td className="px-2 text-right"><N v={r.thuan} /></td>
          {nh ? <td className="px-2 text-right num">{Math.round(r.thuan / th0 * 100)}%</td> : <><td className="px-2 text-right"><N v={r.paid ?? 0} /></td><td className="px-2 text-right">{r.no == null ? <span className="text-muted">—</span> : <N v={r.no} />}</td></>}</tr>; })}
        {!L.length && <tr><td colSpan={7} className="px-2 py-3 text-muted">{b.rows.length ? 'Không có NCC khớp.' : 'Chưa nhập hàng trong kỳ.'}</td></tr>}
        <tr data-testid="rp-msum"><td className="px-2 py-1.5 font-bold whitespace-nowrap">Cộng{filt && ' (đang lọc)'}</td><td className="px-2 text-right num">{nh ? <span className="text-muted text-[11px]">phiếu có nhiều nhóm</span> : fmt(sum('pn'))}</td>
          <td className="px-2 text-right font-bold"><N v={filt ? sum('mua') : c.mua} /></td><td className="px-2 text-right font-bold"><N v={filt ? sum('tra') : c.tra} /></td>
          <td className="px-2 text-right font-bold"><N v={filt ? sum('thuan') : c.mua - c.tra} /></td>
          {nh ? <td className="px-2 text-right num">100%</td> : <><td className="px-2 text-right font-bold"><N v={sum('paid')} /></td><td className="px-2 text-right font-bold"><N v={sum('no')} /></td></>}</tr></tbody></table></div>
    <p className="text-[11.5px] text-muted m-0">Tổng mua = phiếu nhập đã xác nhận (sau chiết khấu) · Trả hàng = phiếu trả NCC đã chốt trong kỳ · {nh ? (by === 'th' ? 'thương hiệu' : 'nhóm hàng') + ' tính theo dòng phiếu nhập.' : 'bấm dòng → Đối tác › NCC.'}</p>
  </>;
}

/* cột đôi doanh thu (series-1) + lãi (series-2), một trục đồng; one = một chuỗi (tiền mua); vùng chạm phủ cả cột ngày (cột 31 ngày ở điện thoại rất mảnh) */
function Chart({ days: ds, week, sel, onSel, lab, one }: { days: { d: string; dt: number; lai?: number }[]; week: boolean; sel: string | null; onSel: (d: string) => void; lab: (d: string) => string; one?: string }) {
  const W = 600, H = 180, P = 14, n = Math.max(1, ds.length), bw = W / n;
  const mx = Math.max(1, ...ds.map((x) => Math.max(x.dt, x.lai ?? 0))), y = (v: number) => H - Math.max(0, v) / mx * (H - P);
  const w = Math.max(1.5, Math.min(one ? 40 : 28, bw * (one ? 0.6 : 0.38)));
  return <div className="flex flex-col gap-1">
    <div className="flex items-center gap-3 text-[11.5px] text-muted" aria-hidden><span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-sm" style={{ background: 'var(--series-1)' }} />{one ?? 'Doanh thu'}</span>
      {!one && <span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-sm" style={{ background: 'var(--series-2)' }} />Lãi</span>}
      <span className="ml-auto num">cao nhất {fmt(mx)}</span></div>
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-[180px] block" role="img" aria-label={`Biểu đồ ${one ? one.toLowerCase() : 'doanh thu và lãi'} theo ${week ? 'tuần' : 'kỳ'}, xem số ở bảng bên dưới`} data-testid="rp-chart">
      {[0.5, 1].map((f) => <line key={f} x1={0} x2={W} y1={y(mx * f)} y2={y(mx * f)} stroke="var(--color-line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
      {ds.map((x, i) => { const x0 = i * bw + (bw - (one ? w : 2 * w + 2)) / 2;
        return <g key={x.d} data-bar={x.d} className="cursor-pointer" onMouseEnter={() => onSel(x.d)} onClick={() => onSel(x.d)}>
          <title>{`${lab(x.d)}: ${one ? one.toLowerCase() : 'doanh thu'} ${fmt(x.dt)}${one ? '' : ` · lãi ${fmt(x.lai ?? 0)}`}`}</title>
          <rect x={i * bw} y={0} width={bw} height={H} fill={sel === x.d ? 'var(--color-surface-2)' : 'transparent'} />
          <rect x={x0} y={y(x.dt)} width={w} height={H - y(x.dt)} rx={Math.min(2, w / 2)} fill="var(--series-1)" />
          {!one && <rect x={x0 + w + 2} y={y(x.lai ?? 0)} width={w} height={H - y(x.lai ?? 0)} rx={Math.min(2, w / 2)} fill="var(--series-2)" />}
        </g>; })}
      <line x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} stroke="var(--color-line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
    </svg>
    {ds.length > 1 && (ds.length <= 13 ? <div className="grid text-[10.5px] text-muted text-center" style={{ gridTemplateColumns: `repeat(${ds.length}, minmax(0, 1fr))` }}>{ds.map((x) => <span key={x.d} className="truncate">{lab(x.d).replace(' ÂL', '')}</span>)}</div>
      : <div className="flex justify-between text-[11px] text-muted num"><span>{lab(ds[0].d)}</span><span>{lab(ds[ds.length - 1].d)}</span></div>)}
  </div>;
}

function HangTab({ it, sl, sort, setSort, cat, setCat, brand, setBrand, days, setDays }: { it?: Items; sl?: Slow; sort: 'dt' | 'sl' | 'lai'; setSort: (s: 'dt' | 'sl' | 'lai') => void; cat: string; setCat: (c: string) => void; brand: string; setBrand: (b: string) => void; days: number; setDays: (d: number) => void }) {
  return <div className="grid lg:grid-cols-2 gap-3 items-start">
    <section className="min-w-0 flex flex-col gap-1.5"><b className="text-[13px]">Bán chạy · top 20</b>
      <div className="flex flex-wrap items-center gap-1.5"><Chips id="rp-srt" lb="Xếp theo" v={sort} set={setSort} opts={[['dt', 'Doanh thu'], ['sl', 'Số lượng'], ['lai', 'Lãi']]} />
        <label className="text-[12px] inline-flex items-center gap-1">Nhóm <select id="rp-cat" className="fld !h-8 !w-auto" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Tất cả</option>{[...new Set([...(it?.cats ?? []), ...(cat ? [cat] : [])])].map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="text-[12px] inline-flex items-center gap-1 min-w-0">Thương hiệu <select id="rp-br" className="fld !h-8 !w-auto max-w-[170px]" value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">Tất cả</option>{[...new Set([...(it?.brands ?? []), ...(brand ? [brand] : [])])].map((x) => <option key={x}>{x}</option>)}</select></label></div>
      <div className="overflow-x-auto rounded-lg border border-line" data-testid="rp-top"><table className="w-full border-collapse text-[12.5px]">
        <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5 whitespace-nowrap">#</th><th className="text-left font-medium px-2">Hàng</th><th className="text-right font-medium px-2 whitespace-nowrap">SL</th><th className="text-right font-medium px-2 whitespace-nowrap">Doanh thu</th><th className="text-right font-medium px-2 whitespace-nowrap">Lãi</th></tr></thead>
        <tbody>{(it?.rows ?? []).map((r, i) => <tr key={r.pid} data-top={r.pid} className="border-b border-line"><td className="px-2 py-1.5 num">{i + 1}</td><td className="px-2 min-w-[160px]">{r.name}{!brand && <span className="block text-[11px] text-muted">{r.br}</span>}</td>
          <td className="px-2 text-right whitespace-nowrap"><N v={r.q} /> {r.unit}</td><td className="px-2 text-right"><N v={r.dt} /></td><td className="px-2 text-right">{r.miss ? <span className="text-muted" title="Có dòng chưa có vốn: lãi chưa tính">—</span> : <N v={r.lai} />}</td></tr>)}
          {it && !it.rows.length && <tr><td colSpan={5} className="px-2 py-3 text-muted">Chưa bán hàng trong kỳ.</td></tr>}</tbody></table></div></section>
    <section className="min-w-0 flex flex-col gap-1.5"><b className="text-[13px]">Bán chậm · còn tồn, không bán</b>
      <Chips id="rp-slw" lb="Số ngày" v={days} set={setDays} opts={[[30, '30 ngày'], [60, '60 ngày'], [90, '90 ngày']]} />
      <div className="rounded-lg border border-line bg-surface" data-testid="rp-slow">{(sl?.rows ?? []).map((r) => <div key={r.pid} data-slow={r.pid} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 items-center px-2.5 py-1.5 border-b border-line last:border-0">
        <span className="min-w-0"><b className="block truncate" title={r.name}>{r.name}</b><span className="block truncate text-[11.5px] text-muted">{r.br} · tồn <N v={r.q} /> {r.unit} · vốn <N v={r.val} /></span>
          <span className="block truncate text-[11.5px] text-muted">{r.days != null ? `${r.days} ngày chưa bán` : 'chưa bán lần nào'}</span></span>
        <a className="btn sm" href={'#/hang-hoa?ed=' + encodeURIComponent(r.pid)}>Mở hàng</a></div>)}
        {sl && !sl.rows.length && <p className="text-muted m-0 p-2.5">Không có hàng chậm quá {sl.days} ngày{brand || cat ? ' (đang lọc)' : ''}.</p>}</div>
      {sl && sl.n > 0 && <span className="text-[12px] text-muted">{sl.n} hàng · vốn nằm ở hàng chậm <b className="text-fg num" data-testid="rp-slowv">{fmt(sl.val)}</b>{sl.n > sl.rows.length ? ` (hiện ${sl.rows.length} hàng vốn lớn nhất)` : ''}</span>}</section>
  </div>;
}

const AGE = ['0–30 ngày', '31–60 ngày', '61–90 ngày', 'Trên 90 ngày'];
function NoTab({ d }: { d: Debts }) {
  const row = (href: string, name: string, sub: string, v: number, k: string) => <a key={k} href={href} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 items-center px-2.5 py-1.5 border-b border-line last:border-0 hover:bg-surface-2">
    <span className="min-w-0"><span className="block truncate" title={name}>{name}</span><span className="block truncate text-[11.5px] text-muted">{sub}</span></span><N v={v} /></a>;
  return <div className="grid lg:grid-cols-2 gap-3 items-start">
    <section className="min-w-0 flex flex-col gap-1.5" data-testid="rp-kh"><b className="text-[13px]">Khách nợ tiệm · <N v={d.kh.total} /></b>
      {AGE.map((a, i) => <div key={a} className="grid grid-cols-[96px_minmax(0,1fr)_auto] gap-2 items-center text-[12.5px]" data-age={i}>
        <span className="whitespace-nowrap">{a}</span><span className="h-2.5 rounded-sm bg-surface-2 overflow-hidden"><i className="block h-full rounded-sm" style={{ width: (d.kh.total ? d.kh.age[i] / d.kh.total * 100 : 0) + '%', background: 'var(--series-1)' }} /></span>
        <span data-av><N v={d.kh.age[i]} /></span></div>)}
      <b className="text-[12px] mt-1">Khách nợ nhiều nhất{d.kh.n > d.kh.top.length ? ` · ${d.kh.top.length}/${d.kh.n}` : ''}</b>
      <div className="rounded-lg border border-line bg-surface">{d.kh.top.map((x) => row('#/doi-tac?kh=' + encodeURIComponent(x.cid), x.name, x.age ? `HĐ nợ cũ nhất ${x.age} ngày` : 'nợ không gắn HĐ', x.debt, x.cid))}
        {!d.kh.top.length && <p className="text-muted m-0 p-2.5">Không có khách nợ.</p>}</div></section>
    <section className="min-w-0 flex flex-col gap-1.5" data-testid="rp-ncc"><b className="text-[13px]">Tiệm nợ NCC · <N v={d.ncc.total} /></b>
      <div className="grid grid-cols-2 gap-2"><Card k="Quá hạn" v={fmt(d.ncc.over)} /><Card k="Đến hạn trong 7 ngày" v={fmt(d.ncc.due7)} /></div>
      <div className="rounded-lg border border-line bg-surface">{d.ncc.top.map((x) => row('#/doi-tac?ncc=' + x.sid, x.name, x.over ? `quá hạn ${fmt(x.over)}` : x.next ? 'hạn gần nhất ' + dmy(x.next) : 'chưa đến hạn', x.debt, x.sid))}
        {!d.ncc.top.length && <p className="text-muted m-0 p-2.5">Không nợ NCC.</p>}</div></section>
    <p className="lg:col-span-2 text-[11.5px] text-muted m-0">Công nợ là số hiện tại. Bấm dòng để mở Đối tác (sổ nợ, thu nợ, trả nợ NCC).</p>
  </div>;
}

function TqTab({ o }: { o: Over }) {
  return <div className="grid lg:grid-cols-2 gap-3 items-start">
    <section className="min-w-0 flex flex-col gap-1.5" data-testid="rp-quy"><b className="text-[13px]">Quỹ</b>
      <div className="grid grid-cols-2 gap-2"><Card k="Tiền mặt (hiện tại)" v={fmt(o.cash.tm)} /><Card k="Ngân hàng (hiện tại)" v={fmt(o.cash.nh)} />
        <Card k="Thu trong kỳ" v={fmt(o.thu)} /><Card k="Chi trong kỳ" v={fmt(o.chi)} s="không tính chuyển quỹ" /></div>
      <a className="btn sm self-start" href="#/so-quy">Mở Sổ quỹ</a></section>
    <section className="min-w-0 flex flex-col gap-1.5" data-testid="rp-ton"><b className="text-[13px]">Tồn kho</b>
      <div className="grid grid-cols-2 gap-2"><Card k="Giá trị tồn (vốn hiện tại)" v={fmt(o.stock)} /><Card k="Dưới tối thiểu" v={`${o.low} hàng`} /><Card k="Tồn âm" v={`${o.neg} hàng`} /></div>
      <div className="flex flex-wrap gap-1.5"><a className="btn sm" href="#/mua-hang?need=1">Dưới tối thiểu → Cần mua</a><a className="btn sm" href="#/hang-hoa">Hàng hoá</a></div></section>
  </div>;
}
