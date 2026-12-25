import { describe, expect, it } from 'vitest';
import { costEq, costNoteOf, costRead, costU0, unitBy, vnum } from './costUnit';
import type { Product } from './types';

const P = (o: Partial<Product> = {}) => ({ id: 'x', name: 'Keo', units: [{ n: 'lon', f: 1 }, { n: 'lốc', f: 3 }, { n: 'thùng', f: 24 }], buyUnit: 'thùng', saleUnit: 'lon', ...o }) as unknown as Product;

describe('VDV-1 vốn theo đơn vị', () => {
  it('chọn sẵn đơn vị mua mặc định, không có thì đơn vị chính', () => {
    expect(costU0(P()).n).toBe('thùng');
    expect(costU0(P({ buyUnit: 'bao' })).n).toBe('lon');
  });
  it('ô chọn đơn vị: 300.000 / thùng = 12.500 / lon', () => {
    const p = P(), r = costRead(p, '300.000', null, p.units[2]);
    expect(r).toMatchObject({ v: 12500, raw: 300000 });
    expect(costEq(p, r)).toBe('= 12.500 / lon · 1 thùng = 24 lon');
    expect(costNoteOf(r)).toBe('300.000/thùng');
  });
  it('chia không hết giữ 2 số lẻ', () => {
    const p = P(), r = costRead(p, '100000', null, p.units[1]);
    expect(r).toMatchObject({ v: 33333.33 });
    expect(vnum(33333.33)).toBe('33.333,33');
  });
  it('bảng: gõ đuôi tên đơn vị (không dấu, chữ đầu), 300k = 300.000', () => {
    const p = P();
    expect(costRead(p, '300000 thùng')).toMatchObject({ v: 12500 });
    expect(costRead(p, '300k t')).toMatchObject({ v: 12500 });
    expect(costRead(p, '90000 loc')).toMatchObject({ v: 30000 });
    expect(costRead(p, '12500')).toMatchObject({ v: 12500 });
  });
  it('sai tên đơn vị → báo lỗi kèm danh sách', () => {
    expect(costRead(P(), '30000 bao')).toEqual({ err: 'không có đơn vị "bao" (có: lon, lốc, thùng)' });
  });
  it('chữ đầu trùng nhiều đơn vị → không đoán', () => {
    expect(unitBy([{ n: 'thùng', f: 24 }, { n: 'tấm', f: 2 }] as never, 't')).toBeUndefined();
  });
  it('hàng 1 đơn vị: đuôi chữ vẫn là mã chữ như cũ (không đọc đơn vị)', () => {
    const r = costRead(P({ units: [{ n: 'cái', f: 1 }] } as never), '8000');
    expect(r).toMatchObject({ v: 8000 });
  });
  it('trống → null', () => { expect(costRead(P(), '  ')).toBeNull(); });
});
