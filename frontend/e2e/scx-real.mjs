/* SCX-1 trên MÁY CHỦ THẬT ("đồng ý SCX-1" 2026-11-24, wireframe scx-1.html): nhắc kiểm tra ngay khi tiếp nhận (Việc cần làm, vàng quá hạn / đỏ qua ngày) ·
   giao thợ lúc tiếp nhận / trên thẻ món · 5 chip theo việc + Khác ▾ · Sắp xếp ▾ mặc định Cần làm trước · dòng danh sách có thời gian chờ ·
   nút chính ngay dưới dải bước, bước chưa tới không hiện · điện thoại 2 màn. 1280 / 390 / 320. Đồng hồ trình duyệt đẩy tới 5 giờ để món quá hạn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const lan = (await call('GET', 'sales/partners')).users.find((u) => u.name === 'Lan');
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1280, 860], [390, 844], [320, 640]]) {
  const ph = (n) => `0917 ${String(T).slice(-3)} ${String(W).slice(-2)}${n}`;
  const a = await call('POST', 'svc/sc', { name: `Anh SCX${W} ${T}`, phone: ph(1), kt: lan.id, items: [{ name: 'Máy khoan SCX', kind: 'sc', tt: 'Không chạy' }, { name: 'Máy mài SCX', kind: 'sc', tt: 'Kêu' }] });
  const b = await call('POST', 'svc/sc', { name: `Chị SCX${W} ${T}`, phone: ph(2), items: [{ name: 'Máy bơm SCX', kind: 'sc', tt: 'Yếu', loi: 'yếu nước' }] });
  ok(a.items.every((x) => x.who === lan.id), `${W}: tiếp nhận kèm thợ kiểm tra → máy chủ ghi người làm`);
  const ctx = await br.newContext({ viewport: { width: W, height: H }, ...(W < 1000 ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  await pg.clock.install({ time: Date.now() + 5 * 36e5 }); /* 5 giờ sau tiếp nhận (hạn 4 giờ) */
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  let st = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    st = 'Việc cần làm';
    await kb.press('Alt+j'); await w(800);
    const rk = pg.locator(`[data-rid="nk${b.no}-1"], [data-rid^="g${b.no}|"]`);
    ok(await rk.count() === 1 && /chưa ai nhận/.test(await rk.innerText()) && /Quá hạn kiểm tra|Chờ kiểm/.test(await rk.innerText()), `${W}: C1 món mới tiếp nhận vào Việc cần làm ngay, quá hạn có nhãn, "chưa ai nhận"`);
    ok(/thợ Lan/.test(await pg.locator(`[data-rid="nk${a.no}-1"], [data-rid^="g${a.no}|"]`).innerText()), `${W}: C1 món đã giao thợ ghi "thợ Lan"`);
    await esc();
    st = 'danh sách';
    await pg.evaluate(() => { location.hash = '#/dich-vu'; }); await w(1500); await esc();
    await pg.fill('#sc-q', `SCX${W} ${T}`); await w(1200);
    const chips = pg.getByTestId('sc-chips');
    ok(await chips.locator('[role=tab]').count() === 6 /* DV-16 D4 thêm "Ở ngoài" */ && /Cần kiểm tra\s+3/.test(await chips.innerText()) && await chips.getByTestId('sc-late').isVisible(), `${W}: C2 6 chip, "Cần kiểm tra 3" có nhãn quá hạn`);
    ok(/Cần làm trước/.test(await pg.getByTestId('sc-so').innerText()), `${W}: C2 sắp xếp mặc định "Cần làm trước"`);
    const row = pg.locator(`[data-sc="${b.no}"]`);
    ok(/\d+ cần kiểm tra · \d+ (giờ|ngày)/.test(await row.getByTestId('sc-nx').innerText()) /* DV-16 D3 ghi số món */ && /warn|bad/.test(await row.getByTestId('sc-nx').getAttribute('class')) && /chưa giao thợ/.test(await row.innerText()), `${W}: C3 dòng: việc kế tiếp + thời gian chờ (vàng / đỏ), "chưa giao thợ"`);
    ok(/thợ Lan/.test(await pg.locator(`[data-sc="${a.no}"]`).innerText()), `${W}: C3 dòng phiếu đã giao: "thợ Lan"`);
    await pg.getByTestId('sc-gx').click(); await w(300);
    ok(await pg.locator('[role=menu] [data-g]').count() >= 8 /* DV-16: Chờ gửi / Trên xe / Ở NCC / Đang về sang hàng con "Ở ngoài" */, `${W}: C2 Khác ▾ có các trạng thái chi tiết`);
    await kb.press('Escape'); await w(200);
    if (W >= 1024) { await pg.focus('[data-g=all]'); await kb.press('ArrowRight'); await w(200); ok(await pg.evaluate(() => document.activeElement?.dataset.g === 'nhan'), `${W}: C2 ← → đổi chip, focus theo`); }
    st = 'màn hai';
    const det = pg.getByTestId('sc-det');
    if (W < 1024) ok(!(await det.isVisible()), `${W}: C5 điện thoại: chưa chọn phiếu thì chỉ thấy danh sách`);
    await row.click(); await w(800);
    if (W < 1024) ok(await det.isVisible() && !(await row.isVisible()) && await pg.getByTestId('sc-back').isVisible(), `${W}: C5 điện thoại: chi tiết là màn riêng, có "‹ Danh sách"`);
    const card = pg.locator(`[data-it="${b.no}-1"]`);
    ok(['y', 'r'].includes(await card.getByTestId('it-age').getAttribute('data-lv')), `${W}: C1 thẻ món nhãn "chờ kiểm" vàng / đỏ`);
    const yA = (await card.getByTestId('it-acts').boundingBox()).y, yB = (await card.locator('[data-blk]').first().boundingBox()).y;
    ok(yA < yB && await card.locator('[data-blk]').count() === 1 && /yếu nước/.test(await card.getByTestId('it-loi').innerText()), `${W}: C4 nút chính ngay dưới dải bước, bước chưa tới không hiện`);
    if (W < 1024) ok(await card.getByTestId('it-acts').evaluate((e) => getComputedStyle(e).position === 'sticky'), `${W}: C5 thanh nút món dính đáy`);
    st = 'giao thợ';
    await card.getByTestId('giao-0').click(); await w(300);
    await pg.locator('[role=menu] [data-testid=giao-u]', { hasText: 'Lan' }).click(); await w(1200);
    ok(/Thợ: Lan/.test(await card.getByTestId('giao-0').innerText()) && (await call('GET', 'svc/sc?q=' + b.no))[0].items[0].who === lan.id, `${W}: C1 Giao thợ ▾ → máy chủ ghi, nút đổi "Thợ: Lan"`);
    await card.locator('[data-go=kiem]').click(); await w(1000);
    ok(/đang kiểm/.test(await card.getByTestId('it-age').innerText()) && await card.locator('[data-blk=nhan] summary').isVisible(), `${W}: C4 qua bước Kiểm tra: Tiếp nhận thu 1 dòng (Mở ▸)`);
    st = 'In ▾';
    await pg.getByTestId('sc-in').click(); await w(200);
    ok(await pg.getByTestId('sc-in-tn').isVisible() && await pg.getByTestId('sc-tem').isVisible(), `${W}: C5 In ▾ gộp phiếu tiếp nhận + tem`);
    await kb.press('Escape'); await w(200);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
    if (W < 1024) { await pg.getByTestId('sc-back').click(); await w(500); ok(await row.isVisible(), `${W}: ‹ Danh sách về danh sách`); }
    st = 'tiếp nhận';
    await pg.click('#sc-new'); await w(600);
    ok(await pg.locator('#sn-kt option').count() >= 3, `${W}: C1 hộp Tiếp nhận có ô "Thợ kiểm tra (không bắt buộc)"`);
    await esc();
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/scx-err-${W}.png` }).catch(() => {}); }
  if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/scx-${W}.png`, fullPage: true }).catch(() => {});
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'scx-real: ALL PASS');
process.exit(fail ? 1 : 0);
