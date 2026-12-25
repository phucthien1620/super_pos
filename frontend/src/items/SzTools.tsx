/* Kích thước ở Hàng hoá (DUYỆT WIREFRAME Kích thước, kich-thuoc.html mục 2): dấu thiếu / cần xem lại, Lọc kích thước (Alt+K), khuôn của nhóm, tách từ Thông số / Tên */
import { useEffect, useState } from 'react';
import { products } from '../data/mock';
import { catOf, khuonOf, setSz, szNoP, szRvP, type Filt } from '../lib/items';
import { fmtSz, grab, miss, parseSz, review, type Cond } from '../lib/size';
import type { Category, Product } from '../lib/types';
import { Modal, K } from '../ui/Modal';

/* ⚠ thiếu B / thừa số (vẫn lưu) · khuôn đổi sau → "cần xem lại" (máy tự tính, số đã gõ giữ nguyên) */
export function SzFlag({ p, k }: { p: Product; k: string | null }) {
  const v = k ? p.variants?.ov?.[k]?.sz : p.sz, m = miss(v, khuonOf(p.cat).k);
  return m ? <span className="tag !h-4 !px-1 !text-[10px]" data-testid="sz-flag" title="Số lượng số khác khuôn của nhóm: xem lại (vẫn lưu)">⚠ {m}</span> : null;
}

const OPS = ['', '=', '>=', '<=', '>', '<'] as const;
const opT = (o: string) => (o ? o.replace('>=', '≥').replace('<=', '≤') : 'bất kỳ');
/* mỗi số một cặp dấu so sánh + số theo khuôn của nhóm đang lọc; chưa chọn nhóm / nhóm chưa có khuôn: Số 1, Số 2… */
export function SzFilter({ f, setF, n, szs, onSzs }: { f: Filt; setF: (f: Filt) => void; n: number; szs: 0 | 1 | -1; onSzs: () => void }) {
  const kh = f.cat ? khuonOf(f.cat) : { k: null, from: '' }, ks = kh.k?.k ?? ['Số 1', 'Số 2', 'Số 3', 'Số 4'];
  const [ops, setOps] = useState<string[]>(() => ks.map((_, i) => (f.sz?.[i] ? f.sz[i]!.op : '')));
  const [vals, setVals] = useState<string[]>(() => ks.map((_, i) => (f.sz?.[i] ? String(f.sz[i]!.n).replace('.', ',') : '')));
  useEffect(() => { /* đổi nhóm → bỏ lọc số cũ (tên số khác) */ setOps(ks.map(() => '')); setVals(ks.map(() => '')); }, [f.cat]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (o: string[], v: string[]) => {
    setOps(o); setVals(v);
    const sz: Cond[] = ks.map((_, i) => { const x = +String(v[i] ?? '').replace(',', '.'); return o[i] && String(v[i] ?? '').trim() && x >= 0 ? { op: o[i] as '=', n: x } : null; });
    setF({ ...f, sz: sz.some(Boolean) ? sz : undefined });
  };
  const all = products.filter((p) => p.st !== 'luu' && (!f.cat || catIn(p, f.cat))), nNo = all.filter(szNoP).length, nRv = all.filter(szRvP).length;
  return <div className="flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-muted px-2 py-1.5 mb-1.5 text-[12px]" data-testid="sz-f" role="group" aria-label="Lọc kích thước">
    {!kh.k && <span className="basis-full text-muted">{f.cat ? 'Nhóm này chưa có khuôn' : 'Chưa chọn nhóm'}: lọc theo vị trí số (Số 1, Số 2…). Khuôn đặt ở tab Nhóm hàng › cột Kích thước.</span>}
    {ks.map((k, i) => <label key={k + i} className="flex flex-col gap-0.5">{k}{kh.k?.u ? ` (${kh.k.u})` : ''}
      <span className="flex gap-0.5">
        <select className="fld !h-8 !w-auto" id={'szf-o' + i} aria-label={'So sánh ' + k} value={ops[i] ?? ''} onChange={(e) => put(ops.map((x, j) => (j === i ? e.target.value : x)), vals)}>
          {OPS.map((o) => <option key={o} value={o}>{opT(o)}</option>)}</select>
        <input className="fld !h-8 !w-16 num" id={'szf-v' + i} inputMode="decimal" aria-label={'Giá trị ' + k} value={vals[i] ?? ''}
          onChange={(e) => { const v = vals.map((x, j) => (j === i ? e.target.value : x)), o = ops.map((x, j) => (j === i && !x && e.target.value.trim() ? '=' : x)); put(o, v); }} /></span></label>)}
    <span className="flex flex-col gap-1">
      <label className="flex items-center gap-1.5"><input type="checkbox" id="szf-no" checked={!!f.szNo} onChange={(e) => setF({ ...f, szNo: e.target.checked || undefined })} />Chỉ hàng chưa có kích thước</label>
      <label className="flex items-center gap-1.5"><input type="checkbox" id="szf-rv" checked={!!f.szRv} onChange={(e) => setF({ ...f, szRv: e.target.checked || undefined })} />Cần xem lại{nRv ? ` (${nRv})` : ''}</label></span>
    <button className="btn sm" onClick={() => { put(ks.map(() => ''), ks.map(() => '')); setF({ ...f, sz: undefined, szNo: undefined, szRv: undefined }); }}>Xoá lọc</button>
    <button className="btn sm" id="szf-sort" aria-label={'Xếp theo kích thước' + (szs ? (szs === 1 ? ', đang tăng dần' : ', đang giảm dần') : '')} title="Theo số thứ nhất rồi thứ hai…; chưa có kích thước luôn cuối" onClick={onSzs}>Xếp theo kích thước {szs === 1 ? '↑' : szs === -1 ? '↓' : '↕'}</button>
    <span className="basis-full text-muted" data-testid="sz-count">{n} hàng{f.sz ? ' khớp lọc kích thước' : ''} · {nNo} hàng{f.cat ? ' trong nhóm ' + catOf(f.cat)?.c.name : ''} chưa có kích thước{f.sz && nNo ? ' (không khớp lọc)' : ''}</span>
  </div>;
}
const catIn = (p: Product, cat: string) => { let x = catOf(p.cat); while (x) { if (x.c.id === cat) return true; x = x.par ? catOf(x.par.id) : undefined; } return false; };

/* khuôn của nhóm: tên từng số, số bắt buộc, đơn vị; trống = theo nhóm cha / không có khuôn */
export function KhuonBox({ c, onClose, onSaved }: { c: Category; onClose: () => void; onSaved: (m: string) => void }) {
  const own = c.cfg?.sz, inh = catOf(c.id)?.par ? khuonOf(catOf(c.id)!.par!.id) : { k: null, from: '' };
  const [k, setK] = useState((own?.k ?? []).join(', ')), [need, setNeed] = useState(own ? String(own.need) : ''), [u, setU] = useState(own?.u ?? '');
  const save = () => {
    const ks = k.split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
    if (new Set(ks).size !== ks.length || ks.length > 6) { onSaved('Khuôn: tối đa 6 số, tên không trùng'); return; }
    c.cfg ??= {};
    if (ks.length) c.cfg.sz = { k: ks, need: Math.max(1, Math.min(+need || ks.length, ks.length)), u: u.trim() }; else delete c.cfg.sz;
    const kh = khuonOf(c.id).k, ps = products.filter((p) => p.st !== 'luu' && catIn(p, c.id)), rv = ps.filter((p) => p.sz?.length && review(p.sz, kh)).length;
    onClose(); onSaved(`${c.name}: ${ks.length ? 'đã lưu khuôn ' + ks.join(' × ') : 'bỏ khuôn riêng'}${rv ? ` · ${rv} hàng cần xem lại (số đã gõ giữ nguyên)` : ''}`);
  };
  return <Modal ce fit size="sm" title={'Khuôn kích thước · ' + c.name} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="kh-ok" onClick={save}>Lưu khuôn</button></>}>
    <div className="flex flex-col gap-2.5" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); save(); } }}>
      <div><label className="lbl" htmlFor="kh-k">Tên từng số, theo thứ tự (cách nhau dấu phẩy)</label><input className="fld" id="kh-k" autoFocus value={k} placeholder={inh.k ? `theo ${inh.from}: ${inh.k.k.join(', ')}` : 'VD d, D, B, B2'} onChange={(e) => setK(e.target.value)} /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="lbl" htmlFor="kh-n">Số bắt buộc (sau đó là tuỳ chọn)</label><input className="fld num" id="kh-n" inputMode="numeric" value={need} placeholder="mọi số" onChange={(e) => setNeed(e.target.value.replace(/\D/g, ''))} /></div>
        <div><label className="lbl" htmlFor="kh-u">Đơn vị</label><input className="fld" id="kh-u" value={u} placeholder="mm" onChange={(e) => setU(e.target.value)} /></div></div>
      <p className="text-[11.5px] text-muted m-0">Đổi khuôn không sửa số đã gõ. Hàng có số lượng số khác khuôn mới → "cần xem lại" (lọc được ở Lọc kích thước). Nhóm con không đặt riêng dùng khuôn của nhóm cha. Để trống tên = {inh.k ? 'theo ' + inh.from : 'không có khuôn'}.</p>
    </div>
  </Modal>;
}

/* tách kích thước từ Thông số / Tên (chỉ hàng / loại chưa có kích thước): xem trước, bỏ tick dòng không muốn rồi mới ghi; tuỳ chọn xoá cụm khỏi Thông số */
type Cand = { p: Product; from: 'spec' | 'name'; hit: string; v: number[] };
export const tachCands = (ps: Product[]): Cand[] => ps.filter((p) => p.st !== 'luu' && !p.sz?.length && !Object.values(p.variants?.ov ?? {}).some((o) => o.sz?.length)).flatMap((p): Cand[] => {
  const s = grab(p.spec), n = s ? null : grab(p.name);
  return s ? [{ p, from: 'spec' as const, ...s }] : n ? [{ p, from: 'name' as const, ...n }] : [];
});
export function TachModal({ ps, onClose, onDone }: { ps: Product[]; onClose: () => void; onDone: (m: string, undo: () => void) => void }) {
  const cs = tachCands(ps), [off, setOff] = useState<Record<string, boolean>>({}), [del, setDel] = useState(false);
  const after = (c: Cand) => (del && c.from === 'spec' ? c.p.spec.replace(c.hit, '').replace(/\s{2,}/g, ' ').trim() : c.p.spec);
  const ok = () => {
    const use = cs.filter((c) => !off[c.p.id]), old = use.map((c) => ({ p: c.p, sz: c.p.sz ?? null, spec: c.p.spec }));
    for (const c of use) { c.p.spec = after(c); setSz(c.p, null, c.v); }
    onClose();
    onDone(`Đã thêm kích thước cho ${use.length} hàng${del ? ' (đã bỏ cụm số khỏi Thông số)' : ''}. Giá, tồn, mã, chứng từ cũ không đổi.`, () => old.forEach((o) => { o.p.sz = o.sz; o.p.spec = o.spec; }));
  };
  return <Modal size="lg" title="Tách kích thước từ Thông số / Tên" onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="t-ok" disabled={!cs.some((c) => !off[c.p.id])} onClick={ok}>Ghi {cs.filter((c) => !off[c.p.id]).length} hàng<K>Ctrl+Enter</K></button></>}>
    <p className="text-[12px] text-muted mt-0">Chỉ hàng <b>chưa có</b> kích thước{ps.length < products.length ? ' trong danh sách đang lọc' : ''}. Dò cụm dạng 30x62x17 trong Thông số, không có thì trong Tên. Hàng không có cụm nào: giữ nguyên.</p>
    <label className="flex items-center gap-1.5 text-[12.5px] mb-1.5"><input type="checkbox" id="t-del" checked={del} onChange={(e) => setDel(e.target.checked)} />Xoá cụm số khỏi Thông số sau khi tách (mặc định: giữ nguyên)</label>
    {cs.length ? <div className="overflow-auto max-h-[55vh] border border-line rounded-lg"><table className="stk w-max min-w-full text-[12.5px]" data-testid="tach"><thead><tr className="text-left text-[11.5px] text-muted">
      <th className="px-2 py-1"><input type="checkbox" aria-label="Chọn tất cả" checked={cs.every((c) => !off[c.p.id])} onChange={(e) => setOff(e.target.checked ? {} : Object.fromEntries(cs.map((c) => [c.p.id, true])))} /></th>
      {['Hàng', 'Lấy từ', 'Cụm tìm thấy', 'Kích thước mới', 'Thông số sau'].map((h) => <th key={h} className="px-2 py-1 font-medium">{h}</th>)}</tr></thead>
      <tbody>{cs.map((c) => { const m = miss(c.v, khuonOf(c.p.cat).k); return <tr key={c.p.id} data-pid={c.p.id} className="border-t border-line">
        <td className="px-2 py-1"><input type="checkbox" aria-label={'Tách ' + c.p.name} checked={!off[c.p.id]} onChange={(e) => setOff({ ...off, [c.p.id]: !e.target.checked })} /></td>
        <td className="px-2 py-1">{c.p.name}</td><td className="px-2 py-1">{c.from === 'spec' ? 'Thông số' : 'Tên'}</td><td className="px-2 py-1 num">{c.hit}</td>
        <td className="px-2 py-1 num"><b>{fmtSz(c.v)}</b>{m && <span className="tag !h-4 !px-1 ml-1 !text-[10px]">⚠ {m}</span>}</td><td className="px-2 py-1">{after(c) || <span className="text-muted">(trống)</span>}</td></tr>; })}</tbody></table></div>
      : <p className="text-muted text-center py-6" data-testid="tach-none">Không có hàng nào chưa có kích thước mà Thông số / Tên có cụm số dạng 30x62x17.</p>}
  </Modal>;
}

/* ô Kích thước ở hồ sơ: gõ 30x62x17 / 30*62*17 / 38,5x68 → rời ô / Enter chuẩn hoá; gõ sai báo, không lưu; thiếu số theo khuôn báo nhưng vẫn lưu */
export function SzIn({ id, v, onV, cat, ph, label, tb }: { id: string; v: number[] | null | undefined; onV: (v: number[] | null) => void; cat: string; ph?: string; label: string; tb?: boolean /* ô trong bảng: chỉ hiện dòng báo khi lỗi / thiếu */ }) {
  const [txt, setTxt] = useState<string | null>(null), [err, setErr] = useState(''), kh = khuonOf(cat).k;
  const commit = () => { if (txt == null) return; const r = parseSz(txt); if (r.err) { setErr(r.err); return; } setErr(''); setTxt(null); onV(r.v ?? null); };
  const m = miss(v, kh);
  return <span className="flex flex-col gap-0.5 min-w-0">
    <input className={`fld ${err ? 'bad' : ''}`} id={id} aria-label={label} aria-invalid={!!err} autoComplete="off" value={txt ?? fmtSz(v)} placeholder={ph ?? 'VD 30x62x17'}
      onChange={(e) => { setTxt(e.target.value); setErr(''); }} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); commit(); } else if (e.key === 'Escape' && txt != null) { e.stopPropagation(); setTxt(null); setErr(''); } }} />
    {(!tb || err || m) && <span className="text-[11px] text-muted flex flex-wrap gap-1" data-testid={id + '-h'}>
      {err ? <b className="text-danger" role="alert">Không lưu: {err}</b> : tb ? <b data-testid="sz-flag">⚠ {m} (vẫn lưu)</b> : <>
        {kh ? kh.k.map((k, i) => <span key={k} className="border border-line rounded px-1">{k}{i >= kh.need ? ' (tuỳ)' : ''}{v?.[i] != null ? ' = ' + String(v[i]).replace('.', ',') : ''}</span>) : <span>nhóm chưa có khuôn: số 1, số 2…</span>}
        {kh?.u && <span>{kh.u}</span>}{m && <b data-testid="sz-flag">⚠ {m} (vẫn lưu)</b>}<span>· không in</span></>}</span>}
  </span>;
}
