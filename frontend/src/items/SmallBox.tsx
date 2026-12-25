/* UOM-16 bán lượng nhỏ trong Hàng hoá (duyệt 2026-10-10, wireframe hang-hoa.html smallHtml / catSmall):
   hồ sơ hàng = bảng Lượng | Giá Lẻ | giá từng nhóm (gõ tiền → % không làm tròn; nhóm tự tính cùng %, gõ = giá riêng, xoá = về tự tính), dòng cố định 1 đơn vị = giá thường;
   nhóm hàng = bảng % kèm ví dụ ra tiền. VAR-10: hàng sơn chọn cỡ lon đong lẻ. */
import { X } from 'lucide-react';
import { useState } from 'react';
import { gpMain, catOf, pGroups, vkeys, vnE } from '../lib/items';
import { fmt } from '../lib/pricing';
import { aTot, baseUnit, famOf, parseQty, qtyTxt, smallCalc, up1000 } from '../lib/small';
import type { Anchor, Category, Product } from '../lib/types';
import { Seg } from '../ui/Combo';
import { NumInput } from '../ui/NumInput';

const pctS = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
const sum = (p: Product | null, bs: Anchor[]) => (bs.length ? bs.map((b) => `${p ? qtyTxt(baseUnit(p), b.at) : String(b.at).replace('.', ',')} +${pctS(b.pct)}%`).join(' · ') : 'không có');
/* nhóm hàng gần nhất có bảng mốc (kế thừa CAT-05) */
export function smInh(catId: string): { v: Anchor[]; from: string } {
  let x = catOf(catId);
  while (x) { if (x.c.cfg?.small) return { v: x.c.cfg.small, from: x.c.name }; x = x.par ? catOf(x.par.id) : undefined; }
  return { v: [], from: '' };
}
export const measurable = (p: Product) => !!p.pour || !!famOf(p);
/* cột "Lượng nhỏ" bảng Sản phẩm */
export function smTxt(p: Product) {
  if (!measurable(p)) return '—';
  if (p.small == null) { const i = smInh(p.cat); return i.v.length ? `theo nhóm · ${i.v.length} lượng nhanh` : '—'; }
  return p.small.length ? `riêng · ${p.small.length} lượng nhanh` : 'tắt';
}
/* giá một đơn vị gốc của nhóm g; hàng sơn: loại đong đầu tiên ÷ dung tích */
const pourIx = (p: Product) => p.variants!.attrs.findIndex((a) => a.key === p.pour!.key);
const pourVid = (p: Product) => Object.keys(p.variants?.stock ?? {}).find((k) => p.pour!.on.includes(k.split('-')[pourIx(p)])) ?? null;
/* người dùng 2026-11-28 (lỗi): hàng nhiều loại tính giá thường theo LOẠI (loại đầu có giá), không theo giá cấp hàng cũ —
   mốc lưu bằng %, POS áp % lên giá loại; trước đây gõ 3.000 / 100g so với giá hàng 18.000 thành +66,7% → loại 160.000/kg bán 27.000 */
export const refK = (p: Product) => (p.variants && !p.pour ? vkeys(p).find((k) => (p.variants!.price[k] ?? 0) > 0) ?? null : null);
/* LN-1: các loại có giá (xem theo loại) */
export const prKs = (p: Product) => (p.variants && !p.pour ? vkeys(p).filter((k) => (p.variants!.price[k] ?? 0) > 0) : []);
function unitPr(p: Product, g: string, vk: string | null = refK(p)) {
  if (!p.pour) return gpMain(p, g, vk) ?? 0;
  const k = pourVid(p);
  return k ? (gpMain(p, g, k) ?? 0) / (p.pour.size[k.split('-')[pourIx(p)]] || 1) : 0;
}

export function SmallSec({ E, up, toast }: { E: Product; up: () => void; toast: (m: string) => void }) {
  const [tr, setTr] = useState(''), [vk0, setVk] = useState<string | null>(null), [all, setAll] = useState(false);
  if (!measurable(E)) return <p className="text-[11.5px] text-muted mt-2">Lượng nhỏ: chỉ hàng có ĐV gốc kg / lít / m, hoặc hàng sơn có cỡ lon đong lẻ (UOM-06, VAR-10).</p>;
  const inh = smInh(E.cat), mode = E.small == null ? 'inh' : E.small.length ? 'own' : 'off', bs = mode === 'own' ? E.small! : mode === 'inh' ? inh.v : [];
  const u = baseUnit(E), gs = ['Lẻ', ...pGroups(E)], edit = mode === 'own';
  /* LN-1: hàng nhiều loại — xem / gõ giá theo một loại (mốc chung mọi loại, lưu %) */
  const ks = prKs(E), vk = vk0 && ks.includes(vk0) ? vk0 : refK(E), uP = (g: string) => unitPr(E, g, vk);
  /* LN-1 cảnh báo dưới vốn: chỉ khi có vốn thật (nhân viên ngoài không nhận vốn) */
  const cost = E.pour ? null : vk ? E.variants?.cost?.[vk] ?? null : E.costFix ?? null;
  const lowOf = (b: Anchor) => (cost ? gs.find((g) => aTot(b, uP(g), g) < b.at * cost) : undefined);
  const done = () => { E.small!.sort((a, b) => a.at - b.at); up(); };
  const setMode = (v: string) => {
    if (v === 'inh') E.small = null; else if (v === 'off') E.small = [];
    else E.small = inh.v.length ? structuredClone(inh.v) : [{ at: (parseQty(E, '1 ' + ({ kg: 'lạng', l: 'xị', m: 'tấc' } as const)[famOf(E)!]) as { qty: number }).qty || 0.1, pct: 30 }];
    up();
  };
  const setAt = (i: number, s: string) => {
    const q = parseQty(E, s);
    if (q.err !== undefined || !(q.qty > 0) || q.qty >= 1) { toast(q.err ?? `Mốc phải nhỏ hơn 1 ${u} (1 ${u} trở lên là giá thường)`); up(); return; }
    E.small![i].at = q.qty; done();
  };
  /* gõ giá tiền của mốc → % không làm tròn (UOM-11: gõ 18.000 ra đúng 18.000) */
  const setAmt = (i: number, g: string, v: number | null) => {
    const b = E.small![i], pr = uP(g);
    if (g !== 'Lẻ' && v == null) { if (b.g) delete b.g[g]; return done(); }
    if (!pr || !v) return up();
    const pct = (v / (b.at * pr) - 1) * 100;
    if (g === 'Lẻ') b.pct = pct; else (b.g ??= {})[g] = pct;
    done();
  };
  const tryR = (() => {
    if (!tr.trim()) return '';
    const q = parseQty(E, tr);
    if (q.err !== undefined) return q.err;
    let rule = '';
    const parts = gs.map((g) => { const pr = uP(g), s = smallCalc(E, q.qty, pr, g); if (s && !rule) rule = s.rule.replace('Giá lượng nhỏ · ', ''); return `${g} ${fmt(s ? s.total : up1000(q.qty * pr))}`; });
    return `${q.as ?? tr}${vk ? ' · loại ' + vnE(E, vk) : ''} = ${parts.join(' · ')}${rule ? ' · ' + rule : q.qty >= 1 ? ' · giá thường' : ''}`;
  })();

  return (
    <div className="mt-3 pt-2 border-t border-dashed border-line" data-testid="e-small">
      <h4 className="font-semibold text-[13px] mb-1">Lượng nhỏ <span className="text-[11.5px] text-muted font-normal">(gõ giá bằng tiền cho từng lượng · lượng giữa hai lượng nhanh tính theo giá lượng nhanh dưới, không đắt hơn lượng nhanh kế trên · làm tròn lên 1.000đ)</span></h4>
      {E.pour && E.variants && (() => {
        const a = E.variants.attrs[pourIx(E)];
        return <div className="alert mb-1.5 text-[12.5px]" data-testid="e-pour"><div><b>Đong lẻ (VAR-10)</b> · đong từ {a.label.toLowerCase()}:{' '}
          {a.values.map((v) => <label key={v} className="inline-flex items-center gap-1 mr-2"><input type="checkbox" checked={E.pour!.on.includes(v)}
            onChange={(e) => { E.pour!.on = e.target.checked ? [...E.pour!.on, v] : E.pour!.on.filter((x) => x !== v); up(); }} />{v}</label>)}
          <div className="text-[11.5px] text-muted">Bán lẻ trừ vào lon đang khui, hết thì tự khui lon mới. Giá / lít = giá loại ÷ dung tích.</div></div></div>;
      })()}
      <Seg id="e-sm" label="Lượng nhỏ" value={mode} onPick={setMode}
        opts={[['inh', `Theo nhóm${inh.from ? ' ' + inh.from : ''}: ${sum(E, inh.v)}`], ['own', 'Riêng hàng này'], ['off', 'Tắt']]} />
      {ks.length > 1 && bs.length > 0 && <label className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[12.5px]">Xem theo loại:
        <select id="sm-vk" className="fld !h-8 !w-auto max-w-full" value={vk ?? ''} onChange={(e) => setVk(e.target.value)}>{ks.map((k) => <option key={k} value={k}>{vnE(E, k)}</option>)}</select>
        <span className="text-[11.5px] text-muted">lượng nhanh chung mọi loại (lưu %) · gõ giá theo loại đang xem</span></label>}
      {bs.length > 0 && <div className="overflow-x-auto mt-1.5"><table className="pm" data-testid="sm-e">
        <thead><tr><th>Lượng</th>{gs.map((g) => <th key={g}>Giá {g}</th>)}{edit && <th />}</tr></thead>
        <tbody>
          {bs.map((b, i) => { const lo = lowOf(b); return <tr key={i + ':' + b.at} className={lo ? 'bg-danger/10' : ''} data-low={lo ? '' : undefined}>
            <td>{edit ? <input className="fld !w-24" id={'sm-e-at-' + i} aria-label={'Lượng nhanh ' + (i + 1)} defaultValue={qtyTxt(u, b.at)}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={(e) => { if (e.target.value !== qtyTxt(u, b.at)) setAt(i, e.target.value); }} /> : qtyTxt(u, b.at)}
              {lo && <div className="text-[11px] text-danger font-semibold whitespace-nowrap">dưới vốn: {fmt(aTot(b, uP(lo), lo))} &lt; {fmt(Math.round(b.at * cost!))}</div>}</td>
            {gs.map((g, j) => { const own = !j || b.g?.[g] != null, v = aTot(b, uP(g), g);
              return <td key={g}>{edit ? <NumInput money value={v} id={`sm-e-amt-${i}-${j}`} aria-label={`Giá ${g} lượng nhanh ${i + 1}`} className={`fld !w-24 text-right num ${own ? '' : 'text-muted'}`}
                title={j ? (own ? `Giá riêng cho nhóm ${g} (xoá ô = theo cùng % với giá lẻ)` : 'Tự tính cùng mức tăng như giá lẻ; gõ để đặt riêng') : 'Gõ giá tiền cho lượng này; máy quy ra % so với giá thường'}
                data-auto={own ? undefined : ''} onCommit={(x) => setAmt(i, g, x)} /> : <span className="num">{fmt(v)}</span>}</td>; })}
            {edit && <td><button className="btn ghost ib sm" aria-label={'Bỏ lượng nhanh ' + (i + 1)} onClick={() => { E.small!.splice(i, 1); up(); }}><X /></button></td>}
          </tr>; })}
          <tr className="bg-surface-2" data-testid="sm-fixed"><td><b>1 {u}</b> <span className="text-[11px] text-muted">giá thường{vk ? ` loại ${vnE(E, vk)}` : ''}</span></td>{gs.map((g) => <td key={g} className="num">{fmt(Math.round(uP(g)))}</td>)}{edit && <td />}</tr>
        </tbody></table></div>}
      {(() => { const n = cost ? bs.filter(lowOf).length : 0; return n > 0 && <div className="alert warn !block mt-1 text-[12.5px]" data-testid="sm-low">{n} mốc bán dưới vốn{vk ? ` (loại ${vnE(E, vk)})` : ''}: vốn {fmt(Math.round(cost!))}/{u}. Vẫn lưu được nếu cố ý.</div>; })()}
      {ks.length > 1 && bs.length > 0 && <div className="mt-1 rounded-lg border border-dashed border-line px-2 py-1 text-[12px] max-w-[640px] [overflow-wrap:anywhere]" data-testid="sm-all"><b>Mọi loại (giá Lẻ):</b>
        {bs.map((b) => <div key={b.at}>{qtyTxt(u, b.at)}: {(all ? ks : ks.slice(0, 6)).map((k) => `${vnE(E, k)} ${fmt(aTot(b, unitPr(E, 'Lẻ', k)))}`).join(' · ')}</div>)}
        {ks.length > 6 && <button type="button" className="btn ghost sm !h-6" onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `… xem hết (${ks.length})`}</button>}</div>}
      {edit && <div className="flex items-center gap-2 mt-1"><button className="btn sm" id="sm-e-add" disabled={E.small!.length >= 5} title={E.small!.length >= 5 ? 'Tối đa 5 lượng nhanh' : undefined}
        onClick={() => { const f = E.small![0]; E.small!.push({ at: f ? Math.round((f.at / 2) * 1000) / 1000 : 0.1, pct: f ? f.pct + 10 : 30 }); done(); }}>＋ Lượng nhanh</button>
        <span className="text-[11.5px] text-muted">Mỗi lượng nhanh là một nút trên POS · tối đa 5</span></div>}
      {mode === 'inh' && inh.v.length > 0 && <div className="text-[11.5px] text-muted mt-1">Giá tính từ % của nhóm {inh.from} (sửa ở Nhóm hàng). Muốn gõ giá riêng: chọn "Riêng hàng này".</div>}
      <div className="mt-1.5 max-w-[520px]"><label className="lbl" htmlFor="e-try">Thử: gõ một lượng</label>
        <input className="fld" id="e-try" placeholder="VD 0,3 lít · 150g · 3 tấc" value={tr} onChange={(e) => setTr(e.target.value)} />
        <div className="text-[11.5px] text-muted min-h-4" data-testid="e-try-r">{tryR}</div></div>
    </div>
  );
}

/* nhóm hàng: khai % so với giá thường (mỗi hàng một giá), kèm cột ví dụ ra tiền cho một hàng trong nhánh */
export function CatSmall({ c, par, ex, save }: { c: Category; par: string | null; ex: Product | undefined; save: (msg: string) => void }) {
  const own = c.cfg?.small, inh = par ? smInh(par) : { v: [], from: '' }, mode = !own ? 'inh' : own.length ? 'own' : 'off';
  const set = (v: string) => {
    c.cfg ??= {};
    if (v === 'inh') delete c.cfg.small; else if (v === 'off') c.cfg.small = [];
    else c.cfg.small = inh.v.length ? structuredClone(inh.v) : [{ at: 0.1, pct: 30 }, { at: 0.5, pct: 10 }];
    save('Lượng nhỏ: áp cho hàng trong nhánh (hàng đặt riêng giữ nguyên)');
  };
  const edit = (i: number, k: 'at' | 'pct', v: number | null) => {
    if (v == null || (k === 'pct' ? !(v >= 0) : !(v > 0 && v < 1))) { save(k === 'pct' ? '% tăng phải là số ≥ 0' : 'Lượng nhanh từ 0 đến dưới 1'); return; }
    own![i][k] = v; own!.sort((a, b) => a.at - b.at); save('');
  };
  return (
    <div className="mt-2" data-testid="c-small"><span className="lbl">Lượng nhỏ (% so với giá thường · kế thừa xuống nhóm con và hàng tính theo kg / lít / m)</span>
      <Seg id="c-sm" label="Lượng nhỏ của nhóm" value={mode} onPick={set}
        opts={[['inh', inh.from ? `Theo ${inh.from}: ${sum(null, inh.v)}` : 'Không có (theo cửa hàng)'], ['own', 'Riêng nhóm này'], ['off', 'Tắt cho nhánh này']]} />
      {mode === 'own' && <><div className="overflow-x-auto mt-1.5"><table className="pm" data-testid="sm-c">
        <thead><tr><th>Từ lượng (đơn vị gốc)</th><th>Tăng so giá thường</th>{ex && <th>VD {ex.name}{refK(ex) ? ' · loại ' + vnE(ex, refK(ex)!) : ''} ({fmt(Math.round(unitPr(ex, 'Lẻ')))}/{baseUnit(ex)})</th>}<th /></tr></thead>
        <tbody>{own!.map((b, i) => <tr key={i + ':' + b.at}>
          <td><NumInput value={b.at} id={'sm-c-at-' + i} aria-label={'Lượng nhanh ' + (i + 1)} className="fld !w-20 text-right num" onCommit={(v) => edit(i, 'at', v)} /></td>
          <td>+<NumInput value={Math.round(b.pct * 10) / 10} id={'sm-c-pct-' + i} aria-label={'Tăng % lượng nhanh ' + (i + 1)} className="fld !w-16 text-right num" onCommit={(v) => edit(i, 'pct', v)} />%</td>
          {ex && <td className="num">{qtyTxt(baseUnit(ex), b.at)} = {fmt(aTot(b, unitPr(ex, 'Lẻ')))}</td>}
          <td><button className="btn ghost ib sm" aria-label={'Bỏ lượng nhanh ' + (i + 1)} onClick={() => { own!.splice(i, 1); save(''); }}><X /></button></td></tr>)}</tbody></table></div>
        <button className="btn sm mt-1" id="sm-c-add" disabled={own!.length >= 5} onClick={() => { own!.push({ at: Math.min(0.9, (own!.at(-1)?.at ?? 0) + 0.2), pct: 10 }); save(''); }}>＋ Mốc</button>
        <span className="text-[11.5px] text-muted ml-2">Lượng theo đơn vị gốc: 0,1 = 100 g (kg) · 100 ml (lít) · 1 tấc (m)</span></>}
    </div>
  );
}

/* hàng ví dụ trong nhánh (đo được, không đặt riêng) cho cột VD của bảng nhóm */
export const exampleOf = (items: Product[]) => items.find((p) => measurable(p) && p.small == null);
