/* GN-9 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-07, gn-9.html W1–W4), 1280 / 390 (Chủ) · 320 (nhân viên Lan). Tên, số tiền là ví dụ.
   Quét phiếu giao ở ô tìm POS → hộp "Người giao về · Lan" · mặc định giao đủ thu đủ · Khác → Khách CK · phiếu Chờ giao = ghi bù · quét trùng không thêm ·
   phiếu đã xong báo · thu thiếu thiếu lý do báo · phiếu chưa quét hiện ở cảnh báo · ô trống + Enter = một lần ghi + một phiếu thu chỉ phiếu đã quét
   (phiếu chưa quét vẫn Đang giao) · nhân viên: không CK, không nộp → Chờ nộp · ô tìm Giao nhận quét cũng mở hộp · phiếu giao in có mã vạch · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const lan = (await call('GET', 'sales/ships?days=1')).drivers.find((d) => d.kind === 'nv' && d.name === 'Lan');
const ship = async (no) => (await call('GET', 'sales/ships?no=' + no));
const br = await chromium.launch(), errs = [];
for (const [W, who] of [[1280, 'Chủ'], [390, 'Chủ'], [320, 'Lan']]) {
  const T = W + '' + (Date.now() % 10000), mgr = who === 'Chủ';
  const mk = async (k) => (await call('POST', 'sales/invoices', { uid: 'g9' + k + T, cid: 'walk', walk: { name: 'Khách ' + k + T, phone: '0909' + T.slice(-6).padStart(6, '0') }, group: 'Lẻ',
    lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { cod: 24000 }, discount: { type: 'vnd', val: 0 },
    delivery: { on: true, name: 'Khách ' + k + T, phone: '0909 ' + T, addr: k + T + ' Lê Lợi', zone: '', note: '', fee: 0, feeBy: 'Khách', cod: true, when: '' } })).ship;
  const [A, B, C, D, E] = [await mk('A'), await mk('B'), await mk('C'), await mk('D'), await mk('E')];
  for (const x of [A, B, C, E]) await call('POST', 'sales/ships', { no: x, do: 'start', drv: lan.id });
  await call('POST', 'sales/ships', { no: E, do: 'done', got: 24000, nop: { acc: 'tm', how: 'du' } });
  const ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const wide = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const scanVe = async (no) => { await pg.fill('#ve-q', no.replace(/^PG0*/, 'pg')); await pg.press('#ve-q', 'Enter'); await w(900); };
  const row = (no) => pg.locator(`[data-ve="${no}"]`);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    await pg.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('spos.ve.')) localStorage.removeItem(k); });

    s = 'quét ở POS';
    await pg.fill('#q', A); await pg.press('#q', 'Enter'); await pg.waitForSelector('[data-testid=ve]', { timeout: 15000 }); await w(1200);
    ok(/Người giao về · Lan/.test(await pg.locator('[data-modal]').innerText()) && /Giao đủ · thu đủ/.test(await row(A).innerText()), `${W}: quét ${A} ở ô tìm POS → hộp "Người giao về · Lan", dòng mặc định giao đủ · thu đủ`);
    ok(await pg.evaluate(() => document.activeElement?.id) === 've-q', `${W}: con trỏ ở ô quét kế tiếp`);
    await scanVe(B); await scanVe(D); await scanVe(A);
    ok(await pg.locator('[data-ve]').count() === 3 && await row(D).getByTestId('ve-bu').count() === 1, `${W}: quét thêm B + D (Chờ giao → tag ghi bù), quét trùng A không thêm`);
    await scanVe(E);
    ok(/đã xong/.test(await pg.getByTestId('ve-note').innerText().catch(() => '')) && await pg.locator('[data-ve]').count() === 3, `${W}: quét phiếu đã xong → báo, không thêm`);
    ok((await pg.getByTestId('ve-left').innerText()).includes(C), `${W}: cảnh báo Lan còn giữ phiếu chưa quét ${C}`);
    ok((await pg.getByTestId('ve-sum').innerText()) === '72.000đ', `${W}: tiền mặt phải nộp 3 × 24.000 = ${await pg.getByTestId('ve-sum').innerText()}`);

    s = 'Khác';
    await row(B).getByTestId('ve-khac').click(); await w(300);
    if (W < 500) { const hs = await row(B).locator('button').evaluateAll((a) => a.filter((x) => x.offsetParent).map((x) => Math.round(x.getBoundingClientRect().height))); ok(hs.every((h) => h >= 44), `${W}: nút trong dòng ≥ 44px (${hs})`); }
    if (mgr) {
      await row(B).locator('[data-how=ck]').click(); await w(300);
      ok((await pg.getByTestId('ve-sum').innerText()) === '48.000đ' && /Khách chuyển khoản/.test(await row(B).innerText()), `${W}: B khách chuyển khoản 24.000 → tiền mặt còn 48.000`);
      await row(A).getByTestId('ve-khac').click(); await w(200); await row(A).locator('[data-how=thieu]').click(); await w(200);
      await pg.focus('#ve-q'); await kb.press('Enter'); await w(600);
      ok(/A?.*lý do/i.test(await pg.getByTestId('ve-err').innerText().catch(() => '')) && (await ship(A)).st === 'dang', `${W}: thu thiếu chưa ghi lý do → báo, chưa ghi gì`);
      await row(A).locator('[data-how=du]').click(); await w(200);
    } else ok(await row(B).locator('[data-how=ck]').isDisabled(), `${W}: nhân viên không ghi Khách chuyển khoản (Chủ / Người nhà xác nhận)`);
    ok(!(await wide()), `${W}: không tràn ngang`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gn9-${W}.png`, fullPage: true });
    const okTxt = await pg.getByTestId('ve-ok').innerText();
    ok(mgr ? /GHI ĐÃ GIAO \+ NỘP 48\.000đ/.test(okTxt) : /^GHI ĐÃ GIAO/.test(okTxt) && !/NỘP/.test(okTxt), `${W}: nút chính "${okTxt.split('\n')[0]}"`);
    if (!mgr) { await row(B).locator('[data-how=du]').click(); await w(200); }

    s = 'ghi';
    await pg.focus('#ve-q'); await kb.press('Enter'); await pg.waitForSelector('[data-testid=ve]', { state: 'detached', timeout: 15000 }); await w(800);
    const [a, b, c, d] = [await ship(A), await ship(B), await ship(C), await ship(D)];
    if (mgr) ok(a.st === 'xong' && b.st === 'xong' && d.st === 'xong' && a.nop && a.nop === d.nop && c.st === 'dang' && b.ck === 24000, `${W}: một lần ghi: A, B (CK), D xong · A + D chung phiếu thu ${a.nop} · C chưa quét vẫn Đang giao`);
    else ok(a.st === 'nop' && b.st === 'nop' && d.st === 'nop' && c.st === 'dang', `${W}: nhân viên ghi đã giao → A, B, D Chờ nộp tiền (không nộp), C vẫn Đang giao`);
    ok(d.log.some((x) => x.do === 'start' && x.bu === 1), `${W}: D ghi bù (nhật ký "bu")`);

    if (W === 1280) {
      s = 'ô tìm Giao nhận';
      await pg.evaluate(() => { location.hash = '#/giao-nhan'; }); await pg.waitForSelector('#gn-q'); await w(1500);
      await pg.fill('#gn-q', C); await pg.press('#gn-q', 'Enter'); await pg.waitForSelector('[data-testid=ve]', { timeout: 15000 }); await w(800);
      ok(await row(C).count() === 1, `${W}: quét ${C} ở ô tìm Giao nhận → cùng hộp Người giao về`);
      await esc(); await pg.fill('#gn-q', ''); await w(300);
      s = 'in phiếu giao';
      await pg.click('[data-tab=dang]').catch(() => {}); await pg.click(`[data-pg="${C}"]`); await w(500);
      await pg.getByTestId('pg-more').click(); await w(200); await pg.click('#pg-prt'); await w(800);
      ok(await pg.locator('[data-testid=prt-bar] svg rect').count() > 10 && /quét ở POS/.test(await pg.getByTestId('prt-bar').innerText()), `${W}: phiếu giao in có mã vạch số PG`);
      await esc();
    }
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gn9-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `GN-9: ${fail} FAIL` : 'GN-9: tất cả đạt'); process.exit(fail ? 1 : 0);
