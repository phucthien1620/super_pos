/* UD-1 (DUYỆT WIREFRAME 2026-12-09, ud-1.html 4a): Hệ thống › Khuyến mãi › Ưu đãi theo đơn — Chủ / Người nhà.
   Quỹ = y% lãi đơn (máy chủ tính, nhân viên không thấy) · cửa hàng hỗ trợ giao = min(mức theo mốc tiền đơn, quỹ), làm tròn xuống 1.000.
   Quỹ dùng cho hỗ trợ giao trước, còn dư ra phiếu mua hàng (đợt 2: phiếu tới · hạn · đơn dùng phiếu · phát từ · mỗi khách 1 phiếu / ngày). */
import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { SaveBar } from './SysShell';
import { cats, udSets } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import { NumInput } from '../ui/NumInput';
import type { Category } from '../lib/types';
import type { UdSet } from '../lib/ud';

const flat = (cs: Category[], d = 0): [string, string][] => cs.flatMap((c) => [[c.id, '  '.repeat(d) + c.name] as [string, string], ...flat(c.children ?? [], d + 1)]);
const cname = (id: string) => flat(cats).find((x) => x[0] === id)?.[1].trim() ?? id;
const PH0 = { days: 30, minx: 2, from: 10_000, day1: true };
const blank = (i: number): UdSet => ({ id: 'ud' + Date.now().toString(36), n: `Ưu đãi ${i}`, on: false, from: '', to: '', y: 30, tiers: [{ at: 1_000_000, giao: 30_000, phieu: 0 }], ph: PH0, sc: { all: true, cats: [], pids: [], xcats: [], xpids: [] } });
/* Thử nhanh — cùng công thức máy chủ (sales/ud.py calc) */
export const udTry = (s: UdSet, sub: number, lai: number, xe: number) => {
  const quy = Math.floor((s.y * Math.max(lai, 0)) / 100), t = [...s.tiers].sort((a, b) => a.at - b.at).filter((x) => sub >= x.at).pop();
  const giao = Math.min(Math.floor(Math.min(t?.giao ?? 0, quy) / 1000) * 1000, xe), p = Math.floor(Math.min(t?.phieu ?? 0, quy - giao) / 1000) * 1000;
  return { quy, giao, phieu: p >= (s.ph ?? PH0).from && p > 0 ? p : 0 };
};

function CatPick({ id, label, val, set }: { id: string; label: string; val: string[]; set: (v: string[]) => void }) {
  return <div className="flex flex-wrap items-center gap-1 min-w-0">
    <label htmlFor={id} className="text-[12.5px]">{label}</label>
    {val.map((c) => <span key={c} className="tag inline-flex items-center gap-1">{cname(c)}<button type="button" className="btn sm !min-h-7 !px-1 touch-44" aria-label={`Bỏ ${cname(c)}`} onClick={() => set(val.filter((x) => x !== c))}><X className="size-3.5" /></button></span>)}
    <select id={id} className="fld !h-9 !w-auto max-w-full touch-in" value="" onChange={(e) => e.target.value && set([...val, e.target.value])}>
      <option value="">+ nhóm hàng…</option>{flat(cats).filter((x) => !val.includes(x[0])).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>;
}

export function UdPanel({ toast }: { toast: (m: string) => void }) {
  const [v, setV] = useState<UdSet[]>(() => structuredClone(udSets)), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [tr, setTr] = useState({ sub: 3_000_000, lai: 150_000, xe: 60_000 });
  const up = (i: number, f: (s: UdSet) => void) => setV((xs) => xs.map((s, j) => { if (j !== i) return s; const c = structuredClone(s); f(c); return c; }));
  const dirty = JSON.stringify(v) !== JSON.stringify(udSets);
  const save = async () => {
    const bad = v.findIndex((s) => !s.n.trim() || !s.tiers.length || v.filter((x) => x.n.trim() === s.n.trim()).length > 1);
    if (bad >= 0) { setErr('Mỗi chương trình cần tên (không trùng) và ít nhất 1 mốc'); document.getElementById(`ud-n${bad}`)?.focus(); return; }
    setBusy(true); setErr('');
    try {
      const r = MOCK ? v : await api.put<UdSet[]>('catalog/settings/ud', v);
      udSets.splice(0, udSets.length, ...r); setV(structuredClone(r)); toast('Đã lưu Ưu đãi theo đơn');
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  return <section className="overflow-auto p-3 flex flex-col gap-3 min-w-0 max-w-3xl" data-testid="ud-set">
    <h1 className="text-[16px] font-bold m-0">Ưu đãi theo đơn</h1>
    <p className="text-[12.5px] text-muted m-0">Đơn đạt mốc tiền → cửa hàng hỗ trợ phí giao. Mức thật = nhỏ hơn giữa mức công bố và <b>quỹ = % lãi đơn</b> (chỉ Chủ / Người nhà thấy %, nhân viên chỉ thấy số hỗ trợ). Nhiều chương trình cùng khớp → lấy chương trình cho nhiều nhất.</p>
    {err && <div className="alert bad" role="alert">{err}</div>}
    {!v.length && <p className="m-0 text-muted" data-testid="ud-none">Chưa có chương trình nào.</p>}
    {v.map((s, i) => <fieldset key={s.id} className="border border-line rounded-lg p-2 flex flex-col gap-2 min-w-0" data-testid="ud-prog">
      <legend className="px-1 text-[12.5px] font-semibold">{s.n || 'Chương trình'} · {s.on ? 'đang bật' : 'tắt'}</legend>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-end">
        <div className="min-w-0"><label className="lbl" htmlFor={`ud-n${i}`}>Tên (in trên hoá đơn)</label><input id={`ud-n${i}`} className="fld touch-in" maxLength={60} value={s.n} onChange={(e) => up(i, (x) => { x.n = e.target.value; })} /></div>
        <label className="flex items-center gap-2 min-h-11 cursor-pointer"><input type="checkbox" id={`ud-on${i}`} checked={s.on} onChange={(e) => up(i, (x) => { x.on = e.target.checked; })} />Bật</label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <div className="min-w-0"><label className="lbl" htmlFor={`ud-f${i}`}>Từ ngày</label><input type="date" id={`ud-f${i}`} className="fld touch-in" value={s.from} onChange={(e) => up(i, (x) => { x.from = e.target.value; })} /></div>
        <div className="min-w-0"><label className="lbl" htmlFor={`ud-t${i}`}>Đến ngày</label><input type="date" id={`ud-t${i}`} className="fld touch-in" value={s.to} onChange={(e) => up(i, (x) => { x.to = e.target.value; })} /></div>
        <div className="min-w-0"><label className="lbl" htmlFor={`ud-y${i}`}>Quỹ = % lãi đơn <span className="font-normal text-muted">(kín)</span></label><NumInput id={`ud-y${i}`} className="fld text-right num touch-in" value={s.y} onCommit={(n) => up(i, (x) => { x.y = Math.min(100, Math.max(0, n ?? 0)); })} /></div>
      </div>
      <div className="flex flex-col gap-1">
        <label className="flex items-center gap-2 min-h-9"><input type="checkbox" checked={s.sc.all} onChange={(e) => up(i, (x) => { x.sc.all = e.target.checked; })} />Cả cửa hàng</label>
        {!s.sc.all && <CatPick id={`ud-c${i}`} label="Chỉ nhóm:" val={s.sc.cats} set={(c) => up(i, (x) => { x.sc.cats = c; })} />}
        <CatPick id={`ud-x${i}`} label="Trừ ra:" val={s.sc.xcats} set={(c) => up(i, (x) => { x.sc.xcats = c; })} />
        <span className="text-[11.5px] text-muted">Nhóm gồm cả nhóm con. Tiền đơn / lãi chỉ tính hàng trong phạm vi.</span>
      </div>
      <table className="w-full text-[12.5px]"><thead><tr className="text-left text-muted"><th className="font-normal">Tiền đơn từ</th><th className="font-normal">Hỗ trợ giao tới</th><th className="font-normal">Phiếu tới</th><th className="w-11"><span className="sr-only">Xoá</span></th></tr></thead>
        <tbody>{s.tiers.map((t, k) => <tr key={k}>
          <td className="pr-1"><NumInput money aria-label={`Mốc ${k + 1}: tiền đơn từ`} className="fld text-right num touch-in" value={t.at} onCommit={(n) => up(i, (x) => { x.tiers[k].at = n ?? 0; })} /></td>
          <td className="pr-1"><NumInput money aria-label={`Mốc ${k + 1}: hỗ trợ giao tới`} className="fld text-right num touch-in" value={t.giao} onCommit={(n) => up(i, (x) => { x.tiers[k].giao = n ?? 0; })} /></td>
          <td className="pr-1"><NumInput money aria-label={`Mốc ${k + 1}: phiếu tới`} className="fld text-right num touch-in" value={t.phieu} onCommit={(n) => up(i, (x) => { x.tiers[k].phieu = n ?? 0; })} /></td>
          <td><button type="button" className="btn sm touch-44" aria-label={`Xoá mốc ${k + 1}`} disabled={s.tiers.length < 2} onClick={() => up(i, (x) => { x.tiers.splice(k, 1); })}><Trash2 className="size-4" /></button></td></tr>)}</tbody></table>
      {(() => { const ph = s.ph ?? PH0, sp = (x: Partial<typeof ph>) => up(i, (y) => { y.ph = { ...(y.ph ?? PH0), ...x }; });
        return <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-end" data-testid="ud-ph">
          <div className="min-w-0"><label className="lbl" htmlFor={`ud-pd${i}`}>Phiếu: hạn (ngày)</label><NumInput id={`ud-pd${i}`} className="fld text-right num touch-in" value={ph.days} onCommit={(n) => sp({ days: Math.min(365, Math.max(1, n ?? 30)) })} /></div>
          <div className="min-w-0"><label className="lbl" htmlFor={`ud-pm${i}`}>Đơn dùng phiếu ≥ … × giá trị</label><NumInput id={`ud-pm${i}`} className="fld text-right num touch-in" value={ph.minx} onCommit={(n) => sp({ minx: Math.min(20, Math.max(0, n ?? 2)) })} /></div>
          <div className="min-w-0"><label className="lbl" htmlFor={`ud-pf${i}`}>Phát từ</label><NumInput id={`ud-pf${i}`} money className="fld text-right num touch-in" value={ph.from} onCommit={(n) => sp({ from: n ?? 0 })} /></div>
          <label className="col-span-full flex items-center gap-2 min-h-9 cursor-pointer"><input type="checkbox" checked={ph.day1} onChange={(e) => sp({ day1: e.target.checked })} />Mỗi khách (có hồ sơ) tối đa 1 phiếu / ngày</label>
        </div>; })()}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn sm max-sm:min-h-11" disabled={s.tiers.length >= 3} onClick={() => up(i, (x) => { const l = x.tiers[x.tiers.length - 1]; x.tiers.push({ at: (l?.at ?? 0) * 2 || 1_000_000, giao: l?.giao ?? 30_000, phieu: l?.phieu ?? 0 }); })}><Plus className="size-4" />Mốc (tối đa 3)</button>
        <button type="button" className="btn sm max-sm:min-h-11 ml-auto" id={`ud-del${i}`} onClick={() => setV((xs) => xs.filter((_, j) => j !== i))}><Trash2 className="size-4" />Xoá chương trình</button>
      </div>
      {(() => { const r = udTry(s, tr.sub, tr.lai, tr.xe); return <div className="rounded-lg bg-surface-2 p-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] num" data-testid="ud-try">
        <b>Thử nhanh:</b> đơn <NumInput money aria-label="Thử: tiền đơn" className="fld !h-9 !w-28 text-right num touch-in" value={tr.sub} onCommit={(n) => setTr({ ...tr, sub: n ?? 0 })} />
        lãi <NumInput money aria-label="Thử: lãi đơn" className="fld !h-9 !w-24 text-right num touch-in" value={tr.lai} onCommit={(n) => setTr({ ...tr, lai: n ?? 0 })} />
        phí xe <NumInput money aria-label="Thử: phí xe" className="fld !h-9 !w-24 text-right num touch-in" value={tr.xe} onCommit={(n) => setTr({ ...tr, xe: n ?? 0 })} />
        <span>→ quỹ {fmt(r.quy)} → <b data-testid="ud-try-v">Giao −{fmt(r.giao)} · Phiếu {fmt(r.phieu)}</b> · khách trả {fmt(tr.xe - r.giao)}</span></div>; })()}
    </fieldset>)}
    <button type="button" className="btn self-start max-sm:min-h-11" id="ud-add" disabled={v.length >= 10} onClick={() => setV([...v, blank(v.length + 1)])}><Plus className="size-4" />Chương trình</button>
    <SaveBar dirty={dirty}><button type="button" className="btn max-sm:min-h-11" disabled={!dirty} onClick={() => { setV(structuredClone(udSets)); setErr(''); }}>Bỏ thay đổi</button>
      <button type="button" className="btn pri max-sm:min-h-11" id="ud-save" disabled={!dirty || busy} onClick={() => void save()}>Lưu</button></SaveBar>
  </section>;
}
