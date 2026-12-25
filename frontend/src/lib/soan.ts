/* PS-1 ("đồng ý" 2026-11-23, wireframe dd-1.html W4 · W5): người soạn hàng — NỘI BỘ (không in lên bill / phiếu giao / phiếu đặt / Zalo).
   Mỗi dòng giỏ một người soạn (Line.soan); đổi người ghi lịch sử (Bill.pkH); in mỗi người một phiếu chỉ dòng của họ.
   Gợi ý: nhân viên + 10 tên gõ tay gần đây (lưu trên máy). Soạn từ trang đơn đặt (chưa có giỏ): nhớ theo số đơn → nạp vào giỏ khi lập bill. */
import type { Bill } from './types';

const RK = 'spos.soan.recent', DK = 'spos.soan.doc.';
const get = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const put = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* riêng tư / đầy */ } };

export const recent = () => get<string[]>(RK, []);
export const remember = (ns: string[]) => put(RK, [...new Set([...ns.map((x) => x.trim()).filter(Boolean), ...recent()])].slice(0, 10));
/* gợi ý: nhân viên trước, rồi tên gõ tay gần đây (không trùng) */
export const hints = (staff: string[]) => { const s = [...new Set(staff.filter(Boolean))]; return { staff: s, typed: recent().filter((x) => !s.includes(x)) }; };

/* "Chia theo kệ": gom dòng cùng kệ, giao cả kệ cho người đang ít dòng nhất (kệ nhiều dòng chia trước) */
export function byShelf(ls: { key: number; shelf: string }[], names: string[]): Record<number, string> {
  const ns = names.map((x) => x.trim()).filter(Boolean), out: Record<number, string> = {};
  if (!ns.length) return out;
  const g = new Map<string, number[]>();
  for (const l of ls) g.set(l.shelf || '—', [...(g.get(l.shelf || '—') ?? []), l.key]);
  const load = Object.fromEntries(ns.map((n) => [n, 0]));
  for (const [, ks] of [...g].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))) {
    const n = ns.reduce((m, x) => (load[x] < load[m] ? x : m), ns[0]);
    ks.forEach((k) => { out[k] = n; }); load[n] += ks.length;
  }
  return out;
}

/* đổi người: "Tuấn → Tú (2 dòng) 10:05" — chỉ khi trước đó đã giao người khác */
export function changes(before: Record<number, string>, after: Record<number, string>, at: string) {
  const m = new Map<string, number>();
  for (const k of Object.keys(after)) { const a = before[+k], b = after[+k]; if (a && b && a !== b) m.set(`${a} → ${b}`, (m.get(`${a} → ${b}`) ?? 0) + 1); }
  return [...m].map(([t, n]) => `${t} (${n} dòng) ${at}`);
}

/* gửi lên HĐ (nội bộ): [{n tên, c số dòng}] + lịch sử */
export function soanOf(b: Pick<Bill, 'lines' | 'pkH'>) {
  const c = new Map<string, number>();
  for (const l of b.lines) if (l.soan?.trim()) c.set(l.soan.trim(), (c.get(l.soan.trim()) ?? 0) + 1);
  return c.size || b.pkH?.length ? { who: [...c].map(([n, k]) => ({ n, c: k })), ...(b.pkH?.length ? { hist: b.pkH.slice(-20) } : {}) } : undefined;
}
export const soanTxt = (s?: { who: { n: string; c: number }[] }) => (s?.who.length ? s.who.map((x) => (s.who.length > 1 ? `${x.n} (${x.c} dòng)` : x.n)).join(', ') : '');

/* soạn từ trang đơn (chưa có giỏ): người soạn theo dòng đơn (di) */
export const docPk = (no: string) => get<{ m: Record<number, string>; hist: string[] }>(DK + no, { m: {}, hist: [] });
export const saveDocPk = (no: string, m: Record<number, string>, hist: string[]) => put(DK + no, { m, hist: hist.slice(-20) });
