/* MH-5 (DUYỆT WIREFRAME 2026-11-01, "đồng ý MH-C5"; wireframe nhap-hang.html › Nhà cung cấp › Chiết khấu kỳ): tab con của NCC.
   Mỗi chương trình một khung: kỳ đang chạy (đã nhập · đạt · mốc kế · còn thiếu · tạm tính, thanh tiến độ kèm chữ) · kỳ trước chưa chốt → Chốt kỳ · lịch sử 5 dòng + Xem thêm.
   Dưới: Hàng KM đã nhận (Quý này / Quý trước / Tất cả). Chủ khai / sửa; Người nhà xem, chốt cần PIN Chủ. Cụm số không ngắt dòng (nb). */
import { NumInput } from '../ui/NumInput';
import { useState } from 'react';
import { Plus, Check } from 'lucide-react';
import { byId, products } from '../data/mock';
import { cfgOf, ckOf, HOW, KIND, kmOf, perRange, q2, tierTxt, type CkEval, type CkProg, type Tier } from '../lib/ck';
import { dmy, nameOf, type PurState } from '../lib/pur';
import { fmt } from '../lib/pricing';
import { ApiErr } from '../lib/api';
import { usePos } from '../pos/usePos';
import { PinModal } from '../pos/Modals';
import { Modal, K } from '../ui/Modal';
import { MoreList } from '../ui/MoreList';

const Nb = ({ children }: { children: React.ReactNode }) => <span className="whitespace-nowrap">{children}</span>;
const Bar = ({ x }: { x: number }) => <div className="h-1.5 max-w-[360px] rounded bg-surface-2 overflow-hidden mt-0.5" aria-hidden><div className="h-full bg-fg" style={{ width: Math.round(Math.min(1, Math.max(0, x)) * 100) + '%' }} /></div>;
const pct = (t: Tier | null | undefined, need = 0) => (t ? (t.at - need) / t.at : 1);
const kLbl = (k: string) => k.replace(/^(\d{4})-Q(\d)$/, 'Quý $2/$1').replace(/^(\d{4})-(\d\d)$/, (_, y, m) => `Tháng ${+m}/${y}`);

/* tiến độ: dùng chung cho tab NCC và hộp Nhập hàng (now = đã nhập trước phiếu đang lập) */
export function CkProgress({ p, e, now }: { p: CkProg; e: CkEval; now?: number }) {
  const cf = cfgOf(p, e.k);
  if (e.miss || !cf) return <div className="text-[12px]">{e.lbl}: <b>chưa nhập mức CK</b> (NCC đổi mức mỗi kỳ)</div>;
  const head = <Nb>{e.lbl} · còn {e.left} ngày</Nb>;
  if (p.kind !== 'sl') return <>
    <div className="text-[12px] leading-5">{head} · {now != null && now !== e.base ? <><Nb>đã nhập {fmt(now)}</Nb> → <Nb><b>sau phiếu này {fmt(e.base)}</b></Nb></> : <Nb>đã nhập <b>{fmt(e.base)}</b></Nb>} · {p.kind === 'fix'
      ? <Nb>luôn {q2(cf.tiers[0]?.v ?? 0)}%</Nb>
      : <>{e.got && <><Nb>đạt {tierTxt(e.got)}</Nb> · </>}{e.nx ? <><Nb>mốc kế {tierTxt(e.nx)}</Nb> · <Nb><b>còn {fmt(e.need ?? 0)}</b></Nb></> : <Nb><b>đạt mốc cao nhất</b></Nb>}</>} · <Nb>tạm tính <b>{fmt(e.amt)}đ</b></Nb></div>
    {p.kind === 'tien' && <Bar x={pct(e.nx, e.need)} />}</>;
  return <>
    <div className="text-[12px]">{head} · <Nb>tạm tính <b>{fmt(e.amt)}đ</b></Nb></div>
    {(e.items ?? []).map((x) => <div key={x.pid} data-testid="ck-item"><div className="text-[12px] leading-5">· {x.nm}: <Nb><b>{q2(x.qty)} {x.unit}</b></Nb> · {x.got && <><Nb>đạt {tierTxt(x.got, x.unit)}</Nb> · </>}
      {x.nx ? <><Nb>mốc {tierTxt(x.nx, x.unit)}</Nb> · <Nb><b>còn {q2(x.need)} {x.unit}</b></Nb></> : <Nb><b>đạt mốc cao nhất</b></Nb>}</div><Bar x={pct(x.nx, x.need)} /></div>)}</>;
}

export function CkTab({ S, sid, onPn }: { S: PurState; sid: string; onPn: (sid: string) => void }) {
  const pos = usePos(), chu = pos.role === 'chu', ps = ckOf(S, sid);
  const [ed, setEd] = useState<{ p?: CkProg; k?: string } | null>(null), [cl, setCl] = useState<CkProg | null>(null), [km, setKm] = useState<'q0' | 'q1' | 'all'>('q0');
  const kms = km === 'all' ? kmOf(S, sid) : kmOf(S, sid, ...perRange('q', km === 'q1' ? 1 : 0));
  return <>
    <div className="flex flex-wrap items-center gap-2"><b className="flex-1 text-[12.5px]">Chiết khấu theo kỳ · {ps.length} chương trình</b>
      {chu ? <button className="btn sm" data-testid="ck-new" onClick={() => setEd({})}><Plus />Chương trình</button> : <span className="text-[11.5px] text-muted">Người nhà: xem · chốt kỳ cần PIN Chủ</span>}</div>
    {!ps.length && <p className="text-[12.5px] text-muted m-0">Chưa khai chương trình CK của NCC này.{chu && ' Bấm ＋ Chương trình: luôn x%, theo mốc tổng tiền, hoặc theo mốc số lượng từng hàng.'}</p>}
    {ps.map((p) => {
      const due = !p.done.some((d) => d.k === p.pv.k) && !p.pv.miss && p.pv.amt > 0;
      return <fieldset key={p.id} className="border border-line rounded-lg px-2.5 pb-2.5 pt-1 min-w-0 flex flex-col gap-1" data-testid="ck-prog" data-ck={p.id}>
        <legend className="px-1 font-semibold text-[12.5px]">{p.name}</legend>
        <div className="flex flex-wrap items-center gap-1"><span className="flex-1 min-w-0 text-[11.5px] text-muted">{p.per === 'q' ? 'Theo quý' : 'Theo tháng'} · {KIND[p.kind]}{p.redo && <> · <b>NCC đổi mức mỗi kỳ</b></>}
          {p.kind === 'tien' && !p.redo && <> · {p.tiers.map((t, i) => <Nb key={i}>{i ? ' · ' : ''}{tierTxt(t)}</Nb>)}</>}</span>
          {chu && <><button className="btn sm" data-testid="ck-edit" onClick={() => setEd({ p })}>Sửa</button>{p.redo && <button className="btn sm" data-testid="ck-k" onClick={() => setEd({ p, k: p.cu.k })}>Mức kỳ này</button>}</>}</div>
        {p.cu.miss && <div className="alert warn" data-testid="ck-miss"><span>{p.cu.lbl}: <b>chưa nhập mức CK</b> (NCC đổi mỗi kỳ).</span>{chu && <button className="btn sm" onClick={() => setEd({ p, k: p.cu.k })}>Nhập mức kỳ này</button>}</div>}
        {!p.cu.miss && <CkProgress p={p} e={p.cu} />}
        {p.redo && p.pv.miss && !p.done.some((d) => d.k === p.pv.k) && chu && <button className="btn sm self-start" onClick={() => setEd({ p, k: p.pv.k })}>Nhập mức {p.pv.lbl} (để chốt)</button>}
        {due && <div className="alert warn flex-wrap" data-testid="ck-due"><span className="flex-[1_1_220px] min-w-0"><Nb><b>{p.pv.lbl} đã hết</b></Nb>{p.kind !== 'sl' && <> · <Nb>doanh số {fmt(p.pv.base)}</Nb></>} · <Nb>tính được <b>{fmt(p.pv.amt)}đ</b></Nb></span>
          <button className="btn pri sm" data-testid="ck-chot" onClick={() => setCl(p)}>Chốt kỳ</button></div>}
        {p.done.length > 0 && <><b className="text-[11.5px] mt-1">Đã chốt</b><div data-testid="ck-hist" className="flex flex-col"><MoreList key={'ckh' + p.id} id={'ckh' + p.id} items={p.done} row={(d) =>
          <div key={d.k} className="flex items-baseline gap-2 text-[12.5px] border-b border-line py-1"><span className="flex-1 min-w-0"><Nb>{kLbl(d.k)}</Nb>{p.kind !== 'sl' && <> · <Nb>doanh số {fmt(d.base)}</Nb></>}
            {d.calc !== d.amt && <> · <Nb>máy tính {fmt(d.calc)}</Nb> · {d.why}</>} · <Nb>{HOW[d.how]}{d.ref && ' ' + d.ref}</Nb> · {d.by}</span><b className="num whitespace-nowrap">{fmt(d.amt)}đ</b></div>} /></div></>}
      </fieldset>;
    })}
    <div className="flex flex-wrap items-center gap-2"><b className="text-[12.5px]">Hàng KM đã nhận · {kms.length}</b>
      <span className="inline-flex gap-1" role="radiogroup" aria-label="Kỳ hàng KM">{([['q0', 'Quý này'], ['q1', 'Quý trước'], ['all', 'Tất cả']] as const).map(([k, n]) =>
        <button key={k} role="radio" aria-checked={km === k} className={`btn sm ${km === k ? 'pri' : ''}`} onClick={() => setKm(k)}>{n}</button>)}</span></div>
    {kms.length ? <MoreList key={'km' + sid + km} id={'km' + sid} items={kms} wrap={(rows) => <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse" data-testid="ck-km"><thead><tr className="border-b border-line text-[11.5px] text-muted text-left">
      <th className="py-1 px-1.5 font-medium">Ngày HĐ</th><th className="py-1 px-1.5 font-medium">Phiếu</th><th className="py-1 px-1.5 font-medium">Hàng</th><th className="py-1 px-1.5 font-medium text-right">SL</th><th className="py-1 px-1.5 font-medium">Chương trình / ghi chú</th></tr></thead><tbody>{rows}</tbody></table></div>}
      row={(x) => <tr key={x.r.no + nameOf(x.l) + x.l.unit} className="border-b border-line"><td className="py-1 px-1.5 whitespace-nowrap">{x.r.invD ? dmy(x.r.invD) : ''}</td><td className="py-1 px-1.5 whitespace-nowrap">{x.r.no}</td><td className="py-1 px-1.5">{nameOf(x.l)}</td>
        <td className="py-1 px-1.5 text-right num whitespace-nowrap">{x.l.qty} {x.l.unit}</td><td className="py-1 px-1.5 text-muted">{x.l.km || '—'}</td></tr>} />
      : <p className="text-[12.5px] text-muted m-0">Chưa có. Hàng tặng = dòng giá 0 trên phiếu nhập, ghi chương trình ở ô KM của dòng.</p>}
    <p className="text-[11.5px] text-muted m-0">CK cuối kỳ không chia ngược vào giá vốn (hàng có thể đã bán); ghi thu nhập "Chiết khấu NCC". Hàng tặng vào kho giá 0: vốn bình quân giảm đúng, vốn cố định giữ nguyên.</p>
    {ed && <CkEdit sid={sid} p={ed.p} k={ed.k} onClose={() => setEd(null)} />}
    {cl && <CkClose p={cl} onPn={onPn} onClose={() => setCl(null)} />}
  </>;
}

/* sửa / thêm chương trình (Chủ). k = chỉ nhập mức kỳ k (chương trình đổi mỗi kỳ; điền sẵn mức kỳ trước) */
type Row = { at: number | null; v: number | null; u: '%' | 'đ' };
const blankRow = (): Row => ({ at: null, v: null, u: '%' });
const num = (s: string) => { const d = s.replace(/[^\d,.]/g, '').replace(/\./g, '').replace(',', '.'); return d ? Number(d) : null; };
function CkEdit({ sid, p, k, onClose }: { sid: string; p?: CkProg; k?: string; onClose: () => void }) {
  const pos = usePos();
  const src = k && p ? p.byK?.[k] ?? p.byK?.[p.pv.k] ?? p.byK?.[p.cu.k] : p?.redo ? p.byK?.[p.cu.k] : p;
  const [f, setF] = useState({ name: p?.name ?? '', per: p?.per ?? 'q', kind: p?.kind ?? 'tien', redo: p?.redo ?? false,
    tiers: (src?.tiers?.length ? src.tiers : [blankRow()]) as Row[], items: (src?.items ?? []).map((x) => ({ ...x, tiers: x.tiers as Row[] })) as { pid: string; unit: string; tiers: Row[] }[] });
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), put = (x: Partial<typeof f>) => { setF((y) => ({ ...y, ...x })); setErr(''); };
  const opts = products.filter((x) => x.st !== 'luu' && x.st !== 'tam');
  const tierEd = (ts: Row[], set: (t: Row[]) => void, unit?: string, pre = 't') => <>
    <table className="text-[12.5px] border-collapse"><thead><tr className="text-[11.5px] text-muted text-left"><th className="font-medium pr-2">{unit ? `Đạt từ (${unit})` : 'Đạt từ (đ doanh số kỳ)'}</th><th className="font-medium">Thưởng</th><th /></tr></thead>
      <tbody>{ts.map((t, i) => <tr key={i}>
        <td className="pr-2 py-0.5"><NumInput money={!unit} id={`ce-a-${pre}${i}`} className="fld !h-8 !w-36 text-right num" aria-label={'Mốc ' + (i + 1)} value={t.at ?? null} onCommit={(v) => set(ts.map((y, j) => (j === i ? { ...y, at: v } : y)))} /></td>
        <td className="py-0.5 whitespace-nowrap"><NumInput money={t.u !== '%'} id={`ce-v-${pre}${i}`} className="fld !h-8 !w-28 text-right num" aria-label={'Thưởng mốc ' + (i + 1)} value={t.v ?? null} onCommit={(v) => set(ts.map((y, j) => (j === i ? { ...y, v } : y)))} />
          <button className="btn sm ml-1 !w-8 !px-0" aria-label="Đổi % / đ" onClick={() => set(ts.map((y, j) => (j === i ? { ...y, u: y.u === '%' ? 'đ' : '%' } : y)))}>{t.u}</button></td>
        <td>{ts.length > 1 && <button className="btn ghost sm" aria-label={'Bỏ mốc ' + (i + 1)} onClick={() => set(ts.filter((_, j) => j !== i))}>✕</button>}</td></tr>)}</tbody></table>
    <button className="btn sm self-start" onClick={() => set([...ts, blankRow()])}><Plus />Mốc</button></>;
  const save = async () => {
    if (!k && !f.name.trim()) { setErr('Gõ tên chương trình'); document.getElementById('ce-name')?.focus(); return; }
    const body = k ? { k, tiers: f.tiers, items: f.items, pct: f.tiers[0]?.v } : { sid, ...f, pct: f.tiers[0]?.v };
    setBusy(true);
    try { await pos.purCk(p ? '/' + p.id : '', body, !!p); pos.toast('Đã lưu ' + (p?.name ?? f.name.trim())); onClose(); }
    catch (e) { setBusy(false); setErr(e instanceof ApiErr ? e.message : String(e)); }
  };
  const seg = <T extends string>(cur: T, os: [T, string][], set: (v: T) => void, label: string, pre: string) => <span className="inline-flex flex-wrap gap-1" role="radiogroup" aria-label={label}>
    {os.map(([v, n]) => <button key={v} id={`ce-${pre}-${v}`} role="radio" aria-checked={cur === v} className={`btn sm ${cur === v ? 'pri' : ''}`} onClick={() => set(v)}>{n}</button>)}</span>;
  const kind = k && p ? p.kind : f.kind, lbl = 'text-[12px] text-muted block mt-2 mb-0.5';
  return (
    <Modal ce fit size="md" title={k && p ? `Mức CK ${kLbl(k)} · ${p.name}` : p ? 'Sửa chương trình CK' : 'Chương trình CK mới'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button>{p && !k && <button className="btn ghost" data-testid="ce-off" onClick={async () => { await pos.purCk('/' + p.id, { off: true }, true); pos.toast('Đã ngừng ' + p.name + ' (lịch sử chốt giữ nguyên)'); onClose(); }}>Ngừng chương trình</button>}
        <button className="btn pri xl" data-testid="ce-ok" disabled={busy} aria-busy={busy} onClick={() => void save()}>{busy ? 'ĐANG LƯU…' : <>LƯU<K>Ctrl+Enter</K></>}</button></>}>
      <div data-testid="ce" className="text-[12.5px] flex flex-col" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); (document.activeElement as HTMLElement)?.blur(); setTimeout(() => void save(), 0); } }}>
        {!k && <>
          <label className={lbl} htmlFor="ce-name">Tên chương trình *</label>
          <input id="ce-name" className="fld" autoFocus value={f.name} placeholder="VD Thưởng doanh số quý" onChange={(e) => put({ name: e.target.value })} />
          <div className="flex flex-wrap items-center gap-2 mt-2"><span className="text-[12px] text-muted">Kỳ</span>{seg(f.per, [['m', 'Tháng'], ['q', 'Quý']], (v) => put({ per: v }), 'Kỳ', 'per')}
            <label className="inline-flex items-center gap-1 text-[12px]"><input type="checkbox" id="ce-redo" checked={f.redo} onChange={(e) => put({ redo: e.target.checked })} />NCC đổi mức mỗi kỳ (đầu kỳ nhắc nhập lại)</label></div>
          <span className={lbl}>Cách tính</span>{seg(f.kind, [['fix', 'Luôn x%'], ['tien', 'Mốc tổng tiền'], ['sl', 'Mốc số lượng từng hàng']], (v) => put({ kind: v }), 'Cách tính', 'kind')}
          {f.redo && <p className="text-[11.5px] text-muted mt-2 mb-0">Mức dưới đây áp cho kỳ này; kỳ sau máy nhắc nhập lại (điền sẵn mức kỳ trước).</p>}
        </>}
        {kind === 'fix' && <><label className={lbl} htmlFor="ce-pct">Chiết khấu trên doanh số nhập kỳ (%)</label>
          <input id="ce-pct" className="fld !w-28 text-right num" inputMode="decimal" autoFocus={!!k} defaultValue={f.tiers[0]?.v == null ? '' : q2(f.tiers[0].v)} onBlur={(e) => put({ tiers: [{ at: 0, v: num(e.target.value), u: '%' }] })} /></>}
        {kind === 'tien' && <><span className={lbl}>Bảng mốc (doanh số nhập kỳ, sau CK, trừ hàng trả)</span>{tierEd(f.tiers, (t) => put({ tiers: t }))}</>}
        {kind === 'sl' && <>
          <span className={lbl}>Từng hàng · mốc theo số lượng nhập trong kỳ (mọi loại của hàng đó)</span>
          <datalist id="ce-pl">{opts.map((x) => <option key={x.id} value={x.name + ' · ' + x.code} />)}</datalist>
          {f.items.map((it, j) => { const pr = it.pid ? byId(it.pid) : null; return <fieldset key={j} className="border border-line rounded-lg px-2.5 pb-2 pt-1 mt-1.5 min-w-0 flex flex-col gap-1" data-testid="ce-item"><legend className="px-1 text-[12px]">Hàng {j + 1}</legend>
            <div className="flex flex-wrap gap-1"><input id={'ce-p-' + j} list="ce-pl" className="fld !h-8 flex-[1_1_220px] min-w-0" aria-label={'Hàng ' + (j + 1)} placeholder="Gõ tên / mã hàng" defaultValue={pr ? pr.name + ' · ' + pr.code : ''}
              onChange={(e) => { const x = opts.find((y) => y.name + ' · ' + y.code === e.target.value); if (x) put({ items: f.items.map((y, i) => (i === j ? { ...y, pid: x.id, unit: x.buyUnit || x.units[0].n } : y)) }); }} />
              {pr && <select className="fld !h-8 !w-auto" aria-label="Đơn vị tính mốc" value={it.unit} onChange={(e) => put({ items: f.items.map((y, i) => (i === j ? { ...y, unit: e.target.value } : y)) })}>{pr.units.map((u) => <option key={u.n}>{u.n}</option>)}</select>}
              <button className="btn ghost sm" aria-label={'Bỏ hàng ' + (j + 1)} onClick={() => put({ items: f.items.filter((_, i) => i !== j) })}>✕</button></div>
            {pr && tierEd(it.tiers, (t) => put({ items: f.items.map((y, i) => (i === j ? { ...y, tiers: t } : y)) }), it.unit, j + '-')}</fieldset>; })}
          <button className="btn sm self-start mt-1.5" data-testid="ce-add" onClick={() => { put({ items: [...f.items, { pid: '', unit: '', tiers: [blankRow()] }] }); setTimeout(() => document.getElementById('ce-p-' + f.items.length)?.focus(), 20); }}><Plus />Hàng</button>
          <p className="text-[11.5px] text-muted mt-1 mb-0">Thưởng %: tính trên tiền nhập của hàng đó trong kỳ · đ: khoản cố định khi đạt mốc.</p></>}
        {err && <p className="text-danger text-xs mt-2 mb-0" role="alert" data-testid="ce-err">{err}</p>}
      </div>
    </Modal>
  );
}

/* chốt kỳ trước: máy điền số tính được; số khác cần lý do; Người nhà cần PIN Chủ */
function CkClose({ p, onPn, onClose }: { p: CkProg; onPn: (sid: string) => void; onClose: () => void }) {
  const pos = usePos(), e = p.pv, s = pos.pur.sup.find((x) => x.id === p.sid);
  const [amt, setAmt] = useState<number>(e.amt), [why, setWhy] = useState(''), [how, setHow] = useState<'no' | 'tien' | 'hang'>('no');
  const [appr, setAppr] = useState<string>(), [pin, setPin] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false), chu = pos.role === 'chu';
  const ok = async () => {
    if (amt !== e.amt && !why.trim()) { setErr('Số khác máy tính: ghi lý do'); document.getElementById('cc-why')?.focus(); return; }
    if (!chu && !appr) { setPin(true); return; }
    setBusy(true);
    try {
      const r = await pos.purCk(`/${p.id}/close`, { back: 1, amt, how, why, appr }); onClose();
      pos.toast(`Đã chốt ${e.lbl} · ${fmt(amt)}đ · ${HOW[how]}${r.ref ? ' ' + r.ref : ''}`);
      if (how === 'hang') onPn(p.sid);
    } catch (x) { setBusy(false); setErr(x instanceof ApiErr ? x.message : String(x)); if (x instanceof ApiErr && x.code === 'need_approval') setAppr(undefined); }
  };
  const lbl = 'text-[12px] text-muted block mt-2 mb-0.5';
  return (
    <Modal ce fit size="md" title={`Chốt kỳ · ${p.name} · ${e.lbl}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" data-testid="cc-ok" disabled={busy} aria-busy={busy} onClick={() => void ok()}>{busy ? 'ĐANG CHỐT…' : `CHỐT KỲ · ${fmt(amt)}đ`}</button></>}>
      <div data-testid="cc" className="text-[12.5px]" onKeyDown={(x) => { if (x.key === 'Enter' && (x.ctrlKey || x.metaKey)) { x.preventDefault(); void ok(); } }}>
        <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-1"><span className="text-muted">NCC</span><span>{s?.name}</span><span className="text-muted">Cách tính</span><span>{KIND[p.kind]}</span>
          {p.kind !== 'sl' && <><span className="text-muted">Doanh số kỳ</span><b className="num">{fmt(e.base)}</b><span className="text-muted">Đạt mốc</span><span>{e.got ? tierTxt(e.got) : 'chưa đạt mốc nào'}</span></>}
          <span className="text-muted">Máy tính được</span><b className="num">{fmt(e.amt)}đ</b></div>
        {p.kind === 'sl' && <table className="w-full border-collapse mt-1"><tbody>{(e.items ?? []).map((x) => <tr key={x.pid} className="border-b border-line"><td className="py-1">{x.nm}</td><td className="py-1 text-right num whitespace-nowrap">{q2(x.qty)} {x.unit}</td>
          <td className="py-1 px-1.5 text-muted">{x.got ? 'đạt ' + tierTxt(x.got, x.unit) : 'chưa đạt'}</td><td className="py-1 text-right num">{fmt(x.amt)}</td></tr>)}</tbody></table>}
        <label className={lbl} htmlFor="cc-amt">Số tiền NCC duyệt <span>(NCC có thể duyệt khác)</span></label>
        <input id="cc-amt" className="fld !w-48 text-right num" inputMode="numeric" autoFocus value={fmt(amt)} onFocus={(x) => x.target.select()} onChange={(x) => { setAmt(Number(x.target.value.replace(/\D/g, '')) || 0); setErr(''); }} />
        {amt !== e.amt && <><label className={lbl} htmlFor="cc-why">Lý do khác số máy tính *</label><input id="cc-why" className="fld" value={why} placeholder="VD NCC trừ hàng trả chưa đối chiếu" onChange={(x) => { setWhy(x.target.value); setErr(''); }} /></>}
        <span className={lbl}>Nhận bằng</span>
        <span className="inline-flex flex-wrap gap-1" role="radiogroup" aria-label="Nhận bằng" data-testid="cc-how">{(Object.keys(HOW) as (keyof typeof HOW)[]).map((k) =>
          <button key={k} id={'cc-how-' + k} role="radio" aria-checked={how === k} className={`btn ${how === k ? 'pri' : ''}`} onClick={() => setHow(k)}>{HOW[k]}</button>)}</span>
        <p className="text-[11.5px] text-muted mt-1.5 mb-0">{{ no: `Lập phiếu điều chỉnh giảm nợ ${s?.name ?? ''}.`, tien: 'Lập phiếu thu vào sổ quỹ, loại "Chiết khấu NCC".', hang: `Ghi nhận kỳ đã chốt; mở hộp Nhập hàng của ${s?.name ?? 'NCC'} để thêm hàng nhận thưởng (giá 0, ghi chương trình).` }[how]}</p>
        {!chu && <div className="mt-1.5" data-testid="cc-pin">Người nhà chốt kỳ: cần PIN Chủ {appr ? <b><Check className="inline size-3.5 align-[-2px]" aria-hidden /> đã duyệt</b> : <button className="btn sm" onClick={() => setPin(true)}>Nhập PIN Chủ</button>}</div>}
        {err && <p className="text-danger text-xs mt-2 mb-0" role="alert" data-testid="cc-err">{err}</p>}
      </div>
      {pin && <PinModal chu msg={`Chốt CK ${s?.name ?? ''} ${e.lbl}: cần Chủ duyệt`} onOk={(tok) => setAppr(tok ?? 'mock')} onClose={() => setPin(false)} />}
    </Modal>
  );
}
