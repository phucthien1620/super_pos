/* UOM-16 bán lượng nhỏ trong Hàng hoá (duyệt 2026-10-10, wireframe hang-hoa.html smallHtml / catSmall):
   hồ sơ hàng = bảng Lượng | Giá Lẻ | giá từng nhóm (gõ tiền → % không làm tròn; nhóm tự tính cùng %, gõ = giá riêng, xoá = về tự tính), dòng cố định 1 đơn vị = giá thường;
   nhóm hàng = bảng % kèm ví dụ ra tiền. VAR-10: hàng sơn chọn cỡ lon đong lẻ. */
import { X } from 'lucide-react';
import { useState } from 'react';
import { gpMain, catOf, pGroups } from '../lib/items';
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
  if (p.small == null) { const i = smInh(p.cat); return i.v.length ? `theo nhóm · ${i.v.length} mốc` : '—'; }
  return p.small.length ? `riêng · ${p.small.length} mốc` : 'tắt';
}
/* giá một đơn vị gốc của nhóm g; hàng sơn: loại đong đầu tiên ÷ dung tích */
const pourIx = (p: Product) => p.variants!.attrs.findIndex((a) => a.key === p.pour!.key);
const pourVid = (p: Product) => Object.keys(p.variants?.stock ?? {}).find((k) => p.pour!.on.includes(k.split('-')[pourIx(p)])) ?? null;
function unitPr(p: Product, g: string) {
  if (!p.pour) return gpMain(p, g, null) ?? 0;
  const k = pourVid(p);
  return k ? (gpMain(p, g, k) ?? 0) / (p.pour.size[k.split('-')[pourIx(p)]] || 1) : 0;
}

export function SmallSec({ E, up, toast }: { E: Product; up: () => void; toast: (m: string) => void }) {
  const [tr, setTr] = useState('');
  if (!measurable(E)) return <p className="text-[11.5px] text-muted mt-2">Bán lượng nhỏ: chỉ hàng có ĐV gốc kg / lít / m, hoặc hàng sơn có cỡ lon đong lẻ (UOM-06, VAR-10).</p>;
  const inh = smInh(E.cat), mode = E.small == null ? 'inh' : E.small.length ? 'own' : 'off', bs = mode === 'own' ? E.small! : mode === 'inh' ? inh.v : [];
  const u = baseUnit(E), gs = ['Lẻ', ...pGroups(E)], edit = mode === 'own';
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
    const b = E.small![i], pr = unitPr(E, g);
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
    const parts = gs.map((g) => { const pr = unitPr(E, g), s = smallCalc(E, q.qty, pr, g); if (s && !rule) rule = s.rule.replace('Giá lượng nhỏ · ', ''); return `${g} ${fmt(s ? s.total : up1000(q.qty * pr))}`; });
    return `${q.as ?? tr} = ${parts.join(' · ')}${rule ? ' · ' + rule : q.qty >= 1 ? ' · giá thường' : ''}`;
  })();

  return (
    <div className="mt-3 pt-2 border-t border-dashed border-line" data-testid="e-small">
      <h4 className="font-semibold text-[13px] mb-1">Bán lượng nhỏ <span className="text-[11.5px] text-muted font-normal">(gõ giá bằng tiền cho từng lượng · lượng giữa hai mốc theo giá mốc dưới, không đắt hơn mốc kế trên · làm tròn lên 1.000đ)</span></h4>
      {E.pour && E.variants && (() => {
        const a = E.variants.attrs[pourIx(E)];
        return <div className="alert mb-1.5 text-[12.5px]" data-testid="e-pour"><div><b>Đong lẻ (VAR-10)</b> · đong từ {a.label.toLowerCase()}:{' '}
          {a.values.map((v) => <label key={v} className="inline-flex items-center gap-1 mr-2"><input type="checkbox" checked={E.pour!.on.includes(v)}
            onChange={(e) => { E.pour!.on = e.target.checked ? [...E.pour!.on, v] : E.pour!.on.filter((x) => x !== v); up(); }} />{v}</label>)}
          <div className="text-[11.5px] text-muted">Bán lẻ trừ vào lon đang khui, hết thì tự khui lon mới. Giá / lít = giá loại ÷ dung tích.</div></div></div>;
      })()}
      <Seg id="e-sm" label="Bán lượng nhỏ" value={mode} onPick={setMode}
        opts={[['inh', `Theo nhóm${inh.from ? ' ' + inh.from : ''}: ${sum(E, inh.v)}`], ['own', 'Riêng hàng này'], ['off', 'Tắt']]} />
      {bs.length > 0 && <div className="overflow-x-auto mt-1.5"><table className="pm" data-testid="sm-e">
        <thead><tr><th>Lượng</th>{gs.map((g) => <th key={g}>Giá {g}</th>)}{edit && <th />}</tr></thead>
        <tbody>
          {bs.map((b, i) => <tr key={i + ':' + b.at}>
            <td>{edit ? <input className="fld !w-24" id={'sm-e-at-' + i} aria-label={'Lượng mốc ' + (i + 1)} defaultValue={qtyTxt(u, b.at)}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={(e) => { if (e.target.value !== qtyTxt(u, b.at)) setAt(i, e.target.value); }} /> : qtyTxt(u, b.at)}</td>
            {gs.map((g, j) => { const own = !j || b.g?.[g] != null, v = aTot(b, unitPr(E, g), g);
              return <td key={g}>{edit ? <NumInput money value={v} id={`sm-e-amt-${i}-${j}`} aria-label={`Giá ${g} mốc ${i + 1}`} className={`fld !w-24 text-right num ${own ? '' : 'text-muted'}`}
                title={j ? (own ? `Giá riêng cho nhóm ${g} (xoá ô = theo cùng % với giá lẻ)` : 'Tự tính cùng mức tăng như giá lẻ; gõ để đặt riêng') : 'Gõ giá tiền cho lượng này; máy quy ra % so với giá thường'}
                data-auto={own ? undefined : ''} onCommit={(x) => setAmt(i, g, x)} /> : <span className="num">{fmt(v)}</span>}</td>; })}
            {edit && <td><button className="btn ghost ib sm" aria-label={'Bỏ mốc ' + (i + 1)} onClick={() => { E.small!.splice(i, 1); up(); }}><X /></button></td>}
          </tr>)}
          <tr className="bg-surface-2" data-testid="sm-fixed"><td><b>1 {u}</b> <span className="text-[11px] text-muted">giá thường</span></td>{gs.map((g) => <td key={g} className="num">{fmt(Math.round(unitPr(E, g)))}</td>)}{edit && <td />}</tr>
        </tbody></table></div>}
      {edit && <div className="flex items-center gap-2 mt-1"><button className="btn sm" id="sm-e-add" disabled={E.small!.length >= 5} title={E.small!.length >= 5 ? 'Tối đa 5 mốc' : undefined}
        onClick={() => { const f = E.small![0]; E.small!.push({ at: f ? Math.round((f.at / 2) * 1000) / 1000 : 0.1, pct: f ? f.pct + 10 : 30 }); done(); }}>＋ Mốc</button>
        <span className="text-[11.5px] text-muted">Mỗi mốc là một nút lượng nhanh trên POS · tối đa 5</span></div>}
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
    save('Bán lượng nhỏ: áp cho hàng trong nhánh (hàng đặt riêng giữ nguyên)');
  };
  const edit = (i: number, k: 'at' | 'pct', v: number | null) => {
    if (v == null || (k === 'pct' ? !(v >= 0) : !(v > 0 && v < 1))) { save(k === 'pct' ? '% tăng phải là số ≥ 0' : 'Lượng mốc từ 0 đến dưới 1'); return; }
    own![i][k] = v; own!.sort((a, b) => a.at - b.at); save('');
  };
  return (
    <div className="mt-2" data-testid="c-small"><span className="lbl">Bán lượng nhỏ (% so với giá thường · kế thừa xuống nhóm con và hàng tính theo kg / lít / m)</span>
      <Seg id="c-sm" label="Bán lượng nhỏ của nhóm" value={mode} onPick={set}
        opts={[['inh', inh.from ? `Theo ${inh.from}: ${sum(null, inh.v)}` : 'Không có (theo cửa hàng)'], ['own', 'Riêng nhóm này'], ['off', 'Tắt cho nhánh này']]} />
      {mode === 'own' && <><div className="overflow-x-auto mt-1.5"><table className="pm" data-testid="sm-c">
        <thead><tr><th>Từ lượng (đơn vị gốc)</th><th>Tăng so giá thường</th>{ex && <th>VD {ex.name}</th>}<th /></tr></thead>
        <tbody>{own!.map((b, i) => <tr key={i + ':' + b.at}>
          <td><NumInput value={b.at} id={'sm-c-at-' + i} aria-label={'Lượng mốc ' + (i + 1)} className="fld !w-20 text-right num" onCommit={(v) => edit(i, 'at', v)} /></td>
          <td>+<NumInput value={Math.round(b.pct * 10) / 10} id={'sm-c-pct-' + i} aria-label={'Tăng % mốc ' + (i + 1)} className="fld !w-16 text-right num" onCommit={(v) => edit(i, 'pct', v)} />%</td>
          {ex && <td className="num">{qtyTxt(baseUnit(ex), b.at)} = {fmt(aTot(b, unitPr(ex, 'Lẻ')))}</td>}
          <td><button className="btn ghost ib sm" aria-label={'Bỏ mốc ' + (i + 1)} onClick={() => { own!.splice(i, 1); save(''); }}><X /></button></td></tr>)}</tbody></table></div>
        <button className="btn sm mt-1" id="sm-c-add" disabled={own!.length >= 5} onClick={() => { own!.push({ at: Math.min(0.9, (own!.at(-1)?.at ?? 0) + 0.2), pct: 10 }); save(''); }}>＋ Mốc</button>
        <span className="text-[11.5px] text-muted ml-2">Lượng theo đơn vị gốc: 0,1 = 100 g (kg) · 100 ml (lít) · 1 tấc (m)</span></>}
    </div>
  );
}

/* hàng ví dụ trong nhánh (đo được, không đặt riêng) cho cột VD của bảng nhóm */
export const exampleOf = (items: Product[]) => items.find((p) => measurable(p) && p.small == null);
