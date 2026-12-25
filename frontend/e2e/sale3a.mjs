/* Bước 3a · POS bán hàng cốt lõi (DUYỆT WIREFRAME POS bán hàng, 4 vòng) trên bản dữ liệu giả.
   U1 giỏ gọn + phím giỏ · P17 số bill · U2 ô hàng nhiều loại · U4 chọn loại · U3 chọn khách · P15/P16 hộp thông tin sửa tại ô · P13/P14/P21 thanh toán
   · P10 hoá đơn cũ · P22 đổi / trả kiểu ngăn kéo · P11 thu / chi · C1 tách cuộn · H10/H11 lưu & thêm mới / tạo bản sao · P23 mã chữ giá vốn.
   Chạy: npm run build:mock && npx vite preview --port 4173 & node e2e/sale3a.mjs */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const URL = process.env.POS_URL || 'http://localhost:4173/';
const shots = join(tmpdir(), 'spos-shots'); mkdirSync(shots, { recursive: true });
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = bang(await chromium.launch());

async function open(w, h, mobile = false) {
  const ctx = await br.newContext({ viewport: { width: w, height: h }, ...(mobile ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(); pg.errs = [];
  pg.on('pageerror', (e) => pg.errs.push(e.message)); pg.on('console', (m) => m.type() === 'error' && pg.errs.push(m.text()));
  pg.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'áo xanh' : undefined));
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  return pg;
}

/* ================= 1440 ================= */
let pg = await open(1440, 900);
const w = (t = 120) => pg.waitForTimeout(t), kb = pg.keyboard, ev = (f, a) => pg.evaluate(f, a);
const tile = (n) => pg.locator(`[role=button][aria-label="${n}"]`), lines = () => pg.locator('[data-testid=line]');
const toast = () => pg.locator('[role=status], [data-testid=toast-err]').last().innerText();
const act = () => ev(() => document.activeElement?.id || document.activeElement?.getAttribute('aria-label') || '');
const modal = () => pg.locator('[data-modal]').last();

/* ---- U2 · U1 · P17 ---- */
ok(/\d+ loại · \d+ sắp hết/.test(await pg.locator('[data-pid=ong]').innerText()) && !/nhiều loại/.test(await pg.locator('[data-pid=ong]').innerText()), 'U2: ô hàng nhiều loại ghi "N loại · n sắp hết" (theo tối thiểu từng loại)');
for (const n of ['Keo dán ống PVC', 'Băng keo non', 'Co nối PVC Ø21']) await tile(n).click();
const hs = await ev(() => [...document.querySelectorAll('[data-testid=line]')].map((e) => Math.round(e.getBoundingClientRect().height)));
ok(hs.length === 3 && hs.every((h) => h <= 72), 'U1: dòng giỏ gọn 2 hàng chữ (' + hs + ' px)');
const vis = () => ev(() => [...document.querySelectorAll('[data-testid=ln-acts]')].filter((x) => getComputedStyle(x).visibility === 'visible').length);
await pg.mouse.move(5, 300);
ok((await vis()) === 0, 'U1 · Dòng giỏ v3: chưa chọn dòng thì nút ⋯ ẩn');
await kb.press('Alt+g'); await w();
ok((await act()) === 'cart-lines' && (await vis()) === 1, 'Alt+G: vào giỏ, chọn dòng đầu, hiện nút ⋯');
await kb.press('ArrowDown'); await kb.press('+'); await w();
ok((await lines().nth(1).getAttribute('aria-selected')) === 'true' && (await lines().nth(1).getByLabel('Số lượng').inputValue()) === '2', '↓ chọn dòng 2, + tăng SL lên 2');
await kb.press('-'); await kb.press('Enter'); await w();
ok((await lines().nth(1).getByLabel('Số lượng').inputValue()) === '1' && (await ev(() => document.activeElement.getAttribute('aria-label'))) === 'Đơn giá', '− về 1, Enter vào ô giá dòng đang chọn');
await pg.locator('#cart-lines').focus(); await kb.press('ArrowDown'); await kb.press('Delete'); await w();
ok((await lines().count()) === 2, 'Delete xoá dòng đang chọn');
await kb.press('Escape'); await w();
ok((await act()) !== 'cart-lines', 'Esc ở giỏ về ô tìm');
/* P15 lưu làm giá lẻ */
await lines().first().click(); await lines().first().getByLabel('Đơn giá').fill('25.000'); await lines().first().getByLabel('Đơn giá').press('Enter'); await w();
await lines().first().getByRole('button', { name: /Thao tác dòng/ }).click(); await pg.getByRole('menuitem', { name: 'Lưu làm giá lẻ' }).click(); await w();
ok(/Đã lưu giá lẻ Keo dán ống PVC: 24\.000 → 25\.000đ/.test(await toast()) && (await lines().first().getByLabel('Đơn giá').inputValue()) === '25.000', 'P15: dòng sửa giá → "Lưu làm giá lẻ" (toast hoàn tác)');
await pg.getByTestId('toast-act').click(); await w();
ok((await tile('Keo dán ống PVC').innerText()).includes('24.000đ'), 'hoàn tác → giá lẻ cũ 24.000');
/* P17 */
await pg.locator('button[aria-label="Bill mới"]').click(); await pg.locator('button[aria-label="Bill mới"]').click(); await w();
ok((await pg.locator('[data-testid=btab] b').allInnerTexts()).join() === 'B1,B2,B3', 'P17: tab B1 B2 B3');
await pg.locator('button[aria-label="Xoá bill B2"]').click(); await w();
await pg.locator('button[aria-label="Bill mới"]').click(); await w();
ok((await pg.locator('[data-testid=btab] b').allInnerTexts()).join() === 'B1,B3,B4', 'xoá B2 → bill mới là B4, số không dùng lại');
await pg.locator('[data-testid=btab]').first().dblclick(); await w();
ok(/B1.*áo xanh/s.test(await pg.locator('[data-testid=btab]').first().innerText()), 'nhấp đúp tab: nhãn gợi nhớ "B1 · áo xanh"');
await pg.locator('[data-testid=btab]').first().click(); await w();

/* ---- U4 · U3 ---- */
await tile('Ống PVC Bình Minh').click(); await w();
const vrow = modal().locator('tr.vtr[data-vid="21-1.6"]');
ok(await vrow.evaluate((r) => { const c = [...r.cells].map((x) => x.textContent.trim()); return /^Ø21\/1\.6/.test(c[0]) && c.includes('38.000') && c.includes('64'); }), 'U4 → Lát P: Ø21/1.6 · 38.000 · tồn 64 trên một dòng bảng');
ok((await vrow.boundingBox()).height <= 42, 'U4: dòng loại thấp (' + Math.round((await vrow.boundingBox()).height) + ' px)');
await kb.press('Escape'); await w();
await kb.press('F4'); await w();
ok((await act()) === 'Tìm khách', 'U3: ô tìm khách đứng đầu, có con trỏ');
const cl = await pg.getByTestId('cust-list').locator('button').allInnerTexts();
ok(/Anh Tùng – thợ điện/.test(cl[0]) && /đang nợ 3\.800\.000/.test(cl[0]) && /mua gần nhất/.test(cl[0]), 'U3: khách mua gần đây lên đầu, hiện "đang nợ" + "mua gần nhất"');
ok(!(await pg.getByLabel('Tên khách mua nhanh').count()) && (await pg.getByRole('button', { name: '＋ tên, SĐT (giao hàng)' }).count()) === 1, 'U3: tên / SĐT khách lẻ thu vào nút');
await kb.press('Escape'); await w();

/* ---- P15 / P16 hộp thông tin ---- */
await pg.locator('#q').fill('ong 21'); await w();
await kb.press('Alt+i'); await w(200);
ok((await pg.getByTestId('if-q').inputValue()) === '21', 'P16: Alt+I ở ô đang viền mở hộp thông tin, lọc sẵn "21"');
const opts = await pg.locator('[data-testid=if-list] [role=option]').allInnerTexts();
ok(opts.length >= 2 && opts.every((t) => /^Ø21\//.test(t)), 'lọc "21": chỉ loại Ø21 (không lẫn dày 2.1): ' + opts.map((x) => x.split('\n')[0]).join(','));
ok(await pg.getByTestId('if-units').isVisible() && /Giá theo đơn vị/.test(await pg.getByTestId('if-units').innerText()), '3 cột: cột giữa có bảng giá đơn vị × nhóm');
ok(/VỐN/.test(await pg.getByTestId('if-cost').innerText()) && !/\d\.\d{3}/.test((await pg.getByTestId('if-cost').innerText()).split('·')[0]), 'P23: VỐN hiện mã chữ (không lộ số)');
await pg.getByTestId('if-q').focus(); await kb.press('ArrowDown'); await w();
ok((await pg.locator('#if-p').inputValue()) === '43.700' && (await pg.locator('#if-s').inputValue()) === '48', '↓ đổi sang Ø21/1.8: giá 43.700 · tồn 48');
await kb.press('Alt+e'); await w();
ok((await act()) === 'if-p', 'Alt+E: con trỏ vào ô Giá lẻ (sửa ngay tại ô)');
await kb.type('45000'); await kb.press('Enter'); await w();
ok((await pg.locator('#if-p').inputValue()) === '45.000' && (await act()) === 'if-p' && /giá lẻ 43\.700đ → 45\.000đ/.test(await toast()), 'Enter lưu ô giá, con trỏ ở lại, toast hoàn tác');
await pg.getByTestId('toast-act').click(); await w(200);
ok((await pg.locator('#if-p').inputValue()) === '43.700', 'hoàn tác → 43.700');
await pg.locator('#if-s').fill('45'); await kb.press('Tab'); await w();
ok(await pg.getByTestId('if-adj').isVisible() && (await act()) === 'if-adj-0', 'đổi tồn 48 → 45: hiện lý do một chạm, con trỏ ở "Đếm lại thực tế"');
await pg.locator('#if-adj-1').click(); await w();
ok((await pg.locator('#if-s').inputValue()) === '45' && /ĐC-\d+ tồn 48 → 45 \(-3, Hư hỏng\)/.test(await toast()) && /ĐC-/.test(await pg.getByTestId('if-log').innerText()), 'chọn "Hư hỏng" → phiếu điều chỉnh, tồn 45, nhật ký');
await pg.locator('#if-m').fill('20'); await kb.press('Tab'); await w();
ok((await act()) === 'if-k' && /tối thiểu/.test(await toast()), 'Tab: lưu tối thiểu, con trỏ sang ô Kệ');
await kb.press('Escape'); await w();
ok(!(await pg.locator('[data-modal]').count()), 'Esc ở ô chưa sửa: đóng hộp');
await pg.locator('#q').fill(''); await w();
await pg.locator('[data-pid=van]').click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w();
ok((await pg.getByTestId('if-cols').evaluate((e) => e.children.length)) === 2, 'hàng một loại: 2 cột');
await kb.press('Escape'); await w();

/* ---- P13 / P14 / P21 thanh toán ---- */
await pg.locator('[data-testid=btab]').first().click(); await w();
await kb.press('F9'); await w();
ok((await act()) === 'py-cash' && /đưa đủ/.test(await pg.getByTestId('pay-change').innerText()) && await pg.locator('#py-ok').isEnabled(), 'P13: mặc định Tiền mặt, ô Khách đưa trống = đưa đủ, hoàn tất được');
ok(/In: Bill khách K80 × 1 · ẩn nợ, ẩn điểm/.test(await pg.getByTestId('pay-print').innerText()), 'P14: tuỳ chọn in thu thành 1 dòng');
await kb.press('Alt+2'); await w();
ok((await pg.locator('[data-pm=ck]').getAttribute('aria-checked')) === 'true' && /\d/.test(await pg.getByTestId('pay-qr').innerText()) && !(await pg.locator('#py-cash').count()), 'Alt+2 Chuyển khoản: có QR kèm số tiền, ô tiền mặt ẩn');
await kb.press('Alt+4'); await w();
ok((await pg.locator('[data-pm=debt]').isDisabled()), 'khách lẻ: Ghi nợ bị khoá');
await kb.press('Alt+k'); await w();
ok(await pg.locator('#py-cash').isVisible() && await pg.locator('#py-ck').isVisible() && await pg.getByTestId('pay-left').isVisible(), 'Alt+K trả kết hợp: hiện đủ ô + "Đã nhập / cần thu"');
await kb.press('Alt+1'); await w();
await pg.getByRole('button', { name: /Mệnh giá/ }).click(); await pg.getByRole('button', { name: 'Thêm tờ 50.000' }).click(); await pg.getByRole('button', { name: 'Thêm tờ 20.000' }).click(); await w();
ok(/THỐI LẠI/.test(await pg.getByTestId('pay-change').innerText()), 'chọn mệnh giá 50k + 20k → THỐI LẠI chữ to');
await pg.getByRole('tab', { name: /In bill/ }).click(); await pg.getByLabel('In "Khách đưa · Thối lại"').check(); await pg.getByRole('tab', { name: 'Thanh toán' }).click(); await w(); /* tab In bill */
ok(/in tiền khách đưa/.test(await pg.getByTestId('pay-print').innerText()), 'tick "In Khách đưa" → dòng tóm tắt đổi');
await pg.locator('#py-cash').focus(); await kb.press('Enter'); await w(300);
{ const t = (await pg.getByTestId('receipt').innerText()).replace(/[\s\u00a0]+/g, ' ');
  ok(/Tiền mặt \(đưa 70\.000\)/.test(t) && /Thối lại/.test(t) && !/Khách đưa/.test(t), 'P21 + IN-8: Enter hoàn tất, bill in "Tiền mặt (đưa 70.000)" + Thối lại (mệnh giá chỉ trên màn)'); }
await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();

/* ---- P10 hoá đơn + P22 đổi / trả ---- */
await kb.press('Alt+o'); await w();
ok(/hôm nay/.test(await pg.getByTestId('h-list').innerText()) && !/25091512/.test(await pg.getByTestId('h-list').innerText()), 'P10 Alt+O: Hoá đơn, mặc định Hôm nay');
await pg.getByTestId('h-list').locator('button').first().click(); await w();
ok(/Khách đưa 70\.000 \(1×50k, 1×20k\) · thối/.test(await pg.getByTestId('h-detail').innerText()), 'P21: HĐ vừa bán hiện "Khách đưa 70.000 (1×50k, 1×20k) · thối …"');
await pg.getByRole('radio', { name: '30 ngày' }).click(); await w();
ok(/25091512/.test(await pg.getByTestId('h-list').innerText()), '30 ngày: thấy HĐ 25 ngày trước');
await pg.getByRole('radio', { name: 'Hôm nay' }).click(); await pg.getByLabel('Tìm hoá đơn').fill('chu ba'); await w();
ok(/mọi ngày/.test(await modal().locator('b').first().innerText()) && /25092804/.test(await pg.getByTestId('h-list').innerText()), 'gõ tên khách: tìm mọi ngày');
await pg.getByLabel('Tìm hoá đơn').fill('25091512'); await w(); await pg.getByRole('button', { name: 'Đổi / Trả' }).click(); await w();
ok(/quá hạn đổi \/ trả 7 ngày/.test(await pg.getByTestId('rt-over').innerText()), 'P22: HĐ 25 ngày → báo quá hạn, cần PIN');
await kb.press('Escape'); await w();
await pg.getByLabel('Tìm hoá đơn').fill('25100609'); await w(); await pg.getByRole('button', { name: 'Đổi / Trả' }).click(); await w();
ok((await act()) === 'rq-0' && await pg.getByRole('button', { name: /CHỈ TRẢ/ }).isDisabled(), 'hộp TRẢ HÀNG: con trỏ ở SL dòng 1, chưa chọn thì chưa trả được');
await kb.type('2'); await w();
const refund = await pg.getByTestId('rt-sum').innerText();
ok(/CỬA HÀNG HOÀN/.test(refund) && /72\.200đ/.test(refund), 'trả 2 cây → CỬA HÀNG HOÀN 72.200đ (giá đã bán)');
await kb.press('Alt+d'); await w(300);
ok(/đổi HĐ 25100609/.test(await pg.locator('[data-testid=btab][aria-selected=true]').innerText()) && /HÀNG KHÁCH TRẢ/.test(await pg.getByTestId('ret-drawer').innerText()), 'Alt+D ⇄ Đổi hàng: bill mới "đổi HĐ 25100609", ngăn kéo hàng trả cạnh giỏ');
const d = await pg.getByTestId('ret-drawer').boundingBox(), c = await pg.locator('aside[aria-label="Giỏ hàng"]').boundingBox();
ok(d.width > 200 && Math.abs(d.x + d.width - c.x) < 3, 'ngăn kéo nằm sát trái giỏ');
ok((await pg.getByTestId('grand-lbl').innerText()) === 'HOÀN KHÁCH', 'chưa có hàng mới: giỏ ghi HOÀN KHÁCH');
await pg.getByTestId('rd-fold').click(); await w();
ok((await pg.getByTestId('ret-drawer').boundingBox()).width < 50 && /Trả 1 dòng/.test(await pg.getByTestId('rd-open').innerText()), '◀ Thu: ngăn kéo thành dải hẹp "Trả 1 dòng"');
await kb.press('Alt+r'); await w();
ok((await pg.getByTestId('ret-drawer').boundingBox()).width > 200, 'Alt+R: đẩy ngăn kéo ra lại');
await pg.locator('#q').fill('ong 27 1.6'); await kb.press('Enter'); await w(300);
await pg.locator('#q').fill('3*ong 27 1.6'); await kb.press('Enter'); await w(300);
ok((await pg.getByTestId('grand-lbl').innerText()) === 'KHÁCH BÙ THÊM', 'cho hàng đổi vào giỏ như bán thường → KHÁCH BÙ THÊM');
await pg.getByTestId('ret-drawer').getByTestId('rd-edit').click(); await w();
ok((await pg.locator('#rq-0').inputValue()) === '2' && await pg.getByRole('button', { name: 'CẬP NHẬT HÀNG TRẢ' }).isVisible(), '✎ Sửa hàng trả: mở lại đúng hộp, giữ SL 2');
await pg.locator('#rq-0').fill('3'); await pg.getByRole('button', { name: 'CẬP NHẬT HÀNG TRẢ' }).click(); await w();
ok(/108\.300/.test(await pg.getByTestId('ret-drawer').innerText()), 'cập nhật: ngăn kéo trả 3 cây −108.300');
for (const x of await pg.locator('[data-testid=ln-read]').all()) await x.click();
await kb.press('F9'); await w();
const need = await pg.getByTestId('pay-need').innerText();
await pg.locator('#py-ok').click(); await w(300);
ok(/Trả: /.test(await pg.getByTestId('receipt').innerText()) && /HĐ 25100609/.test(await pg.getByTestId('receipt').innerText()) && /KHÁCH BÙ/.test(await pg.getByTestId('receipt').innerText()), 'F9 thu ' + need + ' · bill in có dòng "Trả: …" (HĐ 25100609) + KHÁCH BÙ');
await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();
ok(/Đã đổi hàng: phiếu DT-\d+ gắn HĐ/.test(await toast()), 'xong: phiếu đổi / trả DT-… gắn HĐ mới');
/* hoàn khách: đổi mà hàng mới ít hơn hàng trả */
await kb.press('Alt+o'); await w(); await pg.getByLabel('Tìm hoá đơn').fill('25100608'); await w(); await pg.getByRole('button', { name: 'Đổi / Trả' }).click(); await w();
await kb.type('10'); await kb.press('Alt+d'); await w(300);
await kb.press('F9'); await w();
ok(/HOÀN KHÁCH/.test(await pg.getByTestId('rf-sum').innerText()) && /55\.000đ/.test(await pg.getByTestId('rf-sum').innerText()), 'chưa lấy hàng mới: F9 thành HOÀN KHÁCH 55.000đ');
await pg.getByTestId('rf-ok').click(); await w();
ok(/hoàn khách 55\.000đ/.test(await toast()) && !(await pg.getByTestId('ret-drawer').count()), 'hoàn khách xong: bill đổi đóng');

/* ---- P11 thu / chi ---- */
await kb.press('Alt+t'); await w();
await pg.getByTestId('cs-cat').getByRole('button', { name: 'Tiền xe / bốc vác' }).click(); await pg.locator('#cs-amt').fill('50.000'); await pg.getByTestId('cs-ok').click(); await w();
ok(/PC-0004/.test(await pg.getByTestId('cs-list').innerText()) && /−50\.000/.test(await pg.getByTestId('cs-list').innerText()), 'P11 Alt+T: lưu phiếu chi PC-0004 · −50.000');
await kb.press('Escape'); await w();

/* ---- C1 tách cuộn ---- */
await tile('Dây điện đơn 1.5').click(); await w();
await pg.getByLabel('Số mét khách cần').fill('250'); await pg.getByLabel('Số mét khách cần').press('Enter'); await w();
ok(/250 m = 2 cuộn nguyên \+ 50 m khui cuộn thứ 3/.test(await pg.getByTestId('cut-plan').innerText()), 'C1: 250 m = 2 cuộn nguyên + 50 m khui cuộn thứ 3');
await pg.getByLabel('Số mét khách cần').fill('202'); await pg.getByLabel('Số mét khách cần').press('Enter'); await w();
ok(/202 m = 2 cuộn nguyên \+ 2 m cắt từ #R-0123/.test(await pg.getByTestId('cut-plan').innerText()), '202 m = 2 cuộn nguyên + 2 m cắt từ đoạn dở #R-0123');
await kb.press('Escape'); await w();

/* ---- H10 / H11 hàng mới trên POS ---- */
await pg.getByRole('button', { name: 'Hàng mới' }).click(); await w();
await pg.locator('#np-name').fill('Van bi inox Ø27'); await pg.locator('#np-price').fill('95000'); await pg.locator('#np-spec').fill('Ø27 · inox 304');
await pg.fill('#np-cat', 'van phu kien'); await pg.waitForTimeout(300); await pg.keyboard.press('Enter'); /* 2026-12-02 gõ tìm nhóm */ await pg.getByLabel('Thêm 1 vào giỏ ngay sau khi tạo').uncheck();
await kb.press('Alt+n'); await w();
ok((await pg.locator('#np-name').inputValue()) === '' && (await pg.locator('#np-price').inputValue()) === '' && (await pg.locator('#np-cat').inputValue()) !== '' && /đã thêm 1 hàng/.test(await pg.getByTestId('np-batch').innerText()) && (await act()) === 'np-name', 'H11 Alt+N: lưu, hồ sơ trống giữ nhóm, con trỏ ở Tên');
await pg.locator('#np-name').fill('Van bi inox Ø34'); await pg.locator('#np-price').fill('125000'); await pg.locator('#np-spec').fill('Ø34 · inox 304');
await kb.press('Control+Shift+Enter'); await w();
ok((await pg.locator('#np-name').inputValue()) === '' && (await pg.locator('#np-price').inputValue()) === '125000' && (await pg.locator('#np-spec').inputValue()) === 'Ø34 · inox 304' && /đã thêm 2 hàng/.test(await pg.getByTestId('np-batch').innerText()), 'H10 Ctrl+Shift+Enter: lưu, bản sao giữ giá / thông số, tên trống');
await pg.locator('#np-name').fill('Van bi inox Ø42'); await kb.press('Control+Enter'); await w();
ok(!(await pg.locator('[data-modal]').count()) && (await pg.locator('#q').fill('van bi inox'), await w(), await pg.locator('[data-pid]').count()) === 3, 'Ctrl+Enter = LƯU, đóng hộp; 3 hàng mới tìm thấy');
await pg.locator('#q').fill('');

/* ---- P23 mã chữ giá vốn ---- */
await pg.evaluate(() => { location.hash = '#/cai-dat?m=cc'; }); await w(1000); await pg.getByTestId('open-cc').click(); await w();
ok(/1\.234\.567 → UDTQ\.X/.test(await pg.getByTestId('cc-demo').innerText()), 'P23 Thiết lập: bảng 1, 1.234.567 → UDTQ.X');
await pg.getByRole('radio', { name: 'Bảng 2' }).check(); await w();
ok(/315\.567 → KFV\.R/.test(await pg.getByTestId('cc-demo').innerText()), 'chọn bảng 2: 315.567 → KFV.R');
await pg.locator('#cc-0').fill('ABCDEFGHIA'); await w();
ok(/trùng: A/.test(await pg.getByTestId('cc-err-0').innerText()), 'bảng mã trùng chữ: báo lỗi, không nhận');
await pg.locator('#cc-0').fill('UDTQCXSHNO'); await kb.press('Escape'); await w(); await pg.evaluate(() => { location.hash = '#/'; }); await w(1200);
await pg.getByLabel('Xem vốn lãi').click(); await w();
const cb = () => tile('Keo dán ống PVC').locator('.costbox').innerText();
ok(!/\d{2}\.\d{3}/.test((await cb()).split('·')[0]), 'giữ F3 / bật vốn: ô hàng hiện vốn mã chữ (' + (await cb()).split('·')[0].trim() + ')');
await kb.press('Alt+v'); await w();
ok(/\d{2}\.\d{3}/.test((await cb()).split('·')[0]), 'Alt+V: đổi sang số (' + (await cb()).split('·')[0].trim() + ')');
await kb.press('Alt+v'); await pg.getByLabel('Xem vốn lãi').click(); await w();

/* ---- H10 / H11 ở Hàng hoá ---- */
await pg.goto(URL + '#/hang-hoa'); await w(300);
await kb.press('Alt+a'); await w();
await pg.fill('#e-name', 'Ống PPR Tiền Phong 20'); await pg.click('#e-cat'); await w(80); await kb.type('ong nhua'); await w(); await kb.press('Enter'); await w();
await pg.click('#e-base'); await pg.fill('#e-base', '30000'); await w();
ok(await pg.getByTestId('e-new').isVisible() && await pg.getByTestId('e-copy').isVisible(), 'Hàng hoá · Thêm hàng mới có LƯU & THÊM MỚI + LƯU & TẠO BẢN SAO');
await kb.press('Alt+n'); await w(300);
ok((await pg.locator('#e-name').inputValue()) === '' && /đã thêm 1 hàng/.test(await pg.getByTestId('e-batch').innerText()), 'Alt+N: lưu, hồ sơ trống, đếm "đã thêm 1 hàng"');
await pg.fill('#e-name', 'Ống PPR Tiền Phong 25'); await pg.click('#e-base'); await pg.fill('#e-base', '42000'); await w();
await kb.press('Control+Shift+Enter'); await w(300);
ok((await pg.locator('#e-name').inputValue()) === '' && (await pg.locator('#e-base').inputValue()) === '42.000' && /đã thêm 2 hàng/.test(await pg.getByTestId('e-batch').innerText()), 'Ctrl+Shift+Enter: lưu, bản sao giữ giá, tên trống');

ok(await ev(() => document.documentElement.scrollWidth <= innerWidth), '1440: không tràn ngang');
ok(pg.errs.length === 0, '1440: không lỗi JS ' + pg.errs.join(' | '));
await pg.screenshot({ path: join(shots, 'sale3a-1440.png') });
await pg.context().close();

/* ================= 390 (điện thoại) ================= */
pg = await open(390, 844, true);
const w2 = (t = 150) => pg.waitForTimeout(t);
await pg.locator('[role=button][aria-label="Keo dán ống PVC"]').click(); await w2();
ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth && innerWidth === 390), '390: không tràn ngang (không bị thu nhỏ trang)');
await pg.getByLabel('Xem giỏ').click(); await w2();
await pg.locator('[data-testid=line]').first().click({ position: { x: 30, y: 12 } }); await w2();
ok(await pg.locator('[data-testid=line]').first().getByRole('button', { name: /Thao tác dòng/ }).isVisible(), '390: chạm dòng giỏ hiện nút ⋯');
await pg.locator('[data-testid=line]').first().getByRole('button', { name: /Thao tác dòng/ }).click(); await w2();
await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w2();
ok((await pg.locator('#if-p').inputValue()) === '24.000', '390: hộp thông tin mở từ dòng giỏ, ô giá sửa được');
await pg.keyboard.press('Escape'); await w2();
ok(pg.errs.length === 0, '390: không lỗi JS ' + pg.errs.join(' | '));
await pg.screenshot({ path: join(shots, 'sale3a-390.png') });

await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
