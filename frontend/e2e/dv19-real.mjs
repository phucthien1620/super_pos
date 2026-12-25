/* DV-19 trên MÁY CHỦ THẬT ("DUYỆT WIREFRAME DV-19 và đồng ý code" 2026-12-08, dv-19.html W1–W5) · 1280 / 390 / 320. Tên, số là ví dụ.
   W2 Nhận về: tiền hãng tách công + vật tư, gõ giá khách (tuỳ) → tiền hãng = tổng vốn · W1 nút Giá khách (còn ô trống: nút chính) · F2 lấy gợi ý = vốn ·
   W4 Việc cần làm "Giá khách" · trả máy: dòng công / vật tư riêng, dòng chưa giá chặn thanh toán tới khi gõ (Enter trống = gợi ý) · vốn dòng HĐ theo cột Vốn ·
   W5 điện thoại: không tràn, nút ≥ 44px · không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = String(Date.now() % 100000).padStart(5, '0');
const get = async (no) => (await call('GET', 'svc/sc?q=' + no)).find((x) => x.no === no);
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const ctx = await br.newContext({ viewport: { width: W, height: W < 640 ? 760 : 860 }, ...(W < 640 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (x) => x.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const wide = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dv19-${W}-${n}.png`, fullPage: true }).catch(() => {}) : null);
  const open = async (no) => { await pg.evaluate((n) => { location.hash = '#/dich-vu?sc=' + n; }, no); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${no}"]`); await w(); } };
  const put = async (sel, v) => { await pg.fill(sel, String(v)); await pg.press(sel, 'Tab'); await w(150); };
  let s = '';
  try {
    /* món Sửa chữa báo giá 0đ (chưa có giá) → gửi NCC → NCC gửi về bằng nhà xe, khách chịu tiền xe 40.000 */
    const sc = await call('POST', 'svc/sc', { name: 'Bác Hai DV19 ' + W, phone: `0917 ${T.slice(-3)} ${String(W).slice(-3)}`, hen: '', items: [{ name: 'Cân ghế DV19 ' + T, kind: 'sc', tt: 'Cũ', loi: 'lệch cân' }] });
    const no = sc.no, c = `${no}-1`;
    for (const [a, b] of [['kiem', {}], ['bg', { cong: 0, lk: [], amts: [], kt: 'Hỏng cảm biến' }], ['dong', { who: '' }], ['gui', { to: 'NCC DV19 ' + T, how: 'tay' }]]) await call('POST', `svc/sc/${no}/step`, { i: 0, a, ...b });
    await call('POST', 'svc/c6', { items: [{ no, i: 0 }], to: 've', how: 'xe', nx: 'Xe DV19', nxp: '0909 111 222', xa: 40000, xby: 'kh' });

    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();

    s = 'W2 nhận về';
    await open(no);
    const it = pg.locator(`[data-it="${c}"]`);
    await it.locator('[data-go=ve]').click(); await w();
    await pg.fill('#v-q', c); await kb.press('Enter'); await w(200);
    await pg.click('[data-ck=co]'); await w(200);
    await put('#v-cost', 150000); await put('#vc-k0', 250000);
    await pg.click('#vc-add'); await w(200);
    ok(await pg.evaluate(() => document.activeElement?.id) === 'vc-n1', `${W}: W2 "+ Vật tư NCC" thêm dòng, focus ô tên`);
    await pg.fill('#vc-n1', 'Cảm biến tải DV19'); await put('#vc-v1', 320000);
    await pg.click('[data-hp=tm]'); await w(200);
    ok(/Tiền hãng = tổng cột vốn \(470\.000đ\)/.test(await pg.getByTestId('v-form').innerText()), `${W}: W2 tiền hãng = tổng vốn 470.000`);
    ok(!(await wide()), `${W}: W2 hộp nhận về không tràn`);
    const xb = await pg.locator('#vc-add').boundingBox(), del = await pg.locator('[data-testid=vc-r] button:visible').first().boundingBox();
    ok(W >= 640 || (xb.height >= 44 && del.height >= 44), `${W}: W5 nút cao ${Math.round(xb.height)} / ${Math.round(del?.height ?? 0)}px`);
    await shot('ve');
    await pg.click('#v-ok'); await w(1500);
    let e = (await get(no)).items[0].ext;
    ok(e.cost === 470000 && e.ct?.length === 2 && e.ct[0].k === 250000 && e.ct[1].k == null, `${W}: W2 lưu tiền hãng 470.000, 2 dòng, vật tư chưa có giá khách`);

    s = 'W1 giá khách';
    const gb = it.locator('[data-go=gk]');
    ok(/btn pri/.test(await gb.getAttribute('class')) && /1 chưa gõ/.test(await gb.innerText()), `${W}: W1 nút "Giá khách · 1 chưa gõ" là nút chính`);
    ok(/Chưa tính giá khách: Cảm biến tải DV19/.test(await it.getByTestId('it-gk').innerText()), `${W}: W4 món ghi "Chưa tính giá khách"`);
    await gb.click(); await w();
    ok(await pg.inputValue('#gk-kx') === '40.000', `${W}: W1 tiền xe: tính khách = phí xe thu khách 40.000`);
    await pg.focus('#gk-k1'); await kb.press('F2'); await w(200);
    ok(await pg.inputValue('#gk-k1') === '320.000', `${W}: W1 F2 lấy gợi ý = vốn`);
    ok(/Lãi tạm: 100\.000/.test(await pg.getByTestId('gk-lai').innerText()), `${W}: W1 lãi tạm 100.000`);
    ok(!(await wide()), `${W}: W1 bảng giá khách không tràn`);
    await shot('gk');
    await pg.fill('#gk-k1', ''); await kb.press('Tab'); await put('#gk-k0', 260000);
    await pg.focus('#gk-k0'); await kb.press('Control+Enter'); await w(1500);
    e = (await get(no)).items[0].ext;
    ok(e.ct[0].k === 260000 && e.ct[1].k == null, `${W}: W1 Ctrl+Enter lưu, còn ô trống vẫn lưu được`);

    s = 'W4 nhắc';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+j'); await pg.waitForSelector('[data-testid=rem-list]'); await w(800);
    const rl = await pg.getByTestId('rem-list').innerText();
    ok(rl.includes(no) && /Giá khách|Chưa tính giá khách/.test(rl), `${W}: W4 Việc cần làm có "Giá khách" ${c}` + (rl.includes(no) ? '' : ' · ' + rl.slice(0, 300).replace(/\s+/g, ' ')));
    await esc();

    s = 'W4 trả máy';
    await open(no);
    await pg.getByTestId('sc-tra').click(); await w(400);
    await pg.fill('#tr-sc', no); await pg.fill('#tr-q', c); await kb.press('Enter'); await w(200);
    await pg.click('#tr-ok'); await w(1500);
    const vg = pg.getByRole('button', { name: /Xem giỏ/ });
    if (W < 1024 && await vg.count() && await vg.first().isVisible()) { await vg.first().click(); await w(500); }
    const cart = await pg.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('[data-testid=line] input')].map((e) => e.value).join(' ')); /* TTN-1: thành tiền dòng giỏ là ô nhập */
    ok(/Vật tư .*Cảm biến tải DV19/.test(cart) && /Tiền xe gửi sửa ngoài/.test(cart) && /260\.000/.test(cart), `${W}: W4 giỏ: công 260.000 · tiền xe · dòng vật tư riêng`);
    ok(await pg.getByTestId('ln-gk').count() === 1, `${W}: W4 dòng vật tư "Chưa có giá khách" có ô gõ`);
    ok(!(await wide()), `${W}: W4 giỏ không tràn`);
    ok(await pg.evaluate(() => [...document.querySelectorAll('input[aria-label="Đơn giá"]')].every((e) => { const c = getComputedStyle(e), t = document.createElement('span'); t.style.font = c.font; t.textContent = '1.000.000'; document.body.append(t); const r = t.offsetWidth <= e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); t.remove(); return r; })), `${W}: W4 ô đơn giá chứa đủ 1.000.000 (không cắt số)`);
    await shot('bill');
    await kb.press('F9'); await w(800);
    ok(!(await pg.locator('#py-ok').count()), `${W}: W4 còn dòng chưa giá → chưa thanh toán được`);
    await pg.getByTestId('ln-gk').locator('input').focus(); await kb.press('Enter'); await w(500);
    ok(!(await pg.getByTestId('ln-gk').count()) && /320\.000/.test(await pg.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('[data-testid=line] input')].map((e) => e.value).join(' '))), `${W}: W4 Enter ô trống → lấy gợi ý 320.000 (Chủ)`);
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-go]'); await pg.click('[data-testid=rcp-go]'); await w(1500); await esc();
    const x = (await get(no)).items[0];
    ok(x.st === 'tra' && !!x.inv, `${W}: lập HĐ ${x.inv} → món đã trả`);
    const h = (await call('GET', 'sales/invoices?no=' + x.inv)).invoices?.find((y) => y.no === x.inv);
    const lc = (re) => h?.lines.find((l) => re.test(l.note ?? ''))?.c;
    ok(lc(/^Vật tư /) >= 320000 && lc(/^Tiền xe/) >= 40000 && lc(/^Sửa /) >= 150000, `${W}: vốn dòng HĐ: vật tư ${lc(/^Vật tư /)} · tiền xe ${lc(/^Tiền xe/)} · công ${lc(/^Sửa /)}`);
  } catch (e) { ok(false, `${W}: lỗi ở bước ${s}: ${e.message.split('\n')[0]}`); await shot('err'); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
await br.close();
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
