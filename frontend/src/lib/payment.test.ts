import { describe, expect, it } from 'vitest';
import { customers, walk } from '../data/mock';
import { computePay, earnPoints } from './payment';

const none = { cash: 0, ck: 0, card: 0, salary: 0, debt: 0 };
const tung = customers[0]; /* nợ 3,8tr / hạn mức 10tr */

describe('computePay', () => {
  it('tiền mặt: tự bớt lẻ dưới 1.000đ, thừa trả khách', () => {
    const r = computePay(200800, { ...none, cash: 250000 }, walk);
    expect(r).toMatchObject({ need: 200000, diff: -800, change: 50000, debtAuto: 0, debtErr: null });
  });
  it('có chuyển khoản: cũng bớt lẻ (Bớt lẻ: mọi hình thức); cửa hàng đặt "Không bớt" thì giữ số lẻ', () => {
    expect(computePay(200800, { ...none, cash: 100000, ck: 100000 }, walk)).toMatchObject({ need: 200000, diff: -800, change: 0 });
    expect(computePay(200800, { ...none, ck: 200800 }, walk, 0)).toMatchObject({ need: 200800, diff: 0 });
  });
  it('khách lẻ trả thiếu: không tự ghi nợ, báo còn thiếu', () => {
    const r = computePay(200800, { ...none, cash: 100000 }, walk);
    expect(r.change).toBeLessThan(0);
    expect(r.debtAuto).toBe(0);
  });
  it('khách có hồ sơ trả thiếu: tự ghi nợ phần thiếu (sau bớt lẻ)', () => {
    const r = computePay(200800, { ...none, cash: 100000 }, tung);
    expect(r).toMatchObject({ need: 200000, debtAuto: 100000, change: 0, debt: 100000, curDebt: 3900000, debtErr: null });
  });
  it('vượt hạn mức nợ thì chặn', () => {
    expect(computePay(7000000, { ...none, cash: 100000 }, tung).debtErr).toBe('limit');
  });
  it('khách mua nhanh (không lưu) không được ghi nợ; thân thiết hạn mức 0 thì ghi nợ phải duyệt', () => {
    expect(computePay(100000, { ...none, debt: 100000 }, walk).debtErr).toBe('none');
    expect(computePay(100000, { ...none, debt: 100000 }, customers[4]).debtErr).toBe('limit');
  });
});

describe('earnPoints', () => {
  it('chỉ thành viên, tính trên tiền thực thu', () => {
    expect(earnPoints(true, 250000, 201000)).toBe(20);
    expect(earnPoints(true, 55000, 201000)).toBe(5);
    expect(earnPoints(false, 250000, 201000)).toBe(0);
  });
});

describe('Giao nhận · COD', () => {
  it('bill có giao + COD: phần thiếu thành COD (cả khách mua nhanh), không xét hạn mức', () => {
    const r = computePay(200000, { cash: 50000, ck: 0, card: 0, salary: 0, debt: 0 }, walk, undefined, true);
    expect(r).toMatchObject({ need: 200000, debtAuto: 150000, debt: 150000, debtErr: null, curDebt: 0 });
    expect(computePay(200000, { cash: 50000, ck: 0, card: 0, salary: 0, debt: 0 }, walk).debtAuto).toBe(0);
  });
});
