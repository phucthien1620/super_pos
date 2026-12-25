/* TS-1 W3 ("đồng ý" 2026-11-29, ts-1.html): So sánh 2–4 hàng — giá theo nhóm giá (POS: nhóm của khách đang mở), tồn, bảo hành, các trường thông số,
   ô tốt hơn đậm + dấu ✓ (không chỉ màu), giá / 1 đơn vị trường Chính, "Chỉ dòng khác nhau", thêm vào bill. Vốn không bao giờ hiện.
   Điện thoại: mỗi trường một thẻ (hàng đang chọn to, hàng khác nhỏ dưới), chọn hàng bằng tab, không cuộn ngang.
   Khay so sánh dùng chung (POS: hộp thông tin hàng → Thêm vào so sánh · nút "So sánh (n)"): cmpAdd / useCmp. */
import { Check, GitCompare, Plus, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { byId, products } from '../data/mock';
import { effWar, vkeys, vnE } from '../lib/items';
import { fmt, groupPrice, specV, stockOf } from '../lib/pricing';
import { best, fLabel, ordKeys, perUnit, tplOf, tsOf, tsTxt } from '../lib/ts';
import type { Product, TsF } from '../lib/types';
import { warShort } from '../lib/war';
import { Combo } from '../ui/Combo';
import { Modal } from '../ui/Modal';
import { useMq } from '../ui/useMq';

export type CmpIt = { pid: string; vid: string | null };
let tray: CmpIt[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const cmpSet = (a: CmpIt[]) => { tray = a.slice(0, 4); emit(); };
export const cmpAdd = (x: CmpIt) => { if (!tray.some((y) => y.pid === x.pid && y.vid === x.vid)) cmpSet([...tray, x].slice(-4)); };
let opener: (() => void) | null = null;
export const cmpOpen = () => opener?.(); /* POS Thêm ▾ › So sánh hàng (người dùng 2026-12-01: mục này còn báo "làm ở vòng sau") */
/* 2026-11-30 "DUYỆT MÔ TẢ": thêm / bỏ ngay ở ô hàng POS (menu ô · Alt+Shift+S) — không cần mở hộp thông tin */
export function cmpTog(p: Product, toast: (m: string, a?: { label: string; fn: () => void; ms?: number }) => void) {
  if (tray.some((x) => x.pid === p.id)) { cmpSet(tray.filter((x) => x.pid !== p.id)); toast(`Đã bỏ ${p.name} khỏi so sánh (${tray.length}/4)`); return; }
  const out = tray.length >= 4 ? byId(tray[0].pid) : null; cmpAdd({ pid: p.id, vid: null });
  toast(`Đã thêm ${p.name} vào so sánh (${tray.length}/4)` + (out ? ` · đủ 4 nên bỏ ${out.name}` : ''), tray.length > 1 ? { label: 'Mở so sánh', fn: () => opener?.(), ms: 6000 } : undefined);
}
export const useCmp = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => tray);

type Row = { k: string; t: string; v: string[]; good?: boolean[]; f?: TsF };

export function CompareModal({ items, group = 'Lẻ', onClose, onAdd, onChange }: { items: CmpIt[]; group?: string; onClose: () => void; onAdd?: (p: Product, vid: string | null) => void; onChange?: (a: CmpIt[]) => void }) {
  const [its, setIts0] = useState(items), [diff, setDiff] = useState(false), [cur, setCur] = useState(0), [adding, setAdding] = useState(items.length < 2), ph = useMq(); /* 2026-12-01: mở từ POS Thêm ▾ khi khay trống → ô gõ hàng mở sẵn */
  const setIts = (a: CmpIt[]) => { setIts0(a); onChange?.(a); setCur((c) => Math.min(c, Math.max(0, a.length - 1))); };
  const ps = its.map((x) => ({ ...x, p: byId(x.pid) }));
  const price = (x: (typeof ps)[number]) => (x.p.variants && !x.vid ? null : groupPrice(x.p, x.vid, group, 1).price);
  /* trường: mẫu của từng hàng (hàng đầu trước), rồi dòng ngoài mẫu */
  const fs = new Map<string, TsF>();
  ps.forEach((x) => tplOf(x.p.cat || 'khac').forEach((f) => { if (!fs.has(f.k)) fs.set(f.k, f); }));
  ps.forEach((x) => Object.keys(tsOf(x.p, x.vid)).forEach((k) => { if (!fs.has(k)) fs.set(k, { k }); })); /* lỗi 2026-11-30: cả trường ngoài mẫu nhóm (chép từ hàng khác, nhóm đổi mẫu) */
  const vals = ps.map((x) => tsOf(x.p, x.vid)), fk = ordKeys(ps[0]?.p, [...fs.keys()]); /* 2026-11-30: dòng theo thứ tự của hàng đứng đầu */
  const main = [...fs.values()].find((f) => f.main && vals.some((v) => typeof v[f.k] === 'number'));
  const pr = ps.map(price);
  const rows: Row[] = [
    { k: '_gia', t: 'Giá bán' + (group !== 'Lẻ' ? ` (${group})` : ''), v: pr.map((x) => (x == null ? 'chọn loại' : fmt(x))), good: best({ k: '_', good: 'lo' }, pr.map((x) => x ?? undefined)) },
    { k: '_ton', t: 'Tồn', v: ps.map((x) => { if (x.p.svc) return '—'; const s = x.p.variants && !x.vid ? null : stockOf(x.p, x.vid); return s == null ? '—' : s > 0 ? `${s} ${x.p.units[0]?.n ?? ''}` : '0 · hết'; }) },
    { k: '_bh', t: 'Bảo hành', v: ps.map((x) => warShort(effWar(x.p)) || '—') },
    ...(ps.some((x) => specV(x.p, x.vid)) ? [{ k: '_spec', t: 'Quy cách (chữ)', v: ps.map((x) => specV(x.p, x.vid) || '—') }] : []), /* ô chữ cũ trong hồ sơ (hộp thông tin hàng ghi "Thông số") */
    ...fk.map((k) => fs.get(k)!).map((f) => ({ k: f.k, t: fLabel(f.k), f, v: vals.map((v) => tsTxt(f.k, v[f.k]) || '—'), good: best(f, vals.map((v) => v[f.k])) })),
    ...(main ? [{ k: '_pu', t: 'Giá / 1 ' + (tsTxt(main.k, 1).replace(/^1 ?/, '') || fLabel(main.k)), v: ps.map((_, i) => { const u = perUnit(pr[i] ?? 0, vals[i][main.k]); return u == null ? '—' : fmt(u); }),
      good: best({ k: '_', good: 'lo' }, ps.map((_, i) => perUnit(pr[i] ?? 0, vals[i][main.k]) ?? undefined)) }] : []),
  ];
  const shown = diff ? rows.filter((r) => r.k === '_gia' || new Set(r.v).size > 1) : rows;
  const cell = (r: Row, i: number, big = false) => { const g = r.good?.[i]; return <span className={`${g ? 'font-bold text-success' : ''} ${big ? 'text-[15px]' : ''} num`}>{r.v[i]}{g && <Check className="inline size-3.5 ml-0.5 -mt-0.5" aria-label="tốt hơn" />}</span>; };
  const vsel = (x: (typeof ps)[number], i: number) => x.p.variants ? <select className="fld !h-8 mt-1 w-full" aria-label={'Loại · ' + x.p.name} value={x.vid ?? ''} onChange={(e) => setIts(its.map((y, j) => (j === i ? { ...y, vid: e.target.value || null } : y)))}>
    <option value="">— chọn loại —</option>{vkeys(x.p).map((k) => <option key={k} value={k}>{vnE(x.p, k)}</option>)}</select> : null;
  const addBox = adding && <Combo id="cmp-add" label="Thêm hàng vào so sánh" ph="Gõ tên hàng…" wrap="w-full" items={() => products.filter((p) => !p.nopos && p.st !== 'luu' && !its.some((x) => x.pid === p.id)).map((p) => ({ v: p.id, t: p.name, s: p.code }))}
    text={(v) => (v ? byId(v)?.name ?? v : undefined)} value="" onPick={(v) => { setIts([...its, { pid: v, vid: null }].slice(0, 4)); setAdding(its.length + 1 < 2); }} />;
  return <Modal size="xl" fit title={`So sánh · ${its.length} hàng`} onClose={onClose}
    tools={<label className="inline-flex items-center gap-1.5 text-[12.5px] whitespace-nowrap max-sm:min-h-11"><input type="checkbox" id="cmp-diff" checked={diff} onChange={(e) => setDiff(e.target.checked)} />Chỉ dòng khác nhau</label>}
    footer={<>{its.length < 4 && <button className="btn" id="cmp-more" onClick={() => setAdding(!adding)}><Plus />Thêm hàng</button>}<span className="flex-1" />
      {onAdd && ph && ps[cur] && <button className="btn pri" data-testid="cmp-bill-ph" onClick={() => onAdd(ps[cur].p, ps[cur].vid)}>Thêm {ps[cur].p.name} vào bill</button>}<button className="btn" onClick={onClose}>Đóng</button></>}>
    <div className="flex flex-col gap-2 text-[12.5px]" data-testid="cmp">
      {addBox}
      {its.length < 2 && <p className="m-0 text-muted">Thêm ít nhất 2 hàng để so sánh.</p>}
      {ph ? <>
        <div className="flex gap-1 flex-wrap" role="tablist" aria-label="Hàng đang xem">{ps.map((x, i) => <span key={i} className="inline-flex"><button role="tab" aria-selected={cur === i} className={`btn sm max-sm:min-h-11 ${cur === i ? 'pri' : ''}`} onClick={() => setCur(i)}>{x.p.name}</button>
          <button className="btn sm ghost ib max-sm:min-h-11 max-sm:min-w-11" aria-label={'Bỏ ' + x.p.name} onClick={() => setIts(its.filter((_, j) => j !== i))}><X /></button></span>)}</div>
        {ps[cur] && vsel(ps[cur], cur)}
        {shown.map((r) => <div key={r.k} className="rounded-lg border border-line p-2" data-cr={r.k}><span className="text-muted text-[11.5px]">{r.t}</span>
          <div>{cell(r, cur, true)}</div>
          {ps.length > 1 && <div className="text-[11.5px] text-muted [overflow-wrap:anywhere]">{ps.map((x, i) => i === cur ? null : <span key={i} className="mr-2">{x.p.name} {cell(r, i)}</span>)}</div>}</div>)}
      </> : <div className="overflow-x-auto"><table className="pm w-full" data-testid="cmp-t"><thead><tr><th className="w-40" />
        {ps.map((x, i) => <th key={i} className="align-top min-w-[150px]"><span className="flex items-start gap-1"><b className="flex-1 min-w-0 [overflow-wrap:anywhere]">{x.p.name}</b>
          <button className="btn sm ghost ib" aria-label={'Bỏ ' + x.p.name} onClick={() => setIts(its.filter((_, j) => j !== i))}><X /></button></span>{vsel(x, i)}</th>)}</tr></thead>
        <tbody>{shown.map((r) => <tr key={r.k} data-cr={r.k}><td className="text-muted">{r.t}</td>{ps.map((_, i) => <td key={i} className={r.good?.[i] ? 'bg-surface-2' : ''}>{cell(r, i)}</td>)}</tr>)}
          {onAdd && <tr><td />{ps.map((x, i) => <td key={i}><button className="btn sm pri" data-cmp-bill={i} disabled={!!x.p.variants && !x.vid} onClick={() => onAdd(x.p, x.vid)}>Thêm vào bill</button></td>)}</tr>}</tbody></table></div>}
      <p className="m-0 text-[11.5px] text-muted">Ô tốt hơn: chữ đậm + ✓ theo "Tốt khi" của mẫu nhóm. Giá / 1 đơn vị theo trường Chính. Không hiện vốn.</p>
    </div>
  </Modal>;
}

/* nút khay "So sánh (n)" (POS góc dưới) */
export function CmpTray({ group, onAdd }: { group: string; onAdd: (p: Product, vid: string | null) => void }) {
  const t = useCmp(), [open, setOpen] = useState(false);
  useEffect(() => { opener = () => setOpen(true); return () => { opener = null; }; }, []);
  if (!t.length && !open) return null;
  return <>
    {t.length > 0 && <span className="fixed left-3 bottom-3 z-40 inline-flex rounded-lg shadow-[var(--sh-lg)] bg-surface" data-testid="cmp-tray">
      <button className="btn pri" id="cmp-open" onClick={() => setOpen(true)}><GitCompare />So sánh ({t.length})</button>
      <button className="btn ib" aria-label="Bỏ khay so sánh" onClick={() => cmpSet([])}><X /></button></span>}
    {open && <CompareModal items={t} group={group} onClose={() => setOpen(false)} onChange={cmpSet} onAdd={(p, v) => { onAdd(p, v); }} />}
  </>;
}
