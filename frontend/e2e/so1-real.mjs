/* SO-1 · VON-1 · HHP-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-09, wireframe ud-1.html mục 1–3). Hàng là dữ liệu mẫu.
   SO-1: ô SL giỏ gõ 1500 → "1.500", gõ 2.5 → "2,5" · VON-1: Quy định bán hàng › Mặc định hiện Số → nút Vốn ghi SỐ, tải lại vẫn SỐ, Alt+V che tạm
   HHP-1: khung bên bật / tắt (nút + Alt+H, nhớ sau tải lại) · thanh chia ← → / bấm đúp · tắt khung thì Enter mở cả trang. 390 / 320: hộp mã chữ không tràn. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();

    s = 'VON-1 cài đặt';
    await pg.evaluate(() => { location.hash = '#/cai-dat?m=rule'; }); await w(1000);
    await pg.getByTestId('open-cc').click(); await pg.waitForSelector('#cc-show-so'); await w(200);
    ok(!(await lay()), `${W}: hộp Mã chữ giá vốn (có Mặc định hiện) không tràn`);
    const bh = (await pg.locator('#cc-show-so').boundingBox())?.height ?? 0;
    ok(!ph || bh >= 43, `${W}: nút Số cao ${Math.round(bh)}px`);
    if (W === 1280) {
      await pg.click('#cc-show-so'); await w(300);
      ok(await pg.locator('#cc-show-so').getAttribute('aria-checked') === 'true', `${W}: chọn Mặc định hiện Số`);
      await esc(); await w(2500); /* đồng bộ cài đặt lên máy chủ */
      await pg.goto(BASE + '#/hang-hoa'); await pg.reload(); await pg.waitForSelector('#q'); await w(1200);
      ok(/SỐ/.test(await pg.locator('#b-cc').innerText()) && await pg.locator('#b-cc').getAttribute('aria-pressed') === 'true', `${W}: tải lại trang → nút Vốn ghi "${(await pg.locator('#b-cc').innerText()).trim()}" (mặc định số)`);
      await pg.locator('#b-cc').click(); await w(300);
      ok(!/SỐ/.test(await pg.locator('#b-cc').innerText()), `${W}: bấm Vốn (Alt+V) → tạm che bằng mã chữ`);

      s = 'HHP-1 khung bên';
      const row = pg.locator('#sp-t tbody tr[data-id]').first();
      if (!(await pg.locator('#b-side').getAttribute('aria-pressed') === 'true')) { await pg.click('#b-side'); await w(300); }
      await row.locator('td.nr').first().click({ position: { x: 3, y: 3 } }); await pg.waitForSelector('[data-testid=hh-pane] #e-name'); await w(300);
      const pw = async () => Math.round((await pg.getByTestId('hh-pane').boundingBox())?.width ?? 0);
      ok(await pg.getByTestId('hh-pane').isVisible() && Math.abs(await pw() - 460) <= 2, `${W}: bấm dòng → khung bên rộng ${await pw()}px`);
      await pg.locator('#hh-split').focus(); await kb.press('ArrowLeft'); await kb.press('ArrowLeft'); await w(200);
      ok(Math.abs(await pw() - 540) <= 2, `${W}: thanh chia ← ← → khung ${await pw()}px`);
      const tw = await pg.evaluate(() => { const t = document.querySelector('#sp-t'); const p = t.parentElement; return [p.scrollWidth, p.clientWidth]; });
      ok(!(await lay()), `${W}: khung rộng hơn, trang không tràn (bảng ${tw.join('/')})`);
      await pg.locator('#hh-split').dblclick(); await w(200);
      ok(Math.abs(await pw() - 460) <= 2, `${W}: bấm đúp thanh chia → về ${await pw()}px`);
      await pg.locator('#q').focus(); await pg.evaluate(() => document.activeElement.blur()); await kb.press('Alt+h'); await w(400);
      ok(!(await pg.getByTestId('hh-pane').count()) && await pg.locator('#b-side').getAttribute('aria-pressed') === 'false', `${W}: Alt+H → tắt khung bên`);
      await pg.reload(); await pg.waitForSelector('#q'); await w(1200);
      await pg.locator('#sp-t tbody tr[data-id]').first().locator('td.nr').first().click({ position: { x: 3, y: 3 } }); await w(600);
      ok(!(await pg.getByTestId('hh-pane').count()) && await pg.locator('#b-side').getAttribute('aria-pressed') === 'false', `${W}: tải lại vẫn tắt · bấm dòng không mở khung`);
      await kb.press('Enter'); await w(1000);
      ok(!(await pg.getByTestId('hh-pane').count()) && await pg.locator('#e-name, [data-testid=ed]').first().isVisible().catch(() => false), `${W}: khung tắt · Enter → mở hồ sơ cả trang`);
      await esc(); await kb.press('Escape'); await w(400);
      await pg.click('#b-side'); await w(300);
      ok(await pg.locator('#b-side').getAttribute('aria-pressed') === 'true', `${W}: bấm "Khung bên" → bật lại`);
      /* trả cài đặt vốn về mã chữ cho các bộ sau */
      await pg.evaluate(() => { location.hash = '#/cai-dat?m=rule'; }); await w(1000); await pg.getByTestId('open-cc').click(); await pg.click('#cc-show-chu'); await w(200); await esc(); await w(2500);
    } else await esc();

    s = 'SO-1 ô SL giỏ';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1000); await esc();
    if (ph && await pg.getByLabel('Thu giỏ').count() && await pg.getByLabel('Thu giỏ').first().isVisible()) { await pg.getByLabel('Thu giỏ').first().click(); await w(300); }
    await pg.fill('#q', 'KEO'); await kb.press('Enter'); await w(800);
    if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').evaluate((e) => e.click()); await w(); }
    const q = pg.locator('[data-testid=line] input[aria-label^="SL"], [data-testid=line] input[aria-label*="Số lượng"]').first();
    await q.click(); await kb.press('Control+a'); await kb.type('1500', { delay: 40 }); await w(200);
    ok(await q.inputValue() === '1.500', `${W}: gõ 1500 vào ô SL → "${await q.inputValue()}" ngay lúc gõ`);
    await kb.press('Control+a'); await kb.type('2.5', { delay: 40 }); await w(200);
    ok(await q.inputValue() === '2,5', `${W}: gõ 2.5 → "${await q.inputValue()}" (dấu chấm thành phẩy lẻ)`);
    await kb.press('Escape'); await w(200);
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'SO-1 · VON-1 · HHP-1: tất cả đạt');
process.exit(fail ? 1 : 0);
