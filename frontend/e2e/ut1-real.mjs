/* UT-1 trên MÁY CHỦ THẬT (DUYỆT WIREFRAME ut-1.html W1–W4), 1280 / 390 / 320:
   Chủ cắm cờ qua Alt+I (chọn loại, lời gợi ý, ngày tự gỡ) → dấu tam giác góc ô POS / ô loại, không chữ · tìm: hàng có cờ lên trước khi khớp ngang nhau
   · nhân viên thấy lời gợi ý, không có nút cắm / gỡ, máy chủ chặn · giỏ không có dấu · Cài đặt tắt "lên trước" · Gỡ cờ. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), nv = await asUser('Lan');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van',
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', ...o });
const br = await chromium.launch(), errs = [];
const plus = (d) => { const x = new Date(Date.now() + 7 * 36e5 + d * 864e5); return x.toISOString().slice(0, 10); };
for (const W of (process.env.UT_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, N = 'Van UT ' + W + ' ' + T, A = 'ua' + W + T, B = 'ub' + W + T, C = 'uc' + W + T, K = 'uk' + W + T;
  await call('PUT', 'catalog/settings/attrDefs', [...(await call('GET', 'catalog')).attrDefs.filter((d) => d.key !== K), { key: K, label: 'Cỡ UT', pre: 'C', values: ['1', '2', '3'] }]);
  await call('POST', 'catalog/products', P({ id: A, code: 'UA' + W + T, name: N + ' hãng A', base: 1000 }));
  await call('POST', 'catalog/products', P({ id: B, code: 'UB' + W + T, name: N + ' hãng B', base: 1000 }));
  await call('POST', 'catalog/products', P({ id: C, code: 'UC' + W + T, name: N + ' hãng C', base: 1000,
    variants: { attrs: [{ key: K, label: 'Cỡ UT', pre: 'C', values: ['1', '2', '3'] }], price: { 1: 1000, 2: 2000, 3: 3000 }, stock: { 1: 0, 2: 0, 3: 0 } } }));
  await call('POST', 'inventory/adjust', { why: 'e2e ut1', lines: [{ pid: A, v: 5 }, { pid: B, v: 5 }, { pid: C, vid: '1', v: 5 }, { pid: C, vid: '2', v: 5 }, { pid: C, vid: '3', v: 5 }] });
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const lay = (s) => pg.evaluate((s) => {
    const bad = [], R = innerWidth;
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const z of document.querySelectorAll(s)) {
      for (const e of z.querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && b.right > R + 1) bad.push('lòi: ' + (e.innerText || e.getAttribute('aria-label') || e.tagName).slice(0, 30)); }
      for (const e of z.querySelectorAll('button, label')) if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).textOverflow !== 'ellipsis') bad.push('tràn: ' + e.innerText.slice(0, 30));
    }
    return [...new Set(bad)].slice(0, 5);
  }, s);
  const login = async (who, sw) => {
    if (sw) { await esc(); await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await kb.press('Alt+u'); } else await pg.goto(BASE + '#/');
    await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
  };
  const search = async (q) => { await pg.fill('[aria-label="Tìm hàng"]', q); await w(900); };
  const order = () => pg.locator('[data-pid]:not([data-testid=kid])').evaluateAll((xs) => [...new Set(xs.map((x) => x.dataset.pid))]);
  const info = async (id) => { await pg.locator(`[data-pid="${id}"]:not([data-testid=kid])`).first().click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).dispatchEvent('click'); await w(800); }; /* thông báo nổi có thể che menu */
  let s = '';
  try {
    s = 'Chủ đăng nhập';
    await login('Chủ');
    await search(N);
    const o0 = await order();
    ok(o0.indexOf(A) < o0.indexOf(B) && !(await pg.locator('[data-prio]').count()), `${W}: chưa cờ: A trước B (theo tên), không ô nào có dấu`);
    s = 'cắm cờ Alt+I';
    await info(B);
    await pg.getByTestId('ut-add').click(); await pg.waitForSelector('#ut-why'); await w(300);
    await pg.fill('#ut-why', 'tồn lâu, mời thay hãng A'); await pg.fill('#ut-until', plus(10));
    ok(!(await lay('[data-modal]')).length, `${W}: hộp cắm cờ không tràn ${(await lay('[data-modal]')).join(' | ')}`);
    await pg.locator('#ut-why').focus(); await kb.press('Enter'); await pg.waitForSelector('#ut-why', { state: 'detached' }); await w(500);
    const note = await pg.getByTestId('ut-note').innerText().catch(() => '');
    ok(/tồn lâu, mời thay hãng A/.test(note) && /cả hàng/.test(note) && /tự gỡ/.test(note), `${W}: Alt+I hiện "Gợi ý cho người bán" (${note.replace(/\n/g, ' ').slice(0, 90)})`);
    ok(!(await lay('[data-modal]')).length, `${W}: hộp thông tin có khối gợi ý không tràn ${(await lay('[data-modal]')).join(' | ')}`);
    await esc();
    s = 'cờ chọn loại';
    await info(C);
    await pg.getByTestId('ut-add').click(); await pg.waitForSelector('#ut-why'); await w(300);
    await pg.check('#ut-vs'); await w(200);
    ok(await pg.locator('#ut-ok').isDisabled(), `${W}: Chọn loại mà chưa tick loại nào → nút khoá`);
    await pg.locator('[data-testid=ut-vs] input[data-k="2"]').check(); await w(200);
    await pg.click('#ut-ok'); await pg.waitForSelector('#ut-why', { state: 'detached' }); await w(500); await esc();
    s = 'dấu + thứ tự';
    await search(N); await w(300);
    const o1 = await order();
    ok(o1.indexOf(B) < o1.indexOf(A) && o1.indexOf(C) < o1.indexOf(A), `${W}: có cờ: B, C lên trước A (${o1.map((x) => x.slice(0, 2)).join(',')})`);
    const tb = pg.locator(`[data-pid="${B}"]:not([data-testid=kid])`).first();
    const mk = await tb.evaluate((e) => { const a = getComputedStyle(e, '::after'); return { c: a.content, w: a.width, bg: a.backgroundColor, t: e.innerText }; });
    ok(await tb.getAttribute('data-prio') !== null && mk.c === '""' && mk.w === '12px' && !/ưu tiên|HOT/i.test(mk.t), `${W}: ô B có dấu tam giác 12px góc, không chữ (${JSON.stringify(mk).slice(0, 80)})`);
    ok(await pg.locator(`[data-pid="${A}"][data-prio]`).count() === 0, `${W}: ô A không có dấu`);
    ok(await tb.getAttribute('title') === 'Xem ghi chú: Alt+I', `${W}: rê chuột: "Xem ghi chú: Alt+I"`);
    await search(N + ' hãng C c2'); await w(300);
    const kids = await pg.locator(`[data-testid=kid][data-pid="${C}"]`).evaluateAll((xs) => xs.map((x) => x.dataset.vid + ':' + (x.dataset.prio ? 1 : 0)));
    ok(kids.includes('2:1') && !kids.some((x) => x !== '2:1' && x.endsWith(':1')), `${W}: ô loại: chỉ C2 có dấu (${kids})`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ut1-pos-${W}.png` }).catch(() => {});
    s = 'giỏ không dấu';
    await search(N + ' hãng B'); await pg.locator(`[data-pid="${B}"]:not([data-testid=kid])`).first().click(); await w(600);
    ok(await pg.locator('[data-testid=line]').count() > 0 && await pg.locator('[data-testid=line] [data-prio], [data-testid=line][data-prio]').count() === 0, `${W}: dòng giỏ không có dấu`);
    s = 'Hàng hoá lọc Có cờ';
    await esc(); await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1200); await esc();
    let chip;
    if (ph) { await pg.click('#b-lo'); await w(400); chip = await pg.locator('[data-st=prio]').innerText(); await pg.click('[data-st=prio]'); await w(400); await pg.getByTestId('lo-ok').click(); await w(500); }
    else { await pg.getByTestId('b-filter').click(); await w(300); chip = await pg.getByTestId('st-prio').innerText(); await pg.getByTestId('st-prio').click(); await w(600); if (await pg.locator('[role=menu]').count()) { await kb.press('Escape'); await w(200); } }
    const hh = await pg.locator(ph ? '#sp-l [data-id]' : '#sp-t tbody tr[data-id]:not(.vc)').evaluateAll((xs) => xs.map((x) => x.dataset.id));
    ok(/Có cờ ưu tiên\s*\d+/.test(chip ?? '') && hh.includes(B) && hh.includes(C) && !hh.includes(A) && (ph || /Có cờ ưu tiên/.test(await pg.getByTestId('filt-chips').innerText())), `${W}: Hàng hoá › Lọc › Có cờ ưu tiên (${chip.replace(/\s+/g, ' ')}): có B, C, không A`);
    const nb = pg.locator(ph ? `#sp-l [data-id="${B}"]` : `#sp-t tr[data-id="${B}"]:not(.vc) .nmr`).first();
    ok(await nb.getAttribute('data-prio') !== null && (ph || /Ưu tiên bán · tồn lâu/.test(await nb.getAttribute('title'))), `${W}: ${ph ? 'dòng' : 'ô tên'} B có dấu${ph ? '' : ', rê chuột thấy lời gợi ý'}`);
    ok(!(await lay('body')).length, `${W}: Hàng hoá lọc Có cờ không tràn ${(await lay('body')).join(' | ')}`);
    s = 'Báo cáo hàng có cờ'; // C4b (ut-1b.html)
    await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await w(1200); await esc();
    await pg.locator('[data-tab=hang]').click(); await pg.getByTestId('rp-prio').locator(`[data-prow="${B}"]`).waitFor({ timeout: 8000 });
    const rp = pg.getByTestId('rp-prio'), rb = rp.locator(`[data-prow="${B}"]`), rc = rp.locator(`[data-prow="${C}"]`);
    const tr = (await rb.innerText()).replace(/\s+/g, ' ');
    ok(/tồn lâu/.test(tr) && /\d+ ngày/.test(tr) && (/chưa có bán trước đó/.test(tr) || /[↑↓] \d+%/.test(tr)) && await rc.count() === 1 && !(await rp.locator(`[data-prow="${A}"]`).count()), `${W}: Báo cáo › Hàng có cờ: có B, C, không A ("${tr.slice(0, 90)}")`);
    ok(!(await lay('[data-testid=rp-prio]')).length, `${W}: khối Hàng có cờ không tràn ${(await lay('[data-testid=rp-prio]')).join(' | ')}`);
    if (process.env.SHOT) { await rp.scrollIntoViewIfNeeded(); await pg.screenshot({ path: `${process.env.SHOT}/ut1-rep-${W}.png` }).catch(() => {}); }
    await kb.press('Shift'); await rb.focus(); ok(await rb.evaluate((e) => e.matches(':focus-visible') && getComputedStyle(e).outlineStyle !== 'none'), `${W}: dòng có viền focus khi Tab tới`);
    await kb.press('Enter'); await w(1200);
    ok((await pg.evaluate(() => location.hash)).startsWith('#/hang-hoa'), `${W}: Enter ở dòng → mở Hàng hoá (${await pg.evaluate(() => location.hash)})`);
    await esc();
    await pg.evaluate(() => { location.hash = '#/'; }); await w(900); await esc();
    s = 'nhân viên';
    const r = await nv.call('POST', 'catalog/prio', { ids: [A], on: true }).catch((e) => e);
    ok(String(r?.message ?? r).match(/403|Chủ|quyền|forbidden/i), `${W}: nhân viên gọi API cắm cờ → bị chặn (${String(r?.message ?? JSON.stringify(r)).slice(0, 60)})`);
    await login('Lan', 1);
    await search(N); await info(B);
    ok(/tồn lâu/.test(await pg.getByTestId('ut-note').innerText().catch(() => '')) && !(await pg.getByTestId('ut-edit').count()) && !(await pg.getByTestId('ut-off').count()), `${W}: nhân viên thấy lời gợi ý, không có Sửa / Gỡ cờ`);
    await esc(); await info(A);
    ok(!(await pg.getByTestId('ut-add').count()) && !(await pg.getByTestId('ut-note').count()), `${W}: nhân viên: hàng không cờ → không có khối / nút cờ`);
    await esc();
    if (W === 1280) {
      s = 'Cài đặt tắt lên trước';
      await login('Chủ', 1);
      await pg.evaluate(() => { location.hash = '#/cai-dat?m=rule'; }); await w(1200);
      const cb = pg.locator('#ut-up');
      if (await cb.count()) {
        await cb.uncheck(); await w(800);
        await pg.evaluate(() => { location.hash = '#/'; }); await w(900); await esc(); await search(N);
        const o2 = await order();
        ok(o2.indexOf(A) < o2.indexOf(B), `${W}: tắt "lên trước" → về theo tên (A trước B)`);
        await pg.evaluate(() => { location.hash = '#/cai-dat?m=rule'; }); await w(1000); await pg.locator('#ut-up').check(); await w(800);
      } else ok(false, `${W}: không thấy công tắc #ut-up ở Cài đặt`);
      s = 'gỡ cờ';
      await pg.evaluate(() => { location.hash = '#/'; }); await w(900); await esc(); await search(N); await info(B);
      await pg.getByTestId('ut-off').click(); await w(800); await esc(); await search(N);
      ok(await pg.locator(`[data-pid="${B}"][data-prio]`).count() === 0 && !(await call('GET', 'catalog')).products.find((x) => x.id === B).prio, `${W}: Gỡ cờ → hết dấu, máy chủ bỏ cờ`);
    }
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ut1-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `UT1: ${fail} FAIL` : 'UT1: tất cả PASS');
process.exit(fail ? 1 : 0);
