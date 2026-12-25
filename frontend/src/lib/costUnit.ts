/* VDV-1 ("đồng ý" 2026-11-24, wireframe vdv-1.html): nhập vốn theo đơn vị mua / bán — vốn vẫn LƯU theo đơn vị chính.
   Ô hồ sơ / POS: số + ô chọn đơn vị (chọn sẵn đơn vị mua mặc định). Ô bảng Hàng hoá: "300000 thùng" · "300k t" · "45000 cay" (tên đơn vị
   sau khoảng trắng, không dấu, chữ đầu cũng được). Không khoảng trắng = như cũ (số hoặc mã chữ giá vốn). Chia không hết giữ 2 số lẻ (R1 a). */
import { ccNum } from './cc';
import { fmt, unitsOf } from './pricing';
import { norm } from './search';
import type { Product, Unit } from './types';

export const r2 = (n: number) => Math.round(n * 100) / 100;
/* đơn vị chọn được cho ô vốn (của loại nếu có); 1 đơn vị = không có ô chọn */
export const costUnits = (p: Product, vid?: string | null): Unit[] => unitsOf(p, vid);
/* R2 (a): đơn vị mua mặc định; không có / không thuộc danh sách → đơn vị chính */
export const costU0 = (p: Product, vid?: string | null) => { const us = costUnits(p, vid); return us.find((u) => u.n === p.buyUnit) ?? us[0]; };
/* số tiền: "300.000" · "300k" (nghìn) · mã chữ giá vốn như cũ */
const amt = (s: string) => { const m = /^(\d+(?:[.,]\d+)?)k$/i.exec(s.trim()); return m ? Math.round(+m[1].replace(',', '.') * 1000) : ccNum(s); };
/* tìm đơn vị theo chữ gõ: trùng tên (không dấu) hoặc đúng một đơn vị bắt đầu bằng chữ đó */
export function unitBy(us: Unit[], w: string) {
  const t = norm(w).trim();
  if (!t) return undefined;
  const ex = us.find((u) => norm(u.n) === t);
  if (ex) return ex;
  const pre = us.filter((u) => norm(u.n).startsWith(t));
  return pre.length === 1 ? pre[0] : undefined;
}
export type CostRead = { v: number; u: Unit; raw: number } | { err: string } | null;
/* đọc ô vốn: u = đơn vị đã chọn ở ô chọn (hồ sơ / POS); không có thì đọc đuôi " tên đơn vị" (bảng Hàng hoá) */
export function costRead(p: Product, s: string, vid?: string | null, u?: Unit): CostRead {
  const t = s.trim();
  if (!t) return null;
  const us = costUnits(p, vid);
  let num = t, unit = u ?? us[0];
  const m = !u && us.length > 1 ? /^(.*\S)\s+([^\d\s.,]+)$/.exec(t) : null;
  if (m && /\d/.test(m[1])) {
    const x = unitBy(us, m[2]);
    if (!x) return { err: `không có đơn vị "${m[2]}" (có: ${us.map((y) => y.n).join(', ')})` };
    num = m[1]; unit = x;
  }
  const raw = amt(num);
  return { raw, u: unit, v: r2(raw / (unit.f || 1)) };
}
/* dòng quy đổi "= 12.500 / lon · 1 thùng = 24 lon"; null khi đã là đơn vị chính */
export const costEq = (p: Product, r: CostRead, vid?: string | null) => {
  if (!r || 'err' in r || r.u.f === 1) return null;
  const m = costUnits(p, vid)[0].n;
  return `= ${vnum(r.v)} / ${m} · 1 ${r.u.n} = ${String(r.u.f).replace('.', ',')} ${m}`;
};
/* số có tối đa 2 số lẻ kiểu Việt: 12.916,67 */
export const vnum = (n: number) => { const i = Math.trunc(n), d = Math.round(Math.abs(n - i) * 100); return fmt(i) + (d ? ',' + String(d).padStart(2, '0') : ''); };
/* ghi chú nhật ký vốn: "310.000/thùng" (máy chủ nối vào nguồn, tối đa 40 ký tự) */
export const costNoteOf = (r: CostRead) => (r && !('err' in r) && r.u.f !== 1 ? `${fmt(r.raw)}/${r.u.n}` : '');
