/* KHG-1: khách tổ chức in "Đơn vị · MST · Địa chỉ" (thiếu dòng nào bỏ dòng đó; thiếu tên đơn vị → tên khách) · tên gợi nhớ không bao giờ in */
import { describe, expect, it } from 'vitest';
import { custHi, custRows, orgRows } from './prdocs';

describe('KHG-1 in khách', () => {
  it('tổ chức: Đơn vị · MST · Địa chỉ · SĐT, không có tên gợi nhớ', () => {
    const r = custRows({ type: 'than', name: 'Cty Hoà Phát', nick: 'anh Hùng xe ben', kind: 'tc', orgName: 'CTY TNHH HOÀ PHÁT', mst: '0312345678', orgAddr: '45 Lê Văn Lương', phone: '0909' } as never);
    expect(r).toEqual([['Đơn vị', 'CTY TNHH HOÀ PHÁT'], ['MST', '0312345678'], ['Địa chỉ', '45 Lê Văn Lương'], ['SĐT', '0909', 'ph']]);
    expect(JSON.stringify(custHi('Bill khách', { type: 'than', name: 'Cty Hoà Phát', kind: 'tc', nick: 'anh Hùng xe ben' } as never))).not.toContain('xe ben');
  });
  it('thiếu tên đơn vị → tên khách; cá nhân như cũ', () => {
    expect(orgRows({ name: 'Cty A', kind: 'tc' })).toEqual([['Đơn vị', 'Cty A']]);
    expect(custRows({ type: 'than', name: 'Nguyễn Văn Ba', nick: 'Ba xe ben' } as never)).toEqual([['Khách', 'Nguyễn Văn Ba']]);
  });
});
