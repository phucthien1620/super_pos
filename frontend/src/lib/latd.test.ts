/* Lát D: SĐT có nhãn + tên người (tìm, khớp, nghi trùng), điều chỉnh nợ (kiểm, bản giả: phân bổ, sổ nợ) */
import { describe, expect, it } from 'vitest';
import { adjCheck, cleanPhones, phoneDup, phoneHit, phonesOf, phoneText, withPhones, type Adj } from './party';
import { adjDebt, debtOf, ledgerMock, offIso, pur0 } from './pur';

const S1 = { id: 's1', name: 'Bình Minh đại lý', phone: '0283 100', phones: [{ n: '0283 100', lb: 'Chính' }, { n: '0909 111 222', lb: 'Kế toán', nm: 'Chị Thảo' }] };

describe('SĐT (D-1 / T-8)', () => {
  it('hồ sơ cũ chỉ có phone → một số; lọc, nhãn trống, tối đa 3', () => {
    expect(phonesOf({ phone: '0903', phoneLabel: 'Chủ thầu' })).toEqual([{ n: '0903', lb: 'Chủ thầu' }]);
    expect(cleanPhones([{ n: '', lb: 'x' }, { n: '0909', lb: '' }, { n: '0911', lb: '', nm: ' Anh Ba ' }, { n: '1', lb: '' }, { n: '2', lb: '' }]))
      .toEqual([{ n: '0909', lb: 'Chính' }, { n: '0911', lb: 'Số 2', nm: 'Anh Ba' }, { n: '1', lb: 'Số 3' }]);
    expect(withPhones({ id: 'x' }, [{ n: '0911', lb: 'Kho', nm: 'A' }])).toMatchObject({ phone: '0911', phoneLabel: 'Kho' });
  });
  it('tìm khớp số phụ + tên người; nghi trùng 9 số cuối', () => {
    expect(phoneText(S1)).toContain('Chị Thảo');
    expect(phoneHit('0909111', S1)?.lb).toBe('Kế toán');
    expect(phoneHit('0283', S1)).toBeNull(); /* số chính: không cần chip */
    expect(phoneHit('thao', S1)?.nm).toBe('Chị Thảo');
    expect(phoneHit('binh minh', S1)).toBeNull(); /* khớp tên hồ sơ, không phải tên người */
    expect(phoneDup([S1], '0909111222')?.id).toBe('s1');
    expect(phoneDup([S1], '0909111222', 's1')).toBeUndefined();
  });
});

describe('Điều chỉnh nợ (D-2)', () => {
  const a = (x: Partial<Adj>): Adj => ({ mode: 'set', dir: 1, v: null, d: offIso(0), why: 'Lệch khi đối chiếu', wx: '', ...x });
  it('kiểm: số, chênh, không âm, lý do Khác, ngày, PIN Chủ', () => {
    expect(adjCheck(a({}), 100, true, false)).toBe('Gõ số tiền');
    expect(adjCheck(a({ v: 100 }), 100, true, false)).toBe('Không có chênh lệch');
    expect(adjCheck(a({ mode: 'delta', dir: -1, v: 200 }), 100, true, false)).toBe('Nợ sau điều chỉnh không được âm');
    expect(adjCheck(a({ v: 50, why: 'Khác' }), 100, true, false)).toBe('Gõ lý do');
    expect(adjCheck(a({ v: 50, d: offIso(2) }), 100, true, false)).toBe('Không chọn ngày sau hôm nay');
    expect(adjCheck(a({ v: 50, why: 'Nợ đầu kỳ', d: '' }), 100, true, false)).toBe('');
    expect(adjCheck(a({ v: 50 }), 100, false, false)).toBe('pin');
    expect(adjCheck(a({ v: 50 }), 100, false, true)).toBe('');
  });
  it('bản giả: giảm gạch nợ chung rồi phiếu nhập cũ trước, sổ khớp nợ; tăng vào nợ chung', () => {
    const d0 = debtOf(pur0, 's1');
    const r = adjDebt(pur0, 's1', -9500000, offIso(-2), 'Lệch', 'Chủ');
    expect(r.dc.no).toBe('DC-0001');
    expect(debtOf(r.st, 's1')).toBe(d0 - 9500000);
    expect(r.st.open.s1).toBe(0); /* 9.000.000 nợ đầu kỳ gạch trước */
    const l = ledgerMock(r.st, 's1');
    expect(l.end).toBe(debtOf(r.st, 's1'));
    expect(l.rows.find((x) => x.k === 'dc')?.dec).toBe(9500000);
    const r2 = adjDebt(r.st, 's1', 300000, null, 'Nợ đầu kỳ', 'Chủ');
    expect(debtOf(r2.st, 's1')).toBe(d0 - 9200000);
    expect(ledgerMock(r2.st, 's1').rows.findIndex((x) => x.ref === r2.dc.no)).toBeLessThan(2); /* không ngày: trước mọi chứng từ */
  });
});
