/* SX-2 W3 / W4 (DUYỆT WIREFRAME sx-2.html, "đồng ý"): danh sách Cần trộn — hàng có tồn riêng dưới Tối thiểu: sẵn / tối thiểu, gợi ý trộn theo mẻ,
   trộn được tối đa + thành phần thiếu (→ Cần mua), số lần trộn tại chỗ 7 / 30 ngày. Dùng ở Hàng hoá (chip Cần trộn) và POS (nhãn Cần trộn, gọn). */
import { sure } from '../ui/Sure';
import { useEffect, useState } from 'react';
import { cbUnit, jobOf, mixList, mixPlan } from '../lib/combo';
import { fmtQ } from '../lib/pricing';
import { srvGet, srvPost } from '../lib/sync';
import { usePos } from '../pos/usePos';
import { byId, store } from '../data/mock';
import { rlGroups, rlJobs, rlNeed, type RlJob } from '../lib/rl';
import { RlJobBox, rlSlip } from './RlJobBox';
import { sendPrint } from '../lib/printq';

let TC: Record<string, [number, number]> = {};
export function MixList({ compact, onMix, onTem }: { compact?: boolean; onMix: (id: string, n: number) => void; onTem?: (rows: { pid: string; n: number }[], lot: string) => void }) {
  const pos = usePos(), [tc, setTc] = useState(TC), L = mixList();
  /* RL-1 W5: phiếu ra lẻ đang giao · nhóm cần ra lẻ theo nguồn → loại · số ra / chọn để giao việc */
  const [jobs, setJobs] = useState<RlJob[]>([]), [rn, setRn] = useState<Record<string, number>>({}), [rs, setRs] = useState<Record<string, boolean>>({});
  const [jb, setJb] = useState<{ rows?: { p: import('../lib/types').Product; n: number }[]; job?: RlJob } | null>(null), [, bump] = useState(0);
  const reJobs = () => { rlJobs().then(setJobs, () => {}); bump((n) => n + 1); };
  useEffect(() => { if (!compact) reJobs(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const G = compact ? [] : rlGroups();
  const pick = G.flatMap((g) => g.rows).filter((r) => rs[r.p.id] ?? true).map((r) => ({ p: r.p, n: rn[r.p.id] ?? r.want })).filter((x) => x.n > 0);
  const cancel = async (j: RlJob) => { if (!await sure(`Huỷ ${j.no}?`, { d: 'Nguồn đang giữ được nhả.', ok: 'Huỷ việc này', no: 'Giữ lại', bad: true })) return; srvPost(`catalog/rl-jobs/${j.no}/cancel`, {}).then(() => { pos.toast('Đã huỷ ' + j.no); reJobs(); }, (e) => pos.toast(String(e instanceof Error ? e.message : e))); };
  useEffect(() => { srvGet<Record<string, [number, number]>>('catalog/tron').then((x) => { TC = x; setTc(x); }).catch(() => {}); }, []);
  const need = (pid: string, vid: string | null, name: string) => {
    if (pos.pur.need.some((x) => x.pid === pid && (x.vid ?? null) === vid)) { pos.toast(name + ' đã có trong Cần mua'); return; }
    pos.setPur((s) => ({ ...s, need: [...s.need, { pid, vid, qty: 1, src: 'Cần trộn', asks: 0, by: store.user }] }));
    pos.toast('Đã đưa ' + name + ' vào Cần mua (Mua hàng › Cần mua)');
  };
  const rlV = !compact && <>
    {jb && <RlJobBox rows={jb.rows} job={jb.job} onClose={() => setJb(null)} onDone={(made, lot) => { const j = jb.job; setJb(null); reJobs(); if (j && made && onTem) pos.toast(`Nhận ${j.no} xong`, { label: 'In tem SP', ms: 15000, fn: () => onTem(made, lot!) }); }} />}
    {jobs.length > 0 && <div className="flex flex-col gap-1 mb-2" data-testid="rl-jobs"><b className="text-[12.5px]">Phiếu ra lẻ đang giao</b>{jobs.map((j) => <div key={j.no} className="flex flex-wrap items-center gap-2 border border-line rounded-md px-2 py-1 text-[12.5px]" data-rljob={j.no}>
      <span className="flex-1 min-w-0 [overflow-wrap:anywhere]"><b>{j.no}</b>{j.whoN ? ' · ' + j.whoN : ''} · {j.lines.map((l) => `${byId(l.pid).cb?.rln || byId(l.pid).name} × ${fmtQ(l.n)}`).join(', ')}</span>
      <button className="btn sm max-sm:min-h-11" onClick={() => void sendPrint({ html: rlSlip(j), dev: 'k80', title: 'Phiếu ra lẻ ' + j.no }, pos.toast).then(pos.toast, () => {})}>In lại</button>
      <button className="btn sm pri max-sm:min-h-11" data-rldone={j.no} onClick={() => setJb({ job: j })}>Nhận kết quả…</button><button className="btn sm max-sm:min-h-11" onClick={() => cancel(j)}>Huỷ</button></div>)}</div>}
    {G.length > 0 && <div className="overflow-x-auto mb-2" data-testid="rl-need"><table className="w-full text-[12.5px] border-collapse min-w-[520px]"><thead><tr className="border-b border-line text-muted text-[11.5px]">
      <th className="text-left font-medium py-1 px-1.5">Ra lẻ: nguồn · cỡ</th><th className="text-right font-medium px-1.5">Tồn / tối thiểu</th><th className="text-right font-medium px-1.5">Ra (mỗi mẻ)</th><th className="text-left font-medium px-1.5">Nguồn cần / còn</th></tr></thead>
      <tbody>{G.map((g) => { const nd = rlNeed(g.rows.filter((r) => rs[r.p.id] ?? true).map((r) => ({ p: r.p, n: rn[r.p.id] ?? r.want }))), sh = nd.filter((x) => x.have < x.q);
        return [<tr key={g.src.id + g.vid} className="bg-surface-2 border-b border-line" data-rlg={g.src.id}><td colSpan={3} className="py-1 px-1.5 font-semibold">{g.src.name}{g.vid ? ' · ' + g.vid : ''}</td>
          <td className="px-1.5">{nd.map((x) => <span key={x.k} className={`block ${x.have < x.q ? 'text-danger font-semibold' : ''}`}>{x.c.nopos ? 'vỏ ' : ''}{x.c.name.slice(0, 28)}: cần {fmtQ(x.q)} · còn {fmtQ(x.have)} {x.have < x.q ? '✗' : '✓'}</span>)}
            {sh.map((x) => <button key={x.k} className="btn sm mt-0.5" data-need={x.c.id} onClick={() => need(x.c.id, x.vid, x.c.name)}>Đặt hàng {x.c.name.slice(0, 20)}</button>)}</td></tr>,
          ...g.rows.map((r) => <tr key={r.p.id} className="border-b border-line" data-rlrow={r.p.id}><td className="py-1 px-1.5 pl-5"><label className="flex items-center gap-1.5 max-sm:min-h-11"><input type="checkbox" checked={rs[r.p.id] ?? true} onChange={(e) => setRs({ ...rs, [r.p.id]: e.target.checked })} />{r.p.cb?.rln || r.p.name}{r.p.stock <= 0 && <span className="tag">HẾT</span>}</label></td>
            <td className="text-right num px-1.5">{fmtQ(Math.max(0, r.p.stock))} / {fmtQ(r.p.min!)}</td>
            <td className="text-right px-1.5"><input className="fld !h-8 !w-16 text-right num" inputMode="decimal" aria-label={'Số ra ' + r.p.name} value={String(rn[r.p.id] ?? r.want)} onChange={(e) => setRn({ ...rn, [r.p.id]: +e.target.value.replace(',', '.') || 0 })} /></td><td /></tr>)]; })}</tbody></table>
      <div className="flex flex-wrap gap-1.5 mt-1.5"><button className="btn pri max-sm:min-h-11" data-testid="rl-give" disabled={!pick.length} onClick={() => setJb({ rows: pick })}>Giao việc ra lẻ ({pick.length} dòng)…</button>
        <span className="text-[11.5px] text-muted self-center">Tự ra lẻ ngay (không công): nút Chia ở bảng dưới / hộp hàng.</span></div></div>}
  </>;
  if (!L.length && !jobs.length) return <p className="text-muted text-[12.5px] py-6 text-center m-0" data-testid="mix-empty">Không có hàng cần trộn / ra lẻ (mọi hàng có tồn riêng đều trên tối thiểu).</p>;
  if (compact) return <div data-testid="mix-pop" onKeyDown={(e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const bs = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-mix]')], i = bs.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault(); bs[Math.max(0, Math.min(bs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
  }}>
    {L.map((h) => { const p = mixPlan(h), u = cbUnit(h); return <div key={h.id} className="flex items-center gap-2 py-1.5 border-b border-line min-w-0" data-mix-row={h.id}>
      <span className="flex-1 min-w-0"><b className="block truncate">{h.name}</b><span className="text-[11.5px] text-muted num">{fmtQ(Math.max(0, h.stock))} / {fmtQ(h.min!)} {u}{p.short ? ' · thiếu ' + p.lack : ''}</span></span>
      <button className="btn sm pri flex-none" data-mix={h.id} disabled={!(p.q > 0)} onClick={() => onMix(h.id, p.q)}>{jobOf(h)[1]} {fmtQ(p.q)} {u}…</button></div>; })}
  </div>;
  return <div className="overflow-x-auto" data-mix-t>{rlV}
    <table className="w-full text-[12.5px] border-collapse" data-testid="mix-t"><thead><tr className="border-b border-line text-muted text-[11.5px]">
      <th className="text-left font-medium py-1 px-1.5">Hàng có tồn riêng</th><th className="text-right font-medium px-1.5">Sẵn / tối thiểu</th><th className="text-right font-medium px-1.5">Gợi ý</th>
      <th className="text-left font-medium px-1.5">Làm được tối đa</th><th className="text-right font-medium px-1.5">Trộn tại chỗ 7 / 30 ngày</th><th /></tr></thead>
      <tbody>{L.map((h) => { const p = mixPlan(h), u = cbUnit(h), t = tc[h.id] ?? [0, 0], j = jobOf(h); /* cỡ ra lẻ vẫn có dòng ở đây: nút Chia = tự ra lẻ ngay */
        return <tr key={h.id} className="border-b border-line" data-mix-row={h.id}>
          <td data-l="Hàng" className="py-1.5 px-1.5 [overflow-wrap:anywhere]"><span><b>{h.name}</b> <span className="tag">{j[0]}</span></span></td>
          <td data-l="Sẵn / tối thiểu" className="text-right num px-1.5">{fmtQ(Math.max(0, h.stock))} / {fmtQ(h.min!)} {u}</td>
          <td data-l="Gợi ý" className="text-right num px-1.5"><span>{p.q > 0 ? `${fmtQ(p.q)} ${u}` : '—'}{h.cb?.mb && p.q > 0 && !p.short ? <span className="text-muted"> ({fmtQ(Math.round((p.q / h.cb.mb) * 100) / 100)} mẻ)</span> : null}</span></td>
          <td data-l="Làm được tối đa" className="px-1.5"><span>{Number.isFinite(p.max) ? `${fmtQ(p.max)} ${u}` : '—'}{p.short && <b className="text-danger"> · thiếu {p.lack}</b>}</span></td>
          <td data-l="Trộn tại chỗ" className="text-right num px-1.5" title="Số lần bán phải trộn thêm kèm HĐ: nhiều lần → nên tăng tối thiểu">{t[0]} / {t[1]} lần</td>
          <td data-l="" className="px-1.5 py-1"><span className="flex flex-wrap gap-1 justify-end min-w-0">
            <button className="btn sm pri" data-mix={h.id} disabled={!(p.q > 0)} onClick={() => onMix(h.id, p.q)}>{j[1]} {p.q > 0 ? fmtQ(p.q) + ' ' + u : ''}…</button>
            {p.short && p.lk && <button className="btn sm !whitespace-normal !h-auto min-h-8 text-left [overflow-wrap:anywhere] max-w-full" data-need={h.id} onClick={() => need(p.lk!.pid, p.lk!.vid, p.lack)}>{p.lack} vào Cần mua</button>}</span></td></tr>; })}</tbody></table></div>;
}
