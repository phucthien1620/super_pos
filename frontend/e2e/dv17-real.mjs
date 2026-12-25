/* DV-17 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-08, wireframe dv-17.html W1–W4) · 1280 / 390 / 320. Tên, số là ví dụ.
   W1 tiếp nhận Thay vật tư SL vượt tồn: báo "Thiếu kho … → Chờ mua linh kiện", vẫn lưu → món ở Chờ mua linh kiện ·
   W2 thẻ món: bước "Chờ mua linh kiện", dòng Thiếu, "ĐÃ CÓ LINH KIỆN → THAY" kho vẫn thiếu → cảnh báo (Quay lại / Vẫn chuyển) → Đang thay ·
   W3 nhắc Việc cần làm: vitest (lib/sc.test.ts, cần lùi ngày) · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = String(Date.now() % 100000).padStart(5, '0');
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const ctx = await br.newContext({ viewport: { width: W, height: W < 640 ? 760 : 860 }, ...(W < 640 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const wide = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dv17-${W}-${n}.png`, fullPage: true }).catch(() => {}) : null);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();

    s = 'W1 tiếp nhận thiếu kho';
    await pg.evaluate(() => { location.hash = '#/?sc=new'; }); await w(900);
    await pg.fill('#sn-name', 'Cô Ba DV17 ' + W); await pg.fill('#sn-ph', `0918 ${T.slice(-3)} ${String(W).slice(-3)}`);
    await pg.click('#sn-free'); await w(200); await pg.fill('#sn-n-0', 'Máy khoan DV17 ' + T); await pg.fill('#sn-t-0', 'Trầy nhẹ');
    await pg.click('[data-ti="0"] [data-k=tv]'); await w(200);
    await pg.locator('[data-pt="0"]').click(); await pg.locator('[data-pm="0"]').click();
    await pg.fill('#sn-tvl-0', 'Keo dán ống'); await w(500); await kb.press('Enter'); await w(300);
    ok(!(await pg.getByTestId('sn-tvlk-0').count()), `${W}: W1 SL 1 đủ kho → không báo thiếu`);
    const q = pg.locator('[data-testid=sn-tvt-0] input[aria-label^="SL "]');
    await q.fill('99999'); await q.press('Tab'); await w(300);
    const lt = await pg.getByTestId('sn-tvlk-0').innerText().catch(() => '');
    ok(/Thiếu kho: .*cần 99999.*Chờ mua linh kiện/s.test(lt) && await pg.getByTestId('sn-tv-low').isVisible(), `${W}: W1 "${lt.replace(/\s+/g, ' ').slice(0, 90)}…"`);
    ok(!(await wide()), `${W}: hộp Tiếp nhận không tràn ngang`);
    await shot('tn');
    await pg.focus('#sn-t-0'); await kb.press('Control+Enter'); await w(1800);
    const tv = (await call('GET', 'svc/sc?q=' + encodeURIComponent('Cô Ba DV17 ' + W)))[0];
    ok(tv?.items[0].tv && tv.items[0].st === 'lk' && tv.logs.some((l) => l.ev === 'lk' && /thiếu: .*cần 99999/.test(l.txt)), `${W}: W1 lưu ${tv?.no}: món vào Chờ mua linh kiện, nhật ký ghi thiếu gì`);

    s = 'W2 thẻ món';
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, tv.no); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${tv.no}"]`); await w(); }
    const c = pg.locator(`[data-it="${tv.no}-1"]`);
    ok(/2 Chờ mua linh kiện/.test(await c.locator('[aria-current=step]').innerText().catch(() => '')) && /Thiếu: .*cần 99999/.test(await c.getByTestId('it-tvlk').innerText()), `${W}: W2 bước "Chờ mua linh kiện" + dòng Thiếu`);
    const b = c.locator('[data-go=colk]');
    ok(/ĐÃ CÓ LINH KIỆN → THAY/.test(await b.innerText()) && await c.locator('[data-go=tvsc]').isVisible(), `${W}: W2 nút "ĐÃ CÓ LINH KIỆN → THAY" + Chuyển sang Sửa chữa`);
    const bb = await b.boundingBox(); ok(W >= 640 || bb.height >= 44, `${W}: nút chính cao ${Math.round(bb.height)}px`);
    await b.click(); await w(300);
    ok(/Kho vẫn ghi thiếu/.test(await c.getByTestId('colk-warn').innerText().catch(() => '')), `${W}: W2 kho vẫn thiếu → cảnh báo, chưa chuyển`);
    ok(!(await wide()), `${W}: phiếu + cảnh báo không tràn ngang`);
    await shot('colk');
    await kb.press('Escape'); await w(200);
    ok(!(await c.getByTestId('colk-warn').count()) && (await call('GET', 'svc/sc?q=' + tv.no))[0].items[0].st === 'lk', `${W}: W2 Esc → đóng cảnh báo, món vẫn chờ`);
    await b.click(); await w(300); await pg.click('#colk-ok'); await w(1500);
    const j = (await call('GET', 'svc/sc?q=' + tv.no))[0];
    ok(j.items[0].st === 'xl' && /✓ Chờ mua linh kiện/.test(await c.locator('ol').innerText()) && await c.locator('[data-go=xong]').isVisible(), `${W}: W2 Vẫn chuyển → Đang thay (bước Chờ mua linh kiện ✓), nút ĐÃ THAY XONG`);
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dv17-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `DV-17: ${fail} FAIL` : 'DV-17: tất cả đạt'); process.exit(fail ? 1 : 0);
