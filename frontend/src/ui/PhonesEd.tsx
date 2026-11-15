/* Lát D · D-1 / T-8: ô sửa tối đa 3 SĐT, mỗi dòng [Nhãn (gõ tự do, có gợi ý)] [Tên người (tuỳ chọn)] [Số]; dòng 1 = số chính (in phiếu).
   Một lưới chung cho mọi dòng (cột thẳng hàng); khung hẹp (< 520px: cột Hồ sơ, điện thoại) tự xếp 2 tầng: Nhãn + Tên người trên, Số dưới.
   compact = ô thấp như các ô khác của Hồ sơ NCC. Id ô: {pre}-lb{i} · {pre}-nm{i} · {pre}-n{i} */
import { Fragment } from 'react';
import { PLB, PMAX, type Phone } from '../lib/party';

export function PhonesEd({ pre, value, onChange, rows = PMAX, onEnter, compact }: { pre: string; value: Phone[]; onChange: (ps: Phone[]) => void; rows?: number; onEnter?: () => void; compact?: boolean }) {
  const ps = Array.from({ length: rows }, (_, i) => value[i] ?? { n: '', lb: i ? '' : 'Chính' });
  const put = (i: number, x: Partial<Phone>) => onChange(ps.map((p, j) => (j === i ? { ...p, ...x } : p)));
  const fld = `fld ${compact ? '!h-8' : ''} text-fg min-w-0`;
  return (
    <div className="@container" data-testid={pre + '-phs'} onKeyDown={(e) => { if (e.key === 'Enter' && onEnter && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); onEnter(); } }}>
      <datalist id={pre + '-plb'}>{PLB.map((l) => <option key={l} value={l} />)}</datalist>
      <div className="grid grid-cols-2 gap-x-1.5 gap-y-1.5 @[520px]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.3fr)]">
        {ps.map((p, i) => (
          <Fragment key={i}>
            <input id={`${pre}-lb${i}`} data-ph={i} className={fld} list={pre + '-plb'} aria-label={`Nhãn SĐT ${i + 1}`} placeholder={`Nhãn ${i + 1}`} value={p.lb} onChange={(e) => put(i, { lb: e.target.value })} />
            <input id={`${pre}-nm${i}`} className={fld} aria-label={`Tên người giữ SĐT ${i + 1}`} placeholder="Tên người (tuỳ chọn)" value={p.nm ?? ''} onChange={(e) => put(i, { nm: e.target.value })} />
            <input id={`${pre}-n${i}`} className={`${fld} col-span-2 @[520px]:col-span-1 num`} inputMode="tel" aria-label={`SĐT ${i + 1}`} placeholder={i ? `SĐT ${i + 1} (tuỳ chọn)` : 'SĐT chính (in phiếu)'} value={p.n} onChange={(e) => put(i, { n: e.target.value })} />
          </Fragment>
        ))}
      </div>
    </div>
  );
}
