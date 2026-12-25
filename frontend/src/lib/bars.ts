/* H7 Mã số + H8 mã vạch (DUYỆT WIREFRAME Hàng hoá 2026-10-11, hang-hoa.html nextNo / autoBar / issueBars / barOwner; "đồng ý T-1…T-6").
   Cùng quy tắc với backend/catalog/bars.py: máy chủ cấp Mã số + mã tự sinh khi lưu; ở đây chỉ cấp cho bản dữ liệu giả (issue) và để hiện / tìm / quét. */
import { match, unVn } from './search';
import type { Bar, Product } from './types';

/* tiền tố + số Mã số đã cấp (bản thật: máy chủ gửi kèm danh mục, chỉ Chủ đổi tiền tố) */
export const codes = { noPre: 'HH', barPre: '20', seq: 0 };

export const ean = (s12: string) => { let t = 0; for (let i = 0; i < 12; i++) t += +s12[i] * (i % 2 ? 3 : 1); return s12 + ((10 - (t % 10)) % 10); };
export const autoBar = (pre: string, no: string, vno = 0) => ean((pre + no.replace(/\D/g, '').slice(-5).padStart(5, '0') + String(vno).padStart(3, '0')).padEnd(12, '0').slice(0, 12));
export const noNext = (pre = codes.noPre) => pre + String(codes.seq + 1).padStart(5, '0');
/* Mã số của loại = Mã số hàng + số thứ tự khai 2 chữ số */
export const noOf = (p: Product, k?: string | null) => (!p.no ? '' : k ? (p.variants?.no?.[k] ? `${p.no}-${String(p.variants.no[k]).padStart(2, '0')}` : '') : p.no);
export const barsOf = (p: Product, k?: string | null) => (p.bars ?? []).filter((b) => b.k === (k || ''));
/* mã chính = mã đầu của cả hàng (hãng trước tự sinh): cột Mã vạch Excel, chỗ cũ chỉ hiện 1 mã */
export const headOf = (p: Product) => barsOf(p, '').find((b) => b.src !== 'auto')?.c ?? barsOf(p, '')[0]?.c ?? (p.bars ?? []).find((b) => b.src !== 'auto')?.c ?? '';
export const SRCN: Record<Bar['src'], string> = { hang: 'mã hãng', cu: 'mã cũ', auto: 'tự sinh' };
/* mã hãng gõ / quét: 8–14 chữ số (EAN-8 … ITF-14) */
export const barOk = (c: string) => /^\d{8,14}$/.test(c);

/* ô tìm (H7 / H8 + HH-3 DUYỆT WIREFRAME 2026-11-01): từ gõ từ 4 ký tự khớp mã — toàn chữ số: MỘT PHẦN mã vạch / Mã số (VD 4 số cuối); có chữ: ĐẦU mã (HH0004…).
   Số ngắn ("21") không dò mã: khớp nhầm 828000…21…. Từ còn lại khớp chữ thường (text) → "ống 0021". Mã không để vào chuỗi tìm chung vì lý do trên. */
const allCodes = (p: Product) => [p.no ?? '', ...Object.keys(p.variants?.no ?? {}).map((k) => noOf(p, k)), ...(p.bars ?? []).map((b) => b.c)].filter(Boolean);
/* người dùng 2026-12-06: gõ Mã số bỏ chữ đầu (30820-02 = HH30820-02) */
export const noBare = (c: string) => c.replace(/^[A-Z]+(?=\d)/i, '');
export const noStarts = (c: string, Q: string) => c.toUpperCase().startsWith(Q) || (/^\d/.test(Q) && noBare(c).toUpperCase().startsWith(Q));
export const codePart = (p: Product, t: string) => { const T = t.toUpperCase(); return T.length < 4 ? undefined : allCodes(p).find((c) => (/^\d+$/.test(T) ? c.includes(T) : noStarts(c, T))); }; /* MV: mã chữ không phân biệt hoa thường */
export const codeHit = (p: Product, q: string, text = '') => { const ts = q.trim().split(/\s+/).filter(Boolean); return ts.some((t) => codePart(p, t)) && ts.every((t) => codePart(p, t) || match(t, text)); };
/* HH-3: ô / dòng tìm thấy nhờ mã → "mã vạch 89310000[0004]" (phần khớp tô đậm); null khi từ gõ đã khớp chữ thường */
export function codeShow(p: Product, q: string, text = '') {
  for (const t of q.trim().split(/\s+/)) {
    const c = !match(t, text) && codePart(p, t); if (!c) continue;
    const T = t.toUpperCase(), i = c.toUpperCase().indexOf(T), b = (p.bars ?? []).find((x) => x.c === c);
    return { lb: b?.src === 'cu' ? 'mã cũ' : /^\d+$/.test(c) ? 'mã vạch' : 'Mã số' /* Mã số có tiền tố chữ (HH…) */, a: c.slice(0, i), b: c.slice(i, i + T.length), c: c.slice(i + T.length) };
  }
  return null;
}
/* quét / gõ mã ở POS: mã thuộc hàng · loại · đơn vị nào (bỏ hàng lưu trữ) */
export function findBar(ps: Product[], c: string) {
  const C = c.toUpperCase(); /* MV: mã cũ gõ tay khác hoa thường (khớp đúng trước) */
  for (const eq of [(x: string) => x === c, (x: string) => x.toUpperCase() === C])
    for (const p of ps) for (const b of p.bars ?? []) if (eq(b.c) && (!b.k || p.variants?.stock[b.k] !== undefined)) return { p, k: b.k || null, u: b.u };
  return null;
}
/* QVN-1: chữ quét bị bộ gõ tiếng Việt đổi (VCHL-Ứ207) → bản dịch ngược đầu tiên trúng mã vạch / Mã số / Mã SP; không trúng thì giữ nguyên */
export function scanFix(ps: Product[], q: string) {
  const cs = unVn(q); if (cs.length === 1) return q;
  return cs.find((c) => { const C = c.toUpperCase(); return findBar(ps, c) || ps.some((p) => p.no === C || p.code === C || C.startsWith(p.code + '-') || Object.keys(p.variants?.stock ?? {}).some((k) => noOf(p, k) === C)); }) ?? q;
}
/* mã đã thuộc hàng khác (chặn trùng) */
export function barOwner(ps: Product[], c: string, selfId: string) {
  for (const p of ps) if (p.id !== selfId) for (const b of p.bars ?? []) if (b.c === c) return { p, k: b.k };
  return null;
}

/* bản dữ liệu giả: cấp Mã số (hàng mới), số loại (loại mới), mã tự sinh còn thiếu; bỏ mã của loại đã bỏ. Bản thật máy chủ làm (catalog/bars.issue) */
export function issue(p: Product, all: Product[]) {
  p.bars = (p.bars ?? []).filter((b) => !b.k || p.variants?.stock[b.k] !== undefined);
  if (!p.no) p.no = codes.noPre + String(++codes.seq).padStart(5, '0');
  const V = p.variants, ks = V ? Object.keys(V.stock) : [''];
  if (V) {
    V.no ??= {};
    let n = Math.max(0, ...Object.values(V.no));
    for (const k of ks) V.no[k] ??= ++n;
    p.bars = p.bars.filter((b) => b.k || b.src !== 'auto'); /* thành nhiều loại: bỏ mã tự sinh của cả hàng */
  }
  for (const k of ks) {
    if (p.bars.some((b) => b.src === 'auto' && b.k === k)) continue;
    const c = autoBar(codes.barPre, p.no, k ? V!.no![k] : 0);
    if (!barOwner(all, c, p.id)) p.bars.push({ c, u: p.units[0].n, k, src: 'auto' });
  }
  p.barcode = headOf(p);
}
