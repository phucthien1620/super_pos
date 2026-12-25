/* MH-13 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-06, wireframe mh-13.html W1–W8), 1280 / 390 / 320. Tên, số là ví dụ.
   W1 thanh lọc 2 hàng · ngày "30 ngày ▾" · nút lọc không ghi 0 · ô chọn Excel chỉ khi bấm "Chọn" · W2 chi tiết phiếu nhập bỏ cột trống/trùng, ẩn dòng 0, Còn nợ đỏ ·
   W3 điện thoại: 5 tab chia đều không cắt, thẻ dòng hàng, nút dính đáy · W4 Cần mua gọn · W5 NCC: Trả nợ + Nhập hàng + Thêm ▾ · W6 Trả NCC trống có nút tạo ·
   W7 hộp Nhập hàng điện thoại: một "?", thanh tổng ở đáy, nút 1 dòng · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const ph = W <= 760, ncc = `NCC MH13 ${W} ${T}`, sid = (await call('POST', 'purchase/suppliers', { name: ncc })).id;
  const pn = (await call('POST', 'purchase/receipts', { uid: `mh13${W}${T}`, sid, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 2, price: 20000, dT: '%', dV: 0, upd: false }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' })).no;
  const ctx = await br.newContext({ viewport: { width: W, height: ph ? 760 : 860 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t), txt = (s) => pg.locator(s).first().innerText().catch(() => '');
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { for (let i = 0; i < 5 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const noX = (root = 'body') => pg.evaluate((root) => [...document.querySelectorAll(root + ' *')].filter((e) => e.offsetParent && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName))
    .filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === 'visible' && getComputedStyle(e).textOverflow !== 'ellipsis').map((e) => e.tagName + '.' + String(e.className).slice(0, 40) + ' ' + e.scrollWidth + '/' + e.clientWidth + ':' + (e.innerText || '').slice(0, 30))
    .concat(document.documentElement.scrollWidth <= innerWidth + 1 ? [] : ['PAGE']), root).then((a) => { if (a.length) console.log('  tràn:', JSON.stringify(a.slice(0, 4))); return !a.length; });
  const at = async (h) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(500); await pg.evaluate((x) => { location.hash = x; }, h); await w(1600); };
  const tab = (n) => pg.getByRole('tab', { name: n }).first().click().then(() => w(700));
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/mh13-${W}-${n}.png` }).catch(() => {}) : null);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();

    s = 'W1 khung chung';
    await at('#/mua-hang');
    const fl = await pg.locator('[role=radiogroup][aria-label=Lọc] button').allInnerTexts();
    if (!ph) {
      ok(fl.length > 0 && !fl.some((t) => /\(0\)|\s0$/.test(t.trim())), `${W}: nút lọc không ghi số 0 (${fl.join(' | ')})`);
      ok(await pg.getByTestId('mr-btn').isVisible() && !(await pg.locator('#mr-hn').count()), `${W}: lọc ngày gọn "${(await txt('[data-testid=mr-btn]')).trim()}"`);
      await pg.getByTestId('mr-btn').click(); await w(200); await pg.click('#mr-7'); await w(300);
      ok(/7 ngày/.test(await txt('[data-testid=mr-btn]')) && !(await pg.locator('#mr-7').count()), `${W}: chọn 7 ngày → menu đóng, nút ghi "7 ngày"`);
      await pg.getByTestId('mr-btn').click(); await w(200); await pg.click('#mr-30'); await w(300);
      ok(!(await pg.getByTestId('pn-pick').count()), `${W}: chưa bấm "Chọn" → không có ô tick`);
      await pg.click('#pn-selmode'); await w(200);
      ok(await pg.getByTestId('pn-pick').first().isVisible(), `${W}: bấm "Chọn" → hiện ô tick xuất Excel`);
      await kb.press('Escape'); await w(200);
      ok(!(await pg.getByTestId('pn-pick').count()), `${W}: Esc → thoát chọn`);
    } else {
      const tb = await pg.evaluate(() => [...document.querySelectorAll('[role=tablist] [role=tab]')].slice(0, 5).map((e) => { const r = e.getBoundingClientRect(), sp = e.querySelector('span'); return [r.left >= 0 && r.right <= innerWidth + 1, r.height >= 44, sp ? sp.scrollWidth <= sp.clientWidth + 1 : true]; }));
      ok(tb.length >= 4 && tb.every((x) => x[0] && x[1]), `${W}: tab chia đều trong màn, cao ≥ 44px`);
      ok(tb.every((x) => x[2]), `${W}: chữ tab không bị cắt`);
      ok(!(await pg.locator('[data-testid=pur-viec]:visible').count()), `${W}: Việc mua hàng không chiếm hàng riêng`);
      await pg.click('#b-tools'); await w(300); await pg.click('#pn-selmode'); await w(300);
      ok(await pg.getByTestId('pn-pick').first().isVisible(), `${W}: ⋯ → Chọn → hiện ô tick`);
    }
    ok(await noX(), `${W}: trang Phiếu nhập không tràn`);
    await shot('list');

    s = 'W2 chi tiết phiếu nhập';
    await at('#/mua-hang?no=' + pn);
    const det = pg.getByTestId('pur-detail');
    const th = await det.locator('th').allInnerTexts();
    if (!ph) ok(th.includes('Thành tiền') && !th.includes('CK') && !th.includes('Giá sau CK'), `${W}: bảng bỏ cột CK / Giá sau CK trống-trùng (${th.join(' | ')})`);
    else ok(await pg.getByTestId('pn-cards').isVisible() && /2 lon × 20\.000/.test(await txt('[data-testid=pn-cards]')), `${W}: mỗi dòng một thẻ "${(await txt('[data-testid=pn-cards]')).replace(/\s+/g, ' ')}"`);
    const dt = await det.innerText();
    ok(!/CK tổng đơn/.test(dt) && /Còn nợ/.test(dt) && !/Đã trả\s/.test(dt), `${W}: khung tổng ẩn dòng bằng 0`);
    ok(/Trả nợ 40\.000/.test(await txt('[data-testid=pn-pay]')) && await pg.getByTestId('pn-pay').evaluate((b) => b.classList.contains('pri')), `${W}: nút chính "Trả nợ 40.000"`);
    if (ph) ok(await pg.getByTestId('pn-pay').evaluate((b) => getComputedStyle(b.parentElement).position === 'sticky'), `${W}: hàng nút dính đáy`);
    ok(await noX(), `${W}: chi tiết phiếu nhập không tràn`);
    await shot('det');

    s = 'W4 Cần mua';
    await at('#/mua-hang'); await tab(/Cần mua/);
    ok(await pg.evaluate(() => [...document.querySelectorAll('[id^=nv-]')].every((e) => { const r = e.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= 0; })), `${W}: 3 chế độ xem nằm trong màn`);
    if (!ph) { ok(await pg.getByTestId('nf-src').isVisible(), `${W}: nguồn gọn trong "Nguồn ▾"`); }
    else { await pg.click('#b-lo'); await w(400); ok(await pg.locator('[data-modal] [role=radiogroup][aria-label=Nguồn]').isVisible() && await pg.locator('[data-modal] #nf-cat').isVisible(), `${W}: nguồn / nhóm trong bảng Lọc`); await esc(); }
    ok(await noX(), `${W}: Cần mua không tràn`);
    await shot('need');

    s = 'W5 NCC';
    await tab(/Nhà cung cấp/); await pg.fill('#sup-q', ncc); await w(400); await pg.click(`[data-sid="${sid}"]`); await w(500);
    await pg.getByTestId('sup-more').click(); await w(300);
    ok(await pg.getByTestId('sup-rcn').isVisible() && await pg.getByTestId('sup-adj').isVisible() && await pg.getByTestId('sup-lt').isVisible(), `${W}: Thêm ▾ có Đối chiếu, Điều chỉnh nợ, Hàng tặng`);
    await kb.press('Escape'); await w(200);
    ok(await pg.getByRole('button', { name: 'Trả nợ' }).first().isVisible() && await pg.getByRole('button', { name: 'Nhập hàng' }).last().isVisible(), `${W}: 2 nút chính Trả nợ + Nhập hàng`);
    if (!ph) { await kb.press('Alt+r'); await w(500); ok(await pg.locator('[data-modal]').count() > 0, `${W}: Alt+R vẫn mở Đối chiếu`); await esc(); }
    ok(await noX(), `${W}: NCC không tràn`);
    await shot('ncc');

    s = 'W6 Trả NCC';
    await tab(/Trả NCC/);
    await pg.fill('input[aria-label=Tìm]', 'zzz-không-có'); await w(400);
    ok(!ph ? await pg.getByTestId('tn-empty').isVisible() : (await pg.getByTestId('lo-cnt').innerText()).startsWith('0'), `${W}: Trả NCC không có phiếu → ${ph ? '0 phiếu' : 'khung trống có nút + Trả NCC'}`);
    ok(await noX(), `${W}: Trả NCC không tràn`);

    s = 'W7 hộp Nhập hàng';
    await at('#/mua-hang?ncc=' + sid + '&do=pn'); await w(600);
    if (await pg.getByTestId('pn-pick').count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await w(800); }
    await pg.waitForSelector('#pn-f'); await pg.fill('#pn-f', 'keo'); await w(500); await kb.press('Enter'); await w(500);
    const qs = await pg.locator('[data-modal] button:visible', { hasText: /^\?$/ }).count();
    ok(ph ? qs === 1 : qs <= 2, `${W}: đầu hộp ${ph ? 'chỉ một' : 'tối đa hai'} nút "?" (${qs})`);
    const okb = pg.getByTestId('pn-ok'), bh = await okb.evaluate((b) => b.getBoundingClientRect().height);
    ok(bh <= 52, `${W}: nút nhập kho 1 dòng (cao ${Math.round(bh)}px): "${(await okb.innerText()).trim()}"`);
    if (ph) {
      ok(/1 dòng/.test(await txt('[data-testid=pn-sumbar]')), `${W}: thanh tổng ở đáy "${(await txt('[data-testid=pn-sumbar]')).replace(/\s+/g, ' ')}"`);
      await pg.getByTestId('pn-sumbar').click(); await w(700);
      ok(await pg.evaluate(() => document.activeElement?.id) === 'pn-pay', `${W}: chạm thanh tổng → tới ô Trả ngay`);
    }
    ok(await noX('[data-modal]'), `${W}: hộp Nhập hàng không tràn`);
    await shot('pn');
    await pg.getByRole('button', { name: 'Đóng', exact: true }).last().click(); await w(600); await esc();
    /* đóng hộp = tự lưu nháp (gửi máy chủ có trễ) → chờ rồi xoá qua API, để bộ e2e sau không gặp "Tiếp tục nháp?" */
    await w(3000);
    for (const d of (await call('GET', 'drafts')).filter((d) => d.kind === 'pn')) await call('DELETE', 'drafts/' + encodeURIComponent(d.id)).catch(() => {});
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n')[0]}`); await shot('err'); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `MH-13: ${fail} FAIL` : 'MH-13: tất cả đạt'); process.exit(fail ? 1 : 0);
