/* CM-3 trên MÁY CHỦ THẬT ("đồng ý CM-3" 2026-11-25, wireframe cm-3.html), 1280 / 390 / 320. Hàng, NCC là ví dụ trong dữ liệu mẫu.
   A tích 3 dòng → ô "NCC cho 3 dòng đã chọn" → một NCC (máy chủ lưu), báo "k dòng chưa có giá", Hoàn tác trả NCC cũ · Alt+C mở ô
   B gõ Tồn → khoá (đã đếm · Chủ) · Đếm lại: Esc thôi / Enter cùng số = khớp không lập phiếu / số khác = phiếu mới · nút 44px điện thoại
   C POS Thêm vào Cần mua: gõ chọn → ô SL dòng mới · Enter ở SL → ô tìm · quét đúng mã → ở lại ô tìm · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const br = await chromium.launch(), errs = [];
const sp = await call('POST', 'purchase/suppliers', { name: 'NCC thử CM3 ' + (Date.now() % 100000) });
const cat = async () => (await call('GET', 'catalog')).products;
const NM = { keo: 'Keo dán ống', bang: 'Băng keo non', xang: 'Xăng thơm' };
const adjN = async () => (await call('GET', 'stock/card?pid=bang&vid=&from=2020-01-01')).rows.filter((r) => /Kiểm khi lập cần mua/.test(r.why)).length;
for (const W of [1280, 390, 320]) {
  const ph = W < 500;
  await call('PUT', 'purchase/board/need', ['keo', 'bang', 'xang'].map((pid) => ({ pid, vid: null, qty: 5, src: 'Hết hàng', asks: 0, by: 'Chủ' })));
  await call('POST', 'inventory/adjust', { why: 'e2e cm3', lines: [{ pid: 'bang', v: 20 }] });
  const ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const row = (pid) => pg.locator('[data-testid=need-t] tr[data-i]').filter({ hasText: NM[pid] }).first();
  const ae = () => pg.evaluate(() => document.activeElement?.id || document.activeElement?.dataset.testid || document.activeElement?.tagName);
  const toast = () => pg.locator('[role=status]').last().innerText().catch(() => '');
  const need = async () => (await call('GET', 'purchase')).need;
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[role=tab]'); await w(1200); await esc();
    await pg.getByRole('tab', { name: /^Cần mua/ }).first().click(); await w(600);
    /* A */
    s = 'A';
    ok(!(await pg.locator('#n-sall').count()), `${W}: A chưa tích → không có ô NCC chung`);
    for (const p of ['keo', 'bang', 'xang']) await row(p).locator('input[type=checkbox]').check();
    await w(300);
    ok(await pg.locator('#n-sall').isVisible() && /NCC cho 3 dòng đã chọn/.test(await pg.locator('#n-sall').getAttribute('placeholder')), `${W}: A tích 3 dòng → ô "NCC cho 3 dòng đã chọn"`);
    if (!ph) { await pg.locator('#q, body').first().evaluate(() => document.activeElement?.blur()); await kb.press('Alt+c'); await w(300); ok(await ae() === 'n-sall', `${W}: A Alt+C mở ô NCC chung · ${await ae()}`); }
    await pg.locator('#n-sall').click(); await pg.locator('#n-sall').fill(sp.name); await w(400); await kb.press('Enter'); await w(1500);
    const t1 = await toast(), n1 = await need();
    ok(n1.filter((x) => ['keo', 'bang', 'xang'].includes(x.pid)).every((x) => x.sid === sp.id), `${W}: A máy chủ lưu NCC ${sp.name} cho 3 dòng`);
    ok(new RegExp(`Đã chọn ${sp.name} cho 3 dòng`).test(t1), `${W}: A báo "${t1.split('\n')[0]}"`);
    ok(await pg.locator('#n-order').isEnabled() && /Lập 1 đơn mua/.test(await pg.locator('#n-order').innerText()), `${W}: A vẫn giữ tích → Lập 1 đơn mua`);
    await pg.getByRole('button', { name: 'Hoàn tác' }).last().click(); await w(1500);
    ok((await need()).every((x) => !x.sid), `${W}: A Hoàn tác → trả NCC cũ (chưa chọn)`);
    ok(!(await lay()), `${W}: A không tràn ngang`);
    await pg.getByRole('button', { name: 'Bỏ chọn' }).click(); await w(300);
    /* B */
    s = 'B';
    const st = row('bang').locator('[id^=n-st-]'), i = (await st.getAttribute('id')).slice(5);
    await st.fill('18'); await kb.press('Enter'); await w(1500);
    const c1 = (await cat()).find((p) => p.id === 'bang').stock, a1 = await adjN();
    ok(c1 === 18 && await pg.getByTestId('n-lk-' + i).isVisible() && /đã đếm \d\d:\d\d · Chủ/.test(await row('bang').innerText()), `${W}: B gõ tồn 18 → máy chủ 18, ô khoá "đã đếm · Chủ" · ${c1} · ${(await row("bang").innerText()).replace(/\s+/g, " ").slice(0, 120)}`);
    ok(await ae() === 'n-re-' + i, `${W}: B Enter xong focus về nút Đếm lại · ${await ae()}`);
    ok((await need()).find((x) => x.pid === 'bang').typed?.by === 'Chủ', `${W}: B mốc đếm lưu người đếm (máy chủ)`);
    if (ph) { const h = (await pg.locator('#n-re-' + i).boundingBox()).height; ok(h >= 44, `${W}: B nút Đếm lại cao ${h}px ≥ 44`); }
    await pg.click('#n-re-' + i); await w(300);
    ok(await ae() === 'n-st-' + i, `${W}: B Đếm lại → ô mở, có con trỏ`);
    await kb.type('3'); await kb.press('Escape'); await w(500);
    ok(await pg.getByTestId('n-lk-' + i).isVisible() && (await cat()).find((p) => p.id === "bang").stock === 18, `${W}: B Esc → khoá lại, tồn giữ 18 · ${(await cat()).find((p) => p.id === "bang").stock}`);
    await pg.click('#n-re-' + i); await w(300); await kb.press('Enter'); await w(1200);
    ok(/khớp 18/.test(await toast()) && await adjN() === a1 && await pg.getByTestId('n-lk-' + i).isVisible(), `${W}: B Enter cùng số → "khớp", không lập phiếu · ${await toast()} · ${await adjN()}/${a1}`);
    await pg.click('#n-re-' + i); await w(300); await kb.type('16'); await kb.press('Enter'); await w(1500);
    ok((await cat()).find((p) => p.id === 'bang').stock === 16 && await adjN() === a1 + 1, `${W}: B Đếm lại 16 → phiếu mới, tồn 16`);
    ok(!(await lay()), `${W}: B không tràn ngang`);
    /* C */
    s = 'C';
    await pg.evaluate(() => { localStorage.removeItem('spos.cm2.draft'); location.hash = '#/'; }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    if (ph) { await pg.getByTestId('p-more').click(); await pg.getByTestId('p-cm').click(); } else { await pg.locator('#q').blur(); await kb.press('Alt+Shift+M'); }
    await pg.waitForSelector('#cm-q'); await w(500);
    await pg.locator('#cm-q').fill('keo dán ống'); await w(500); await kb.press('Enter'); await w(700);
    const n0 = await pg.getByTestId('cm-row').count();
    ok(n0 === 1 && await ae() === 'cm-n', `${W}: C gõ chọn → ô SL dòng mới · ${await ae()}`);
    await kb.type('12'); await kb.press('Enter'); await w(400);
    ok(await ae() === 'cm-q' && await pg.getByTestId('cm-n').first().inputValue() === '12', `${W}: C Enter ở SL → về ô tìm, SL 12`);
    const code = (await cat()).find((p) => p.id === 'xang').code;
    await kb.type(code, { delay: 5 }); await w(500); await kb.press('Enter'); await w(700);
    ok(await pg.getByTestId('cm-row').count() === 2 && await ae() === 'cm-q', `${W}: C quét đúng mã ${code} → thêm dòng, ở lại ô tìm · ${await ae()}`);
    ok(!(await lay()), `${W}: C không tràn ngang`);
    await pg.getByTestId('cm-clear').click(); await esc();
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
