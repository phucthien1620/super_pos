/* GD-1 trên MÁY CHỦ THẬT ("đồng ý GD-1"): Dữ liệu & sao lưu › Google Drive · chưa cài (cách cài, không đỏ, POS không chip) · đã đẩy (lúc, số bản)
   · quá 2 ngày + lỗi → thẻ đỏ + chip POS "Chưa đẩy Drive n ngày". File /bkreq/cloud do container cloud ghi; ở đây ghi tay. 1440 + 390. */
import { writeFileSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const ST = process.env.BACKUP_STATUS, CL = dirname(ST) + '/cloud', now = Math.floor(Date.now() / 1000);
writeFileSync(ST, `last=${now - 3600}\nfile=dem-mau.sql.gz\nsize=40\nerr=\n`);
rmSync(CL, { force: true });
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const pg = await br.newPage({ viewport: { width: W, height: H } }), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
  const page = async (h) => { await pg.goto(BASE + h); await pg.reload(); await w(1500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
    await page('#/du-lieu');
    ok(/Chưa cài/.test(await txt('[data-testid=bk-cloud]')) && /drive\.sh cai/.test(await txt('[data-testid=bk-cloud]')) && await pg.locator('[data-testid=bk-cloud][role=alert]').count() === 0, `${W}: chưa cài: hiện cách cài, không đỏ`);
    writeFileSync(CL, `on=1\nlast=${now - 5 * 3600}\nfile=dem-mau.sql.gz\nn=17\nerr=\n`);
    await page('#/du-lieu');
    ok(/Lần đẩy gần nhất/.test(await txt('[data-testid=bk-cloud]')) && /17 bản trên Drive/.test(await txt('[data-testid=bk-cloud]')), `${W}: đã đẩy: lúc + 17 bản`);
    await page('#/');
    ok(await pg.locator('[data-testid=bk-chip]').count() === 0, `${W}: POS không chip khi Drive ổn`);
    writeFileSync(CL, `on=1\nlast=${now - 75 * 3600}\nfile=dem-mau.sql.gz\nn=17\nerr=token expired\n`);
    await page('#/');
    ok(/Chưa đẩy Drive 3 ngày/.test(await txt('[data-testid=bk-chip]')), `${W}: quá 2 ngày → chip POS "Chưa đẩy Drive 3 ngày"`);
    await page('#/du-lieu');
    ok(await pg.locator('[data-testid=bk-cloud][role=alert]').count() === 1 && /token expired/.test(await txt('[data-testid=bk-cloud]')), `${W}: thẻ Drive đỏ, hiện lỗi`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
    await pg.locator('[data-testid=bk-cloud]').screenshot({ path: (process.env.SHOT || '/tmp') + `/gd1-${W}.png` }).catch(() => {});
  } catch (e) { ok(false, W + ': lỗi ' + e.message.split('\n')[0]); }
  rmSync(CL, { force: true });
  await pg.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
process.exit(fail ? 1 : 0);
