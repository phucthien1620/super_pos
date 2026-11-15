/* HH-5a hàng combo (DUYỆT WIREFRAME combo.html mục 1–2, "đồng ý HH-C5a"): hộp Combo mới / Sửa thành phần · Đóng bộ / Rã bộ · Thuộc combo.
   Máy chủ kiểm lại (catalog/combo.py): combo trong combo, trùng, < 2 món, quyền Chủ + Người nhà. Bản dữ liệu giả: cần máy chủ. */
import { useRef, useState } from 'react';
import { products } from '../data/mock';
import { canMake, costOf, fmt, unitsOf } from '../lib/pricing';
import { inCombos, isVirt, leOf } from '../lib/combo';
import { autoCode, P } from '../lib/items';
import { saved, srvPost, srvProducts } from '../lib/sync';
import type { Cb, Product } from '../lib/types';
import { fullName } from '../lib/variant';
import { Modal } from '../ui/Modal';
import { blank } from './ItemEditor';

type Row = { t: string; pid: string; vid: string; unit: string; q: number };
/* ô gõ tìm: hàng thường đang bán + từng loại của hàng nhiều loại; combo cũng hiện để báo chặn (combo không chứa combo) */
const opts = () => products.filter((p) => p.st !== 'luu' && p.st !== 'tam').flatMap((p) => (p.variants ? Object.keys(p.variants.price).map((k) => ({ t: fullName({ pid: p.id, vid: k }), pid: p.id, vid: k })) : [{ t: p.name, pid: p.id, vid: '' }]));

export function ComboBox({ id, mgr, onClose, onSaved }: { id?: string; mgr: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const old = id ? P(id) : undefined;
  const [name, setName] = useState(old?.name ?? ''), [price, setPrice] = useState(old?.base ?? 0), [pack, setPack] = useState(!!old?.cb?.pack);
  const [rows, setRows] = useState<Row[]>(() => old?.cb?.items.map((k) => ({ ...k, t: fullName({ pid: k.pid, vid: k.vid || null }) })) ?? [{ t: '', pid: '', vid: '', unit: '', q: 1 }]);
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), box = useRef<HTMLDivElement>(null);
  const ok = rows.filter((r) => r.pid && !P(r.pid)?.cb && r.q > 0), tmp = { cb: { pack: false, items: ok } } as unknown as Product;
  const le = leOf(tmp), co = costOf(tmp, null) + ok.filter((r) => P(r.pid)?.svc).reduce((a, r) => a + costOf(P(r.pid)!, null) * r.q, 0) /* HH-5b: công theo mặc định */, lg = le - price, locked = !!old?.cb?.pack && old.stock > 0;
  const set = (i: number, x: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...x } : r)));
  const pick = (i: number, t: string) => {
    const o = opts().find((x) => x.t === t.trim());
    set(i, o ? { t, pid: o.pid, vid: o.vid, unit: unitsOf(P(o.pid)!, o.vid || null)[0].n } : { t, pid: '', vid: '', unit: '' });
    if (o) setTimeout(() => box.current?.querySelector<HTMLInputElement>(`#cb-q-${i}`)?.select(), 20);
  };
  const add = () => { setRows([...rows, { t: '', pid: '', vid: '', unit: '', q: 1 }]); setTimeout(() => box.current?.querySelector<HTMLInputElement>(`#cb-p-${rows.length}`)?.focus(), 20); };
  async function save() {
    const rs = rows.filter((r) => r.t.trim()), e: string[] = [];
    if (!name.trim()) e.push('Gõ tên combo');
    if (rs.some((r) => r.pid && P(r.pid)?.cb)) e.push('Combo không chứa combo khác');
    if (rs.some((r) => !r.pid)) e.push('Có thành phần chưa khớp hàng nào');
    if (!rs.length || (rs.length === 1 && rs[0].q <= 1)) e.push('Combo cần ít nhất 2 món (hoặc 1 hàng SL > 1)');
    if (rs.some((r) => !(r.q > 0))) e.push('SL thành phần phải > 0');
    if (pack && rs.some((r) => P(r.pid)?.svc)) e.push('Dịch vụ chỉ nằm trong combo bán kèm (tắt "Có tồn riêng")'); /* HH-5b */
    if (rs.some((r, i) => rs.findIndex((x) => x.pid === r.pid && x.vid === r.vid && x.unit === r.unit) !== i)) e.push('Thành phần trùng: gộp vào một dòng');
    if (!(price > 0)) e.push('Gõ giá combo');
    if (e.length) { setErr(e.join(' · ')); return; }
    const cb: Cb = { pack, items: rs.map(({ pid, vid, unit, q }) => ({ pid, vid, unit, q })) };
    setBusy(true);
    let pid = old?.id;
    if (old) Object.assign(P(old.id)!, { name: name.trim(), base: price, cb });
    else {
      const p0 = P(rs[0].pid)!;
      pid = 'p' + Date.now();
      products.push({ ...blank(), id: pid, code: autoCode(name) === 'tự sinh' ? 'CB-' + (Date.now() % 1e6) : autoCode(name), name: name.trim(), cat: p0.cat, base: price, units: [{ n: 'bộ', f: 1 }], saleUnit: 'bộ', buyUnit: 'bộ', costMode: 'bq', cb } as Product);
    }
    const x = await saved(pid!);
    setBusy(false);
    if (x) { setErr(x); return; }
    onSaved(pid!);
  }
  return (
    <Modal size="lg" title={old ? 'Sửa combo' : 'Combo mới'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri flex-1" data-testid="cb-save" disabled={busy || !mgr} onClick={() => void save()}>{busy ? 'ĐANG LƯU…' : 'LƯU · Ctrl+Enter'}</button></>}>
      <div ref={box} data-testid="cb-ed">
        <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <label className="min-w-0"><span className="lbl">Tên combo</span><input id="cb-name" className="fld" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="min-w-0"><span className="lbl">Giá combo (lẻ)</span><input id="cb-price" className="fld text-right num" inputMode="numeric" value={price ? fmt(price) : ''} onChange={(e) => setPrice(+e.target.value.replace(/\D/g, '') || 0)} /></label>
        </div>
        <label className="flex gap-2 items-start mt-2 text-[12.5px]"><input type="checkbox" id="cb-pack" className="mt-0.5" checked={pack} disabled={locked} onChange={(e) => setPack(e.target.checked)} />
          <span><b>Có tồn riêng (đóng sẵn)</b>: bộ đóng gói lên kệ / mua nguyên bộ từ NCC; bán trừ tồn bộ, rã được.{locked && <span className="text-muted"> (còn {old!.stock} bộ: rã hết mới tắt được)</span>}</span></label>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_96px_80px_40px] gap-1 text-[12px] text-muted border-b-2 border-fg pb-0.5 max-sm:hidden"><span>Thành phần (hàng / loại)</span><span>Đơn vị</span><span>SL / bộ</span><span /></div>
        <datalist id="cb-opts">{opts().map((o) => <option key={o.pid + o.vid} value={o.t} />)}</datalist>
        {rows.map((r, i) => {
          const c = r.pid ? P(r.pid) : undefined, bad = !!c?.cb;
          return <div key={i} className="grid grid-cols-[minmax(0,1fr)_96px_80px_40px] max-sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_40px] gap-1 items-center py-1 border-b border-line" data-testid="cb-row">
            <input id={`cb-p-${i}`} className="fld max-sm:col-span-full min-w-0" list="cb-opts" autoComplete="off" placeholder="gõ tìm hàng" aria-label={`Thành phần ${i + 1}`} value={r.t}
              onChange={(e) => (opts().some((o) => o.t === e.target.value) ? pick(i, e.target.value) : set(i, { t: e.target.value, pid: '', vid: '', unit: '' }))} />
            <select className="fld min-w-0" aria-label="Đơn vị" disabled={!c || bad} value={r.unit} onChange={(e) => set(i, { unit: e.target.value })}>{c && !bad && unitsOf(c, r.vid || null).map((u) => <option key={u.n}>{u.n}</option>)}</select>
            <input id={`cb-q-${i}`} className="fld text-right num min-w-0" inputMode="decimal" aria-label="Số lượng / bộ" value={r.q || ''}
              onChange={(e) => set(i, { q: parseFloat(e.target.value.replace(',', '.')) || 0 })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); add(); } }} />
            <button className="btn sm ghost" aria-label={`Bỏ thành phần ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>
            {bad ? <div className="col-span-full text-[11.5px] text-danger" data-testid="cb-err-row">Chặn: combo không chứa combo khác</div>
              : c && <div className="col-span-full text-[11.5px] text-muted num whitespace-nowrap overflow-hidden text-ellipsis">{fmt((r.vid ? c.variants!.price[r.vid] : c.base) * r.q * unitsOf(c, r.vid || null).find((u) => u.n === r.unit)!.f)}đ lẻ{mgr && ` · vốn ${fmt(costOf(c, r.vid || null) * r.q * unitsOf(c, r.vid || null).find((u) => u.n === r.unit)!.f)}`}</div>}
          </div>;
        })}
        <div className="flex flex-wrap items-center gap-2 mt-1.5"><button className="btn sm" data-k="a" onClick={add}>＋ Thành phần · Alt+A</button><span className="text-[11.5px] text-muted">Enter ở ô SL = thêm dòng</span></div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-4 gap-y-1 mt-2 text-[13px]" data-testid="cb-sum">
          <div className="flex justify-between gap-2 border-b border-dotted border-line"><span>Tổng giá lẻ thành phần</span><b className="num whitespace-nowrap">{fmt(le)}</b></div>
          <div className="flex justify-between gap-2 border-b border-dotted border-line"><span>Giá combo</span><b className="num whitespace-nowrap">{fmt(price)}</b></div>
          <div className="flex justify-between gap-2 border-b border-dotted border-line"><span>Khách được lợi</span><b className={`num whitespace-nowrap ${lg < 0 ? 'text-danger' : ''}`}>{lg < 0 && '⚠ '}{fmt(lg)}</b></div>
          {mgr && <><div className="flex justify-between gap-2 border-b border-dotted border-line"><span>Vốn{pack && ' (khi đóng từ hàng lẻ)'}</span><b className="num whitespace-nowrap">{fmt(co)}</b></div>
            <div className="flex justify-between gap-2 border-b border-dotted border-line"><span>Lãi</span><b className="num whitespace-nowrap">{fmt(price - co)}</b></div></>}
        </div>
        {lg < 0 && price > 0 && <div className="alert warn mt-2" data-testid="cb-neg">Giá combo cao hơn mua lẻ {fmt(-lg)}đ.</div>}
        {old && <p className="text-[11.5px] text-muted mt-2 mb-0">Đổi thành phần chỉ áp cho lần bán / đóng bộ sau. Hoá đơn cũ{old.cb?.pack ? ` và ${old.stock} bộ đã đóng` : ''} giữ thành phần cũ.</p>}
        {err && <div className="alert bad mt-2" data-testid="cb-err" role="alert">{err}</div>}
      </div>
    </Modal>
  );
}

/* Đóng bộ (trừ thành phần, cộng bộ) / Rã bộ (ngược lại) — Chủ + Người nhà; máy chủ lập phiếu ĐB / RB, tính vốn */
export function PackBox({ id, mode, mgr, onClose, onDone }: { id: string; mode: 'd' | 'r'; mgr: boolean; onClose: () => void; onDone: (no: string) => void }) {
  const p = P(id)!, d = mode === 'd', m = canMake(p);
  const [n, setN] = useState(1), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const bad = !(n > 0) || (d ? n > m.n : n > p.stock);
  async function go() {
    if (bad || busy) return;
    setBusy(true);
    try { const r = await srvPost<{ no: string; products: Product[] }>(`catalog/products/${encodeURIComponent(id)}/pack`, { mode, n }); srvProducts(r.products); onDone(r.no); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false); }
  }
  return (
    <Modal size="sm" title={d ? 'Đóng bộ' : 'Rã bộ'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri flex-1" data-testid="pk-ok" disabled={bad || busy} onClick={() => void go()}>{d ? 'ĐÓNG' : 'RÃ'} {n || 0} BỘ · Enter</button></>}>
      <div data-testid="pk">
        <p className="m-0 mb-1.5"><b>{p.name}</b> · <span className="whitespace-nowrap num">tồn {p.stock} bộ</span> · <span className="whitespace-nowrap num">ghép thêm được {m.n}</span></p>
        <label className="lbl" htmlFor="pk-n">Số bộ</label>
        <input id="pk-n" className="fld text-right num" inputMode="numeric" autoFocus value={n || ''} onChange={(e) => setN(parseInt(e.target.value) || 0)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void go(); } }} />
        <div className="overflow-x-auto mt-2"><table className="w-full text-[12.5px]"><thead><tr className="text-muted"><th className="text-left font-normal">Thành phần</th><th className="text-right font-normal">Kho lẻ</th><th className="text-right font-normal">Tồn</th></tr></thead>
          <tbody>{p.cb!.items.map((k, i) => { const c = P(k.pid)!, f = unitsOf(c, k.vid || null).find((u) => u.n === k.unit)?.f ?? 1, q = k.q * f * (n || 0), st = k.vid ? c.variants!.stock[k.vid] ?? 0 : c.stock;
            return <tr key={i} className="border-t border-line"><td className="py-1 pr-2">{fullName({ pid: k.pid, vid: k.vid || null })}</td><td className="text-right num whitespace-nowrap">{d ? '−' : '+'}{fmt(q)} {c.units[0].n}</td><td className="text-right num whitespace-nowrap">{st} → {st + (d ? -q : q)}</td></tr>; })}</tbody></table></div>
        <p className="text-[11.5px] text-muted mt-2 mb-0">{d ? `Vốn bộ = tổng vốn thành phần${mgr ? ` (${fmt(costOf({ ...p, cb: { ...p.cb!, pack: false } }, null))}), bình quân với ${p.stock} bộ đang có` : ''}.` : `Vốn bộ${mgr ? ` ${fmt(costOf(p, null))}` : ''} chia cho thành phần theo tỉ lệ vốn hiện tại (chưa có vốn: theo giá lẻ).`} Một phiếu kho, ghi sổ kho.</p>
        {bad && n > 0 && <div className="alert warn mt-2" data-testid="pk-bad">{d ? `Thiếu ${m.lim}: chỉ đóng được ${m.n} bộ` : `Chỉ còn ${p.stock} bộ`}</div>}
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
        <span className="text-muted num whitespace-nowrap">{String(k.q).replace('.', ',')} {k.unit} / bộ · còn {st} bộ{b.cb!.pack ? ' (đóng sẵn)' : ''}</span></div>; })}
  </div>;
}
