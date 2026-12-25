/* CN-1 ô cân nặng (kg): gõ "0,74" · "740g" · "1,2 kg" · "2 lạng"; trống = chưa có; trên 1.000 kg hỏi lại (hay nhầm g với kg) */
import { sure } from '../ui/Sure';
import { useState, useRef } from 'react';
import { kgParse, kgTxt } from '../lib/kg';

export function KgIn({ v, set, id, label, ph, cls = '!w-20', col }: { v: number | null | undefined; set: (x: number | null) => void; id: string; label: string; ph?: string; cls?: string; col?: string }) {
  const [t, setT] = useState<string | null>(null), [err, setErr] = useState('');
  const asking = useRef(false); /* hộp hỏi lấy con trỏ → ô blur: không hỏi lần hai */
  const commit = async () => {
    if (t == null || asking.current) return;
    const x = kgParse(t);
    if (Number.isNaN(x)) { setErr('Gõ số kg, VD 0,74 · 740g · 1,2 kg'); return; }
    if (x != null && x > 1000) { asking.current = true; const y = await sure(`${kgTxt(x)} cho 1 đơn vị, đúng chưa?`, { d: 'Hay gõ nhầm g thành kg?', ok: 'Đúng', no: 'Gõ lại', bad: true }); asking.current = false; if (!y) { setT(null); setErr(''); return; } }
    setErr(''); setT(null); set(x || null);
  };
  return <span className="inline-flex flex-col min-w-0">
    <input className={`fld !h-7 max-sm:!h-11 text-right ${cls} ${err ? '!border-danger' : ''}`} id={id} data-col={col} autoComplete="off" aria-label={label} aria-invalid={!!err || undefined}
      title='Gõ "0,74", "740g", "1,2 kg" · để trống = chưa có' placeholder={ph ?? 'kg'} value={t ?? (v ? (v < 1 ? kgTxt(v) /* dưới 1 kg hiện "500 g" */ : String(v).replace('.', ',')) : '')}
      onChange={(e) => { setT(e.target.value); setErr(''); }} onBlur={() => void commit()} onKeyDown={(e) => { if (e.key === 'Enter') void commit(); }} />
    {err && <span className="text-[11px] text-danger" role="alert">{err}</span>}
  </span>;
}
