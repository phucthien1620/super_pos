/* Cắt lẻ (CUT-01..08), chuyển từ planOne/planList/applyCuts trong pos.html. Đơn vị: mét (đơn vị gốc). */
import { unitOf } from './pricing';
import type { Product } from './types';
export const CUTMIN = 1; /* dư ngắn hơn mức này thì khó bán lại (A9) */
export const ROLLLEN = 100;
/* C1: dài mỗi cuộn + dư tối thiểu lấy theo hàng (Hàng hoá › Khác › Hàng cắt lẻ); hàng chưa khai thì 100 m / 1 m */
export interface Spec { roll: number; keep: number }
export const specOf = (p?: { cut?: Spec | null }): Spec => ({ roll: p?.cut?.roll || ROLLLEN, keep: p?.cut?.keep ?? CUTMIN });
export const r2 = (x: number) => Math.round(x * 100) / 100;
/* CL-A: dòng giỏ bán theo đơn vị khác (VD 1 cuộn) → quy ra mét (đơn vị gốc) trước khi lập kế hoạch cắt; máy chủ so theo đơn vị gốc */
export const inBase = <L extends { qty: number; unit?: string; vid?: string | null; wm?: number }>(p: Product, ls: L[]) => ls.map((l) => (l.unit ? { ...l, qty: l.wm ?? r2(l.qty * unitOf(p, l.unit, l.vid).f) } : l)); /* POS-5b: dòng kg cắt theo số mét đã cắt */
export const ml = (x: number) => String(r2(x)).replace('.', ',');

export interface Rem { id: string; len: number; fresh?: boolean }
/* src: 'auto' | 'roll' | 'join' | mã đoạn dở chọn tay */
export interface Cut { src: string; why: string; keepOvr: boolean; use?: { id: string; t: number }[] } /* CL-3: use = người bán tự chọn số mét mỗi đoạn */
export interface Plan {
  q: number; open: Rem[]; tot: number; fits: Rem[]; auto?: Rem; rolls: number;
  mode: 'none' | 'rem' | 'roll' | 'join' | 'split'; src?: Rem; srcLen?: number; res?: number; manual?: boolean;
  use?: { id: string; t: number }[]; warn: boolean; prior: string[]; n?: number; /* số cuộn nguyên khui (mua vượt một cuộn thì > 1) */
  rest?: number; extra?: boolean; /* split: phần lẻ sau n cuộn nguyên; extra = không có đoạn dở đủ → khui thêm 1 cuộn */
  gap?: number; bad?: string[]; short?: string[]; /* CL-3: gap = số mét còn thiếu (âm = thừa) · bad = đoạn không đủ dài · short = đoạn còn ngắn hơn dư tối thiểu (chỉ cảnh báo) */
}

function planOne(q: number, avail: Rem[], rolls: number, c: Cut, sp: Spec): Plan {
  const open = avail.filter((r) => r.len > 0).map((r) => ({ ...r })).sort((a, b) => a.len - b.len);
  const tot = r2(open.reduce((s, r) => s + r.len, 0)), fits = open.filter((r) => r.len >= q - 1e-9);
  /* gợi ý: cắt vừa hết > đoạn nhỏ nhất mà dư còn bán được > đoạn để lại dư ngắn */
  const auto = fits.find((r) => r2(r.len - q) === 0) ?? fits.find((r) => r2(r.len - q) >= sp.keep) ?? fits[0];
  const pl: Plan = { q, open, tot, fits, auto, rolls, mode: 'none', warn: false, prior: [] };
  const man = ['auto', 'roll', 'join'].includes(c.src) ? undefined : fits.find((r) => r.id === c.src);
  /* C1: mua vượt một cuộn thì khui đủ số cuộn, dư = phần còn lại của cuộn cuối (trước đây ra dư âm, chỉ trừ 1 cuộn) */
  if (c.src === 'roll') { const n = Math.max(1, Math.ceil(q / sp.roll - 1e-9)); Object.assign(pl, { mode: 'roll', n, res: r2(n * sp.roll - q) }); }
  else if (c.src === 'join' && c.use) {
    /* CL-3: người bán tự chọn số mét mỗi đoạn — mở được cả khi có đoạn đủ dài; thiếu / thừa / đoạn không đủ → chặn; còn ngắn → chỉ cảnh báo */
    const use = c.use.filter((u) => u.t > 0 && open.some((r) => r.id === u.id)).map((u) => ({ id: u.id, t: r2(u.t) }));
    const left = (u: { id: string; t: number }) => r2(open.find((r) => r.id === u.id)!.len - u.t);
    Object.assign(pl, { mode: 'join', use, gap: r2(q - use.reduce((x, u) => x + u.t, 0)), bad: use.filter((u) => left(u) < -1e-9).map((u) => u.id), short: use.filter((u) => left(u) > 0 && left(u) < sp.keep).map((u) => u.id) });
  } else if (c.src === 'join' && tot >= q && !fits.length) {
    pl.mode = 'join'; pl.use = [];
    let need = q;
    for (const r of [...open].sort((a, b) => b.len - a.len)) {
      if (need <= 0) break;
      const t = r2(Math.min(r.len, need));
      pl.use.push({ id: r.id, t }); need = r2(need - t);
    }
  } else if (man || auto) {
    const r = (man ?? auto)!;
    Object.assign(pl, { mode: 'rem', src: r, srcLen: r.len, res: r2(r.len - q), manual: !!man });
  } else if (q > sp.roll) {
    /* C1 (DUYỆT WIREFRAME POS bán hàng): dài hơn một cuộn, không có đoạn liền → tự tách n cuộn nguyên + phần lẻ;
       phần lẻ cắt từ đoạn dở vừa nhất (hoặc đoạn chọn tay), không có thì khui thêm 1 cuộn (dư thành đoạn dở mới) */
    const n = Math.floor(q / sp.roll + 1e-9), rest = r2(q - n * sp.roll);
    Object.assign(pl, { mode: 'split', n, rest, res: 0 });
    if (rest > 0) {
      const f2 = open.filter((r) => r.len >= rest - 1e-9), pick = f2.find((r) => r.id === c.src);
      const src = pick ?? f2.find((r) => r2(r.len - rest) === 0) ?? f2.find((r) => r2(r.len - rest) >= sp.keep) ?? f2[0];
      if (src) Object.assign(pl, { src, srcLen: src.len, res: r2(src.len - rest), manual: !!pick });
      else Object.assign(pl, { extra: true, res: r2(sp.roll - rest) });
    }
  }
  pl.warn = pl.mode === 'rem' && pl.res! > 0 && pl.res! < sp.keep && !c.keepOvr;
  return pl;
}

/* Kế hoạch cho mọi dòng cùng mặt hàng theo thứ tự giỏ: dòng trước đã dùng đoạn nào thì dòng sau không dùng lại */
export function planList(lines: { key: number; qty: number; cut?: Cut }[], rem: Rem[], rolls: number, sp: Spec = specOf()) {
  const avail = rem.map((r) => ({ ...r })), out = new Map<number, Plan>(), used: string[] = [];
  for (const l of lines) {
    const pl = planOne(r2(l.qty), avail, rolls, l.cut ?? { src: 'auto', why: '', keepOvr: false }, sp);
    pl.prior = [...used];
    if (pl.mode === 'rem') {
      used.push(`${pl.src!.id} ${ml(pl.q)} m`);
      avail.find((x) => x.id === pl.src!.id)!.len = r2(pl.src!.len - pl.q);
    } else if (pl.mode === 'join') {
      used.push('nối ' + pl.use!.map((u) => u.id).join('+'));
      pl.use!.forEach((u) => { const r = avail.find((x) => x.id === u.id)!; r.len = r2(r.len - u.t); });
    } else if (pl.mode === 'roll') {
      used.push(`${pl.n! > 1 ? pl.n + ' cuộn mới' : 'cuộn mới'} ${ml(pl.q)} m`); rolls -= pl.n!;
      avail.push({ id: '(dư cuộn mới)', len: pl.res!, fresh: true });
    } else if (pl.mode === 'split') {
      used.push(`${pl.n} cuộn nguyên${pl.src ? ` + ${pl.src.id} ${ml(pl.rest!)} m` : pl.extra ? ` + cuộn mới ${ml(pl.rest!)} m` : ''}`); rolls -= pl.n! + (pl.extra ? 1 : 0);
      if (pl.src) avail.find((x) => x.id === pl.src!.id)!.len = r2(pl.src.len - pl.rest!);
      else if (pl.extra) avail.push({ id: '(dư cuộn mới)', len: pl.res!, fresh: true });
    }
    out.set(l.key, pl);
  }
  return out;
}

/* Sau khi hoàn tất bill: trừ đoạn dở, khui cuộn sinh đoạn dở mới, đoạn về 0 thì bỏ khỏi danh sách (CUT-03) */
export function applyCuts(lines: { key: number; qty: number; cut?: Cut }[], rem: Rem[], rolls: number, newId: () => string, sp: Spec = specOf()) {
  const arr = rem.map((r) => ({ ...r }));
  for (const pl of planList(lines, rem, rolls, sp).values()) {
    if (pl.mode === 'rem' && !pl.src!.fresh) { const r = arr.find((y) => y.id === pl.src!.id)!; r.len = r2(r.len - pl.q); }
    else if (pl.mode === 'join') pl.use!.forEach((u) => { const r = arr.find((y) => y.id === u.id); if (r) r.len = r2(r.len - u.t); });
    else if (pl.mode === 'roll') { rolls = Math.max(0, rolls - pl.n!); if (pl.res) arr.push({ id: newId(), len: pl.res }); }
    else if (pl.mode === 'split') {
      rolls = Math.max(0, rolls - pl.n! - (pl.extra ? 1 : 0));
      if (pl.src && !pl.src.fresh) { const r = arr.find((y) => y.id === pl.src!.id)!; r.len = r2(r.len - pl.rest!); }
      else if (pl.extra && pl.res) arr.push({ id: newId(), len: pl.res });
    }
  }
  return { rem: arr.filter((r) => r.len > 0), rolls };
}

export function chipText(pl: Plan) {
  if (pl.mode === 'rem') return `${pl.src!.id} (${ml(pl.srcLen!)} m) → dư ${ml(pl.res!)} m${pl.res === 0 ? ' · vừa hết' : ''}${pl.warn ? ' ⚠' : ''}`;
  if (pl.mode === 'roll' && !pl.res) return `Khui ${pl.n} cuộn nguyên (${ml(pl.q)} m) · không cắt`; /* CL-4: nguyên cuộn */
  if (pl.mode === 'roll') return `Khui ${pl.n! > 1 ? pl.n + ' cuộn' : 'cuộn mới'} → dư ${ml(pl.res!)} m`;
  if (pl.mode === 'join') return planBad(pl) ? `Lấy nhiều đoạn: ${pl.gap ? (pl.gap > 0 ? `thiếu ${ml(pl.gap)} m` : `thừa ${ml(-pl.gap)} m`) : 'đoạn không đủ dài'} · xử lý` : `Lấy ${pl.use!.length} đoạn: ${pl.use!.map((u) => `${u.id} ${ml(u.t)} m`).join(' + ')}${pl.short?.length ? ' ⚠' : ''}`;
  if (pl.mode === 'split') return `${ml(pl.q)} m = ${pl.n} cuộn nguyên${!pl.rest ? '' : ` + ${ml(pl.rest)} m ${pl.src ? `cắt từ ${pl.src.id} (dư ${ml(pl.res!)} m)` : `khui cuộn thứ ${pl.n! + 1} (dư ${ml(pl.res!)} m)`}`}`;
  return `Không có đoạn dở dài liền ${ml(pl.q)} m · xử lý`;
}

/* kế hoạch chưa dùng được (giỏ báo đỏ, khung cắt khoá nút) */
export const planBad = (pl: Plan) => pl.mode === 'none' || pl.warn || !!pl.gap || !!pl.bad?.length;

/* IN-6 ("đồng ý IN-6C1…C4", wireframe in-6.html · t133): kế hoạch cắt → dòng in trên phiếu soạn, mỗi đoạn một dòng (ô tick riêng).
   Kế hoạch chưa dùng được (planBad) → một dòng "hỏi quầy", không in đoạn đoán. note = dòng ghi chú (không ô tick). */
export interface CutRow { t: string; bad?: boolean; note?: boolean }
export function cutRows(pl: Plan): CutRow[] {
  if (planBad(pl)) return [{ t: 'CHƯA CHỌN ĐOẠN · hỏi quầy', bad: true }];
  const rs = (x: number) => (x ? `dư ${ml(x)} m` : 'vừa hết');
  const fromRem = (id: string, len: number, t: number, res: number) => `Cắt ${ml(t)} m từ đoạn ${id} (đoạn ${ml(len)} m) → ${rs(res)}`;
  if (pl.mode === 'rem') return [{ t: fromRem(pl.src!.id, pl.srcLen!, pl.q, pl.res!) }];
  if (pl.mode === 'roll' && !pl.res) return [{ t: `Nguyên ${pl.n} cuộn (${ml(pl.q)} m) · không cắt` }];
  if (pl.mode === 'roll') return [{ t: pl.n! > 1 ? `Khui ${pl.n} cuộn → lấy ${ml(pl.q)} m, dư ${ml(pl.res!)} m` : `Khui cuộn mới → cắt ${ml(pl.q)} m, dư ${ml(pl.res!)} m` }];
  if (pl.mode === 'join') return pl.use!.map((u) => { const len = pl.open.find((r) => r.id === u.id)?.len ?? u.t, left = r2(len - u.t); return { t: `Lấy đoạn ${u.id}: ${ml(u.t)} m (${left ? `còn ${ml(left)} m` : 'hết đoạn'})` }; });
  if (pl.mode === 'split') return [{ t: `Nguyên ${pl.n} cuộn · không cắt` }, ...(!pl.rest ? [] : [{ t: pl.src ? fromRem(pl.src.id, pl.srcLen!, pl.rest, pl.res!) : `Khui thêm cuộn mới → cắt ${ml(pl.rest)} m, dư ${ml(pl.res!)} m` }])];
  return [{ t: 'CHƯA CHỌN ĐOẠN · hỏi quầy', bad: true }];
}
