/* DV-13 trên MÁY CHỦ THẬT ("đồng ý DV-13", wireframe dv-13.html · t149): món bảo hành · C1 nhân viên đề nghị linh kiện (không giá) ·
   C2 Chủ chọn miễn / tính tiền từng dòng → Chờ khách duyệt · C3 đơn giá sửa: "giá gốc", dưới vốn báo · khách từ chối phần tính tiền → chỉ thay linh kiện miễn ·
   C4 trả món: linh kiện miễn trừ kho · C5 nhân viên không thấy giá / miễn – tính tiền. 1440 + 390. Hàng / khách là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), lan = (await asUser('Lan')).call;
const T = Date.now() % 100000;
const keo = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
await call('PUT', 'catalog/products/keo', { ...keo, base: 24000, costMode: 'cd', costFix: 15000, warranty: '6 tháng', warrantyOwn: true } /* bộ khác có thể đã đổi giá / vốn keo */);
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: 'bang', v: 50 }] });
const stk = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id).stock;
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const PH = '0913 ' + String(T).slice(-3) + ' ' + String(W).slice(-3), NM = `Chú Tám ${W} ${T}`;
  const hd = (await call('POST', 'sales/invoices', { uid: `dv13-${W}-${T}`, cid: 'walk', walk: { name: NM, phone: PH }, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { cash: 24000 }, discount: { type: 'vnd', val: 0 } })).no;
  const no = (await lan('POST', 'svc/sc', { name: NM, phone: PH, hen: '2099-01-01', items: [{ hd, hdi: 0, kind: 'bh', tt: 'Rỉ nước', loi: 'rỉ' }] })).no;
  await lan('POST', `svc/sc/${no}/step`, { i: 0, a: 'kiem' });
  await lan('POST', `svc/sc/${no}/step`, { i: 0, a: 'de', loi: 'hở nắp', lk: [{ pid: 'keo', unit: 'lon', q: 1 }, { pid: 'bang', unit: 'cuộn', q: 2 }] });
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const txt = (sel) => pg.locator(sel).first().innerText().then((x) => x.replace(/\s+/g, ' ')).catch(() => '');
  const card = pg.locator(`[data-it="${no}-1"]`);
  const login = async (who) => {
    await ctx.clearCookies(); await pg.goto(BASE + '#/'); await pg.reload(); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
  };
  const open = async () => {
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, no); await w(400); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${no}"]`); await w(); }
  };
  try {
    /* C1 + C5 nhân viên */
    await login('Lan'); await open();
    ok(/Chờ Chủ duyệt linh kiện/.test(await txt(`[data-it="${no}-1"]`)) && !(await card.locator('[data-go=bhd]').count()), `${W}: C1 nhân viên đã đề nghị: chờ Chủ duyệt, không có nút duyệt`);
    /* C2 + C3 Chủ */
    await login('Chủ'); await open();
    await card.locator('[data-go=bhd]').click(); await w(400);
    ok(await pg.getByTestId('bh-form').isVisible() && await pg.locator('[data-testid=bh-form] [data-lk]').count() === 2 && /0đ/.test(await txt('[data-kh]')), `${W}: C2 mở duyệt: 2 linh kiện đề nghị, mặc định Miễn, khách trả 0đ`);
    await pg.locator('[data-m=keo][value=tinh]').check(); await w();
    const gi = pg.locator('[data-gia=keo] input');
    await gi.fill('1000'); await gi.press('Tab'); await w();
    ok(/Về giá niêm yết 24\.000/.test(await txt('[data-gia=keo]')) && /thấp hơn vốn/.test(await txt('[data-gia=keo]')), `${W}: C3 sửa giá 1.000: "giá gốc 24.000", báo thấp hơn vốn`);
    await gi.fill('20000'); await gi.press('Tab'); await w();
    ok(await txt('[data-kh]') === '20.000đ' && !(await pg.locator('[data-gia=keo] [data-low]').count()), `${W}: C3 giá 20.000: khách trả 20.000đ · ${await txt('[data-kh]')}`);
    await pg.getByTestId('bh-form').screenshot({ path: (process.env.SHOT || '/tmp') + `/dv13-form-${W}.png` }).catch(() => {});
    await kb.press('Control+Enter'); await w(1500);
    ok(/Chờ khách duyệt/.test(await txt(`[data-it="${no}-1"] [data-testid=it-st]`)) && /tính tiền 20\.000đ/.test(await txt(`[data-it="${no}-1"] [data-testid=it-lkbh]`)), `${W}: C2 có dòng tính tiền → Chờ khách duyệt`);
    const lg = (await call('GET', 'svc/sc')).find((x) => x.no === no);
    ok(lg.logs.some((l) => /24\.000 → 20\.000/.test(l.txt)), `${W}: C3 nhật ký giá cũ → mới`);
    /* C5 nhân viên không thấy giá / miễn – tính tiền */
    const lv = (await lan('GET', 'svc/sc')).find((x) => x.no === no).items[0].lk;
    ok(lv.every((x) => !('gia' in x) && !('m' in x)), `${W}: C5 nhân viên: dữ liệu không có giá / miễn – tính tiền`);
    /* khách từ chối phần tính tiền */
    await card.locator('[data-go=tu]').click(); await w(300); await pg.click('[data-go=tu2]'); await w(1500);
    ok(/Đang sửa/.test(await txt(`[data-it="${no}-1"] [data-testid=it-st]`)) && !/Keo/.test(await txt(`[data-it="${no}-1"] [data-testid=it-lkbh]`)), `${W}: khách từ chối phần tính tiền → Đang sửa, chỉ thay linh kiện miễn`);
    /* C4 trả món: miễn trừ kho */
    const b0 = await stk('bang');
    await call('POST', `svc/sc/${no}/step`, { i: 0, a: 'xong' });
    await call('POST', `svc/sc/${no}/tra`, { items: [0], scans: { 0: 'q' }, recv: { k: 'co', scan: no } });
    ok(await stk('bang') === b0 - 2, `${W}: C4 trả món: băng keo (miễn) trừ kho 2 · ${b0} → ${await stk('bang')}`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dv13-${W}.png` }).catch(() => {});
  } catch (e) { ok(false, W + ': lỗi ' + e.message.split('\n')[0]); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dv13-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
process.exit(fail ? 1 : 0);
