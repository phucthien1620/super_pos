/* DV-14 trên MÁY CHỦ THẬT ("đồng ý DV-14" 2026-11-14): Tiếp nhận BH / sửa chữa · danh sách tra BH thu gọn sau khi Thêm (giữ chữ, "Hiện lại kết quả") ·
   nút Đóng / Esc ở ô tra đóng danh sách (không đóng hộp) · gõ lại thì mở · món đã thêm đủ SL: "Đã thêm" · ↓ từ ô tra vào danh sách, Enter thêm. 1440 / 390 / 320. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const keo = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
await call('PUT', 'catalog/products/keo', { ...keo, warranty: '6 tháng', warrantyOwn: true });
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844], [320, 640]]) {
  const ph = '0917 ' + String(T).slice(-3) + ' ' + String(W).slice(-3);
  const hd = (await call('POST', 'sales/invoices', { uid: `dv14-${W}-${T}`, cid: 'walk', walk: { name: 'Chú Tám ' + T, phone: ph }, group: 'Lẻ',
    lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }, { pid: 'bang', vid: null, unit: 'cuộn', qty: 1, total: 6000 }], need: 30000, pay: { cash: 30000 }, discount: { type: 'vnd', val: 0 } })).no;
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const act = () => pg.evaluate(() => document.activeElement?.id || document.activeElement?.dataset.add || '');
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    await pg.evaluate(() => { location.hash = '#/?sc=new'; }); await w(800);
    await pg.fill('#sn-q', hd); await w(1200);
    ok(await pg.locator('[data-add]').count() === 2, `${W}: tra theo số HĐ → 2 dòng`);
    await kb.press('ArrowDown'); await w(100);
    ok(await act() === `${hd}-0`, `${W}: ↓ từ ô tra vào dòng đầu`);
    await kb.press('Enter'); await w(500);
    ok(await pg.getByTestId('sn-fold').isVisible() && !(await pg.getByTestId('sn-res').count()) && await pg.inputValue('#sn-q') === hd && await act() === 'sn-q', `${W}: Thêm → danh sách thu gọn, giữ chữ, focus về ô tra`);
    await pg.click('#sn-more'); await w(300);
    ok(await pg.locator(`[data-add="${hd}-0"]`).isDisabled() && /Đã thêm/.test(await pg.locator(`[data-add="${hd}-0"]`).innerText()), `${W}: Hiện lại kết quả: món đã thêm ghi "Đã thêm", không thêm trùng`);
    await pg.focus('#sn-q'); await kb.press('Escape'); await w(300);
    ok(await pg.getByTestId('sc-new').isVisible() && !(await pg.getByTestId('sn-res').count()), `${W}: Esc ở ô tra: đóng danh sách, hộp Tiếp nhận vẫn mở`);
    await pg.fill('#sn-q', hd + ' '); await w(1200);
    ok(await pg.getByTestId('sn-res').isVisible(), `${W}: gõ lại → danh sách mở lại`);
    await pg.click('#sn-close'); await w(200);
    ok(!(await pg.getByTestId('sn-res').count()) && await act() === 'sn-q', `${W}: nút Đóng · Esc → đóng, focus ô tra`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dv14-${W}.png` }).catch(() => {});
  } catch (e) { ok(false, W + ': lỗi ' + e.message.split('\n')[0]); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dv14-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
process.exit(fail ? 1 : 0);
