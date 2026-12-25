/* Trả nợ NCC theo phiếu nhập (bản dữ liệu giả, "đồng ý TN-1…TN-4", 2026-10-25) · 1440 · 390:
   hộp Trả nợ 2 chế độ (Alt+G / Alt+T); tick = đủ còn nợ, sửa nhỏ = trả một phần, gõ quá còn nợ → báo + lấy đúng còn nợ; nội dung CK ghi số phiếu;
   Ctrl+Enter lập phiếu chi "gạch n phiếu", phiếu chi in bảng Gạch nợ; tab Công nợ tick → "Trả n phiếu đã chọn"; chi tiết phiếu nhập → mở sẵn theo phiếu;
   điện thoại mỗi phiếu một thẻ */
import { chromium } from 'playwright';
const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const D = W > 760, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
  const money = (s) => Number(String(s).replace(/\D/g, ''));
  const rowsSel = D ? '[data-testid=pd-t] [data-testid=pd-row]' : '[data-testid=pd-cards] [data-testid=pd-row]';
  const ncc = async () => { await pg.evaluate(() => { location.hash = '#/'; }); await w(); await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(500);
    await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w(); if (!D) { await pg.click('[data-sid=s1]'); await w(); } };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  await ncc();
  await pg.click('[data-testid=sup-sum] button:has-text("Trả nợ")'); await w(400);
  ok((await pg.getAttribute('#pm-old', 'aria-checked')) === 'true' && await pg.locator('#pay-a').isVisible(), 'nút Trả nợ trên thẻ NCC: chế độ "Gạch nợ cũ trước" như cũ');
  await ev(() => document.activeElement?.blur()); await kb.press('Alt+t'); await w();
  const n = await pg.locator(rowsSel).count();
  ok((await pg.getAttribute('#pm-doc', 'aria-checked')) === 'true' && n >= 1, `Alt+T → danh sách phiếu còn nợ (${n} dòng)` + (D ? '' : ' dạng thẻ'));
  if (!D) ok(!(await pg.locator('[data-testid=pd-t]').isVisible()), 'điện thoại: không bảng, mỗi phiếu một thẻ');
  const r0 = pg.locator(rowsSel).nth(0), left0 = money(await r0.locator('b.num, td.num b').first().textContent());
  await r0.locator('input[type=checkbox]').check(); await w();
  const a0 = r0.locator('input[id^=pd-a-]');
  ok(money(await a0.inputValue()) === left0 && /1 PHIẾU/.test(await txt('[data-testid=pay-ok]')), 'tick → ô "Trả lần này" điền đủ còn nợ, nút "1 PHIẾU"');
  await a0.fill(String(left0 + 50000)); await a0.press('Tab'); await w();
  const t2 = await toast(), v2 = money(await a0.inputValue());
  ok(/không trả quá/.test(t2) && v2 === left0, `gõ quá còn nợ → báo, lấy đúng số còn nợ (P-2) [${v2} / ${left0}]`);
  const part = Math.min(100000, left0 - 1000);
  await a0.fill(String(part)); await a0.press('Tab'); await w();
  ok((await txt('[data-testid=pay-ok]')).includes(part.toLocaleString('vi-VN') + 'đ'), 'sửa nhỏ = trả một phần (P-1), nút hiện đúng tổng');
  ok(/^TRA /.test(await txt('[data-testid=pay-memo]')), 'nội dung chuyển khoản ghi số phiếu: ' + await txt('[data-testid=pay-memo]'));
  await kb.press('Control+Enter'); await w(600);
  ok(/gạch 1 phiếu/.test(await toast()), 'Ctrl+Enter → phiếu chi, báo "gạch 1 phiếu"');
  ok(/Gạch nợ/.test(await ev(() => document.body.innerText)), 'phiếu chi in bảng Gạch nợ từng phiếu');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  /* tab Công nợ: tick phiếu → Trả n phiếu đã chọn */
  await ncc();
  const ck = await pg.locator('[data-testid=owe-ck]').count();
  if (ck) {
    ok(await pg.locator('[data-testid=owe-pay]').isDisabled(), 'Công nợ: nút "Trả 0 phiếu đã chọn" khoá khi chưa tick');
    await pg.locator('[data-testid=owe-ck]').first().check(); await w();
    ok(/Trả 1 phiếu đã chọn/.test(await txt('[data-testid=owe-pay]')), 'tick một phiếu → "Trả 1 phiếu đã chọn"');
    await pg.click('[data-testid=owe-pay]'); await w(400);
    ok((await pg.getAttribute('#pm-doc', 'aria-checked')) === 'true' && (await pg.locator(rowsSel + ' input[type=checkbox]:checked').count()) === 1, '→ hộp Theo phiếu, tick sẵn đúng phiếu đã chọn');
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  } else ok(false, 'dữ liệu giả: Công nợ có phiếu còn nợ');
  /* chi tiết phiếu nhập còn nợ → Trả nợ NCC tick sẵn phiếu đó */
  await pg.getByRole('tab', { name: /Phiếu nhập/ }).first().click(); await w(400);
  const found = await ev(() => { const b = [...document.querySelectorAll('[aria-label="Danh sách"] button')]; return b.length; });
  let hit = false;
  for (let i = 0; i < found && !hit; i++) {
    await pg.locator('[aria-label="Danh sách"] button').nth(i).click().catch(() => {}); await w(200);
    if (await pg.locator('[data-testid=pn-pay]').count()) hit = true;
    else if (!D && await pg.getByRole('button', { name: 'Danh sách', exact: true }).count()) { await pg.getByRole('button', { name: 'Danh sách', exact: true }).click(); await w(); }
  }
  if (hit) { await pg.click('[data-testid=pn-pay]'); await w(400);
    ok((await pg.getAttribute('#pm-doc', 'aria-checked')) === 'true' && (await pg.locator(rowsSel + ' input[type=checkbox]:checked').count()) === 1, 'chi tiết phiếu nhập → Trả nợ NCC: mở sẵn Theo phiếu, tick sẵn phiếu đó');
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } }
  else ok(false, 'dữ liệu giả: có phiếu nhập còn nợ (nút Trả nợ NCC)');
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không cuộn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
