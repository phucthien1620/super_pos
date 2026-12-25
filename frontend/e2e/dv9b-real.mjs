/* DV-9 trên MÁY CHỦ THẬT ("đồng ý DV-9C4…C7"), Chủ · 1440 / 768 / 390:
   C7 ba khối Tiếp nhận / Kiểm tra / Báo giá, "Lỗi kiểm tra được *" bắt buộc ở báo giá lần đầu, hiện ở khối Kiểm tra ·
   C4 chọn lại linh kiện = cộng 1, danh sách ghi "Đã chọn · N" · C5 bảng Linh kiện | SL | ĐVT | Thành tiền (điện thoại 2 dòng), so sánh có SL ·
   C6 Chép tin gửi khách (ô tin hiện ngay), Xem phiếu để chụp (Esc đóng, focus về nút) · lần cũ gấp lại. Tên / giá là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), { call: lan } = await asUser('Lan');
const T = Date.now() % 100000, hen = new Date(Date.now() + 3 * 864e5).toLocaleDateString('sv');
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [768, 1024], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  try {
    const s = await lan('POST', 'svc/sc', { name: `Chú Tư DV9b ${W} ${T}`, phone: '0917 ' + String(T).slice(-3) + ' ' + String(W).slice(-3), hen, items: [{ name: 'Máy bơm DV9b ' + T, kind: 'sc', tt: 'Trầy nắp', loi: 'rỉ nước' }] });
    const st = (c, a, b = {}) => c('POST', `svc/sc/${s.no}/step`, { i: 0, a, ...b });
    await st(lan, 'kiem');
    const open = async () => {
      await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, s.no); await w(400); await pg.reload(); await w(1800); await esc();
      if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${s.no}"]`); await w(); }
    };
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    await open();
    const card = pg.locator(`[data-it="${s.no}-1"]`);
    ok((await card.locator('[data-blk]').evaluateAll((es) => es.map((e) => e.dataset.blk).join(','))) === 'nhan' && /rỉ nước/.test(await card.getByTestId('it-loi').innerText()),
      `${W}: C7 · SCX-1 khối Tiếp nhận (bước chưa tới không hiện), lỗi khách báo ở khối Tiếp nhận`);
    /* C7 lỗi kiểm tra được bắt buộc */
    await card.locator('[data-go=bg]').click(); await w();
    ok(await pg.evaluate(() => document.activeElement?.id === 'bg-kt') && await pg.inputValue('#bg-kt') === '', `${W}: C7 báo giá lần đầu: focus "Lỗi kiểm tra được *" trống (không lấy lỗi khách báo)`);
    await pg.click('#bg-ok'); await w(300);
    ok(/Ghi lỗi kiểm tra được/.test(await card.locator('[role=alert]').innerText()) && await pg.evaluate(() => document.activeElement?.id === 'bg-kt'), `${W}: C7 thiếu lỗi kiểm tra → báo lỗi, không lưu, focus lại ô`);
    await pg.fill('#bg-kt', 'phốt cơ khí mòn'); await pg.fill('#bg-c', '150000'); await kb.press('Tab');
    /* C4 */
    await pg.fill('#bg-l', 'Keo dán ống'); await w(500); await kb.press('Enter'); await w(300);
    await pg.fill('#bg-l', 'Keo dán ống'); await w(500);
    const opt = await pg.locator('#bg-l-l [role=option]').first().innerText();
    ok(/Đã chọn · 1 lon/.test(opt), `${W}: C4 danh sách tìm ghi "Đã chọn · 1 lon" · ${opt.replace(/\s+/g, ' ').slice(0, 60)}`);
    await kb.press('Enter'); await w(300);
    ok(await card.locator('[data-testid=bg-form] tr[data-lk]').count() === 1 && await pg.inputValue('#bg-q-0') === '2' && /2 lon \(cộng 1\)/.test(await card.getByTestId('lk-msg').innerText())
      && await pg.evaluate(() => document.activeElement?.id === 'bg-l'), `${W}: C4 chọn lại = cộng 1 (một dòng SL 2, báo "cộng 1"), con trỏ vẫn ở ô tìm`);
    await pg.click('#bg-ok'); await w(1200);
    ok(/phốt cơ khí mòn/.test(await card.getByTestId('it-kt').innerText()), `${W}: C7 khối Kiểm tra: lỗi kiểm tra được`);
    /* C5 */
    const row = card.locator('[data-testid=it-bg] tr[data-lk]').first();
    const [nm, sl] = await row.locator('td').evaluateAll((es) => es.slice(0, 2).map((e) => e.getBoundingClientRect().top));
    const tx = (await row.innerText()).replace(/\s+/g, ' ');
    ok(/2 lon \d/.test(tx) && (W < 640 ? sl > nm + 5 : Math.abs(sl - nm) < 6) && /Tổng khách trả\s+\d/.test(await card.getByTestId('it-bg').innerText()),
      `${W}: C5 bảng linh kiện SL · ĐVT · tiền thẳng cột${W < 640 ? ' (điện thoại: tên dòng trên)' : ''} · ${tx.slice(0, 60)}`);
    /* C6 */
    await card.locator('[data-go=copy]').click(); await w(400);
    const cp = await card.locator('[data-copy]').inputValue();
    ok(/^BÁO GIÁ SỬA CHỮA\n/.test(cp) && /Lỗi kiểm tra được: phốt cơ khí mòn/.test(cp) && /: 2 lon = /.test(cp) && /TỔNG: [\d.]+đ/.test(cp) && !/0917/.test(cp), `${W}: C6 Chép tin gửi khách: tin nhiều dòng hiện ngay (không SĐT)`);
    await card.locator('[data-go=sheet]').click(); await w(400);
    const sh = pg.locator('[data-sheet]');
    ok(await sh.isVisible() && /TỔNG/.test(await sh.innerText()) && (await sh.boundingBox()).width <= W, `${W}: C6 Xem phiếu để chụp: phiếu nền trắng vừa màn hình`);
    await kb.press('Escape'); await w(300);
    ok(!(await sh.count()) && await pg.evaluate(() => document.activeElement?.dataset.go === 'sheet'), `${W}: C6 Esc đóng phiếu, focus về nút`);
    /* lần 2 · so sánh có SL, lần cũ gấp lại */
    const it0 = (await st(lan, 'dong', { who: '', how: 'Gọi điện' })).items[0];
    await st(call, 'ps', { cong: 200000, why: 'mở ra thấy cháy tụ đề', lk: it0.lk.map((x) => ({ ...x, q: 3 })), amts: it0.lk.map(() => 60000) });
    await open();
    ok(/Lỗi phát sinh lần 2: mở ra thấy cháy tụ đề/.test(await card.getByTestId('bg-why').innerText()), `${W}: C7 lỗi phát sinh lần 2`);
    const ch = (await card.locator('[data-testid=bg-cmp] tr[data-ch=doi]').first().innerText()).replace(/\s+/g, ' ');
    ok(W < 640 ? /SL 2 → 3 lon/.test(ch) : /lon 2 [\d.]+ 3 [\d.]+ Đổi/.test(ch), `${W}: C5 so sánh có SL từng lần · ${ch.slice(0, 60)}`);
    ok(!(await card.locator('[data-bg="1"]').evaluate((e) => e.open)) && await card.locator('[data-bg="2"]').evaluate((e) => e.open), `${W}: C7 lịch sử: lần 2 mở, lần 1 gấp lại`);
    await card.locator('[data-go=copy]').click(); await w(400);
    const cp2 = await card.locator('[data-copy]').inputValue();
    ok(/LẦN 2/.test(cp2) && /Lỗi phát sinh: mở ra thấy cháy tụ đề/.test(cp2) && /\(lần 1: 2\)/.test(cp2) && /tăng \+/.test(cp2), `${W}: C6 tin lần 2: lỗi phát sinh, SL lần trước, tổng tăng`);
    await card.screenshot({ path: (process.env.SHOT || '/tmp') + `/dv9b-${W}-card.png` }).catch(() => {});
    ok(await fit(), `${W}: không tràn ngang`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dv9b-${W}.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
