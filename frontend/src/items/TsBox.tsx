/* TS-1 đợt 1 ("đồng ý" 2026-11-29, ts-1.html W1 + W2): mẫu thông số của nhóm (Hàng hoá › Nhóm hàng › cột Thông số) và khung Thông số trong hồ sơ hàng.
   Trường = thuộc tính dùng chung (kiểu Số + đơn vị / chọn sẵn / chữ) + Tốt khi + Chính + tên khác (Dán thông số). Nhóm con dùng mẫu nhóm cha + trường riêng.
   Đổi mẫu không xoá số đã nhập (trường bỏ ra thì ẩn, thêm lại còn số). Hàng nhiều loại: chung + loại "Ghi riêng" (như Quy cách QC-1). */
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useState } from 'react';
import { attrDefs, products } from '../data/mock';
import { vkeys, vnE } from '../lib/items';
import { norm } from '../lib/search';
import { defOf, fLabel, fUnit, numOf, parsePaste, tplOf, tsKeys, tsTxt } from '../lib/ts';
import type { AttrDef, Category, Product, TsF, TsV } from '../lib/types';
import { Combo } from '../ui/Combo';
import { Modal } from '../ui/Modal';

const kindTxt = (d?: AttrDef) => (!d ? 'chữ' : d.kind === 'so' ? 'Số' + (d.unit ? ' · ' + d.unit : '') : d.values.length ? 'Chọn: ' + d.values.slice(0, 4).join(' · ') + (d.values.length > 4 ? '…' : '') : 'Chữ');
const GOODS = (d?: AttrDef): [TsF['good'], string][] => (d?.kind === 'so' ? [['', 'không so'], ['hi', 'cao hơn'], ['lo', 'thấp hơn']] : d?.values.length ? [['', 'không so'], ['ord', 'theo thứ tự']] : [['', 'không so']]);

/* ===== W1 mẫu thông số của nhóm ===== */
export function TsTplModal({ c, onClose, onSaved }: { c: Category; onClose: () => void; onSaved: (m: string) => void }) {
  const inh = tplOf(c.id).filter((f) => f.from), [own, setOwn] = useState<TsF[]>(() => structuredClone(c.cfg?.ts ?? []));
  const [nw, setNw] = useState<{ label: string; kind: 'so' | 'chon' | 'chu'; unit: string; vals: string } | null>(null), [err, setErr] = useState('');
  const put = (i: number, x: Partial<TsF>) => setOwn(own.map((f, j) => (j === i ? { ...f, ...x } : f)));
  const mv = (i: number, j: number) => { const a = [...own]; [a[i], a[j]] = [a[j], a[i]]; setOwn(a); };
  const used = new Set([...inh.map((f) => f.k), ...own.map((f) => f.k)]);
  const add = (k: string) => { if (k && !used.has(k)) setOwn([...own, { k }]); };
  const mk = () => {
    const l = nw?.label.trim() ?? ''; if (!l) { setErr('Gõ tên thuộc tính'); return; }
    if (attrDefs.some((a) => norm(a.label) === norm(l))) { setErr(`Đã có thuộc tính "${l}": chọn ở ô tìm`); return; }
    const a: AttrDef = { key: 'a' + Date.now(), label: l, values: nw!.kind === 'chon' ? [...new Set(nw!.vals.split(',').map((x) => x.trim()).filter(Boolean))] : [], ...(nw!.kind === 'so' ? { kind: 'so' as const, ...(nw!.unit.trim() ? { unit: nw!.unit.trim().slice(0, 10) } : {}) } : {}) };
    attrDefs.push(a); setOwn([...own, { k: a.key }]); setNw(null); setErr('');
  };
  const save = () => { c.cfg ??= {}; const t = own.map((f) => ({ k: f.k, ...(f.good ? { good: f.good } : {}), ...(f.main ? { main: true } : {}), ...(f.al?.trim() ? { al: f.al.trim().slice(0, 80) } : {}), ...(f.good === 'ord' && f.o?.length ? { o: f.o } : {}) }));
    if (t.length) c.cfg.ts = t; else delete c.cfg.ts; onSaved(`${c.name}: mẫu thông số ${inh.length + t.length} trường (số đã nhập ở hàng giữ nguyên)`); onClose(); };
  const head = <tr><th>Trường (thuộc tính dùng chung)</th><th>Kiểu · đơn vị</th><th>Tốt khi</th><th>Chính</th><th>Tên khác (khi dán)</th><th /></tr>;
  return <Modal ce size="lg" fit title={'Mẫu thông số · ' + c.name} onClose={onClose}
    footer={<>{err && <span className="mr-auto text-[12.5px] text-danger" role="alert">{err}</span>}<button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="tt-save" data-save onClick={save}>Lưu mẫu</button></>}>
    <div className="flex flex-col gap-2 text-[12.5px]" data-testid="tt-tpl">
      {inh.length > 0 && <p className="m-0 text-muted">Kế thừa từ nhóm cha: {inh.length} trường (hiện mờ, sửa ở nhóm cha).</p>}
      <div className="overflow-x-auto"><table className="pm w-full" data-testid="tt-rows"><thead>{head}</thead><tbody>
        {inh.map((f) => <tr key={f.k} className="text-muted" data-tk={f.k}><td>{fLabel(f.k)} <span className="text-[11px]">(từ {f.from})</span></td><td>{kindTxt(defOf(f.k))}</td><td>{GOODS(defOf(f.k)).find(([g]) => g === (f.good ?? ''))?.[1]}{f.o ? ': ' + f.o.join(' > ') : ''}</td><td>{f.main ? 'Chính' : ''}</td><td>{f.al}</td><td /></tr>)}
        {own.map((f, i) => { const d = defOf(f.k); return <tr key={f.k} data-tk={f.k}><td className="font-medium">{fLabel(f.k)}</td><td>{kindTxt(d)}</td>
          <td><select className="fld !h-8 !w-auto" aria-label={'Tốt khi · ' + fLabel(f.k)} value={f.good ?? ''} onChange={(e) => put(i, { good: e.target.value as TsF['good'], ...(e.target.value === 'ord' && !f.o ? { o: [...(d?.values ?? [])] } : {}) })}>{GOODS(d).map(([g, t]) => <option key={g} value={g}>{t}</option>)}</select>
            {f.good === 'ord' && <input className="fld !h-8 !w-44 mt-1 block" aria-label={'Thứ tự tốt → kém · ' + fLabel(f.k)} title="Tốt nhất trước, cách nhau dấu phẩy" placeholder="tốt trước, dấu phẩy" key={(f.o ?? []).join(',')} defaultValue={(f.o ?? []).join(', ')}
              onBlur={(e) => put(i, { o: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />}</td>
          <td className="text-center"><input type="checkbox" className="size-4" aria-label={'Trường chính · ' + fLabel(f.k)} checked={!!f.main} onChange={(e) => put(i, { main: e.target.checked })} /></td>
          <td><input className="fld !h-8 !w-40" maxLength={80} aria-label={'Tên khác · ' + fLabel(f.k)} placeholder="VD Đầu ra, số đầu" value={f.al ?? ''} onChange={(e) => put(i, { al: e.target.value })} /></td>
          <td className="whitespace-nowrap"><button className="btn sm ghost ib" aria-label={'Đưa lên · ' + fLabel(f.k)} disabled={!i} onClick={() => mv(i, i - 1)}><ArrowUp /></button><button className="btn sm ghost ib" aria-label={'Đưa xuống · ' + fLabel(f.k)} disabled={i === own.length - 1} onClick={() => mv(i, i + 1)}><ArrowDown /></button>
            <button className="btn sm ghost ib" aria-label={'Bỏ trường · ' + fLabel(f.k)} onClick={() => setOwn(own.filter((_, j) => j !== i))}><X /></button></td></tr>; })}
        {!inh.length && !own.length && <tr><td colSpan={6} className="text-muted">Chưa có trường nào.</td></tr>}
      </tbody></table></div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Combo id="tt-add" label="Thêm trường: gõ tìm thuộc tính dùng chung" wrap="flex-[1_1_240px] min-w-0" ph="+ Thêm trường: gõ tìm thuộc tính có sẵn…" items={() => attrDefs.filter((a) => !a.arch && !used.has(a.key)).map((a) => ({ v: a.key, t: a.label, s: kindTxt(a) }))} text={(v) => defOf(v)?.label ?? v} value="" onPick={add} />
        <button className="btn sm" id="tt-new" onClick={() => setNw(nw ? null : { label: '', kind: 'so', unit: '', vals: '' })}>Thuộc tính mới…</button></div>
      {nw && <div className="rounded-lg border border-line p-2 flex flex-wrap items-end gap-1.5" data-testid="tt-nw">
        <label className="flex flex-col gap-0.5">Tên<input id="tt-nw-l" className="fld !h-8 !w-44" autoFocus maxLength={40} value={nw.label} onChange={(e) => setNw({ ...nw, label: e.target.value })} /></label>
        <label className="flex flex-col gap-0.5">Kiểu<select id="tt-nw-k" className="fld !h-8 !w-auto" value={nw.kind} onChange={(e) => setNw({ ...nw, kind: e.target.value as 'so' })}><option value="so">Số</option><option value="chon">Chọn sẵn</option><option value="chu">Chữ</option></select></label>
        {nw.kind === 'so' && <label className="flex flex-col gap-0.5">Đơn vị<input id="tt-nw-u" className="fld !h-8 !w-24" maxLength={10} placeholder="W, L/phút" value={nw.unit} onChange={(e) => setNw({ ...nw, unit: e.target.value })} /></label>}
        {nw.kind === 'chon' && <label className="flex flex-col gap-0.5 flex-1 min-w-[160px]">Giá trị (dấu phẩy)<input id="tt-nw-v" className="fld !h-8" placeholder="IPX7, IPX5, IPX4" value={nw.vals} onChange={(e) => setNw({ ...nw, vals: e.target.value })} /></label>}
        <button className="btn sm pri" id="tt-nw-ok" onClick={mk}>Tạo + thêm vào mẫu</button></div>}
      <p className="m-0 text-[11.5px] text-muted">Tốt khi: ô tốt hơn được tô khi so sánh (kiểu chọn sẵn: gõ thứ tự tốt → kém). Chính: tính giá / 1 đơn vị (trường Số đầu tiên). Tên khác: khi dán thông số, "Đầu ra 2 vòi" khớp vào Số vòi.</p>
    </div>
  </Modal>;
}

/* ô nhập một giá trị: Số (7,2 hay 7.2, đơn vị ghi sẵn) · chọn sẵn · chữ */
function Val({ id, k, v, ph, set }: { id: string; k: string; v: number | string | undefined; ph?: string; set: (v: number | string | undefined) => void }) {
  const d = defOf(k), lb = fLabel(k);
  if (d?.values.length && d.kind !== 'so') return <select id={id} className="fld !h-8" aria-label={lb} value={v === undefined ? '' : String(v)} onChange={(e) => set(e.target.value || undefined)}>
    <option value="">{ph ? ph + ' (chung)' : '—'}</option>{[...new Set([...d.values, ...(v !== undefined && !d.values.includes(String(v)) ? [String(v)] : [])])].map((x) => <option key={x}>{x}</option>)}</select>;
  return <span className="inline-flex items-center gap-1 w-full"><input id={id} className="fld !h-8 min-w-0" aria-label={lb} placeholder={ph ?? ''} inputMode={d?.kind === 'so' ? 'decimal' : undefined} maxLength={80}
    key={String(v ?? '')} defaultValue={v === undefined ? '' : typeof v === 'number' ? String(v).replace('.', ',') : v}
    onBlur={(e) => { const t = e.target.value.trim(); if (!t) set(undefined); else if (d?.kind === 'so') { const n = numOf(t); if (n == null) { e.target.classList.add('bad'); return; } e.target.classList.remove('bad'); set(n); } else set(t); }} />
    {fUnit(k) && <span className="text-muted whitespace-nowrap">{fUnit(k)}</span>}</span>;
}

/* ===== W2 khung Thông số trong hồ sơ hàng ===== */
export function TsCard({ E, up, toast }: { E: Product; up: () => void; toast: (m: string) => void }) {
  const tpl = tplOf(E.cat || 'khac'), inT = new Set(tpl.map((f) => f.k)), keys = tsKeys(E); /* lỗi 2026-11-30: cả khoá chép từ hàng khác nhóm (xoá được) */
  const move = (k: string, d: number) => { const i = keys.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= keys.length) return; const a = [...keys]; [a[i], a[j]] = [a[j], a[i]]; E.tso = a; up();
    setTimeout(() => document.getElementById('e-ts-' + k)?.focus()); }; /* 2026-11-30 thứ tự dòng riêng hàng (↑ ↓ · Alt+↑ ↓) */
  const [paste, setPaste] = useState<string | null>(null), [cp, setCp] = useState(false), [nx, setNx] = useState(''), V = E.variants;
  const setK = (o: TsV | undefined, k: string, v: number | string | undefined): TsV => { const x = { ...(o ?? {}) }; if (v === undefined || v === '') delete x[k]; else x[k] = v; return x; };
  const put = (k: string, v: number | string | undefined) => { E.ts = setK(E.ts, k, v); up(); };
  const pr = paste != null ? parsePaste(paste, tpl) : null;
  const [mOn, setMOn] = useState<Record<number, boolean>>({});
  const apply = () => { if (!pr) return; let t = { ...(E.ts ?? {}), ...pr.hit }; pr.miss.forEach(([a, b], i) => { if (mOn[i] && a && b) t = { ...t, ['+' + a.slice(0, 40)]: b.slice(0, 80) }; }); E.ts = t; up(); setPaste(null); setMOn({});
    toast(`Đã điền ${Object.keys(pr.hit).length} trường${Object.values(mOn).filter(Boolean).length ? ` + ${Object.values(mOn).filter(Boolean).length} dòng ngoài mẫu` : ''} · bấm Lưu để ghi`); };
  const others = () => products.filter((p) => p.id !== E.id && p.ts && Object.keys(p.ts).length).sort((a, b) => Number(b.cat === E.cat) - Number(a.cat === E.cat)).map((p) => ({ v: p.id, t: p.name, s: Object.entries(p.ts!).slice(0, 3).map(([k, v]) => tsTxt(k, v)).join(' · ') }));
  return <div className="flex flex-col gap-1.5 text-[12.5px]" data-testid="e-ts">
    {!tpl.length && <p className="m-0 text-muted" data-testid="e-ts-none">Nhóm hàng này chưa có mẫu thông số: Chủ / Người nhà khai ở Hàng hoá › Nhóm hàng › cột Thông số. Vẫn thêm được dòng ngoài mẫu.</p>}
    {keys.length > 0 && <div className="grid grid-cols-[minmax(110px,auto)_minmax(0,1fr)] max-sm:grid-cols-1 gap-x-2 gap-y-1 items-center">{keys.map((k) => <div key={k} className="contents" data-ts={k}>
      <label htmlFor={'e-ts-' + k} className="max-sm:pt-1">{fLabel(k)}{!inT.has(k) && <span className="text-[10.5px] text-muted"> (ngoài mẫu)</span>}</label>
      <span className="flex items-center gap-1 min-w-0" onKeyDown={(e) => { if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); move(k, e.key === 'ArrowUp' ? -1 : 1); } }}><Val id={'e-ts-' + k} k={k} v={E.ts?.[k]} set={(v) => put(k, v)} />
        <button type="button" className="btn ghost ib sm max-sm:min-h-11 max-sm:min-w-11" data-up={k} aria-label={'Đưa ' + fLabel(k) + ' lên (Alt+↑)'} disabled={keys[0] === k} onClick={() => move(k, -1)}><ArrowUp /></button>
        <button type="button" className="btn ghost ib sm max-sm:min-h-11 max-sm:min-w-11" data-dn={k} aria-label={'Đưa ' + fLabel(k) + ' xuống (Alt+↓)'} disabled={keys[keys.length - 1] === k} onClick={() => move(k, 1)}><ArrowDown /></button>
        {!inT.has(k) && <button type="button" className="btn ghost ib sm max-sm:min-h-11 max-sm:min-w-11" aria-label={'Bỏ dòng ' + fLabel(k)} onClick={() => { put(k, undefined); if (E.tso) { E.tso = E.tso.filter((x) => x !== k); up(); } }}><X /></button>}</span></div>)}</div>}
    {E.tso && <p className="m-0 text-[11.5px] text-muted" data-testid="e-ts-ord">Thứ tự riêng của hàng này · <button type="button" className="btn sm ghost !h-7 max-sm:min-h-11" id="e-ts-reord" onClick={() => { E.tso = null; up(); }}>Theo mẫu nhóm</button></p>}
    <div className="flex flex-wrap items-center gap-1.5">
      <button type="button" className="btn sm" id="e-ts-paste" onClick={() => setPaste('')}>Dán thông số…</button>
      <button type="button" className="btn sm" id="e-ts-copy" onClick={() => setCp(!cp)}>Chép từ hàng khác…</button>
      <span className="inline-flex items-center gap-1"><input id="e-ts-nx" className="fld !h-8 !w-36" maxLength={40} placeholder="+ Dòng thêm: tên" aria-label="Tên dòng thêm (ngoài mẫu)" value={nx} onChange={(e) => setNx(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && nx.trim()) { e.preventDefault(); put('+' + nx.trim(), '…'); setNx(''); setTimeout(() => document.getElementById('e-ts-+' + nx.trim())?.focus()); } }} />
        <button type="button" className="btn sm" disabled={!nx.trim()} onClick={() => { put('+' + nx.trim(), '…'); setNx(''); }}>Thêm</button></span></div>
    {cp && <Combo id="e-ts-cp" label="Chép thông số từ hàng" items={others} text={(v) => products.find((p) => p.id === v)?.name ?? v} value="" ph="Gõ tên hàng có thông số (cùng nhóm lên trước)…"
      onPick={(id) => { const p = products.find((x) => x.id === id); if (!p?.ts) return; E.ts = { ...(E.ts ?? {}), ...p.ts }; up(); setCp(false); toast(`Đã chép ${Object.keys(p.ts).length} dòng thông số từ ${p.name}: sửa chỗ khác rồi Lưu`); }} />}
    {V && vkeys(E).length > 0 && tpl.length > 0 && <div className="overflow-x-auto"><table className="pm" data-testid="e-ts-v"><thead><tr><th>Loại</th><th>Thông số</th></tr></thead><tbody>
      {vkeys(E).map((vk) => { const o = V.ov?.[vk]?.ts; return <tr key={vk} data-vk={vk}><td className="whitespace-nowrap">{vnE(E, vk)}</td><td>
        {o ? <div className="flex flex-wrap items-center gap-1.5">{tpl.map((f) => <label key={f.k} className="inline-flex items-center gap-1 text-[12px]">{fLabel(f.k)}<span className="w-28"><Val id={`e-ts-${vk}-${f.k}`} k={f.k} v={o[f.k]} ph={tsTxt(f.k, E.ts?.[f.k]) || '—'}
          set={(v) => { const t = setK(o, f.k, v); ((V.ov ??= {})[vk] ??= {}).ts = t; up(); }} /></span></label>)}
          <button type="button" className="btn sm ghost" data-ts-chung={vk} onClick={() => { delete V.ov![vk].ts; up(); }}>Về theo chung</button></div>
          : <span className="inline-flex flex-wrap items-center gap-1.5"><span className="text-muted">theo chung</span><button type="button" className="btn sm !h-7" data-ts-own={vk} onClick={() => { ((V.ov ??= {})[vk] ??= {}).ts = {}; up(); }}>Ghi riêng</button></span>}</td></tr>; })}
    </tbody></table></div>}
    {paste != null && <Modal ce size="md" fit title="Dán thông số" onClose={() => setPaste(null)}
      footer={<><button className="btn" onClick={() => setPaste(null)}>Huỷ</button><button className="btn pri" id="e-ts-apply" disabled={!pr || (!Object.keys(pr.hit).length && !Object.values(mOn).some(Boolean))} onClick={apply}>Áp vào hồ sơ</button></>}>
      <div className="flex flex-col gap-2 text-[12.5px]">
        <textarea id="e-ts-txt" className="fld !h-28 py-1.5" autoFocus aria-label="Chữ thông số dán vào" placeholder={'Dán từ trang hãng / catalogue, VD:\nCông suất: 5W · Lưu lượng 7.2L/phút · Đầu ra 2 vòi'} value={paste} onChange={(e) => setPaste(e.target.value)} />
        {pr && (Object.keys(pr.hit).length > 0 || pr.miss.length > 0) && <table className="pm w-full" data-testid="e-ts-pv"><thead><tr><th>Trường</th><th>Máy đọc được</th><th>Đang có</th></tr></thead><tbody>
          {Object.entries(pr.hit).map(([k, v]) => <tr key={k} data-pv={k}><td>{fLabel(k)}</td><td className="font-medium">{tsTxt(k, v)}</td><td className="text-muted">{tsTxt(k, E.ts?.[k]) || '—'}</td></tr>)}
          {pr.miss.map(([a, b], i) => <tr key={'m' + i} className="text-muted" data-miss={i}><td colSpan={3}>{a ? <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={!!mOn[i]} onChange={(e) => setMOn({ ...mOn, [i]: e.target.checked })} />
            Không khớp trường: <b className="text-fg">{a}</b>: {b} · thêm thành dòng ngoài mẫu</label> : <>Không đọc được: {b}</>}</td></tr>)}</tbody></table>}
        <p className="m-0 text-[11.5px] text-muted">Khớp theo tên trường và tên khác ở mẫu nhóm (không dấu). Số 7,2 hay 7.2 đều được. Xem lại trước khi áp; chưa ghi tới khi bấm Lưu hồ sơ.</p>
      </div></Modal>}
  </div>;
}
