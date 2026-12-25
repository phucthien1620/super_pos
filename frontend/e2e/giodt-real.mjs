/* Giỏ trên điện thoại (người dùng báo 2026-12-19): chạm thật để đổi khách, sửa số lượng, sửa đơn giá, thành tiền. Hàng / khách là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, A = `gd${T}`;
for (const k of ['a', 'b']) await call('POST', 'catalog/products', { id: A + k, code: (A + k).toUpperCase(), name: `Hàng ${k} giỏ ĐT tên khá dài để xuống dòng ${T}`, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 50000, floor: 0, units: [{ n: 'cái', f: 1 }, { n: 'hộp', f: 10 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
await call('POST', 'inventory/adjust', { why: 'e2e', lines: ['a', 'b'].map((k) => ({ pid: A + k, vid: '', v: 500 })) });
const N = ['Khách Một ' + T, 'Khách Hai ' + T];
for (const [i, n] of N.entries()) await call('POST', 'sales/customers', { name: n, type: 'than', group: 'Lẻ', member: !i, phone: '09' + i + String(T).padStart(5, '0') + '11', limit: 5000000 });
const br = await chromium.launch(), errs = [];
for (const [W, H, role] of [[390, 844, 'Chủ'], [320, 640, 'Chủ'], [390, 844, 'Lan']]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 350) => pg.waitForTimeout(t), L = `${W} ${role}`;
  pg.on('pageerror', (e) => errs.push(L + ': ' + e.message));
  const shot = (n) => process.env.SHOT && pg.screenshot({ path: `${process.env.SHOT}/giodt-${W}-${role === 'Lan' ? 'nv' : 'chu'}-${n}.png` });
  /* chạm đúng giữa ô, như ngón tay; báo thứ đang nằm trên ô */
  const tap = async (loc, m) => { await loc.scrollIntoViewIfNeeded(); const r = await loc.boundingBox(); if (!r) { ok(false, `${L} ${m}: không thấy ô`); return; }
    const x = r.x + r.width / 2, y = r.y + r.height / 2, top = await loc.evaluate((e, [x, y]) => { const t = document.elementFromPoint(x, y); return t === e || e.contains(t) ? '' : (t?.outerHTML ?? 'ngoài màn').slice(0, 140); }, [x, y]);
    ok(!top, `${L} ${m}: ô ${Math.round(r.width)}×${Math.round(r.height)} không bị che${top ? ' ← ' + top : ''}`); await pg.touchscreen.tap(x, y); await w(); };
  let s = '';
  try {
    s = 'vào'; await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]');
    await pg.locator('[role=option]', { hasText: role }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    for (let i = 0; i < 5 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(); }
    for (const k of ['a', 'b']) { await pg.fill('#q', (A + k).toUpperCase()); await kb.press('Enter'); await w(700); }
    const name = async () => (await pg.locator('#c-name').innerText()).split('\n')[0];
    const choose = async (n) => { await pg.locator('[data-modal] input[aria-label="Tìm khách"]').fill(n); await w(); await tap(pg.locator('[data-testid=cust-list] button', { hasText: n }).first(), 'dòng ' + n); await w(); };
    await tap(pg.getByTestId('m-bar'), 'mở giỏ'); await shot('gio');
    s = 'chọn khách'; await tap(pg.locator('#c-pick'), 'Chọn khách'); await choose(N[0]);
    ok((await name()).includes(N[0]), `${L} chọn khách 1 (${await name()})`);
    s = 'Đổi'; await tap(pg.locator('#c-chg'), 'nút Đổi'); await shot('khach'); await choose(N[1]);
    ok((await name()).includes(N[1]), `${L} Đổi → khách 2 (${await name()})`);
    s = 'thẻ khách'; await tap(pg.locator('#c-name'), 'tên khách'); await tap(pg.locator('[data-modal] [data-foot] .btn.pri'), 'Đổi khách'); await choose(N[0]);
    ok((await name()).includes(N[0]), `${L} thẻ khách › Đổi khách → khách 1 (${await name()})`);
    /* bàn phím đang mở (phần màn còn thấy ~ 47%): kết quả phải thấy được, nút chân hộp chọn đúng khách đang tô */
    s = 'bàn phím'; await tap(pg.locator('#c-chg'), 'nút Đổi (bàn phím)'); const kbH = Math.round(H * 0.47);
    const vv = (h) => pg.evaluate((h) => document.documentElement.style.setProperty('--vvh', h + 'px'), h);
    await vv(kbH); await pg.locator('[data-modal] input[aria-label="Tìm khách"]').fill(N[1]); await w();
    const r0 = await pg.locator('[data-testid=cust-list] button').first().boundingBox(), ft = await pg.locator('[data-modal] [data-foot]').boundingBox();
    ok(r0.y + r0.height <= ft.y, `${L} bàn phím mở: thấy trọn khách tìm được (đáy ${Math.round(r0.y + r0.height)} ≤ chân ${Math.round(ft.y)})`); await shot('banphim');
    ok(/CHỌN/.test(await pg.locator('#cm-ok').innerText()), `${L} nút chân hộp ghi "${await pg.locator('#cm-ok').innerText()}"`);
    await tap(pg.locator('#cm-ok'), 'nút CHỌN'); ok((await name()).includes(N[1]) && !await pg.locator('[data-modal]').count(), `${L} bấm CHỌN → khách 2 (${await name()})`); await vv(H);
    s = 'đổi ngoài giỏ'; await tap(pg.getByLabel('Thu giỏ'), 'Thu giỏ'); await tap(pg.getByTestId('m-cust'), 'Khách ở thanh dưới'); await choose(N[0]); await tap(pg.getByTestId('m-bar'), 'mở giỏ lại');
    ok((await name()).includes(N[0]), `${L} thanh dưới › Khách → khách 1 (${await name()})`);
    for (const i of [0, 1]) {
      const ln = pg.getByTestId('line').nth(i), q = ln.getByLabel('Số lượng'), p = ln.getByLabel('Đơn giá', { exact: false }), t = ln.getByTestId('ln-tot');
      s = 'SL ' + i; await tap(q, `dòng ${i + 1} ô SL`); ok(await q.evaluate((e) => e === document.activeElement), `${L} dòng ${i + 1}: ô SL nhận con trỏ`);
      await kb.type('3', { delay: 90 }); await tap(p, `dòng ${i + 1} ô giá`); ok(await q.inputValue() === '3', `${L} dòng ${i + 1}: SL = 3 (${await q.inputValue()})`);
      await kb.type('60000', { delay: 90 }); await kb.press('Enter'); await w();
      ok(await p.inputValue() === '60.000' && await t.inputValue() === '180.000', `${L} dòng ${i + 1}: giá 60.000, thành tiền 180.000 (${await p.inputValue()} · ${await t.inputValue()})`);
      await tap(p, `dòng ${i + 1} ô giá lần 2 (đã sửa)`); ok(await p.evaluate((e) => e === document.activeElement), `${L} dòng ${i + 1}: sửa giá lần 2 nhận con trỏ`);
      await kb.type('55000', { delay: 90 }); await tap(ln.getByLabel('Tăng'), `dòng ${i + 1} nút +`);
      ok(await q.inputValue() === '4' && await p.inputValue() === '55.000', `${L} dòng ${i + 1}: + → 4, giá 55.000 (${await q.inputValue()} · ${await p.inputValue()})`);
    }
    const cut = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=line] input')].filter((e) => e.offsetHeight && e.scrollWidth > e.clientWidth + 1).map((e) => e.getAttribute('aria-label') + ' ' + e.value));
    ok(!cut.length, `${L} số trong giỏ không bị cắt ${cut.join(', ')}`);
    const bk = await pg.getByTestId('line').first().evaluate((e) => { const a = e.querySelector('[data-testid=ln-back]').getBoundingClientRect(), i = e.querySelector('input[aria-label="Đơn giá"]').getBoundingClientRect(); return a.top >= i.top - 1 && a.bottom <= i.bottom + 1 && a.left >= i.left - 1; });
    ok(bk, `${L} nút ↺ nằm trong ô giá`);
    await shot('sua');
    s = 'menu ⋯'; await tap(pg.getByTestId('line').nth(1).locator('[data-testid=ln-acts] > button'), 'nút ⋯'); ok(await pg.getByTestId('line').nth(1).getByTestId('ln-more').isVisible(), `${L} nút ⋯ vẫn mở menu dòng`);
  } catch (e) { ok(false, `${L} [${s}]: ${e.message.split('\n').slice(0, 3).join(' ')}`); await shot('err'); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `GIODT FAILS: ${fail}` : 'GIODT ALL PASS'); process.exit(fail ? 1 : 0);
