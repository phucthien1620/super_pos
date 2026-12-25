/* R1 ☰ › Báo cáo #/bao-cao (DUYỆT WIREFRAME R1 bao-cao.html, "đồng ý R-C1"): chỉ Chủ / Người nhà. 4 tab Doanh thu · lãi · Bán chạy / chậm · Công nợ ·
   Quỹ & tồn; kỳ dùng chung (Hôm nay mặc định); Xuất Excel (Người nhà cần PIN Chủ) · In A4. Máy chủ reports/* tính thẳng từ HĐ / sổ.
   GY-C2 ("đồng ý GY-C1…C4", gop-y-1.html phần 2 + 6): kỳ Năm nay / Năm trước dương lịch / âm lịch (cột theo tháng) · chia theo Khách hàng / Nhóm khách ·
   tab Mua hàng (theo NCC / nhóm hàng).
   R2 ("đồng ý R2-C1…C3", bao-cao-2.html · t121): chia theo Thương hiệu ở Doanh thu / Mua ("Chưa có thương hiệu" cuối; bấm dòng doanh thu → Bán chạy / chậm lọc sẵn) · lọc Thương hiệu ở Bán chạy / chậm (cả hai danh sách).
   Biểu đồ: 2 chuỗi cùng đơn vị đồng (một trục), màu --series-1 / --series-2 đã chạy kiểm màu người mù màu cả nền sáng / tối; chạm cột → số + chọn dòng bảng. */
import { OffNews } from '../pos/OffXem';
import { tbC } from '../ui/tab';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, Menu, Printer, ShoppingCart } from 'lucide-react';
import { Fragment, useDeferredValue, useState } from 'react';
import { GO_NAME } from '../lib/go';
import { api, ApiErr, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import { qf } from '../lib/items';
import { dmy } from '../lib/pur';
import { fold } from '../lib/codes';
import { chg, KYS, kyRange, kyYear, pct, prevRange, prevTxt, yearTxt, type Buy, type Debts, type Items, type Ky, type Over, type Pins, type Sales, type Slow } from '../lib/report';
import { PinModal } from '../pos/Modals';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { KeysBtn, usePageKeys } from '../ui/Keys';
import { PrintModal, type PrintDoc } from '../ui/Print';
import { K, Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { SvcTab, type SvcRep } from './SvcRep';
import { UdTab } from './UdRep';
import { Chart, hourPts } from './Chart';
import { DetailModal, type DQ } from './Detail';
import { PinTab } from './PinRep';
import { PrioRep } from './PrioRep';

type Tab = 'dt' | 'pin' | 'mua' | 'hang' | 'no' | 'tq' | 'dv' | 'ud';
const TABS: [Tab, string, string][] = [['dt', 'Doanh thu · lãi', 'Doanh thu'], ['pin', 'Bộ ghim', 'Bộ ghim'] /* R3 */, ['mua', 'Mua hàng', 'Mua'], ['hang', 'Bán chạy / chậm', 'Hàng'], ['no', 'Công nợ', 'Nợ'], ['tq', 'Quỹ & tồn', 'Quỹ'], ['dv', 'Dịch vụ', 'Dịch vụ'], ['ud', 'Ưu đãi', 'Ưu đãi'] /* UD-1 đợt 3 */]; /* DV-11 */
const XT: Record<Tab, string> = { dt: 'sales', pin: 'pins', mua: 'buy', hang: 'items', no: 'debts', tq: 'overview', dv: 'svc', ud: 'ud' };
const BYS: [Sales['by'], string][] = [['ngay', 'Ngày'], ['nhom', 'Nhóm hàng'], ['th', 'Thương hiệu'], ['nguoi', 'Người bán'], ['tt', 'Hình thức thanh toán'], ['khach', 'Khách hàng'], ['nhomk', 'Nhóm khách']];
const WALK = 'Khách mua nhanh';
const MBYS: [Buy['by'], string][] = [['ncc', 'Theo NCC'], ['nhom', 'Nhóm hàng'], ['th', 'Thương hiệu']];
const msg = (e: unknown) => (e instanceof ApiErr ? e.message : String(e));
const qs = (o: Record<string, string | number>) => new URLSearchParams(Object.entries(o).map(([k, v]) => [k, String(v)])).toString();
const N = ({ v }: { v: number }) => <span className="num whitespace-nowrap">{fmt(v)}</span>;
/* R3: ▲ / ▼ % so với kỳ trước (null = không so được) */
export const Chg = ({ v, t }: { v: number | null; t?: string }) => (v == null ? null
  : <span className={`text-[11.5px] font-bold whitespace-nowrap ${v < 0 ? 'text-danger' : ''}`} data-chg={v}>{v < 0 ? '▼' : '▲'} {Math.abs(v)}%{t ? ' ' + t : ''}</span>);
const CMP = 'rp-cmp', cmp0 = () => { try { return localStorage.getItem(CMP) !== '0'; } catch { return true; } };
const Card = ({ k, ks, v, s, id }: { k: string; ks?: string /* nhãn ngắn điện thoại */; v: React.ReactNode; s?: React.ReactNode; id?: string }) =>
  <div className="rounded-lg border border-line bg-surface px-2.5 py-2 min-w-0" data-card={id}><div className="text-[11.5px] text-muted truncate" title={k}>{ks ? <><span className="max-sm:hidden">{k}</span><span className="sm:hidden">{ks}</span></> : k}</div>
    <div className="text-[18px] font-bold num whitespace-nowrap">{v}</div>{s != null && <div className="text-[11.5px] text-muted">{s}</div>}</div>;
const Chips = <T extends string | number>({ v, set, opts, lb, id }: { v: T; set: (x: T) => void; opts: [T, string][]; lb: string; id: string }) =>
  <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={lb} data-testid={id}>{opts.map(([k, n]) =>
    <button key={k} role="radio" aria-checked={v === k} data-v={k} className={`btn sm whitespace-nowrap ${v === k ? 'pri' : ''}`} onClick={() => set(k)}>{n}</button>)}</div>;

export function ReportPage() {
  const pos = usePos(), mgr = pos.role !== 'nv';
  const [tab, setTab] = useState<Tab>('dt'), [ky, setKy] = useState<Ky>('hn'), [cf, setCf] = useState(''), [ct, setCt] = useState('');
  const [by, setBy] = useState<Sales['by']>('ngay'), [sort, setSort] = useState<'dt' | 'sl' | 'lai'>('dt'), [cat, setCat] = useState(''), [brand, setBrand] = useState(''), [days, setDays] = useState(30), [iq, setIq] = useState(''), [itn, setItn] = useState(20), diq = useDeferredValue(iq);
  const [al, setAl] = useState(false), [mby, setMby] = useState<Buy['by']>('ncc'), [cmp, setCmp0] = useState(cmp0), [pinOpen, setPinOpen] = useState('');
  const setCmp = (v: boolean) => { setCmp0(v); try { localStorage.setItem(CMP, v ? '1' : '0'); } catch { /* riêng tư */ } };
  const [drawer, setDrawer] = useState(false), [pin, setPin] = useState(false), [prt, setPrt] = useState<PrintDoc | null>(null);
  const year = ky === 'nn' || ky === 'nt' ? kyYear(ky, al) : null, [from, to] = year ? [year.from, year.to] : kyRange(ky, cf, ct), on = !MOCK && mgr;
  const [pf, pt] = prevRange(ky, from, to, al), pv: Record<string, string> = cmp ? { pf, pt } : {}, pvT = prevTxt(ky, pf, pt);
  const cut: Record<string, string> = year ? { cuts: year.cuts.join(',') } : {}, lab = (d: string) => (year ? year.lab[year.cuts.indexOf(d)] ?? dmy(d) : dmy(d));
  const q = <T,>(k: string, path: string, p: Record<string, string | number>, en: boolean) => useQuery({ queryKey: ['rep', k, p], queryFn: () => api.get<T>(`reports/${path}?${qs(p)}`), enabled: on && en, placeholderData: (x) => x }); // eslint-disable-line react-hooks/rules-of-hooks
  const sales = q<Sales>('s', 'sales', { from, to, by, ...cut, ...pv }, tab === 'dt');
  const pins = q<Pins>('p', 'pins', { from, to, ...pv }, tab === 'pin');
  const buy = q<Buy>('b', 'buy', { from, to, by: mby, ...cut }, tab === 'mua');
  const items = q<Items>('i', 'items', { from, to, sort, cat, brand, q: diq.trim(), n: itn }, tab === 'hang');
  const slow = q<Slow>('w', 'slow', { days, cat, brand }, tab === 'hang');
  const debts = q<Debts>('d', 'debts', {}, tab === 'no');
  const over = q<Over>('o', 'overview', { from, to }, tab === 'tq');
  const svc = q<SvcRep>('v', 'svc', { from, to }, tab === 'dv');
  const err = [sales, pins, buy, items, slow, debts, over, svc].find((x) => x.isError)?.error;
  usePageKeys([['Alt+1 … Alt+7', 'Đổi tab báo cáo']]);
  const xls = async (appr?: string) => {
    if (pos.role !== 'chu' && !appr) { setPin(true); return; }
    try { const f = await api.download('reports/xlsx', `bao-cao-${XT[tab]}.xlsx`, { tab: XT[tab], from, to, by: tab === 'mua' ? mby : by, ...cut, kyl: kyTxt, sort, cat, brand, days, appr, ...(tab === 'pin' && pinOpen ? { pin: pinOpen } : {}) }); pos.toast(`Đã xuất ${f} · đã ghi nhật ký${appr ? ' (Chủ duyệt)' : ''}`); }
    catch (e) { pos.toast('Chưa xuất được: ' + msg(e)); }
  };
  const kyTxt = year ? yearTxt(year) : `${dmy(from)}${from !== to ? ' → ' + dmy(to) : ''}`;
  const print = () => {
    const base = { def: 'A4' as const, opts: ['store' as const] };
    if (tab === 'dt' && sales.data) { const s = sales.data, c = s.cards;
      setPrt({ ...base, type: 'Báo cáo doanh thu', title: 'BÁO CÁO DOANH THU · LÃI', date: kyTxt, cols: [{ k: 'k', t: BYS.find((b) => b[0] === s.by)![1], main: true }, { k: 'dt', t: 'Doanh thu', m: true }, { k: 'lai', t: 'Lãi', m: true }, { k: 'hd', t: 'Số HĐ', r: true }],
        lines: s.rows.map((r) => ({ k: s.by === 'ngay' ? lab(r.k) : r.k, dt: r.dt, lai: r.lai, hd: r.hd, l80: '' })),
        totals: [['Doanh thu thuần', c.dt], ['Lãi gộp ' + pct(c.dt, c.lai), c.lai, 'big'], ['Số HĐ', c.hd], ['Hàng trả', c.ret],
          ...(c.per && c.per.nd > 1 ? [[`Doanh thu / ngày (${c.per.nd} ngày)`, c.per.dt], ['Lãi / ngày', c.per.lai], [`Doanh thu / ngày có bán (${c.per.ns} ngày)`, c.per.sdt ?? 0], ...(c.per.nm ? [[`Doanh thu / tháng (${String(c.per.nm).replace('.', ',')} tháng)`, c.per.mdt ?? 0], ['Lãi / tháng', c.per.mlai ?? 0]] : [])] as [string, number][] : [])] }); }
    else if (tab === 'pin' && pins.data) { const t = pins.data.tot; /* R3 */
      setPrt({ ...base, type: 'Báo cáo bộ ghim', title: 'BÁO CÁO BỘ GHIM', date: kyTxt, cols: [{ k: 'k', t: 'Bộ ghim', main: true }, { k: 'n', t: 'Số hàng', r: true }, { k: 'dt', t: 'Doanh thu', m: true }, { k: 'lai', t: 'Lãi', m: true }, { k: 'hd', t: 'Số HĐ', r: true }],
        lines: pins.data.rows.map((r) => ({ k: r.name, n: r.n, dt: r.dt, lai: r.lai, hd: r.hd, l80: '' })),
        totals: [['Doanh thu từ hàng trong bộ ghim (không tính trùng)', t.dt, 'big'], ['Lãi', t.lai], ['Số HĐ', t.hd], ['Tổng doanh thu kỳ', pins.data.all]] }); }
    else if (tab === 'mua' && buy.data) { const b = buy.data, c = b.cards;
      setPrt({ ...base, type: 'Báo cáo mua hàng', title: 'BÁO CÁO MUA HÀNG', date: kyTxt, cols: [{ k: 'k', t: MBYS.find((x) => x[0] === b.by)![1].replace('Theo ', ''), main: true }, { k: 'pn', t: 'Số PN', r: true }, { k: 'mua', t: 'Giá trị mua', m: true }, { k: 'tra', t: 'Trả hàng', m: true }, { k: 'thuan', t: 'Mua thuần', m: true }],
        lines: b.rows.map((r) => ({ k: r.k, pn: r.pn, mua: r.mua, tra: r.tra, thuan: r.thuan, l80: '' })), totals: [['Tổng mua', c.mua], ['Trả hàng NCC', c.tra], ['Đã trả tiền', c.paid], ['Nợ NCC hiện tại', c.no, 'big']] }); }
    else if (tab === 'hang' && items.data) setPrt({ ...base, type: 'Báo cáo bán chạy', title: 'HÀNG BÁN CHẠY' + [brand, cat].filter(Boolean).map((x) => ' · ' + x.toUpperCase()).join(''), date: kyTxt,
      cols: [{ k: 'name', t: 'Hàng', main: true }, { k: 'q', t: 'SL', r: true }, { k: 'dt', t: 'Doanh thu', m: true }, { k: 'lai', t: 'Lãi', m: true }],
      lines: items.data.rows.map((r) => ({ name: r.name, q: `${qf(r.q)} ${r.unit}`, dt: r.dt, lai: r.lai, l80: '' })) });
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
          <button key={k} role="tab" data-tab={k} aria-selected={tab === k} aria-label={n} className={tbC(tab === k)} onClick={() => setTab(k)}><span className="max-sm:hidden">{n}</span><span className="sm:hidden">{sh}</span></button>)}</div>
        <span className="flex-1" /><a className="btn flex-none" href="#/" aria-label="Bán hàng"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a>
      </header>
      <div className="flex-1 min-h-0 overflow-auto p-2.5 flex flex-col gap-2.5 [&>*]:shrink-0" data-testid="rp" /* GY-C2: khung bảng cuộn ngang không bị co dọc (dòng bị che ở điện thoại) */>
        {!mgr ? <p className="border-2 border-line rounded-lg p-3 m-0" data-testid="rp-nv">Báo cáo có vốn, lãi: chỉ Chủ / Người nhà.</p>
          : MOCK ? <p className="text-muted m-0" data-testid="rp-mock">Báo cáo cần máy chủ (bản thật).</p> : <>
          <OffNews k="bc" />
          <div className={`flex flex-wrap items-center gap-1.5 ${tab === 'no' ? 'opacity-50' : ''}`}>
            <span className="max-sm:hidden"><Chips id="rp-ky" lb="Kỳ" v={ky} set={setKy} opts={KYS} /></span>
            <select id="rp-kys" className="fld !h-8 !w-auto sm:hidden" aria-label="Kỳ" value={ky} onChange={(e) => setKy(e.target.value as Ky)}>{KYS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
            {year && <Chips id="rp-lich" lb="Lịch" v={al ? 'al' : 'dl'} set={(v) => setAl(v === 'al')} opts={[['dl', 'Dương lịch'], ['al', 'Âm lịch']]} />}
            {ky === 'tc' && <><label className="text-[12px] inline-flex items-center gap-1">Từ <input type="date" id="rp-f" className="fld !h-8 !w-auto" max={to} value={cf || from} onChange={(e) => setCf(e.target.value)} /></label>
              <label className="text-[12px] inline-flex items-center gap-1">đến <input type="date" id="rp-t" className="fld !h-8 !w-auto" min={from} value={ct || to} onChange={(e) => setCt(e.target.value)} /></label></>}
            {tab !== 'no' && <label className="inline-flex items-center gap-1.5 min-h-8 max-sm:min-h-11 text-[12.5px] cursor-pointer whitespace-nowrap"><input type="checkbox" className="size-4" data-testid="rp-cmp" checked={cmp} onChange={(e) => setCmp(e.target.checked)} />So với kỳ trước</label>}
            <span className="flex-1" />
            <button className="btn sm" data-testid="rp-xls" aria-label="Xuất Excel" onClick={() => void xls()}><FileSpreadsheet /><span className="max-sm:hidden">Xuất Excel</span></button>
            <button className="btn sm" data-testid="rp-print" aria-label="In A4" onClick={print}><Printer /><span className="max-sm:hidden">In A4</span></button>
          </div>
          <span className="text-[11.5px] text-muted" data-testid="rp-kyl">{tab === 'no' ? 'Công nợ: số hiện tại (kỳ không áp dụng)' : tab === 'hang' ? `Bán chạy: ${kyTxt} · bán chậm tính từ hôm nay lùi N ngày` : 'Kỳ: ' + kyTxt + (year ? ` · ${year.cuts.length} tháng` : '') + (cmp && (tab === 'dt' || tab === 'pin') ? ' · so với ' + pvT : '')}</span>
          {err && <p className="alert bad m-0" role="alert">{msg(err)}</p>}
          {tab === 'dt' && sales.data && <SalesTab s={sales.data} by={by} setBy={setBy} lab={year ? lab : undefined} pvT={cmp ? pvT : ''} rng={{ from, to, ...cut }}
            onBrand={(b) => { setBrand(b); setCat(''); setTab('hang'); pos.toast('Bán chạy / chậm · thương hiệu ' + b); }} />}
          {tab === 'pin' && pins.data && <PinTab r={pins.data} pvT={cmp ? pvT : ''} rng={{ from, to, ...cut }} onOpen={setPinOpen} />}
          {tab === 'dt' && <HhTable from={from} to={to} />}
          {tab === 'dt' && <GoTable from={from} to={to} />}
          {tab === 'dt' && <KmTable from={from} to={to} />}
          {tab === 'mua' && buy.data && <BuyTab b={buy.data} by={mby} setBy={setMby} lab={year ? lab : undefined} rng={{ from, to, ...cut }} />}
          {tab === 'hang' && <HangTab it={items.data} sl={slow.data} sort={sort} setSort={setSort} cat={cat} setCat={setCat} brand={brand} setBrand={setBrand} days={days} setDays={setDays} iq={iq} setIq={setIq} n={itn} setN={setItn} rng={{ from, to, ...cut }} />}
          {tab === 'no' && debts.data && <NoTab d={debts.data} />}
          {tab === 'tq' && over.data && <TqTab o={over.data} />}
          {tab === 'dv' && svc.data && <SvcTab r={svc.data} />}
          {tab === 'ud' && <UdTab from={from} to={to} />}
        </>}
      </div>
      {pin && <PinModal chu msg="Người nhà xuất file Excel" onClose={() => setPin(false)} onOk={(t) => { setPin(false); void xls(t); }} />}
      {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
      <Drawer open={drawer} onClose={() => setDrawer(false)} />
    </div>
  );
}

const TH = 'text-right font-medium px-2 whitespace-nowrap';
/* R3: bảng → thẻ ở điện thoại (ô đầu cả dòng, ô sau có nhãn L) */
export const CARDS = 'max-sm:[&_thead]:hidden max-sm:[&_tbody]:block max-sm:[&_tr]:flex max-sm:[&_tr]:flex-wrap max-sm:[&_tr]:gap-x-3 max-sm:[&_tr]:py-1 max-sm:[&_td]:!px-2 max-sm:[&_td]:!text-left';
export const L = ({ l }: { l: string }) => <span className="sm:hidden text-muted text-[11px] font-normal">{l} </span>;
/* KH-1C6 · MHH-1 B3 sổ Tiền hưởng theo kỳ (mua hộ + giới thiệu, một dòng mỗi người, đã trừ trả hàng, cộng hưởng thêm), còn = tổng mọi kỳ − đã trả;
   Enter / bấm → hồ sơ tab Mua hộ / Giới thiệu đúng kỳ này (mở bậc khách → HĐ → dòng, thêm hưởng, trả tiền).
   Điện thoại: ẩn cột số HĐ / tiền hàng, ghi nhỏ dưới tên. Không có ai trong kỳ thì không hiện. */
interface HhRow { cid: string; name: string; n: number; goods: number; hh: number; paid: number; left: number }
function HhTable({ from, to }: { from: string; to: string }) {
  const d = useQuery({ queryKey: ['rep', 'hh', from, to], queryFn: () => api.get<{ rows: HhRow[] }>(`sales/hh?from=${from}&to=${to}`), placeholderData: (x) => x }).data;
  if (!d?.rows.length) return null;
  const go = (r: HhRow) => { location.hash = `#/doi-tac?kh=${encodeURIComponent(r.cid)}&sub=role&from=${from}&to=${to}`; };
  const sm = (k: 'hh' | 'left') => d.rows.reduce((t, r) => t + r[k], 0);
  return <details className="flex flex-col gap-1 rounded-lg border border-line px-2 py-1" data-testid="rp-hh"><summary className="cursor-pointer min-h-8 py-1 text-[13px]"><b>Tiền hưởng · mua hộ / giới thiệu</b> <span className="text-muted">· {d.rows.length} người · hưởng {fmt(sm('hh'))} · còn {fmt(sm('left'))}</span></summary>
    <div className="overflow-x-auto rounded-lg border border-line"><table className="w-full border-collapse text-[12.5px]">
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5">Người</th><th className={TH + ' max-sm:hidden'}>Số HĐ</th>
        <th className={TH + ' max-sm:hidden'}>Tiền hàng</th><th className={TH}>Hưởng</th><th className={TH}>Đã trả</th><th className={TH}>Còn</th></tr></thead>
      <tbody>{d.rows.map((r) => <tr key={r.cid} data-hh={r.cid} tabIndex={0} onClick={() => go(r)} onKeyDown={(e) => e.key === 'Enter' && go(r)}
        className="border-b border-line cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2">
        <td className="px-2 py-1.5 min-w-0 [overflow-wrap:anywhere]">{r.name}<span className="sm:hidden block text-[11px] text-muted num">{r.n} HĐ · {fmt(r.goods)}</span></td>
        <td className="px-2 text-right num max-sm:hidden">{r.n}</td><td className="px-2 text-right max-sm:hidden"><N v={r.goods} /></td>
        <td className="px-2 text-right"><N v={r.hh} /></td><td className="px-2 text-right"><N v={r.paid} /></td><td className="px-2 text-right font-bold"><N v={r.left} /></td></tr>)}</tbody></table></div>
    <p className="text-[11.5px] text-muted m-0">Hưởng đã trừ phần hàng trả, cộng hưởng thêm. "Còn" tính mọi kỳ. Bấm dòng (Enter) → hồ sơ: mở từng khách / HĐ / dòng, thêm hưởng, trả tiền.</p></details>;
}
/* LV-C3 Hàng gõ tay (máy chủ reports/go): gom theo tên đã gõ (không phân biệt hoa thường), nhiều lần bán trước · bấm số lần → các bill ·
   "Tạo thành hàng" mở Hàng mới điền sẵn tên + giá gần nhất. Điện thoại: tên cả dòng, số có nhãn, không cuộn ngang. */
/* KM-1 đợt 2 W8: hiệu quả bộ KM (chỉ hiện khi kỳ có KM) — lần áp, lần bỏ, giá trị quà / giảm, vốn quà, doanh thu hàng chính · KM tay gộp một dòng */
interface KmRow { id: string; n: string; hd: number; bo: number; v: number; c: number; dt: number | null }
function KmTable({ from, to }: { from: string; to: string }) {
  const d = useQuery({ queryKey: ['rep', 'km', from, to], queryFn: () => api.get<KmRow[]>(`reports/km?from=${from}&to=${to}`), placeholderData: (x) => x }).data;
  if (!d?.some((r) => r.hd)) return null;
  const L = ({ l }: { l: string }) => <span className="sm:hidden text-muted text-[11px]">{l} </span>, td = 'px-1 py-1 sm:text-right num max-sm:inline-block max-sm:mr-3';
  return <details className="flex flex-col gap-1 rounded-lg border border-line px-2 py-1" data-testid="rp-kmt"><summary className="cursor-pointer min-h-8 py-1 text-[13px]"><b>Hiệu quả bộ KM</b> <span className="text-muted">· {d.filter((r) => r.hd).length} dòng</span></summary>
    <table className="w-full text-[12.5px]"><thead className="max-sm:hidden"><tr className="text-left text-muted border-b border-line"><th className="px-1 py-1 font-medium">Bộ</th>
      {['Lần áp', 'Lần bỏ', 'Giá trị quà / giảm', 'Vốn quà', 'DT hàng chính'].map((t) => <th key={t} className="px-1 font-medium text-right">{t}</th>)}</tr></thead>
      <tbody>{d.filter((r) => r.hd || r.bo).map((r) => <tr key={r.id || 'tay'} className="border-b border-line max-sm:block max-sm:py-1" data-kmr={r.id || 'tay'}>
        <td className="px-1 py-1 font-semibold max-sm:block [overflow-wrap:anywhere]">{r.n}</td><td className={td}><L l="Áp" />{fmt(r.hd)}</td><td className={td}><L l="Bỏ" />{r.id ? fmt(r.bo) : '—'}</td>
        <td className={td}><L l="Giá trị" />{fmt(r.v)}</td><td className={td}><L l="Vốn quà" />{fmt(r.c)}</td><td className={td}><L l="DT hàng chính" />{r.dt == null ? '—' : fmt(r.dt)}</td></tr>)}</tbody></table>
    <p className="m-0 text-[11.5px] text-muted">Giá trị = giá bán của quà + tiền giảm. Lần bỏ = số bill người bán bỏ quà / giảm của bộ.</p></details>;
}
interface GoRow { name: string; n: number; q: number; dt: number; von: number; pr: number; nos: { no: string; who: string; d: string }[] }
function GoTable({ from, to }: { from: string; to: string }) {
  const d = useQuery({ queryKey: ['rep', 'go', from, to], queryFn: () => api.get<{ rows: GoRow[] }>(`reports/go?from=${from}&to=${to}`), placeholderData: (x) => x }).data;
  const [open, setOpen] = useState('');
  if (!d?.rows.length) return null;
  const L = ({ l }: { l: string }) => <span className="sm:hidden text-muted text-[11px]">{l} </span>;
  return <details className="flex flex-col gap-1 rounded-lg border border-line px-2 py-1" data-testid="rp-go"><summary className="cursor-pointer min-h-8 py-1 text-[13px]"><b>Hàng gõ tay</b> <span className="text-muted">· {d.rows.length} tên · {d.rows.reduce((t, r) => t + r.n, 0)} lần · {fmt(d.rows.reduce((t, r) => t + r.dt, 0))}</span></summary>
    <div className="rounded-lg border border-line"><table className="w-full border-collapse text-[12.5px] max-sm:[&_thead]:hidden max-sm:[&_tbody]:block max-sm:[&_tr]:flex max-sm:[&_tr]:flex-wrap max-sm:[&_tr]:gap-x-3 max-sm:[&_tr]:py-1 max-sm:[&_td]:!px-2">
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5">Tên đã gõ</th><th className={TH}>Số lần</th><th className={TH}>SL</th>
        <th className={TH}>Tiền bán</th><th className={TH}>Vốn tính</th><th className="px-2"><span className="sr-only">Thao tác</span></th></tr></thead>
      <tbody>{d.rows.map((r) => <Fragment key={r.name}><tr className="border-b border-line" data-go={r.name}>
        <td className="px-2 py-1.5 min-w-0 max-sm:basis-full font-semibold sm:font-normal [overflow-wrap:anywhere]">{r.name || <span className="text-muted">{GO_NAME} (trống tên)</span>}</td>
        <td className="px-2 text-right"><button className="btn sm ghost num" aria-expanded={open === r.name} title="Xem các bill" onClick={() => setOpen(open === r.name ? '' : r.name)}><L l="Số lần" />{r.n}</button></td>
        <td className="px-2 text-right num"><L l="SL" />{String(r.q).replace('.', ',')}</td><td className="px-2 text-right"><L l="Tiền bán" /><N v={r.dt} /></td><td className="px-2 text-right"><L l="Vốn" /><N v={r.von} /></td>
        <td className="px-2 py-1 text-right">{r.name && <a className="btn sm whitespace-nowrap" data-testid="go-mk" href={`#/hang-hoa?new=${encodeURIComponent(r.name)}&gia=${r.pr}`}>Tạo thành hàng</a>}</td></tr>
        {open === r.name && <tr className="border-b border-line bg-surface-2"><td colSpan={6} className="px-2 py-1.5 text-[11.5px] [overflow-wrap:anywhere]" data-testid="go-nos">
          {r.nos.map((x) => `${x.no} · ${x.who} · ${x.d.split('-').reverse().join('/')}`).join('  ·  ')}{r.n > r.nos.length && ` · … ${r.n - r.nos.length} bill nữa`}</td></tr>}</Fragment>)}</tbody></table></div>
    <p className="text-[11.5px] text-muted m-0">Món bán gõ tay, không trừ kho. Tiền bán đã trừ giảm giá cả bill và hàng trả; vốn = % giá bán lúc bán. Món hay bán: "Tạo thành hàng" để lần sau quét / tìm được.</p></details>;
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
  return <Modal ce size="lg" title="Bổ sung vốn · dòng HĐ đã bán thiếu vốn" onClose={onClose}
    footer={<>{err && <span className="mr-auto text-[12.5px] text-danger" role="alert">{err}</span>}<button className="btn" onClick={onClose}>Đóng</button>
      <button className="btn pri" id="sup-ok" data-save disabled={busy || !rows.length} onClick={() => void save()}>Lưu {n} hàng<K>Enter</K></button></>}>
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
          <span role="cell" className="text-right num whitespace-nowrap max-sm:text-left">{qf(r.q)} {r.unit}</span><span role="cell" className="text-right max-sm:hidden"><N v={r.rev} /></span>
          <span role="cell"><NumInput money className="fld !h-8 text-right num w-full" aria-label={'Vốn / ' + r.unit + ' ' + r.name} placeholder="vốn / đv" value={val(r)} live={(x) => setV((o) => ({ ...o, [r.k]: x }))} onCommit={(x) => setV((o) => ({ ...o, [r.k]: x }))} /></span>
          <span role="cell" className={`text-right num whitespace-nowrap ${l != null && l < 0 ? 'font-bold' : ''}`} data-lai>{l == null ? <span className="text-muted">lãi —</span> : <><span className="sm:hidden text-muted font-normal">lãi </span>{fmt(l)}{l < 0 && ' · lỗ'}</>}</span></div>; })}
      </div>}
      {!!rows.length && <p className="m-0 text-right" data-testid="sup-add">Lãi tăng <b className="num">{fmt(add)}đ</b> ({n} / {rows.length} hàng có vốn)</p>}
    </div>
  </Modal>;
}
const hit = (q: string, ...xs: (string | undefined)[]) => { const k = fold(q).toLowerCase().replace(/\s/g, ''); return !k || xs.some((x) => fold(x).toLowerCase().replace(/\s/g, '').includes(k)); };
function SalesTab({ s, by, setBy, lab: lab0, onBrand, pvT, rng }: { s: Sales; by: Sales['by']; setBy: (b: Sales['by']) => void; lab?: (d: string) => string; onBrand: (b: string) => void; pvT: string; rng: { from: string; to: string; cuts?: string } }) {
  const c = s.cards, [sel, setSel] = useState<string | null>(null), [miss, setMiss] = useState(false), [sup, setSup] = useState(false), chu = usePos().role === 'chu';
  const hrs = !!s.hours && s.hours.length > 0, pts = hrs ? hourPts(s.hours!) : s.days;
  const lab0b = lab0 ?? ((d: string) => (s.week ? 'tuần ' : '') + dmy(d)), clab = (d: string) => (hrs ? d + 'h' : lab0b(d)), lab = lab0b;
  const cur = pts.find((x) => x.d === sel), curH = hrs ? s.hours!.find((x) => String(x.h) === sel) : undefined;
  const pe = c.per, pp = pvT ? s.prev?.cards.per : undefined;
  const pc = pvT ? s.prev?.cards : undefined, pr = pvT ? s.prev?.rows : undefined, [dq, setDq] = useState<DQ | null>(null);
  const tot = Math.max(1, s.cards.dt), mx = Math.max(1, ...s.rows.map((x) => x.dt));
  /* dòng 'ngày' → khoảng của dòng (ngày · tuần · tháng) */
  const span = (k: string): [string, string] => {
    if (s.cuts && rng.cuts) { const cs = rng.cuts.split(','), i = cs.indexOf(k), nx = cs[i + 1]; if (!nx) return [k, rng.to]; const d = new Date(+nx.slice(0, 4), +nx.slice(5, 7) - 1, +nx.slice(8, 10) - 1); return [k, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`]; }
    if (s.week) { const d = new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10) + 6), e = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return [k < rng.from ? rng.from : k, e > rng.to ? rng.to : e]; }
    return [k, k];
  };
  const open = (k: string) => {
    if (s.by === 'ngay') { const [a, b] = span(k); setDq({ kind: 'all', k: '', title: (s.cuts ? 'Tháng ' : s.week ? 'Tuần ' : 'Ngày ') + lab(k), from: a, to: b }); return; }
    setDq({ kind: s.by, k, title: `${BYS.find((b) => b[0] === s.by)![1]} ${k}`, from: rng.from, to: rng.to });
  };
  return <>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="rp-cards">
      <Card id="dt" k="Doanh thu thuần" v={fmt(c.dt)} s={<Chg v={pc ? chg(c.dt, pc.dt) : null} t={'so với ' + pvT} />} />
      <Card id="lai" k="Lãi gộp" v={fmt(c.lai)} s={<>{pct(c.dt, c.lai)} doanh thu {pc && <Chg v={chg(c.lai, pc.lai)} />}</>} />
      <Card id="hd" k="Số HĐ" v={fmt(c.hd)} s={<Chg v={pc ? chg(c.hd, pc.hd) : null} />} /><Card id="avg" k="Trung bình / HĐ" v={fmt(c.avg)} s={<Chg v={pc ? chg(c.avg, pc.avg) : null} />} />
    </div>
    {/* AVG-1: trung bình / ngày (kỳ > 1 ngày), kỳ năm thêm / tháng; so kỳ trước theo trung bình */}
    {pe && pe.nd > 1 && <><div className={`grid grid-cols-2 sm:grid-cols-4 gap-2 ${pe.nm ? 'xl:grid-cols-5' : ''}`} data-testid="rp-per">
      <Card id="pdt" k="Doanh thu / ngày" v={fmt(pe.dt)} s={<Chg v={pp ? chg(pe.dt, pp.dt) : null} />} />
      <Card id="plai" k="Lãi / ngày" v={fmt(pe.lai)} s={<>{pct(pe.dt, pe.lai)} {pp && <Chg v={chg(pe.lai, pp.lai)} />}</>} />
      <Card id="psdt" k="Doanh thu / ngày có bán" ks="DT / ngày có bán" v={fmt(pe.sdt ?? 0)} s={<>{pe.ns} / {pe.nd} ngày có bán {pp?.sdt != null && <Chg v={chg(pe.sdt ?? 0, pp.sdt)} />}</>} />
      <Card id="phd" k="Số HĐ / ngày" v={pe.hd || !c.hd ? String(pe.hd).replace('.', ',') : '< 0,01'} s={<Chg v={pp ? chg(pe.hd, pp.hd) : null} />} />
      {pe.nm ? <Card id="pm" k="Doanh thu / tháng" v={fmt(pe.mdt ?? 0)} s={<>lãi <N v={pe.mlai ?? 0} /> {pp?.mdt != null && <Chg v={chg(pe.mdt ?? 0, pp.mdt)} />}</>} />
        : null}
    </div>
    <p className="m-0 -mt-1 text-[11.5px] text-muted" data-testid="rp-pern">Trung bình chia {pe.nd} ngày (tính tới hôm nay) · {pe.ns} ngày có bán{pe.nm ? ` · / tháng chia ${String(pe.nm).replace('.', ',')} tháng (tháng đang chạy tính phần đã qua)` : ''}</p></>}
    <p className="m-0 text-[12px] text-muted" data-testid="rp-small">Giảm giá bill <N v={c.giam} /> · <span data-testid="rp-km">KM / tặng <N v={c.km ?? 0} /></span> · Bán ghi nợ <N v={c.no} /> (chưa thu) · Hàng trả <N v={c.ret} /></p>
    {s.nMiss > 0 && <div className="alert warn flex-wrap" data-testid="rp-miss"><span className="flex-1 min-w-[200px]">{s.nMiss} dòng HĐ trong kỳ chưa có vốn: lãi của các dòng này chưa tính.</span>
      <button className="btn sm" data-testid="rp-miss-b" onClick={() => setMiss(!miss)}>{miss ? 'Ẩn' : 'Xem danh sách'}</button>
      <button className="btn sm pri" id="rp-sup" data-testid="rp-sup" onClick={() => setSup(true)}>Bổ sung vốn{!chu && ' (dòng công)'}</button>
      {miss && <div className="basis-full min-w-0 w-full flex flex-col" data-testid="rp-missl">{s.miss.map((m, i) => <div key={m.no + i} className="flex items-center gap-2 py-1 border-t border-line text-[12.5px]">
        <span className="flex-1 min-w-0 truncate"><b className="whitespace-nowrap">{m.no}</b> · {m.name}</span><a className="btn sm" href={'#/hang-hoa?ed=' + encodeURIComponent(m.pid)}>Nhập vốn</a></div>)}</div>}</div>}
    {sup && <SupModal onClose={() => { setSup(false); setTimeout(() => (document.getElementById('rp-sup') ?? document.querySelector<HTMLElement>('[data-tab=dt]'))?.focus(), 300); }} />}
    {hrs && <span className="text-[11.5px] text-muted -mb-1">Theo giờ (giờ có bán)</span>}
    <Chart days={pts} week={s.week} sel={sel} onSel={setSel} lab={clab} />
    <div className="text-[12.5px] min-h-5" aria-live="polite" data-testid="rp-tip">{cur ? <>{hrs ? `${cur.d}h–${+cur.d + 1}h` : lab(cur.d)}: doanh thu <N v={cur.dt} /> · lãi <N v={cur.lai ?? 0} />{curH && ` · ${curH.hd} HĐ`}
      {hrs && curH && <button className="btn sm ghost ml-1" data-testid="rp-hdet" onClick={() => setDq({ kind: 'gio', k: cur.d, title: `Giờ ${cur.d}h–${+cur.d + 1}h`, from: rng.from, to: rng.to })}>Xem chi tiết</button>}</> : <span className="text-muted">Rê chuột / chạm cột để xem số.</span>}</div>
    <div className="flex flex-wrap items-center gap-1.5"><span className="text-[12px] text-muted">Chia theo:</span><span className="max-sm:hidden"><Chips id="rp-by" lb="Chia theo" v={by} set={setBy} opts={BYS} /></span>
      <select id="rp-bys" className="fld !h-8 !w-auto sm:hidden" aria-label="Chia theo" value={by} onChange={(e) => setBy(e.target.value as Sales['by'])}>{BYS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
    {dq && <DetailModal q={dq} onClose={() => setDq(null)} extra={dq.kind === 'th' ? <button className="btn sm self-start" data-testid="det-br" onClick={() => { const b = dq.k; setDq(null); onBrand(b); }}>Xem hàng {dq.k} ở Bán chạy / chậm</button> : undefined} />}
    {s.by === 'khach' || s.by === 'nhomk' ? <CustTable s={s} setBy={setBy} /> :
    <div className="rounded-lg border border-line" data-testid="rp-tb"><table className={'w-full border-collapse text-[12.5px] ' + CARDS}>
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5 whitespace-nowrap">{s.by === 'ngay' && lab0 ? 'Tháng' : BYS.find((b) => b[0] === s.by)![1]}</th>
        <th className={TH}>Doanh thu</th><th className="text-left font-medium px-2 whitespace-nowrap">Tỷ trọng</th><th className={TH}>Lãi</th><th className={TH}>%</th><th className={TH}>Số HĐ</th>{pr && s.by !== 'ngay' && <th className={TH}>So {pvT}</th>}</tr></thead>
      <tbody>{s.rows.map((r) => { const day = s.by === 'ngay', on = day && sel === r.k, w = Math.round(48 * Math.max(0, r.dt) / mx);
        return <tr key={r.k} data-row={r.k} aria-selected={day ? on : undefined} onClick={() => open(r.k)} tabIndex={0} title="Xem chi tiết (Enter)"
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); open(r.k); } }}
          className={`border-b border-line cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2 ${on ? 'bg-primary/10' : ''}`}>
          <td className="px-2 py-1.5 min-w-[110px] max-sm:basis-full font-semibold sm:font-normal [overflow-wrap:anywhere]">{day ? lab(r.k) : r.k}<span className="sm:hidden float-right font-normal text-muted">›</span></td>
          <td className="px-2 text-right whitespace-nowrap"><L l="Doanh thu" /><N v={r.dt} /></td>
          <td className="px-2 whitespace-nowrap num text-[11.5px]" data-share><L l="Tỷ trọng" />{Math.round(r.dt / tot * 100)}%<i className="inline-block align-middle ml-1.5 h-1.5 rounded-sm" style={{ width: w, background: 'var(--series-1)' }} aria-hidden /></td>
          <td className="px-2 text-right"><L l="Lãi" /><N v={r.lai} /></td>
          <td className="px-2 text-right num"><L l="%" />{pct(r.dt, r.lai)}</td><td className="px-2 text-right num"><L l="HĐ" />{fmt(r.hd)}</td>
          {pr && s.by !== 'ngay' && <td className="px-2 text-right"><L l={'So ' + pvT} />{pr[r.k] ? <Chg v={chg(r.dt, pr[r.k])} /> : r.dt > 0 && <span className="text-[11.5px] text-muted">mới</span>}</td>}</tr>; })}
        <tr data-testid="rp-sum"><td className="px-2 py-1.5 font-bold max-sm:basis-full">Cộng</td><td className="px-2 text-right font-bold"><L l="Doanh thu" /><N v={c.dt} /></td><td className="px-2 num text-[11.5px] max-sm:hidden">100%</td><td className="px-2 text-right font-bold"><L l="Lãi" /><N v={c.lai} /></td>
          <td className="px-2 text-right num"><L l="%" />{pct(c.dt, c.lai)}</td><td className="px-2 text-right num"><L l="HĐ" />{fmt(c.hd)}</td>{pr && s.by !== 'ngay' && <td className="px-2 text-right"><Chg v={pc ? chg(c.dt, pc.dt) : null} /></td>}</tr></tbody></table></div>}
    <p className="text-[11.5px] text-muted m-0">Bấm dòng (Enter) → chi tiết: hàng và hoá đơn của dòng đó.</p>
  </>;
}

/* GY-C2 chia theo khách (tìm tên / SĐT, lọc nhóm, xếp theo cột) · nhóm khách (bấm dòng → bảng khách lọc nhóm đó). Lãi: khách có dòng chưa có vốn "— ⚠",
   nhóm có khách như vậy: số (chỉ phần đã có vốn) + ⚠. Cộng = thẻ khi không lọc. */
function CustTable({ s, setBy }: { s: Sales; setBy: (b: Sales['by']) => void }) {
  const ck = s.by === 'khach', [g, setG] = useState(''), [kq, setKq] = useState(''), [srt, setSrt] = useState<'dt' | 'lai' | 'hd'>('dt');
  const gof = (r: Sales['rows'][number]) => (r.walk ? WALK : r.grp ?? '');
  const grs = [...new Set(s.rows.filter((r) => !r.walk).map(gof))].sort((a, b) => a.localeCompare(b, 'vi'));
  const nul = (r: Sales['rows'][number]) => ck && r.miss; /* lãi không có số */
  const RL = s.rows.filter((r) => !ck || ((!g || gof(r) === g) && hit(kq, r.k, r.ph)))
    .sort((a, b) => (srt === 'lai' ? (nul(b) ? -Infinity : b.lai) - (nul(a) ? -Infinity : a.lai) : b[srt] - a[srt]));
  const filt = ck && (!!g || !!kq.trim()), sum = (k: 'dt' | 'lai' | 'hd' | 'no') => (filt ? RL.reduce((a, r) => a + (r[k] ?? 0), 0) : k === 'no' ? RL.reduce((a, r) => a + (r.no ?? 0), 0) : s.cards[k]);
  const th = (k: typeof srt, n: string) => <th className={TH}><button className="cursor-pointer font-medium" data-s={k} aria-pressed={srt === k} onClick={() => setSrt(k)}>{n}{srt === k ? ' ↓' : ''}</button></th>;
  const go = (r: Sales['rows'][number]) => { if (!ck) { setG(r.k); setBy('khach'); } else if (!r.walk && r.cid) location.hash = '#/doi-tac?kh=' + encodeURIComponent(r.cid); };
  return <>
    {ck && <div className="flex flex-wrap items-center gap-1.5"><span className="text-[12px] text-muted">Nhóm:</span><Chips id="rp-g" lb="Lọc nhóm khách" v={g} set={setG} opts={[['', 'Tất cả'], ...grs.map((x): [string, string] => [x, x]), [WALK, WALK]]} />
      <input id="rp-kq" className="fld !h-8 flex-1 min-w-[160px]" aria-label="Tìm khách" placeholder="Tìm khách: tên · SĐT" value={kq} onChange={(e) => setKq(e.target.value)} /></div>}
    <div className="rounded-lg border border-line" data-testid="rp-tb"><table className={'w-full border-collapse text-[12.5px] ' + CARDS}>
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5 whitespace-nowrap">{ck ? 'Khách' : 'Nhóm khách'}</th>
        {th('hd', 'Số HĐ')}{th('dt', 'Doanh thu')}{th('lai', 'Lãi')}<th className={TH}>% lãi</th><th className={TH}>Nợ hiện tại</th></tr></thead>
      <tbody>{RL.map((r) => <tr key={r.cid ?? r.k} data-row={r.k} onClick={() => go(r)} className={`border-b border-line ${ck && r.walk ? '' : 'cursor-pointer hover:bg-surface-2'}`}>
          <td className="px-2 py-1.5 sm:max-w-[260px] sm:truncate max-sm:basis-full font-semibold sm:font-normal [overflow-wrap:anywhere]" title={r.k}>{r.k}{!ck && !r.walk && <span className="text-muted"> ({r.n} khách)</span>}</td>
          <td className="px-2 text-right num"><L l="HĐ" />{fmt(r.hd)}</td><td className="px-2 text-right"><L l="Doanh thu" /><N v={r.dt} /></td>
          <td className="px-2 text-right whitespace-nowrap" data-miss={r.miss || undefined} title={r.miss ? 'Có dòng HĐ chưa có vốn: lãi dòng đó chưa tính' : undefined}><L l="Lãi" />{nul(r) ? <span className="text-muted">— ⚠</span> : <><N v={r.lai} />{r.miss && ' ⚠'}</>}</td>
          <td className="px-2 text-right num"><L l="%" />{nul(r) ? '—' : pct(r.dt, r.lai)}</td><td className="px-2 text-right"><L l="Nợ" />{r.no == null ? <span className="text-muted">—</span> : <N v={r.no} />}</td></tr>)}
        {!RL.length && <tr><td colSpan={6} className="px-2 py-3 text-muted">{s.rows.length ? 'Không có khách khớp.' : 'Chưa bán hàng trong kỳ.'}</td></tr>}
        <tr data-testid="rp-sum"><td className="px-2 py-1.5 font-bold whitespace-nowrap max-sm:basis-full">Cộng{filt && ' (đang lọc)'}</td><td className="px-2 text-right num font-bold"><L l="HĐ" />{fmt(sum('hd'))}</td>
          <td className="px-2 text-right font-bold"><L l="Doanh thu" /><N v={sum('dt')} /></td><td className="px-2 text-right font-bold"><L l="Lãi" /><N v={sum('lai')} /></td><td className="px-2 text-right num"><L l="%" />{pct(sum('dt'), sum('lai'))}</td>
          <td className="px-2 text-right font-bold"><L l="Nợ" /><N v={sum('no')} /></td></tr></tbody></table></div>
    <p className="text-[11.5px] text-muted m-0">{ck ? 'Bấm dòng → hồ sơ Đối tác. "— ⚠": khách có dòng HĐ chưa có vốn.' : 'Bấm dòng → bảng khách của nhóm đó. "⚠": nhóm có dòng chưa có vốn, lãi chỉ cộng phần đã có vốn.'}</p>
  </>;
}

/* GY-C2 tab Mua hàng: thẻ · biểu đồ tiền mua · theo NCC (tìm tên / SĐT, bấm → Đối tác › NCC) hoặc theo nhóm hàng (tính theo dòng phiếu nhập) */
function BuyTab({ b, by, setBy, lab: lab0, rng }: { b: Buy; by: Buy['by']; setBy: (x: Buy['by']) => void; lab?: (d: string) => string; rng: { from: string; to: string; cuts?: string } }) {
  const c = b.cards, [sel, setSel] = useState<string | null>(null), [mq, setMq] = useState(''), [dq, setDq] = useState<DQ | null>(null);
  const lab = lab0 ?? ((d: string) => (b.week ? 'tuần ' : '') + dmy(d)), cur = b.days.find((x) => x.d === sel), nh = b.by !== 'ncc';
  const RL = nh ? b.rows : b.rows.filter((r) => hit(mq, r.k, r.ph)), filt = !nh && !!mq.trim();
  const sum = (k: 'pn' | 'mua' | 'tra' | 'thuan' | 'paid' | 'no') => RL.reduce((a, r) => a + (r[k] ?? 0), 0), th0 = sum('thuan') || 1;
  return <>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="rp-mc">
      <Card id="mua" k="Tổng mua" v={fmt(c.mua)} s={`${fmt(c.pn)} phiếu nhập`} /><Card id="tra" k="Trả hàng NCC" v={fmt(c.tra)} />
      <Card id="paid" k="Đã trả tiền" v={fmt(c.paid)} s="trong kỳ" /><Card id="mno" k="Nợ NCC hiện tại" v={fmt(c.no)} s="không theo kỳ" />
    </div>
    <Chart days={b.days.map((x) => ({ d: x.d, dt: x.mua }))} week={b.week} sel={sel} onSel={setSel} lab={lab} one="Tiền mua" />
    <div className="text-[12.5px] min-h-5" aria-live="polite" data-testid="rp-mtip">{cur ? <>{lab(cur.d)}: mua <N v={cur.mua} /></> : <span className="text-muted">Rê chuột / chạm cột để xem số.</span>}</div>
    <div className="flex flex-wrap items-center gap-1.5"><span className="text-[12px] text-muted">Chia theo:</span><Chips id="rp-mby" lb="Chia tiền mua" v={by} set={setBy} opts={MBYS} />
      {!nh && <input id="rp-mq" className="fld !h-8 flex-1 min-w-[160px]" aria-label="Tìm NCC" placeholder="Tìm NCC: tên · SĐT" value={mq} onChange={(e) => setMq(e.target.value)} />}</div>
    {dq && <DetailModal q={dq} onClose={() => setDq(null)} />}
    <div className="rounded-lg border border-line" data-testid="rp-mtb"><table className={'w-full border-collapse text-[12.5px] ' + CARDS}>
      <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5 whitespace-nowrap">{by === 'th' ? 'Thương hiệu' : nh ? 'Nhóm hàng' : 'NCC'}</th><th className={TH}>{by === 'th' ? 'Số PN có hãng' : nh ? 'Số PN có nhóm' : 'Số PN'}</th>
        <th className={TH}>Giá trị mua</th><th className={TH}>Trả hàng</th><th className={TH}>Mua thuần ↓</th>{nh ? <th className={TH}>% mua thuần</th> : <><th className={TH}>Đã trả trong kỳ</th><th className={TH}>Nợ hiện tại</th></>}</tr></thead>
      <tbody>{RL.map((r) => { const go = nh ? () => setDq({ kind: 'mua', k: r.k, title: `Mua · ${by === 'th' ? 'thương hiệu' : 'nhóm'} ${r.k}`, buy: by as 'nhom' | 'th', ...rng }) : !r.le && r.sid ? () => { location.hash = '#/doi-tac?ncc=' + r.sid; } : undefined;
        return <tr key={r.sid ?? r.k} data-row={r.k} onClick={go} tabIndex={go ? 0 : undefined} onKeyDown={go ? (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } } : undefined}
          className={`border-b border-line ${go ? 'cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2' : ''}`}>
          <td className="px-2 py-1.5 sm:max-w-[240px] sm:truncate max-sm:basis-full font-semibold sm:font-normal [overflow-wrap:anywhere]" title={r.k}>{r.k}{go && <span className="sm:hidden float-right font-normal text-muted">›</span>}</td><td className="px-2 text-right num"><L l="PN" />{fmt(r.pn)}</td><td className="px-2 text-right"><L l="Mua" /><N v={r.mua} /></td>
          <td className="px-2 text-right"><L l="Trả" />{r.tra ? <N v={r.tra} /> : <span className="text-muted">—</span>}</td><td className="px-2 text-right"><L l="Thuần" /><N v={r.thuan} /></td>
          {nh ? <td className="px-2 text-right num"><L l="%" />{Math.round(r.thuan / th0 * 100)}%</td> : <><td className="px-2 text-right"><L l="Đã trả" /><N v={r.paid ?? 0} /></td><td className="px-2 text-right"><L l="Nợ" />{r.no == null ? <span className="text-muted">—</span> : <N v={r.no} />}</td></>}</tr>; })}
        {!RL.length && <tr><td colSpan={7} className="px-2 py-3 text-muted">{b.rows.length ? 'Không có NCC khớp.' : 'Chưa nhập hàng trong kỳ.'}</td></tr>}
        <tr data-testid="rp-msum"><td className="px-2 py-1.5 font-bold whitespace-nowrap max-sm:basis-full">Cộng{filt && ' (đang lọc)'}</td><td className="px-2 text-right num max-sm:hidden">{nh ? <span className="text-muted text-[11px]">phiếu có nhiều nhóm</span> : fmt(sum('pn'))}</td>
          <td className="px-2 text-right font-bold"><L l="Mua" /><N v={filt ? sum('mua') : c.mua} /></td><td className="px-2 text-right font-bold"><L l="Trả" /><N v={filt ? sum('tra') : c.tra} /></td>
          <td className="px-2 text-right font-bold"><L l="Thuần" /><N v={filt ? sum('thuan') : c.mua - c.tra} /></td>
          {nh ? <td className="px-2 text-right num max-sm:hidden">100%</td> : <><td className="px-2 text-right font-bold"><L l="Đã trả" /><N v={sum('paid')} /></td><td className="px-2 text-right font-bold"><L l="Nợ" /><N v={sum('no')} /></td></>}</tr></tbody></table></div>
    <p className="text-[11.5px] text-muted m-0">Tổng mua = phiếu nhập đã xác nhận (sau chiết khấu) · Trả hàng = phiếu trả NCC đã chốt trong kỳ · {nh ? (by === 'th' ? 'thương hiệu' : 'nhóm hàng') + ' tính theo dòng phiếu nhập · bấm dòng → chi tiết (hàng, phiếu nhập).' : 'bấm dòng → Đối tác › NCC.'}</p>
  </>;
}

function HangTab({ it, sl, sort, setSort, cat, setCat, brand, setBrand, days, setDays, iq, setIq, n, setN, rng }: { it?: Items; sl?: Slow; sort: 'dt' | 'sl' | 'lai'; setSort: (s: 'dt' | 'sl' | 'lai') => void; cat: string; setCat: (c: string) => void; brand: string; setBrand: (b: string) => void; days: number; setDays: (d: number) => void;
  iq: string; setIq: (s: string) => void; n: number; setN: (n: number) => void; rng: { from: string; to: string; cuts?: string } }) {
  const [dq, setDq] = useState<DQ | null>(null), open = (pid: string, name: string) => setDq({ kind: 'hang', k: pid, title: name, ...rng });
  return <div className="grid lg:grid-cols-2 gap-3 items-start">
    {dq && <DetailModal q={dq} onClose={() => setDq(null)} extra={<a className="btn sm self-start" data-testid="det-ed" href={'#/hang-hoa?ed=' + encodeURIComponent(dq.k)}>Mở hàng</a>} />}
    <section className="min-w-0 flex flex-col gap-1.5"><b className="text-[13px]">Bán chạy · top {n}{it?.n != null && <span className="font-normal text-muted"> / {it.n} hàng có bán</span>}</b>
      <input id="rp-iq" className="fld !h-8" aria-label="Tìm hàng bán chạy" placeholder="Tìm hàng: tên (gõ không dấu được)" value={iq} onChange={(e) => setIq(e.target.value)} />
      <div className="flex flex-wrap items-center gap-1.5"><Chips id="rp-srt" lb="Xếp theo" v={sort} set={setSort} opts={[['dt', 'Doanh thu'], ['sl', 'Số lượng'], ['lai', 'Lãi']]} />
        <label className="text-[12px] inline-flex items-center gap-1">Nhóm <select id="rp-cat" className="fld !h-8 !w-auto" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Tất cả</option>{[...new Set([...(it?.cats ?? []), ...(cat ? [cat] : [])])].map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="text-[12px] inline-flex items-center gap-1 min-w-0">Thương hiệu <select id="rp-br" className="fld !h-8 !w-auto max-w-[170px]" value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">Tất cả</option>{[...new Set([...(it?.brands ?? []), ...(brand ? [brand] : [])])].map((x) => <option key={x}>{x}</option>)}</select></label></div>
      <div className="rounded-lg border border-line" data-testid="rp-top"><table className={'w-full border-collapse text-[12.5px] ' + CARDS}>
        <thead><tr className="text-[11.5px] text-muted border-b border-line"><th className="text-left font-medium px-2 py-1.5 whitespace-nowrap">#</th><th className="text-left font-medium px-2">Hàng</th><th className="text-right font-medium px-2 whitespace-nowrap">SL</th><th className="text-right font-medium px-2 whitespace-nowrap">Doanh thu</th><th className="text-right font-medium px-2 whitespace-nowrap">Lãi</th></tr></thead>
        <tbody>{(it?.rows ?? []).map((r, i) => <tr key={r.pid} data-top={r.pid} tabIndex={0} title="Xem chi tiết (Enter)" onClick={() => open(r.pid, r.name)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); open(r.pid, r.name); } }}
          className="border-b border-line cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary focus-visible:-outline-offset-2"><td className="px-2 py-1.5 num max-sm:hidden">{i + 1}</td>
          <td className="px-2 py-1.5 min-w-[160px] max-sm:basis-full font-semibold sm:font-normal [overflow-wrap:anywhere]"><span className="sm:hidden num">{i + 1}. </span>{r.name}{!brand && <span className="block text-[11px] text-muted font-normal">{r.br}</span>}</td>
          <td className="px-2 text-right whitespace-nowrap num"><L l="SL" />{qf(r.q)} {r.unit}</td><td className="px-2 text-right"><L l="Doanh thu" /><N v={r.dt} /></td><td className="px-2 text-right"><L l="Lãi" />{r.miss ? <span className="text-muted" title="Có dòng chưa có vốn: lãi chưa tính">—</span> : <N v={r.lai} />}</td></tr>)}
          {it && !it.rows.length && <tr><td colSpan={5} className="px-2 py-3 text-muted">{it.n ? 'Không có hàng khớp.' : 'Chưa bán hàng trong kỳ.'}</td></tr>}</tbody></table></div>
      {it && (it.n ?? 0) > it.rows.length && n < 100 && <button className="btn sm self-start" data-testid="rp-more" onClick={() => setN(n === 20 ? 50 : 100)}>Xem thêm (top {n === 20 ? 50 : 100})</button>}
      <span className="text-[11.5px] text-muted">Bấm hàng (Enter) → chi tiết: theo ngày · hoá đơn · khách mua.</span></section>
    <section className="min-w-0 flex flex-col gap-1.5"><b className="text-[13px]">Bán chậm · còn tồn, không bán</b>
      <Chips id="rp-slw" lb="Số ngày" v={days} set={setDays} opts={[[30, '30 ngày'], [60, '60 ngày'], [90, '90 ngày']]} />
      <div className="rounded-lg border border-line bg-surface" data-testid="rp-slow">{(sl?.rows ?? []).map((r) => <div key={r.pid} data-slow={r.pid} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 items-center px-2.5 py-1.5 border-b border-line last:border-0">
        <span className="min-w-0"><b className="block truncate" title={r.name}>{r.name}</b><span className="block truncate text-[11.5px] text-muted">{r.br} · tồn <span className="num">{qf(r.q)}</span> {r.unit} · vốn <N v={r.val} /></span>
          <span className="block truncate text-[11.5px] text-muted">{r.days != null ? `${r.days} ngày chưa bán` : 'chưa bán lần nào'}</span></span>
        <a className="btn sm" href={'#/hang-hoa?ed=' + encodeURIComponent(r.pid)}>Mở hàng</a></div>)}
        {sl && !sl.rows.length && <p className="text-muted m-0 p-2.5">Không có hàng chậm quá {sl.days} ngày{brand || cat ? ' (đang lọc)' : ''}.</p>}</div>
      {sl && sl.n > 0 && <span className="text-[12px] text-muted">{sl.n} hàng · vốn nằm ở hàng chậm <b className="text-fg num" data-testid="rp-slowv">{fmt(sl.val)}</b>{sl.n > sl.rows.length ? ` (hiện ${sl.rows.length} hàng vốn lớn nhất)` : ''}</span>}</section>
    <PrioRep />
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
