/* OH-1 ô hết hàng một dòng ("DUYỆT WIREFRAME Ô hết hàng" 2026-10-31), dữ liệu giả, 1440 · 390:
   "⚠ HẾT HÀNG · Báo hết" (cho bán âm: "⚠ Hết · Báo hết") cùng một dòng · đã báo "✓ Đã báo" vẫn một dòng · cỡ Gọn / điện thoại rút gọn "Hết · Báo", title đủ chữ. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const w = (t = 250) => pg.waitForTimeout(t);
  await pg.goto(URL); await pg.evaluate(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  const row = async () => pg.evaluate(() => { const r = document.querySelector('[data-pid=van] [data-testid=oh]'); return { t: r.innerText.replace(/\s+/g, ' ').trim(), h: r.getBoundingClientRect().height }; });
  const show = async (neg) => { await pg.evaluate((n) => { window.__spos.settings.allowNegative = n; }, neg); await pg.fill('#q', ''); await w(100); await pg.fill('#q', 'van khoa'); await w(); };
  await show(false);
  let r = await row();
  ok(W > 640 ? /HẾT HÀNG · Báo hết$/.test(r.t) : /Hết · Báo$/.test(r.t), `chữ hết + nút cùng dòng: "${r.t}"`);
  ok(r.h <= 26, `một dòng (${r.h}px)`);
  ok(/Báo hết hàng/.test(await pg.locator('[data-pid=van] [data-testid=t-rep]').getAttribute('title')), 'title nút đủ chữ');
  await pg.locator('[data-pid=van] [data-testid=t-rep]').click(); await w();
  r = await row();
  ok((W > 640 ? /HẾT HÀNG · ✓ Đã báo$/ : /Hết · ✓$/).test(r.t) && r.h <= 26, `đã báo vẫn một dòng: "${r.t}"`);
  if (W > 640) {
    await pg.getByTestId('dsp').click(); await w(); await pg.getByRole('radio', { name: 'Gọn' }).click(); await pg.keyboard.press('Escape'); await w();
    r = await row(); ok(/Hết · ✓$/.test(r.t), `cỡ Gọn rút gọn: "${r.t}"`);
    await pg.getByTestId('dsp').click(); await w(); await pg.getByRole('radio', { name: 'Vừa' }).click(); await pg.keyboard.press('Escape'); await w();
    await pg.evaluate(() => window.__spos.products.find((p) => p.id === 'van').stock--); await show(true); /* tồn đổi → nút Báo hết hiện lại */
    r = await row(); ok(/^Hết · Báo hết$/.test(r.t), `cho bán âm: "${r.t}"`);
  }
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
