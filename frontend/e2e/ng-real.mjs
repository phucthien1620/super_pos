/* NG-1 Nguồn hàng trên MÁY CHỦ THẬT ("đồng ý NG-1" 2026-11-25, wireframe ng-1.html), 1280 / 390 / 320. Hàng, NCC, số là ví dụ.
   Hàng mua của 2 NCC (2 phiếu nhập) + 1 HĐ bán → In tem từ phiếu nhập: mã lô L…·yymmdd trên tem · xoá ô → lô gần nhất của hàng
   · POS hộp thông tin › Nguồn hàng: gõ mã lô → đúng NCC (chắc chắn) · gõ số HĐ → máy đoán NCC phiếu đầu · bảng mọi lần nhập
   · Trả NCC → hộp Trả NCC điền sẵn NCC + hàng · nhân viên: thấy NCC, không có giá nhập · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, d = new Date(), YY = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
const LOTS = {}, lot = (no) => LOTS[no] ?? `L${String(+no.replace(/\D/g, '')).padStart(4, '0')}·${YY}`; /* mã lô lấy từ máy chủ (ngày theo giờ máy chủ) */
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = `ng${W}${T}`, N = `Vòi thử nguồn ${W} ${T}`;
  await call('POST', 'catalog/products', { id, code: id.toUpperCase(), name: N, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base: 90000, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
  const s1 = await call('POST', 'purchase/suppliers', { name: `NCC Một ${W} ${T}` }), s2 = await call('POST', 'purchase/suppliers', { name: `NCC Hai ${W} ${T}` });
  const rc = async (sid, uid, price) => (await call('POST', 'purchase/receipts', { uid, sid, lines: [{ pid: id, vid: null, unit: 'cái', qty: 5, price, dT: '%', dV: 0, upd: false }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' })).no;
  const pn1 = await rc(s1.id, 'ng1' + id, 60000), pn2 = await rc(s2.id, 'ng2' + id, 62000);
  for (const r of (await call('GET', `purchase/src?pid=${id}`)).rows) LOTS[r.no] = r.lot;
  const cu = await call('POST', 'sales/customers', { name: 'Khách nguồn ' + id, type: 'than', phone: '0904' + String(T + W).padStart(6, '0'), limit: 0 });
  const hd = (await call('POST', 'sales/invoices', { uid: 'nh' + id, cid: cu.id, group: 'Lẻ', lines: [{ pid: id, vid: null, unit: 'cái', qty: 3, total: 270000 }], need: 270000, pay: { cash: 270000 }, discount: { type: 'vnd', val: 0 } })).no;
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t), txt = (s) => pg.locator(s).first().innerText();
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-modal] *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('.overflow-auto'); }));
  const login = async (who) => { await ctx.clearCookies(); await pg.goto(BASE + '#/'); await pg.reload(); await pg.waitForSelector('[data-testid=login]'); await w(400); await pg.locator('[role=option]', { hasText: who }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(1000); await esc(); };
  let s = '';
  try {
    s = 'tem'; await login('Chủ');
    await pg.evaluate(([i, l]) => { location.hash = `#/hang-hoa?kind=sp&tem=${i}*2&lot=${encodeURIComponent(l)}`; }, [id, lot(pn2)]); await w(1500);
    ok(await pg.locator('#tm-lot').inputValue() === lot(pn2) && (await txt('[data-modal]')).includes(lot(pn2)), `${W}: In tem từ phiếu nhập: mã lô ${lot(pn2)} trên tem`);
    await pg.fill('#tm-lot', ''); await w(1200);
    ok((await txt('[data-modal]')).includes(lot(pn2)) && /phiếu nhập \+ ngày yymmdd/.test(await txt('[data-testid=tm-lot-w]')), `${W}: xoá ô → lô phiếu nhập gần nhất của hàng (${lot(pn2)})`);
    ok(!(await lay()), `${W}: hộp In tem không tràn`);
    await esc();
    s = 'tra nguồn';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(800);
    await pg.fill('#q', N); await w(800); await pg.locator(`[data-pid="${id}"]`).first().click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w(800);
    await pg.getByTestId('if-ng').click(); await w(1500);
    ok(await pg.locator('[data-testid=ng]').isVisible() && (await txt(ph ? '[data-testid=ng-cards]' : '[data-testid=ng-rows]')).includes(pn1), `${W}: Nguồn hàng: bảng mọi lần nhập có ${pn1}, ${pn2}`);
    await pg.fill('#ng-q', lot(pn1).split('·')[0]); await kb.press('Enter'); await w(1200);
    ok((await txt('[data-testid=ng-sup]')) === s1.name && /chắc chắn/.test(await txt('[data-testid=ng-hit]')), `${W}: gõ mã lô ${lot(pn1).split('·')[0]} → ${s1.name} (chắc chắn)`);
    ok(!ph ? /Giá nhập \S+/.test(await txt('[data-testid=ng-hit]')) : true, `${W}: Chủ thấy giá nhập`);
    await pg.fill('#ng-q', hd); await kb.press('Enter'); await w(1200);
    ok((await txt('[data-testid=ng-sup]')) === s1.name && /máy đoán/.test(await txt('[data-testid=ng-hit]')), `${W}: gõ HĐ ${hd} → máy đoán ${s1.name} (phiếu đầu)`);
    ok(!(await lay()), `${W}: Tra nguồn không tràn`);
    if (ph) { const h = (await pg.locator('#ng-tn').boundingBox()).height; ok(h >= 44, `${W}: nút Trả NCC cao ${h}px`); }
    s = 'trả ncc';
    await pg.click('#ng-tn'); await w(2000);
    const tm = await txt('[data-modal]');
    ok(tm.includes(N) && (await pg.locator('#rf-s').inputValue()).includes(s1.name) /* MH-15: NCC nằm trong ô gõ tìm */, `${W}: Trả NCC mở sẵn ${s1.name} + ${N}`);
    await esc();
    s = 'nhân viên';
    await login('Lan');
    await pg.fill('#q', N); await w(800); await pg.locator(`[data-pid="${id}"]`).first().click({ button: 'right' }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w(800);
    await pg.getByTestId('if-ng').click(); await w(800); await pg.fill('#ng-q', lot(pn2).split('·')[0]); await kb.press('Enter'); await w(1200);
    const ht = await txt('[data-testid=ng-hit]');
    ok((await txt('[data-testid=ng-sup]')) === s2.name && !/Giá nhập/.test(ht) && !/Giá nhập/.test(await txt('[data-testid=ng]')), `${W}: nhân viên thấy ${s2.name}, không có giá nhập`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
