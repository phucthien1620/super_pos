/* MH-5 (DUYỆT WIREFRAME 2026-11-01, "đồng ý MH-C5"): chiết khấu NCC theo kỳ. Máy chủ tính kỳ này (cu) / kỳ trước (pv) từ phiếu nhập;
   ở đây chỉ cộng thêm phiếu đang lập ("sau phiếu này") + việc cần làm + hàng KM đã nhận.
   ponytail: phiếu đang lập luôn cộng vào kỳ này (không xét ngày HĐ lùi sang kỳ trước) — hiếm, chỉ là số xem trước. */
import { byId } from '../data/mock';
import { fmt, unitOf } from './pricing';
import type { Draft, PurState, Rc } from './pur';

export type Tier = { at: number; v: number; u: '%' | 'đ' };
export type CkItem = { pid: string; nm: string; unit: string; qty: number; money: number; amt: number; got: Tier | null; nx: Tier | null; need: number };
export type CkEval = { k: string; lbl: string; left: number; base: number; amt: number; miss?: boolean; got?: Tier | null; nx?: Tier | null; need?: number; items?: CkItem[] };
export type CkDone = { k: string; base: number; calc: number; amt: number; how: 'no' | 'tien' | 'hang'; why: string; ref: string; by: string; at: string };
export type CkProg = {
  id: number; sid: string; name: string; per: 'm' | 'q'; kind: 'fix' | 'tien' | 'sl'; redo: boolean; tiers: Tier[]; items: { pid: string; unit: string; tiers: Tier[] }[];
  byK: Record<string, { tiers: Tier[]; items: CkProg['items'] }>; off: boolean; cu: CkEval; pv: CkEval; done: CkDone[];
};

export const KIND = { fix: 'Luôn x% doanh số', tien: 'Mốc tổng tiền', sl: 'Mốc số lượng từng hàng' } as const;
export const HOW = { no: 'Trừ nợ NCC', tien: 'Nhận tiền', hang: 'Nhận hàng' } as const;
export const q2 = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
export const tierTxt = (t: Tier | null | undefined, sl?: string) => (t ? (sl ? q2(t.at) + ' ' + sl : fmt(t.at)) + ' → ' + (t.u === '%' ? q2(t.v) + '%' : fmt(t.v) + 'đ') : '');
const tierOf = (ts: Tier[], x: number) => { let got: Tier | null = null, nx: Tier | null = null; for (const t of ts) { if (x >= t.at) got = t; else if (!nx) nx = t; } return { got, nx }; };
const rew = (t: Tier | null, money: number) => (!t ? 0 : t.u === '%' ? Math.round((money * t.v) / 100) : t.v);
export const ckOf = (S: PurState, sid: string) => (S.ck ?? []).filter((p) => p.sid === sid && !p.off);
export const cfgOf = (p: CkProg, k: string) => (p.redo ? p.byK?.[k] : p);

/* kỳ này + phiếu đang lập: dòng giá > 0 (hàng tặng không tính), tiền đã chia CK tổng; c = calc(S, e) */
export function after(p: CkProg, e: Draft, c: { rows: { amt: number }[]; goods: number; od: number }): CkEval & { now: number } {
  const cu = p.cu, cf = cfgOf(p, cu.k), k = c.goods ? 1 - c.od / c.goods : 1;
  const ls = e.lines.map((l, i) => ({ l, amt: c.rows[i].amt * k })).filter((x) => x.l.price > 0 && x.amt > 0);
  if (cu.miss || !cf) return { ...cu, now: cu.base };
  if (p.kind !== 'sl') {
    const base = Math.round(cu.base + ls.reduce((a, x) => a + x.amt, 0)), t = tierOf(cf.tiers, base);
    return { ...cu, now: cu.base, base, got: t.got, nx: t.nx, need: t.nx ? t.nx.at - base : 0, amt: rew(t.got, base) };
  }
  const items = (cu.items ?? []).map((it): CkItem => {
    const pr = byId(it.pid), mine = ls.filter((x) => x.l.pid === it.pid);
    const qty = Math.round((it.qty + mine.reduce((a, x) => a + (x.l.qty * unitOf(pr, x.l.unit, x.l.vid).f) / unitOf(pr, it.unit, x.l.vid).f, 0)) * 100) / 100;
    const money = it.money + mine.reduce((a, x) => a + x.amt, 0), t = tierOf(cf.items.find((y) => y.pid === it.pid)?.tiers ?? [], qty);
    return { ...it, qty, money, got: t.got, nx: t.nx, need: t.nx ? t.nx.at - qty : 0, amt: rew(t.got, money) };
  });
  return { ...cu, now: cu.base, items, amt: items.reduce((a, x) => a + x.amt, 0) };
}

/* Việc cần làm: kỳ trước chưa chốt (> 0đ) · chưa nhập mức kỳ này (đổi mỗi kỳ) · ≤ 7 ngày hết kỳ, đạt ≥ 80% mốc kế */
export type CkTask = { t: 'chot' | 'redo' | 'gan'; p: CkProg; e: CkEval };
export function ckDue(S: PurState): CkTask[] {
  const near = (x: { nx?: Tier | null; need?: number }) => !!x.nx && x.nx.at > 0 && (x.nx.at - (x.need ?? 0)) / x.nx.at >= 0.8;
  return (S.ck ?? []).filter((p) => !p.off).flatMap((p): CkTask[] => {
    const out: CkTask[] = [];
    if (!p.done.some((d) => d.k === p.pv.k) && !p.pv.miss && p.pv.amt > 0) out.push({ t: 'chot', p, e: p.pv });
    if (p.cu.miss) out.push({ t: 'redo', p, e: p.cu });
    else if (p.cu.left <= 7 && (p.kind === 'sl' ? (p.cu.items ?? []).some(near) : near(p.cu))) out.push({ t: 'gan', p, e: p.cu });
    return out;
  });
}

/* hàng khuyến mại đã nhận: dòng giá 0 của phiếu nhập NCC; from / to = yyyy-mm-dd theo ngày HĐ (trống = mọi ngày) */
export const kmOf = (S: PurState, sid: string, from?: string, to?: string) =>
  S.rc.filter((r) => r.sid === sid && r.st === 'Đã nhập' && (!from || (r.invD ?? '') >= from) && (!to || (r.invD ?? '') <= to))
    .flatMap((r: Rc) => r.lines.filter((l) => !l.price).map((l) => ({ r, l })));

/* ngày đầu / cuối kỳ (lùi back kỳ) theo giờ máy — lọc Hàng KM đã nhận */
export function perRange(per: 'm' | 'q', back = 0, t = new Date()) {
  const n = per === 'q' ? 3 : 1, m = Math.floor(t.getMonth() / n) * n - back * n, a = new Date(t.getFullYear(), m, 1), b = new Date(t.getFullYear(), m + n, 0);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return [iso(a), iso(b)] as const;
}
