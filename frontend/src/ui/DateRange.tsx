/* MH-3 (DUYỆT WIREFRAME 2026-11-01, "đồng ý MH-C3"): lọc ngày Hôm nay · 7 ngày · 30 ngày (mặc định) · Tháng này · Tháng trước · Chọn từ… đến….
   off = số ngày so với hôm nay (âm = trước), như Phiếu nhập / Đơn mua / Trả NCC. Máy nhớ lựa chọn gần nhất (localStorage, theo từng màn). */
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Drop } from './Drop';

export interface Mr { k: 'hn' | '7' | '30' | 'thang' | 'truoc' | 'chon'; a?: string; b?: string }
const KS: [Mr['k'], string][] = [['hn', 'Hôm nay'], ['7', '7 ngày'], ['30', '30 ngày'], ['thang', 'Tháng này'], ['truoc', 'Tháng trước'], ['chon', 'Chọn…']];
const p2 = (n: number) => String(n).padStart(2, '0');
const isoOf = (off: number) => { const d = new Date(); d.setDate(d.getDate() + off); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const offOf = (iso: string) => { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((new Date(iso + 'T00:00:00').getTime() - t.getTime()) / 864e5); };
const dm = (off: number) => isoOf(off).slice(8, 10) + '/' + isoOf(off).slice(5, 7);

export function mrRange(m: Mr, now = new Date()): [number, number] {
  const d = now.getDate(), prev = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  return m.k === 'hn' ? [0, 0] : m.k === '7' ? [-6, 0] : m.k === '30' ? [-29, 0] : m.k === 'thang' ? [1 - d, 0] : m.k === 'truoc' ? [1 - d - prev, -d]
    : [m.a ? offOf(m.a) : -36500, m.b ? offOf(m.b) : 0];
}
/* BC-1: chữ cho nhãn lọc đang bật trên điện thoại; 30 ngày là mặc định (không tính là đang lọc) */
export const mrTxt = (m: Mr) => (m.k === 'chon' ? (m.a ? dm(offOf(m.a)) : '…') + '–' + (m.b ? dm(offOf(m.b)) : 'nay') : KS.find((x) => x[0] === m.k)![1]);
export const inMr = (m: Mr, off: number) => { const [a, b] = mrRange(m); return off >= a && off <= b; };

export function useMr(key: string) {
  const [m, set0] = useState<Mr>(() => { try { return JSON.parse(localStorage.getItem('spos.mr.' + key) ?? '') as Mr; } catch { return { k: '30' }; } });
  const set = (x: Mr) => { set0(x); try { localStorage.setItem('spos.mr.' + key, JSON.stringify(x)); } catch { /* chế độ riêng tư */ } };
  return [m, set] as const;
}

/* MH-13 W1: compact = một nút "30 ngày ▾" mở menu cùng các lựa chọn (giữ id mr-*) */
export function DateRange({ m, set, note, compact }: { m: Mr; set: (m: Mr) => void; note?: string; compact?: boolean }) {
  const [a, b] = mrRange(m);
  if (compact) return (
    <div data-testid="mr-bar" role="group" aria-label="Lọc theo ngày" className="flex-none">
      <Drop label={<>{mrTxt(m)}<ChevronDown className="size-3.5" /></>} className="btn sm" testid="mr-btn" title={`${a < -36000 ? 'mọi ngày' : dm(a)} → ${dm(b)}${note ? ' · ' + note : ''}`} wide>
        <div role="radiogroup" aria-label="Khoảng ngày" className="flex flex-col">{KS.map(([k, n]) => (
          <button key={k} type="button" id={'mr-' + k} role="radio" aria-checked={m.k === k} data-close={k === 'chon' ? undefined : ''}
            className={`flex items-center min-h-10 px-2.5 rounded-md text-left cursor-pointer hover:bg-surface-2 focus-visible:bg-surface-2 ${m.k === k ? 'font-bold bg-soft text-soft-ink' : ''}`}
            onClick={() => set(k === 'chon' ? { k, a: m.a ?? isoOf(-29), b: m.b ?? isoOf(0) } : { k })}>{n}</button>))}</div>
        {m.k === 'chon' && <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-1.5 p-1.5 text-[12px]">
          <label htmlFor="mr-a">Từ</label><input type="date" id="mr-a" className="fld" value={m.a ?? ''} max={m.b} onChange={(e) => set({ ...m, a: e.target.value })} />
          <label htmlFor="mr-b">đến</label><input type="date" id="mr-b" className="fld" value={m.b ?? ''} min={m.a} onChange={(e) => set({ ...m, b: e.target.value })} /></div>}
        <span className="text-[11.5px] text-muted px-2.5 py-1" data-testid="mr-txt">{a < -36000 ? 'mọi ngày' : dm(a)} → {dm(b)}{note ? ' · ' + note : ''}</span>
      </Drop>
    </div>
  );
  return (
    <div className="flex flex-wrap items-center gap-1.5 basis-full" data-testid="mr-bar" role="group" aria-label="Lọc theo ngày">
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Khoảng ngày">{KS.map(([k, n]) => (
        <button key={k} id={'mr-' + k} role="radio" aria-checked={m.k === k} className={`btn sm ${m.k === k ? 'pri' : ''}`}
          onClick={() => set(k === 'chon' ? { k, a: m.a ?? isoOf(-29), b: m.b ?? isoOf(0) } : { k })}>{n}</button>))}</div>
      {m.k === 'chon' && <>
        <label className="text-[12px] flex items-center gap-1">Từ <input type="date" id="mr-a" className="fld !w-auto" value={m.a ?? ''} max={m.b} onChange={(e) => set({ ...m, a: e.target.value })} /></label>
        <label className="text-[12px] flex items-center gap-1">đến <input type="date" id="mr-b" className="fld !w-auto" value={m.b ?? ''} min={m.a} onChange={(e) => set({ ...m, b: e.target.value })} /></label></>}
      <span className="text-[11.5px] text-muted" data-testid="mr-txt">{a < -36000 ? 'mọi ngày' : dm(a)} → {dm(b)}{note ? ' · ' + note : ''}</span>
    </div>
  );
}
