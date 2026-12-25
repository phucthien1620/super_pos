/* Khai loại gộp (DUYỆT WIREFRAME Hàng hoá · Khai loại gộp, docs/wireframes/hang-hoa-ho-so-v4.html rKhai):
   dòng thuộc tính "›" · mỗi giá trị thuộc tính 1 = một nhánh, gõ thuộc tính 2 của riêng nhánh · thuộc tính 3 dùng chung mọi nhánh hoặc khai theo nhánh (G-1)
   · v2 (DUYỆT WIREFRAME Hàng hoá · Khai loại gộp v2): gợi ý một hàng chip (giá trị hàng này đã dùng đứng đầu, in đậm) · bỏ Ma trận
   · Xổ tất cả nhánh (Alt+X) · Chép nhánh… (cha / con sang nhiều nhánh). Loại = đúng tổ hợp đã khai (khoá V.stock), không tự sinh mọi tổ hợp. */
import { useState, type KeyboardEvent } from 'react';
import { attrDefs } from '../data/mock';
import { def, defOf, inherit, nat, parseVals, presetOf, uniq, usage, vkeys, vnE } from '../lib/items';
import { norm } from '../lib/search';
import type { KRow, Product } from '../lib/types';
import { vparts } from '../lib/variant';
import { codeClash } from '../lib/codes';
import { lab } from '../lib/attr';
import { NewAttr } from './ItemTabs';
import { Combo } from '../ui/Combo';
import { Modal, K } from '../ui/Modal';
import { HelpBtn } from '../ui/Help';
import { kNums } from '../lib/khung';
import { usePref } from './PriceBlock';

export const MAX_ATTRS = 3;
/* G-1: hàng đang "khai theo nhánh" = các nhánh có bộ thuộc tính 3 khác nhau */
export function m3Of(E: Product): 'chung' | 'nhanh' {
  const A = E.variants?.attrs ?? []; if (A.length !== 3 || A[2].kind === 'so') return 'chung';
  const by: Record<string, string[]> = {};
  for (const k of vkeys(E)) { const p = vparts(k); (by[p[0] + '|' + p[1]] ??= []).push(p[2]); }
  return new Set(Object.values(by).map((x) => nat(x).join(','))).size > 1 ? 'nhanh' : 'chung';
}
const chip = 'inline-flex items-center rounded-full border text-[12px]';

export function Khai({ E, up, toast }: { E: Product; up: () => void; toast: (t: string) => void }) {
  const V = E.variants!, A = V.attrs, all = vkeys(E);
  const [m3, setM3] = useState(() => m3Of(E)), [pend, setPend] = useState<string[]>([]), [o3, setO3] = useState<string | null>(null);
  const [sug, setSug] = useState<string | null>(null), [sgAll, setSgAll] = useState(false), [tx, setTx] = useState<Record<string, string>>({});
  const [na, setNa] = useState<false | { name?: string; edit?: number }>(false), /* O-4: thuộc tính mới (tên đang gõ) · ✎ sửa thuộc tính thứ i */ [cpOn, setCpOn] = useState(false), [ex, setEx] = usePref<'0' | '1'>('spos.k.all', '0');
  const a3 = A.length === 3 && A[2].kind !== 'so', br3 = a3 && m3 === 'nhanh', xall = a3 && ex === '1', so3 = A.length === 3 && A[2].kind === 'so', kr = so3 ? A[2].kh?.rows ?? [] : [];
  const P = (k: string) => vparts(k);
  const brOf = (v: string) => nat(uniq([...all.filter((k) => P(k)[0] === v).map((k) => P(k)[1]), ...pend.filter((b) => b.split('|')[0] === v).map((b) => b.split('|')[1]), ...kr.filter((r) => r.b.split('|')[0] === v).map((r) => r.b.split('|')[1])]));
  const b3Of = (v: string, x: string) => nat(uniq(all.filter((k) => { const p = P(k); return p[0] === v && p[1] === x; }).map((k) => P(k)[2])));
  const tails = (from: number) => A.slice(from).reduce<string[][]>((acc, a) => acc.flatMap((p) => a.values.map((x) => [...p, x])), [[]]);
  const mk = (p: string[]) => { const k = p.join('-'); if (V.stock[k] !== undefined) return 0; V.stock[k] = 0; return 1; };
  const drop = (k: string) => { delete V.stock[k]; delete V.price[k]; delete V.ov?.[k]; delete V.min?.[k]; delete V.cost?.[k]; };
  const gone = (hit: string[], what: string) => {
    const st = hit.filter((k) => (V.stock[k] ?? 0) > 0);
    if (st.length) { toast(`${what}: ${st.length} loại còn tồn (${st.slice(0, 3).map((k) => vnE(E, k)).join(', ')}), không bỏ được. Dùng Tách ra hàng riêng hoặc ngừng bán`); return false; }
    hit.forEach(drop); return true;
  };
  const rekey = (fn: (p: string[]) => string[] | null) => {
    const re = <T,>(o?: Record<string, T>) => o && Object.fromEntries(Object.entries(o).flatMap(([k, v]) => { const n = fn(P(k)); return n ? [[n.join('-'), v]] : []; }));
    V.price = re(V.price)!; V.stock = re(V.stock)!; V.cost = re(V.cost); V.min = re(V.min); V.ov = re(V.ov); V.no = re(V.no);
    E.bars = E.bars?.flatMap((b) => { if (!b.k) return [b]; const n = fn(P(b.k)); return n ? [{ ...b, k: n.join('-') }] : []; }); /* H8: mã vạch theo loại */
  };
  /* gõ giá trị thuộc tính i: thêm vào thuộc tính của hàng (+ danh mục dùng chung nếu mới); trả các giá trị đã gõ */
  const addDef = (i: number, text: string): string[] | null => {
    const a = A[i], d = defOf(a), r = parseVals(d, text);
    if (!r.vals.length) { toast(r.range ? `Danh mục ${d.label} không có giá trị nào từ ${r.range[0]} đến ${r.range[1]}` : `Gõ giá trị ${d.label}, VD 21 27 · 16-90`); return null; }
    const neu = r.range ? [] : r.vals.filter((v) => !d.values.includes(v));
    { const cl = codeClash(d, neu), hit = Object.keys(cl).filter((c) => cl[c].some((v) => neu.includes(v))); /* Lát 0: giá trị mới trùng mã trong SKU → chặn */
      if (hit.length) { toast(`Trùng mã trong SKU: ${hit.map((c) => cl[c].join(' và ') + ' cùng mã ' + c).join(' · ')}. Đặt mã khác ở tab Thuộc tính dùng chung trước`); return null; } }
    if (neu.length) d.values = nat([...d.values, ...neu]);
    const add = r.vals.filter((v) => !a.values.includes(v));
    if (add.length && !a.values.length && all.length) rekey((p) => { const n = [...p]; n.splice(i, 0, add[0]); return n; }); /* thuộc tính mới: giá trị đầu gắn vào các loại đang có */
    if (add.length) a.values = nat([...a.values, ...add]);
    return r.vals;
  };
  const addV1 = (text: string) => {
    const vs = addDef(0, text); if (!vs) return false;
    if (A.length === 1) { const n = vs.reduce((s, v) => s + mk([v]), 0); up(); toast(n ? `Thêm ${n} loại ${vs.map((v) => lab(A[0], v)).join(', ')}` : 'Các giá trị này hàng đã có'); return true; }
    up(); toast(`${vs.map((v) => lab(A[0], v)).join(', ')}: gõ ${A[1].label} của từng nhánh`); return true;
  };
  const addV2 = (v: string, text: string) => {
    if (A.length > 2 && !br3 && !so3 && A.slice(2).some((a) => !a.values.length)) { toast(`Gõ giá trị ${A.slice(2).find((a) => !a.values.length)!.label} trước (dùng chung mọi nhánh)`); return false; }
    const xs = addDef(1, text); if (!xs) return false;
    if (so3) { /* thuộc tính 3 kiểu Số: nhánh mới = một dòng dải trống ở Khung & giá */
      const kh = (A[2].kh ??= { rnd: 500, rows: [] }), nb = xs.filter((x) => !kh.rows.some((r) => r.b === v + '|' + x) && !b3Of(v, x).length);
      kh.rows.push(...nb.map((x) => ({ b: v + '|' + x, f: 0, t: 0, how: 'soi' as const, amt: 0 }))); up(); toast(`${lab(A[0], v)}: thêm ${xs.map((x) => lab(A[1], x)).join(', ')} · gõ dải số ở Khung & giá`); return true;
    }
    if (br3) { const nb = xs.filter((x) => !b3Of(v, x).length).map((x) => v + '|' + x); setPend(uniq([...pend, ...nb])); if (nb.length) setO3(nb[0]); up(); toast(`${lab(A[0], v)}: thêm ${xs.map((x) => lab(A[1], x)).join(', ')} · gõ ${A[2].label} của nhánh`); return true; }
    let n = 0; for (const x of xs) for (const t of tails(2)) n += mk([v, x, ...t]);
    up(); toast(`${lab(A[0], v)}: thêm ${n} loại (${xs.map((x) => lab(A[1], x)).join(', ')})`); return true;
  };
  const addV3 = (v: string, x: string, text: string) => {
    const ys = addDef(2, text); if (!ys) return false;
    const n = ys.reduce((s, y) => s + mk([v, x, y]), 0); setPend(pend.filter((b) => b !== v + '|' + x));
    up(); toast(`${lab(A[0], v)} · ${lab(A[1], x)}: thêm ${n} loại${toNh()}`); return true;
  };
  /* V2-2: đang "dùng chung" mà sửa riêng một nhánh con → tự chuyển "khai theo nhánh" */
  const toNh = () => { if (!a3 || m3 === 'nhanh') return ''; setM3('nhanh'); return ' · đã chuyển sang "khai theo nhánh"'; };
  /* thuộc tính 3 dùng chung: giá trị mới sinh loại ở mọi nhánh đã khai (tổ hợp không có: Xổ tất cả nhánh rồi ✕ chip con) */
  const addV3c = (text: string) => {
    const ys = addDef(2, text); if (!ys) return false;
    const brs = uniq(vkeys(E).map((k) => P(k).slice(0, 2).join('|')));
    let n = 0; for (const b of brs) for (const y of ys) for (const t of tails(3)) n += mk([...b.split('|'), y, ...t]);
    up(); toast(`${A[2].label} ${ys.map((y) => lab(A[2], y)).join(', ')}: thêm ${n} loại ở ${brs.length} nhánh`); return true;
  };
  const delVal = (i: number, v: string) => {
    const a = A[i], hit = all.filter((k) => P(k)[i] === v);
    if (a.values.length === 1 && A.length === 1) { toast('Giá trị cuối cùng: bỏ tick "Hàng có nhiều loại" để rã'); return; }
    if (!gone(hit, `Không xoá được ${lab(a, v)}`)) return;
    a.values = a.values.filter((y) => y !== v); if (!a.values.length) A.splice(i, 1);
    const so = A[A.length - 1]; if (so?.kh && i < A.length - 1) so.kh.rows = so.kh.rows.filter((r) => r.b.split('|')[i] !== v); /* T-3: bỏ giá trị → bỏ dải của nhánh đó */
    setPend(pend.filter((b) => b.split('|')[i] !== v)); up(); toast(`Đã bỏ ${lab(a, v)} (${hit.length} loại, chưa lưu)`);
  };
  const delV2 = (v: string, x: string) => {
    const hit = all.filter((k) => { const p = P(k); return p[0] === v && p[1] === x; });
    if (!gone(hit, `${lab(A[0], v)} · ${lab(A[1], x)}`)) return;
    if (so3 && A[2].kh) A[2].kh.rows = A[2].kh.rows.filter((r) => r.b !== v + '|' + x);
    setPend(pend.filter((b) => b !== v + '|' + x)); up(); toast(`Đã bỏ ${hit.length} loại ${lab(A[0], v)} · ${lab(A[1], x)} (chưa lưu)`);
  };
  const delV3 = (v: string, x: string, y: string) => {
    const hit = all.filter((k) => { const p = P(k); return p[0] === v && p[1] === x && p[2] === y; });
    if (!gone(hit, `${lab(A[0], v)} · ${lab(A[1], x)} · ${lab(A[2], y)}`)) return;
    if (b3Of(v, x).length === hit.length) setPend(uniq([...pend, v + '|' + x])); /* nhánh hết thuộc tính 3: giữ chip để gõ lại */
    up(); toast(`Đã bỏ ${lab(A[2], y)} của ${lab(A[0], v)} · ${lab(A[1], x)} (chưa lưu)${toNh()}`);
  };
  /* Chép từ ▾: chép mọi loại của nhánh nguồn (thuộc tính 2, và 3 nếu có) sang nhánh này rồi sửa chỗ khác */
  const cpB = (v: string, from: string) => {
    if (!from) return; let n = 0; for (const k of all) { const p = P(k); if (p[0] === from) n += mk([v, ...p.slice(1)]); }
    up(); toast(`Đã chép ${brOf(from).length} ${A[1].label} từ ${lab(A[0], from)} sang ${lab(A[0], v)} (${n} loại) · sửa nếu khác`);
  };
  const cp3 = (v: string, x: string, from: string) => {
    if (!from) return; const [fv, fx] = from.split('|'); let n = 0;
    for (const k of all) { const p = P(k); if (p[0] === fv && p[1] === fx) n += mk([v, x, ...p.slice(2)]); }
    setPend(pend.filter((b) => b !== v + '|' + x)); up(); toast(`Đã chép ${A[2].label} từ ${lab(A[0], fv)} · ${lab(A[1], fx)} sang ${lab(A[0], v)} · ${lab(A[1], x)} (${n} loại)${toNh()}`);
  };
  const delAttr = (i: number) => {
    const a = A[i];
    if (a.values.length > 1) { toast(`Thuộc tính ${a.label} còn ${a.values.length} giá trị: xoá bớt giá trị trước (còn 1 thì xoá được, các loại giữ nguyên)`); return; }
    if (A.length === 1) { toast('Thuộc tính cuối cùng: bỏ tick "Hàng có nhiều loại" để rã'); return; }
    if (Object.values(V.stock).some((s) => s > 0)) { toast('Còn loại có tồn: đổi tên loại làm qua Gộp mã (BOM-01)'); return; }
    rekey((p) => { const n = [...p]; n.splice(i, 1); return n; }); A.splice(i, 1); setPend([]); up(); toast(`Đã xoá thuộc tính ${a.label}`);
  };
  const addAttr = (key: string) => {
    if (!key) return; const d = def(key)!;
    if (A.some((a) => a.key === key)) { toast('Đã có thuộc tính ' + d.label); return; }
    if (all.length && Object.values(V.stock).some((s) => s > 0)) { toast('Còn loại có tồn: thêm thuộc tính làm qua Gộp mã (BOM-01)'); return; }
    A.push({ key, label: d.label, pre: d.pre, suf: d.suf, sp: d.sp, kind: d.kind, codes: d.codes, values: [] }); up();
    const n = A.length - 1; setTimeout(() => document.getElementById(n === 0 ? 'v1-add' : n === 1 ? 'v2-add-0' : 'v3c-add')?.focus());
    toast('Gõ giá trị đầu tiên của ' + d.label);
  };
  const setMode = (m: 'chung' | 'nhanh') => {
    setM3(m); setO3(null); setPend([]);
    toast(m === 'nhanh' ? `${A[2].label}: khai theo nhánh · bấm chip ${A[1].label} để gõ ${A[2].label} của riêng nhánh` : `${A[2].label}: dùng chung mọi nhánh · giá trị mới sinh loại ở mọi nhánh`);
  };

  /* ô gõ + gợi ý: mở khi bấm / gõ / ↓ (không mở khi Tab tới) · ↓ vào gợi ý, ←→ đi giữa gợi ý, Enter chọn, Esc đóng */
  const openS = (id: string) => { if (sug !== id) { setSug(id); setSgAll(false); } };
  const inp = (id: string, ph: string, label: string, add: (s: string) => boolean, w = '!w-36') => <input className={`fld !h-7 ${w}`} id={id} placeholder={ph} aria-label={label} autoComplete="off"
    value={tx[id] ?? ''} onClick={() => openS(id)} onChange={(e) => { setTx({ ...tx, [id]: e.target.value }); openS(id); }}
    onPaste={(e) => { const t = e.clipboardData.getData('text'); if (/[\n\t;]/.test(t)) { e.preventDefault(); if (add(t.replace(/[\n\t;]+/g, ' '))) setTx({ ...tx, [id]: '' }); } }}
    onKeyDown={(e) => {
      if (e.key === 'Enter') { e.preventDefault(); if ((tx[id] ?? '').trim() && add(tx[id])) setTx({ ...tx, [id]: '' }); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); openS(id); setTimeout(() => document.querySelector<HTMLElement>(`[data-sug="${id}"]`)?.focus()); }
      else if (e.key === 'Escape' && sug === id) { e.preventDefault(); e.stopPropagation(); setSug(null); }
    }} />;
  const sKey = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setSug(null); document.getElementById(id)?.focus(); return; }
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const l = [...document.querySelectorAll<HTMLElement>(`[data-sug="${id}"]`)], n = l[l.indexOf(e.currentTarget) + (e.key === 'ArrowRight' ? 1 : -1)];
    if (n) { e.preventDefault(); n.focus(); }
  };
  /* V2-1: một hàng chip, không nhãn — giá trị hàng này đã dùng ở nhánh khác đứng đầu (in đậm), rồi danh mục dùng chung; lọc theo chữ đang gõ; 8 chip + Xem tất cả */
  const sugBox = (id: string, i: number, have: string[], own: string[], add: (s: string) => boolean) => {
    if (sug !== id) return null;
    const a = A[i], f = norm(tx[id] ?? '').trim(), hit = (v: string) => !f || norm(lab(a, v)).includes(f) || norm(v).includes(f);
    const o = own.filter((v) => !have.includes(v) && hit(v)), L = [...o, ...defOf(a).values.filter((v) => !have.includes(v) && !own.includes(v) && hit(v))], cs = sgAll ? L : L.slice(0, Math.max(8, o.length));
    return <div className="basis-full flex flex-wrap items-center gap-1 text-[12px] ml-2 my-0.5" data-testid="sug">
      {!L.length ? <span className="text-muted">{f ? 'Không có trong danh mục: Enter để thêm giá trị mới' : 'Đã dùng hết gợi ý · gõ giá trị mới rồi Enter'}</span> : <>
        {cs.map((v, n) => <button key={v} type="button" className={`rounded-full border border-dashed border-line px-2 py-0.5 cursor-pointer ${o.includes(v) ? 'font-bold own' : ''}`} id={'sg-' + n} data-sug={id}
          onMouseDown={(e) => e.preventDefault()} onKeyDown={(e) => sKey(e, id)} onClick={() => { if (add(v)) setTx({ ...tx, [id]: '' }); document.getElementById(id)?.focus(); }}>+{lab(a, v)}</button>)}
        {cs.length < L.length && <button type="button" className="btn sm ghost" id="sg-all" onMouseDown={(e) => e.preventDefault()} onClick={() => setSgAll(true)}>Xem tất cả {L.length}</button>}
        <span className="text-muted">{o.length ? 'đậm = hàng này đã dùng · ' : ''}↓ chọn · Esc đóng</span></>}</div>;
  };
  const x = (label: string, fn: () => void, id?: string) => <button type="button" className="pr-1.5 text-[10.5px] cursor-pointer" id={id} aria-label={label} onClick={fn}>✕</button>;

  const d0 = A[0] && defOf(A[0]);
  return <section className="border border-line rounded-lg p-2 mb-2" data-help="khai" data-testid="khai">
    <h3 className="flex flex-wrap items-center gap-1.5 text-[13.5px] font-bold mb-1">Khai loại <HelpBtn id="khai" /><span className="flex-1" />
      {A.length >= 2 && A[1].kind !== 'so' && all.length + pend.length + kr.length > 0 && <button className="btn sm font-normal" id="k-cp" onClick={() => setCpOn(true)}>Chép nhánh…</button>}
      {a3 && <button className="btn sm font-normal" id="k-all" data-k="x" aria-expanded={xall} onClick={() => setEx(xall ? '0' : '1')}>{xall ? 'Thu gọn ▴' : 'Xổ tất cả nhánh ▾'}</button>}
      <span className="text-[12px] font-normal" data-testid="br-n">Có <b>{all.length}</b> loại</span></h3>
    <div className="flex flex-wrap items-center gap-1" data-testid="k-attrs"><span className="text-[12px] text-muted">Thuộc tính:</span>
      {A.map((a, i) => <span key={a.key ?? i} className="contents">{i > 0 && <span aria-hidden="true">›</span>}
        <span className={`${chip} border-2 border-fg font-medium`}><span className="pl-2 pr-1 py-0.5" id={'at-' + i}>{a.label}{a.kind === 'so' ? ' · Số' : ''}{i > 2 ? ' (4)' : ''}</span>
          {a.key && def(a.key) && <button className="px-1 cursor-pointer" data-testid="a-ed" aria-label={'Sửa thuộc tính ' + a.label} title="Sửa tiền tố, hậu tố, tên gọi khác… ngay tại đây (áp cho mọi hàng dùng thuộc tính này)" onClick={() => setNa({ edit: i })}>✎</button>}{x('Xoá thuộc tính ' + a.label, () => delAttr(i))}</span></span>)}
      {A.length < MAX_ATTRS ? <><Combo id="a-new" label="Thêm thuộc tính" type="attr" ph="+ thuộc tính · Alt+A" wrap="w-44" value="" items={() => attrDefs.filter((d) => !d.arch && !A.some((a) => a.key === d.key)).map((d) => ({ v: d.key, t: d.label, s: d.kind === 'so' ? 'kiểu Số' : d.values.length + ' giá trị' }))} onPick={(v) => (def(v) ? addAttr(v) : setNa({ name: v }))} create />
        <button className="btn sm" data-testid="e-newattr" title="Tạo thuộc tính dùng chung mới rồi gắn vào hàng này" onClick={() => setNa({})}>＋ Thuộc tính mới</button></>
        : <span className="text-[11.5px] text-muted" data-testid="a-max" title={`POS, Excel, tem chỉ có ${MAX_ATTRS} cột thuộc tính`}>(đủ {MAX_ATTRS})</span>}
    </div>
    {A.length > MAX_ATTRS && <div className="alert warn my-1 text-[12.5px]" data-testid="a-4">Hàng cũ <b>{A.length} thuộc tính</b>: giữ nguyên; {A.slice(MAX_ATTRS).map((a) => a.label).join(', ')} là chip lọc ở bảng loại. Nên gộp 2 thuộc tính phụ.</div>}
    {na && na.edit == null && <NewAttr attach toast={toast} name0={na.name} onClose={() => setNa(false)} onDone={(k) => { setNa(false); addAttr(k); }} />}
    {na && na.edit != null && A[na.edit] && <NewAttr toast={toast} edit={def(A[na.edit].key)!} onClose={() => setNa(false)}
      onDone={(k) => { const d = def(k)!, a = A[na.edit!]; Object.assign(a, { label: d.label, pre: d.pre, suf: d.suf, sp: d.sp, kind: d.kind, codes: d.codes }); setNa(false); up(); }} />}
    {!A.length && (() => { /* (D4) chưa có thuộc tính: gợi ý bộ mẫu của nhóm hàng rồi thuộc tính hay dùng nhất */
      const ps = presetOf(inherit(E.cat, 'pre').v);
      const top = attrDefs.filter((d) => !d.arch && d.key !== ps?.d.key).map((d) => ({ d, n: usage(d.key).length })).sort((a, b) => b.n - a.n).slice(0, 5);
      return <div className="flex flex-wrap items-center gap-1 mt-1.5 text-[12px]" data-testid="v-guide"><span className="text-muted">Chọn thuộc tính (cỡ, màu…) rồi gõ giá trị có bán:</span>
        {ps && <button className="rounded-full border border-dashed border-line px-2 py-0.5 cursor-pointer" id="sa-pre" title={ps.x.vals.map((v) => lab(ps.d, v)).join(' ')} onClick={() => { addAttr(ps.d.key); addV1(ps.x.vals.join(' ')); }}>+{ps.d.label} · bộ mẫu {ps.x.n}</button>}
        {top.map(({ d }, n) => <button key={d.key} className="rounded-full border border-dashed border-line px-2 py-0.5 cursor-pointer" id={'sa-' + n} onClick={() => addAttr(d.key)}>+{d.label}</button>)}</div>;
    })()}
    {a3 && <div className="flex flex-wrap items-center gap-1 mt-1 text-[12px]" data-testid="m3" role="radiogroup" aria-label={A[2].label + ' khai thế nào'}>{A[2].label}:
      <label className="inline-flex items-center gap-1"><input type="radio" name="m3" id="m3-chung" checked={m3 === 'chung'} onChange={() => setMode('chung')} /> dùng chung mọi nhánh</label>
      <label className="inline-flex items-center gap-1"><input type="radio" name="m3" id="m3-nhanh" checked={m3 === 'nhanh'} onChange={() => setMode('nhanh')} /> khai theo nhánh</label>
      {m3 === 'chung' && <>{nat(A[2].values).map((y) => <span key={y} className={`${chip} border-line`}><span className="pl-2 pr-1 py-0.5">{lab(A[2], y)}</span>{x('Xoá giá trị ' + lab(A[2], y), () => delVal(2, y))}</span>)}
        {inp('v3c-add', `+ ${A[2].label}…`, `Thêm ${A[2].label} dùng chung`, addV3c)}{sugBox('v3c-add', 2, A[2].values, [], addV3c)}</>}</div>}
    {so3 && <div className="text-[12px] text-muted mt-1" data-testid="br-so">{A[2].label} kiểu Số: dải số của từng nhánh khai ở Khung &amp; giá.</div>}
    {A.length >= 2 && A[1].kind !== 'so' && nat(A[0].values).map((v, i) => { /* người dùng 2026-11-28: giá trị cũ / nhập file cũng hiện theo thứ tự tự nhiên */
      const xs = brOf(v), id = 'v2-add-' + i, nk = all.filter((k) => P(k)[0] === v).length;
      return <div key={v} data-testid="br-row"><div className="flex flex-wrap items-center gap-1 border-t border-line py-1">
        <span className={`${chip} border-transparent font-bold min-w-[64px]`}><button type="button" className="pl-1.5 pr-1 py-0.5 cursor-pointer" id={'v1-' + i} title={`Gõ ${A[1].label} của ${lab(A[0], v)}`} onClick={() => document.getElementById(id)?.focus()}>{lab(A[0], v)}</button>
          {x('Xoá giá trị ' + lab(A[0], v), () => delVal(0, v))}</span>
        {xs.map((y, j) => { const on = o3 === v + '|' + y; return <span key={y} className={`${chip} ${on ? 'sel-on' : 'border-line'}`}>
          {br3 ? <button type="button" className="pl-2 pr-1 py-0.5 cursor-pointer" id={`b3-${i}-${j}`} aria-expanded={on} title={`Khai ${A[2].label} của nhánh này`} onClick={() => { setO3(on ? null : v + '|' + y); setTimeout(() => document.getElementById('v3-add')?.focus()); }}>{lab(A[1], y)} <span className="opacity-70">({b3Of(v, y).length})</span> {on ? '▾' : '▸'}</button>
            : <span className="pl-2 pr-1 py-0.5">{lab(A[1], y)}</span>}
          {x(`Bỏ ${lab(A[1], y)} của ${lab(A[0], v)}`, () => delV2(v, y))}</span>; })}
        {inp(id, `+ ${A[1].label}…`, `${A[1].label} của ${lab(A[0], v)}`, (s) => addV2(v, s), '!w-32')}
        {A[0].values.length > 1 && <select className="fld !h-7 !w-auto" id={'v2-cp-' + i} aria-label={`Chép ${A[1].label} từ nhánh khác vào ${lab(A[0], v)}`} value="" onChange={(e) => cpB(v, e.target.value)}>
          <option value="">Chép từ ▾</option>{A[0].values.filter((y) => y !== v && brOf(y).length).map((y) => <option key={y} value={y}>{lab(A[0], y)} ({brOf(y).length})</option>)}</select>}
        <span className="text-[11.5px] text-muted" data-testid="br-sum">{so3 ? xs.map((y) => { const ns = kNums(kr, v + '|' + y); return `${y}: ${ns.length ? `${ns[0]}–${ns[ns.length - 1]} (${ns.length} số)` : 'chưa có khung số'}`; }).join(' · ') || 'chưa khai' : nk ? `${nk} loại` : 'chưa khai'}</span>
        {sugBox(id, 1, xs, A[1].values, (s) => addV2(v, s))}</div>
        {(xall || br3) && xs.filter((y) => xall || o3 === v + '|' + y).map((y) => { const l3 = b3Of(v, y), src = uniq(all.map((k) => P(k).slice(0, 2).join('|'))).filter((b) => b !== v + '|' + y), j = xs.indexOf(y), sid = xall ? `v3-add-${i}-${j}` : 'v3-add';
          return <div key={y} className="flex flex-wrap items-center gap-1 ml-6 pl-2 border-l-2 border-line pb-1" data-testid="br3-row"><span className="text-[11.5px] text-muted">└ {lab(A[1], y)} <b>({l3.length})</b></span>
            {l3.map((z) => <span key={z} className={`${chip} border-line`}><span className="pl-2 pr-1 py-0.5">{lab(A[2], z)}</span>{x(`Bỏ ${lab(A[2], z)} của ${lab(A[0], v)} · ${lab(A[1], y)}`, () => delV3(v, y, z))}</span>)}
            {inp(sid, `+ ${A[2].label}…`, `${A[2].label} của ${lab(A[0], v)} · ${lab(A[1], y)}`, (s) => addV3(v, y, s), '!w-32')}
            {src.length > 0 && <select className="fld !h-7 !w-auto" id={xall ? `v3-cp-${i}-${j}` : 'v3-cp'} aria-label={`Chép ${A[2].label} từ nhánh khác`} value="" onChange={(e) => cp3(v, y, e.target.value)}>
              <option value="">Chép từ ▾</option>{src.map((b) => { const [p, q] = b.split('|'); return <option key={b} value={b}>{lab(A[0], p)} · {lab(A[1], q)} ({b3Of(p, q).length})</option>; })}</select>}
            {sugBox(sid, 2, l3, A[2].values, (s) => addV3(v, y, s))}</div>; })}
      </div>;
    })}
    {A.length >= 2 && A[1].kind === 'so' && <div className="text-[12px] text-muted mt-1" data-testid="br-so">{A[1].label} kiểu Số: dải số của từng nhánh khai ở Khung &amp; giá.</div>}
    {A.length === 1 && <div className="flex flex-wrap items-center gap-1 mt-1" data-testid="v1-vals">{nat(A[0].values).map((v, j) => <span key={v} className={`${chip} border-line`}><span className="pl-2 pr-1 py-0.5" id={'v1-' + j}>{lab(A[0], v)}</span>{x('Xoá giá trị ' + lab(A[0], v), () => delVal(0, v))}</span>)}</div>}
    {A.length > 0 && <div className="flex flex-wrap items-center gap-1 mt-1.5 border-t border-line pt-1.5">
      {inp('v1-add', A.length === 1 ? `+ ${d0.label}: 21 27 · 16-90 · Enter` : `+ ${d0.label} mới: 34 42 · Enter`, 'Thêm giá trị ' + d0.label, addV1, '!w-56')}
      {(d0.presets ?? []).length > 0 && <Combo id="v-pre" label={'Bộ giá trị hay dùng ' + d0.label} type="pre" ph="Bộ hay dùng ▾" wrap="w-36" value="" items={() => d0.presets!.map((p) => ({ v: p.n, t: p.n, s: p.vals.map((v) => lab(d0, v)).join(' ') }))}
        onPick={(n) => { const p = d0.presets!.find((y) => y.n === n); if (p) addV1(p.vals.join(' ')); }} />}
      <span className="flex-1" />
      {sugBox('v1-add', 0, A[0].values, [], addV1)}</div>}
    {cpOn && <CopyB E={E} pend={pend} kr={kr} onClose={() => setCpOn(false)} done={(m, np) => { setCpOn(false); if (np.length) setPend(uniq([...pend, ...np])); up(); toast(m); }} />}
  </section>;
}

/* V2-5 · Chép nhánh…: từ nhánh cha (cả nhánh) hoặc con sang nhiều nhánh; chép phần: cả nhánh / chỉ thuộc tính 2 / chỉ thuộc tính 3.
   Chỉ thêm phần còn thiếu (không xoá), không chép tồn; kèm giá = điền loại đích chưa có giá (±%). Thuộc tính 3 kiểu Số: chép dải Khung & giá của nhánh đích chưa có dải. */
function CopyB({ E, pend, kr, onClose, done }: { E: Product; pend: string[]; kr: KRow[]; onClose: () => void; done: (m: string, pend: string[]) => void }) {
  const V = E.variants!, A = V.attrs, all = vkeys(E), P = (k: string) => vparts(k), n3 = A.length === 3, so3 = n3 && A[2].kind === 'so';
  const brs = uniq([...all.map((k) => P(k).slice(0, 2).join('|')), ...pend, ...kr.map((r) => r.b)]).filter((b) => n3 && b.includes('|'));
  const srcs = [...A[0].values.filter((v) => brs.some((b) => b.startsWith(v + '|')) || all.some((k) => P(k)[0] === v)), ...brs];
  const [f, setF] = useState(srcs[0] ?? ''), [ts, setTs] = useState<string[]>([]), [part, setPart] = useState<'ca' | 'v2' | 'v3'>('ca'), [pr, setPr] = useState(false), [pc, setPc] = useState('0');
  const con = f.includes('|'), tgs = con ? brs.filter((b) => b !== f) : A[0].values.filter((v) => v !== f);
  const nm = (b: string) => b.split('|').map((x, i) => lab(A[i], x)).join(' · ');
  const go = () => {
    if (!ts.length) { done('Tick ít nhất một nhánh đích', []); return; }
    const k0 = all.length, np: string[] = [], pct = +pc.replace(',', '.') || 0;
    const mk = (src: string, p: string[]) => { const k = p.join('-'); if (V.stock[k] === undefined) V.stock[k] = 0; if (pr && V.price[src] && !V.price[k]) V.price[k] = Math.round((V.price[src] * (1 + pct / 100)) / 100) * 100; };
    const rows = (from: string, to: string) => { if (!so3 || kr.some((r) => r.b === to)) return; const kh = (A[2].kh ??= { rnd: 500, rows: [] }); kh.rows.push(...kr.filter((r) => r.b === from).map((r) => ({ ...r, b: to, amt: pr ? Math.round((r.amt * (1 + pct / 100)) / 100) * 100 : r.amt }))); };
    for (const t of ts) {
      if (con) { const [tv, tx] = t.split('|'); for (const k of all) { const p = P(k); if (p[0] + '|' + p[1] === f) mk(k, [tv, tx, ...p.slice(2)]); } rows(f, t); continue; }
      const xsF = uniq([...all.filter((k) => P(k)[0] === f).map((k) => P(k)[1]), ...brs.filter((b) => b.startsWith(f + '|')).map((b) => b.split('|')[1])]);
      const xsT = uniq([...all.filter((k) => P(k)[0] === t).map((k) => P(k)[1]), ...brs.filter((b) => b.startsWith(t + '|')).map((b) => b.split('|')[1])]);
      for (const x of xsF) {
        if (part === 'v3' && !xsT.includes(x)) continue;
        if (part === 'v2' && n3 && !xsT.includes(x)) { np.push(t + '|' + x); continue; } /* chỉ thuộc tính 2: nhánh con trống, gõ thuộc tính 3 sau */
        for (const k of all) { const p = P(k); if (p[0] === f && p[1] === x) mk(k, [t, ...p.slice(1)]); }
        rows(f + '|' + x, t + '|' + x);
      }
    }
    if (so3) for (const b of np) if (!(A[2].kh?.rows ?? []).some((r) => r.b === b)) (A[2].kh ??= { rnd: 500, rows: [] }).rows.push({ b, f: 0, t: 0, how: 'soi', amt: 0 });
    const n = vkeys(E).length - k0;
    done(`Đã chép ${nm(f)} sang ${ts.length} nhánh: thêm ${n} loại${np.length ? ` · ${np.length} nhánh con trống` : ''}${pr ? ' kèm giá' + (pct ? ` ${pct > 0 ? '+' : ''}${pct}%` : '') : ''}${so3 ? ' · dải số: bấm Xem trước & áp ở Khung & giá' : ''}`, so3 ? [] : np);
  };
  return <Modal ce fit size="md" title="Chép nhánh" onClose={onClose} footer={<><span className="flex-1" /><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="cn-go" disabled={!ts.length} onClick={go}>CHÉP<K>Ctrl+Enter</K></button></>}>
    <div className="text-[12.5px] flex flex-col gap-2" data-testid="cpn">
      <label className="lbl">Từ nhánh <select className="fld" id="cn-f" value={f} onChange={(e) => { setF(e.target.value); setTs([]); }}>
        {srcs.map((b) => <option key={b} value={b}>{nm(b)}{b.includes('|') ? ' (con)' : ' (cha · cả nhánh)'}</option>)}</select></label>
      <div data-testid="cn-to"><span className="lbl inline-flex items-center gap-1.5">Sang nhánh <button className="btn sm" id="cn-all" onClick={() => setTs(tgs)}>Tick tất cả</button></span>
        <div className="flex flex-wrap gap-1">{tgs.map((b) => <label key={b} className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5"><input type="checkbox" className="cn-t" value={b} checked={ts.includes(b)}
          onChange={(e) => setTs(e.target.checked ? [...ts, b] : ts.filter((y) => y !== b))} /> {nm(b)}</label>)}</div></div>
      <div data-testid="cn-part">{con ? <span className="text-muted">Chép phần: {A[2].label} của nhánh con</span>
        : <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Chép phần"><span className="lbl">Chép phần</span>{([['ca', `cả nhánh (${A.slice(1).map((a) => a.label).join(' + ')})`], ...(n3 ? [['v2', 'chỉ ' + A[1].label], ['v3', `chỉ ${A[2].label} (nhánh con trùng tên)`]] : [])] as [typeof part, string][]).map(([k, t]) =>
          <label key={k} className="inline-flex items-center gap-1"><input type="radio" name="cnp" id={'cnp-' + k} checked={part === k} onChange={() => setPart(k)} /> {t}</label>)}</div>}</div>
      <div className="flex flex-wrap items-center gap-2"><label className="inline-flex items-center gap-1"><input type="checkbox" id="cn-pr" checked={pr} onChange={(e) => setPr(e.target.checked)} /> Chép kèm giá</label>
        <label className="inline-flex items-center gap-1">±% <input className="fld !h-7 !w-16" id="cn-pc" inputMode="decimal" value={pc} onChange={(e) => setPc(e.target.value)} /></label></div>
      <p className="text-[11.5px] text-muted m-0">Chỉ thêm phần còn thiếu: không xoá gì ở nhánh đích, không chép tồn; giá chỉ điền vào loại đích chưa có giá.</p>
    </div>
  </Modal>;
}
