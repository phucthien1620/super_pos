/* Lát C (DUYỆT WIREFRAME Mua hàng · Sổ chứng từ · Lát C): sổ nợ NCC theo ngày chứng từ (bản giả) · C-2 ngày · Sổ chứng từ lọc / tổng / quyền */
import { describe, expect, it } from 'vitest';
import { collect, search, BTYPES } from './books';
import { dateChk, debtOf, docRecon, isoOff, ledgerMock, offIso, payDebt, pur0 } from './pur';

describe('B7 sổ nợ NCC theo ngày chứng từ', () => {
  it('cuối sổ = nợ hiện tại mọi NCC; phiếu nhập xếp theo ngày HĐ', () => {
    for (const s of pur0.sup) expect(ledgerMock(pur0, s.id).end).toBe(debtOf(pur0, s.id));
    const l = ledgerMock(pur0, 's1'), pn = l.rows.find((x) => x.ref === 'PN-0010')!;
    expect(pn.d).toBe(offIso(-11));
    expect(pn.inD).toBe(offIso(-9));
    expect(l.rows[0].k).toBe('dau');
  });
  it('kỳ: nợ đầu kỳ = trước ngày đầu; đến = trống là hôm nay', () => {
    const l = ledgerMock(pur0, 's1', offIso(-10));
    expect(l.head).toBe(12383800);
    expect(l.rows.map((x) => x.ref)).toEqual(['PC-0020']);
    expect(ledgerMock(pur0, 's1', null, offIso(-12)).end).toBe(9000000);
  });
  it('trả nợ có ngày trên phiếu → vào sổ đúng ngày; đối chiếu theo kỳ', () => {
    const r = payDebt(pur0, 's1', 500000, 'Tiền mặt', offIso(-2));
    expect(r.pc.d).toBe(-2);
    const l = ledgerMock(r.st, 's1');
    expect(l.rows.find((x) => x.ref === r.pc.no)!.d).toBe(offIso(-2));
    expect(l.end).toBe(debtOf(r.st, 's1'));
    const d = docRecon(r.st, 's1', ledgerMock(r.st, 's1', offIso(-10)));
    expect(d.totals![0]).toEqual(['Nợ đầu kỳ', 12383800]);
  });
  it('C-2: không sau hôm nay; lùi > 7 ngày cần Chủ', () => {
    expect(dateChk(offIso(1), 'chu')).toMatch(/sau hôm nay/);
    expect(dateChk(offIso(-8), 'nha')).toBe('pin');
    expect(dateChk(offIso(-7), 'nha')).toBe('');
    expect(dateChk(offIso(-30), 'chu')).toBe('');
    expect(isoOff(offIso(-400))).toBe(-400);
  });
});

describe('B8 Sổ chứng từ (bản giả)', () => {
  const all = collect({ hist: [{ no: 'HD1', day: 0, time: '08:00', cid: 'c1', name: 'Anh Tùng', group: 'Thợ', by: 'Lan', pay: 'Tiền mặt 10.000 · Ghi nợ 14.000', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }] },
    { no: 'HD0', day: 400, time: '09:00', cid: 'c1', name: 'Anh Tùng', group: 'Thợ', by: 'Lan', pay: 'Tiền mặt', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }] }],
  rets: [], docs: [], pur: pur0, cash: [] });
  const T = BTYPES.map((t) => t[0]);
  it('gộp nhiều loại, mới nhất trước, tìm không dấu theo tên hàng / NCC', () => {
    const r = search(all, { types: T, q: '', page: 1, from: offIso(-30) }, true);
    expect(r.rows[0].no).toBe('HD1');
    expect(new Set(r.rows.map((x) => x.k))).toEqual(new Set(['ban', 'pn', 'tc']));
    expect(r.rows.find((x) => x.no === 'HD1')!.st).toBe('Còn nợ 14.000');
    expect(search(all, { types: T, q: 'binh minh', page: 1 }, true).rows.every((x) => /Bình Minh/.test(x.who))).toBe(true);
    expect(search(all, { types: ['ban'], q: 'keo', page: 1 }, true).n).toBe(2);
  });
  it('khoảng ngày: từ năm trước, đến trống = hôm nay; có đến thì chỉ trong khoảng', () => {
    expect(search(all, { types: ['ban'], q: '', page: 1, from: offIso(-500) }, true).n).toBe(2);
    expect(search(all, { types: ['ban'], q: '', page: 1, from: offIso(-500), to: offIso(-365) }, true).rows.map((x) => x.no)).toEqual(['HD0']);
  });
  it('nhân viên ngoài: không phiếu nhập / trả NCC / thu-chi; tổng chỉ Bán', () => {
    const r = search(all, { types: T, q: '', page: 1 }, false);
    expect(r.rows.some((x) => ['pn', 'tn', 'tc'].includes(x.k))).toBe(false);
    expect(Object.keys(r.sum)).toEqual(['ban']);
    expect(r.types).not.toContain('pn');
  });
});
