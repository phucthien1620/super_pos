/* GMH-1 + BGL-1 ("đồng ý" 2026-11-23, wireframe docs/wireframes/gmh-1.html, rà soát R1–R18).
   BGL-1: báo giá còn mở → nhãn trên ô hàng, dải ở giỏ, dòng giỏ lấy giá báo (một dòng, không nạp cả phiếu).
   BG có tên (khách / người mua hộ của giỏ) còn hạn, đúng ĐVT + loại → tự lấy giá; nhiều giá khác nhau / BG ĐT → hỏi; hết hạn → ghi chú, giữ giá cần duyệt.
   Giá giỏ tính thật cho khách (nhóm, bậc SL, khuyến mãi) thấp hơn giá báo → lấy giá thấp hơn, ghi chú.
   GMH-1: giá cũ có thêm giá người mua hộ đã mua cho người khác (khoá 'h|pid|vid|unit', mỗi lần có cho / ch). */
import { shop } from '../data/mock';
import { dm, isOpen, type Doc } from './docs';
import type { Bill, Bq, Customer, Line, Pm } from './types';

export const bgDays = () => ({ tel: 1, le: 3, quen: 7, off: 3, ...(shop.bg ?? {}) });
/* hạn mặc định báo giá có tên: khách lẻ (nhóm Lẻ, không thành viên) · quen / thợ / thầu */
export const daysFor = (c?: Pick<Customer, 'type' | 'group' | 'member'> | null) => { const s = bgDays(); return !c || c.type === 'walk' || (c.group === 'Lẻ' && !c.member) ? s.le : s.quen; };

const live = (d: Doc) => d.kind === 'quote' && isOpen(d) && (d.expOff ?? 0) >= -bgDays().off;
const isExp = (d: Doc) => (d.expOff ?? 0) < 0;
/* khách của giỏ + người mua hộ (R: giỏ B mua hộ A → BG của cả hai) */
export const ownIds = (b: Pick<Bill, 'cust' | 'buyer'>) => [b.cust.type === 'walk' ? '' : b.cust.id, b.buyer?.id ?? ''].filter(Boolean);
export const whoOf = (d: Doc) => (d.tel ? `BG ĐT ${d.staff} ${d.tel.at || dm(d.madeOff)}` : d.no);

export type Hit = { d: Doc; i: number; p: number; q: number; unit: string; vid: string | null; tel: boolean; exp: boolean; same: boolean; w: string };
type L = Pick<Line, 'pid' | 'vid' | 'unit'>;
/* các dòng báo giá có hàng này: BG ĐT (mọi giỏ) + BG có tên của khách / người mua hộ; mới nhất trước */
export function hitsOf(docs: Doc[], ids: string[], l: L): Hit[] {
  const out: Hit[] = [];
  for (const d of docs) {
    if (!live(d)) continue;
    const tel = !d.cid;
    if (!tel && !ids.includes(d.cid)) continue;
    d.lines.forEach((x, i) => { if (x.pid === l.pid) out.push({ d, i, p: x.price, q: x.qty, unit: x.unit, vid: x.vid, tel, exp: isExp(d), same: x.vid === l.vid && x.unit === l.unit, w: whoOf(d) }); });
  }
  return out.sort((a, b) => b.d.madeOff - a.d.madeOff || (a.exp ? 1 : 0) - (b.exp ? 1 : 0));
}

export type Dec = { t: 'none' } | { t: 'auto'; h: Hit } | { t: 'ask'; hs: Hit[] } | { t: 'note'; h: Hit };
/* R1 · R2 · R11: BG có tên trước (khách đã nhận diện thì không hỏi BG ĐT) */
export function decide(hs: Hit[]): Dec {
  const own = hs.filter((h) => !h.tel);
  if (own.length) {
    const ok = own.filter((h) => h.same && !h.exp);
    if (new Set(ok.map((h) => h.p)).size === 1) return { t: 'auto', h: ok[0] };
    if (ok.length) return { t: 'ask', hs: ok };
    return { t: 'note', h: own.find((h) => h.same) ?? own[0] };
  }
  const tel = hs.filter((h) => h.tel);
  return tel.length ? { t: 'ask', hs: tel } : { t: 'none' };
}
export const mkBq = (h: Hit, n?: string): Bq => ({ no: h.d.no, i: h.i, p: h.p, q: h.q, w: h.w, ...(n ? { n } : {}), ...(h.exp ? { exp: true } : {}), ...(!h.same ? { ref: true } : {}) });

/* giá dòng nên có theo báo giá: undefined = không áp (tham khảo / hết hạn chưa duyệt); null = giá nay (thấp hơn giá báo); số = giá báo */
export const want = (l: Pick<Line, 'bq'>, now: number): number | null | undefined =>
  !l.bq || l.bq.ref || (l.bq.exp && !l.bq.keep) ? undefined : now < l.bq.p ? null : l.bq.p;
/* gửi lên máy chủ: chỉ dòng đã lấy giá báo (máy chủ ghi SL chốt vào BG) */
export const bqSend = (l: Pick<Line, 'bq'>) => (l.bq && !l.bq.ref && (!l.bq.exp || l.bq.keep) ? { bq: l.bq.no, bqi: l.bq.i, ...(l.bq.n ? { bqn: l.bq.n } : {}) } : {});

const vn = (n: number) => n.toLocaleString('vi-VN');
const q3 = (n: number) => String(Math.round(n * 1000) / 1000).replace('.', ',');
/* W6 ghi chú dòng giỏ (nội bộ, không in bill) */
export function bqNote(l: Pick<Line, 'bq' | 'qty' | 'unit'>, now: number, grp: string) {
  const b = l.bq;
  if (!b) return '';
  if (b.ref) return `đã báo ${vn(b.p)} (${b.w}) khác ĐVT / loại · chỉ tham khảo`;
  if (b.exp && !b.keep) return `${b.w} hết hạn · giá báo ${vn(b.p)}`;
  const base = now < b.p ? `giá ${grp} nay ${vn(now)} < giá báo ${vn(b.p)} (${b.w}) · lấy giá nay`
    : b.exp ? `giữ giá báo ${vn(b.p)} · ${b.w} hết hạn · đã duyệt` : `giá theo ${b.w} · ${vn(b.p)}`;
  return [base, Math.abs(l.qty - b.q) > 1e-9 && `báo cho SL ${q3(b.q)}`, b.n].filter(Boolean).join(' · ');
}

/* W3 nhãn ô hàng: own = BG có tên còn hạn (ghi giá) · tel = có BG ĐT còn hạn (không ghi giá) · exp = hết hạn ≤ off ngày */
export type Tag = { k: 'own' | 'tel' | 'exp'; p?: number };
export function gridTags(docs: Doc[], ids: string[]) {
  const m = new Map<string, Tag>(), rank = { own: 3, tel: 2, exp: 1 };
  for (const d of docs) {
    if (!live(d) || (d.cid && !ids.includes(d.cid))) continue;
    const k: Tag['k'] = isExp(d) ? 'exp' : d.cid ? 'own' : 'tel';
    for (const x of d.lines) { const o = m.get(x.pid); if (!o || rank[k] > rank[o.k]) m.set(x.pid, k === 'own' ? { k, p: x.price } : { k }); }
  }
  return m;
}
/* nhớ kết quả lần cuối (mỗi ô hàng gọi; danh sách phiếu đổi mới tính lại) */
let memo: { d: Doc[]; k: string; m: Map<string, Tag> } | null = null;
export const tagsFor = (docs: Doc[], ids: string[]) => { const k = ids.join('|'); if (!memo || memo.d !== docs || memo.k !== k) memo = { d: docs, k, m: gridTags(docs, ids) }; return memo.m; };
export const tagTxt = (t?: Tag) => (!t ? '' : t.k === 'own' ? `BG ${vn(t.p ?? 0)}` : t.k === 'tel' ? 'Có báo giá ĐT' : 'BG hết hạn');
/* W4 dải giỏ: BG có tên đang mở của khách / người mua hộ */
export const custQuotes = (docs: Doc[], ids: string[]) => docs.filter((d) => live(d) && !!d.cid && ids.includes(d.cid));
export const hasQuote = (docs: Doc[], cid: string) => docs.some((d) => live(d) && d.cid === cid);
/* R14 dòng thống kê trang Báo giá */
export const telStats = (docs: Doc[]) => { const t = docs.filter((d) => d.kind === 'quote' && d.tel); return { n: t.length, won: t.filter((d) => d.status.startsWith('Chốt')).length }; };

/* GMH-1 giá cũ: giỏ có người mua hộ → cùng cặp (A mua cho B) đứng đầu; khách tự mua → giá của chính khách, chưa có thì giá khách đã mua hộ người khác */
export function pmOf(c: Customer, buyer: Customer | null | undefined, k: string): Pm[] {
  if (c.type === 'walk') return [];
  const own = c.pm?.[k] ?? [];
  if (buyer) { const a = own.filter((x) => x.b === buyer.id); return a.length ? [...a, ...own.filter((x) => x.b !== buyer.id)] : own; }
  return own.length ? own : c.pm?.['h|' + k] ?? [];
}
/* bảng hỗ trợ giá: lọc Mua cho — '' tất cả · 'self' chính khách · id người được mua hộ */
export function pmPick(c: Customer, k: string, f: string): Pm[] {
  if (c.type === 'walk') return [];
  const own = c.pm?.[k] ?? [], ho = c.pm?.['h|' + k] ?? [];
  if (f === 'self') return own;
  if (f) return ho.filter((x) => x.ch === f);
  return [...own, ...ho].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')).slice(0, 5);
}
/* những người khách này đã mua hộ (để lọc) */
export const hoWho = (c: Customer) => {
  const m = new Map<string, string>();
  for (const [k, xs] of Object.entries(c.pm ?? {})) if (k.startsWith('h|')) for (const x of xs) if (x.ch && x.cho) m.set(x.ch, x.cho);
  return [...m].map(([id, n]) => ({ id, n }));
};
