/* MH-8 trên MÁY CHỦ THẬT ("đồng ý MH-8C1…C4"; wireframe gn-5.html · t136): gợi ý giá bán để sau (máy chủ giữ) → Việc cần làm "Giá bán" → hộp gợi ý
   C1 cột nhóm = nhóm đang khai (Thợ, Đại lý), làm tròn 1.000 Lên, giá nhóm theo % mặc định · C2 mỗi dòng Áp / Giữ giá cũ, chưa chọn = Để sau, LƯU ghi số dòng ·
   C3 Áp → giá máy chủ, Để sau → còn trong danh sách sau khi tải lại, Giữ → bỏ. Dòng dưới vốn phải đồng ý. Giá là ví dụ; trả giá cũ khi xong. 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const cat = async () => (await call('GET', 'catalog')).products;
const P0 = Object.fromEntries((await cat()).filter((p) => ['keo', 'bang'].includes(p.id)).map((p) => [p.id, structuredClone(p)]));
const up1000 = (v) => Math.ceil(v / 1000 - 1e-9) * 1000;
const br = await chromium.launch(), errs = [];
const login = async (pg) => {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await pg.keyboard.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(800);
  while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); }
};

for (const [W, H] of [[1440, 900], [390, 844]]) {
  const pg = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const [keo, bang] = ['keo', 'bang'].map((id) => P0[id]), no = 'PN-E2E' + W;
  /* vốn keo +15% → gợi ý; băng keo vốn tăng mạnh để giá Đại lý dưới vốn */
  const rows = [{ k: 'keo', pid: 'keo', vid: null, nm: keo.name, oc: 17300, nc: 19900, ob: keo.base, nb: 0, st: 'sau', no },
    { k: 'bang', pid: 'bang', vid: null, nm: bang.name, oc: Math.round(bang.base * 0.98 / 1.06), nc: Math.round(bang.base * 0.98), ob: bang.base, nb: 0, st: 'sau', no }];
  await call('PUT', 'purchase/board/sug', rows);
  const btn = (name) => pg.getByRole('button', { name });
  try {
    await login(pg);
    await pg.click('[data-k=j]'); await w(500);
    const it = pg.locator('[data-rid=sug]');
    ok(await it.count() === 1 && /2 gợi ý giá bán/.test(await it.innerText()), `${W}: Việc cần làm có việc "Giá bán" (2 gợi ý)`);
    await it.locator('[data-testid=rem-go]').click(); await pg.waitForSelector('[data-testid=pn-sug]'); await w(600);
    ok(!/#\/mua-hang/.test(pg.url()) && /Gợi ý giá bán mới · 2 hàng/.test(await pg.locator('[data-modal]').last().innerText()), `${W}: "Xem giá" → VC-2 mở hộp gợi ý 2 hàng ngay trên POS (không rời trang)`);
    if (W > 1000) ok(await pg.locator('[data-gh]').evaluateAll((e) => e.map((x) => x.dataset.gh).join('|')) === 'Thợ|Đại lý', `${W}: C1 cột nhóm = nhóm đang khai (Thợ, Đại lý)`);
    await pg.selectOption('[data-testid=sg-step]', '1000'); await pg.selectOption('[data-testid=sg-up]', 'up'); await pg.check('[data-testid=sg-def]'); await w();
    const nbK = up1000(keo.base * 19900 / 17300);
    ok(await pg.getByLabel('Giá lẻ mới ' + keo.name).filter({ visible: true }).inputValue() === nbK.toLocaleString('vi-VN'), `${W}: C1 giá lẻ giữ biên lãi + làm tròn 1.000 lên (${nbK})`);
    ok(/LƯU · áp 0 · giữ giá cũ 0 · để sau 2/.test(await pg.getByTestId('sg-ok').innerText()) && await pg.getByTestId('sg-sau').filter({ visible: true }).count() === 2, `${W}: C2 mặc định mọi dòng "Để sau"`);
    ok(await pg.locator('[data-sr="1"] td, [data-sc="1"]').filter({ visible: true }).filter({ hasText: '—' }).count() > 0, `${W}: hàng không bán giá nhóm → "—"`);
    const th = pg.getByLabel('Giá Thợ mới ' + keo.name).filter({ visible: true });
    await th.fill('1.000'); await kb.press('Tab'); await w();
    ok(await btn(new RegExp('^Áp ' + keo.name)).getAttribute('aria-pressed') === 'true', `${W}: sửa giá nhóm → dòng tự thành "Áp"`);
    ok(await pg.getByTestId('sg-ok').isDisabled() && await pg.getByTestId('sg-block').isVisible() && await th.getAttribute('aria-invalid') === 'true', `${W}: dòng Áp có giá nhóm dưới vốn → LƯU khoá, báo lý do, ô viền đỏ`);
    await pg.getByTestId('sg-below').filter({ visible: true }).check(); await w();
    ok(!(await pg.getByTestId('sg-ok').isDisabled()) && !(await pg.getByTestId('sg-block').count()), `${W}: tick "Đồng ý dưới vốn" → LƯU mở`);
    await th.fill('27.000'); await kb.press('Tab'); await w();
    await btn(new RegExp('^Áp ' + keo.name)).click(); await w();
    ok(!(await pg.getByTestId('sg-ok').isDisabled()) && await btn(new RegExp('^Áp ' + keo.name)).getAttribute('aria-pressed') === 'false', `${W}: bấm lại Áp → về Để sau`);
    await btn(new RegExp('^Áp ' + keo.name)).click(); await w();
    ok(/áp 1 · giữ giá cũ 0 · để sau 1/.test(await pg.getByTestId('sg-ok').innerText()), `${W}: C2 LƯU ghi "áp 1 · để sau 1"`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
    await pg.getByTestId('sg-ok').focus(); await kb.press('Enter'); await w(1800);
    let ps = await cat(), sg = (await call('GET', 'purchase')).sug;
    ok(ps.find((p) => p.id === 'keo').base === nbK, `${W}: C3 máy chủ: giá lẻ keo = ${nbK}`);
    ok(sg.length === 1 && sg[0].pid === 'bang' && sg[0].st === 'sau', `${W}: C3 máy chủ: còn 1 gợi ý để sau (băng keo)`);
    await pg.goto(BASE + '#/mua-hang?sug=1'); await pg.reload(); await w(1500);
    while (await pg.locator('[data-testid=login]').count()) await w(300);
    await pg.waitForSelector('[data-testid=pn-sug]', { timeout: 8000 }).catch(() => {});
    ok(/Gợi ý giá bán mới · 1 hàng/.test(await pg.locator('[data-modal]').innerText().catch(() => '')), `${W}: tải lại trang → dòng để sau vẫn còn (1 hàng)`);
    await btn(new RegExp('^Giữ giá cũ ' + bang.name)).click(); await w();
    await pg.getByTestId('sg-ok').click(); await w(1500);
    ps = await cat(); sg = (await call('GET', 'purchase')).sug;
    ok(sg.length === 0 && ps.find((p) => p.id === 'bang').base === bang.base, `${W}: Giữ giá cũ → hết gợi ý, giá băng keo giữ nguyên`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/mh8-${W}.png` }).catch(() => {}); }
  for (const id of ['keo', 'bang']) { const cur = (await cat()).find((p) => p.id === id); await call('PUT', 'catalog/products/' + id, { ...cur, base: P0[id].base, floor: P0[id].floor, gp: P0[id].gp }); }
}
await call('PUT', 'purchase/board/sug', []);
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
