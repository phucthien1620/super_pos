/* KM-1 đợt 2 ("đồng ý" 2026-11-30, wireframe km-1.html W5 / W6): Bộ KM — danh sách (đang chạy · sắp chạy · hết hạn · tắt) + hộp tạo / sửa
   (tên, thời hạn, mua từ N, mỗi N tặng M | một lần, ưu đãi: tặng hàng / chọn 1 trong / giảm hàng mua, tự áp, gắn hàng / cả nhóm, bật).
   pick: màn Hàng hoá đã chọn nhiều hàng → Gắn / Bỏ các hàng đó vào bộ. Lưu cả danh sách (cài đặt kmSets, máy chủ kiểm, Chủ / Người nhà). */
import { sure } from '../ui/Sure';
import { Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { bumpCat, byId, kmSets, products } from '../data/mock';
import { api, ApiErr, MOCK } from '../lib/api';
import { catItems } from '../lib/items';
import { setLines, setTxt } from '../lib/kmset';
import { offIso } from '../lib/pur';
import { fmt, stockOf, suOf } from '../lib/pricing';
import type { KmSet, Product } from '../lib/types';
import { norm } from '../lib/search';
import { fullName } from '../lib/variant';
import { Combo, type CItem } from '../ui/Combo';
import { NumInput } from '../ui/NumInput';
import { Modal } from '../ui/Modal';

type St = 'run' | 'soon' | 'end' | 'off';
const ST: [St, string][] = [['run', 'Đang chạy'], ['soon', 'Sắp chạy'], ['end', 'Hết hạn'], ['off', 'Tắt']];
export const stOf = (s: KmSet, d = offIso(0)): St => (!s.on ? 'off' : s.to && s.to < d ? 'end' : s.from && s.from > d ? 'soon' : 'run');
const dmy = (x: string) => (x ? `${x.slice(8, 10)}/${x.slice(5, 7)}` : '…');
const skuItems = (): CItem[] => products.filter((p) => p.st !== 'luu' && !p.svc).flatMap((p) => (p.variants ? Object.keys(p.variants.price) : ['']).map((k) => ({ v: p.id + '|' + k, t: fullName({ pid: p.id, vid: k || null }), s: p.code })));
const prodItems = (): CItem[] => products.filter((p) => p.st !== 'luu' && !p.svc).map((p) => ({ v: p.id, t: p.name, s: p.code }));
const blank = (): KmSet => ({ id: 'k' + Date.now().toString(36), n: '', on: true, auto: true, from: offIso(0), to: '', min: 1, per: 'moi', gifts: [], giam: null, pids: [] });

export function KmSetModal({ onClose, toast, pick, onTem }: { onClose: () => void; toast: (t: string) => void; pick?: string[]; onTem?: (pids: string[]) => void /* TKM-1 In tem KM */ }) {
  const [f, setF] = useState<St | ''>(pick ? '' : 'run'), [ed, setEd] = useState<KmSet | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [, bump] = useState(0);
  const save = async (next: KmSet[], done: string) => {
    setBusy(true); setErr('');
    try {
      const v = MOCK ? next : await api.put<KmSet[]>('catalog/settings/kmSets', next);
      kmSets.splice(0, kmSets.length, ...v); bumpCat(); toast(done); setEd(null); bump((x) => x + 1);
    } catch (e) { setErr('Chưa lưu được: ' + (e instanceof ApiErr ? e.message : String(e))); } finally { setBusy(false); }
  };
  if (ed) return <SetEdit s={ed} busy={busy} err={err} onBack={() => { setEd(null); setErr(''); }}
    onSave={(s) => void save(kmSets.some((x) => x.id === s.id) ? kmSets.map((x) => (x.id === s.id ? s : x)) : [...kmSets, s], `Đã lưu bộ KM "${s.n}"`)}
    onDel={kmSets.some((x) => x.id === ed.id) ? () => void save(kmSets.filter((x) => x.id !== ed.id), `Đã xoá bộ KM "${ed.n}"`) : undefined} />;
  const rows = kmSets.filter((s) => !f || stOf(s) === f), cnt = (k: St) => kmSets.filter((s) => stOf(s) === k).length;
  const attach = (s: KmSet, on: boolean) => void save(kmSets.map((x) => (x.id !== s.id ? x : { ...x, pids: on ? [...new Set([...x.pids, ...pick!])] : x.pids.filter((p) => !pick!.includes(p)) })),
    `${on ? 'Đã gắn' : 'Đã bỏ'} ${pick!.length} hàng ${on ? 'vào' : 'khỏi'} bộ "${s.n}"`);
  return <Modal fit size="lg" title={pick ? `Gắn bộ KM cho ${pick.length} hàng đã chọn` : 'Bộ KM'} onClose={onClose} footer={pick && <button className="btn" onClick={onClose}>Đóng</button>}>
    <div className="flex flex-col gap-2 text-[13px]" data-testid="kms">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc trạng thái">
        <button className={`btn sm max-sm:min-h-11 ${!f ? 'pri' : ''}`} aria-pressed={!f} onClick={() => setF('')}>Tất cả · {kmSets.length}</button>
        {ST.map(([k, t]) => <button key={k} className={`btn sm max-sm:min-h-11 ${f === k ? 'pri' : ''}`} aria-pressed={f === k} data-kst={k} onClick={() => setF(k)}>{t} · {cnt(k)}</button>)}
        <span className="flex-1" /><button className="btn sm pri max-sm:min-h-11" data-testid="kms-new" onClick={() => setEd({ ...blank(), pids: pick ? [...pick] : [] })}><Plus />{pick ? `Tạo bộ KM cho ${pick.length} hàng` : 'Bộ KM'}</button>{/* HHO-2 B: gắn bộ KM khi chưa có bộ nào không còn là ngõ cụt */}</div>
      {err && <p className="m-0 text-danger font-semibold" role="alert">{err}</p>}
      <div className="overflow-x-auto min-w-0"><table className="w-full min-w-[480px] text-[12.5px]"><thead><tr className="text-left text-muted border-b border-line">
        <th className="py-1 px-1 font-medium">Tên</th><th className="px-1 font-medium">Ưu đãi</th><th className="px-1 font-medium">Thời hạn</th><th className="px-1 font-medium text-right">Hàng gắn</th><th className="px-1 font-medium">Trạng thái</th>{pick && <th />}</tr></thead>
        <tbody>{rows.map((s) => { const has = pick?.filter((p) => s.pids.includes(p)).length ?? 0; return <tr key={s.id} className="border-b border-line align-top" data-kms={s.id}>
          <td className="py-1 px-1">{pick ? <b>{s.n}</b> : <button className="text-left font-semibold underline-offset-2 hover:underline cursor-pointer min-h-8 max-sm:min-h-11" onClick={() => setEd(structuredClone(s))}>{s.n}</button>}</td>
          <td className="px-1 [overflow-wrap:anywhere] whitespace-pre-line" data-testid="kms-of">{setLines(s).join('\n')}</td><td className="px-1 whitespace-nowrap">{s.from || s.to ? `${dmy(s.from)}–${dmy(s.to)}` : 'không hạn'}</td>
          <td className="px-1 text-right num">{s.pids.length}</td><td className="px-1">{ST.find(([k]) => k === stOf(s))![1]}{!pick && onTem && stOf(s) === 'run' && s.pids.length > 0 && <button className="btn sm ml-1 max-sm:min-h-11 whitespace-nowrap" data-kmtem={s.id} title="Mở In tem với mọi hàng của bộ: Tem kệ, In KM bật" onClick={() => onTem(s.pids)}>In tem KM</button>}</td>
          {pick && <td className="px-1 whitespace-nowrap"><button className="btn sm max-sm:min-h-11" disabled={busy || has === pick.length} data-kmon={s.id} onClick={() => attach(s, true)}>Gắn</button>{' '}
            <button className="btn sm max-sm:min-h-11" disabled={busy || !has} data-kmoff={s.id} onClick={() => attach(s, false)}>Bỏ ({has})</button></td>}</tr>; })}</tbody></table>
        {!rows.length && <p className="text-muted m-0 py-2">Chưa có bộ KM{f ? ' ở trạng thái này' : ''}.</p>}</div>
      <p className="m-0 text-[11.5px] text-muted">Bộ đang chạy (bật + trong hạn) mới áp ở POS. Hết hạn tự thôi áp; bill cũ giữ nguyên. Sửa bộ không đổi bill cũ.</p>
    </div></Modal>;
}

/* KMX-1 ("đồng ý" 2026-12-02, wireframe kmx-1.html W1–W2): 4 khối Bộ → Hàng áp dụng → Điều kiện & ưu đãi → Xem trước · lỗi ngay dưới ô · "Danh sách (n)…" xem hết hàng áp dụng */
const addD = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const eom = (iso: string) => { const d = new Date(iso + 'T00:00:00'); return addD(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - 1); };
const Sw = ({ on, set, label, id }: { on: boolean; set: (v: boolean) => void; label: string; id: string }) => (
  <button type="button" role="switch" aria-checked={on} id={id} className="inline-flex items-center gap-2 min-h-9 max-sm:min-h-11 cursor-pointer rounded-md focus-visible:outline-3 focus-visible:outline-[var(--focus)]" onClick={() => set(!on)}>
    <span className={`relative w-9 h-5 rounded-full transition-colors ${on ? 'bg-primary' : 'bg-line'}`} aria-hidden="true"><span className={`absolute top-0.5 size-4 rounded-full bg-surface shadow transition-[left] ${on ? 'left-[18px]' : 'left-0.5'}`} /></span>{label}</button>);
const H = ({ n, t, children, id }: { n: number; t: React.ReactNode; children: React.ReactNode; id?: string }) => (
  <section className="flex flex-col gap-2 border-t border-line pt-2.5" aria-labelledby={id} data-ksec={n}><h3 className="m-0 text-[13.5px] font-semibold" id={id}>{n} · {t}</h3>{children}</section>);
const Err = ({ t }: { t?: string }) => (t ? <p className="m-0 text-danger text-[12px] font-semibold" role="alert" data-testid="kms-err">{t}</p> : null);

function SetEdit({ s: s0, busy, err, onBack, onSave, onDel }: { s: KmSet; busy: boolean; err: string; onBack: () => void; onSave: (s: KmSet) => void; onDel?: () => void }) {
  const [s, setS] = useState(s0), [me, setMe] = useState<{ f: string; t: string } | null>(null), [pq, setPq] = useState(''), [lst, setLst] = useState(false);
  const up = (f: (x: KmSet) => void) => { setS((x) => { const y = structuredClone(x); f(y); return y; }); setMe(null); };
  const opt = (v: string) => { const [pid, k] = v.split('|'), vid = k || null; return { pid, vid, unit: suOf(byId(pid), vid), q: 1 }; };
  const ok = () => {
    const e = !s.n.trim() ? { f: 'n', t: 'Gõ tên bộ' } : s.from && s.to && s.from > s.to ? { f: 'd', t: 'Từ ngày phải trước đến ngày' } : !s.gifts.length && !s.giam ? { f: 'of', t: 'Thêm ít nhất một ưu đãi' }
      : s.giam && !(s.giam.x > 0) ? { f: 'of', t: 'Gõ mức giảm' } : s.gifts.some((g) => g.opts.some((o) => !o.pid)) ? { f: 'of', t: 'Chọn hàng tặng (hoặc bỏ lựa chọn trống)' } : null;
    if (e) { setMe(e); document.getElementById(e.f === 'n' ? 'kms-n' : e.f === 'd' ? 'kms-to' : 'kms-of')?.focus(); return; } onSave({ ...s, n: s.n.trim() });
  };
  const nm = (p: string) => { try { return byId(p).name; } catch { return p; } };
  const shown = pq.trim() ? s.pids.filter((p) => norm(nm(p)).includes(norm(pq.trim()))) : s.pids;
  const pv = setLines({ ...s, gifts: s.gifts.map((g) => ({ ...g, opts: g.opts.filter((o) => o.pid) })).filter((g) => g.opts.length) }).map((x) => x.replace(/^[•\s]+/, ''));
  const fd = s.from || offIso(0), lbl = 'w-24 max-sm:w-full text-muted flex-none text-[12.5px]';
  return <Modal ce size="lg" title={s0.n ? `Sửa bộ: ${s0.n}` : 'Bộ KM mới'} onClose={onBack} footer={<>
    {onDel && <button className="btn mr-auto max-sm:min-h-11" disabled={busy} onClick={onDel}><Trash2 />Xoá bộ</button>}
    {me && <span className="text-danger text-[12px] font-semibold max-sm:basis-full">{me.t}</span>}
    <button className="btn max-sm:min-h-11" onClick={onBack}>Quay lại</button><button className="btn pri max-sm:min-h-11" disabled={busy} data-testid="kms-save" onClick={ok}>Lưu</button></>}>
    <div className="flex flex-col gap-1 text-[13px]" data-testid="kms-ed">
      <H n={1} t="Bộ KM" id="ks-1">
        <label className="flex flex-wrap items-center gap-2"><span className={lbl}>Tên *</span><input id="kms-n" className="fld flex-1 min-w-0" maxLength={60} value={s.n} aria-invalid={me?.f === 'n'} onChange={(e) => up((x) => { x.n = e.target.value; })} /></label>
        {me?.f === 'n' && <Err t={me.t} />}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><span className={lbl}>Trạng thái</span><Sw id="kms-on" on={s.on} set={(v) => up((x) => { x.on = v; })} label="Bật" /><Sw id="kms-auto" on={s.auto} set={(v) => up((x) => { x.auto = v; })} label="Tự áp khi bỏ vào giỏ" /></div>
        <div className="flex flex-wrap items-center gap-2"><span className={lbl}>Thời hạn</span>
          <input type="date" className="fld !w-40 max-sm:!w-full" aria-label="Từ ngày" value={s.from} onChange={(e) => up((x) => { x.from = e.target.value; })} /><span aria-hidden>→</span>
          <input type="date" id="kms-to" className="fld !w-40 max-sm:!w-full" aria-label="Đến ngày" aria-invalid={me?.f === 'd'} value={s.to} onChange={(e) => up((x) => { x.to = e.target.value; })} />
          <span className="flex flex-wrap gap-1" role="group" aria-label="Chọn nhanh thời hạn">{([['7 ngày', addD(fd, 6)], ['30 ngày', addD(fd, 29)], ['Hết tháng', eom(fd)], ['Không hạn', '']] as const).map(([t, v]) =>
            <button key={t} type="button" className={`btn sm max-sm:min-h-11 ${s.to === v ? 'pri' : ''}`} aria-pressed={s.to === v} data-kto={t} onClick={() => up((x) => { x.from ||= fd; x.to = v; })}>{t}</button>)}</span></div>
        {me?.f === 'd' && <Err t={me.t} />}
      </H>
      <H n={2} t={<>Hàng áp dụng (<span data-testid="kms-pn">{s.pids.length}</span>)</>} id="ks-2">
        <div className="flex flex-wrap gap-2">
          <span className="flex-1 min-w-[180px]"><Combo id="kms-p" label="Thêm hàng" ph="+ Thêm hàng: gõ tìm" value="" items={() => { const has = new Set(s.pids); return prodItems().map((x) => (has.has(x.v) ? { ...x, s: 'đã có trong DS' + (x.s ? ' · ' + x.s : '') } : x)); }} onPick={(v) => up((x) => { x.pids = [...new Set([...x.pids, v])]; })} /> {/* người dùng 2026-12-01: gợi ý báo hàng đã có */}</span>
          <span className="flex-1 min-w-[160px]"><Combo id="kms-c" label="Thêm cả nhóm" ph="+ Cả nhóm: gõ tìm" value="" items={catItems} onPick={(c) => up((x) => { x.pids = [...new Set([...x.pids, ...products.filter((p) => p.cat === c && p.st !== 'luu' && !p.svc).map((p) => p.id)])]; })} /></span></div>
        {s.pids.length > 0 && <div className="flex flex-wrap items-center gap-1.5">
          {s.pids.length > 30 && <input className="fld flex-1 min-w-[150px]" id="kms-pq" placeholder={`Lọc trong ${s.pids.length} hàng`} aria-label="Lọc hàng đã gắn" value={pq} onChange={(e) => setPq(e.target.value)} />}
          <button type="button" className="btn sm pri max-sm:min-h-11" data-testid="kms-list" aria-haspopup="dialog" onClick={() => setLst(true)}>Danh sách ({s.pids.length})…</button>
          <button type="button" className="btn sm max-sm:min-h-11" data-testid="kms-clr" onClick={() => void sure(`Bỏ cả ${s.pids.length} hàng khỏi bộ?`, { d: 'Chỉ ghi khi bấm Lưu bộ.', ok: 'Bỏ hết', bad: true }).then((y) => { if (y) up((x) => { x.pids = []; }); })}>Bỏ hết…</button></div>}
        <div className="flex flex-wrap gap-1 max-h-[120px] overflow-auto rounded-lg border border-line p-1.5 empty:hidden" data-testid="kms-chips">
          {shown.slice(0, 200).map((p) => <span key={p} className="tag max-w-full"><span className="truncate">{nm(p)}</span><button type="button" className="cursor-pointer grid place-items-center size-6 touch-44" aria-label={'Bỏ ' + nm(p)} onClick={() => up((x) => { x.pids = x.pids.filter((y) => y !== p); })}><X size={12} /></button></span>)}
          {shown.length > 200 && <button type="button" className="tag cursor-pointer" onClick={() => setLst(true)}>+{shown.length - 200} · mở Danh sách</button>}</div>
        {!s.pids.length && <p className="m-0 text-[12px] text-muted">Chưa gắn hàng nào: bộ chưa áp cho hàng nào ở POS.</p>}
      </H>
      <H n={3} t="Điều kiện & ưu đãi" id="ks-3">
        <div className="flex flex-wrap items-center gap-1.5">Khi mua từ
          <NumInput id="kms-min" className="fld !w-20 text-right num" aria-label="Mua từ" value={s.min} live={(v) => up((x) => { x.min = Math.max(1, Math.round(v || 1)); })} onCommit={(v) => up((x) => { x.min = Math.max(1, Math.round(v || 1)); })} />
          <span data-testid="kms-u">{((us) => (us.length === 1 ? us[0] : us.length ? '(đơn vị chính mỗi hàng)' : '(đơn vị chính)'))([...new Set(s.pids.map((id) => { try { return byId(id).units[0].n; } catch { return ''; } }).filter(Boolean))])}</span>·
          <span role="group" aria-label="Cách tặng" className="flex flex-wrap gap-1">{([['moi', `mỗi ${s.min} tặng`], ['lan', 'một lần / bill']] as const).map(([k, t]) =>
            <button key={k} type="button" className={`btn sm max-sm:min-h-11 ${s.per === k ? 'pri' : ''}`} aria-pressed={s.per === k} data-kper={k} onClick={() => up((x) => { x.per = k; })}>{t}</button>)}</span></div>
        <div className="flex flex-col gap-1.5" id="kms-of" tabIndex={-1}>
          {s.gifts.map((g, gi) => <div key={gi} className="flex flex-col gap-1 rounded-lg border border-line p-2" data-kgift={gi}>
            <div className="flex flex-wrap items-center gap-1.5"><b className="flex-1">{g.opts.length > 1 ? 'Chọn 1 trong' : 'Tặng'}</b>
              <button type="button" className="btn sm ghost max-sm:min-h-11" aria-label="Xoá ưu đãi tặng này" onClick={() => up((x) => { x.gifts.splice(gi, 1); })}><Trash2 />Xoá</button></div>
            {g.opts.map((o, oi) => <div key={oi} className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="flex-1 min-w-[180px]">{o.pid ? <b className="[overflow-wrap:anywhere]">{fullName(o)} <span className="font-normal text-muted">({o.unit})</span></b>
                : <Combo id={`kg-${gi}-${oi}`} label="Hàng tặng" type="sku" ph="Gõ tìm hàng tặng" value="" items={skuItems} onPick={(v) => up((x) => { x.gifts[gi].opts[oi] = opt(v); })} />}</span>
              <label className="flex items-center gap-1">× <NumInput className="fld !w-20 text-right num" aria-label="SL tặng" value={o.q} live={(v) => up((x) => { x.gifts[gi].opts[oi].q = v || 0; })} onCommit={(v) => up((x) => { x.gifts[gi].opts[oi].q = v || 0; })} /></label>
              <button type="button" className="btn sm ghost ib max-sm:min-h-11" aria-label="Bỏ lựa chọn này" onClick={() => up((x) => { x.gifts[gi].opts.splice(oi, 1); if (!x.gifts[gi].opts.length) x.gifts.splice(gi, 1); })}><X /></button></div>)}
            <button type="button" className="btn sm self-start max-sm:min-h-11" data-kalt={gi} onClick={() => up((x) => { x.gifts[gi].opts.push({ pid: '', vid: null, unit: '', q: 1 }); })}><Plus />Lựa chọn khác (chọn 1 trong)</button></div>)}
          {s.giam && <div className="flex flex-col gap-1 rounded-lg border border-line p-2" data-kgiam><div className="flex flex-wrap items-center gap-1.5"><b className="flex-1">Giảm hàng mua</b>
            <button type="button" className="btn sm ghost max-sm:min-h-11" aria-label="Bỏ giảm" onClick={() => up((x) => { x.giam = null; })}><Trash2 />Xoá</button></div>
            <div className="flex flex-wrap items-center gap-1.5">{s.min > 1 ? `từ ${s.min} · ` : ''}giảm
              <NumInput money={s.giam.k === 'vnd'} className="fld !w-28 text-right num" aria-label="Mức giảm" value={s.giam.x || null} live={(v) => up((x) => { x.giam!.x = v || 0; })} onCommit={(v) => up((x) => { x.giam!.x = v || 0; })} />
              <select className="fld !w-auto" aria-label="Kiểu giảm" value={s.giam.k} onChange={(e) => up((x) => { x.giam!.k = e.target.value as 'vnd' | 'pct'; })}><option value="pct">%</option><option value="vnd">đ / dòng</option></select></div></div>}
          {me?.f === 'of' && <Err t={me.t} />}
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className="btn sm max-sm:min-h-11" data-testid="kms-gift" disabled={s.gifts.length >= 5} onClick={() => up((x) => { x.gifts.push({ opts: [{ pid: '', vid: null, unit: '', q: 1 }] }); })}><Plus />Tặng hàng</button>
            {!s.giam && <button type="button" className="btn sm max-sm:min-h-11" data-testid="kms-giam" onClick={() => up((x) => { x.giam = { k: 'pct', x: 0 }; })}><Plus />Giảm giá hàng mua</button>}</div></div>
      </H>
      <H n={4} t="Xem trước" id="ks-4">
        <div className="rounded-lg border-2 border-dashed border-line bg-surface-2 p-2 text-[12.5px]" role="status" data-testid="kms-pv">
          {pv.length ? <><span className="text-muted">POS / tem sẽ ghi:</span>{pv.map((t, i) => <div key={i} className="font-semibold whitespace-pre-wrap [overflow-wrap:anywhere]">{t}</div>)}{s.to && <div className="text-muted">đến {s.to.slice(8, 10)}/{s.to.slice(5, 7)}/{s.to.slice(0, 4)}</div>}</>
            : <span className="text-muted">Chưa có ưu đãi.</span>}{!s.on && <div className="text-muted">Bộ đang tắt: chưa áp ở POS.</div>}</div>
      </H>
      {err && <p className="m-0 text-danger font-semibold" role="alert">{err}</p>}
    </div>
    {lst && <PidList s={s} onClose={() => setLst(false)} onDrop={(ids) => up((x) => { x.pids = x.pids.filter((p) => !ids.includes(p)); })} />}
  </Modal>;
}

/* KMX-1 W2: xem hết hàng áp dụng — lọc chữ / nhóm · tồn · giá lẻ · tick bỏ nhiều · vẽ dần (200 dòng / lần) */
function PidList({ s, onClose, onDrop }: { s: KmSet; onClose: () => void; onDrop: (ids: string[]) => void }) {
  const [q, setQ] = useState(''), [cat, setCat] = useState(''), [tk, setTk] = useState<Set<string>>(new Set()), [lim, setLim] = useState(200);
  const cn = new Map(catItems().map((c) => [c.v, c.t]));
  const rows = s.pids.flatMap((id) => { try { const p = byId(id); return [p]; } catch { return []; } }).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const cs = [...new Set(rows.map((p) => p.cat))];
  const vis = rows.filter((p) => (!cat || p.cat === cat) && (!q.trim() || norm(`${p.name} ${p.code} ${cn.get(p.cat) ?? ''}`).includes(norm(q.trim()))));
  const st = (p: Product) => (p.variants ? Object.values(p.variants.stock).reduce((a, b) => a + b, 0) : stockOf(p, null));
  const allOn = vis.length > 0 && vis.every((p) => tk.has(p.id));
  return <Modal size="lg" title={`Hàng áp dụng · ${s.n || 'bộ mới'} · ${rows.length} hàng`} onClose={onClose} footer={<>
    <span className="mr-auto text-[12.5px]" data-testid="kl-n">Đã chọn {tk.size} hàng</span>
    <button type="button" className="btn max-sm:min-h-11" data-testid="kl-drop" disabled={!tk.size} onClick={() => { onDrop([...tk]); setTk(new Set()); }}>Bỏ {tk.size || ''} hàng khỏi bộ</button>
    <button type="button" className="btn pri max-sm:min-h-11" onClick={onClose}>Xong</button></>}>
    <div className="flex flex-col gap-2 text-[12.5px]" data-testid="kms-ls">
      <div className="flex flex-wrap gap-1.5"><input className="fld flex-1 min-w-[160px]" id="kl-q" autoFocus placeholder="Lọc: tên, mã, nhóm" aria-label="Lọc danh sách" value={q} onChange={(e) => { setQ(e.target.value); setLim(200); }} />
        <select className="fld !w-auto max-w-full" aria-label="Lọc nhóm" value={cat} onChange={(e) => { setCat(e.target.value); setLim(200); }}><option value="">Mọi nhóm ({cs.length})</option>{cs.map((c) => <option key={c} value={c}>{cn.get(c) ?? c} ({rows.filter((p) => p.cat === c).length})</option>)}</select></div>
      <div className="overflow-x-auto min-w-0"><table className="w-full min-w-[460px]"><thead><tr className="text-left text-muted border-b border-line">
        <th className="py-1 px-1 w-8"><input type="checkbox" className="size-5" aria-label="Chọn hết dòng đang hiện" checked={allOn} onChange={(e) => { const n = new Set(tk); vis.forEach((p) => (e.target.checked ? n.add(p.id) : n.delete(p.id))); setTk(n); }} /></th>
        <th className="px-1 font-medium">Hàng</th><th className="px-1 font-medium">Mã</th><th className="px-1 font-medium">Nhóm</th><th className="px-1 font-medium text-right">Tồn</th><th className="px-1 font-medium text-right">Giá lẻ</th></tr></thead>
        <tbody>{vis.slice(0, lim).map((p) => { const t = st(p); return <tr key={p.id} className="border-b border-line" data-kl={p.id}>
          <td className="py-1 px-1"><input type="checkbox" className="size-5" aria-label={'Chọn ' + p.name} checked={tk.has(p.id)} onChange={(e) => { const n = new Set(tk); if (e.target.checked) n.add(p.id); else n.delete(p.id); setTk(n); }} /></td>
          <td className="px-1 [overflow-wrap:anywhere]">{p.name}</td><td className="px-1 num">{p.code}</td><td className="px-1">{cn.get(p.cat) ?? p.cat}</td>
          <td className="px-1 text-right num">{t}{t <= 0 && <span className="tag ml-1">hết</span>}</td><td className="px-1 text-right num">{p.variants ? 'nhiều loại' : p.base ? fmt(p.base) : '—'}</td></tr>; })}</tbody></table>
        {vis.length > lim && <button type="button" className="btn ghost w-full mt-1" onClick={() => setLim(lim + 200)}>Xem thêm · còn {vis.length - lim} hàng</button>}
        {!vis.length && <p className="text-muted m-0 py-2">Không hàng nào khớp.</p>}</div>
    </div></Modal>;
}

/* W6 hộp sửa hàng: khối "Bộ KM" — chip bộ đang gắn (×) + gắn bộ chưa hết hạn; lưu ngay (không chờ nút Lưu hàng) */
export function KmOfItem({ pid, toast }: { pid: string; toast: (t: string) => void }) {
  const [, bump] = useState(0), [busy, setBusy] = useState(false), mine = kmSets.filter((s) => s.pids.includes(pid));
  const put = async (id: string, on: boolean) => {
    const next = kmSets.map((s) => (s.id !== id ? s : { ...s, pids: on ? [...s.pids, pid] : s.pids.filter((x) => x !== pid) }));
    setBusy(true);
    try { const v = MOCK ? next : await api.put<KmSet[]>('catalog/settings/kmSets', next); kmSets.splice(0, kmSets.length, ...v); bumpCat(); bump((x) => x + 1); toast(on ? 'Đã gắn bộ KM' : 'Đã bỏ bộ KM'); }
    catch (e) { toast('Chưa lưu được bộ KM: ' + (e instanceof ApiErr ? e.message : String(e))); } finally { setBusy(false); }
  };
  return <div className="flex flex-wrap items-center gap-1.5 min-w-0" data-testid="it-km">
    {mine.map((s) => <span key={s.id} className="tag max-w-full"><span className="truncate">{s.n} · {ST.find(([k]) => k === stOf(s))![1].toLowerCase()}</span>
      <button type="button" disabled={busy} className="cursor-pointer grid place-items-center size-6" aria-label={'Bỏ bộ KM ' + s.n} onClick={() => void put(s.id, false)}><X size={12} /></button></span>)}
    <span className="w-56 max-w-full"><Combo id="it-km-add" label="Gắn bộ KM" ph="+ Gắn bộ KM" value="" items={() => kmSets.filter((s) => !s.pids.includes(pid) && stOf(s) !== 'end').map((s) => ({ v: s.id, t: s.n, s: setTxt(s) }))} onPick={(v) => void put(v, true)} /></span>
    {!kmSets.length && <span className="text-[11.5px] text-muted">Chưa có bộ KM (Hàng hoá › Bộ KM…)</span>}
  </div>;
}
