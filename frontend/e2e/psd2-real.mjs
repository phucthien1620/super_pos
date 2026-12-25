/* PSD-2 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-09, wireframe psd-2.html) · máy B ở 1280 / 390 / 320, máy A luôn 1280. Hàng, tên là ví dụ.
   A in phiếu soạn (mã PS…) → B quét mã ở ô tìm → hộp "Nhận về máy này" (quầy A, khách, số dòng) → Enter → bill sang B + mở Đối chiếu soạn, A tự gỡ bill.
   A đang thu tiền bill có phiếu soạn → B quét: nhãn "đang thu tiền", nút Nhận khoá. Mã không có bill nào → báo "Không tìm thấy". Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (id, name, base) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
const until = async (f, ms = 15000) => { const t = Date.now(); for (;;) { const v = await f(); if (v || Date.now() - t > ms) return v; await new Promise((r) => setTimeout(r, 400)); } };
const br = await chromium.launch(), errs = [];
const open = async (W, quay) => {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(quay + ' ' + W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  await esc(); await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+w'); await w(); await pg.fill('[data-testid=mm-quay]', quay); await pg.press('[data-testid=mm-quay]', 'Enter'); await w(); await esc();
  const cart = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').evaluate((e) => e.click()); await w(); } };
  const scan = async (q) => { await esc(); if (ph && await pg.getByLabel('Thu giỏ').count() && await pg.getByLabel('Thu giỏ').first().isVisible()) { await pg.getByLabel('Thu giỏ').first().click(); await w(300); } await pg.fill('#q', q); await kb.press('Enter'); await w(600); };
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const names = () => pg.evaluate(() => [...document.querySelectorAll('[data-testid=line] [data-testid=ln-name]')].map((x) => x.textContent).join(' | '));
  return { ctx, pg, kb, w, esc, cart, scan, toast, lay, names };
};
/* máy A: bill mới 1 hàng → in phiếu soạn → mã PS */
const pick = async (A, code) => {
  await A.scan(code); await A.cart();
  await A.pg.click('[data-testid=b-print]'); await A.w(200); await A.pg.click('[data-testid=b-pick]'); await A.pg.waitForSelector('#pk-ok'); await A.pg.click('#pk-ok'); await A.w(1200);
  return /PS[0-9A-Z]{6}/.exec(await A.pg.locator('#c-chk').innerText().catch(() => ''))?.[0] ?? '';
};
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const X = `px${W}${T}`, Y = `py${W}${T}`, QA = `Quầy A${W}`, QB = `Quầy B${W}`;
  await P(X, `Sơn PSD2 ${W} ${T}`, 120000); await P(Y, `Cọ PSD2 ${W} ${T}`, 15000);
  await call('POST', 'inventory/adjust', { why: 'e2e PSD-2', lines: [X, Y].map((pid) => ({ pid, vid: '', v: 50 })) });
  let s = '', A, B;
  try {
    s = 'mở 2 máy'; A = await open(1280, QA); B = await open(W, QB);
    s = 'nhận bill qua quét';
    const ps = await pick(A, '2*' + X.toUpperCase());
    ok(/^PS[0-9BCGHKLMNPQTV]{6}$/.test(ps), `${W}: A in soạn → mã ${ps} (không chữ bộ gõ đổi được)`);
    const seen = await until(async () => (await call('GET', 'drafts')).some((d) => d.id.startsWith('pos-bills-') && (d.data.bills || []).some((b) => b.psn === ps)));
    await B.w(3500); /* B hỏi máy chủ ~3 giây / lần */
    await B.scan(ps);
    const box = await until(async () => B.pg.getByTestId('psg').isVisible().catch(() => false), 8000);
    const t1 = box ? await B.pg.locator('[data-modal]').last().innerText() : '';
    ok(seen && box && t1.includes(ps) && t1.includes(QA) && /1 dòng/.test(t1), `${W}: B quét ${ps} → hộp Nhận về máy này "${t1.replace(/\s+/g, ' ').slice(0, 90)}"`);
    ok(!(await B.lay()), `${W}: hộp nhận bill không tràn`);
    const okBtn = B.pg.locator('#psg-ok'), bb = await okBtn.boundingBox();
    ok(await okBtn.evaluate((e) => e === document.activeElement) && (W >= 500 || (bb?.height ?? 0) >= 44), `${W}: nút NHẬN có focus sẵn, cao ${Math.round(bb?.height ?? 0)}px`);
    await B.kb.press('Enter');
    const ck = await until(async () => B.pg.locator('#ck-scan').isVisible().catch(() => false), 8000);
    ok(ck && (await B.pg.locator('[data-modal]').last().innerText()).includes(ps), `${W}: Enter → bill sang B + mở Đối chiếu soạn ${ps}`);
    ok(/Đã nhận bill/.test(await B.toast()), `${W}: B báo "Đã nhận bill ${QA} …"`);
    await B.esc(); await B.cart();
    ok((await B.names()).includes(`Sơn PSD2 ${W}`), `${W}: giỏ B có hàng của bill A`);
    ok(await until(async () => !(await A.names()).includes(`Sơn PSD2 ${W}`)), `${W}: A tự gỡ bill đã chuyển`);

    s = 'A đang thu tiền';
    await A.esc();
    const ps2 = await pick(A, Y.toUpperCase());
    await A.pg.click('#c-chk'); await A.pg.waitForSelector('#ck-scan'); await A.w(300);
    await A.pg.locator('[data-ck] input').first().fill('1'); await A.kb.press('Tab'); await A.w(300);
    await A.pg.click('#ck-go'); await A.pg.waitForSelector('#py-ok', { timeout: 8000 }); await A.w(4000); /* máy chủ biết A đang thu tiền */
    await B.w(3500); await B.scan(ps2);
    const box2 = await until(async () => B.pg.getByTestId('psg').isVisible().catch(() => false), 8000);
    const t2 = box2 ? await B.pg.locator('[data-modal]').last().innerText() : '';
    ok(box2 && /đang thu tiền/.test(t2) && await B.pg.locator('#psg-ok').isDisabled(), `${W}: A đang thu tiền → B thấy "đang thu tiền", nút Nhận khoá`);
    ok(!(await B.lay()), `${W}: hộp (đang thu tiền) không tràn`);
    await B.kb.press('Escape'); await B.w(300);
    ok(!(await B.pg.getByTestId('psg').count()), `${W}: Esc đóng hộp`);
    await A.esc();

    s = 'mã không có';
    await B.scan('PSQQQQQQ');
    ok(/Không tìm thấy bill nào đang mở có phiếu soạn PSQQQQQQ/.test(await B.toast()), `${W}: mã không có bill → báo "Không tìm thấy"`);
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 4).join(' ')}`); }
  await A?.ctx.close(); await B?.ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'PSD-2: tất cả đạt');
process.exit(fail ? 1 : 0);
