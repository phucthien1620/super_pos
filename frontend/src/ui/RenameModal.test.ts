/* BDH-1 C4: giữ tên cũ để tìm · tên gần giống */
import { describe, expect, it } from 'vitest';
import { keepAlias, nearName } from './RenameModal';

describe('BDH-1 C4 sửa tên', () => {
  it('giữ tên cũ: nối vào tên gọi khác, không trùng, cắt theo độ dài', () => {
    expect(keepAlias(undefined, 'Anh Ba', 200)).toBe('Anh Ba');
    expect(keepAlias('Ba điện', 'Anh Ba', 200)).toBe('Ba điện; Anh Ba');
    expect(keepAlias('Ba điện; anh ba', 'Anh Ba', 200)).toBe('Ba điện; anh ba');
    expect(keepAlias('x'.repeat(118), 'Anh Ba', 120)).toHaveLength(120);
  });
  it('tên gần giống: bỏ dấu, chứa nhau (≥ 4 ký tự)', () => {
    expect(nearName('Ba Hùng – Q8', 'ba hung – q8')).toBe(true);
    expect(nearName('Ba Hùng', 'Ba Hùng – thợ điện Q8')).toBe(true);
    expect(nearName('Ba', 'Ba Hùng')).toBe(false);
    expect(nearName('Cô Mai', 'Chú Tư')).toBe(false);
  });
});
