/* PKH-1 ("đồng ý" 2026-12-02, wireframe pos-kh.html): SĐT khách mua nhanh trùng hồ sơ (9 số cuối, cả số phụ; đủ 9 số mới dò) · tách tên / SĐT từ chữ gõ để thêm khách mới */
import { customers } from '../data/mock';
import { phonesOf } from './party';
import type { Customer } from './types';

const dg = (s: string) => s.replace(/\D/g, '');
export const ph9 = (s: string) => { const d = dg(s); return d.length >= 9 ? d.slice(-9) : ''; };
/* PKH-2 ("đồng ý" 2026-12-02, wireframe pkh-2.html W1): gõ từ 6 số → gợi ý ≤ 20 khách, khớp dãy số ở bất kỳ vị trí (cả số phụ, +84 = 0), mua gần nhất lên đầu */
const n0 = (s: string) => { const d = dg(s); return d.length === 11 && d.startsWith('84') ? '0' + d.slice(2) : d; };
export const lastBuy = (c: Customer) => Object.values(c.pm ?? {}).flat().reduce((m, x) => { const [d, mo] = x.d.split('/'); return Math.max(m, +mo * 100 + +d); }, 0);
export interface PhHit { c: Customer; n: string; lb: number }
export function phoneSuggest(ph: string, list: Customer[] = customers, max = 20): PhHit[] {
  const k = n0(ph); if (k.length < 6) return [];
  const r: PhHit[] = [];
  for (const c of list) { if (c.type === 'walk') continue; const p = phonesOf(c).find((x) => n0(x.n).includes(k)); if (p) r.push({ c, n: p.n, lb: lastBuy(c) }); }
  return r.sort((a, b) => b.lb - a.lb).slice(0, max);
}
/* "0912 345 678" + gõ "345678" → [["0912 ", false], ["345 678", true]] (tô đậm phần khớp, giữ khoảng trắng / dấu của số đã lưu) */
export function phoneHi(n: string, ph: string): [string, boolean][] {
  const k = n0(ph), conv = n0(n) !== dg(n), at = n0(n).indexOf(k); if (!k || at < 0) return [[n, false]];
  const out: [string, boolean][] = []; let j = -1;
  for (const ch of n) {
    const dig = /\d/.test(ch); if (dig) j++;
    const i = conv ? (j < 2 ? -9 : j - 1) : j /* +84: số 0 ảo không tô */, on = dig ? i >= at && i < at + k.length : i >= at && i < at + k.length - 1; /* dấu cách giữa hai số khớp cũng đậm */
    const L = out[out.length - 1]; if (L && L[1] === on) L[0] += ch; else out.push([ch, on]);
  }
  return out;
}
export function phoneMatch(ph: string, list: Customer[] = customers): Customer[] {
  const k = ph9(ph); if (!k) return [];
  return list.filter((c) => c.type !== 'walk' && phonesOf(c).some((p) => ph9(p.n) === k));
}
/* "Anh Tùng 0912 999 888" → { name: 'Anh Tùng', phone: '0912 999 888' }: gom cụm số ở cuối (hoặc đầu) chuỗi tới khi đủ 10 số (tối đa 11, VD +84…);
   tên có số ("Chị Ba 1280 0912 709 280") không bị nuốt vào SĐT; chưa đủ 9 số → cả chuỗi là tên */
export function splitNP(q: string): { name: string; phone: string } {
  const ts = q.trim().split(/\s+/).filter(Boolean), isN = (t: string) => /^\+?[\d.\-]+$/.test(t) && /\d/.test(t);
  const take = (xs: string[]) => { const a: string[] = []; let d = 0; for (const t of xs) { if (!isN(t) || d + dg(t).length > 11) break; a.push(t); d += dg(t).length; if (d >= 10) break; } return d >= 9 ? a : []; };
  const end = take([...ts].reverse()).reverse(), beg = end.length ? [] : take(ts);
  const ph = end.length ? end : beg, rest = end.length ? ts.slice(0, ts.length - end.length) : ts.slice(beg.length);
  return ph.length ? { name: rest.join(' '), phone: ph.join(' ') } : { name: ts.join(' '), phone: '' };
}
