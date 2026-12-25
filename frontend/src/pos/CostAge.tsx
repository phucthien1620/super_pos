/* TGC-1 ("đồng ý" 2026-11-24, wireframe tgc-1.html W2): ô hàng POS khi giữ F3 / bật Xem vốn — Nhập (giá · bao lâu) và NCC báo mới nhất.
   POS-17 C2 / GV-1 ("DUYỆT WIREFRAME POS-17 code thẳng" 2026-12-16, pos-17.html ⑥): khối vốn chung cho ô hàng / ô con của loại / ô Khách từng mua —
   Vốn · Nhập · NCC thẳng cột (giá · dd/mm·bao lâu), dòng Lãi cuối. Từ 90 ngày "dd/mm cũ" cam (bao lâu ở title). NCC ▲▼% đặt trước ngày: thiếu chỗ thì
   ngày cắt …, % không mất. Ô hẹp (< 150px) chỉ còn bao lâu. Không có số: gộp 1 dòng chữ nhỏ. Nhân viên ngoài: chỉ "Vốn <mã>" (máy chủ không gửi mốc). */
import type { ReactNode } from 'react';
import { cf } from '../lib/cc';
import { buyNum, buyTxt, lastBuy2, sgn } from '../lib/buy';
import { costOf, over, pkey } from '../lib/pricing';
import { age, costAt, gapTxt, quoteNew, type Age } from '../lib/tgc';
import type { Product } from '../lib/types';
import { usePos } from './usePos';

const D = ({ a }: { a: Age }) => (!a ? null : a.old
  ? <><span className="@max-[150px]:hidden">{a.dm} </span><b className="text-warning">cũ</b></>
  : <><span className="@max-[150px]:hidden">{a.dm}·</span>{a.d ? a.d + 'n' : 'hôm nay'}</>);
const R = ({ l, v, t, k, children }: { l: string; v: string; t: string; k: string; children: ReactNode }) => <>
  <span className="text-muted" title={t}>{l}</span><b className="text-fg text-[12px]" title={t}>{v}</b>
  <span className="min-w-0 truncate" title={t} data-cb={k}>{children}</span></>;

/* NKG-1: lần nhập theo cân gần nhất "· 30.000đ/kg · 5,1 kg/đv" (Chủ / Người nhà — chỗ đã hiện giá nhập) */
export const kgLast = (pid: string, vid: string | null) => { const lk = over.lastKg[pkey(pid, vid)]; return lk ? ` · ${cf(lk.pk)}/kg${lk.kpu ? ' · ' + String(Math.round(lk.kpu * 100) / 100).replace('.', ',') + ' kg/đv' : ''}` : ''; };
export function CostBox({ p, vid, f = 1, sell, tid = 'cost-age' }: { p: Product; vid: string | null; f?: number; sell: number; tid?: string }) {
  const pos = usePos();
  if (!pos.seeLai) return <div className="costbox num" data-testid={tid}>Vốn <b>{pos.costTxt(p, vid, f)}</b></div>;
  const c = costOf(p, vid) * f, cd = costAt(p, vid)?.[0], ca = age(cd), by = buyNum(lastBuy2(p, vid), f), l = by.n, ia = age(p.inAt), q = quoteNew(p, vid), g = q ? gapTxt(q.pct) : '', prof = sell - c;
  const miss = [c > 0 ? '' : 'chưa có vốn', !pos.canCost || l > 0 ? '' : 'chưa nhập', !pos.canCost || q ? '' : 'NCC chưa báo'] /* OFF-2: bản sao không có giá nhập, NCC */.filter(Boolean).join(' · ');
  const lk = over.lastKg[pkey(p.id, vid)]; /* NKG-1 */
  const tl = `Nhập gần nhất: ${buyTxt(lastBuy2(p, vid), f)}${p.lastAt ? ' · ' + p.lastAt : ''}${ia ? ' · ' + ia.full : ''}${p.lastNcc ? ' · ' + p.lastNcc : ''}`;
  const tq = q ? `NCC ${q.ncc} báo ${cf(q.per * f)} · ${q.age.full}${g ? ' · ' + g + ' so vốn' : ''} · ${q.exp < 0 ? 'hết hạn' : 'còn ' + q.exp + ' ngày'}` : '';
  return <div className="costbox num !px-1.5 !py-1 text-[11px] leading-[1.55]" data-testid={tid}>
    {(c > 0 || l > 0 || q) && <div className="grid grid-cols-[minmax(34px,auto)_auto_minmax(0,1fr)] @max-[150px]:grid-cols-[minmax(30px,auto)_auto_minmax(0,1fr)] gap-x-1.5 items-baseline whitespace-nowrap">
      {c > 0 && <R l="Vốn" k="v" v={cf(c)} t={`Vốn ${cf(c)}${ca ? ' · đổi ' + ca.full : ''}`}><D a={ca} /></R>}
      {l > 0 && <R l="Nhập" k="n" v={cf(l)} t={tl + (lk ? ` · ${cf(lk.pk)}/kg${lk.kpu ? ' · ' + String(lk.kpu).replace('.', ',') + ' kg/đv' : ''}` : '')}>{lk && <span data-testid="cb-pk">{cf(lk.pk)}/kg </span>}<D a={ia} /></R>}
      {l > 0 && by.two && <R l="Có CP" k="cp" v={cf(by.v)} t={tl}>{sgn(by.v - by.n)} {by.w}</R>}{/* GN-1: Nhập = giá NCC · Có CP = có chi phí, chỉ khi khác */}
      {q && <R l="NCC" k="q" v={cf(q.per * f)} t={tq}>{g && <b className="text-fg">{g} </b>}{q.exp < 0 && <b className="text-warning">hết hạn </b>}<D a={q.age} /></R>}
      {c > 0 && <div className="col-span-3 flex justify-between gap-1 border-t border-line mt-0.5 pt-0.5"><span className="text-muted">Lãi</span>
        <b className={`text-[12px] ${prof < 0 ? 'text-danger' : 'text-fg'}`}>{prof >= 0 ? '+' : ''}{cf(prof)} ({sell ? Math.round((prof * 100) / sell) : 0}%)</b></div>}
    </div>}
    {miss && <div className="text-muted" data-cb="miss">{miss[0].toUpperCase() + miss.slice(1)}</div>}
  </div>;
}
