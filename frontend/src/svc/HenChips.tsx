/* HEN-1 1a (DUYỆT WIREFRAME hen-pg.html W1): hẹn trả phiếu có món Thay vật tư — Khách chờ lấy ngay · Hôm nay · Mai (mặc định) · Chọn ngày…
   (+ Sau khi kiểm tra khi phiếu lẫn món Sửa chữa / Bảo hành). ←/→ đổi lựa chọn (radio group, một điểm Tab). Dùng ở Tiếp nhận và "Khách để máy lại". */
import type { KeyboardEvent } from 'react';

export type HK = 'now' | 'today' | 'mai' | 'day' | 'later';
const plus = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv');
/* gửi máy chủ: cho = khách đứng chờ (máy chủ đặt hẹn hôm nay) */
export const henOut = (k: HK, d: string) => ({ hen: k === 'now' || k === 'today' ? plus(0) : k === 'mai' ? plus(1) : k === 'day' ? d || plus(3) : '', ...(k === 'now' ? { cho: true } : {}) });

export function HenChips({ id, k, d, mix, set }: { id: string; k: HK; d: string; mix?: boolean; set: (k: HK, d: string) => void }) {
  const opts: [HK, string][] = [['now', 'Khách chờ lấy ngay'], ['today', 'Hôm nay'], ['mai', 'Mai'], ['day', 'Chọn ngày…'], ...(mix ? [['later', 'Sau khi kiểm tra'] as [HK, string]] : [])];
  const pick = (v: HK) => { set(v, v === 'day' ? d || plus(3) : d); setTimeout(() => document.querySelector<HTMLElement>(`#${id} [data-hk="${v}"]`)?.focus()); };
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault(); const i = opts.findIndex((o) => o[0] === k); pick(opts[(i + (e.key === 'ArrowRight' ? 1 : opts.length - 1)) % opts.length][0]);
  };
  const ddm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
  return <div className="min-w-0 flex flex-col gap-1" data-testid="hen-chips">
    <span className="lbl" id={id + '-l'}>Hẹn trả</span>
    <div id={id} role="radiogroup" aria-labelledby={id + '-l'} className="flex flex-wrap gap-1.5" onKeyDown={key}>
      {opts.map(([v, t]) => <button key={v} type="button" role="radio" aria-checked={k === v} tabIndex={k === v ? 0 : -1} data-hk={v}
        className={`btn sm max-sm:!min-h-11 max-sm:flex-[1_1_40%] ${k === v ? 'pri' : ''}`} onClick={() => pick(v)}>{t}</button>)}
    </div>
    {k === 'day' && <label className="flex flex-wrap items-center gap-1.5 text-[12.5px]">Ngày hẹn
      <input id={id + '-d'} type="date" className="fld !w-44" min={plus(0)} value={d} onChange={(e) => set('day', e.target.value || plus(3))} /></label>}
    <span className="text-[11.5px] text-muted" data-testid="hen-hint">{k === 'now' ? `Hẹn ${ddm(plus(0))} · khách đang chờ (lên đầu Việc cần làm)` : k === 'later' ? 'Phiếu in "cửa hàng sẽ báo lại sau khi kiểm tra"; kiểm tra xong chưa hẹn → Việc cần làm nhắc ngay'
      : k === 'day' ? 'Chọn ngày hẹn' : `Hẹn ${ddm(henOut(k, d).hen)}`}</span>
  </div>;
}
