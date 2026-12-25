/* Lát C · B8 Sổ chứng từ (DUYỆT WIREFRAME Mua hàng · Sổ chứng từ · Lát C, 2026-10-19; wireframe so-chung-tu.html).
   Bản thật: máy chủ gộp + lọc + chia trang (GET books, books.xlsx). Bản dữ liệu giả: gom từ trạng thái trong máy (HĐ, phiếu trả, báo giá / đơn đặt / lần giao,
   mua hàng, phiếu thu / chi) rồi lọc giống máy chủ. Nhân viên ngoài không thấy phiếu nhập, trả NCC, thu / chi. */
import { customers } from '../data/mock';
import type { Doc } from './docs';
import { fullName } from './variant';
import { nowTxt } from './merge';
import { dmy, offIso, supName, type PurState } from './pur';
import { norm } from './search';
import type { CashDoc, Invoice } from './types';

export type BK = 'ban' | 'tra' | 'bg' | 'dd' | 'gh' | 'pn' | 'tn' | 'tc' | 'dc' | 'bb' | 'kho' | 'pmh';
export const BTYPES: [BK, string][] = [['ban', 'HĐ bán'], ['tra', 'Trả hàng'], ['bg', 'Báo giá'], ['dd', 'Đơn đặt'], ['gh', 'Lần giao'], ['pn', 'Phiếu nhập'], ['tn', 'Trả NCC'], ['tc', 'Thu/Chi'], ['dc', 'Điều chỉnh nợ'], ['bb', 'Biên bản đối chiếu'], ['kho', 'Phiếu kho'], ['pmh', 'Phiếu mua hàng']];
export const BNAME = Object.fromEntries(BTYPES) as Record<BK, string>;
export const MGR_ONLY: BK[] = ['pn', 'tn', 'tc', 'dc', 'bb']; /* dc (Lát D): phiếu điều chỉnh nợ NCC / khách · bb (Lát E): biên bản chốt đối chiếu */
export const PAGE = 50;
export type BLine = { name: string; qty: number; unit: string; total: number | null; now?: string }; /* now: hàng đã gộp → hàng / loại đích hiện nay */
export type BRow = { k: BK; no: string; d: string; tm: string; who: string; amt: number | null; st: string; by: string; sub?: string; ref?: string; lines?: BLine[]; ncc?: number; pid?: string; mh?: string; gt?: string /* MHH-1 A3 người mua hộ / giới thiệu */; cid?: string; nk?: string /* KHG-1 tên gợi nhớ (màn hình) */ };
export type BRes = { rows: BRow[]; n: number; page: number; pages: number; sum: { ban: number; nhap?: number; thu?: number; chi?: number }; types: BK[]; from: string | null; to: string };
export type BQ = { from?: string | null; to?: string | null; types: BK[]; q: string; page: number; buyer?: string; ref?: string };

const cname = (id: string) => customers.find((c) => c.id === id)?.name ?? id;
const vnd = (n: number) => n.toLocaleString('vi-VN');
type Src = { hist: Invoice[]; rets: { no: string; hd: string; refund: number; how: string; reason: string }[]; docs: Doc[]; pur: PurState; cash: CashDoc[] };

/* gom chứng từ từ trạng thái trong máy (bản dữ liệu giả) */
export function collect(x: Src): BRow[] {
  const out: BRow[] = [];
  for (const h of x.hist) {
    const t = h.lines.reduce((a, l) => a + l.total, 0), owe = /Ghi nợ ([\d.]+)/.exec(h.pay)?.[1];
    out.push({ k: 'ban', no: h.no, d: offIso(-h.day), tm: h.time, who: h.name, amt: t, st: owe ? 'Còn nợ ' + owe : 'Đã thu', by: h.by, lines: h.lines.map((l) => ({ name: fullName(l) + (l.as ? ` (${l.as})` : ''), qty: l.qty, unit: l.unit, total: l.total, now: nowTxt(l.pid, l.vid) })) });
  }
  for (const r of x.rets) out.push({ k: 'tra', no: r.no, d: offIso(0), tm: '', who: x.hist.find((h) => h.no === r.hd)?.name ?? '', amt: -r.refund, st: r.how, by: '', ref: r.hd, sub: r.reason });
  for (const d of x.docs) {
    const ls = d.lines.map((l) => ({ name: fullName(l), qty: l.qty, unit: l.unit, total: l.qty * l.price }));
    out.push({ k: d.kind === 'quote' ? 'bg' : 'dd', no: d.no, d: offIso(d.madeOff), tm: '', who: cname(d.cid), amt: ls.reduce((a, l) => a + l.total, 0), st: d.status, by: d.staff, lines: ls });
    for (const b of d.batches ?? []) out.push({ k: 'gh', no: `${d.no}·đ${b.n}`, d: offIso(b.off), tm: '', who: cname(d.cid), amt: null, st: b.st, by: d.staff, ref: d.no,
      lines: b.lines.filter((y) => d.lines[y.i]).map((y) => ({ name: fullName(d.lines[y.i]), qty: y.qty, unit: d.lines[y.i].unit, total: null })) });
  }
  const P = x.pur;
  for (const r of P.rc) out.push({ k: 'pn', no: r.no, d: offIso(r.off), tm: '', who: supName(P, r), amt: r.st === 'Đã nhập' ? r.payable : null, st: r.st === 'Đã nhập' ? (r.payable > r.paid ? 'Còn nợ ' + vnd(r.payable - r.paid) : 'Đã trả') : r.st, by: r.by,
    sub: [r.inv && 'HĐ NCC ' + r.inv, r.invD && dmy(r.invD)].filter(Boolean).join(' · '), lines: r.lines.map((l) => ({ name: fullName(l), qty: l.qty, unit: l.unit, total: Math.round((l.net ?? l.price) * l.qty) })) });
  for (const t of P.tn) out.push({ k: 'tn', no: t.no, d: offIso(t.d ?? t.off), tm: '', who: supName(P, t), amt: -t.val, st: t.how === 'debt' ? 'Trừ nợ NCC' : 'NCC hoàn tiền', by: '', ref: t.from, sub: t.why,
    lines: t.lines.map((l) => ({ name: fullName(l), qty: l.qty, unit: l.unit, total: -l.qty * l.price })) });
  for (const v of P.pc) out.push({ k: 'tc', no: v.no, d: offIso(v.d ?? v.off), tm: '', who: v.sid ? supName(P, v) : 'Xe ngoài', amt: -v.amt, st: 'Chi · ' + v.m, by: '', sub: v.why });
  for (const v of P.pt) out.push({ k: 'tc', no: v.no, d: offIso(v.off), tm: '', who: v.sid ? supName(P, v) : '', amt: v.amt, st: 'Thu · ' + v.m, by: '', sub: v.why });
  for (const a of P.adj ?? []) out.push({ k: 'dc', no: a.no, d: offIso(a.d ?? a.off), tm: '', who: supName(P, a), amt: a.amt, st: (a.amt > 0 ? 'Tăng nợ NCC' : 'Giảm nợ NCC') + (a.d == null ? ' · đầu kỳ' : ''), by: a.by, sub: a.why, ncc: 1 });
  for (const c of x.cash) out.push({ k: 'tc', no: c.no, d: c.at.slice(0, 10), tm: c.at.slice(11, 16), who: c.cat, amt: c.kind === 'thu' ? c.amt : -c.amt, st: (c.kind === 'thu' ? 'Thu · ' : 'Chi · ') + c.how, by: c.by, sub: c.note });
  return out;
}

/* lọc giống máy chủ: ngày (to trống = hôm nay), loại, từ tìm không dấu (số / khách / NCC / tên hàng), chia trang, tổng */
export function search(all: BRow[], q: BQ, mgr: boolean): BRes {
  const to = q.to || offIso(0), want = q.types.filter((k) => mgr || !MGR_ONLY.includes(k)), toks = norm(q.q).split(/\s+/).filter(Boolean);
  const rows = all.filter((r) => want.includes(r.k) && r.d <= to && (!q.from || r.d >= q.from)
    && toks.every((x) => norm([r.no, r.who, r.sub ?? '', r.ref ?? '', ...(r.lines ?? []).map((l) => l.name)].join(' ')).includes(x)))
    .sort((a, b) => b.d.localeCompare(a.d) || b.tm.localeCompare(a.tm) || b.no.localeCompare(a.no));
  const s = (k: BK, sign = 0) => rows.filter((r) => r.k === k && (!sign || (r.amt ?? 0) * sign > 0)).reduce((a, r) => a + (r.amt ?? 0), 0);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)), page = Math.min(Math.max(1, q.page), pages);
  return { rows: rows.slice((page - 1) * PAGE, page * PAGE), n: rows.length, page, pages, sum: { ban: s('ban') + s('tra'), ...(mgr ? { nhap: s('pn') + s('tn'), thu: s('tc', 1), chi: -s('tc', -1) } : {}) },
    types: BTYPES.map((t) => t[0]).filter((k) => mgr || !MGR_ONLY.includes(k)), from: q.from || null, to };
}
export const bqs = (q: BQ) => new URLSearchParams({ ...(q.from ? { from: q.from } : {}), ...(q.to ? { to: q.to } : {}), types: q.types.join(','), q: q.q, page: String(q.page),
  ...(q.buyer ? { buyer: q.buyer } : {}), ...(q.ref ? { ref: q.ref } : {}) });
