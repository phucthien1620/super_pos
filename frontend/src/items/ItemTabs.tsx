/* Hàng hoá · các tab ngoài Sản phẩm: Thuộc tính dùng chung (ITM-07/20), Dòng hàng (ITM-08), Nhóm hàng (ITM-09/14/20/22), Bộ ghim (ITM-10).
   Bố cục: Thuộc tính = bảng toàn rộng mở rộng tại chỗ (H6), Nhóm = bảng cây toàn rộng sửa tại ô (H5) (bước 5, DUYỆT WIREFRAME Hàng hoá 2026-10-11, thay chia đôi);
   Dòng hàng = chọn ở trên + bảng phủ toàn rộng; Bộ ghim = tab ngang + xem trước như POS */
import { ArrowRightLeft, ChevronDown, ChevronRight, Copy, Plus, Table2, X } from 'lucide-react';
import { CatSmall, exampleOf, smInh } from './SmallBox';
import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { attrDefs, cats, pinned, products, shop } from '../data/mock';
import {
  allLines, branch, catOf, detach, flat, height, HH, inCat, inherit, isLeaf, itemTxt, lineProds, nat, parseVals, pathOf, pinHits, presetItems, presetOf, renameVal, sameWar, setOf,
  sim, syncAttr, uniq, usage, valUse, vkeys, vnE, type Ch, type Filt, type Flat,
  khuonOf,
} from '../lib/items';
import { KhuonBox } from './SzTools';
import { costOf, fmt } from '../lib/pricing';
import { match, norm } from '../lib/search';
import type { AttrDef, Category, Role } from '../lib/types';
import { vparts } from '../lib/variant';
import { altCode, cleanCode, codeClash, codeOf, normVal, valCode } from '../lib/codes';
import { XlBtn } from '../sys/XlMenu';
import { Combo } from '../ui/Combo';
import { Modal } from '../ui/Modal';
import { warParse, warShort } from '../lib/war';
import { Cell } from './cells';
import { nameStem } from '../lib/merge';
import { lab } from '../lib/attr';
import { HelpBtn } from '../ui/Help';

export type TabApi = {
  re: () => void; toast: (t: string) => void; undo: (t: string, fn: () => void) => void; role: Role; chu: boolean;
  openSp: (id: string) => void; filterSp: (f: Partial<Filt>) => void; ch: Record<string, Ch>; setCh: (key: string, c: Ch | null) => void;
};
/* nút ＋ ở đầu trang (Alt+A) bắn sự kiện cho tab đang mở */
function useAdd(tab: string, fn: () => void) {
  const r = useRef(fn); r.current = fn;
  useEffect(() => { const h = (e: Event) => { if ((e as CustomEvent).detail === tab) r.current(); }; addEventListener('hh-add', h); return () => removeEventListener('hh-add', h); }, [tab]);
}
const CMN = { bq: 'Bình quân', cd: 'Cố định' } as const;
const Th = ({ children, r }: { children?: ReactNode; r?: boolean }) => <th className={`py-1 px-1.5 text-[11.5px] font-medium text-muted ${r ? 'text-right' : 'text-left'}`}>{children}</th>;
const Search = ({ q, setQ, ph, list, sel, setSel, onKey }: { q: string; setQ: (v: string) => void; ph: string; list: string[]; sel: string; setSel: (v: string) => void; onKey?: (e: KeyboardEvent<HTMLInputElement>) => void }) =>
  <input className="fld flex-1 min-w-0" id="q" aria-label={ph} autoComplete="off" placeholder={ph} value={q} onChange={(e) => setQ(e.target.value)}
    onKeyDown={(e) => {
      if (e.key === 'Escape' && q) { e.preventDefault(); e.stopPropagation(); setQ(''); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = list.indexOf(sel), n = list[Math.max(0, Math.min(list.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) { setSel(n); setTimeout(() => document.querySelector('.ct tr.on')?.scrollIntoView({ block: 'nearest' })); } }
      onKey?.(e);
    }} />;

/* ======================= Thuộc tính dùng chung (INV-14 · ITM-07 · ITM-20 bộ mẫu) ======================= */
export function AttrTab({ api }: { api: TabApi }) {
  const [q, setQ] = useState(''), [sel, setSel] = useState(''), [sub, setSub] = useState<'val' | 'pre'>('val'), [dlg, setDlg] = useState<{ k: 'new' } | { k: 'ren'; v: string } | null>(null);
  const [ar, setAr] = useState(false); /* Lát 0 · 0-2: lọc Đang dùng / Đã lưu trữ */
  useAdd('tt', () => setDlg({ k: 'new' }));
  const nArch = attrDefs.filter((a) => a.arch).length, list = attrDefs.filter((a) => !!a.arch === ar && match(q, a.label + ' ' + a.values.join(' '))), ids = list.map((a) => a.key), key = ids.includes(sel) ? sel : '', a = attrDefs.find((x) => x.key === key);
  const PN = { label: 'tên', pre: 'tiền tố', suf: 'hậu tố', unit: 'đơn vị' } as const;
  const prop = (k: keyof typeof PN, v: string) => { if (!a) return; a[k] = (v.trim() || undefined) as string; syncAttr(a); api.re(); api.toast(`Đã đổi ${PN[k]}: áp cho ${usage(a.key).length} hàng`); };
  /* Hồ sơ v4 · T-1: cách một khoảng · tên gọi khác của ký hiệu · kiểu Chữ / Số (đổi sang Số khi chưa hàng nào dùng) */
  const propX = (x: Partial<Pick<AttrDef, 'sp' | 'syn' | 'kind' | 'step'>>) => {
    if (!a) return;
    if ('kind' in x && x.kind !== a.kind && usage(a.key).length) { api.toast(`${a.label} đang dùng ở ${usage(a.key).length} hàng: không đổi kiểu được (tạo thuộc tính mới)`); return; }
    Object.assign(a, x); (Object.keys(x) as (keyof typeof x)[]).forEach((k) => { if (x[k] == null || x[k] === false || (Array.isArray(x[k]) && !(x[k] as string[]).length)) delete a[k]; });
    syncAttr(a); api.re();
  };
  /* Lát 0 · 0-5: mã đặt tay in hoa không dấu; mã mới làm trùng với giá trị khác → chặn, gợi ý mã khác */
  const vprop = (k: 'codes' | 'alias', v: string, x: string) => {
    if (!a) return false;
    const nx = k === 'codes' ? cleanCode(x) : x.trim();
    if (k === 'codes') {
      const c = nx || valCode(v, a.pre), o = a.values.filter((y) => y !== v && codeOf(a, y) === c);
      if (o.length) { api.toast(`Trùng mã trong SKU: ${o.join(', ')} đã dùng mã ${c}. Thử ${altCode(c, v, a.values.map((y) => codeOf(a, y)))}`); return false; }
    }
    const m = (a[k] ??= {}); if (nx) m[v] = nx; else delete m[v]; syncAttr(a); api.re(); api.toast(k === 'codes' ? `Mã trong SKU của ${v}: ${codeOf(a, v)} (SKU đã in tem giữ mã cũ)` : 'Đã lưu tên gọi khác');
    return true;
  };
  /* 0-5: chuẩn hoá khi gõ (370w → 370W, 1.60 → 1.6); giá trị mới trùng mã với giá trị đã có → chặn */
  const addVal = (s: string) => {
    if (!a) return false;
    const add = uniq(s.split(',').map(normVal).filter((x) => x && !a.values.includes(x))); if (!add.length) return false;
    const cl = codeClash(a, add), hit = Object.keys(cl).filter((c) => cl[c].some((v) => add.includes(v)));
    if (hit.length) { api.toast(`Trùng mã trong SKU: ${hit.map((c) => cl[c].join(' và ') + ' cùng mã ' + c).join(' · ')}. Đặt mã khác cho giá trị cũ trước, hoặc thêm qua hộp Thuộc tính mới`); return false; }
    a.values = nat([...a.values, ...add]); api.re(); api.toast(`Đã thêm ${add.join(', ')} (mã ${add.map((v) => codeOf(a, v)).join(', ')})`); return true;
  };
  /* 0-2: chưa dùng = Xoá; đang dùng = Lưu trữ (không hiện khi chọn cho hàng, hàng cũ giữ nguyên); đều hoàn tác được */
  const del = (x: AttrDef) => { const i = attrDefs.indexOf(x); if (usage(x.key).length) return; attrDefs.splice(i, 1); api.re(); api.undo('Đã xoá thuộc tính ' + x.label, () => attrDefs.splice(i, 0, x)); };
  const arch = (x: AttrDef, on: boolean) => {
    if (on) x.arch = true; else delete x.arch; api.re();
    if (on) api.undo(`Đã lưu trữ ${x.label} (hàng đang dùng giữ nguyên, không hiện khi chọn cho hàng)`, () => { delete x.arch; }); else api.toast('Đã khôi phục ' + x.label);
  };
  /* 0-1: Enter ở ô Mã / Tên gọi khác → ô cùng cột dòng dưới; dòng cuối → ô ＋ giá trị mới */
  const vEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault(); const el = e.currentTarget, col = el.dataset.col, nx = el.closest('tr')?.nextElementSibling as HTMLElement | null, v = nx?.dataset.v;
    el.blur();
    setTimeout(() => { const t = (v != null ? document.querySelector<HTMLInputElement>(`[data-testid=a-vals] tr[data-v="${CSS.escape(v)}"] [data-col=${col}]`) : null) ?? document.getElementById('a-new') as HTMLInputElement | null; t?.focus(); t?.select(); });
  };
  /* H6: bảng giá trị mở ngay dưới dòng; Giá trị / Bộ mẫu là 2 tab nhỏ; "Dùng ở" = link sang Sản phẩm đã lọc */
  const det = (a: AttrDef) => { const cl = codeClash(a), clk = Object.keys(cl), clv = new Set(Object.values(cl).flat()); return <div key={a.key}>
    <div className="grid sm:grid-cols-3 gap-2">
      <div><label className="lbl" htmlFor="a-lb">Tên thuộc tính</label><input className="fld" id="a-lb" defaultValue={a.label} onBlur={(e) => e.target.value !== a.label && prop('label', e.target.value)} /></div>
      <div><label className="lbl" htmlFor="a-pre">Tiền tố (đứng trước, VD Ø)</label><input className="fld" id="a-pre" defaultValue={a.pre ?? ''} onBlur={(e) => e.target.value !== (a.pre ?? '') && prop('pre', e.target.value)} /></div>
      <div><label className="lbl" htmlFor="a-suf">Hậu tố (đứng sau, VD mm, Tấn)</label><input className="fld" id="a-suf" defaultValue={a.suf ?? ''} onBlur={(e) => e.target.value !== (a.suf ?? '') && prop('suf', e.target.value)} />
        <label className="text-[12px] flex items-center gap-1 mt-0.5"><input type="checkbox" id="a-sp" checked={!!a.sp} onChange={(e) => propX({ sp: e.target.checked })} /> cách một khoảng (5 Tấn, không phải 5Tấn)</label></div>
      <div><label className="lbl" htmlFor="a-syn">Tên gọi khác của ký hiệu (cách dấu phẩy)</label><input className="fld" id="a-syn" placeholder={a.pre ? 'VD phi, D' : a.suf ? 'VD t, tan' : 'có tiền tố / hậu tố mới cần'} defaultValue={(a.syn ?? []).join(', ')}
        onBlur={(e) => { const v = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); if (v.join(',') !== (a.syn ?? []).join(',')) { propX({ syn: v }); api.toast(v.length ? `Gõ ${v.map((x) => `"${x} ${a.values[0] ?? '21'}"`).join(', ')} ra ${lab(a, a.values[0] ?? '21')}` : 'Đã bỏ tên gọi khác'); } }} /></div>
      <div><span className="lbl">Kiểu</span><span className="inline-flex gap-1" role="radiogroup" aria-label="Kiểu thuộc tính">{([[undefined, 'Chữ'], ['so', 'Số']] as const).map(([k, t]) =>
        <button key={t} role="radio" id={'a-kind-' + (k ?? 'chu')} aria-checked={a.kind === k} className={`btn sm ${a.kind === k ? 'pri' : ''}`} onClick={() => propX({ kind: k })}>{t}</button>)}</span>
        {a.kind === 'so' && <span className="inline-flex gap-1 mt-1"><input className="fld !w-20 !h-7" id="a-unit" aria-label="Đơn vị của số" placeholder="inch, mm" defaultValue={a.unit ?? ''} onBlur={(e) => e.target.value !== (a.unit ?? '') && prop('unit', e.target.value)} />
          <input className="fld !w-16 !h-7" id="a-step" aria-label="Bước" inputMode="decimal" defaultValue={a.step ?? 1} onBlur={(e) => { const n = +e.target.value.replace(',', '.'); if (n > 0 && n !== (a.step ?? 1)) propX({ step: n === 1 ? undefined : n }); }} /></span>}</div>
      <div><span className="lbl">Ví dụ tên loại</span><b data-testid="a-ex">{lab(a, a.kind === 'so' ? '52' : (a.values[0] ?? '…'))}</b>{a.kind === 'so' && a.unit ? <span className="text-muted text-[11.5px]"> ({a.unit})</span> : null}</div></div>
    {a.kind === 'so' && <p className="text-[11.5px] text-muted mt-1" data-testid="a-so">Kiểu Số: không khai chip từng số. Mỗi hàng khai dải số (VD 20–172) ở <b>Khung &amp; giá</b> trong hồ sơ hàng; máy tự sinh từng số.</p>}
    <div className="flex gap-1 mt-2" role="tablist">{([['val', `Giá trị (${a.values.length})`], ['pre', `Bộ giá trị hay dùng (${(a.presets ?? []).length})`]] as const).map(([k, n]) =>
      <button key={k} role="tab" id={'ttt-' + k} aria-selected={sub === k} className={`btn sm ${sub === k ? 'pri' : 'ghost'}`} onClick={() => setSub(k)}>{n}</button>)}</div>
    {sub === 'pre' ? <Presets a={a} api={api} /> : <>
      {clk.length > 0 && <div className="alert warn mt-1.5" data-testid="a-clash" role="alert"><b>Trùng mã trong SKU:</b> {clk.map((c) => cl[c].join(' và ') + ' cùng mã ' + c).join(' · ')}. Sửa mã một giá trị (gợi ý {altCode(clk[0], cl[clk[0]][1], clk)}).</div>}
      <div className="overflow-x-auto mt-1.5"><table className="w-full text-[12.5px] border-collapse" data-testid="a-vals"><thead><tr className="border-b border-line"><Th>Giá trị (tên trong loại)</Th><Th>Mã trong SKU</Th><Th>Tên gọi khác (gõ tìm được)</Th><Th r>Dùng ở</Th><Th /></tr></thead>
        <tbody>{a.values.map((v) => { const u = valUse(a.key, v), bad = clv.has(v); return <tr key={v + (a.codes?.[v] ?? '')} data-v={v} className={`border-b border-line ${bad ? 'clash' : ''}`}><td><b>{lab(a, v)}</b></td>
          <td><input className={`fld !w-20 !h-7 ${bad ? 'bad' : ''}`} data-col="c" defaultValue={a.codes?.[v] ?? ''} placeholder={valCode(v, a.pre)} aria-label={'Mã ' + v} aria-invalid={bad} onKeyDown={vEnter} onBlur={(e) => { if (e.target.value !== (a.codes?.[v] ?? '') && !vprop('codes', v, e.target.value)) e.target.value = a.codes?.[v] ?? ''; }} /></td>
          <td><input className="fld !w-28 !h-7" data-col="a" defaultValue={a.alias?.[v] ?? ''} aria-label={'Tên gọi khác ' + v} onKeyDown={vEnter} onBlur={(e) => e.target.value !== (a.alias?.[v] ?? '') && vprop('alias', v, e.target.value)} /></td>
          <td className="text-right">{u.ps ? <button className="lnk" data-testid="val-use" onClick={() => api.filterSp({ av: { key: a.key, v } })}>{u.ps} hàng · {u.sku} loại →</button> : <span className="text-muted">chưa dùng</span>}</td>
          <td className="whitespace-nowrap"><button className="btn sm" onClick={() => setDlg({ k: 'ren', v })}>Đổi / gộp</button>{!u.ps && <button className="btn sm ghost" aria-label={'Xoá ' + v} onClick={() => { a.values = a.values.filter((x) => x !== v); api.re(); api.toast('Đã xoá giá trị ' + v); }}>✕</button>}</td></tr>; })}</tbody></table></div>
      <div className="flex flex-wrap items-center gap-1.5 mt-1.5"><input className="fld !w-40" id="a-new" aria-label="Giá trị mới" placeholder="＋ giá trị mới, Enter" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (addVal(e.currentTarget.value)) e.currentTarget.value = ''; } }} />
        <button className="btn sm" onClick={() => { const x = document.getElementById('a-new') as HTMLInputElement; if (addVal(x.value)) x.value = ''; }}>Thêm</button><span className="text-[11.5px] text-muted">Gõ nhiều giá trị cách nhau dấu phẩy: 63, 75, 110 · 370w → 370W, 1.60 → 1.6</span></div>
    </>}
  </div>; };
  return <div className="contents" data-help="tt">
    <div className="flex flex-wrap items-center gap-1.5 mb-1.5"><Search q={q} setQ={setQ} ph="Tìm thuộc tính hoặc giá trị (↑↓ mở dòng)" list={ids} sel={key} setSel={setSel} />
      <span className="inline-flex gap-1" role="group" aria-label="Lọc thuộc tính">{([[false, 'Đang dùng'], [true, `Đã lưu trữ (${nArch})`]] as const).map(([v, n]) =>
        <button key={n} className={`btn sm ${ar === v ? 'pri' : ''}`} aria-pressed={ar === v} data-testid={v ? 'tt-archf' : 'tt-actf'} onClick={() => { setAr(v); setSel(''); }}>{n}</button>)}</span>
      <HelpBtn id="tt" /><span className="flex-1" /><XlBtn kind="tt" title="Thuộc tính dùng chung" unit="thuộc tính" all={attrDefs.length} filt={q || ar ? ids : null} imp={['tt']} tpl /></div>
    <div className="ttw"><table className="ct" data-testid="tt-t"><thead><tr><th>Thuộc tính</th><th>Ký hiệu</th><th className="!text-right">Giá trị</th><th>Ví dụ</th><th className="!text-right">Dùng ở</th><th /></tr></thead>
      <tbody>{list.map((x) => { const on = x.key === key, u = usage(x.key).length; return <Fragment key={x.key}>
        <tr data-tt={x.key} className={`cursor-pointer ${on ? 'on' : ''}`} onClick={(e) => { if (!(e.target as HTMLElement).closest('input,[data-lk]')) setSel(on ? '' : x.key); }}>
          <td><span className="inline-flex items-center gap-1.5"><button className="btn sm ghost !h-6 !px-1" aria-expanded={on} aria-label={`${on ? 'Thu' : 'Mở'} ${x.label}`}>{on ? <ChevronDown /> : <ChevronRight />}</button><b>{x.label}</b></span></td>
          <td>{x.pre || x.suf ? lab(x, '…') : '—'}{x.kind === 'so' ? <span className="tag ml-1">Số</span> : null}</td><td className="text-right num">{x.values.length}</td>
          <td className="text-[11.5px] text-muted">{x.values.slice(0, 8).map((v) => lab(x, v)).join(', ')}{x.values.length > 8 ? '…' : ''}</td>
          <td className="text-right">{u ? <button className="btn sm ghost" data-lk data-testid="tt-use" onClick={() => api.filterSp({ av: { key: x.key, v: null } })}>{u} hàng →</button> : <span className="text-muted">chưa dùng</span>}</td>
          <td className="text-right whitespace-nowrap">{x.arch ? <button className="btn sm" data-lk data-testid="tt-unarch" onClick={() => arch(x, false)}>Khôi phục</button>
            : u ? <button className="btn sm ghost" data-lk data-testid="tt-arch" title={`Đang dùng ở ${u} hàng: lưu trữ (không xoá)`} onClick={() => arch(x, true)}>Lưu trữ</button>
              : <button className="btn sm ghost" data-lk data-testid="tt-del" onClick={() => del(x)}>Xoá</button>}</td></tr>
        {on && <tr className="sub" data-testid="tt-sub"><td colSpan={6}>{det(x)}</td></tr>}
      </Fragment>; })}
        {!list.length && <tr><td colSpan={6}><div className="py-8 text-center text-muted">{ar ? 'Chưa có thuộc tính lưu trữ' : 'Không có thuộc tính nào'}</div></td></tr>}</tbody></table></div>
    <p className="text-[11.5px] text-muted mt-1.5">Khai báo một lần, mọi hàng chọn từ đây: Ø21 của hãng này và hãng khác là một (so giá theo Dòng hàng). Giá trị tự xếp theo số (INV-03).</p>
    {dlg?.k === 'new' && <NewAttr onClose={() => setDlg(null)} onDone={(k) => { setDlg(null); setSel(k); api.re(); }} toast={api.toast} />}
    {dlg?.k === 'ren' && a && <RenVal a={a} v={dlg.v} onClose={() => setDlg(null)} onDone={(t) => { setDlg(null); api.re(); api.toast(t); }} />}
  </div>;
}
function Presets({ a, api }: { a: AttrDef; api: TabApi }) {
  return <>
    <h4 className="font-semibold mt-3 mb-1">Bộ giá trị hay dùng <span className="text-[11.5px] text-muted font-normal">(VD "Bu lông thông dụng: M6 M8 M10 M12": khai hàng mới bấm một lần là thêm đủ, không gõ lại; nhóm hàng có thể đặt bộ mặc định cho hàng mới · ITM-20)</span></h4>
    <table className="w-full text-[12.5px] border-collapse" data-testid="a-pre"><thead><tr className="border-b border-line"><Th>Tên bộ</Th><Th>Giá trị (cách nhau dấu cách; 16-90 = cả dải)</Th><Th /></tr></thead>
      <tbody>{(a.presets ?? []).map((x, j) => <tr key={x.n + j} className="border-b border-line">
        <td><input className="fld !h-7" aria-label={`Tên bộ mẫu ${j + 1}`} defaultValue={x.n} onBlur={(e) => { const v = e.target.value.trim(), o = x.n; if (!v || v === o) return; x.n = v; flat().forEach((c) => { if (c.c.cfg?.pre === a.key + '|' + o) c.c.cfg.pre = a.key + '|' + v; }); api.re(); }} /></td>
        <td className="w-3/5"><input className="fld !h-7" aria-label={'Giá trị bộ mẫu ' + x.n} defaultValue={x.vals.join(' ')} onBlur={(e) => {
          if (e.target.value === x.vals.join(' ')) return;
          const r = parseVals(a, e.target.value), neu = r.range ? [] : r.vals.filter((v) => !a.values.includes(v)); if (neu.length) a.values = nat([...a.values, ...neu]);
          x.vals = nat(r.vals); api.re(); api.toast(`Bộ "${x.n}": ${r.vals.length} giá trị${neu.length ? ` · ${neu.length} giá trị mới vào danh mục` : ''}`);
        }} /></td>
        <td><button className="btn sm ghost" aria-label={'Xoá bộ mẫu ' + x.n} onClick={() => { const y = a.presets!.splice(j, 1)[0]; api.re(); api.undo('Đã xoá bộ mẫu ' + y.n, () => a.presets!.splice(j, 0, y)); }}>✕</button></td></tr>)}</tbody></table>
    <button className="btn sm mt-1" onClick={() => { (a.presets ??= []).push({ n: 'Bộ mới ' + (a.presets.length + 1), vals: [] }); api.re(); setTimeout(() => { const x = document.querySelector<HTMLInputElement>(`[aria-label="Tên bộ mẫu ${a.presets!.length}"]`); x?.focus(); x?.select(); }); }}>＋ Bộ giá trị</button>
  </>;
}
/* Lát 0 · 0-1 / 0-3 / 0-5: hộp Thuộc tính mới. Enter đi từng ô (ô mã cuối = Tạo); giá trị chuẩn hoá; bảng xem trước Giá trị · Tên trong loại · Mã (sửa được);
   trùng mã → tô, khoá THÊM. attach = mở từ hồ sơ hàng: tạo xong gắn ngay vào hàng; tên gần giống thuộc tính có sẵn → nút "Dùng …" */
export function NewAttr({ onClose, onDone, toast, attach, edit, name0 }: { onClose: () => void; onDone: (k: string) => void; toast: (t: string) => void; attach?: boolean; edit?: AttrDef; name0?: string }) {
  /* O-4 (DUYỆT WIREFRAME Hàng hoá · O-1…O-5, 2026-10-26): một form cho Thuộc tính mới và ✎ sửa tại Khai loại — tên, kiểu Chữ / Số (đơn vị, bước), tiền tố, hậu tố,
     cách một khoảng, tên gọi khác của ký hiệu, giá trị, bộ giá trị; Nâng cao (gập): mã trong SKU, tên gọi khác của giá trị. Sửa = áp cho mọi hàng đang dùng. */
  const e0 = edit, nUse = e0 ? usage(e0.key).length : 0;
  const [lb, setLb] = useState(e0?.label ?? name0 ?? ''), [pre, setPre] = useState(e0?.pre ?? ''), [suf, setSuf] = useState(e0?.suf ?? ''), [sp, setSp] = useState(!!e0?.sp), [syn, setSyn] = useState((e0?.syn ?? []).join(', '));
  const [kind, setKind] = useState<AttrDef['kind']>(e0?.kind), [unit, setUnit] = useState(e0?.unit ?? ''), [step, setStep] = useState(String(e0?.step ?? 1)), [pset, setPset] = useState('');
  const [vals, setVals] = useState(''), [codes, setCodes] = useState<Record<string, string>>({ ...(e0?.codes ?? {}) }), [alias, setAlias] = useState<Record<string, string>>({ ...(e0?.alias ?? {}) }), [err, setErr] = useState<ReactNode>('');
  const add = uniq(vals.split(',').map(normVal).filter((v) => v && !(e0?.values ?? []).includes(v))), vs = [...(e0?.values ?? []), ...add];
  const A = { pre: pre.trim() || undefined, suf: suf.trim() || undefined, sp, values: vs, codes }, cl = codeClash(A), clk = Object.keys(cl), clv = new Set(Object.values(cl).flat());
  const go = (force = false) => {
    const l = lb.trim();
    if (!l) { setErr('Nhập tên'); document.getElementById('na-lb')?.focus(); return; }
    /* trùng hẳn tên = chặn; chỉ gần giống ("Chiều" ≈ "Chiều dài") = nhắc, cho tạo tiếp (trước đây chặn luôn) */
    const same = attrDefs.find((a) => a !== e0 && !a.arch && norm(a.label) === norm(l)), near = force || e0 ? undefined : attrDefs.find((a) => !a.arch && sim(a.label, l) > 0.7);
    if (same || near) {
      const x = (same || near)!;
      setErr(<>{same ? 'Đã có thuộc tính' : 'Đã có thuộc tính gần giống'} <b>{x.label}</b>: dùng lại để so giá được giữa các hãng.{attach && <> <button className="btn sm" data-testid="na-use" onClick={() => onDone(x.key)}>Dùng {x.label}</button></>}
        {!same && <> <button className="btn sm" data-testid="na-force" onClick={() => go(true)}>Vẫn tạo "{l}"</button></>}</>); return;
    }
    if (clk.length) return;
    if (e0 && kind !== e0.kind && nUse) { setErr(`${e0.label} đang dùng ở ${nUse} hàng: không đổi kiểu Chữ / Số được (tạo thuộc tính mới)`); return; }
    const st = +step.replace(',', '.'), sy = syn.split(',').map((x) => x.trim()).filter(Boolean), pm = /^([^:]+):\s*(.+)$/.exec(pset.trim());
    const pv = pm ? uniq(pm[2].split(/[\s,]+/).map(normVal).filter(Boolean)) : [];
    const keep = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([v, c]) => [v, c.trim()]).filter(([v, c]) => c && vs.includes(v)));
    const a: AttrDef = e0 ?? { key: 'a' + Date.now(), label: l, values: [] };
    Object.assign(a, { label: l, pre: A.pre, suf: A.suf, sp: sp || undefined, syn: sy.length ? sy : undefined, kind, unit: kind === 'so' ? unit.trim() || undefined : undefined,
      step: kind === 'so' && st > 0 && st !== 1 ? st : undefined, values: nat(uniq([...vs, ...pv])), codes: Object.keys(keep(codes)).length ? keep(codes) : undefined, alias: Object.keys(keep(alias)).length ? keep(alias) : undefined });
    if (pm && pv.length) (a.presets ??= []).push({ n: pm[1].trim(), vals: nat(pv) });
    (Object.keys(a) as (keyof AttrDef)[]).forEach((k) => { if (a[k] === undefined) delete a[k]; });
    if (!e0) attrDefs.push(a); else syncAttr(a);
    onDone(a.key); toast(e0 ? `Đã lưu thuộc tính ${l}${nUse ? ` · áp cho ${nUse} hàng đang dùng` : ''}` : 'Đã thêm thuộc tính ' + l);
  };
  /* Enter: sang ô data-na kế; ô cuối = Tạo */
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement, i = Number(t.dataset.na);
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); go(); return; }
    if (e.key !== 'Enter' || Number.isNaN(i) || t.dataset.na == null) return;
    e.preventDefault();
    const nx = [...document.querySelectorAll<HTMLInputElement>('[data-na]')].find((x) => Number(x.dataset.na) > i); /* rời ô = lưu mã (onBlur) */
    if (nx) { nx.focus(); nx.select(); } else { t.blur(); setTimeout(() => document.getElementById('na-ok')?.click()); }
  };
  const ex = lab(A, kind === 'so' ? '52' : vs[0] ?? '21'), more = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (clk.length && more.current) more.current.open = true; }, [clk.length]); /* trùng mã: tự mở Nâng cao, không tự đóng lại */
  return <Modal size="md" title={e0 ? 'Sửa thuộc tính · ' + e0.label : 'Thuộc tính dùng chung mới'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="na-ok" disabled={clk.length > 0} onClick={() => go()}>{e0 ? 'LƯU' : attach ? 'THÊM VÀ GẮN VÀO HÀNG' : 'THÊM'} · Ctrl+Enter</button></>}>
    <div data-testid="na" onKeyDown={key}>
      {e0 && <p className="text-[12px] text-muted mt-0" data-testid="na-use-n">Dùng chung: đang dùng ở <b>{nUse} hàng</b>, đổi ở đây áp cho mọi hàng đó.</p>}
      <div className="grid sm:grid-cols-2 gap-x-2">
        <div><label className="lbl" htmlFor="na-lb">Tên (VD Công suất (W))</label><input className="fld" id="na-lb" data-na={0} autoFocus value={lb} onChange={(e) => { setLb(e.target.value); setErr(''); }} /></div>
        <div><span className="lbl">Kiểu</span><span className="inline-flex gap-1" role="radiogroup" aria-label="Kiểu thuộc tính">{([[undefined, 'Chữ (có chip giá trị)'], ['so', 'Số (dải số)']] as const).map(([k, t]) =>
          <button key={t} type="button" role="radio" id={'na-kind-' + (k ?? 'chu')} aria-checked={kind === k} className={`btn sm ${kind === k ? 'pri' : ''}`} onClick={() => setKind(k)}>{t}</button>)}</span></div>
        {kind === 'so' && <><div><label className="lbl" htmlFor="na-unit">Đơn vị của số</label><input className="fld" id="na-unit" placeholder="inch, mm" value={unit} onChange={(e) => setUnit(e.target.value)} /></div>
          <div><label className="lbl" htmlFor="na-step">Bước</label><input className="fld" id="na-step" inputMode="decimal" value={step} onChange={(e) => setStep(e.target.value)} /></div></>}
        <div><label className="lbl" htmlFor="na-pre">Tiền tố (đứng trước, VD Ø, M)</label><input className="fld" id="na-pre" data-na={1} value={pre} onChange={(e) => setPre(e.target.value)} /></div>
        <div><label className="lbl" htmlFor="na-suf">Hậu tố (đứng sau, VD mm, Tấn)</label><input className="fld" id="na-suf" data-na={2} value={suf} onChange={(e) => setSuf(e.target.value)} />
          <label className="text-[12px] flex items-center gap-1 mt-0.5"><input type="checkbox" id="na-sp" checked={sp} onChange={(e) => setSp(e.target.checked)} /> cách một khoảng (5 Tấn, không phải 5Tấn)</label></div>
      </div>
      <label className="lbl mt-1" htmlFor="na-syn">Tên gọi khác của ký hiệu (cách dấu phẩy) <span className="text-muted">— gõ "phi 21", "D21" đều ra Ø21</span></label>
      <input className="fld" id="na-syn" data-na={3} placeholder={pre ? 'VD phi, D' : suf ? 'VD t, tan' : 'có tiền tố / hậu tố mới cần'} value={syn} onChange={(e) => setSyn(e.target.value)} />
      {kind !== 'so' && <><label className="lbl mt-1.5" htmlFor="na-v">{e0 ? 'Thêm giá trị' : 'Giá trị'}, cách nhau dấu phẩy <span className="text-muted">(370w → 370W, 1.60 → 1.6)</span></label>
        <input className="fld" id="na-v" data-na={4} placeholder="5W, 8W, 12W" value={vals} onChange={(e) => setVals(e.target.value)} />
        <label className="lbl mt-1.5" htmlFor="na-set">Bộ giá trị hay dùng (tuỳ chọn) {e0?.presets?.length ? <span className="text-muted">— đã có {e0.presets.length} bộ</span> : null}</label>
        <input className="fld" id="na-set" data-na={5} placeholder="Bu lông thông dụng: M6 M8 M10 M12" value={pset} onChange={(e) => setPset(e.target.value)} /></>}
      <p className="text-[12.5px] mt-1.5 mb-0" data-testid="na-ex">Ví dụ tên loại: <b>{ex}</b>{kind === 'so' && unit ? <span className="text-muted"> ({unit})</span> : null} · giá trị lưu vẫn là <b>{kind === 'so' ? '52' : vs[0] ?? '21'}</b></p>
      {kind !== 'so' && vs.length > 0 && <details className="mt-1.5" data-testid="na-more" ref={more}><summary className="cursor-pointer text-[12.5px] font-semibold">Nâng cao · mã trong SKU, tên gọi khác của giá trị ({vs.length} giá trị)</summary>
        <div data-testid="na-pv"><table className="w-full text-[12.5px] border-collapse mt-1"><thead><tr className="border-b border-line"><Th>Giá trị</Th><Th>Tên trong loại</Th><Th>Mã trong SKU</Th><Th>Tên gọi khác (gõ tìm được)</Th></tr></thead>
          <tbody>{vs.map((v, i) => { const bad = clv.has(v); return <tr key={v} className={`border-b border-line ${bad ? 'clash' : ''}`}><td>{v}{add.includes(v) && <span className="tag ml-1">mới</span>}</td><td><b>{lab(A, v)}</b></td>
            <td><input className={`fld !w-24 !h-7 ${bad ? 'bad' : ''}`} data-na={10 + i} data-v={v} aria-label={'Mã ' + v} aria-invalid={bad} placeholder={valCode(v, A.pre)} defaultValue={codes[v] ?? ''}
              onBlur={(e) => { const c = cleanCode(e.target.value); setCodes((x) => { const y = { ...x }; if (c) y[v] = c; else delete y[v]; return y; }); }} /></td>
            <td><input className="fld !w-28 !h-7" aria-label={'Tên gọi khác ' + v} placeholder="VD DN15" defaultValue={alias[v] ?? ''} onBlur={(e) => { const t = e.target.value.trim(); setAlias((x) => { const y = { ...x }; if (t) y[v] = t; else delete y[v]; return y; }); }} /></td></tr>; })}</tbody></table>
          {clk.length > 0 && <div className="alert warn mt-1.5" data-testid="na-clash" role="alert">Trùng mã: {clk.map((c) => cl[c].join(' và ') + ' → ' + c).join(' · ')}. Sửa mã một giá trị (VD {altCode(clk[0], cl[clk[0]][1], clk)}).</div>}</div></details>}
      {err && <div className="alert warn mt-2" id="na-err" role="alert">{err}</div>}
    </div>
  </Modal>;
}
/* ITM-07: đổi tên giá trị áp cho mọi hàng; trùng giá trị đã có = gộp; hàng có cả hai loại thì chặn (Gộp mã BOM-01) */
function RenVal({ a, v, onClose, onDone }: { a: AttrDef; v: string; onClose: () => void; onDone: (t: string) => void }) {
  const [nv, setNv] = useState(v), [err, setErr] = useState<string[]>([]), u = valUse(a.key, v);
  const go = () => {
    const n = nv.trim().replace(/,/g, '.');
    if (!n || n === v) { onClose(); return; }
    const merge = a.values.includes(n), clash = renameVal(a, v, n);
    if (clash.length) { setErr(clash); return; }
    onDone((merge ? 'Đã gộp ' : 'Đã đổi ') + v + ' → ' + n);
  };
  return <Modal size="sm" title={`Đổi / gộp giá trị ${lab(a, v)}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" onClick={go}>ĐỔI</button></>}>
    <label className="lbl" htmlFor="rv-in">Giá trị mới (trùng giá trị đã có = gộp vào đó)</label>
    <input className="fld" id="rv-in" autoFocus value={nv} onFocus={(e) => e.target.select()} onChange={(e) => setNv(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
    <p className="text-[11.5px] text-muted mt-1">Áp cho {u.ps} hàng, {u.sku} loại: tên loại đổi theo; mã SKU giữ nguyên; hoá đơn/phiếu cũ giữ tên lúc lập.</p>
    {err.length > 0 && <div className="alert bad mt-1" id="rv-err">Không gộp được: <b>{err.join(', ')}</b> đã có loại cả {v} và {nv}. Gộp hai loại có tồn làm ở Gộp mã (BOM-01).</div>}
  </Modal>;
}

/* ======================= Dòng hàng: chọn ở trên, bảng phủ hãng × phi toàn rộng (ITM-08) ======================= */
export function LineTab({ api }: { api: TabApi }) {
  /* DUYỆT WIREFRAME Dòng hàng (dong-hang.html, "đồng ý DH-1…DH-4"): ≥ 1024px 2 cột danh sách (ô tìm, / ↑↓ Enter) · chi tiết; điện thoại danh sách → chi tiết */
  const lines = allLines(), [sel, setSel] = useState(lines[0] ?? ''), [dc, setDc] = useState<{ pid: string; v: string } | null>(null), [nw, setNw] = useState(false);
  const [lq, setLq] = useState(''), [hi, setHi] = useState(0), [det, setDet] = useState(false), [renOn, setRenOn] = useState(false), [aq, setAq] = useState(''), [ci, setCi] = useState(0);
  useAdd('dong', () => setNw(true));
  const l = lines.includes(sel) ? sel : lines[0], ps = l ? lineProds(l) : [], A = ps.find((p) => p.variants)?.variants?.attrs ?? null, /* dòng có lẫn hàng thường (không loại): lấy thuộc tính từ hàng nhiều loại đầu tiên */ keys = A?.map((a) => a.key) ?? null;
  const setLine = (id: string, to: string) => { const p = products.find((x) => x.id === id)!, old = p.line; p.line = to || undefined; if (!to && old && !lineProds(old).length && !HH.lines.includes(old)) HH.lines.push(old); HH.lines = HH.lines.filter((x) => !lineProds(x).length || x !== to); setDc(null); api.re(); api.toast(to ? `Đã thêm ${p.name} vào ${to}${old ? ` (chuyển từ ${old})` : ''}` : `Đã bỏ ${p.name} khỏi ${old}`); };
  const ren = (o: string, n: string) => { n = n.trim(); setRenOn(false); if (!n || n === o) return; products.forEach((p) => { if (p.line === o) p.line = n; }); HH.lines = HH.lines.map((x) => (x === o ? n : x)); setSel(n); api.re(); api.toast('Đã đổi tên dòng hàng (áp mọi hàng trong dòng)'); };
  const phs = A ? nat(uniq(ps.flatMap((p) => Object.keys(p.variants?.stock ?? {}).map((k) => vparts(k)[0])))) : [];
  const dp = dc ? products.find((p) => p.id === dc.pid) : undefined;
  /* danh sách dòng: lọc theo tên dòng + hãng */
  const shown = lines.filter((x) => !lq.trim() || match(lq, `${x} ${lineProds(x).map((p) => p.brand).join(' ')}`)), hi0 = Math.min(hi, Math.max(0, shown.length - 1));
  const open = (x: string) => { setSel(x); setDc(null); setRenOn(false); setAq(''); setCi(0); setDet(true); };
  /* thêm hàng: hợp lệ trước; khác thuộc tính = không thêm được; dòng đã có hãng đó = chỉ cảnh báo (DH-2); đang ở dòng khác = chuyển. Chưa gõ: gợi ý ≤ 5 cùng tên bỏ hãng */
  const st0 = ps[0] ? nameStem(ps[0].name, ps[0].brand) : l ? nameStem(l) : '';
  const cand = l ? products.filter((p) => p.line !== l && p.st !== 'luu' && p.variants).map((p) => {
    const bad = keys && (p.variants!.attrs.length !== keys.length || !keys.every((k, i) => p.variants!.attrs[i]?.key === k)) ? /* đúng cùng bộ thuộc tính (trước chỉ so phần đầu: Ø × Dày lọt vào dòng chỉ có Ø) */ `khác thuộc tính (${p.variants!.attrs.map((a) => a.label).join(' × ')})` : '';
    const note = [p.brand && ps.some((x) => x.brand === p.brand) ? `dòng đã có hãng ${p.brand}` : '', p.line ? `đang ở dòng ${p.line} (thêm = chuyển)` : ''].filter(Boolean).join(' · ');
    const sm = nameStem(p.name, p.brand), like = !!st0 && (ps.length ? sm === st0 : sm.startsWith(st0));
    return { p, bad, note, sc: (bad ? 0 : 2) + (like ? 1 : 0) };
  }) : [];
  const hits = (aq.trim() ? cand.filter((x) => match(aq, `${x.p.name} ${x.p.brand} ${x.p.code}`)) : cand.filter((x) => x.sc === 3).slice(0, 5)).sort((a, b) => b.sc - a.sc).slice(0, 30), ci0 = Math.min(ci, Math.max(0, hits.length - 1));
  const addX = (x?: (typeof hits)[number]) => { if (!x || !l) return; if (x.bad) { api.toast('Không thêm được: ' + x.bad); return; } setLine(x.p.id, l); setAq(''); setCi(0); setTimeout(() => document.getElementById('ln-add')?.focus(), 30); };
  const nav = (e: KeyboardEvent<HTMLInputElement>, n: number, at: number, set: (v: number) => void, go: () => void) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (n) set((at + (e.key === 'ArrowDown' ? 1 : n - 1)) % n); }
    else if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); go(); }
  };
  return <>
    <div className="grid lg:grid-cols-[320px_1fr] gap-2.5 items-start">
      <section className={`rounded-xl border border-line bg-surface p-2 min-w-0 ${det ? 'max-lg:hidden' : ''}`} aria-label="Danh sách dòng hàng">
        <input id="ln-q" className="fld" placeholder="Tìm dòng hàng… ( / )" aria-label="Tìm dòng hàng" autoComplete="off" value={lq} onChange={(e) => { setLq(e.target.value); setHi(0); }}
          onKeyDown={(e) => nav(e, shown.length, hi0, setHi, () => shown[hi0] && open(shown[hi0]))} />
        <div id="ln-list" role="listbox" aria-label="Dòng hàng" className="mt-1.5 border border-line rounded-lg overflow-hidden max-h-[60vh] overflow-y-auto">
          {shown.map((x, i) => { const pp = lineProds(x); return <button key={x} role="option" data-line={x} aria-selected={x === l} className={`flex flex-col items-start w-full text-left px-2 py-1.5 border-b border-line last:border-b-0 cursor-pointer ${x === l ? 'sel-on' : i === hi0 && lq ? 'bg-surface-2' : 'hover:bg-surface-2'}`} onClick={() => open(x)}>
            <span className="font-semibold">{x}</span><span className="text-[11.5px] text-muted">{pp.length} hàng · {uniq(pp.map((p) => p.brand).filter(Boolean)).join(', ') || 'chưa có hàng'}</span></button>; })}
          {!shown.length && <p className="text-[12px] text-muted m-0 p-2">{lines.length ? 'Không có dòng hàng khớp.' : 'Chưa có dòng hàng.'}</p>}
        </div>
        <button className="btn sm add mt-1.5" id="ln-new" onClick={() => setNw(true)}>+ Dòng hàng mới · Alt+A</button>
      </section>
      <section className={`rounded-xl border border-line bg-surface p-2.5 min-w-0 ${det ? '' : 'max-lg:hidden'}`} aria-label="Chi tiết dòng hàng" data-testid="ln-det">
        {!l ? <div className="py-8 text-center text-muted">Chưa có dòng hàng · Alt+A để thêm</div> : <>
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
            <button className="btn sm lg:hidden" id="ln-back" onClick={() => setDet(false)}>‹ Dòng hàng</button>
            {renOn ? <><input key={l} className="fld flex-[1_1_200px] min-w-0" id="l-name" aria-label="Tên dòng hàng (đổi tên áp mọi hàng)" defaultValue={l} autoFocus onFocus={(e) => e.target.select()}
              onKeyDown={(e) => { if (e.key === 'Enter') ren(l, e.currentTarget.value); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setRenOn(false); } }} onBlur={(e) => ren(l, e.target.value)} /></>
              : <><h2 className="text-[16px] font-bold m-0" id="ln-title">{l}</h2><button className="btn sm" id="ln-renb" onClick={() => setRenOn(true)}>Đổi tên</button></>}
            <span className="flex-1" /><a className="btn sm" href="#/"><Table2 />Bảng giá trên POS (Alt+B)</a>
          </div>
          <p className="text-[11.5px] text-muted mb-1.5">Gom hàng cùng loại của nhiều thương hiệu để so giá. {A && <>Khối theo <b>{A[0].label}</b>, so theo <b>{A[1]?.label ?? '—'}</b>. </>}Bấm số trong ô để xem / sửa giá từng loại của hãng ở cột đó (sửa tại chỗ, lưu ở thanh dưới).</p>
          {ps.length > 0 && A && <>
            <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse" data-testid="l-cov"><thead><tr className="border-b border-line"><Th>Thương hiệu · hàng</Th>{phs.map((v) => <th key={v} className="text-center text-[11.5px] font-medium text-muted px-1">{lab(A[0], v)}</th>)}<Th /></tr></thead>
              <tbody>{ps.map((p) => <tr key={p.id} data-p={p.id} className="border-b border-line"><td className="py-1"><b>{p.brand || '— chưa có thương hiệu'}</b><br /><span className="text-[11.5px] text-muted">{p.name}{!p.variants && ' · hàng thường (không có loại)'}</span></td>
                {phs.map((v) => { const n = Object.keys(p.variants?.stock ?? {}).filter((k) => vparts(k)[0] === v).length, on = dc?.pid === p.id && dc.v === v; return <td key={v} className="text-center">{n ? <button className={`btn sm min-w-10 ${on ? 'pri' : ''}`} data-testid="cc" aria-pressed={on} aria-label={`${p.brand || p.name} ${lab(A[0], v)}: ${n} loại`} onClick={() => setDc({ pid: p.id, v })}>{n}</button> : <span className="text-muted">—</span>}</td>; })}
                <td><button className="btn sm ghost" onClick={() => setLine(p.id, '')}>Bỏ khỏi dòng</button></td></tr>)}</tbody></table></div>
            <p className="text-[11.5px] text-muted">Số trong ô = số loại hãng có ở cột đó; "—" = hãng không có.</p>
            {dp && dc && <div className="rounded-xl border border-line bg-surface p-2.5 my-2" data-testid="l-cell"><h3 className="font-bold mb-1">{dp.brand || dp.name} · {lab(A[0], dc.v)} <span className="text-[11.5px] text-muted font-normal">(sửa tại chỗ, lưu ở thanh dưới)</span></h3>
              <table className="qt w-full"><thead><tr><th>Loại</th><th className="nr">Giá lẻ</th><th className="nr">Vốn</th><th className="nr">Tồn</th><th>Hãng khác cùng loại</th></tr></thead>
                <tbody>{vkeys(dp).filter((k) => vparts(k)[0] === dc.v).map((k) => <tr key={k}><td><b>{vnE(dp, k)}</b></td><td className="nr"><Cell p={dp} k={k} f="base" t="m" ch={api.ch} setCh={api.setCh} onEsc={() => {}} /></td>
                  <td className="nr text-[11.5px] text-muted">{dp.variants!.price[k] ? fmt(costOf(dp, k)) : '—'}</td><td className="nr"><Cell p={dp} k={k} f="stock" t="n" ch={api.ch} setCh={api.setCh} onEsc={() => {}} /></td>
                  <td className="text-[11.5px] text-muted">{ps.filter((o) => o !== dp).map((o) => (o.variants?.price[k] ? `${o.brand} ${fmt(o.variants.price[k])}` : '')).filter(Boolean).join(' · ') || '—'}</td></tr>)}</tbody></table></div>}
          </>}
          <h4 className="font-semibold mt-2.5 mb-1">Thêm hàng vào dòng</h4>
          <input id="ln-add" className="fld" placeholder="Gõ tên / hãng / mã hàng để thêm · ↑↓ Enter" aria-label="Thêm hàng vào dòng" autoComplete="off" value={aq}
            onChange={(e) => { setAq(e.target.value); setCi(0); }} onKeyDown={(e) => nav(e, hits.length, ci0, setCi, () => addX(hits[ci0]))} />
          <div id="ln-dd" role="listbox" aria-label="Hàng có thể thêm" className="border border-line border-t-0 rounded-b-lg max-h-72 overflow-y-auto">
            {!aq.trim() && <div className="text-[11.5px] text-muted px-2 py-1 border-b border-line">{hits.length ? 'Gợi ý: có thể cùng dòng (cùng thuộc tính, tên bỏ hãng giống)' : 'Chưa có gợi ý · gõ để tìm hàng'}</div>}
            {hits.map((x, i) => <button key={x.p.id} role="option" data-cand={x.p.id} aria-selected={i === ci0} aria-disabled={!!x.bad} className={`flex items-center gap-2 w-full text-left px-2 py-1.5 border-b border-line last:border-b-0 ${x.bad ? 'text-muted cursor-default' : 'cursor-pointer hover:bg-surface-2'} ${i === ci0 ? 'bg-primary/10' : ''}`}
              onMouseDown={(e) => e.preventDefault()} onClick={() => addX(x)}>
              <span className="flex-1 min-w-0">{x.p.name} <span className="text-[11.5px] text-muted">{x.p.brand}{x.p.variants && ' · ' + x.p.variants.attrs.map((a) => a.label).join(' × ')}{x.bad ? ' · không thêm được: ' + x.bad : x.note ? ' · ⚠ ' + x.note : ''}</span></span>
              {!x.bad && <span className="text-[11.5px] text-add font-semibold">＋ Thêm</span>}</button>)}
            {aq.trim() && !hits.length && <p className="text-[12px] text-muted m-0 px-2 py-1.5">Không có hàng khớp "{aq.trim()}"</p>}
          </div>
          {!ps.length && <button className="btn ghost mt-2" onClick={() => { HH.lines = HH.lines.filter((x) => x !== l); setSel(''); setDet(false); api.re(); }}>Xoá dòng hàng</button>}
        </>}
      </section>
    </div>
    {nw && <NewName title="Dòng hàng mới" lb="Tên (VD Co PPR)" id="nl-n" note="Sau đó gõ tên hàng các hãng để thêm vào dòng. Hàng phải có cùng thuộc tính (VD Đường kính × Độ dày)." onClose={() => setNw(false)}
      onDone={(n) => { if (!allLines().includes(n)) HH.lines.push(n); setNw(false); setLq(''); open(n); api.re(); api.toast('Đã thêm dòng hàng ' + n + ' · gõ tên hàng để thêm vào'); setTimeout(() => document.getElementById('ln-add')?.focus(), 60); }} />}
  </>;
}
function NewName({ title, lb, id, note, warn, ok = 'THÊM', onClose, onDone }: { title: string; lb: string; id: string; note?: ReactNode; warn?: ReactNode; ok?: string; onClose: () => void; onDone: (n: string) => void }) {
  const [n, setN] = useState(''), go = () => n.trim() && onDone(n.trim());
  return <Modal size="sm" title={title} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" onClick={go}>{ok}</button></>}>
    <label className="lbl" htmlFor={id}>{lb}</label><input className="fld" id={id} autoFocus value={n} onChange={(e) => setN(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
    {warn}{note && <p className="text-[11.5px] text-muted mt-1.5">{note}</p>}
  </Modal>;
}

/* ======================= Nhóm hàng: bảng cây toàn rộng, sửa tại ô (H5 · CAT-01..06 · ITM-09/14/20/22) =======================
   Chữ xám = kế thừa nhóm cha / cửa hàng, chữ đậm = đặt riêng. Phím: ↑↓ ở ô tên đổi dòng · → / ← ở nút ▾ (hoặc ô tìm đang trống) mở / đóng nhánh */
export function CatTab({ api }: { api: TabApi }) {
  const [q, setQ] = useState(''), [sel, setSel] = useState(cats[0]?.id ?? ''), [col, setCol] = useState<Record<string, boolean>>({}), [sm, setSm] = useState(''); /* cats có thể trống (mới cài / vừa xoá sạch) */
  const [dlg, setDlg] = useState<{ k: 'new'; pid: string | null } | { k: 'mv' } | null>(null), [kh, setKh] = useState<Category | null>(null);
  useAdd('nhom', () => setDlg({ k: 'new', pid: null }));
  const all = flat(), hidden = (x: Flat) => { let y = x.par ? catOf(x.par.id) : undefined; while (y) { if (col[y.c.id]) return true; y = y.par ? catOf(y.par.id) : undefined; } return false; };
  const vis = all.filter((x) => (q ? match(q, pathOf(x.c.id)) : !hidden(x))), cur: Flat | undefined = catOf(sel) ?? all[0];
  const cfg = (c: Category, k: 'cost' | 'war' | 'pre' | 'warN', v: string) => { c.cfg ??= {}; if (v) (c.cfg as Record<string, string>)[k] = v; else delete c.cfg[k]; api.re(); api.toast(`${c.name}: áp cho ${inCat(c.id, true).length} hàng trong nhánh (hàng đặt riêng giữ nguyên)`); };
  const tog = (id: string, v?: boolean) => { setCol({ ...col, [id]: v ?? !col[id] }); setSel(id); setTimeout(() => (document.querySelector(`tr[data-cat="${id}"] [data-testid=c-tog]`) as HTMLElement | null)?.focus()); };
  const war = (c: Category, iw: string, el: HTMLInputElement) => {
    const r = warParse(el.value); if (r.k === 'err') { el.classList.add('bad'); api.toast(r.err ?? 'Gõ sai bảo hành'); return; }
    el.classList.remove('bad'); let v = r.k === 'inh' ? '' : r.k === 'none' ? 'Không' : r.text!; if (v && sameWar(v, iw)) v = '';
    if (v !== (c.cfg?.war ?? '')) cfg(c, 'war', v);
  };
  const nameKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault(); const a = [...document.querySelectorAll<HTMLInputElement>('.ct .cni')], n = a[a.indexOf(e.currentTarget) + (e.key === 'ArrowUp' ? -1 : 1)]; n?.focus();
  };
  return <>
    <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
      <Search q={q} setQ={setQ} ph="Tìm nhóm (không dấu, đảo từ) · ↑↓ chọn · → mở / ← đóng nhánh" list={vis.map((y) => y.c.id)} sel={cur?.c.id ?? ''} setSel={setSel}
        onKey={(e) => { if (cur && !q && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !isLeaf(cur.c)) { e.preventDefault(); setCol({ ...col, [cur.c.id]: e.key === 'ArrowLeft' }); } }} />
      <button className="btn sm" onClick={() => setCol({})}>Mở hết</button>
      <button className="btn sm" onClick={() => setCol(Object.fromEntries(all.filter((y) => !isLeaf(y.c)).map((y) => [y.c.id, true])))}>Thu hết</button>
      <span className="flex-1" /><XlBtn kind="nhom" title="Nhóm hàng" unit="nhóm" all={all.length} filt={q ? vis.map((y) => y.c.id) : null} imp={['nhom']} tpl />
    </div>
    <div className="ttw"><table className="ct" data-testid="cat-t"><thead><tr><th>Nhóm <span className="font-normal">(3 cấp, hàng chỉ ở nhóm lá)</span></th><th className="!text-right">Số hàng</th><th>Vốn</th><th>Bảo hành</th><th>Điều kiện BH riêng</th><th>Lượng nhỏ</th><th>Kích thước</th><th>Bộ mẫu hàng mới</th><th /></tr></thead>
      <tbody>{vis.map((x) => {
        const c = x.c, id = c.id, cf = c.cfg ?? {}, leaf = isLeaf(c), n = inCat(id, true).length, on = id === cur?.c.id;
        const ic = x.par ? inherit(x.par.id, 'cost') : { v: shop.cost, from: 'cửa hàng' }, iw = x.par ? inherit(x.par.id, 'war') : { v: shop.war, from: 'cửa hàng' }, icv = ic.v as 'bq' | 'cd';
        const ip = x.par ? inherit(x.par.id, 'pre') : { v: '', from: '' }, ipp = presetOf(ip.v), ism = x.par ? smInh(x.par.id) : { v: [], from: '' };
        const smt = cf.small ? (cf.small.length ? `riêng · ${cf.small.length} mốc` : 'tắt') : ism.v.length ? `theo ${ism.from} · ${ism.v.length} mốc` : '—';
        return <Fragment key={id}>
          <tr data-cat={id} className={on ? 'on' : ''}>
            <td><span className="inline-flex items-center gap-1 w-full" style={{ paddingLeft: (x.d - 1) * 22 }}>
              {leaf ? <span className="w-7 text-center text-muted" aria-hidden>·</span> : <button className="btn sm ghost !h-7 !w-7 !px-0" data-testid="c-tog" aria-expanded={!col[id]} aria-label={`${col[id] ? 'Mở' : 'Đóng'} nhánh ${c.name}`}
                onClick={() => tog(id)} onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); tog(id, e.key === 'ArrowLeft'); } }}>{col[id] ? <ChevronRight /> : <ChevronDown />}</button>}
              <input key={c.name} className="fld cni !h-8 flex-1 min-w-[120px] max-w-[280px]" defaultValue={c.name} aria-label={`Tên nhóm ${c.name} (cấp ${x.d})`} onFocus={() => setSel(id)} onKeyDown={nameKey}
                onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== c.name) { c.name = v; api.re(); api.toast('Đã đổi tên nhóm'); } }} /></span></td>
            <td className="text-right"><button className="btn sm ghost" data-testid="c-n" title={leaf ? 'Hàng trong nhóm: mở Sản phẩm đã lọc' : 'Hàng cả nhánh: mở Sản phẩm đã lọc'} onClick={() => api.filterSp({ cat: id })}>{n} hàng →</button></td>
            <td><select className={`fld !h-8 !w-auto ${cf.cost ? 'own' : 'inh0'}`} aria-label={'Cách tính vốn ' + c.name} value={cf.cost && cf.cost !== icv ? cf.cost : ''} onFocus={() => setSel(id)} onChange={(e) => cfg(c, 'cost', e.target.value)}>
              <option value="">{cf.cost ? `Theo ${ic.from}: ${CMN[icv]}` : `${CMN[icv]} (theo ${ic.from})`}</option>
              {(['bq', 'cd'] as const).filter((k) => k !== icv).map((k) => <option key={k} value={k}>{CMN[k]}</option>)}</select></td>
            <td><input key={cf.war ?? ''} className={`fld !h-8 !w-32 ${cf.war ? 'own' : 'inh0'}`} aria-label={`Bảo hành ${c.name}: gõ 12, 7n, k = không, trống = kế thừa`} title={`Gõ 12 (tháng) · 7n (ngày) · k = không · trống = theo ${iw.from}`}
              placeholder={`${warShort(iw.v)} (kế thừa)`} defaultValue={cf.war ? warShort(cf.war) : ''} onFocus={() => setSel(id)} onBlur={(e) => war(c, iw.v, e.target)} onKeyDown={(e) => { if (e.key === 'Enter') war(c, iw.v, e.currentTarget); }} /></td>
            <td>{(() => { const iwn = x.par ? inherit(x.par.id, 'warN') : { v: '', from: '' }, keep = (el: HTMLInputElement) => { const v = el.value.trim().slice(0, 150); if (v !== (cf.warN ?? '')) cfg(c, 'warN', v === iwn.v ? '' : v); }; /* DV-4 */
              return <input key={cf.warN ?? ''} className={`fld !h-8 !w-56 ${cf.warN ? 'own' : 'inh0'}`} maxLength={150} aria-label={`Điều kiện BH riêng ${c.name}: in dưới tên món, trống = kế thừa`} title={iwn.v ? `Trống = theo ${iwn.from}: ${iwn.v}` : 'Trống = chỉ in quy định chung'}
                placeholder={iwn.v ? `${iwn.v} (kế thừa)` : 'không có'} defaultValue={cf.warN ?? ''} onFocus={() => setSel(id)} onBlur={(e) => keep(e.target)} onKeyDown={(e) => { if (e.key === 'Enter') keep(e.currentTarget); }} />; })()}</td>
            <td><button className={`btn sm ghost ${cf.small ? 'own' : 'inh0'}`} data-testid="c-sm" aria-expanded={sm === id} onClick={() => { setSm(sm === id ? '' : id); setSel(id); }}>{smt}{sm === id ? <ChevronDown className="rotate-180" /> : <ChevronDown />}</button></td>
            <td>{(() => { const kh = khuonOf(id).k; return <button className={`btn sm ghost ${cf.sz ? 'own' : 'inh0'}`} data-testid="c-kt" title="Khuôn kích thước: tên từng số, số bắt buộc, đơn vị" onClick={() => { setSel(id); setKh(c); }}>
              {kh ? `${kh.k.join(' × ')}${kh.u ? ' · ' + kh.u : ''}${cf.sz ? '' : ' (theo ' + khuonOf(id).from + ')'}` : '—'}</button>; })()}</td>
            <td><select className={`fld !h-8 !w-auto max-w-[240px] ${cf.pre ? 'own' : 'inh0'}`} aria-label={'Bộ mẫu ' + c.name} value={cf.pre ?? ''} onFocus={() => setSel(id)} onChange={(e) => cfg(c, 'pre', e.target.value)}>
              <option value="">{ipp ? `theo ${ip.from}: ${ipp.x.n}` : 'không có'}</option>{presetItems().map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}</select></td>
            <td className="cacts">
              <button className="btn sm ghost !px-1.5" aria-label={'Thêm nhóm con của ' + c.name} title={x.d >= 3 ? 'Tối đa 3 cấp (CAT-01)' : '＋ Nhóm con'} disabled={x.d >= 3} onClick={() => setDlg({ k: 'new', pid: id })}><Plus /></button>
              <button className="btn sm ghost !px-1.5" aria-label={'Chuyển nhánh ' + c.name} title="Chuyển nhánh…" onClick={() => { setSel(id); setDlg({ k: 'mv' }); }}><ArrowRightLeft /></button>
              <button className="btn sm ghost !px-1.5" aria-label={'Xoá nhóm ' + c.name} disabled={n > 0 || !leaf || c.id === 'khac'} title={c.id === 'khac' ? 'Nhóm mặc định cho hàng mới: đổi tên được, không xoá được' : n ? `Nhóm còn ${n} hàng: chuyển hàng trước` : !leaf ? 'Còn nhóm con' : 'Xoá nhóm'}
                onClick={() => { const d = detach(id); setSel(cats[0]?.id ?? ''); api.re(); api.toast('Đã xoá nhóm ' + d?.name); }}><X /></button></td></tr>
          {sm === id && <tr className="sub" data-testid="c-sub"><td colSpan={9}><CatSmall c={c} par={x.par?.id ?? null} ex={exampleOf(inCat(id, true))} save={(m) => { api.re(); if (m) api.toast(m); }} /></td></tr>}
        </Fragment>;
      })}
        {!vis.length && <tr><td colSpan={9}><div className="py-8 text-center text-muted" data-testid="cat-empty">{q ? 'Không có nhóm nào khớp' : <>Chưa có nhóm hàng nào.<br />Bấm <b>＋ Thêm nhóm</b> để tạo nhóm đầu tiên (hàng chỉ nằm ở nhóm lá, tối đa 3 cấp).</>}</div></td></tr>}</tbody></table></div>
    <p className="text-[11.5px] text-muted mt-1.5">Chữ <span className="text-muted">xám</span> = kế thừa nhóm cha / cửa hàng; chữ <b>đậm</b> = nhóm này đặt riêng (kế thừa xuống nhóm con và hàng; hàng đặt riêng giữ nguyên). Nhóm đã có nhóm con thì không chứa hàng trực tiếp (CAT-02).</p>
    {kh && <KhuonBox c={kh} onClose={() => setKh(null)} onSaved={(m) => { api.re(); api.toast(m); }} />}
    {dlg?.k === 'new' && (() => {
      const par = dlg.pid ? catOf(dlg.pid)!.c : null, n = par ? inCat(par.id, false).length : 0;
      return <NewName title={par ? 'Nhóm con của ' + par.name : 'Nhóm cấp 1'} lb="Tên nhóm" id="nc-n" ok={'THÊM' + (n ? ` & CHUYỂN ${n} HÀNG` : '')} onClose={() => setDlg(null)}
        warn={n > 0 && <div className="alert warn mt-2" data-testid="nc-move"><span><b>{par!.name}</b> đang có {n} hàng. Nhóm đã có nhóm con thì không chứa hàng trực tiếp (CAT-02): {n} hàng sẽ được <b>chuyển vào nhóm con mới</b> này.</span></div>}
        onDone={(nm) => { const nc: Category = { id: 'c' + Date.now(), name: nm }; if (par) { inCat(par.id, false).forEach((p) => { p.cat = nc.id; }); (par.children ??= []).push(nc); setCol({ ...col, [par.id]: false }); } else cats.push(nc); setSel(nc.id); setDlg(null); api.re(); api.toast('Đã thêm nhóm ' + nm); }} />;
    })()}
    {dlg?.k === 'mv' && cur && <MoveCat c={cur.c} onClose={() => setDlg(null)} onDone={(t) => { setDlg(null); api.re(); api.toast(t); }} />}
  </>;
}
/* CAT-03 chuyển nhánh: chỉ nơi đến hợp lệ (không vòng lặp, ≤ 3 cấp, không vào nhóm lá đang có hàng) */
function MoveCat({ c, onClose, onDone }: { c: Category; onClose: () => void; onDone: (t: string) => void }) {
  const [to, setTo] = useState(''), own = branch(c), h = height(c);
  let bad = 0;
  const opts = [{ v: '_root', t: '(Cấp 1)', top: true }, ...flat().filter((y) => { if (own.includes(y.c.id) || y.d + h > 3) return false; if (isLeaf(y.c) && inCat(y.c.id, false).length) { bad++; return false; } return true; }).map((y) => ({ v: y.c.id, t: y.c.name, s: y.par ? pathOf(y.par.id) : 'cấp 1' }))];
  const go = () => { if (!to) return; const d = detach(c.id)!; if (to !== '_root') (catOf(to)!.c.children ??= []).push(d); else cats.push(d); onDone(`Đã chuyển ${d.name} → ${to === '_root' ? 'cấp 1' : pathOf(to)}`); };
  return <Modal size="sm" title={'Chuyển nhánh ' + c.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" disabled={!to} onClick={go}>CHUYỂN</button></>}>
    <p className="text-[11.5px] text-muted mt-0">Chuyển cả nhánh ({inCat(c.id, true).length} hàng). Chỉ liệt kê nơi đến hợp lệ: tối đa 3 cấp, không vòng lặp (CAT-03){bad ? `; ẩn ${bad} nhóm lá đang có hàng` : ''}.</p>
    <label className="lbl" htmlFor="mv-to">Nơi đến (gõ tìm)</label>
    <Combo id="mv-to" label="Nơi đến" type="cat" items={() => opts} value={to} onPick={setTo} />
  </Modal>;
}

/* ======================= Bộ ghim: các bộ là tab ngang, xem trước như lưới POS (PNS-01..12 · ITM-10) ======================= */
export function PinTab({ api }: { api: TabApi }) {
  const [sel, setSel] = useState(pinned[0]?.id ?? ''), [q, setQ] = useState(''), drag = useRef(-1);
  useAdd('ghim', () => { const s = { id: 's' + Date.now(), name: 'Bộ ghim mới', enabled: false, items: [], from: '', to: '', lunar: false }; pinned.push(s); setSel(s.id); api.re(); setTimeout(() => { const n = document.getElementById('g-name') as HTMLInputElement | null; n?.focus(); n?.select(); }, 30); });
  const s = setOf(sel) ?? pinned[0], hits = s ? pinHits(q, s.items) : [];
  const add = (it: string) => { if (!s) return; if (s.items.length >= 60) { api.toast('Tối đa 60 mục mỗi bộ (PNS-10)'); return; } s.items.push(it); setQ(''); api.re(); api.toast('Đã ghim: ' + itemTxt(it).n); document.getElementById('g-add')?.focus(); };
  const mv = (i: number, d: number) => { const a = s!.items, x = a.splice(i, 1)[0]; a.splice(i + d, 0, x); api.re(); setTimeout(() => { const b = document.getElementById(`pv-${d < 0 ? 'l' : 'r'}-${i + d}`) as HTMLButtonElement | null; (b && !b.disabled ? b : document.getElementById(`pv-${d < 0 ? 'r' : 'l'}-${i + d}`))?.focus(); }); };
  return <>
    <p className="text-[11.5px] text-muted mb-1.5">Bật/tắt một chạm; bật nhiều bộ cùng lúc. Không bộ nào bật thì POS ẩn thanh tab (PNS-04). Chỉ đổi hiển thị trên POS, không đổi giá/tồn (PNS-06).</p>
    <div className="flex flex-wrap gap-1.5 mb-2" data-testid="g-sets">{pinned.map((x, i) => <div key={x.id} className={`pset flex items-center gap-0.5 rounded-lg border p-0.5 ${x.id === s?.id ? 'border-fg shadow-[var(--sh)]' : 'border-line'}`}>
      <button className="btn ghost" id={'ps-' + i} aria-pressed={x.id === s?.id} onClick={() => setSel(x.id)}><b>{x.name}</b> <span className="text-[11.5px] text-muted">{x.items.length} mục{x.from ? ` · ${x.from}→${x.to}` : ''}</span></button>
      <button className={`btn sm ${x.enabled ? 'pri' : ''}`} id={'pt-' + i} aria-pressed={x.enabled} aria-label={`${x.name}: ${x.enabled ? 'đang bật' : 'tắt'}`} data-testid="pin-on" onClick={() => { x.enabled = !x.enabled; api.re(); api.toast(`${x.name}: ${x.enabled ? 'đã bật (hiện tab trên POS)' : 'đã tắt (vẫn lưu)'}`); }}>{x.enabled ? 'Đang bật' : 'Tắt'}</button></div>)}</div>
    {s && <div key={s.id}>
      <div className="grid sm:grid-cols-3 gap-2">
        <div><label className="lbl" htmlFor="g-name">Tên bộ</label><input className="fld" id="g-name" defaultValue={s.name} onBlur={(e) => { if (e.target.value.trim()) { s.name = e.target.value.trim(); api.re(); } }} /></div>
        <div className="sm:col-span-2"><span className="lbl">Lịch tự động (tuỳ chọn, PNS-09)</span><div className="flex flex-wrap items-center gap-1.5">
          <input className="fld !w-28" aria-label="Từ ngày" placeholder="từ dd/mm" defaultValue={s.from} onBlur={(e) => { s.from = e.target.value; api.re(); }} />
          <input className="fld !w-28" aria-label="Đến ngày" placeholder="đến dd/mm" defaultValue={s.to} onBlur={(e) => { s.to = e.target.value; api.re(); }} />
          <label className="text-[12px] flex items-center gap-1"><input type="checkbox" checked={s.lunar} onChange={(e) => { s.lunar = e.target.checked; api.re(); }} /> âm lịch</label></div></div>
      </div>
      <div className="flex items-center gap-1.5 mt-2"><input className="fld flex-1" id="g-add" autoComplete="off" placeholder="Thêm: gõ hàng, loại (ong hoa sen 21 1.8) hoặc nhóm (nhom van) rồi Enter" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (hits[0]) add(hits[0].it); } }} /><span className="text-[11.5px] text-muted">{s.items.length}/60</span></div>
      {hits.length > 0 && <div className="border border-line rounded mt-1" id="g-hits">{hits.map((h, i) => <button key={h.it} className={`block w-full text-left px-2 py-1.5 border-b border-line cursor-pointer ${i ? 'hover:bg-surface-2' : 'bg-surface-2 font-semibold'}`} onClick={() => add(h.it)}>{h.n}</button>)}</div>}
      <h4 className="font-semibold mt-2.5">Xem trước trên POS (thứ tự từ trái sang phải)</h4>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-1.5 mt-1.5" data-testid="g-items">
        {s.items.map((it, i) => { const t = itemTxt(it); return <div key={it} className="pvt flex flex-col gap-0.5 rounded-lg border border-line bg-surface p-2 cursor-grab min-w-0" draggable data-i={i}
          onDragStart={() => { drag.current = i; }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const d = drag.current; if (d < 0 || d === i) return; const a = s.items, x = a.splice(d, 1)[0]; a.splice(i, 0, x); drag.current = -1; api.re(); }}>
          <span className="text-[11px] text-muted">{i + 1} · {t.k}</span><b className="break-words">{t.n}</b><span className="text-[11.5px] text-muted">{t.p}{t.st && <> · {t.st === 'hết hàng' ? <span className="tag bad">hết hàng</span> : t.st}</>}</span>
          <span className="flex gap-1"><button className="btn sm" id={'pv-l-' + i} aria-label={'Đưa lên trước: ' + t.n} disabled={!i} onClick={() => mv(i, -1)}>◀</button><button className="btn sm" id={'pv-r-' + i} aria-label={'Đưa ra sau: ' + t.n} disabled={i === s.items.length - 1} onClick={() => mv(i, 1)}>▶</button>
            <button className="btn sm ghost" aria-label={'Bỏ ' + t.n} onClick={() => { const x = s.items.splice(i, 1)[0]; api.re(); api.undo('Đã bỏ ' + t.n, () => s.items.splice(i, 0, x)); }}>✕</button></span></div>; })}
        {!s.items.length && <div className="col-span-full py-6 text-center text-muted">Bộ trống: thêm bằng ô tìm ở trên</div>}
      </div>
      <p className="text-[11.5px] text-muted mt-1">Kéo thả ô (chuột / cảm ứng) hoặc ◀ ▶ (bàn phím: Tab tới nút, Enter) để đổi thứ tự.</p>
      <div className="flex gap-1.5 mt-1.5">
        <button className="btn" onClick={() => { const c = structuredClone(s); c.id = 's' + Date.now(); c.name = s.name + ' (bản sao)'; c.enabled = false; pinned.push(c); setSel(c.id); api.re(); api.toast('Đã nhân bản (đang tắt)'); }}><Copy />Nhân bản bộ</button>
        <button className="btn ghost" onClick={() => { const i = pinned.indexOf(s), x = pinned.splice(i, 1)[0]; setSel(pinned[0]?.id ?? ''); api.re(); api.undo('Đã xoá bộ ' + x.name, () => pinned.splice(i, 0, x)); }}>✕ Xoá bộ</button>
      </div>
    </div>}
  </>;
}

/* HH-9C3 (DUYỆT WIREFRAME hh-9.html, "đồng ý HH-9" 2026-11-14): tab Thương hiệu · danh sách (ô tìm, ↑↓ Enter) → sửa tên · trùng tên (không phân biệt hoa thường)
   → chọn sẵn Gộp · Gộp vào thương hiệu có sẵn · Xoá (hỏi lại, gỡ khỏi hàng, không xoá hàng). Chỉ Chủ / Người nhà; hoàn tác ở thông báo.
   ponytail: đổi trên danh mục rồi máy gửi từng hàng như sửa hàng (sync.push) — thương hiệu nhiều nghìn hàng thì thêm API đổi hàng loạt. */
export function BrandTab({ api }: { api: TabApi }) {
  const mgr = api.role !== 'nv', all = nat(uniq(products.filter((p) => p.st !== 'luu').map((p) => p.brand).filter(Boolean)));
  const of = (b: string) => products.filter((p) => p.brand === b && p.st !== 'luu');
  const [q, setQ] = useState(''), [hi, setHi] = useState(0), [ed, setEd] = useState<string | null>(null), [nm, setNm] = useState(''), [to, setTo] = useState(''), [err, setErr] = useState('');
  const shown = all.filter((b) => !q.trim() || match(q, b)), hi0 = Math.min(hi, Math.max(0, shown.length - 1));
  const open = (b: string) => { if (!mgr) { api.toast('Sửa thương hiệu: Chủ / Người nhà'); return; } setEd(b); setNm(b); setTo(''); setErr(''); setTimeout(() => (document.getElementById('br-n') as HTMLInputElement | null)?.select(), 20); };
  const close = () => { const b = ed; setEd(null); setTimeout(() => document.querySelector<HTMLElement>(`[data-br="${CSS.escape(b ?? '')}"]`)?.focus(), 20); };
  /* đổi brand trên các hàng (gộp = đổi sang tên có sẵn, xoá = '') · nhật ký ở thông báo + hoàn tác */
  const apply = (from: string, next: string, txt: string) => {
    const ps = products.filter((p) => p.brand === from), old = ps.map((p) => [p, p.brand] as const);
    ps.forEach((p) => { p.brand = next; });
    setEd(null); api.re();
    api.undo(`${txt} · ${ps.length} hàng`, () => old.forEach(([p, b]) => { p.brand = b; }));
  };
  const save = () => {
    const n = nm.trim(), b = ed!;
    if (!n) { setErr('Gõ tên thương hiệu (muốn bỏ thì bấm Xoá)'); return; }
    if (n === b) { close(); return; }
    const dup = all.find((x) => x !== b && norm(x) === norm(n));
    if (dup) { setTo(dup); setErr(`"${dup}" đã có: chọn Gộp để chuyển ${of(b).length} hàng sang`); setTimeout(() => document.getElementById('br-g')?.focus(), 20); return; }
    apply(b, n, `Đã đổi thương hiệu ${b} → ${n}`);
  };
  const merge = (into: string) => { if (!into || into === ed) return; apply(ed!, into, `Đã gộp ${ed} vào ${into}`); };
  const del = () => { if (confirm(`Xoá thương hiệu "${ed}"? ${of(ed!).length} hàng sẽ không còn thương hiệu (hàng giữ nguyên).`)) apply(ed!, '', `Đã xoá thương hiệu ${ed}`); };
  return <div className="grid lg:grid-cols-[360px_1fr] gap-2.5 items-start" data-testid="br-tab">
    <section className={`rounded-xl border border-line bg-surface p-2 min-w-0 ${ed ? 'max-lg:hidden' : ''}`} aria-label="Danh sách thương hiệu">
      <input id="br-q" className="fld" placeholder="Tìm thương hiệu… ( / )" aria-label="Tìm thương hiệu" autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setHi(0); }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (shown.length) setHi((hi0 + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length); } else if (e.key === 'Enter' && shown[hi0]) { e.preventDefault(); open(shown[hi0]); } }} />
      <div role="listbox" aria-label="Thương hiệu" className="mt-1.5 border border-line rounded-lg overflow-hidden max-h-[60vh] overflow-y-auto">
        {shown.map((b, i) => <button key={b} role="option" data-br={b} aria-selected={b === ed || (!ed && i === hi0 && !!q)} onClick={() => open(b)}
          className={`flex w-full items-center gap-2 text-left px-2 py-1.5 border-b border-line last:border-b-0 cursor-pointer hover:bg-surface-2 ${b === ed ? 'bg-primary/10' : ''}`}>
          <span className="flex-1 min-w-0 font-semibold break-words">{b}</span><span className="text-[11.5px] text-muted whitespace-nowrap">{of(b).length} hàng</span></button>)}
        {!shown.length && <p className="text-[12px] text-muted m-0 p-2">{all.length ? 'Không có thương hiệu khớp.' : 'Chưa có thương hiệu (gõ ở hồ sơ hàng).'}</p>}
      </div>
      <p className="text-[11.5px] text-muted mt-1.5 mb-0">{mgr ? 'Enter / bấm để sửa tên, gộp, xoá. Thương hiệu mới: gõ ở hồ sơ hàng.' : 'Nhân viên: chỉ xem.'}</p>
    </section>
    {ed != null && <section className="rounded-xl border border-line bg-surface p-2.5 min-w-0 flex flex-col gap-2" aria-label={'Sửa thương hiệu ' + ed} data-testid="br-ed"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}>
      <div className="flex flex-wrap items-center gap-1.5"><button className="btn sm lg:hidden" onClick={close}>‹ Thương hiệu</button><b className="text-[15px] break-words min-w-0">{ed}</b><span className="text-[12px] text-muted">{of(ed).length} hàng</span>
        <button className="btn sm ghost ml-auto" onClick={() => api.filterSp({ brand: ed })}>Xem hàng</button></div>
      <label className="lbl !m-0" htmlFor="br-n">Tên thương hiệu</label>
      <input id="br-n" className="fld" value={nm} autoComplete="off" onChange={(e) => { setNm(e.target.value); setErr(''); setTo(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }} />
      <div className="flex flex-wrap items-center gap-1.5">
        <button className="btn pri" id="br-save" onClick={save}>Lưu tên · Enter</button>
        <Combo id="br-to" label="Gộp vào thương hiệu" ph="Gộp vào thương hiệu…" className="!w-[220px] max-w-full" items={() => all.filter((x) => x !== ed).map((x) => ({ v: x, t: x, s: of(x).length + ' hàng' }))} value={to} onPick={setTo} />
        <button className="btn" id="br-g" disabled={!to} onClick={() => merge(to)}>Gộp{to ? ` vào ${to}` : ''}</button>
        <button className="btn ghost text-danger ml-auto" id="br-del" onClick={del}>Xoá thương hiệu</button>
      </div>
      {err && <div className="text-[12px] text-danger font-semibold" role="alert" data-testid="br-err">{err}</div>}
      <p className="text-[11.5px] text-muted m-0">Đổi tên / gộp / xoá áp mọi hàng của thương hiệu này; chứng từ cũ giữ nguyên. Esc đóng.</p>
    </section>}
  </div>;
}
