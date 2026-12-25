import { afterEach, expect, it } from 'vitest';
import { buyNum, buyTxt } from './buy';
import { ccView } from './cc';

afterEach(() => { ccView.num = false; });
it('GN-1: hai giá khác nhau / bằng nhau / CK dòng / đơn vị phụ; xem chữ thì không lộ số', () => {
  ccView.num = true;
  expect(buyTxt({ v: 97000, n: 95000, p: 100000, ck: 5, w: 'phí vận chuyển' })).toBe('Giá NCC 95.000 (100.000 − CK 5%) · Có chi phí 97.000 (+2.000 phí vận chuyển)');
  expect(buyTxt({ v: 20000 })).toBe('Giá nhập 20.000');
  expect(buyTxt({ v: 19000, p: 20000, ck: 5 })).toBe('Giá nhập 19.000 (20.000 − CK 5%)');
  expect(buyTxt({ v: 20000, n: 24000, w: 'hàng tặng' })).toBe('Giá NCC 24.000 · Có chi phí 20.000 (−4.000 hàng tặng)');
  expect(buyNum({ v: 1180.42, n: 1150 }, 24)).toMatchObject({ v: 28330, n: 27600, two: true });
  ccView.num = false;
  expect(buyTxt({ v: 97000, n: 95000, w: 'VAT' })).not.toMatch(/9[57]/);
});
