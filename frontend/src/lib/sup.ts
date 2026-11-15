/* Hỗ trợ giá v2 (DUYỆT WIREFRAME POS · Hỗ trợ giá v2, pos.html pmKh / pmNow / pmDay; "đồng ý HG-1…HG-5", 2026-10-25):
   nhãn khung giá lúc bán, ngày đủ năm + "n ngày trước", giá cùng khung đó ở hiện tại. */
import type { Kh, Line, Pm } from './types';
import { calc, fmt } from './pricing';

const pc = (x: number) => String(Math.round(x * 1000) / 10).replace('.', ',') + '%';
/* ngày của lần mua: at (máy chủ, đủ năm) hoặc dd/mm cũ (năm nay, chưa tới thì năm trước) */
export function pmDate(x: Pick<Pm, 'at' | 'd'>, now = new Date()) {
  let d: Date;
  if (x.at) { const [y, m, dd] = x.at.split('-').map(Number); d = new Date(y, m - 1, dd); } else {
    const [dd, m] = x.d.split('/').map(Number); d = new Date(now.getFullYear(), m - 1, dd); if (d > now) d.setFullYear(d.getFullYear() - 1);
  }
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate()), z = (n: number) => String(n).padStart(2, '0');
  return { full: `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()}`, dm: `${z(d.getDate())}/${z(d.getMonth() + 1)}`, ago: Math.round((+t - +d) / 864e5) };
}
export const khG = (x: Pm) => x.k?.g ?? x.g ?? '';
export function khLabel(x: Pm) {
  const k = x.k; if (!k) return 'chưa rõ khung';
  if (k.t === 'nhom') return 'Giá ' + khG(x);
  if (k.t === 'bac') return `Bậc ≥ ${String(k.min).replace('.', ',')} · ${khG(x)}`;
  if (k.t === 'bg') return (k.no?.startsWith('DH') ? 'Giá đơn đặt ' : 'Giá báo giá ') + k.no;
  return `Sửa tay (${x.p >= k.lp! ? '+' : '−'}${pc(Math.abs(x.p / k.lp! - 1))} so với niêm yết ${fmt(k.lp!)})`;
}
/* "Nay": giá cùng khung lúc đó ở hiện tại (bậc: cùng SL lần đó; sửa tay / theo phiếu: niêm yết nhóm lúc đó) */
export function khNow(l: Pick<Line, 'pid' | 'vid' | 'unit'>, x: Pm | null): { v: number; lb: string } | null {
  const k: Kh | null | undefined = x?.k, g = x ? khG(x) : '';
  if (!x || !k || !g) return null;
  const v = calc({ ...l, qty: k.t === 'bac' ? x.q : 1, override: null }, g).unitPrice;
  return { v, lb: k.t === 'bac' ? `Bậc ≥ ${String(k.min).replace('.', ',')} · ${g} nay` : `Giá ${g} nay` };
}
