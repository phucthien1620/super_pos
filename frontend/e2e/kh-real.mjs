/* KH khách hỏi · chưa có với MÁY CHỦ THẬT ("đồng ý KH-1…KH-6"). Chạy qua e2e/real.sh. Nhân viên (Lan) 390 · Chủ 1440.
   Lan: tìm không ra → Ghi khách hỏi (2 lần cùng tên → gộp) · danh sách loại: dòng cuối, loại chưa có + SĐT · Chủ: Cần mua › Khách hỏi (số lần, lịch sử)
   · Thêm thành loại → hồ sơ có sẵn loại, gõ giá, lưu → đã thêm + Cần mua · có tồn → Việc cần làm "Báo khách có hàng" → Đã báo · Thêm thành hàng mới: tên điền sẵn. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, NAME = 'ống luồn e2e ' + T, PH = '0909 ' + String(T).padStart(6, '0');
const br = bang(await chromium.launch()), errs = [];
const login = async (pg, who, hash) => {
  const kb = pg.keyboard;
  await pg.goto(BASE + hash); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
};
const toast = async (p) => (await p.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
/* nhân viên ghi */
const B = await edPg(await br.newContext({ viewport: { width: 390, height: 844 } })), w = (t = 500, p = B) => p.waitForTimeout(t);
B.on('pageerror', (e) => errs.push('Lan: ' + e.message));
try {
  await login(B, 'Lan', '#/');
  for (const i of [1, 2]) {
    await B.locator('#q').click(); await B.fill('#q', i === 1 ? NAME : NAME.toUpperCase()); await w(600);
    await B.click('#p-ask'); await w(400);
    if (i === 1) ok((await B.inputValue('#ak-name')) === NAME && (await B.evaluate(() => document.activeElement?.id)) === 'ak-ok', '390 Lan: tìm không ra → Ghi khách hỏi, tên điền sẵn, nút Ghi +1 chọn sẵn');
    await B.keyboard.press('Enter'); await w(900);
  }
  ok(/hỏi lần 2/.test(await toast(B)), '390 cùng tên (chữ hoa) lần 2 → gộp: hỏi lần 2');
  await B.fill('#q', 'ống pvc'); await w(600); /* bộ ghim của bộ khác có thể che ô hàng: tìm cho chắc */
  await B.evaluate(() => document.activeElement?.blur()); await B.keyboard.press('Alt+c'); await w(500); /* PK-1: tìm có kết quả vẫn ghi được */
  ok((await B.inputValue('#ak-name')) === 'ống pvc', '390 tìm có kết quả: Alt+C → hộp khách hỏi, tên = chữ gõ');
  await B.keyboard.press('Escape'); await w(300);
  await B.locator('[data-pid=ong]').first().click(); await w(800);
  await B.click('#v-ask'); await w(400);
  await B.fill('#ak-a0', '34'); await B.locator('[data-testid=ak-more] summary').click(); await w(200);
  await B.fill('#ak-who', 'Anh Tư'); await B.fill('#ak-phone', PH); await B.click('#ak-ok'); await w(900);
  ok(/Ø?34.*hỏi lần 1.*có SĐT/.test(await toast(B)), '390 danh sách loại: dòng cuối → loại Ø34 chưa có + SĐT khách: ghi');
  ok(await B.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '390 không tràn ngang');
} catch (e) { ok(false, '390 Lan lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await B.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + '/kh-real-lan.png' }).catch(() => {}); }
/* Chủ quyết */
const A = await edPg(await br.newContext({ viewport: { width: 1440, height: 900 } })), kb = A.keyboard;
A.on('pageerror', (e) => errs.push('Chủ: ' + e.message)); A.on('dialog', (d) => d.accept());
try {
  await login(A, 'Chủ', '#/mua-hang');
  await A.locator('button, [role=tab]', { hasText: 'Cần mua' }).first().click(); await w(500, A);
  await A.click('#nv-ask'); await w(900, A);
  const row = (t) => A.locator('[data-testid=ak-list] tbody tr', { hasText: t });
  ok(/2 lần/.test(await row(NAME).innerText()) && /1 khách/.test(await row(/(?<!\d)34(?!\d)/).innerText()), '1440 Chủ: Cần mua › Khách hỏi: ' + NAME + ' 2 lần · Ø34 có 1 khách để lại SĐT');
  await row(NAME).getByTestId('ak-n').click(); await w(700, A);
  ok((await A.locator('[data-testid=ak-his] tbody tr').count()) === 2 && /Lan/.test(await A.getByTestId('ak-his').innerText()), '1440 lịch sử: 2 lần, người ghi Lan');
  await kb.press('Escape'); await w(300, A);
  ok(await A.evaluate(() => getComputedStyle(document.querySelector('[data-testid=ak-list] thead th')).position === 'sticky'), '1440 bảng Khách hỏi: tiêu đề dính');
  /* Thêm thành loại */
  await row(/(?<!\d)34(?!\d)/).locator('[data-act=add]').click(); await w(1500, A);
  ok(/#\/hang-hoa/.test(A.url()) && (await A.locator('[data-testid=card-6][aria-expanded=true]').count()) === 1, '1440 Thêm thành loại: hồ sơ Ống PVC, khung Loại mở (HHM-1)');
  await A.locator('tr[data-k="34"] input[data-col=p]').fill('45000'); await A.click('#e-save'); await w(2500, A);
  const r = (await call('GET', 'purchase/asks?days=30')).find((x) => x.vk === '34');
  const need = (await call('GET', 'purchase')).need;
  ok(r?.st === 'them' && need.some((x) => x.pid === 'ong' && x.vid === '34' && /Khách hỏi/.test(x.src)), '1440 lưu loại Ø34 (giá 45.000) → món khách hỏi "đã thêm" + vào Cần mua');
  /* có tồn → báo khách */
  await call('POST', 'inventory/adjust', { why: 'Nhập e2e', lines: [{ pid: 'ong', vid: '34', v: 10 }] });
  await A.evaluate(() => { location.hash = '#/'; }); await w(1500, A);
  await A.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+j'); await w(1500, A);
  const ra = A.getByTestId('rem-ask');
  ok((await ra.count()) === 1 && (await ra.innerText()).includes(PH) && /Báo khách có hàng/.test(await ra.innerText()), '1440 Việc cần làm: "Báo khách có hàng" Ø34 · Anh Tư · SĐT');
  await ra.locator('[data-ev]', { hasText: PH }).getByRole('button', { name: 'Đã báo' }).click(); await w(900, A);
  ok(!(await A.locator('[data-testid=rem-ask] [data-ev]', { hasText: PH }).count()), '1440 Đã báo: hết nhắc');
  await kb.press('Escape'); await w(300, A);
  /* Thêm thành hàng mới */
  await A.evaluate(() => { location.hash = '#/mua-hang'; }); await w(1200, A);
  await A.locator('button, [role=tab]', { hasText: 'Cần mua' }).first().click(); await w(400, A); await A.click('#nv-ask'); await w(900, A);
  await row(NAME).locator('[data-act=add]').click(); await w(1500, A);
  ok((await A.inputValue('#e-name')) === NAME, '1440 Thêm thành hàng mới: hộp Hàng mới, tên điền sẵn');
} catch (e) { ok(false, '1440 Chủ lỗi: ' + e.message); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
