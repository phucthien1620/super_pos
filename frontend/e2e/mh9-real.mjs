/* MH-9 trên MÁY CHỦ THẬT ("đồng ý MH-9", wireframe mh-9.html · t147), Chủ · 1440 + 390: C1 mã số + tên gợi nhớ, tìm theo cả 3 ·
   C2 tài khoản 3 ô (thiếu tên TK → báo) · C3 Không tính hạn · C4 VAT 8% cả HĐ sau CK phiếu → phải trả · C5 lần sau cùng NCC tự tick VAT + CK phiếu,
   nguồn giá "NCC này lần trước" · C6 phiếu điều chỉnh ĐCN: giảm SL, lý do, công nợ giảm, phiếu gốc "đã điều chỉnh". NCC / hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, NM = 'Điện Quang Phát ' + T, AL = 'Quang đèn ' + T;
const s0 = await call('POST', 'purchase/suppliers', { name: NM, alias: AL, phone: '0277' + String(T).padStart(6, '0'), term: 30 });
const sid = s0.id, code = s0.code;
const debt = async () => (await call('GET', `purchase/suppliers/${sid}/ledger`)).end;
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const txt = (s) => pg.locator(s).first().innerText().then((x) => x.replace(/\s+/g, ' ')).catch(() => '');
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  try {
    await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[role=tab]'); await w(1200); await esc();
    await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w();
    /* C1 */
    await pg.fill('#sup-q', 'quang den ' + T); await w();
    ok(await pg.locator(`[data-sid="${sid}"]`).count() === 1 && /^NCC\d{3}$/.test(code) && (await txt(`[data-sid="${sid}"]`)).includes(code + ' · ' + NM), `${W}: C1 tìm theo tên gợi nhớ (không dấu), danh sách "${code} · tên (gợi nhớ)"`);
    await pg.fill('#sup-q', code.toLowerCase()); await w();
    ok(await pg.locator(`[data-sid="${sid}"]`).count() === 1, `${W}: C1 tìm theo mã số ${code}`);
    await pg.click(`[data-sid="${sid}"]`); await w(); await pg.click('[data-nt=hs]'); await w();
    if (W === 1440) {
      /* C2 tài khoản: thiếu tên TK → báo, focus ô tên */
      await pg.click('[data-testid=sup-ed]'); await w(); /* MHG-1 D2: hồ sơ chỉ xem → Sửa → LƯU */
      await pg.click('[data-testid=bk-add]'); await w(); await kb.type('0123456789'); await pg.fill('#bk-0-b', 'ACB'); await pg.click('[data-testid=sup-save]'); await w(600);
      ok(/cần Tên tài khoản và Ngân hàng/.test(await txt('[data-testid=bk-err]')) && await pg.evaluate(() => document.activeElement.id) === 'bk-0-t', `${W}: C2 tài khoản thiếu Tên TK → báo, focus ô`);
      await kb.type('nguyen van quang'); await pg.click('[data-testid=sup-save]'); await w(900);
      const s1 = (await call('GET', 'purchase')).sup.find((x) => x.id === sid);
      ok((s1.banks ?? []).map((x) => [x.n, x.t, x.b].join('|')).join() === '0123456789|NGUYEN VAN QUANG|ACB' /* PostgreSQL jsonb đổi thứ tự khoá */, `${W}: C2 lưu 3 ô Số TK · Tên TK · Ngân hàng`);
      /* C3 */
      await pg.click('[data-testid=sup-ed]'); await w(); await pg.click('#nf-nodue'); await pg.click('[data-testid=sup-save]'); await w(900);
      ok((await call('GET', 'purchase')).sup.find((x) => x.id === sid).nodue === true && /không tính hạn/.test(await txt('[data-testid=sup-sum]')), `${W}: C3 Không tính hạn → thẻ NCC ghi "không tính hạn"`);
      /* C4 VAT 8% cả HĐ, CK phiếu 2% */
      await pg.click('[data-nt=no]'); await w(); await pg.locator('[data-testid=sup-sum]').getByRole('button', { name: 'Nhập hàng' }).click(); await w(800);
      if (await pg.locator('[data-testid=pn-pick]').count()) { await kb.press('Escape'); await w(400); }
      await pg.waitForSelector('#pn-f'); await pg.fill('#pn-f', 'keo'); await w(400); await kb.press('Enter'); await w(300);
      await pg.fill('#pn-p-0', '500000'); await kb.press('Enter'); await w(); await pg.fill('#pn-d-0', '0'); await kb.press('Tab'); await w(); /* bộ khác có thể để lại CK của NCC khác (điền sẵn có chủ ý) */
      await pg.fill('#pn-od', '2'); await w(); await pg.check('#pn-vat'); await w();
      ok(await pg.inputValue('#pn-vr') === '8' && await txt('[data-testid=pn-vt]') === '+39.200' && await txt('[data-testid=pn-payable]') === '529.200đ', `${W}: C4 VAT 8% sau CK phiếu 2%: (500.000 − 10.000) × 8% = 39.200 → phải trả 529.200 · ${await txt('[data-testid=pn-payable]')}`);
      if (await pg.getByTestId('pn-hd-sum').isVisible().catch(() => false)) { await pg.getByTestId('pn-hd-sum').click(); await w(300); } /* NH-3: điện thoại gói đầu phiếu */
      if (!(await pg.locator('[data-testid=pn-debt][open]').count())) { await pg.getByTestId('pn-debt-sum').click(); await w(200); } /* NH-3: công nợ gọn */
      ok(/không tính hạn/.test(await txt('[data-testid=pn-sup-on]')) && /NCC không tính hạn/.test(await txt('[data-testid=pn-debt]')), `${W}: C3 phiếu nhập: NCC không tính hạn, không ghi ngày hạn`);
      await kb.press('Control+Enter'); await pg.waitForSelector('[data-testid=pn-done]', { timeout: 8000 }); await w(400);
      ok(await debt() === 529200, `${W}: công nợ NCC 529.200 (gồm VAT)`);
      await esc();
      /* C5 lần sau: tự tick VAT 8% + CK phiếu 2%, nguồn giá NCC này (lưu xong trang chuyển sang Phiếu nhập → mở lại thẻ NCC) */
      await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w(); await pg.fill('#sup-q', code.toLowerCase()); await w(); await pg.click(`[data-sid="${sid}"]`); await w();
      await pg.locator('[data-testid=sup-sum]').getByRole('button', { name: 'Nhập hàng' }).click(); await w(800);
      if (await pg.locator('[data-testid=pn-pick]').count()) { await kb.press('Escape'); await w(400); }
      await pg.fill('#pn-f', 'keo'); await w(400); await kb.press('Enter'); await w(300);
      ok(await pg.isChecked('#pn-vat') && await pg.inputValue('#pn-vr') === '8' && await pg.inputValue('#pn-od') === '2' && /có VAT 8% cả HĐ · CK phiếu 2%/.test(await txt('[data-testid=pn-mem]')), `${W}: C5 cùng NCC lần sau: tự tick VAT 8% + CK phiếu 2%`);
      await pg.locator('[data-testid=pn-i-0] summary').click(); await w(200); /* NH-3: nguồn giá trong ⓘ */
      ok(/^NCC này lần trước: 500\.000/.test(await txt('[data-testid=pn-src]')), `${W}: C5 nguồn giá "NCC này lần trước: 500.000" · ${await txt('[data-testid=pn-src]')}`);
      await esc();
      /* C6 ĐCN: phiếu vừa nhập, keo 1 → 0,5 thùng? dùng giá: 500.000 → 450.000 */
      await pg.getByRole('tab', { name: /Phiếu nhập/ }).first().click(); await w(600);
      const no = (await call('GET', 'purchase')).rc.find((r) => r.sid === sid).no;
      await pg.fill('input[aria-label^="Tìm"]', no).catch(() => {}); await w(400);
      await pg.locator(`text=${no}`).first().click(); await w(400);
      await pg.getByTestId('pn-more').click(); await pg.waitForTimeout(250); await pg.click('[data-testid=pn-dcn-open]'); await w(400);
      await pg.fill('#dc-p-0', '450000'); await kb.press('Tab'); await w();
      ok(await txt('[data-testid=dc-dn]') === '−52.920', `${W}: C6 xem trước: giá 500.000 → 450.000 → công nợ −52.920 (gồm VAT) · ${await txt('[data-testid=dc-dn]')}`);
      await kb.press('Control+Enter'); await w(300);
      ok(/lý do/.test(await txt('[data-testid=dc-err]')) && await pg.evaluate(() => document.activeElement.id) === 'dc-why', `${W}: C6 thiếu lý do → báo, focus ô lý do`);
      await kb.type('Gõ nhầm giá'); await kb.press('Control+Enter'); await w(1500);
      ok(await debt() === 529200 - 52920 && await pg.locator('[data-testid=pn-dcn-tag]').count() === 1 && /ĐCN\d+ · .* · Gõ nhầm giá/.test(await txt('[data-testid=pn-dcn]')), `${W}: C6 lưu: nợ ${await debt()}, phiếu gốc "đã điều chỉnh", danh sách ĐCN`);
      await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/mh9-dcn.png' }).catch(() => {});
    } else {
      ok(await pg.locator('[data-testid=sup-banks] input').count() >= 3 && await noH(), `${W}: Hồ sơ NCC: tài khoản 3 ô, không tràn ngang`);
      await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/mh9-390.png', fullPage: true }).catch(() => {});
    }
    ok(await noH(), `${W}: không tràn ngang`);
  } catch (e) { ok(false, W + ': lỗi ' + e.message.split('\n')[0]); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/mh9-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
process.exit(fail ? 1 : 0);
