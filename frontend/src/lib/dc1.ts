/* DC-1 ("đồng ý" 2026-11-22, wireframe dc-1.html bản 2): đối chiếu công nợ chi tiết trong Sổ nợ khách / NCC.
   Máy chủ (books/dc1.py) dựng chi tiết từng chứng từ — các dòng cộng = tăng − giảm của chứng từ trong sổ; ở đây chỉ ghép chữ, in A4, dữ liệu Excel. */
import type { PrintDoc } from '../ui/Print';
import { fmt, fmtQ } from './pricing';
import { dmy } from './pur';
import { full, rName, type RRow } from './recon';

export type DItem = { n: string; t: number; c?: string; u?: string; q?: number; p?: number; x?: 1 };
export type DAl = { no: string; amt: number; g?: string };
export type DRef = { items: DItem[]; total?: number; paid?: number; debt?: number; by?: string; al?: string; how?: string; why?: string; hd?: string; inv?: string; pn?: string; disc?: number;
  als?: DAl[]; tot?: number /* DC-2 T1: gạch thô (kèm nhóm mua hộ) + cả phiếu giảm nợ bao nhiêu */ };
export type OPay = { d: string; no: string; how: string; amt: number };
export type ORow = { no: string; d: string | null; age: number; total: number; paid: number; left: number; pays: OPay[]; g?: string; gn?: string; inv?: string };
export type OSt = { rows: ORow[]; credit: number; other: number; debt: number };
export type HoRow = { no: string; d: string; who: string; total: number; paid: number; left: number; items?: DItem[] };
/* C6 khối in: HĐ người mua hộ chịu nợ thay (không cộng nợ) */
export const hoBlk = (ho: HoRow[] | null, name: string) => (ho?.length ? [{ title: `Tham khảo — người mua hộ đang chịu nợ thay cho ${name} (không cộng nợ)`,
  kv: ho.map((x) => [`${x.no} · ${dmy(x.d)} · ${x.who} chịu nợ`, `tổng ${fmt(x.total)} · đã trả ${fmt(x.paid)} · còn ${fmt(x.left)}`] as [string, string]) }] : []);
export type XRow = { d: string; ref: string; name: string; sub?: string; inc: number; dec: number; bal?: number; g?: string };

const sg = (t: number) => (t < 0 ? '−' : '') + fmt(Math.abs(t));
/* một dòng chi tiết: món "Ống PVC · 10 cây × 30.000 = 300.000" · dòng thêm "Giảm giá bill: −26.250" */
export const itTxt = (i: DItem) => (i.x ? `${i.n}: ${sg(i.t)}` : `${i.n} · ${fmtQ(Math.abs(i.q ?? 0))} ${i.u ?? ''} × ${fmt(i.p ?? 0)} = ${sg(i.t)}`);
/* DC-2: món thành cột thẳng [tên, SL ĐVT, đơn giá, thành tiền]; dòng thêm chỉ tên + tiền */
export const itRow = (i: DItem): [string, string, string, string] => (i.x ? [i.n, '', '', sg(i.t)] : [i.n, `${i.q != null && i.q < 0 ? '−' : ''}${fmtQ(Math.abs(i.q ?? 0))} ${i.u ?? ''}`.trim(), fmt(i.p ?? 0), sg(i.t)]);
export const ktOf = (r: DRef) => r.items.map((i) => itRow(i).join('\t')).join('\n');
export const goods = (r?: DRef) => !!r?.items.some((i) => !i.x);
/* DC-2 T1 / 2a: gạch của phiếu thu / điều chỉnh — đang xem một phần (S) thì chỉ HĐ của phần đó; rest = phần còn lại của phiếu trả HĐ khác */
export function gach(r: DRef, S?: string[]) {
  if (!r.als) return r.al ? { txt: 'gạch: ' + r.al, rest: 0 } : null;
  const xs = S?.length ? r.als.filter((a) => a.g && S.includes(a.g)) : r.als, part = xs.reduce((a, x) => a + x.amt, 0);
  if (!xs.length) return null;
  return { txt: 'Gạch: ' + xs.map((a) => `${a.no || 'nợ không gắn HĐ'} ${fmt(a.amt)}`).join(' · ') + (xs.length > 1 ? ` = ${fmt(part)}` : ''), rest: S?.length ? (r.tot ?? part) - part : 0 };
}
/* "Phiếu thu tổng 2.411.000 (Tiền mặt) · 811.000 còn lại trả HĐ khác của …" */
export const restTxt = (r: DRef, rest: number, name: string) => `Phiếu ${r.how ? 'thu' : 'điều chỉnh'} tổng ${fmt(r.tot ?? 0)}${r.how ? ` (${r.how})` : ''} · ${fmt(rest)} còn lại trả HĐ khác của ${name}`;
/* tóm tắt chứng từ: HĐ "Tổng · trả ngay · ghi nợ" (chỉ khi có trả ngay / giảm / phí) · thu nợ "gạch …" · trả hàng "từ HD…" */
export const refTxt = (r: DRef, o: { S?: string[] } = {}) => [r.total != null && (r.paid || r.items.some((i) => i.x)) && `Tổng ${fmt(r.total)} · trả ngay ${fmt(r.paid ?? 0)} · ghi nợ ${fmt(r.debt ?? 0)}`,
  !goods(r) && !r.als && r.how, /* DC-2: người lập / người ghi chỉ ở Excel (trang Chi tiết hàng) */ r.disc && `giảm nợ ${fmt(r.disc)}`, gach(r, o.S)?.txt, r.hd && 'từ ' + r.hd, r.pn && 'từ ' + r.pn,
  r.inv && 'HĐ NCC ' + r.inv, r.why && !r.als && 'lý do: ' + r.why].filter(Boolean).join(' · ');
export const payTxt = (o: ORow) => o.pays.map((p) => `${dmy(p.d)} ${p.how} ${fmt(p.amt)}${p.no !== o.no ? ` (${p.no})` : ''}`).join(' · ');
export const oName = (o: ORow, kind: 'kh' | 'ncc') => (o.no ? (kind === 'kh' ? 'HĐ ' : 'Phiếu nhập ') + o.no : 'Nợ không gắn ' + (kind === 'kh' ? 'HĐ' : 'phiếu'));

/* biên bản in (rcnDoc) + chi tiết → A4: tóm tắt vào dòng phụ, món thành bảng con cột thẳng (kt). S = phần đang xem, name = người chịu nợ */
export const withDet = (d: PrintDoc, m: Record<string, DRef>, o: { S?: string[]; name?: string } = {}): PrintDoc => ({ ...d, def: 'A4',
  lines: d.lines?.map((l) => { const r = m[String(l.ref ?? '')]; if (!r) return l;
    const g = gach(r, o.S), t = refTxt(r, { S: o.S });
    return { ...l, sub: [l.sub, t, g?.rest ? restTxt(r, g.rest, o.name ?? '') : ''].filter(Boolean).join(' · '), kt: goods(r) ? ktOf(r) : undefined }; }) });

/* in "Theo HĐ còn nợ" các HĐ đã chọn */
export function owedDoc(o: { kind: 'kh' | 'ncc'; name: string; phone?: string; rows: ORow[]; det: Record<string, DRef> | null; grp?: string }): PrintDoc {
  const ncc = o.kind === 'ncc', t = (k: 'total' | 'paid' | 'left') => o.rows.reduce((a, x) => a + x[k], 0);
  return { type: 'Đối chiếu công nợ ' + (ncc ? 'NCC' : 'khách'), title: 'ĐỐI CHIẾU CÔNG NỢ THEO ' + (ncc ? 'PHIẾU NHẬP' : 'HOÁ ĐƠN'), def: 'A4', opts: ['notes', 'sign', 'store'],
    date: 'đến ' + full(new Date().toISOString().slice(0, 10)),
    parties: [[ncc ? 'Nhà cung cấp' : 'Khách hàng', o.name + (o.phone ? ' · ' + o.phone : '')], ...(o.grp ? [['Phần', o.grp] as [string, string]] : []),
      ['Gồm', o.rows.map((x) => x.no || 'nợ không gắn HĐ').join(', ')]],
    cols: [{ k: 'd', t: 'Ngày' }, { k: 'name', t: ncc ? 'Phiếu nhập' : 'Hoá đơn', main: true }, { k: 'total', t: 'Tổng', m: true }, { k: 'paid', t: 'Đã trả', m: true }, { k: 'left', t: 'Còn nợ', m: true }],
    lines: o.rows.map((x) => { const r = o.det?.[x.no]; return { ref: x.no, d: x.d ? dmy(x.d) : '—', name: oName(x, o.kind), total: x.total, paid: x.paid, left: x.left,
      sub: [x.inv && 'HĐ NCC ' + x.inv, x.pays.length && 'Đã trả: ' + payTxt(x)].filter(Boolean).join(' · '), kt: r && goods(r) ? ktOf(r) : undefined }; }),
    totals: [['Tổng', t('total')], ['Đã trả', t('paid')], ['CÒN NỢ CÁC ' + (ncc ? 'PHIẾU' : 'HĐ') + ' TRÊN', t('left'), 'big']], notes: 'Hai bên thống nhất số liệu trên.',
    signs: [ncc ? 'Đại diện NCC' : 'Đại diện khách hàng', 'Đại diện cửa hàng'] };
}

/* dữ liệu trang "Đối chiếu" của Excel = bảng đang xem */
export const xRows = (rows: RRow[], kind: 'kh' | 'ncc', g?: string): XRow[] => rows.map((x) => ({ d: x.d ?? '', ref: x.k === 'dau' ? '' : x.ref, name: rName(x, kind),
  sub: [x.late && 'ghi sau chốt', x.inv && 'HĐ NCC ' + x.inv, x.why].filter(Boolean).join(' · '), inc: x.inc, dec: x.dec, bal: x.bal, g }));
export const oRows = (rows: ORow[], kind: 'kh' | 'ncc'): XRow[] => rows.map((x) => ({ d: x.d ?? '', ref: x.no, name: oName(x, kind), sub: payTxt(x), inc: x.total, dec: x.paid, bal: x.left, g: x.gn }));
