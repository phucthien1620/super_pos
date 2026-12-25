/* TOIUU-1 đợt 1 Mua hàng trên MÁY CHỦ THẬT ("duyệt cả 6 đợt và code thẳng" 2026-12-18). 1280 / 390 / 320. Tên, số là ví dụ.
   Tên hàng ở phiếu → hồ sơ hàng → nút "← PN…" về đúng phiếu · tên NCC → đúng hồ sơ NCC · danh sách trống có nút làm tiếp, Bỏ lọc ·
   đơn mua: nút phụ trong Thêm ▾, Huỷ đơn hỏi bằng hộp của app (Esc = không huỷ) · Trả nợ: chưa tick thì nút khoá + nói lý do, Ctrl+Enter lưu ·
   không còn hộp hỏi của trình duyệt · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, br = await chromium.launch(), errs = [], nat = [];
for (const W of [1280, 390, 320]) {
  const ph = W <= 760, ncc = `NCC MUA1 ${W} ${T}`, sid = (await call('POST', 'purchase/suppliers', { name: ncc, phone: '0283' + String(T + W).padStart(6, '0') })).id;
  const pn = (await call('POST', 'purchase/receipts', { uid: `mua1${W}${T}`, sid, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 2, price: 20000, dT: '%', dV: 0, upd: false }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' })).no;
  const po = (await call('POST', 'purchase/orders', { orders: [{ sid, lines: [{ pid: 'keo', vid: null, unit: 'thùng', qty: 2, price: 400000 }] }] })).nos[0];
  const poSt = async () => (await call('GET', 'purchase')).po.find((x) => x.no === po).st;
  const ctx = await br.newContext({ viewport: { width: W, height: ph ? 760 : 860 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t), id = (x) => pg.getByTestId(x), txt = (x) => id(x).first().innerText().catch(() => '');
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => { nat.push(W + ': ' + d.message()); void d.accept(); });
  const esc = async () => { for (let i = 0; i < 5 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('header, [data-modal]')].every((e) => e.scrollWidth <= e.clientWidth + 1));
  const at = async (h) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(500); await pg.evaluate((x) => { location.hash = x; }, h); await w(1600); await esc(); };
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/mua1-${W}-${n}.png` }).catch(() => {}) : null);
  let s = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();

    s = 'liên kết hàng';
    await at('#/mua-hang?no=' + pn); await shot('pn');
    await id('go-item').first().click(); await w(1800);
    ok(/^#\/hang-hoa/.test(await pg.evaluate(() => location.hash)) && await pg.locator('[data-testid=ed]').count() > 0, `${W}: bấm tên hàng ở phiếu → mở hồ sơ hàng`);
    ok(await id('go-back').filter({ visible: true }).isVisible() && await noX(), `${W}: hồ sơ hàng có nút về phiếu, đầu màn không tràn`); await shot('back');
    await id('go-back').filter({ visible: true }).click(); await w(1500);
    ok((await txt('pur-detail')).includes(pn), `${W}: nút về → đúng phiếu ${pn}`);
    ok(!(await id('go-back').filter({ visible: true }).count()), `${W}: về rồi thì nút tự mất`);

    s = 'liên kết NCC';
    await id('go-ncc').first().click(); await w(900);
    ok((await txt('sup-sum')).includes(ncc), `${W}: bấm tên NCC → đúng hồ sơ ${ncc}`); await shot('ncc');

    s = 'trống';
    await at('#/mua-hang?no=' + pn); if (ph) { await pg.getByRole('button', { name: 'Danh sách' }).first().click(); await w(300); }
    await pg.locator('input[aria-label=Tìm]:visible').first().fill('zzkhongco'); await w(400);
    ok(/zzkhongco/.test(await txt('pur-none')), `${W}: tìm không ra → nói rõ chữ đang tìm`); await shot('none');
    await id('pur-unf').click(); await w(500);
    ok(!(await id('pur-none').count()) && await pg.locator('[aria-label="Danh sách"]').getByText(pn).count() > 0, `${W}: Bỏ lọc → hiện lại phiếu`);

    s = 'đơn mua';
    await at('#/mua-hang?no=' + po); await shot('po');
    ok(await id('po-recv').isVisible() && !(await id('po-huy').count()), `${W}: đơn mua: nút chính Nhận hàng hiện ngay, Huỷ nằm trong Thêm`);
    await id('po-more').click(); await w(250); await shot('po-more'); await id('po-huy').click(); await w(400);
    ok(/Huỷ đơn mua/.test(await txt('sure-d')) && await noX(), `${W}: Huỷ đơn hỏi bằng hộp của app`); await shot('sure');
    await kb.press('Escape'); await w(500);
    ok(await poSt() !== 'Đã huỷ', `${W}: Esc → đơn không bị huỷ`);
    await id('po-more').click(); await w(250); await id('po-huy').click(); await w(300); await id('sure-y').click(); await w(1200);
    ok(await poSt() === 'Đã huỷ', `${W}: bấm Huỷ đơn mua → máy chủ ghi Đã huỷ`);

    s = 'trả nợ';
    await at('#/mua-hang?no=' + pn); await id('pn-pay').click(); await w(500);
    const box = pg.locator('[data-testid=pd-row]:visible input[type=checkbox]').first();
    await box.uncheck(); await w(200);
    ok(await id('pay-ok').isDisabled() && /Tick/.test(await txt('m-need')), `${W}: chưa tick phiếu → nút khoá, nói còn thiếu gì`); await shot('pay');
    await box.check(); await w(200); ok(await noX(), `${W}: hộp Trả nợ không tràn`);
    await kb.press('Control+Enter'); await w(1800);
    const r = (await call('GET', 'purchase')).rc.find((x) => x.no === pn);
    ok(r.paid === r.payable, `${W}: Ctrl+Enter lưu, trả đủ phiếu (${r.paid}/${r.payable})`); await esc();

    s = 'cần mua';
    await at('#/mua-hang?need=1'); await shot('need'); ok(await noX(), `${W}: Cần mua không tràn`);
  } catch (e) { ok(false, `${W} ${s}: lỗi ${e.message.split('\n').slice(0, 3).join(' ')}`); await shot('loi'); }
  await ctx.close();
}
ok(!nat.length, 'không còn hộp hỏi của trình duyệt ' + nat.join(' | '));
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `mua1-real: ${fail} FAIL` : 'mua1-real: ALL PASS');
process.exit(fail ? 1 : 0);
