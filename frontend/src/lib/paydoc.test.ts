import { describe, expect, it } from 'vitest';
import { payByDoc, payMemo, payRows, pur0, type PurState } from './pur';

/* TN-1 bản giả: trả nợ theo phiếu — gạch đúng phiếu chọn, trả một phần, không quá còn nợ, nợ chung là một dòng */
const S0: PurState = pur0;
const sid = S0.sup.map((x) => x.id).find((k) => payRows(S0, k).some((r) => r.no)) ?? '';
describe('payByDoc', () => {
  const rows = payRows(S0, sid), r = rows.find((x) => x.no)!;
  it('có NCC còn nợ theo phiếu trong dữ liệu giả', () => expect(r).toBeTruthy());
  it('trả một phần đúng phiếu, phiếu khác không đổi', () => {
    const { st, pc } = payByDoc(S0, sid, [{ no: r.no, amt: 1000 }], 'Tiền mặt');
    expect(pc.amt).toBe(1000);
    expect(st.rc.find((x) => x.no === r.no)!.paid).toBe(S0.rc.find((x) => x.no === r.no)!.paid + 1000);
    expect(st.rc.filter((x) => x.no !== r.no).map((x) => x.paid)).toEqual(S0.rc.filter((x) => x.no !== r.no).map((x) => x.paid));
    expect(pc.al).toEqual([{ no: r.no, amt: 1000 }]);
  });
  it('quá còn nợ / phiếu không có / danh sách rỗng → lỗi', () => {
    expect(() => payByDoc(S0, sid, [{ no: r.no, amt: r.left + 1 }], 'Tiền mặt')).toThrow();
    expect(() => payByDoc(S0, sid, [{ no: 'PN-KHONG-CO', amt: 1 }], 'Tiền mặt')).toThrow();
    expect(() => payByDoc(S0, sid, [], 'Tiền mặt')).toThrow();
  });
  it('nội dung chuyển khoản: tối đa 3 phiếu rồi +n; không theo phiếu thì TRA NO', () => {
    expect(payMemo([{ no: 'PN-1', amt: 1 }, { no: '', amt: 1 }], 'Bình Minh')).toBe('TRA PN-1 NO CHUNG');
    expect(payMemo([1, 2, 3, 4, 5].map((i) => ({ no: 'PN-' + i, amt: 1 })), 'x')).toBe('TRA PN-1 PN-2 PN-3 +2');
    expect(payMemo(null, 'Bình Minh')).toBe('TRA NO BÌNH MINH');
  });
});
