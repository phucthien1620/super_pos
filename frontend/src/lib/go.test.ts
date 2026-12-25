import { describe, expect, it } from 'vitest';
import { goName, goQ } from './go';

describe('LV hàng gõ tay · gõ nhanh', () => {
  it('tên=giá, SL sau tên, SL trước tên, chỉ giá', () => {
    expect(goQ('kẹp ống=2000')).toEqual({ name: 'kẹp ống', qty: 1, price: 2000 });
    expect(goQ('kẹp ống 3*=2000')).toEqual({ name: 'kẹp ống', qty: 3, price: 2000 });
    expect(goQ('3*kẹp ống = 2.000')).toEqual({ name: 'kẹp ống', qty: 3, price: 2000 });
    expect(goQ('=15000')).toEqual({ name: '', qty: 1, price: 15000 });
    expect(goQ('3*=2000')).toEqual({ name: '', qty: 3, price: 2000 });
    expect(goQ('/dây rút  nhỏ=1,500')).toEqual({ name: 'dây rút nhỏ', qty: 1, price: 1500 });
    expect(goQ('cát 2,5*=30000')).toEqual({ name: 'cát', qty: 2.5, price: 30000 });
  });
  it('kích thước trong tên không thành SL', () => {
    expect(goQ('vít 4*30 2*=500')).toEqual({ name: 'vít 4*30', qty: 2, price: 500 });
    expect(goQ('vít 4*30=500')).toEqual({ name: 'vít 4*30', qty: 1, price: 500 });
    expect(goQ('4*30 vít=500')).toEqual({ name: '4*30 vít', qty: 1, price: 500 });
  });
  it('không phải gõ nhanh → null', () => {
    for (const s of ['', 'keo', '5*keo', 'keo=', 'keo=0', 'a=b', '=abc', '0*=100']) expect(goQ(s)).toBeNull();
  });
  it('tên trống in "Hàng gõ tay"', () => {
    expect(goName('  ')).toBe('Hàng gõ tay');
    expect(goName(' Dây rút ')).toBe('Dây rút');
  });
});
