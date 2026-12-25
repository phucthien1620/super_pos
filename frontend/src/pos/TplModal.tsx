import { askTxt, sure } from '../ui/Sure';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { nowOf } from '../lib/merge';
import { byId, products, store } from '../data/mock';
import { onSale } from '../lib/items';
import { calc, fmt, groupOf } from '../lib/pricing';
import { match } from '../lib/search';
import { asCount, asLike, parseQty, phAs, phOf, qtyTxt, snap, stepOf } from '../lib/small';
import * as T from '../lib/tpl';
import type { Line } from '../lib/types';
import { fullName } from '../lib/variant';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { carry, usePos } from './usePos';

/* POS-12 sao chép giỏ · POS-13 giỏ mẫu · Q2 lập báo giá từ giỏ mẫu (DUYỆT WIREFRAME POS · gọn giao diện).
   Giỏ mẫu chỉ lưu hàng / loại / đơn vị / SL (cả lượng nhỏ), KHÔNG lưu giá: dùng lúc nào tính giá lúc đó; không đụng tồn kho.
   GM-1: lưu máy chủ, dùng chung các máy (lib/tpl.ts) */
type TL = T.TL; type Tpl = T.Tpl;
const l0 = (pid: string, vid: string | null, unit: string, qty: number, as?: string): TL => ({ pid, vid, unit, qty, as: as ?? null });
const TPL0: Tpl[] = [
  { id: 't1', name: 'Bộ ống nước nhà tắm', note: 'ống Ø21 + co, van, keo, băng keo', scope: 'chung', by: 'Chủ', used: 12, lines: [l0('ong', '21-1.6', 'cây', 4), l0('co', null, 'cái', 6), l0('van', null, 'cái', 2), l0('keo', null, 'lon', 1), l0('bang', null, 'cuộn', 2)] },
  { id: 't2', name: 'Sơn lại 1 phòng 20 m²', note: 'sơn chống thấm + xăng pha + bóng PU', scope: 'chung', by: 'Người nhà', used: 5, lines: [l0('son', null, 'thùng', 1), l0('xang', null, 'lít', 0.5, '½ lít'), l0('pu', null, 'kg', 0.3, '300 g')] },
  { id: 't3', name: 'Đồ điện công trình (Anh Tùng)', note: 'mỗi lần nhận phòng mới', scope: 'khach', cust: 'c1', by: 'Lan', used: 3, lines: [l0('den', null, 'cái', 10), l0('oc', null, 'con', 50)] },
];
const useTpls = () => useQuery({ queryKey: ['tpl'], queryFn: () => T.list(TPL0) });
const r4 = (x: number) => Math.round(x * 10000) / 10000;
const errOf = (e: unknown) => 'Chưa lưu được giỏ mẫu: ' + (e instanceof Error ? e.message : String(e));
const lineOf = (l: Line): TL => ({ pid: l.pid, vid: l.vid, unit: l.unit, qty: l.qty, as: l.as ?? null, ...(l.pour ? { pour: l.pour } : {}) });
/* hàng trong mẫu đã bị xoá (VD sau Xoá tất cả) → không sập hộp; dòng hiện "Hàng đã xoá", không tích được */
const nameOf = (l: Pick<TL, 'pid' | 'vid'>) => { try { return fullName(l); } catch { return 'Hàng đã xoá'; } };
const qtyLbl = (l: TL) => l.as || String(l.qty).replace('.', ',') + ' ' + l.unit;
/* chữ báo khách (dán Zalo): tên · lượng · thành tiền · tạm tính · ngày giá */
const asText = (rows: { l: TL; total: number }[], head: string) =>
  [head, ...rows.map((x) => `- ${nameOf(x.l)}: ${qtyLbl(x.l)} = ${fmt(x.total)}đ`), `Tạm tính: ${fmt(rows.reduce((s, x) => s + x.total, 0))}đ (giá ngày ${new Date().toLocaleDateString('vi-VN')}, có thể thay đổi)`].join('\n');
const copy = (t: string, toast: (s: string) => void) => navigator.clipboard?.writeText(t).then(() => toast('Đã sao chép: dán vào Zalo / tin nhắn'), () => toast('Trình duyệt chặn sao chép: chọn chữ rồi Ctrl+C'));

/* POS-12: nhân bản sang bill mới (giá tính lại; giá sửa tay / đã duyệt PIN không mang theo; mặc định không giữ khách) · sao chép dạng chữ */
export function CopyModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), b = pos.bill, g = groupOf(b);
  const [kc, setKc] = useState(false);
  const txt = asText(b.lines.map((l) => ({ l, total: calc(l, g).total })), `${b.cust.type !== 'walk' ? 'Gửi ' + b.cust.name : b.walkName.trim() ? 'Gửi ' + b.walkName.trim() : 'Báo giá tạm'}:`);
  const hasOv = b.lines.some((l) => l.override != null), hasCut = b.lines.some((l) => pos.isCut(l.pid));
  return (
    <Modal size="sm" title={`Sao chép giỏ B${b.no} · ${b.lines.length} dòng`} onClose={onClose}
      footer={<><button className="btn" onClick={() => copy(txt, pos.toast)}>Sao chép chữ</button>
        <button className="btn pri xl" data-testid="cp-dup" onClick={() => { const n = pos.copyBill(kc); onClose(); pos.toast(`Đã nhân bản sang B${n.no}${kc ? ' (giữ khách)' : ''} · giá tính lại theo hiện tại`); }}>NHÂN BẢN SANG BILL MỚI</button></>}>
      <label className="flex items-center gap-2 min-h-10"><input type="checkbox" checked={kc} onChange={(e) => setKc(e.target.checked)} data-testid="cp-keep" />Giữ khách {b.cust.type === 'walk' ? 'lẻ' : b.cust.name}</label>
      <p className="text-[12px] text-muted mt-1">Bill mới cùng hàng / loại / đơn vị / số lượng, <b>giá tính lại theo hiện tại</b>{hasOv && ' (giá sửa tay, giá đã duyệt PIN không mang theo)'}{hasCut && '; hàng cắt lẻ chọn lại đoạn'}. Mặc định không giữ khách để tránh lẫn bill.</p>
      <label className="lbl mt-2" htmlFor="cp-txt">Dạng chữ (dán Zalo)</label>
      <textarea id="cp-txt" readOnly className="fld !h-44 num text-[12.5px]" value={txt} onFocus={(e) => e.target.select()} />
    </Modal>
  );
}

/* POS-13 lưu giỏ mẫu từ giỏ đang mở */
export function TplSaveModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), b = pos.bill, qc = useQueryClient(), all = useTpls().data ?? [];
  const [name, setName] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const [scope, setScope] = useState<Tpl['scope']>(pos.canCost ? 'chung' : b.cust.type !== 'walk' ? 'khach' : 'rieng');
  const save = () => {
    if (!name.trim()) { pos.toast('Gõ tên giỏ mẫu'); document.getElementById('ts-name')?.focus(); return; }
    if (busy) return; setBusy(true);
    T.save({ id: T.newId(), name: name.trim(), note: note.trim(), scope, ...(scope === 'khach' ? { cust: b.cust.id } : {}), by: store.user, used: 0, lines: b.lines.map(lineOf) }, all)
      .then(() => { void qc.invalidateQueries({ queryKey: ['tpl'] }); onClose(); pos.toast(`Đã lưu giỏ mẫu "${name.trim()}" (${b.lines.length} dòng) · mở bằng Giỏ mẫu (Alt+K)`); },
        (e) => { setBusy(false); pos.toast(errOf(e)); });
  };
  const sc: [Tpl['scope'], string, boolean][] = [['chung', 'Dùng chung cửa hàng', pos.canCost], ['khach', 'Riêng khách ' + b.cust.name.split(' – ')[0], b.cust.type !== 'walk'], ['rieng', 'Riêng tôi', true]];
  return (
    <Modal ce fit size="sm" title={`Lưu giỏ mẫu · ${b.lines.length} dòng`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" data-testid="ts-ok" disabled={busy} onClick={save}>LƯU GIỎ MẪU</button></>}>
      <label className="lbl" htmlFor="ts-name">Tên giỏ mẫu *</label>
      <input id="ts-name" autoFocus className="fld" placeholder="VD: Bộ ống nước nhà tắm" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
      <label className="lbl mt-2" htmlFor="ts-note">Ghi chú</label>
      <input id="ts-note" className="fld" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex flex-col mt-2" role="radiogroup" aria-label="Phạm vi">
        {sc.filter((x) => x[2]).map(([k, t]) => <label key={k} className="flex items-center gap-2 min-h-10"><input type="radio" name="ts-sc" checked={scope === k} onChange={() => setScope(k)} />{t}</label>)}
      </div>
      <p className="text-[11.5px] text-muted mb-0">Chỉ lưu hàng, loại, đơn vị, số lượng (cả lượng nhỏ); <b>không lưu giá</b>. Mẫu dùng chung chỉ Chủ / Người nhà sửa. Lưu trên máy chủ, các máy đều dùng được.</p>
    </Modal>
  );
}

/* POS-13 dùng giỏ mẫu: tìm mẫu (mẫu riêng của khách đang chọn lên đầu, rồi theo số lần dùng); xem trước tích / bỏ dòng, sửa SL, nhân n lần,
   báo ngừng bán, tạm tính theo nhóm giá khách, chữ báo khách; Thêm vào giỏ (Ctrl+Enter) · Thay giỏ (hỏi trước) · Q2 Lập báo giá từ mẫu
   GM-2: nhân ≠ 1 → làm tròn về bước đong (lib/small snap), nút "lấy mức kia" từng dòng; SL gõ tay thì không làm tròn
   PH-1 C/D: dòng có phần nhân số phần · ô Lượng (chữ đo) + Đơn giá là gợi ý sửa được (↺ về gợi ý) · dòng cách tính · đổi số phần: lượng về gợi ý, giá giữ */
export function TplModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), b = pos.bill, g = groupOf(b);
  const qc = useQueryClient(), tq = useTpls(), all = tq.data ?? [], [q, setQ] = useState(''), [sel, setSel] = useState<string | null>(null);
  const [mult, setMult0] = useState(1), [flip, setFlip] = useState<Record<number, boolean>>({}), [off, setOff] = useState<Record<number, boolean>>({});
  const [qe, setQe] = useState<Record<number, string>>({}), [pe, setPe] = useState<Record<number, number>>({}); /* PH-1 D1: lượng / đơn giá gõ tay (gợi ý thì không có) */
  const done = (p: Promise<unknown>, ok?: string) => p.then(() => { void qc.invalidateQueries({ queryKey: ['tpl'] }); if (ok) pos.toast(ok); }, (e) => pos.toast(errOf(e)));
  const vis = all.filter((t) => t.scope === 'chung' || (t.scope === 'khach' ? t.cust === b.cust.id || pos.canCost : t.by === store.user))
    .filter((t) => match(q, t.name + ' ' + t.note + ' ' + t.lines.map(nameOf).join(' ')))
    .sort((x, y) => +(y.cust === b.cust.id) - +(x.cust === b.cust.id) || y.used - x.used);
  const t = vis.find((x) => x.id === sel) ?? vis[0];
  const can = (x: Tpl) => (x.scope === 'chung' ? pos.canCost : pos.canCost || x.by === store.user);
  const ok = (l: TL) => { const p = products.find((x) => x.id === l.pid); return !!p && onSale(p); };
  const rows = (t?.lines ?? []).map((l0, i) => {
    const n = nowOf(l0.pid, l0.vid), l: TL = n ? { ...l0, pid: n.p.id, vid: n.k || null } : l0; /* Gộp hàng: giỏ mẫu lưu ở máy có hàng đã gộp → hàng / loại đích */
    const good = ok(l), p = good ? byId(l.pid) : null, u = l.as && p ? (l.pour ? 'lít' : p.units[0].n) : l.unit, ph = phOf(l.as), one = l.qty / ph.n;
    /* gợi ý: GM-2 làm tròn theo bước · PH-1 C dòng có phần → nhân số phần (số nguyên) · lượng ≥ 1 đơn vị gốc hiện ghép */
    let sq = l.qty, sas = l.as ?? null, rd: { from: string; alt: string; on: boolean } | null = null;
    if (good && mult !== 1) {
      const pn = ph.n > 1, raw = pn ? ph.n * mult : l.qty * mult, [a, b] = snap(raw, pn ? 1 : stepOf(u)), k = b != null && flip[i] ? b : a;
      const tx = (q: number) => (pn ? phAs(ph.per, q).replace(ph.per + ' × ', '') : l.as ? asLike(l.as, u, q) : qtyTxt(l.unit, q));
      sq = pn ? r4(one * k) : k; sas = pn ? phAs(ph.per, k) : l.as ? tx(k) : null;
      if (b != null && qe[i] == null) rd = { from: pn ? String(r4(raw)).replace('.', ',') + ' phần' : (l.as && asCount(l.as, raw)) || tx(raw), alt: tx(flip[i] ? a : b), on: !!flip[i] };
    }
    const sTxt = sas ?? String(sq).replace('.', ','), pr = qe[i] != null && p ? parseQty(p, qe[i]) : null, use = !!pr && pr.err === undefined && pr.qty > 0;
    const qv = use ? pr.qty : sq, asv = use ? (pr.as ?? (l.as ? qtyTxt(u, pr.qty) : null)) : sas, unit = use && pr.unit && !l.as ? pr.unit : l.unit;
    const x: TL = { ...l, unit, qty: qv, as: asv };
    const base = good ? calc({ ...x, override: null }, g) : null, xn = phOf(asv).n, lab = xn > 1 ? 'phần' : asv ? u : unit, div = xn > 1 ? xn : qv;
    const sp = base && div ? Math.round(base.total / div) : 0, pv = pe[i], ov = pv != null && qv ? (pv * div) / qv : null;
    const fin = good ? (ov != null ? calc({ ...x, override: ov }, g) : base!) : null;
    /* PH-1 D2: cách tính để người dùng biết giá nào */
    const how = !fin ? '' : xn > 1 ? `${xn} phần × ${fmt(pv ?? sp)}/phần` : ov != null || !/lượng nhỏ/i.test(base!.rule) ? `${String(r4(qv)).replace('.', ',')} ${lab} × ${fmt(pv ?? sp)}/${lab}`
      : `${/theo giá [^·]+/.exec(base!.rule)?.[0].trim() ?? 'giá lượng nhỏ'} · ≈ ${fmt(base!.mainPrice)}/${u}`;
    return { i, l: x, on: good && !off[i], good, rd, sTxt, bad: pr?.err, qEd: use, pEd: pv != null, sp, pv, lab, how, ov, total: fin?.total ?? 0 };
  });
  const setMult = (v: number) => { const k = Object.keys(qe).length; setMult0(v); setFlip({}); setQe({}); if (k) pos.toast(`Đã đặt lại lượng ${k} dòng theo số phần mới · giá sửa tay giữ nguyên`); };
  const sum = rows.filter((r) => r.on).reduce((s, r) => s + r.total, 0);
  const lines = () => rows.filter((r) => r.on).map((r) => ({ ...carry(r.l), ...(r.ov != null ? { override: r.ov } : {}) })); /* giá sửa ở đây vào giỏ như giá sửa tay (dưới sàn duyệt PIN ở giỏ) */
  const use = async (how: 'add' | 'replace' | 'new') => {
    if (!t) return;
    const ls = lines(); if (!ls.length) { pos.toast('Chưa tích dòng nào'); return; }
    if (how === 'replace' && b.lines.length && !await sure('Thay giỏ bằng giỏ mẫu?', { d: `${b.lines.length} dòng đang có trong giỏ sẽ bỏ, thay bằng ${ls.length} dòng của mẫu.`, ok: 'Thay giỏ', bad: true })) return;
    void T.used(t.id, all);
    const nb = pos.putLines(ls, how); onClose();
    if (how === 'new' && nb) { pos.toQuote(nb); return; }
    pos.toast(`${how === 'replace' ? 'Đã thay giỏ bằng' : 'Đã thêm'} ${ls.length} dòng từ "${t.name}" · giá tính theo hiện tại`);
  };
  const scopeTxt = (x: Tpl) => (x.scope === 'chung' ? 'Dùng chung' : x.scope === 'khach' ? 'Riêng khách' : 'Riêng ' + x.by);
  return (
    <Modal size="lg" title={`Giỏ mẫu · giá theo nhóm ${g} (${b.cust.name})`} onClose={onClose}
      footer={<>
        <button className="btn" data-testid="t-quote" disabled={!t} onClick={() => use('new')} title="Bill mới cùng khách từ mẫu này rồi mở hộp lập báo giá">Lập báo giá từ mẫu</button>
        <button className="btn" disabled={!t} onClick={() => use('replace')}>Thay giỏ</button>
        <button className="btn pri xl" data-testid="t-add" disabled={!t} onClick={() => use('add')}>THÊM VÀO GIỎ</button>
      </>}>
      <div className="grid gap-3 md:grid-cols-[260px_minmax(0,1fr)] h-full min-h-0">
        <div className="flex flex-col gap-1.5 min-h-0 max-md:min-h-auto">
          <input autoFocus className="fld" aria-label="Tìm giỏ mẫu" placeholder="Tìm tên mẫu / tên hàng" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-col overflow-auto min-h-0 max-md:min-h-[4.5rem] max-md:max-h-[26dvh]" data-testid="t-list">
            {vis.map((x) => (
              <button key={x.id} onClick={() => { setSel(x.id); setMult0(1); setFlip({}); setOff({}); setQe({}); setPe({}); }} className={`text-left p-2 border-b border-line cursor-pointer ${x === t ? 'bg-primary/12' : 'hover:bg-surface-2'}`}>
                <b>{x.name}</b><br /><span className="text-[11.5px] text-muted">{scopeTxt(x)} · {x.lines.length} dòng · dùng {x.used} lần</span>
              </button>
            ))}
            {tq.isLoading && <p className="text-muted text-center py-6 m-0">Đang tải giỏ mẫu…</p>}
            {tq.isError && <p className="text-danger text-center py-6 m-0" role="alert">Không tải được giỏ mẫu: {(tq.error as Error).message}</p>}
            {tq.isSuccess && !vis.length && <p className="text-muted text-center py-6 m-0">Chưa có giỏ mẫu. Lưu từ giỏ: ⋯ Thêm › Lưu giỏ mẫu</p>}
          </div>
        </div>
        {t ? (
          <div className="min-w-0 flex flex-col gap-2" data-testid="t-prev">
            <div className="flex flex-wrap items-center gap-2"><div className="flex-1 min-w-0"><b className="text-[15px]">{t.name}</b><div className="text-[11.5px] text-muted">{t.note}</div></div>
              <label className="flex items-center gap-1 text-[12.5px]">Nhân <NumInput className="fld !h-8 !w-14 text-right num" aria-label="Nhân số lần" value={mult} onCommit={(v) => setMult(v && v > 0 ? v : 1)} /> lần</label></div>
            <div className="text-[12.5px] num" data-testid="t-rows">{rows.map((r) => {
              const nm = nameOf(r.l), del = <T,>(o: Record<number, T>) => { const c = { ...o }; delete c[r.i]; return c; };
              return (
              <div key={r.i} data-testid="t-row" className={`border-t border-line py-1.5 grid gap-x-2 gap-y-1 items-center grid-cols-[1.25rem_minmax(0,1fr)] md:grid-cols-[1.25rem_minmax(0,1fr)_11rem_9rem_5.5rem] ${r.on ? '' : 'text-muted'}`}>
                <input type="checkbox" aria-label={'Lấy ' + nm} disabled={!r.good} checked={r.on} onChange={() => setOff({ ...off, [r.i]: !off[r.i] })} />
                <div className="min-w-0 [overflow-wrap:anywhere]">{nm}{!r.good && <span className="tag bad ml-1">ngừng bán / không còn</span>}</div>
                {r.good && <>
                  <div className="max-md:col-start-2 flex items-center gap-1 min-w-0">
                    <input key={r.sTxt + '|' + (qe[r.i] ?? '')} defaultValue={qe[r.i] ?? r.sTxt} data-testid="t-q" aria-label={'Lượng ' + nm} aria-invalid={!!r.bad} title="Gõ lượng: 2 lít 2 xị · 1,2kg · 1 xị × 7 phần · số"
                      className={`fld !h-8 flex-1 min-w-0 text-right num ${r.qEd ? '!border-2 !border-text' : ''} ${r.bad ? '!border-danger' : ''}`}
                      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                      onBlur={(e) => { const v = e.target.value.trim(); if (v === (qe[r.i] ?? r.sTxt)) return; setQe(v && v !== r.sTxt ? { ...qe, [r.i]: v } : del(qe)); }} />
                    {!r.l.as && <span className="text-muted whitespace-nowrap">{r.l.unit}</span>}
                    {qe[r.i] != null && <button type="button" className="btn sm !h-8 !px-2 flex-none" data-testid="t-q0" aria-label={`Lượng ${nm} về gợi ý ${r.sTxt}`} title={'Về gợi ý ' + r.sTxt} onClick={() => setQe(del(qe))}><RotateCcw className="size-3.5" /></button>}
                  </div>
                  <div className="max-md:col-start-2 flex items-center gap-2 min-w-0 md:contents">
                    <div className="flex items-center gap-1 min-w-0 flex-1">
                      <NumInput money key={r.sp + '|' + (r.pv ?? '')} value={r.pv ?? r.sp} data-testid="t-p" aria-label={`Đơn giá ${nm} mỗi ${r.lab}`} className={`fld !h-8 flex-1 min-w-0 w-0 text-right num ${r.pEd ? '!border-2 !border-text' : ''}`}
                        onCommit={(v) => setPe(v == null || v === r.sp ? del(pe) : { ...pe, [r.i]: v })} />
                      <span className="text-muted whitespace-nowrap text-[11.5px]">/{r.lab}</span>
                      {r.pEd && <button type="button" className="btn sm !h-8 !px-2 flex-none" data-testid="t-p0" aria-label={`Đơn giá ${nm} về gợi ý ${fmt(r.sp)}`} title={'Về gợi ý ' + fmt(r.sp)} onClick={() => setPe(del(pe))}><RotateCcw className="size-3.5" /></button>}
                    </div>
                    <b className="text-right whitespace-nowrap" data-testid="t-tot">{fmt(r.total)}</b>
                  </div>
                  <div className="col-start-2 col-span-full flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted min-w-0">
                    {r.rd && <button type="button" data-testid="t-rd" aria-pressed={r.rd.on} aria-label={`${nm}: làm tròn từ ${r.rd.from}, bấm để ${r.rd.on ? 'về' : 'lấy'} ${r.rd.alt}`}
                      className={`text-left rounded-full border px-2.5 py-0.5 min-h-[28px] cursor-pointer ${r.rd.on ? 'border-text bg-text text-surface' : 'border-dashed border-muted text-fg hover:bg-surface-2'}`}
                      onClick={() => setFlip({ ...flip, [r.i]: !flip[r.i] })}>{r.rd.on ? 'đã đổi · ' : ''}làm tròn từ {r.rd.from} · {r.rd.on ? 'về' : 'lấy'} {r.rd.alt}</button>}
                    {r.bad && <span className="text-danger" role="alert">{r.bad}</span>}
                    {r.qEd && <span data-testid="t-qed">đã sửa lượng (gợi ý {r.sTxt})</span>}
                    {r.pEd && <span data-testid="t-ped">đã sửa giá (gợi ý {fmt(r.sp)})</span>}
                    {(r.l.as || r.pEd) && <span data-testid="t-how">{r.how}</span>}
                  </div>
                </>}
              </div>); })}</div>
            <div className="flex items-baseline justify-between"><span className="text-[11.5px] text-muted">Tạm tính theo giá hiện tại · nhóm {g}</span><b className="text-[17px] num" data-testid="t-sum">{fmt(sum)}đ</b></div>
            <div className="flex flex-wrap gap-1.5">
              <button className="btn sm" onClick={() => copy(asText(rows.filter((r) => r.on), `${t.name} (${b.cust.type === 'walk' ? b.walkName.trim() || 'báo giá tạm' : b.cust.name}):`), pos.toast)}>Chữ báo khách (Zalo)</button>
              {can(t) && <>
                <button className="btn sm ghost" onClick={() => void askTxt('Tên giỏ mẫu', t.name, { ok: 'Đổi tên' }).then((n) => { if (n) void done(T.save({ ...t, name: n }, all)); })}>Đổi tên</button>
                <button className="btn sm ghost" disabled={!b.lines.length} onClick={() => void done(T.save({ ...t, lines: b.lines.map(lineOf) }, all), `Đã cập nhật "${t.name}" từ giỏ đang mở (${b.lines.length} dòng)`)}>Cập nhật từ giỏ</button>
                <button className="btn sm ghost" onClick={() => { const x = t; setSel(null); void T.del(x.id, all).then(() => { void qc.invalidateQueries({ queryKey: ['tpl'] }); pos.toast(`Đã xoá giỏ mẫu "${x.name}"`, { label: 'Hoàn tác', ms: 10000, fn: () => void done(T.save(x, all.filter((y) => y.id !== x.id))) }); }, (e) => pos.toast(errOf(e))); }}>Xoá</button>
              </>}
            </div>
          </div>
        ) : <p className="text-muted">Chọn một giỏ mẫu bên trái</p>}
      </div>
    </Modal>
  );
}
