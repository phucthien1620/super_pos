/* Gộp hàng G1 (DUYỆT WIREFRAME Gộp hàng, gop-hang.html mục 1; "đồng ý GH-1…GH-4"): popup Đích → Khớp → Xem trước → PIN Chủ.
   A vào hàng nhiều loại có sẵn · B thành hàng nhiều loại mới · C gộp trùng. Máy chủ kiểm lại + ghi (catalog/merge.py); bản dữ liệu giả gộp ngay trên danh mục mẫu. */
import { useEffect, useState } from 'react';
import { attrDefs, products } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { askLoai, attrOf, buildA, buildB, common, guess, mockMerge, mockSug, mockUndo, plan, sugSkip, type Iss, type Kind, type Sug } from '../lib/merge';
import { costOf, fmt } from '../lib/pricing';
import { srvPost, srvProducts } from '../lib/sync';
import type { Product } from '../lib/types';
import { vn } from '../lib/variant';
import { PinModal } from '../pos/Modals';
import { Combo } from '../ui/Combo';
import { Modal } from '../ui/Modal';

type Srv = { rows: { pid: string; issues: Iss[] }[]; ok: boolean };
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

/* pre: Gợi ý sắp xếp (G2) đã đồng ý → điền sẵn kiểu, đích, tên mới, thuộc tính, giá trị loại, hàng giữ lại */
export function MergeBox({ ids, onClose, onDone, mgr, pre }: { ids: string[]; onClose: () => void; onDone: (no: string, txt: string) => void; mgr: boolean; pre?: Sug }) {
  const sel = ids.map(P).filter((p): p is Product => !!p && p.st !== 'luu'), multi = sel.filter((p) => p.variants), lone = sel.filter((p) => !p.variants);
  const [kind, setKind] = useState<Kind>(pre && pre.t !== 'ren' ? pre.t : multi.length ? 'A' : 'B'), [step, setStep] = useState(1), [tgt, setTgt] = useState(pre?.tgt ?? multi[0]?.id ?? '');
  const [src, setSrc] = useState(lone.map((p) => p.id)), [keep, setKeep] = useState(pre?.keep ?? lone[0]?.id ?? '');
  const cm = common(lone.length ? lone : sel), [name, setName] = useState(pre?.name || cm.name), [label, setLabel] = useState(pre?.label || 'Mã');
  const [rows, setRows] = useState<Record<string, string>>({}), [take, setTake] = useState<Record<string, boolean>>({});
  const [srv, setSrv] = useState<Srv | null>(null), [busy, setBusy] = useState(false), [pin, setPin] = useState(false);
  const t = kind === 'A' ? P(tgt) ?? null : null, ss = src.map(P).filter((p): p is Product => !!p);
  /* HH-9C4: gộp B chọn thuộc tính dùng chung có sẵn → đoán giá trị từng hàng theo giá trị của thuộc tính đó (Tên / Thông số / Kích thước) */
  const ad = kind === 'B' ? attrOf(label) : undefined, adT = ad ? ({ variants: { attrs: [{ key: ad.key, label: ad.label, values: ad.values }] } } as unknown as Product) : null;
  /* máy đoán loại đích mỗi khi đổi kiểu / hàng đích (ô đã sửa tay giữ nguyên) */
  useEffect(() => {
    setRows((r) => Object.fromEntries(ss.map((p) => [p.id, r[p.id] && r[p.id + '#'] === kind + tgt + (ad?.key ?? '') ? r[p.id] : kind === 'A' && t ? guess(p, t).join('-') : kind === 'B' ? pre?.vals?.[p.id] || (adT && guess(p, adT)[0]) || cm.rest(p) : '']).concat(ss.map((p) => [p.id + '#', kind + tgt + (ad?.key ?? '')]))));
  }, [kind, tgt, src.join(), ad?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const pl = plan(kind, ss, t, rows, keep).map((r) => ({ ...r, iss: [...r.iss, ...(srv?.rows.find((x) => x.pid === r.pid)?.issues.filter((i) => i[0] === 'chặn' && !r.iss.some((y) => y[1] === i[1])) ?? [])] }));
  const stop = pl.some((r) => r.iss.some((i) => i[0] === 'chặn'));
  const dst = (add = false): Product | null => (kind === 'A' && t ? buildA(t, ss, rows, take) : kind === 'B' ? buildB(ss, name.trim(), label.trim() || 'Mã', rows, add) : null);
  const body = (add = false) => ({ kind, src, rows: Object.fromEntries(src.map((id) => [id, rows[id] ?? ''])), keep, product: dst(add) });
  const check = async () => { if (MOCK) { setSrv({ rows: [], ok: true }); return; } try { setSrv(await api.post<Srv>('catalog/merge/check', body())); } catch (e) { setSrv(null); throw e; } };
  const next = async () => {
    if (step === 1) {
      if (kind === 'A' && !t) throw new Error('Chọn hàng nhiều loại đích');
      if (kind === 'B' && !name.trim()) throw new Error('Gõ tên hàng mới');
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
  const at = t?.variants?.attrs ?? [], nk = new Set(pl.filter((r) => r.key && !r.has).map((r) => r.key)).size, nst = ss.reduce((a, p) => a + (kind === 'C' && p.id === keep ? 0 : p.stock), 0);
  const nbar = ss.reduce((a, p) => a + (kind === 'C' && p.id === keep ? 0 : (p.bars ?? []).filter((b) => b.src !== 'auto').length), 0), toName = kind === 'A' ? t?.name : kind === 'B' ? name : P(keep)?.name;
  const setK = (id: string, i: number, v: string) => { const ps = (rows[id] ?? '').split('-'); while (ps.length < at.length) ps.push(''); ps[i] = v.trim().replace(',', '.'); setRows({ ...rows, [id]: ps.join('-') }); setSrv(null); };
  return <Modal size="xl" title={`Gộp hàng · ${ss.length} hàng`} onClose={onClose}
    footer={<>{err && <span className="mr-auto text-[12.5px] text-danger" role="alert" data-testid="gop-err">{err}</span>}
      {step > 1 ? <button className="btn" id="g-back" onClick={() => { setStep(step - 1); setErr(''); }}>‹ Quay lại</button> : <button className="btn" onClick={onClose}>Huỷ</button>}
      {step < 3 ? <button className="btn pri" id="g-next" disabled={busy || (step === 2 && stop)} onClick={() => run(next)}>Tiếp ›</button>
        : <button className="btn pri" id="g-ok" disabled={busy || stop || !mgr} onClick={() => setPin(true)}>GỘP · PIN Chủ</button>}</>}>
    <div className="flex gap-1 mb-2 text-[12px]" data-testid="g-steps">{['1 · Đích', '2 · Khớp', '3 · Xem trước'].map((x, i) => <span key={x} className={`px-2 py-0.5 rounded-full border ${step === i + 1 ? 'sel-on' : 'border-line'}`}>{x}</span>)}</div>
    {step === 1 && <div className="flex flex-col gap-2.5" data-testid="g-s1" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && !e.ctrlKey) { e.preventDefault(); run(next); } }}>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kiểu gộp">{([['A', 'a', 'Vào hàng nhiều loại có sẵn'], ['B', 'b', 'Thành hàng nhiều loại mới'], ['C', 'c', 'Gộp trùng (giữ một hàng)']] as const).map(([k, h, n]) =>
        <button key={k} role="radio" aria-checked={kind === k} data-kind={k} data-k={h} className={`btn ${kind === k ? 'pri' : ''}`} onClick={() => { setKind(k); setSrv(null); }}>{k} · {n} · Alt+{h.toUpperCase()}</button>)}</div>
      {kind === 'A' && <div><label className="lbl" htmlFor="g-tgt">Hàng nhiều loại đích</label>
        <Combo id="g-tgt" label="Hàng nhiều loại đích" type="item" ph="Gõ tìm hàng nhiều loại" value={tgt} onPick={(v) => { setTgt(v); setSrv(null); }}
          items={() => products.filter((p) => p.variants && p.st !== 'luu').map((p) => ({ v: p.id, t: p.name, s: p.variants!.attrs.map((a) => a.label).join(' × ') + ` · ${Object.keys(p.variants!.price).length} loại` }))} /></div>}
      {kind === 'B' && <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-2"><div><label className="lbl" htmlFor="g-name">Tên hàng mới</label><input className="fld" id="g-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><label className="lbl" htmlFor="g-attr">Thuộc tính dùng chung (↑ ↓ Enter · gõ tên mới = tạo)</label>
          <Combo id="g-attr" label="Thuộc tính dùng chung" type="attr" create free ph="Gõ tìm thuộc tính: Màu, Đường kính…" value={label} onPick={(v) => { setLabel(v); setSrv(null); }}
            items={() => attrDefs.filter((d) => !d.arch).map((d) => ({ v: d.label, t: d.label, s: d.values.slice(0, 6).join(' · ') + (d.values.length > 6 ? ' …' : '') }))} />
          <span className="text-[11.5px] text-muted" data-testid="g-attr-st">{ad ? `Dùng chung có sẵn · ${ad.values.length} giá trị · giá trị đoán theo tên hàng` : label.trim() ? `Thuộc tính mới "${label.trim()}" (riêng hàng này)` : ''}</span></div></div>}
      {kind === 'C' && <fieldset className="flex flex-col gap-1"><legend className="lbl">Hàng giữ lại (tên, mã, giá lẻ của hàng này)</legend>
        {ss.map((p) => <label key={p.id} className="flex items-center gap-2 text-[13px]"><input type="radio" name="g-keep" value={p.id} checked={keep === p.id} onChange={() => setKeep(p.id)} />{p.name} · {fmt(p.base)}đ · tồn {p.stock}</label>)}</fieldset>}
      <p className="text-[12px] text-muted m-0">Hàng nguồn: {ss.map((p) => p.name).join(', ') || '—'}{multi.length > 1 ? ' · chỉ một hàng nhiều loại làm đích' : ''}</p>
    </div>}
    {step === 2 && <>
      <div className="overflow-auto max-h-[55vh] border border-line rounded-lg"><table className="stk w-max min-w-full text-[12.5px]" data-testid="g-match"><thead><tr className="text-left text-[11.5px] text-muted">
        <th className="px-2 py-1 font-medium">Hàng nguồn</th>{kind === 'A' && at.map((a) => <th key={a.key} className="px-2 py-1 font-medium">{a.label}</th>)}{kind === 'B' && <th className="px-2 py-1 font-medium">{label}</th>}
        <th className="px-2 py-1 font-medium">→ {kind === 'C' ? 'Vào' : 'Loại đích'}</th><th className="px-2 py-1 font-medium text-right">Tồn</th><th className="px-2 py-1 font-medium text-right">Giá lẻ</th>{mgr && <th className="px-2 py-1 font-medium text-right">Vốn</th>}<th className="px-2 py-1 font-medium">Mã vạch</th></tr></thead>
        <tbody>{pl.map((r) => { const p = P(r.pid)!, ps = r.key.split('-'), nb = (p.bars ?? []).filter((b) => b.src !== 'auto').length;
          return <tr key={r.pid} data-row={r.pid} className="border-t border-line align-top">
            <td className="px-2 py-1 min-w-[170px] max-w-[260px]"><b>{p.name}</b>{(r.neu.length > 0 || r.iss.length > 0) && <span className="flex flex-wrap gap-1 mt-0.5">
              {r.neu.map((v) => <span key={v} className="tag !h-auto !py-0 whitespace-normal" data-neu>+ giá trị mới {v}</span>)}
              {r.iss.map((i) => <span key={i[1]} className={`tag !h-auto !py-0 whitespace-normal ${i[0] === 'chặn' ? 'border-danger text-danger' : ''}`} data-iss={i[0]}>{i[0] === 'chặn' ? 'Chặn: ' : '⚠ '}{i[1]}</span>)}</span>}</td>
            {kind === 'A' && at.map((a, i) => <td key={a.key} className="px-2 py-1"><input className="fld !h-8 !w-20" data-f={i} aria-label={`${a.label} ${p.name}`} list={'gl' + i} defaultValue={ps[i] ?? ''} key={r.key}
              onBlur={(e) => { if (e.target.value !== (ps[i] ?? '')) setK(r.pid, i, e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></td>)}
            {kind === 'B' && <td className="px-2 py-1"><input className="fld !h-8 !w-28" data-f="b" list={ad ? 'glb' : undefined} aria-label={`${label} ${p.name}`} defaultValue={r.key} key={r.key} onBlur={(e) => { if (e.target.value.trim() !== r.key) { setRows({ ...rows, [r.pid]: e.target.value.trim() }); setSrv(null); } }} /></td>}
            <td className="px-2 py-1 whitespace-nowrap">{kind === 'C' ? (r.pid === keep ? <b>giữ lại</b> : P(keep)?.name) : kind === 'A' && t && r.key && !r.iss.some((i) => i[1] === 'chưa đủ giá trị loại') ? <>{vn(t, r.key)} <span className="tag !h-4 !px-1 !text-[10px]">{r.has ? `có sẵn · tồn ${r.hasSt}` : 'loại mới'}</span></> : kind === 'B' && r.key ? `${label} ${r.key}` : '—'}</td>
            <td className="px-2 py-1 text-right num">+{p.stock}{r.f && r.f !== 1 ? ` × ${r.f}` : ''}</td>
            <td className="px-2 py-1 text-right">{r.has ? <select className="fld !h-8 !w-auto" data-price={r.pid} value={take[r.pid] ? 'src' : 'tgt'} onChange={(e) => setTake({ ...take, [r.pid]: e.target.value === 'src' })}>
              <option value="tgt">giữ {fmt(t!.variants!.price[r.key])} (đích)</option><option value="src">lấy {fmt(p.base)} (nguồn)</option></select> : <span className="num">{fmt(kind === 'C' ? P(keep)!.base : p.base)}</span>}</td>
            {mgr && <td className="px-2 py-1 text-right num">{fmt(costOf(p, null))}{r.has && <span className="text-[10.5px] text-muted"> → BQ</span>}</td>}
            <td className="px-2 py-1 text-[11.5px] num">{nb ? `${nb} mã → chuyển` : '—'}</td></tr>; })}</tbody></table></div>
      {kind === 'A' && at.map((a, i) => <datalist key={a.key} id={'gl' + i}>{a.values.map((v) => <option key={v} value={v} />)}</datalist>)}
      {ad && <datalist id="glb">{ad.values.map((v) => <option key={v} value={v} />)}</datalist>}
      <p className="text-[11.5px] text-muted mt-1.5 mb-0">Máy đoán giá trị loại từ Tên / Thông số / Kích thước; sửa ô nếu sai. Giá trị chưa có (+ giá trị mới) được thêm vào thuộc tính khi gộp. Vốn: bình quân theo tồn khi loại đích đã có tồn.</p>
      {stop && <div className="alert warn mt-1.5 text-[12.5px] flex flex-wrap items-center gap-2" data-testid="g-stop">Còn dòng bị chặn: sửa ô, hoặc
        <button className="btn sm" id="g-drop" onClick={() => { const bad = pl.filter((r) => r.iss.some((i) => i[0] === 'chặn')).map((r) => r.pid); setSrc(src.filter((x) => !bad.includes(x))); setSrv(null); }}>Bỏ các hàng bị chặn</button>, hoặc xử lý chứng từ đang mở trước.</div>}
    </>}
    {step === 3 && <div className="border border-dashed border-line rounded-lg p-2.5 text-[13px]" data-testid="g-will"><b>Sẽ làm (một lần, trong một giao dịch):</b>
      <ul className="m-0 mt-1 pl-5 list-disc">
        {kind === 'B' && <li>Tạo hàng mới <b>{name}</b>, thuộc tính {label}</li>}
        {kind !== 'C' && <li>{nk} loại mới{pl.some((r) => r.has) ? `, ${pl.filter((r) => r.has).length} hàng vào loại có sẵn (cộng tồn, vốn bình quân)` : ''}</li>}
        <li>Phiếu <b>GH-…</b> chuyển tồn {nst} (giữ vốn), như phiếu Rã hàng</li>
        <li>{nbar} mã vạch chuyển sang {kind === 'C' ? 'hàng giữ lại' : 'loại đích'}</li>
        <li>{kind === 'C' ? ss.length - 1 : ss.length} hàng cũ thành <b>Lưu trữ</b>, ghi "đã gộp vào {toName}"</li>
        <li>Chứng từ cũ <b>giữ nguyên</b>; hàng khách từng mua, giá nhập gần nhất nối theo hàng mới; ghim, ghi chú hàng × khách, Cần mua, khách hỏi đổi sang hàng mới</li>
        <li>Máy <b>sao lưu trước</b>, ghi nhật ký; hoàn tác được khi hàng đích chưa có giao dịch mới</li></ul></div>}
    {pin && <PinModal chu msg="Gộp hàng (PIN Chủ, kể cả khi Chủ đang đăng nhập)" onClose={() => setPin(false)} onOk={(tk) => { setPin(false); run(() => go(tk)); }} />}
  </Modal>;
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
  return <Modal size="lg" title={`Chuẩn cách viết · ${rows.length} hàng`} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="ren-ok" data-save disabled={!n} onClick={() => onSave(rows.filter((x) => !off[x.id]))}>Đổi tên {n} hàng · Ctrl+S</button></>}>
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
