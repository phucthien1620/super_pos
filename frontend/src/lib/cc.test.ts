import { describe, expect, it } from 'vitest';
import { ccCode, ccErr, ccNum, ccPct, ccView } from './cc';

const c1 = { codes: ['UDTQCXSHNO', 'FLKBVREGPZ'], use: 0, round: 'k1' as const, nv: false };
const c2 = { ...c1, use: 1 };
describe('P23 mã chữ giá vốn', () => {
  it('làm tròn theo nghìn 1 số lẻ', () => {
    expect(ccCode(1234567, c1)).toBe('UDTQ.X');
    expect(ccCode(315567, c2)).toBe('KFV.R');
    expect(ccCode(20000, c1)).toBe('DO');
    expect(ccCode(-1500, c1)).toBe('−U.C');
  });
  it('theo nghìn / đủ số', () => {
    expect(ccCode(315567, { ...c2, round: 'k0' })).toBe('KFR');
    expect(ccCode(315567, { ...c2, round: 'full' })).toBe('KFVVRE');
  });
  it('gõ chữ ra số, gõ số giữ số', () => {
    expect(ccNum('KFV.R', c2)).toBe(315600);
    expect(ccNum('kfv.r', c2)).toBe(315600);
    expect(ccNum('KFVVRE', { ...c2, round: 'full' })).toBe(315567);
    expect(ccNum('25.300', c2)).toBe(25300);
  });
  it('kiểm bảng mã', () => {
    expect(ccErr('UDTQCXSHNO')).toBe('');
    expect(ccErr('ABCDEFGHIA')).toBe('Chữ bị trùng: A');
    expect(ccErr('ABC')).toMatch(/đủ 10/);
  });
});

describe('P23 lãi % ở Hàng hoá (bước 5)', () => {
  it('mã hoá từng chữ số, Alt+V hiện số', () => {
    expect(ccPct(39)).toBe('TN%');
    ccView.num = true; expect(ccPct(39)).toBe('39%'); ccView.num = false;
  });
});

describe('vốn = 0 (chưa có giá nhập / NCC) hiện "—", không ra chữ "O" trông như số 0', () => {
  it('cả chế độ chữ lẫn số', async () => {
    const { cf, ccView } = await import('./cc');
    ccView.num = false; expect(cf(0)).toBe('—');
    ccView.num = true; expect(cf(0)).toBe('—'); expect(cf(26600)).toBe('26.600');
    ccView.num = false;
  });
});

describe('VON-1 mặc định hiện số', () => {
  it('show=so → số; Alt+V đảo tạm → chữ; tắt → về chữ', async () => {
    const { cf, ccView } = await import('./cc'), { shop } = await import('../data/mock');
    shop.cc.show = 'so'; ccView.flip = false; expect(cf(26600)).toBe('26.600');
    ccView.num = false; expect(ccView.flip).toBe(true); expect(cf(26600)).not.toBe('26.600');
    delete shop.cc.show; ccView.flip = false; expect(cf(26600)).not.toBe('26.600');
  });
});
