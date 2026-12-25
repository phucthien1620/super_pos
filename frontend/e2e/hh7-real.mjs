/* HH-7 ảnh hàng + hàng đi kèm trên MÁY CHỦ THẬT ("đồng ý HH-7C1…C5", wireframe hh-7.html), 1440 + 390:
   hồ sơ hàng: chọn file 2 ảnh (ảnh thật, máy chủ nén WebP) · bấm ảnh nhỏ = ảnh chính · dán ảnh → 3/3 đủ · Enter ảnh chính = xem lớn, → đổi ảnh, Xoá ·
   Hàng đi kèm: tìm ↓ Enter liên kết, nhãn lưu khi rời ô, hai chiều · POS: ảnh nhỏ trên ô, nút đi kèm, Alt+L → Enter / phím 1 thêm, hộp vẫn mở, Esc ·
   dòng giỏ đang chọn: Đi kèm + Ảnh (hộp thông tin có ảnh lớn) · danh sách Hàng hoá có ảnh · nhân viên: thêm ảnh được, không Xoá, Hàng đi kèm chỉ xem · chống tràn. */
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, cat: 'dn-van', ...o });
const br = await chromium.launch(), errs = [];
for (const [W, H, k0] of [[1440, 900, 1], [390, 844, 5]]) {
  const D = `d${T}${k0}`, L = `l${T}${k0}`, DN = `Dao rọc Cmart ${T}-${k0}`, LN = `Lưỡi dao LRT ${T}-${k0}`;
  await call('POST', 'catalog/products', P({ id: D, code: `DAO-${T}-${k0}`, name: DN, base: 45000, costFix: 30000 }));
  await call('POST', 'catalog/products', P({ id: L, code: `LUOI-${T}-${k0}`, name: LN, base: 28000, costFix: 15000 }));
  await call('POST', 'inventory/adjust', { why: 'Tồn đầu (e2e)', lines: [{ pid: D, v: 12 }, { pid: L, v: 40 }] });

  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await edPg(ctx), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = (sel) => pg.evaluate((s) => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(s)].filter((e) => e.offsetParent).every((e) => e.scrollWidth <= e.clientWidth + 1), sel);
  const toast = () => pg.evaluate(() => [...document.querySelectorAll('[role=status], [data-testid=toast-err]')].map((e) => e.textContent).join(' | ')); /* ANH-3: có thể chồng thông báo "vừa cập nhật" */
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/hh7-${W}-${n}.png` }) : null);
  const login = async (n) => {
    await pg.goto(BASE + '#/'); await w(1200);
    if (!(await pg.locator('[data-testid=login]').count())) { await esc(); await pg.locator('body').click({ position: { x: 2, y: H - 10 } }); await kb.press('Alt+u'); await w(600); }
    await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
    await pg.waitForSelector('[data-pid]'); await w(500); await esc();
  };
  const go = async (h) => { await pg.evaluate((x) => { location.hash = x; }, h); await w(1500); };
  /* ảnh thật: vẽ canvas trong trình duyệt → PNG */
  const png = (c) => pg.evaluate((col) => { const cv = document.createElement('canvas'); cv.width = 900; cv.height = 600; const x = cv.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 900, 600); x.fillStyle = '#fff'; x.fillRect(100, 100, 300, 200); return cv.toDataURL('image/png').split(',')[1]; }, c);
  const file = async (n, c) => ({ name: n, mimeType: 'image/png', buffer: Buffer.from(await png(c), 'base64') });
  const imgsOf = async (pid) => (await call('GET', 'catalog')).products.find((p) => p.id === pid).imgs;
  const imgOk = (sel) => pg.evaluate((s) => { const i = document.querySelector(s); return !!i && i.tagName === 'IMG' && i.complete && i.naturalWidth > 0; }, sel);
  try {
    await login('Chủ');
    /* ---------- 1 · ảnh hồ sơ hàng ---------- */
    await go('#/hang-hoa?ed=' + D); await pg.waitForSelector('[data-testid=gal]');
    ok(/0\/3 ảnh/.test(await pg.locator('[data-testid=g-n]').innerText()) && (await pg.locator('#img-add').innerText()).includes('Ảnh chính'), W + ' hồ sơ: chưa có ảnh → ô "+ Ảnh chính"');
    ok(await pg.evaluate(() => document.querySelector('[data-testid=gal]').getBoundingClientRect().bottom <= document.querySelector('#e-name').getBoundingClientRect().top + 1), W + ' khung ảnh nằm trên tên hàng');
    await pg.setInputFiles('[data-testid=img-file]', [await file('a.png', '#c03030'), await file('b.png', '#3050c0')]); await w(1500);
    for (let i = 0; i < 4 && await pg.locator('#fit-skip').count(); i++) { await pg.click('#fit-skip'); await w(300); } /* ANH-3: hộp Căn ảnh tự mở → Bỏ qua */
    let im = await imgsOf(D);
    ok(im.length === 2 && /2\/3 ảnh/.test(await pg.locator('[data-testid=g-n]').innerText()) && await imgOk('#g-main img') && await imgOk('#g-t1 img'), W + ' chọn 2 ảnh → máy chủ lưu, ảnh chính + ảnh nhỏ hiện ảnh thật');
    const k1 = im[1].k;
    await pg.click('#g-t1'); await w(1000);
    ok((await imgsOf(D))[0].k === k1 && /ảnh chính/.test(await toast()), W + ' bấm ảnh nhỏ → thành ảnh chính (máy chủ)');
    const b64 = await png('#30a050');
    await pg.evaluate((b) => { const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const dt = new DataTransfer(); dt.items.add(new File([u], 'dan.png', { type: 'image/png' }));
      document.querySelector('[data-testid=gal]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, b64); await w(1500);
    for (let i = 0; i < 4 && await pg.locator('#fit-skip').count(); i++) { await pg.click('#fit-skip'); await w(300); } /* ANH-3: hộp Căn ảnh tự mở → Bỏ qua */
    ok((await imgsOf(D)).length === 3 && /3\/3 ảnh/.test(await pg.locator('[data-testid=g-n]').innerText()) && !(await pg.locator('#img-add').count()) && /Đủ 3 ảnh/.test(await pg.locator('[data-testid=gal]').innerText()), W + ' Ctrl+V dán ảnh → 3/3, hết ô thêm, báo đủ');
    ok(await noX('[data-testid=gal],[data-testid=gal] *'), W + ' khung ảnh không tràn');
    await pg.focus('#g-main'); await kb.press('Enter'); await w(800);
    ok(/ảnh 1\/3 · ảnh chính/.test(await pg.locator('[data-testid=vw-t]').innerText()) && await imgOk('[data-modal] img'), W + ' Enter ảnh chính → xem lớn (800px)');
    await kb.press('ArrowRight'); await w(300);
    ok(/ảnh 2\/3/.test(await pg.locator('[data-testid=vw-t]').innerText()), W + ' → ảnh sau');
    await shot('viewer');
    await pg.click('#vw-del'); await w(1200);
    ok((await imgsOf(D)).length === 2 && !(await pg.locator('[data-testid=vw-t]').count()) && /2\/3/.test(await pg.locator('[data-testid=g-n]').innerText()), W + ' Chủ xoá ảnh → 2/3');

    /* ---------- 2 · hàng đi kèm ---------- */
    if (W < 760) { if (await pg.locator('#tab-loai').count()) await pg.click('#tab-loai'); /* HHM-1: bỏ thẻ Hàng / Giá · kho */ await w(); } /* HH-8: Đi kèm ở tab Giá · kho */
    await pg.fill('#lk-q', LN); await w(300);
    ok(await pg.locator(`#lk-cl [data-pick="${L}"]`).count() === 1 && !(await pg.locator(`#lk-cl [data-pick="${D}"]`).count()), W + ' tìm hàng đi kèm: có lưỡi, không có chính nó');
    await kb.press('ArrowDown'); await kb.press('Enter'); await w(1200);
    let ls = (await call('GET', 'catalog')).links.filter((x) => x.a === D);
    ok(ls.length === 1 && ls[0].b === L && await pg.locator(`[data-testid=kem] [data-lk="${L}"]`).count() === 1, W + ' ↓ Enter → liên kết dao ↔ lưỡi (máy chủ)');
    await pg.fill(`[data-lab="${L}"]`, 'lưỡi thay'); await kb.press('Enter'); await w(1000);
    ls = (await call('GET', 'catalog')).links.filter((x) => x.a === D);
    ok(ls[0].la === 'lưỡi thay', W + ' nhãn: Enter lưu');
    const wide = await pg.evaluate(() => [document.documentElement.scrollWidth, innerWidth, ...[...document.querySelectorAll('[data-testid=kem] *, [data-testid=gal] *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 3).map((e) => e.tagName + '.' + e.className.toString().slice(0, 40))]);
    ok(wide[0] <= wide[1] + 1 && wide.length === 2, W + ' hồ sơ: ảnh + hàng đi kèm không tràn ngang ' + JSON.stringify(wide));
    await shot('ho-so');
    await esc(); await kb.press('Escape'); await w(400);
    await go('#/hang-hoa?ed=' + L); await pg.reload(); await w(2000); await pg.waitForSelector('[data-testid=kem]', { state: 'attached' }); if (W < 760) { if (await pg.locator('#tab-loai').count()) await pg.click('#tab-loai'); /* HHM-1: bỏ thẻ Hàng / Giá · kho */ await w(); }
    ok(await pg.locator(`[data-testid=kem] [data-lk="${D}"]`).count() === 1, W + ' hai chiều: hồ sơ lưỡi thấy dao');
    await pg.fill(`[data-lab="${D}"]`, 'dùng cho dao'); await pg.locator('#lk-q').focus(); await w(1000);
    ok((await call('GET', 'catalog')).links.find((x) => x.a === D).lb === 'dùng cho dao', W + ' nhãn chiều ngược: rời ô lưu');
    await kb.press('Escape'); await w(300); await kb.press('Escape'); await w(400);

    /* ---------- 3 · POS ---------- */
    await go('#/'); await pg.reload(); await w(2000); await esc();
    const q = pg.locator('#pos-search, [data-testid=pos-q], input[aria-label^="Tìm hàng"]').first();
    await q.fill(DN); await w(700);
    const tile = pg.locator(`[data-pid="${D}"]`).first();
    ok(await tile.locator('img').count() === 1 && await tile.locator('[data-testid=t-lk]').count() === 1, W + ' POS: ô dao có ảnh nhỏ + nút đi kèm');
    ok(await pg.evaluate((d) => { const t = document.querySelector(`[data-pid="${d}"]`); return t.scrollWidth <= t.clientWidth + 1; }, D), W + ' ô hàng không tràn');
    await kb.press('Alt+l'); await w(700);
    ok(await pg.locator('[data-testid=ak] button[data-a]').count() === 1 && /lưỡi thay/.test(await pg.locator('[data-testid=ak]').innerText()), W + ' Alt+L ô đang viền → hộp Hàng đi kèm (nhãn chiều dao)');
    await shot('ak');
    await kb.press('Enter'); await w(800);
    const qtyL = () => pg.evaluate((l) => { const ln = [...document.querySelectorAll('[data-testid=line]')].find((x) => x.textContent.includes(l)); return ln ? +(ln.querySelector('input[aria-label="Số lượng"]')?.value ?? 0) : 0; }, LN);
    ok(await qtyL() === 1 && await pg.locator('[data-testid=ak]').count() === 1, W + ' Enter thêm lưỡi vào giỏ, hộp vẫn mở');
    await kb.press('1'); await w(800);
    ok(await qtyL() === 2, W + ' phím 1 thêm nhanh → lưỡi 2');
    await kb.press('Escape'); await w(500);
    ok(!(await pg.locator('[data-modal]').count()), W + ' Esc đóng hộp');
    await esc();
    await q.fill(DN); await w(500); await kb.press('Enter'); await w(800); await esc();
    if (!(await pg.locator('[data-testid=line]').first().isVisible())) { await pg.getByRole('button', { name: 'Xem giỏ' }).first().click(); await w(600); }
    const dl = pg.locator('[data-testid=line]', { hasText: DN }).first();
    await dl.locator('[data-testid=ln-name]').click(); await w(400);
    ok(await dl.locator('[data-testid=ln-ak] [data-ak]').count() === 1 && await dl.locator('[data-testid=ln-ak] [data-im]').count() === 1, W + ' dòng giỏ đang chọn: nút Đi kèm (1) + Ảnh');
    await dl.locator('[data-im]').click(); await w(1000);
    ok(await imgOk('[data-testid=if-img] img'), W + ' Ảnh → hộp thông tin có ảnh lớn');
    await esc();
    ok(!errs.length, W + ' không lỗi JS (Chủ) ' + errs.join(' | '));

    /* ---------- 4 · danh sách Hàng hoá ---------- */
    await go('#/hang-hoa'); await w(800);
    const sq = pg.locator('#q');
    await sq.fill(DN); await w(800);
    ok(await pg.evaluate((d) => !!document.querySelector(`[data-img] img`) && [...document.querySelectorAll('[data-img]')].length >= 1, D), W + ' danh sách Hàng hoá: dòng có ảnh nhỏ');
    await shot('list');

    /* ---------- 5 · nhân viên (không vào Hàng hoá: thêm ảnh ở hộp thông tin hàng POS) ---------- */
    await login('Lan');
    const q2 = pg.locator('input[aria-label="Tìm hàng"]').first();
    await q2.fill(DN); await w(700); await kb.press('Alt+i'); await w(1000);
    ok(await pg.locator('#if-add').count() === 1 && await imgOk('[data-testid=if-img] img'), W + ' nhân viên: hộp thông tin có ảnh + nút "+ Ảnh"');
    await pg.setInputFiles('[data-testid=if-file]', [await file('c.png', '#909020')]); await w(1500);
    ok(!(await pg.locator('[data-testid=fit-box]').count()), W + ' ANH-3: nhân viên thêm ảnh không mở hộp Căn ảnh');
    ok((await imgsOf(D)).length === 3 && !(await pg.locator('#if-add').count()), W + ' nhân viên thêm được ảnh → 3/3, hết nút thêm');
    await pg.click('#if-big'); await w(800);
    ok(await pg.locator('[data-testid=vw-t]').count() === 1 && !(await pg.locator('#vw-del').count()) && !(await pg.locator('#vw-main').count()), W + ' nhân viên: xem lớn, không Xoá / Đặt chính');
    await esc();
    await q2.fill(DN); await w(700); await kb.press('Alt+l'); await w(700);
    ok(await pg.locator('[data-testid=ak] button[data-a]').count() === 1, W + ' nhân viên: Alt+L xem / thêm hàng đi kèm');
    await esc();
    ok(!errs.length, W + ' không lỗi JS ' + errs.join(' | '));
  } catch (e) { ok(false, W + ' lỗi: ' + e.message.split('\n')[0]); await shot('loi'); }
  await ctx.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
