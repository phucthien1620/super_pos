/* DV-16 D7 (dv-16.html W5) món "Thay vật tư" trong hộp Tiếp nhận: vật tư theo bảng giá (nhóm giá của khách) + tiền công + người thay (tuỳ chọn).
   Đơn giá chốt lúc nhận (khách đã đồng ý; DUYỆT WIREFRAME câu 2 a) — Chủ / Người nhà sửa được, nhân viên chỉ xem. Kho còn 0: báo, vẫn lưu được → DV-17 Chờ mua linh kiện. */
import { X } from 'lucide-react';
import { byId, products } from '../data/mock';
import { onSale } from '../lib/items';
import { calc, fmt, pkey, skuOf, stockOf, unitOf } from '../lib/pricing';
import { nameOf } from '../lib/pur';
import type { ScPart } from '../lib/sc';
import { Combo } from '../ui/Combo';
import { NumInput } from '../ui/NumInput';
import { usePos } from '../pos/usePos';
import { usePpl } from '../pos/WhoModal';

export interface Tv { lk: ScPart[]; cong: number | null; who: string }
export const unitP = (pid: string, vid: string | null, unit: string, g: string) => Math.round(calc({ pid, vid, unit, qty: 1, override: null }, g).total);
export const tvSum = (t: Tv) => (t.cong ?? 0) + t.lk.reduce((a, x) => a + Math.round((x.gia ?? 0) * x.q), 0);

/* DV-17: vật tư thiếu kho (quy về đơn vị gốc, cộng dồn dòng cùng hàng / loại) — máy chủ kiểm lại lúc lưu → Chờ mua linh kiện */
export function tvLow(lk: ScPart[]) {
  const m = new Map<string, { x: ScPart; need: number; have: number }>();
  for (const x of lk) { const p = x.pid ? byId(x.pid) : undefined; if (!p) continue;
    const k = pkey(x.pid, x.vid), o = m.get(k) ?? { x, need: 0, have: stockOf(p, x.vid) };
    o.need += x.q * (unitOf(p, x.unit, x.vid)?.f || 1); m.set(k, o); }
  return [...m.values()].filter((o) => o.have < o.need).map((o) => ({ ...o, have: Math.max(0, o.have), u: byId(o.x.pid)!.units[0]?.n ?? '' }));
}
export const lowTxt = (l: ReturnType<typeof tvLow>) => l.map((o) => `${nameOf(o.x)} (cần ${o.need}, còn ${o.have} ${o.u})`).join('; ');

export function TvEd({ i, t, g, set }: { i: number; t: Tv; g: string; set: (t: Tv) => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv', ppl = usePpl().data;
  const items = () => products.filter((p) => !p.svc && onSale(p)).flatMap((p) => (p.variants ? Object.keys(p.variants.price).map((v) => ({ pid: p.id, vid: v as string | null })) : [{ pid: p.id, vid: null }]))
    .map((x) => { const p = byId(x.pid)!; return { v: pkey(x.pid, x.vid), t: nameOf(x), s: `${skuOf(p, x.vid)} · ${fmt(unitP(x.pid, x.vid, p.saleUnit, g))}đ/${p.saleUnit}` }; });
  const add = (k: string) => { const [pid, v] = k.split('|'), vid = v || null, p = byId(pid); if (!p) return;
    const j = t.lk.findIndex((x) => x.pid === pid && x.vid === vid);
    set({ ...t, lk: j < 0 ? [...t.lk, { pid, vid, unit: p.saleUnit, q: 1, gia: unitP(pid, vid, p.saleUnit, g) }] : t.lk.map((x, k2) => (k2 === j ? { ...x, q: x.q + 1 } : x)) }); };
  const up = (j: number, o: Partial<ScPart>) => set({ ...t, lk: t.lk.map((x, k) => (k === j ? { ...x, ...o } : x)) });
  const low = tvLow(t.lk), lowK = new Set(low.map((o) => pkey(o.x.pid, o.x.vid)));
  return <div className="flex flex-col gap-1.5 min-w-0" data-testid={'sn-tv-' + i}>
    <Combo text={() => ''} id={'sn-tvl-' + i} label={`Vật tư thay món ${i + 1}`} type="item" ph="+ Vật tư thay: gõ tên / mã / quét (chọn lại = cộng 1)" items={items} value="" onPick={add} />
    {t.lk.length > 0 && <table className="w-full text-[12.5px] border-collapse" data-testid={'sn-tvt-' + i}>
      <thead className="max-sm:sr-only"><tr className="text-[11.5px] text-muted border-b border-line [&>th]:px-1 [&>th]:font-medium"><th className="text-left">Vật tư</th><th className="text-right w-16">SL</th><th className="text-right w-28">Đơn giá</th><th className="text-right w-24">Tiền</th><th className="w-11"><span className="sr-only">Bỏ</span></th></tr></thead>
      <tbody>{t.lk.map((x, j) => { const p = byId(x.pid), st = p ? stockOf(p, x.vid) : 0, lw = lowK.has(pkey(x.pid, x.vid)), o = unitP(x.pid, x.vid, x.unit, g);
        return <tr key={x.pid + '|' + x.vid} data-tvl={x.pid} className="border-b border-line [&>td]:px-1 [&>td]:py-0.5 max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] max-sm:items-center max-sm:gap-x-1.5">
          <td className="max-sm:col-span-full min-w-0 break-words">{nameOf(x)} <span className="text-muted">({x.unit})</span>{lw && <span className="tag bad ml-1" data-testid="sn-tv-low">còn {Math.max(0, st)}</span>}</td>
          <td className="text-right"><NumInput className="fld !w-16 !h-8 text-right num" aria-label={'SL ' + nameOf(x)} value={x.q} onCommit={(v) => up(j, { q: v || 1 })} /></td>
          <td className="text-right">{mgr ? <NumInput money className="fld !w-28 !h-8 text-right num" aria-label={'Đơn giá ' + nameOf(x)} value={x.gia ?? o} onCommit={(v) => up(j, { gia: v ?? o })} /> : <span className="num">{fmt(x.gia ?? o)}</span>}</td>
          <td className="text-right num whitespace-nowrap">{fmt(Math.round((x.gia ?? o) * x.q))}</td>
          <td><button className="btn ghost sm ib" aria-label={'Bỏ ' + nameOf(x)} onClick={() => set({ ...t, lk: t.lk.filter((_, k) => k !== j) })}><X /></button></td></tr>; })}</tbody></table>}
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px]">
      <label className="flex items-center gap-1.5 whitespace-nowrap">Tiền công<NumInput id={'sn-tvc-' + i} money className="fld !w-28 !h-9 text-right num" placeholder="0" value={t.cong} live={(v) => set({ ...t, cong: v })} onCommit={(v) => set({ ...t, cong: v })} /></label>
      <label className="flex items-center gap-1.5 min-w-0">Người thay<select id={'sn-tvw-' + i} className="fld !h-9 min-w-0" value={t.who} onChange={(e) => set({ ...t, who: e.target.value })}>
        <option value="">Chưa giao (chọn khi thay xong)</option>{(ppl?.users ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}{(ppl?.partners ?? []).map((u) => <option key={u.id} value={u.id}>{u.name} (ngoài)</option>)}</select></label>
    </div>
    {low.length > 0 && <p className="m-0 text-[12.5px] rounded-md border border-warning/45 bg-warning/8 px-2 py-1 [overflow-wrap:anywhere]" role="status" data-testid={'sn-tvlk-' + i}>
      Thiếu kho: {lowTxt(low)} → món sẽ vào <b>Chờ mua linh kiện</b>. Mua về bấm "Đã có linh kiện" để thay.</p>}
    <div className="text-[12.5px] flex flex-wrap items-baseline gap-x-2" data-testid={'sn-tvs-' + i}><b>Khách trả khi lấy: <span className="num">{fmt(tvSum(t))}đ</span></b><span className="text-muted">khách đã đồng ý giá · không kiểm tra, không báo giá lại · trừ kho khi trả máy</span></div>
  </div>;
}
