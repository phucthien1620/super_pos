import { describe, expect, it } from 'vitest';
import { nlNeed, type CustPick } from './pick';

const cp: CustPick = { only: true, ls: [{ id: 'p1', n: 'Anh Toàn', p: '0912345456', g: '', q: 'no', hm: 30000, hh: '', off: false }, { id: 'p2', n: 'Em Phúc', p: '0987654321', g: '', q: 'tra', hm: 0, hh: '', off: false },
  { id: 'p3', n: 'Anh Lực', p: '0938111777', g: '', q: 'no', hm: 0, hh: '2001-01-01', off: false }] };
describe('nlNeed', () => {
  it('không có danh sách: không hỏi', () => expect(nlNeed({}, undefined, 100)).toBe(''));
  it('ghi nợ phải chọn người; hết hạn = chọn lại', () => { expect(nlNeed(cp, undefined, 1)).toBe('chon'); expect(nlNeed(cp, { k: 'ls', id: 'p3' }, 0)).toBe('chon'); });
  it('quyền, hạn mức mỗi lần, người lạ', () => {
    expect(nlNeed(cp, { k: 'ls', id: 'p2' }, 0)).toBe('');
    expect(nlNeed(cp, { k: 'ls', id: 'p2' }, 1)).toMatch(/chỉ lấy hàng đã trả/);
    expect(nlNeed(cp, { k: 'ls', id: 'p1' }, 30000)).toBe('');
    expect(nlNeed(cp, { k: 'ls', id: 'p1' }, 30001)).toMatch(/Vượt hạn mức mỗi lần/);
    expect(nlNeed(cp, { k: 'new', n: 'Hải', p: '0911000222', how: 'goi', w: 'Hạnh' }, 0)).toBe('');
    expect(nlNeed(cp, { k: 'new', n: 'Hải', p: '0911000222', how: 'goi', w: 'Hạnh' }, 1)).toMatch(/cần PIN/);
    expect(nlNeed(cp, { k: 'cc' }, 999)).toBe('');
  });
});
