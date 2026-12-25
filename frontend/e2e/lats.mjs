/* Lát S (đồng ý 2026-10-17), dữ liệu giả: A1 tìm hàng con ở Hàng hoá · A2 tem SP không cắt tên · A3 POS đổi nhóm giá theo danh sách nhóm giá thật
   · A4 bậc thang không NaN · A5 nhãn giỏ "tồn n · thiếu m" · A6 hàng mới mặc định nhóm Chưa phân loại (bản giả: nhóm Khác, mã khac)
   · A7 cọc dư khi giao đủ (hộp Cọc dư) · B5 khách mua nhanh / thân thiết · B9 vốn mặc định cửa hàng */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 200) => pg.waitForTimeout(t);
const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
const go = async (h) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(); await pg.evaluate((x) => { location.hash = x; }, h); await w(400); };
await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

/* A3: F6 đi qua đủ nhóm giá của cửa hàng (bản giả có thêm "Nhân viên", danh sách cố định cũ chỉ Lẻ / Thợ / Đại lý) */
const seen = [];
for (let i = 0; i < 4; i++) { await kb.press('F6'); await w(150); seen.push((/Nhóm giá: ([^·\n]+?)(?=Nhóm giá|$)/.exec(await toast()) ?? [])[1]?.trim()); }
ok(seen.join('|') === 'Thợ|Đại lý|Nhân viên|Lẻ', 'A3 F6: Thợ → Đại lý → Nhân viên → Lẻ: ' + seen.join('|'));

/* A4: hộp thông tin hàng có bậc thang, nhóm "Nhân viên" chưa khai giá bậc → không NaN */
await pg.fill('#q', 'bang keo non'); await w(); await kb.press('Alt+i'); await w(400);
const info = await pg.locator('[data-modal]').last().innerText();
ok(/Bậc thang/.test(info) && /từ 10/.test(info) && !/NaN/.test(info), 'A4 thông tin Băng keo non: có bậc thang, không NaN');
await kb.press('Escape'); await w();

/* A5: bán quá tồn → nhãn gọn "tồn n · thiếu m" */
await pg.fill('#q', '999*bang keo non'); await w(); await kb.press('Enter'); await w(300);
const tags = await pg.locator('[data-testid=ln-tags]').allInnerTexts();
ok(tags.some((t) => /tồn 200 · thiếu 799/.test(t)) && !tags.some((t) => /Bán âm kho/.test(t)), 'A5 nhãn giỏ: "tồn 200 · thiếu 799", bỏ chữ "Bán âm kho": ' + tags.join(' | '));

/* B5: chọn khách: nút Khách mua nhanh; khách gõ tên/SĐT → "Lưu thành khách thân thiết" điền sẵn; không còn loại "hồ sơ nhẹ" */
await kb.press('F4'); await w(300);
let m = await pg.locator('[data-modal]').last().innerText();
ok(/Khách mua nhanh/.test(m) && !/Khách lẻ|hồ sơ nhẹ/.test(m), 'B5 hộp chọn khách: "Khách mua nhanh", không còn "Khách lẻ" / "hồ sơ nhẹ"');
await pg.getByRole('button', { name: '＋ tên, SĐT (giao hàng)' }).click(); await w();
await pg.getByLabel('Tên khách mua nhanh').fill('Chú Bảy'); await pg.getByLabel('SĐT khách mua nhanh').fill('0912 345 678'); await w();
ok(/Lưu khách này thành khách thân thiết/.test(await pg.getByTestId('cust-new').innerText()), 'B5 khách mua nhanh có tên/SĐT: nút "Lưu khách này thành khách thân thiết"');
await pg.getByTestId('cust-new').click(); await w(300);
m = await pg.locator('[data-modal]').last().innerText();
ok(/Thêm khách thân thiết/.test(m) && await pg.inputValue('#nc-n') === 'Chú Bảy' && await pg.inputValue('#nc-n0') === '0912 345 678' && !(await pg.locator('#nc-t').count()),
  'B5 hộp thêm khách: chỉ khách thân thiết (bỏ ô Loại), tên + SĐT điền sẵn');
ok(/Khách thành viên \(tích điểm\)/.test(m), 'B5 thành viên = công tắc tích điểm');
await pg.getByTestId('nc-save').click(); await w(300);
ok(/Đã tạo khách thân thiết: Chú Bảy/.test(await toast()), 'B5 tạo khách thân thiết, tự chọn cho bill');
while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }

/* A7: DH-0003 (cọc 500.000, đã trừ 72.000) lập bill phần còn lại → giao đủ, cọc dư → hỏi ngay hộp "Cọc dư" (3 cách), đơn giữ Hoàn tất */
await go('#/bao-gia'); await pg.waitForSelector('[aria-label="Danh sách phiếu"]'); await pg.getByRole('tab', { name: /Đơn đặt/ }).click(); await w();
await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: 'DH-0003' }).click(); await w();
await pg.click('#o-ship'); await w(); await pg.click('#b-now'); await w(800);
for (const b of await pg.locator('[data-testid=ln-read]').all()) { await b.click(); await w(100); } /* ghi chú khách phải đọc trước khi thu */
await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
await pg.locator('#py-ok').click(); await w(500);
await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w(600);
let cm = (await pg.locator('[data-modal]').count()) ? await pg.locator('[data-modal]').last().innerText() : '';
ok(/Cọc dư · DH-0003/.test(cm) && /giao đủ/.test(cm) && await pg.locator('#cl-hoan').isVisible() && await pg.locator('#cl-tt').isVisible() && await pg.locator('#cl-mat').isVisible(),
  'A7 bill cuối giao đủ, cọc còn dư → hỏi ngay "Cọc dư · DH-0003": hoàn cọc / giữ làm trả trước / khách bỏ cọc');
await pg.click('#cl-hoan'); await w(400);
if (await pg.locator('[data-modal]').count() && /PIN|Xác nhận/.test(await pg.locator('[data-modal]').last().innerText())) { await pg.locator('[data-modal]').last().getByRole('button').last().click(); await w(300); }
ok(/DH-0003 cọc dư · hoàn cọc \d/.test(await toast()), 'A7 hoàn cọc dư: ' + (await toast()).slice(0, 120));
await go('#/bao-gia'); await pg.getByRole('tab', { name: /Đơn đặt/ }).click(); await w(); await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: 'DH-0003' }).click(); await w();
cm = await pg.getByTestId('detail').innerText();
ok(/Hoàn tất/.test(cm) && /Xử lý cọc dư sau khi giao đủ: hoàn cọc 228\.000đ/.test(cm) && /Cọc còn \(Tiền mặt\)\s*0/.test(cm) && /đã trừ bill \/ xử lý 500\.000/.test(cm), 'A7 đơn vẫn Hoàn tất, nhật ký ghi hoàn cọc dư 228.000đ, cọc còn 0');

/* A6: Hàng hoá › Thêm hàng: nhóm mặc định */
await go('#/hang-hoa'); await kb.press('Alt+a'); await w(300);
ok(/Khác|Chưa phân loại/.test(await pg.inputValue('#e-cat')), 'A6 hàng mới: nhóm mặc định "' + await pg.inputValue('#e-cat') + '"');
await kb.press('Escape'); await w(300);
if (await pg.locator('[data-modal]').count()) { await kb.press('Enter'); await w(); }

/* A1: tìm theo giá trị loại / mã SP loại → hiện đúng dòng loại khớp, không cần mở */
await go('#/hang-hoa');
await pg.fill('#q', 'binh minh 27 1.8'); await w(300);
let vr = await pg.evaluate(() => [...document.querySelectorAll('#sp-t tr.vc')].map((r) => r.dataset.id + ':' + r.dataset.vid));
ok(vr.join(',') === 'ong:27-1.8', 'A1 "binh minh 27 1.8": chỉ hiện dòng loại Ø27/1.8: ' + vr.join(','));
await pg.fill('#q', 'binh minh 9'); await w(300);
vr = await pg.evaluate(() => [...document.querySelectorAll('#sp-t tr.vc')].map((r) => r.dataset.vid));
ok(vr.join(',') === '9-1.6', 'A1 "binh minh 9" (mã vạch hàng cha có chữ số 9): ra ngay Ø9, không phải gõ 99: ' + vr.join(','));
await pg.fill('#q', 'PVC-BM-21-16'); await w(300);
vr = await pg.evaluate(() => [...document.querySelectorAll('#sp-t tr.vc')].map((r) => r.dataset.vid));
ok(vr.join(',') === '21-1.6', 'A1 gõ mã SP loại PVC-BM-21-16 → đúng loại: ' + vr.join(','));
await pg.fill('#q', 'ong pvc'); await w(300);
ok(!(await pg.locator('#sp-t tr.vc').count()) && (await pg.locator('#sp-t tr[data-id=ong]').count()) === 1, 'A1 khớp ở hàng cha: không tự mở loại (như cũ)');
await pg.fill('#q', ''); await w();

/* A2: tem SP 35×22 in đủ tên dài (trước: cắt 22 ký tự → mất "x Senka") */
await go('#/hang-hoa'); await pg.fill('#q', 'day dien don'); await w(); await pg.press('#q', 'Enter'); await w(300);
await pg.fill('#e-name', 'Mũi Khoan Kim Loại Inox Senka'); await kb.press('Control+Enter'); await w(400);
await go('#/hang-hoa?tem=day&kind=sp'); await pg.waitForSelector('[data-testid=tem-prev]');
const nm = await pg.locator('[data-testid=tem-prev] .tm-n').first().innerText();
ok(nm.replace(/\s+/g, ' ') === 'Mũi Khoan Kim Loại Inox Senka', 'A2 tem SP: tên đủ (còn "x Senka"): ' + nm);
ok(await pg.locator('label', { hasText: 'Tên hàng' }).count() > 0 && !(await pg.locator('label', { hasText: 'Tên rút gọn' }).count()), 'A2 tuỳ chọn "Tên hàng" (bỏ chữ "Tên rút gọn")');
const fit = await pg.evaluate(() => { const n = document.querySelector('[data-testid=tem-prev] .tm-n'); return getComputedStyle(n).webkitLineClamp; });
ok(fit === '2', 'A2 tên tối đa 2 dòng (line-clamp 2)');
await kb.press('Escape'); await w();

/* B9: Mẫu in › Thông tin cửa hàng: cách tính vốn mặc định */
await go('#/mau-in'); await pg.click('nav [data-t=shop]'); await w();
ok(await pg.locator('[data-testid=shop-cm] input[type=radio]').count() === 2 && await pg.isChecked('#s-cm-bq'), 'B9 Thông tin cửa hàng: ô Cách tính giá vốn mặc định (Bình quân đang chọn)');
await pg.check('#s-cm-cd'); if (!(await pg.inputValue('#s-name'))) await pg.fill('#s-name', 'Ngũ kim thử'); await w();
ok(await pg.getByTestId('shop-dirty').isVisible(), 'B9 đổi → "Chưa lưu"');
await pg.click('#shop-save'); await w(300);
await go('#/hang-hoa'); await kb.press('Alt+a'); await w(300);
ok(/Theo nhóm: Cố định/.test(await pg.locator('#e-cm').innerText()), 'B9 hàng mới: cách tính vốn theo mặc định mới (Cố định): ' + (await pg.locator('#e-cm').innerText()).replace(/\s+/g, ' '));

ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
