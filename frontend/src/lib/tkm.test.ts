/* TKM-1: dòng KM trên tem kệ / bảng giá lớn — K1 đơn vị chính · K2 giảm đ cả dòng · K3 nhiều bộ giảm chỉ bộ đầu · K4 quà hết tồn · K8 hạn khác năm · K9 không giá → chỉ % */
import { afterEach, describe, expect, it } from 'vitest';
import { byId, kmSets } from '../data/mock';
import { kmTem, type KmO } from './kmset';
import type { KmSet } from './types';

const O: KmO = { qua: 1, giam: 1, han: 1, gtq: 0, gia: 1 };
const S = (x: Partial<KmSet>): KmSet => ({ id: 's1', n: 'Bộ 1', on: true, auto: true, from: '', to: '', min: 1, per: 'moi', gifts: [], giam: null, pids: ['keo'], ...x });
const y = new Date().getFullYear();
afterEach(() => { kmSets.splice(0); });

describe('kmTem', () => {
  it('giảm %: giá sau giảm theo đơn vị tem, mức theo đơn vị chính; tắt "Giá sau giảm" → in %', () => {
    kmSets.push(S({ min: 10, giam: { k: 'pct', x: 5 } }));
    expect(kmTem('keo', O, { price: 24000, unit: 'lon' }).ls).toEqual(['Từ 10 lon: còn 22.800đ/lon']);
    expect(kmTem('keo', { ...O, gia: 0 }, { price: 24000, unit: 'lon' }).ls).toEqual(['Từ 10 lon: giảm 5%']);
    expect(kmTem('keo', O, { unit: 'lon' }).ls).toEqual(['Từ 10 lon: giảm 5%']); /* K9 */
  });
  it('K2 giảm đ = giảm cả dòng, không in giá sau giảm · K3 hai bộ giảm: chỉ bộ đầu + lưu ý', () => {
    kmSets.push(S({ min: 2, giam: { k: 'vnd', x: 5000 } }), S({ id: 's2', n: 'Bộ 2', giam: { k: 'pct', x: 10 } }));
    const r = kmTem('keo', O, { price: 24000, unit: 'lon' });
    expect(r.ls).toEqual(['Từ 2 lon: giảm 5.000đ']);
    expect(r.warn[0]).toMatch(/2 bộ giảm, POS chỉ áp "Bộ 1"/);
  });
  it('quà: mỗi N / một lần, chọn 1 trong gộp hoặc từng dòng; hạn cùng năm dd/mm, khác năm dd/mm/yy; tắt Quà / Hạn', () => {
    const v = byId('van'), o = byId('ong');
    kmSets.push(S({ min: 2, to: `${y}-12-31`, gifts: [{ opts: [{ pid: 'van', vid: null, unit: v.units[0].n, q: 1 }, { pid: 'ong', vid: null, unit: o.units[0].n, q: 2 }] }] }));
    expect(kmTem('keo', O, { price: 1, unit: 'lon' }).ls).toEqual([`Mỗi 2 lon: tặng 1 trong: ${v.name} ×1 / ${o.name} ×2 · đến 31/12`]);
    expect(kmTem('keo', O, { price: 1, unit: 'lon', full: true, hanLine: true }).ls).toEqual(['Mỗi 2 lon: tặng 1 trong:', `– ${v.name} ×1`, `– ${o.name} ×2`, `Áp dụng đến 31/12/${y}`]);
    kmSets[0] = { ...kmSets[0], to: `${y + 1}-01-15`, per: 'lan', min: 1, gifts: [{ opts: [{ pid: 'van', vid: null, unit: v.units[0].n, q: 1 }] }] };
    expect(kmTem('keo', O, { price: 1, unit: 'lon' }).ls).toEqual([`Tặng ${v.name} ×1 · đến 15/01/${String(y + 1).slice(2)}`]);
    expect(kmTem('keo', { ...O, han: 0 }, { price: 1, unit: 'lon' }).ls).toEqual([`Tặng ${v.name} ×1`]);
    expect(kmTem('keo', { ...O, qua: 0 }, { price: 1, unit: 'lon' }).ls).toEqual([]);
    expect(kmTem('keo', { ...O, gtq: 1 }, { price: 1, unit: 'lon' }).ls[0]).toMatch(/\(trị giá [\d.]+đ\)/);
  });
  it('K4 quà hết tồn → lưu ý · bộ tắt / chưa tới ngày không in', () => {
    const v = byId('van'), st = v.stock; v.stock = 0;
    try {
      kmSets.push(S({ gifts: [{ opts: [{ pid: 'van', vid: null, unit: v.units[0].n, q: 1 }] }] }));
      expect(kmTem('keo', O, { price: 1, unit: 'lon' }).warn.some((w) => /hết tồn/.test(w))).toBe(true);
      kmSets[0] = { ...kmSets[0], on: false }; expect(kmTem('keo', O, { price: 1, unit: 'lon' }).ls).toEqual([]);
      kmSets[0] = { ...kmSets[0], on: true, from: '2999-01-01' }; expect(kmTem('keo', O, { price: 1, unit: 'lon' }).ls).toEqual([]);
    } finally { v.stock = st; }
  });
});
