/* DV-9 trên MÁY CHỦ THẬT ("DUYỆT MÔ TẢ DV-9", phần sửa lỗi C1…C3): nhân viên ngoài · C2 dòng chú thích nhân viên nằm trên, không đè lên phiếu
   (1440 / 768 / 390) · C3 "Đề nghị phát sinh": ô "Lỗi phát sinh *" để trống (không lấy lỗi lúc nhận), focus ở đó, thiếu thì không gửi; gửi → máy chủ lưu đúng lỗi phát sinh ·
   C1 Chủ báo giá theo đề nghị → lần 2 có lý do = lỗi phát sinh, lần 1 đủ tiền linh kiện (không số 0). Tên / giá là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), { call: lan } = await asUser('Lan');
const T = Date.now() % 100000, hen = new Date(Date.now() + 3 * 864e5).toLocaleDateString('sv');
const item = async (no) => (await call('GET', 'svc/sc?q=' + no)).find((x) => x.no === no).items[0];
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [768, 1024], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  try {
    const s = await lan('POST', 'svc/sc', { name: `Anh Bảy DV9 ${W} ${T}`, phone: '0918 ' + String(T).slice(-3) + ' ' + String(W).slice(-3), hen, items: [{ name: 'Máy bơm DV9 ' + T, kind: 'sc', tt: 'Kêu to', loi: 'rỉ nước' }] });
    const st = (c, a, b = {}) => c('POST', `svc/sc/${s.no}/step`, { i: 0, a, ...b });
    await st(lan, 'kiem'); await st(call, 'bg', { cong: 100000, lk: [{ pid: 'keo', unit: 'lon', q: 1 }], amts: [24000] }); await st(lan, 'dong', { who: '', how: 'Tại quầy' });
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, s.no); await w(400); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${s.no}"]`); await w(); }
    const card = pg.locator(`[data-it="${s.no}-1"]`);
    /* C2: chú thích không đè */
    const over = await pg.evaluate(() => { const n = document.querySelector('[data-testid=sc-nv]')?.getBoundingClientRect(); if (!n) return 'không thấy';
      return [...document.querySelectorAll('[data-it], [data-sc], [data-testid=sc-det]')].some((e) => { const r = e.getBoundingClientRect(); return r.top < n.bottom - 1 && r.bottom > n.top + 1 && r.left < n.right && r.right > n.left; }) ? 'đè' : ''; });
    ok(over === '', `${W}: C2 dòng chú thích nhân viên không đè lên phiếu / danh sách ${over}`);
    /* C3 */
    await card.locator('[data-go=ps]').click(); await w();
    ok(await pg.inputValue('#de-loi') === '' && await pg.evaluate(() => document.activeElement?.id === 'de-loi') && /Lỗi phát sinh \*/.test(await card.getByTestId('de-form').innerText()), `${W}: C3 Đề nghị phát sinh: "Lỗi phát sinh *" trống (không lấy "rỉ nước"), focus ô này`);
    await pg.locator('#de-l').fill('Băng keo'); await w(400); await kb.press('Enter'); await w();
    ok(await pg.locator('#de-ok').isDisabled(), `${W}: C3 có linh kiện, thiếu lỗi phát sinh → không gửi được`);
    await pg.fill('#de-loi', 'mở ra thấy cháy tụ'); await w(150);
    await pg.locator('#de-ok').click(); await w(1000);
    const it = await item(s.no);
    ok(it.st === 'cho' && it.de.loi === 'mở ra thấy cháy tụ', `${W}: C3 máy chủ lưu lỗi phát sinh "${it.de.loi}"`);
    const j = (await st(call, 'bg', { cong: 120000, lk: it.de.lk, amts: it.de.lk.map(() => 6000) })).items[0];
    ok(j.bgs[1].why === 'mở ra thấy cháy tụ' && j.bgs[0].tot === 124000, `${W}: C1/C3 Chủ báo giá theo đề nghị → lần 2 lý do = lỗi phát sinh, lần 1 đủ tiền (124.000)`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dv9-${W}.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
