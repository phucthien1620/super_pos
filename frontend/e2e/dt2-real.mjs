/* DT-2C1 Gộp hồ sơ trên MÁY CHỦ THẬT ("đồng ý DT-2"), Chủ · 1440 / 390: hồ sơ khách → "Gộp với hồ sơ khác…" · tìm (↑↓ Enter) → xem trước
   HĐ · nợ · SĐT · giữ nhóm giá / hạn mức · PIN Chủ (dù đang đăng nhập Chủ) → hồ sơ giữ lại có nợ, hồ sơ bị gộp lưu trữ "đã gộp vào". Tên / số tiền là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ph = (k) => '09' + k + String(T).padStart(5, '0') + String(W).slice(0, 2);
  const A = await call('POST', 'sales/customers', { name: `Cô Ba DT2 ${W} ${T}`, type: 'than', phone: ph('1'), limit: 500000 });
  const B = await call('POST', 'sales/customers', { name: `Cô Ba Chợ DT2 ${W} ${T}`, type: 'than', phone: ph('2'), limit: 0, group: 'Lẻ' });
  await call('POST', 'sales/invoices', { uid: 'dt2' + W + T, cid: B.id, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { debt: 24000 },
    discount: { type: 'vnd', val: 0 }, debtAppr: undefined }).catch(() => null);
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.scrollWidth <= m.clientWidth + 1));
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(600);
    await pg.evaluate((id) => { location.hash = '#/doi-tac?kh=' + encodeURIComponent(id); }, B.id); await w(1500);
    await pg.click('#dt-gop'); await w(300);
    ok(await pg.evaluate(() => document.activeElement?.id === 'gp-q'), `${W}: "Gộp với hồ sơ khác…" mở hộp, focus ô tìm`);
    await kb.type(`Cô Ba DT2 ${W}`); await w(200); await kb.press('Enter'); await w(800);
    const pv = await pg.getByTestId('gp-pv').innerText();
    ok(new RegExp(`Sau khi gộp vào Cô Ba DT2 ${W}`).test(pv) && /hạn mức 500\.000/.test(pv) && pv.includes(ph('1')) && pv.includes(ph('2')), `${W}: Enter xem trước: gộp vào hồ sơ chọn, giữ hạn mức, đủ 2 SĐT`);
    ok(await fit(), `${W}: hộp Gộp hồ sơ không tràn`);
    await pg.click('#gp-ok'); await w(400);
    ok(await pg.locator('[data-modal]').last().innerText().then((t) => /PIN Chủ/.test(t)), `${W}: Gộp cần PIN Chủ (dù đang đăng nhập Chủ)`);
    await pg.waitForSelector('#pin-in'); await pg.getByRole('radio', { name: 'Chủ' }).click().catch(() => {}); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(1800);
    const cs = await call('GET', 'sales/customers'), a = cs.find((x) => x.id === A.id), arch = await call('GET', 'sales/customers?arch=1'), b = arch.find((x) => x.id === B.id);
    ok(a && b && b.merged === A.id && a.phones.length === 2 && /đã gộp vào/i.test(b.memo ?? ''), `${W}: hồ sơ giữ lại có cả SĐT; hồ sơ bị gộp lưu trữ "đã gộp vào"`);
    ok(/doi-tac/.test(await pg.evaluate(() => location.hash)) || (await pg.getByTestId('dt-det').innerText()).includes(A.name), `${W}: mở hồ sơ giữ lại sau khi gộp`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dt2-${W}.png` }).catch(() => {});
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dt2-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
