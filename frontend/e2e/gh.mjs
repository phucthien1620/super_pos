/* GH-1 hẹn giờ giao (hộp Giao hàng F8) · IN-1 K80 nhãn + nội dung cùng dòng · IN-2 tách Giao / Địa chỉ / Hẹn giao, phiếu giao SĐT chữ to (dữ liệu giả; "đồng ý IN-C1, IN-C2, GH-C1…C4").
   Chấm nhắc GH-2 và Đổi hẹn GH-1 cần máy chủ: e2e/gh-real.mjs. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const w = (t = 250) => pg.waitForTimeout(t), kb = pg.keyboard;
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  await pg.locator('[data-pid=keo]').click(); await w();
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('F8'); await pg.waitForSelector('[data-testid=sh-when]');
  ok(/Hôm nay.*Mai.*Chọn ngày/s.test(await pg.getByTestId('sh-when').innerText()) && !(await pg.locator('#sh-when [aria-checked=true], [data-testid=sh-when] [aria-checked=true]').count()), `${W}: F8 có ô Hẹn giao, chưa chọn sẵn ngày`);
  await pg.fill('#sh-when-t', '25:00'); await w(100);
  ok(await pg.getByTestId('sh-when').getByRole('alert').isVisible(), `${W}: giờ sai → báo ngay dưới ô`);
  await pg.click('#sh-when-d-mai'); await pg.fill('#sh-when-t', ''); await pg.click('#sh-when-p-Chiều'); await w(100);
  if (!(await pg.inputValue('#sh-p'))) await pg.fill('#sh-p', '0903 000 412');
  if (!(await pg.inputValue('#sh-a'))) await pg.fill('#sh-a', '12 Lê Lợi');
  await pg.click('#sh-ok'); await w(400);
  ok(/hẹn Chiều mai/.test(await pg.locator('[role=status], [data-testid=toast-err]').innerText()), `${W}: lưu → "hẹn Chiều mai"`);
  await kb.press('F8'); await pg.waitForSelector('[data-testid=sh-when]');
  ok(await pg.locator('#sh-when-d-mai').getAttribute('aria-checked') === 'true' && await pg.locator('#sh-when-p-Chiều').getAttribute('aria-pressed') === 'true', `${W}: mở lại: Mai + Chiều đang chọn`);
  await pg.fill('#sh-when-t', '9h'); await w(100); await pg.click('#sh-ok'); await w(400);
  ok(/hẹn 09:00 mai/.test(await pg.locator('[role=status], [data-testid=toast-err]').innerText()), `${W}: gõ "9h" → 09:00`);
  /* không cần gõ ":" : 1430 → 14:30, rời ô thì hiện lại 14:30; bàn phím số trên điện thoại */
  await kb.press('F8'); await pg.waitForSelector('[data-testid=sh-when]');
  ok(await pg.locator('#sh-when-t').getAttribute('inputmode') === 'numeric', `${W}: ô giờ mở bàn phím số`);
  await pg.fill('#sh-when-t', '1430'); await pg.locator('#sh-n').focus(); await w(100);
  ok(await pg.inputValue('#sh-when-t') === '14:30' && !(await pg.getByTestId('sh-when').getByRole('alert').count()), `${W}: gõ "1430" → ô hiện 14:30`);
  await pg.click('#sh-ok'); await w(400);
  ok(/hẹn 14:30 mai/.test(await pg.locator('[role=status], [data-testid=toast-err]').innerText()), `${W}: lưu → "hẹn 14:30 mai"`);
  await kb.press('F8'); await pg.waitForSelector('[data-testid=sh-when]'); await pg.fill('#sh-when-t', '930'); await pg.click('#sh-ok'); await w(400);
  ok(/hẹn 09:30 mai/.test(await pg.locator('[role=status], [data-testid=toast-err]').innerText()), `${W}: gõ "930" → 09:30`);
  /* IN-1 / IN-2: Mẫu in */
  await pg.goto(URL + '#/mau-in'); await w(400);
  if (W < 800) { const t = pg.locator('[data-t="Bill khách"]'); await t.scrollIntoViewIfNeeded(); }
  await pg.locator('[data-t="Bill khách"]').click(); await w();
  const kv = (lab, sz = 'K80') => pg.evaluate(([lab, sz]) => { const s = document.querySelector('.prt-' + sz + ' .prt-kv'); const k = [...(s?.querySelectorAll('.k') ?? [])].find((x) => x.textContent === lab); if (!k) return null; const v = k.nextElementSibling;
    return { same: Math.abs(k.getBoundingClientRect().top - v.getBoundingClientRect().top) < 2, v: v.textContent.replace(/\u00a0/g, ' '), /* IN-C5: SĐT / giờ dùng dấu cách không ngắt */ fw: getComputedStyle(v).fontWeight, fs: parseFloat(getComputedStyle(v).fontSize), kfs: parseFloat(getComputedStyle(k).fontSize) }; }, [lab, sz]);
  const k1 = await kv('Khách'), g = await kv('Giao'), a = await kv('Địa chỉ'), hz = await kv('Hẹn giao');
  ok(k1?.same && (await kv('Thu ngân'))?.same, `${W}: IN-1 K80 "Khách:", "Thu ngân:" cùng dòng với nội dung`);
  ok(g && /^Anh Tùng · 0903 412 555$/.test(g.v) && a && /^Công trình 45/.test(a.v) && hz?.v === '14:30 hôm nay', `${W}: IN-2 bill có giao: Giao (tên · SĐT) / Địa chỉ / Hẹn giao tách dòng · ${g?.v} | ${hz?.v}`);
  await pg.locator('[data-t="Phiếu giao hàng"]').click(); await w();
  const sd = await kv('SĐT'), dr = await kv('Người giao');
  ok(sd && sd.v === '0903 412 555' && +sd.fw >= 700 && sd.fs > sd.kfs && sd.same, `${W}: IN-2 phiếu giao: SĐT dòng riêng, chữ đậm to hơn (${sd?.fs} > ${sd?.kfs})`);
  ok((await kv('Người nhận'))?.v === 'Anh Tùng' && (await kv('Hẹn giao'))?.v === '14:30 hôm nay' && dr?.v === 'Anh Sáu · 0908 111 222', `${W}: IN-2 Người nhận, Hẹn giao, Người giao (kèm SĐT) mỗi thứ một dòng`);
  ok(await pg.locator(".prt-K80 .prt-tot > div.big").count() === 1, `${W}: phiếu giao một dòng tổng (GN-6: dòng nhỏ "(đã gồm phí giao)" không tính)`);
  ok(!errs.length, `${W}: không lỗi JS ` + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
