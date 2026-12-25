/* POS-4 trên MÁY CHỦ THẬT ("đồng ý POS-4C1…C2", wireframe pos-4.html · t120): ô hàng lưới POS — ghi chú khách cho hàng và tên lóng
   mỗi thứ một dòng riêng dưới tên (ghi chú trên, cảnh báo có nhãn "Lưu ý"), dài cắt …, đủ chữ ở title · không có thì không thêm dòng
   · dòng mã · thông số vẫn một dòng · Enter trên ô vẫn thêm hàng · 1440 + 390 không tràn. Hàng / khách là ví dụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, A = 'p4a' + T, B = 'p4b' + T, LONG = 'ống dẻo nhôm phi hai mốt loại cuộn dài dùng cho máy lạnh và bình nóng lạnh ' + T;
const P = (id, name, alias) => ({ id, code: id.toUpperCase(), name, alias, spec: 'thử POS-4', brand: '', cat: 'dn-van', base: 15000, floor: 0, costFix: 9000, gp: {}, warranty: 'Không',
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
await call('POST', 'catalog/products', P(A, 'Hàng ghi chú P4 ' + T, LONG));
await call('POST', 'catalog/products', P(B, 'Hàng trơn P4 ' + T, ''));
await call('POST', 'sales/customers', { name: 'Khách P4 ' + T, phone: '0977' + String(T).padStart(6, '0'),
  notes: [{ pid: A, level: 'warn', text: 'Công trình nhà ông Bảy — ghi bill riêng, cuối tháng chốt nợ một lần, không giao buổi trưa', by: 'Chủ' }] });

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const ta = () => pg.locator(`[data-pid="${A}"]`).first(), tb = () => pg.locator(`[data-pid="${B}"]`).first();
  const one = (t, s) => t.locator(s).evaluate((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size <= 1 && e.getBoundingClientRect().height <= 21); /* POS-7: dòng ghi chú cao 20px (2026-11-20: 16px cắt dấu chồng Ổ Ắ Ữ) */
  try {
    await pg.goto(BASE + '#/'); await w(1200);
    await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
    await pg.waitForSelector('[data-pid]'); await w(500); await esc();
    await pg.getByTestId('dsp').click(); await w(); await pg.getByTestId('dsp-al').check(); await pg.getByTestId('dsp-nt').check(); await w(); await kb.press('Escape'); await w();
    await pg.locator('#q').focus(); await kb.press('F4'); await w(); await pg.getByLabel('Tìm khách').fill('Khách P4 ' + T); await w(600);
    await pg.click(`text=Khách P4 ${T}`); await w(600); await esc();
    if (W < 1024) await pg.locator('[aria-label="Thu giỏ"]').first().click().catch(() => {});
    await pg.fill('#q', 'P4 ' + T); await w(700);

    const nt = ta().getByTestId('t-nt'), al = ta().getByTestId('t-al'), y = (l) => l.evaluate((e) => e.getBoundingClientRect().top);
    ok(await nt.count() === 1 && await al.count() === 1, `${W}: ô có ghi chú khách + tên lóng: mỗi thứ một dòng riêng`);
    ok(await y(nt) < await y(al) && await y(al) < await y(ta().locator('.num').first()), `${W}: thứ tự: ghi chú → tên lóng → mã · thông số`);
    ok(/^Lưu ý/.test(await nt.innerText()) && await nt.evaluate((e) => getComputedStyle(e).fontWeight >= 600), `${W}: ghi chú cảnh báo: nhãn "Lưu ý", chữ đậm`);
    /* POS-7 ("đồng ý POS-7C1"): mảnh giấy dán — biểu tượng + nền + vạch trái 3px; Lưu ý: vạch + chữ đỏ */
    ok(await nt.locator('svg').count() === 1 && await nt.evaluate((e) => { const c = getComputedStyle(e); return c.backgroundColor !== 'rgba(0, 0, 0, 0)' && parseFloat(c.borderLeftWidth) >= 3 && c.borderLeftColor === c.color && e.dataset.lv === 'warn'; }),
      `${W}: POS-7: ghi chú có biểu tượng + nền + vạch trái 3px, Lưu ý vạch đỏ cùng màu chữ`);
    if (process.env.SHOT) await ta().screenshot({ path: `${process.env.SHOT}/pos7-${W}.png` });
    ok(await one(ta(), '[data-testid=t-nt]') && await one(ta(), '[data-testid=t-al]'), `${W}: mỗi dòng một dòng (≤ 21px), không xuống hàng`);
    ok(await nt.locator('.truncate').evaluate((e) => e.scrollWidth > e.clientWidth) && /không giao buổi trưa/.test(await nt.getAttribute('title')) && /bình nóng lạnh/.test(await al.getAttribute('title')), `${W}: chữ dài cắt …, title có đủ chữ`);
    ok(/gọi là:/.test(await al.innerText()), `${W}: dòng tên lóng "gọi là: …"`);
    ok(!(await tb().locator('[data-testid=t-nt], [data-testid=t-al]').count()), `${W}: hàng không có ghi chú / tên lóng: không thêm dòng`);
    const hA = await ta().evaluate((e) => e.offsetHeight), hB = await tb().evaluate((e) => e.offsetHeight);
    ok(hA >= hB, `${W}: ô có thêm dòng cao ${hA}px ≥ ô trơn ${hB}px (cùng hàng ngang giãn theo ô cao nhất)`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-pid]')].every((e) => e.scrollWidth <= e.clientWidth + 1)), `${W}: không tràn`);
    await pg.getByTestId('dsp').click(); await w(); await pg.getByTestId('dsp-al').uncheck(); await w(); await kb.press('Escape'); await w();
    ok(!(await ta().getByTestId('t-al').count()) && await ta().getByTestId('t-nt').count() === 1, `${W}: tắt tên phụ: hết dòng tên lóng, ghi chú còn`);
    await ta().focus(); await kb.press('Enter'); await w(600);
    ok(/Hàng ghi chú P4/.test(await pg.locator('[role=status], [data-testid=toast-err]').allTextContents().then((x) => x.join(' ')).catch(() => '')) || await pg.locator('[data-testid=line]').count() >= 1, `${W}: Enter trên ô vẫn thêm hàng vào giỏ`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
