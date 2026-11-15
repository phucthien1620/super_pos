/* BC-1C1 (bo-cuc-1.html): Hàng hoá trên điện thoại (≤ 760px) — ô tìm + Lọc (số) + ⋯ · nhãn lọc đang bật · dòng gọn, bấm mở hồ sơ · Chọn */
import { useGrow } from '../ui/grow';
import { mainImg, Pic } from './Gallery';
import { Fragment, type ReactNode } from 'react';
import { products } from '../data/mock';
import { agoTxt, allLines, brands, catItems, catOf, lowKs, lowOf, SRT, stMatch, cbParts, stockSum, temOf, priceTxt, vkeys, type Filt, type Srt } from '../lib/items';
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
  const cbs = cbParts(); /* PERF-1 */
  const sep = stf.findIndex((x) => x[0] === 'ngung');
  const lb = (t: string, el: ReactNode) => <div className="grid gap-0.5"><b className="text-[12.5px]">{t}</b>{el}</div>;
  return <PhoneBar search={search} tags={onTags(f, stf).map(([k, t, rm]) => [k, t, () => setF({ ...f, ...rm })])} onClear={() => setF(F0)} n={n} unit="hàng" tools={tools}
    info={f.st === 'all' ? ' · đang bán, chờ duyệt' : ''}
    right={<>{extra}<button className="btn sm" id="b-pick" aria-pressed={pickOn} onClick={() => setPickOn(!pickOn)}>{pickOn ? 'Xong' : 'Chọn'}</button></>}
    filters={(close) => <>
      <b className="text-[12.5px] -mb-2">Xếp theo</b>
      <div role="radiogroup" aria-label="Xếp theo" className="grid grid-cols-2 gap-1">{SRT.map(([k, t]) => <PRadio key={k} on={srt === k} onPick={() => setSrt(k)} data-srt={k}>{t}</PRadio>)}</div>
      <div className="grid grid-cols-2 gap-2">
        {lb('Nhóm', <Combo id="f-cat" label="Nhóm" type="cat" items={() => [{ v: '', t: 'Mọi nhóm', top: true }, ...catItems()]} value={f.cat} onPick={(v) => setF({ ...f, cat: v })} />)}
        {lb('Thương hiệu', <Combo id="f-brand" label="Thương hiệu" type="brand" items={() => [{ v: '', t: 'Mọi thương hiệu', top: true }, ...brands().map((b) => ({ v: b, t: b }))]} value={f.brand} onPick={(v) => setF({ ...f, brand: v })} />)}
        {lb('Dòng hàng', <Combo id="f-line" label="Dòng hàng" type="line" items={() => [{ v: '', t: 'Mọi dòng hàng', top: true }, ...allLines().map((b) => ({ v: b, t: b }))]} value={f.line} onPick={(v) => setF({ ...f, line: v })} />)}
        {lb('Kệ', <Combo id="f-ke" label="Kệ" type="ke" items={() => [{ v: '', t: 'Mọi kệ', top: true }, ...shelves().map((b) => ({ v: b, t: b }))]} value={f.ke ?? ''} onPick={(v) => setF({ ...f, ke: v })} />)}
      </div>
      <b className="text-[12.5px] -mb-2">Trạng thái</b>
      <div role="radiogroup" aria-label="Trạng thái" className="grid grid-cols-2 gap-1">
        {stf.map(([k, t], i) => <Fragment key={k}>
          {i === sep && <div className="col-span-2 text-[11.5px] text-muted mt-1">Không đang bán</div>}
          <PRadio on={f.st === k} onPick={() => setF({ ...f, st: k })} n={products.filter((p) => stMatch(p, k, f.gm, cbs)).length} data-st={k}>{t}</PRadio></Fragment>)}
      </div>
      <button className="btn sm justify-self-start" id="b-szf" onClick={() => { close(); onSz(); }}>Lọc kích thước…</button>
    </>} />;
}

const stockTxt = (p: Product): ReactNode => {
  if (p.svc) return 'dịch vụ';
  if (p.cb && !p.cb.pack) return canMake(p).n + ' bộ';
  if (p.variants) { const lk = lowKs(p).length; return <>{vkeys(p).length} loại{lk > 0 && <b className="text-danger"> · {lk} sắp hết</b>}</>; }
  const low = lowOf(p);
  return <span className={low ? 'font-bold text-danger' : ''}>{low ? 'sắp hết · ' : ''}tồn {stockSum(p)} {p.units[0].n}</span>;
};

export function SpRows({ list, pickOn, pick, setPick, onOpen, al, gd }: {
  gd?: boolean; /* HH-6: xếp / lọc theo giá → "giá 8 tháng" đầu dòng phụ */
  list: Product[]; pickOn: boolean; pick: Record<string, boolean>; setPick: (x: Record<string, boolean>) => void; onOpen: (id: string) => void; al: boolean;
}) {
  const grow = useGrow(list.length, `${list.length}|${list[0]?.id}`); /* PERF-1: hook trước mọi return */
  if (!list.length) return <div className="py-8 text-center text-muted">Không có hàng nào</div>;
  return <div className="border-t border-line" id="sp-l" data-testid="sp-l">
    {list.slice(0, grow.n).map((p) => <button key={p.id} data-id={p.id} aria-pressed={pickOn ? !!pick[p.id] : undefined}
      className={`grid ${pickOn ? 'grid-cols-[auto_40px_minmax(0,1fr)_auto]' : 'grid-cols-[40px_minmax(0,1fr)_auto]'} gap-x-2 gap-y-0.5 items-center w-full min-h-16 px-1.5 py-2 border-b border-line text-left cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus`}
      onClick={() => (pickOn ? setPick({ ...pick, [p.id]: !pick[p.id] }) : onOpen(p.id))}>
      {pickOn && <input type="checkbox" tabIndex={-1} aria-hidden className="row-span-2 w-5 h-5 pointer-events-none" checked={!!pick[p.id]} readOnly />}
      <span className="row-span-2 size-10" data-img={mainImg(p) ? 1 : undefined}>{mainImg(p) && <Pic im={mainImg(p)!} className="size-10 rounded" />}</span>{/* HH-7: ảnh 200px, không ảnh: ô trống không viền */}
      <span className="font-semibold leading-snug line-clamp-2 min-w-0">{p.name}</span>
      <span className="text-right font-bold num whitespace-nowrap">{p.variants || !p.base ? <span className="text-[12px] font-normal text-muted">{priceTxt(p)}</span> : priceTxt(p)}</span>
      <span className="text-[12px] text-muted truncate min-w-0">{[gd && <b key="g" data-testid="gd">giá {agoTxt(p.pAt)}</b>, p.nopos && 'không bán POS', p.st === 'cho' && <b key="c" className="text-warning">Chờ duyệt</b>, p.st === 'ngung' && <b key="n">Ngừng bán</b>, temOf(p) && 'in lại tem', p.code, p.shelf && (/^kệ/i.test(p.shelf) ? p.shelf : 'kệ ' + p.shelf), al && p.alias]
        .filter(Boolean).flatMap((x, i) => (i ? [' · ', x] : [x]))}</span>
      <span className="text-right text-[12px] whitespace-nowrap">{stockTxt(p)}</span>
    </button>)}
    {grow.more && <button ref={grow.ref} className="btn ghost w-full my-1" data-testid="grow-more" onClick={grow.add}>Xem thêm · còn {grow.left} hàng</button>}
  </div>;
}
