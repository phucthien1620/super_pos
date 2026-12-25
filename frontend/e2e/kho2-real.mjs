/* KHO-2 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-02, wireframe kho-2.html W1–W3) · 1280 / 390 / 320. Hàng, kệ là ví dụ.
   Kho mở tab Tổng quan · ô Âm tồn → danh sách có hàng âm → "Tạo đợt kiểm từ n món" → hộp + Đợt kiểm chip "Âm tồn" bật sẵn → TẠO ĐỢT → máy chủ lưu "Nhanh: Âm tồn"
   · ngưỡng kệ chưa kiểm đổi + máy nhớ · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = `am${W}${T}`, NM = `Co nối âm ${W} ${T}`;
  await call('POST', 'catalog/products', { id, code: id.toUpperCase(), name: NM, alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', cat: 'son', gp: {}, base: 12000, shelf: 'KÂ' + W, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
  const r = spawnSync(process.env.PYTHON || 'python3', ['-W', 'ignore', 'manage.py', 'shell'], { cwd: new URL('../../backend/', import.meta.url).pathname, encoding: 'utf8', env: process.env,
    input: `from catalog.models import StockDoc, StockMove\nStockMove.objects.create(doc=StockDoc.objects.first(), product_id='${id}', qty=-4)\nprint('ok')` });
  ok(/ok/.test(r.stdout), `${W}: dựng hàng âm tồn ${(r.stderr || '').trim().split('\n').pop() ?? ''}`);
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(800); await esc();
    await pg.evaluate(() => { try { localStorage.removeItem('spos.kho.th'); } catch { /* */ } location.hash = '#/kho'; });
    s = 'W1 Tổng quan';
    await pg.waitForSelector('[data-tile=am]', { timeout: 30000 }); await w(400);
    ok(+(await pg.locator('[data-tile=am] b').innerText()) >= 1 && await pg.locator('[role=tab][aria-selected=true]').innerText().then((t) => /Tổng quan/.test(t)), `${W}: Kho mở tab Tổng quan, ô Âm tồn ≥ 1`);
    ok(!(await lay()), `${W}: Tổng quan không tràn`);
    s = 'W2 danh sách';
    await pg.click('[data-tile=am]'); await pg.waitForSelector('[data-testid=ov-list][data-k=am]'); await w(500);
    ok((await pg.getByTestId('ov-list').innerText()).includes(NM), `${W}: bấm Âm tồn → danh sách có "${NM}"`);
    ok(!(await lay()), `${W}: danh sách không tràn`);
    await pg.click('#ov-mk'); await pg.waitForSelector('#nw-ok'); await w(1200);
    ok(await pg.locator('[data-qk=am]').getAttribute('aria-pressed') === 'true' && (await pg.getByTestId('nw-pv').innerText()).includes(NM), `${W}: hộp + Đợt kiểm: chip "Âm tồn" bật sẵn, xem trước có hàng âm`);
    ok(!(await lay()), `${W}: hộp + Đợt kiểm không tràn`);
    await pg.click('#nw-ok'); await w(1500);
    const a = (await call('GET', 'stock/audits')).find((x) => /Nhanh: Âm tồn/.test(x.scTxt ?? ''));
    ok(!!a && await pg.locator('[role=tab][aria-selected=true]').innerText().then((t) => /Kiểm kho/.test(t)), `${W}: TẠO ĐỢT → máy chủ lưu "${a?.scTxt}", sang tab Kiểm kho`);
    if (a) await call('POST', `stock/audits/${a.no}/act`, { a: 'huy' });
    s = 'ngưỡng';
    await pg.click('[data-tab=ov]'); await pg.waitForSelector('#ov-ke'); await pg.selectOption('#ov-ke', '60'); await w(800);
    ok(/> 60 ngày/.test(await pg.locator('[data-tile=ke]').innerText()), `${W}: đổi ngưỡng kệ 60 ngày → ô đổi chữ`);
    await pg.reload(); await pg.waitForSelector('#ov-ke'); await w(600);
    ok(await pg.inputValue('#ov-ke') === '60', `${W}: tải lại trang vẫn nhớ ngưỡng 60`);
  } catch (e) { ok(false, `${W}: lỗi ở bước "${s}": ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
console.log(fail ? `KHO2: ${fail} lỗi` : 'KHO2: tất cả đạt');
process.exit(fail ? 1 : 0);
