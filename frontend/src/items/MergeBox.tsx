/* Gộp hàng G1 (DUYỆT WIREFRAME Gộp hàng, gop-hang.html mục 1; "đồng ý GH-1…GH-4"): popup Đích → Khớp → Xem trước → PIN Chủ.
   A vào hàng nhiều loại có sẵn · B thành hàng nhiều loại mới · C gộp trùng. Máy chủ kiểm lại + ghi (catalog/merge.py); bản dữ liệu giả gộp ngay trên danh mục mẫu. */
import { Check, TriangleAlert, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { attrDefs, products } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { askLoai, attrOf, buildA, buildB, common, GRPS, guess, mockMerge, mockSug, mockUndo, pickOf, plan, preview, sugAttrs, sugSkip, type Iss, type Kind, type PvRow, type Sug } from '../lib/merge';
import { pathOf } from '../lib/items';
import { costOf, fmt, fmtQ, gpOf } from '../lib/pricing';
import { srvPost, srvProducts } from '../lib/sync';
import type { Product } from '../lib/types';
import { vn } from '../lib/variant';
import { PinModal } from '../pos/Modals';
import { Combo } from '../ui/Combo';
import { K, Modal } from '../ui/Modal';

type Srv = { rows: { pid: string; issues: Iss[]; qty?: number }[]; ok: boolean };
type Res = { no: string; dst: Product; src: Product[] };
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)); /* ApiErr cũng là Error */
const P = (id: string) => products.find((p) => p.id === id);

/* hoàn tác (thông báo sau khi gộp · Sổ chứng từ): PIN Chủ, phiếu ngược */
export async function undoGh(no: string, appr: string | undefined, toast: (m: string) => void) {
  try {
    if (MOCK) { if (!mockUndo(no)) throw new Error('Không có phiếu gộp này'); }
    else { const r = await srvPost<Res>(`catalog/merge/${no}/undo`, { appr }); srvProducts([r.dst, ...r.src]); }
    toast(`Đã hoàn tác ${no}: hàng cũ bán lại`); return true;
  } catch (e) { toast('Chưa hoàn tác được: ' + msg(e)); return false; }
}

/* pre: Gợi ý sắp xếp (G2) đã đồng ý → điền sẵn kiểu, đích, tên mới, thuộc tính, giá trị loại, hàng giữ lại.
   GHX-1 ("đồng ý GHX-1" 2026-11-25, ghx-1.html): B tối đa 3 thuộc tính (chip, gợi ý từ tên) · bước 2 dòng tổng · bước 3 thẻ hàng sau gộp + bảng loại
   (tồn trước → chuyển → sau, giá, giá nhóm, vốn → BQ, mã vạch) + đối soát (lệch → chặn GỘP) + nhìn kỹ · C bảng so sánh · điện thoại mỗi loại một thẻ */
const MAXA = 3;
export function MergeBox({ ids, onClose, onDone, mgr, pre }: { ids: string[]; onClose: () => void; onDone: (no: string, txt: string) => void; mgr: boolean; pre?: Sug }) {
  const sel = ids.map(P).filter((p): p is Product => !!p && p.st !== 'luu'), multi = sel.filter((p) => p.variants), lone = sel.filter((p) => !p.variants);
  const [kind, setKind] = useState<Kind>(pre && pre.t !== 'ren' ? pre.t : multi.length ? 'A' : 'B'), [step, setStep] = useState(1), [tgt, setTgt] = useState(pre?.tgt ?? multi[0]?.id ?? '');
  const [src, setSrc] = useState(lone.map((p) => p.id)), [keep, setKeep] = useState(pre?.keep ?? lone[0]?.id ?? '');
  const cm = common(lone.length ? lone : sel), [name, setName] = useState(pre?.name || cm.name), [labels, setLabels] = useState<string[]>([pre?.label || 'Mã']);
  const [rows, setRows] = useState<Record<string, string>>({}), [take, setTake] = useState<Record<string, boolean>>({}), [pick, setPick] = useState<Record<string, string>>({});
  const [srv, setSrv] = useState<Srv | null>(null), [busy, setBusy] = useState(false), [pin, setPin] = useState(false);
  const t = kind === 'A' ? P(tgt) ?? null : null, ss = src.map(P).filter((p): p is Product => !!p);
  const ls = labels.map((l) => l.trim()).filter(Boolean), lsig = ls.join('|');
  const sg = useMemo(() => sugAttrs(ss), [src.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  /* HH-9C4: thuộc tính dùng chung có sẵn → đoán giá trị từng hàng theo giá trị của thuộc tính đó (Tên / Thông số / Kích thước); GHX-1: nhiều thuộc tính → tổ hợp */
  const ad = kind === 'B' ? attrOf(ls[0] ?? '') : undefined;
  const bAt = ls.map((l) => { const d = attrOf(l); return { key: d?.key ?? l, label: d?.label ?? l, values: d?.values ?? [] }; });
  const bT = { variants: { attrs: bAt } } as unknown as Product;
  /* máy đoán loại đích mỗi khi đổi kiểu / hàng đích / thuộc tính (ô đã sửa tay giữ nguyên) */
  useEffect(() => {
    const sig = kind + tgt + lsig;
    setRows((r) => Object.fromEntries(ss.map((p) => [p.id, r[p.id] && r[p.id + '#'] === sig ? r[p.id]
      : kind === 'A' && t ? guess(p, t).join('-')
      : kind === 'B' ? (ls.length > 1 ? guess(p, bT).join('-') : pre?.vals?.[p.id] || (ad && guess(p, bT)[0]) || cm.rest(p)) : '']).concat(ss.map((p) => [p.id + '#', sig]))));
  }, [kind, tgt, src.join(), lsig]); // eslint-disable-line react-hooks/exhaustive-deps
  const pl = plan(kind, ss, t, rows, keep, kind === 'B' ? ls : []).map((r) => ({ ...r, iss: [...r.iss, ...(srv?.rows.find((x) => x.pid === r.pid)?.issues.filter((i) => i[0] === 'chặn' && !r.iss.some((y) => y[1] === i[1])) ?? [])] }));
  const stop = pl.some((r) => r.iss.some((i) => i[0] === 'chặn'));
  const dst = (add = false): Product | null => (kind === 'A' && t ? buildA(t, ss, rows, take, pick) : kind === 'B' ? buildB(ss, name.trim(), ls.length ? ls : ['Mã'], rows, add, pick) : null);
  const body = (add = false) => ({ kind, src, rows: Object.fromEntries(src.map((id) => [id, rows[id] ?? ''])), keep, product: dst(add) });
  const check = async () => { if (MOCK) { setSrv({ rows: [], ok: true }); return; } try { setSrv(await api.post<Srv>('catalog/merge/check', body())); } catch (e) { setSrv(null); throw e; } };
  const next = async () => {
    if (step === 1) {
      if (kind === 'A' && !t) throw new Error('Chọn hàng nhiều loại đích');
      if (kind === 'B' && !name.trim()) throw new Error('Gõ tên hàng mới');
      if (kind === 'B' && !ls.length) throw new Error('Chọn ít nhất một thuộc tính');
      if (kind === 'B' && new Set(ls.map((l) => attrOf(l)?.label ?? l.toLowerCase())).size !== ls.length) throw new Error('Hai thuộc tính trùng nhau');
      if (ss.length < (kind === 'A' ? 1 : 2)) throw new Error(kind === 'A' ? 'Chọn ít nhất 1 hàng lẻ để gộp vào' : 'Cần ít nhất 2 hàng');
    }
    setBusy(true);
    try { await check(); setStep(step + 1); } finally { setBusy(false); }
  };
  const go = async (appr?: string) => {
    setBusy(true);
    try {
      const n = ss.length, to = kind === 'A' ? t!.name : kind === 'B' ? name : P(keep)!.name;
      if (MOCK) { const r = mockMerge(kind, ss, dst(true), rows, keep); onDone(r.no, `Đã gộp ${n} hàng vào ${to} · phiếu ${r.no}`); }
      else { const r = await srvPost<Res & { backup?: string }>('catalog/merge', { ...body(true), appr }); srvProducts([r.dst, ...r.src]); onDone(r.no, `Đã gộp ${n} hàng vào ${to} · phiếu ${r.no} · đã sao lưu trước`); }
    } catch (e) { throw new Error(msg(e)); } finally { setBusy(false); }
  };
  const [err, setErr] = useState('');
  const run = (f: () => Promise<void>) => { setErr(''); f().catch((e) => setErr(msg(e))); };
  const at = kind === 'A' ? t?.variants?.attrs ?? [] : kind === 'B' ? bAt : [], nk = new Set(pl.filter((r) => r.key && !r.has).map((r) => r.key)).size, nst = ss.reduce((a, p) => a + (kind === 'C' && p.id === keep ? 0 : p.stock), 0);
  const nbar = ss.reduce((a, p) => a + (kind === 'C' && p.id === keep ? 0 : (p.bars ?? []).filter((b) => b.src !== 'auto').length), 0), toName = kind === 'A' ? t?.name : kind === 'B' ? name : P(keep)?.name;
  const setK = (id: string, i: number, v: string) => { const ps = (rows[id] ?? '').split('-'); while (ps.length < at.length) ps.push(''); ps[i] = v.trim().replace(',', '.').replace(/-/g, '–'); setRows({ ...rows, [id]: ps.slice(0, Math.max(at.length, 1)).join('-') }); setSrv(null); };
  /* GHX-1 C: xem trước + đối soát (tồn máy chủ từ bước kiểm) */
  const D = kind === 'C' ? P(keep) ?? null : dst(), srvQ = Object.fromEntries((srv?.rows ?? []).filter((r) => r.qty != null).map((r) => [r.pid, r.qty!]));
  const pv = preview(kind, ss, t, kind === 'C' ? null : D, rows, keep, srvQ);
  const vOk = pv.noCost > 0 || Math.abs(pv.vb - pv.va) <= 1, qOk = Math.abs(pv.srcQ - pv.moved) < 1e-6, lech = !qOk || pv.stale.length > 0 || (mgr && !vOk);
  const setLab = (i: number, v: string) => { const n = [...labels]; n[i] = v; setLabels(n); setSrv(null); };
  const mv = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= labels.length) return; const n = [...labels]; [n[i], n[j]] = [n[j], n[i]]; setLabels(n); setSrv(null); setTimeout(() => document.getElementById(j ? 'g-attr-' + j : 'g-attr')?.focus(), 30); };
  const gName = (k: string) => (kind === 'C' || !D || !k ? '' : vn(D, k));
  const grp = (p: Product, k: string | null) => GRPS([p]).map((g) => [g, gpOf(p, k, g)] as const).filter(([, v]) => v != null).slice(0, 2);
  const med = (() => { const xs = pv.rows.map((r) => r.price).sort((a, b) => a - b); return xs[Math.floor(xs.length / 2)] ?? 0; })();
  const look = [
    ...pv.rows.filter((r) => new Set(r.prices).size > 1).map((r) => `${gName(r.k) || 'Hàng giữ lại'}: ${r.srcs.length} hàng giá khác nhau (${[...new Set(r.prices)].map(fmt).join(' / ')}) → lấy ${fmt(r.price)}`),
    ...pv.rows.filter((r) => r.f.some((f) => f !== 1)).map((r) => `${gName(r.k) || P(keep)?.name}: có hàng quy đổi đơn vị (× ${r.f.filter((f) => f !== 1).map(fmtQ).join(', ')})`),
    ...(kind !== 'C' && med ? pv.rows.filter((r) => r.price > med * 3 || r.price < med / 3).map((r) => `${gName(r.k)}: giá ${fmt(r.price)} chênh nhiều so với các loại khác (giữa ${fmt(med)})`) : []),
  ];
  const keepP = P(keep), others = ss.filter((p) => p.id !== keep);
  return <Modal ce size="xl" title={`Gộp hàng · ${ss.length} hàng`} onClose={onClose}
    footer={<>{err && <span className="mr-auto text-[12.5px] text-danger" role="alert" data-testid="gop-err">{err}</span>}
      {step === 3 && lech && !err && <span className="mr-auto text-[12.5px] text-danger font-semibold" data-testid="g-lech">Đối soát lệch: chưa gộp được</span>}
      {step > 1 ? <button className="btn max-sm:flex-1 max-sm:!min-h-11" id="g-back" onClick={() => { setStep(step - 1); setErr(''); }}>‹ Quay lại</button> : <button className="btn" onClick={onClose}>Huỷ</button>}
      {step < 3 ? <button className="btn pri" id="g-next" disabled={busy || (step === 2 && stop)} onClick={() => run(next)}>Tiếp ›</button>
        : <button className="btn pri max-sm:flex-1 max-sm:!min-h-11" id="g-ok" disabled={busy || stop || !mgr || lech} onClick={() => setPin(true)}>GỘP · PIN Chủ</button>}</>}>
    <div className="flex flex-wrap gap-1 mb-2 text-[12px]" data-testid="g-steps">{['1 · Đích', '2 · Khớp', '3 · Xem trước'].map((x, i) => <span key={x} className={`px-2 py-0.5 rounded-full border ${step === i + 1 ? 'sel-on' : 'border-line'}`}>{x}</span>)}</div>
    {step === 1 && <div className="flex flex-col gap-2.5 min-w-0" data-testid="g-s1" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && !e.ctrlKey && !(e.target as HTMLElement).closest('[data-chip]')) { e.preventDefault(); run(next); } }}>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kiểu gộp">{([['A', 'a', 'Vào hàng nhiều loại có sẵn'], ['B', 'b', 'Thành hàng nhiều loại mới'], ['C', 'c', 'Gộp trùng (giữ một hàng)']] as const).map(([k, h, n]) =>
        <button key={k} role="radio" aria-checked={kind === k} data-kind={k} data-k={h} className={`btn !h-auto min-h-9 whitespace-normal ${kind === k ? 'pri' : ''}`} onClick={() => { setKind(k); setSrv(null); }}>{k} · {n} · Alt+{h.toUpperCase()}</button>)}</div>
      {kind === 'A' && <div><label className="lbl" htmlFor="g-tgt">Hàng nhiều loại đích</label>
        <Combo id="g-tgt" label="Hàng nhiều loại đích" type="item" ph="Gõ tìm hàng nhiều loại" value={tgt} onPick={(v) => { setTgt(v); setSrv(null); }}
          items={() => products.filter((p) => p.variants && p.st !== 'luu').map((p) => ({ v: p.id, t: p.name, s: p.variants!.attrs.map((a) => a.label).join(' × ') + ` · ${Object.keys(p.variants!.price).length} loại` }))} /></div>}
      {kind === 'B' && <>
        <div><label className="lbl" htmlFor="g-name">Tên hàng mới</label><input className="fld" id="g-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="min-w-0" data-testid="g-attrs"><span className="lbl">Thuộc tính (tối đa {MAXA} · Alt+← → đổi thứ tự · gõ tên mới = tạo)</span>
          <div className="flex flex-wrap items-start gap-1.5 min-w-0">
            {labels.map((l, i) => <div key={i} data-chip={i} className="flex items-center gap-1 rounded-lg border border-line p-1 min-w-0 max-w-full"
              onKeyDown={(e) => { if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); e.stopPropagation(); mv(i, e.key === 'ArrowLeft' ? -1 : 1); } }}>
              {i > 0 && <span className="text-muted font-bold" aria-hidden>×</span>}
              <span className="w-44 max-sm:w-36 min-w-0"><Combo id={i ? 'g-attr-' + i : 'g-attr'} label={`Thuộc tính ${i + 1}`} type="attr" create free ph="Gõ tìm: Màu, Đường kính…" value={l} onPick={(v) => setLab(i, v)}
                items={() => attrDefs.filter((d) => !d.arch).map((d) => ({ v: d.label, t: d.label, s: d.values.slice(0, 6).join(' · ') + (d.values.length > 6 ? ' …' : '') }))} /></span>
              {labels.length > 1 && <button type="button" className="btn ghost ib sm max-sm:!min-h-11 max-sm:!min-w-11" aria-label={`Bỏ thuộc tính ${l || i + 1}`} data-del={i} onClick={() => { setLabels(labels.filter((_, j) => j !== i)); setSrv(null); }}><X size={14} /></button>}
            </div>)}
            {labels.length < MAXA && <button type="button" className="btn sm max-sm:!min-h-11" id="g-attr-add" onClick={() => { setLabels([...labels, '']); setTimeout(() => document.getElementById('g-attr-' + labels.length)?.focus(), 30); }}>＋ Thuộc tính</button>}
          </div>
          <span className="text-[11.5px] text-muted block" data-testid="g-attr-st">{ad ? `Dùng chung có sẵn · ${ad.values.length} giá trị · giá trị đoán theo tên hàng` : ls[0] ? `Thuộc tính mới "${ls[0]}" (riêng hàng này)` : ''}{ls.length > 1 ? ` · loại = tổ hợp ${ls.join(' × ')}` : ''}</span>
          {sg.length > 0 && sg.join('|') !== lsig && <span className="text-[11.5px] text-muted flex flex-wrap items-center gap-1.5 mt-0.5" data-testid="g-sug">Máy gợi ý theo phần khác nhau giữa các tên: <b>{sg.join(' × ')}</b>
            <button type="button" className="btn sm" id="g-sug-ok" onClick={() => { setLabels(sg); setSrv(null); }}>Dùng gợi ý</button></span>}
        </div></>}
      {kind === 'C' && <fieldset className="flex flex-col gap-1"><legend className="lbl">Hàng giữ lại (tên, mã, giá lẻ của hàng này)</legend>
        {ss.map((p) => <label key={p.id} className="flex items-center gap-2 text-[13px] min-h-8"><input type="radio" name="g-keep" value={p.id} checked={keep === p.id} onChange={() => setKeep(p.id)} />{p.name} · {fmt(p.base)}đ · tồn {p.stock}</label>)}</fieldset>}
      <p className="text-[12px] text-muted m-0 [overflow-wrap:anywhere]">Hàng nguồn: {ss.map((p) => p.name).join(', ') || '—'}{multi.length > 1 ? ' · chỉ một hàng nhiều loại làm đích' : ''}</p>
    </div>}
    {step === 2 && <>
      <div className="overflow-auto max-h-[55vh] border border-line rounded-lg"><table className="stk w-max min-w-full text-[12.5px]" data-testid="g-match"><thead><tr className="text-left text-[11.5px] text-muted">
        <th className="px-2 py-1 font-medium">Hàng nguồn</th>{at.map((a) => <th key={a.label} className="px-2 py-1 font-medium">{a.label}</th>)}
        <th className="px-2 py-1 font-medium">→ {kind === 'C' ? 'Vào' : 'Loại đích'}</th><th className="px-2 py-1 font-medium text-right">Tồn</th><th className="px-2 py-1 font-medium text-right">Giá lẻ</th>{mgr && <th className="px-2 py-1 font-medium text-right">Vốn</th>}<th className="px-2 py-1 font-medium">Mã vạch</th></tr></thead>
        <tbody>{pl.map((r) => { const p = P(r.pid)!, ps = r.key.split('-'), nb = (p.bars ?? []).filter((b) => b.src !== 'auto').length;
          return <tr key={r.pid} data-row={r.pid} className="border-t border-line align-top">
            <td className="px-2 py-1 min-w-[170px] max-w-[260px]"><b>{p.name}</b>{(r.neu.length > 0 || r.iss.length > 0) && <span className="flex flex-wrap gap-1 mt-0.5">
              {r.neu.map((v) => <span key={v} className="tag !h-auto !py-0 whitespace-normal" data-neu>+ giá trị mới {v}</span>)}
              {r.iss.map((i) => <span key={i[1]} className={`tag !h-auto !py-0 whitespace-normal ${i[0] === 'chặn' ? 'border-danger text-danger' : ''}`} data-iss={i[0]}>{i[0] === 'chặn' ? 'Chặn: ' : ''}{i[1]}</span>)}</span>}</td>
            {at.map((a, i) => <td key={a.label} className="px-2 py-1"><input className={`fld !h-8 ${kind === 'B' && at.length === 1 ? '!w-28' : '!w-20'}`} data-f={kind === 'B' ? (i ? 'b' + i : 'b') : i} aria-label={`${a.label} ${p.name}`} list={'gl' + i} defaultValue={kind === 'B' && at.length === 1 ? r.key : ps[i] ?? ''} key={r.key}
              onBlur={(e) => { if (e.target.value.trim() !== (kind === 'B' && at.length === 1 ? r.key : ps[i] ?? '')) setK(r.pid, i, e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></td>)}
            <td className="px-2 py-1 whitespace-nowrap">{kind === 'C' ? (r.pid === keep ? <b>giữ lại</b> : P(keep)?.name) : r.key && !r.iss.some((i) => i[1] === 'chưa đủ giá trị loại') && D ? <>{vn(D, r.key)} {kind === 'A' && <span className="tag !h-4 !px-1 !text-[10px]">{r.has ? `có sẵn · tồn ${r.hasSt}` : 'loại mới'}</span>}</> : '—'}</td>
            <td className="px-2 py-1 text-right num">+{p.stock}{r.f && r.f !== 1 ? ` × ${r.f}` : ''}</td>
            <td className="px-2 py-1 text-right">{r.has ? <select className="fld !h-8 !w-auto" data-price={r.pid} value={take[r.pid] ? 'src' : 'tgt'} onChange={(e) => setTake({ ...take, [r.pid]: e.target.value === 'src' })}>
              <option value="tgt">giữ {fmt(t!.variants!.price[r.key])} (đích)</option><option value="src">lấy {fmt(p.base)} (nguồn)</option></select> : <span className="num">{fmt(kind === 'C' ? P(keep)!.base : p.base)}</span>}</td>
            {mgr && <td className="px-2 py-1 text-right num">{fmt(costOf(p, null))}{(r.has || kind === 'C') && <span className="text-[10.5px] text-muted"> → BQ</span>}</td>}
            <td className="px-2 py-1 text-[11.5px] num">{nb ? `${nb} mã → chuyển` : '—'}</td></tr>; })}</tbody>
        <tfoot><tr className="border-t-2 border-line font-semibold" data-testid="g-sum"><td className="px-2 py-1.5" colSpan={at.length + 2}>{kind === 'C' ? `${ss.length} hàng → giữ 1 (${keepP?.name ?? '—'})` : `${ss.length} hàng → ${pv.rows.length} loại (${pv.rows.filter((r) => !r.has).length} loại mới · ${pv.rows.filter((r) => r.has).length} có sẵn)`}</td>
          <td className="px-2 py-1.5 text-right num">+{fmtQ(pv.moved)}</td><td colSpan={mgr ? 3 : 2} /></tr></tfoot></table></div>
      {at.map((a, i) => <datalist key={a.label} id={'gl' + i}>{a.values.map((v) => <option key={v} value={v} />)}</datalist>)}
      <p className="text-[11.5px] text-muted mt-1.5 mb-0">Máy đoán giá trị loại từ Tên / Thông số / Kích thước; sửa ô nếu sai. Giá trị chưa có (+ giá trị mới) được thêm vào thuộc tính khi gộp. Vốn: bình quân theo tồn khi loại đích đã có tồn.</p>
      {stop && <div className="alert warn mt-1.5 text-[12.5px] flex flex-wrap items-center gap-2" data-testid="g-stop">Còn dòng bị chặn: sửa ô, hoặc
        <button className="btn sm" id="g-drop" onClick={() => { const bad = pl.filter((r) => r.iss.some((i) => i[0] === 'chặn')).map((r) => r.pid); setSrc(src.filter((x) => !bad.includes(x))); setSrv(null); }}>Bỏ các hàng bị chặn</button>, hoặc xử lý chứng từ đang mở trước.</div>}
    </>}
    {step === 3 && D && <div className="flex flex-col gap-2 min-w-0" data-testid="g-pv">
      <div className="rounded-lg border border-line p-2 flex flex-wrap gap-x-4 gap-y-0.5 items-baseline text-[12.5px] min-w-0" data-testid="g-card">
        <b className="basis-full text-[15px] [overflow-wrap:anywhere]">{toName} {kind === 'B' && <span className="tag">hàng mới</span>}</b>
        <span>Mã: <b>{kind === 'B' ? 'máy cấp khi gộp' : D.no || D.code}</b></span><span>Đơn vị: {D.units[0]?.n}</span><span>Nhóm: {pathOf(D.cat) || '—'}</span>
        {kind !== 'C' && <><span>Thuộc tính: {D.variants?.attrs.map((a) => a.label).join(' × ')}</span><span><b>{Object.keys(D.variants?.price ?? {}).length} loại</b></span></>}
      </div>
      {kind !== 'C' ? <>
        <div className="overflow-auto max-h-[45vh] border border-line rounded-lg max-sm:hidden"><table className="stk w-full text-[12.5px]" data-testid="g-pvt"><thead><tr className="text-left text-[11.5px] text-muted">
          <th className="px-2 py-1 font-medium">Loại</th><th className="px-2 py-1 font-medium">Từ hàng</th><th className="px-2 py-1 font-medium text-right">Tồn trước → + chuyển → sau</th>
          <th className="px-2 py-1 font-medium text-right">Giá lẻ</th><th className="px-2 py-1 font-medium text-right">Giá nhóm</th>{mgr && <th className="px-2 py-1 font-medium text-right">Vốn → BQ sau</th>}<th className="px-2 py-1 font-medium text-right">Mã vạch</th></tr></thead>
          <tbody>{pv.rows.map((r) => <tr key={r.k} data-pv={r.k} className="border-t border-line align-top">
            <td className="px-2 py-1 font-semibold whitespace-nowrap">{gName(r.k)}{r.has && <span className="tag !h-4 !px-1 !text-[10px] ml-1">có sẵn</span>}</td>
            <td className="px-2 py-1 min-w-[160px]">{r.srcs.map((id) => <div key={id} className="[overflow-wrap:anywhere]">{P(id)?.name}<span className="block text-[11px] text-muted num">{P(id)?.no || P(id)?.code}</span></div>)}</td>
            <td className="px-2 py-1 text-right num whitespace-nowrap">{fmtQ(r.before)} → +{r.srcs.map((id, j) => fmtQ((srvQ[id] ?? P(id)!.stock) * r.f[j])).join(' +')} → <b>{fmtQ(r.after)}</b></td>
            <td className={`px-2 py-1 text-right ${r.old != null && r.old !== r.price || new Set(r.prices).size > 1 ? 'gx-chg' : ''}`}>{priceCell(r)}</td>
            <td className="px-2 py-1 text-right text-[11.5px] whitespace-nowrap">{grp(D, r.k).length ? grp(D, r.k).map(([g, v]) => <div key={g}>{g} {fmt(v!)}</div>) : <span className="text-muted">theo giá lẻ</span>}</td>
            {mgr && <td className="px-2 py-1 text-right num whitespace-nowrap">{[r.cb, ...r.srcs.map((id) => costOf(P(id)!, null) || null)].filter((_, j) => j > 0 || r.before).map((x) => (x == null ? '—' : fmt(x))).join(' · ')} → <b>{r.ca == null ? '—' : fmt(r.ca)}</b></td>}
            <td className="px-2 py-1 text-right num">{r.bars}</td></tr>)}</tbody>
          <tfoot><tr className="border-t-2 border-line font-semibold"><td className="px-2 py-1.5" colSpan={2}>Tổng</td><td className="px-2 py-1.5 text-right num">+{fmtQ(pv.moved)}</td><td colSpan={2} />{mgr && <td className="px-2 py-1.5 text-right num">{fmt(pv.va)}đ</td>}<td className="px-2 py-1.5 text-right num">{pv.bars}</td></tr></tfoot></table></div>
        <div className="sm:hidden flex flex-col gap-1.5" data-testid="g-pvc">{pv.rows.map((r) => <div key={r.k} data-pv={r.k} className="rounded-lg border border-line p-2 text-[12.5px] flex flex-col gap-0.5 min-w-0">
          <b>{gName(r.k)}{r.has && <span className="tag !h-4 !px-1 !text-[10px] ml-1">có sẵn</span>}</b>
          <div className="flex justify-between gap-2"><span>Tồn</span><span className="num">{fmtQ(r.before)} → +{fmtQ(r.add)} → <b>{fmtQ(r.after)}</b></span></div>
          <div className={`flex justify-between items-center gap-2 ${new Set(r.prices).size > 1 ? 'gx-chg' : ''}`}><span>Giá lẻ</span>{priceCell(r)}</div>
          {mgr && <div className="flex justify-between gap-2"><span>Vốn sau</span><span className="num">{r.ca == null ? '—' : fmt(r.ca)}</span></div>}
          <span className="text-[11.5px] text-muted [overflow-wrap:anywhere]">từ {r.srcs.length > 1 ? `${r.srcs.length} hàng: ` : ''}{r.srcs.map((id) => P(id)?.name).join(', ')}</span></div>)}</div>
        {kind === 'A' && t && <p className="text-[11.5px] text-muted m-0">{Object.keys(t.variants!.price).length - pv.rows.filter((r) => r.has).length} loại có sẵn khác không đổi.</p>}
      </> : <div className="overflow-auto border border-line rounded-lg"><table className="stk w-max min-w-full text-[12.5px]" data-testid="g-cmp"><thead><tr className="text-left text-[11.5px] text-muted">
        <th className="px-2 py-1 font-medium" />{[keepP!, ...others].map((p, j) => <th key={p.id} className="px-2 py-1 font-medium">{j ? 'Gộp vào' : 'Hàng giữ lại'}</th>)}<th className="px-2 py-1 font-medium">Sau khi gộp</th></tr></thead>
        <tbody>{([
          ['Tên', (p: Product) => p.name, () => keepP!.name],
          ['Mã', (p: Product) => p.no || p.code, () => keepP!.no || keepP!.code],
          ['Giá lẻ', (p: Product) => fmt(p.base), () => fmt(keepP!.base)],
          ['Giá nhóm', (p: Product) => grp(p, null).map(([g, v]) => `${g} ${fmt(v!)}`).join(' · ') || '—', () => grp(keepP!, null).map(([g, v]) => `${g} ${fmt(v!)}`).join(' · ') || '—'],
          ...(mgr ? [['Vốn', (p: Product) => fmt(costOf(p, null)), () => (pv.rows[0]?.ca == null ? '—' : fmt(pv.rows[0].ca) + ' (BQ)')] as const] : []),
          ['Tồn', (p: Product) => `${fmtQ(srvQ[p.id] ?? p.stock)} ${p.units[0].n}`, () => `${fmtQ(pv.rows[0]?.after ?? keepP!.stock)} ${keepP!.units[0].n}`],
          ['Mã vạch', (p: Product) => String((p.bars ?? []).filter((b) => b.src !== 'auto').length), () => String((keepP!.bars ?? []).filter((b) => b.src !== 'auto').length + pv.bars)],
          ['Nhóm hàng', (p: Product) => pathOf(p.cat) || '—', () => pathOf(keepP!.cat) || '—'],
          ['NCC gần nhất', (p: Product) => p.lastNcc || '—', () => keepP!.lastNcc || '—'],
        ] as const).map(([l, f, a]) => { const k0 = f(keepP!); return <tr key={l} className="border-t border-line align-top" data-cmp={l}>
          <td className="px-2 py-1 text-muted whitespace-nowrap">{l}</td>
          {[keepP!, ...others].map((p, j) => { const v = f(p); return <td key={p.id} className={`px-2 py-1 max-w-[220px] [overflow-wrap:anywhere] ${j && v !== k0 ? 'gx-chg' : ''}`}>{v}</td>; })}
          <td className="px-2 py-1 font-semibold max-w-[220px] [overflow-wrap:anywhere]">{a()}</td></tr>; })}</tbody></table></div>}
      <div className="rounded-lg border-2 border-line p-2 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-[12.5px] items-center" data-testid="g-rec">
        <b className="col-span-2">Đối soát</b>
        <Rec ok={qOk} t={`Tồn hàng nguồn ${fmtQ(pv.srcQ)} = chuyển vào ${kind === 'C' ? 'hàng giữ lại' : 'loại'} ${fmtQ(pv.moved)}`} />
        <Rec ok={!pv.stale.length} t={pv.stale.length ? `Tồn trên máy này khác máy chủ: ${pv.stale.map((x) => `${P(x.pid)?.name} (máy này ${fmtQ(x.here)}, máy chủ ${fmtQ(x.srv)})`).join('; ')} → tải lại trang` : MOCK ? 'Tồn trên máy này (bản dữ liệu giả)' : 'Tồn trên máy này khớp máy chủ'} />
        {mgr && (pv.noCost ? <><span className="text-muted">Giá trị vốn: {pv.noCost} dòng chưa có vốn, không đối soát được</span><span className="text-muted">—</span></>
          : <Rec ok={vOk} t={`Giá trị vốn trước ${fmt(pv.vb)}đ = sau gộp ${fmt(pv.va)}đ`} />)}
        <Rec ok t={`Mã vạch hàng nguồn ${pv.bars} → chuyển sang ${kind === 'C' ? 'hàng giữ lại' : 'loại'} ${pv.bars}`} />
      </div>
      <div className={`alert ${look.length ? 'warn' : 'info'} !block text-[12.5px]`} data-testid="g-look"><b>Nhìn kỹ: </b>{look.length ? <ul className="m-0 pl-5 list-disc">{look.map((x) => <li key={x}>{x}</li>)}</ul> : 'không thấy giá chênh hay đơn vị cần quy đổi.'}</div>
      <details className="border border-dashed border-line rounded-lg p-2 text-[13px]" data-testid="g-will"><summary className="cursor-pointer min-h-8">Sẽ làm (một giao dịch): phiếu GH chuyển tồn {nst}, {nbar} mã vạch, {kind === 'C' ? ss.length - 1 : ss.length} hàng cũ lưu trữ, sao lưu trước ▸</summary>
        <ul className="m-0 mt-1 pl-5 list-disc">
          {kind === 'B' && <li>Tạo hàng mới <b>{name}</b>, thuộc tính {ls.join(' × ')}</li>}
          {kind !== 'C' && <li>{nk} loại mới{pl.some((r) => r.has) ? `, ${pl.filter((r) => r.has).length} hàng vào loại có sẵn (cộng tồn, vốn bình quân)` : ''}</li>}
          <li>Phiếu <b>GH-…</b> chuyển tồn {nst} (giữ vốn), như phiếu Rã hàng</li>
          <li>{nbar} mã vạch chuyển sang {kind === 'C' ? 'hàng giữ lại' : 'loại đích'}</li>
          <li>{kind === 'C' ? ss.length - 1 : ss.length} hàng cũ thành <b>Lưu trữ</b>, ghi "đã gộp vào {toName}"</li>
          <li>Chứng từ cũ <b>giữ nguyên</b>; hàng khách từng mua, giá nhập gần nhất nối theo hàng mới; ghim, ghi chú hàng × khách, Cần mua, khách hỏi đổi sang hàng mới</li>
          <li>Máy <b>sao lưu trước</b>, ghi nhật ký; hoàn tác được khi hàng đích chưa có giao dịch mới</li></ul></details>
    </div>}
    {pin && <PinModal chu msg="Gộp hàng (PIN Chủ, kể cả khi Chủ đang đăng nhập)" onClose={() => setPin(false)} onOk={(tk) => { setPin(false); run(() => go(tk)); }} />}
  </Modal>;

  /* giá lẻ một loại: nhiều hàng khác giá → chọn hàng lấy giá (mặc định nhiều tồn nhất); loại có sẵn → giá cũ → mới */
  function priceCell(r: PvRow) {
    if (!r.has && new Set(r.prices).size > 1) return <select className="fld !h-8 !w-auto max-w-[200px]" data-pick={r.k} aria-label={`Giá lẻ ${gName(r.k)}`} value={pickOf(ss, rows, r.k, pick)?.id}
      onChange={(e) => setPick({ ...pick, [r.k]: e.target.value })}>{r.srcs.map((id) => <option key={id} value={id}>{fmt(P(id)!.base)} · {P(id)!.name}</option>)}</select>;
    return <span className="num">{r.old != null && r.old !== r.price ? <>{fmt(r.old)} → </> : null}<b>{fmt(r.price)}</b></span>;
  }
}
function Rec({ ok, t }: { ok: boolean; t: string }) {
  return <><span className="[overflow-wrap:anywhere]">{t}</span><span className={`font-semibold whitespace-nowrap inline-flex items-center gap-1 ${ok ? 'text-success' : 'text-danger'}`} data-rec={ok ? 'ok' : 'lech'}>{ok ? <Check size={14} aria-hidden /> : <TriangleAlert size={14} aria-hidden />}{ok ? 'Khớp' : 'Lệch'}</span></>;
}

/* ---------- G2 Gợi ý sắp xếp (gop-hang.html mục 3; "đồng ý GH2-1…GH2-4"): không tự áp; Đồng ý mở popup Gộp điền sẵn, Bỏ qua máy chủ nhớ ---------- */
export type SugRes = { sug: Sug[]; skipped: number };
export function useSug(on: boolean) {
  const [r, setR] = useState<SugRes | null>(null);
  const load = async (body: { skip?: string; reset?: boolean } = {}) => {
    if (!on) return;
    if (MOCK) { if (body.skip) sugSkip.add(body.skip); if (body.reset) sugSkip.clear(); setR(mockSug(products)); return; }
    try { setR(await srvPost<SugRes>('catalog/merge/sug', body)); } catch { setR(null); }
  };
  useEffect(() => { void load(); }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  return [r, load] as const;
}
const KT: Record<Sug['t'], string> = { A: 'Gộp vào hàng nhiều loại', B: 'Thành hàng nhiều loại mới', C: 'Nghi trùng', ren: 'Chuẩn cách viết' };
const sTxt = (s: Sug) => s.t === 'A' ? `${s.names!.length} hàng lẻ giống "${s.tname}": ${s.names!.join(', ')}`
  : s.t === 'B' ? `${s.names!.length} hàng "${s.name}" chỉ khác ${s.label}: ${s.names!.join(', ')}`
  : s.t === 'C' ? `${s.names!.map((n) => `"${n}"`).join(' và ')} giống ${s.pct}%`
  : `${s.ren!.length} hàng viết lệch chuẩn (phi / D → Ø · 1,6 → 1.6 · khóa → khoá): đổi tên, không gộp`;
export function SugList({ r, onOk, onSkip, onReset }: { r: SugRes; onOk: (s: Sug) => void; onSkip: (s: Sug) => void; onReset: () => void }) {
  return <div className="border border-line rounded-lg p-2.5 flex flex-col" data-testid="sug">
    <p className="text-[12px] text-muted m-0 mb-1">Máy tìm trong danh mục, không tự áp. <b>Đồng ý</b> mở popup Gộp hàng đã điền sẵn để xem trước; <b>Bỏ qua</b> = máy nhớ, không hiện lại (nhóm có thêm hàng thì hiện lại).</p>
    {r.sug.map((s) => <div key={s.sig} data-sug={s.t} data-ids={s.ids.join(',')} className="flex flex-wrap items-center gap-1.5 border-t border-line py-1.5 text-[13px]">
      <span className="tag">{KT[s.t]}</span><span className="flex-[1_1_260px] min-w-0">{sTxt(s)}</span>
      <span className="flex gap-1.5 ml-auto"><button className="btn sm pri" data-act="ok" onClick={() => onOk(s)}>{s.t === 'ren' ? 'Xem đổi tên ›' : 'Đồng ý ›'}</button>
        <button className="btn sm" data-act="skip" onClick={() => onSkip(s)}>Bỏ qua</button></span></div>)}
    {!r.sug.length && <p className="text-[12.5px] text-muted m-0 border-t border-line pt-1.5" data-testid="sug-none">Không còn gợi ý nào.</p>}
    {r.skipped > 0 && <button className="btn sm ghost self-start mt-1" id="sug-reset" onClick={onReset}>Hiện lại {r.skipped} gợi ý đã bỏ qua</button>}
  </div>;
}
/* Chuẩn cách viết: xem trước cũ → mới, bỏ tick từng hàng; Lưu = đổi tên như sửa nhanh (nhật ký, hoàn tác) */
export function RenModal({ s, onClose, onSave }: { s: Sug; onClose: () => void; onSave: (rows: { id: string; old: string; new: string }[]) => void }) {
  const [off, setOff] = useState<Record<string, boolean>>({}), rows = s.ren!.filter((x) => P(x.id)), n = rows.filter((x) => !off[x.id]).length;
  return <Modal ce size="lg" title={`Chuẩn cách viết · ${rows.length} hàng`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="ren-ok" data-save disabled={!n} onClick={() => onSave(rows.filter((x) => !off[x.id]))}>Đổi tên {n} hàng<K>Ctrl+S</K></button></>}>
    <div className="overflow-auto max-h-[55vh] border border-line rounded-lg"><table className="w-full text-[13px]" data-testid="ren-t"><thead><tr className="text-left text-[11.5px] text-muted"><th className="px-2 py-1 w-8"></th><th className="px-2 py-1 font-medium">Tên cũ</th><th className="px-2 py-1 font-medium">→ Tên mới</th></tr></thead>
      <tbody>{rows.map((x) => <tr key={x.id} data-ren={x.id} className="border-t border-line"><td className="px-2 py-1"><input type="checkbox" aria-label={'Đổi tên ' + x.old} checked={!off[x.id]} onChange={(e) => setOff({ ...off, [x.id]: !e.target.checked })} /></td>
        <td className="px-2 py-1 text-muted">{x.old}</td><td className="px-2 py-1"><b>{x.new}</b></td></tr>)}</tbody></table></div>
    <p className="text-[11.5px] text-muted mt-1.5 mb-0">Chỉ đổi tên hàng, không gộp. Chứng từ cũ giữ tên lúc lập.</p>
  </Modal>;
}

/* ---------- G3 hỏi khi tạo hàng mới (gop-hang.html mục 4): khung dưới ô Tên ở POS › Hàng mới, Hàng hoá › Hàng mới ---------- */
export function useAsk(name: string) {
  const a = askLoai(name), [own, setOwn] = useState('');
  return { a: a && own !== a.p.id + '|' + a.k ? a : null, own: () => a && setOwn(a.p.id + '|' + a.k) };
}
export function AskLoai({ a, unit, mgr, onAdd, onUse, onOwn }: { a: NonNullable<ReturnType<typeof askLoai>>; unit?: string; mgr: boolean; onAdd: () => void; onUse: () => void; onOwn: () => void }) {
  const lb = vn(a.p, a.k), st = a.p.variants!.stock[a.k] ?? 0, u = a.p.saleUnit;
  return <div className="alert warn mt-1 !block text-[12.5px]" data-testid="nw-ask">
    {a.has ? <>Đã có loại <b>{lb}</b> của <b>{a.p.name}</b> (tồn {st}).</> : <>Thêm thành loại <b>{lb}</b> của <b>{a.p.name}</b>?{unit && unit.trim() && unit.trim() !== u ? <> Loại mới theo đơn vị <b>{u}</b> của hàng đó.</> : ''}</>}
    <span className="flex flex-wrap gap-1.5 mt-1">
      {a.has ? <button className="btn sm pri" id="nw-open" onClick={onUse}>Dùng loại có sẵn</button>
        : mgr ? <button className="btn sm pri" id="nw-add" onClick={onAdd}>Thêm thành loại</button> : <span className="text-muted self-center">Nhờ Chủ / Người nhà thêm loại.</span>}
      <button className="btn sm" id="nw-own" onClick={onOwn}>Vẫn tạo hàng riêng</button></span>
  </div>;
}
