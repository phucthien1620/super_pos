import { describe, expect, it } from 'vitest';
import { docs0 } from '../data/docs';
import { byId } from '../data/mock';
import { cmOf, HH } from './items';
import { costOf } from './pricing';
import { applyEff, approveCounts, gotAfter, assignSup, bought, calc, cheaper, confirm, debtOf, discFromNet, lastBuy, markCounts, needPick, netOf, odSwap, offers, orderNeeds, payDebt, pur0, applySug, sugCalc, returnTo, sendCount, tCalc, type Draft } from './pur';

const draft = (x: Partial<Draft> = {}): Draft => ({ no: null, from: null, sid: 's1', inv: '', invD: '', ph: 0, note: '', lines: [], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt', short: 'open', ...x });
const L = (pid: string, vid: string | null, unit: string, qty: number, price: number, dV = 0) => ({ pid, vid, unit, qty, price, dT: '%' as const, dV, upd: true });

byId('co').costMode = 'cd'; /* co: vốn cố định đặt ở Hàng hoá; oc: theo cửa hàng (bình quân) */

describe('phiếu nhập (PUR-03..05)', () => {
  it('CK dòng → giá sau CK; gõ giá sau CK tính ngược CK', () => {
    expect(netOf({ price: 1900000, dT: '%', dV: 5 })).toBe(1805000);
    expect(netOf({ price: 2400, dT: 'đ', dV: 120 })).toBe(2280);
    expect(discFromNet({ price: 2400, dT: '%' }, 2280)).toBe(5);
  });
  it('CK tổng đơn + phí xe ngoài phân bổ theo giá trị vào giá nhập thực, không cộng vào phải trả', () => {
    const c = calc(draft({ lines: [L('ong', '21-1.8', 'thùng', 2, 1900000, 5), L('co', null, 'cái', 500, 2400, 5)], dT: 'đ', dV: 10000, fee: 60000 }));
    expect(c).toMatchObject({ goods: 4750000, od: 10000, payable: 4740000 });
    expect(c.rows[0].real).toBeCloseTo(3610000 + (50000 * 3610000) / 4750000);
    expect(c.rows[0].realBase).toBeCloseTo(c.rows[0].real / 120); /* 2 thùng = 120 cây */
  });
  it('MH-9C4 VAT (= máy chủ): cả HĐ tính sau CK phiếu, vào giá nhập thực + phải trả; từng dòng theo % dòng', () => {
    const c = calc(draft({ lines: [L('co', null, 'cái', 100, 2400), L('oc', null, 'bịch', 2, 52000)], dV: 10, vat: { m: 'hd', r: 8 } }));
    expect(c).toMatchObject({ goods: 344000, od: 34400, vat: 24768, payable: 334368 }); /* (344.000 − 34.400) × 8% */
    expect(c.rows[0].real).toBeCloseTo((240000 - 24000) * 1.08);
    const d = calc(draft({ lines: [{ ...L('co', null, 'cái', 100, 2400), vr: 10 }, { ...L('oc', null, 'bịch', 2, 52000), vr: 0 }], vat: { m: 'dong', r: 0 } }));
    expect(d).toMatchObject({ vat: 24000, payable: 368000 });
    expect(calc(draft({ lines: [L('co', null, 'cái', 1, 2400)] })).vat).toBe(0);
  });
  it('vốn cố định: giá nhập thực ghi đè; bình quân: nằm giữa vốn cũ và giá nhập', () => {
    const c = calc(draft({ lines: [L('co', null, 'cái', 500, 2400), L('oc', null, 'bịch', 5, 52000)] }));
    expect(c.rows[0]).toMatchObject({ m: 'fixed', neu: 2400 });
    const o = c.rows[1];
    expect(o.m).toBe('avg');
    expect(o.neu).toBeGreaterThan(Math.min(o.old, o.realBase));
    expect(o.neu).toBeLessThan(Math.max(o.old, o.realBase));
  });
  it('xác nhận: cộng kho đơn vị gốc, ghi nợ NCC, gợi ý giá khi vốn lệch > 5%', () => {
    const e = draft({ lines: [L('co', null, 'cái', 100, 2400)], pay: 40000 });
    const r = confirm(pur0, e, docs0);
    expect(r.res.no).toBe('PN-0013');
    expect(debtOf(r.st, 's1') - debtOf(pur0, 's1')).toBe(240000 - 40000);
    expect(r.effs[0]).toMatchObject({ pid: 'co', qb: 100, cost: 2400 });
    expect(r.res.sug[0]).toMatchObject({ pid: 'co', ob: 3000, nb: 3600 });
    const s0 = byId('co').stock; applyEff(r.effs);
    expect(byId('co').stock).toBe(s0 + 100);
    expect(costOf(byId('co'), null)).toBe(2400);
    expect(HH.clog.at(-1)).toMatchObject({ pid: 'co', o: 2000, v: 2400, by: 'Lan · PN-0013' });
  });
  it('PUR-15: cách tính vốn lấy từ Hàng hoá (hàng → nhóm → cửa hàng), vốn lưu một chỗ', () => {
    const L1 = [L('keo', null, 'lon', 1, 10000)], p = byId('keo');
    expect(calc(draft({ lines: L1 })).rows[0].m).toBe(cmOf(p) === 'cd' ? 'fixed' : 'avg');
    p.costMode = 'cd'; expect(calc(draft({ lines: L1 })).rows[0].m).toBe('fixed');
    p.costMode = 'bq'; expect(calc(draft({ lines: L1 })).rows[0].m).toBe('avg');
    applyEff([{ pid: 'keo', vid: null, qb: 0, cost: 15000 }]);
    expect(p.costFix).toBe(15000); expect(costOf(p, null)).toBe(15000);
  });
  it('hàng về cho đơn khách đang thiếu → báo giữ chỗ', () => {
    expect(confirm(pur0, draft({ sid: 's6', lines: [L('van', null, 'cái', 6, 41000)] }), docs0).res.holds[0]).toContain('DH-0002');
  });
});

describe('công nợ NCC, trả NCC (PUR-08/09)', () => {
  it('trả nợ gạch nợ đầu kỳ trước, rồi phiếu cũ', () => {
    const r = payDebt(pur0, 's1', 9500000, 'Tiền mặt');
    expect(r.st.open.s1).toBe(0);
    expect(r.st.rc.find((x) => x.no === 'PN-0010')!.paid).toBe(1500000);
    expect(debtOf(r.st, 's1')).toBe(debtOf(pur0, 's1') - 9500000);
  });
  it('trả hàng NCC theo giá nhập thực, trừ nợ', () => {
    const r = returnTo(pur0, 'PN-0010', [0, 20], 'debt', 'Hàng lỗi');
    expect(r.tn.val).toBe(20 * 1820);
    expect(debtOf(r.st, 's1')).toBe(debtOf(pur0, 's1') - 36400);
    expect(r.effs[0].qb).toBe(-20);
  });
});

describe('hàng từng mua của NCC (PUR-13)', () => {
  it('rút từ các phiếu đã nhập, mới nhất trước, đếm số lần; giá lần trước lấy theo NCC', () => {
    const b = bought(pur0, 's1');
    expect(b.map((x) => `${x.pid}|${x.vid ?? ''}`)).toEqual(['ong|21-1.6', 'co|', 'ong|10-1.6', 'ong|27-1.8', 'ong|11-1.6']);
    expect(b[0]).toMatchObject({ price: 1640000, dV: 3, n: 2 });
    expect(lastBuy(pur0, 's1', 'ong', '11-1.6', 'thùng')).toMatchObject({ price: 1180000, dV: 3 });
  });
  it('NCC khác vừa nhập rẻ hơn thì gợi ý', () => {
    /* co nối: Minh Hoà (PN-0009) 1.750 so với giá đang gõ 1.813 → rẻ hơn 3% */
    expect(cheaper(pur0, 's1', 'co', null, 'cái', 1813)).toMatchObject({ name: 'Minh Hoà', net: 1750, pct: 3 });
    expect(cheaper(pur0, 's1', 'co', null, 'cái', 1700)).toBeNull();
  });
});

describe('phiếu nhập không NCC (PUR-14)', () => {
  it('mua lẻ: trả đủ ngay, không ghi nợ, ghi nơi mua; gán NCC sau chỉ đổi NCC', () => {
    const r = confirm(pur0, draft({ sid: null, noSup: true, place: 'Chợ Kim Biên', lines: [L('keo', null, 'lon', 2, 20000)], pay: 0 }), docs0);
    const rc = r.st.rc[0];
    expect(rc).toMatchObject({ sid: null, place: 'Chợ Kim Biên', payable: 40000, paid: 40000 });
    expect(r.st.pc[0]).toMatchObject({ sid: null, amt: 40000, why: 'Mua lẻ · Chợ Kim Biên · ' + rc.no });
    const a = assignSup(r.st, rc.no, 's4').rc[0];
    expect(a).toMatchObject({ sid: 's4', payable: 40000, paid: 40000 });
    expect(a.place).toBeUndefined();
  });
  it('trả hàng của phiếu mua lẻ chỉ hoàn tiền', () => {
    const r = confirm(pur0, draft({ sid: null, noSup: true, lines: [L('keo', null, 'lon', 2, 20000)] }), docs0);
    const t = returnTo(r.st, r.st.rc[0].no, [1], 'debt', 'Hàng lỗi');
    expect(t.tn).toMatchObject({ how: 'cash', val: 20000 });
    expect(t.st.pt[0].amt).toBe(20000);
  });
});

describe('PUR-20/21 CK tổng đổi đ ↔ %, giá NCC điền sẵn', () => {
  it('đổi đ ↔ % giữ nguyên số tiền chiết khấu', () => {
    const a = odSwap({ dT: 'đ', dV: 10000 }, 4750000);
    expect(a).toMatchObject({ dT: '%', dV: 0.2105 });
    expect(odSwap(a, 4750000)).toMatchObject({ dT: 'đ', dV: 10000 }); /* 0,2105% × 4.750.000 = 9.999 nhưng chưa sửa → trả đúng 10.000 */
    expect(odSwap({ dT: '%', dV: 0.2105 }, 4750000)).toMatchObject({ dT: 'đ', dV: 9999 });
    expect(calc(draft({ lines: [L('co', null, 'cái', 100, 34038)], ...odSwap({ dT: 'đ', dV: 10000 }, 3403800) })).od).toBe(10000);
  });
  it('giá trên hoá đơn + CK: đúng NCC, NCC khác (ghi nguồn), quy đổi đơn vị', () => {
    const st = confirm(pur0, draft({ lines: [L('keo', null, 'lon', 10, 20000, 5)], dT: 'đ', dV: 5000 }), docs0).st;
    expect(lastBuy(st, 's1', 'keo', null, 'lon')).toMatchObject({ price: 20000, dT: '%', dV: 5 });
    expect(lastBuy(st, 's6', 'keo', null, 'lon')).toMatchObject({ price: 20000, dV: 5, other: 'Bình Minh đại lý' });
    expect(lastBuy(st, null, 'keo', null, 'lon')).toMatchObject({ price: 20000, dV: 5 });
    expect(lastBuy(pur0, 's1', 'ong', '21-1.6', 'cây')).toMatchObject({ price: Math.round(1640000 / 60), dV: 3 }); /* lần trước mua thùng 60 cây */
  });
});

describe('PUR-17/18/19 giá nhập thực từng đơn vị, BQ → CĐ trên dòng, nợ trước → sau', () => {
  it('phần CK tổng / phí từng đơn vị mua; dòng BQ bấm → CĐ thì ghi đè + chuyển cách tính khi lưu', () => {
    const c = calc(draft({ lines: [{ ...L('oc', null, 'bịch', 5, 52000), cd: true }], dT: 'đ', dV: 10000, fee: 20000 }));
    expect(c.rows[0]).toMatchObject({ bq: true, m: 'fixed' });
    expect(c.rows[0].odU).toBeCloseTo(2000); expect(c.rows[0].feeU).toBeCloseTo(4000);
    expect(c.rows[0].realUnit).toBeCloseTo(52000 - 2000 + 4000);
    const r = confirm(pur0, draft({ lines: [{ ...L('oc', null, 'bịch', 5, 52000), cd: true }], pay: 0 }), docs0);
    expect(r.res.cds).toEqual([byId('oc').name]);
    expect(r.res.d1 - r.res.d0).toBe(260000);
    applyEff(r.effs); expect(cmOf(byId('oc'))).toBe('cd');
  });
});

describe('SRC-09 Cần mua: so giá, chọn NCC, lập đơn theo NCC', () => {
  it('van: báo giá Inox Việt còn hạn rẻ nhất; đang về đủ → SL gợi ý 0', () => {
    const van = pur0.need.find((x) => x.pid === 'van')!, of = offers(pur0, van);
    expect(of.map((o) => [o.sid, o.cmp])).toEqual([['s2', 39500], ['s6', 43000]]);
    expect(needPick(pur0, van)).toMatchObject({ sid: 's2', buy: 0 });
  });
  it('báo giá hết hạn không dùng làm giá so sánh', () => {
    const keo = pur0.need.find((x) => x.pid === 'keo')!, o = offers(pur0, keo).find((y) => y.sid === 's1');
    expect(o?.ok ?? false).toBe(false);
  });
  it('lập đơn: mỗi NCC một đơn đúng SL + giá; hàng đã đặt rời Cần mua', () => {
    const son = pur0.need.find((x) => x.pid === 'son')!, khoa = { ...pur0.need.find((x) => x.pid === 'khoa')!, sid: 's5', price: 52000, buy: 5 };
    const s = { ...pur0, need: pur0.need.map((x) => (x.pid === 'khoa' ? khoa : x)) };
    const r = orderNeeds(s, [s.need.find((x) => x.pid === 'son')!, khoa]);
    expect(r.nos).toHaveLength(2);
    expect(r.st.po.slice(0, 2).map((o) => [o.sid, o.lines[0].pid, o.lines[0].qty, o.lines[0].price])).toEqual(expect.arrayContaining([['s5', 'khoa', 5, 52000], ['s7', 'son', son.qty, 1350000]]));
    expect(r.st.need.map((x) => x.pid)).toEqual(['van', 'keo']);
  });
});

describe('SRC-11 / INV-15 phiếu báo kho, duyệt tồn', () => {
  it('gửi: khớp tự ghi kiểm, lệch chờ duyệt, cần mua vào Cần mua', () => {
    const keo = byId('keo').stock, bang = byId('bang').stock;
    const r = sendCount(pur0, { shelf: 'Kệ A1', items: [{ pid: 'keo', vid: null, cnt: keo - 6, need: 24, src: 'hoi', note: '' }, { pid: 'bang', vid: null, cnt: bang, need: null, src: 'het', note: '' }] }, 'Hùng', '08/10 07:46');
    expect(r).toMatchObject({ no: 'BK-0002', ch: 1, kh: 1, nd: 1 });
    expect(r.st.need.find((x) => x.pid === 'keo')).toMatchObject({ qty: 24, asks: 4 });
    expect(r.st.counts.at(-1)!.st).toBe('khop');
  });
  it('tồn sau duyệt = đếm + biến động sau lúc đếm; lệch lớn theo vốn; một phiếu điều chỉnh gộp', () => {
    const khoa = pur0.counts.find((c) => c.pid === 'khoa')!, co = pur0.counts.find((c) => c.pid === 'co')!;
    expect(tCalc(khoa)).toMatchObject({ d: -3, mv: -1, neu: 11, big: false });
    expect(tCalc(co).big).toBe(true);
    const n0 = HH.adj.length, r = approveCounts(pur0, [0, 2], 'Chủ');
    expect(HH.adj.length).toBe(n0 + 1);
    expect(HH.adj.at(-1)).toMatchObject({ by: 'Hùng (duyệt: Chủ)', why: 'Kiểm kho · BK-0001' });
    expect(HH.adj.at(-1)!.lines).toHaveLength(2);
    expect(byId('khoa').stock).toBe(11);
    expect(r.st.counts[0].st).toBe('duyet');
  });
  it('2026-12-08: dòng Cần mua có phiếu nhập sau mốc thêm dòng → gợi ý "đã nhập"; phiếu trước mốc → không', () => {
    const rc = { ...pur0.rc[0], no: 'PN-X', at: '2026-12-08T10:00:00.000+00:00', off: 0, lines: [{ ...pur0.rc[0].lines[0], pid: 'zz', vid: null, unit: 'cái', qty: 3 }] };
    const s = { ...pur0, rc: [rc, ...pur0.rc] }, x = { pid: 'zz', vid: null, qty: 5, src: '', asks: 0, by: 'Lan' };
    expect(gotAfter(s, { ...x, at: '2026-12-08T09:00:00.000+00:00' })).toMatchObject({ q: 3, unit: 'cái', r: { no: 'PN-X' } });
    expect(gotAfter(s, { ...x, at: '2026-12-08T11:00:00.000+00:00' })).toBeNull();
    expect(gotAfter(s, x)?.r.no).toBe('PN-X'); /* dòng cũ chưa mốc: phiếu 14 ngày gần đây */
  });
  it('2026-12-08: nhập bộ rã lẻ → dòng Cần mua của món thành phần có gợi ý "đã nhập rã từ …"', () => {
    const k = byId('keo'), cb0 = k.cb;
    k.cb = { pack: false, items: [{ pid: 'ong', vid: '21-1.6', unit: 'cây', q: 4 }] };
    try {
      const rc = { ...pur0.rc[0], no: 'PN-R', at: '2026-12-08T10:00:00.000+00:00', off: 0, lines: [{ ...pur0.rc[0].lines[0], pid: 'keo', vid: null, unit: 'lon', qty: 2, ra: true }] };
      const g = gotAfter({ ...pur0, rc: [rc] }, { pid: 'ong', vid: '21-1.6', qty: 5, src: '', asks: 0, by: 'Lan', at: '2026-12-08T09:00:00.000+00:00' });
      expect(g).toMatchObject({ q: 2, unit: 'lon', r: { no: 'PN-R' } });
      expect(g?.ra).toBeTruthy();
    } finally { k.cb = cb0; }
  });
  it('yêu cầu đếm lại → danh sách đếm lại cho nhân viên', () => {
    const s = markCounts(pur0, [0], 'lai', 'đếm thùng dưới', 'Chủ');
    expect(s.counts[0]).toMatchObject({ st: 'lai', why: 'đếm thùng dưới' });
    expect(s.recount[0]).toMatchObject({ pid: 'khoa', note: 'đếm thùng dưới', from: 'BK-0001' });
  });
  it('PUR-23: CK mặc định của NCC chưa từng mua áp vào dòng mới; đã từng mua thì theo lần trước', () => {
    const s = { ...pur0, sup: pur0.sup.map((x) => (x.id === 's2' || x.id === 's1' ? { ...x, ck: 3.5 } : x)) };
    expect(lastBuy(s, 's2', 'keo', null, 'lon')).toMatchObject({ dT: '%', dV: 3.5 });
    expect(lastBuy(s, 's1', 'ong', '11-1.6', 'thùng')).toMatchObject({ price: 1180000, dV: 3 });
  });
  it('MH-8: gợi ý giá theo nhóm đang khai, làm tròn, giữ chênh lệch, dưới vốn, chỉ áp dòng "Áp"', () => {
    const g = { k: 'co', pid: 'co', vid: null, nm: 'Co', oc: 2000, nc: 2400, ob: 3000, nb: 0, no: 'PN-X', st: 'sau' as const };
    const up = { step: 100, up: true, keep: false }, r = sugCalc(g, up);
    expect(r.nb).toBe(3600);
    expect(r.gs.map((x) => x.n)).toEqual(HH.groups.map((x) => x.n));
    expect(r.gs.find((x) => x.n === 'Thợ')).toMatchObject({ o: 2900, v: 3500 }); /* 3.600 × 0,95 = 3.420 → lên 3.500 */
    expect(sugCalc(g, { ...up, up: false }).gs.find((x) => x.n === 'Thợ')!.v).toBe(3400);
    expect(sugCalc({ ...g, nb: 3650, nbm: true }, { ...up, step: 1000 }).nb).toBe(3650); /* gõ tay: không làm tròn lại */
    expect(sugCalc({ ...g, gs: { 'Thợ': 2300 } }, up)).toMatchObject({ bad: true });
    expect(applySug([g], up)).toEqual([]); /* dòng để sau: không đổi gì */
    expect(applySug([{ ...g, st: 'ap', gs: { 'Thợ': 3500 } }], up)).toEqual(['co']); /* 3.500 khác giá tự suy ra (3.400) → ghi giá cố định */
    expect(byId('co')).toMatchObject({ base: 3600, floor: 2600 });
    expect(byId('co').gp?.['Thợ']).toEqual({ p: 3500 });
  });
});

describe('NH-1 vốn nhiều dòng cùng món', () => {
  it('2 dòng cùng món: bình quân gộp; hàng tặng cùng món chia vào vốn; chỉ tặng → giữ', () => {
    const p = byId('oc'), o = costOf(p, null), st = Math.max(0, p.stock);
    const c = calc(draft({ lines: [L('oc', null, 'con', 100, 500, 10), L('oc', null, 'con', 100, 500, 20), L('oc', null, 'con', 20, 0)] }));
    const want = c.rows[0].m === 'fixed' ? 85000 / 220 : (o * st + 85000) / (st + 220);
    for (const i of [0, 1, 2]) expect(c.rows[i].neu).toBeCloseTo(want, 6);
    expect(calc(draft({ lines: [L('oc', null, 'con', 20, 0)] })).rows[0].neu).toBe(o);
  });
});

describe('NCT-1 hàng tặng (9a, = máy chủ)', () => {
  it('ô Tặng: tiền HĐ chỉ SL mua, tồn + vốn tính cả phần tặng', () => {
    const a = calc(draft({ lines: [L('co', null, 'cái', 10, 2200)] })), b = calc(draft({ lines: [{ ...L('co', null, 'cái', 10, 2200), tg: 1 }] }));
    expect(b.payable).toBe(a.payable);
    expect(b.rows[0].qb).toBe(11);
    expect(b.rows[0].neu).toBeCloseTo(22000 / 11); /* vốn cố định: 22.000 / 11 cái */
  });
  it('tặng đến sau (phiếu 0đ): vốn bình quân tồn hiện có chia lại; phiếu 0đ thường giữ vốn', () => {
    const p = byId('oc'), st = Math.max(0, p.stock), old = costOf(p, null), l = { ...L('oc', null, 'bịch', 2, 0) };
    p.costMode = 'bq'; /* bài trước đổi oc sang vốn cố định */
    expect(calc(draft({ lines: [l], late: 'x' })).rows[0].m).toBe('avg');
    expect(calc(draft({ lines: [l] })).rows[0].neu).toBe(old);
    expect(calc(draft({ lines: [l], late: 'Mua 10 tặng 1' })).rows[0].neu).toBeCloseTo((old * st) / (st + calc(draft({ lines: [l] })).rows[0].qb));
  });
});
