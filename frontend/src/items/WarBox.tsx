/* ITM-14 ô bảo hành dùng chung: nút Theo nhóm / Không + ô gõ tự do (12 = 12 tháng · 7n = 7 ngày · 1 năm · k = không) + nút ngày | tháng + 5 mức gần đây.
   onChange(v, quiet): v = '' (theo nhóm) | 'Không' | '7 ngày' | null (gõ sai); quiet = đang gõ (chưa chốt) */
import { useEffect, useState } from 'react';
import { products } from '../data/mock';
import { flat } from '../lib/items';
import { fmtDate, warEnd, warParse, warUnit } from '../lib/war';

function warRecent() {
  const n: Record<string, number> = {}, add = (v?: string) => { const r = warParse(v); if (r.k === 'val') n[r.text] = (n[r.text] ?? 0) + 1; };
  products.forEach((p) => p.warrantyOwn && add(p.warranty)); flat().forEach((x) => add(x.c.cfg?.war));
  const a = Object.keys(n).sort((x, y) => n[y] - n[x]);
  for (const v of ['7 ngày', '3 tháng', '6 tháng', '12 tháng', '24 tháng']) if (!a.includes(v)) a.push(v);
  const days = (v: string) => { const r = warParse(v); return r.k === 'val' ? (r.u === 'd' ? r.n : r.n * 30.4) : 0; };
  return a.slice(0, 5).sort((x, y) => days(x) - days(y));
}
export const warHint = (v: string) => { const r = warParse(v); return r.k === 'inh' ? '' : r.k === 'none' ? 'Không bảo hành' : r.k === 'err' ? '⚠ ' + r.err : r.k === 'val' ? `= ${r.text} · bán hôm nay hết hạn ${fmtDate(warEnd(r))}` : ''; };

export function WarBox({ id, value, inh, inhVal = '', onChange }: { id: string; value: string; inh: string; inhVal?: string; onChange: (v: string | null, quiet?: boolean) => void }) {
  const r0 = warParse(value), md = value === '' ? 'inh' : r0.k;
  const [txt, setTxt] = useState(md === 'val' ? (r0 as { text: string }).text : md === 'err' ? value : '');
  useEffect(() => { const r = warParse(value); if (document.activeElement?.id !== id + '-in') setTxt(value === '' ? '' : r.k === 'val' ? r.text : r.k === 'err' ? value : ''); }, [value, id]);
  const r = warParse(txt), iv = warParse(inhVal), cur = txt.trim() === '' ? (value === 'Không' ? 'none' : 'inh') : r.k;
  const emit = (s: string, quiet: boolean) => { const x = warParse(s); onChange(x.k === 'inh' ? '' : x.k === 'none' ? 'Không' : x.k === 'val' ? x.text : null, quiet); };
  const set = (v: string) => { const x = warParse(v); setTxt(x.k === 'val' ? x.text : ''); onChange(v); };
  const unit = (u: 'd' | 'm') => { if (r.k !== 'val') { document.getElementById(id + '-in')?.focus(); return; } const t = warUnit(txt, u); setTxt(t); emit(t, false); };
  const hint = cur === 'none' ? 'Không bảo hành' : txt.trim() ? warHint(txt) : '';
  const pre = (e: React.MouseEvent) => e.preventDefault();
  return (
    <div className="flex flex-wrap items-center gap-1.5" id={id}>
      <span className="inline-flex gap-1">
        <button type="button" id={id + '-inh'} aria-pressed={cur === 'inh'} className={`btn sm ${cur === 'inh' ? 'pri' : ''}`} onMouseDown={pre} onClick={() => set('')}>{inh}</button>
        {iv.k !== 'none' && <button type="button" id={id + '-none'} aria-pressed={cur === 'none'} className={`btn sm ${cur === 'none' ? 'pri' : ''}`} onMouseDown={pre} onClick={() => set('Không')}>Không</button>}
      </span>
      <input id={id + '-in'} className={`fld !w-[150px] ${r.k === 'err' ? '!border-danger' : ''}`} autoComplete="off" aria-label="Thời hạn bảo hành: gõ 12, 7n, 6 tháng, 1 năm" aria-describedby={id + '-h'}
        placeholder="gõ 12 · 7n · 1 năm" value={txt}
        onChange={(e) => { setTxt(e.target.value); emit(e.target.value, true); }}
        onBlur={() => { const x = warParse(txt); if (x.k === 'val') setTxt(x.text); else if (x.k === 'none') setTxt(''); emit(txt, true); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); emit(txt, false); } }} />
      <span className="inline-flex gap-1" role="group" aria-label="Đơn vị">
        {([['d', 'ngày'], ['m', 'tháng']] as const).map(([u, t]) => { const on = r.k === 'val' && r.u === u; return <button key={u} type="button" id={`${id}-u${u}`} aria-pressed={on} className={`btn sm ${on ? 'pri' : ''}`} onMouseDown={pre} onClick={() => unit(u)}>{t}</button>; })}
      </span>
      <span className="flex flex-wrap items-center gap-1 basis-full"><span className="text-[11.5px] text-muted">Gần đây:</span>
        {warRecent().filter((v) => !(iv.k === 'val' && iv.text === v)).map((v, i) => { const x = warParse(v) as { n: number; u: string }; const on = r.k === 'val' && r.text === v; return <button key={v} type="button" id={`${id}-r${i}`} className={`btn sm ${on ? 'pri' : 'ghost'}`} aria-pressed={on} onMouseDown={pre} onClick={() => set(v)}>{x.n}{x.u === 'd' ? ' ngày' : ' th'}</button>; })}
      </span>
      <span id={id + '-h'} aria-live="polite" className={`basis-full text-[11.5px] ${r.k === 'err' ? 'text-danger font-semibold' : 'text-muted'}`}>{hint}</span>
    </div>
  );
}
