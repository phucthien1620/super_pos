/* MHH-2 trên MÁY CHỦ THẬT ("đồng ý", wireframe mhh-2.html C1–C4), 1280 / 390 / 320 (điện thoại: di động thật):
   C1 tab Công nợ người mua hộ: tóm tắt Riêng mình / Mua hộ cho … · bấm / Enter lọc sổ · C3 in đối chiếu nhóm (tiêu đề "· người chịu nợ …")
   · C2 Thu nợ nhóm đang chọn: tick sẵn HĐ của nhóm, nút nhóm, phiếu "Thu cho: …" · C4 hồ sơ khách được mua hộ: "Nợ ở sổ …" mở sổ lọc sẵn.
   Không tràn / chồng / cắt chữ. Tên / số tiền là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, mk = (n, o = {}) => call('POST', 'sales/customers', { name: n + ' ' + T, type: 'than', phone: '07' + String(T).padStart(5, '0') + (globalThis.sdtN = (globalThis.sdtN || 500) + 1), limit: 0, ...o });
const kp = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').base;
const vn = (n) => n.toLocaleString('vi-VN');
let seq = 0;
const sell = (o, q = 1) => call('POST', 'sales/invoices', { uid: `mhh3-${T}-${++seq}`, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: q, total: kp * q }], need: kp * q,
  pay: { debt: kp * q }, discount: { type: 'vnd', val: 0 }, ...o });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.MHH_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500;
  const B = await mk('Thầu MHH3 ' + W, { limit: 90000000 }), K1 = await mk('Chú Ba MHH3 ' + W), K2 = await mk('Cô Tư MHH3 ' + W);
  await sell({ cid: B.id }, 2); await sell({ cid: K1.id, buyer: B.id, payer: 'buyer' }); await sell({ cid: K1.id, buyer: B.id, payer: 'buyer' }, 3); await sell({ cid: K2.id, buyer: B.id, payer: 'buyer' });
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard;
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const lay = (s) => pg.evaluate((s) => {
    const bad = [], R = innerWidth;
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const z of document.querySelectorAll(s)) {
      for (const e of z.querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && b.right > R + 1 && !e.closest('.overflow-x-auto,[class*=overflow-auto]')) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
      for (const e of z.querySelectorAll('button, .tag, label')) if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).textOverflow !== 'ellipsis') bad.push('tràn: ' + e.innerText.slice(0, 30));
      if (z.matches('[data-modal]') && z.scrollWidth > z.clientWidth + 1) bad.push('hộp tràn ngang');
    }
    return [...new Set(bad)].slice(0, 5);
  }, s);
  const led = () => pg.locator('[data-testid=cl] [data-ref]').evaluateAll((es) => es.map((e) => e.dataset.ref));
  let st = '';
  try {
    st = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    st = 'C1 tóm tắt';
    await pg.goto(BASE + `#/doi-tac?kh=${B.id}&sub=no`); await pg.waitForSelector('[data-testid=cl-grp] [data-g]:not([data-g=""])'); await w(600);
    const gs = await pg.locator('[data-testid=cl-grp] [data-g]:not([data-g=""])').evaluateAll((es) => es.map((e) => [e.dataset.g, e.innerText.replace(/\s+/g, ' ')]));
    ok(gs.map((x) => x[0]).join() === `me,cho:${K1.id},cho:${K2.id}` && gs[1][1].includes(vn(kp * 4)) && gs[0][1].includes('Riêng mình'), `${W}: tóm tắt Riêng mình / Mua hộ cho Chú Ba (${vn(kp * 4)}) / Cô Tư ${JSON.stringify(gs)}`);
    const all = (await led()).length;
    st = 'C1 lọc';
    await pg.locator(`[data-g="cho:${K1.id}"]`).click(); await w(300);
    const f1 = await led();
    ok(f1.length === 2 && all === 4, `${W}: bấm "Mua hộ cho Chú Ba" → sổ còn 2 HĐ (tất cả ${all})`);
    ok((await pg.getByTestId('cl-end').innerText()).includes(vn(kp * 4)), `${W}: nợ cuối kỳ của nhóm = ${vn(kp * 4)}`);
    await pg.locator(`[data-g="cho:${K2.id}"]`).click(); await w(300);
    ok((await led()).length === 3 && await pg.locator(`[data-g="cho:${K2.id}"]`).getAttribute('aria-pressed') === 'true', `${W}: bấm thêm chip Cô Tư (chọn nhiều) → 3 HĐ`);
    await pg.locator(`[data-g="cho:${K2.id}"]`).click(); await w(300);
    ok(!(await lay('[data-testid=dt-det]')).length, `${W}: tab Công nợ không tràn ${(await lay('[data-testid=dt-det]')).join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mhh3-no-${W}.png`, fullPage: true }).catch(() => {});
    st = 'C3 in';
    await pg.getByTestId('cl-print').click(); await w(800);
    const pv = (await pg.locator('[data-modal]').last().innerText()).replace(/\s+/g, ' ');
    ok(pv.includes('Mua hộ cho Chú Ba') && pv.includes('Người chịu nợ ' + B.name) && !pv.includes('Cô Tư'), `${W}: in đối chiếu nhóm: tiêu đề "Mua hộ cho Chú Ba · người chịu nợ …", không có Cô Tư`);
    await esc();
    st = 'C2 thu nợ';
    await pg.getByTestId('cl-thu').click(); await pg.waitForSelector('[data-testid=debt-grp]'); await w(600);
    ok(await pg.locator(`[data-dg="cho:${K1.id}"]`).getAttribute('aria-pressed') === 'true' && await pg.locator('[data-testid=debt-inv] input[type=checkbox]:checked').count() === 2, `${W}: Thu nợ mở với 2 HĐ Chú Ba tick sẵn`);
    ok((await pg.inputValue('#dp-cash')).replace(/\D/g, '') === String(kp * 4), `${W}: tiền tự điền = ${vn(kp * 4)}`);
    await pg.locator('[data-dg=me]').click(); await w(300);
    ok(await pg.locator('[data-testid=debt-inv] input[type=checkbox]:checked').count() === 3, `${W}: nút "Riêng mình" tick thêm HĐ riêng`);
    await pg.locator('[data-dg=me]').click(); await w(300);
    ok(!(await lay('[data-modal]')).length, `${W}: hộp Thu nợ không tràn ${(await lay('[data-modal]')).join(' | ')}`);
    await pg.click('#dt-save'); await pg.waitForSelector('[data-testid=debt-cho]'); await w(400);
    ok((await pg.getByTestId('debt-cho').innerText()).includes('Mua hộ cho Chú Ba') && !(await pg.getByTestId('debt-cho').innerText()).includes('Riêng'), `${W}: phiếu thu "Thu cho: Mua hộ cho Chú Ba"`);
    await esc(); await w(800);
    ok(/\s0$/.test((await pg.locator(`[data-g="cho:${K1.id}"]`).innerText()).trim()), `${W}: sau thu, nhóm Chú Ba còn 0`);
    st = 'C4 hồ sơ khách';
    await pg.goto(BASE + `#/doi-tac?kh=${K2.id}`); await pg.waitForSelector('[data-testid=dt-noat]'); await w(500);
    ok((await pg.getByTestId('dt-noat').innerText()).includes(`Nợ ở sổ ${B.name}: ${vn(kp)}`) && (await pg.getByTestId('dt-debt').innerText()) === '0', `${W}: hồ sơ Cô Tư "Nợ ở sổ …: ${vn(kp)}", nợ riêng 0`);
    ok(!(await lay('[data-testid=dt-det]')).length, `${W}: hồ sơ khách không tràn ${(await lay('[data-testid=dt-det]')).join(' | ')}`);
    await pg.locator(`[data-na="${B.id}"]`).click(); await pg.waitForSelector('[data-testid=cl-grp] [data-g]:not([data-g=""])'); await w(700);
    ok(await pg.locator(`[data-g="cho:${K2.id}"]`).getAttribute('aria-pressed') === 'true' && (await led()).length === 1, `${W}: bấm → sổ ${B.name} lọc sẵn "Mua hộ cho Cô Tư"`);
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mhh3-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `MHH3: ${fail} FAIL` : 'MHH3: tất cả PASS');
process.exit(fail ? 1 : 0);
