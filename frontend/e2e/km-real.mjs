/* Khách từng mua trên MÁY CHỦ THẬT ("đồng ý KM", 2026-10-31): bán cho khách (HĐ máy chủ) → tải lại → tab Khách từng mua có hàng vừa bán,
   KM-1 nút "Hỗ trợ giá · Alt+S" đầu tab · KM-2 gõ tìm lọc trong tab, Enter thêm đúng loại + đơn vị, hàng chưa mua → "Khách chưa mua" · KM-3 nhãn "Đã mua · ngày". Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 200) => pg.waitForTimeout(t), txt = (s) => pg.locator(s).first().innerText();
const login = async (n) => { await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(500); };
const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } };
const pick = async () => { await kb.press('F4'); await w(); await pg.fill('[aria-label="Tìm khách"]', 'km real'); await w(400); await pg.locator('[data-testid=cust-list] button').first().click(); await w(); };
const blur = () => pg.evaluate(() => document.activeElement?.blur());
const { call } = await asUser('Chủ');
await call('POST', 'sales/customers', { id: 'ckm', name: 'Chị KM Real', type: 'than', member: false, group: 'Lẻ', phone: '0903 555 777', limit: 0 });
await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await login('Chủ');
await pg.waitForSelector('[data-pid]'); await esc();
await pick();
await pg.locator('[data-pid=keo]').click(); await w(); await esc();
await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]');
await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();
await pg.reload(); await w(1500); if (await pg.locator('[data-testid=login]').count()) await login('Chủ'); await pg.waitForSelector('[data-pid]'); await esc();
await pick(); await blur(); await kb.press('Alt+h'); await w(400);
const hs = await pg.locator('[data-hist]').evaluateAll((es) => es.map((e) => e.dataset.hist));
ok(hs.some((k) => k.startsWith('keo|')), 'tải lại: tab Khách từng mua có Keo vừa bán (máy chủ) ' + hs.join(', '));
ok(/Hỗ trợ giá\s*· Alt\+S/.test(await txt('#b-hsup')) && !(await pg.locator('[data-testid=hist-sup]').count()), 'KM-1: một nút Hỗ trợ giá đầu tab, ô không có nút ₫');
await pg.fill('#q', 'keo'); await w(400);
ok((await pg.locator('[data-hist]').count()) >= 1 && /trong \d+ hàng/.test(await txt('[data-testid=h-find]')), 'KM-2: gõ "keo" ở tab → lọc trong hàng từng mua');
const n0 = await pg.locator('[aria-label="Số lượng"]').count();
await pg.fill('#q', '2*keo'); await w(300); await pg.locator('#q').press('Enter'); await w(400);
ok((await pg.locator('[aria-label="Số lượng"]').count()) === n0 + 1 && (await pg.locator('[aria-label="Số lượng"]').last().inputValue()) === '2', 'KM-2: "2*keo" Enter → thêm 2 đúng đơn vị lần trước');
{ const ht = pg.locator('[data-hist^="keo|"]').first(), r = await ht.evaluate((e) => { const a = e.getBoundingClientRect(), f = e.querySelector('[data-testid=t-ft]').getBoundingClientRect(); return { h: Math.round(a.height), gap: Math.round(a.bottom - f.bottom) }; });
  ok(/×\d/.test(await ht.getByTestId('t-qty').innerText().catch(() => '')) && /Niêm yết/.test(await ht.getByTestId('t-ft').innerText()) && /^Lần cuối/.test(await ht.getByTestId('h-last').innerText()) && r.h >= 90 && r.gap <= 10,
    `POS-15 ô khách từng mua: ×SL góc, lần cuối 1 dòng, giá nay neo đáy (${r.h}px, cách đáy ${r.gap}px)`); }
await pg.fill('#q', 'bang'); await w(400);
ok(/Khách chưa mua/.test(await txt('[data-testid=h-miss]')), 'KM-2: hàng chưa mua → "Khách chưa mua", kết quả từ tất cả hàng');
await pg.fill('#q', ''); await w(200); await blur(); await kb.press('Alt+h'); await w(400);
ok(/^Đã mua \d{2}\/\d{2}(\/\d{2})?$/.test((await pg.locator('[data-testid=grid] [data-pid=keo] [data-testid=bought]').first().textContent().catch(() => '')) || ''), 'KM-3 / POS-17: ô Keo có chip "Đã mua dd/mm"');
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
