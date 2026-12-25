/* RL-1 W6 / W7 (wireframe ra-le.html): phiếu giao việc ra lẻ (người làm, tiền công theo cỡ / khoán, nguồn + vỏ giữ lại, in K80) và nhận kết quả
   (số làm được thật, nguồn dùng thật → hao hụt / dư, > 3% cần PIN Chủ; vốn = nguồn thật + vỏ + công — máy chủ tính). Nhân viên không thấy tiền công. */
import { useState } from 'react';
import { byId, drivers } from '../data/mock';
import { fresh, srvPost } from '../lib/sync';
import { fmt } from '../lib/pricing';
import { page, sendPrint } from '../lib/printq';
import { dmOf, rlNeed, type RlJob } from '../lib/rl';
import { kgOf, kgTxt } from '../lib/kg';
import { usePos } from '../pos/usePos';
import { Modal, K } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import type { Product } from '../lib/types';

const q3 = (n: number) => String(Math.round(n * 1000) / 1000).replace('.', ',');
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const unit0 = (p: Product) => p.units[0].n;
/* K80: phiếu cho người làm (không in tiền công / vốn) */
export const rlSlip = (j: RlJob) => page(`<div style="width:72mm;font:12px/1.35 Arial,sans-serif"><div style="text-align:center;font-weight:800;font-size:15px">PHIẾU RA LẺ ${esc(j.no)}</div>
<div style="text-align:center">${new Date(j.at).toLocaleString('vi-VN')}${j.whoN ? ' · ' + esc(j.whoN) : ''}</div><hr>
${j.need.map((x) => { const p = byId(x.pid); return `<div>Lấy: ${esc(p.name)}${x.vid ? ' ' + esc(x.vid) : ''} — ${q3(x.q)} ${esc(unit0(p))}</div>`; }).join('')}<hr>
${j.lines.map((l) => { const p = byId(l.pid); return `<div style="display:flex;justify-content:space-between;gap:8px"><span>${esc(p.cb?.rln || p.name)}</span><b>× ${q3(l.n)}</b></div>`; }).join('')}<hr>
<div>Làm được thật: ________</div><div>Nguồn dùng thật: ________</div></div>`);

export function RlJobBox({ rows, job, onClose, onDone }: { rows?: { p: Product; n: number }[]; job?: RlJob; onClose: () => void; onDone: (made?: { pid: string; n: number }[], lot?: string) => void }) {
  const pos = usePos(), mgr = pos.role === 'chu' || pos.role === 'nha';
  const [ns, setNs] = useState<Record<string, number>>(() => Object.fromEntries((job ? job.lines.map((l) => [l.pid, l.n]) : rows!.map((r) => [r.p.id, r.n]))));
  const [who, setWho] = useState(''), [ck, setCk] = useState<'moi' | 'khoan'>('moi'), [cx, setCx] = useState<number | null>(null);
  const [used, setUsed] = useState<Record<string, number>>(() => Object.fromEntries((job?.need ?? []).map((x) => [x.pid + '|' + x.vid, x.q])));
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  /* CN-1 W6: cân cùng can trước / sau khi làm (bì tự triệt) → chênh ÷ cân nặng 1 đơn vị nguồn (kg giữ nguyên, lít chia tỷ trọng) */
  const [cans, setCans] = useState<Record<string, [number | null, number | null][]>>({});
  const canSet = (k: string, rows: [number | null, number | null][], per: number) => {
    setCans({ ...cans, [k]: rows });
    const d = rows.reduce((a, [t, s2]) => a + (t != null && s2 != null ? t - s2 : 0), 0);
    if (d > 0) setUsed((o) => ({ ...o, [k]: Math.round((d / per) * 1000) / 1000 }));
  };
  const ls = (job ? job.lines.map((l) => byId(l.pid)) : rows!.map((r) => r.p)).map((p) => ({ p, n: ns[p.id] ?? 0 }));
  const need = rlNeed(ls.filter((x) => x.n > 0)), tot = ls.reduce((a, x) => a + x.n, 0);
  /* nhận kết quả: định mức theo nguồn (thành phần nguồn của từng cỡ) → hao hụt */
  const srcK = (p: Product) => { const it = p.cb!.items[p.cb!.rl!]; return it.pid + '|' + (it.vid ?? ''); };
  const dm: Record<string, number> = {}; for (const x of ls) dm[srcK(x.p)] = (dm[srcK(x.p)] ?? 0) + dmOf(x.p) * x.n;
  const hao = Object.entries(dm).map(([k, d]) => { const u = used[k] ?? d; return { k, d, u, h: u - d, pct: u > 0 ? ((u - d) / u) * 100 : 0 }; });
  const big = hao.some((x) => x.h > 0 && x.pct > 3);
  const give = async () => {
    if (!tot) { setErr('Gõ số cần ra lẻ'); return; }
    const d = drivers.find((x) => x.id === who);
    setBusy(true); setErr('');
    try {
      const j = await srvPost<RlJob>('catalog/rl-jobs', { lines: ls.filter((x) => x.n > 0).map((x) => ({ pid: x.p.id, n: x.n })), who: d ? 'x:' + d.id : '', whoN: d?.name ?? '', cong: { k: ck, x: cx ?? 0 } });
      void sendPrint({ html: rlSlip(j), dev: 'k80', title: 'Phiếu ra lẻ ' + j.no }, pos.toast).then(pos.toast, () => {});
      pos.toast(`Đã giao ${j.no}${d ? ' cho ' + d.name : ''} · nguồn đã giữ lại`); onDone();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false); }
  };
  const take = (tok?: string) => {
    setBusy(true); setErr('');
    srvPost<{ doc: string; hao: Record<string, number> }>(`catalog/rl-jobs/${job!.no}/done`, { made: ns, used, ...(tok ? { appr: tok } : {}) }).then(async (r) => {
      await fresh([...new Set([...ls.map((x) => x.p.id), ...need.map((x) => x.c.id)])]);
      pos.toast(`Đã nhận ${job!.no} · phiếu kho ${r.doc}`); onDone(ls.filter((x) => x.n > 0).map((x) => ({ pid: x.p.id, n: x.n })), job!.no);
    }, (e) => { setErr(e instanceof Error ? e.message : String(e)); setBusy(false); });
  };
  const ok = () => { if (!job) { void give(); return; } if (big && pos.role !== 'chu') pos.askPin(`Ra lẻ ${job.no}: hao hụt vượt 3% — Chủ duyệt`, (tok) => take(tok)); else take(); };
  return (
    <Modal fit size="md" title={job ? `Nhận kết quả ${job.no}${job.whoN ? ' · ' + job.whoN : ''}` : 'Giao việc ra lẻ'} onClose={onClose}
      footer={<><span className="flex-1 text-[12px] text-muted">{q3(tot)} cỡ</span><button className="btn" onClick={onClose}>Huỷ</button>
        <button className="btn pri" id="rlj-ok" disabled={busy} onClick={ok}>{job ? (big && pos.role !== 'chu' ? 'Nhận · cần PIN Chủ' : <>Nhận<K>Ctrl+Enter</K></>) : <>Giao + In phiếu<K>Ctrl+Enter</K></>}</button></>}>
      <div className="flex flex-col gap-2 text-[12.5px] min-w-0" data-testid="rlj" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); ok(); } }}>
        <div className="overflow-x-auto min-w-0"><table className="w-full min-w-[300px]"><thead><tr className="text-left text-muted border-b border-line"><th className="py-1 font-medium">Cỡ</th>{job && <th className="font-medium text-right">Giao</th>}<th className="font-medium text-right">{job ? 'Làm được' : 'Số ra'}</th></tr></thead>
          <tbody>{ls.map(({ p }) => <tr key={p.id} className="border-b border-line"><td className="py-1 [overflow-wrap:anywhere]">{p.name}</td>{job && <td className="text-right num">{q3(job.lines.find((l) => l.pid === p.id)!.n)}</td>}
            <td className="text-right"><NumInput className="fld !h-8 !w-20 text-right num" aria-label={(job ? 'Làm được ' : 'Số ra ') + p.name} data-rlj={p.id} value={ns[p.id] ?? 0} onCommit={(v) => setNs({ ...ns, [p.id]: v ?? 0 })} live={(v) => setNs((o) => ({ ...o, [p.id]: v ?? 0 }))} /></td></tr>)}</tbody></table></div>
        {!job && <>
          <div className="flex flex-col gap-0.5" data-testid="rlj-need">{need.map((x) => <span key={x.k} className={x.have < x.q ? 'text-danger font-semibold' : ''}>{x.c.nopos ? 'Vỏ' : 'Lấy'}: {x.c.name}{x.vid ? ' ' + x.vid : ''} — {q3(x.q)} {unit0(x.c)} (còn {q3(x.have)}){x.have < x.q ? ' · thiếu' : ' ✓'}</span>)}</div>
          <label className="flex flex-wrap items-center gap-2">Người làm<select id="rlj-who" className="fld !h-9 !w-auto max-w-full" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Tự làm / chưa chọn</option>{drivers.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.kind}</option>)}</select></label>
          {mgr && <div className="flex flex-wrap items-center gap-2"><span>Tiền công</span><span className="flex gap-1" role="radiogroup" aria-label="Cách tính công">{([['moi', 'theo cỡ'], ['khoan', 'khoán cả phiếu']] as const).map(([k, t]) =>
            <button key={k} type="button" role="radio" aria-checked={ck === k} className={`btn sm max-sm:min-h-11 ${ck === k ? 'pri' : ''}`} onClick={() => setCk(k)}>{t}</button>)}</span>
            <NumInput money id="rlj-cong" className="fld !h-9 !w-28 text-right num" value={cx} onCommit={setCx} live={setCx} />đ{ck === 'moi' && cx ? <b> → {fmt(cx * tot)}đ</b> : null}</div>}
          <p className="text-[11.5px] text-muted m-0">Giao xong: nguồn + vỏ được giữ lại (POS / đong tại chỗ không bán phần này) tới khi nhận kết quả hoặc huỷ phiếu. Phiếu K80 không in tiền công.</p>
        </>}
        {job && <>
          <div className="flex flex-col gap-1" data-testid="rlj-used">{hao.map((x) => { const p = byId(x.k.split('|')[0]); return <div key={x.k} className="flex flex-wrap items-center gap-2">
            <span>Nguồn dùng thật · {p.name}{x.k.split('|')[1] ? ' ' + x.k.split('|')[1] : ''}</span>
            <NumInput className="fld !h-8 !w-24 text-right num" aria-label={'Nguồn dùng thật ' + p.name} id={'rlj-u-' + p.id} value={used[x.k] ?? x.d} onCommit={(v) => setUsed({ ...used, [x.k]: v ?? 0 })} live={(v) => setUsed((o) => ({ ...o, [x.k]: v ?? 0 }))} />{unit0(p)}
            {(() => { const per = kgOf(p, x.k.split('|')[1] || null); if (!per) return null; /* hàng lít chưa có tỷ trọng: gõ thẳng */
              const rows = cans[x.k];
              return <>{!rows && <button type="button" className="btn sm max-sm:min-h-11" data-testid="rlj-can" onClick={() => setCans({ ...cans, [x.k]: [[null, null]] })}>Cân trước / sau…</button>}
                {rows && <div className="basis-full flex flex-col gap-1 border border-line rounded p-1.5" data-testid="rlj-cans">
                  <div className="grid grid-cols-[48px_1fr_1fr_64px] gap-1 text-[11.5px] text-muted"><span>Can</span><span>Cân trước (kg)</span><span>Cân sau (kg)</span><span className="text-right">Chênh</span></div>
                  {rows.map(([t, s2], i) => <div key={i} className="grid grid-cols-[48px_1fr_1fr_64px] gap-1 items-center">
                    <span>{i + 1}</span>
                    <NumInput className="fld !h-8 max-sm:!h-11 text-right num min-w-0" aria-label={`Cân trước can ${i + 1}`} id={`rlj-t-${p.id}-${i}`} value={t} onCommit={(v) => canSet(x.k, rows.map((r, j) => (j === i ? [v, r[1]] : r)), per)} />
                    <NumInput className="fld !h-8 max-sm:!h-11 text-right num min-w-0" aria-label={`Cân sau can ${i + 1}`} id={`rlj-s-${p.id}-${i}`} value={s2} onCommit={(v) => canSet(x.k, rows.map((r, j) => (j === i ? [r[0], v] : r)), per)} />
                    <span className="text-right num">{t != null && s2 != null ? kgTxt(t - s2) : '—'}</span></div>)}
                  <div className="flex flex-wrap items-center gap-2"><button type="button" className="btn sm max-sm:min-h-11" data-testid="rlj-can-add" onClick={() => setCans({ ...cans, [x.k]: [...rows, [null, null]] })}>+ Thêm can</button>
                    <span className="text-[11.5px] text-muted">Cân cùng can trước và sau (bì tự triệt); can làm hết: cân can rỗng làm "sau".{per !== 1 ? ` Chênh ÷ ${String(per).replace('.', ',')} kg / ${unit0(p)}.` : ''}</span></div></div>}</>; })()}
            <span className="basis-full text-[12px]" data-testid="rlj-hao">Định mức {q3(x.d)} · {x.h >= 0 ? `hao hụt ${q3(x.h)} (${x.pct.toFixed(1).replace('.', ',')}%)` : `dư ${q3(-x.h)} — ghi "dư ra lẻ"`}{x.h > 0 && x.pct > 3 && <b className="text-danger"> — vượt 3%: cần PIN Chủ</b>}</span></div>; })}</div>
          <p className="text-[11.5px] text-muted m-0">Kho trừ nguồn dùng thật, vỏ theo số làm được; vốn mỗi cỡ = nguồn thật (kể cả hao) + vỏ + công. Công vào sổ công của người làm.</p>
        </>}
        {err && <p className="m-0 text-danger font-semibold" role="alert" data-testid="rlj-err">{err}</p>}
      </div>
    </Modal>
  );
}
