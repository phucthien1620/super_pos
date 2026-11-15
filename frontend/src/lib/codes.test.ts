/* Lát 0: chạy cùng bộ ví dụ với backend/catalog/test_codes.py (bộ ví dụ code_cases.json cạnh tệp này) để hai bản quy tắc mã luôn giống nhau */
import { describe, expect, it } from 'vitest';
import C from './code_cases.json';
import { altCode, codeClash, codeSugs, normVal, valCode } from './codes';

describe('quy tắc mã (Lát 0)', () => {
  it('chuẩn hoá giá trị', () => { for (const [i, o] of C.normVal) expect(normVal(i), i).toBe(o); });
  it('mã trong SKU tự đặt', () => { for (const [v, p, o] of C.valCode) expect(valCode(v, p), v).toBe(o); });
  it('gợi ý Mã SP ≤ 8 ký tự, bỏ mã đã có', () => {
    for (const [n, b, u, o] of C.codeSugs as [string, string, string[], string[]][]) { const s = codeSugs(n, b, u); expect(s, n).toEqual(o); s.forEach((x) => expect(x.length).toBeLessThanOrEqual(8)); }
  });
  it('trùng mã', () => { for (const [a, o] of C.clash as [{ values: string[]; codes?: Record<string, string> }, object][]) expect(codeClash(a)).toEqual(o); });
  it('gợi ý mã khác', () => { expect(altCode('TR', 'Tròn', ['TR'])).toBe('TRO'); expect(altCode('16', '16', ['16'])).toBe('162'); });
});
