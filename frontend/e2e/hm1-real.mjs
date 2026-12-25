/* HM-1 trên MÁY CHỦ THẬT ("đồng ý HM-1C1…C3"): Chủ tạo hàng mới ở POS (nhóm tính vốn BQ, gõ vốn, tồn 0) →
   C1 giá sàn = 0 · C2 hộp thông tin không hiện nhóm giá hàng không bán (Keo có giá Thợ → chỉ Thợ) ·
   C3 máy chủ lưu vốn hiện tại, sửa giá xong vẫn giữ vốn, bán → báo cáo có lãi (không vào "chưa có vốn"). Tên / giá là ví dụ. 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), T = Date.now() % 100000, today = new Date().toLocaleDateString('sv');
const P = async (nm) => (await call('GET', 'catalog')).products.find((p) => p.name === nm);
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const info = async (pid, q) => { await esc(); await pg.fill('#q', q); await w(600); await pg.locator(`[data-pid="${pid}"]`).first().click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w(); };
  const NM = `Co nối HM1 ${W} ${T}`;
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    await pg.getByRole('button', { name: 'Hàng mới' }).click(); await w();
    await pg.fill('#np-name', NM); await pg.fill('#np-price', '50000'); await pg.fill('#np-cost', '30000');
    await pg.fill('#np-cat', 'van phu kien'); await pg.waitForTimeout(300); await pg.keyboard.press('Enter'); /* 2026-12-02 gõ tìm nhóm */ await pg.getByLabel('Thêm 1 vào giỏ ngay sau khi tạo').uncheck();
    await kb.press('Control+Enter'); await w(2000);
    let p = await P(NM);
    ok(p && p.floor === 0, `${W}: C1 hàng tạo ở POS: giá sàn 0 (không tự đặt 85%) · ${p?.floor}`);
    ok(p?.costFix === 30000 && (p.costMode || 'bq') !== 'cd', `${W}: C3 máy chủ lưu vốn hiện tại 30.000 (nhóm BQ, tồn 0)`);
    await info(p.id, NM);
    ok(!(await pg.getByTestId('if-gp').count()) && !/Thợ|Đại lý/.test(await pg.getByTestId('if-card').innerText()), `${W}: C2 hộp thông tin hàng mới: không hiện nhóm giá (chưa chọn nhóm nào)`);
    await esc(); await info('keo', 'Keo dán ống');
    const gt = await pg.getByTestId('if-gp').innerText();
    ok(/Thợ 22\.800/.test(gt) && !/Đại lý/.test(gt), `${W}: C2 Keo chỉ hiện nhóm có bán: "${gt}"`);
    await esc();
    /* sửa giá ở hộp thông tin → máy gửi lại hàng → không xoá vốn */
    await info(p.id, NM); await pg.fill('#if-p', '52000'); await kb.press('Enter'); await w(1500); await esc();
    p = await P(NM);
    ok(p.base === 52000 && p.costFix === 30000, `${W}: C3 sửa giá lẻ sau khi tạo → vốn vẫn 30.000 (${p.base}, ${p.costFix})`);
    await call('POST', 'sales/invoices', { uid: `hm1-${W}-${T}`, cid: 'walk', group: 'Lẻ', lines: [{ pid: p.id, vid: '', unit: 'cái', qty: 1, total: 52000 }], need: 52000, pay: { cash: 52000 }, discount: { type: 'vnd', val: 0 } });
    const r = await call('GET', `reports/sales?from=${today}&to=${today}`);
    ok(!r.miss.some((m) => m.pid === p.id), `${W}: C3 bán xong: báo cáo không xếp hàng này vào "chưa có vốn" (lãi được tính)`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/hm1-${W}.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
