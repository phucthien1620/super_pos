/* VC-1 ("đồng ý VC-1C1…C3"; wireframe dv-8.html · t137), dữ liệu giả: Việc cần làm trên điện thoại (390) —
   mỗi việc là thẻ không cắt chữ, nút chính to trải ngang, tóm tắt nhanh theo loại (chạm lọc / chạm lại bỏ), Hiện hết chi tiết (máy nhớ), phím ↑↓ Space Enter.
   1440: giữ bố cục cũ (không tóm tắt, nút không trải ngang). */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[390, 844], [1440, 900]]) {
  const pg = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(), kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const open = async () => { await pg.click('[data-k=j]'); await pg.waitForSelector('[data-testid=rem-list]'); await w(); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]'); await pg.evaluate(() => localStorage.removeItem('spos.rem.all'));
  await open();
  if (W < 640) ok(await pg.getByTestId('rem-sum').isVisible() && await pg.getByTestId('rem-f').isVisible(), `${W}: mở hộp thấy ngay tab lọc + tóm tắt (không bị cuộn mất)`);
  const rows = () => pg.locator('[data-rid]').count();
  if (W < 640) {
    ok(await pg.evaluate(() => [...document.querySelectorAll('[data-testid=rem-code],[data-testid=rem-who]')].every((e) => e.scrollWidth <= e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis' || getComputedStyle(e).whiteSpace !== 'nowrap')), `${W}: tên / mã / khách không bị cắt "…"`);
    ok(await pg.evaluate(() => [...document.querySelectorAll('[data-testid=rem-code]')].every((e) => getComputedStyle(e).whiteSpace === 'normal')), `${W}: tên dài xuống dòng`);
    ok(await pg.evaluate(() => { const b = document.querySelector('[data-rid] [data-testid=rem-go]'), r = b.closest('[data-rid]'); return b.getBoundingClientRect().height >= 40 && b.getBoundingClientRect().width > r.getBoundingClientRect().width / 2; }), `${W}: nút chính cao ≥ 40px, trải ngang`);
    const chips = pg.locator('[data-testid=rem-sum] button');
    ok(await chips.count() >= 2, `${W}: có tóm tắt nhanh theo loại việc`);
    const n0 = await rows(), c = chips.first(), kind = await c.getAttribute('data-kind'), m = /(\d+)/.exec((await c.innerText()).replace(kind, ''))[1];
    await c.click(); await w();
    ok(await rows() === +m && await c.getAttribute('aria-pressed') === 'true' && await pg.locator('[data-rid]').evaluateAll((rs) => rs.length > 0), `${W}: chạm "${kind}" → chỉ ${m} việc loại đó`);
    await c.click(); await w();
    ok(await rows() === n0, `${W}: chạm lại → bỏ lọc (${n0} việc)`);
    ok(!(await pg.locator('[data-testid=rem-detail]').count()), `${W}: mặc định chưa mở chi tiết`);
    await pg.locator('[data-testid=rem-list]').focus(); await kb.press('ArrowDown'); await kb.press(' '); await w();
    ok(await pg.locator('[data-testid=rem-detail]').count() === 1 && await pg.locator('[data-rid]').nth(1).locator('[data-testid=rem-detail]').count() === 1, `${W}: ↓ Space → mở chi tiết việc thứ 2`);
    await pg.check('[data-testid=rem-all]'); await w();
    ok(await pg.locator('[data-testid=rem-detail]').count() === n0, `${W}: Hiện hết chi tiết → mọi việc mở chi tiết`);
    ok(await pg.evaluate(() => [...document.querySelectorAll('[data-rid]')].every((r) => getComputedStyle(r).gridTemplateColumns.split(' ').length === 1)), `${W}: mở chi tiết vẫn một cột (không đẩy nút sang phải)`);
    await pg.reload(); await pg.waitForSelector('[data-pid]'); await open();
    ok(await pg.isChecked('[data-testid=rem-all]') && await pg.locator('[data-testid=rem-detail]').count() === await rows(), `${W}: tải lại vẫn nhớ "Hiện hết chi tiết"`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-rid]')].every((r) => r.scrollWidth <= r.clientWidth + 1)), `${W}: không tràn ngang`);
    await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + '/vc1-390.png' });
  } else {
    ok(!(await pg.locator('[data-testid=rem-sum]').isVisible()) && !(await pg.locator('[data-testid=rem-all]').isVisible()), `${W}: máy tính không có tóm tắt / Hiện hết chi tiết`);
    ok(await pg.evaluate(() => { const b = document.querySelector('[data-rid] [data-testid=rem-go]'), r = b.closest('[data-rid]'); return b.getBoundingClientRect().width < r.getBoundingClientRect().width / 3; }), `${W}: bố cục cũ (nút bên phải, không trải ngang)`);
  }
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
