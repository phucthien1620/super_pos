/* PMM-05/06 · bảng Hỗ trợ giá: mọi dòng một lượt, chọn giá ngay trong bảng, áp một lần (Ctrl+Enter); dòng dưới sàn PIN một lần cho cả lượt.
   mode 'cart' = các dòng giỏ; 'hist' = mọi hàng khách từng mua (gõ SL để thêm vào giỏ với giá chọn). Wireframe duyệt: docs/wireframes/pos.html (openPM).
   Bàn phím: ↑↓ đổi dòng · gõ số = giá chọn · Enter dòng dưới · Alt+G lần trước · Alt+T giữ tỷ suất · Alt+L niêm yết (thêm Shift = mọi dòng).
   Hỗ trợ giá v2 (DUYỆT WIREFRAME POS · Hỗ trợ giá v2; "đồng ý HG-1…HG-5", 2026-10-25): 5 cột Hàng · SL | Lần trước | Vốn | Nay | Giá chọn · Lãi;
   Lần trước = giá · khung giá lúc bán · ngày đủ năm (n ngày trước) · SL · bill giảm %; Alt+→ / Alt+← mở / đóng các lần mua trước (tối đa 5), bấm giá = Giá chọn.
   Điện thoại: mỗi dòng hàng là một thẻ xếp dọc. */
import { BadgeDollarSign } from 'lucide-react';
import { cf } from '../lib/cc';
import { useState } from 'react';
import { byId } from '../data/mock';
import { apvOk, calc, fmt, groupOf, lvKey, skuOf, support } from '../lib/pricing';
import { fullName } from '../lib/variant';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { histOf, usePos } from './usePos';
import { khLabel, khNow, pmDate } from '../lib/sup';
import { hoWho, pmOf, pmPick } from '../lib/bgl';

type Row = { key?: number; pid: string; vid: string | null; unit: string; qty: number; list: number; cur?: number; pick: number };
type How = 'g' | 't' | 'l';
const pc = (x: number | null) => (x == null || !isFinite(x) ? '' : String(Math.round(x * 1000) / 10).replace('.', ',') + '%');

export function SupModal({ mode, focus = 0, onClose, onCut, onMode }: { mode: 'cart' | 'hist'; focus?: number; onClose: () => void; onCut: (pid: string, qty: number) => void; onMode: (m: 'cart' | 'hist') => void }) {
  const pos = usePos(), b = pos.bill, g = groupOf(b), mgr = pos.canCost, hist = mode === 'hist';
  const listOf = (x: Pick<Row, 'pid' | 'vid' | 'unit' | 'qty'>) => calc({ ...x, qty: x.qty || 1, override: null }, g).unitPrice;
  const [rows, setRows] = useState<Row[]>(() => hist
    ? histOf(b).map((x, k) => { const r = { pid: x.pid, vid: x.vid, unit: x.unit, qty: k === focus ? 1 : 0 }; const list = listOf(r); return { ...r, list, pick: list }; })
    : b.lines.map((l) => { const cur = calc(l, g).unitPrice; return { key: l.key, pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, list: listOf(l), cur, pick: cur }; }));
  const [cur, setCur] = useState(focus), [open, setOpen] = useState<Record<number, boolean>>({});
  /* GMH-1 W1: lọc Mua cho (khách này từng mua hộ người khác) · Tất cả / Chính khách / Cho X; ≥ 5 người → ô chọn */
  const ho = hoWho(b.cust), [f, setF] = useState('');
  const memOf = (r: Row) => { const k = `${r.pid}|${r.vid ?? ''}|${r.unit}`; return ho.length ? pmPick(b.cust, k, f) : pmOf(b.cust, b.buyer, k); };
  const sup = (r: Row) => support(b.cust, r, g, 100, memOf(r));
  const changed = (r: Row) => (hist ? r.qty > 0 : r.pick !== r.cur);
  const n = rows.filter(changed).length;
  const set = (k: number, x: Partial<Row>) => setRows((rs) => rs.map((r, i) => (i === k ? { ...r, ...x, qty: x.qty ?? (hist && !r.qty && x.pick != null ? 1 : r.qty) } : r)));
  const val = (r: Row, how: How) => { const s = sup(r); return how === 'g' ? s.t?.p ?? null : how === 't' ? (mgr ? s.sug : null) : s.list; };
  const pick = (k: number, how: How) => {
    const v = val(rows[k], how);
    if (v == null) { pos.toast(how === 'g' ? 'Khách chưa mua hàng này' : 'Không có gợi ý (chưa có vốn)'); return; }
    set(k, { pick: v }); setCur(k);
  };
  const all = (how: How) => {
    let c = 0;
    setRows(rows.map((r) => { const v = val(r, how); if (v == null || (hist && !r.qty && how !== 'l')) return r; c++; return { ...r, pick: v }; }));
    pos.toast(`${c} dòng = ${how === 'g' ? 'giá lần trước' : how === 't' ? 'giá giữ tỷ suất' : 'niêm yết'}`);
  };
  const go = (k: number, col: 'p' | 'q') => { setCur(k); document.getElementById(`pm-${col}-${k}`)?.focus(); };

  const keys = (e: React.KeyboardEvent) => {
    const col = (e.target as HTMLElement).id?.startsWith('pm-q-') ? 'q' : 'p', N = rows.length;
    if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); if (sup(rows[cur]).mem.length > 1) setOpen({ ...open, [cur]: e.key === 'ArrowRight' }); return; }
    if (e.altKey && /^[gtl]$/i.test(e.key)) { e.preventDefault(); const h = e.key.toLowerCase() as How; if (e.shiftKey) all(h); else pick(cur, h); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); go((cur + (e.key === 'ArrowDown' ? 1 : N - 1)) % N, col); return; }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      if (col === 'q') go(cur, 'p'); else if (cur < N - 1) go(cur + 1, hist ? 'q' : 'p'); else document.getElementById('pm-ok')?.focus();
    }
  };
  const apply = () => {
    const ch = rows.filter(changed);
    if (!ch.length) return;
    /* T5: dòng giỏ đã duyệt và giá chọn còn ≥ mức đã duyệt thì không cần duyệt lại; mã duyệt ghi mức từng dòng dưới sàn */
    const kept = (r: (typeof ch)[number]) => { const l = r.key != null ? pos.bill.lines.find((x) => x.key === r.key) : undefined; return !!l && apvOk(l, r.pick); };
    const low = ch.filter((r) => r.pick < sup(r).floor && !kept(r));
    const done = (tok?: string, by?: string) => {
      onClose();
      if (!hist) ch.forEach((r) => pos.setOverride(r.key!, r.pick === r.list ? null : r.pick, low.includes(r) ? true : undefined, tok, by));
      else {
        const cuts = ch.filter((r) => pos.isCut(r.pid));
        ch.filter((r) => !pos.isCut(r.pid)).forEach((r) => pos.addPriced(r.pid, r.vid, r.unit, r.qty, r.pick === r.list ? null : r.pick, r.pick < sup(r).floor, tok, by));
        if (cuts.length) { onCut(cuts[0].pid, cuts[0].qty); pos.toast('Hàng cắt lẻ: chọn đoạn dở trong hộp cắt lẻ'); return; }
      }
      pos.toast(hist ? `Đã thêm ${ch.length} hàng khách từng mua` : `Đã áp giá ${ch.length} dòng`);
    };
    if (low.length) pos.guard(`${low.length} dòng dưới giá sàn. Cần PIN Người nhà/Chủ (một lần cho cả lượt).`, done, { lv: Object.fromEntries(low.map((r) => [lvKey(r), r.pick])) }, 'gia_san'); else done();
  };

  const th = 'py-1.5 px-1.5 font-medium text-[11.5px] text-muted text-right whitespace-nowrap';
  return (
    <Modal ce size="lg" title={<span className="inline-flex flex-wrap items-center gap-2"><BadgeDollarSign className="size-4" />Hỗ trợ giá · {b.cust.name}
      {/* P6: một bảng, 2 chế độ (Alt+C / Alt+H) */}
      <span className="inline-flex gap-1" role="radiogroup" aria-label="Chế độ" data-testid="pm-mode">
        <button role="radio" aria-checked={!hist} className={`btn sm ${hist ? '' : 'pri'}`} data-k="c" disabled={!b.lines.length} onClick={() => onMode('cart')}>Giỏ hiện tại ({b.lines.length})</button>
        <button role="radio" aria-checked={hist} className={`btn sm ${hist ? 'pri' : ''}`} data-k="h" disabled={!histOf(b).length} title={histOf(b).length ? '' : 'Khách mua nhanh / khách chưa mua lần nào'} onClick={() => onMode('hist')}>Khách từng mua ({histOf(b).length})</button>
      </span></span>}
      onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Đóng</button>
        <button className="btn" data-k="Sg" data-kl="Alt+Shift+G" onClick={() => all('g')}>Mọi dòng = lần trước</button>
        {mgr && <button className="btn" data-k="St" data-kl="Alt+Shift+T" onClick={() => all('t')}>Mọi dòng = giữ tỷ suất</button>}
        <button id="pm-ok" className="btn pri xl" disabled={!n} onClick={apply}>{hist ? `THÊM ${n} HÀNG VÀO GIỎ` : `ÁP GIÁ ${n} DÒNG ĐÃ ĐỔI`}</button>
      </>}>
      <div onKeyDown={keys}>
        {!mgr && <div className="alert warn mb-1.5" data-testid="pm-role"><div>Đang ở vai trò <b>Nhân viên</b>: ẩn cột Vốn, giá NCC, sàn, gợi ý giữ tỷ suất và lãi (CST-01). Chọn vai trò <b>Chủ</b> hoặc <b>Người nhà</b> trong menu ☰ để xem đủ.</div></div>}
        {ho.length > 0 && <div className="flex flex-wrap items-center gap-1 mb-1.5" data-testid="pm-cho"><span className="text-[11.5px] text-muted">Mua cho</span>
          {ho.length < 5
            ? <span role="radiogroup" aria-label="Mua cho" className="inline-flex flex-wrap gap-1">{[{ id: '', n: 'Tất cả' }, { id: 'self', n: 'Chính ' + b.cust.name.split(' – ')[0] }, ...ho.map((x) => ({ id: x.id, n: 'Cho ' + x.n }))].map((x) =>
              <button key={x.id} role="radio" aria-checked={f === x.id} className={`btn sm ${f === x.id ? 'pri' : ''}`} data-cho={x.id} onClick={() => setF(x.id)}>{x.n}</button>)}</span>
            : <select className="fld !w-auto !h-7" aria-label="Mua cho" data-testid="pm-cho-sel" value={f} onChange={(e) => setF(e.target.value)}>
              <option value="">Tất cả</option><option value="self">Chính {b.cust.name.split(' – ')[0]}</option>{ho.map((x) => <option key={x.id} value={x.id}>Cho {x.n}</option>)}</select>}</div>}
        <p className="text-[11.5px] text-muted m-0 mb-1.5 max-sm:hidden">↑↓ đổi dòng · gõ số = giá chọn{hist && ' · gõ SL để thêm'} · Enter dòng dưới · <kbd>Alt+→</kbd> / <kbd>Alt+←</kbd> các lần mua trước · <kbd>Alt+G</kbd> lần trước{mgr && <> · <kbd>Alt+T</kbd> giữ tỷ suất</>} · <kbd>Alt+L</kbd> niêm yết · thêm <kbd>Shift</kbd> = mọi dòng · <kbd>Ctrl+Enter</kbd> {hist ? 'thêm vào giỏ' : 'áp'}</p>
        <div className="overflow-auto border border-line rounded-lg max-sm:border-0">
          <table className="w-full text-[12.5px] border-collapse sm:min-w-[760px] max-sm:block" data-testid="pmt">
            <thead className="bg-surface-2 max-sm:hidden"><tr className="border-b border-line">
              <th className={th + ' !text-left w-6'}>#</th><th className={th + ' !text-left'}>Hàng · SL</th><th className={th + ' !text-left'}>Lần trước</th>
              {mgr && <th className={th}>Vốn</th>}<th className={th}>Nay</th><th className={th}>Giá chọn{mgr && ' · Lãi'}</th>
            </tr></thead>
            <tbody className="max-sm:block">{rows.map((r, k) => {
              const s = sup(r), p = byId(r.pid), m = r.pick ? (r.pick - s.cost) / r.pick : null, low = r.pick < s.floor, on = k === cur, t = s.t, nw = khNow(r, t), dt = t && pmDate(t);
              const same = !!t && t.c != null && Math.abs(s.cost - t.c) < 1, op = !!open[k] && s.mem.length > 1;
              const td = `py-1 px-1.5 align-top ${on ? 'bg-primary/8' : ''} max-sm:border-0`, lb = (x: string) => <span className="sm:hidden block text-[11px] text-muted font-normal">{x}</span>;
              return [
                <tr key={k} onClick={() => setCur(k)} data-row={k} className={`border-b border-line ${changed(r) ? 'font-semibold' : ''} max-sm:grid max-sm:grid-cols-2 max-sm:border-t-2`} aria-selected={on}>
                  <td className={td + ' max-sm:hidden'}>{k + 1}</td>
                  <td className={td + ' max-sm:col-span-2'}>
                    <b>{fullName(r)}</b><div className="text-[11px] text-muted font-normal"><span className="num">{skuOf(p, r.vid)}</span> · {hist
                      ? <><NumInput id={'pm-q-' + k} autoFocus={k === focus} className="fld !h-7 !w-14 text-right num inline-block" aria-label={'SL ' + p.name} placeholder="0" value={r.qty || null}
                        live={(v) => set(k, { qty: v ?? 0 })} onCommit={(v) => set(k, { qty: v ?? 0 })} onFocus={(e) => { setCur(k); e.target.select(); }} /> {r.unit}</>
                      : <span className="num">{String(r.qty).replace('.', ',')} {r.unit}</span>}</div>
                    {mgr && s.loss && <span className="tag bad" data-testid="pm-loss">giá lần trước nay lỗ</span>}
                  </td>
                  {/* Lần trước: giá · khung lúc bán · ngày đủ năm (n ngày trước) · SL · bill giảm · đổi nhóm giá · ▸ các lần trước */}
                  <td className={td + ' max-sm:col-span-2'} data-testid="pm-last">{lb('Lần trước')}{t ? <>
                    <b className="num">{fmt(t.p)}</b> · <span className={t.k ? '' : 'text-muted text-[11.5px]'} data-testid="pm-kh">{khLabel(t)}</span>{t.cho && <span className="tag ml-1" data-testid="pm-for">cho {t.cho}</span>}
                    {t.bd ? <span className="tag ml-1" title={`Bill đó giảm cả bill ${String(t.bd).replace('.', ',')}%: khách thật trả ≈ ${fmt(Math.round(t.p * (1 - t.bd / 100)))}`}>bill giảm {String(t.bd).replace('.', ',')}%</span> : null}
                    <div className="text-[11px] text-muted font-normal">{dt!.full} ({dt!.ago} ngày trước) · {String(t.q).replace('.', ',')} {r.unit}</div>
                    {t.k?.g && t.k.g !== g && <div className="text-[11px] font-bold" data-testid="pm-grp">lần trước {t.k.g}, nay {g}</div>}
                    {s.mem.length > 1 && <button className="btn sm !h-6 mt-0.5" tabIndex={-1} data-testid="pm-more" title="Các lần mua trước (Alt+→ / Alt+←)" onClick={(e) => { e.stopPropagation(); setCur(k); setOpen({ ...open, [k]: !op }); }}>{op ? '▾' : '▸'} {s.mem.length - 1} lần trước</button>}
                  </> : <span className="text-[11px] text-muted font-normal">chưa mua</span>}</td>
                  {/* Vốn: không đổi = một số; đổi = lúc bán → nay ▲▼% */}
                  {mgr && <td className={td + ' text-right num max-sm:text-left'} data-testid="pm-cost">{lb('Vốn')}{!t || t.c == null ? <b>{cf(s.cost)}</b>
                    : same ? <><b>{cf(s.cost)}</b><div className="text-[11px] text-muted font-normal">không đổi từ {dt!.dm}</div></>
                    : <><span className="text-muted font-normal">{cf(t.c)} → </span><b>{cf(s.cost)}</b> <span className={s.chg > 0 ? 'text-warning' : 'text-muted'}>{s.chg > 0 ? '▲' : '▼'}{pc(Math.abs(s.chg))}</span>
                      <div className="text-[11px] text-muted font-normal">(lúc bán {dt!.dm} → nay)</div></>}</td>}
                  {/* Nay: cùng khung lúc đó ở giá hiện tại (+ niêm yết nhóm nay nếu khác); sàn + NCC (trùng vốn thì ẩn) chỉ Chủ / Người nhà */}
                  <td className={td + ' text-right num max-sm:text-left'} data-testid="pm-now">{lb('Nay')}
                    {nw ? <><span className="text-[11px] text-muted font-normal">{nw.lb}</span> <b>{fmt(nw.v)}</b>{nw.v !== s.list && <div className="text-[11px] text-muted font-normal">niêm yết {g} {fmt(s.list)}</div>}</>
                      : <><span className="text-[11px] text-muted font-normal">Giá {g} nay</span> <b>{fmt(s.list)}</b></>}
                    {mgr && <div className="text-[11px] text-muted font-normal">sàn {fmt(s.floor)}{Math.abs(s.quote - s.cost) >= 1 && ` · NCC ${fmt(s.quote)}`}</div>}</td>
                  <td className={td + ' text-right max-sm:col-span-2 max-sm:text-left'}>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><NumInput money id={'pm-p-' + k} autoFocus={!hist && k === focus} aria-label={'Giá chọn ' + p.name} value={r.pick} className={`fld !h-7 !w-24 text-right num font-bold ${low ? '!border-danger !border-2' : ''}`}
                      live={(v) => set(k, { pick: v ?? 0 })} onCommit={(v) => set(k, { pick: v ?? 0 })} onFocus={(e) => { setCur(k); e.target.select(); }} />
                      {mgr && <span className={`text-[11.5px] num ${m != null && m < 0 ? 'text-danger' : 'text-muted'}`} data-testid="pm-m">{m == null ? '' : 'lãi ' + (m < 0 ? '⛔ ' : '') + pc(m)}</span>}</span>
                    <div className="flex flex-wrap justify-end max-sm:justify-start gap-0.5 mt-0.5">
                      {t && <button className="btn sm !h-5 !px-1.5 !text-[10.5px]" tabIndex={-1} title={`Giá lần trước ${fmt(t.p)} (Alt+G)`} onClick={() => pick(k, 'g')}>Lần trước</button>}
                      {mgr && s.sug && <button className="btn sm !h-5 !px-1.5 !text-[10.5px]" tabIndex={-1} title={`Giữ tỷ suất lần trước: ${fmt(s.sug)} (Alt+T)`} onClick={() => pick(k, 't')}>Giữ lãi</button>}
                      <button className="btn sm !h-5 !px-1.5 !text-[10.5px]" tabIndex={-1} title={`Niêm yết ${fmt(s.list)} (Alt+L)`} onClick={() => pick(k, 'l')}>Niêm yết</button>
                    </div>
                    {low && <div className="text-[11px] text-danger font-normal">dưới sàn{!mgr && ': cần PIN'}</div>}
                  </td>
                </tr>,
                /* các lần mua trước (tối đa 5): ngày · SL · giá · khung · vốn lúc đó · HĐ; bấm giá = Giá chọn */
                ...(op ? s.mem.map((x, j) => { const d = pmDate(x); return (
                  <tr key={k + '-' + j} className="bg-surface-2 text-[11.5px] max-sm:block" data-testid="pm-sub"><td className="max-sm:hidden" /><td colSpan={mgr ? 5 : 4} className="py-0.5 px-1.5 max-sm:block">
                    {j ? 'Lần ' + (j + 1) : 'Lần trước'} · {d.full} · {String(x.q).replace('.', ',')} {r.unit} · <button className="btn sm !h-6 font-bold num" data-take={j} title="Lấy giá này làm Giá chọn"
                      onClick={(e) => { e.stopPropagation(); set(k, { pick: x.p }); setCur(k); pos.toast(`Giá chọn = giá lần ${d.full}: ${fmt(x.p)}`); }}>{fmt(x.p)}</button> · {khLabel(x)}
                    {x.bd ? ` · bill giảm ${String(x.bd).replace('.', ',')}%` : ''}{mgr && x.c != null && ` · vốn lúc đó ${cf(x.c)}`}{x.hd && ` · HĐ ${x.hd}`}{x.cho && ` · mua cho ${x.cho}`}</td></tr>); }) : []),
              ];
            })}</tbody>
          </table>
        </div>
        <p className="text-[11.5px] text-muted mb-0">Khung giá lúc bán ghi khi lưu hoá đơn (nhóm giá, bậc, sửa tay, báo giá / đơn đặt); hoá đơn trước bản này ghi "chưa rõ khung". Lưu tối đa 5 lần mỗi hàng trong 1 năm. {mgr && 'Vốn, NCC, sàn, gợi ý và lãi chỉ Chủ / Người nhà thấy. Gợi ý giữ tỷ suất (nút T) = vốn nay / (1 − tỷ suất lần trước), làm tròn lên 100đ, không dưới sàn. '}Dòng dưới sàn cần PIN một lần cho cả lượt.</p>
      </div>
    </Modal>
  );
}
