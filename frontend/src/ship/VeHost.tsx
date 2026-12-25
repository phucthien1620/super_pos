/* GN-9 ("đồng ý" 2026-12-07, wireframe gn-9.html W2–W4): người giao về — quét phiếu giao (ô tìm POS · ô tìm Giao nhận · camera) → hộp "Người giao về · <tên>".
   Mỗi phiếu một dòng, mặc định giao đủ · thu đủ; "Khác" cho dòng khác (thu thiếu · CK · khách nợ · trả lại món · giao không được) · phiếu chưa quét của người này ·
   tiền mặt phải nộp · Enter (ô quét trống) = một lần ghi (sales/ships do=ve) + một phiếu thu chỉ các phiếu đã quét. Nhân viên: chỉ ghi đã giao (tiền chờ Chủ / Người nhà).
   Phiếu Chờ giao (quên bấm Bắt đầu giao) → ghi bù. Danh sách giữ trên máy theo người giao (đóng giữa chừng không mất). */
import { useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { store } from '../data/mock';
import { api, ApiErr, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import { pgNo } from '../pos/LayHost';
import { usePos } from '../pos/usePos';
import { Modal, Need } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { ScanBtn } from '../ui/Scan';
import type { Drv, Ship } from './ShipPage';

type How = 'du' | 'thieu' | 'no' | 'ck' | 'tra' | 'fail';
interface Row { s: Ship; how: How; got: number | null; why: string; ck: number | null; ret: Record<string, number>; appr?: string }
const HOW: [How, string][] = [['du', 'Giao đủ · thu đủ'], ['thieu', 'Thu thiếu'], ['ck', 'Khách chuyển khoản'], ['no', 'Khách nợ'], ['tra', 'Khách trả lại món'], ['fail', 'Giao không được']];
const KEY = 'spos.ve.';
const LIVE = ['cho', 'dang', 'nop'];
const need = (s: Ship) => Math.max(0, (s.need ?? s.cod) - (s.ck ?? 0));
const retVal = (r: Row) => r.s.lines.reduce((a, l) => a + Math.round((l.price ?? 0) * (r.ret[l.k ?? ''] ?? 0)), 0);
/* tiền mặt người giao đang cầm của dòng */
export const cashOf = (r: Row) => (r.s.st === 'nop' ? r.s.got ?? 0 : r.how === 'fail' ? 0 : r.how === 'du' ? need(r.s) : r.how === 'ck' ? Math.max(0, need(r.s) - (r.ck ?? 0))
  : r.how === 'tra' ? Math.max(0, need(r.s) - retVal(r)) : Math.min(need(r.s), r.got ?? 0));
const row0 = (s: Ship): Row => ({ s, how: s.ckw ? 'ck' : 'du', got: null, why: '', ck: s.ckw || null, ret: {} });
const tagOf = (r: Row) => (r.s.st === 'nop' ? 'Đã báo giao · chờ nộp' : r.how === 'du' ? (need(r.s) ? 'Giao đủ · thu đủ' : 'Giao xong · không thu') : HOW.find((h) => h[0] === r.how)![1]);
/* lỗi của dòng (chưa đủ thông tin) — '' = được */
export const rowErr = (r: Row, mgr: boolean) => {
  if (r.s.st === 'nop') return '';
  if (r.how === 'fail' && !r.why.trim()) return 'Giao không được: ghi lý do';
  if (r.how === 'thieu' && !r.why.trim()) return 'Thu thiếu: ghi lý do';
  if (r.how === 'thieu' && (r.got ?? 0) >= need(r.s)) return 'Thu thiếu: tiền mặt phải ít hơn ' + fmt(need(r.s)) + 'đ';
  if (r.how === 'ck' && !mgr) return 'Khách chuyển khoản: Chủ / Người nhà xác nhận tiền vào tài khoản';
  if (r.how === 'ck' && !((r.ck ?? 0) > 0 && (r.ck ?? 0) <= need(r.s))) return `Số chuyển khoản từ 1 đến ${fmt(need(r.s))}đ`;
  if (r.how === 'tra' && !retVal(r)) return 'Khách trả lại: ghi số lượng trả';
  return '';
};
const body = (r: Row) => (r.s.st === 'nop' ? { no: r.s.no } : r.how === 'fail' ? { no: r.s.no, do: 'fail', why: r.why }
  : { no: r.s.no, got: cashOf(r), why: r.why, ret: r.how === 'tra' ? r.ret : {}, short: r.how === 'thieu' ? 'khac' : r.how === 'no' && cashOf(r) < need(r.s) ? 'no' : '', ck: r.how === 'ck' ? r.ck : 0, appr: r.appr });
const load = (d: string): Row[] => { try { return JSON.parse(localStorage.getItem(KEY + d) ?? '[]'); } catch { return []; } };
const keep = (d: string, rs: Row[]) => { try { if (rs.length) localStorage.setItem(KEY + d, JSON.stringify(rs)); else localStorage.removeItem(KEY + d); } catch { /* máy đầy: chỉ mất phần nhớ */ } };
const hm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '');

/* phát từ ô tìm POS (qua LayHost) / ô tìm Giao nhận: detail = số phiếu hoặc phiếu đã tải */
export const veScan = (x: string | Ship) => dispatchEvent(new CustomEvent('ve-scan', { detail: x }));

export function VeHost() {
  const pos = usePos(), qc = useQueryClient(), mgr = pos.role !== 'nv';
  const [drv, setDrv] = useState<string | null>(null), [rows, setRows] = useState<Row[]>([]), [all, setAll] = useState<{ ships: Ship[]; drivers: Drv[] } | null>(null);
  const [open, setOpen] = useState<number | null>(null), [note, setNote] = useState<{ t: string; d?: string } | null>(null), [hl, setHl] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const [acc, setAcc] = useState('tm'), [q, setQ] = useState('');
  const st = useRef({ drv, rows }); st.current = { drv, rows };
  const put = (d: string | null, rs: Row[]) => { setRows(rs); if (d) keep(d, rs); };
  const fresh = () => api.get<{ ships: Ship[]; drivers: Drv[] }>('sales/ships?days=1').then((r) => { setAll(r); return r; });
  const add = (x: Ship) => {
    setNote(null); setErr('');
    if (x.how === 'lay') { pos.toast(`${x.no} là gói chờ khách lấy: quét tem ở ô tìm POS (giao tại quầy)`); return; }
    if (!LIVE.includes(x.st)) { const l = [...x.log].reverse().find((y) => y.st === x.st);
      const t = `${x.no} ${x.st === 'huy' ? 'đã huỷ' : 'đã xong'} ${hm(l?.at)}${l?.by ? ' (' + l.by + ')' : ''}${x.got ? ` · ${x.drvName || ''} thu ${fmt(x.got)}đ` : ''} · không thêm`;
      if (st.current.drv != null) setNote({ t }); else pos.toast(t); return; }
    const cur = st.current.drv;
    if (cur != null && cur !== '' && x.st !== 'cho' && x.drv !== cur) { setNote({ t: `${x.no} là phiếu của ${x.drvName || 'người giao khác'}`, d: x.drv }); return; }
    if (cur == null) { const d = x.st === 'cho' && !x.drv ? '' : x.drv, old = d ? load(d).filter((r) => r.s.no !== x.no) : [];
      setDrv(d); put(d, [...old, row0(x)]); void fresh().then((r) => setRows((rs) => rs.map((y) => ({ ...y, s: r.ships.find((z) => z.no === y.s.no) ?? y.s })).filter((y) => LIVE.includes(y.s.st))), () => {}); return; }
    const rs = st.current.rows;
    if (rs.some((r) => r.s.no === x.no)) { setHl(x.no); setTimeout(() => setHl(''), 1200); return; }
    const d = cur === '' && x.drv ? x.drv : cur; if (d !== cur) setDrv(d); /* hộp chưa có người giao: lấy theo phiếu vừa quét */
    put(d, [...rs, row0(x)]);
  };
  const scan = (x: string | Ship) => {
    if (typeof x !== 'string') { add(x); return; }
    const no = pgNo(x);
    if (!no) { setErr(`"${x}" không phải số phiếu giao (VD PG123)`); return; }
    if (MOCK) { pos.toast('Người giao về cần máy chủ (bản thật)'); return; }
    void api.get<Ship>('sales/ships?no=' + no).then(add, (e) => { const t = 'Không thấy ' + no + ': ' + (e instanceof Error ? e.message : String(e)); if (st.current.drv != null) setErr(t); else pos.toast(t); });
  };
  useEffect(() => { const f = (e: Event) => scan((e as CustomEvent).detail); addEventListener('ve-scan', f); return () => removeEventListener('ve-scan', f); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (drv == null) return null;
  const close = () => { setDrv(null); setRows([]); setOpen(null); setNote(null); setErr(''); setQ(''); };
  const swap = (d: string) => { keep(drv, rows); setDrv(d); setRows(load(d)); setNote(null); setOpen(null); };
  const dv = all?.drivers.find((d) => d.id === drv), name = dv?.name ?? rows.find((r) => r.s.drv === drv)?.s.drvName ?? '';
  const left = (all?.ships ?? []).filter((s) => drv && s.drv === drv && (s.st === 'dang' || s.st === 'nop') && !rows.some((r) => r.s.no === s.no));
  const cash = rows.reduce((a, r) => a + cashOf(r), 0), ckSum = rows.reduce((a, r) => a + (r.s.st !== 'nop' && r.how === 'ck' ? r.ck ?? 0 : 0), 0);
  const upd = (i: number, p: Partial<Row>) => put(drv, rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const save = async (rs = rows) => {
    if (busy) return;
    if (!drv) { setErr('Chọn người giao'); document.getElementById('ve-drv')?.focus(); return; }
    if (!rs.length) { setErr('Quét phiếu giao trước'); return; }
    const bad = rs.findIndex((r) => rowErr(r, mgr));
    if (bad >= 0) { setErr(`${rs[bad].s.no}: ${rowErr(rs[bad], mgr)}`); setOpen(bad); return; }
    setBusy(true); setErr('');
    try {
      const r = await api.post<{ no?: string; cod?: number }>('sales/ships', { do: 've', drv, may: store.quay, rows: rs.map(body), nop: mgr ? { acc, how: 'du' } : null });
      keep(drv, []); void qc.invalidateQueries({ queryKey: ['ships'] }); void qc.invalidateQueries({ queryKey: ['ships-rem'] });
      pos.toast(`${name}: đã giao ${rs.length} phiếu${r.no ? ` · nộp ${fmt(r.cod ?? 0)}đ vào ${acc === 'ck' ? 'chuyển khoản' : 'tiền mặt'} (${r.no})` : cash ? ` · ${fmt(cash)}đ chờ Chủ / Người nhà nhận` : ''}`);
      close();
    } catch (e) {
      const no = e instanceof ApiErr ? String(e.details?.no ?? '') : '';
      if (e instanceof ApiErr && e.code === 'need_approval' && no) pos.askPin(e.message, (tok) => { const n = rs.map((x) => (x.s.no === no ? { ...x, appr: tok } : x)); put(drv, n); setBusy(false); void save(n); });
      else setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  };
  const qKey = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key !== 'Enter') return; e.preventDefault(); const v = q.trim(); setQ(''); if (v) scan(v); else void save(); };
  const ed = (r: Row, i: number) => <div className="col-span-full flex flex-col gap-1.5 border-t border-line pt-1.5" data-testid="ve-ed">
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={'Kết quả ' + r.s.no}>{HOW.map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={r.how === k} data-how={k}
      className={`btn sm max-sm:min-h-11 ${r.how === k ? 'pri' : ''}`} disabled={k === 'ck' && !mgr} title={k === 'ck' && !mgr ? 'Chủ / Người nhà xác nhận tiền chuyển khoản' : undefined}
      onClick={() => upd(i, { how: k, got: k === 'thieu' || k === 'no' ? r.got ?? 0 : r.got, ck: k === 'ck' ? r.ck ?? need(r.s) : r.ck })}>{t}</button>)}</div>
    {(r.how === 'thieu' || r.how === 'no') && <label className="flex flex-wrap items-center gap-1.5 text-[12.5px]">Tiền mặt đã thu<NumInput money className="fld !w-36" aria-label={'Tiền mặt đã thu ' + r.s.no} value={r.got} live={(v) => upd(i, { got: v })} onCommit={(v) => upd(i, { got: v })} />
      <span className="text-muted">{r.how === 'no' ? `khách nợ ${fmt(Math.max(0, need(r.s) - (r.got ?? 0)))}đ (theo hạn mức)` : `thiếu ${fmt(Math.max(0, need(r.s) - (r.got ?? 0)))}đ`}</span></label>}
    {r.how === 'ck' && <label className="flex flex-wrap items-center gap-1.5 text-[12.5px]">Khách chuyển khoản<NumInput money className="fld !w-36" aria-label={'Số chuyển khoản ' + r.s.no} value={r.ck} live={(v) => upd(i, { ck: v })} onCommit={(v) => upd(i, { ck: v })} />
      <span className="text-muted">đã thấy tiền vào tài khoản · còn tiền mặt {fmt(cashOf(r))}đ</span></label>}
    {r.how === 'tra' && <table className="w-full text-[12.5px]"><tbody>{r.s.lines.map((l) => <tr key={l.k} className="border-t border-line"><td className="py-0.5 [overflow-wrap:anywhere]">{l.name} <span className="text-muted">(giao {l.qty} {l.unit})</span></td>
      <td className="w-[96px]"><NumInput className="fld !h-9 text-right" aria-label={'SL trả lại ' + l.name} placeholder="0" value={r.ret[l.k ?? ''] || null} onCommit={(v) => upd(i, { ret: { ...r.ret, [l.k ?? '']: Math.min(l.qty, Math.max(0, v ?? 0)) } })} /></td></tr>)}</tbody></table>}
    {(r.how === 'thieu' || r.how === 'fail' || r.how === 'no') && <input className="fld" aria-label={'Lý do ' + r.s.no} placeholder={r.how === 'fail' ? 'Lý do (bắt buộc) · VD khách đi vắng' : 'Lý do · VD khách thiếu tiền lẻ'} value={r.why} onChange={(e) => upd(i, { why: e.target.value })} />}
    <span className="text-[11.5px] text-muted">{r.how === 'fail' ? 'Hàng mang về: lập phiếu trả hàng ở Giao nhận.' : r.how === 'tra' ? 'Hàng trả lại → phiếu trả hàng khi nộp tiền.' : r.how === 'thieu' ? 'Thu thiếu cần PIN Chủ / Người nhà (nhân viên).' : ''}</span>
  </div>;
  return <Modal size="lg" fit title={<>Người giao về{name ? ` · ${name}` : ''}</>} onClose={close}
    footer={<>{err && <span className="mr-auto text-[12.5px] text-danger min-w-0 [overflow-wrap:anywhere]" role="alert" data-testid="ve-err">{err}</span>}
      <button className="btn" onClick={close}>Đóng · giữ danh sách</button>
      {!rows.length && <Need t="Chưa có phiếu nào để ghi" />}<button className="btn pri" id="ve-ok" data-testid="ve-ok" disabled={busy || !rows.length} onClick={() => void save()}>{mgr && cash ? `GHI ĐÃ GIAO + NỘP ${fmt(cash)}đ` : 'GHI ĐÃ GIAO'} <kbd className="max-sm:hidden">Enter</kbd></button></>}>
    <div className="flex flex-col gap-2 text-[13px]" data-testid="ve" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void save(); } }}>
      {drv === '' && <div className="flex flex-wrap items-center gap-1.5"><label className="lbl !m-0" htmlFor="ve-drv">Người giao (phiếu chưa chọn người giao)</label>
        <select id="ve-drv" className="fld !w-auto min-w-0" value="" onChange={(e) => { setDrv(e.target.value); keep(e.target.value, rows); }}><option value="">— chọn —</option>{(all?.drivers ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>}
      <div className="flex gap-1.5 items-center min-w-0"><input id="ve-q" className="fld flex-1 min-w-0" autoFocus autoComplete="off" placeholder="Quét / gõ phiếu kế tiếp (VD PG123) · ô trống + Enter = ghi" aria-label="Quét phiếu kế tiếp"
        value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={qKey} /><ScanBtn target="#ve-q" label="Quét phiếu bằng camera" /></div>
      {note && <div className="alert bad flex flex-wrap items-center gap-2" role="alert" data-testid="ve-note"><span className="min-w-0 [overflow-wrap:anywhere]">{note.t}</span>
        {note.d && <button className="btn sm" data-testid="ve-swap" onClick={() => swap(note.d!)}>Mở hộp {all?.drivers.find((d) => d.id === note.d)?.name ?? 'người đó'} (giữ danh sách {name})</button>}</div>}
      <ul className="m-0 p-0 list-none flex flex-col gap-1.5" data-testid="ve-rows" aria-label="Phiếu đã quét">{rows.map((r, i) => { const e = rowErr(r, mgr);
        return <li key={r.s.no} data-ve={r.s.no} className={`grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_auto_auto] gap-x-2 gap-y-1 items-center rounded-lg border p-1.5 ${hl === r.s.no ? 'border-primary bg-primary/10' : e ? 'border-warning' : 'border-line'}`}>
          <span className="min-w-0 [overflow-wrap:anywhere]"><b>{r.s.no}</b> {r.s.name}{r.s.st === 'cho' && <span className="tag ml-1" data-testid="ve-bu">ghi bù</span>}
            <span className="block text-[11.5px] text-muted">{r.s.addr}{r.s.n ? ` · ${r.s.n} món` : ''}{r.s.st === 'nop' ? ` · đã báo giao ${hm([...r.s.log].reverse().find((y) => y.st === 'nop')?.at)}` : ''}</span></span>
          <span className="text-right"><span className={`tag ${r.how === 'du' || r.s.st === 'nop' ? 'ok' : 'warn'}`} data-testid="ve-tag">{tagOf(r)}</span>
            <span className="block num font-semibold" data-testid="ve-cash">{fmt(cashOf(r))}</span></span>
          <span className="flex gap-1 col-span-full sm:col-span-1 justify-end">{r.s.st !== 'nop' && <button className="btn sm max-sm:min-h-11 max-sm:flex-1" aria-expanded={open === i} data-testid="ve-khac" onClick={() => setOpen(open === i ? null : i)}>Khác ▾</button>}
            <button className="btn sm ghost ib max-sm:min-h-11 max-sm:min-w-11" aria-label={'Bỏ ' + r.s.no + ' khỏi danh sách'} title="Bỏ khỏi danh sách (không ghi)" onClick={() => { put(drv, rows.filter((_, j) => j !== i)); setOpen(null); }}><X /></button></span>
          {open === i && r.s.st !== 'nop' && ed(r, i)}
          {e && open !== i && <span className="col-span-full text-[11.5px] text-danger">{e}</span>}</li>; })}</ul>
      {!!left.length && <div className="alert flex flex-col gap-1" data-testid="ve-left"><span>{name} còn giữ <b>{left.length} phiếu chưa quét</b> (không thêm: vẫn ở {left.some((s) => s.st === 'dang') ? '"Đang giao"' : '"Chờ nộp"'}, không nộp):</span>
        {left.map((s) => <span key={s.no} className="flex flex-wrap items-center gap-1.5"><span className="min-w-0 [overflow-wrap:anywhere]">{s.no} · {s.name} · {fmt(s.st === 'nop' ? s.got ?? 0 : need(s))}đ</span>
          <button className="btn sm max-sm:min-h-11" onClick={() => add(s)}>Thêm vào</button></span>)}</div>}
      <div className="flex flex-wrap items-end justify-between gap-2 border-t border-line pt-2">
        <span>{rows.length} phiếu{ckSum ? <span className="text-muted text-[12px]"> · CK {fmt(ckSum)}đ ghi riêng</span> : ''}</span>
        <span className="text-right">Tiền mặt phải nộp <b className="block text-[24px] leading-tight num" data-testid="ve-sum">{fmt(cash)}đ</b></span></div>
      {mgr ? cash > 0 && <div className="flex flex-wrap items-center gap-2 text-[12.5px]"><label htmlFor="ve-acc">Nộp vào</label><select id="ve-acc" className="fld !w-auto" value={acc} onChange={(e) => setAcc(e.target.value)}><option value="tm">Tiền mặt</option><option value="ck">Chuyển khoản</option></select>
        <span className="text-muted">một phiếu thu "Thu COD" ghi đủ số PG đã quét</span></div>
        : <span className="text-[12px] text-muted">Nhân viên: ghi đã giao, tiền chờ Chủ / Người nhà nhận (Giao nhận › Nộp tiền).</span>}
    </div>
  </Modal>;
}
