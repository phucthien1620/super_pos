/* GN-8 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-29, gn-8.html), 1280 / 390 / 320. Tên, địa chỉ là ví dụ.
   xếp trễ → sắp hẹn → chưa hẹn · bấm thẻ = mở phiếu, Gọi / Bản đồ nút riêng · gói khách lấy không có ô chọn · Gom theo khu → Chọn cả khu
   → thanh lượt → Bắt đầu lượt: thứ tự ↑↓, tổng cần thu → máy chủ cùng người giao + số lượt → phiếu chạy · thẻ Đang giao "lượt n" · hộp phiếu ⋯ · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const at = (min) => new Date(Date.now() + min * 60000).toLocaleString('sv').slice(0, 16);
const lan = (await call('GET', 'sales/ships?days=1')).drivers.find((d) => d.kind === 'nv' && d.name === 'Lan');
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const T = W + '' + (Date.now() % 10000), Z = 'Khu' + T;
  const mk = (k, when, cod) => call('POST', 'sales/invoices', { uid: 'g8' + k + T, cid: 'walk', walk: { name: 'Khách ' + k + T, phone: '0909' + T.slice(-6).padStart(6, '0') }, group: 'Lẻ',
    lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: cod ? { cod: 24000 } : { cash: 24000 }, discount: { type: 'vnd', val: 0 },
    delivery: { on: true, name: 'Khách ' + k + T, phone: '0909 ' + T, addr: k + T + ' Lê Lợi', zone: Z, note: '', fee: 0, feeBy: 'Khách', cod, when } });
  const none = await mk('N', '', false), soon = await mk('S', at(20), true), late = await mk('L', at(-15), true);
  const lay = await call('POST', 'sales/invoices', { uid: 'g8y' + T, cid: 'walk', walk: { name: 'Khách lấy ' + T, phone: '0909111222' }, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }],
    need: 24000, pay: { cash: 24000 }, discount: { type: 'vnd', val: 0 }, lay: { k: 1 } });
  const ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const lay0 = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/giao-nhan'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-col=cho]'); await w(1500); await esc();
    s = 'xếp';
    await pg.fill('#gn-q', T); await w(500);
    const ord = await pg.locator('[data-col=cho] [data-pg]').evaluateAll((a) => a.map((x) => x.dataset.pg));
    ok(ord.indexOf(late.ship) < ord.indexOf(soon.ship) && ord.indexOf(soon.ship) < ord.indexOf(none.ship) && ord.indexOf(late.ship) > -1, `${W}: Chờ giao xếp trễ → sắp hẹn → chưa hẹn (${ord.join(', ')})`);
    ok(/Trễ 1[4-6] phút/.test(await pg.locator(`[data-pg="${late.ship}"] [data-testid=f-due]`).innerText()), `${W}: dòng đầu thẻ ghi Trễ`);
    ok(!(await pg.locator(`[data-sel="${lay.ship}"]`).count()) && await pg.locator(`[data-sel="${late.ship}"]`).count() === 1, `${W}: thẻ khách lấy sau không có ô chọn, thẻ giao có`);
    const card = pg.locator(`[data-pg="${late.ship}"]`).locator('..');
    const tel = card.locator('[data-testid=tel]').first(), map = card.locator('[data-testid=c-map]');
    ok((await tel.getAttribute('href')).startsWith('tel:0909') && (await map.getAttribute('target')) === '_blank' && (await map.getAttribute('href')).includes(encodeURIComponent('L' + T + ' Lê Lợi')), `${W}: Gọi (tel:) + Bản đồ (Google Maps, tab mới) là nút riêng`);
    if (W < 500) { const hs = await card.locator('[data-testid=tel], [data-testid=c-map], label').evaluateAll((a) => a.map((x) => Math.round(x.getBoundingClientRect().height))); ok(hs.every((h) => h >= 44), `${W}: nút Gọi / Bản đồ / ô chọn ≥ 44px (${hs})`); }
    s = 'bấm thẻ';
    await pg.locator(`[data-pg="${late.ship}"]`).click(); await w(500);
    ok(await pg.locator('#pg-start').isVisible() && await pg.locator('#pg-map').count() === 1, `${W}: bấm giữa thẻ → mở phiếu (có Bản đồ trong hộp)`);
    await pg.getByTestId('pg-more').click(); await w(200);
    ok(await pg.locator('#pg-hd').isVisible() && await pg.locator('#pg-edit').isVisible() && await pg.locator('#pg-huy').isVisible(), `${W}: ⋯ gom Xem HĐ · Sửa đơn · Huỷ đơn`);
    await kb.press('Escape'); await w(200);
    if (W === 1280) { const h = await pg.locator('[data-modal]').evaluate((e) => e.getBoundingClientRect().height); ok(h < 600, `${W}: hộp phiếu cao theo nội dung (${Math.round(h)}px)`); }
    ok(!(await lay0()), `${W}: hộp phiếu không tràn`);
    await esc();
    s = 'gom theo khu';
    if (W < 500) { await pg.click('#gn-flt'); await w(300); }
    if (!(await pg.isChecked('#gn-gom'))) await pg.check('#gn-gom'); await w(400);
    if (W < 500) { await pg.click('#gn-flt'); await w(300); }
    const zb = pg.locator(`[data-col=cho] [data-zall="${Z}"]`);
    ok(await zb.count() === 1, `${W}: Gom theo khu → nhóm ${Z} có Chọn cả khu`);
    await zb.click(); await w(300);
    ok(/Đã chọn 3 phiếu · thu 48\.000/.test(await pg.getByTestId('gn-lbar').innerText()), `${W}: Chọn cả khu → thanh lượt "3 phiếu · thu 48.000" (gói khách lấy không vào)`);
    ok(!(await lay0()), `${W}: thanh lượt không tràn`);
    s = 'bắt đầu lượt';
    if (W === 1280) { await pg.locator('body').click({ position: { x: 5, y: 5 } }); await kb.press('Alt+l'); } else await pg.click('#gn-luot');
    await pg.waitForSelector('[data-testid=lt-list]'); await w(300);
    const l0 = await pg.locator('[data-lt]').evaluateAll((a) => a.map((x) => x.dataset.lt));
    ok(l0[0] === late.ship && await pg.getByTestId('lt-sum').innerText() === '48.000đ', `${W}: hộp lượt: thứ tự mặc định theo giờ hẹn, tổng cần thu 48.000đ`);
    await pg.locator(`[data-lt="${l0[0]}"] button[aria-label^="Đưa"][aria-label$="xuống"]`).click(); await w(200);
    const l1 = await pg.locator('[data-lt]').evaluateAll((a) => a.map((x) => x.dataset.lt));
    ok(l1[0] === l0[1] && l1[1] === l0[0], `${W}: ↓ đổi thứ tự đi`);
    await pg.click('#lt-ok'); await w(300);
    ok(/Chọn người giao/.test(await pg.getByTestId('lt-err').innerText()), `${W}: chưa chọn người giao → báo`);
    await pg.selectOption('#lt-d', lan.id); if (!(await pg.isChecked('#lt-prt'))) await pg.check('#lt-prt');
    ok(!(await lay0()), `${W}: hộp lượt không tràn`);
    await pg.click('#lt-ok'); await w(1500);
    const sh = (await call('GET', 'sales/ships?days=1')).ships, lg = (no) => sh.find((x) => x.no === no).log.at(-1);
    const n = lg(l1[0]).luot;
    ok(l1.every((no, i) => sh.find((x) => x.no === no).st === 'dang' && sh.find((x) => x.no === no).drv === lan.id && lg(no).luot === n && lg(no).i === i + 1), `${W}: máy chủ: 3 phiếu Đang giao, cùng Lan, lượt ${n}, đúng thứ tự đi`);
    const prt = await pg.locator('[data-modal]').last().innerText();
    ok(prt.includes('PHIẾU CHẠY · LƯỢT ' + n) && prt.indexOf('Khách ' + l1[0].slice(0, 0)) > -1 && prt.indexOf(late.ship) > prt.indexOf(l1[0]) && /Tổng cần thu/.test(prt), `${W}: in phiếu chạy lượt ${n}, điểm theo thứ tự đi`);
    await esc();
    s = 'thẻ đang giao';
    if (W < 500) { await pg.click('[data-tab=dang]'); await w(300); }
    ok((await pg.locator(`[data-col=dang] [data-pg="${late.ship}"] [data-testid=c-luot]`).innerText()).includes('lượt ' + n) && await pg.locator(`[data-col=dang] [data-pg="${late.ship}"]`).locator('..').locator('[data-testid=c-run]').count() === 1, `${W}: thẻ Đang giao ghi "lượt ${n}" + nút in lại phiếu chạy`);
    /* "DUYỆT MÔ TẢ" 2026-11-30: giờ đi giao + đã bao lâu · thanh theo dõi người giao · hộp phiếu có dòng thời gian */
    ok(/^Đi \d\d:\d\d · đã \d+ phút/.test(await pg.locator(`[data-col=dang] [data-pg="${late.ship}"] [data-testid=c-trip]`).innerText()), `${W}: thẻ đang giao ghi "Đi HH:MM · đã n phút"`);
    ok(/đang \d+ phiếu, lâu nhất/.test(await pg.locator(`[data-drvt="${lan.id}"]`).innerText()), `${W}: thanh Người giao: "đang 3 phiếu, lâu nhất …"`);
    await pg.locator(`[data-drvt="${lan.id}"]`).click(); await w(400);
    ok(await pg.locator(`[data-drvt="${lan.id}"][aria-pressed=true]`).count() === 1, `${W}: bấm tên người giao → lọc theo người đó`);
    await pg.locator(`[data-drvt="${lan.id}"]`).click(); await w(300);
    await pg.locator(`[data-col=dang] [data-pg="${late.ship}"]`).click(); await w(500);
    ok(/Lập phiếu[\s\S]*Đi giao[\s\S]*Đang giao · đã/.test(await pg.getByTestId('pg-trip').innerText()), `${W}: hộp phiếu: dòng thời gian Lập phiếu → Đi giao → đang giao đã …`);
    while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await w(200); }
    ok(!(await lay0()), `${W}: màn Giao nhận không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gn8-${W}.png`, fullPage: true });
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.slice(0, 300).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
