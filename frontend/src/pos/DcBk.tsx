/* DC-2 ("đồng ý" 2026-11-23, wireframe dc-2.html W3 · W4 · W6 · W7): tab Bảng kê hàng trong Sổ nợ khách / NCC.
   Các HĐ (phiếu nhập) đã tick ở tab "cần thanh toán" hoặc mọi HĐ trong kỳ đang xem → Tên · ĐVT · SL · Đơn giá · Thành tiền theo từng HĐ,
   hoặc Gộp cùng mặt hàng (món + ĐVT; nhiều giá → dòng con thụt vào, không lấy giá bình quân). Máy chủ (books/dc1.py bk) dựng và gộp; ở đây chỉ hiện / in / xuất. */
import { Printer } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { api, MOCK } from '../lib/api';
import type { DItem, OSt } from '../lib/dc1';
import { fmt, fmtQ } from '../lib/pricing';
import { dmy } from '../lib/pur';
import type { PrintDoc } from '../ui/Print';
import { XlsBtn } from './Dc1';

type BItem = DItem & { r?: 1 };
type BHd = { no: string; d: string; items: BItem[]; total: number; ret: number; paid: number; left: number; g?: string; gn?: string; inv?: string };
type BRow = { n: string; u: string; q: number; t: number; lo: number; hi: number; hd: string[]; ps: { p: number; q: number; t: number; hd: string[] }[] };
export type Bk = { hd: BHd[]; gop: { rows: BRow[]; x: number; xhd: string[] }; sum: { goods: number; x: number; paid: number; left: number } };

const sg = (t: number) => (t < 0 ? '−' : '') + fmt(Math.abs(t));
const qq = (q: number) => (q < 0 ? '−' : '') + fmtQ(Math.abs(q));
const px = (r: BRow) => (r.lo === r.hi ? fmt(r.lo) : `${fmt(r.lo)}–${fmt(r.hi)}`);
const LIM = 400; /* dòng hiện trước; "Xem thêm" hiện tiếp */

/* các dòng của bảng kê (dùng cho màn và bản in) */
type L = { k: 'h' | 'i' | 'x' | 'c' | 'p' | 's' /* s: dòng cộng HĐ — chữ trải ngang, không nằm ở cột Thành tiền (người dùng 2026-11-28) */; n: string; u?: string; q?: string; p?: string; t?: string; hd?: string; no?: number; b?: boolean };
function lines(b: Bk, gop: boolean, S0: boolean): L[] {
  const out: L[] = [];
  let no = 0;
  if (!gop) {
    for (const h of b.hd) {
      out.push({ k: 'h', n: `${h.no} · ${dmy(h.d)}${h.gn && S0 ? ' · ' + h.gn : ''}${h.inv ? ' · HĐ NCC ' + h.inv : ''}` });
      for (const i of h.items) out.push(i.x ? { k: 'x', n: i.n, t: sg(i.t) } : { k: 'i', no: ++no, n: (i.r ? 'Trả lại · ' : '') + i.n, u: i.u, q: qq(i.q ?? 0), p: fmt(i.p ?? 0), t: sg(i.t) });
      out.push({ k: 's', n: `Cộng ${h.no}: ${fmt(h.total + h.ret)}${h.paid ? ` · đã trả ${fmt(h.paid)}` : ''} · còn nợ ${fmt(h.left)}` });
    }
    return out;
  }
  for (const r of b.gop.rows) {
    out.push({ k: 'i', no: ++no, n: r.n, u: r.u, q: qq(r.q), p: px(r), t: sg(r.t), hd: r.ps.length ? '' : r.hd.join(', '), b: r.ps.length > 0 });
    for (const p of r.ps) out.push({ k: 'c', n: 'giá ' + fmt(p.p), q: qq(p.q), p: fmt(p.p), t: sg(p.t), hd: p.hd.join(', ') });
  }
  if (b.gop.x) out.push({ k: 'x', n: 'Giảm giá / phí các HĐ', t: sg(b.gop.x), hd: b.gop.xhd.join(', ') });
  if (b.sum.paid) out.push({ k: 'x', n: 'Đã trả', t: sg(-b.sum.paid) });
  return out;
}
const foot = (b: Bk) => `Tiền hàng ${fmt(b.sum.goods)}${b.sum.x ? ` · giảm / phí ${b.sum.x > 0 ? '+' : ''}${sg(b.sum.x)}` : ''}${b.sum.paid ? ` · đã trả −${fmt(b.sum.paid)}` : ''}`;

/* W6 bản in A4 */
export function bkDoc(o: { kind: 'kh' | 'ncc'; name: string; phone?: string; part?: string; owed: boolean; b: Bk; gop: boolean; S0: boolean }): PrintDoc {
  const ls = lines(o.b, o.gop, o.S0), ncc = o.kind === 'ncc';
  return { type: 'Bảng kê hàng', title: 'BẢNG KÊ HÀNG HOÁ' + (o.owed ? ' CẦN THANH TOÁN' : ''), def: 'A4', opts: ['notes', 'sign', 'store'],
    date: 'đến ' + dmy(new Date().toISOString().slice(0, 10)),
    parties: [[ncc ? 'Nhà cung cấp' : o.part ? 'Người chịu nợ' : 'Khách hàng', o.name + (o.phone ? ' · ' + o.phone : '')], ...(o.part ? [['Phần', o.part] as [string, string]] : []),
      ['Gồm', o.b.hd.map((h) => h.no).join(', ')]],
    raw: () => <table className="prt-tb prt-bk"><thead><tr><th>#</th><th>Tên hàng</th><th>ĐVT</th><th className="nr">SL</th><th className="nr">Đơn giá</th><th className="nr">Thành tiền</th>{o.gop && <th>Ở HĐ</th>}</tr></thead>
      <tbody>{ls.map((l, i) => l.k === 'h' ? <tr key={i} className="h"><td colSpan={o.gop ? 7 : 6}>{l.n}</td></tr>
        : l.k === 's' ? <tr key={i} className="s"><td colSpan={o.gop ? 7 : 6} style={{ textAlign: 'right', fontWeight: 700 }}>{l.n}</td></tr>
        : <tr key={i} className={l.k}><td>{l.no ?? ''}</td><td>{l.b ? <b>{l.n}</b> : l.n}</td><td>{l.u ?? ''}</td><td className={`nr ${l.k === 'c' ? 'off' : ''}`}>{l.k === 'c' ? `(${l.q})` : l.q ?? ''}</td>
          <td className="nr">{l.p ?? ''}</td><td className={`nr ${l.k === 'c' ? 'off' : ''}`}>{l.k === 'c' ? `(${l.t})` : l.b ? <b>{l.t}</b> : l.t ?? ''}</td>{o.gop && <td>{l.hd ?? ''}</td>}</tr>)}</tbody></table>,
    totals: [[foot(o.b), ''], [o.owed ? 'CÒN PHẢI THANH TOÁN' : 'CÒN NỢ CÁC HĐ TRÊN', o.b.sum.left, 'big']], notes: 'Hai bên thống nhất số liệu trên.',
    signs: [ncc ? 'Đại diện NCC' : 'Đại diện khách hàng', 'Đại diện cửa hàng'] };
}

/* W3 / W4 / W7 tab Bảng kê hàng. sel = HĐ đã tick ở tab "cần thanh toán" (null = tất cả); ky = các HĐ trong kỳ đang xem (đã lọc phần) */
export function DcBk({ kind, id, name, phone, S, part, sel, ky, rv, onPrint }: { kind: 'kh' | 'ncc'; id: string; name: string; phone?: string; S?: string[]; part?: string;
  sel: Set<string> | null; ky: string[]; rv?: number; onPrint: (d: PrintDoc) => void }) {
  const [sc, setSc] = useState<'sel' | 'ky'>('sel'), [gop, setGop] = useState(false), [ow, setOw] = useState<OSt | null>(null), [b, setB] = useState<Bk | null>(null), [err, setErr] = useState(''), [n, setN] = useState(LIM);
  useEffect(() => { if (!MOCK) api.get<OSt>(`books/recons/${kind}/${encodeURIComponent(id)}/owed`).then(setOw, (e) => setErr(String(e?.message ?? e))); }, [kind, id, rv]);
  const own = (ow?.rows ?? []).filter((o) => o.no && (!S?.length || (o.g && S.includes(o.g))) && (!sel || sel.has(o.no))).map((o) => o.no);
  const refs = sc === 'sel' ? own : ky, key = refs.join(',');
  useEffect(() => {
    setB(null); setN(LIM);
    if (MOCK || (sc === 'sel' && !ow)) return;
    if (!refs.length) { setB({ hd: [], gop: { rows: [], x: 0, xhd: [] }, sum: { goods: 0, x: 0, paid: 0, left: 0 } }); return; }
    api.post<Bk>(`books/recons/${kind}/${encodeURIComponent(id)}/items`, { refs }).then(setB, (e) => setErr(String(e?.message ?? e)));
  }, [key, sc, !!ow]); // eslint-disable-line react-hooks/exhaustive-deps
  if (MOCK) return <p className="text-[12.5px] text-muted m-0">Chỉ có ở bản máy chủ</p>;
  const ls = b ? lines(b, gop, !S?.length) : [], owed = sc === 'sel';
  const cell = (l: L): ReactNode => l.k === 'c' ? `(${l.t})` : l.t;
  return <div className="flex flex-col gap-1.5 @container" data-testid="dc-bk">
    <div className="flex flex-wrap items-center gap-2 text-[12.5px]"><span className="text-muted">HĐ:</span>
      <div className="inline-flex rounded-lg border border-line overflow-hidden" role="radiogroup" aria-label="Phạm vi bảng kê">
        {([['sel', `Đang chọn ở tab ${kind === 'kh' ? 'HĐ' : 'phiếu nhập'} (${own.length})`], ['ky', `Trong kỳ (${ky.length})`]] as const).map(([k, t]) =>
          <button key={k} type="button" role="radio" aria-checked={sc === k} data-bs={k} className={`btn sm !rounded-none !border-0 ${sc === k ? 'pri' : ''}`} onClick={() => setSc(k)}>{t}</button>)}</div>
      <label className="inline-flex items-center gap-1.5 cursor-pointer ml-auto"><input type="checkbox" data-testid="bk-gop" checked={gop} onChange={(e) => setGop(e.target.checked)} />Gộp cùng mặt hàng</label></div>
    {err ? <p className="text-[12.5px] text-muted m-0">{err}</p> : !b ? <span className="text-muted text-[12.5px]">Đang tải…</span> : <div className="rounded-lg border border-line text-[12.5px]" data-testid="bk-list">
      <div className="hidden @[480px]:grid grid-cols-[2rem_minmax(0,1fr)_3.5rem_4rem_6.5rem_7rem] gap-x-2 px-1.5 py-1 border-b border-line text-[11.5px] text-muted font-medium">
        <span>STT</span><span>Tên hàng</span><span>ĐVT</span><span className="text-right">SL</span><span className="text-right">Đơn giá</span><span className="text-right">Thành tiền</span></div>
      {ls.slice(0, n).map((l, i) => l.k === 'h'
        ? <div key={i} className="px-1.5 py-1 bg-surface-2 font-bold border-b border-line [overflow-wrap:anywhere]" data-bh>{l.n}</div>
        : l.k === 's' ? <div key={i} className="px-1.5 py-1 text-right font-semibold border-b-2 border-line [overflow-wrap:anywhere]" data-bs-sum>{l.n}</div>
        : <div key={i} data-bl={l.k} className={`grid grid-cols-[minmax(0,1fr)_auto] @[480px]:grid-cols-[2rem_minmax(0,1fr)_3.5rem_4rem_6.5rem_7rem] gap-x-2 px-1.5 py-1 border-b border-line ${l.k === 'x' ? 'italic' : ''} ${l.k === 'c' ? 'text-[11.5px] text-muted' : ''}`}>
          <span className="hidden @[480px]:block num">{l.no ?? ''}</span>
          <span className={`min-w-0 [overflow-wrap:anywhere] ${l.k === 'c' ? 'pl-4' : ''} ${l.b ? 'font-semibold' : ''}`}>{l.n}{l.hd && <span className="block text-[11px] text-muted not-italic">{l.hd}</span>}</span>
          <span className="hidden @[480px]:block">{l.u ?? ''}</span>
          <span className={`hidden @[480px]:block text-right num ${l.k === 'c' ? 'pr-4' : ''}`}>{l.k === 'c' ? `(${l.q})` : l.q ?? ''}</span>
          <span className="hidden @[480px]:block text-right num">{l.p ?? ''}</span>
          <span className={`text-right num whitespace-nowrap ${l.k === 'c' ? 'pr-4' : ''} ${l.b ? 'font-semibold' : ''}`}>{cell(l)}</span>
          {l.q != null && <span className="col-span-2 text-[11.5px] text-muted @[480px]:hidden">{l.k === 'c' ? `(${l.q})` : l.q} {l.u ?? ''} × {l.p}</span>}
        </div>)}
      {ls.length > n && <div className="p-1.5"><button type="button" className="btn sm" onClick={() => setN(n + LIM)}>Xem thêm ({ls.length - n} dòng)</button></div>}
      {!b.hd.length && <p className="m-0 p-1.5 text-muted">Không có {kind === 'kh' ? 'HĐ' : 'phiếu nhập'}{owed ? ' đang chọn' : ' trong kỳ'}</p>}
      <div className="flex flex-wrap justify-between gap-x-2 px-1.5 py-1.5 font-bold border-t-2 border-fg" data-testid="bk-sum"><span className="font-normal text-muted">{foot(b)}</span>
        <span>{owed ? 'CÒN PHẢI THANH TOÁN' : 'CÒN NỢ CÁC HĐ TRÊN'} <span className="num">{fmt(b.sum.left)}</span></span></div>
    </div>}
    <div className="flex flex-wrap gap-1.5 justify-end">
      <button type="button" className="btn" data-testid="bk-print" disabled={!b?.hd.length} onClick={() => b && onPrint(bkDoc({ kind, name, phone, part, owed, b, gop, S0: !S?.length }))}><Printer />In bảng kê A4</button>
      <XlsBtn body={() => (refs.length ? { bk: 1, kind, id, refs, gop: gop ? 1 : 0, owed: owed ? 1 : 0 } : null)} />
    </div>
  </div>;
}
