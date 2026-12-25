/* Góp ý người dùng 2026-11-20 trên MÁY CHỦ THẬT: ô hàng POS không cắt dấu tiếng Việt (Ổ, Ắ, Ượ…) ·
   Thanh toán: bỏ nút "LƯU · không in" (Ctrl+Enter vẫn lưu không in), nút chính "HOÀN TẤT · Enter" · hộp in sau HOÀN TẤT có nút "Xem bill in". 1440 / 390 / 320. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), T = Date.now() % 100000;
const NM = `Ổ cắm Ắc Ượt ${T}`;
await call('POST', 'catalog/products', { id: 'pu' + T, code: 'PU-' + T, name: NM, alias: 'Ống Ấm Ữ', spec: '', brand: '', warranty: 'Không', floor: 0, cat: 'dn-van', barcode: '', base: 12000, costFix: 8000, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
{ const P0 = (await call('GET', 'catalog/products?ids=pu' + T))[0]; await call('PUT', 'catalog/products/pu' + T, { ...P0, base: 13000 }); } /* đổi giá lẻ → có ngày đổi giá (pAt) */
await call('POST', 'inventory/adjust', { why: 'x', lines: [{ pid: 'pu' + T, v: 20 }] });
/* nhóm 3 cấp tên dài (người dùng 2026-11-20: cột nhóm chèn ép, chồng nhau) */
const py = `
from catalog.models import Category
A, _ = Category.objects.get_or_create(id='pua', defaults={'name': 'Thiết bị vệ sinh và phụ kiện nhà tắm cao cấp'})
B, _ = Category.objects.get_or_create(id='pua_b', defaults={'name': 'Vòi sen và phụ kiện vòi sen inox', 'parent': A})
for i in range(3): Category.objects.get_or_create(id=f'pua_b_{i}', defaults={'name': f'Ống mềm inox dài tên rất dài 60cm loại {i}', 'parent': B})
print('ok')
`;
const sp = spawnSync(process.env.PYTHON || 'python3', ['-W', 'ignore', 'manage.py', 'shell'], { cwd: new URL('../../backend/', import.meta.url).pathname, input: py, encoding: 'utf8', env: process.env });
ok(/^ok/m.test(sp.stdout), 'tạo nhóm 3 cấp tên dài · ' + (sp.stdout || sp.stderr).trim().split('\n').pop());
const br = await chromium.launch(), errs = [];
/* cột nhóm: máy tính + màn cảm ứng; không chồng, không tràn · F2 / "/" về ô tìm và tô đen chữ cũ */
for (const [W, H, touch] of [[1440, 900, false], [1100, 800, false], [1280, 800, true]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H }, hasTouch: touch }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const tag = `${W}${touch ? ' cảm ứng' : ''}`;
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-pid]'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    if (await pg.getByTestId('cat-slim').isVisible().catch(() => false)) { await pg.getByTestId('cat-slim').click(); await pg.waitForTimeout(200); } /* PSX-1 đợt 2: màn < 1366 cột nhóm thu gọn → mở */ 
    const a = pg.locator('aside[aria-label="Nhóm hàng"]');
    await a.locator('div', { hasText: /^Thiết bị vệ sinh/ }).last().getByRole('button', { name: 'Mở nhóm con' }).click(); await w(300);
    await a.locator('div', { hasText: /^Vòi sen và phụ kiện vòi sen/ }).last().getByRole('button', { name: 'Mở nhóm con' }).click(); await w(300);
    const r = await a.evaluate((el) => {
      const rows = [...el.querySelectorAll('button[aria-pressed]')].map((b) => b.parentElement.getBoundingClientRect()), btns = [...el.querySelectorAll('button')];
      const lap = rows.some((x, i) => i && x.top < rows[i - 1].bottom - 0.5);
      const over = btns.filter((b) => !b.classList.contains('hit') && b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent || b.getAttribute('aria-label')).join('|') || (getComputedStyle(el).overflowX !== 'hidden' && el.scrollWidth > el.clientWidth + 1 ? 'cột cuộn ngang' : '');
      const deep = [...el.querySelectorAll('button[aria-pressed]')].find((b) => /loại 0/.test(b.textContent)), lines = deep ? Math.round(deep.querySelector('span:last-child').getBoundingClientRect().height / parseFloat(getComputedStyle(deep).lineHeight)) : 9;
      return { n: rows.length, lap, over, lines };
    });
    ok(r.n >= 6 && !r.lap && !r.over && r.lines <= 2, `${tag}: cột nhóm 3 cấp tên dài: không chồng, không tràn, cấp 3 tối đa 2 dòng (${JSON.stringify(r)})`);
    await a.screenshot({ path: (process.env.SHOT || '/tmp') + `/payui-cat-${W}${touch ? 't' : ''}.png` }).catch(() => {});
    if (!touch) for (const k of ['F2', '/']) {
      await pg.fill('#q', 'ma cu 123'); await pg.evaluate(() => document.activeElement?.blur()); await w(100);
      await kb.press(k); await w(150);
      const sel = await pg.evaluate(() => { const e = document.activeElement; return e?.id === 'q' && e.selectionStart === 0 && e.selectionEnd === e.value.length && e.value.length > 0; });
      ok(sel, `${tag}: phím ${k} về ô tìm, tô đen chữ cũ (quét là thay luôn)`);
    }
    if (!touch) await pg.fill('#q', '');
  } catch (e) { ok(false, `${tag}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/payui-cat-${W}-err.png` }).catch(() => {}); }
  await ctx.close();
}
for (const [W, H] of [[1440, 900], [390, 844], [320, 640]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  await ctx.addInitScript(() => localStorage.setItem('spos.grid.shw.v1', JSON.stringify({ al: true, nt: false }))); /* bật dòng tên phụ trên ô hàng */
  const flat = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-pid]'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.fill('#q', NM); await w(700);
    /* dấu không bị cắt: ảnh vùng tên (rộng thêm 5px trên / dưới) giống hệt khi bỏ cắt dòng */
    const nm = pg.locator(`[data-pid="pu${T}"] [title="${NM}"]`).first();
    const b = await nm.boundingBox(), clip = { x: b.x, y: b.y - 5, width: b.width, height: b.height + 10 };
    const a1 = await pg.screenshot({ clip });
    await nm.evaluate((e) => { e.style.overflow = 'visible'; });
    const a2 = await pg.screenshot({ clip });
    await nm.evaluate((e) => { e.style.overflow = ''; });
    if (!a1.equals(a2)) { const fs = await import('node:fs'); fs.writeFileSync((process.env.SHOT || '/tmp') + `/payui-${W}-a1.png`, a1); fs.writeFileSync((process.env.SHOT || '/tmp') + `/payui-${W}-a2.png`, a2); }
    ok(a1.equals(a2), `${W}: tên "${NM}" trên ô hàng không bị cắt dấu`);
    const al = pg.locator(`[data-pid="pu${T}"] [data-testid=t-al]`).first();
    if (await al.count()) {
      const c = await al.boundingBox(), cl = { x: c.x, y: c.y - 5, width: c.width, height: c.height + 10 }, x1 = await pg.screenshot({ clip: cl });
      await al.evaluate((e) => { e.style.overflow = 'visible'; }); const x2 = await pg.screenshot({ clip: cl }); await al.evaluate((e) => { e.style.overflow = ''; });
      ok(x1.equals(x2), `${W}: tên lóng "Ống Ấm Ữ" không bị cắt dấu`);
    } else ok(false, `${W}: không thấy dòng tên lóng (cột hiển thị)`);
    await pg.locator(`[data-pid="pu${T}"]`).first().screenshot({ path: (process.env.SHOT || '/tmp') + `/payui-${W}-o.png` }).catch(() => {});
    await pg.getByRole('button', { name: 'Bill mới' }).click(); await w(400); /* 2 bill: thanh toán bill 2 → vẫn ở vị trí 2, bill mới trống (không nhảy về bill 1) */
    const bt = pg.getByTestId('btab'), nB = await bt.count(), b0 = (await bt.nth(nB - 1).innerText()).trim();
    await pg.fill('#q', NM); await w(600);
    await pg.locator(`[data-pid="pu${T}"]`).first().click(); await w(500);
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(400);
    ok(!await pg.locator('#py-save').count() && /^HOÀN TẤT/.test(await pg.locator('#py-ok').innerText()) && !/IN/.test((await pg.locator('#py-ok').innerText()).replace('HOÀN TẤT', '')), `${W}: Thanh toán chỉ còn nút "HOÀN TẤT", không còn "LƯU · không in"`);
    ok(await flat(), `${W}: hộp Thanh toán không tràn ngang`);
    if (W === 1440) { const t = (await pg.locator('#py-ok').innerText()).replace(/\s+/g, ' '); ok(/HOÀN TẤT · Enter/.test(t), `${W}: nút ghi phím tắt "HOÀN TẤT · Enter" · ${JSON.stringify(t)}`); }
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-see]', { timeout: 15000 }); await w(500);
    await pg.getByTestId('rcp-see').click(); await w(500);
    const sd = pg.getByTestId('rcp-see-doc');
    ok(await sd.isVisible() && (await sd.innerText()).includes(NM), `${W}: "Xem bill in" mở bill đúng khổ, có tên hàng`);
    ok(await flat(), `${W}: hộp Xem bill in không tràn ngang`);
    await pg.locator('[data-modal]').last().screenshot({ path: (process.env.SHOT || '/tmp') + `/payui-${W}-see.png` }).catch(() => {});
    await kb.press('Escape'); await w(300);
    ok(!await sd.count() && await pg.getByTestId('rcp-see').isVisible(), `${W}: Esc đóng Xem bill, hộp in còn`);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); }
    const sel = await bt.evaluateAll((l) => l.findIndex((e) => e.getAttribute('aria-selected') === 'true')), b1 = (await bt.nth(nB - 1).innerText()).trim();
    ok(await bt.count() === nB && sel === nB - 1 && !await pg.locator('[data-testid=line]').count(), `${W}: thanh toán xong tự vào bill mới trống tại chỗ (${b0} → ${b1}, ${nB} bill, đang chọn ${sel + 1})`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/payui-${W}-err.png` }).catch(() => {}); }
  await ctx.close();
}
/* người dùng 2026-11-20: bật / tắt ngày đổi giá lẻ trên ô hàng (Chủ / Người nhà; nhân viên không có) */
for (const [who, W] of [['Chủ', 1440], ['Chủ', 320], ['Lan', 1440]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: 800 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push('pd ' + e.message));
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.fill('#q', NM); await w(700);
    const tile = pg.locator(`[data-pid="pu${T}"]`).first();
    const dsp = async () => { for (let i = 0; i < 3; i++) { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } if (!await pg.getByTestId('dsp-cf').isVisible()) { await pg.getByTestId('dsp').click(); await w(400); } if (await pg.getByTestId('dsp-cf').isVisible()) return; } };
    await dsp();
    if (who === 'Lan') { ok(!await pg.getByTestId('dsp-pd').count() && !await tile.locator('[data-testid=t-pd]').count(), `${W} nhân viên: không có tuỳ chọn / dòng ngày đổi giá`); }
    else {
      ok(await tile.locator('[data-testid=t-pd]').count() === 1, `${W}: Chủ mới → kiểu ô "Chủ" (POS-20) bật sẵn ngày đổi giá`);
      await dsp(); await pg.getByTestId('dsp-pd').uncheck(); await kb.press('Escape'); await w();
      ok(!await tile.locator('[data-testid=t-pd]').count(), `${W}: tắt → không có dòng ngày đổi giá`);
      await dsp();
      await pg.getByTestId('dsp-pd').check(); await kb.press('Escape'); await w();
      const t = tile.locator('[data-testid=t-pd]');
      ok(await t.count() === 1 && /Giá đổi \d\d\/\d\d(\/\d\d)?\s*· hôm nay/.test(await t.innerText()), `${W}: bật → ô có "Giá đổi dd/mm · hôm nay" (POS-17 chip) (${await t.innerText().catch(() => '')})`);
      ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && await t.evaluate((e) => [...e.children].every((c) => c.getBoundingClientRect().right <= e.getBoundingClientRect().right + 1)), `${W}: dòng ngày đổi giá không tràn`);
      await tile.screenshot({ path: (process.env.SHOT || '/tmp') + `/payui-pd-${W}.png` }).catch(() => {});
      await pg.reload(); await w(1500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
      await pg.fill('#q', NM); await w(700);
      ok(await tile.locator('[data-testid=t-pd]').count() === 1, `${W}: tải lại vẫn nhớ (theo quầy)`);
      await dsp(); await pg.getByTestId('dsp-pd').uncheck(); await kb.press('Escape'); await w();
      ok(!await tile.locator('[data-testid=t-pd]').count(), `${W}: tắt → ô không còn dòng ngày đổi giá`);
    }
  } catch (e) { ok(false, `pd ${who} ${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/payui-pd-${W}-err.png` }).catch(() => {}); }
  await ctx.close();
}
/* người dùng 2026-11-20: tắt ô hàng (gõ tìm mới hiện) · đã chọn nhóm thì gõ tìm ra hàng trong nhóm lên đầu */
for (const W of [1440, 320]) {
  const ctx = await br.newContext({ viewport: { width: W, height: 800 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push('g ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const dsp = async () => { for (let i = 0; i < 3; i++) { await esc(); if (!await pg.getByTestId('dsp-g').isVisible()) { await pg.getByTestId('dsp').click(); await w(400); } if (await pg.getByTestId('dsp-g').isVisible()) return; } };
  const flat = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    ok(await pg.getByTestId('dsp-g').count() === 0 && await pg.locator('[data-pid]').count() > 0, `${W}: mặc định ô hàng hiện`);
    await dsp(); await pg.getByTestId('dsp-g').uncheck(); await kb.press('Escape'); await w();
    ok(!await pg.locator('[data-pid]').count() && await pg.getByTestId('g-off').isVisible() && await flat(), `${W}: tắt → lưới trống, có lời nhắc gõ tìm, không tràn`);
    await pg.getByTestId('g-off').screenshot({ path: (process.env.SHOT || '/tmp') + `/payui-goff-${W}.png` }).catch(() => {});
    await pg.fill('#q', NM); await w(700);
    ok(await pg.locator(`[data-pid="pu${T}"]`).count() === 1, `${W}: tắt ô hàng mà gõ tìm → hiện hàng khớp`);
    await kb.press('Escape'); await w(400);
    ok(!await pg.locator('[data-pid]').count(), `${W}: xoá tìm → lưới trống lại`);
    await pg.reload(); await w(1500); await esc();
    ok(!await pg.locator('[data-pid]').count() && await pg.getByTestId('g-off').count() === 1, `${W}: tải lại vẫn nhớ tắt`);
    await pg.getByTestId('g-off').getByRole('button', { name: 'Hiện lại ô hàng' }).click(); await w(500);
    ok(await pg.locator('[data-pid]').count() > 0, `${W}: nút "Hiện lại ô hàng" bật lại lưới`);
  } catch (e) { ok(false, `g ${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/payui-g-${W}-err.png` }).catch(() => {}); }
  await ctx.close();
}
{ /* ưu tiên nhóm: 2 hàng cùng chữ tìm, khác nhóm; chọn nhóm của hàng xếp sau → lên đầu, hàng kia vẫn còn */
  const K = 'Ưutiên' + T, P = (id, name, c) => ({ id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', warranty: 'Không', floor: 0, cat: c, barcode: '', base: 10000, costFix: 5000, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
  await call('POST', 'catalog/products', P('pq1' + T, K + ' a', 'dn-van'));
  await call('POST', 'catalog/products', P('pq2' + T, K + ' b', 'pua_b_1'));
  for (const id of ['pq1', 'pq2']) await call('POST', 'inventory/adjust', { why: 'x', lines: [{ pid: id + T, v: 5 }] });
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push('cat ' + e.message));
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    const order = () => pg.locator('[data-testid=grid] [data-pid]').evaluateAll((l) => l.map((e) => e.dataset.pid));
    await pg.fill('#q', K); await w(700);
    const o0 = await order(); ok(o0[0] === 'pq1' + T && o0.includes('pq2' + T), `chưa chọn nhóm: thứ tự theo chữ ${JSON.stringify(o0)}`);
    await pg.fill('#q', ''); await w(300);
    if (await pg.getByTestId('cat-slim').isVisible().catch(() => false)) { await pg.getByTestId('cat-slim').click(); await pg.waitForTimeout(200); } /* PSX-1 đợt 2: màn < 1366 cột nhóm thu gọn → mở */ 
    const a = pg.locator('aside[aria-label="Nhóm hàng"]');
    await a.locator('button[aria-pressed]', { hasText: /Thiết bị vệ sinh/ }).first().click(); await w(400);
    await pg.fill('#q', K); await w(700);
    const o1 = await order(); ok(o1[0] === 'pq2' + T && o1.includes('pq1' + T), `chọn nhóm rồi gõ tìm: hàng trong nhóm lên đầu, hàng nhóm khác vẫn có ${JSON.stringify(o1)}`);
    ok(/1 trong nhóm đã chọn lên đầu/.test(await pg.getByTestId('cat-pri').innerText().catch(() => '')), 'dòng kết quả ghi "1 trong nhóm đã chọn lên đầu"');
    await kb.press('Enter'); await w(600);
    ok(await pg.locator('[data-testid=line]').filter({ hasText: K + ' b' }).count() === 1, 'Enter thêm hàng trong nhóm (ô đầu)');
  } catch (e) { ok(false, `cat: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/payui-cat-err.png' }).catch(() => {}); }
  await ctx.close();
}
/* người dùng 2026-11-20: ô hàng "tồn 2 cuộn + 17.33333333396 mét" → làm tròn, dấu phẩy */
{ const R = 'pr' + T, RN = `Dây cuộn PR ${T}`;
  await call('POST', 'catalog/products', { id: R, code: 'PR-' + T, name: RN, alias: '', spec: '', brand: '', warranty: 'Không', floor: 0, cat: 'dn-van', barcode: '', base: 5000, costFix: 3000, units: [{ n: 'mét', f: 1 }, { n: 'cuộn', f: 100 }], saleUnit: 'cuộn', buyUnit: 'cuộn' });
  await call('POST', 'inventory/adjust', { why: 'x', lines: [{ pid: R, v: 217.33333333396 }] });
  for (const W of [1440, 320]) {
    const ctx = await br.newContext({ viewport: { width: W, height: 800 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
    pg.on('pageerror', (e) => errs.push('ton ' + e.message));
    try {
      await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
      await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
      while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
      await pg.fill('#q', RN); await w(700);
      const t = (await pg.locator(`[data-pid="${R}"]`).first().innerText()).replace(/\s+/g, ' ');
      ok(/(Tồn|T) 2 cuộn \+ 17,333 mét(\s|·|$)/.test(t), `${W}: ô hàng tồn làm tròn "2 cuộn + 17,333 mét" · ${(/(Tồn|T) [^·]*/.exec(t) || [''])[0]}`);
    } catch (e) { ok(false, `ton ${W}: lỗi ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }
}
/* "sửa tồn cuộn": hàng cắt lẻ 1 cuộn nguyên + 2 cuộn đã cắt còn 50 m → "Tồn 1 cuộn nguyên + 100 mét lẻ" (trước: "Tồn 2 cuộn") */
{ const C = 'pc' + T, CN = `Dây cắt PC ${T}`;
  await call('POST', 'catalog/products', { id: C, code: 'PC-' + T, name: CN, alias: '', spec: '', brand: '', warranty: 'Không', floor: 0, cat: 'dn-ong', barcode: '', base: 8000, costFix: 5000,
    units: [{ n: 'mét', f: 1 }, { n: 'cuộn', f: 100 }], saleUnit: 'cuộn', buyUnit: 'cuộn', cut: { roll: 100, keep: 1 } });
  await call('POST', 'inventory/rem-set', { pid: C, rem: [{ len: 50 }, { len: 50 }], rolls: 1, why: 'thử e2e' });
  for (const W of [1440, 320]) {
    const ctx = await br.newContext({ viewport: { width: W, height: 800 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
    pg.on('pageerror', (e) => errs.push('cuon ' + e.message));
    try {
      await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
      await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
      while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
      await pg.fill('#q', CN); await w(700);
      const tile = pg.locator(`[data-pid="${C}"]`).first(), t = (await tile.innerText()).replace(/\s+/g, ' ');
      ok(/(Tồn|T) 1 cuộn nguyên \+ 100 mét lẻ/.test(t) && /Đoạn dở: 50 · 50 m/.test(t), `${W}: hàng cắt lẻ: "Tồn 1 cuộn nguyên + 100 mét lẻ" + đoạn dở 50 · 50 · ${(/Tồn[^·]*/.exec(t) || [''])[0]}`);
      ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && await tile.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${W}: ô không tràn`);
      if (W === 320) await tile.screenshot({ path: (process.env.SHOT || '/tmp') + '/payui-cuon-320.png' }).catch(() => {});
    } catch (e) { ok(false, `cuon ${W}: lỗi ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
