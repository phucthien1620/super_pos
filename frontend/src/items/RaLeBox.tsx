/* RL-1 W2 (wireframe ra-le.html): hồ sơ nguồn › Ra lẻ — các cỡ của nguồn: định mức (gõ chữ đo như lượng nhỏ: 600g, 1 xị), vỏ, vốn / cỡ, giá, đong cùng lượng, lãi,
   tồn / tối thiểu / mỗi mẻ; "+ Thêm cỡ" tạo hàng chia gói có tồn riêng (gom dưới nguồn). Nguồn nhiều loại: bảng loại × cỡ, tick = tạo hàng của loại đó, bỏ tick = Ngừng bán.
   Chủ / Người nhà. Vốn / lãi chỉ Chủ / Người nhà thấy (hộp này chỉ mở cho họ). */
import { sure } from '../ui/Sure';
import { useState } from 'react';
import { byId, products } from '../data/mock';
import { autoCode, vkeys, vnE } from '../lib/items';
import { costOf, fmt, stockOf } from '../lib/pricing';
import { anchors, baseUnit, famOf, parseQty } from '../lib/small';
import { RlPriceBox } from './RlPriceBox';
import { isVsrc, dmOf, dmTxt, rlDue, rlCost, rlDm, rlDong, rlLai, rlMin, rlName, rlOf, rlWhy, voGia, voOf } from '../lib/rl';
import { saved } from '../lib/sync';
import type { Product } from '../lib/types';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { blank } from './ItemEditor';

type Tpl = { rln: string; q: number; unit: string; vo: string; price: number; ad?: string; aq?: number /* CB-2: thêm khi bán (cứng) · lượng theo đơn vị gốc */ };
/* CB-2 W2: hàng bán cho khách của cỡ (công thức làm khi bán, Bí mật: chai sẵn + "thêm khi bán") */
export const saleOf = (c: Product) => products.find((x) => x.cb && !x.cb.pack && x.st !== 'luu' && x.cb.items.some((k) => k.pid === c.id));
const adds = () => products.filter((p) => !p.cb && !p.svc && p.st !== 'luu' && p.st !== 'tam');
const plain = (rln: string) => rln.replace(/^(chai|can|lon|bình|binh|hũ|hủ|hu|bọc|boc|túi|tui|gói|goi)\s+/i, '');
const vos = () => products.filter((p) => p.nopos && !p.cb && p.st !== 'luu' && !p.svc);
let seq = 0;
async function mk(src: Product, vid: string | null, t: Tpl) {
  const ad = t.ad ? byId(t.ad) : null, vo = t.vo ? byId(t.vo) : null, name = rlName(src, t.rln, vid ? vnE(src, vid) : '') + (ad ? ' (sẵn)' : ''), id = 'p' + Date.now() + (seq++ % 100);
  products.push({ ...blank(), id, name, code: autoCode(name) === 'tự sinh' ? '' : autoCode(name), cat: src.cat, brand: src.brand, units: [{ n: t.unit, f: 1 }], saleUnit: t.unit, buyUnit: t.unit,
    warranty: 'Không', base: ad ? 0 : t.price, floor: 0, made: new Date().toISOString(), ...(ad ? { nopos: true } : {}) /* CB-2 câu 3a: chai sẵn không bán lẻ ở POS */,
    cb: { pack: true, rl: 0, rln: t.rln, rls: src.id, rlv: vid ?? '', job: 'chia', back: false, show: 'noi', items: [{ pid: src.id, vid: vid ?? '', unit: src.units[0].n, q: t.q }, ...(vo ? [{ pid: vo.id, vid: '', unit: vo.units[0].n, q: 1 }] : [])] } } as Product);
  const m = await saved(id);
  if (m || !ad || !t.aq) return m;
  const sn = rlName(src, plain(t.rln), vid ? vnE(src, vid) : ''), sid = 'p' + Date.now() + (seq++ % 100); /* CB-2: "PU 1 lít" = chai sẵn + cứng, Bí mật, một dòng hoá đơn */
  products.push({ ...blank(), id: sid, name: sn, code: autoCode(sn) === 'tự sinh' ? '' : autoCode(sn), cat: src.cat, brand: src.brand, units: [{ n: t.unit, f: 1 }], saleUnit: t.unit, buyUnit: t.unit,
    warranty: 'Không', base: t.price, floor: 0, made: new Date().toISOString(),
    cb: { pack: false, show: 'an', items: [{ pid: id, vid: '', unit: t.unit, q: 1 }, { pid: ad.id, vid: '', unit: ad.units[0].n, q: t.aq }] } } as Product);
  return saved(sid);
}

export function RaLeBox({ pid, onClose, toast, onSmall }: { pid: string; onClose: () => void; toast: (t: string) => void; onSmall?: () => void /* RLN-1 C6: mở Lượng nhỏ của nguồn */ }) {
  const src = byId(pid), why = rlWhy(src), vs = isVsrc(src), V = !!src.variants, ks = V ? vkeys(src) : [], [, bump] = useState(0), re = () => bump((n) => n + 1);
  const [add, setAdd] = useState<{ dm: string; unit: string; rln: string; vo: string; price: number | null; ks: string[]; ad: string; aqt: string } | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [due, setDue] = useState(false), dueN = Object.keys(rlDue()[pid] ?? {}).length;
  const all = rlOf(src, true).filter((p) => p.st !== 'luu'), live = all.filter((p) => p.st !== 'ngung');
  const save = async (p: Product, f: (p: Product) => void, ok: string) => { f(p); setBusy(true); const m = await saved(p.id); setBusy(false); if (m) setErr(m); else { setErr(''); toast(ok); } re(); };
  /* cột của bảng loại × cỡ = nhãn cỡ; mẫu lấy từ hàng đầu tiên của cỡ đó */
  const cols = [...new Map(all.map((p) => [p.cb!.rln || dmTxt(src, dmOf(p)), p])).entries()];
  const tplOf = (p: Product): Tpl => ({ rln: p.cb!.rln ?? '', q: dmOf(p), unit: p.units[0].n, vo: voOf(p)[0]?.pid ?? '', price: p.base });
  const addOk = async () => {
    if (!add) return;
    const q = rlDm(src, add.dm); if (typeof q === 'string') { setErr(q); return; }
    const rln = add.rln.trim() || `${add.unit.trim()} ${dmTxt(src, q).replace(/\s+/g, '')}`;
    if (!add.unit.trim()) { setErr('Gõ đơn vị cỡ (chai, hủ, bọc…)'); return; }
    if (!add.price) { setErr(add.ad ? 'Gõ giá bán cho khách' : 'Gõ giá bán cỡ'); return; }
    let aq: number | undefined;
    if (add.ad) { const r = parseQty(byId(add.ad), add.aqt.trim()); if (r.err !== undefined || !(r.qty > 0)) { setErr('Thêm khi bán: gõ lượng, VD 0,5 lít'); return; } aq = r.qty; }
    const tg = V ? add.ks : [null];
    if (!tg.length) { setErr('Chọn ít nhất một loại'); return; }
    if (tg.length > 5 && !await sure(`Tạo ${tg.length} hàng ra lẻ?`, { d: `${rln} × ${tg.length} loại`, ok: `Tạo ${tg.length} hàng` })) return;
    setBusy(true); setErr('');
    for (const k of tg) { const m = await mk(src, k, { rln, q, unit: add.unit.trim(), vo: add.vo, price: add.price, ad: add.ad || undefined, aq }); if (m) { setErr(m); setBusy(false); re(); return; } }
    setBusy(false); setAdd(null); toast(`Đã tạo ${tg.length} hàng ra lẻ "${rln}"`); re();
  };
  const tick = async (k: string, c: Product, on: boolean) => {
    const x = all.find((p) => p.cb!.rlv === k && (p.cb!.rln || dmTxt(src, dmOf(p))) === (c.cb!.rln || dmTxt(src, dmOf(c))));
    if (x) { await save(x, (p) => { p.st = on ? 'ban' : 'ngung'; }, `${x.name}: ${on ? 'bán lại' : 'Ngừng bán (giữ lịch sử)'}`); return; }
    if (!on) return;
    setBusy(true); const m = await mk(src, k, tplOf(c)); setBusy(false); if (m) setErr(m); else toast('Đã tạo ' + rlName(src, c.cb!.rln ?? '', vnE(src, k))); re();
  };
  /* CB-2: cỡ có hàng bán cho khách → lãi theo giá hàng bán (vốn chai + phần thêm khi bán) */
  const sl = (p: Product) => { const x = saleOf(p); if (!x) return null; const a = x.cb!.items.find((k) => k.pid !== p.id), ac = a ? costOf(byId(a.pid), null) * a.q : 0;
    return { x, a, l: x.base > 0 ? Math.round(((x.base - rlCost(p) - ac) / x.base) * 100) : 0 }; };
  const warnOf = (p: Product) => { const s1 = sl(p); if (s1) return s1.l < rlMin() ? `${s1.l}% · lãi thấp` : '';
    const l = rlLai(p), d = rlDong(src, p.cb!.rlv || null, dmOf(p)) + voGia(p);
    return [l < rlMin() ? `${l}% · lãi thấp` : '', p.base && d && p.base < d ? 'rẻ hơn đong + vỏ' : ''].filter(Boolean).join(' · '); };
  const stk = (p: Product) => <span className="num">{String(Math.round(stockOf(p, null) * 1000) / 1000).replace('.', ',')}</span>;
  return (
    <Modal size="xl" title={`${vs ? 'Đóng sẵn chai / can' : 'Ra lẻ'} · ${src.name}`} onClose={onClose}
      footer={<><span className="flex-1 text-[12px] text-muted">{live.length} hàng ra lẻ · vốn / cỡ theo vốn nguồn + vỏ hiện tại · lãi thấp &lt; {rlMin()}%</span><button className="btn" onClick={onClose}>Đóng</button></>}>
      <div className="flex flex-col gap-2 text-[12.5px] min-w-0" data-testid="rl-box">
        {dueN > 0 && <p className="alert warn !flex items-center gap-2 flex-wrap m-0" role="status" data-testid="rl-due"><span className="flex-1">{dueN} cỡ chưa theo giá mới của nguồn (đã bấm "Để sau").</span><button className="btn sm" onClick={() => setDue(true)}>Xem gợi ý</button></p>}
        {due && <RlPriceBox src0={src} id={pid} toast={toast} onClose={() => { setDue(false); re(); }} />}
        {why ? <p className="alert warn !block m-0" role="status" data-testid="rl-why">{why}</p> : <>
          {!vs && live.length > 0 && !anchors(src).length && <p className="m-0 border-l-[3px] border-fg bg-surface-2 px-2 py-1 flex flex-wrap items-center gap-2" data-testid="rl-nosm">
            <span className="flex-1 min-w-0">{famOf(src) === 'kg' ? 'Cân' : 'Đong'} tại chỗ đang tính đúng giá {baseUnit(src)}, có thể rẻ hơn cỡ có sẵn.</span>
            {onSmall && <button type="button" className="btn sm max-sm:min-h-11" data-testid="rl-sm" onClick={() => { onClose(); onSmall(); }}>Đặt lượng nhanh</button>}</p>}
          {!V ? <div className="overflow-x-auto min-w-0"><table className="w-full min-w-[720px]" data-testid="rl-t"><thead><tr className="text-left text-muted border-b border-line">
            <th className="py-1 px-1 font-medium">Cỡ</th><th className="px-1 font-medium">Định mức</th><th className="px-1 font-medium">Vỏ</th>{vs && <th className="px-1 font-medium">Thêm khi bán → hàng bán</th>}<th className="px-1 font-medium text-right">Vốn / cỡ</th>
            <th className="px-1 font-medium text-right">{vs ? 'Giá bán cho khách' : 'Giá bán'}</th><th className="px-1 font-medium text-right">{vs ? 'Trộn tại chỗ cùng lượng' : 'Đong cùng lượng'}</th><th className="px-1 font-medium">Lãi</th><th className="px-1 font-medium text-right">Tồn · tối thiểu · mỗi mẻ</th></tr></thead>
            <tbody>{all.map((p) => { const w = warnOf(p); return <tr key={p.id} className={`border-b border-line ${p.st === 'ngung' ? 'opacity-55' : ''}`} data-rl={p.id}>
              <td className="py-1 px-1 [overflow-wrap:anywhere]"><b>{p.cb!.rln || p.name}</b>{p.st === 'ngung' && <span className="tag ml-1">Ngừng bán</span>}</td>
              <td className="px-1"><input className="fld !h-8 !w-24" aria-label={'Định mức ' + p.name} defaultValue={dmTxt(src, dmOf(p))} disabled={busy}
                onBlur={(e) => { const q = rlDm(src, e.target.value); if (typeof q === 'string') { setErr(q); return; } if (q !== dmOf(p)) void save(p, (x) => { x.cb!.items[x.cb!.rl!].q = q; }, `${p.name}: định mức ${dmTxt(src, q)} (áp cho lần ra lẻ sau)`); }} /></td>
              <td className="px-1">{voOf(p).map((x) => byId(x.pid)?.name ?? x.pid).join(', ') || '—'}</td>
              {vs && <td className="px-1 [overflow-wrap:anywhere]" data-testid="rl-sale">{(() => { const s1 = sl(p); return s1 ? <>{s1.a ? `${byId(s1.a.pid).name} ${String(s1.a.q).replace('.', ',')} ${s1.a.unit}` : '—'} → <b>{s1.x.name}</b> <span className="tag">Bí mật</span></> : <span className="text-muted">— (chai tự bán)</span>; })()}</td>}
              <td className="px-1 text-right num">{fmt(rlCost(p))}</td>
              <td className="px-1 text-right">{(() => { const t = saleOf(p) ?? p; return <NumInput money className="fld !h-8 !w-28 text-right num" aria-label={'Giá bán ' + t.name} value={t.base} onCommit={(v) => { if (v && v !== t.base) void save(t, (x) => { x.base = v; }, `${t.name}: giá ${fmt(v)}`); }} />; })()}</td>
              <td className="px-1 text-right num">{fmt(rlDong(src, null, dmOf(p)))}</td>
              <td className={`px-1 ${w ? 'font-semibold text-warning' : ''}`} data-testid="rl-lai">{w || (sl(p)?.l ?? rlLai(p)) + '%'}</td>
              <td className="px-1 text-right whitespace-nowrap">{stk(p)} · <NumInput className="fld !h-8 !w-14 text-right num" aria-label={'Tối thiểu ' + p.name} value={p.min ?? null} onCommit={(v) => void save(p, (x) => { x.min = v ?? undefined; }, `${p.name}: tối thiểu ${v ?? 'bỏ'}`)} />
                {' · '}<NumInput className="fld !h-8 !w-14 text-right num" aria-label={'Mỗi mẻ ' + p.name} value={p.cb!.mb ?? null} onCommit={(v) => void save(p, (x) => { if (v) x.cb!.mb = v; else delete x.cb!.mb; }, `${p.name}: mỗi mẻ ${v ?? 'bỏ'}`)} /></td>
            </tr>; })}{!all.length && <tr><td colSpan={vs ? 9 : 8} className="py-2 text-muted">Chưa có cỡ ra lẻ. Bấm "+ Thêm cỡ".</td></tr>}</tbody></table></div>
          : <div className="overflow-x-auto min-w-0"><table className="w-full min-w-[480px]" data-testid="rl-m"><thead><tr className="text-left text-muted border-b border-line"><th className="py-1 px-1 font-medium">Loại \ cỡ</th>
            {cols.map(([n]) => <th key={n} className="px-1 font-medium">{n}</th>)}</tr></thead>
            <tbody><tr className="border-b border-line bg-surface-2"><td className="py-1 px-1 font-semibold">Giá chung</td>{cols.map(([n, c]) => <td key={n} className="px-1">
              <NumInput money className="fld !h-8 !w-24 text-right num" aria-label={'Giá chung ' + n} value={c.base} onCommit={(v) => {
                if (!v || v === c.base) return; const old = c.base, ps = all.filter((p) => (p.cb!.rln || dmTxt(src, dmOf(p))) === n && p.base === old);
                void (async () => { for (const p of ps) await save(p, (x) => { x.base = v; }, `${n}: giá chung ${fmt(v)} (${ps.length} loại)`); })(); }} /></td>)}</tr>
              {ks.map((k) => <tr key={k} className="border-b border-line"><td className="py-1 px-1 font-semibold">{vnE(src, k)}</td>{cols.map(([n, c]) => {
                const x = all.find((p) => p.cb!.rlv === k && (p.cb!.rln || dmTxt(src, dmOf(p))) === n), on = !!x && x.st !== 'ngung';
                return <td key={n} className="px-1"><label className="flex items-center gap-1.5 min-h-8 max-sm:min-h-11"><input type="checkbox" checked={on} disabled={busy} data-rlc={k + '|' + n} aria-label={`${vnE(src, k)} · ${n}`} onChange={(e) => void tick(k, c, e.target.checked)} />
                  {x && on ? <>{stockOf(x, null) > 0 ? <>còn {stk(x)}</> : <span className="tag">HẾT</span>}{x.base !== c.base && <span className="num"> · {fmt(x.base)}*</span>}</> : '—'}</label></td>; })}</tr>)}</tbody></table></div>}
          {add ? <div className="flex flex-wrap items-end gap-2 border border-dashed border-line rounded-lg p-2" data-testid="rl-add">
            <label className="flex flex-col gap-0.5">Định mức *<input id="rl-dm" className="fld !h-9 !w-28" autoFocus placeholder="600g · 1 xị" value={add.dm} onChange={(e) => setAdd({ ...add, dm: e.target.value })} /></label>
            <label className="flex flex-col gap-0.5">Đơn vị cỡ *<input id="rl-u" className="fld !h-9 !w-24" value={add.unit} onChange={(e) => setAdd({ ...add, unit: e.target.value })} /></label>
            <label className="flex flex-col gap-0.5">Nhãn cỡ<input id="rl-n" className="fld !h-9 !w-36" maxLength={30} placeholder={(() => { const q = rlDm(src, add.dm); return typeof q === 'number' ? `${add.unit} ${dmTxt(src, q).replace(/\s+/g, '')}` : 'chai 600g'; })()} value={add.rln} onChange={(e) => setAdd({ ...add, rln: e.target.value })} /></label>
            <label className="flex flex-col gap-0.5">Vỏ / bao bì<select id="rl-vo" className="fld !h-9 !w-44" value={add.vo} onChange={(e) => setAdd({ ...add, vo: e.target.value })}><option value="">Không theo dõi vỏ</option>{vos().map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            {vs && <label className="flex flex-col gap-0.5">Thêm khi bán<select id="rl-ad" className="fld !h-9 !w-44" value={add.ad} onChange={(e) => setAdd({ ...add, ad: e.target.value })}><option value="">Không (chai tự bán)</option>{adds().map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
            {vs && add.ad && <label className="flex flex-col gap-0.5">Lượng thêm *<input id="rl-aq" className="fld !h-9 !w-24" placeholder="0,5 lít" value={add.aqt} onChange={(e) => setAdd({ ...add, aqt: e.target.value })} /></label>}
            <label className="flex flex-col gap-0.5">{vs && add.ad ? 'Giá bán cho khách *' : 'Giá bán *'}<NumInput money id="rl-p" className="fld !h-9 !w-28 text-right num" value={add.price} onCommit={(v) => setAdd({ ...add, price: v })} live={(v) => setAdd((a) => (a ? { ...a, price: v } : a))} /></label>
            {V && <div className="flex flex-col gap-0.5 basis-full"><span>Loại ra cỡ này ({add.ks.length}/{ks.length})</span><div className="flex flex-wrap gap-1">{ks.map((k) => { const on = add.ks.includes(k); return (
              <button key={k} type="button" aria-pressed={on} className={`btn sm max-sm:min-h-11 ${on ? 'pri' : ''}`} onClick={() => setAdd({ ...add, ks: on ? add.ks.filter((x) => x !== k) : [...add.ks, k] })}>{vnE(src, k)}</button>); })}</div></div>}
            <span className="flex gap-1.5"><button className="btn" onClick={() => { setAdd(null); setErr(''); }}>Huỷ</button><button className="btn pri" id="rl-ok" disabled={busy} onClick={() => void addOk()}>Tạo cỡ</button></span>
            <span className="basis-full text-[11.5px] text-muted">{vs && add.ad ? <>Tạo 2 hàng: "<b>{rlName(src, add.rln || 'chai 1 lít')} (sẵn)</b>" (có tồn, không bán POS) + "<b>{rlName(src, plain(add.rln || 'chai 1 lít'))}</b>" bán cho khách = chai + {byId(add.ad)?.name} (Bí mật, một dòng hoá đơn). </> : <>Tên hàng tự sinh: "{rlName(src, add.rln || 'chai 600g')}". </>} Vỏ / hủ / bọc là hàng "Không bán POS" (vật tư). Đong cùng lượng: {(() => { const q = rlDm(src, add.dm); return typeof q === 'number' ? fmt(rlDong(src, null, q)) + 'đ' : '—'; })()}</span>
          </div> : <button className="btn self-start" data-testid="rl-new" disabled={busy} onClick={() => setAdd({ dm: '', unit: 'chai', rln: '', vo: '', price: null, ks: [], ad: '', aqt: '' })}>+ Thêm cỡ</button>}
          <p className="text-[11.5px] text-muted m-0">Định mức gõ chữ đo như lượng nhỏ (600g, 0,5 lít, 1 xị); đổi định mức chỉ áp cho lần ra lẻ sau. Không đổ ngược cỡ về nguồn. {V ? 'Loại mới thêm vào nguồn không tự có cỡ: tick trong bảng.' : ''}</p>
        </>}
        {err && <p className="m-0 text-danger font-semibold" role="alert" data-testid="rl-err">{err}</p>}
      </div>
    </Modal>
  );
}
