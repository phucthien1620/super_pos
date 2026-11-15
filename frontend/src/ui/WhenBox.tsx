/* GH-1 ô Hẹn giao (hộp Giao hàng F8 · Đổi hẹn ở Giao nhận): ngày Hôm nay / Mai / Chọn ngày + giờ gõ (14:30) hoặc Sáng / Chiều / Tối */
import { useState } from 'react';
import { dayOpts, iso, join, normT, PARTS, split } from '../lib/when';

export function WhenBox({ id, w, on }: { id: string; w?: string; on: (w: string) => void }) {
  const { d, t } = split(w), days = dayOpts(), dd = d || iso(new Date());
  const dk = d ? days.find((x) => x[2] === d)?.[0] ?? 'ngay' : ''; /* chưa hẹn: không nút nào sáng; gõ giờ trước = hôm nay */
  const [pick, setPick] = useState(dk === 'ngay'), [tx, setTx] = useState(/^\d/.test(t) ? t : ''), [bad, setBad] = useState(false);
  const setT = (x: string) => on(join(dd, x));
  const typed = (v: string) => { setTx(v); const n = normT(v); setBad(n === null); if (n !== null) setT(n); };
  return (
    <div className="rounded-lg border border-line p-2" data-testid={id}>
      <span className="lbl">Hẹn giao <span className="font-normal text-muted">(không bắt buộc)</span></span>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Ngày hẹn giao">
        {days.map(([k, lb, v]) => <button key={k} type="button" id={`${id}-d-${k}`} role="radio" aria-checked={!pick && dk === k} className={`btn sm ${!pick && dk === k ? 'pri' : ''}`} onClick={() => { setPick(false); on(join(v, t)); }}>{lb}</button>)}
        <button type="button" id={`${id}-d-ngay`} role="radio" aria-checked={pick || dk === 'ngay'} className={`btn sm ${pick || dk === 'ngay' ? 'pri' : ''}`} onClick={() => setPick(true)}>Chọn ngày</button>
        {(pick || dk === 'ngay') && <input type="date" id={`${id}-date`} aria-label="Ngày hẹn" className="fld !w-auto" min={iso(new Date())} value={dd} onChange={(e) => e.target.value && on(join(e.target.value, t))} />}
      </div>
      <div className="flex flex-wrap gap-1 items-center mt-1.5">
        <input id={`${id}-t`} className="fld !w-24" inputMode="numeric" placeholder="VD 1430" aria-label="Giờ hẹn (gõ 1430 hoặc 930, không cần dấu hai chấm)" aria-invalid={bad} value={tx} onChange={(e) => typed(e.target.value)}
          onBlur={() => { const n = normT(tx); if (n) setTx(n); }} />
        <span className="text-[12px] text-muted">hoặc</span>
        {PARTS.map((p) => <button key={p} type="button" id={`${id}-p-${p}`} aria-pressed={t === p} className={`btn sm ${t === p ? 'pri' : ''}`} onClick={() => { setTx(''); setBad(false); setT(p); }}>{p}</button>)}
        <button type="button" className="btn sm ghost" id={`${id}-none`} onClick={() => { setTx(''); setBad(false); on(''); }}>Không hẹn giờ</button>
      </div>
      {bad && <span className="text-[12px] text-danger" role="alert">Giờ chưa đúng, gõ như 1430 (14 giờ 30) hoặc 930</span>}
    </div>
  );
}
