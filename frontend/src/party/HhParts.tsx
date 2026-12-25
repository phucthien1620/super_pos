/* MHH-1 đợt 2 (wireframe mhh-1.html B1 · B3): hộp Mức hưởng (riêng hàng → nhóm hàng → ngoại lệ khách → % chung; cách nhận Hưởng sau / Trừ ngay) ·
   hộp Thêm hưởng (chiết khấu sau: cả người / khách / HĐ / dòng — % hoặc số tiền, lý do) · bảng dòng HĐ (tiền dòng sau giảm · % · hưởng · trừ trả hàng · thêm).
   Chỉ Chủ / Người nhà (máy chủ kiểm lại). Ô nhóm / hàng / khách gõ tìm được. */
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cats, customers, products } from '../data/mock';
import { api, ApiErr } from '../lib/api';
import { fmt } from '../lib/pricing';
import type { Category } from '../lib/types';
import { usePos } from '../pos/usePos';
import { Combo } from '../ui/Combo';
import { K, Modal } from '../ui/Modal';

const msg = (e: unknown) => (e instanceof ApiErr ? e.message : String(e));
export type Hhr = { how?: 'sau' | 'ngay'; pct?: number; cats?: Record<string, number>; items?: Record<string, number>; per?: Record<string, number> };
const flat = (cs: Category[], pre = ''): { v: string; t: string }[] => cs.flatMap((c) => [{ v: c.id, t: pre + c.name }, ...flat(c.children ?? [], pre + c.name + ' › ')]);
const pnum = (x: string) => { const n = Number(x.replace(',', '.')); return x.trim() !== '' && n >= 0 && n <= 100 ? n : null; };

type Row = { k: string; v: string };
const rows = (m?: Record<string, number>): Row[] => Object.entries(m ?? {}).map(([k, v]) => ({ k, v: String(v) }));

/* B1 Mức hưởng */
export function HhrModal({ cid, name, ref0, onClose, onSaved }: { cid: string; name: string; ref0?: Hhr; onClose: () => void; onSaved: () => void }) {
  const pos = usePos(), r = ref0 ?? {};
  const [how, setHow] = useState<'sau' | 'ngay'>(r.how ?? 'sau'), [pct, setPct] = useState(String(r.pct ?? 0));
  const [cs, setCs] = useState(rows(r.cats)), [its, setIts] = useState(rows(r.items)), [per, setPer] = useState(rows(r.per));
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const C = flat(cats), cn = (id: string) => C.find((x) => x.v === id)?.t ?? id;
  const save = async () => {
    const all: [string, Row[]][] = [['nhóm', cs], ['hàng', its], ['khách', per]];
    if (pnum(pct) == null) { setErr('% chung từ 0 tới 100'); document.getElementById('hr-pct')?.focus(); return; }
    for (const [n, ls] of all) { const bad = ls.find((x) => !x.k || pnum(x.v) == null); if (bad) { setErr(`Dòng ${n}: chọn ${n} và % từ 0 tới 100`); return; } }
    const m = (ls: Row[]) => Object.fromEntries(ls.map((x) => [x.k, pnum(x.v)!]));
    setBusy(true); setErr('');
    try { await api.put('sales/customers/' + encodeURIComponent(cid) + '/hhr', { how, pct: pnum(pct), cats: m(cs), items: m(its), per: m(per) }); pos.toast('Đã lưu mức hưởng · áp cho HĐ bán từ giờ'); onSaved(); }
    catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  const block = (title: string, id: string, ls: Row[], set: (x: Row[]) => void, items: () => { v: string; t: string; s?: string }[], tx: (k: string) => string, add: string) => (
    <fieldset className="border-0 p-0 m-0 flex flex-col gap-1" data-testid={'hr-' + id}><legend className="text-[12px] font-bold mb-1">{title}</legend>
      {ls.map((x, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_4.5rem_2.75rem] gap-1.5 items-center">
        {x.k ? <span className="min-w-0 [overflow-wrap:anywhere] text-[12.5px]">{tx(x.k)}</span>
          : <Combo id={`hr-${id}-${i}`} label={add} ph={add + ': gõ tìm'} wrap="block" className="!h-9 w-full" value="" items={items} onPick={(v) => { if (ls.some((y) => y.k === v)) { setErr('Đã có trong danh sách'); return; } set(ls.map((y, j) => (j === i ? { ...y, k: v } : y))); setTimeout(() => document.getElementById(`hr-${id}-p${i}`)?.focus()); }} />}
        <input id={`hr-${id}-p${i}`} className="fld !h-9 text-right num" inputMode="decimal" aria-label={'% ' + (x.k ? tx(x.k) : add)} value={x.v} onChange={(e) => set(ls.map((y, j) => (j === i ? { ...y, v: e.target.value } : y)))} />
        <button type="button" className="btn ghost ib" aria-label={'Bỏ ' + (x.k ? tx(x.k) : 'dòng')} onClick={() => set(ls.filter((_, j) => j !== i))}><X /></button></div>)}
      <button type="button" className="btn sm self-start" data-testid={'hr-add-' + id} onClick={() => { set([...ls, { k: '', v: '' }]); setTimeout(() => document.getElementById(`hr-${id}-${ls.length}`)?.focus()); }}>+ {add}</button>
    </fieldset>);
  return (
    <Modal ce fit size="sm" title={'Mức hưởng · ' + name} onClose={onClose}
      footer={<>{err && <span className="mr-auto text-[12.5px] text-danger" role="alert">{err}</span>}<button className="btn" onClick={onClose}>Huỷ</button>
        <button className="btn pri" id="hr-ok" data-save disabled={busy} onClick={() => void save()}>Lưu<K>Enter</K></button></>}>
      <div className="flex flex-col gap-3 text-[13px]" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).matches('input:not([role=combobox])')) { e.preventDefault(); void save(); } }}>
        <div role="radiogroup" aria-label="Cách nhận mặc định" className="flex flex-col gap-1">
          <b className="text-[12px]">Cách nhận mặc định</b>
          {([['sau', 'Hưởng sau', 'Bill đủ giá, cộng vào sổ Tiền hưởng, đến kỳ Chủ trả.'], ['ngay', 'Trừ ngay', 'Khi người này trả tiền / chịu nợ: trừ ngay vào tiền phải trả.']] as const).map(([k, n, d]) =>
            <label key={k} className="flex gap-2 items-start rounded-lg border border-line p-2 cursor-pointer has-[:focus-visible]:outline-2"><input type="radio" name="hr-how" id={'hr-how-' + k} checked={how === k} onChange={() => setHow(k)} className="mt-1" />
              <span><b>{n}</b><span className="block text-[12px] text-muted">{d}</span></span></label>)}
        </div>
        <label className="grid grid-cols-[minmax(0,1fr)_4.5rem_2.75rem] gap-1.5 items-center"><b>% chung</b><input id="hr-pct" className="fld !h-9 text-right num" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} /><span>%</span></label>
        <p className="m-0 text-[11.5px] text-muted">Thứ tự áp một dòng: riêng hàng → nhóm hàng (gồm nhóm con) → ngoại lệ theo khách → % chung. Tính trên tiền dòng sau giảm, % chốt lúc bán.</p>
        {block('Theo nhóm hàng', 'cat', cs, setCs, () => C, cn, 'Nhóm hàng')}
        {block('Riêng hàng', 'item', its, setIts, () => products.map((p) => ({ v: p.id, t: p.name, s: p.code })), (k) => products.find((p) => p.id === k)?.name ?? k, 'Hàng')}
        {block('Ngoại lệ theo khách được mua hộ (% chung riêng)', 'per', per, setPer, () => customers.filter((c) => c.id !== 'walk' && c.id !== cid).map((c) => ({ v: c.id, t: c.name, s: c.phone })),
          (k) => customers.find((c) => c.id === k)?.name ?? k, 'Khách')}
      </div>
    </Modal>
  );
}

/* B3 Thêm hưởng: "2%" hoặc "50000" (âm = điều chỉnh giảm) + lý do */
export type AddOn = { k: 'all' | 'kh' | 'inv' | 'line'; kh?: string; no?: string; i?: number; t: string; base?: number };
export function HhAddModal({ cid, on, rg, onClose, onDone }: { cid: string; on: AddOn; rg: Record<string, string>; onClose: () => void; onDone: () => void }) {
  const pos = usePos(), [v, setV] = useState(''), [why, setWhy] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const isPct = /%\s*$/.test(v), n = Number(v.replace(/%\s*$/, '').replace(/\./g, '').replace(',', '.').trim());
  const est = on.base != null && isPct && Number.isFinite(n) ? Math.round((on.base * n) / 100) : null;
  useEffect(() => { document.getElementById('ha-v')?.focus(); }, []);
  const ok = async () => {
    if (!v.trim() || !Number.isFinite(n) || !n) { setErr('Nhập số tiền hoặc % (ví dụ 50000 hoặc 2%)'); document.getElementById('ha-v')?.focus(); return; }
    if (!why.trim()) { setErr('Ghi lý do'); document.getElementById('ha-why')?.focus(); return; }
    setBusy(true); setErr('');
    try { const r = await api.post<{ no: string; amt: number }>('sales/hh/add', { cid, k: on.k, kh: on.kh, no: on.no, i: on.i, ...(isPct ? { pct: n } : { amt: n }), why, ...rg });
      pos.toast(`${r.no}: hưởng thêm ${fmt(r.amt)}đ · ${on.t}`); onDone(); }
    catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal ce fit size="sm" title={'Thêm hưởng · ' + on.t} onClose={onClose}
      footer={<>{err && <span className="mr-auto text-[12.5px] text-danger" role="alert">{err}</span>}<button className="btn" onClick={onClose}>Huỷ</button>
        <button className="btn pri" id="ha-ok" data-save disabled={busy} onClick={() => void ok()}>Ghi<K>Enter</K></button></>}>
      <div className="flex flex-col gap-2 text-[13px]" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).matches('input')) { e.preventDefault(); void ok(); } }}>
        {on.base != null && <p className="m-0 text-muted">Tiền hàng {on.k === 'all' || on.k === 'kh' ? 'trong kỳ đang xem' : ''}: <b className="num text-fg">{fmt(on.base)}đ</b></p>}
        <label className="flex flex-col gap-1">Số tiền hoặc %<input id="ha-v" className="fld num" inputMode="decimal" autoComplete="off" placeholder="50000 hoặc 2%" value={v} onChange={(e) => setV(e.target.value)} /></label>
        {est != null && <span className="text-[12px] text-muted num">≈ {fmt(est)}đ</span>}
        <label className="flex flex-col gap-1">Lý do<input id="ha-why" className="fld" autoComplete="off" placeholder="Thưởng tháng, làm tròn…" value={why} onChange={(e) => setWhy(e.target.value)} /></label>
        <span className="text-[11.5px] text-muted">Chỉ ghi thêm; ghi sai thì thêm một dòng số âm.</span>
      </div>
    </Modal>
  );
}

/* B3 bậc dòng của một HĐ */
type LRow = { i: number; name: string; qty: number; unit: string; goods: number; pct: number; hh: number; back: number; add?: number };
export function HhLines({ cid, no, onAdd }: { cid: string; no: string; onAdd: (o: AddOn) => void }) {
  const [d, setD] = useState<{ rows: LRow[] } | null>(null), [err, setErr] = useState('');
  useEffect(() => { void api.get<{ rows: LRow[] }>(`sales/hh/lines?cid=${encodeURIComponent(cid)}&no=${encodeURIComponent(no)}`).then(setD, (e) => setErr(msg(e))); }, [cid, no]);
  if (err) return <p className="alert bad m-0">Chưa tải được dòng: {err}</p>;
  if (!d) return <p className="text-muted m-0 py-1 pl-8" aria-live="polite">Đang tải dòng…</p>;
  const goods = d.rows.reduce((a, x) => a + x.goods, 0);
  return <div className="pl-8 pr-1 pb-1 bg-surface-2/40 border-b border-line" data-testid="hh-lines">
    {d.rows.map((x) => <div key={x.i} className="flex items-center gap-2 py-1 min-h-11 border-b border-line/60 last:border-0 text-[12px]" data-ln={x.i}>
      <span className="flex-1 min-w-0"><span className="[overflow-wrap:anywhere]">{x.name}</span>
        <span className="block text-muted num">{x.qty} {x.unit} · {fmt(x.goods)} · {x.pct}% = {fmt(x.hh)}{x.back > 0 && <> · −{fmt(x.back)} trả hàng</>}{x.add != null && <> · thêm {fmt(x.add)}</>}</span></span>
      <span className="num whitespace-nowrap font-semibold">{fmt(x.hh - x.back + (x.add ?? 0))}</span>
      <button type="button" className="btn sm flex-none" aria-label={'Thêm hưởng cho dòng ' + x.name} data-add-ln={x.i}
        onClick={() => onAdd({ k: 'line', no, i: x.i, t: `${no} · ${x.name}`, base: x.goods })}>+ Hưởng</button></div>)}
    <button type="button" className="btn sm my-1" data-testid="hh-add-inv" onClick={() => onAdd({ k: 'inv', no, t: no, base: goods })}>+ Hưởng cho cả {no}</button>
  </div>;
}
