/* OFF-1 Đợt 2 · 2G Việc cần làm › Bill gửi bù cần xem (wireframe off-1.html mục 5; Chủ / Người nhà) · 2H dòng báo ở Sổ quỹ, Báo cáo · nhắc khi tạo đợt kiểm kho.
   Tiền khách đã trả không bao giờ tự đổi: chỉ chọn cách ghi phần còn vướng. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { byId, products } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { whenAt } from '../lib/off';
import { KIND, type Kind } from '../lib/offq';
import { fmt } from '../lib/pricing';
import { match } from '../lib/search';
import { stockApply } from '../lib/sync';
import { Modal } from '../ui/Modal';
import { askTxt } from '../ui/Sure';
import { PHONE, useMq } from '../ui/useMq';
import { usePos } from './usePos';

interface Row { id: number; kind?: Kind | 'ban'; ref?: string; tam: string; st: 'xong' | 'co' | 'xem' | 'bo'; err: { code?: string; message?: string; details?: { row?: number | null; pid?: string; rem?: { id: string; len: number }[]; rolls?: number; roll?: number; goi?: { pid: string; vid: string | null; name: string } } };
  flags: { k: string; t: string }[]; kho: { pid: string; vid: string; q: number; n: string }[]; hd: string; by: string; sent: string; may: string; at: string; sentAt: string; cid?: string; who: string; total: number; pay: Record<string, number>; change: number;
  lines: { pid: string; vid: string | null; nm: string; unit: string; qty: number; total: number; cut?: number }[]; log: { at: string; by: string; t: string }[]; stock?: { pid: string; vid: string | null; v: number }[] }
export interface OffSrv { rows: Row[]; held: { n: number; sum: number }; moi?: { n: number; sum: number }; now: string; lag: { no: number; name: string; pend: number; seen: string | null }[] }
export const useOffXem = (on: boolean, since = '') => useQuery({ queryKey: ['off-sales', since], queryFn: () => api.get<OffSrv>('off/sales' + (since ? '?since=' + encodeURIComponent(since) : '')), enabled: !MOCK && on, refetchInterval: 300_000 /* mảng hd (~3 giây) */ });
const FL: Record<string, string> = { gia: 'Giá dưới sàn', no: 'Vượt hạn mức nợ', ton: 'Tồn âm', hang: 'Hàng không còn bán', kho: 'Đã kiểm kho sau lúc bán', duyet: 'Việc phải duyệt', gio: 'Giờ máy sai', ky: 'Kỳ nợ đã chốt', khach: 'Khách đã có hồ sơ', thu: 'Thu vượt nợ' };
const ER: Record<string, string> = { cut_changed: 'Đoạn cắt đã đổi', mismatch: 'Tổng tiền lệch', khong: 'Việc cần máy chủ', gen: 'Dữ liệu đã làm lại', rcn_locked: 'Kỳ nợ đã chốt', khach_cho: 'Khách mới chưa có trên máy chủ' };
const ten = (r: Row) => (r.st === 'xem' ? ER[r.err.code ?? ''] ?? (r.err.details?.goi ? 'Hàng đã gộp' : 'Chưa lập được') : [...new Set(r.flags.map((f) => FL[f.k] ?? f.k))].join(' · '));
const isB = (r: Row) => !r.kind || r.kind === 'ban';
const PN: Record<string, string> = { cash: 'tiền mặt', ck: 'chuyển khoản', card: 'thẻ', salary: 'trừ lương', debt: 'ghi nợ' };

export function OffXem({ onClose, onInfo }: { onClose: () => void; onInfo?: (pid: string) => void }) {
  const pos = usePos(), qc = useQueryClient(), q = useOffXem(pos.canCost), rows = q.data?.rows ?? [], ph = useMq(PHONE);
  const [sel, setSel] = useState<number | null>(null), [det, setDet] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [pick, setPick] = useState('');
  const r = rows.find((x) => x.id === sel) ?? rows[0];
  const act = async (b: Record<string, unknown>, t: string) => {
    if (!r || busy) return; setBusy(true); setErr('');
    try {
      const x = await api.post<Row>('off/sales/' + r.id, b);
      stockApply(x.stock); pos.cutLoad(); setPick('');
      if (x.st === 'xem') setErr('Vẫn chưa lập được: ' + (x.err.message ?? '')); else { pos.toast(x.st === 'co' ? `${r.tam}: còn ${x.flags.length} điều cần xem` : `${r.tam}: ${t}${x.hd && r.st === 'xem' ? ' · ' + x.hd : ''}`); if (x.st !== 'co') setDet(false); }
      await qc.invalidateQueries({ queryKey: ['off-sales'] });
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  const B = ({ t, f, pri }: { t: string; f: () => void; pri?: boolean }) => <button type="button" className={`btn min-h-11 !h-auto py-1.5 whitespace-normal text-left ${pri ? 'pri' : ''}`} disabled={busy} onClick={f}>{t}</button>;
  const go = (h: string) => { onClose(); location.hash = h; };
  const body = () => {
    if (!r) return null;
    const d = r.err.details ?? {}, i = d.row ?? null, l = i != null ? r.lines[i] : null, cut = l?.cut ?? 0, roll = d.roll ?? 100;
    const found = pick.trim().length > 1 ? products.filter((p) => (p.st ?? 'ban') === 'ban' && !p.variants && match(pick, `${p.name} ${p.alias} ${p.code}`)).slice(0, 6) : [];
    return <div className="flex flex-col gap-2.5 text-[13px] min-w-0" data-testid="ox-det" data-st={r.st}>
      {ph && <button className="btn min-h-11 self-start" onClick={() => { setDet(false); setErr(''); }}><ChevronLeft />Danh sách</button>}
      <div className="flex flex-wrap items-center gap-2"><b className="text-[16px]">{r.tam}</b>{!isB(r) && <span className="tag" data-testid="ox-kind">{KIND[r.kind as Kind]}</span>}<span className={`tag ${r.st === 'xem' ? 'bad' : 'ok'}`}>{r.st === 'xem' ? (isB(r) ? 'Chưa lập hoá đơn' : 'Chưa ghi') : `Đã ${isB(r) ? 'lập ' + r.hd : 'ghi ' + (r.ref ?? '')} · còn cờ`}</span></div>
      <p className="m-0 text-muted">{r.by} bán {r.at} · {r.sent} gửi {r.sentAt}{r.may && ` · Máy ${r.may}`}</p>
      <div className="flex flex-wrap gap-x-3 rounded-lg border border-line p-2"><span className="flex-1 min-w-[120px] [overflow-wrap:anywhere]">{r.who}</span><b className="num">{fmt(r.total)}đ</b><span className="text-muted">{Object.entries(r.pay).filter(([k]) => PN[k]).map(([k, v]) => `${PN[k]} ${fmt(k === 'cash' ? v - r.change : v)}`).join(' · ')}</span></div>
      <ul className="m-0 p-0 list-none rounded-lg border border-line divide-y divide-line" aria-label="Hàng trong bill">{r.lines.map((x, k) => <li key={k} className={`px-2 py-1.5 flex gap-2 ${r.st === 'xem' && k === i ? 'bg-warning/10 font-semibold' : ''}`}><span className="flex-1 min-w-0 [overflow-wrap:anywhere]">{x.nm}</span><span className="num whitespace-nowrap">{String(x.qty).replace('.', ',')} {x.unit}</span><span className="num whitespace-nowrap">{fmt(x.total)}</span></li>)}</ul>
      {r.st === 'co' && <>
        {r.flags.map((f, k) => <div key={k} className="alert warn !block" data-flag={f.k}><b>{FL[f.k] ?? f.k}.</b> {f.t}</div>)}
        {r.kho.length > 0 ? <div className="flex flex-wrap gap-2"><B pri t="Không trừ kho (nên chọn)" f={() => void act({ a: 'khongtru' }, 'không trừ kho')} /><B t="Vẫn trừ kho" f={() => void act({ a: 'tru' }, 'đã trừ kho')} /><span className="basis-full text-muted text-[12px]">Số đếm lúc kiểm đã không còn món này thì không trừ nữa. Chỉ trừ khi lúc đếm món còn trên kệ.</span></div>
          : <div className="flex flex-wrap gap-2"><B pri t={r.flags.some((f) => f.k === 'gia' || f.k === 'no') ? 'Chấp nhận' : 'Đã xem'} f={() => void act({ a: 'ok' }, 'đã xem')} />
            {r.hd && <B t={`Mở ${r.hd}`} f={() => go('#/?hd=' + r.hd)} />}
            {r.flags.some((f) => f.k === 'no' || f.k === 'ky') && <B t="Mở sổ nợ khách" f={() => go('#/doi-tac?kh=' + r.cid)} />}
            {onInfo && r.flags.some((f) => f.k === 'ton') && r.lines.filter((x) => byId(x.pid)).slice(0, 3).map((x) => <B key={x.pid} t={'Kiểm tồn ' + x.nm} f={() => { onClose(); onInfo(x.pid); }} />)}</div>}</>}
      {r.st === 'xem' && <>
        <div className="alert bad !block" data-testid="ox-err"><b>{ten(r)}.</b> {r.err.message}</div>
        <div className="flex flex-wrap gap-2">
          {d.goi && i != null && <B pri t={`Dùng ${d.goi.name}`} f={() => void act({ a: 'lai', map: { [i]: { pid: d.goi!.pid, vid: d.goi!.vid } } }, 'đã lập hoá đơn')} />}
          {r.err.code === 'cut_changed' && i != null && cut > 0 && <>
            {(d.rem ?? []).filter((x) => x.len >= cut - 1e-6).slice(0, 6).map((x) => <B key={x.id} pri t={`Cắt ${fmtM(cut)} m từ đoạn ${x.id} (${fmtM(x.len)} m)`} f={() => void act({ a: 'lai', cut: { [i]: { mode: 'rem', q: cut, src: x.id } } }, 'đã lập hoá đơn')} />)}
            {(d.rolls ?? 0) >= Math.ceil(cut / roll) && <B t={`Cắt từ cuộn mới (còn ${d.rolls})`} f={() => void act({ a: 'lai', cut: { [i]: { mode: 'roll', q: cut, n: Math.ceil(cut / roll) } } }, 'đã lập hoá đơn')} />}
            <B t="Lập hoá đơn, không trừ kho dòng này" f={() => void act({ a: 'lai', nk: [i] }, 'đã lập hoá đơn')} /></>}
          {r.err.code === 'mismatch' && <B pri t={`Lập theo tiền đã thu ${fmt(r.total)}đ`} f={() => void act({ a: 'lai', tien: true }, 'đã lập hoá đơn')} />}
          {i != null && r.err.code !== 'cut_changed' && r.err.code !== 'mismatch' && <B t={`Ghi "${l?.nm ?? 'dòng này'}" thành hàng gõ tay`} f={() => void act({ a: 'lai', go: [i] }, 'đã lập hoá đơn')} />}
          <B t={isB(r) ? 'Thử lập lại' : 'Thử làm lại'} f={() => void act({ a: 'lai' }, isB(r) ? 'đã lập hoá đơn' : 'đã ghi')} />
          {pos.role === 'chu' && <B t={isB(r) ? 'Bỏ bill này…' : 'Bỏ việc này…'} f={() => void askTxt(`Bỏ ${r.tam}${r.total ? ` · ${fmt(r.total)}đ` : ''}?`, '', { d: isB(r) ? 'Không lập hoá đơn, không vào sổ quỹ. Ghi lý do để sau còn tra. Nguyên bản bill vẫn giữ trên máy chủ.' : 'Không ghi việc này. Ghi lý do để sau còn tra. Nguyên bản vẫn giữ trên máy chủ.', ok: 'Bỏ' }).then((w) => { if (w) void act({ a: 'bo', why: w }, 'đã bỏ'); })} />}
        </div>
        {i != null && r.err.code !== 'mismatch' && r.err.code !== 'cut_changed' && <div className="flex flex-col gap-1.5"><label className="lbl !m-0" htmlFor="ox-pick">Hoặc chọn hàng khác thay cho "{l?.nm}"<input id="ox-pick" className="fld !h-11 mt-1" autoComplete="off" placeholder="Gõ tên / mã hàng" value={pick} onChange={(e) => setPick(e.target.value)} /></label>
          {found.map((p) => <B key={p.id} t={`${p.name} · ${fmt(p.base)}đ / ${p.units[0].n}`} f={() => void act({ a: 'lai', map: { [i]: { pid: p.id, vid: null } } }, 'đã lập hoá đơn')} />)}</div>}
        {r.err.code === 'khach_cho' && <p className="m-0 text-[12px]">Xử lý dòng "Khách mới" của máy đó trước (hoặc chờ máy đó gửi), rồi bấm Thử lập lại.</p>}
        <p className="m-0 text-muted text-[12px]">Số tiền khách đã trả giữ nguyên trong mọi cách.</p></>}
      {err && <div className="alert bad !block" role="alert" data-testid="ox-e">{err}</div>}
      {r.log.length > 0 && <ul className="m-0 pl-4 text-[12px] text-muted">{r.log.map((x, k) => <li key={k}>{x.at} · {x.by}: {x.t}</li>)}</ul>}
    </div>;
  };
  return <Modal size="lg" title={`Gửi bù cần xem · ${rows.length}`} onClose={onClose}>
    {q.isError ? <div className="alert bad" role="alert">Không tải được. <button className="btn min-h-11" onClick={() => void q.refetch()}>Thử lại</button></div> : !q.data ? <p className="text-muted">Đang tải…</p> : !rows.length ? <p className="text-muted text-center py-8 m-0" data-testid="ox-none">Không còn bill nào cần xem</p>
      : <div className="grid gap-3 sm:grid-cols-[240px_minmax(0,1fr)] min-w-0">
        {(!ph || !det) && <div className="flex flex-col min-w-0 sm:max-h-[60dvh] sm:overflow-auto" data-testid="ox-list">{rows.map((x) => <button key={x.id} type="button" data-tam={x.tam} aria-current={(!ph && x === r) || undefined} onClick={() => { setSel(x.id); setErr(''); setPick(''); setDet(true); }}
          className={`min-h-11 text-left p-2 border-b border-line cursor-pointer min-w-0 ${!ph && x === r ? 'bg-primary/12' : 'hover:bg-surface-2'}`}><span className="flex gap-2"><b className="num flex-1">{x.tam}{!isB(x) && <span className="tag ml-1.5 font-normal">{KIND[x.kind as Kind]}</span>}</b><span className="num">{fmt(x.total)}đ</span></span><span className="block text-[12px] text-muted [overflow-wrap:anywhere]">{x.st === 'xem' && <b className="text-danger">Chưa lập · </b>}{ten(x)}</span></button>)}</div>}
        {(!ph || det) && body()}</div>}
  </Modal>;
}
const fmtM = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

/* 2H: đầu trang Sổ quỹ / Báo cáo — bill gửi bù tính theo giờ bán nên số đã xem trước đó có thể tăng. Mốc = lần mở trang này gần nhất trên máy này */
export function OffNews({ k }: { k: 'quy' | 'bc' }) {
  const key = 'spos.gui.' + k, pos = usePos(), [since] = useState(() => { try { return localStorage.getItem(key) || ''; } catch { return ''; } }), [see, setSee] = useState(false);
  const d = useOffXem(pos.canCost, since || 'x').data;
  if (d?.now) try { localStorage.setItem(key, d.now); } catch { /* riêng tư */ }
  if (!d || (!d.moi?.n && !d.held.n && !see)) return null; /* xử lý xong bill cuối: hộp còn mở để thấy kết quả */
  return <><div className="alert warn !flex flex-wrap items-center gap-2 text-[12.5px]" role="status" data-testid="off-news"><span className="flex-1 min-w-[200px]">
    {!!d.moi?.n && <>Có <b>{d.moi.n} bill gửi bù</b> sau khi xem{since && ` lúc ${whenAt(Date.parse(since))}`} · <b className="num">{fmt(d.moi.sum)}đ</b>, tính vào ngày bán. </>}
    {d.held.n > 0 && <><b>{d.held.n} bill chưa lập được hoá đơn</b> · <b className="num">{fmt(d.held.sum)}đ</b> chưa vào sổ.</>}</span>
    {d.rows.length > 0 && <button className="btn min-h-11" onClick={() => setSee(true)}>Xem</button>}</div>{see && <OffXem onClose={() => setSee(false)} />}</>;
}
/* tạo đợt kiểm kho: máy còn bill chưa gửi / lâu chưa nối thì số máy chưa trừ các bill đó */
export function OffLag() {
  const pos = usePos(), ls = useOffXem(pos.canCost).data?.lag ?? [];
  if (!ls.length) return null;
  return <div className="alert warn !block text-[12.5px]" role="status" data-testid="off-lag"><b>Có thể còn bill chưa gửi:</b> {ls.map((m) => `T${m.no} ${m.name} (${m.pend ? `${m.pend} bill chờ gửi` : m.seen ? 'nối lần cuối ' + whenAt(Date.parse(m.seen)) : 'chưa nối lần nào'})`).join(' · ')}. Nên mở các máy đó cho gửi hết rồi hãy kiểm. Kiểm trước cũng được: bill gửi sau sẽ hỏi lại từng món, không tự trừ hai lần.</div>;
}
