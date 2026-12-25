/* GP-C2 ("DUYỆT WIREFRAME GP-1" + "đồng ý" 2026-11-19, wireframes/gp-1.html): phần Chủ / Người nhà của hộp Thông tin hàng (POS).
   Bảng giá nhóm × đơn vị + bậc thang + giá sàn (sửa tại ô, Enter / rời ô lưu, Esc trả cũ, ↑↓ sang dòng; dưới vốn hỏi lại — Q7) ·
   Vốn: mã chữ, bấm "Sửa vốn" mới hiện số; lưu = đặt lại vốn hiện tại (Q1 a) + lý do vào nhật ký vốn (nguồn "POS: lý do") ·
   Báo giá NCC: các NCC đã báo (ngày, ai ghi, hạn) + ghi báo giá mới (ngày / người do máy chủ, hạn mặc định 30 — Q4) → bảng gợi ý giữ % lãi từng mức (Q5),
   hàng nhiều loại thêm "Áp cùng mức tăng cho các loại khác" (Q6); báo giá không đổi vốn (Q2). Đổi giá xong: hỏi áp cho dòng đang trong giỏ.
   Ghi máy chủ ngay (saved): sửa hàng đi đường danh mục, báo giá POST purchase/quote. */
import { K } from '../ui/Modal';
import { sure } from '../ui/Sure';
import { buyTxt, lastBuy2 } from '../lib/buy';
import { kgLast } from './CostAge';
import { liveMoney, parseMoney } from '../ui/NumInput';
import { useState } from 'react';
import { store } from '../data/mock';
import { MOCK } from '../lib/api';
import { groupsOf, marg, na, scaleVar, setCell, setTier, shown, suggest, tierRows, type SRow } from '../lib/gp';
import { HH } from '../lib/items';
import { baseOf, calc, costOf, fmt, groupOf, unitOf, unitsOf } from '../lib/pricing';
import type { Quote } from '../lib/pur';
import { costNote, posWhy, saved, srvPost } from '../lib/sync';
import { costU0, r2, vnum } from '../lib/costUnit';
import { age, costAt, gapTxt, priceAt, quoteNew, type Age } from '../lib/tgc';
import type { Product } from '../lib/types';
import { vn } from '../lib/variant';
import { cf } from '../lib/cc';
import { Combo } from '../ui/Combo';
import { Ed } from './InfoModal';
import { usePos } from './usePos';

const WHYS = ['NCC tăng giá', 'NCC giảm giá', 'Vốn cũ sai', 'Kiểm lại giá nhập'];
const today = () => new Date().toISOString().slice(0, 10);
const dOf = (off: number) => { const d = new Date(); d.setDate(d.getDate() + off); return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }); };
/* TGC-1: mốc "dd/mm · n ngày", từ 90 ngày thêm chữ "cũ" (không chỉ màu) */
const Ag = ({ a }: { a: NonNullable<Age> }) => <span className={a.old ? 'font-bold text-warning' : ''}>{a.full}{a.old ? ' · cũ' : ''}</span>;
const pct = (x: number) => (x > 0 ? '+' : '') + String(Math.round(x * 1000) / 10).replace('.', ',') + '%';

export function GpPanel({ p, vid, log }: { p: Product; vid: string | null; log: (m: string) => void }) {
  const pos = usePos(), [ver, setVer] = useState(0), re = () => setVer((v) => v + 1);
  const name = p.name + (vid ? ' ' + vn(p, vid) : ''), us = unitsOf(p, vid), gs = groupsOf(p, vid), c0 = costOf(p, vid);
  const [cEd, setCEd] = useState(false), [cv, setCv] = useState(''), [why, setWhy] = useState('');
  /* VDV-1: Sửa vốn theo đơn vị (chọn sẵn đơn vị mua mặc định) → lưu theo đơn vị chính, 2 số lẻ */
  const [cun, setCun] = useState(''), cu = us.find((x) => x.n === cun) ?? us[0], craw = parseMoney(cv), cnew = r2(craw / (cu.f || 1));
  const [ask, setAsk] = useState<{ key: number; old: number; nw: number; t: string }[] | null>(null);
  const [sug, setSug] = useState<{ k: number; head: string; rows: (SRow & { v: number; on: boolean })[]; vars: { k: string; on: boolean }[]; why: string } | null>(null);
  const [allV, setAllV] = useState(false);
  /* dòng giỏ đang theo giá niêm yết của hàng này (chưa sửa tay) → giá trước / sau khi đổi */
  const cart = () => Object.fromEntries(pos.bill.lines.filter((l) => l.pid === p.id && l.override == null && !l.as).map((l) => [l.key, calc(l, groupOf(pos.bill)).unitPrice]));
  const after = (b: Record<string, number>) => {
    const ch = pos.bill.lines.filter((l) => b[l.key] != null).map((l) => ({ key: l.key, old: b[l.key], nw: calc(l, groupOf(pos.bill)).unitPrice, t: `${l.qty} ${l.unit}${l.vid ? ' ' + vn(p, l.vid) : ''}` })).filter((x) => x.old !== x.nw);
    if (ch.length) { setAsk(ch); setTimeout(() => document.getElementById('gp-ask-ok')?.focus(), 30); }
  };
  const send = async (w: string) => { posWhy.set(p.id, w); const e = await saved(p.id); if (e) { pos.toast('Chưa lưu được: ' + e); re(); } };
  const undoable = (msg: string, snap: Product) => pos.toast('Đã lưu ' + msg, { label: 'Hoàn tác', ms: 10000, fn: () => { Object.assign(p, structuredClone(snap)); log('hoàn tác ' + msg); re(); void send('hoàn tác'); } });

  const saveCell = (g: string, un: string, f: number) => async (s: string, el: HTMLInputElement) => {
    const u = us.find((x) => x.n === un)!, old = shown(p, vid, g, u), v = +s.replace(/\D/g, '');
    if (!(v > 0)) { el.value = fmt(old); pos.toast('Giá phải lớn hơn 0'); return; }
    if (v === old) { el.value = fmt(old); return; }
    if (c0 && v < c0 * f && !await sure('Giá dưới vốn', { d: `${g} / ${un}: ${fmt(v)}đ, vốn ${fmt(c0 * f)}đ.`, ok: 'Vẫn lưu', no: 'Giữ giá cũ', bad: true })) { el.value = fmt(old); return; }
    const snap = structuredClone(p), b = cart();
    setCell(p, vid, g, un, v); el.value = fmt(v);
    const msg = `${name}: giá ${g} / ${un} ${fmt(old)} → ${fmt(v)}đ`; log(msg); undoable(msg, snap);
    void send(''); after(b);
  };
  const saveTier = (r: ReturnType<typeof tierRows>[number], f: number) => async (s: string, el: HTMLInputElement) => {
    const v = +s.replace(/\D/g, '');
    if (!(v > 0) || v === r.v) { el.value = fmt(r.v); return; }
    if (c0 && v < c0 * f && !await sure('Giá dưới vốn', { d: `Bậc ${r.g} ≥ ${r.min} ${r.u}: ${fmt(v)}đ, vốn ${fmt(c0 * f)}đ.`, ok: 'Vẫn lưu', no: 'Giữ giá cũ', bad: true })) { el.value = fmt(r.v); return; }
    const snap = structuredClone(p), b = cart();
    setTier(p, vid, r, v); el.value = fmt(v);
    const msg = `${name}: bậc ${r.g} ≥ ${r.min} ${r.u} ${fmt(r.v)} → ${fmt(v)}đ`; log(msg); undoable(msg, snap); void send(''); after(b);
  };
  const saveFloor = (s: string, el: HTMLInputElement) => {
    const v = +s.replace(/\D/g, '');
    if (!(v > 0) || v === p.floor) { el.value = p.floor ? fmt(p.floor) : ''; return; }
    const snap = structuredClone(p), o = p.floor; p.floor = v; el.value = fmt(v);
    const msg = `${name}: giá sàn ${fmt(o)} → ${fmt(v)}đ`; log(msg); undoable(msg, snap); void send('');
  };
  const nav = (e: React.KeyboardEvent) => {
    const m = /^gp-(\d+)-(\d+)$/.exec((e.target as HTMLElement).id);
    if (!m || !/^Arrow(Up|Down)$/.test(e.key)) return;
    const n = document.getElementById(`gp-${+m[1] + (e.key === 'ArrowDown' ? 1 : -1)}-${m[2]}`);
    if (n) { e.preventDefault(); n.focus(); }
  };

  /* ---- vốn ---- */
  const saveCost = () => {
    const v = cnew;
    if (!(v > 0)) { pos.toast('Gõ vốn lớn hơn 0'); document.getElementById('gp-cv')?.focus(); return; }
    if (v === c0) { setCEd(false); return; }
    const w = why.trim() || 'không ghi lý do';
    HH.clog.push({ pid: p.id, k: vid, o: c0, v, by: store.user, at: today() });
    if (vid) (p.variants!.cost ??= {})[vid] = v; else p.costFix = v;
    const msg = `${name}: vốn ${fmt(c0)} → ${vnum(v)}đ${cu.f !== 1 ? ` (${fmt(craw)}/${cu.n})` : ''} (${w})`; log(msg); pos.toast('Đã lưu ' + msg);
    costNote.set(p.id, cu.f !== 1 ? `${fmt(craw)}/${cu.n}` : '');
    setCEd(false); setWhy(''); void send(why.trim()); setTimeout(() => document.getElementById('gp-c-ed')?.focus(), 30);
  };

  /* ---- báo giá NCC ---- */
  const sups = pos.pur.sup, supN = (id: string) => sups.find((s) => s.id === id)?.name ?? id;
  const mine = pos.pur.quotes.filter((q) => q.pid === p.id && (q.vid ?? null) === (vid ?? null))
    .map((q) => ({ ...q, per: q.price / (unitOf(p, q.unit, vid).f || 1) })).sort((a, b) => (a.exp < 0 ? 1 : 0) - (b.exp < 0 ? 1 : 0) || a.per - b.per);
  /* BDH-1 C1: ô NCC để trống (trước đây điền sẵn NCC nhập gần nhất / đã báo / NCC đầu danh sách → hàng chưa có lịch sử bị ghi nhầm NCC); gợi ý bằng chip */
  const lastId = sups.find((s) => s.name === p.lastNcc)?.id;
  const chips = [...(lastId ? [{ id: lastId, t: `đã nhập: ${supN(lastId)}${p.lastAt ? ' (' + p.lastAt + ')' : ''}` }] : []),
    ...[...new Set(mine.map((q) => q.sid))].filter((id) => id !== lastId).slice(0, 2).map((id) => ({ id, t: 'đã báo: ' + supN(id) }))];
  const [nq, setNq] = useState({ sid: '', price: '', unit: us[0].n, exp: '30' }), [qe, setQe] = useState(''), [busy, setBusy] = useState(false);
  const pickS = (sid: string) => { setNq((x) => ({ ...x, sid })); setQe(''); setTimeout(() => document.getElementById('gp-qp')?.focus()); };
  const addQuote = async () => {
    const price = parseMoney(nq.price), exp = +nq.exp || 30;
    if (!nq.sid) { setQe(sups.length ? 'Chọn NCC báo giá' : 'Chưa có NCC (thêm ở Mua hàng › NCC)'); document.getElementById('gp-qs')?.focus(); return; }
    if (!(price > 0)) { setQe('Gõ giá NCC báo'); document.getElementById('gp-qp')?.focus(); return; }
    if (!(exp >= 1 && exp <= 365)) { setQe('Hạn 1–365 ngày'); document.getElementById('gp-qh')?.focus(); return; }
    setQe(''); setBusy(true);
    const body = { sid: nq.sid, pid: p.id, vid, unit: nq.unit, price, exp };
    try {
      const qs = MOCK ? [{ ...body, off: 0, by: store.user } as Quote, ...pos.pur.quotes.filter((q) => !(q.sid === body.sid && q.pid === p.id && (q.vid ?? null) === (vid ?? null) && q.unit === body.unit))]
        : await srvPost<Quote[]>('purchase/quote', body);
      pos.quoteLoad(qs);
    } catch (e) { setBusy(false); setQe('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))); return; }
    setBusy(false);
    const per = price / (unitOf(p, nq.unit, vid).f || 1), sn = supN(nq.sid);
    log(`${name}: báo giá ${sn} ${fmt(price)}đ/${nq.unit} (hạn ${exp} ngày)`);
    setNq({ ...nq, sid: '', price: '' }); /* C1: món / lần sau không dính NCC vừa ghi */
    if (!c0) { pos.toast(`Đã ghi báo giá ${sn}. Hàng chưa có vốn: không gợi ý giá được (gõ vốn ở khối Vốn)`); return; }
    const k = per / c0, rows = suggest(p, vid, k).map((r) => ({ ...r, v: r.nw, on: r.nw !== r.old }));
    const vars = vid ? Object.keys(p.variants!.price).filter((x) => x !== vid && p.variants!.price[x] > 0).map((x) => ({ k: x, on: true })) : [];
    setAllV(false);
    setSug({ k, rows, vars, why: `báo giá ${sn}`, head: `${sn} báo ${fmt(Math.round(per))}đ/${us[0].n} · vốn đang ${fmt(c0)} (${pct(k - 1)}) → giá mới gợi ý, giữ % lãi từng mức` });
    setTimeout(() => document.getElementById('gp-s-0')?.focus(), 30);
  };
  const apply = () => {
    if (!sug) return;
    const snap = structuredClone(p), b = cart(), on = sug.rows.filter((r) => r.on && r.v > 0);
    for (const r of on) r.set(p, r.v);
    const vs = allV ? sug.vars.filter((x) => x.on) : [];
    for (const x of vs) scaleVar(p, x.k, sug.k);
    const msg = `${name}: áp giá theo ${sug.why} (${on.length} mức${vs.length ? ` + ${vs.length} loại khác ${pct(sug.k - 1)}` : ''})`;
    log(msg); undoable(msg, snap); setSug(null); re(); void send(sug.why); after(b);
  };
  const keepCart = () => { for (const x of ask ?? []) pos.setOverride(x.key, x.old, true, undefined, store.user); setAsk(null); pos.toast('Dòng giỏ giữ giá cũ (giá tay)'); };

  const th = 'text-left font-medium text-[11px] text-muted px-1';
  return (
    <div className="flex flex-col gap-2 min-w-0" data-testid="gp" key={ver}>
      {(us.length > 1 || gs.length > 1) && <div className="overflow-x-auto max-w-full">
        <table className="w-full text-[12px] num" data-testid="if-units" onKeyDown={nav}>
          <thead><tr><th className={th}>Giá theo đơn vị</th>{gs.map((g) => <th key={g} className={th + ' !text-right'}>{g}</th>)}</tr></thead>
          <tbody>{us.map((u, r) => <tr key={u.n} className="border-t border-line">
            <td className="pr-1 whitespace-nowrap">{u.n}{u.f !== 1 ? ` (${String(u.f).replace('.', ',')})` : ''}</td>
            {gs.map((g, c) => <td key={g} className="text-right">{
              r === 0 && g === 'Lẻ' ? <span className="text-muted text-[11px]" title="Sửa ở ô Giá lẻ phía trên">= giá lẻ</span>
                : na(p, g, u.n) ? <span className="text-muted">—</span>
                : <Ed id={`gp-${r}-${c}`} v={fmt(shown(p, vid, g, u))} w={9} label={`Giá ${g} / ${u.n} ${name}`} ro={false} onSave={saveCell(g, u.n, u.f)} />}</td>)}
          </tr>)}</tbody>
        </table>
      </div>}
      {(tierRows(p, vid).length > 0 || !vid) && <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[12px]" data-testid="gp-tiers">
        {tierRows(p, vid).map((r, i) => { const f = us.find((u) => u.n === r.u)?.f ?? 1; return <span key={i} className="inline-flex items-baseline gap-1 whitespace-nowrap"><span className="text-muted">Bậc {r.g} ≥ {String(r.min).replace('.', ',')} {r.u}</span>
          {r.t === 'đ' ? <Ed id={`gp-t-${i}`} v={fmt(r.v)} w={8} label={`Bậc ${r.g} từ ${r.min} ${r.u}`} ro={false} onSave={saveTier(r, f)} /> : <b>−{r.v}%</b>}</span>; })}
        {!vid && <span className="inline-flex items-baseline gap-1 whitespace-nowrap"><span className="text-muted">Giá sàn</span><Ed id="gp-floor" v={p.floor ? fmt(p.floor) : ''} w={8} label={'Giá sàn ' + name} ro={false} onSave={saveFloor} /></span>}
      </div>}
      {ask && <div className="alert warn !block text-[12.5px]" data-testid="gp-ask">Giá đã đổi. <b>Áp giá mới cho dòng đang bán?</b>
        {ask.map((x) => <div key={x.key} className="num">{x.t}: {fmt(x.old)} → <b>{fmt(x.nw)}</b>đ</div>)}
        <div className="flex flex-wrap gap-1.5 mt-1"><button className="btn sm pri" id="gp-ask-ok" onClick={() => setAsk(null)}>Áp cho dòng giỏ<K>Enter</K></button><button className="btn sm" id="gp-ask-no" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); keepCart(); } }} onClick={keepCart}>Giữ giá dòng giỏ</button></div></div>}

      <div className="border-t border-line pt-2 text-[12.5px] num" data-testid="if-cost">
        <span className="text-[11px] text-muted">VỐN</span> <b>{pos.costTxt(p, vid)}</b><span className="text-[11px] text-muted"> (Alt+V {pos.ccNum ? 'xem chữ' : 'xem số'})</span> · lãi lẻ {marg(baseOf(p, vid) || 0, c0)}%
        {!cEd && <button className="btn sm !h-7 ml-1.5" id="gp-c-ed" onClick={() => { const u0 = costU0(p, vid); setCun(u0.n); setCv(c0 ? fmt(c0 * (u0.f || 1)) : ''); setCEd(true); setTimeout(() => document.getElementById('gp-cv')?.focus(), 30); }}>Sửa vốn</button>}
        {(() => { /* TGC-1: vốn đổi · nhập gần nhất · NCC báo mới nhất · giá lẻ đổi (cũ từ 90 ngày: chữ "cũ" + màu) */
          const ca = costAt(p, vid), cg = ca && age(ca[0]), ia = age(p.inAt), qn = quoteNew(p, vid), gp = qn ? gapTxt(qn.pct) : '', pa = age(priceAt(p, vid));
          return <>
            <br /><span className="text-[11.5px] text-muted" data-testid="if-cat">{cg ? <>vốn đổi <Ag a={cg} /> · {ca![1]}</> : 'vốn chưa có nhật ký đổi'}</span>
            <br /><span className="text-[11.5px] text-muted">nhập gần nhất: <span className="text-fg" data-testid="if-buy">{buyTxt(lastBuy2(p, vid))}</span>{kgLast(p.id, vid)}{p.lastAt ? ` (${p.lastAt} · ${p.lastNcc})` : ''}{ia && <> · <Ag a={ia} /></>}</span>
            <br /><span className="text-[11.5px] text-muted" data-testid="if-q">{qn ? <>NCC báo mới nhất <b className="text-text">{cf(qn.per)}</b> · {qn.ncc} · <Ag a={qn.age} /> · {qn.exp < 0 ? <b className="text-warning">hết hạn</b> : `còn ${qn.exp} ngày`}
              {gp && <button className="btn sm !h-6 ml-1.5" id="gp-gap" title="Xem bảng báo giá các NCC" onClick={() => { const e = document.querySelector<HTMLElement>('[data-testid=gp-q]'); e?.scrollIntoView({ block: 'nearest' }); document.getElementById('gp-qp')?.focus(); }}>NCC báo {qn.pct! > 0 ? 'cao' : 'thấp'} hơn vốn {gp.slice(1)} ▸</button>}</> : 'NCC chưa báo giá'}</span>
            <br /><span className="text-[11.5px] text-muted" data-testid="if-pat">giá lẻ đổi {pa ? <Ag a={pa} /> : 'chưa có nhật ký'}</span></>;
        })()}
        {cEd && <div className="flex flex-wrap items-center gap-1.5 mt-1.5" data-testid="gp-cost-ed" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveCost(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setCEd(false); setTimeout(() => document.getElementById('gp-c-ed')?.focus(), 30); } }}>
          <label className="inline-flex items-center gap-1">Vốn<input id="gp-cv" className="fld !h-8 !w-28 text-right num" inputMode="numeric" autoComplete="off" value={cv} onChange={(e) => setCv(liveMoney(e.target.value))} /></label>
          {us.length > 1 ? <span className="inline-flex items-center gap-1">/<select id="gp-cu" className="fld !h-8 !w-auto max-w-[9rem]" aria-label="Đơn vị của vốn" value={cu.n} onChange={(e) => { const nu = us.find((x) => x.n === e.target.value) ?? us[0]; if (craw) setCv(fmt(Math.round(cnew * nu.f))); setCun(nu.n); }}>
            {us.map((x) => <option key={x.n} value={x.n}>{x.n}{x.f !== 1 ? ` (${String(r2(x.f)).replace('.', ',')} ${us[0].n})` : ''}</option>)}</select></span> : <span>/ {us[0].n}</span>}
          <input id="gp-why" className="fld !h-8 flex-[1_1_140px] min-w-0" list="gp-whys" placeholder="Lý do, VD NCC tăng giá" maxLength={30} autoComplete="off" value={why} onChange={(e) => setWhy(e.target.value)} aria-label="Lý do sửa vốn" />
          <datalist id="gp-whys">{WHYS.map((x) => <option key={x} value={x} />)}</datalist>
          <button className="btn sm pri" id="gp-c-ok" onClick={saveCost}>Lưu vốn<K>Enter</K></button>
          {cnew > 0 && (cu.f !== 1 || cnew !== c0) && <span className="basis-full text-[11.5px] num" data-testid="gp-c-eq">= <b>{vnum(cnew)} / {us[0].n}</b>{c0 > 0 && cnew !== c0 ? ` (${cnew > c0 ? 'tăng' : 'giảm'} ${String(Math.round(Math.abs(cnew - c0) / c0 * 1000) / 10).replace('.', ',')}%)` : ''}</span>}
          <span className="basis-full text-[11px] text-muted">Đặt lại vốn hiện tại; lần nhập hàng sau tính bình quân tiếp từ mức này. Ghi nhật ký vốn.</span>
        </div>}
      </div>

      <div className="border-t border-line pt-2 text-[12.5px] min-w-0" data-testid="gp-q">
        <span className="text-[11px] text-muted">BÁO GIÁ NCC</span>
        {mine.length > 0 && <div className="overflow-x-auto max-w-full"><table className="w-full text-[12px] num" data-testid="gp-q-t"><tbody>{mine.map((q) => <tr key={q.sid + q.unit} className={`border-b border-line ${q.exp < 0 ? 'text-muted' : ''}`}>
          <td className="pr-1 [overflow-wrap:anywhere]">{supN(q.sid)}</td><td className="text-right whitespace-nowrap">{fmt(q.price)}đ/{q.unit}</td>
          <td className="px-1 whitespace-nowrap">{dOf(q.off)} · {q.by}</td><td className="whitespace-nowrap">{q.exp < 0 ? 'hết hạn' : `còn ${q.exp} ngày`}</td></tr>)}</tbody></table></div>}
        <div className="flex flex-wrap items-center gap-1.5 mt-1" data-testid="gp-q-new" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); void addQuote(); } }}>
          {/* người dùng 2026-11-20: chọn NCC gõ tìm được (tên, tên gợi nhớ, mã, SĐT; không dấu) — NCC dùng gần đây lên đầu */}
          <Combo id="gp-qs" label="NCC báo giá" type="sup" ph="Gõ tìm NCC…" wrap="flex-[1_1_180px] max-w-[240px]" className="!h-8" value={nq.sid} text={supN}
            items={() => sups.map((x) => ({ v: x.id, t: x.name, s: x.alias || x.code || '', k: [x.phone, ...(x.phones ?? []).map((ph) => ph.n)].join(' ') }))}
            onPick={pickS} />
          <input id="gp-qp" className="fld !h-8 !w-28 text-right num" inputMode="numeric" autoComplete="off" placeholder="giá báo" aria-label="Giá NCC báo" value={nq.price} onChange={(e) => setNq({ ...nq, price: liveMoney(e.target.value) })} />
          <select id="gp-qu" className="fld !h-8 !w-auto" aria-label="Đơn vị báo giá" value={nq.unit} onChange={(e) => setNq({ ...nq, unit: e.target.value })}>{us.map((u) => <option key={u.n} value={u.n}>{u.n}</option>)}</select>
          <label className="inline-flex items-center gap-1 whitespace-nowrap">hạn<input id="gp-qh" className="fld !h-8 !w-14 text-right num" inputMode="numeric" aria-label="Hạn báo giá (ngày)" value={nq.exp} onChange={(e) => setNq({ ...nq, exp: e.target.value })} />ngày</label>
          <button className="btn sm" id="gp-q-ok" disabled={busy} onClick={() => void addQuote()}>Ghi báo giá<K>Enter</K></button>
          {chips.length > 0 && <span className="basis-full flex flex-wrap items-center gap-1.5" data-testid="gp-q-chips"><span className="text-[11.5px] text-muted">gợi ý:</span>
            {chips.map((c) => <button key={c.id} type="button" className={`btn sm !h-7 !rounded-full ${nq.sid === c.id ? 'pri' : 'border-dashed'}`} aria-pressed={nq.sid === c.id} data-sid={c.id} onClick={() => pickS(c.id)}>{c.t}</button>)}</span>}
          {qe && <span className="basis-full text-[11.5px] text-danger" role="alert" data-testid="gp-q-err">{qe}</span>}
        </div>
      </div>

      {sug && <div className="rounded-lg border-2 border-dashed border-line p-2 text-[12px] min-w-0" data-testid="gp-sug" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); apply(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setSug(null); setTimeout(() => document.getElementById('gp-qp')?.focus(), 30); } }}>
        <b className="block mb-1">{sug.head}</b>
        <div className="overflow-x-auto max-w-full"><table className="w-full num" data-testid="gp-sug-t">
          <thead><tr className="text-[11px] text-muted [&>th]:px-1"><th className="text-left font-medium">Mức giá</th><th className="text-right font-medium">Đang</th><th className="text-right font-medium">Gợi ý</th><th className="text-right font-medium whitespace-nowrap">Lãi giữ</th><th className="font-medium">Áp</th></tr></thead>
          <tbody>{sug.rows.map((r, i) => <tr key={r.id} className="border-t border-line [&>td]:px-1">
            <td className="pr-1 whitespace-nowrap">{r.label}</td><td className="text-right">{fmt(r.old)}</td>
            <td className="text-right"><input id={`gp-s-${i}`} className="fld !h-7 !w-[88px] text-right num" inputMode="numeric" aria-label={'Gợi ý ' + r.label} value={r.v ? fmt(r.v) : ''} onChange={(e) => { const v = +e.target.value.replace(/\D/g, ''); setSug({ ...sug, rows: sug.rows.map((x) => (x.id === r.id ? { ...x, v, on: true } : x)) }); }} /></td>
            <td className="text-right">{r.cost ? marg(r.old, r.cost) + '%' : '—'}</td>
            <td className="text-center"><input type="checkbox" aria-label={'Áp ' + r.label} checked={r.on} onChange={(e) => setSug({ ...sug, rows: sug.rows.map((x) => (x.id === r.id ? { ...x, on: e.target.checked } : x)) })} /></td></tr>)}</tbody></table></div>
        {sug.vars.length > 0 && <div className="mt-1.5" data-testid="gp-sug-v">
          <label className="inline-flex items-center gap-1 font-bold"><input type="checkbox" id="gp-allv" checked={allV} onChange={(e) => setAllV(e.target.checked)} />Áp cùng mức tăng ({pct(sug.k - 1)}) cho {sug.vars.length} loại khác</label>
          {allV && <div className="max-h-40 overflow-y-auto mt-1 grid gap-0.5">{sug.vars.map((x) => { const o = baseOf(p, x.k); return <label key={x.k} className="flex items-center gap-1.5 min-w-0"><input type="checkbox" checked={x.on} onChange={(e) => setSug({ ...sug, vars: sug.vars.map((y) => (y.k === x.k ? { ...y, on: e.target.checked } : y)) })} />
            <span className="truncate min-w-0 flex-1">{vn(p, x.k)}</span><span className="num whitespace-nowrap">{fmt(o)} → <b>{fmt(Math.round(o * sug.k / 100) * 100)}</b></span></label>; })}</div>}
        </div>}
        <p className="m-0 mt-1 text-[11px] text-muted">Vốn không đổi theo giá báo (đổi khi nhập hàng hoặc ở khối Vốn). Ô tự tính (theo hệ số / % giảm) tự theo giá lẻ nên không có ở đây.</p>
        <div className="flex flex-wrap justify-end gap-1.5 mt-1.5"><button className="btn sm" id="gp-sug-no" onClick={() => setSug(null)}>Bỏ · giữ giá cũ<K>Esc</K></button><button className="btn sm pri" id="gp-sug-ok" onClick={apply}>Áp giá đã chọn<K>Ctrl+Enter</K></button></div>
      </div>}
    </div>
  );
}
