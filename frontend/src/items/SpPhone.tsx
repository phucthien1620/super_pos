/* BC-1C1 (bo-cuc-1.html): Hàng hoá trên điện thoại (≤ 760px) — ô tìm + Lọc (số) + ⋯ · nhãn lọc đang bật · dòng gọn, bấm mở hồ sơ · Chọn */
import { prioOn } from '../lib/prio';
import { useGrow } from '../ui/grow';
import { Thumb } from './Gallery';
import { Dt } from './cells';
import { priceAt } from '../lib/tgc';
import { Fragment, memo, useCallback, useRef, type ReactNode } from 'react';
import { products, rpWhy } from '../data/mock';
import { rlOf, rlSrc } from '../lib/rl';
import { agoTxt, flagsOf, allLines, brands, catItems, catOf, lowKs, lowOf, SRT, stMatch, cbParts, stockSum, temOf, temSet, priceTxt, vkeys, type Filt, type Srt } from '../lib/items';
import { canMake } from '../lib/pricing';
import type { Product } from '../lib/types';
import { Combo } from '../ui/Combo';
import { PhoneBar, PRadio } from '../ui/PhoneBar';
import { lab } from '../lib/attr';
import { def } from '../lib/items';

export const F0: Filt = { st: 'all', cat: '', brand: '', line: '' };
const shelves = () => [...new Set(products.map((p) => p.shelf ?? '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));

/* nhãn các lọc đang bật: [khoá, chữ, bỏ] */
function onTags(f: Filt, stf: [Filt['st'], string][]): [string, string, Partial<Filt>][] {
  const t: [string, string, Partial<Filt>][] = [];
  if (f.st !== 'all') t.push(['st', 'Trạng thái: ' + stf.find((x) => x[0] === f.st)![1], { st: 'all' }]);
  if (f.cat) t.push(['cat', 'Nhóm: ' + (catOf(f.cat)?.c.name ?? f.cat), { cat: '' }]);
  if (f.brand) t.push(['brand', 'Thương hiệu: ' + f.brand, { brand: '' }]);
  if (f.line) t.push(['line', 'Dòng: ' + f.line, { line: '' }]);
  if (f.ke) t.push(['ke', 'Kệ: ' + f.ke, { ke: '' }]);
  if (f.av) t.push(['av', 'Thuộc tính: ' + (def(f.av.key)?.label ?? f.av.key) + (f.av.v != null ? ' = ' + lab(def(f.av.key), f.av.v) : ''), { av: undefined }]);
  if (f.sz?.some(Boolean) || f.szNo || f.szRv) t.push(['sz', 'Kích thước', { sz: undefined, szNo: undefined, szRv: undefined }]);
  return t;
}

export function SpPhoneBar({ search, f, setF, stf, n, pickOn, setPickOn, tools, onSz, extra, srt, setSrt }: {
  srt: Srt; setSrt: (v: Srt) => void; /* HH-6 Xếp theo: đầu bảng Lọc */
  search: ReactNode; f: Filt; setF: (f: Filt) => void; stf: [Filt['st'], string][]; n: number; pickOn: boolean; setPickOn: (v: boolean) => void;
  tools: ReactNode; onSz: () => void; extra?: ReactNode;
}) {
  const sep = stf.findIndex((x) => x[0] === 'ngung');
  const lb = (t: string, el: ReactNode) => <div className="grid gap-0.5"><b className="text-[12.5px]">{t}</b>{el}</div>;
  return <PhoneBar search={search} tags={onTags(f, stf).map(([k, t, rm]) => [k, t, () => setF({ ...f, ...rm })])} onClear={() => setF(F0)} n={n} unit="hàng" tools={tools}
    info={f.st === 'all' ? ' · đang bán, chờ duyệt' : ''}
    right={<>{extra}<button className="btn sm" id="b-pick" aria-pressed={pickOn} onClick={() => setPickOn(!pickOn)}>{pickOn ? 'Xong' : 'Chọn'}</button></>}
    filters={(close) => { const cbs = cbParts(), rps = temSet(); /* PERF-1 · HHO-2 E: chỉ dựng khi mở bảng Lọc, không mỗi lần vẽ */ return <>
      <b className="text-[12.5px] -mb-2">Xếp theo</b>
      <div role="radiogroup" aria-label="Xếp theo" className="grid grid-cols-2 gap-1">{SRT.map(([k, t]) => <PRadio key={k} on={srt === k} onPick={() => setSrt(k)} data-srt={k}>{t}</PRadio>)}</div>
      <div className="grid grid-cols-2 gap-2">
        {lb('Nhóm', <Combo id="f-cat" text={(v) => (v ? catOf(v)?.c.name : 'Mọi nhóm')} label="Nhóm" type="cat" items={() => [{ v: '', t: 'Mọi nhóm', top: true }, ...catItems()]} value={f.cat} onPick={(v) => setF({ ...f, cat: v })} />)}
        {lb('Thương hiệu', <Combo id="f-brand" text={(v) => v || 'Mọi thương hiệu'} label="Thương hiệu" type="brand" items={() => [{ v: '', t: 'Mọi thương hiệu', top: true }, ...brands().map((b) => ({ v: b, t: b }))]} value={f.brand} onPick={(v) => setF({ ...f, brand: v })} />)}
        {lb('Dòng hàng', <Combo id="f-line" text={(v) => v || 'Mọi dòng hàng'} label="Dòng hàng" type="line" items={() => [{ v: '', t: 'Mọi dòng hàng', top: true }, ...allLines().map((b) => ({ v: b, t: b }))]} value={f.line} onPick={(v) => setF({ ...f, line: v })} />)}
        {lb('Kệ', <Combo id="f-ke" text={(v) => v || 'Mọi kệ'} label="Kệ" type="ke" items={() => [{ v: '', t: 'Mọi kệ', top: true }, ...shelves().map((b) => ({ v: b, t: b }))]} value={f.ke ?? ''} onPick={(v) => setF({ ...f, ke: v })} />)}
      </div>
      <b className="text-[12.5px] -mb-2">Trạng thái</b>
      <div role="radiogroup" aria-label="Trạng thái" className="grid grid-cols-2 gap-1">
        {stf.map(([k, t], i) => <Fragment key={k}>
          {i === sep && <div className="col-span-2 text-[11.5px] text-muted mt-1">Không đang bán</div>}
          <PRadio on={f.st === k} onPick={() => setF({ ...f, st: k })} n={products.filter((p) => stMatch(p, k, f.gm, cbs, rps)).length} data-st={k}>{t}</PRadio></Fragment>)}
      </div>
      <button className="btn sm justify-self-start" id="b-szf" onClick={() => { close(); onSz(); }}>Lọc kích thước…</button>
    </>; }} />;
}

const stockTxt = (p: Product): ReactNode => {
  if (p.svc) return 'dịch vụ';
  if (p.cb && !p.cb.pack) return canMake(p).n + ' bộ';
  if (p.variants) { const lk = lowKs(p).length; return <>{vkeys(p).length} loại{lk > 0 && <b className="text-danger"> · {lk} sắp hết</b>}</>; }
  const low = lowOf(p), st = stockSum(p);
  if (st <= 0) return <b className="tag bad" data-testid="tn-het">Hết</b>; /* HH-10 A5: chữ, không chỉ màu */
  return <span className={low ? 'font-bold text-danger' : ''}>{low ? 'Sắp hết · ' : ''}tồn {st} {p.units[0].n}</span>;
};

/* QS-1b: khối Vừa quét (đầu danh sách) + dòng vừa quét nháy nền */
export type Sc = { s: Set<string>; fl: { id: string; n: number } };
/* HHO-2 E: dòng nhớ lại, tick / quét chỉ vẽ dòng vừa đổi. Hàng sửa tại chỗ (cùng đối tượng) nên ver = khoá dữ liệu của trang + nội dung chính hàng đó (đổi giá hàng loạt sửa thẳng, chưa đổi khoá trang) */
const SpRow = memo(function SpRow({ p, on, pickOn, scn, fl, tem, al, sp, gd, tg, tap }: { p: Product; ver: string; on: boolean; pickOn: boolean; scn: boolean; fl: boolean; tem: boolean; al: boolean; sp: boolean; gd: boolean; tg: boolean; tap: (id: string) => void }) {
  return <button data-id={p.id} {...(scn ? { 'data-scn': '' } : {})} {...(prioOn(p) ? { 'data-prio': '' } : {}) /* UT-1 C4a */} aria-pressed={pickOn ? on : undefined}
      className={`grid ${pickOn ? 'grid-cols-[auto_40px_minmax(0,1fr)_auto] max-[359px]:grid-cols-[auto_40px_minmax(0,1fr)]' : 'grid-cols-[40px_minmax(0,1fr)_auto] max-[359px]:grid-cols-[40px_minmax(0,1fr)]'} gap-x-2 gap-y-0.5 items-center w-full min-h-16 px-1.5 py-2 border-b border-line text-left cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${fl ? 'cl-new' : ''}`}
      onClick={() => tap(p.id)}>
      {pickOn && <input type="checkbox" tabIndex={-1} aria-hidden className="row-span-2 w-5 h-5 pointer-events-none" checked={on} readOnly />}
      <span className="row-span-2"><Thumb p={p} c="size-10" /></span>{/* HH-7 ảnh 200px · HH-10 A3 chưa có ảnh: chữ cái đầu */}
      <span className="font-semibold leading-snug line-clamp-2 min-w-0">{p.name}{sp && p.spec && <span className="font-normal text-[12px] text-muted" data-testid="sp-in"> · {p.spec}</span>}</span>
      <span className="text-right font-bold num whitespace-nowrap max-[359px]:text-left max-[359px]:whitespace-normal max-[359px]:[grid-column:-2/-1]" data-testid="ph-price">{/* HH-10 H6: 320 giá xuống dưới tên, không cắt số */}{p.variants || !p.base ? <span className="text-[12px] font-normal text-muted">{priceTxt(p)}</span> : priceTxt(p)}{tg && !p.variants && <span className="font-normal"><Dt iso={priceAt(p, null)} w="Giá lẻ" /></span>}</span>
      <span className="text-[12px] text-muted truncate min-w-0 max-[359px]:[grid-column:-2/-1]">{[(() => { const fl = flagsOf(p).filter((x) => !/^Chờ duyệt|^Ngừng bán/.test(x)); return fl.length > 0 && <b key="f" className="text-warning" data-testid="flags" title={fl.join(' · ')}>{fl.length === 1 ? fl[0].replace("chưa có ", "chưa ") : `${fl.length} việc`}</b>; })() /* HH-10 A4 */, gd && <b key="g" data-testid="gd">giá {agoTxt(p.pAt)}</b>, p.nopos && 'không bán POS', p.st === 'cho' && <b key="c" className="text-warning">Chờ duyệt</b>, p.st === 'ngung' && <b key="n">Ngừng bán</b>, (() => { const n = rlOf(p).length; return n > 0 && <b key="rl" data-testid="rl-n">{n} cỡ ra lẻ</b>; })(), p.cb?.rls && 'ra lẻ từ ' + (rlSrc(p)?.name ?? ''), tem && (rpWhy[p.id + '|'] ? 'in lại tem · ' + rpWhy[p.id + '|'] : 'in lại tem'), p.code, p.shelf && (/^kệ/i.test(p.shelf) ? p.shelf : 'kệ ' + p.shelf), al && p.alias]
        .filter(Boolean).flatMap((x, i) => (i ? [' · ', x] : [x]))}</span>
      <span className="text-right text-[12px] whitespace-nowrap max-[359px]:text-left max-[359px]:[grid-column:-2/-1] max-[359px]:whitespace-normal">{stockTxt(p)}</span>
    </button>;
});
export function SpRows({ ver, rps, sc, list, pickOn, pick, setPick, onOpen, al, sp, gd, tg }: {
  sc?: Sc;
  gd?: boolean; /* HH-6: xếp / lọc theo giá → "giá 8 tháng" đầu dòng phụ */
  tg?: boolean; /* TGC-1: ngày đổi giá lẻ dưới giá (Chủ / Người nhà) */
  ver: string; rps: Set<string>; list: Product[]; pickOn: boolean; pick: Record<string, boolean>; setPick: (x: Record<string, boolean>) => void; onOpen: (id: string) => void; al: boolean; sp?: boolean /* thông số nối liền tên */;
}) {
  const grow = useGrow(list.length, `${list.length}|${list[0]?.id}`); /* PERF-1: hook trước mọi return */
  const tapR = useRef<(id: string) => void>(() => {}), tap = useCallback((id: string) => tapR.current(id), []);
  tapR.current = (id) => (pickOn ? setPick({ ...pick, [id]: !pick[id] }) : onOpen(id));
  if (!list.length) return <div className="py-8 text-center text-muted">Không có hàng nào</div>;
  return <div className="border-t border-line" id="sp-l" data-testid="sp-l">
    {grow.up > 0 && <button className="btn ghost w-full my-1" data-testid="grow-up" onClick={grow.addUp}>↑ Xem {grow.up} hàng phía trên</button>}
    {list.slice(grow.s, grow.n).map((p) => <SpRow key={p.id + (sc?.fl.id === p.id ? '#' + sc.fl.n : '')} p={p} ver={ver + JSON.stringify(p)} on={!!pick[p.id]} pickOn={pickOn} scn={!!sc?.s.has(p.id)} fl={sc?.fl.id === p.id} tem={temOf(p, rps)} al={al} sp={!!sp} gd={!!gd} tg={!!tg} tap={tap} />)}
    {grow.more && <button ref={grow.ref} className="btn ghost w-full my-1" data-testid="grow-more" onClick={grow.add}>Xem thêm · còn {grow.left} hàng</button>}
  </div>;
}
