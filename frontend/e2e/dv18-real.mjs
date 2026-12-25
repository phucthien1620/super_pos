/* DV-18 trên MÁY CHỦ THẬT ("DUYỆT WIREFRAME DV-18 và đồng ý code" 2026-12-08, dv-18.html W1–W3) · 1280 / 390 / 320. Tên, số là ví dụ.
   W1 phiếu có ≥ 2 việc Sửa / BH → một dòng: thẻ việc gấp nhất + "+N", "N việc", việc con "Món n …"; phiếu 1 việc giữ dòng cũ ·
   W2 Space mở chi tiết: mỗi việc một nút · Để sau áp cả phiếu, có loại việc mới thì hiện lại · W3 điện thoại nút chính ≥ 44px · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = String(Date.now() % 100000).padStart(5, '0');
const plus = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv');
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const s3 = String(W).slice(-3);
  const ctx = await br.newContext({ viewport: { width: W, height: W < 640 ? 760 : 860 }, ...(W < 640 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const wide = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dv18-${W}-${n}.png`, fullPage: true }).catch(() => {}) : null);
  const rem = async () => { await esc(); await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+j'); await pg.waitForSelector('[data-testid=rem-list]'); await w(800); };
  let s = '';
  try {
    /* phiếu A: món 1 gửi NCC (Đang ở ngoài) + món 2 vừa nhận (Chưa kiểm) → ≥ 2 việc · phiếu B: 1 món vừa nhận → 1 việc */
    const a = await call('POST', 'svc/sc', { name: 'Bác Hai DV18 ' + W, phone: `0916 ${T.slice(-3)} ${s3}`, hen: plus(10), items: [{ name: 'Cân điện tử DV18 ' + T, kind: 'sc', tt: 'Cũ', loi: 'không lên' }, { name: 'Máy khoan DV18 ' + T, kind: 'sc', tt: 'Cũ', loi: 'kêu to' }] });
    await call('POST', `svc/sc/${a.no}/step`, { i: 0, a: 'kiem' });
    await call('POST', `svc/sc/${a.no}/step`, { i: 0, a: 'ngoai', to: 'Hãng DV18 ' + T, how: 'tay', xeAmt: 0, xeBy: 'ch', bao: 'Gọi điện', nhen: plus(5) });
    const b = await call('POST', 'svc/sc', { name: 'Chị Mai DV18 ' + W, phone: `0915 ${T.slice(-3)} ${s3}`, hen: plus(10), items: [{ name: 'Máy mài DV18 ' + T, kind: 'sc', tt: 'Cũ', loi: 'không chạy' }] });

    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    await pg.evaluate(() => { try { localStorage.removeItem('spos.snooze.v1'); } catch { /* */ } });

    s = 'W1';
    await rem();
    const row = pg.locator(`[data-rid^="g${a.no}|"]`);
    ok(await row.count() === 1 && !(await pg.locator(`[data-rid="ng${a.no}-1"], [data-rid="nk${a.no}-2"]`).count()), `${W}: W1 phiếu ${a.no} (2 việc) gộp một dòng, không còn dòng riêng từng món`);
    const head = (await row.innerText()).replace(/\s+/g, ' ');
    const n = await row.getByTestId('rem-sub').count() || await row.locator('[data-testid=rem-subs] li').count();
    ok(/\+\d/.test(await row.getByTestId('rem-more').innerText()) && /\d việc/.test(head) && n >= 2, `${W}: W1 thẻ "+N", "N việc", ${n} việc con`);
    ok(/Món 1/.test(head) && /Món 2/.test(head), `${W}: W1 việc con ghi "Món 1" / "Món 2"`);
    ok(await pg.locator(`[data-rid="nk${b.no}-1"]`).count() === 1, `${W}: W1 phiếu ${b.no} chỉ 1 việc giữ dòng cũ`);
    const go = await row.getByTestId('rem-go').boundingBox();
    ok(W >= 640 || go.height >= 44, `${W}: W3 nút chính cao ${Math.round(go.height)}px`);
    ok(!(await wide()), `${W}: danh sách không tràn ngang`);
    await shot('list');

    s = 'W2';
    if (!(await row.getByTestId('rem-sub').count())) { await row.locator('[data-testid=rem-code]').click(); await w(300); }
    const subs = row.getByTestId('rem-sub');
    ok(await subs.count() >= 2 && await row.locator(`[data-sid="nk${a.no}-2"] [data-testid=rem-sgo]`).count() === 1, `${W}: W2 chi tiết: ${await subs.count()} việc, mỗi việc một nút`);
    ok(!(await wide()), `${W}: chi tiết không tràn ngang`);
    await shot('det');
    await row.locator(`[data-sid="nk${a.no}-2"] [data-testid=rem-sgo]`).click(); await w(1500);
    ok(/dich-vu\?sc=/.test(await pg.evaluate(() => location.hash)) && (await pg.evaluate(() => location.hash)).includes(a.no), `${W}: W2 nút việc con mở đúng phiếu ${a.no}`);

    if (W === 1280) {
      s = 'Để sau';
      await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await rem();
      const r2 = pg.locator(`[data-rid^="g${a.no}|"]`);
      await r2.locator('[data-testid=rem-code]').click(); await w(200);
      await pg.getByTestId('rem-list').focus(); await kb.press('l'); await w(500);
      ok(!(await pg.locator(`[data-rid^="g${a.no}|"]`).count()), `${W}: L → Để sau cả phiếu ${a.no}`);
      await call('POST', `svc/sc/${a.no}/step`, { i: 1, a: 'kiem' }); /* món 2: Chưa kiểm → Kiểm tra → mất việc nk; còn việc khác */
      await call('POST', `svc/sc/${a.no}/step`, { i: 1, a: 'xong' }).catch(() => null);
      await esc(); await pg.evaluate(() => { location.hash = '#/'; }); await pg.reload(); await w(2000); await esc(); await rem();
      const back = await pg.locator(`[data-rid^="g${a.no}|"], [data-rid$="${a.no}-1"], [data-rid$="${a.no}-2"]`).count();
      ok(back >= 1, `${W}: phiếu đổi loại việc → hiện lại trước hạn (${back} dòng)`);
    }
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dv18-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `DV-18: ${fail} FAIL` : 'DV-18: tất cả đạt'); process.exit(fail ? 1 : 0);
