/* R3 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-29, wireframe r3.html), 1280 / 390 / 320. Hàng, số là ví dụ.
   W1 So với kỳ trước (chữ kỳ) · W2 4 thẻ, dòng nhỏ, biểu đồ theo giờ có số trục, bảng có Tỷ trọng, bấm dòng → W3 hộp Chi tiết (Hàng · Hoá đơn → mở HĐ, Esc)
   · Tiền hưởng / Hàng gõ tay thu gọn · W4 tab Bộ ghim: số = máy chủ, bộ tắt ghi "đang tắt", Cộng, chi tiết bộ: Hàng · Không bán · Sửa bộ ghim · Excel
   · điện thoại: ô chọn kỳ / chia theo, bảng dạng thẻ, không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, A = 'r3a' + T, B = 'r3b' + T, f = (n) => Math.round(n).toLocaleString('vi-VN');
const P = (id, name, cat) => ({ id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', cat, base: 30000, floor: 0, costFix: 18000, gp: {}, warranty: 'Không',
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
await call('POST', 'catalog/products', P(A, 'Đèn R3 bán chạy ' + T, 'dn-van'));
await call('POST', 'catalog/products', P(B, 'Đèn R3 nằm kho ' + T, 'dn-van'));
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: A, v: 20 }, { pid: B, v: 5 }] });
const hd = (await call('POST', 'sales/invoices', { uid: 'r3-' + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: A, vid: null, unit: 'cái', qty: 4, total: 120000 }], need: 120000, pay: { cash: 120000 }, discount: { type: 'vnd', val: 0 } })).no;
const old = (await call('GET', 'catalog')).pinned ?? [];
const S1 = { id: 'r3s' + T, name: 'Bộ đèn R3 ' + T, enabled: true, items: ['p:' + A, 'p:' + B], from: '', to: '', lunar: false };
const S2 = { id: 'r3t' + T, name: 'Bộ tắt R3 ' + T, enabled: false, items: ['p:' + B], from: '', to: '', lunar: false };
await call('PUT', 'catalog/settings/pinned', [...old, S1, S2]);
const iso = new Date().toLocaleDateString('sv');
const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC R3 ' + T, phone: '0907' + String(T).padStart(6, '0'), term: 30 })).id; /* đợt 2: Mua hàng chi tiết */
const pn = (await call('POST', 'purchase/receipts', { uid: 'r3p' + T, sid, lines: [{ pid: A, vid: null, unit: 'cái', qty: 5, price: 18000, dT: '%', dV: 0 }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt', invD: iso })).no;
const pins = await call('GET', `reports/pins?from=${iso}&to=${iso}`), p1 = pins.rows.find((r) => r.id === S1.id);

const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: 900 }, acceptDownloads: true, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const txt = (s) => pg.locator(s).first().innerText().catch(() => '');
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-testid=rp] *, [data-modal] *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('.overflow-x-auto'); }));
  let s = '';
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/r3-${n}-${W}.png`, fullPage: n !== 'det' }).catch(() => {}) : null);
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await pg.waitForSelector('[data-testid=rp-cards]', { timeout: 20000 }); await w(800);
    s = 'W1 W2 doanh thu';
    ok(await pg.getByTestId('rp-cmp').isChecked() && /so với hôm qua/.test(await txt('[data-testid=rp-kyl]')), `${W}: So với kỳ trước bật sẵn, ghi "so với hôm qua"`);
    ok(await pg.locator('[data-testid=rp-cards] [data-card]').count() === 4 && /Giảm giá bill .*Bán ghi nợ .*Hàng trả/.test(await txt('[data-testid=rp-small]')), `${W}: 4 thẻ chính + dòng nhỏ giảm giá / ghi nợ / trả`);
    ok(/Theo giờ/.test(await txt('[data-testid=rp]')) && await pg.getByTestId('rp-axis').isVisible(), `${W}: Hôm nay: biểu đồ theo giờ, có số trục`);
    ok(ph ? await pg.locator('#rp-kys').isVisible() && !(await pg.getByTestId('rp-ky').isVisible()) : await pg.getByTestId('rp-ky').isVisible(), `${W}: ${ph ? 'điện thoại: ô chọn kỳ' : 'chip kỳ'}`);
    if (ph) await pg.selectOption('#rp-bys', 'nhom'); else await pg.locator('[data-testid=rp-by] [data-v=nhom]').click();
    await w(1200);
    const sv = await call('GET', `reports/sales?from=${iso}&to=${iso}&by=nhom`), cat = sv.rows.find((r) => r.dt >= 120000 && r.k !== '')?.k;
    const rowT = await txt(`[data-testid=rp-tb] tr[data-row="${cat}"]`);
    ok(cat && rowT.includes(f(sv.rows.find((r) => r.k === cat).dt)) && /%/.test(rowT), `${W}: bảng nhóm hàng có Tỷ trọng, số = máy chủ (${cat})`);
    ok(!(await lay()), `${W}: Doanh thu không tràn`); await shot('dt');
    s = 'W3 chi tiết';
    await pg.locator(`[data-testid=rp-tb] tr[data-row="${cat}"]`).click(); await pg.waitForSelector('[data-testid=det-sum]', { timeout: 15000 }); await w(500);
    ok(/Doanh thu/.test(await txt('[data-testid=det-sum]')) && (await txt('[data-testid=det-h]')).includes('Đèn R3 bán chạy ' + T), `${W}: Chi tiết nhóm: tab Hàng có hàng vừa bán`);
    await pg.locator('[data-dt=i]').click(); await w(400);
    ok(await pg.locator(`[data-testid=det-i] [data-d="${hd}"]`).count() === 1, `${W}: tab Hoá đơn có ${hd}`);
    ok(!(await lay()), `${W}: hộp Chi tiết không tràn`);
    await pg.locator(`[data-testid=det-i] [data-d="${hd}"]`).click(); await w(1200);
    ok(await pg.locator('[data-modal]').count() === 2 && (await pg.locator('[data-modal]').last().innerText()).includes(hd), `${W}: bấm HĐ → mở hộp HĐ ${hd}`);
    await kb.press('Escape'); await w(300); await kb.press('Escape'); await w(500);
    ok(!(await pg.locator('[data-modal]').count()) && await pg.evaluate((c) => document.activeElement?.closest?.('tr')?.dataset.row === c, cat), `${W}: Esc đóng, con trỏ về dòng đã bấm`);
    s = 'W4 bộ ghim';
    await pg.locator('[data-tab=pin]').click(); await pg.waitForSelector('[data-testid=pin-tb]', { timeout: 15000 }); await w(800);
    const r1 = await txt(`[data-pin="${S1.id}"]`), r2 = await txt(`[data-pin="${S2.id}"]`);
    ok(p1 && p1.dt === 120000 && r1.includes(f(p1.dt)) && /đang bật/.test(r1), `${W}: bộ ${S1.name}: doanh thu ${f(p1?.dt)} = máy chủ, đang bật`);
    ok(/đang tắt/.test(r2), `${W}: bộ tắt vẫn hiện, ghi "đang tắt"`);
    ok((await txt('[data-testid=pin-sum]')).includes(f(pins.tot.dt)), `${W}: dòng Cộng = máy chủ ${f(pins.tot.dt)}`);
    ok(!(await lay()), `${W}: tab Bộ ghim không tràn`); await shot('pin');
    await pg.locator(`[data-pin="${S1.id}"]`).click(); await pg.waitForSelector('[data-testid=det-sum]', { timeout: 15000 }); await w(500);
    await pg.locator('[data-dt=n]').click(); await w(400);
    ok((await txt('[data-testid=det-n]')).includes('Đèn R3 nằm kho ' + T) && !(await txt('[data-testid=det-n]')).includes('Đèn R3 bán chạy ' + T), `${W}: chi tiết bộ: tab Không bán có hàng nằm kho`);
    ok(await pg.getByTestId('pin-edit').getAttribute('href') === '#/hang-hoa?t=ghim', `${W}: nút Sửa bộ ghim → Hàng hoá › Bộ ghim`);
    ok(!(await lay()), `${W}: chi tiết bộ không tràn`); await shot('det');
    await esc();
    s = 'đợt 2 bán chạy';
    await pg.locator('[data-tab=hang]').click(); await pg.waitForSelector('[data-testid=rp-top]', { timeout: 15000 }); await w(600);
    await pg.fill('#rp-iq', 'den r3 ban chay ' + T); await w(1500);
    ok(await pg.locator('[data-testid=rp-top] tr[data-top]').count() === 1 && await pg.locator(`[data-top="${A}"]`).count() === 1, `${W}: Bán chạy: ô tìm (gõ không dấu) lọc còn đúng hàng`);
    ok(!(await lay()), `${W}: Bán chạy không tràn`);
    await pg.locator(`[data-top="${A}"]`).click(); await pg.waitForSelector('[data-testid=det-sum]', { timeout: 15000 }); await w(400);
    await pg.locator('[data-dt=k]').click(); await w(300);
    ok(/Khách mua nhanh/.test(await txt('[data-testid=det-k]')) && /1 HĐ/.test(await txt('[data-testid=det-k]')), `${W}: chi tiết hàng: tab Khách mua`);
    await esc(); await pg.fill('#rp-iq', ''); await w(800);
    s = 'đợt 2 mua hàng';
    await pg.locator('[data-tab=mua]').click(); await pg.waitForSelector('[data-testid=rp-mtb]', { timeout: 15000 }); await w(600);
    await pg.locator('[data-testid=rp-mby] [data-v=nhom]').click(); await w(1200);
    await pg.locator(`[data-testid=rp-mtb] tr[data-row="${cat}"]`).click(); await pg.waitForSelector('[data-testid=det-sum]', { timeout: 15000 }); await w(400);
    await pg.locator('[data-dt=i]').click(); await w(300);
    ok(/Mua thuần/.test(await txt('[data-testid=det-sum]')) && await pg.locator(`[data-testid=det-i] [data-d="${pn}"]`).count() === 1, `${W}: Mua hàng › nhóm ${cat} → chi tiết có phiếu nhập ${pn}`);
    ok(!(await lay()), `${W}: chi tiết mua không tràn`);
    await esc();
    ok(!(await lay()), `${W}: tab Mua (dạng thẻ ở điện thoại) không tràn`);
    if (W === 1280) {
      await pg.locator('[data-tab=pin]').click(); await w(800);
      const [dl] = await Promise.all([pg.waitForEvent('download'), pg.getByTestId('rp-xls').click()]);
      ok(/bao-cao-pins/.test(dl.suggestedFilename()), `${W}: Xuất Excel tab Bộ ghim`);
      await pg.locator('#rp-ky [data-v=tn], [data-testid=rp-ky] [data-v=tn]').first().click(); await w(1200);
      ok(/so với cùng kỳ tháng trước/.test(await txt('[data-testid=rp-kyl]')), `${W}: Tháng này so với cùng kỳ tháng trước`);
    }
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.slice(0, 300).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
await call('PUT', 'catalog/settings/pinned', old);
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
