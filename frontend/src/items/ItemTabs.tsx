/* Hàng hoá · các tab ngoài Sản phẩm: Thuộc tính dùng chung (ITM-07/20), Dòng hàng (ITM-08), Nhóm hàng (ITM-09/14/20/22), Bộ ghim (ITM-10).
   Bố cục: Thuộc tính = bảng toàn rộng mở rộng tại chỗ (H6), Nhóm = bảng cây toàn rộng sửa tại ô (H5) (bước 5, DUYỆT WIREFRAME Hàng hoá 2026-10-11, thay chia đôi);
   Dòng hàng = chọn ở trên + bảng phủ toàn rộng; Bộ ghim = tab ngang + xem trước như POS */
import { sure } from '../ui/Sure';
import { ArrowRightLeft, ChevronDown, ChevronRight, Copy, Plus, Table2, X } from 'lucide-react';
import { CatSmall, exampleOf, smInh } from './SmallBox';
import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { attrDefs, bumpCat, catVer, cats, pinned, products, shop } from '../data/mock';
import { useGrow } from '../ui/grow';
import { defsMerge, srvPost, stockVer } from '../lib/sync';
import { cbRows } from './ComboBox';
import {
  allLines, branch, catOf, detach, flat, height, HH, inCat, inherit, isLeaf, xeInh, xeTxt, itemTxt, lineProds, nat, parseVals, pathOf, pinGroups, pinOff, pinSched, pinShown, pinStale, presetItems, P, priceTxt, qf, stockSum, type PinG, presetOf, sameWar, setOf,
  sim, syncAttr, uniq, usage, valUse, vkeys, vnE, type Ch, type Filt, type Flat,
  khuonOf,
  catCount, nOf,
} from '../lib/items';
import { KhuonBox } from './SzTools';
import { TsTplModal } from './TsBox';
import { tplOf } from '../lib/ts';
import { costOf, fmt } from '../lib/pricing';
import { match, norm } from '../lib/search';
import type { AttrDef, Category, PinnedSet, Product, Role } from '../lib/types';
import { vparts } from '../lib/variant';
import { altCode, cleanCode, codeClash, codeOf, normVal, valCode } from '../lib/codes';
import { XlBtn } from '../sys/XlMenu';
import { Combo, type CItem } from '../ui/Combo';
import { Modal, K, Need } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { warParse, warShort } from '../lib/war';
import { Cell } from './cells';
import { nameStem } from '../lib/merge';
import { brIgnore, brMerge, brUndo, dupGroups, grpSig } from '../lib/brands';
import { lab, labDef, nameClash } from '../lib/attr';
import { HelpBtn } from '../ui/Help';
import { Empty } from '../ui/Empty';
import { useMq } from '../ui/useMq';
import { useQueryClient } from '@tanstack/react-query';
import { usePos } from '../pos/usePos';
const SVC_SYS = ['dv-khac', 'dv-phikt', 'dv-phibh']; /* = backend catalog.services.SVC_SYS */

export type TabApi = {
  re: () => void; toast: (t: string) => void; undo: (t: string, fn: () => void) => void; role: Role; chu: boolean;
  openSp: (id: string) => void; filterSp: (f: Partial<Filt>) => void; ch: Record<string, Ch>; setCh: (key: string, c: Ch | null) => void;
};
/* HHO-1 C2 / C3: mở tab Danh mục chọn sẵn đúng dòng (từ hồ sơ hàng "Xem nhóm ›", hoặc "← Về" từ Sản phẩm) — tab đọc một lần khi mở */
export const dmPre: { v: { t: string; id: string } | null } = { v: null };
const takePre = (t: string) => { const x = dmPre.v; if (x?.t !== t || !x.id) return null; dmPre.v = null; return x.id; };
const addEv = (t: string) => window.dispatchEvent(new CustomEvent('hh-add', { detail: t }));
/* nút ＋ ở đầu trang (Alt+A) bắn sự kiện cho tab đang mở */
function useAdd(tab: string, fn: () => void) {
  const r = useRef(fn); r.current = fn;
  useEffect(() => { const h = (e: Event) => { if ((e as CustomEvent).detail === tab) r.current(); }; addEventListener('hh-add', h); return () => removeEventListener('hh-add', h); }, [tab]);
}
const CMN = { bq: 'Bình quân', cd: 'Cố định' } as const;
const Th = ({ children, r }: { children?: ReactNode; r?: boolean }) => <th className={`py-1 px-1.5 text-[11.5px] font-medium text-muted ${r ? 'text-right' : 'text-left'}`}>{children}</th>;
const Search = ({ q, setQ, ph, list, sel, setSel, onKey }: { q: string; setQ: (v: string) => void; ph: string; list: string[]; sel: string; setSel: (v: string) => void; onKey?: (e: KeyboardEvent<HTMLInputElement>) => void }) =>
  <input className="fld flex-[1_1_240px] min-w-[180px] max-w-[460px]" id="q" aria-label={ph} autoComplete="off" placeholder={ph} value={q} onChange={(e) => setQ(e.target.value)}
    onKeyDown={(e) => {
      if (e.key === 'Escape' && q) { e.preventDefault(); e.stopPropagation(); setQ(''); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = list.indexOf(sel), n = list[Math.max(0, Math.min(list.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) { setSel(n); setTimeout(() => document.querySelector('.ct tr.on')?.scrollIntoView({ block: 'nearest' })); } }
      onKey?.(e);
    }} />;

/* ======================= Thuộc tính dùng chung (INV-14 · ITM-07 · ITM-20 bộ mẫu) ======================= */
export function AttrTab({ api }: { api: TabApi }) {
  useState(() => defsMerge()); /* thuộc tính / giá trị hàng vừa tạo ở hộp khác (POS, gộp hàng) hiện ngay */
  const [q, setQ] = useState(''), [sel, setSel] = useState(''), [sub, setSub] = useState<'val' | 'pre'>('val'), [dlg, setDlg] = useState<{ k: 'new' } | { k: 'ren'; vs: string[] } | null>(null);
  const [pick, setPick] = useState<string[]>([]); /* TT-2 giá trị đã tick (của thuộc tính đang mở) */
  const [ar, setAr] = useState(false); /* Lát 0 · 0-2: lọc Đang dùng / Đã lưu trữ */
  const [bad, setBad] = useState<{ v: string; c: string; m: string } | null>(null), ro = api.role === 'nv'; /* TT-1: ô sai · nhân viên chỉ xem */
  useAdd('tt', () => setDlg({ k: 'new' }));
  const nArch = attrDefs.filter((a) => a.arch).length, list = attrDefs.filter((a) => !!a.arch === ar && match(q, a.label + ' ' + a.values.join(' '))), ids = list.map((a) => a.key), key = ids.includes(sel) ? sel : '', a = attrDefs.find((x) => x.key === key);
  const pk = a ? pick.filter((v) => a.values.includes(v)) : [], can = api.chu && !ro; /* TT-2: tick chỉ Chủ */
  useEffect(() => setPick([]), [key]);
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
  /* TT-1: tên hiển thị / tên khác trùng tên của giá trị khác (cùng thuộc tính) → ô viền đỏ + dòng báo, không lưu; Esc trả như cũ */
  const vprop = (k: 'codes' | 'alias' | 'names', v: string, x: string) => {
    if (!a) return false;
    const nx = k === 'codes' ? cleanCode(x) : x.trim().replace(/\s+/g, ' ');
    if (k === 'codes') {
      const c = nx || valCode(v, a.pre), o = a.values.filter((y) => y !== v && codeOf(a, y) === c);
      if (o.length) { setBad({ v, c: k, m: `Trùng mã trong SKU: ${o.join(', ')} đã dùng mã ${c}. Thử ${altCode(c, v, a.values.map((y) => codeOf(a, y)))}` }); return false; }
    } else {
      const was = nameClash(a).map((z) => z.n), d = { ...a, [k]: { ...a[k] } }, m = d[k]!; if (nx) m[v] = nx; else delete m[v];
      const cl = nameClash(d).find((z) => z.vs.includes(v) && !was.includes(z.n));
      if (cl) { setBad({ v, c: k, m: `${k === 'names' ? 'Tên hiển thị' : 'Tên khác'} của ${v}: "${cl.n}" trùng tên của giá trị ${cl.vs.filter((y) => y !== v).join(', ')}` }); return false; }
    }
    setBad(null);
    const m = (a[k] ??= {}); if (nx) m[v] = nx; else delete m[v]; syncAttr(a); bumpCat(); api.re();
    api.toast(k === 'codes' ? `Mã trong SKU của ${v}: ${codeOf(a, v)} (Mã SP cũ lưu làm mã cũ, tem đã in vẫn quét được)` : k === 'names' ? `Tên hiển thị ${v}: ${lab(a, v)} · áp cho ${valUse(a.key, v).ps} hàng` : 'Đã lưu tên khác');
    return true;
  };
  const vEsc = (e: KeyboardEvent<HTMLInputElement>, old: string) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); e.currentTarget.value = old; setBad(null); e.currentTarget.blur(); };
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
      {a.kind !== 'so' && pk.length > 0 && <div className="sticky top-0 z-10 flex flex-wrap items-center gap-1.5 mt-1.5 rounded-lg border-2 border-primary bg-surface px-2 py-1.5 text-[13px]" role="region" aria-label="Đã chọn giá trị" data-testid="mv-bar"
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setPick([]); } }}>
        <b className="whitespace-nowrap">Đã chọn {pk.length} giá trị</b><span className="text-[11.5px] text-muted min-w-0 truncate flex-[1_1_120px]">{pk.map((v) => lab(a, v)).join(' · ')}</span>
        <button className="btn pri whitespace-nowrap max-sm:flex-[1_0_auto]" id="mv-many" onClick={() => setDlg({ k: 'ren', vs: pk })}>Gộp vào…</button>
        <button className="btn ghost whitespace-nowrap max-sm:flex-[1_0_auto]" data-testid="mv-clr" onClick={() => setPick([])}>Bỏ chọn</button></div>}
      {a.kind !== 'so' && <div className="mt-1.5 overflow-x-auto" data-tt-vals><table className="w-full text-[12.5px] border-collapse" data-testid="a-vals"><thead><tr className="border-b border-line">{can && <th className="w-11 text-center"><input type="checkbox" className="w-5 h-5 cursor-pointer align-middle" data-testid="val-all" aria-label="Chọn tất cả giá trị" checked={pk.length > 0 && pk.length === a.values.length} onChange={(e) => setPick(e.target.checked ? [...a.values] : [])} /></th>}<Th>Giá trị</Th><Th>Tên hiển thị</Th><Th>Tên trong mã</Th><Th>Tên khác (cách dấu phẩy, chỉ để tìm)</Th><Th r>Dùng ở</Th><Th /></tr></thead>
        <tbody>{a.values.map((v) => { const u = valUse(a.key, v), bc = clv.has(v), b = bad?.v === v ? bad.c : '', inp = (c: 'names' | 'codes' | 'alias', ph: string, w: string, lb: string) => {
          const old = a[c]?.[v] ?? '';
          return <input className={`fld !h-8 ${w} ${b === c || (c === 'codes' && bc) ? 'bad' : ''}`} data-col={c[0]} defaultValue={old} placeholder={ph} aria-label={lb + ' ' + v} aria-invalid={b === c || (c === 'codes' && bc)} readOnly={ro}
            onKeyDown={(e) => { vEsc(e, old); vEnter(e); }} onBlur={(e) => { if (e.target.value.trim() !== old) vprop(c, v, e.target.value); }} />;
        };
          return <tr key={v + (a.codes?.[v] ?? '') + (a.names?.[v] ?? '') + (a.alias?.[v] ?? '')} data-v={v} className={`border-b border-line ${bc ? 'clash' : ''} ${pk.includes(v) ? 'bg-primary/10' : ''}`}>
            {can && <td data-l="Chọn gộp" className="text-center w-11 !p-0"><label className="grid place-items-center max-sm:justify-items-start min-h-11 min-w-11 cursor-pointer"><input type="checkbox" className="w-5 h-5 cursor-pointer" data-testid="val-pick" aria-label={'Chọn ' + v} checked={pk.includes(v)} onChange={(e) => setPick((x) => e.target.checked ? [...x, v] : x.filter((y) => y !== v))} /></label></td>}
            <td data-l="Giá trị"><span className="num font-mono text-[12px] px-1.5 py-px rounded border border-line bg-surface-2 text-muted whitespace-nowrap" title="Giá trị gốc: sắp xếp, khung giá, mã loại. Khai sai → Gộp…">{v}</span></td>
            <td data-l="Tên hiển thị">{inp('names', labDef(a, v), 'min-w-[9rem]', 'Tên hiển thị')}</td>
            <td data-l="Tên trong mã">{inp('codes', valCode(v, a.pre), '!w-24', 'Mã')}</td>
            <td data-l="Tên khác">{inp('alias', 'VD DN15, 1/2"', 'min-w-[9rem]', 'Tên gọi khác')}</td>
            <td data-l="Dùng ở" className="text-right whitespace-nowrap">{u.ps ? <button className="lnk" data-testid="val-use" onClick={() => api.filterSp({ av: { key: a.key, v } })}>{u.ps} hàng · {u.sku} loại →</button> : <span className="text-muted">chưa dùng</span>}</td>
            <td data-l="" className="whitespace-nowrap text-right">{!ro && <button className="btn sm" data-testid="val-merge" disabled={!api.chu} title={api.chu ? 'Gộp giá trị khai trùng vào giá trị khác (máy chủ đổi mọi chỗ)' : 'Chỉ Chủ'} onClick={() => setDlg({ k: 'ren', vs: [v] })}>{api.chu ? 'Gộp…' : 'Gộp · Chỉ Chủ'}</button>}
              {!u.ps && !ro && <button className="btn sm ghost" aria-label={'Xoá ' + v} onClick={() => { a.values = a.values.filter((x) => x !== v); api.re(); api.toast('Đã xoá giá trị ' + v); }}>✕</button>}</td></tr>; })}</tbody></table>
        {bad && <p className="text-[12px] text-danger mt-1" role="alert" data-testid="a-bad">{bad.m}</p>}
        <p className="text-[11.5px] text-muted mt-1">Tên hiển thị trống = tiền tố + giá trị + hậu tố; gõ là áp ngay mọi hàng, POS, bill, tem, báo cáo (cả hoá đơn cũ in lại). Tên khác chỉ để gõ tìm, không in. Enter xuống dòng dưới · Esc trả như cũ.</p></div>}
      <div className="flex flex-wrap items-center gap-1.5 mt-1.5"><input className="fld !w-40" id="a-new" aria-label="Giá trị mới" placeholder="＋ giá trị mới, Enter" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (addVal(e.currentTarget.value)) e.currentTarget.value = ''; } }} />
        <button className="btn sm" onClick={() => { const x = document.getElementById('a-new') as HTMLInputElement; if (addVal(x.value)) x.value = ''; }}>Thêm</button><span className="text-[11.5px] text-muted">Gõ nhiều giá trị cách nhau dấu phẩy: 63, 75, 110 · 370w → 370W, 1.60 → 1.6</span></div>
    </>}
  </div>; };
  return <div className="contents" data-help="tt">
    <div className="flex flex-wrap items-center gap-1.5 mb-1.5"><Search q={q} setQ={setQ} ph="Tìm thuộc tính hoặc giá trị (↑↓ mở dòng)" list={ids} sel={key} setSel={setSel} />
      <span className="inline-flex gap-1" role="group" aria-label="Lọc thuộc tính">{([[false, 'Đang dùng'], [true, `Đã lưu trữ (${nArch})`]] as const).map(([v, n]) =>
        <button key={n} className={`btn sm ${ar === v ? 'pri' : ''}`} aria-pressed={ar === v} data-testid={v ? 'tt-archf' : 'tt-actf'} onClick={() => { setAr(v); setSel(''); }}>{n}</button>)}</span>
      <span className="flex-1" /><HelpBtn id="tt" /><XlBtn kind="tt" title="Thuộc tính dùng chung" unit="thuộc tính" all={attrDefs.length} filt={q || ar ? ids : null} imp={['tt']} tpl /></div>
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
        {!list.length && <tr><td colSpan={6}>{q.trim() ? <Empty title="Không có thuộc tính khớp" act={<button className="btn sm" onClick={() => setQ('')}>Xoá ô tìm</button>} /> : ar ? <Empty title="Chưa có thuộc tính lưu trữ" />
          : <Empty title="Chưa có thuộc tính dùng chung" act={!ro && <button className="btn sm pri" onClick={() => setDlg({ k: 'new' })}><Plus aria-hidden />Thuộc tính mới</button>}>Khai một lần (VD Đường kính Ø, Dày, Màu) để mọi hàng chọn từ đây, so giá theo Dòng hàng.</Empty>}</td></tr>}</tbody></table></div>
    <p className="text-[11.5px] text-muted mt-1.5">Khai báo một lần, mọi hàng chọn từ đây: Ø21 của hãng này và hãng khác là một (so giá theo Dòng hàng). Giá trị tự xếp theo số (INV-03).</p>
    {dlg?.k === 'new' && <NewAttr onClose={() => setDlg(null)} onDone={(k) => { setDlg(null); setSel(k); api.re(); }} toast={api.toast} />}
    {dlg?.k === 'ren' && a && <RenVal key={a.key} a={a} vs={dlg.vs} onClose={() => setDlg(null)}
      onDrop={(v) => { setPick((x) => x.filter((y) => y !== v)); setDlg((d) => d?.k === 'ren' ? { k: 'ren', vs: d.vs.filter((y) => y !== v) } : d); }}
      onDone={(t) => { setDlg(null); setPick([]); api.re(); api.toast(t); }} />}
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
  return <Modal fit size="md" title={e0 ? 'Sửa thuộc tính · ' + e0.label : 'Thuộc tính dùng chung mới'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="na-ok" disabled={clk.length > 0} onClick={() => go()}>{e0 ? 'LƯU' : attach ? 'THÊM VÀ GẮN VÀO HÀNG' : 'THÊM'}<K>Ctrl+Enter</K></button></>}>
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
/* TT-1 C4 (DUYỆT WIREFRAME tt-1.html W2): Gộp giá trị khai trùng — máy chủ đổi mã loại mọi chỗ trong một lần (tồn, mã vạch, số loại, chứng từ, giỏ mẫu,
   combo, phiếu sửa, tem chờ in, nháp bill). Hàng có cả hai loại → chặn. Chỉ Chủ; sao lưu trước.
   TT-2 (DUYỆT WIREFRAME tt-2.html W2–W4): nhiều giá trị một lần (một giao dịch, một bản sao lưu) · giá trị bị chặn → Bỏ giá trị này ·
   xong tải dữ liệu ở nền (không tải lại trang), giỏ POS đang mở đổi sang mã mới */
function RenVal({ a, vs, onClose, onDrop, onDone }: { a: AttrDef; vs: string[]; onClose: () => void; onDrop: (v: string) => void; onDone: (t: string) => void }) {
  const qc = useQueryClient(), pos = usePos();
  const [many] = useState(vs.length > 1); /* mở từ thanh Đã chọn: giữ kiểu nhiều giá trị kể cả khi bỏ bớt còn một */
  const [to, setTo] = useState(() => many ? [...vs].sort((x, y) => valUse(a.key, y).ps - valUse(a.key, x).ps)[0] : a.values.find((x) => x !== vs[0]) ?? '');
  const [bk, setBk] = useState(true), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const opts = many ? a.values : a.values.filter((x) => x !== vs[0]), src = vs.filter((x) => x !== to);
  const clashOf = (v: string) => uniq(usage(a.key).filter((x) => Object.keys(x.p.variants!.stock).some((k) => { const q = vparts(k); if (q[x.i] !== v) return false; q[x.i] = to; return x.p.variants!.stock[q.join('-')] !== undefined; })).map((x) => x.p.name));
  const rows = src.map((v) => ({ v, u: valUse(a.key, v), cl: to ? clashOf(v) : [] })), nBad = rows.filter((r) => r.cl.length).length;
  const tot = rows.reduce((t, r) => ({ ps: t.ps + r.u.ps, sku: t.sku + r.u.sku }), { ps: 0, sku: 0 });
  const go = async () => {
    if (!to || !src.length || nBad || busy) return;
    setBusy(true); setErr('');
    try {
      const idx = new Map(usage(a.key).map((x) => [x.p.id, x.i])), set = new Set(src);
      const r = await srvPost<{ products: number; vars: number; docs: number }>('catalog/attrs/' + encodeURIComponent(a.key) + '/merge', { srcs: src, to, backup: bk });
      const nl = pos.vidMap((pid, vid) => { const i = idx.get(pid); if (i == null) return vid; const q = vparts(vid); if (!set.has(q[i])) return vid; q[i] = to; return q.join('-'); });
      await qc.refetchQueries({ queryKey: ['catalog'] }); /* tải lại dữ liệu ở nền: danh mục, thuộc tính, chứng từ, nháp (trang giữ nguyên) */
      onDone(`Đã gộp ${src.length > 1 ? src.length + ' giá trị' : src[0]} → ${lab(a, to)}: ${r.products} hàng, ${r.vars} loại, ${r.docs} chứng từ${nl ? ` · ${nl} dòng giỏ POS đổi theo mã mới` : ''}${bk ? ' · đã sao lưu trước' : ''}`);
    } catch (e) { setErr(String((e as Error).message ?? e)); setBusy(false); }
  };
  return <Modal ce fit size="sm" title={many ? `Gộp ${vs.length} giá trị · ${a.label}` : `Gộp giá trị ${lab(a, vs[0])}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="mv-ok" disabled={!to || !src.length || !!nBad || busy} onClick={go}>{busy ? 'Đang gộp…' : `GỘP${many ? ` ${src.length} GIÁ TRỊ` : ''} · Enter`}</button></>}>
    <div onKeyDown={(e) => { if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); go(); } }}>
      <label className="lbl" htmlFor="mv-to">{many ? 'Gộp vào giá trị' : <>Gộp giá trị <b className="num">{vs[0]}</b> vào</>}</label>
      <select className="fld" id="mv-to" autoFocus value={to} onChange={(e) => setTo(e.target.value)}>{opts.map((x) => <option key={x} value={x}>{lab(a, x)} (giá trị {x}){many && vs.includes(x) ? ' · đang chọn' : ''}</option>)}</select>
      {many && <p className="text-[11.5px] text-muted mt-1 mb-0">Đích nằm trong số đã chọn thì không gộp chính nó.</p>}
      <ul className="list-none m-0 mt-1.5 p-0 text-[12.5px]" aria-label="Giá trị sẽ gộp" data-testid="mv-src">{rows.map((r) => <li key={r.v} data-v={r.v} className={`flex flex-wrap items-center gap-1.5 py-1 border-b border-line min-w-0 ${r.cl.length ? 'border-l-4 border-l-danger pl-1.5 bg-surface-2' : ''}`}>
        <span className="flex-[1_1_140px] min-w-0 [overflow-wrap:anywhere]"><span className="num font-mono text-[12px] px-1 rounded border border-line bg-surface-2">{r.v}</span> → {lab(a, to)}{r.cl.length > 0 && <span className="tag late ml-1" data-testid="mv-clash">chặn</span>}</span>
        {r.cl.length ? many && <button className="btn sm" data-testid="mv-drop" onClick={() => onDrop(r.v)}>Bỏ giá trị này</button> : <span className="text-muted whitespace-nowrap">{r.u.ps} hàng · {r.u.sku} loại</span>}
        {r.cl.length > 0 && <span className="basis-full text-[12px]" role="alert"><b>{r.cl.slice(0, 5).join(', ')}{r.cl.length > 5 ? ` và ${r.cl.length - 5} hàng khác` : ''}</b> có cả loại {r.v} và {to}. Gộp hai loại của hàng đó trước (Gộp mã), hoặc chọn đích khác.</span>}
      </li>)}</ul>
      {!src.length ? <p className="text-[12px] text-muted mt-1.5" data-testid="mv-none">Không còn giá trị nào để gộp (chọn đích khác).</p>
        : nBad ? <div className="alert warn mt-1.5" role="alert">Còn {nBad} giá trị bị chặn{many ? ': bỏ giá trị đó để gộp phần còn lại' : ''}.</div>
          : <p className="text-[12px] mt-1.5" data-testid="mv-imp">Tổng: <b>{tot.ps} hàng · {tot.sku} loại</b>. Mã loại đổi ở mọi chỗ: tồn, mã vạch, chứng từ, giỏ mẫu, combo, phiếu sửa, tem chờ in, nháp bill. Tên cũ thành tên khác của {lab(a, to)} (gõ cũ vẫn tìm ra); Mã SP cũ thành mã cũ.</p>}
      <label className="flex items-center gap-1.5 mt-2 text-[12.5px] min-h-11"><input type="checkbox" id="mv-bk" checked={bk} onChange={(e) => setBk(e.target.checked)} /> Sao lưu trước khi gộp{many ? ' (một bản cho cả lượt)' : ''} (khuyên dùng)</label>
      {err && <p className="text-[12px] text-danger mt-1" role="alert" id="mv-err">{err}</p>}
    </div>
  </Modal>;
}

/* ======================= Dòng hàng: chọn ở trên, bảng phủ hãng × phi toàn rộng (ITM-08) ======================= */
export function LineTab({ api }: { api: TabApi }) {
  /* DUYỆT WIREFRAME Dòng hàng (dong-hang.html, "đồng ý DH-1…DH-4"): ≥ 1024px 2 cột danh sách (ô tìm, / ↑↓ Enter) · chi tiết; điện thoại danh sách → chi tiết */
  const pre = useState(() => takePre('dong'))[0], lines = allLines(), [sel, setSel] = useState(pre ?? lines[0] ?? ''), [dc, setDc] = useState<{ pid: string; v: string } | null>(null), [nw, setNw] = useState(false);
  const [lq, setLq] = useState(''), [hi, setHi] = useState(0), [det, setDet] = useState(!!pre), [renOn, setRenOn] = useState(false), [aq, setAq] = useState(''), [ci, setCi] = useState(0);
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
        <button className="btn sm add mt-1.5" id="ln-new" onClick={() => setNw(true)}>+ Dòng hàng mới<K>Alt+A</K></button>
      </section>
      <section className={`rounded-xl border border-line bg-surface p-2.5 min-w-0 ${det ? '' : 'max-lg:hidden'}`} aria-label="Chi tiết dòng hàng" data-testid="ln-det">
        {!l ? <Empty title="Dòng hàng để so giá giữa các hãng" act={<button className="btn sm pri" onClick={() => setNw(true)}><Plus aria-hidden />Dòng hàng mới</button>}>Gom cùng một món của nhiều hãng (VD Ống PVC Ø21 Bình Minh, Tiền Phong) để POS so giá. Alt+A để thêm.</Empty> : <>
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
            <button className="btn sm lg:hidden" id="ln-back" onClick={() => setDet(false)}>‹ Dòng hàng</button>
            {renOn ? <><input key={l} className="fld flex-[1_1_200px] min-w-0" id="l-name" aria-label="Tên dòng hàng (đổi tên áp mọi hàng)" defaultValue={l} autoFocus onFocus={(e) => e.target.select()}
              onKeyDown={(e) => { if (e.key === 'Enter') ren(l, e.currentTarget.value); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setRenOn(false); } }} onBlur={(e) => ren(l, e.target.value)} /></>
              : <><h2 className="text-[16px] font-bold m-0" id="ln-title">{l}</h2><button className="btn sm" id="ln-renb" onClick={() => setRenOn(true)}>Đổi tên</button></>}
            <span className="flex-1" /><a className="btn sm" href="#/"><Table2 />Bảng giá trên POS<K>Alt+B</K></a>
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
  return <Modal ce fit sheet size="sm" title={title} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" onClick={go}>{ok}</button></>}>
    <label className="lbl" htmlFor={id}>{lb}</label><input className="fld" id={id} autoFocus value={n} onChange={(e) => setN(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
    {warn}{note && <p className="text-[11.5px] text-muted mt-1.5">{note}</p>}
  </Modal>;
}

/* ======================= Nhóm hàng: bảng cây toàn rộng, sửa tại ô (H5 · CAT-01..06 · ITM-09/14/20/22) =======================
   Chữ xám = kế thừa nhóm cha / cửa hàng, chữ đậm = đặt riêng. Phím: ↑↓ ở ô tên đổi dòng · → / ← ở nút ▾ (hoặc ô tìm đang trống) mở / đóng nhánh */
export function CatTab({ api }: { api: TabApi }) {
  const [q, setQ] = useState(''), [sel, setSel] = useState(cats[0]?.id ?? ''), [col, setCol] = useState<Record<string, boolean>>({}), [sm, setSm] = useState(''); /* cats có thể trống (mới cài / vừa xoá sạch) */
  const [dlg, setDlg] = useState<{ k: 'new'; pid: string | null } | { k: 'mv' } | null>(null), [kh, setKh] = useState<Category | null>(null), [ts, setTs] = useState<Category | null>(null); /* TS-1 */
  useAdd('nhom', () => setDlg({ k: 'new', pid: null }));
  const all = flat(), hidden = (x: Flat) => { let y = x.par ? catOf(x.par.id) : undefined; while (y) { if (col[y.c.id]) return true; y = y.par ? catOf(y.par.id) : undefined; } return false; };
  const vis = all.filter((x) => (q ? match(q, pathOf(x.c.id)) : !hidden(x))), cur: Flat | undefined = catOf(sel) ?? all[0];
  const cnH = catCount((p) => !p.svc), cnS = catCount((p) => !!p.svc && !SVC_SYS.includes(p.id));
  /* người dùng 2026-11-21 "vào nhóm hàng vẫn chậm" (~520 nhóm: vẽ cả bảng một lượt ~0,45 s): vẽ 80 dòng đầu, cuộn tới đâu vẽ thêm (như bảng Sản phẩm);
     ↑↓ tới dòng chưa vẽ thì vẽ tới đó */
  const gw = useGrow(vis.length, q + '|' + Object.keys(col).filter((k) => col[k]).join(','), vis.findIndex((y) => y.c.id === sel), 80);
  const cfg = (c: Category, k: 'cost' | 'war' | 'pre' | 'warN', v: string) => { c.cfg ??= {}; if (v) (c.cfg as Record<string, string>)[k] = v; else delete c.cfg[k]; api.re(); api.toast(`${c.name}: áp cho ${inCat(c.id, true).length} hàng trong nhánh (hàng đặt riêng giữ nguyên)`); };
  const tog = (id: string, v?: boolean) => { setCol({ ...col, [id]: v ?? !col[id] }); setSel(id); setTimeout(() => (document.querySelector(`[data-cat="${id}"] [data-testid=c-tog]`) as HTMLElement | null)?.focus()); };
  const war = (c: Category, iw: string, el: HTMLInputElement) => {
    const r = warParse(el.value); if (r.k === 'err') { el.classList.add('bad'); api.toast(r.err ?? 'Gõ sai bảo hành'); return; }
    el.classList.remove('bad'); let v = r.k === 'inh' ? '' : r.k === 'none' ? 'Không' : r.text!; if (v && sameWar(v, iw)) v = '';
    if (v !== (c.cfg?.war ?? '')) cfg(c, 'war', v);
  };
  const nameKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault(); const a = [...document.querySelectorAll<HTMLInputElement>('.ct .cni')], n = a[a.indexOf(e.currentTarget) + (e.key === 'ArrowUp' ? -1 : 1)]; n?.focus();
  };
  const full = !useMq('(max-width: 1599px)'); /* HHO-2 D: màn < 1600px chỉ cột hay dùng, cột còn lại ở hộp Chi tiết */
  const narrow = useMq(), [sh, setSh] = useState(''); /* HHO-1 D2: điện thoại danh sách cây + tấm sửa từ dưới lên */
  useEffect(() => { const id = takePre('nhom'); if (!id || !catOf(id)) return; setSel(id); setQ(''); /* HHO-1 C2: mở đúng nhóm */
    setTimeout(() => { const r = document.querySelector<HTMLElement>(`[data-cat="${CSS.escape(id)}"]`); r?.scrollIntoView({ block: 'center' }); (r?.querySelector('.cni, [data-testid=cat-open]') as HTMLElement | null)?.focus(); if (r) { r.dataset.flash = ''; setTimeout(() => { delete r.dataset.flash; }, 2000); } }, 60); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cells = (x: Flat) => {
        const c = x.c, id = c.id, cf = c.cfg ?? {}, leaf = isLeaf(c), n = nOf(cnH, c), nsv = nOf(cnS, c), on = id === cur?.c.id; /* dịch vụ ở tab Dịch vụ: không đếm là hàng; 3 dịch vụ hệ thống (tự có, tự tạo lại sau xoá) không đếm (người dùng 2026-11-18) */
        const ic = x.par ? inherit(x.par.id, 'cost') : { v: shop.cost, from: 'cửa hàng' }, iw = x.par ? inherit(x.par.id, 'war') : { v: shop.war, from: 'cửa hàng' }, icv = ic.v as 'bq' | 'cd';
        const ip = x.par ? inherit(x.par.id, 'pre') : { v: '', from: '' }, ipp = presetOf(ip.v), ism = x.par ? smInh(x.par.id) : { v: [], from: '' };
        const smt = cf.small ? (cf.small.length ? `riêng · ${cf.small.length} lượng nhanh` : 'tắt') : ism.v.length ? `theo ${ism.from} · ${ism.v.length} lượng nhanh` : '—';
    const own = [cf.xe, cf.sz, tplOf(id).some((f) => !f.from), cf.pre].filter(Boolean).length;
    return { c, id, on, leaf, own, sum: `Vốn ${CMN[(cf.cost as 'bq' | 'cd' | undefined) ?? icv]}${cf.cost ? ' (riêng)' : ''} · BH ${cf.war ? warShort(cf.war) + ' (riêng)' : warShort(iw.v) || 'không'}${smt !== '—' ? ' · lượng nhỏ ' + smt : ''}`,
      tog: <>{leaf ? <span className="w-7 text-center text-muted" aria-hidden>·</span> : <button className="btn sm ghost !h-7 !w-7 !px-0" data-testid="c-tog" aria-expanded={!col[id]} aria-label={`${col[id] ? 'Mở' : 'Đóng'} nhánh ${c.name}`}
                onClick={() => tog(id)} onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); tog(id, e.key === 'ArrowLeft'); } }}>{col[id] ? <ChevronRight /> : <ChevronDown />}</button>}</>,
      name: <input key={c.name} className="fld cni !h-8 flex-1 min-w-[120px] max-w-[280px]" defaultValue={c.name} aria-label={`Tên nhóm ${c.name} (cấp ${x.d})`} onFocus={() => setSel(id)} onKeyDown={nameKey}
                onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== c.name) { c.name = v; api.re(); api.toast('Đã đổi tên nhóm'); } }} />,
      cnt: <><button className="btn sm ghost" data-testid="c-n" title={leaf ? 'Hàng trong nhóm: mở Sản phẩm đã lọc' : 'Hàng cả nhánh: mở Sản phẩm đã lọc'} onClick={() => api.filterSp({ cat: id })}>{n} hàng →</button>{nsv > 0 && <span className="block text-[11px] text-muted whitespace-nowrap" data-testid="c-nsv" title="Dịch vụ (công lắp / sửa, phí kiểm tra / bảo hành…): xem ở tab Dịch vụ">+ {nsv} dịch vụ</span>}</>,
      cost: <><select className={`fld !h-8 !w-auto ${cf.cost ? 'own' : 'inh0'}`} aria-label={'Cách tính vốn ' + c.name} value={cf.cost && cf.cost !== icv ? cf.cost : ''} onFocus={() => setSel(id)} onChange={(e) => cfg(c, 'cost', e.target.value)}>
              <option value="">{cf.cost ? `Theo ${ic.from}: ${CMN[icv]}` : `${CMN[icv]} (theo ${ic.from})`}</option>
              {(['bq', 'cd'] as const).filter((k) => k !== icv).map((k) => <option key={k} value={k}>{CMN[k]}</option>)}</select></>,
      war: <><input key={cf.war ?? ''} className={`fld !h-8 !w-32 ${cf.war ? 'own' : 'inh0'}`} aria-label={`Bảo hành ${c.name}: gõ 12, 7n, k = không, trống = kế thừa`} title={`Gõ 12 (tháng) · 7n (ngày) · k = không · trống = theo ${iw.from}`}
              placeholder={`${warShort(iw.v)} (kế thừa)`} defaultValue={cf.war ? warShort(cf.war) : ''} onFocus={() => setSel(id)} onBlur={(e) => war(c, iw.v, e.target)} onKeyDown={(e) => { if (e.key === 'Enter') war(c, iw.v, e.currentTarget); }} /></>,
      warN: <>{(() => { const iwn = x.par ? inherit(x.par.id, 'warN') : { v: '', from: '' }, keep = (el: HTMLInputElement) => { const v = el.value.trim().slice(0, 150); if (v !== (cf.warN ?? '')) cfg(c, 'warN', v === iwn.v ? '' : v); }; /* DV-4 */
              return <input key={cf.warN ?? ''} className={`fld !h-8 !w-56 ${cf.warN ? 'own' : 'inh0'}`} maxLength={150} aria-label={`Điều kiện BH riêng ${c.name}: in dưới tên món, trống = kế thừa`} title={iwn.v ? `Trống = theo ${iwn.from}: ${iwn.v}` : 'Trống = chỉ in quy định chung'}
                placeholder={iwn.v ? `${iwn.v} (kế thừa)` : 'không có'} defaultValue={cf.warN ?? ''} onFocus={() => setSel(id)} onBlur={(e) => keep(e.target)} onKeyDown={(e) => { if (e.key === 'Enter') keep(e.currentTarget); }} />; })()}</>,
      xe: <>{(() => { const ix = x.par ? xeInh(x.par.id) : { v: {}, from: '' }, put = (k: 'd' | 's', v: number | null) => { /* BH-5: trống cả hai = theo nhóm cha */
              const o = { ...(cf.xe ?? ix.v), [k]: v ?? 0 }; c.cfg ??= {}; if (v == null && !cf.xe?.[k === 'd' ? 's' : 'd']) delete c.cfg.xe; else c.cfg.xe = o; api.re(); api.toast(`${c.name}: phí xe gửi NCC ${xeTxt(c.cfg.xe ?? ix.v)} (hàng đặt riêng giữ nguyên)`); };
              return <span className="inline-flex gap-1" data-testid="c-xe">{(['d', 's'] as const).map((k) => <NumInput key={k + (cf.xe?.[k] ?? '')} money id={`c-xe-${k}-${id}`} className={`fld !h-8 !w-24 text-right num ${cf.xe ? 'own' : 'inh0'}`}
                aria-label={`Phí xe gửi NCC khi ${k === 'd' ? 'NCC đổi' : 'NCC sửa'} · ${c.name} · trống = kế thừa`} placeholder={`${k === 'd' ? 'đổi' : 'sửa'} ${(ix.v[k] ?? 0).toLocaleString('vi-VN')}`}
                value={cf.xe ? cf.xe[k] ?? 0 : null} onCommit={(v) => put(k, v)} />)}</span>; })()}</>,
      sm: <><button className={`btn sm ghost ${cf.small ? 'own' : 'inh0'}`} data-testid="c-sm" aria-expanded={sm === id} onClick={() => { setSm(sm === id ? '' : id); setSel(id); }}>{smt}{sm === id ? <ChevronDown className="rotate-180" /> : <ChevronDown />}</button></>,
      kt: <>{(() => { const kh = khuonOf(id).k; return <button className={`btn sm ghost ${cf.sz ? 'own' : 'inh0'}`} data-testid="c-kt" title="Khuôn kích thước: tên từng số, số bắt buộc, đơn vị" onClick={() => { setSel(id); setKh(c); }}>
              {kh ? `${kh.k.join(' × ')}${kh.u ? ' · ' + kh.u : ''}${cf.sz ? '' : ' (theo ' + khuonOf(id).from + ')'}` : '—'}</button>; })()}</>,
      ts: <>{(() => { const t = tplOf(id), n0 = t.filter((f) => !f.from).length; /* TS-1 mẫu thông số */
              return <button className={`btn sm ghost ${n0 ? 'own' : 'inh0'}`} data-testid="c-ts" title="Mẫu thông số kỹ thuật: trường, Tốt khi, Chính" onClick={() => { setSel(id); setTs(c); }}>
                {t.length ? `${t.length} trường${t.length > n0 ? ` (${t.length - n0} từ nhóm cha)` : ''}` : '—'}</button>; })()}</>,
      pre: <><select className={`fld !h-8 !w-auto max-w-[240px] ${cf.pre ? 'own' : 'inh0'}`} aria-label={'Bộ mẫu ' + c.name} value={cf.pre ?? ''} onFocus={() => setSel(id)} onChange={(e) => cfg(c, 'pre', e.target.value)}>
              <option value="">{ipp ? `theo ${ip.from}: ${ipp.x.n}` : 'không có'}</option>{presetItems().map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}</select></>,
      acts: <>
              <button className="btn sm ghost !px-1.5" aria-label={'Thêm nhóm con của ' + c.name} title={x.d >= 3 ? 'Tối đa 3 cấp (CAT-01)' : '＋ Nhóm con'} disabled={x.d >= 3} onClick={() => setDlg({ k: 'new', pid: id })}><Plus /></button>
              <button className="btn sm ghost !px-1.5" aria-label={'Chuyển nhánh ' + c.name} title="Chuyển nhánh…" onClick={() => { setSel(id); setDlg({ k: 'mv' }); }}><ArrowRightLeft /></button>
              <button className="btn sm ghost !px-1.5" aria-label={'Xoá nhóm ' + c.name} disabled={n > 0 || !leaf || c.id === 'khac'} title={c.id === 'khac' ? 'Nhóm mặc định cho hàng mới: đổi tên được, không xoá được' : n ? `Nhóm còn ${n} hàng: chuyển hàng trước` : !leaf ? 'Còn nhóm con' : 'Xoá nhóm'}
                onClick={() => { const d = detach(id); setSel(cats[0]?.id ?? ''); api.re(); api.toast('Đã xoá nhóm ' + d?.name); }}><X /></button></>,
    };
  };
  const smRow = (id: string, x: Flat) => <CatSmall c={x.c} par={x.par?.id ?? null} ex={exampleOf(inCat(id, true))} save={(m) => { api.re(); if (m) api.toast(m); }} />;
  const shx = sh ? all.find((y) => y.c.id === sh) : undefined, shc = shx && cells(shx);
  const empty = !vis.length && (q ? <Empty testid="cat-empty" title="Không có nhóm nào khớp" act={<button className="btn sm" onClick={() => setQ('')}>Xoá ô tìm</button>} />
    : <Empty testid="cat-empty" title="Chưa có nhóm hàng nào" act={<button className="btn sm pri" onClick={() => setDlg({ k: 'new', pid: null })}><Plus aria-hidden />Nhóm cấp 1</button>}>Hàng chỉ nằm ở nhóm lá, tối đa 3 cấp (VD Điện nước › Ống nhựa).</Empty>);
  return <>
    <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
      <Search q={q} setQ={setQ} ph={narrow ? 'Tìm nhóm…' : 'Tìm nhóm (không dấu, đảo từ) · ↑↓ chọn · → mở / ← đóng nhánh'} list={vis.map((y) => y.c.id)} sel={cur?.c.id ?? ''} setSel={setSel}
        onKey={(e) => { if (cur && !q && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !isLeaf(cur.c)) { e.preventDefault(); setCol({ ...col, [cur.c.id]: e.key === 'ArrowLeft' }); } }} />
      <button className="btn sm" onClick={() => setCol({})}>Mở hết</button>
      <button className="btn sm" onClick={() => setCol(Object.fromEntries(all.filter((y) => !isLeaf(y.c)).map((y) => [y.c.id, true])))}>Thu hết</button>
      <span className="flex-1" /><XlBtn kind="nhom" title="Nhóm hàng" unit="nhóm" all={all.length} filt={q ? vis.map((y) => y.c.id) : null} imp={['nhom']} tpl />
    </div>
    {narrow ? <><ul className="m-0 p-0 list-none rounded-lg border border-line bg-surface divide-y divide-line" data-testid="cat-list" aria-label="Nhóm hàng">
      {gw.up > 0 && <li><button className="btn ghost w-full" data-testid="cat-up" onClick={gw.addUp}>↑ Xem {gw.up} nhóm phía trên</button></li>}
      {vis.slice(gw.s, gw.n).map((x) => { const k = cells(x); return <li key={k.id} data-cat={k.id} className={`flex items-center gap-1 pr-1.5 min-h-14 ${k.on ? 'bg-primary/8' : ''}`} style={{ paddingLeft: 4 + (x.d - 1) * 18 }}>
        {k.tog}
        <button className="flex-1 min-w-0 text-left py-1.5 min-h-12 cursor-pointer" data-testid="cat-open" aria-label={`Sửa nhóm ${k.c.name}: ${k.sum}`} onClick={() => { setSel(k.id); setSh(k.id); }}>
          <b className="block [overflow-wrap:anywhere]">{k.c.name}</b><span className="block text-[11.5px] text-muted [overflow-wrap:anywhere]">{k.sum}</span></button>
        {k.cnt}</li>; })}
      {gw.more && <li><button ref={gw.ref} className="btn ghost w-full" data-testid="cat-more" onClick={gw.add}>Xem thêm · còn {gw.left} nhóm</button></li>}
      {!vis.length && <li>{empty}</li>}</ul>
    </>
    : <div className="ttw"><table className="ct" data-testid="cat-t"><thead><tr><th>Nhóm <span className="font-normal">(3 cấp, hàng chỉ ở nhóm lá)</span></th><th className="!text-right">Số hàng</th><th>Vốn</th><th>Bảo hành</th><th>Điều kiện BH riêng</th>{full && <th>Phí xe gửi NCC <span className="font-normal">(còn BH: đổi · sửa)</span></th>}<th>Lượng nhỏ</th>{full && <><th>Kích thước</th><th>Thông số</th><th>Bộ mẫu hàng mới</th></>}<th /></tr></thead>
      <tbody>{gw.up > 0 && <tr><td colSpan={full ? 11 : 7}><button className="btn ghost w-full" data-testid="cat-up" onClick={gw.addUp}>↑ Xem {gw.up} nhóm phía trên</button></td></tr>}{vis.slice(gw.s, gw.n).map((x) => { const k = cells(x), id = k.id;
        return <Fragment key={id}>
          <tr data-cat={id} className={k.on ? 'on' : ''}>
            <td><span className="inline-flex items-center gap-1 w-full" style={{ paddingLeft: (x.d - 1) * 22 }}>{k.tog}{k.name}</span></td>
            <td className="text-right">{k.cnt}</td>
            <td>{k.cost}</td>
            <td>{k.war}</td>
            <td>{k.warN}</td>
            {full && <td>{k.xe}</td>}
            <td>{k.sm}</td>
            {full && <><td>{k.kt}</td><td>{k.ts}</td><td>{k.pre}</td></>}
            <td className="cacts">{!full && <button className="btn sm ghost" data-testid="c-ct" aria-label={`Chi tiết nhóm ${k.c.name}`} title="Phí xe gửi NCC · kích thước · thông số · bộ mẫu hàng mới" onClick={() => { setSel(id); setSh(id); }}>Chi tiết{k.own > 0 && <b className="ml-1">· {k.own} riêng</b>}</button>}{k.acts}</td>
          </tr>
          {sm === id && sh !== id && <tr className="sub" data-testid="c-sub"><td colSpan={full ? 11 : 7}>{smRow(id, x)}</td></tr>}
        </Fragment>;
      })}
        {gw.more && <tr><td colSpan={full ? 11 : 7}><button ref={gw.ref} className="btn ghost w-full" data-testid="cat-more" onClick={gw.add}>Xem thêm · còn {gw.left} nhóm</button></td></tr>}
        {!vis.length && <tr><td colSpan={full ? 11 : 7}>{empty}</td></tr>}</tbody></table></div>}
    <p className="text-[11.5px] text-muted mt-1.5">Chữ <span className="text-muted">xám</span> = kế thừa nhóm cha / cửa hàng; chữ <b>đậm</b> = nhóm này đặt riêng (kế thừa xuống nhóm con và hàng; hàng đặt riêng giữ nguyên). Nhóm đã có nhóm con thì không chứa hàng trực tiếp (CAT-02).</p>
    {shc && <Modal sheet fit size="sm" title={'Nhóm ' + shc.c.name} onClose={() => { setSh(''); setSm(''); }} footer={<button className="btn pri flex-1" onClick={() => { setSh(''); setSm(''); }}>Xong</button>}>
        <div className="flex flex-col gap-2.5 text-[13px] [&_.fld]:!w-full [&_.fld]:!max-w-none" data-testid="cat-sheet">
          {([['Tên nhóm', shc.name], ['Hàng trong nhóm', shc.cnt], ['Cách tính vốn', shc.cost], ['Bảo hành', shc.war], ['Điều kiện BH riêng', shc.warN], ['Phí xe gửi NCC (đổi · sửa)', <span className="flex [&>span]:flex [&>span]:w-full">{shc.xe}</span>],
            ['Lượng nhỏ', <>{shc.sm}{sm === shc.id && <div className="mt-1.5">{smRow(shc.id, shx!)}</div>}</>], ['Kích thước', shc.kt], ['Mẫu thông số', shc.ts], ['Bộ mẫu', shc.pre]] as [string, ReactNode][]).map(([l, v]) =>
            <div key={l} className="flex flex-col gap-0.5 min-w-0"><span className="lbl !m-0">{l}</span><div className="min-w-0 [&_.btn]:max-w-full">{v}</div></div>)}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2"><span className="text-[12px] text-muted mr-auto">Nhóm con · chuyển nhánh · xoá</span>{shc.acts}</div>
        </div></Modal>}
    {kh && <KhuonBox c={kh} onClose={() => setKh(null)} onSaved={(m) => { api.re(); api.toast(m); }} />}
    {ts && <TsTplModal c={ts} onClose={() => setTs(null)} onSaved={(m) => { api.re(); api.toast(m); }} />}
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
  let bad = 0; const cn = catCount();
  const opts = [{ v: '_root', t: '(Cấp 1)', top: true }, ...flat().filter((y) => { if (own.includes(y.c.id) || y.d + h > 3) return false; if (isLeaf(y.c) && cn.get(y.c.id)) { bad++; return false; } return true; }).map((y) => ({ v: y.c.id, t: y.c.name, s: y.par ? pathOf(y.par.id) : 'cấp 1' }))];
  const go = () => { if (!to) return; const d = detach(c.id)!; if (to !== '_root') (catOf(to)!.c.children ??= []).push(d); else cats.push(d); onDone(`Đã chuyển ${d.name} → ${to === '_root' ? 'cấp 1' : pathOf(to)}`); };
  return <Modal ce fit sheet size="sm" title={'Chuyển nhánh ' + c.name} onClose={onClose} footer={<><Need t={!to && 'Chọn nơi đến trước'} /><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" disabled={!to} onClick={go}>CHUYỂN<K>Ctrl+Enter</K></button></>}>
    <p className="text-[11.5px] text-muted mt-0">Chuyển cả nhánh ({inCat(c.id, true).length} hàng). Chỉ liệt kê nơi đến hợp lệ: tối đa 3 cấp, không vòng lặp (CAT-03){bad ? `; ẩn ${bad} nhóm lá đang có hàng` : ''}.</p>
    <label className="lbl" htmlFor="mv-to">Nơi đến (gõ tìm)</label>
    <Combo id="mv-to" label="Nơi đến" type="cat" items={() => opts} value={to} onPick={setTo} />
  </Modal>;
}

/* ======================= Bộ ghim: các bộ là tab ngang, xem trước như lưới POS (PNS-01..12 · ITM-10) ======================= */
/* BG-1 ("đồng ý" 2026-11-21, wireframe bg-1.html): ô thêm tìm như POS (Combo chung: tên, mã, mã vạch, tên khác, phi 21, nhóm) · hàng nhiều loại → hộp chọn loại
   (tất cả / một / nhiều loại) · một ô / hàng "n/N loại" · mục không hiện + Dọn · lịch dd/mm kiểm lỗi, trong / ngoài lịch, âm → dương. Dữ liệu vẫn 'p:' / 'v:' / 'c:'. */
const pinOk = (p: Product) => (p.st === 'ban' || p.st === 'cho' || !p.st) && !p.nopos && !p.svc;
/* dựng theo phiên bản danh mục + tồn (20.000 mã): pinWarm dựng từng đợt 1.500 hàng lúc máy rảnh (không treo màn); mở ô trước khi xong → dựng nốt ngay */
let PO: { ver: string; i: number; out: CItem[] } | null = null;
const pinStep = (n: number) => {
  const ver = catVer() + '|' + stockVer() + '|' + cats.length;
  if (PO?.ver !== ver) PO = { ver, i: 0, out: flat().map((x) => ({ v: 'c:' + x.c.id, t: 'Cả nhóm: ' + pathOf(x.c.id), s: 'cả nhóm · tự cập nhật', k: 'nhom nhóm' })) };
  const o = PO, end = Math.min(products.length, o.i + n);
  for (; o.i < end; o.i++) {
    const p = products[o.i];
    if (!pinOk(p) || p.cb) continue;
    if (p.variants) o.out.push({ v: 'm:' + p.id, t: p.name, s: `hàng · ${vkeys(p).length} loại`, k: [p.code, p.alias, p.spec, p.brand].join(' ') });
    for (const r of cbRows(p)) { const vid = r.v.split('|')[1]; o.out.push({ ...r, v: vid ? `v:${p.id}|${vid}` : 'p:' + p.id, s: (vid ? 'loại · ' : 'hàng · ') + r.s }); }
  }
  return o.i >= products.length;
};
const pinOpts = () => { pinStep(Infinity); return PO!.out; };
const pinWarm = () => { if (!pinStep(1500)) setTimeout(pinWarm, 16); };
const pinKeep = (q: string, x: CItem) => (x.v[0] === 'v' ? /\d/.test(q) : x.v[0] === 'c' ? !q || /^nh[oó]m\b/i.test(norm(q).trim()) || q.trim().length > 2 : true);
const dmy = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
function pinCard(g: PinG) {
  if (g.cat) return { k: 'cả nhóm (tự cập nhật)', n: 'Cả nhóm: ' + pathOf(g.cat), v: inCat(g.cat, false).length + ' hàng' };
  const p = P(g.pid!);
  if (!p) return { k: 'hàng', n: '(đã xoá)', v: '' };
  if (!p.variants) { const s = stockSum(p); return { k: 'hàng', n: p.name, v: `${priceTxt(p)} · ${s <= 0 ? 'hết hàng' : 'tồn ' + qf(s)}` }; }
  const all = vkeys(p), vs = g.vids?.filter((v) => v in p.variants!.stock);
  if (!vs) return { k: 'hàng nhiều loại', n: p.name, v: `mọi loại (${all.length}, tự thêm loại mới)` };
  return { k: 'hàng nhiều loại', n: p.name, v: `${vs.length}/${all.length} loại: ${vs.slice(0, 4).map((v) => vnE(p, v)).join(', ')}${vs.length > 4 ? ` +${vs.length - 4}` : ''}` };
}
/* thay mục của một hàng trong bộ (giữ vị trí ô cũ; chưa có → cuối) */
function pinPut(s: PinnedSet, pid: string, add: string[]) {
  const own = (it: string) => it[0] !== 'c' && it.slice(2).split('|')[0] === pid, i0 = s.items.findIndex(own);
  const rest = s.items.filter((it) => !own(it)), at = i0 < 0 ? rest.length : s.items.slice(0, i0).filter((it) => !own(it)).length;
  rest.splice(at, 0, ...add); s.items = rest;
}
export function PinTab({ api }: { api: TabApi }) {
  const [sel, setSel] = useState(pinned[0]?.id ?? ''), drag = useRef(-1), [vp, setVp] = useState<{ pid: string; back: string } | null>(null);
  useAdd('ghim', () => { const s = { id: 's' + Date.now(), name: 'Bộ ghim mới', enabled: false, items: [], from: '', to: '', lunar: false }; pinned.push(s); setSel(s.id); api.re(); setTimeout(() => { const n = document.getElementById('g-name') as HTMLInputElement | null; n?.focus(); n?.select(); }, 30); });
  /* 20.000 mã: danh sách ô thêm dựng lúc máy rảnh sau khi mở tab (không chặn cú bấm đổi tab) */
  useEffect(() => { const ric = (window as { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 300)); ric(pinWarm); }, []);
  const s = setOf(sel) ?? pinned[0], G = s ? pinGroups(s.items) : [], stale = s ? pinStale(s.items) : [];
  const offN = G.filter((g) => pinOff(g)).length;
  const add = (v: string) => {
    if (!s || !v) return;
    if (v[0] === 'm') { setVp({ pid: v.slice(2), back: 'g-add' }); return; }
    const pid = v[0] === 'c' ? '' : v.slice(2).split('|')[0];
    if (s.items.includes(v)) { api.toast('Đã có trong bộ này'); return; }
    if (pid && s.items.includes('p:' + pid)) { api.toast('Hàng này đang ghim mọi loại: bấm Sửa loại… để chọn riêng'); return; }
    if (!(pid && G.some((g) => g.pid === pid)) && G.length >= 60) { api.toast('Tối đa 60 ô mỗi bộ (PNS-10)'); return; }
    if (v[0] === 'p' && pid) pinPut(s, pid, [v]); else s.items.push(v);
    api.re(); api.toast('Đã ghim: ' + itemTxt(v).n); setTimeout(() => document.getElementById('g-add')?.focus(), 20);
  };
  const flatG = (gs: PinG[]) => { s!.items = gs.flatMap((g) => g.its); };
  const mv = (i: number, d: number) => { const a = [...G], x = a.splice(i, 1)[0]; a.splice(i + d, 0, x); flatG(a); api.re(); setTimeout(() => { const b = document.getElementById(`pv-${d < 0 ? 'l' : 'r'}-${i + d}`) as HTMLButtonElement | null; (b && !b.disabled ? b : document.getElementById(`pv-${d < 0 ? 'r' : 'l'}-${i + d}`))?.focus(); }); };
  const keep = (t: string, fn: () => void) => { const old = [...s!.items]; fn(); api.re(); api.undo(t, () => { s!.items = old; }); };
  const c = s ? pinSched(s) : null;
  if (!pinned.length) return <div className="flex flex-col"><div className="flex justify-end"><HelpBtn id="ghim" /></div>
    <Empty testid="g-empty" title="Chưa có bộ ghim" act={<button className="btn sm pri" id="g-new0" onClick={() => addEv('ghim')}><Plus aria-hidden />Bộ ghim mới</button>}>Bộ ghim là tab hàng hay bán hiện trên POS (VD Tết, Mùa mưa), bật tay hoặc theo lịch.</Empty></div>;
  return <>
    <div className="flex items-start gap-1.5 mb-2">
      <div className="flex flex-wrap gap-1.5 flex-1 min-w-0" data-testid="g-sets">{pinned.map((x, i) => { const cx = pinSched(x), au = !!cx && cx !== 'bad', on = pinShown(x), st = au ? (on ? 'Tự: trong lịch' : 'Tự: ngoài lịch') : x.enabled ? 'Đang bật' : 'Tắt';
        return <div key={x.id} className={`pset flex items-center gap-0.5 rounded-lg border p-0.5 min-w-0 max-w-full ${x.id === s?.id ? 'border-fg shadow-[var(--sh)]' : 'border-line'}`}>
          <button className="btn ghost min-w-0" id={'ps-' + i} aria-pressed={x.id === s?.id} onClick={() => setSel(x.id)}><b className="truncate max-w-[180px] max-sm:max-w-[110px]">{x.name}</b> <span className="text-[11.5px] text-muted whitespace-nowrap">{pinGroups(x.items).length} mục</span></button>
          <button className={`btn sm whitespace-nowrap ${on ? 'pri' : ''}`} id={'pt-' + i} aria-pressed={on} aria-label={`${x.name}: ${st === 'Đang bật' ? 'đang bật' : st === 'Tắt' ? 'tắt' : st.toLowerCase()}`} data-testid="pin-on"
            title={au ? 'Bấm: bỏ lịch, về bật / tắt tay' : 'Bấm: bật / tắt'}
            onClick={() => { if (au) { x.from = ''; x.to = ''; x.enabled = on; api.re(); api.toast(`${x.name}: đã bỏ lịch, ${on ? 'đang bật' : 'đang tắt'} (bật / tắt tay)`); return; }
              x.enabled = !x.enabled; api.re(); api.toast(`${x.name}: ${x.enabled ? 'đã bật (hiện tab trên POS)' : 'đã tắt (vẫn lưu)'}`); }}>{st}</button></div>; })}</div>
      <HelpBtn id="ghim" />
    </div>
    {s && <div key={s.id}>
      <div className="grid sm:grid-cols-3 gap-2">
        <div><label className="lbl" htmlFor="g-name">Tên bộ</label><input className="fld" id="g-name" defaultValue={s.name} onBlur={(e) => { if (e.target.value.trim()) { s.name = e.target.value.trim(); api.re(); } }} /></div>
        <PinSched s={s} api={api} c={c} />
      </div>
      <div className="flex items-center gap-1.5 mt-2">
        <Combo id="g-add" label="Thêm vào bộ ghim" wrap="flex-1" ph='Thêm: gõ tên, mã, mã vạch, tên khác, "ong 21", "nhom van"… ↑↓ Enter' items={pinOpts} keep={pinKeep} value="" text={() => ''} onPick={add} />
        <span className="text-[11.5px] text-muted num whitespace-nowrap" data-testid="g-n">{G.length}/60</span></div>
      {(offN > 0 || stale.length > 0) && <div className="flex flex-wrap items-center gap-1.5 mt-1.5 rounded-lg border border-dashed border-warn bg-warn/10 px-2 py-1 text-[12.5px]" data-testid="g-off" role="status">
        <span className="flex-1 min-w-0"><b>{offN ? `${offN} mục không hiện trên POS` : `${stale.length} loại đã bỏ`}</b> ({[...new Set(G.map(pinOff).filter(Boolean))].join(', ') || 'loại đã bỏ'})</span>
        <button className="btn sm" id="g-clean" onClick={() => keep(`Đã dọn ${stale.length} mục`, () => { s.items = s.items.filter((it) => !stale.includes(it)); })}>Dọn {stale.length} mục</button></div>}
      <h4 className="font-semibold mt-2.5">Xem trước trên POS (thứ tự từ trái sang phải)</h4>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] max-sm:grid-cols-1 gap-1.5 mt-1.5" data-testid="g-items">
        {G.map((g, i) => { const t = pinCard(g), off = pinOff(g), key = g.its[0];
          return <div key={key} className={`pvt flex flex-col gap-0.5 rounded-lg border bg-surface p-2 cursor-grab min-w-0 ${off ? 'border-dashed border-muted opacity-75' : 'border-line'}`} draggable data-i={i} data-pg={g.pid ?? 'c:' + g.cat}
            onDragStart={() => { drag.current = i; }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const d = drag.current; if (d < 0 || d === i) return; const a = [...G], x = a.splice(d, 1)[0]; a.splice(i, 0, x); drag.current = -1; flatG(a); api.re(); }}>
            <span className="text-[11px] text-muted">{i + 1} · {t.k}{off && <span className="tag ml-1" data-testid="g-offtag">không hiện: {off}</span>}</span><b className="[overflow-wrap:anywhere]">{t.n}</b>
            <span className="text-[11.5px] text-muted [overflow-wrap:anywhere]" data-testid="g-v">{t.v}</span>
            <span className="flex flex-wrap gap-1"><button className="btn sm" id={'pv-l-' + i} aria-label={'Đưa lên trước: ' + t.n} disabled={!i} onClick={() => mv(i, -1)}>◀</button><button className="btn sm" id={'pv-r-' + i} aria-label={'Đưa ra sau: ' + t.n} disabled={i === G.length - 1} onClick={() => mv(i, 1)}>▶</button>
              {g.pid && P(g.pid)?.variants && <button className="btn sm" id={'pv-e-' + i} data-testid="pv-ed" onClick={() => setVp({ pid: g.pid!, back: 'pv-e-' + i })}>Sửa loại…</button>}
              <button className="btn sm ghost" aria-label={'Bỏ ' + t.n} onClick={() => keep('Đã bỏ ' + t.n, () => { s.items = s.items.filter((it) => !g.its.includes(it)); })}><X /></button></span></div>; })}
        {!G.length && <div className="col-span-full py-6 text-center text-muted">Bộ trống: thêm bằng ô tìm ở trên</div>}
      </div>
      <p className="text-[11.5px] text-muted mt-1">Kéo thả ô hoặc ◀ ▶ để đổi thứ tự. Hàng chọn nhiều loại là 1 ô ở đây, ra POS mỗi loại một ô.</p>
      <div className="flex gap-1.5 mt-1.5">
        <button className="btn" onClick={() => { const c = structuredClone(s); c.id = 's' + Date.now(); c.name = s.name + ' (bản sao)'; c.enabled = false; c.from = ''; c.to = ''; pinned.push(c); setSel(c.id); api.re(); api.toast('Đã nhân bản (đang tắt, không lịch)'); }}><Copy />Nhân bản bộ</button>
        <button className="btn ghost" onClick={() => { const i = pinned.indexOf(s), x = pinned.splice(i, 1)[0]; setSel(pinned[0]?.id ?? ''); api.re(); api.undo('Đã xoá bộ ' + x.name, () => pinned.splice(i, 0, x)); }}><X />Xoá bộ</button>
      </div>
      {vp && <VarPick s={s} pid={vp.pid} onClose={() => { const b = vp.back; setVp(null); setTimeout(() => document.getElementById(b)?.focus(), 30); }}
        onSave={(add, txt) => { const p = P(vp.pid)!, had = G.some((g) => g.pid === vp.pid); if (!had && G.length >= 60) { api.toast('Tối đa 60 ô mỗi bộ (PNS-10)'); return; }
          const b = vp.back; pinPut(s, vp.pid, add); setVp(null); api.re(); api.toast(`Đã ghim ${p.name}: ${txt}`); setTimeout(() => document.getElementById(b)?.focus(), 30); }} />}
    </div>}
  </>;
}
/* lịch: gõ dd/mm, sai → viền đỏ + dòng báo, chưa lưu; đúng → lưu, ghi đợt đang chạy / sắp tới (âm lịch kèm ngày dương) */
function PinSched({ s, api, c }: { s: PinnedSet; api: TabApi; c: ReturnType<typeof pinSched> }) {
  const [f, setF] = useState(s.from), [t, setT] = useState(s.to), [lu, setLu] = useState(s.lunar);
  const c2 = pinSched({ from: f, to: t, lunar: lu }), bad = c2 === 'bad', dirty = f !== s.from || t !== s.to || lu !== s.lunar;
  const one = (x: string) => !x.trim() || /^\s*\d{1,2}\s*\/\s*\d{1,2}\s*$/.test(x);
  const save = (nf = f, nt = t, nl = lu) => { if (pinSched({ from: nf, to: nt, lunar: nl }) === 'bad') return; s.from = nf.trim(); s.to = nt.trim(); s.lunar = nl; api.re(); };
  const cur = dirty ? c2 : c, on = Array.isArray(cur) && pinShown({ ...s, from: f, to: t, lunar: lu });
  return <div className="sm:col-span-2 min-w-0"><span className="lbl">Lịch tự động (bỏ trống = bật / tắt tay)</span>
    <div className="flex flex-wrap items-center gap-1.5">
      {([['g-from', 'Từ ngày', 'từ dd/mm', f, setF], ['g-to', 'Đến ngày', 'đến dd/mm', t, setT]] as const).map(([id, l, ph, v, set]) =>
        <input key={id} id={id} className={`fld !w-28 ${bad && (!one(v) || one(f) && one(t)) && (f.trim() || t.trim()) ? '!border-danger' : ''}`} aria-label={l} placeholder={ph} inputMode="numeric" value={v} aria-invalid={bad && (!one(v) || (one(f) && one(t)))} aria-describedby="g-sch"
          onChange={(e) => set(e.target.value)} onBlur={() => save()} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } if (e.key === 'Escape') { setF(s.from); setT(s.to); } }} />)}
      <label className="text-[12px] flex items-center gap-1 min-h-8"><input type="checkbox" id="g-lunar" checked={lu} onChange={(e) => { setLu(e.target.checked); save(f, t, e.target.checked); }} /> âm lịch</label></div>
    <div className={`text-[12px] mt-0.5 ${bad ? 'text-danger font-semibold' : 'text-muted'}`} id="g-sch" data-testid="g-sch" role="status">
      {bad ? 'Ngày gõ chưa đúng: dạng dd/mm, VD 20/1 (cần cả Từ và Đến). Chưa lưu lịch.'
        : Array.isArray(cur) ? <>{lu ? `Âm ${f.trim()} → ${t.trim()} = dương ` : 'Từ '}<b>{dmy(cur[0])}</b>{lu ? ' → ' : ' đến '}<b>{dmy(cur[1])}</b> · {on ? <b>đang trong lịch (POS có tab)</b> : 'ngoài lịch (POS không có tab)'}</>
          : 'Không lịch: bật / tắt tay.'}</div></div>;
}
/* hộp chọn loại: Tất cả loại (tự thêm loại mới) / Chọn loại · chip lọc theo thuộc tính · Chọn / Bỏ cả loại đang lọc · Space tick, ↑↓, Enter lưu, Esc đóng */
function VarPick({ s, pid, onClose, onSave }: { s: PinnedSet; pid: string; onClose: () => void; onSave: (add: string[], txt: string) => void }) {
  const p = P(pid)!, ks = vkeys(p), g = pinGroups(s.items).find((x) => x.pid === pid), A = p.variants!.attrs;
  const [all, setAll] = useState(!!g && !g.vids), [sel, setSel] = useState<Set<string>>(() => new Set(g?.vids?.filter((v) => ks.includes(v)) ?? [])), [f, setF] = useState<Record<number, string[]>>({});
  const vis = ks.filter((k) => vparts(k).every((v, i) => !f[i]?.length || f[i].includes(v))), vOn = vis.filter((k) => sel.has(k)).length;
  const go = () => { if (all || sel.size === ks.length) onSave(['p:' + pid], 'mọi loại'); else if (sel.size) onSave(ks.filter((k) => sel.has(k)).map((k) => `v:${pid}|${k}`), sel.size + ' loại'); };
  const ok = all || sel.size > 0;
  useEffect(() => { setTimeout(() => document.getElementById(all ? 'vp-all' : 'vp-pick')?.focus(), 30); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Modal ce fit size="md" title={'Ghim ' + p.name} onClose={onClose} footer={<><span className="text-[12.5px] mr-auto" data-testid="vp-n">{all ? 'Ghim cả hàng' : <>Đã chọn <b>{sel.size}</b> / {ks.length} loại</>}</span>
    <button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="vp-ok" disabled={!ok} onClick={go}>LƯU<K>Enter</K></button></>}>
    <div className="flex flex-col gap-2 text-[13px]" data-testid="vp"
      onKeyDown={(e) => { const el = e.target as HTMLElement;
        if (e.key === 'Enter' && el.tagName === 'INPUT') { e.preventDefault(); if (ok) go(); }
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && el.dataset.v != null) { e.preventDefault(); const l = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-v]')], i = l.indexOf(el); l[i + (e.key === 'ArrowDown' ? 1 : -1)]?.focus(); } }}>
      <div className="flex flex-wrap gap-x-4 gap-y-1" role="radiogroup" aria-label="Ghim loại nào">
        <label className="flex items-center gap-1.5 min-h-9 cursor-pointer"><input type="radio" name="vp-m" id="vp-all" checked={all} onChange={() => setAll(true)} /><b>Tất cả loại</b><span className="text-muted">({ks.length}, tự thêm loại mới)</span></label>
        <label className="flex items-center gap-1.5 min-h-9 cursor-pointer"><input type="radio" name="vp-m" id="vp-pick" checked={!all} onChange={() => setAll(false)} /><b>Chọn loại</b></label></div>
      <fieldset disabled={all} className={`flex flex-col gap-1.5 min-w-0 ${all ? 'opacity-50' : ''}`}>
        {A.map((a, i) => <div key={i} className="flex flex-wrap items-center gap-1" role="group" aria-label={'Lọc ' + a.label}><span className="text-[12px] font-semibold min-w-9">{a.label}</span>
          {a.values.filter((v) => ks.some((k) => vparts(k)[i] === v)).map((v) => { const on = !!f[i]?.includes(v);
            return <button key={v} type="button" className={`btn sm ${on ? 'pri' : ''}`} aria-pressed={on} data-fa={i} data-fv={v} onClick={() => setF({ ...f, [i]: on ? f[i].filter((x) => x !== v) : [...(f[i] ?? []), v] })}>{lab(a, v)}</button>; })}</div>)}
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="btn sm" id="vp-on" onClick={() => setSel(new Set([...sel, ...vis]))}>Chọn cả {vis.length} loại đang lọc</button>
          <button type="button" className="btn sm" id="vp-off" disabled={!vOn} onClick={() => setSel(new Set([...sel].filter((k) => !vis.includes(k))))}>Bỏ chọn {vOn} loại đang lọc</button></div>
        <div className="border border-line rounded-lg max-h-[46vh] overflow-y-auto" role="group" aria-label="Các loại">
          {vis.map((k) => { const st = p.variants!.stock[k] ?? 0;
            return <label key={k} className="flex items-center gap-2 px-2 py-1.5 min-h-10 border-b border-line last:border-b-0 cursor-pointer hover:bg-surface-2 min-w-0">
              <input type="checkbox" data-v={k} checked={sel.has(k)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(k); else n.delete(k); setSel(n); }} />
              <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">{vnE(p, k)}</span><span className="text-[11.5px] text-muted num whitespace-nowrap">{fmt(p.variants!.price[k] || 0)}đ · {st <= 0 ? 'hết' : 'tồn ' + qf(st)}</span></label>; })}
          {!vis.length && <p className="m-0 p-2 text-muted">Không có loại khớp bộ lọc.</p>}
        </div>
      </fieldset>
    </div>
  </Modal>;
}

/* HH-9C3 (DUYỆT WIREFRAME hh-9.html, "đồng ý HH-9" 2026-11-14): tab Thương hiệu · danh sách (ô tìm, ↑↓ Enter) → sửa tên · trùng tên (không phân biệt hoa thường)
   → chọn sẵn Gộp · Gộp vào thương hiệu có sẵn · Xoá (hỏi lại, gỡ khỏi hàng, không xoá hàng). Chỉ Chủ / Người nhà; hoàn tác ở thông báo.
   GTH-1 (DUYỆT WIREFRAME gth-1.html, "đồng ý" 2026-11-24): khung "Có thể trùng" (bỏ dấu / hoa thường / khoảng trắng / gạch; giữ tên nhiều hàng nhất, "Không trùng" = máy chủ nhớ)
   · tick nhiều → "Gộp N thương hiệu vào…" (hỏi lại) · mọi đổi tên / gộp / xoá do máy chủ làm một lượt (catalog/brands.py), hoàn tác trả đúng hàng còn mang tên mới. */
export function BrandTab({ api }: { api: TabApi }) {
  const mgr = api.role !== 'nv';
  const cnt = new Map<string, number>();
  for (const p of products) if (p.st !== 'luu' && p.brand) cnt.set(p.brand, (cnt.get(p.brand) ?? 0) + 1);
  const all = nat([...cnt.keys()]), nOf = (b: string) => cnt.get(b) ?? 0;
  const [q, setQ] = useState(''), [hi, setHi] = useState(0), [ed, setEd] = useState<string | null>(() => { const b = takePre('th'); return b && mgr && cnt.has(b) ? b : null; }), [nm, setNm] = useState(() => ed ?? ''), [to, setTo] = useState(''), [err, setErr] = useState('');
  const [pick, setPick] = useState<Record<string, boolean>>({}), [keep, setKeep] = useState<Record<string, string>>({}), [mto, setMto] = useState(''), [busy, setBusy] = useState(false);
  const sel = all.filter((b) => pick[b]), dups = mgr ? dupGroups(cnt) : [];
  const shown = all.filter((b) => !q.trim() || match(q, b)), hi0 = Math.min(hi, Math.max(0, shown.length - 1));
  const open = (b: string) => { if (!mgr) { api.toast('Sửa thương hiệu: Chủ / Người nhà'); return; } setEd(b); setNm(b); setTo(''); setErr(''); setTimeout(() => (document.getElementById('br-n') as HTMLInputElement | null)?.select(), 20); };
  const close = () => { const b = ed; setEd(null); setTimeout(() => document.querySelector<HTMLElement>(`[data-br="${CSS.escape(b ?? '')}"]`)?.focus(), 20); };
  /* máy chủ đổi một lượt · nhật ký ở thông báo + hoàn tác */
  const run = async (from: string[], next: string, txt: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await brMerge(from, next);
      setEd(null); setPick({}); setMto(''); api.re();
      api.undo(`${txt} · ${r.n} hàng`, () => { void brUndo(r).then(api.re, (e) => api.toast('Chưa hoàn tác được: ' + (e instanceof Error ? e.message : String(e)))); });
    } catch (e) { api.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))); } finally { setBusy(false); }
  };
  const save = () => {
    const n = nm.trim(), b = ed!;
    if (!n) { setErr('Gõ tên thương hiệu (muốn bỏ thì bấm Xoá)'); return; }
    if (n === b) { close(); return; }
    const dup = all.find((x) => x !== b && norm(x) === norm(n));
    if (dup) { setTo(dup); setErr(`"${dup}" đã có: chọn Gộp để chuyển ${nOf(b)} hàng sang`); setTimeout(() => document.getElementById('br-g')?.focus(), 20); return; }
    void run([b], n, `Đã đổi thương hiệu ${b} → ${n}`);
  };
  const merge = (into: string) => { if (!into || into === ed) return; void run([ed!], into, `Đã gộp ${ed} vào ${into}`); };
  const del = async () => { if (await sure(`Xoá thương hiệu "${ed}"?`, { d: `${nOf(ed!)} hàng sẽ không còn thương hiệu (hàng giữ nguyên).`, ok: 'Xoá thương hiệu', bad: true })) void run([ed!], '', `Đã xoá thương hiệu ${ed}`); };
  const many = async () => {
    const into = mto.trim(), fs = sel.filter((x) => x !== into);
    if (!into || !fs.length) return;
    const n = fs.reduce((t, b) => t + nOf(b), 0);
    if (await sure(`Gộp ${fs.length} thương hiệu vào ${into}?`, { d: `${fs.join(', ')} → ${into}: ${n} hàng đổi thương hiệu. Chứng từ cũ giữ nguyên.`, ok: `Gộp ${n} hàng` })) void run(fs, into, `Đã gộp ${fs.join(', ')} vào ${into}`);
  };
  const ignore = (g: string[]) => { void brIgnore(g).then(api.re, (e) => api.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e)))); };
  return <div className="grid lg:grid-cols-[400px_1fr] gap-2.5 items-start" data-testid="br-tab">
    <section className={`rounded-xl border border-line bg-surface p-2 min-w-0 ${ed ? 'max-lg:hidden' : ''}`} aria-label="Danh sách thương hiệu">
      {dups.length > 0 && <div className="rounded-lg border border-dashed border-muted bg-warning/8 p-2 mb-2 flex flex-col gap-2" data-testid="br-dups">
        <b className="text-[12.5px]">Có thể trùng · {dups.length} nhóm</b>
        {dups.map((g) => { const sg = grpSig(g), k = keep[sg] && g.includes(keep[sg]) ? keep[sg] : g[0];
          return <div key={sg} className="flex flex-wrap items-center gap-1.5 border-t border-line pt-1.5 min-w-0" data-dup={sg} role="radiogroup" aria-label={'Giữ tên cho nhóm ' + g.join(', ')}>
            <span className="text-[12px] text-muted">Giữ tên:</span>
            {g.map((b) => <label key={b} className="inline-flex items-center gap-1 min-h-8 max-w-full rounded-full border border-line px-2.5 cursor-pointer text-[12.5px] [overflow-wrap:anywhere]">
              <input type="radio" name={'dk-' + sg} checked={k === b} onChange={() => setKeep({ ...keep, [sg]: b })} />{b}<span className="text-[11px] text-muted num">{nOf(b)}</span></label>)}
            <button className="btn sm pri max-lg:w-full" data-testid="dup-go" disabled={busy} onClick={() => void run(g.filter((x) => x !== k), k, `Đã gộp ${g.filter((x) => x !== k).join(', ')} vào ${k}`)}>Gộp {g.length} → {k}</button>
            <button className="btn sm" data-testid="dup-no" onClick={() => ignore(g)}>Không trùng</button></div>; })}
      </div>}
      <input id="br-q" className="fld" placeholder="Tìm thương hiệu… ( / )" aria-label="Tìm thương hiệu" autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setHi(0); }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (shown.length) setHi((hi0 + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length); } else if (e.key === 'Enter' && shown[hi0]) { e.preventDefault(); open(shown[hi0]); } }} />
      <div aria-label="Thương hiệu" className="mt-1.5 border border-line rounded-lg overflow-hidden max-h-[60vh] overflow-y-auto">
        {shown.map((b, i) => <div key={b} className={`flex items-center border-b border-line last:border-b-0 hover:bg-surface-2 ${b === ed ? 'bg-primary/10' : ''}`}>
          {mgr && <input type="checkbox" className="ml-2 size-5 shrink-0 cursor-pointer" aria-label={'Chọn ' + b} data-brc={b} checked={!!pick[b]} onChange={(e) => setPick({ ...pick, [b]: e.target.checked })} />}
          <button data-br={b} aria-current={b === ed || (!ed && i === hi0 && !!q) || undefined} onClick={() => open(b)}
            className={`flex flex-1 min-w-0 items-center gap-2 text-left px-2 py-1.5 min-h-10 cursor-pointer ${!ed && i === hi0 && q ? 'bg-surface-2' : ''}`}>
            <span className="flex-1 min-w-0 font-semibold break-words">{b}</span><span className="text-[11.5px] text-muted whitespace-nowrap">{nOf(b)} hàng</span></button></div>)}
        {!shown.length && (all.length ? <p className="text-[12px] text-muted m-0 p-2">Không có thương hiệu khớp.</p>
          : <Empty title="Chưa có thương hiệu" act={<button className="btn sm" onClick={() => api.filterSp({})}>Mở Sản phẩm</button>}>Thương hiệu tạo khi gõ ở hồ sơ hàng (khung Mã &amp; nhận diện).</Empty>)}
      </div>
      {sel.length > 0 && <div className="max-lg:sticky max-lg:bottom-0 z-10 mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-line bg-surface-2 p-1.5" data-testid="br-bar">
        <b className="text-[12.5px]">Đã chọn {sel.length}</b><span className="text-[12px] text-muted">· {sel.reduce((t, b) => t + nOf(b), 0)} hàng</span>
        <Combo id="br-mto" label="Gộp vào thương hiệu" ph="Gộp vào thương hiệu…" className="!w-[200px] max-w-full" items={() => [...sel, ...all.filter((x) => !pick[x])].map((x) => ({ v: x, t: x, s: nOf(x) + ' hàng' + (pick[x] ? ' · đã chọn' : '') }))} value={mto} onPick={setMto} />
        <button className="btn sm pri" id="br-mgo" disabled={busy || !mto || !sel.some((x) => x !== mto)} onClick={many}>Gộp {sel.filter((x) => x !== mto).length || sel.length} thương hiệu{mto ? ' vào ' + mto : ' vào…'}</button>
        <button className="btn sm ghost" onClick={() => setPick({})}>Bỏ chọn</button></div>}
      <p className="text-[11.5px] text-muted mt-1.5 mb-0">{mgr ? 'Enter / bấm tên để sửa tên, gộp, xoá · tick nhiều để gộp một lần. Thương hiệu mới: gõ ở hồ sơ hàng.' : 'Nhân viên: chỉ xem.'}</p>
    </section>
    {ed == null && all.length > 0 && <section className="max-lg:hidden rounded-xl border border-dashed border-line p-2.5 text-center text-[12.5px] text-muted" data-testid="br-hint">{mgr ? 'Chọn một thương hiệu bên trái để sửa tên, gộp, xoá · tick nhiều để gộp một lần' : 'Chọn thương hiệu để xem'}</section>}
    {ed != null && <section className="rounded-xl border border-line bg-surface p-2.5 min-w-0 flex flex-col gap-2" aria-label={'Sửa thương hiệu ' + ed} data-testid="br-ed"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}>
      <div className="flex flex-wrap items-center gap-1.5"><button className="btn sm lg:hidden" onClick={close}>‹ Thương hiệu</button><b className="text-[15px] break-words min-w-0">{ed}</b><span className="text-[12px] text-muted">{nOf(ed)} hàng</span>
        <button className="btn sm ghost ml-auto" onClick={() => api.filterSp({ brand: ed })}>Xem hàng</button></div>
      <label className="lbl !m-0" htmlFor="br-n">Tên thương hiệu</label>
      <input id="br-n" className="fld" value={nm} autoComplete="off" onChange={(e) => { setNm(e.target.value); setErr(''); setTo(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }} />
      <div className="flex flex-wrap items-center gap-1.5">
        <button className="btn pri" id="br-save" disabled={busy} onClick={save}>Lưu tên<K>Enter</K></button>
        <Combo id="br-to" label="Gộp vào thương hiệu" ph="Gộp vào thương hiệu…" className="!w-[220px] max-w-full" items={() => all.filter((x) => x !== ed).map((x) => ({ v: x, t: x, s: nOf(x) + ' hàng' }))} value={to} onPick={setTo} />
        <button className="btn" id="br-g" disabled={!to || busy} onClick={() => merge(to)}>Gộp{to ? ` vào ${to}` : ''}</button>
        <button className="btn ghost text-danger ml-auto" id="br-del" disabled={busy} onClick={del}>Xoá thương hiệu</button>
      </div>
      {err && <div className="text-[12px] text-danger font-semibold" role="alert" data-testid="br-err">{err}</div>}
      <p className="text-[11.5px] text-muted m-0">Đổi tên / gộp / xoá áp mọi hàng của thương hiệu này (máy chủ đổi một lượt); chứng từ cũ giữ nguyên. Esc đóng.</p>
    </section>}
  </div>;
}
