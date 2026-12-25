/* BH-1 khách báo giao thiếu (DUYỆT WIREFRAME 2026-11-01, "đồng ý BH-C1"; wireframe pos.html › Hoá đơn › Khách báo thiếu).
   ① Ghi nhận: SL thiếu từng dòng (máy chủ chặn vượt SL bán − đã trả − đang báo thiếu) + ghi chú → nhãn "Báo thiếu · đang kiểm" + Việc cần làm.
   ② Kiểm rồi xử lý một lần: Giao bù (mặc định; phiếu giao không thu tiền, không trừ kho thêm) · Hoàn tiền / trừ nợ (hàng còn ở cửa hàng → cộng lại kho ·
   thất lạc → không cộng, bắt buộc ai chịu; nhân viên cần PIN) · Không thiếu (bắt buộc lý do). Bản giả lập (MOCK) chưa có — cần máy chủ. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ApiErr, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import { stockApply } from '../lib/sync';
import type { Invoice, Ret } from '../lib/types';
import { fullName } from '../lib/variant';
import { lnQ } from '../lib/small';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { histDay } from './HistModal';
import { usePos } from './usePos';

export interface Short { id: number; hd: string; cust: string; rows: { i: number; qty: number }[]; what: string; note: string; st: 'kiem' | 'bu' | 'tra' | 'khong'; end: string; ref: string; by: string; at: string; val: number }
export const useShorts = () => useQuery({ queryKey: ['shorts'], queryFn: () => api.get<Short[]>('sales/shorts'), enabled: !MOCK, refetchInterval: 300_000 /* RT-1: mảng hd */ });
const msg = (x: unknown) => (x instanceof ApiErr || x instanceof Error ? x.message : String(x));

export function ShortTag({ s }: { s?: Short }) {
  if (!s) return null;
  return <span className={`tag ${s.st === 'kiem' ? 'warn' : ''} ml-1`} data-testid="bth-chip">{s.st === 'kiem' ? 'Báo thiếu · đang kiểm' : 'Báo thiếu · ' + s.end.split(' · ')[0]}</span>;
}

export function ShortModal({ h, s, onClose }: { h?: Invoice; s?: Short; onClose: () => void }) {
  const pos = usePos(), qc = useQueryClient(), hd = s?.hd ?? h!.no;
  const [q, setQ] = useState<number[]>(() => h?.lines.map(() => 0) ?? []), [note, setNote] = useState('');
  const [how, setHow] = useState<'bu' | 'tra' | 'khong'>('bu'), [back, setBack] = useState<'kho' | 'mat'>('kho'), [who, setWho] = useState(''), [pay, setPay] = useState('Tiền mặt'), [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const done = () => { void qc.invalidateQueries({ queryKey: ['shorts'] }); onClose(); };
  const save = async () => {
    if (busy || !q.some((x) => x > 0)) return; setBusy(true); setErr('');
    try {
      await api.post<Short>('sales/shorts', { hd, note: note.trim(), rows: q.map((qty, i) => ({ i, qty })).filter((x) => x.qty > 0) });
      pos.toast(`Đã ghi nhận HĐ ${hd} báo thiếu · vào Việc cần làm, kiểm xong bấm Xử lý`); done();
    } catch (e) { setErr(msg(e)); setBusy(false); }
  };
  /* kiểm ô thiếu TRƯỚC khi hỏi duyệt (RS-3: không bắt duyệt rồi mới báo thiếu ô) */
  const bad = () => {
    if (how === 'tra' && back === 'mat' && !who.trim()) { setErr('Thất lạc: ghi ai chịu'); document.getElementById('bth-who')?.focus(); return true; }
    if (how === 'khong' && !why.trim()) { setErr('Ghi lý do không thiếu'); document.getElementById('bth-why')?.focus(); return true; }
    return false;
  };
  const act = (tok?: string) => {
    if (busy || bad()) return;
    setBusy(true); setErr('');
    api.post<{ short: Short; ship?: string; no?: string; stock?: { pid: string; vid: string | null; v: number }[] }>('sales/shorts/' + s!.id, { how, back, who: who.trim(), pay, why: why.trim(), appr: tok })
      .then((r) => {
        if (r.ship) { void qc.invalidateQueries({ queryKey: ['ships-rem'] }); void qc.invalidateQueries({ queryKey: ['ships'] }); pos.toast(`${r.ship}: giao bù HĐ ${hd} (không thu tiền, không trừ kho) · đã lên bảng Giao nhận`); }
        else if (r.no) { stockApply(r.stock); pos.retApply({ hd, rq: [], reason: 'Giao thiếu', back: back === 'kho' ? 'kho' : 'loi', total: s!.val, rows: [] } as Ret, pay, 0, r.no); pos.toast(`Phiếu ${r.no} · HĐ ${hd} · lý do giao thiếu · ${pay} ${fmt(s!.val)}đ · ${back === 'kho' ? 'cộng lại kho' : `không cộng kho, thất lạc: ${who.trim()} chịu`}`); }
        else pos.toast(`Đã đóng báo thiếu HĐ ${hd}: ${why.trim()}`);
        done();
      }, (e) => { setErr(msg(e)); setBusy(false); });
  };
  const ok = () => (bad() ? undefined : how === 'tra' ? pos.guard(`Hoàn ${fmt(s!.val)}đ HĐ ${hd} do giao thiếu.`, (tok) => act(tok), undefined, 'hoan_thieu') : act());
  const enter = (e: React.KeyboardEvent) => { if (e.key === 'Enter' && s && !(e.target instanceof HTMLSelectElement) && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); ok(); } };
  const title = `Khách báo thiếu · HĐ ${hd} · ${s?.cust ?? h!.name}${h ? ' · ' + histDay(h) : ''}`;
  return (
    <Modal ce size="md" title={title} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{s ? 'Để sau' : 'Huỷ'}</button>
        {s ? <button className="btn pri xl" id="bth-done" disabled={busy} aria-busy={busy} onClick={ok}>XÁC NHẬN</button>
          : <button className="btn pri xl" id="bth-ok" disabled={busy || !q.some((x) => x > 0)} aria-busy={busy} onClick={() => void save()}>LƯU BÁO THIẾU</button>}</>}>
      <div onKeyDown={enter} data-testid="bth">
        <p className="text-[12px] m-0 mb-2"><b>{s ? '✓ Ghi nhận' : '1 Ghi nhận'}</b> → <span className={s ? 'font-bold' : 'text-muted'}>2 Kiểm rồi xử lý</span></p>
        {err && <div className="alert bad mb-2" role="alert">{err}</div>}
        {!s && h && <>
          <table className="w-full text-[12.5px] border-collapse"><thead><tr className="border-b border-line text-left text-muted"><th className="font-medium">Hàng</th><th className="font-medium text-right">SL bán</th><th className="font-medium text-right">SL thiếu</th></tr></thead>
            <tbody>{h.lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1">{fullName(l)}</td><td className="text-right num">{lnQ(l)}</td>
              <td className="text-right"><NumInput id={'bth-q-' + i} autoFocus={i === 0} className="fld !h-8 !w-20 text-right num" aria-label={'SL thiếu ' + fullName(l)} value={q[i]}
                onCommit={(v) => setQ(q.map((x, j) => (j === i ? Math.max(0, Math.min(l.qty, v ?? 0)) : x)))}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const n = document.getElementById('bth-q-' + (i + 1)) ?? document.getElementById('bth-note'); (n as HTMLInputElement | null)?.focus(); (n as HTMLInputElement | null)?.select(); } }} /> {l.unit}</td></tr>)}</tbody></table>
          <p className="text-[11.5px] text-muted m-0 mt-1">Tối đa = SL bán − SL đã trả − SL đang báo thiếu (máy chủ kiểm).</p>
          <label className="lbl mt-2" htmlFor="bth-note">Ghi chú</label>
          <input id="bth-note" className="fld" placeholder="VD khách gọi 9h, thiếu 1 lon keo" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void save(); } }} />
        </>}
        {s && <>
          <div className="alert warn"><span><b>Khách báo thiếu</b> ({s.at.slice(11, 16)} {s.at.slice(8, 10)}/{s.at.slice(5, 7)}, {s.by}): {s.what}{s.note && ` · “${s.note}”`}</span></div>
          <div role="radiogroup" aria-label="Cách xử lý" className="flex flex-col gap-1.5 mt-2">
            {([['bu', 'Giao bù', 'Máy lập phiếu giao bù gắn HĐ: không thu tiền, không trừ kho thêm (lúc bán đã trừ). Phiếu hiện ở bảng Giao nhận.'],
              ['tra', 'Hoàn tiền / trừ nợ phần thiếu', `Phiếu trả theo HĐ, lý do “giao thiếu” · ${fmt(s.val)}đ${pos.canCost ? '' : ' · cần PIN Người nhà / Chủ'}`],
              ['khong', 'Không thiếu', 'Khách nhầm / đã tìm thấy: đóng việc, ghi lý do.']] as const).map(([k, n, d]) => (
              <label key={k} className={`block rounded-lg border p-2 cursor-pointer ${how === k ? 'border-primary bg-primary/8' : 'border-line'}`}>
                <input type="radio" name="bth-how" id={'bth-how-' + k} autoFocus={k === 'bu'} checked={how === k} onChange={() => { setHow(k); setErr(''); }} /> <b>{n}</b>{k === 'bu' && <span className="tag ml-1">mặc định</span>}
                <span className="block text-[12px] text-muted">{d}</span>
                {how === 'tra' && k === 'tra' && <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Hàng thiếu">{([['kho', 'Hàng còn ở cửa hàng → cộng lại kho'], ['mat', 'Thất lạc → không cộng kho']] as const).map(([b, t]) =>
                    <button key={b} type="button" role="radio" aria-checked={back === b} data-testid={'bth-back-' + b} className={`btn sm ${back === b ? 'pri' : ''}`} onClick={() => setBack(b)}>{t}</button>)}</div>
                  {back === 'mat' && <input id="bth-who" className="fld !w-52" placeholder="Ai chịu (VD người giao Hùng)" value={who} onChange={(e) => setWho(e.target.value)} />}
                  <select id="bth-pay" className="fld !w-auto" aria-label="Hoàn bằng" value={pay} onChange={(e) => setPay(e.target.value)}>{['Tiền mặt', 'Chuyển khoản', 'Trừ nợ'].map((x) => <option key={x}>{x}</option>)}</select>
                </div>}
                {how === 'khong' && k === 'khong' && <input id="bth-why" className="fld mt-1.5" placeholder="Lý do (VD khách tìm thấy trong thùng)" value={why} onChange={(e) => setWhy(e.target.value)} />}
              </label>))}
          </div>
          <p className="text-[11.5px] text-muted m-0 mt-1 max-sm:hidden">↑↓ đổi cách xử lý · Enter xác nhận.</p>
        </>}
      </div>
    </Modal>
  );
}
