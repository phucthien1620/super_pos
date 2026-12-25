/* DV-15 ("đồng ý" 2026-12-06, wireframe dv-15.html W1–W3): SĐT của phiếu sửa / BH — số chính + tối đa 2 số phụ có ghi chú (chỉ lưu trên phiếu).
   Khách có hồ sơ ≥ 2 số: chọn số chính (nút tròn) + tick số đưa lên phiếu; "+ Số khác chỉ cho phiếu này" không đổi hồ sơ. Dùng ở Tiếp nhận và Sửa SĐT. */
import { useRef } from 'react';
import { Plus, X } from 'lucide-react';
import type { Phone } from '../lib/party';

export interface P { n: string; lb: string }
const dg = (s: string) => s.replace(/\D/g, ''), d9 = (s: string) => dg(s).slice(-9);
/* mặc định khách hồ sơ: các số khác số chính, tối đa 2 */
export const phsDef = (hs: Phone[], main: string): P[] => hs.filter((p) => d9(p.n) !== d9(main)).slice(0, 2).map((p) => ({ n: p.n, lb: p.lb === 'Chính' ? '' : p.lb }));
/* lỗi từng số phụ (như máy chủ): 9–11 chữ số, không trùng số chính / số trước */
export const phErr = (main: string, ps: P[]) => ps.map((p, k) => {
  if (!p.n.trim()) return '';
  if (dg(p.n).length < 9 || dg(p.n).length > 11) return 'Cần 9–11 chữ số';
  return [main, ...ps.slice(0, k).map((x) => x.n)].some((x) => dg(x) && d9(x) === d9(p.n)) ? 'Trùng số đã ghi' : '';
});
export const phOut = (ps: P[]) => ps.filter((p) => p.n.trim()).map((p) => ({ n: p.n.trim(), lb: p.lb.trim() }));

export function ScPhones({ sf, main, ps, hs = [], onMain, onPs }: { sf: string; main: string; ps: P[]; hs?: Phone[]; onMain: (n: string) => void; onPs: (ps: P[]) => void }) {
  const box = useRef<HTMLDivElement>(null), er = phErr(main, ps);
  const inHs = (n: string) => !!dg(n) && hs.some((h) => d9(h.n) === d9(n));
  const set = (k: number, o: Partial<P>) => onPs(ps.map((p, j) => (j === k ? { ...p, ...o } : p)));
  const addRow = () => { onPs([...ps, { n: '', lb: '' }]); setTimeout(() => box.current?.querySelector<HTMLInputElement>(`#sn-px${sf}-${ps.length}`)?.focus()); };
  return (
    <div ref={box} className="flex flex-col gap-1.5 min-w-0" data-testid={'sn-phs' + sf}>
      {hs.length > 1 && <div role="group" aria-label="SĐT trong hồ sơ khách" className="flex flex-col min-w-0" data-testid={'sn-hs' + sf}>
        <span className="lbl">SĐT dùng cho phiếu (hồ sơ có {hs.length} số)</span>
        {hs.map((h) => { const on = d9(h.n) === d9(main), ck = on || ps.some((p) => d9(p.n) === d9(h.n)), full = ps.filter((p) => p.n.trim()).length >= 2;
          return <div key={h.n} className="flex items-center gap-2 min-h-11 border-b border-line text-[13px] min-w-0">
            <input type="radio" name={'sn-main' + sf} aria-label={'Số chính ' + h.n} checked={on} className="size-4 flex-none" onChange={() => { onMain(h.n); onPs(ps.filter((p) => d9(p.n) !== d9(h.n))); }} />
            <input type="checkbox" aria-label={'Ghi lên phiếu ' + h.n} checked={ck} disabled={on || (!ck && full)} className="size-4 flex-none"
              onChange={(e) => onPs(e.target.checked ? [...ps.filter((p) => p.n.trim()), { n: h.n, lb: h.lb === 'Chính' ? '' : h.lb }] : ps.filter((p) => d9(p.n) !== d9(h.n)))} />
            <span className="min-w-0 truncate"><b className="num">{h.n}</b> · {h.lb}</span>{on && <span className="tag ml-auto flex-none max-[419px]:hidden">số chính</span>}
          </div>; })}
      </div>}
      {ps.map((p, k) => !inHs(p.n) && <div key={k} className="flex flex-col gap-0.5 min-w-0">
        <div className="flex flex-wrap gap-1.5 min-w-0">
          <input id={`sn-px${sf}-${k}`} className={`fld flex-[1_1_150px] min-w-0 ${er[k] ? '!border-danger' : ''}`} inputMode="tel" aria-label={`SĐT khác ${k + 1}`} aria-invalid={!!er[k] || undefined}
            aria-describedby={er[k] ? `sn-pe${sf}-${k}` : undefined} placeholder="SĐT khác" value={p.n} onChange={(e) => set(k, { n: e.target.value })} />
          <span className="flex gap-1.5 flex-[1_1_150px] min-w-0">
            <input id={`sn-pl${sf}-${k}`} className="fld flex-1 min-w-0" maxLength={30} aria-label={`Ghi chú số ${k + 1}`} placeholder="ghi chú: vợ, nơi làm…" value={p.lb} onChange={(e) => set(k, { lb: e.target.value })} list="sn-plb" />
            <button type="button" className="btn ib flex-none" aria-label={`Bỏ số ${p.n || k + 1}`} onClick={() => onPs(ps.filter((_, j) => j !== k))}><X /></button></span>
        </div>
        {er[k] && <span id={`sn-pe${sf}-${k}`} className="text-[12px] text-danger font-semibold" role="alert">{er[k]}</span>}
      </div>)}
      <datalist id="sn-plb">{['vợ', 'chồng', 'con', 'nơi làm', 'người nhà'].map((x) => <option key={x} value={x} />)}</datalist>
      {ps.length < 2 && <button type="button" className="btn sm self-start border-dashed max-w-full !whitespace-normal" id={'sn-padd' + sf} onClick={addRow}>
        <Plus />{hs.length ? 'Số khác chỉ cho phiếu này' : 'SĐT khác'} (còn {2 - ps.length})</button>}
    </div>
  );
}
