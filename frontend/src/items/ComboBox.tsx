/* HH-5a hàng combo (DUYỆT WIREFRAME combo.html mục 1–2, "đồng ý HH-C5a"): hộp Combo mới / Sửa thành phần · Đóng bộ / Rã bộ · Thuộc combo.
   Máy chủ kiểm lại (catalog/combo.py): combo trong combo, trùng, < 2 món, quyền Chủ + Người nhà. Bản dữ liệu giả: cần máy chủ. */
import { parseQty, qtyTxt } from '../ui/NumInput';
import { useRef, useState } from 'react';
import { catVer, products } from '../data/mock';
import { canMake, costOf, fmt, fmtQ, skuOf, stockOf, unitOf, unitsOf } from '../lib/pricing';
import { cbUnit, inCombos, isVirt, JOB, jobOf, leOf } from '../lib/combo';
import { P, qf } from '../lib/items';
import { srvPost, srvProducts, stockVer } from '../lib/sync';
import type { Cb, Product } from '../lib/types';
import { fullName, vparts, vSearch } from '../lib/variant';
import { barsOf, noOf } from '../lib/bars';
import { Combo, type CItem } from '../ui/Combo';
import { alsOf, lab } from '../lib/attr';
import { Modal, K } from '../ui/Modal';

type Row = { t: string; pid: string; vid: string; unit: string; q: number; qt?: string /* chữ đang gõ ở ô SL */ };
/* SX-1: combo bán kèm chứa được combo đóng sẵn (hàng trộn sẵn, một tầng); combo đóng sẵn không chứa combo */
const kidBad = (pid: string, pack: boolean) => { const c = P(pid)?.cb; return !!c && (pack || !c.pack); };
/* ô gõ tìm: hàng thường đang bán + từng loại của hàng nhiều loại; combo cũng hiện để báo chặn (combo không chứa combo).
   Người dùng 2026-11-21 "tìm hàng như ở POS": ô Combo chung (không dấu, đảo từ, ↑↓ Enter, 60 dòng đầu) tìm theo tên, Mã SP, mã loại (SKU), Mã số, mã vạch,
   tên gọi, thông số, thương hiệu, cách gõ loại (phi 21, 5 tấn), tên khác (TT-1: "DN15 = Ø21"); hàng trung gian (không bán POS) vẫn chọn được.
   Dựng một lần theo phiên bản danh mục + tồn (20.000 mã) */
const alLab = (p: Product, k: string) => vparts(k).flatMap((v, i) => { const a = p.variants!.attrs[i]; return alsOf(a, v).map((x) => x + ' = ' + lab(a, v)); }).join(' · ');
/* dòng tìm của một hàng (mỗi loại một dòng) — dùng chung với ô thêm Bộ ghim */
export const cbRows = (p: Product): CItem[] => (p.variants ? Object.keys(p.variants.price) : [null]).map((k) => {
  const al = k ? alLab(p, k) : '', st = stockOf(p, k);
  return { v: p.id + '|' + (k ?? ''), t: fullName({ pid: p.id, vid: k }),
    s: [skuOf(p, k), p.cb ? (p.cb.pack ? 'combo đóng sẵn' : 'combo') : Number.isFinite(st) ? 'tồn ' + qf(st) + ' ' + p.units[0].n : '', al].filter(Boolean).join(' · '),
    k: [p.code, p.alias, p.spec, p.brand, k ? vSearch(p, k) : '', barsOf(p, k).map((x) => x.c).join(' '), noOf(p, k)].join(' ') };
});
let OC: [string, CItem[]] | null = null;
export const cbOpts = () => {
  const ver = catVer() + '|' + stockVer();
  if (OC?.[0] === ver) return OC[1];
  const out = products.filter((p) => p.st !== 'luu' && p.st !== 'tam').flatMap(cbRows);
  OC = [ver, out];
  return out;
};

/* CBX-1 ("đồng ý CBX-1" 2026-11-25, wireframe cbx-1.html): thành phần combo sửa ngay trong hộp Hàng hoá (khung 2 "Thành phần & giá"),
   lưu cùng nút LƯU của hồ sơ — thay hộp Combo riêng (cùng ô, cùng luật kiểm). rows = dòng đang gõ (cả dòng chưa khớp hàng), hồ sơ giữ. */
export type CbRow = Row;
export const cbRowsOf = (p: Product): CbRow[] => p.cb?.items.length ? p.cb.items.map((k) => ({ ...k, t: fullName({ pid: k.pid, vid: k.vid || null }) })) : [0, 1].map(() => ({ t: '', pid: '', vid: '', unit: '', q: 1 }));
/* rows → E.cb.items (chỉ dòng đã khớp hàng, SL > 0) */
export const cbSync = (E: Product, rows: CbRow[]) => { E.cb!.items = rows.filter((r) => r.pid && r.q > 0).map(({ pid, vid, unit, q }) => ({ pid, vid, unit, q })); };
export function cbErr(E: Product, rows: CbRow[]): string[] {
  const pack = !!E.cb?.pack, rs = rows.filter((r) => r.t.trim() || r.pid), e: string[] = [];
  if (rs.some((r) => r.pid === E.id && E.id)) e.push('Công thức không chứa chính nó');
  if (rs.some((r) => r.pid && kidBad(r.pid, pack))) e.push('Công thức không chứa công thức khác (riêng loại làm khi bán chứa được hàng làm sẵn)');
  if (rs.some((r) => !r.pid)) e.push('Có thành phần chưa khớp hàng nào');
  if (!rs.length || (rs.length === 1 && (pack ? rs[0].q === 1 : rs[0].q <= 1))) e.push(pack && rs.length ? 'Công thức làm sẵn 1 thành phần: SL khác 1' : 'Công thức cần ít nhất 2 món (hoặc 1 hàng SL > 1)');
  if (rs.some((r) => !(r.q > 0))) e.push('SL thành phần phải > 0');
  if (pack && rs.some((r) => P(r.pid)?.svc)) e.push('Dịch vụ chỉ nằm trong công thức làm khi bán (chọn kiểu Làm khi bán)'); /* HH-5b */
  if (rs.some((r, i) => rs.findIndex((x) => x.pid === r.pid && x.vid === r.vid && x.unit === r.unit) !== i)) e.push('Thành phần trùng: gộp vào một dòng');
  if (!(E.base > 0) && !E.nopos) e.push('Gõ giá bán (khung 2 · Bảng giá)'); /* hàng trung gian không bán riêng: không cần giá */
  return e;
}
export function CbCard({ E, rows, setRows, up, mgr, edit, chu, isNew, err, onPack }: {
  E: Product; rows: CbRow[]; setRows: (r: CbRow[]) => void; up: () => void; mgr: boolean /* thấy vốn / lãi */; edit: boolean /* Chủ + Người nhà */; chu: boolean; isNew: boolean;
  err: string[]; onPack: (m: 'd' | 'r') => void;
}) {
  const cb = E.cb!, pack = !!cb.pack, live = isNew ? undefined : P(E.id), locked = !!live?.cb?.pack && live.stock > 0, box = useRef<HTMLDivElement>(null);
  const [mn, setMn] = useState(E.min ? fmtQ(E.min) : ''), [mbx, setMbx] = useState(cb.mb ? fmtQ(cb.mb) : '');
  const nv = (t: string) => parseQty(t) || 0, minV = nv(mn), mbV = nv(mbx), job = cb.job ?? 'db', u = cbUnit(E);
  const ok = rows.filter((r) => r.pid && !kidBad(r.pid, pack) && r.q > 0), tmp = { cb: { pack: false, items: ok } } as unknown as Product;
  const le = leOf(tmp), co = costOf(tmp, null) + ok.filter((r) => P(r.pid)?.svc).reduce((a, r) => a + costOf(P(r.pid)!, null) * r.q, 0), price = E.base || 0, lg = le - price;
  const setC = (x: Partial<Cb>) => { Object.assign(cb, x); up(); };
  const set = (i: number, x: Partial<CbRow>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...x } : r)));
  const pick = (i: number, v: string) => {
    const [pid, vid = ''] = v.split('|'), c = P(pid);
    if (!c) return;
    set(i, { t: fullName({ pid, vid: vid || null }), pid, vid, unit: unitsOf(c, vid || null)[0].n });
    setTimeout(() => box.current?.querySelector<HTMLInputElement>(`#cb-q-${i}`)?.select(), 20);
  };
  const add = () => { setRows([...rows, { t: '', pid: '', vid: '', unit: '', q: 1 }]); setTimeout(() => box.current?.querySelector<HTMLInputElement>(`#cb-p-${rows.length}`)?.focus(), 20); };
  cbAdd.f = add;
  return <div ref={box} data-testid="cb-ed" className="flex flex-col gap-2 text-[12.5px]">
    <fieldset disabled={!edit} className="flex flex-col gap-2 min-w-0">
    <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Kiểu công thức"><span className="text-muted">Kiểu</span>
      {([[false, 'Làm khi bán', 'không tồn riêng · bán → trừ thẳng thành phần · tồn = số bộ làm được'], [true, 'Làm sẵn (có tồn riêng)', 'làm trước bằng phiếu (trộn / chia / đóng / lắp) · tối thiểu, mỗi mẻ']] as const).map(([v, n, d]) =>
        <button key={n} type="button" role="radio" aria-checked={pack === v} title={d} id={v ? 'cb-pack' : 'cb-virt'} disabled={locked && !v} className={`btn sm ${pack === v ? 'pri' : ''}`} onClick={() => setC({ pack: v })}>{n}</button>)}
      {locked && <span className="text-[11.5px] text-muted">còn {fmtQ(live!.stock)} {u}: rã hết mới đổi về làm khi bán</span>}</div>
    {pack && <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-testid="cb-sx">
      <label className="inline-flex items-center gap-1.5">Tên việc <select id="cb-job" className="fld !w-auto" value={job} onChange={(e) => setC({ job: e.target.value as Cb['job'] })}>
        {Object.entries(JOB).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
      <label className="inline-flex items-center gap-1.5"><input type="checkbox" id="cb-back" checked={cb.back !== false} onChange={(e) => setC({ back: e.target.checked })} />Hồi về được (rã lại thành phần)</label>
      <label className="inline-flex items-center gap-1.5" title="Hàng chỉ để làm món khác: ẩn khỏi lưới / ô tìm POS, vẫn tồn, vẫn trộn"><input type="checkbox" id="cb-nopos" checked={!!E.nopos} onChange={(e) => { E.nopos = e.target.checked || undefined; up(); }} />Hàng trung gian (không bán riêng ở POS)</label>
      <label className="inline-flex items-center gap-1.5">Tối thiểu (trên kệ) <input id="cb-min" className="fld !w-20 text-right num" inputMode="decimal" value={mn} onChange={(e) => { const t = qtyTxt(e, mn); setMn(t); E.min = nv(t) || 0; up(); }} /> {u}</label>
      <label className="inline-flex items-center gap-1.5">Mỗi mẻ <input id="cb-mb" className="fld !w-20 text-right num" inputMode="decimal" placeholder="—" value={mbx} onChange={(e) => { const t = qtyTxt(e, mbx); setMbx(t); if (nv(t) > 0) cb.mb = nv(t); else delete cb.mb; up(); }} /> {u}</label>
      <span className="text-[11.5px] text-muted basis-full" data-testid="cb-mix-ex">{!minV ? 'Tối thiểu trống: không nhắc Cần trộn.'
        : live && live.stock < minV ? `Đang có ${fmtQ(live.stock)} < ${fmtQ(minV)} → gợi ý ${JOB[job][1].toLowerCase()} ${fmtQ(mbV ? Math.max(1, Math.ceil((minV - Math.max(0, live.stock)) / mbV - 1e-9)) * mbV : minV * 2 - Math.max(0, live.stock))} ${u}.`
        : `Dưới ${fmtQ(minV)} ${u} → vào danh sách Cần trộn${mbV ? `, gợi ý theo mẻ ${fmtQ(mbV)} ${u}` : ', gợi ý tới tối thiểu × 2'}.`}</span>
    </div>}
    <div className="grid grid-cols-[minmax(0,1fr)_96px_80px_44px] gap-1 text-[12px] text-muted border-b-2 border-fg pb-0.5 max-sm:hidden"><span>Thành phần (hàng / loại)</span><span>Đơn vị</span><span>SL / {u}</span><span /></div>
    <div className="flex flex-col">{rows.map((r, i) => {
      const c = r.pid ? P(r.pid) : undefined, bad = !!c && kidBad(c.id, pack);
      return <div key={i} className="grid grid-cols-[minmax(0,1fr)_96px_80px_44px] max-sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] max-sm:border max-sm:rounded-lg max-sm:px-1.5 max-sm:mb-1.5 gap-1 items-center py-1 border-b border-line" data-testid="cb-row">
        <Combo id={`cb-p-${i}`} label={`Thành phần ${i + 1}`} wrap="block max-sm:col-span-full" ph="gõ tên, mã, mã vạch, Ø21…" items={cbOpts}
          value={r.pid ? r.pid + '|' + r.vid : ''} text={(v) => (v ? r.t : undefined)} onPick={(v) => pick(i, v)} />
        <select className="fld min-w-0" aria-label={`Đơn vị thành phần ${i + 1}`} disabled={!c || bad} value={r.unit} onChange={(e) => set(i, { unit: e.target.value })}>{c && !bad && unitsOf(c, r.vid || null).map((x) => <option key={x.n}>{x.n}</option>)}</select>
        <input id={`cb-q-${i}`} className="fld text-right num min-w-0" inputMode="decimal" aria-label={`Số lượng / ${u} thành phần ${i + 1}`} value={r.qt ?? (r.q ? fmtQ(r.q) : '')}
          onChange={(e) => { const t = qtyTxt(e, r.qt ?? (r.q ? fmtQ(r.q) : '')); set(i, { qt: t, q: parseQty(t) || 0 }); }} onBlur={() => set(i, { qt: undefined })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); const nx = rows[i + 1]; if (nx && !nx.pid && !nx.t.trim()) box.current?.querySelector<HTMLInputElement>(`#cb-p-${i + 1}`)?.focus(); else add(); } }} />
        <button type="button" className="btn sm ghost min-h-11 min-w-11 md:min-h-8 md:min-w-8" aria-label={`Bỏ thành phần ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>
        {bad ? <div className="col-span-full text-[11.5px] text-danger" data-testid="cb-err-row">Chặn: combo không chứa combo khác{!pack && ' (chỉ chứa được hàng đóng sẵn / trộn sẵn)'}</div>
          : c && <div className="col-span-full text-[11.5px] text-muted num whitespace-nowrap overflow-hidden text-ellipsis">{fmt(((r.vid ? c.variants!.price[r.vid] : c.base) || (!r.vid && c.cb?.pack ? leOf(c) : 0)) * r.q * unitOf(c, r.unit, r.vid || null).f)}đ · tồn {qf(stockOf(c, r.vid || null))} {c.units[0].n}</div>}
      </div>; })}</div>
    <div className="flex flex-wrap items-center gap-2"><button type="button" className="btn sm" id="cb-add" onClick={add}>＋ Thành phần<K>Alt+A</K></button><span className="text-[11.5px] text-muted">Enter ở ô SL = thêm dòng</span></div>
    {!pack && <div className="flex flex-wrap items-center gap-2" data-testid="cb-lit">{/* CB-2 C3: định mức chai / can sẵn */}
      <label className="inline-flex items-center gap-1.5">1 {u} =<input id="cb-lit" className="fld !w-20 text-right num" inputMode="decimal" placeholder="—" defaultValue={cb.lit ? fmtQ(cb.lit) : ''}
        onChange={(e) => { const v = parseFloat(e.target.value.replace(',', '.')); if (v > 0) cb.lit = v; else delete cb.lit; up(); }} /></label>
      <select className="fld !w-auto" aria-label="Đơn vị hỗn hợp" value={cb.lu ?? 'lít'} onChange={(e) => setC({ lu: e.target.value as 'lít' | 'kg' })}><option>lít</option><option>kg</option></select>
      <span className="text-[11.5px] text-muted">hỗn hợp · chỉ cần khi đóng sẵn chai / can (nút "Đóng sẵn chai / can" ở đầu hồ sơ sau khi lưu)</span></div>}
    <fieldset className="border border-line rounded-lg p-2 min-w-0" data-testid="cb-show" disabled={!chu}><legend className="px-1 font-bold">Ai thấy thành phần{!chu && <span className="font-normal text-muted"> · chỉ Chủ đổi</span>}</legend>
      {([['hien', 'Khách thấy', 'hoá đơn khách in thành phần'], ['noi', 'Chỉ nhân viên thấy', 'giỏ + phiếu soạn có thành phần · hoá đơn khách chỉ tên món'], ['an', 'Bí mật · chỉ Chủ', 'nhân viên chỉ thấy tên món + số làm được · Chủ / Người nhà: nút Công thức']] as const).map(([k, n, d]) =>
        <label key={k} className="flex gap-2 items-start py-0.5"><input type="radio" name="cb-show" value={k} className="mt-0.5" checked={(cb.show ?? 'hien') === k} onChange={() => setC({ show: k })} /><span><b>{n}</b> <span className="text-muted">· {d}</span></span></label>)}
    </fieldset>
    </fieldset>
    <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-4 gap-y-1 text-[13px]" data-testid="cb-sum">
      <div className="flex justify-between gap-2 border-b border-dotted border-line"><span>Tổng giá lẻ thành phần</span><b className="num whitespace-nowrap">{fmt(le)}</b></div>
      <div className="flex justify-between gap-2 border-b border-dotted border-line"><span>Giá bán</span><b className="num whitespace-nowrap">{fmt(price)}</b></div>
      <div className="flex justify-between gap-2 border-b border-dotted border-line" title="Giá bán − tổng giá lẻ thành phần (đắt hơn = công làm, bình thường)"><span>So với mua lẻ</span><b className="num whitespace-nowrap" data-testid="cb-vs">{price > 0 ? (lg > 0 ? '−' : '+') + fmt(Math.abs(lg)) : '—'}</b></div>
      {mgr && <><div className="flex justify-between gap-2 border-b border-dotted border-line"><span>Vốn{pack && ' (khi đóng từ hàng lẻ)'}</span><b className="num whitespace-nowrap">{fmt(co)}</b></div>
        <div className="flex justify-between gap-2 border-b border-dotted border-line"><span>Lãi</span><b className="num whitespace-nowrap">{fmt(price - co)}</b></div></>}
    </div>
    {mgr && price > 0 && co > 0 && price < co && <div className="alert warn" data-testid="cb-low">⚠ Bán dưới vốn {fmt(co - price)}đ / {u}.</div>}{/* CB-2 C5: đắt hơn mua lẻ là bình thường (công làm) — chỉ báo khi lỗ */}
    {pack && live && edit && <div className="flex flex-wrap items-center gap-2" data-testid="cb-pk">{/* CBX-1 R2: Đóng / Rã ngay trong hồ sơ */}
      <button type="button" className="btn pri sm" data-testid="cb-pk-d" onClick={() => onPack('d')}>{JOB[job][0]}…</button>
      {cb.back !== false && <button type="button" className="btn sm" data-testid="cb-pk-r" disabled={!(live.stock > 0)} onClick={() => onPack('r')}>{JOB[job][2]}…</button>}
      <span className="text-[11.5px] text-muted">tồn {fmtQ(live.stock)} {u} · làm thêm được {fmtQ(canMake({ ...live, cb: { ...live.cb!, pack: false } }).n)}</span></div>}
    {live && <p className="text-[11.5px] text-muted m-0">Đổi thành phần chỉ áp cho lần bán / đóng bộ sau. Hoá đơn cũ{live.cb?.pack ? ` và ${fmtQ(live.stock)} ${u} đã đóng` : ''} giữ thành phần cũ.</p>}
    {err.length > 0 && <div className="alert bad" data-testid="cb-err" role="alert">{err.join(' · ')}</div>}
  </div>;
}
export const cbAdd = { f: () => {} }; /* Alt+A ở hồ sơ combo: thêm dòng thành phần */

/* Đóng bộ (trừ thành phần, cộng bộ) / Rã bộ (ngược lại) — Chủ + Người nhà; máy chủ lập phiếu ĐB / RB, tính vốn */
export function PackBox({ id, mode, mgr, n0, onClose, onDone }: { id: string; mode: 'd' | 'r'; mgr: boolean; n0?: number /* SX-2: số gợi ý (Cần trộn) */; onClose: () => void; onDone: (no: string) => void }) {
  const p = P(id)!, d = mode === 'd', j = jobOf(p), u = cbUnit(p);
  const [n, setN] = useState(n0 && n0 > 0 ? n0 : 1), [t, setT] = useState(fmtQ(n0 && n0 > 0 ? n0 : 1)), [err, setErr] = useState(''), [busy, setBusy] = useState(false); /* SX-1: số lẻ được (10,5 kg) */
  const mf = Math.min(...p.cb!.items.map((k) => { const c = P(k.pid)!, f = unitsOf(c, k.vid || null).find((x) => x.n === k.unit)?.f ?? 1, st = k.vid ? c.variants!.stock[k.vid] ?? 0 : c.stock; return st / (k.q * f); }));
  const bad = !(n > 0) || (d ? n > mf + 1e-9 : n > p.stock);
  async function go() {
    if (bad || busy) return;
    setBusy(true);
    try { const r = await srvPost<{ no: string; products: Product[] }>(`catalog/products/${encodeURIComponent(id)}/pack`, { mode, n }); srvProducts(r.products); onDone(r.no); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false); }
  }
  return (
    <Modal ce fit size="sm" title={(d ? j[0] : j[2]) + ' · ' + p.name} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri flex-1" data-testid="pk-ok" disabled={bad || busy} onClick={() => void go()}>{(d ? j[1] : j[2]).toUpperCase()} {fmtQ(n || 0)} {u.toUpperCase()}<K>Enter</K></button></>}>
      <div data-testid="pk">
        <p className="m-0 mb-1.5"><b>{p.name}</b> · <span className="whitespace-nowrap num">tồn {fmtQ(p.stock)} {u}</span> · <span className="whitespace-nowrap num">làm thêm được {fmtQ(Math.floor(mf * 1000) / 1000)}</span></p>
        <label className="lbl" htmlFor="pk-n">Số {u} {(d ? j[1] : j[2]).toLowerCase()}</label>
        <input id="pk-n" className="fld text-right num" inputMode="decimal" autoFocus value={t} onFocus={(e) => e.target.select()}
          onChange={(e) => { const x = qtyTxt(e, t); setT(x); setN(parseQty(x) || 0); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void go(); } }} />
        <div className="overflow-x-auto mt-2"><table className="w-full text-[12.5px]"><thead><tr className="text-muted"><th className="text-left font-normal">Thành phần</th><th className="text-right font-normal">Kho lẻ</th><th className="text-right font-normal">Tồn</th></tr></thead>
          <tbody>{p.cb!.items.map((k, i) => { const c = P(k.pid)!, f = unitsOf(c, k.vid || null).find((u) => u.n === k.unit)?.f ?? 1, q = k.q * f * (n || 0), st = k.vid ? c.variants!.stock[k.vid] ?? 0 : c.stock;
            return <tr key={i} className="border-t border-line"><td className="py-1 pr-2">{fullName({ pid: k.pid, vid: k.vid || null })}</td><td className="text-right num whitespace-nowrap">{d ? '−' : '+'}{fmtQ(q)} {c.units[0].n}</td><td className="text-right num whitespace-nowrap">{fmtQ(st)} → {fmtQ(st + (d ? -q : q))}</td></tr>; })}</tbody></table></div>
        <p className="text-[11.5px] text-muted mt-2 mb-0">{d ? `Vốn bộ = tổng vốn thành phần${mgr ? ` (${fmt(costOf({ ...p, cb: { ...p.cb!, pack: false } }, null))}), bình quân với ${p.stock} bộ đang có` : ''}.` : `Vốn bộ${mgr ? ` ${fmt(costOf(p, null))}` : ''} chia cho thành phần theo tỉ lệ vốn hiện tại (chưa có vốn: theo giá lẻ).`} Một phiếu kho, ghi sổ kho.</p>
        {bad && n > 0 && <div className="alert warn mt-2" data-testid="pk-bad">{d ? `Thiếu thành phần: chỉ ${j[1].toLowerCase()} được ${fmtQ(Math.floor(mf * 1000) / 1000)} ${u}` : `Chỉ còn ${fmtQ(p.stock)} ${u}`}</div>}
        {err && <div className="alert bad mt-2" role="alert">{err}</div>}
      </div>
    </Modal>
  );
}

/* Thuộc combo (hồ sơ hàng · xem nhanh · hộp thông tin POS): combo chứa hàng này, SL trong bộ, tồn bộ */
export function CbIn({ pid, onOpen }: { pid: string; onOpen?: (id: string) => void }) {
  const l = inCombos(pid);
  if (!l.length) return null;
  return <div data-testid="cb-in" className="text-[12.5px]">
    {l.map((b) => { const k = b.cb!.items.find((x) => x.pid === pid)!, st = isVirt(b) ? canMake(b).n : b.stock;
      return <div key={b.id} className="flex flex-wrap gap-x-2 min-w-0">
        {onOpen ? <button className="underline cursor-pointer text-left min-w-0 truncate" title={b.name} onClick={() => onOpen(b.id)}>{b.name}</button> : <span className="min-w-0 truncate" title={b.name}>{b.name}</span>}
        <span className="text-muted num whitespace-nowrap">{String(k.q).replace('.', ',')} {k.unit} / bộ · còn {st} bộ{b.cb!.pack ? ' (làm sẵn)' : ''}</span></div>; })}
  </div>;
}
