/* Danh mục TRỐNG (mới cài / vừa xoá sạch bằng resetall): mọi màn chính phải mở được, không trắng màn, không lỗi JS.
   Chạy qua e2e/real.sh với NOSEED=1 (SUITES=empty8 NOSEED=1 bash e2e/real.sh). Lỗi gốc: tab Nhóm hàng đọc cats[0] khi chưa có nhóm → trắng cả màn hình. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const w = (t = 250) => pg.waitForTimeout(t);
/* màn "trắng" = không còn nội dung nào trong #root */
const blank = () => pg.evaluate(() => (document.getElementById('root')?.innerText ?? '').trim().length < 5);
await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await pg.keyboard.type('204816', { delay: 20 });
await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(600);
while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await w(); }

for (const [h, name] of [['#/', 'Bán hàng'], ['#/hang-hoa', 'Hàng hoá'], ['#/mua-hang', 'Mua hàng'], ['#/bao-gia', 'Báo giá · Đặt hàng'], ['#/mau-in', 'Mẫu in'], ['#/nhap-xuat', 'Nhập / xuất dữ liệu']]) {
  await pg.evaluate((x) => { location.hash = x; }, h); await w(500);
  ok(!(await blank()) && !errs.length, `${name} với danh mục trống: có nội dung, không lỗi JS ${errs.join(' | ')}`);
  errs.length = 0;
}

/* Hàng hoá: lần lượt từng tab, nhất là Nhóm hàng */
await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(500);
for (const t of ['Nhóm hàng', 'Thuộc tính dùng chung', 'Dòng hàng', 'Bộ ghim', 'Sản phẩm']) {
  await pg.getByRole('tab', { name: new RegExp('^' + t) }).click(); await w(400);
  ok(!(await blank()) && !errs.length, `tab ${t}: không trắng màn, không lỗi JS ${errs.join(' | ')}`);
  errs.length = 0;
}
await pg.getByRole('tab', { name: /^Nhóm hàng/ }).click(); await w(300);
const rows = () => pg.locator('[data-testid=cat-t] tr[data-cat]').count();
ok(await rows() === 1 && (await pg.locator('[data-testid=cat-t] button[aria-label="Xoá nhóm Chưa phân loại"]').count()) === 1, 'A6 danh mục trống: tự có nhóm mặc định "Chưa phân loại" (không xoá được)');
ok(await pg.locator('[data-testid=cat-t] tr[data-cat] button[aria-label="Xoá nhóm Chưa phân loại"]').isDisabled(), 'A6 nút xoá nhóm Chưa phân loại bị khoá');

/* thêm nhóm đầu tiên rồi xoá lại: về trạng thái trống vẫn không trắng */
await pg.locator('[data-k=a]').click(); await w(300);
await pg.locator('#nc-n').waitFor();
await pg.keyboard.type('Điện nước'); await pg.keyboard.press('Enter'); await w(600);
ok(!(await blank()) && !errs.length && (await rows()) === 2, 'thêm nhóm đầu tiên: bảng có 2 nhóm (kèm Chưa phân loại), không lỗi ' + errs.join(' | '));
await pg.locator('[data-testid=cat-t] tr[data-cat] button[aria-label="Xoá nhóm Điện nước"]').click(); await w(500);
ok(!(await blank()) && !errs.length && (await rows()) === 1, 'xoá nhóm vừa thêm: còn nhóm Chưa phân loại, không trắng màn ' + errs.join(' | '));

/* thêm hàng mới khi chưa có nhóm nào: hồ sơ mở được (chưa chọn được nhóm) */
await pg.getByRole('tab', { name: /^Sản phẩm/ }).click(); await w(300);
await pg.locator('[data-k=a]').click(); await w(600);
ok(!(await blank()) && !errs.length && (await pg.locator('#e-name, [id^="e-"]').count()) > 0 && /Chưa phân loại/.test(await pg.inputValue('#e-cat')), 'Hàng mới khi danh mục trống: hồ sơ mở được, nhóm mặc định Chưa phân loại ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
