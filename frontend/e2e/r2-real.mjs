/* R2 báo cáo theo thương hiệu trên MÁY CHỦ THẬT ("đồng ý R2-C1…C3", wireframe bao-cao-2.html · t121): Doanh thu chia theo Thương hiệu
   (số = máy chủ, "Chưa có thương hiệu" cuối, Enter dòng → Bán chạy / chậm lọc sẵn) · lọc Thương hiệu + Nhóm cả hai danh sách · Mua hàng chia theo
   Thương hiệu · Xuất Excel · 1440 + 390 không tràn. Thương hiệu là ví dụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, BR = 'Hãng R2 ' + T, A = 'r2a' + T, B = 'r2b' + T, f = (n) => Math.round(n).toLocaleString('vi-VN');
const P = (id, name, cat, brand) => ({ id, code: id.toUpperCase(), name, alias: '', spec: '', brand, cat, base: 20000, floor: 0, costFix: 12000, gp: {}, warranty: 'Không',
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
await call('POST', 'catalog/products', P(A, 'Hàng R2 bán ' + T, 'dn-van', BR));
await call('POST', 'catalog/products', P(B, 'Hàng R2 nằm kho ' + T, 'son', BR));
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: A, v: 10 }, { pid: B, v: 4 }] });
await call('POST', 'sales/invoices', { uid: 'r2-' + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: A, vid: null, unit: 'cái', qty: 3, total: 60000 }], need: 60000, pay: { cash: 60000 }, discount: { type: 'vnd', val: 0 } });
const iso = new Date().toLocaleDateString('sv');
const sv = await call('GET', `reports/sales?from=${iso}&to=${iso}&by=th`), row = sv.rows.find((r) => r.k === BR);

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H }, acceptDownloads: true }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const txt = (s) => pg.locator(s).first().innerText().catch(() => '');
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await w(1800);
    const chips = W < 640 ? await pg.locator('#rp-bys option').allInnerTexts() : await pg.locator('[data-testid=rp-by] button').allInnerTexts(); /* R3: điện thoại = ô chọn */
    ok(chips.indexOf('Thương hiệu') === chips.indexOf('Nhóm hàng') + 1, `${W}: Chia theo có "Thương hiệu" sau "Nhóm hàng"`);
    if (W < 640) await pg.selectOption('#rp-bys', 'th'); else await pg.locator('[data-testid=rp-by] [data-v=th]').click();
    await w(1200);
    const ks = await pg.locator('[data-testid=rp-tb] tr[data-row]').evaluateAll((xs) => xs.map((x) => x.dataset.row));
    ok(row && ks.includes(BR) && /Doanh thu/.test(await txt('[data-testid=rp-tb] thead')) && /Thương hiệu/.test(await txt('[data-testid=rp-tb] thead')), `${W}: bảng theo thương hiệu, có dòng ${BR}`);
    ok(!ks.includes('Chưa có thương hiệu') || ks.at(-1) === 'Chưa có thương hiệu', `${W}: "Chưa có thương hiệu" ở cuối`);
    ok((await txt(`[data-testid=rp-tb] tr[data-row="${BR}"]`)).includes(f(row.dt)) && (await txt(`[data-testid=rp-tb] tr[data-row="${BR}"]`)).includes(f(row.lai)), `${W}: dòng ${BR} = máy chủ: ${f(row?.dt)} · lãi ${f(row?.lai)}`);
    ok(/Cộng/.test(await txt('[data-testid=rp-sum]')) && (await txt('[data-testid=rp-sum]')).includes(f(sv.cards.dt)), `${W}: dòng Cộng = thẻ ${f(sv.cards.dt)}`);
    ok(await noX(), `${W}: không tràn (bảng cuộn trong khung)`);
    await pg.locator(`[data-testid=rp-tb] tr[data-row="${BR}"]`).focus(); await kb.press('Enter'); await w(1500); /* R3: Enter → Chi tiết, nút sang Bán chạy / chậm */
    await pg.getByTestId('det-br').click(); await w(1500);
    ok(await pg.locator('[data-tab=hang][aria-selected=true]').count() === 1 && await pg.inputValue('#rp-br') === BR, `${W}: Enter dòng → tab Bán chạy / chậm, lọc ${BR}`);
    const top = await pg.locator('[data-testid=rp-top] tr[data-top]').evaluateAll((xs) => xs.map((x) => x.dataset.top));
    ok(top.length === 1 && top[0] === A, `${W}: bán chạy chỉ hàng của ${BR}`);
    await pg.locator('[data-testid=rp-slw] [data-v="30"]').click(); await w(1000);
    const sl = await pg.locator('[data-testid=rp-slow] [data-slow]').evaluateAll((xs) => xs.map((x) => x.dataset.slow));
    ok(sl.length === 1 && sl[0] === B, `${W}: bán chậm cũng lọc ${BR}: chỉ hàng nằm kho`);
    await pg.selectOption('#rp-cat', 'Sơn').catch(() => {}); await w(1000);
    ok(!(await pg.locator('[data-testid=rp-top] tr[data-top]').count()) && await pg.locator('[data-testid=rp-slow] [data-slow]').count() === 1, `${W}: lọc kết hợp Nhóm Sơn + ${BR}: bán chạy trống, bán chậm còn hàng Sơn`);
    const [dl] = await Promise.all([pg.waitForEvent('download'), pg.getByTestId('rp-xls').click()]);
    ok(/bao-cao-items/.test(dl.suggestedFilename()) && /Đã xuất/.test(await txt('[role=status], [data-testid=toast-err]')), `${W}: Xuất Excel theo bảng đang lọc`);
    await pg.selectOption('#rp-cat', ''); await pg.selectOption('#rp-br', ''); await w(800);
    ok(await noX(), `${W}: tab Hàng không tràn`);
    /* Mua hàng */
    await pg.locator('[data-tab=mua]').click(); await w(1000);
    ok((await pg.locator('[data-testid=rp-mby] button').allInnerTexts()).join('|') === 'Theo NCC|Nhóm hàng|Thương hiệu', `${W}: Mua: chip Theo NCC · Nhóm hàng · Thương hiệu`);
    await pg.locator('[data-testid=rp-mby] [data-v=th]').click(); await w(1200);
    const bv = await call('GET', `reports/buy?from=${iso}&to=${iso}&by=th`);
    ok(/Thương hiệu/.test(await txt('[data-testid=rp-mtb] thead')) && await pg.locator('[data-testid=rp-mtb] tr[data-row]').count() === bv.rows.length && !(await pg.locator('#rp-mq').count()), `${W}: Mua theo thương hiệu: ${bv.rows.length} dòng = máy chủ, không có ô tìm NCC`);
    ok(await noX(), `${W}: tab Mua không tràn`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
