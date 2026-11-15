/* Kho K1: ô phạm vi đợt kiểm (cộng các cách, nhóm cha gồm nhóm con, NCC theo danh sách máy chủ, Tìm theo / chọn tất cả / đã chọn lên đầu) + quét mã */
import { describe, expect, it } from 'vitest';
import { byId, products } from '../data/mock';
import { desc, emptySc, isOn, keysOf, opts, scan, scopeKeys, setOn, shelfOf, sources, type Sc } from './kho';

const ong = byId('ong');
describe('kho · phạm vi', () => {
  it('nhóm cha gồm mọi nhóm con', () => {
    expect([...desc(['dn'])].sort()).toEqual(['dn', 'dn-ong', 'dn-van'].sort());
    const ks = scopeKeys({ ...emptySc(), cats: ['dn'] }, {});
    expect(ks.length).toBe(products.filter((p) => p.st !== 'luu' && p.cat.startsWith('dn')).reduce((a, p) => a + keysOf(p).length, 0));
  });
  it('các cách cộng lại, không trùng; hàng chọn tay = mọi loại; NCC theo danh sách máy chủ', () => {
    const sh = shelfOf(ong, null);
    const a = scopeKeys({ ...emptySc(), picks: [['ong', '']] }, {});
    expect(a.map((k) => k[1]).sort()).toEqual(keysOf(ong).sort());
    const b = scopeKeys({ ...emptySc(), picks: [['ong', '']], shelves: [sh] }, {});
    expect(new Set(b.map((k) => k.join('|'))).size).toBe(b.length);
    expect(b.length).toBeGreaterThanOrEqual(a.length);
    const n = scopeKeys({ ...emptySc(), ncc: ['s1'] }, { s1: [['keo', '']], s2: [['ong', '21-1.6']] });
    expect(n).toEqual([['keo', '']]);
  });
  it('Tìm theo một loại: đủ danh sách, mục đã chọn lên đầu, dòng chọn tất cả; Tất cả = tối đa 5 mỗi loại, ô trống = dùng gần đây', () => {
    const src = sources([{ id: 's1', name: 'Bình Minh', n: 3 }, { id: 's2', name: 'An Phát', n: 1 }]);
    let sc: Sc = setOn(emptySc(), 'ncc', 's1', true);
    const r = opts(src, '', 'ncc', sc, []);
    expect(r.L[0].all).toBe(true);
    expect(r.L.slice(1).map((o) => o.v)).toEqual(['s1', 's2']); /* đã chọn lên đầu dù tên xếp sau */
    expect(opts(src, '', '', sc, [{ t: 'ncc', v: 's2' }]).L.map((o) => o.lb)).toEqual(['NCC: An Phát']);
    const all = opts(src, 'o', '', sc, []);
    expect(['ncc', 'shelf', 'cat', 'item'].every((t) => all.L.filter((o) => o.t === t).length <= 5)).toBe(true);
    sc = setOn(sc, 'item', 'ong', true);
    expect(isOn(sc, 'item', 'ong') && sc.picks).toEqual([['ong', '']]);
    expect(setOn(sc, 'ncc', 's1', false).ncc).toEqual([]);
  });
  it('nhóm dạng cây khi Tìm theo Nhóm (nhóm con thụt lề), gõ chữ thì ghi đường dẫn', () => {
    const src = sources([]);
    const t = opts(src, '', 'cat', emptySc(), []).L.filter((o) => !o.all);
    const i = t.findIndex((o) => o.v === 'dn');
    expect(t[i + 1].d).toBe(1);
    expect(opts(src, 'ong nhua', 'cat', emptySc(), []).L.some((o) => o.lb === 'Điện nước › Ống nhựa')).toBe(true);
  });
});
describe('kho · quét mã', () => {
  it('mã loại → đúng loại, mã đơn vị lớn → hệ số', () => {
    expect(scan('8936012345671')).toEqual({ pid: 'ong', vid: '21-1.6', f: 1 });
    const bo = scan('8936012345688')!;
    expect(bo.vid).toBe('21-1.6');
    expect(bo.f).toBe(ong.units.find((u) => u.n === 'bó')!.f);
    expect(scan('khong-co')).toBeNull();
  });
});
