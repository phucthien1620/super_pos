/* GN-5 trên MÁY CHỦ THẬT ("đồng ý GN-5C1…C3"; wireframe gn-5.html · t136): hộp Giao hàng (F8)
   C1 khách thân thiết chưa có địa chỉ nhớ → SĐT điền số chính (trước: trống) · C2 "Số của khách" (↓ / Enter mở, ↑↓ Enter chọn, Esc đóng), "+ SĐT" dòng 2, Bỏ ·
   phiếu giao lưu "số 1 · số 2", Giao nhận mỗi số một liên kết gọi · C3 số mới → "Lưu vào hồ sơ khách" (máy chủ), hồ sơ đủ 3 số thì không lưu. Tên / SĐT là ví dụ. 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, t4 = String(T).padStart(5, '0').slice(-4);
const br = await chromium.launch(), errs = [];
const login = async (pg) => {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: 'Lan' }).first().click(); await pg.keyboard.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(800);
  while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); }
};

for (const [W, H] of [[1440, 900], [390, 844]]) {
  const pg = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const s = W > 1000 ? '4' : '3', P1 = `0903 1${s}${t4.slice(0, 2)} ${t4.slice(2)}1`, P2 = `0903 2${s}${t4.slice(0, 2)} ${t4.slice(2)}2`, PN = `0977 ${s}${t4.slice(0, 2)} ${t4.slice(2)}9`;
  const NM = `Chú Ba GN5 ${W} ${T}`;
  const cu = await call('POST', 'sales/customers', { name: NM, type: 'than', member: false, group: 'Lẻ', limit: 0, phones: [{ n: P1, lb: 'Chính' }, { n: P2, lb: 'Vợ', nm: 'Cô Hai' }] });
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const val = (s) => pg.locator(s).inputValue();
  const fit = () => pg.evaluate(() => { const m = document.querySelector('[data-modal]'); return document.documentElement.scrollWidth <= innerWidth + 1 && (!m || m.scrollWidth <= m.clientWidth + 1); });
  try {
    await login(pg);
    await pg.locator('#q').focus(); await kb.press('F4'); await w(); await pg.getByLabel('Tìm khách').fill(NM); await w(700);
    await pg.locator('[data-testid=cust-list] button').first().click(); await w(500); await esc();
    await pg.fill('#q', 'KEO-100'); await kb.press('Enter'); await w(600); await esc();
    await pg.locator('#q').focus(); await kb.press('F8'); await pg.waitForSelector('#sh-p'); await w();
    ok(await val('#sh-p') === P1, `${W}: C1 khách thân thiết chưa có địa chỉ nhớ → SĐT điền số chính (${await val('#sh-p')})`);
    await pg.locator('#sh-p').focus(); await kb.press('ArrowDown'); await w();
    ok(await pg.locator('[data-testid=sh-plist] [role=option]').count() === 2 && /Vợ · Cô Hai/.test(await pg.locator('[data-testid=sh-plist]').innerText()), `${W}: C2 ↓ mở danh sách số của khách, kèm nhãn / tên người`);
    ok(await pg.evaluate(() => document.activeElement.getAttribute('role') === 'option'), `${W}: focus vào số đang chọn`);
    await kb.press('ArrowDown'); await kb.press('Enter'); await w();
    ok(await val('#sh-p') === P2 && !(await pg.locator('[data-testid=sh-plist]').count()) && await pg.evaluate(() => document.activeElement.id === 'sh-p'), `${W}: ↓ Enter → chọn số 2, đóng danh sách, focus về ô SĐT`);
    await kb.press('Enter'); await w(); await kb.press('Escape'); await w();
    ok(!(await pg.locator('[data-testid=sh-plist]').count()) && await pg.locator('#sh-p').isVisible() && await val('#sh-p') === P2, `${W}: Esc đóng danh sách, hộp Giao hàng vẫn mở`);
    await pg.click('#sh-add'); await w();
    ok(await pg.evaluate(() => document.activeElement.id === 'sh-p2') && await pg.locator('#sh-add').count() === 0, `${W}: + SĐT → dòng 2, focus ô mới, hết nút + (tối đa 2)`);
    await kb.type(PN); await w();
    ok(await pg.locator('[data-testid=sh-sv]').isChecked(), `${W}: C3 số mới → "Lưu vào hồ sơ khách" bật sẵn`);
    await pg.click('[data-testid=sh-rm2]'); await w();
    ok(await pg.locator('#sh-p2').count() === 0 && await pg.evaluate(() => document.activeElement.id === 'sh-add'), `${W}: Bỏ → còn 1 số, focus nút + SĐT`);
    await pg.click('#sh-add'); await w(); await kb.type(PN);
    await pg.fill('#sh-a', `${T} Lê Lợi, P.${s}`); await w();
    ok(await fit(), `${W}: hộp Giao hàng không tràn`);
    await pg.click('#sh-ok'); await w(1200);
    let c = (await call('GET', 'sales/customers?q=' + encodeURIComponent(NM))); c = (c.customers ?? c).find((x) => x.id === cu.id);
    ok(c && c.phones.length === 3 && c.phones[2].n === PN && c.phones[2].lb === 'Giao hàng', `${W}: C3 máy chủ: hồ sơ khách thêm số mới nhãn "Giao hàng" (${c?.phones?.map((p) => p.n).join(', ')})`);
    /* thanh toán → phiếu giao 2 số */
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(800); await esc();
    const sh = (await call('GET', 'sales/ships?days=1')).ships.find((x) => x.addr.startsWith(`${T} Lê Lợi, P.${s}`));
    ok(sh && sh.phone === `${P2} · ${PN}`, `${W}: phiếu giao lưu "số 1 · số 2" (${sh?.phone})`);
    await pg.goto(BASE + '#/giao-nhan'); await w(1500); await esc();
    const row = pg.locator(`text=${sh.no}`).first(); await row.scrollIntoViewIfNeeded().catch(() => {});
    const tels = await pg.locator('[data-testid=tel]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    ok(tels.includes('tel:' + P2.replace(/\s/g, '')) && tels.includes('tel:' + PN.replace(/\s/g, '')), `${W}: Giao nhận: mỗi số một liên kết gọi`);
    /* hồ sơ đủ 3 số → không lưu thêm */
    await pg.goto(BASE + '#/'); await w(1200); await esc();
    await pg.locator('#q').focus(); await kb.press('F4'); await w(); await pg.getByLabel('Tìm khách').fill(NM); await w(700);
    await pg.locator('[data-testid=cust-list] button').first().click(); await w(500); await esc();
    await pg.fill('#q', 'KEO-100'); await kb.press('Enter'); await w(600); await esc();
    await pg.locator('#q').focus(); await kb.press('F8'); await pg.waitForSelector('#sh-p'); await w();
    await pg.fill('#sh-p', '0966 000 111'); await w();
    ok(await pg.locator('[data-testid=sh-full]').isVisible() && !(await pg.locator('[data-testid=sh-sv]').count()), `${W}: hồ sơ đủ 3 số → báo "đã đủ 3 số", không có ô lưu`);
    await pg.fill('#sh-p', ''); await w();
    ok(await pg.locator('#sh-ok').isDisabled(), `${W}: thiếu SĐT → LƯU khoá`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/gn5-${W}.png` }).catch(() => {}); }
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
