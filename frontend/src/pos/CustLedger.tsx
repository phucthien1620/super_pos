/* Lát E · E-6 (wireframe pos.html openCLed, "đồng ý T-1…T-6"): sổ nợ khách theo ngày chứng từ, mở từ thẻ khách (Alt+A, Chủ / Người nhà).
   Kỳ: Từ lần chốt (mặc định khi đã chốt) · Tháng này · 3 tháng · Năm · Tất cả · Từ … đến …; cảnh báo lệch sau chốt; lịch sử chốt (in lại);
   In đối chiếu kỳ đang xem (Alt+I) · Đối chiếu & chốt (Alt+R, hộp chung với NCC). */
import { MoreList } from '../ui/MoreList';
import { Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, ApiErr, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import { dmy, offIso } from '../lib/pur';
import { day, drift, full, inG, rcnDoc, rName, sum, type Rcn, type RRow, type RState } from '../lib/recon';
import { hoBlk, itTxt, oRows, owedDoc, withDet, xRows, type HoRow } from '../lib/dc1';
import { DcBk } from './DcBk';
import { Cv, DcBar, DcOwed, DcSub, XlsBtn, getDet, useDet, useOpen, xBody, type Mode } from './Dc1';
import { Modal } from '../ui/Modal';
import { PrintModal, type PrintDoc } from '../ui/Print';
import { DebtModal, type Owed } from './DebtModal';
import { RcnModal } from './RcnModal';
import { usePos } from './usePos';

type K = 'ck' | 'm' | 'q' | 'y' | 'all' | 'c';
const KS: [K, string][] = [['m', 'Tháng này'], ['q', '3 tháng'], ['y', 'Năm'], ['all', 'Tất cả'], ['c', 'Từ … đến …']];

export function CustLedger({ cid, name, phone, onClose, inline, g0 }: { cid: string; name: string; phone?: string; onClose?: () => void; inline?: boolean /* DT-1: tab Công nợ của hồ sơ khách */; g0?: string /* MHH-2 C5: mở lọc sẵn nhóm */ }) {
  const pos = usePos(), [st, setSt] = useState<RState | null>(null), [k0, setK] = useState<K | ''>(''), [cf, setCf] = useState(''), [ct, setCt] = useState('');
  const [rcn, setRcn] = useState(false), [prt, setPrt] = useState<PrintDoc | null>(null), [rv, setRv] = useState(0);
  const [S, setS] = useState<string[]>(g0 ? [g0] : []), [ow, setOw] = useState<Owed[] | null>(null), [thu, setThu] = useState<{ g?: string[]; n?: string[] } | null>(null); /* MHH-2: nhóm đang chọn · HĐ còn nợ · DC-1 thu theo nhóm / HĐ đã chọn */
  const [m, setM] = useState<Mode>('ky'), op = useOpen(rv), [sel, setSel] = useState<Set<string> | null>(null); /* DC-2: 3 tab · mở từng chứng từ · HĐ đã tick (cho Bảng kê) */
  const [ho, setHo] = useState<HoRow[] | null>(null); /* DC-1 C6: HĐ người mua hộ chịu nợ thay (tham khảo, không cộng nợ) */
  useEffect(() => { if (!MOCK && pos.role !== 'nv') api.get<{ rows: HoRow[] }>(`books/recons/kh/${encodeURIComponent(cid)}/ho?det=1`).then((r) => setHo(r.rows), () => setHo([])); }, [cid, rv]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { pos.rcnGet('kh', cid).then(setSt, (e) => pos.toast('Chưa tải được sổ nợ: ' + (e instanceof ApiErr ? e.message : String(e)))); }, [cid, rv]); // eslint-disable-line react-hooks/exhaustive-deps
  const grp = st?.grp ?? [];
  useEffect(() => { if (grp.length && !MOCK) api.get<Owed[]>(`sales/customers/${encodeURIComponent(cid)}/owed`).then(setOw, () => setOw([])); }, [cid, rv, grp.length]);
  const S1 = S.filter((x) => grp.some((g) => g[0] === x)), rows = st ? (S1.length ? inG(st.rows, S1).map((r) => (r.k === 'tn' ? { ...r, why: '' } : r)) /* DC-2: phiếu thu chia phần — bỏ số tiền cả phiếu (chi tiết ghi phần gạch) */ : st.rows) : [];
  const last = st?.list[0] ?? null, k: K = k0 === 'ck' && !last ? 'all' : k0 || (last ? 'ck' : 'all'), d = new Date(), today = offIso(0);
  const from = k === 'ck' && last ? day(last.to, 1) : k === 'm' ? offIso(1 - d.getDate()) : k === 'q' ? offIso(-90) : k === 'y' ? `${d.getFullYear()}-01-01` : k === 'c' ? cf || null : null;
  const lk = k === 'ck' && !S1.length ? last : null; /* lọc nhóm: nợ đầu kỳ tính từ sổ của nhóm, không lấy số chốt cả sổ */
  const to = k === 'c' && ct ? ct : today, led = st && sum(rows, from, to, lk), dr = st && drift(st.rows, last);
  const gname = S1.map((x) => grp.find((g) => g[0] === x)![1]).join(' · ');
  /* DC-1: người mua hộ, chưa lọc nhóm → tách theo người (mỗi nhóm cộng riêng, nợ đầu kỳ theo sổ nhóm) */
  const parts = st && led && grp.length && !S1.length ? grp.map(([g, n]) => ({ g, n, l: sum(inG(st.rows, [g]), from, to, null) })).filter((p) => p.l.rows.length || p.l.end || p.l.head) : null;
  const vis = (parts ? parts.flatMap((p) => p.l.rows) : led?.rows ?? []).map((x) => x.ref), dm = useDet('kh', cid, op.refs(vis), m === 'ky', rv);
  const ky = [...new Set((parts ? parts.flatMap((p) => p.l.rows) : led?.rows ?? []).filter((x) => x.k === 'bh').map((x) => x.ref))];
  const sub = (k: string) => [`Khách hàng: ${name}${phone ? ' · ' + phone : ''}`, k, ...(S1.length ? ['Phần: ' + gname] : [])];
  const xls = () => led && xBody('kh', cid, 'BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ', sub(`Kỳ: ${from ? 'từ ' + full(from) + ' ' : ''}đến ${full(to)} · theo ngày chứng từ`),
    parts ? parts.flatMap((p) => xRows(p.l.rows, 'kh', p.n)) : xRows(led.rows, 'kh', S1.length ? gname : undefined), from ? led.head : null, led.end, { tag: S1.length ? gname : '', ...(ho?.length && !S1.length ? { ho, hoName: `Tham khảo — người mua hộ đang chịu nợ thay cho ${name} (không cộng nợ)` } : {}) });
  const doc = (c?: Rcn) => c ? rcnDoc({ kind: 'kh', name, phone, rows: st!.rows, last: null }, c.from, c.to, c)
    : rcnDoc({ kind: 'kh', name, phone, rows, last: lk, part: S1.length ? gname : undefined }, from, to);
  const tr = (x: RRow, i: number, pre = '', gS = S1) => [<tr key={pre + x.ref + i} className={`border-b border-line align-top ${x.late ? 'clash' : ''}`} data-ref={x.ref} data-lt={x.k} data-late={x.late ? 1 : undefined}>
              <td className="py-1.5 px-1.5">{x.d ? dmy(x.d) : '—'}</td><td className="px-1.5">{x.k !== 'dau' && <Cv on={op.has(x.ref)} label={x.ref} onClick={() => op.tg(x.ref)} />}{rName(x, 'kh')}{(x.late || x.why) && <span className="block text-[11px] text-muted">{[x.late && 'ghi sau chốt', x.why].filter(Boolean).join(' · ')}</span>}</td>
              <td className="text-right num px-1.5">{x.inc ? fmt(x.inc) : ''}</td><td className="text-right num px-1.5">{x.dec ? fmt(x.dec) : ''}</td><td className="text-right num px-1.5">{fmt(x.bal ?? 0)}</td></tr>, op.has(x.ref) && <DcSub key={pre + x.ref + i + 'd'} r={dm[x.ref]} cols={5} S={gS} name={name} />];
  const print = async () => { const d0 = doc(); const d1 = { ...d0, blocks: [...(d0.blocks ?? []), ...hoBlk(ho, name)] };
    try { setPrt(withDet(d1, await getDet('kh', cid, vis), { S: S1, name })); } catch { setPrt(d1); } };
  const foot = m !== 'ky' ? null : <><button className="btn mr-auto" data-k="i" title="Alt+I" data-testid="cl-print" disabled={!st} onClick={() => void print()}><Printer />In A4 {S1.length ? 'phần đang chọn' : 'kỳ đang xem'}</button>
        {grp.length > 0 && <button className="btn" data-testid="cl-thu" onClick={() => setThu({ g: S1 })}>Thu nợ{S1.length ? ' nhóm đang chọn' : ''}…</button>}
        <XlsBtn body={xls} />
        <button className="btn pri" data-k="r" title={S1.length ? 'Chốt cả sổ: chọn Phần = Tất cả' : 'Alt+R'} data-testid="cl-rcn" disabled={!!S1.length} onClick={() => setRcn(true)}>✓ Đối chiếu & chốt</button></>;
  const body = <>
      <div data-testid="cled" className="text-[12.5px] flex flex-col gap-2">
        <p className="text-[11.5px] text-muted m-0">Theo ngày chứng từ (ngày lập; phiếu điều chỉnh theo ngày trên phiếu).</p>
        {grp.length > 0 && <GrpSum grp={grp} ow={ow} st={st!} S={S1} setS={setS} />}
        {dr && !S1.length && <div className="alert warn" data-testid="rcn-drift" role="alert"><span><b>Lệch biên bản chốt {dr.c.no} (đến {full(dr.c.to)}):</b> đã chốt {fmt(dr.c.amt)}đ, sổ hiện tính {fmt(dr.cur)}đ. Chứng từ ghi sau chốt có ngày trong kỳ đã chốt vào kỳ sau với nhãn "ghi sau chốt".</span></div>}
        <DcBar m={m} setM={setM} />
        {m === 'bk' ? <DcBk kind="kh" id={cid} name={name} phone={phone} S={S1} part={S1.length ? gname : undefined} sel={sel} ky={ky} rv={rv} onPrint={setPrt} />
        : m === 'hd' ? <DcOwed kind="kh" id={cid} S={S1} rv={rv} sel={sel} setSel={setSel} act={(rs, os) => <>
          <button className="btn" onClick={() => setM('bk')}>Xem bảng kê hàng</button>
          <button className="btn" data-testid="dc-print" disabled={!rs.length} onClick={() => void getDet('kh', cid, rs.map((x) => x.no)).catch(() => null).then((dd) => setPrt({ ...owedDoc({ kind: 'kh', name, phone, rows: rs, det: dd, grp: S1.length ? gname : '' }), blocks: S1.length ? [] : hoBlk(ho, name) }))}><Printer />In A4</button>
          <XlsBtn body={() => rs.length ? xBody('kh', cid, 'ĐỐI CHIẾU CÔNG NỢ THEO HOÁ ĐƠN', sub('Gồm: ' + rs.map((x) => x.no || 'nợ không gắn HĐ').join(', ')), oRows(rs, 'kh'), null,
            rs.reduce((a, x) => a + x.left, 0), { tag: S1.length ? gname : 'theo-hd', cols: ['Tổng', 'Đã trả', 'Còn nợ'], endName: 'CÒN NỢ CÁC HĐ TRÊN' }) : null} />
          <button className="btn pri" data-testid="dc-thu" disabled={!rs.some((x) => x.no && x.left > 0) || os.debt <= 0} onClick={() => setThu({ n: rs.map((x) => x.no) })}>Thu nợ {rs.filter((x) => x.no).length} HĐ đã chọn…</button></>} /> : <>
        <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Kỳ" data-testid="cl-k">
          {[...(last ? [['ck', 'Từ lần chốt ' + dmy(last.to)] as [K, string]] : []), ...KS].map(([x, n]) => <button key={x} role="radio" aria-checked={k === x} data-lk={x} className={`btn sm ${k === x ? 'pri' : ''}`} onClick={() => setK(x)}>{n}</button>)}
          {k === 'c' && <>
            <label className="text-[12px] inline-flex items-center gap-1">Từ <input type="date" id="cl-f" className="fld !h-8 !w-auto" max={today} value={cf} onChange={(e) => setCf(e.target.value)} /></label>
            <label className="text-[12px] inline-flex items-center gap-1">đến <input type="date" id="cl-t" className="fld !h-8 !w-auto" max={today} value={ct} onChange={(e) => setCt(e.target.value)} /></label></>}
          <button type="button" className="btn sm ml-auto" data-testid="dc-openall" onClick={op.toggleAll}>{op.all ? 'Thu hết' : 'Mở hết'}</button>
        </div>
        {!led ? <span className="text-muted">Đang tải sổ…</span> : <div className="overflow-x-auto"><table className="w-full border-collapse" data-testid="cl"><thead><tr className="border-b border-line text-[11.5px] text-muted">
          <th className="text-left py-1 px-1.5 font-medium">Ngày</th><th className="text-left px-1.5 font-medium">Chứng từ</th><th className="text-right px-1.5 font-medium">Tăng</th><th className="text-right px-1.5 font-medium">Giảm</th><th className="text-right px-1.5 font-medium">Còn nợ</th></tr></thead>
          <tbody>
            {from && <tr className="border-b border-line" data-testid="cl-head"><td colSpan={4} className="py-1.5 px-1.5"><b>Nợ đầu kỳ</b> <span className="text-muted">{lk ? `(theo biên bản ${lk.no} chốt đến ${full(lk.to)})` : `(trước ${dmy(from)})`}</span></td><td className="text-right num px-1.5"><b>{fmt(led.head)}</b></td></tr>}
            {parts ? parts.map((p) => [<tr key={p.g} className="bg-surface-2 border-b border-line" data-pg={p.g}><td colSpan={4} className="py-1.5 px-1.5 font-bold">{p.n}{p.l.head ? <span className="font-normal text-muted"> · nợ đầu kỳ {fmt(p.l.head)}</span> : null}</td>
              <td className="text-right num px-1.5 font-bold">{fmt(p.l.end)}{p.g !== 'other' && p.l.end > 0 && <button className="btn sm ml-2" data-testid="cl-thu-g" onClick={() => setThu({ g: [p.g] })}>Thu nợ phần này</button>}</td></tr>,
              ...p.l.rows.flatMap((x, i) => tr(x, i, p.g, [p.g]))]) : led.rows.flatMap((x, i) => tr(x, i))}
            {!led.rows.length && <tr><td colSpan={5} className="py-2 text-muted">Không có chứng từ trong kỳ</td></tr>}
            <tr data-testid="cl-end"><td colSpan={4} className="py-1.5 px-1.5"><b>Nợ cuối kỳ</b></td><td className="text-right num px-1.5"><b>{fmt(led.end)}</b></td></tr>
          </tbody></table></div>}
        </>}
        {!!ho?.length && <div className="rounded-lg border border-dashed border-line p-2 flex flex-col gap-1" data-testid="cl-ho">
          <p className="m-0"><b>Tham khảo — người mua hộ đang chịu nợ thay cho {name}</b> <span className="text-muted">(nợ ở sổ người mua hộ, <b>không cộng</b> vào nợ {name})</span></p>
          <div className="overflow-x-auto"><table className="w-full border-collapse"><thead><tr className="border-b border-line text-[11.5px] text-muted">
            <th className="text-left py-1 px-1.5 font-medium">HĐ</th><th className="text-left px-1.5 font-medium">Người chịu nợ</th><th className="text-right px-1.5 font-medium max-sm:hidden">Tổng</th>
            <th className="text-right px-1.5 font-medium">Đã trả</th><th className="text-right px-1.5 font-medium">Còn</th></tr></thead>
            <tbody>{ho.map((x) => [<tr key={x.no} className="border-b border-line align-top italic" data-ho={x.no}>
              <td className="py-1.5 px-1.5 whitespace-nowrap">{x.no}<span className="block text-[11px] text-muted not-italic">{dmy(x.d)}</span></td><td className="px-1.5 [overflow-wrap:anywhere]">{x.who}</td>
              <td className="text-right num px-1.5 max-sm:hidden">{fmt(x.total)}</td><td className="text-right num px-1.5">{fmt(x.paid)}</td><td className="text-right num px-1.5">{x.left ? fmt(x.left) : 'trả đủ'}</td></tr>,
              op.all && !!x.items?.length && <tr key={x.no + 'd'} className="bg-surface-2/60"><td colSpan={5} className="px-1.5 pb-1.5 text-[11.5px] text-muted">{x.items.map((i, k) => <div key={k} className={`pl-3 ${i.x ? 'italic' : ''}`}>{itTxt(i)}</div>)}</td></tr>])}</tbody></table></div>
        </div>}
        <b className="text-[12px]">Lịch sử chốt đối chiếu{st?.list.length ? ` · ${st.list.length}` : ''}</b>
        {st?.list.length ? <div data-testid="rcn-hist" className="flex flex-col"><MoreList key={'rcn' + cid} id="rcn" items={st.list} row={(c) => <div key={c.no} data-bb={c.no} className="flex items-center gap-2 border-b border-line py-1">
          <span className="flex-1">{c.no} · đến {full(c.to)} · <b className="num">{fmt(c.amt)}đ</b> · {c.who} xác nhận · {c.by}{c.note && <span className="block text-[11px] text-muted">{c.note}</span>}</span>
          <button className="btn ghost sm" aria-label={'In lại ' + c.no} onClick={() => setPrt(doc(c))}><Printer /></button></div>} /></div>
          : <span className="text-muted">Chưa chốt lần nào. Đối chiếu xong bấm Đối chiếu & chốt (Alt+R) để lần sau tự đối chiếu tiếp từ ngày chốt.</span>}
      </div>
      {thu && <DebtModal cid={cid} g0={thu.g} n0={thu.n} onClose={() => { setThu(null); setRv((v) => v + 1); }} />}
      {rcn && <RcnModal kind="kh" id={cid} name={name} phone={phone} onClose={() => setRcn(false)} onDone={() => { setK(''); setRv((v) => v + 1); }} />}
      {prt && <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />}
  </>;
  return inline ? <div className="flex flex-col gap-2">{body}<div className="flex flex-wrap gap-1.5">{foot}</div></div>
    : <Modal size="lg" title={<>Sổ nợ · {name}</>} onClose={onClose!} footer={foot}>{body}</Modal>;
}

/* MHH-2 C1 → DC-2: hàng chip chọn phần (người mua hộ): Tất cả · Riêng mình · Mua hộ cho … — mỗi chip ghi còn nợ; bấm chọn / bỏ (chọn được nhiều).
   Lọc sổ, in, thu nợ, bảng kê theo phần đang chọn. */
function GrpSum({ grp, ow, st, S, setS }: { grp: [string, string][]; ow: Owed[] | null; st: RState; S: string[]; setS: (s: string[]) => void }) {
  const has = new Set(st.rows.flatMap((r) => Object.keys(r.gs ?? {})));
  const ls = grp.map(([g, n]) => { const o = (ow ?? []).filter((x) => x.g === g); return { g, n, c: o.filter((x) => x.no).length, v: o.reduce((a, x) => a + x.left, 0) }; })
    .filter((x) => x.v > 0 || has.has(x.g) || S.includes(x.g));
  const tg = (g: string) => setS(S.includes(g) ? S.filter((x) => x !== g) : [...S, g]);
  return <div className="flex flex-wrap items-center gap-1" data-testid="cl-grp" role="group" aria-label="Phần">
    <span className="text-[12px] text-muted">Phần:</span>
    <button type="button" className={`btn sm ${!S.length ? 'pri' : ''}`} aria-pressed={!S.length} data-g="" onClick={() => setS([])}>Tất cả</button>
    {ls.map((x) => <button key={x.g} type="button" data-g={x.g} aria-pressed={S.includes(x.g)} title={x.c ? `${x.c} HĐ còn nợ` : undefined}
      className={`btn sm !h-auto min-h-8 text-left whitespace-normal ${S.includes(x.g) ? 'pri' : ''}`} onClick={() => tg(x.g)}>
      <span className="[overflow-wrap:anywhere]">{x.n}</span><span className="num font-normal opacity-80"> · {ow ? fmt(x.v) : '…'}</span></button>)}
    <span className="sr-only" data-testid="cl-grp-f">Sổ bên dưới: {S.length ? grp.filter((g) => S.includes(g[0])).map((g) => g[1]).join(' · ') : 'tất cả'}</span>
  </div>;
}
