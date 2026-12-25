/* BDH-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-23, wireframe bdh-1.html), 1280 / 390 / 320. Tên, số là ví dụ.
   C2 lập đơn từ giỏ: 2 câu (hôm nay lấy phần có sẵn? · phần còn lại hẹn ngày) + tóm tắt Hôm nay / Sau → máy chủ lần 1 + lần 2 hẹn ngày ·
   C3 Việc cần làm: BG sắp hết hạn → "Gọi khách" + ô Kết quả gọi (Hẹn lại 3 ngày · Khách không lấy + lý do) · BG đã chốt → "Đưa vào giỏ" ·
   C4 Sửa tên khách (báo tên gần giống, giữ tên cũ để tìm, lịch sử) · Sửa tên NCC (1280) · không tràn. C1 (ô NCC báo giá) ở gp-real. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const keo = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
const NP = { id: 'bdh' + T, code: 'BDH-' + T, name: `Van chờ hàng BDH ${T}`, alias: '', spec: '', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, base: 50000, cat: 'dn-van' };
await call('POST', 'catalog/products', NP); /* tồn 0 → phần chờ hàng */
const doc = async (no) => (await call('GET', 'docs')).find((d) => d.no === no);
const br = await chromium.launch(), errs = [];
for (const W of (process.env.BDH_W || '1280,390,320').split(',').map(Number)) {
  const ph = W < 500, tag = `${W}-${T}`;
  const mk = (n) => call('POST', 'sales/customers', { name: n, type: 'than', group: 'Lẻ', member: false, phone: '08' + String(T).padStart(5, '0') + (globalThis.sdtN = (globalThis.sdtN || 500) + 1), limit: 0, debt: 0, points: 0, notes: [], billOpts: {} });
  const A = await mk(`Chị Lan BDH ${tag}`), B = await mk(`Lan Q8 BDH ${tag}`);
  const Q = (days) => call('POST', 'docs', { kind: 'quote', cid: A.id, lines: [{ pid: 'keo', vid: null, unit: keo.saleUnit, qty: 2, price: keo.base }], days }).then((r) => r.doc);
  const qn = await Q(1), qx = await Q(1), qw = await Q(5);
  await call('POST', `docs/${qw.no}/act`, { a: 'result', cq: [2] });
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard;
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (x) => x.accept());
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const lay = () => pg.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll('[data-modal] *')) { const b = e.getBoundingClientRect(); if (b.width && b.right > innerWidth + 1 && !e.closest('.overflow-x-auto')) bad.push(e.tagName + '.' + String(e.className).slice(0, 30)); }
    return [...new Set(bad)].slice(0, 5);
  });
  const tx = (s) => pg.locator(s).first().textContent().then((x) => (x ?? '').replace(/\s+/g, ' '));
  const add = async (q) => { await pg.locator('#q').click(); await pg.fill('#q', q); await w(700); await kb.press('Enter'); await w(900); };
  const shot = (n) => process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/bdh-${n}-${W}.png`, fullPage: true }).catch(() => {}) : null;
  let st = '';
  try {
    st = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();

    st = 'C2 lập đơn từ giỏ';
    await pg.locator('#q').focus(); await kb.press('F4'); await w(400); await kb.type(A.name); await w(500); await pg.locator('[data-testid=cust-list] button', { hasText: A.name }).click(); await w(500);
    await add('keo'); await esc(); await add(NP.code); await esc();
    if (W < 1024 && !(await pg.getByTestId('b-more').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); }
    await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); await pg.waitForSelector('#qe-save'); await w(300);
    await pg.click('#qe-k-order'); await w(300);
    ok(/Hôm nay khách lấy luôn phần có sẵn\?/.test(await tx('[data-testid=qe-b1]')) && !(await pg.locator('text=Lần giao đầu').count()), `${W}: hộp đơn đặt hỏi "Hôm nay khách lấy luôn phần có sẵn?" (bỏ 3 nút lần giao đầu)`);
    ok((await tx('#qe-take-yes')).includes('lấy 1 món'), `${W}: nút "Có · lấy 1 món" (keo có sẵn, van chờ hàng)`);
    await pg.click('#qe-take-yes'); await w(200);
    await pg.fill('#rv-when', '2026-12-01'); await w(200);
    const sm = await tx('[data-testid=qe-sum]');
    ok(/Hôm nay · 1 món/.test(sm) && /Sau · hẹn 01\/12/.test(sm) && (await tx('[data-testid=qe-b1]')).includes('Phần còn lại (1 món chờ hàng)'), `${W}: tóm tắt Hôm nay · 1 món / Sau · hẹn 01/12 · ${sm.slice(0, 120)}`);
    let L = await lay(); ok(!L.length, `${W}: hộp lập đơn không tràn ${L.join(' | ')}`); await shot('qdoc');
    await pg.click('#qe-s-none'); await pg.click('#qe-save'); await w(2000);
    const od = (await call('GET', 'docs')).find((d) => d.kind === 'order' && d.cid === A.id);
    ok(od && od.batches.length === 2 && od.batches[0].lines[0].qty === 1 && od.batches[1].due === '2026-12-01' && od.lines.some((l) => l.wt === 1), `${W}: máy chủ: lần 1 lấy ngay keo · lần 2 hẹn 01/12 · dòng van đánh dấu chờ hàng`);
    ok((await tx('[data-testid=bill-src]').catch(() => '')).includes(od?.no + ' · lần 1'), `${W}: mở bill "lần 1" (không còn chữ đợt)`);
    await esc(); await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w(400);

    st = 'C3 Việc cần làm';
    await pg.locator('#q').focus(); await kb.press('Alt+j'); await pg.waitForSelector('[data-testid=rem-list]'); await w(800);
    const row = (no) => pg.locator(`[data-rid="d${no}"]`);
    ok((await row(qn.no).locator('[data-testid=rem-go]').textContent()) === 'Gọi khách' && /0\d{9}/.test(await row(qn.no).innerText()), `${W}: BG sắp hết hạn → nút "Gọi khách", dòng có SĐT`);
    ok((await row(qw.no).locator('[data-testid=rem-go]').textContent()) === 'Đưa vào giỏ', `${W}: BG khách đã chốt → "Đưa vào giỏ"`);
    await row(qn.no).locator('[data-testid=rem-go]').click(); await w(400);
    ok(await row(qn.no).getByTestId('rem-call-box').isVisible(), `${W}: Gọi khách → ô Kết quả gọi`);
    L = await lay(); ok(!L.length, `${W}: Việc cần làm + ô kết quả không tràn ${L.join(' | ')}`); await shot('rem');
    await row(qn.no).locator('[data-call=re3]').click(); await w(1200);
    ok((await doc(qn.no)).callOff === 3 && !(await row(qn.no).count()), `${W}: Hẹn lại 3 ngày → máy chủ ghi hẹn gọi, dòng tạm ẩn tới hẹn`);
    await row(qx.no).locator('[data-testid=rem-go]').click(); await w(300);
    await row(qx.no).locator('[data-call=lost]').click(); await row(qx.no).locator('select').selectOption('Giá cao'); await row(qx.no).locator('[data-call=lost-ok]').click(); await w(1200);
    const dx = await doc(qx.no);
    ok(dx.status === 'Không chốt' && dx.why === 'Giá cao' && !(await row(qx.no).count()), `${W}: Khách không lấy (Giá cao) → BG Không chốt, hết việc`);
    await esc();

    st = 'C4 sửa tên khách';
    await pg.goto(BASE + '#/doi-tac?kh=' + A.id); await pg.waitForSelector('[data-testid=dt-ren]'); await w(600);
    await pg.getByTestId('dt-ren').click(); await pg.waitForSelector('#nm-new'); await pg.fill('#nm-new', B.name); await w(300);
    ok((await tx('[data-testid=nm-dup]')).includes(B.name), `${W}: tên mới trùng / gần giống khách khác → báo "Đã có khách tên gần giống"`);
    const nn = `Lan Quận 8 BDH ${tag}`;
    await pg.fill('#nm-new', nn); await w(200);
    L = await lay(); ok(!L.length, `${W}: hộp sửa tên không tràn ${L.join(' | ')}`); await shot('ten');
    await kb.press('Control+Enter'); await w(1500);
    const a2 = await call('GET', 'sales/customers/' + A.id);
    ok(a2.name === nn && (a2.alias ?? '').includes(A.name), `${W}: máy chủ: tên mới + giữ tên cũ ở tên gọi khác (${a2.alias})`);
    ok((await tx('[data-testid=dt-det] h2')).includes(nn), `${W}: đầu hồ sơ hiện tên mới`);
    if (W < 1024 && await pg.getByTestId('dt-back').isVisible()) { await pg.getByTestId('dt-back').click(); await w(400); }
    await pg.fill('#dt-q', `Chị Lan BDH ${tag}`); await w(600);
    ok(await pg.locator(`[data-testid=dt-list] [data-cid="${A.id}"]`).count() === 1, `${W}: gõ tên cũ vẫn tìm ra khách`);
    await pg.locator(`[data-testid=dt-list] [data-cid="${A.id}"]`).click(); await w(500);
    await pg.getByTestId('dt-ren').click(); await pg.waitForSelector('[data-testid=nm-hist]', { timeout: 5000 });
    ok((await tx('[data-testid=nm-hist]')).includes(`"${A.name}" → "${nn}"`), `${W}: lịch sử đổi tên`);
    await esc();

    if (W === 1280) {
      st = 'C4 sửa tên NCC';
      const sid = (await call('POST', 'purchase/suppliers', { name: `NCC BDH ${T}`, phone: '027' + String(T).padStart(7, '0'), term: 30 })).id;
      await pg.goto(BASE + '#/doi-tac?ncc=' + sid); await pg.waitForSelector('[data-testid=sup-ren]'); await w(500);
      await pg.getByTestId('sup-ren').click(); await pg.fill('#nm-new', `NCC BDH mới ${T}`); await pg.getByTestId('nm-ok').click(); await w(1500);
      const s = (await call('GET', 'purchase')).sup.find((x) => x.id === sid);
      ok(s.name === `NCC BDH mới ${T}` && s.alias.includes(`NCC BDH ${T}`), `${W}: sửa tên NCC · tên cũ vào Tên gợi nhớ (${s.alias})`);
    }
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); await shot('err'); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `BDH: ${fail} FAIL` : 'BDH: tất cả PASS');
process.exit(fail ? 1 : 0);
