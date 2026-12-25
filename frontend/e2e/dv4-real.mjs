/* DV-4 trên MÁY CHỦ THẬT ("đồng ý DV-4C1…C4", wireframe dich-vu-4.html): Mẫu in › Dịch vụ (Ctrl+S, nhân viên chỉ xem) · Nhóm hàng / Hàng hoá: điều kiện BH riêng ·
   Tiếp nhận: phí từng món tự điền + "In khi lưu" (← →, máy nhớ, gửi đúng máy, phiếu in có điều kiện riêng + quy định chung) ·
   trả khách: giỏ POS có dòng phí (khách từ chối), món đồng ý sửa miễn phí → HĐ in "Đã miễn" + quy định chung · chống tràn 1440 + 390. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, WN = 'Không BH khi nứt do nắng ' + T;
const br = bang(await chromium.launch()), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  await call('PUT', 'catalog/settings/svcPrint', { war: 'Quy định gốc', ck: 0, how: 'mien', kh: false, bh: 0 });
  let ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t), jobs = [];
  const watch = (p) => { p.on('pageerror', (e) => errs.push(e.message)); p.on('request', (r) => { if (r.method() === 'POST' && /print\/jobs$/.test(r.url())) jobs.push(JSON.parse(r.postData())); }); };
  watch(pg);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = (root) => pg.evaluate((root) => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(root + ' *')].filter((e) => e.offsetParent && e.tagName !== 'INPUT' && e.tagName !== 'TEXTAREA' && !e.closest('.overflow-x-auto,.ttw,[role=tablist]'))
    .every((e) => e.scrollWidth <= e.clientWidth + 2 || getComputedStyle(e).overflowX !== 'visible'), root);
  const oneLine = (sel) => pg.evaluate((sel) => [...document.querySelectorAll(sel)].filter((x) => x.offsetParent).every((x) => new Set([...x.getClientRects()].map((r) => Math.round(r.top))).size <= 1), sel);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dv4-${W}-${n}.png` }) : null);
  const txt = (sel) => pg.locator(sel).first().innerText().catch(() => '');
  const login = async (who) => {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
  };
  try {
    await login('Chủ');
    /* C3 · Mẫu in › Dịch vụ */
    await pg.evaluate(() => { location.hash = '#/mau-in'; }); await w(1000);
    await pg.evaluate(() => { location.hash = '#/cai-dat?m=svc'; }); await w(1000); /* HT-2: điện thoại không có menu trên trang con → mở thẳng */
    await pg.fill('#sp-war', 'Không BH khi rơi vỡ, vào nước ' + T); await pg.fill('#sp-ck', '50000'); await kb.press('Tab');
    ok(await pg.locator('[data-how=mien][aria-checked=true]').count() === 1, `${W}: mặc định "Miễn phí kiểm tra" khi khách đồng ý sửa`);
    await kb.press('Control+s'); await w(900);
    const sp = (await call('GET', 'catalog')).svcPrint;
    ok(sp.war.endsWith(T) && sp.ck === 50000 && sp.how === 'mien', `${W}: Ctrl+S lưu Mẫu in › Dịch vụ → máy chủ`);
    ok(await noX('[data-testid=sp-edit]'), `${W}: tab Dịch vụ không tràn`);
    await shot('mau');
    /* Nhóm hàng: điều kiện BH riêng (nhóm của Keo dán ống) */
    const cat = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').cat;
    if (W === 1440) {
      await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1200);
      await (await pg.getByTestId('tab-dm').isVisible() ? pg.getByTestId('tab-dm') : pg.getByTestId('tab-ph')).click(); await pg.getByTestId('tab-nhom').click(); await w(500);
      const inp = pg.locator(`tr[data-cat="${cat}"] input[aria-label^="Điều kiện BH riêng"]`);
      await inp.fill(WN); await kb.press('Enter'); await w(2500); /* đồng bộ danh mục lên máy chủ */
      ok(((await call('GET', 'catalog')).cats.flatMap(function f(c) { return [c, ...(c.children ?? []).flatMap(f)]; }).find((c) => c.id === cat)?.cfg?.warN) === WN, `${W}: Nhóm hàng: gõ điều kiện BH riêng → máy chủ lưu`);
    }
    /* C3 · C4 Tiếp nhận (POS Alt+Z): phí tự điền, In khi lưu */
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1500); await esc();
    if (W < 1024) { await pg.reload(); await w(1500); await esc(); }
    await kb.press('Alt+z'); await w(800); await kb.press('Alt+z'); await w(800); /* DV-7B: lần 1 Món đang giữ, lần 2 tiếp nhận */
    await pg.fill('#sn-p', 'KEO-100'); await w(400); await kb.press('Enter'); await w(300); /* theo mã: bộ khác có thể tạo hàng cùng tên */
    await pg.click('#sn-free'); await w(200); await pg.fill('#sn-n-1', 'Máy mài DV4 ' + T);
    for (const i of [0, 1]) await pg.fill('#sn-t-' + i, 'Trầy');
    await pg.fill('#sn-name', 'Anh Bốn DV4'); await pg.fill('#sn-ph', '0977 ' + String(T).padStart(5, '0').slice(-3) + ' ' + String(W).slice(-3));
    ok((await pg.inputValue('#sn-fee-0')) === '50.000' && /theo Mẫu in · miễn nếu khách đồng ý sửa/.test(await txt('[data-ti="0"]')), `${W}: phí kiểm tra tự điền 50.000 theo Mẫu in`);
    await pg.locator('[data-pm][aria-checked=true]').focus(); await kb.press('ArrowRight'); await w(200);
    ok(await pg.locator('[data-pm=k80][aria-checked=true]').count() === 1, `${W}: In khi lưu: ← → đổi tem sang K80`);
    ok(await noX('[data-modal]') && await oneLine('[data-testid=sn-print] [role=radio], #sn-ok'), `${W}: hộp Tiếp nhận + dòng In khi lưu không tràn, nút không ngắt dòng`);
    await shot('tn');
    jobs.length = 0;
    await kb.press('Control+Enter'); await w(2500);
    await shot('saved');
    const s = (await call('GET', 'svc/sc?q=' + encodeURIComponent('Máy mài DV4 ' + T)))[0];
    ok(s && s.items.map((x) => x.fee).join() === '50000,50000' && s.items[0].wn === WN && s.items[0].pid === 'keo', `${W}: lưu: phí 2 món + điều kiện riêng theo nhóm (${s?.no} · ${JSON.stringify(s?.items.map((x) => [x.pid, x.fee, x.wn]))})`);
    const tn = jobs.find((j) => /phiếu tiếp nhận/.test(j.title)), tm = jobs.find((j) => /^tem /.test(j.title));
    ok(tn?.dev === 'k80' && tm?.dev === 'k80', `${W}: in phiếu ra K80, tem ra K80 (đúng lựa chọn)`);
    ok(tn && tn.html.includes('BH: ' + WN) && (tn.html.match(/Quy định bảo hành:/g) ?? []).length === 1 && tn.html.includes('Phí kiểm tra 50.000đ'), `${W}: phiếu tiếp nhận: điều kiện riêng dưới tên món, phí, quy định chung một lần`);
    await kb.press('Alt+z'); await w(800); await kb.press('Alt+z'); await w(800);
    ok(await pg.locator('[data-pm=k80][aria-checked=true]').count() === 1, `${W}: mở lại hộp Tiếp nhận: máy nhớ tem K80`);
    await pg.locator('[data-pm="tem"]').click(); await esc();
    /* trả khách: món 1 (Keo) đồng ý sửa → miễn · món 2 từ chối → thu phí */
    for (const [i, a, b] of [[0, 'kiem'], [0, 'bg', { cong: 100000, lk: [] }], [0, 'dong', { who: '' }], [0, 'xong'], [1, 'kiem'], [1, 'bg', { cong: 80000, lk: [] }], [1, 'tu']]) await call('POST', `svc/sc/${s.no}/step`, { i, a, ...(b ?? {}) });
    if (W === 1440) { await ctx.close(); ctx = await br.newContext({ viewport: { width: W, height: H } }); pg = await ctx.newPage(); kb = pg.keyboard; watch(pg); await login('Lan'); }
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, s.no); await w(1500);
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${s.no}"]`); await w(); }
    await pg.getByTestId('sc-tra').click(); await w(400);
    await pg.fill('#tr-sc', s.no);
    for (const i of [1, 2]) { await pg.fill('#tr-q', `${s.no}-${i}`); await kb.press('Enter'); await w(200); }
    await pg.click('#tr-ok'); await w(1500);
    const vg = pg.getByRole('button', { name: /Xem giỏ/ }); /* màn hẹp: giỏ thu lại */
    if (W < 1024 && await vg.count() && await vg.first().isVisible()) { await vg.first().click(); await w(500); }
    const cart = await pg.evaluate(() => document.body.innerText);
    ok(/Phí kiểm tra/.test(cart) && /150\.000/.test(cart), `${W}: giỏ POS: công 100.000 + phí kiểm tra món từ chối 50.000 = 150.000 (món đồng ý sửa miễn phí)`);
    jobs.length = 0;
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await pg.click('[data-testid=rcp-go]'); await w(1500); /* IN-7: xem trước → IN */
    const sv = (await call('GET', 'svc/sc?q=' + s.no))[0];
    ok(sv.items.every((x) => x.st === 'tra'), `${W}: HĐ lập → 2 món đã trả${W === 1440 ? ' (nhân viên, phí đủ: không hỏi PIN)' : ''}`);
    const hd = jobs.find((j) => /Bill khách|HD/.test(j.title)) ?? jobs[0];
    const hh = (hd?.html ?? '').replace(/\u00a0/g, ' '); /* bản in giữ số tiền liền chữ (dấu cách không ngắt) */
    ok(hh.includes(`Đã miễn phí kiểm tra ${s.no}-1 50.000đ`) && hh.includes('Quy định bảo hành: Không BH khi rơi vỡ') && hh.includes('BH: ' + WN),
      `${W}: HĐ in "Đã miễn phí kiểm tra", điều kiện riêng dưới dòng, quy định chung (${jobs.map((j) => j.title).join(' · ')})`);
    await esc();
    /* nhân viên: Mẫu in › Dịch vụ chỉ xem */
    if (W === 1440) {
      await pg.evaluate(() => { location.hash = '#/cai-dat?m=svc'; }); await w(1000); /* HT-2: điện thoại không có menu trên trang con → mở thẳng */
      ok(await pg.getByTestId('sp-view').isVisible() && !(await pg.locator('#sp-save').count()), `${W}: nhân viên: Mẫu in › Dịch vụ chỉ xem`);
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n').slice(0, 6).join(' | ')}`); await shot('err'); }
  await ctx.close();
}
await call('PUT', 'catalog/settings/svcPrint', { war: 'Không bảo hành khi rơi vỡ, vào nước, tự tháo. Hàng đã sửa được bảo hành sửa chữa 30 ngày kể từ ngày trả.', ck: 0, how: 'mien', kh: false, bh: 0 });
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `dv4-real: ${fail} FAIL` : 'dv4-real: ALL PASS');
process.exit(fail ? 1 : 0);
