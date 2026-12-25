/* Thanh toán · QR + Bớt lẻ với MÁY CHỦ THẬT ("đồng ý T-1…T-7"): chưa khai tài khoản → POS báo, không QR (không bao giờ dùng TK mẫu)
   · Chủ khai tài khoản qua máy chủ → QR theo BIN · máy chủ tự bớt lẻ cho mọi hình thức, POS gửi số lẻ thì từ chối · chuyển khoản 47.600 → lưu 47.000
   · Người nhà không sửa được tài khoản, STK sai bị chặn. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), nha = await asUser('Cô Hoa');
const cat0 = await call('GET', 'catalog'), shop0 = cat0.shop;
/* giá keo lấy từ máy chủ (bộ chạy trước có thể đã đổi giá lẻ); giảm D để tổng luôn lẻ 600đ → tự bớt còn số tròn nghìn */
const P = cat0.products.find((x) => x.id === 'keo').base, SUB = 2 * P, D = (SUB % 1000) + 400, G = SUB - D, NEED = G - 600;
const vnd = (n) => n.toLocaleString('vi-VN');
const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } };
const login = async () => {
  await pg.goto(BASE + '#/'); await pg.reload(); await pg.waitForSelector('[data-testid=login], [data-pid]'); await w(500);
  if (await pg.locator('[data-testid=login]').count()) await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); else { await esc(); return; } await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
  await pg.waitForSelector('[data-pid]'); await w(800); await esc();
};
const sell = async () => {
  await pg.locator('button[aria-label="Bill mới"]').click(); await w(400); /* bill mới, khách mua nhanh (bộ trước có thể để lại bill nháp) */
  await pg.locator('[data-pid=keo]').click(); await pg.locator('[data-pid=keo]').click(); await w();
  const d = pg.getByLabel('Giảm giá', { exact: true }); if (!(await d.count())) { await pg.getByTestId('c-disc').click(); await w(300); } /* ô giảm nằm trong nút Giảm giá */ await d.fill(String(D)); await d.press('Enter'); await w();
  await pg.locator('#q').focus(); await kb.press('F9'); await w(500); await kb.press('Alt+2'); await w(400);
};

await login(); await sell();
ok(/Chưa khai tài khoản/.test(await txt('[data-testid=pay-nobank]')) && !(await pg.getByTestId('pay-qrimg').count()), 'máy chủ chưa có tài khoản: POS báo, không có QR (không dùng TK mẫu)');
ok((await txt('[data-testid=pay-need]')) === vnd(NEED) + 'đ', `CẦN THU ${vnd(G)} → tự bớt lẻ ${vnd(NEED)}đ cả khi chuyển khoản: ` + await txt('[data-testid=pay-need]'));
await esc();

/* máy chủ tự kiểm (không tin giao diện) */
const st = { name: 'Ngũ kim Minh Phát', banks: [{ bank: 'Techcombank', no: '1903 5555 0001', name: 'TRAN THI LAN', def: true }] };
const e1 = await nha.call('PUT', 'catalog/settings/shop', { ...shop0, store: st }).catch((e) => e.message);
const e2 = await call('PUT', 'catalog/settings/shop', { ...shop0, store: { ...st, banks: [{ ...st.banks[0], no: '12ab' }] } }).catch((e) => e.message);
ok(/403/.test(e1) && /400.*banks/.test(e2), 'máy chủ: Người nhà không sửa được tài khoản; STK sai bị chặn');
await call('PUT', 'catalog/settings/shop', { ...shop0, store: st });
const lan = await asUser('Lan');
const bill = (uid, need, pay) => ({ uid, cid: 'walk', group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 2, total: SUB }], discount: { type: 'vnd', val: D }, need, pay });
const e3 = await lan.call('POST', 'sales/invoices', bill('p3a', G, { ck: G })).catch((e) => e.message);
ok(/400.*mismatch/.test(e3) && e3.includes(vnd(NEED)), `máy chủ: POS gửi ${vnd(G)} (không bớt lẻ) khi chuyển khoản → từ chối, báo máy chủ tính ${vnd(NEED)}`);

await login(); await sell();
const qr = await pg.getByTestId('pay-qrimg').getAttribute('data-qr');
ok(qr.includes('970407') && qr.includes('190355550001') && qr.includes('54' + String(String(NEED).length).padStart(2, '0') + NEED) && /TRAN THI LAN/.test(await txt('[data-testid=pay-qrbox]')), `Chủ khai tài khoản → QR theo máy chủ (Techcombank 970407, STK, ${vnd(NEED)}): ` + qr + ' · ' + await txt('[data-testid=pay-need]'));
await kb.press('Enter'); await w(1500);
ok((await txt('[data-modal]')).includes(vnd(NEED)) && !(await pg.getByTestId('pay-err').count()), `HOÀN TẤT: máy chủ nhận hoá đơn chuyển khoản ${vnd(NEED)}`);
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await call('PUT', 'catalog/settings/shop', shop0);
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
