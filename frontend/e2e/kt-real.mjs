/* KT Kích thước với MÁY CHỦ THẬT ("đồng ý KT-1…KT-5"). Chạy qua e2e/real.sh. Chủ 1440 · Lan (nhân viên ngoài) 390.
   Chủ: khuôn nhóm Van & phụ kiện (Nhóm hàng) → máy chủ lưu · Hàng hoá gõ 30*62*17 cho Keo + loại riêng Ống Ø27 → máy chủ lưu dãy số · gõ sai không gửi
   · tải lại vẫn còn · Lan: POS ô hàng có dòng kích thước, tìm 30x62 / >=25x<70, hộp thông tin · in tạm không có kích thước. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { asUser, BASE } from './seed.mjs';
import { OLDCOLS } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const br = bang(await chromium.launch()), errs = [];
const login = async (pg, who, hash) => {
  const kb = pg.keyboard;
  await pg.goto(BASE + hash); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
};
const prod = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const catOf = (t, id) => { for (const c of t) { if (c.id === id) return c; const x = catOf(c.children ?? [], id); if (x) return x; } return null; };
/* Chủ */
const A = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await A.addInitScript(OLDCOLS); const _a = A, kb = A.keyboard, w = (t = 500, p = A) => p.waitForTimeout(t);
A.on('pageerror', (e) => errs.push('Chủ: ' + e.message)); A.on('dialog', (d) => d.accept());
const cell = (id, vid) => A.locator(vid ? `#sp-t tr[data-id="${id}"][data-vid="${vid}"] input[data-f=sz]` : `#sp-t tr[data-id="${id}"]:not([data-vid]) input[data-f=sz]`);
try {
  await login(A, 'Chủ', '#/hang-hoa');
  /* khuôn ở Nhóm hàng */
  await A.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+4'); await w(700);
  await A.locator('tr[data-cat=dn-van] [data-testid=c-ct]').click(); await A.getByTestId('c-kt').click(); /* HHO-2 D: trong Chi tiết */ await w(300);
  await A.fill('#kh-k', 'd, D, B, B2'); await A.fill('#kh-n', '3'); await A.fill('#kh-u', 'mm'); await A.click('#kh-ok'); await w(1500); await kb.press('Escape'); await w(300);
  { const z = catOf((await call('GET', 'catalog')).cats, 'dn-van')?.cfg?.sz; ok(JSON.stringify([z?.k, z?.need, z?.u]) === JSON.stringify([['d', 'D', 'B', 'B2'], 3, 'mm']), /* PostgreSQL jsonb tự xếp lại thứ tự khoá */ 'Nhóm hàng › Van & phụ kiện: khuôn d × D × B (× B2) · mm → máy chủ lưu'); }
  /* Hàng hoá: gõ */
  await A.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+1'); await w(700);
  await A.fill('#q', 'keo dan ong'); await w(400);
  await cell('keo').fill('30*62*17'); await kb.press('Control+Enter'); await w(2000);
  ok(JSON.stringify((await prod('keo')).sz) === '[30,62,17]' && (await cell('keo').inputValue()) === '30 × 62 × 17', 'Hàng hoá: Keo gõ 30*62*17 → máy chủ lưu [30, 62, 17], ô hiện 30 × 62 × 17');
  await A.fill('#q', 'bang keo non'); await w(400);
  await cell('bang').fill('9xx'); await kb.press('Control+Enter'); await w(1200);
  ok(!(await prod('bang')).sz, 'gõ sai "9xx" → không gửi, máy chủ vẫn chưa có kích thước');
  await cell('bang').press('Escape'); await w(200);
  await A.fill('#q', 'ong pvc binh minh'); await w(400);
  if (!(await A.locator('#sp-t tr[data-id=ong][data-vid]').count())) { await A.click('#xp_ong'); await w(300); }
  await cell('ong', '27').fill('27x1,8'); await kb.press('Control+Enter'); await w(2000);
  const o = await prod('ong');
  ok(JSON.stringify(o.variants?.ov?.['27']?.sz) === '[27,1.8]' && !o.sz, 'loại riêng Ống Ø27: 27x1,8 → máy chủ lưu ov.sz [27, 1.8], hàng vẫn chưa có');
  await A.reload(); await w(1500); while (await A.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await A.fill('#q', 'keo dan ong'); await w(500);
  ok((await cell('keo').inputValue()) === '30 × 62 × 17', 'tải lại trang: kích thước vẫn còn');
  ok(!/thiếu/.test(await A.locator('#sp-t tr[data-id=keo]').innerText()), 'Keo đủ 3 số bắt buộc của khuôn: không cảnh báo');
} catch (e) { ok(false, '1440 Chủ lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await A.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + '/kt-real-chu.png' }).catch(() => {}); }
/* nhân viên ngoài */
const B = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await B.addInitScript(OLDCOLS); const _b = B, kb2 = B.keyboard;
B.on('pageerror', (e) => errs.push('Lan: ' + e.message));
const tiles = () => B.evaluate(() => [...document.querySelectorAll('[data-testid=grid] > [data-pid], [data-testid=grid] [data-testid=kid]')].map((t) => t.dataset.pid + (t.dataset.vid ? '|' + t.dataset.vid : '')));
try {
  await login(B, 'Lan', '#/');
  await B.fill('#q', '30x62'); await w(700, B);
  ok(JSON.stringify(await tiles()) === '["keo"]' && /30 × 62 × 17 mm/.test(await B.locator('[data-pid=keo] [data-sz]').innerText()), '390 Lan: gõ 30x62 → Keo, ô có "30 × 62 × 17 mm"');
  await B.fill('#q', '>=25x<70'); await w(700, B);
  ok(/d ≥ 25, D < 70/.test(await B.getByTestId('sz-hint').innerText()) && (await tiles()).includes('keo'), '390 >=25x<70: gợi ý "d ≥ 25, D < 70" theo khuôn, ra Keo');
  await B.fill('#q', '27x1,8'); await w(700, B);
  ok((await tiles()).includes('ong|27'), '390 27x1,8 → ô loại con Ống Ø27');
  await B.fill('#q', 'keo dan ong'); await w(600, B);
  await B.locator('[data-pid=keo] [data-testid=t-more]').first().click({ force: true }); await w(300, B); await B.getByRole('menuitem', { name: /Thông tin · ảnh/ }).click(); await w(800, B);
  ok(/30 × 62 × 17 mm \(d × D × B × B2\)/.test(await B.getByTestId('if-sz').innerText()), '390 hộp thông tin: Kích thước 30 × 62 × 17 mm (d × D × B × B2)');
  await kb2.press('Escape'); await w(300, B);
  await B.locator('[data-pid=keo]').first().click(); await w(600, B); await B.fill('#q', ''); await w(300, B);
  await B.locator('#q').focus(); await kb2.press('Alt+p'); await w(800, B);
  const slip = await B.getByTestId('tmp-slip').innerText();
  ok(/Keo dán ống/.test(slip) && !/30 × 62|30x62/.test(slip), '390 in tạm: có Keo, không in kích thước');
  await kb2.press('Escape'); await w(300, B);
  ok(await B.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '390 không tràn ngang');
} catch (e) { ok(false, '390 Lan lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await B.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + '/kt-real-lan.png' }).catch(() => {}); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
