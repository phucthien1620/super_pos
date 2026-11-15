/* GH-1 hẹn giờ giao (DUYỆT WIREFRAME 2026-11-01): chuỗi "YYYY-MM-DD", "YYYY-MM-DD 14:30" hoặc "YYYY-MM-DD Chiều" (lưu ở Ship.when, delivery.when).
   Khung Sáng / Chiều / Tối: hạn = cuối khung (12:00 / 18:00 / 21:00). Chỉ có ngày → không nhắc. */
export const PARTS = ['Sáng', 'Chiều', 'Tối'] as const;
const END: Record<string, string> = { Sáng: '12:00', Chiều: '18:00', Tối: '21:00' };
export const DUE = 30; /* GH-2: nhắc từ 30 phút trước giờ hẹn */

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (n: number, now = new Date()) => { const d = new Date(now); d.setDate(d.getDate() + n); return iso(d); };
/* giờ gõ tay, không cần dấu ":" (GH-1 sửa 2026-11-01): 1430 · 930 · 9 · 14 30 · 14:30 · 14h30 · 14h → "HH:MM"; khung giữ nguyên; sai → null */
export function normT(t: string): string | null {
  const s = t.trim(); if (!s) return '';
  const p = PARTS.find((x) => x.toLowerCase() === s.toLowerCase()); if (p) return p;
  const m = /^(\d{1,2})(\d{2})$/.exec(s) ?? /^(\d{1,2})(?:\s*[:hg.,\s]\s*(\d{1,2})?)?$/i.exec(s); if (!m) return null;
  const h = +m[1], mi = +(m[2] ?? 0);
  return h < 24 && mi < 60 ? `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}` : null;
}
export const split = (w?: string) => { const [d = '', t = ''] = (w ?? '').split(' '); return { d, t }; };
export const join = (d: string, t: string) => (d ? (t ? `${d} ${t}` : d) : '');
/* "14:30 hôm nay" · "Chiều mai" · "14:30 03/11" · "" */
export function whenTxt(w?: string, now = new Date()): string {
  const { d, t } = split(w); if (!d) return '';
  const day = d === iso(now) ? 'hôm nay' : d === plus(1, now) ? 'mai' : d.split('-').reverse().slice(0, 2).join('/');
  return t ? `${t} ${day}` : day;
}
/* số phút còn tới giờ hẹn (âm = trễ); không có giờ → null */
export function dueMin(w?: string, now = new Date()): number | null {
  const { d, t } = split(w), hm = END[t] ?? t;
  if (!d || !/^\d\d:\d\d$/.test(hm)) return null;
  return Math.round((new Date(`${d}T${hm}:00`).getTime() - now.getTime()) / 60000);
}
export const dueTxt = (m: number) => (m < 0 ? `Trễ ${fmtM(-m)}` : `Còn ${fmtM(m)}`);
const fmtM = (m: number) => (m >= 1440 ? `${Math.floor(m / 1440)} ngày${m % 1440 >= 60 ? ' ' + Math.floor((m % 1440) / 60) + ' giờ' : ''}` /* FX-4: quá 24 giờ đọc theo ngày */
  : m >= 60 ? `${Math.floor(m / 60)} giờ${m % 60 ? ' ' + (m % 60) + ' phút' : ''}` : `${m} phút`);
export const dayOpts = (now = new Date()) => [['hn', 'Hôm nay', iso(now)], ['mai', 'Mai', plus(1, now)]] as const;
