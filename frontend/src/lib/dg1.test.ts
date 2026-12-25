/* DG-1: giá đơn vị dòng lượng nhỏ / ghép (ví dụ trên wireframe dg-1.html) */
import { describe, expect, it } from 'vitest';
import { unitPx } from './small';

describe('DG-1 unitPx', () => {
  it('chia chẵn', () => {
    expect(unitPx(101250, 2.25)).toEqual({ v: 45000, apx: false }); /* 2 lít 1 xị */
    expect(unitPx(108000, 0.9)).toEqual({ v: 120000, apx: false }); /* 900 g */
    expect(unitPx(20000, 0.5)).toEqual({ v: 40000, apx: false }); /* 1 xị × 2 phần */
  });
  it('lẻ → ≈, làm tròn đồng', () => expect(unitPx(25000, 2.3)).toEqual({ v: 10870, apx: true }));
  it('lượng 0 không chia', () => expect(unitPx(1000, 0)).toEqual({ v: 0, apx: false }));
});
