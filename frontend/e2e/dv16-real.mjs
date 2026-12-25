/* DV-16 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-07, wireframe dv-16.html W1–W7) · 1280 / 390 / 320. Tên, số là ví dụ.
   W1 món ở NCC chờ báo giá: một khối "Ở ngoài" (đang ở đâu, NCC hẹn), nút chính đứng đầu, "Đang chuyển về" vào ⋯, ảnh thu gọn ·
   W2 dòng danh sách ghi từng món ("1 ở NCC") · W3 thẻ "Ở ngoài" + hàng con lọc Ở NCC · W4 điện thoại: ô tìm + Tiếp nhận một hàng ·
   W5 tiếp nhận "Thay vật tư" (vật tư + công, không kiểm tra) → Đang thay · W6 Chuyển sang Sửa chữa · W7 Bán hàng "Khách để máy lại" · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = String(Date.now() % 100000).padStart(5, '0');
const plus = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv'), dm = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const s3 = String(W).slice(-3), ph = `0917 ${T.slice(-3)} ${s3}`;
  const ctx = await br.newContext({ viewport: { width: W, height: W < 640 ? 760 : 860 }, ...(W < 640 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const wide = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dv16-${W}-${n}.png`, fullPage: true }).catch(() => {}) : null);
  const open = async (no) => { await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, no); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${no}"]`); await w(); } };
  let s = '';
  try {
    /* phiếu: món 1 gửi NCC chờ kiểm & báo giá (tự mang → ở NCC), món 2 chờ kiểm tra */
    const sc = await call('POST', 'svc/sc', { name: 'Anh Tư DV16 ' + W, phone: ph, hen: plus(10), items: [{ name: 'Máy mài DV16 ' + T, kind: 'sc', tt: 'Cũ', loi: 'không chạy' }, { name: 'Máy cắt DV16 ' + T, kind: 'sc', tt: 'Cũ', loi: 'kêu to' }] });
    await call('POST', `svc/sc/${sc.no}/step`, { i: 0, a: 'kiem' });
    await call('POST', `svc/sc/${sc.no}/step`, { i: 0, a: 'ngoai', to: 'Hãng DV16 ' + T, how: 'tay', xeAmt: 0, xeBy: 'ch', bao: 'Gọi điện', nhen: plus(3) });

    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();

    s = 'W4 + W3 + W2';
    await pg.evaluate(() => { location.hash = '#/dich-vu'; }); await w(1800); await esc();
    const [qb, nb] = [await pg.locator('#sc-q').boundingBox(), await pg.locator('#sc-new').boundingBox()];
    ok(Math.abs(qb.y - nb.y) < 6 && (W >= 640 || nb.height >= 44), `${W}: W4 ô tìm + nút Tiếp nhận một hàng (nút cao ${Math.round(nb.height)}px)`);
    await pg.click('[data-g=out]'); await w(300);
    ok(await pg.getByTestId('sc-out').isVisible(), `${W}: W3 thẻ "Ở ngoài" ở hàng đầu → hàng con Chờ gửi / Trên xe / Ở NCC / Đang về / Trễ hẹn`);
    await pg.click('[data-testid=sc-out] [data-g=ncc]'); await w(300);
    const row = pg.locator(`[data-sc="${sc.no}"]`);
    ok(await row.count() === 1, `${W}: W3 lọc "Ở NCC" ra phiếu ${sc.no}`);
    const tg = await row.getByTestId('sc-tags').innerText();
    ok(/1 ở NCC/.test(tg) && /1 cần kiểm tra/.test(tg), `${W}: W2 dòng ghi từng món: ${tg.replace(/\s+/g, ' ')}`);
    ok(!(await wide()), `${W}: danh sách không tràn ngang`);
    await shot('list');

    s = 'W1';
    await open(sc.no);
    const card = pg.locator(`[data-it="${sc.no}-1"]`);
    const out = await card.getByTestId('it-out').innerText();
    ok(/Ở NCC · chờ kiểm & báo giá/.test(out) && out.includes('NCC hẹn trả ' + dm(plus(3))) && !(await card.getByTestId('it-c6').count() > 1), `${W}: W1 một khối "Ở ngoài": đang ở NCC chờ kiểm & báo giá, NCC hẹn ${dm(plus(3))}`);
    const btns = await card.getByTestId('it-acts').locator(':scope > button, :scope > div > button').evaluateAll((a) => a.filter((x) => x.offsetParent).map((x) => ({ g: x.dataset.go || x.dataset.testid || '', pri: x.classList.contains('pri'), x: x.getBoundingClientRect().left, y: x.getBoundingClientRect().top })));
    const first = [...btns].sort((a, b) => a.y - b.y || a.x - b.x)[0];
    ok(first?.g === 'ngbg' && first.pri, `${W}: W1 nút chính "GHI BÁO GIÁ BÊN NGOÀI" đứng đầu (đầu: ${first?.g})`);
    ok(!(await card.locator('[data-testid=it-acts] > [data-go=c6-ve]').count()) && await card.getByTestId('it-more-0').count() === 1, `${W}: W1 "Đang chuyển về" (chưa báo giá) vào ⋯`);
    ok(!(await card.getByTestId('it-ph-0-add').count()), `${W}: W1 món đang ở NCC: không hiện dòng chụp ảnh lúc sửa`);
    ok(!(await wide()), `${W}: phiếu không tràn ngang`);
    await shot('ngoai');

    s = 'W5 Thay vật tư';
    await pg.evaluate(() => { location.hash = '#/?sc=new'; }); await w(900);
    await pg.fill('#sn-name', 'Cô Ba DV16 ' + W); await pg.fill('#sn-ph', `0918 ${T.slice(-3)} ${s3}`);
    await pg.click('#sn-free'); await w(200); await pg.fill('#sn-n-0', 'Máy khoan DV16 ' + T); await pg.fill('#sn-t-0', 'Trầy nhẹ');
    await pg.click('[data-ti="0"] [data-k=tv]'); await w(200);
    ok(!(await pg.getByLabel('Lỗi khách báo món 1').count()) && await pg.getByTestId('sn-tv-0').isVisible(), `${W}: W5 chọn "Thay vật tư": ẩn Lỗi khách báo, hiện bảng vật tư + công`);
    await pg.locator('[data-pt="0"]').click(); await pg.locator('[data-pm="0"]').click();
    await pg.focus('#sn-t-0'); await kb.press('Control+Enter'); await w(500);
    ok(/ít nhất một vật tư/.test(await pg.locator('[data-testid=sc-new] [role=alert]').innerText().catch(() => '')), `${W}: W5 chưa có vật tư / công → báo, chưa lưu`);
    await pg.fill('#sn-tvl-0', 'Keo dán ống'); await w(500); await kb.press('Enter'); await w(300);
    await pg.fill('#sn-tvc-0', '30000'); await pg.locator('#sn-tvc-0').press('Tab'); await w(200);
    const sum = await pg.getByTestId('sn-tvs-0').innerText();
    ok(/Khách trả khi lấy: [\d.]+đ/.test(sum) && await pg.locator('[data-testid=sn-tvt-0] [data-tvl]').count() === 1, `${W}: W5 ${sum.split('\n')[0]}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dv16-${W}-tn.png` });
    ok(!(await wide()), `${W}: hộp Tiếp nhận không tràn ngang`);
    await pg.focus('#sn-t-0'); await kb.press('Control+Enter'); await w(1800);
    const tv = (await call('GET', 'svc/sc?q=' + encodeURIComponent('Cô Ba DV16 ' + W)))[0];
    ok(tv?.items[0].tv && tv.items[0].st === 'xl' && tv.items[0].cong === 30000 && tv.items[0].lk.length === 1 && tv.items[0].lk[0].gia > 0, `${W}: W5 lưu ${tv?.no}: Thay vật tư · Đang thay · công 30.000 · đơn giá chốt`);
    await open(tv.no);
    const c2 = pg.locator(`[data-it="${tv.no}-1"]`);
    ok(/Thay vật tư/.test(await c2.getByTestId('it-kind').innerText()) && /2 Đang thay/.test(await c2.locator('[aria-current=step]').innerText().catch(() => '')) && await c2.locator('[data-go=xong]').isVisible(), `${W}: W5 thẻ món: Tiếp nhận → Đang thay, nút ĐÃ THAY XONG`);

    s = 'W6';
    await c2.locator('[data-go=tvsc]').click(); await w(300);
    await pg.click('#tvsc-ok'); await w(200);
    ok(/lỗi thấy thêm/i.test(await pg.getByTestId('tvsc-form').innerText()), `${W}: W6 chưa ghi lỗi thấy thêm → báo`);
    await pg.fill('#tvsc-t', 'cuộn dây cháy'); await kb.press('Enter'); await w(1500);
    const j = (await call('GET', 'svc/sc?q=' + tv.no))[0].items[0];
    ok(!j.tv && j.st === 'kiem' && j.loi === 'cuộn dây cháy' && j.cong === 30000, `${W}: W6 chuyển sang Sửa chữa → Kiểm tra, giữ vật tư + công làm báo giá lần 1`);
    ok(/Sửa chữa/.test(await c2.getByTestId('it-kind').innerText()), `${W}: W6 thẻ món đổi thành Sửa chữa`);

    if (W === 1280) {
      s = 'W7';
      await pg.evaluate(() => { location.hash = '#/'; }); await w(1500); await esc();
      await pg.fill('#q', 'Keo dán ống'); await w(500); await kb.press('Enter'); await w(500);
      await pg.locator('#q').focus(); await kb.press('F10'); await w(300); await kb.type('Công thay DV16 ' + T); await w(200); await kb.press('Enter'); await w(300);
      await pg.fill('#tc-pr', '40000'); await pg.focus('#tc-pr'); await kb.press('Enter'); await w(600);
      await pg.getByTestId('b-more').click(); await w(200);
      await pg.getByTestId('b-leave').click(); await w(500);
      ok(await pg.getByTestId('lv-box').isVisible() && /Tiền công/.test(await pg.getByTestId('lv-lines').innerText()), `${W}: W7 Thêm ▾ → "Khách để máy lại": vật tư + tiền công từ bill`);
      await pg.fill('#lv-n', 'Máy khoan W7 ' + T); await pg.fill('#lv-t', 'Cũ'); await pg.fill('#lv-cn', 'Chú Năm DV16'); await pg.fill('#lv-ph', `0919 ${T.slice(-3)} 128`);
      await pg.click('#lv-ok'); await w(2500);
      const l7 = (await call('GET', 'svc/sc?q=' + encodeURIComponent('Chú Năm DV16')))[0];
      ok(l7?.hen === plus(1) /* HEN-1 mặc định Mai */ && l7?.items[0].tv && l7.items[0].cong === 40000 && l7.items[0].lk.length === 1 && /dich-vu/.test(await pg.evaluate(() => location.hash)), `${W}: W7 lưu ${l7?.no}: phiếu Thay vật tư (công 40.000, 1 vật tư), mở màn Dịch vụ`);
      await pg.evaluate(() => { location.hash = '#/'; }); await w(1200);
      ok(!(await pg.locator('#cart-lines [data-line]').count()), `${W}: W7 bill đã chuyển thành phiếu (giỏ trống)`);
    }
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/dv16-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `DV-16: ${fail} FAIL` : 'DV-16: tất cả đạt'); process.exit(fail ? 1 : 0);
