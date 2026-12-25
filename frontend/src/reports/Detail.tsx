/* R3 W3 ("đồng ý" 2026-11-29, r3.html): hộp Chi tiết dùng chung của Báo cáo — máy tính ngăn phải, điện thoại toàn màn (Modal side).
   Một dòng báo cáo (nhóm hàng, thương hiệu, người bán, hình thức TT, ngày / tháng, giờ, bộ ghim) → tóm tắt · biểu đồ · tab Hàng · (Không bán: bộ ghim) · Hoá đơn.
   Bấm HĐ → hộp HĐ như Lịch sử; phiếu trả hiện dòng âm. Esc đóng, con trỏ về dòng đã bấm (Modal). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { byId } from '../data/mock';
import { api } from '../lib/api';
import { qf, vnE } from '../lib/items';
import { fmt } from '../lib/pricing';
import { dmy } from '../lib/pur';
import { pct, type Detail } from '../lib/report';
import { InvModal } from '../pos/HistModal';
import { Modal } from '../ui/Modal';
import { Chart, hourPts } from './Chart';

export type DQ = { kind: string; k: string; title: string; from: string; to: string; cuts?: string; buy?: 'nhom' | 'th' /* R3 đợt 2: Mua hàng → reports/bdetail */ };
const vn = (pid: string, vid: string) => { if (!vid) return ''; try { return vnE(byId(pid), vid); } catch { return vid.replace(/-/g, '/'); } };
const N = ({ v }: { v: number }) => <span className="num whitespace-nowrap">{fmt(v)}</span>;
const Row = ({ a, b, sub, id, on }: { a: React.ReactNode; b: React.ReactNode; sub?: React.ReactNode; id?: string; on?: () => void }) => {
  const c = 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 items-start px-2 py-1.5 border-b border-line last:border-0 text-[12.5px] w-full text-left';
  const body = <><span className="min-w-0 [overflow-wrap:anywhere]">{a}{sub && <span className="block text-[11.5px] text-muted">{sub}</span>}</span><span className="text-right">{b}</span></>;
  return on ? <button type="button" data-d={id} className={`${c} cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2`} onClick={on}>{body}</button> : <div data-d={id} className={c}>{body}</div>;
};

export function DetailModal({ q, onClose, extra }: { q: DQ; onClose: () => void; extra?: React.ReactNode }) {
  const p = new URLSearchParams({ kind: q.kind, k: q.k, from: q.from, to: q.to, ...(q.cuts ? { cuts: q.cuts } : {}), ...(q.buy ? { by: q.buy } : {}) });
  const d = useQuery({ queryKey: ['rep', 'det', p.toString()], queryFn: () => api.get<Detail>((q.buy ? 'reports/bdetail?' : 'reports/detail?') + p) });
  const r = d.data, pin = q.kind === 'pin', buy = !!q.buy, kh = q.kind === 'hang';
  const [tab, setTab] = useState<'h' | 'n' | 'i' | 'k'>('h'), [sel, setSel] = useState<string | null>(null), [inv, setInv] = useState<string | null>(null), [f, setF] = useState('');
  const hours = !!r?.hours, pts = r ? (r.hours ? hourPts(r.hours) : r.days) : [], lab = (x: string) => (hours ? x + 'h' : (r?.week ? 'tuần ' : '') + dmy(x));
  const cur = pts.find((x) => x.d === sel);
  const tabs: ['h' | 'n' | 'i' | 'k', string][] = [['h', `Hàng (${r?.items.length ?? 0})`], ...(pin ? [['n', `Không bán (${r?.none?.length ?? 0})`] as ['n', string]] : []), ['i', `${buy ? 'Phiếu nhập' : 'Hoá đơn'} (${r?.nInv ?? 0})`], ...(kh ? [['k', `Khách mua (${r?.custs?.length ?? 0})`] as ['k', string]] : [])];
  const hit = (s: string) => !f.trim() || s.toLowerCase().includes(f.trim().toLowerCase());
  return <>
    <Modal side size="sm" title={q.title} onClose={onClose}>
      <div className="flex flex-col gap-2 p-3 min-w-0" data-testid="det">
        {d.isError && <p className="alert bad m-0" role="alert">{String((d.error as Error).message)}</p>}
        {!r ? !d.isError && <p className="text-muted m-0">Đang tải…</p> : <>
          <p className="m-0 text-[13px]" data-testid="det-sum">{buy ? <>Mua thuần <b className="num">{fmt(r.sum.dt)}</b> · {r.sum.hd} phiếu · {r.sum.nh} hàng</> : <>Doanh thu <b className="num">{fmt(r.sum.dt)}</b> · lãi <span className="num">{fmt(r.sum.lai)}</span> ({pct(r.sum.dt, r.sum.lai)}){r.sum.miss && ' ⚠'} · {r.sum.hd} HĐ</>}</p>
          {r.sum.miss && <p className="text-[11.5px] text-muted m-0">⚠ có dòng chưa có vốn: lãi chỉ cộng phần đã có vốn.</p>}
          {pts.length > 1 && <><Chart days={pts} week={r.week} sel={sel} onSel={setSel} lab={lab} h={90} one={buy ? 'Tiền mua' : undefined} />
            <span className="text-[11.5px] min-h-4" aria-live="polite">{cur ? <>{lab(cur.d)}: {buy ? 'mua' : 'doanh thu'} <N v={cur.dt} />{!buy && <> · lãi <N v={cur.lai ?? 0} /></>}</> : <span className="text-muted">Rê / chạm cột để xem số.</span>}</span></>}
          {extra}
          <div className="flex gap-1 flex-wrap" role="tablist" aria-label="Chi tiết">{tabs.map(([k, n]) =>
            <button key={k} role="tab" aria-selected={tab === k} data-dt={k} className={`btn sm ${tab === k ? 'pri' : ''}`} onClick={() => setTab(k)}>{n}</button>)}</div>
          <input className="fld !h-8" aria-label="Tìm trong danh sách" placeholder={tab === 'i' ? (buy ? 'Tìm số phiếu, NCC' : 'Tìm số HĐ, khách, người bán') : tab === 'k' ? 'Tìm khách' : 'Tìm hàng'} value={f} onChange={(e) => setF(e.target.value)} />
          <div className="rounded-lg border border-line" data-testid={'det-' + tab}>
            {tab === 'h' && r.items.filter((x) => hit(x.name + ' ' + vn(x.pid, x.vid))).map((x) => <Row key={x.pid + '|' + x.vid} id={x.pid + '|' + x.vid}
              a={<b>{x.name}{x.vid && <span className="font-normal"> · {vn(x.pid, x.vid)}</span>}</b>} b={<N v={x.dt} />}
              sub={<>{qf(x.q)} {x.unit}{!buy && <> · {x.miss ? 'lãi —⚠ chưa có vốn' : <>lãi {fmt(x.lai)}</>}</>}</>} />)}
            {tab === 'n' && (r.none ?? []).filter((x) => hit(x.name + ' ' + vn(x.pid, x.vid))).map((x) => <Row key={x.pid + '|' + x.vid} id={x.pid + '|' + x.vid}
              a={<b>{x.name}{x.vid && <span className="font-normal"> · {vn(x.pid, x.vid)}</span>}</b>}
              b={<a className="btn sm" href={'#/hang-hoa?ed=' + encodeURIComponent(x.pid)}>Mở hàng</a>}
              sub={<>tồn {qf(x.q)} {x.unit} · vốn tồn {fmt(x.val)} · {x.last ? 'bán gần nhất ' + dmy(x.last) : 'chưa bán lần nào'}</>} />)}
            {tab === 'i' && r.invs.filter((x) => hit(`${x.no} ${x.cust} ${x.who}`)).map((x) => <Row key={x.no} id={x.no} on={x.ret ? undefined : buy ? () => { location.hash = '#/mua-hang?no=' + encodeURIComponent(x.no); } : () => setInv(x.no)}
              a={<><b>{x.no}</b>{x.ret && <span className="tag ml-1">trả</span>} · {dmy(x.d)}{!buy && ` ${String(x.h).padStart(2, '0')}h`} · {x.who}</>} b={<N v={x.dt} />}
              sub={buy ? undefined : <>{x.cust} · {x.n} dòng</>} />)}
            {tab === 'k' && (r.custs ?? []).filter((x) => hit(x.name)).map((x) => <Row key={x.cid || 'walk'} id={x.cid || 'walk'} a={<b>{x.name}</b>} b={<N v={x.dt} />} sub={`${x.n} HĐ`}
              on={x.cid ? () => { location.hash = '#/doi-tac?kh=' + encodeURIComponent(x.cid); } : undefined} />)}
            {(tab === 'h' ? !r.items.length : tab === 'n' ? !r.none?.length : tab === 'k' ? !r.custs?.length : !r.invs.length) && <p className="text-muted m-0 p-2.5">{tab === 'n' ? 'Mọi hàng trong bộ đều có bán trong kỳ.' : 'Không có dữ liệu trong kỳ.'}</p>}
          </div>
          {tab === 'i' && r.nInv > r.invs.length && <span className="text-[11.5px] text-muted">Hiện {r.invs.length} / {r.nInv} HĐ mới nhất.</span>}
        </>}
      </div>
    </Modal>
    {inv && <InvModal no={inv} onClose={() => setInv(null)} />}
  </>;
}
