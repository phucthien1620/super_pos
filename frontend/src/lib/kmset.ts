/* KM-1 đợt 2 ("đồng ý" 2026-11-30, wireframe km-1.html W1 / W2 / W5): bộ KM gắn hàng (cài đặt kmSets, máy chủ catalog/_km_sets).
   Giỏ: hàng gắn bộ đang chạy + tự áp → dòng con quà ngay dưới (km.set / par / gi) · bộ giảm → KM trên chính dòng hàng.
   SL quà theo SL dòng hàng (mỗi N tặng M / một lần); người bán sửa SL quà (kmEd) thì giữ; Bỏ → ghi b.kmx, không tự thêm lại. */
import { byId, kmSets } from '../data/mock';
import { offIso } from './pur';
import { calc, fmt, stockOf, unitOf } from './pricing';
import type { Bill, KmSet, Line } from './types';

export const kmLive = (s: KmSet, d = offIso(0)) => s.on && (!s.from || s.from <= d) && (!s.to || d <= s.to);
export const setsOf = (pid: string) => kmSets.filter((s) => s.pids.includes(pid) && kmLive(s));
/* K1 (TKM-1, "đồng ý" 2026-11-30): "Từ N" / "Mỗi N" của bộ tính theo ĐƠN VỊ CHÍNH — dòng bán thùng (24 cái) = 24 cái */
export function qMain(l: Pick<Line, 'pid' | 'vid' | 'unit' | 'qty'>) {
  try { const p = byId(l.pid), f = unitOf(p, l.unit, l.vid).f / (unitOf(p, p.units[0].n, l.vid).f || 1); return Math.round(l.qty * f * 1e6) / 1e6; } catch { return l.qty; }
}
const u0 = (pid: string) => { try { return byId(pid).units[0].n; } catch { return ''; } };
export const giftQ = (s: KmSet, q: number, per: number) => q * (s.per === 'moi' ? Math.floor(per / s.min + 1e-9) : per >= s.min ? 1 : 0);
/* tóm tắt bộ, mỗi ưu đãi một dòng (người dùng 2026-11-30: rê / chạm nhãn KM, danh sách Bộ KM — không nối liền) */
const nm = (pid: string) => { try { return byId(pid).name; } catch { return pid; } };
export function setLines(s: KmSet) {
  const us = [...new Set(s.pids.map(u0).filter(Boolean))], un = us.length === 1 ? ' ' + us[0] : '';
  const c = s.per === 'moi' ? `Mỗi ${s.min}${un}` : `Từ ${s.min}${un} (1 lần / bill)`, out: string[] = [];
  if (s.giam) out.push(`• ${s.min > 1 ? `Từ ${s.min}${un}: ` : ''}giảm ${s.giam.k === 'pct' ? s.giam.x + '%' : s.giam.x.toLocaleString('vi-VN') + 'đ'}`);
  for (const g of s.gifts) {
    if (g.opts.length === 1) out.push(`• ${c}: tặng ${nm(g.opts[0].pid)} ×${g.opts[0].q}`);
    else out.push(`• ${c}: tặng 1 trong`, ...g.opts.map((o) => `   – ${nm(o.pid)} ×${o.q}`));
  }
  return out;
}
const hanTxt = (s: KmSet) => (s.to ? ` (đến ${s.to.slice(8, 10)}/${s.to.slice(5, 7)})` : '');
/* một dòng (ô chọn gõ tìm) */
export const setTxt = (s: KmSet) => setLines(s).map((x) => x.replace(/^[•\s–]+/, '')).join(' · ') + hanTxt(s);
export const setTip = (s: KmSet) => [s.n + hanTxt(s), ...setLines(s)].join('\n');
/* nhãn ô: "KM" · bộ chỉ giảm: "KM −5%" · quà hết tồn (mọi lựa chọn) → het */
export function tileKm(pid: string) {
  const ss = setsOf(pid); if (!ss.length) return null;
  const g = ss.find((s) => s.giam && !s.gifts.length)?.giam, het = ss.some((s) => s.gifts.some((x) => x.opts.every((o) => { try { return stockOf(byId(o.pid), o.vid) <= 0; } catch { return true; } })));
  return { lab: g && ss.length === 1 ? `KM −${g.k === 'pct' ? g.x + '%' : g.x.toLocaleString('vi-VN')}` : 'KM', het, tip: ss.map(setTip).join('\n\n') };
}
const dk = (par: number, set: string, gi: number | 'g') => `${par}|${set}|${gi}`;

/* chạy sau mỗi lần sửa giỏ: thêm / cập nhật / bỏ dòng quà, KM giảm của bộ trên dòng hàng */
export function kmFix(b: Bill, mk: (pid: string, vid: string | null, unit: string, qty: number) => Line) {
  if (!kmSets.length && !b.lines.some((l) => l.km?.set)) return;
  const keys = new Set(b.lines.map((l) => l.key)), drop = new Set(b.kmx ?? []), man = new Set(b.kmOn ?? []);
  b.lines = b.lines.filter((l) => l.km?.par == null || keys.has(l.km.par)); /* xoá dòng hàng → xoá quà */
  for (const p of [...b.lines]) {
    if (p.km?.par != null || p.di != null) continue;
    const ss = setsOf(p.pid);
    if (p.km?.set && !ss.some((s) => s.id === p.km!.set)) p.km = undefined; /* bộ hết hạn / tắt */
    for (const s0 of ss) {
      const s = { ...s0, auto: s0.auto || man.has(p.key + '|' + s0.id) }; /* bộ không tự áp: người bán bấm "+ KM" mới áp */
      if (s.giam && !drop.has(dk(p.key, s.id, 'g')) && (!p.km || p.km.set === s.id)) p.km = qMain(p) >= s.min - 1e-9 && s.auto ? { k: s.giam.k, x: s.giam.x, w: s.n, set: s.id } : undefined;
      s.gifts.forEach((g, gi) => {
        const pq = qMain(p), n = giftQ(s, g.opts[0].q, pq), i = b.lines.findIndex((l) => l.km?.par === p.key && l.km.set === s.id && l.km.gi === gi), c = b.lines[i];
        if (c) {
          if (c.kmEd) return;
          const q = giftQ(s, g.opts.find((o) => o.pid === c.pid && o.vid === c.vid)?.q ?? g.opts[0].q, pq);
          if (q > 0) c.qty = q; else b.lines.splice(i, 1);
          return;
        }
        if (!s.auto || n <= 0 || drop.has(dk(p.key, s.id, gi))) return;
        const o = g.opts[0], at = b.lines.indexOf(p) + 1 + b.lines.filter((l) => l.km?.par === p.key).length;
        b.lines.splice(at, 0, { ...mk(o.pid, o.vid, o.unit, n), km: { k: 'all', x: 0, w: s.n, set: s.id, par: p.key, gi } });
      });
    }
  }
}
/* bộ đang chạy của dòng hàng mà chưa áp (bộ không tự áp / đã Bỏ) → nút "+ KM" */
export const kmCan = (b: Bill, l: Line) => (l.km?.par != null || l.di != null ? [] : setsOf(l.pid).filter((s) => qMain(l) >= s.min - 1e-9
  && !(s.giam && l.km?.set === s.id) && !b.lines.some((x) => x.km?.par === l.key && x.km.set === s.id)));
/* "+ KM": áp bộ cho dòng (bỏ dấu Bỏ trước đó) — kmFix thêm quà / giảm */
export function kmApply(b: Bill, l: Line, id: string) {
  b.kmx = (b.kmx ?? []).filter((x) => !x.startsWith(`${l.key}|${id}|`));
  b.kmOn = [...new Set([...(b.kmOn ?? []), `${l.key}|${id}`])];
  const y = b.lines.find((x) => x.key === l.key); if (kmSets.find((x) => x.id === id)?.giam && y?.km && !y.km.set) y.km = undefined; /* bộ giảm: KM tay trên dòng nhường bộ */
}
/* Bỏ KM của bộ (quà hoặc giảm): ghi để không tự thêm lại */
export function kmDrop(b: Bill, l: Line) {
  const k = l.km; if (!k?.set) return;
  b.kmx = [...(b.kmx ?? []), dk(k.par ?? l.key, k.set, k.par != null ? k.gi ?? 0 : 'g')];
  b.kmOn = (b.kmOn ?? []).filter((x) => x !== `${k.par ?? l.key}|${k.set}`);
  if (k.par != null) b.lines = b.lines.filter((x) => x.key !== l.key); else { const y = b.lines.find((x) => x.key === l.key); if (y) y.km = undefined; }
}
/* Đổi quà (chọn 1 trong): sang lựa chọn kế tiếp, giữ SL theo bộ */
export function kmSwap(b: Bill, l: Line) {
  const s = kmSets.find((x) => x.id === l.km?.set), g = s?.gifts[l.km?.gi ?? 0], y = b.lines.find((x) => x.key === l.key), p = b.lines.find((x) => x.key === l.km?.par);
  if (!s || !g || !y || !p || g.opts.length < 2) return;
  const o = g.opts[(g.opts.findIndex((x) => x.pid === y.pid && x.vid === y.vid) + 1) % g.opts.length];
  Object.assign(y, { pid: o.pid, vid: o.vid, unit: o.unit, qty: giftQ(s, o.q, qMain(p)), kmEd: false });
}
/* bộ đã bỏ trong bill (máy chủ đếm "lần bỏ") */
export const kmxIds = (b: Bill) => [...new Set((b.kmx ?? []).map((x) => x.split('|')[1]))];

/* TKM-1 ("đồng ý" 2026-12-01, wireframe tem-km.html): dòng KM in trên tem kệ / bảng giá lớn. Chỉ bộ đang chạy hôm nay.
   K1 mức theo đơn vị chính · K2 bộ giảm đ = giảm cả dòng (không in giá sau giảm) · K3 nhiều bộ giảm: chỉ bộ POS áp (bộ đầu) · K9 price trống (bảng giá nhiều loại) → chỉ % */
export interface KmO { qua: number; giam: number; han: number; gtq: number; gia: number }
const dm = (t: string) => `${t.slice(8, 10)}/${t.slice(5, 7)}${t.slice(0, 4) !== String(new Date().getFullYear()) ? '/' + t.slice(2, 4) : ''}`; /* K8 */
const up1 = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export function kmTem(pid: string, o: KmO, x: { price?: number; unit: string; full?: boolean; hanLine?: boolean }) {
  const ss = setsOf(pid), un = u0(pid), gs = ss.filter((s) => s.giam), ls: string[] = [], warn: string[] = [];
  const pn = nm(pid);
  if (gs.length > 1) warn.push(`${pn}: ${gs.length} bộ giảm, POS chỉ áp "${gs[0].n}" — tem chỉ in bộ này`);
  let to = '';
  for (const s of ss) {
    const mine: string[] = [];
    if (s.giam && o.giam && s === gs[0]) {
      const cg = s.min > 1 ? `từ ${s.min} ${un}: ` : '', g = s.giam;
      mine.push(up1(g.k === 'pct' && o.gia && x.price ? `${cg}còn ${fmt(x.price - Math.round((x.price * g.x) / 100))}đ/${x.unit}`
        : `${cg}giảm ${g.k === 'pct' ? g.x + '%' : fmt(g.x) + 'đ'}`));
    }
    if (o.qua) for (const g of s.gifts) {
      const c = s.per === 'moi' ? (s.min > 1 ? `mỗi ${s.min} ${un}: ` : `mỗi ${un}: `) : s.min > 1 ? `từ ${s.min} ${un}: ` : '';
      const ns = g.opts.map((y) => `${nm(y.pid)} ×${String(y.q).replace('.', ',')}`), o0 = g.opts[0];
      let gv = ''; if (o.gtq && o0) { try { gv = ` (trị giá ${fmt(calc({ pid: o0.pid, vid: o0.vid, unit: o0.unit, qty: o0.q, override: null }, 'Lẻ').total)}đ)`; } catch { /* hàng quà đã xoá */ } }
      if (g.opts.length === 1) mine.push(up1(`${c}tặng ${ns[0]}${gv}`));
      else if (x.full) mine.push(up1(`${c}tặng 1 trong${gv}:`), ...ns.map((n) => '– ' + n));
      else mine.push(up1(`${c}tặng 1 trong: ${ns.join(' / ')}${gv}`));
      if (g.opts.every((y) => { try { return stockOf(byId(y.pid), y.vid) <= 0; } catch { return true; } })) warn.push(`${pn}: quà ${g.opts.map((y) => nm(y.pid)).join(' / ')} hết tồn — tem vẫn ghi tặng`); /* K4 */
    }
    if (!mine.length) continue;
    if (s.to && (!to || s.to < to)) to = s.to;
    if (o.han && s.to && !x.hanLine) mine[mine.length - 1] += ` · đến ${dm(s.to)}`;
    ls.push(...mine);
  }
  if (o.han && x.hanLine && to && ls.length) ls.push(`Áp dụng đến ${to.slice(8, 10)}/${to.slice(5, 7)}/${to.slice(0, 4)}`);
  return { ls, warn };
}

