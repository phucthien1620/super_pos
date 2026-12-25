/* Lát E (DUYỆT MÔ TẢ Lát E + wireframe _shared/recon.js, "đồng ý T-1…T-6"): đối chiếu & chốt công nợ, dùng chung NCC và khách.
   Dòng sổ theo ngày chứng từ (d yyyy-mm-dd, null = nợ đầu kỳ không ngày). Máy chủ (books/recon.py) tự tính lại khi chốt và khoá kỳ đã chốt;
   ở đây: cắt kỳ để xem / in (E-2), lệch sau chốt (E-3), biên bản in (E-5). */
import type { PrintDoc } from '../ui/Print';
import { dmy as dm, offIso } from './pur';

export type RRow = { d: string | null; k: string; ref: string; inc: number; dec: number; why?: string; inv?: string; inD?: string; late?: boolean; bal?: number; gs?: Record<string, number> /* MHH-2 phần của từng nhóm */ };
export type Rcn = { no: string; kind: 'ncc' | 'kh'; id: string; from: string | null; to: string; amt: number; who: string; note: string; prev: string; by: string; at: string;
  refs: Record<string, number>; doc: { head: number; rows: RRow[]; end: number } };
export type RState = { rows: RRow[]; list: Rcn[]; grp?: [string, string][] /* MHH-2: người mua hộ chịu nợ thay khách → [nhóm, tên] */ };
/* MHH-2: chỉ phần của các nhóm đã chọn (dòng chia nhiều nhóm lấy đúng phần), bỏ dòng 0đ */
export const inG = (rows: RRow[], S: string[]) => rows.flatMap((r) => {
  const v = S.reduce((a, k) => a + (r.gs?.[k] ?? 0), 0);
  return v ? [{ ...r, inc: Math.max(v, 0), dec: Math.max(-v, 0) }] : [];
});

const KN: Record<string, string> = { dau: 'Nợ đầu kỳ', pn: 'Phiếu nhập', tt: 'Đã trả', tn: 'Trả hàng', dc: 'Điều chỉnh', thu: 'NCC trả tiền', gh: 'NCC giảm giá HĐ', dn: 'Điều chỉnh phiếu nhập', bh: 'HĐ ghi nợ', tr: 'Trả hàng',
  coc: 'Cọc chuyển trả trước', ck: 'CK không về', late: 'Ghi sau chốt' };
/* khách: tn = thu nợ (NCC: tn = trả hàng) */
export const rName = (r: RRow, kind: 'ncc' | 'kh') => (r.k === 'dau' ? KN.dau : (kind === 'kh' && r.k === 'tn' ? 'Thu nợ' : KN[r.k] ?? r.k) + ' · ' + r.ref);
export const net = (r: RRow) => r.inc - r.dec;
export const day = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const full = (iso?: string | null) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : 'đầu kỳ');
export { dm };
const le = (d: string | null, t: string) => !d || d <= t;

/* E-2: kỳ mặc định. Đã chốt: từ ngày sau ngày chốt; chưa: từ đầu. Đến: hôm qua (chứng từ hôm nay không bị khoá); chốt hôm qua rồi thì hôm nay */
export function range(last: Rcn | null, today = offIso(0)): [string | null, string] {
  const f = last ? day(last.to, 1) : null, y = day(today, -1);
  return [f, f && f > y ? today : y];
}
/* E-3: so sổ hiện tại với ảnh lúc chốt (mọi chứng từ ngày ≤ ngày chốt) */
export function drift(rows: RRow[], c: Rcn | null) {
  if (!c) return null;
  const now: Record<string, number> = {}, add: RRow[] = [], chg: { r: RRow; was: number }[] = [], del: { ref: string; was: number }[] = [];
  for (const r of rows.filter((x) => le(x.d, c.to))) now[r.ref] = (now[r.ref] ?? 0) + net(r);
  for (const r of rows.filter((x) => le(x.d, c.to))) {
    if (!(r.ref in c.refs)) add.push(r);
    else if (c.refs[r.ref] !== now[r.ref] && !chg.some((y) => y.r.ref === r.ref)) chg.push({ r, was: c.refs[r.ref] });
  }
  for (const k of Object.keys(c.refs)) if (!(k in now)) del.push({ ref: k, was: c.refs[k] });
  const cur = rows.filter((x) => le(x.d, c.to)).reduce((a, r) => a + net(r), 0);
  return cur === c.amt && !add.length && !chg.length && !del.length ? null : { c, cur, diff: cur - c.amt, add, chg, del, now };
}
/* kỳ [f, t]. Nối tiếp lần chốt (f = ngày sau ngày chốt): nợ đầu kỳ = số đã chốt, chứng từ ghi sau chốt mà ngày trong kỳ cũ vào đầu kỳ này (nhãn) */
export function sum(rows: RRow[], f: string | null, t: string, c: Rcn | null = null) {
  let head = 0, pre: RRow[] = [];
  if (c && f === day(c.to, 1)) {
    head = c.amt;
    const dr = drift(rows, c);
    if (dr) pre = [...dr.add.map((r) => ({ ...r, late: true })),
      ...dr.chg.map((y) => { const v = dr.now[y.r.ref] - y.was; return { ...y.r, late: true, inc: Math.max(v, 0), dec: Math.max(-v, 0), why: `sửa sau chốt: ${y.was} → ${dr.now[y.r.ref]}` }; }),
      ...dr.del.map((y) => ({ d: c.to, k: 'late', ref: y.ref, late: true, inc: Math.max(-y.was, 0), dec: Math.max(y.was, 0), why: 'huỷ sau chốt' }))];
  } else head = rows.filter((r) => f && (!r.d || r.d < f)).reduce((a, r) => a + net(r), 0);
  let bal = head;
  const In = [...pre, ...rows.filter((r) => r.d && (!f || r.d >= f) && r.d <= t || (!f && !r.d))].map((r) => { bal += net(r); return { ...r, bal }; });
  return { head, rows: In, inc: In.reduce((a, r) => a + r.inc, 0), dec: In.reduce((a, r) => a + r.dec, 0), end: bal };
}
/* biên bản: kỳ đang xem, hoặc c = biên bản đã chốt (in lại đúng số lúc chốt) */
export function rcnDoc(o: { kind: 'ncc' | 'kh'; name: string; phone?: string; rows: RRow[]; last: Rcn | null; part?: string /* DC-2: phần mua hộ đang xem */ }, f: string | null, t: string, c?: Rcn): PrintDoc {
  const s = c ? c.doc : sum(o.rows, f, t, o.last), from = c ? c.from : f, ncc = o.kind === 'ncc';
  const head = c?.prev ? 'theo biên bản chốt ' + c.prev : !c && o.last && f === day(o.last.to, 1) ? `theo biên bản chốt ${o.last.no} ngày ${full(o.last.to)}` : '';
  return {
    type: 'Đối chiếu công nợ ' + (ncc ? 'NCC' : 'khách'), title: 'BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ', no: c?.no, def: 'A5', opts: ['notes', 'sign', 'store'],
    date: (from ? `từ ${full(from)} ` : '') + 'đến ' + full(c ? c.to : t),
    parties: [[ncc ? 'Nhà cung cấp' : o.part ? 'Người chịu nợ' : 'Khách hàng', o.name + (o.phone ? ' · ' + o.phone : '')], ...(o.part ? [['Phần', o.part] as [string, string]] : []), ['Theo', ncc ? 'ngày chứng từ (ngày HĐ của NCC)' : 'ngày chứng từ'],
      ...(head ? [['Nợ đầu kỳ', head] as [string, string]] : []), ...(c ? [['Đã chốt', `${c.at} · ${c.who} xác nhận`] as [string, string]] : [])],
    cols: [{ k: 'd', t: 'Ngày' }, { k: 'name', t: 'Chứng từ', main: true }, { k: 'inc', t: 'Tăng', m: true }, { k: 'dec', t: 'Giảm', m: true }, { k: 'amt', t: 'Còn nợ', m: true }],
    lines: s.rows.map((r) => ({ ref: r.ref, d: r.d ? dm(r.d) : 'đầu kỳ', name: rName(r, o.kind), sub: [r.late ? 'ghi sau chốt' : '', r.inv ? 'HĐ ' + r.inv : r.why ?? ''].filter(Boolean).join(' · '),
      inc: r.inc || '', dec: r.dec || '', amt: r.bal ?? 0, l80: `${r.d ? dm(r.d) : 'đầu kỳ'} · ${rName(r, o.kind)}` })),
    totals: [['Nợ đầu kỳ', s.head], ['NỢ CUỐI KỲ', s.end, 'big']], notes: (c?.note ? c.note + '. ' : '') + 'Hai bên thống nhất số liệu trên.',
    signs: [ncc ? 'Đại diện NCC' : 'Đại diện khách hàng', 'Đại diện cửa hàng'],
  };
}
/* bản dữ liệu giả: chốt ở trình duyệt (máy chủ thật mới khoá kỳ) */
export function closeMock(st: RState, kind: 'ncc' | 'kh', id: string, to: string, amt: number, who: string, note: string, by: string, seq: number): Rcn {
  const last = st.list[0] ?? null, upto = st.rows.filter((r) => le(r.d, to)), end = upto.reduce((a, r) => a + net(r), 0);
  if (amt !== end) throw new Error(`Lệch ${amt - end}đ so với sổ`);
  const refs: Record<string, number> = {};
  for (const r of upto) refs[r.ref] = (refs[r.ref] ?? 0) + net(r);
  const from = last ? day(last.to, 1) : null;
  return { no: 'BB' + String(seq).padStart(6, '0'), kind, id, from, to, amt: end, who, note, prev: last ? `${last.no} ngày ${full(last.to)}` : '', by, at: full(offIso(0)), refs, doc: sum(st.rows, from, to, last) };
}
