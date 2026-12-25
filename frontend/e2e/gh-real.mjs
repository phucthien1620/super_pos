/* GH-1 / GH-2 / IN-2 trên MÁY CHỦ THẬT ("đồng ý IN-C1, IN-C2, GH-C1…C4"). Chạy qua e2e/real.sh.
   F8 hẹn "Chiều mai" → phiếu giao mang giờ hẹn · phiếu còn 20 phút / trễ 15 phút → chấm cạnh nút Việc (đỏ khi có trễ), Việc xếp trễ → sắp tới lên đầu
   · Giao nhận: nhãn Còn / Trễ n phút, Đổi hẹn ghi nhật ký · In phiếu giao: SĐT chữ to, Hẹn giao. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, at = (min) => new Date(Date.now() + min * 60000).toLocaleString('sv').slice(0, 16);
const mk = (k, min) => call('POST', 'sales/invoices', { uid: 'gh' + k + T, cid: 'walk', walk: { name: 'Khách GH ' + k + T, phone: '0909' + String(T).padStart(6, '0') }, group: 'Lẻ',
  lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { cash: 24000 }, discount: { type: 'vnd', val: 0 },
  delivery: { on: true, name: 'Khách GH ' + k + T, phone: '0909 ' + T, addr: k + T + ' Lê Lợi', note: '', fee: 0, feeBy: 'Khách', cod: false, when: at(min) } });
const soon = await mk('S', 20), late = await mk('L', -15);
const ship = async (no) => (await call('GET', 'sales/ships?days=7')).ships.find((x) => x.no === no);
ok((await ship(soon.ship)).when === at(20) || (await ship(soon.ship)).when === at(19), 'máy chủ lưu giờ hẹn trên phiếu giao: ' + (await ship(soon.ship)).when);
const br = await chromium.launch(), errs = [];
const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
try {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  /* GH-2 chấm cạnh nút Việc */
  await pg.waitForSelector('#st-due', { timeout: 25000 });
  const d = await pg.evaluate(() => { const e = document.getElementById('st-due'); return { c: e.className, t: e.textContent, ti: e.title, an: getComputedStyle(e).animationName, l: e.closest('button').getAttribute('aria-label') }; });
  ok(/late/.test(d.c) && +d.t >= 2 && d.an === 'duep', `GH-2: chấm ${d.t} cạnh Việc, có phiếu trễ → đỏ, nhấp nháy`);
  ok(new RegExp(`${late.ship} .*trễ 1[4-6] phút`).test(d.ti) && new RegExp(`${soon.ship} .*còn (19|20) phút`).test(d.ti), 'GH-2: rê chuột đọc từng phiếu · ' + d.ti.slice(0, 120));
  ok(/phiếu giao gần hoặc trễ giờ hẹn/.test(d.l), 'GH-2: nhãn nút Việc cho trình đọc màn hình');
  await kb.press('Alt+j'); await w(600);
  const rem = await pg.locator('[data-modal]').last().innerText();
  ok(rem.indexOf(late.ship) > -1 && rem.indexOf(late.ship) < rem.indexOf(soon.ship) && /Trễ 1[4-6] phút/.test(rem) && /Còn (19|20) phút/.test(rem), 'GH-2: Việc cần làm: phiếu trễ, rồi sắp tới, lên đầu');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await pg.emulateMedia({ reducedMotion: 'reduce' }); await w(200);
  ok(await pg.evaluate(() => getComputedStyle(document.getElementById('st-due')).animationName) === 'none', 'GH-2: máy tắt chuyển động → chấm đứng yên');
  await pg.emulateMedia({ reducedMotion: 'no-preference' });
  /* GH-1 F8 hẹn Chiều mai → phiếu giao */
  await pg.fill('#q', 'keo'); await w(400); await kb.press('Enter'); await w(400);
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('F8'); await pg.waitForSelector('[data-testid=sh-when]');
  await pg.fill('#sh-n', 'Khách GH F' + T); await pg.fill('#sh-p', '0908 ' + T); await pg.fill('#sh-a', 'F' + T + ' Lê Lợi');
  await pg.click('#sh-when-d-mai'); await pg.click('#sh-when-p-Chiều'); await pg.click('#sh-ok'); await w(400);
  ok(/hẹn Chiều mai/.test(await toast()), 'GH-1: F8 hẹn Chiều mai');
  await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300);
  await kb.press('Control+Enter'); await w(1500);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  const tm = new Date(Date.now() + 86400000).toLocaleDateString('sv');
  const f = (await call('GET', 'sales/ships?days=7')).ships.find((x) => x.addr === 'F' + T + ' Lê Lợi');
  ok(f?.when === tm + ' Chiều', `GH-1: lưu bill → phiếu giao ${f?.no} hẹn "${f?.when}"`);
  /* Giao nhận: nhãn + Đổi hẹn */
  await pg.evaluate(() => { location.hash = '#/giao-nhan'; }); await w(1500);
  const fl = async (no) => (await pg.locator(`[data-pg="${no}"] [data-testid=f-due]`).allTextContents()).join('');
  ok(/^Còn (19|20) phút$/.test(await fl(soon.ship)) && /^Trễ 1[4-6] phút$/.test(await fl(late.ship)) && !(await fl(f.no)), `GH-1: thẻ "${await fl(soon.ship)}", "${await fl(late.ship)}"; phiếu hẹn mai không nhãn`);
  await pg.click(`[data-pg="${soon.ship}"]`); await w(500);
  await pg.click('#pg-when'); await w(200); await pg.click('#pg-w-d-mai'); await pg.click('#pg-w-p-Chiều'); await pg.click('#pg-wsave'); await w(1000);
  ok(new RegExp(`Đã đổi hẹn ${soon.ship}: \\d\\d:\\d\\d hôm nay → Chiều mai`).test(await toast()), 'GH-1: Đổi hẹn → báo cũ → mới');
  ok((await pg.getByTestId('pg-at').innerText()) === 'Chiều mai' && /đổi từ \d\d:\d\d hôm nay · Chủ · \d\d:\d\d/.test(await pg.locator('#pg-whenbox').innerText()), 'GH-1: phiếu hiện hẹn mới + "đổi từ … · Chủ · giờ"');
  const lg = (await ship(soon.ship)).log.at(-1);
  ok(lg.do === 'when' && lg.from === at(20).slice(0, 10) + lg.from.slice(10) && lg.to === tm + ' Chiều', 'máy chủ: nhật ký đổi hẹn từ → mới');
  /* IN-2 in phiếu giao */
  await pg.getByTestId('pg-more').click(); await w(200); await pg.click('#pg-prt'); await w(500);
  await pg.locator('[role=radio]', { hasText: /^K80/ }).click(); await w(300);
  const big = await pg.evaluate(() => { const e = document.querySelector('.prt-K80 .prt-big'); return e && { t: e.textContent.replace(/\u00a0/g, ' '), fw: getComputedStyle(e).fontWeight }; });
  const txt = (await pg.locator('.prt-K80 .prt-kv').innerText()).replace(/\u00a0/g, ' ');
  ok(big?.t === '0909 ' + T && +big.fw >= 700 && /Hẹn giao:?\s*Chiều mai/.test(txt), 'IN-2: phiếu giao K80: SĐT chữ to đậm, dòng Hẹn giao');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  /* 390: thẻ trên điện thoại */
  await pg.setViewportSize({ width: 390, height: 844 }); await w(400);
  await pg.locator('[data-tab=cho]').click(); await w(300);
  ok(/^Trễ 1[4-6] phút$/.test(await fl(late.ship)) && await pg.locator(`[data-pg="${late.ship}"] [data-testid=f-due]`).isVisible(), '390: nhãn Trễ trên thẻ');
} catch (e) { ok(false, 'lỗi: ' + (e?.message ?? e)); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
