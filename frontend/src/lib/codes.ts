/* Lát 0 (DUYỆT WIREFRAME Hàng hoá · Lát 0, 2026-10-19; wireframe _shared/codes.js): mã gọn dùng chung màn Hàng hoá, Hàng mới POS và nhập Excel.
   Bản Python giống hệt: backend/catalog/codes.py (cùng bộ ví dụ kiểm thử codes.test.ts ↔ catalog/test_codes.py).
   normVal: 370w / 370 W → 370W · 1.60 → 1.6 · 1,6 → 1.6. valCode: mã trong SKU khi chưa đặt tay (1.6 → 16 · 370W → 370 · Inox → IN · Thép mạ → TM · M8 → M8).
   codeClash: trùng mã trong một thuộc tính → chặn lưu. codeSugs: gợi ý Mã SP ≤ 8 ký tự từ tên (+ 2 chữ thương hiệu), bỏ mã đã có. */
export const fold = (s?: string) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const UNIT: Record<string, string> = { w: 'W', kw: 'kW', v: 'V', a: 'A', mm: 'mm', cm: 'cm', m: 'm', kg: 'kg', g: 'g', l: 'L', ml: 'ml', hp: 'HP', in: 'in', inch: 'inch' };
const num = (s: string) => { let x = s.replace(',', '.'); if (x.includes('.')) x = x.replace(/0+$/, '').replace(/\.$/, ''); return x; };
export function normVal(v?: string) {
  const s = String(v ?? '').trim().replace(/\s+/g, ' '), m = /^(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)$/.exec(s);
  if (m) return num(m[1]) + (UNIT[m[2].toLowerCase()] ?? m[2]);
  return /^\d+(?:[.,]\d+)?$/.test(s) ? num(s) : s;
}
/* mã đặt tay chỉ giữ chữ / số in hoa không dấu */
export const cleanCode = (s: string) => fold(s.trim()).replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
export function valCode(v: string, pre?: string) {
  let s = String(v ?? '').trim();
  if (pre && s.startsWith(pre)) s = s.slice(pre.length).trim();
  s = fold(s);
  const m = /^(\d+(?:[.,]\d+)?)\s*[a-zA-Z]*$/.exec(s);
  if (m) return m[1].replace(/[.,]/g, '');
  if (/^[a-zA-Z]{1,2}\d/.test(s)) return s.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const w = s.replace(/[^a-zA-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  if (!w.length) return '';
  return w.length === 1 ? w[0].slice(0, 2).toUpperCase() : w.slice(0, 3).map((x) => x[0]).join('').toUpperCase();
}
type CA = { pre?: string; values: string[]; codes?: Record<string, string> };
export const codeOf = (a: CA, v: string) => a.codes?.[v] || valCode(v, a.pre);
/* { mã: [giá trị…] } chỉ các mã bị ≥ 2 giá trị dùng */
export function codeClash(a: CA, extra: string[] = []) {
  const m: Record<string, string[]> = {};
  for (const v of [...a.values, ...extra]) { const c = codeOf(a, v); (m[c] ??= []).includes(v) || m[c].push(v); }
  return Object.fromEntries(Object.entries(m).filter(([, vs]) => vs.length > 1));
}
/* gợi ý mã khác khi trùng: thêm chữ kế của giá trị (TR → TRA), không được thì thêm số */
export function altCode(c: string, v: string, used: string[]) {
  const f = cleanCode(v);
  for (let i = c.length; i < f.length; i++) if (!used.includes(c + f[i])) return c + f[i];
  for (let n = 2; n < 99; n++) if (!used.includes(c + n)) return c + n;
  return c + 'X';
}
export function codeSugs(name: string, brand?: string, used: string[] = []) {
  const w = fold(name).replace(/[^a-zA-Z0-9.,ø ]/gi, ' ').split(/\s+/).filter(Boolean);
  if (!w.length) return [];
  const ini = w.filter((x) => /^[a-zA-Z]/.test(x)).map((x) => x[0].toUpperCase()).join('').slice(0, 4);
  const nm = (w.map((x) => { const m = /(\d+(?:[.,]\d+)?)/.exec(x); return m && !/^[a-zA-Z]{2,}/.test(x) ? m[1].replace(/[.,]/g, '') : null; }).find(Boolean) ?? '').slice(0, 5);
  const b2 = fold(brand).replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase(), out: string[] = [];
  const mk = (sfx: string) => ini.slice(0, Math.max(1, 8 - nm.length - sfx.length)) + nm + sfx;
  const add = (c: string) => { if (c && c.length <= 8 && !out.includes(c) && !used.includes(c)) out.push(c); };
  add(mk(''));
  if (b2) add(mk('-' + b2));
  let n = 2;
  for (; out.length < 3 && n < 20; n++) add(mk('-' + n));
  /* danh mục lớn: gợi ý trên đã dùng hết → số tiếp theo (trước đây rỗng → Gộp hàng / Nhập Excel báo "Thiếu mã SP"); = máy chủ catalog/codes.py */
  for (; !out.length && n < 100000; n++) add(mk('-' + n).length <= 8 ? mk('-' + n) : 'SP' + n);
  return out.slice(0, 3);
}
/* SKU đã in tem giữ nguyên (T-2): mã kiểu cũ (bỏ dấu chấm) khác mã quy tắc mới → ghi thành mã đặt tay */
export const oldCode = (v: string) => v.replace(/\./g, '');
type FA = { key?: string; pre?: string; values: string[]; codes?: Record<string, string> };
/* T-2 (một lần, dữ liệu có từ trước Lát 0): giá trị hàng đang dùng mà mã mới ≠ mã cũ → ghi mã cũ vào mã đặt tay (thuộc tính dùng chung + bản chép trong hàng).
   Bản máy chủ: catalog/migrations/0009_lat0_giu_ma.py */
export function freeze(defs: FA[], attrsOfProducts: FA[][]) {
  for (const as of attrsOfProducts) for (const a of as) {
    const d = defs.find((x) => a.key && x.key === a.key);
    for (const v of a.values) {
      if ((d ?? a).codes?.[v] || a.codes?.[v] || valCode(v, a.pre) === oldCode(v)) continue;
      for (const x of d ? [d, a] : [a]) (x.codes ??= {})[v] = oldCode(v);
    }
  }
  for (const as of attrsOfProducts) for (const a of as) { const d = defs.find((x) => a.key && x.key === a.key); if (d?.codes) a.codes = d.codes; }
}
