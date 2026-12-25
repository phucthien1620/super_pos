/* KHO-2 ("đồng ý" 2026-12-02, wireframe kho-2.html W1 / W2): Kho › Tổng quan (Chủ / Người nhà) — ô số (máy chủ tính một lượt: stock/overview),
   bấm ô → danh sách (lọc, tick, vẽ dần khi cuộn, in) → "Tạo đợt kiểm từ n món" (mở hộp + Đợt kiểm với phạm vi điền sẵn).
   Ngưỡng kệ chưa kiểm 30 / 60 / 90 ngày · không bán 90 / 180 / 365 ngày: máy nhớ. Số tải lại 5 phút / khi vào tab. */
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { byId } from '../data/mock';
import { api } from '../lib/api';
import { match } from '../lib/search';
import { fmt } from '../lib/pricing';
import type { Key, Sc } from '../lib/kho';
import { fullName } from '../lib/variant';
import { usePos } from '../pos/usePos';
import { PrintModal, type PrintDoc } from '../ui/Print';
import { PHONE, useMq } from '../ui/useMq';

export type Th = { ke: number; ngu: number };
export type Ov = { th: Th; val: { v: number; n: number; noCost: number }; am: number; lech: number; ke: { n: number; items: number }; ngu: { n: number; v: number }; min: number; ban7: number; dot: { open: number; cho: number; bk: number } };
type It = { pid: string; vid: string; shelf: string; q: number; sale: string | null; chk: string | null; diff: boolean; val?: number; n7?: number };
type Rows = { k: string; rows: (It | { shelf: string; n: number; chk: string | null } | { cat: string; n: number; val: number })[] };
export type QK = 'am' | 'lech' | 'ke' | 'ban7' | 'min';
type K = QK | 'ngu' | 'val';

const TK = 'spos.kho.th';
export const loadTh = (): Th => { try { const x = JSON.parse(localStorage.getItem(TK) ?? '{}'); return { ke: [30, 60, 90].includes(x.ke) ? x.ke : 30, ngu: [90, 180, 365].includes(x.ngu) ? x.ngu : 90 }; } catch { return { ke: 30, ngu: 90 }; } };
const saveTh = (t: Th) => { try { localStorage.setItem(TK, JSON.stringify(t)); } catch { /* máy chặn lưu: lần sau theo mặc định */ } };
export const useOv = (th: Th) => useQuery({ queryKey: ['kho-ov', th.ke, th.ngu], queryFn: () => api.get<Ov>(`stock/overview?ke=${th.ke}&ngu=${th.ngu}`), refetchInterval: 300_000, refetchOnMount: 'always' });
export const ovRows = (k: K, th: Th) => api.get<Rows>(`stock/overview?k=${k}&ke=${th.ke}&ngu=${th.ngu}`);
export const QL: Record<QK, string> = { am: 'Âm tồn', lech: 'Lệch lần trước', ke: 'Kệ chưa kiểm', ban7: 'Bán nhiều 7 ngày', min: 'Dưới tối thiểu' };
export const qN = (o: Ov | undefined, k: QK, th: Th) => (!o ? '…' : k === 'ke' ? `> ${th.ke} ngày · ${o.ke.n} kệ · ${o.ke.items}` : String(o[k]));

const has = (id: string) => { try { return !!byId(id); } catch { return false; } };
export const itName = (pid: string, vid: string) => (has(pid) ? fullName({ pid, vid: vid || null }) : pid);
const unit0 = (pid: string) => (has(pid) ? byId(pid).units[0].n : '');
const ago = (d: string | null) => { if (!d) return 'chưa'; const n = Math.round((Date.now() - new Date(d + 'T00:00:00').getTime()) / 864e5); return n <= 0 ? 'hôm nay' : n === 1 ? 'hôm qua' : n + ' ngày trước'; };
const tr = (n: number) => (n >= 1e9 ? (Math.round(n / 1e7) / 100).toString().replace('.', ',') + ' tỷ' : n >= 1e8 ? Math.round(n / 1e6) + ' tr' : n >= 1e6 ? (Math.round(n / 1e5) / 10).toString().replace('.', ',') + ' tr' : fmt(n)); /* dưới 100 tr giữ 1 số lẻ (2,5 tr, không làm tròn thành 3 tr) */
const q4 = (n: number) => String(Math.round(n * 1e4) / 1e4).replace('.', ',');

export function OvTab({ mk, goKk }: { mk: (init: Partial<Sc>) => void; goKk: () => void }) {
  const [th, setTh0] = useState(loadTh), [k, setK] = useState<K | null>(null), q = useOv(th), o = q.data;
  const setTh = (t: Th) => { setTh0(t); saveTh(t); };
  const T = ({ id, t, n, s, on }: { id: K | 'dot'; t: string; n: string | number; s: string; on?: () => void }) =>
    <button type="button" className={`text-left rounded-lg border p-2 flex flex-col gap-0.5 min-h-[84px] cursor-pointer ${k === id ? 'bg-fg text-surface border-fg' : 'border-line bg-surface hover:border-fg'}`} data-tile={id} aria-pressed={k === id}
      onClick={on ?? (() => setK(k === id ? null : (id as K)))}>
      <span className="text-[12.5px] font-semibold">{t}</span><b className="text-[22px] num leading-tight">{n}</b><span className={`text-[11.5px] ${k === id ? 'opacity-80' : 'text-muted'}`}>{s}</span></button>;
  return <section className="flex flex-col gap-2" data-testid="kho-ov">
    {!o ? <p className="text-muted">{q.isError ? 'Chưa tải được: ' + String((q.error as Error)?.message ?? q.error) : 'Đang tính số liệu kho…'}</p> : <>
      <div className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
        <T id="am" t="Âm tồn" n={o.am} s={o.am ? 'mã · cần kiểm ngay' : 'không có'} />
        <T id="lech" t="Lệch ở lần kiểm trước" n={o.lech} s="mã · trong 90 ngày" />
        <T id="ke" t={`Kệ chưa kiểm > ${th.ke} ngày`} n={o.ke.n} s={`kệ · ${o.ke.items} món`} />
        <T id="ngu" t={`Không bán > ${th.ngu} ngày`} n={o.ngu.n} s={`mã · vốn ${tr(o.ngu.v)}`} />
        <T id="min" t="Dưới tối thiểu" n={o.min} s="mã · đặt mua ở Cần mua" />
        <T id="ban7" t="Bán nhiều 7 ngày" n={o.ban7} s="mã (tối đa 50)" />
        <T id="val" t="Giá trị tồn (theo vốn)" n={tr(o.val.v)} s={`${o.val.n} mã có tồn${o.val.noCost ? ` · chưa có vốn ${o.val.noCost}` : ''}`} />
        <T id="dot" t="Đợt kiểm đang mở" n={o.dot.open} s={`${o.dot.cho} chờ duyệt · Báo kho chờ duyệt ${o.dot.bk}`} on={goKk} />
      </div>
      <p className="m-0 text-[12px] text-muted flex flex-wrap items-center gap-x-2 gap-y-1">Ngưỡng:
        <label className="inline-flex items-center gap-1">kệ chưa kiểm<select id="ov-ke" className="fld !h-8 !w-auto max-sm:!h-11" value={th.ke} onChange={(e) => setTh({ ...th, ke: +e.target.value })}>{[30, 60, 90].map((x) => <option key={x} value={x}>{x} ngày</option>)}</select></label>
        <label className="inline-flex items-center gap-1">không bán<select id="ov-ngu" className="fld !h-8 !w-auto max-sm:!h-11" value={th.ngu} onChange={(e) => setTh({ ...th, ngu: +e.target.value })}>{[90, 180, 365].map((x) => <option key={x} value={x}>{x} ngày</option>)}</select></label>
        <span>· máy nhớ · tự tải lại 5 phút</span>
        {o.dot.bk > 0 && <a className="underline" href="#/mua-hang">Báo kho chờ duyệt ở Cần mua ›</a>}</p>
    </>}
    {k && <OvList key={k + th.ke + th.ngu} k={k} th={th} mk={mk} />}
  </section>;
}

const PAGE = 200;
function OvList({ k, th, mk }: { k: K; th: Th; mk: (init: Partial<Sc>) => void }) {
  const pos = usePos(), ph = useMq(PHONE), q = useQuery({ queryKey: ['kho-ov-l', k, th.ke, th.ngu], queryFn: () => ovRows(k, th) });
  const [f, setF] = useState(''), [off, setOff] = useState<Set<string>>(new Set()), [lim, setLim] = useState(PAGE), [prt, setPrt] = useState<PrintDoc | null>(null), end = useRef<HTMLDivElement>(null);
  const all = q.data?.rows ?? [];
  const kid = (r: Rows['rows'][number]) => ('pid' in r ? r.pid + '|' + r.vid : 'shelf' in r ? r.shelf : r.cat);
  const txt = (r: Rows['rows'][number]) => ('pid' in r ? `${itName(r.pid, r.vid)} ${r.shelf} ${has(r.pid) ? byId(r.pid).code : ''}` : 'shelf' in r ? r.shelf : r.cat);
  const rows = useMemo(() => (f.trim() ? all.filter((r) => match(f, txt(r))) : all), [all, f]); // eslint-disable-line react-hooks/exhaustive-deps
  const sel = rows.filter((r) => !off.has(kid(r))), title = { am: 'Âm tồn', lech: 'Lệch ở lần kiểm trước (90 ngày)', ke: `Kệ chưa kiểm > ${th.ke} ngày`, ngu: `Không bán > ${th.ngu} ngày`, min: 'Dưới tối thiểu', ban7: 'Bán nhiều 7 ngày', val: 'Giá trị tồn theo nhóm' }[k];
  useEffect(() => { const el = end.current; if (!el) return; const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) setLim((l) => l + PAGE); }); io.observe(el); return () => io.disconnect(); });
  const tog = (id: string, v: boolean) => setOff((s) => { const n = new Set(s); if (v) n.delete(id); else n.add(id); return n; });
  const create = () => {
    if (k === 'ke') { mk({ shelves: sel.map((r) => (r as { shelf: string }).shelf) }); return; }
    const full = !f.trim() && !off.size && k !== 'ngu';
    mk(full ? { q: [k as QK], ke: th.ke } : { picks: sel.map((r) => [(r as It).pid, (r as It).vid] as Key) });
  };
  const print = () => setPrt({ type: 'Danh sách kiểm', title: title.toUpperCase(), date: new Date().toLocaleDateString('vi-VN'), def: 'A4', opts: ['store'],
    cols: k === 'ke' ? [{ k: 'n', t: 'Kệ', main: true }, { k: 'c', t: 'Số món' }, { k: 'd', t: 'Kiểm lần cuối' }] : [{ k: 'n', t: 'Hàng', main: true }, { k: 's', t: 'Kệ' }, { k: 'q', t: 'Tồn máy', r: true }, { k: 'x', t: 'Đếm được' }],
    lines: sel.map((r) => ('shelf' in r && !('pid' in r) ? { n: r.shelf, c: String(r.n), d: ago(r.chk), l80: '' } : 'pid' in r ? { n: itName(r.pid, r.vid), s: r.shelf || '—', q: `${q4(r.q)} ${unit0(r.pid)}`, x: '', l80: '' } : { n: '', l80: '' })) });
  const head = <div className="flex flex-wrap items-center gap-2"><b className="text-[14px]" data-testid="ov-t">{title} · {all.length}</b><span className="flex-1" />
    <input type="search" className="fld !h-8 max-sm:!h-11 w-56 max-w-full [&::-webkit-search-cancel-button]:hidden" id="ov-f" aria-label="Lọc danh sách" placeholder="Lọc tên · mã · kệ" value={f} onChange={(e) => { setF(e.target.value); setLim(PAGE); }} /></div>;
  if (!q.data) return <div className="border border-line rounded-lg p-2">{head}<p className="text-muted m-0 mt-1">{q.isError ? 'Chưa tải được' : 'Đang tải…'}</p></div>;
  const ck = (id: string, lb: string) => <input type="checkbox" className="size-4 max-sm:size-5" checked={!off.has(id)} aria-label={'Chọn ' + lb} onChange={(e) => tog(id, e.target.checked)} />;
  const shown = rows.slice(0, lim), canMk = k !== 'val';
  return <div className="border border-line rounded-lg p-2 flex flex-col gap-2 min-w-0" data-testid="ov-list" data-k={k}>
    {head}
    {!rows.length ? <p className="text-muted m-0">{all.length ? 'Không có dòng khớp chữ lọc' : 'Không có món nào'}</p>
      : k === 'val' ? <table className="w-full text-[12.5px]"><thead><tr className="text-left text-muted border-b border-line"><th className="py-1 font-medium">Nhóm</th><th className="font-medium text-right">Số mã</th><th className="font-medium text-right">Giá trị</th></tr></thead>
        <tbody>{shown.map((r) => { const x = r as { cat: string; n: number; val: number }; return <tr key={x.cat} className="border-b border-line"><td className="py-1">{x.cat}</td><td className="text-right num">{x.n}</td><td className="text-right num">{fmt(x.val)}</td></tr>; })}</tbody></table>
      : ph ? <div className="flex flex-col">{shown.map((r) => { const id = kid(r);
          if (!('pid' in r)) { const x = r as { shelf: string; n: number; chk: string | null }; return <label key={id} className="flex items-start gap-2 border-t border-line py-2 min-h-11">{ck(id, 'kệ ' + x.shelf)}<span><b>Kệ {x.shelf}</b><span className="block text-[12px] text-muted">{x.n} món · kiểm {ago(x.chk)}</span></span></label>; }
          return <label key={id} className="flex items-start gap-2 border-t border-line py-2 min-h-11">{ck(id, itName(r.pid, r.vid))}<span className="min-w-0 [overflow-wrap:anywhere]"><b>{itName(r.pid, r.vid)}</b>
            <span className="block text-[12px] text-muted">{r.shelf ? 'Kệ ' + r.shelf + ' · ' : ''}tồn {q4(r.q)} {unit0(r.pid)} · kiểm {ago(r.chk)}{r.diff ? ' · lệch lần trước' : ''}{r.val != null ? ' · vốn ' + fmt(r.val) : ''}{r.n7 ? ` · ${r.n7} lượt bán` : ''}</span></span></label>; })}</div>
      : <div className="overflow-x-auto"><table className="w-full text-[12.5px] min-w-[620px]" data-testid="ov-t-tb"><thead><tr className="text-left text-muted border-b border-line">
          <th className="py-1 w-7"><input type="checkbox" className="size-4" aria-label="Chọn tất cả" checked={!sel.length ? false : sel.length === rows.length} onChange={(e) => setOff(e.target.checked ? new Set() : new Set(rows.map(kid)))} /></th>
          {k === 'ke' ? <><th className="font-medium">Kệ</th><th className="font-medium text-right">Số món</th><th className="font-medium">Kiểm lần cuối</th></>
            : <><th className="font-medium">Hàng</th><th className="font-medium">Kệ</th><th className="font-medium text-right">Tồn máy</th><th className="font-medium">Bán gần nhất</th><th className="font-medium">Kiểm gần nhất</th>
              <th className="font-medium">{k === 'ngu' ? 'Vốn nằm' : k === 'ban7' ? 'Lượt bán 7 ngày' : 'Lệch lần trước'}</th></>}</tr></thead>
        <tbody>{shown.map((r) => { const id = kid(r);
          if (!('pid' in r)) { const x = r as { shelf: string; n: number; chk: string | null }; return <tr key={id} className="border-b border-line" data-ov={id}><td className="py-1">{ck(id, 'kệ ' + x.shelf)}</td><td><b>{x.shelf}</b></td><td className="text-right num">{x.n}</td><td>{ago(x.chk)}</td></tr>; }
          return <tr key={id} className="border-b border-line" data-ov={id}><td className="py-1">{ck(id, itName(r.pid, r.vid))}</td><td className="[overflow-wrap:anywhere]"><b>{itName(r.pid, r.vid)}</b></td><td>{r.shelf || <span className="text-muted">—</span>}</td>
            <td className={`text-right num whitespace-nowrap ${r.q < 0 ? 'text-danger font-semibold' : ''}`}>{q4(r.q)} {unit0(r.pid)}</td><td>{ago(r.sale)}</td><td>{ago(r.chk)}</td>
            <td className="num">{k === 'ngu' ? fmt(r.val ?? 0) : k === 'ban7' ? r.n7 : r.diff ? 'có' : '—'}</td></tr>; })}</tbody></table></div>}
    {lim < rows.length && <div ref={end} className="text-center text-[12px] text-muted py-1">Đang vẽ thêm… ({lim} / {rows.length})</div>}
    {canMk && rows.length > 0 && <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2"><span className="text-[12.5px]">Đã chọn <b data-testid="ov-n">{sel.length}</b> {k === 'ke' ? 'kệ' : 'món'}</span><span className="flex-1" />
      <button className="btn max-sm:min-h-11" disabled={!sel.length} onClick={print}><Printer />In danh sách</button>
      <button className="btn pri max-sm:min-h-11" id="ov-mk" disabled={!sel.length} onClick={create}>Tạo đợt kiểm từ {sel.length} {k === 'ke' ? 'kệ' : 'món'}…</button></div>}
    {k === 'min' && <a className="underline text-[12.5px]" href="#/mua-hang">Đặt mua ở Mua hàng › Cần mua ›</a>}
    {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
  </div>;
}
