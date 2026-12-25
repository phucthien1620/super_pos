/* Lát E (DUYỆT MÔ TẢ Lát E; "đồng ý T-1…T-6"), dữ liệu giả: đối chiếu & chốt công nợ NCC + khách.
   E-1 hộp chốt (mặc định đến hôm qua, số xác nhận lệch → khoá CHỐT + ± Ghi điều chỉnh lệch điền sẵn, Enter đi ô → chốt) · E-2 Sổ nợ mặc định "Từ lần chốt",
   nợ đầu kỳ theo biên bản, lần sau kỳ tự nối tiếp · E-5 lịch sử chốt + in lại · E-6 Sổ nợ khách từ thẻ khách (Alt+A).
   Khoá kỳ (E-4) do máy chủ kiểm: xem late-real.mjs. NCC, khách là ví dụ. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const D = W >= 640, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const txt = (s) => pg.locator(s).first().textContent().then((x) => (x ?? '').replace(/\s+/g, ' '));
  const num = async (s) => Number((await txt(s)).replace(/\D/g, ''));
  const noH = () => ev(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.getBoundingClientRect().right <= innerWidth + 1));
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const modal = () => pg.locator('[data-modal]').last();
  await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '#/mua-hang'); await w(600);
  await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w();
  await pg.click('[data-sid=s1]'); await w();

  /* ---------- NCC ---------- */
  await pg.click('[data-nt=so]'); await w();
  ok(!(await pg.locator('[data-lk=ck]').count()) && (await pg.locator('[data-lk=all][aria-checked=true]').count()) === 1, 'chưa chốt: Sổ nợ mặc định Tất cả, chưa có kỳ "Từ lần chốt"');
  await kb.press('Alt+r'); await w();
  ok(/Chưa chốt lần nào/.test(await txt('[data-testid=rcn-last]')) && await pg.inputValue('#rcn-t') === iso(-1) && await ev(() => document.activeElement.id === 'rcn-amt'), 'Alt+R mở hộp chốt: chưa chốt, mặc định đến hôm qua, con trỏ ở ô số');
  const end = await num('[data-testid=rcn-end]');
  ok(end > 0 && Number((await pg.inputValue('#rcn-amt')).replace(/\D/g, '')) === end, 'số xác nhận điền sẵn = nợ cuối kỳ theo sổ');
  await pg.fill('#rcn-amt', String(end + 50000)); await w();
  ok(/Lệch \+50\.000đ/.test(await txt('[data-testid=rcn-lech]')) && await pg.isDisabled('#rcn-ok'), 'NCC xác nhận lệch +50.000 → báo lệch, khoá CHỐT');
  await pg.click('[data-testid=rcn-adj]'); await w();
  ok(await pg.inputValue('#adj-v') === '50.000' && await pg.inputValue('#adj-w') === 'Lệch khi đối chiếu' && await pg.inputValue('#adj-d') === iso(-1), '± Ghi điều chỉnh lệch: phiếu điều chỉnh điền sẵn Tăng 50.000, ngày cuối kỳ, lý do');
  await pg.click('[data-testid=adj-ok]'); await w(400);
  ok(await num('[data-testid=rcn-end]') === end + 50000 && !(await pg.locator('[data-testid=rcn-lech]').count()), 'ghi xong về hộp chốt: sổ mới khớp số NCC xác nhận');
  await pg.fill('#rcn-who', 'Chị Thảo kế toán'); await kb.press('Enter'); await w(100);
  ok(await ev(() => document.activeElement.id === 'rcn-note'), 'Enter: người xác nhận → ghi chú');
  await kb.type('Qua Zalo'); await kb.press('Enter'); await w(400);
  ok(/Đã chốt BB000001/.test(await toast()) && !(await pg.locator('[data-testid=rcn]').count()), 'Enter ở ghi chú = CHỐT → biên bản BB000001');
  ok((await pg.locator('[data-lk=ck][aria-checked=true]').count()) === 1 && /BB000001/.test(await txt('[data-testid=led-head]')) && await num('[data-testid=led-end]') === end + 50000, 'E-2 Sổ nợ mặc định "Từ lần chốt", nợ đầu kỳ theo biên bản');
  await pg.click('[data-testid=led-rcn]'); await w();
  ok((await txt('[data-testid=rcn-from]')).length > 0 && /BB000001/.test(await txt('[data-testid=rcn-sum]')) && /Lần chốt trước: BB000001/.test(await txt('[data-testid=rcn-last]')), 'lần sau: kỳ tự từ ngày sau ngày chốt, nợ đầu kỳ = số đã chốt');
  await pg.fill('#rcn-t', iso(-1)); await w();
  ok(/Đã chốt đến/.test(await txt('[data-testid=rcn-err]')) && await pg.isDisabled('#rcn-ok'), 'không chốt lại ngày đã chốt');
  ok(await noH(), 'không cuộn ngang (hộp chốt)');
  await kb.press('Escape'); await w();
  await pg.click('[data-nt=no]'); await w();
  ok((await pg.locator('[data-testid=rcn-hist] [data-bb=BB000001]').count()) === 1, 'E-5 lịch sử chốt ở tab Công nợ');
  await pg.click('[aria-label="In lại BB000001"]'); await w();
  ok(/BIÊN BẢN ĐỐI CHIẾU/.test(await txt('[data-modal]')) && /Chị Thảo kế toán xác nhận/.test(await txt('[data-modal]')), 'in lại biên bản: đúng người xác nhận');
  await kb.press('Escape'); await w();

  /* ---------- khách (E-6) ---------- */
  await pg.goto(URL + '#/'); await pg.waitForSelector('[data-pid]'); await w(400);
  const cart = async () => { if (!D && !(await pg.locator('#c-name').isVisible())) { await pg.locator('#q').focus(); await kb.press('Escape'); await kb.press('Alt+g'); await w(300); } };
  await cart(); await pg.locator('#c-name').click(); await w();
  await pg.getByLabel('Tìm khách').fill('anh tung'); await w();
  await modal().getByRole('button', { name: /Anh Tùng – thợ điện/ }).click(); await w();
  if (await pg.locator('[data-modal]').count()) { await modal().getByRole('button', { name: 'XÁC NHẬN' }).click(); await w(); }
  await cart(); await pg.locator('#c-name').click(); await w();
  const cd = Number((/([\d.]+)đ \/ hạn mức/.exec(await txt('[data-testid=cc-body]')) ?? [])[1]?.replace(/\./g, ''));
  await kb.press('Alt+a'); await w(400);
  ok(await pg.getByTestId('cled').isVisible() && await num('[data-testid=cl-end]') === cd, 'E-6 thẻ khách Alt+A → Sổ nợ khách, nợ cuối kỳ = nợ trên thẻ');
  await kb.press('Alt+r'); await w();
  ok(await pg.getByTestId('rcn').isVisible() && await pg.inputValue('#rcn-t') === iso(-1), 'Alt+R trong Sổ nợ khách → hộp chốt (chung với NCC)');
  await pg.fill('#rcn-who', 'Anh Tùng'); await kb.press('Enter'); await kb.press('Enter'); await w(400);
  ok(/Đã chốt BB000002/.test(await toast()) && (await pg.locator('[data-testid=cl-k] [data-lk=ck][aria-checked=true]').count()) === 1 && /BB000002/.test(await txt('[data-testid=cl-head]')), 'chốt khách → Sổ nợ khách về kỳ "Từ lần chốt"');
  ok((await pg.locator('[data-testid=rcn-hist] [data-bb=BB000002]').count()) === 1, 'lịch sử chốt trong Sổ nợ khách');
  ok(await noH(), 'không cuộn ngang (Sổ nợ khách)');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
