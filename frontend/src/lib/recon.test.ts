/* Lát E: cắt kỳ, nối tiếp lần chốt, lệch sau chốt, biên bản. Số liệu là ví dụ. */
import { describe, expect, it } from 'vitest';
import { closeMock, drift, range, rcnDoc, sum, type RRow, type RState } from './recon';

const rows: RRow[] = [
  { d: null, k: 'dau', ref: 'dau', inc: 1000, dec: 0 },
  { d: '2026-10-01', k: 'pn', ref: 'PN1', inc: 5000, dec: 0 },
  { d: '2026-10-05', k: 'tt', ref: 'PC1', inc: 0, dec: 2000 },
  { d: '2026-10-10', k: 'pn', ref: 'PN2', inc: 3000, dec: 0 },
];
describe('đối chiếu & chốt (Lát E)', () => {
  it('kỳ từ đầu / theo ngày', () => {
    expect(sum(rows, null, '2026-10-05')).toMatchObject({ head: 0, end: 4000, inc: 6000, dec: 2000 });
    expect(sum(rows, '2026-10-02', '2026-10-10')).toMatchObject({ head: 6000, end: 7000 });
  });
  it('mặc định đến hôm qua; nối tiếp lần chốt', () => {
    expect(range(null, '2026-10-19')).toEqual([null, '2026-10-18']);
    const st: RState = { rows, list: [] }, c = closeMock(st, 'ncc', 's1', '2026-10-05', 4000, 'Chị Thảo', '', 'Chủ', 1);
    expect(c).toMatchObject({ no: 'BB000001', from: null, amt: 4000, refs: { dau: 1000, PN1: 5000, PC1: -2000 } });
    expect(() => closeMock(st, 'ncc', 's1', '2026-10-05', 5000, 'x', '', 'Chủ', 2)).toThrow(/Lệch 1000/);
    expect(range(c, '2026-10-19')).toEqual(['2026-10-06', '2026-10-18']);
    expect(range({ ...c, to: '2026-10-18' }, '2026-10-19')).toEqual(['2026-10-19', '2026-10-19']);
    /* phiếu ghi sau chốt, ngày trong kỳ đã chốt → cảnh báo + vào đầu kỳ sau; tổng vẫn khớp sổ */
    const r2 = [...rows, { d: '2026-10-03', k: 'tt', ref: 'PC9', inc: 0, dec: 500 }];
    expect(drift(rows, c)).toBeNull();
    expect(drift(r2, c)).toMatchObject({ diff: -500, add: [{ ref: 'PC9' }] });
    const s = sum(r2, '2026-10-06', '2026-10-19', c);
    expect(s.head).toBe(4000);
    expect(s.rows[0]).toMatchObject({ ref: 'PC9', late: true });
    expect(s.end).toBe(r2.reduce((a, r) => a + r.inc - r.dec, 0));
    const d = rcnDoc({ kind: 'ncc', name: 'NCC thử', rows: r2, last: c }, '2026-10-06', '2026-10-19');
    expect(d.date).toBe('từ 06/10/2026 đến 19/10/2026');
    expect(d.parties?.some(([k, v]) => k === 'Nợ đầu kỳ' && /BB000001/.test(String(v)))).toBe(true);
  });
});
