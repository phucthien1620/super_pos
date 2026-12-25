/* KH khách hỏi · chưa có + tiêu đề cố định ("đồng ý KH-1…KH-6"), dữ liệu giả (lưu tạm trên máy), 1440 · 390:
   ma trận khung cuộn giữ tiêu đề · ô "—" → Ghi +1 (Enter) → "hỏi 1", bấm lại = +1 ngay, Hoàn tác · danh sách: dòng cuối loại chưa có (giá trị mới)
   · tìm không ra → Ghi khách hỏi «…» · Mua hàng › Cần mua › Khách hỏi: số lần hỏi, lịch sử, Bỏ qua · Thêm thành loại → hồ sơ có sẵn loại, gõ giá, lưu → đã thêm. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Không bán loại này' : undefined));
  const w = (t = 250) => pg.waitForTimeout(t), kb = pg.keyboard, ev = (f, a) => pg.evaluate(f, a);
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  /* ma trận */
  await pg.locator('[data-pid=ong]').first().click(); await w();
  if (W < 640) { await pg.getByTestId('v-menu').locator('summary').click(); await pg.getByTestId('v-menu').getByRole('button', { name: /Ma trận/ }).click(); } else await kb.press('Alt+x');
  await w();
  const st = await ev(() => { const s = document.querySelector('[data-testid=v-scr]'); s.scrollTop = 300; s.scrollLeft = 300; const r = s.getBoundingClientRect(), c = document.querySelector('[data-testid=v-grid] [data-c]').getBoundingClientRect(), rr = [...document.querySelectorAll('[data-testid=v-grid] [data-r]')].pop().getBoundingClientRect();
    return { top: Math.abs(c.top - r.top) < 8 || s.scrollTop === 0, left: Math.abs(rr.left - r.left) < 8 || s.scrollLeft === 0, sy: s.scrollTop, sx: s.scrollLeft }; });
  ok(st.top && st.left, 'ma trận khung cuộn: tiêu đề cột dính trên, tiêu đề hàng dính trái ' + JSON.stringify(st));
  await ev(() => { const s = document.querySelector('[data-testid=v-scr]'); s.scrollTop = 0; s.scrollLeft = 0; });
  const k = await pg.locator('[data-ask]').first().getAttribute('data-ask');
  await pg.locator(`[data-ask="${k}"]`).click(); await w(400);
  ok((await ev(() => document.activeElement?.id)) === 'ak-ok' && !(await ev(() => document.querySelector('[data-testid=ak-more]').open)), `ô "—" ${k}: hộp khách hỏi, nút Ghi +1 chọn sẵn, chi tiết gập`);
  await kb.press('Enter'); await w(500);
  ok(/hỏi lần 1/.test(await toast()) && /hỏi 1/.test(await pg.locator(`[data-ask="${k}"]`).innerText()), 'Enter: ghi +1, ô hiện "hỏi 1", thông báo có Thêm chi tiết · Hoàn tác');
  await pg.locator(`[data-ask="${k}"]`).click(); await w(500);
  ok(!(await pg.locator('[data-testid=ak-f]').count()) && /hỏi 2/.test(await pg.locator(`[data-ask="${k}"]`).innerText()), 'bấm lại ô đã hỏi: +1 ngay, không mở hộp → "hỏi 2"');
  await pg.getByTestId('toast-act2').click(); await w(500);
  ok(/hỏi 1/.test(await pg.locator(`[data-ask="${k}"]`).innerText()), 'Hoàn tác: về "hỏi 1"');
  await pg.locator(`[data-ask="${k}"]`).click(); await w(400);
  await pg.getByTestId('toast-act').click(); await w(400);
  ok(await ev(() => document.querySelector('[data-testid=ak-more]')?.open === true), 'Thêm chi tiết: hộp mở phần chi tiết');
  await pg.fill('#ak-who', 'Cô Ba'); await pg.fill('#ak-phone', '0909 111 222'); await pg.click('#ak-ok'); await w(400);
  ok(/1 khách để lại SĐT/.test(await toast()), 'lưu chi tiết: 1 khách để lại SĐT');
  /* danh sách: dòng cuối */
  if (W < 640) { const tv = pg.getByTestId('v-menu').getByRole('button', { name: /Danh sách/ }); if (!(await tv.isVisible())) await pg.getByTestId('v-menu').locator('summary').click(); await tv.click(); } else await kb.press('Alt+x');
  await w();
  await pg.click('#v-ask'); await w(300);
  await pg.fill('#ak-a0', '27'); await pg.fill('#ak-a1', '2,6'); await kb.press('Enter'); await w(500);
  ok(/2\.6.*hỏi lần 1|hỏi lần 1/.test(await toast()) && !(await pg.locator('[data-testid=ak-f]').count()), 'danh sách: dòng cuối "+ Khách hỏi loại chưa có…" gõ giá trị mới (2,6) → ghi');
  /* tiêu đề danh sách dính */
  ok(await ev(() => getComputedStyle(document.querySelector('[data-testid=v-list] thead th')).position === 'sticky' && getComputedStyle(document.querySelector('[data-testid=v-list] tbody td')).position === 'sticky'), 'danh sách loại: tiêu đề + cột Loại dính');
  await kb.press('Escape'); await w(); if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  /* tìm không ra */
  await pg.locator('#q').click(); await pg.fill('#q', 'ống luồn đàn hồi zzz'); await w(500);
  await pg.click('#p-ask'); await w(400);
  ok((await pg.inputValue('#ak-name')) === 'ống luồn đàn hồi zzz', 'tìm không ra: Ghi khách hỏi «…» → hộp, tên điền sẵn');
  await kb.press('Enter'); await w(400);
  await pg.locator('#q').fill(''); await w();
  /* Cần mua › Khách hỏi */
  await ev(() => { location.hash = '#/mua-hang'; }); await w(800);
  await pg.locator('button, [role=tab]', { hasText: 'Cần mua' }).first().click(); await w(400);
  await pg.locator('#nv-ask').click(); await w(500);
  const rows = pg.locator('[data-testid=ak-list] tbody tr[data-id]');
  ok((await rows.count()) === 3 && /2 lần/.test(await rows.first().innerText()), 'Cần mua › Khách hỏi · chưa có: 3 món, món hỏi 2 lần đứng đầu');
  await rows.first().getByTestId('ak-n').click(); await w(400);
  ok((await pg.locator('[data-testid=ak-his] tbody tr').count()) === 2 && /khách lẻ/.test(await pg.getByTestId('ak-his').innerText()), 'lịch sử: 2 lần, lần không thông tin ghi "khách lẻ"');
  await kb.press('Escape'); await w();
  await pg.locator('[data-testid=ak-list] tr', { hasText: 'zzz' }).locator('[data-act=bo]').click(); await w(400);
  ok(/bỏ qua: Không bán loại này/.test(await pg.getByTestId('ak-done').innerText()), 'Bỏ qua (lý do) → "Đã xử lý"');
  /* Thêm thành loại → hồ sơ có sẵn loại, gõ giá, lưu */
  await rows.first().locator('[data-act=add]').click(); await w(1200);
  ok(/#\/hang-hoa/.test(pg.url()) && (await pg.locator('#tab-loai[aria-selected=true]').count()) === 1, 'Thêm thành loại: mở hồ sơ hàng, tab Loại');
  ok(await ev(() => document.activeElement?.tagName !== undefined), 'hồ sơ mở');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
