/* NL-1 (DUYỆT WIREFRAME nl-1.html; "đồng ý NL-1C1…C3"): người được lấy hàng thay khách / công ty. Máy chủ: backend/sales/pick.py (kiểm lại khi bán). */
export interface Picker { id: string; n: string; p: string; g: string; q: 'tra' | 'no'; hm: number; hh: string; off: boolean; by?: string; at?: string }
export interface CustPick { only?: boolean; ls?: Picker[]; po?: boolean /* NL-1C4 bắt buộc Số đơn khách */ }
/* người lấy của bill: cc chính chủ · ls người trong danh sách · new người khác (xác nhận gọi: w = người bên khách xác nhận / PIN) */
export type NlPick = { k: 'cc' } | { k: 'ls'; id: string } | { k: 'new'; n: string; p: string; how: 'goi' | 'pin'; w?: string; add?: boolean };
export interface InvPick { k: string; n: string; p?: string; how?: string; by?: string }

const today = () => new Date().toLocaleDateString('sv');
export const dead = (x: Picker) => x.off || (!!x.hh && x.hh < today());
export const mask = (p: string) => { const d = p.replace(/\D/g, ''); return d.length < 7 ? p : `${d.slice(0, 4)} *** ${d.slice(-3)}`; };
export const qTxt = (x: Picker) => (x.q === 'no' ? 'được ghi nợ' : 'chỉ lấy hàng đã trả') + (x.hm ? ` · tối đa ${x.hm.toLocaleString('vi-VN')}đ/lần` : '');
export const hasList = (cp?: CustPick) => !!cp?.ls?.length;
export function nlName(cp: CustPick | undefined, nl?: NlPick) {
  if (!nl) return '';
  if (nl.k === 'cc') return 'Chính chủ';
  if (nl.k === 'new') return nl.n;
  const x = cp?.ls?.find((y) => y.id === nl.id); return x?.n ?? '';
}
export function nlPhone(cp: CustPick | undefined, nl?: NlPick) {
  if (!nl || nl.k === 'cc') return '';
  return nl.k === 'new' ? nl.p : cp?.ls?.find((y) => y.id === nl.id)?.p ?? '';
}
/* C2 kiểm trước khi thanh toán (giống máy chủ): '' được · 'chon' phải chọn người lấy · còn lại = lý do cần PIN Chủ / Người nhà */
export function nlNeed(cp: CustPick | undefined, nl: NlPick | undefined, debt: number): string {
  if (!hasList(cp)) return '';
  if (!nl) return debt > 0 ? 'chon' : '';
  if (nl.k === 'cc') return '';
  if (nl.k === 'ls') {
    const x = cp!.ls!.find((y) => y.id === nl.id);
    if (!x || dead(x)) return 'chon';
    if (debt > 0 && x.q === 'tra') return `${x.n} chỉ lấy hàng đã trả: ghi nợ cần PIN Chủ / Người nhà`;
    if (debt > 0 && x.hm && debt > x.hm) return `Vượt hạn mức mỗi lần của ${x.n} (${x.hm.toLocaleString('vi-VN')}đ): cần PIN`;
    return '';
  }
  if (nl.how === 'pin') return `Người lấy ${nl.n} chưa có trong danh sách: xác nhận bằng PIN`;
  return debt > 0 && cp!.only ? `Người lấy ${nl.n} chưa có trong danh sách: ghi nợ cần PIN` : '';
}
