/* HH-1, HH-2, HH-4 trên MÁY CHỦ THẬT ("đồng ý HH-C124", wireframe hh-124.html): cột Kích thước ở bảng loại (nhóm có khuôn: hiện sẵn,
   thiếu số theo khuôn báo dưới ô, lưu về máy chủ) · tên gọi khác "(DN15)" ở hộp chọn loại + giỏ, bill in không có · Hiển thị ▾ Tên phụ + Ghi chú khách
   (mặc định tắt, nhớ theo quầy), ô không cao thêm, một dòng · chống tràn 1440 + 390. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, cat0 = await call('GET', 'catalog'), P = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const defs0 = cat0.attrDefs, cats0 = cat0.cats;
/* khuôn kích thước cho nhóm Ống nhựa · tên gọi khác Ø21 = DN15 · tên phụ Keo · khách có ghi chú cho Keo */
const withSz = (cs) => cs.map((c) => ({ ...c, ...(c.id === 'dn-ong' ? { cfg: { ...(c.cfg ?? {}), sz: { k: ['Dài', 'Rộng', 'Cao'], need: 3, u: 'cm' } } } : {}), ...(c.children ? { children: withSz(c.children) } : {}) }));
await call('PUT', 'catalog/cats', withSz(cats0));
await call('PUT', 'catalog/settings/attrDefs', defs0.map((d) => (d.key === 'phi' ? { ...d, alias: { ...(d.alias ?? {}), 21: 'DN15' } } : d)));
const keo = await P('keo');
await call('PUT', 'catalog/products/keo', { ...keo, alias: 'Keo xanh ống nước lạnh loại lớn dùng cho công trình' });
const cust = await call('POST', 'sales/customers', { name: 'Khách ghi chú ' + T, phone: '0966' + String(T).padStart(6, '0'), notes: [{ pid: 'keo', level: 'warn', text: 'Lấy lon mới, không lấy lon móp méo, hộp nắp còn niêm phong', by: 'Chủ' }] });
const br = bang(await chromium.launch()), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await edPg(ctx), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = (sel) => pg.evaluate((s) => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(s)].every((e) => e.scrollWidth <= e.clientWidth + 1), sel);
  const oneLine = (sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent).every((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size <= 1), sel);
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    /* 1 · HH-1 */
    if (W === 1440) {
      await pg.fill('#q', (await P('ong')).no); /* Mã số: bộ chạy trước có thể thêm hàng tên giống */ await w(); await pg.press('#q', 'Enter'); await w(800);
      await pg.click('#vt-n'); await w(); /* HHV-1: Kích thước ở thẻ Nhận diện */
      const i = await pg.evaluate(() => +(document.querySelector('[data-testid=v-t] tr[data-k="21"] [id^=ex-]')?.id.split('-')[1] ?? -1));
      ok(i >= 0 && await pg.locator('#c-sz-' + i).isVisible(), 'bảng loại thẻ Nhận diện có cột Kích thước');
      await pg.fill('#c-sz-' + i, '30x20'); await pg.press('#c-sz-' + i, 'Tab'); await w();
      ok(/thiếu/i.test(await pg.locator(`[data-testid="c-sz-${i}-h"]`).innerText().catch(() => '')), 'gõ 30x20 (thiếu Cao) → báo ngay dưới ô');
      await pg.fill('#c-sz-' + i, '30x20x12'); await pg.press('#c-sz-' + i, 'Tab'); await w();
      ok(!(await pg.locator(`[data-testid="c-sz-${i}-h"]`).count()), 'đủ 3 số → hết báo, ô không cao thêm dòng gợi ý');
      ok(await noX('[data-testid=v-t]') && await oneLine('[data-testid=v-t] .whitespace-nowrap'), 'bảng loại có cột Kích thước không tràn');
      await kb.press('Control+Enter'); await w(1800);
      ok(JSON.stringify((await P('ong')).variants.ov?.['21']?.sz) === '[30,20,12]', 'máy chủ lưu kích thước riêng loại Ø21 = 30x20x12');
    }
    /* 2 · HH-2 */
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    await pg.fill('[aria-label="Tìm hàng"]', 'ong pvc'); await w(600);
    await pg.locator('[data-pid="ong"]').first().click({ position: { x: 30, y: 14 } }); /* bấm phần tên, giữa ô có chip loại nhanh */ await w(600);
    ok(/\(DN15\)/.test(await pg.locator('[data-modal]').innerText()), `${W}: hộp chọn loại hiện "Ø21 (DN15)"`);
    ok(await oneLine('[data-modal] [data-testid=al]'), `${W}: "(DN15)" không ngắt dòng`);
    await pg.locator('[data-modal] input[data-vid="21"]').first().fill('1'); await w(); await kb.press('Control+Enter'); await w(600); await esc();
    if (W < 1024) { await pg.getByRole('button', { name: 'Xem giỏ' }).first().click(); await w(); }
    ok(/\(DN15\)/.test(await pg.locator('[data-testid=line] [data-testid=al]').first().innerText().catch(() => '')), `${W}: dòng giỏ có "(DN15)"`);
    ok(await noX('#cart-lines') && await oneLine('[data-testid=ln-name] [data-testid=al]'), `${W}: dòng giỏ không tràn`);
    await kb.press('Alt+P'); await w(800);
    const prt = await pg.locator('.prt').first().innerText().catch(() => '');
    ok(/Ø21/.test(prt) && !/DN15/.test(prt), `${W}: bill tạm in "Ø21", không có tên gọi khác`);
    await esc();
    /* 3 · HH-4 */
    await pg.locator('#q').focus().catch(() => {}); await kb.press('F4'); await w(); await pg.getByLabel('Tìm khách').fill('Khách ghi chú ' + T); await w(600);
    await pg.click(`text=Khách ghi chú ${T}`); await w(600); await esc();
    if (W < 1024) await pg.locator('[aria-label="Thu giỏ"]').first().click().catch(() => {});
    await pg.fill('[aria-label="Tìm hàng"]', 'keo dan'); await w(600);
    /* POS-20: kiểu ô Thu ngân / Chủ đã bật sẵn ghi chú (Chủ thêm tên phụ) → tắt tay cả hai rồi mới đo */
    await pg.getByTestId('dsp').click(); await w(); await pg.getByTestId('dsp-al').uncheck(); await pg.getByTestId('dsp-nt').uncheck(); await w(); await kb.press('Escape'); await w();
    const tile = pg.locator('[data-pid="keo"]').first(), h0 = await tile.evaluate((e) => e.offsetHeight);
    ok(!(await tile.locator('[data-testid=t-al], [data-testid=t-nt]').count()), `${W}: tắt cả hai: ô chưa có tên phụ / ghi chú`);
    await pg.getByTestId('dsp').click(); await w(); await pg.getByTestId('dsp-al').check(); await pg.getByTestId('dsp-nt').check(); await w(); await kb.press('Escape'); await w();
    ok(/Keo xanh/.test(await tile.locator('[data-testid=t-al]').innerText()) && /Lấy lon mới/.test(await tile.locator('[data-testid=t-nt]').innerText()), `${W}: bật → ô có ghi chú khách + tên phụ`);
    { const h1 = await tile.evaluate((e) => e.offsetHeight), y = (s) => tile.locator(s).evaluate((e) => e.getBoundingClientRect().top);
      ok(h1 > h0 && h1 - h0 <= 42 && /* 2 dòng × 20px (2026-11-20: 16px cắt dấu chồng Ổ Ữ) */ await y('[data-testid=t-nt]') < await y('[data-testid=t-al]'), `${W}: POS-4: ghi chú khách, tên lóng mỗi thứ một dòng (ghi chú trên), ô cao thêm ${h1 - h0}px`); }
    ok(await oneLine('[data-pid="keo"] [data-testid=t-nt]') && await oneLine('[data-pid="keo"] [data-testid=t-al]') && await noX('[data-pid="keo"]'), `${W}: mỗi dòng thêm một dòng, cắt …, ô không tràn`);
    await pg.reload(); await w(1500); await esc();
    await pg.getByTestId('dsp').click(); await w();
    ok(await pg.getByTestId('dsp-al').isChecked() && await pg.getByTestId('dsp-nt').isChecked(), `${W}: tải lại vẫn nhớ công tắc (theo quầy)`);
    await pg.getByTestId('dsp-al').uncheck(); await pg.getByTestId('dsp-nt').uncheck(); await kb.press('Escape');
  } catch (e) { ok(false, W + ' lỗi: ' + e.message); }
  await ctx.close();
}
await call('PUT', 'catalog/settings/attrDefs', defs0); await call('PUT', 'catalog/cats', cats0); await call('PUT', 'catalog/products/keo', { ...(await P('keo')), alias: '' });
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
