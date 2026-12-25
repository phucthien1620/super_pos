/* Bước 7a · bán hàng lưu MÁY CHỦ THẬT (người dùng "đồng ý S1–S5", 2026-10-11): hoá đơn (trừ tồn, ghi nợ, điểm) còn sau tải lại trang;
   S1 giá dưới sàn + vượt hạn mức cần PIN (mã duyệt dùng một lần, máy chủ kiểm); trả hàng trừ nợ; Thu nợ (Alt+D); Thêm khách mới. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t);
const login = async (n) => { await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(500); };
const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } };
const { call } = await asUser('Chủ');
const stock = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id).stock;
const tung = async () => (await call('GET', 'sales/customers')).find((c) => c.id === 'c7a');
const pin = async () => { await pg.waitForSelector('#pin-in'); await pg.getByRole('radio', { name: 'Chủ' }).click().catch(() => {}); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(600); };
const pickTung = async () => { await kb.press('F4'); await w(); await kb.type('tung 7a'); await w(); await pg.locator('[data-testid=cust-list] button').first().click(); await w(); };
const pay = async (alt) => { await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); if (alt) { await kb.press(alt); await w(); } };

await call('POST', 'sales/customers', { id: 'c7a', name: 'Anh Tùng 7a', type: 'than', member: true, group: 'Thợ', phone: '0903 777 412', limit: 100000 });
const s0 = await stock('keo');
await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await login('Lan');
await pg.waitForSelector('[data-pid]'); await esc();

/* 1 · bán ghi nợ: hoá đơn máy chủ, trừ tồn, công nợ */
await pickTung();
await pg.locator('[data-pid=keo]').click(); await pg.locator('[data-pid=keo]').click(); await w();
await pay('Alt+4');
const need1 = +(await pg.getByTestId('pay-need').innerText()).replace(/\D/g, '');
await pg.locator('#py-ok').click();
await pg.waitForSelector('[data-testid=rcp-saved]');
const saved = await pg.getByTestId('rcp-saved').innerText();
const hd1 = /HĐ (HD\d+)/.exec(saved)?.[1];
ok(!!hd1, 'hoàn tất: hộp hoá đơn báo đã lưu máy chủ (' + saved + ')');
ok((await stock('keo')) === s0 - 2 && (await tung()).debt === need1, `máy chủ: tồn keo ${s0} → ${s0 - 2}, nợ khách ${need1}`);
await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();

/* 2 · S1 giá dưới sàn: nhân viên ngoài cần PIN; mã duyệt gửi kèm, máy chủ ghi người duyệt */
await pg.locator('[data-pid=keo]').click(); await w();
await pg.locator('[aria-label="Đơn giá"]').first().fill('20000'); await kb.press('Enter'); await w();
ok(await pg.locator('#pin-in').count() === 1, 'giá 20.000 < sàn 22.000 → hỏi PIN Người nhà / Chủ');
await pin();
await pay(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]');
const inv = (await call('GET', 'sales/invoices')).invoices, hd2 = inv[inv.length - 1];
ok(hd2.lines[0].total === 20000 && hd2.by === 'Lan', `máy chủ lưu HĐ ${hd2.no} giá dưới sàn đã duyệt (người bán Lan)`);
await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();

/* 3 · tải lại trang: sổ hoá đơn đọc từ máy chủ */
await pg.reload(); await w(1500); if (await pg.locator('[data-testid=login]').count()) await login('Lan');
await pg.waitForSelector('[data-pid]'); await esc();
await kb.press('Alt+o'); await w(400);
const hl = await pg.getByTestId('h-list').innerText();
ok(hl.includes(hd1) && hl.includes(hd2.no), 'tải lại trang: Hoá đơn (Alt+O) còn đủ ' + hd1 + ', ' + hd2.no);

/* 4 · trả hàng trừ nợ */
await pg.getByTestId('h-list').getByText('HĐ ' + hd1).click(); await w();
await pg.getByRole('button', { name: /^Đổi \/ Trả/ }).click(); await w();
await pg.fill('#rq-0', '1'); await kb.press('Tab'); await w();
await pg.getByRole('button', { name: 'Trừ nợ' }).click(); await w();
await pg.getByRole('button', { name: /CHỈ TRẢ/ }).click(); await w(1200);
const t1 = await tung();
ok((await stock('keo')) === s0 - 2 && t1.debt === need1 - 22800, `trả 1 lon trừ nợ (hoàn theo giá dòng 22.800; bill đã tự bớt lẻ): nợ ${need1} → ${t1.debt}, tồn về kho`);
await esc();

/* 5 · S1 vượt hạn mức: cần PIN */
await pickTung();
for (let i = 0; i < 5; i++) await pg.locator('[data-pid=keo]').click();
await pay('Alt+4');
ok(/vượt hạn mức/.test(await pg.getByTestId('pay-why').innerText()), 'ghi nợ vượt hạn mức 100.000 → chặn, nút duyệt PIN');
await pg.getByRole('button', { name: /Người nhà \/ Chủ duyệt \(PIN\)/ }).click(); await pin();
await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]');
const t2 = await tung();
ok(t2.debt > 100000, `máy chủ nhận HĐ vượt hạn mức đã duyệt: nợ ${t2.debt}`);
await pg.getByRole('button', { name: /BILL MỚI/ }).click(); await w();

/* 6 · Thu nợ (Alt+D) */
await kb.press('Alt+d'); await w(400);
ok(/Anh Tùng 7a/.test(await pg.getByTestId('debt-list').innerText()), 'Thu nợ: danh sách khách còn nợ');
await pg.getByTestId('debt-list').getByText('Anh Tùng 7a').click(); await w(800);
ok(/HĐ HD/.test(await pg.getByTestId('debt-inv').innerText()), 'HĐ còn nợ từ máy chủ, cũ trước');
await pg.fill('#dp-cash', '50000'); await kb.press('Tab'); await w();
await pg.locator('#dt-ok').click(); await pg.waitForSelector('[data-testid=debt-rcp]');
const rcp = await pg.getByTestId('debt-rcp').innerText();
ok(/PT\d{6}/.test(rcp) && (await tung()).debt === t2.debt - 50000, 'thu 50.000: phiếu thu ' + /PT\d{6}/.exec(rcp)?.[0] + ', nợ giảm đúng');
await pg.getByRole('button', { name: 'XONG' }).click(); await w();

/* 7 · Thêm khách mới (nhân viên ngoài: nhóm giá Lẻ, không nhập hạn mức) */
await kb.press('F4'); await w(); await pg.getByTestId('cust-new').click(); await w();
ok(await pg.locator('#nc-g').isDisabled(), 'nhân viên ngoài: nhóm giá khoá');
await pg.fill('#nc-n', 'Chị Hoa 7a'); await pg.fill('#nc-n0', '0909 111 7a2');
await pg.getByTestId('nc-save').click(); await w(800);
const hoa = (await call('GET', 'sales/customers')).find((c) => c.name === 'Chị Hoa 7a');
ok(!!hoa && hoa.type === 'than' && hoa.limit === 0 && hoa.group === 'Lẻ', 'máy chủ: khách thân thiết mới (hạn mức 0), tự chọn cho bill');

ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
