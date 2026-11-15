/* KH khách hỏi: gộp hàng chưa có theo tên không dấu (giống máy chủ purchase/asks.nk) */
import { describe, expect, it } from 'vitest';
import { nk } from './ask';

describe('khách hỏi · gộp tên', () => {
  it('không dấu, hoa thường, khoảng trắng, Ø như o', () => {
    expect(nk('  Ống  luồn Dây ĐIỆN  ')).toBe(nk('ong luon day dien'));
    expect(nk('Ống luồn Ø20')).toBe('ong luon o20');
    expect(nk('Keo AB')).not.toBe(nk('Keo A B'));
  });
});
