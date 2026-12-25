/* CN-1 cân nặng hàng ("đồng ý" 2026-12-01, wireframe can-nang.html). Chỉ để chở / soạn, KHÔNG tính tiền.
   Đơn vị chính: units[0].kg = cân nặng TỊNH / 1 đơn vị chính (loại: ov.kg). Đơn vị phụ: kgb = cân CẢ BÌ (chỉ khi có bì; trống = hệ số × tịnh).
   Tự tính (không gõ): đơn vị gốc kg → 1 · có đơn vị "Cân" (w, 1 kg = N đơn vị chính) → 1/N · combo / cỡ ra lẻ → cộng thành phần · dịch vụ → không có. */
import { byId, products } from '../data/mock';
import { GO } from './go';
import { kidsOf, ovOf, unitsOf } from './pricing';
import { famOf } from './small';
import type { Product } from './types';

export type KgFrom = 'tay' | 'kg' | 'can' | 'cb' | 'svc';
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
/* cân nặng tịnh gõ tay ở đâu (loại riêng / hàng) */
const typed = (p: Product, vid?: string | null) => ovOf(p, vid)?.kg ?? p.units[0].kg;
export function kgFrom(p: Product, vid?: string | null): KgFrom {
  if (p.svc) return 'svc';
  if (p.cb) return 'cb';
  if (famOf(p) === 'kg' && !p.pour) return 'kg';
  if (unitsOf(p, vid).some((u, i) => i && u.w && u.f > 0)) return 'can';
  return 'tay';
}
/* tịnh / 1 đơn vị chính; null = chưa có · 0 = dịch vụ (không cân) */
export function kgOf(p: Product, vid?: string | null, d = 0): number | null {
  switch (kgFrom(p, vid)) {
    case 'svc': return 0;
    case 'kg': return 1;
    case 'can': { const u = unitsOf(p, vid).find((x, i) => i && x.w && x.f > 0)!; return r6(1 / u.f); }
    case 'cb': {
      if (d > 3) return null;
      let all; try { all = kidsOf(p); } catch { return null; } /* thành phần đã xoá */
      const ks = p.cb!.rl != null ? [all[p.cb!.rl]] : all; /* cỡ ra lẻ: tịnh = phần nguồn (vỏ là bì) */
      let s = 0; for (const k of ks) { if (!k) return null; const x = kgOf(k.c, k.v, d + 1); if (x == null) return null; s += x * k.base; }
      return r6(s);
    }
    default: { const x = typed(p, vid); return x && x > 0 ? x : null; }
  }
}
/* bì / 1 đơn vị chính (chỉ cỡ ra lẻ: vỏ / nắp); null = vỏ chưa có cân nặng */
const biOf = (p: Product): number | null => {
  if (p.cb?.rl == null) return 0;
  let s = 0, all; try { all = kidsOf(p); } catch { return null; }
  for (const [i, k] of all.entries()) { if (i === p.cb.rl) continue; const x = kgOf(k.c, k.v, 1); if (x == null) return null; s += x * k.base; }
  return r6(s);
};
/* hàng cần gõ tay mà chưa có (lọc "Chưa có cân nặng", tỉ lệ ở Cài đặt) */
export const kgNeed = (p: Product) => kgFrom(p) === 'tay';
export function kgMiss(p: Product) {
  if (!kgNeed(p)) return false;
  const vs = p.variants ? Object.keys(p.variants.stock) : [];
  return vs.length ? vs.some((v) => kgOf(p, v) == null) : kgOf(p) == null;
}
/* tỉ lệ hàng cần gõ đã có cân nặng (bỏ hàng tự tính, dịch vụ, Lưu trữ) */
export function kgCover(ps: Product[] = products) {
  const need = ps.filter((p) => p.st !== 'luu' && kgNeed(p)), have = need.filter((p) => !kgMiss(p)).length;
  return { need: need.length, have, pct: need.length ? Math.round((have / need.length) * 100) : 100 };
}

/* cân 1 dòng (đơn vị bất kỳ, số lượng theo đơn vị đó): ship = cân chở (gồm bì), bi = phần bì; null = chưa có */
export function kgLine(p: Product, vid: string | null | undefined, unit: string, qty: number): { ship: number; bi: number } | null {
  const u = unitsOf(p, vid).find((x) => x.n === unit), net = kgOf(p, vid);
  if (net == null || !u) return null; /* đơn vị lạ (VD lít của dòng đong không kèm cỡ lon) → coi như chưa có, không đoán */
  const f = u.f / (unitsOf(p, vid)[0]?.f || 1);
  const pu = p.units.find((x) => x.n === u.n), own = p.ch?.u === false && !!p.variants;
  if (u !== unitsOf(p, vid)[0] && u.kgb && (own || !pu || pu.f === u.f)) { const ship = r6(u.kgb * qty); return { ship, bi: r6(Math.max(0, ship - net * f * qty)) }; }
  const b = biOf(p); if (b == null) return null;
  return { ship: r6((net + b) * f * qty), bi: r6(b * f * qty) };
}
/* bì của đơn vị phụ = cả bì − hệ số × tịnh (chỉ hiện "30 kg hàng + bì 0,8 kg"); null = không có bì / chưa đủ số */
export function kgBi(net: number | null | undefined, f: number, kgb: number | null | undefined) {
  if (!net || !kgb) return null;
  return r6(kgb - net * f);
}

export interface KgRow { pid: string; vid?: string | null; unit: string; qty: number; pour?: { size: number } | null /* đong lẻ sơn: qty là lít, size lít / lon */ }
export interface KgSum { kg: number; bi: number; miss: number; tay: number; n: number }
/* tổng chở: dòng chưa có cân nặng (miss) tách dòng gõ tay / món ngoài danh mục (tay) */
export function kgSum(rows: KgRow[]): KgSum {
  const o: KgSum = { kg: 0, bi: 0, miss: 0, tay: 0, n: rows.length };
  for (const r of rows) {
    let p: Product | undefined; try { p = r.pid === GO ? undefined : byId(r.pid); } catch { p = undefined; }
    if (!p) { o.tay++; continue; }
    const x = r.pour?.size ? (() => { const n = kgOf(p, r.vid); return n == null ? null : { ship: r6((n / r.pour!.size) * r.qty), bi: 0 }; })() : kgLine(p, r.vid, r.unit, r.qty);
    if (!x) { o.miss++; continue; }
    o.kg += x.ship; o.bi += x.bi;
  }
  o.kg = r6(o.kg); o.bi = r6(o.bi);
  return o;
}

/* hiển thị: dưới 1 kg ghi gam; 1.250,5 kg */
export function kgTxt(x: number): string {
  if (x > 0 && x < 1) return `${Math.round(x * 1000)} g`;
  const [a, b] = (Math.round(x * 1000) / 1000).toFixed(3).replace(/0+$/, '').replace(/\.$/, '').split('.');
  return `${a.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${b ? ',' + b : ''} kg`;
}
/* dòng tổng (phiếu giao / soạn / nhập): "Tổng chở ~ 61,6 kg (gồm bì 1,6 kg · 2 dòng chưa có: 1 hàng / 1 gõ tay)" */
export function kgSumTxt(s: KgSum, lead = 'Tổng chở'): string {
  const parts = [s.bi > 0 ? `gồm bì ${kgTxt(s.bi)}` : '', s.miss + s.tay ? `${s.miss + s.tay} dòng chưa có: ${[s.miss ? s.miss + ' hàng' : '', s.tay ? s.tay + ' gõ tay' : ''].filter(Boolean).join(' / ')}` : ''].filter(Boolean);
  return `${lead} ~ ${kgTxt(s.kg)}${parts.length ? ` (${parts.join(' · ')})` : ''}`;
}
/* đọc chữ: "740g" · "0,74" · "1,2 kg" · "2 lạng" · "1.250" (dấu chấm hàng nghìn khi đủ 3 số sau) → kg; '' → null; sai → NaN */
export function kgParse(s: string): number | null {
  const t = String(s ?? '').trim().toLowerCase().replace(/\s+/g, '');
  if (!t) return null;
  const m = /^(\d+(?:[.,]\d+)*)(g|gam|gr|lạng|lang|kg|ký|ky|tấn|tan)?$/.exec(t);
  if (!m) return NaN;
  let n = m[1];
  n = /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(n) /* lỗi 2026-12-05: "0.500" = 0,5 kg, không phải 500 kg */ ? n.replace(/\./g, '').replace(',', '.') : n.replace(',', '.');
  const x = Number(n), k = { g: 0.001, gam: 0.001, gr: 0.001, 'lạng': 0.1, lang: 0.1, 'tấn': 1000, tan: 1000 }[m[2] ?? ''] ?? 1;
  return Number.isFinite(x) ? r6(x * k) : NaN;
}

/* shop.kgShow: công tắc chung + từng nơi (giỏ POS / phiếu giao / phiếu soạn / phiếu nhập - đơn NCC); mặc định tắt */
export type KgPlace = 'pos' | 'pg' | 'ps' | 'pn';
export type KgShow = Partial<Record<'on' | KgPlace, boolean>>;
export const kgOn = (ks: KgShow | undefined, w: KgPlace) => !!ks?.on && ks[w] !== false;
/* dòng tổng in phiếu (rỗng khi tắt / không dòng nào) */
export const kgRow = (ks: KgShow | undefined, w: KgPlace, rows: KgRow[]): [string, string, ''][] => (kgOn(ks, w) && rows.length ? [[kgSumTxt(kgSum(rows)), '', '']] : []);

/* CN-1 W3 "Tách cân nặng từ Thông số / Tên": chỉ gợi ý hàng cần gõ mà chưa có; người duyệt từng dòng.
   Thông số "Trọng lượng: 5,2 kg" → kg / đơn vị chính · Tên "bao 40kg" (đơn vị chính không phải kg) → 40 · hàng lít: "d=1.3" / "tỷ trọng 1,3" → kg / lít */
const n4 = (s: string) => Number(s.replace(',', '.'));
export function kgGuess(p: Product): { v: number; from: 'spec' | 'name' | 'alias'; hit: string } | null {
  if (!kgNeed(p) || kgOf(p) != null) return null;
  if (famOf(p) === 'l') {
    for (const f of ['alias', 'spec', 'name'] as const) { const m = /(?:\bd|tỷ trọng|ty trong)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i.exec(p[f] ?? ''); if (m && n4(m[1]) > 0.3 && n4(m[1]) < 3) return { v: n4(m[1]), from: f, hit: m[0] }; }
    return null;
  }
  const w = /(?:trọng lượng|khối lượng|cân nặng|\bkl|\btl)\s*(?:tịnh)?\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(kg|g|gam)\b/i.exec(p.spec ?? '');
  if (w) return { v: r6(n4(w[1]) * (w[2].toLowerCase() === 'kg' ? 1 : 0.001)), from: 'spec', hit: w[0] };
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|g|gam)\b/i.exec(p.name);
  if (m) return { v: r6(n4(m[1]) * (m[2].toLowerCase() === 'kg' ? 1 : 0.001)), from: 'name', hit: m[0] };
  return null;
}
