/* UD-1 đợt 2 trên MÁY CHỦ THẬT (ud-1.html mục 4b–4d): phiếu mua hàng. Hàng riêng UDK (24.000, vốn 17.300).
   Chương trình 100% lãi, mốc 200.000 → phiếu tới 30.000 (đơn dùng ≥ 2 × giá trị). 1280: 10 cái → giỏ "Hoàn tất: tặng phiếu 30.000" · Thanh toán tick Tặng phiếu
   · lưu → hộp HĐ có "Phiếu mua hàng" · quét mã PMH ở ô tìm (đơn 3 cái = 72.000) → Thanh toán mở, phiếu −30.000, cần thu 42.000 · lưu → phiếu đã dùng
   · quét lại → báo "đã dùng" · Sổ chứng từ có dòng phiếu. 390 / 320: ô phiếu trong Thanh toán + cài đặt phiếu không tràn, nút ≥ 44px. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), T = Date.now() % 100000, PID = 'udp' + T;
const ud0 = (await call('GET', 'catalog')).ud;
await call('POST', 'catalog/products', { id: PID, code: 'UDP-' + T, name: 'Keo phiếu ' + T, cat: 'dn-van', alias: '', spec: '', brand: '', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, base: 24000, costFix: 17300 });
await call('POST', 'inventory/adjust', { why: 'e2e UD-2', lines: [{ pid: PID, v: 100 }] });
await call('PUT', 'catalog/settings/ud', [{ id: 'p' + T, n: 'Phiếu E2E', on: true, y: 100, tiers: [{ at: 200000, giao: 0, phieu: 30000 }], sc: { all: true }, ph: { days: 30, minx: 2, from: 10000, day1: true } }]);
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const txt = async (sel) => ((await pg.locator(sel).first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ');
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const cart = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').evaluate((e) => e.click()); await w(); } };
  const add = async (n) => {
    if (ph && await pg.getByLabel('Thu giỏ').count() && await pg.getByLabel('Thu giỏ').first().isVisible()) { await pg.getByLabel('Thu giỏ').first().click(); await w(300); }
    await pg.fill('#q', 'UDP-' + T); await kb.press('Enter'); await w(800); await cart();
    const q = pg.locator('[data-testid=line] input[aria-label^="SL"], [data-testid=line] input[aria-label*="Số lượng"]').first();
    await q.click(); await kb.press('Control+a'); await kb.type(String(n), { delay: 30 }); await kb.press('Tab'); await w(1200);
  };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();

    s = 'cài đặt phiếu';
    await pg.evaluate(() => { location.hash = '#/cai-dat?m=ud'; }); await pg.waitForSelector('[data-testid=ud-ph]'); await w(400);
    ok(/Phiếu 30\.000/.test(await txt('[data-testid=ud-try]')), `${W}: Thử nhanh → "${await txt('[data-testid=ud-try]')}"`);
    ok(!(await lay()), `${W}: cài đặt phiếu không tràn`);

    s = 'phát phiếu';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1000); await esc();
    await add(10);
    ok(/tặng phiếu 30\.000 \(Phiếu E2E\)/.test(await txt('[data-testid=c-udph]')), `${W}: giỏ "${await txt('[data-testid=c-udph]')}"`);
    await pg.evaluate(() => document.activeElement?.blur()); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(400);
    ok(await pg.locator('#vc-gift').isChecked() && /Tặng phiếu 30\.000/.test(await txt('[data-testid=vc-gift]')), `${W}: Thanh toán "${await txt('[data-testid=vc-gift]')}"`);
    ok(!(await lay()), `${W}: Thanh toán có ô phiếu không tràn`);
    if (ph) { const h = (await pg.locator('#vc-ok').boundingBox())?.height ?? 0; ok(h >= 43, `${W}: nút Áp dụng cao ${Math.round(h)}px`); }
    await kb.press('Control+Enter'); await w(1800);
    ok(/Phiếu mua hàng/.test(await txt('[data-testid=rcp-docs]')), `${W}: hộp HĐ có "Phiếu mua hàng" để in tờ riêng`);
    await esc();
    const vc = (await call('GET', 'sales/vouchers')).vouchers[0];
    ok(vc?.v === 30000 && vc.min === 60000 && vc.st === 'con', `${W}: máy chủ phát ${vc?.code} ${vc?.v} (đơn từ ${vc?.min})`);

    s = 'dùng phiếu';
    await add(3);
    await pg.fill('#q', vc.code); await kb.press('Enter'); await pg.waitForSelector('[data-testid=vc-on]', { timeout: 8000 }); await w(400);
    ok(/−30\.000/.test(await txt('[data-testid=vc-on]')) && /42\.000/.test(await txt('[data-testid=pay-need]')), `${W}: quét ${vc.code} → Thanh toán "${await txt('[data-testid=vc-on]')}", cần thu ${await txt('[data-testid=pay-need]')}`);
    await kb.press('Control+Enter'); await w(1800); await esc();
    const v2 = (await call('GET', 'sales/vouchers?code=' + vc.code));
    ok(v2.st === 'dung' && !!v2.used, `${W}: phiếu ${vc.code} đã dùng ở ${v2.used}`);
    await add(3); await pg.fill('#q', vc.code); await kb.press('Enter'); await w(1200);
    ok(/đã dùng ở HĐ/.test(await toast()), `${W}: quét lại → "${(await toast()).slice(0, 80)}"`);
    await esc();
    const bk = (await call('GET', 'books?types=pmh')).rows.find((x) => x.no === vc.code);
    ok(/Đã dùng/.test(bk?.st ?? ''), `${W}: Sổ chứng từ: ${bk?.no} ${bk?.st}`);
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); }
  await ctx.close();
}
await call('PUT', 'catalog/settings/ud', ud0 ?? []);
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'UD-1 đợt 2: tất cả đạt');
process.exit(fail ? 1 : 0);
