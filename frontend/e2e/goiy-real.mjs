/* GH G2 Gợi ý sắp xếp với MÁY CHỦ THẬT ("đồng ý GH2-1…GH2-4"). Chạy qua e2e/real.sh. Chủ 1440 · 390 + Nhân viên.
   Thẻ A (hàng lẻ "Ống BM phi 42" → Ống PVC Bình Minh) điền sẵn · Bỏ qua C máy chủ nhớ qua tải lại + Hiện lại · B Đồng ý → PIN → gộp thật → Hoàn tác
   · Chuẩn cách viết: đổi tên lưu máy chủ + Hoàn tác · Nhân viên không thấy nút, API 403. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, L = 'z' + String(T).replace(/\d/g, (d) => 'abcdefghij'[d]);
const P = (o) => ({ alias: '', spec: '', brand: '', cat: 'dn-ong', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, base: 20000, costFix: 12000, ...o });
const ids = { a: 'gy-a' + T, b0: 'gy-b0' + T, b1: 'gy-b1' + T, k0: 'gy-k0' + T, k1: 'gy-k1' + T, r: 'gy-r' + T };
const names = { a: `Ống BM phi 42 e2e${T}`, b0: `Bạc đạn ${L} 6200`, b1: `Bạc đạn ${L} 6201`, k0: `Keo ${L} dán ống`, k1: `Keo ${L} dán ống PVC`, r: `Co D21 ${L}` };
for (const k of Object.keys(ids)) await call('POST', 'catalog/products', P({ id: ids[k], code: ids[k].toUpperCase(), name: names[k], ...(k === 'a' ? { units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây' } : {}) }));
await call('POST', 'inventory/adjust', { why: 'Tồn đầu (e2e gợi ý)', lines: [{ pid: ids.b0, v: 3 }, { pid: ids.b1, v: 4 }] });
const prod = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const br = bang(await chromium.launch()), errs = [];
const login = async (pg, who, hash) => {
  const kb = pg.keyboard;
  await pg.goto(BASE + hash); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
};
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const pg = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t), txt = (s) => pg.locator(s).first().innerText();
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const card = (t, id) => pg.locator(`[data-sug=${t}][data-ids*="${id}"]`);
  const open = async () => { await (async () => { if (!(await pg.locator('#b-sug').isVisible())) await pg.click('#b-more'); await pg.click('#b-sug'); })(); await w(1200); };
  const pin = async () => { await pg.waitForSelector('#pin-in'); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(2500); };
  try {
    await login(pg, 'Chủ', '#/hang-hoa');
    await open();
    ok(await pg.getByTestId('sug').isVisible() && true, W + ' Hàng hoá › Gợi ý sắp xếp (n): danh sách từ máy chủ');
    ok(/Ống PVC Bình Minh/.test(await card('A', ids.a).innerText()), W + ' thẻ A: "Ống BM phi 42" giống Ống PVC Bình Minh');
    await card('A', ids.a).locator('[data-act=ok]').click(); await w(800);
    ok((await pg.locator('[data-kind=A][aria-checked=true]').count()) === 1 && /Ống PVC Bình Minh/.test(await pg.inputValue('#g-tgt')), W + ' Đồng ý A → popup Gộp kiểu A, đích điền sẵn');
    await kb.press('Escape'); await w(400);
    /* Bỏ qua: máy chủ nhớ, tải lại vẫn ẩn */
    ok(/Nghi trùng/.test(await card('C', ids.k0).innerText()), W + ' thẻ C: "Keo … dán ống" nghi trùng "… PVC"');
    await card('C', ids.k0).locator('[data-act=skip]').click(); await w(1200);
    await pg.reload(); await w(1800); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await open();
    ok(!(await card('C', ids.k0).count()) && await pg.locator('#sug-reset').isVisible(), W + ' Bỏ qua → tải lại vẫn ẩn (máy chủ nhớ), có "Hiện lại … gợi ý đã bỏ qua"');
    await pg.click('#sug-reset'); await w(1200);
    ok((await card('C', ids.k0).count()) === 1, W + ' Hiện lại → thẻ C về');
    /* B: gộp thật + hoàn tác */
    await card('B', ids.b0).locator('[data-act=ok]').click(); await w(800);
    ok((await pg.locator('[data-kind=B][aria-checked=true]').count()) === 1 && (await pg.inputValue('#g-name')).startsWith('Bạc đạn'), W + ' Đồng ý B → kiểu B, tên "' + await pg.inputValue('#g-name') + '"');
    await pg.click('#g-next'); await w(1200);
    ok((await pg.evaluate(() => [...document.querySelectorAll('[data-testid=g-match] input[data-f=b]')].map((x) => x.value).join(','))) === '6200,6201', W + ' B: giá trị loại điền sẵn 6200, 6201');
    await pg.click('#g-next'); await w(1200); await pg.click('#g-ok'); await w(600); await pin();
    const t1 = await toast(), no = (/GH-\d{4}/.exec(t1) || [''])[0];
    ok(!!no && (await prod(ids.b0)).st === 'luu' && !(await card('B', ids.b0).count()), W + ' PIN Chủ → máy chủ gộp (' + no + '), thẻ B mất');
    await pg.locator('[role=status] button', { hasText: 'Hoàn tác' }).first().click(); await w(600); await pin();
    ok((await prod(ids.b0)).st === 'ban' && (await card('B', ids.b0).count()) === 1, W + ' Hoàn tác (PIN) → hàng cũ bán lại, thẻ B hiện lại');
    /* Chuẩn cách viết */
    await card('ren', ids.r).locator('[data-act=ok]').click(); await w(600);
    ok(new RegExp(`Co Ø21 ${L}`).test(await txt(`[data-testid=ren-t] tr[data-ren="${ids.r}"]`)), W + ' Xem đổi tên: Co D21 → Co Ø21');
    const n = await pg.locator('[data-testid=ren-t] tbody tr').count();
    for (let i = 0; i < n; i++) { const tr = pg.locator('[data-testid=ren-t] tbody tr').nth(i); if ((await tr.getAttribute('data-ren')) !== ids.r) await tr.locator('input[type=checkbox]').uncheck(); } /* chỉ đổi hàng của bài kiểm */
    await kb.press('Control+s'); await w(2500);
    ok((await prod(ids.r)).name === `Co Ø21 ${L}`, W + ' Ctrl+S: máy chủ lưu tên mới');
    await pg.locator('[role=status] button', { hasText: 'Hoàn tác' }).first().click(); await w(2500);
    await pg.mouse.click(5, H - 5); await w(1500);
    ok((await prod(ids.r)).name === `Co D21 ${L}`, W + ' Hoàn tác → máy chủ về tên cũ');
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), W + ' không tràn ngang');
  } catch (e) { ok(false, W + ' lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + `/goiy-real-${W}.png` }).catch(() => {}); }
}
{
  const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await login(pg, 'Lan', '#/hang-hoa'); await pg.waitForTimeout(800);
  const r = await (await asUser('Lan')).call('GET', 'catalog/merge/sug').then(() => 200, (e) => (/403|quyền/.test(String(e)) ? 403 : String(e)));
  ok(!(await pg.locator('#b-sug').count()) && r === 403, 'Nhân viên: không có nút Gợi ý sắp xếp, API 403 (' + r + ')');
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
