/* MH-4 Cần mua: tồn đổi sau khi gõ · KK-3 Kiểm kho: đếm tới đâu duyệt tới đó, trên MÁY CHỦ THẬT ("đồng ý MH-C4, KK-C3"). Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const need0 = (await call('GET', 'purchase')).need;
await call('PUT', 'purchase/board/need', [...need0.filter((x) => x.pid !== 'keo'), { pid: 'keo', vid: null, qty: 5, src: 'Hết hàng', asks: 0, by: 'Chủ' }]);
const st = await call('GET', 'auth/staff'), lan = st.find((u) => u.name === 'Lan').id;
const br = await chromium.launch(), errs = [];
const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
try {
  await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  /* MH-4 */
  const openNeed = async () => { await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(800); await pg.locator('button, [role=tab]', { hasText: 'Cần mua' }).first().click(); await w(800); };
  await openNeed();
  const inp = pg.getByLabel(/^Tồn Keo dán ống/); const id = await inp.getAttribute('id'), i = id.slice(5);
  await inp.fill('20'); await inp.press('Tab'); await w(1200);
  const srv = (await call('GET', 'purchase')).need.find((x) => x.pid === 'keo');
  ok(srv?.typed?.v === 20 && !!srv.typed.at, 'MH-4: gõ tồn 20 → máy chủ lưu mốc tồn đã gõ ' + JSON.stringify(srv?.typed));
  ok(!(await pg.getByTestId('n-drift-' + i).count()), 'MH-4: vừa gõ → chưa có ghi chú');
  const hd = await call('POST', 'sales/invoices', { uid: 'mh4-' + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 2, total: 48000 }], need: 48000, pay: { cash: 48000 }, discount: { type: 'vnd', val: 0 } });
  await pg.reload(); await w(1500); await openNeed();
  const dr = (await pg.getByTestId('n-drift-' + i).textContent()) ?? '';
  ok(new RegExp(`đã đổi −2 lon từ lúc gõ \\(${hd.no}\\)`).test(dr), `MH-4: quầy bán 2 → "${dr}"`);
  const q0 = +(await pg.inputValue('#n-q-' + i)), hint = (await pg.getByTestId('n-hint-' + i).textContent()) ?? '';
  ok(/gợi ý \+1 \S+ \(do tồn giảm\)/.test(hint), 'MH-4: dưới SL dự kiến: ' + hint);
  await pg.getByTestId('n-hint-' + i).click(); await w(1000);
  ok(+(await pg.inputValue('#n-q-' + i)) === q0 + 1 && !(await pg.getByTestId('n-drift-' + i).count()) && !(await call('GET', 'purchase')).need.find((x) => x.pid === 'keo').typed, 'MH-4: bấm gợi ý → SL dự kiến +1, hết ghi chú (máy chủ bỏ mốc)');
  /* KK-3 */
  const p2 = (await call('GET', 'catalog')).products.find((p) => p.id !== 'keo' && !p.variants && p.st !== 'luu');
  const no = (await call('POST', 'stock/audits', { sc: { picks: [['keo', ''], [p2.id, '']] }, who: [lan] })).no;
  const L = await asUser('Lan');
  await L.call('POST', `stock/audits/${no}/count`, { pid: 'keo', q: 9 }); await L.call('POST', `stock/audits/${no}/done`);
  await pg.evaluate(() => { location.hash = '#/kho'; }); await w(1200);
  await pg.click('[data-tab=kk]'); await w(600); /* KHO-2 (12-02): Kho mở mặc định Tổng quan */
  await pg.locator(`[data-testid=kk-list] [data-no="${no}"] button`, { hasText: 'Mở' }).click(); await w(1000);
  ok((await pg.getByTestId('kk-pick').count()) === 1 && await pg.locator('#kk-okp').isDisabled(), 'KK-3: chỉ món đã đếm có ô tick; chưa tick → nút tắt');
  await pg.getByTestId('kk-pick').check(); await w(200);
  ok(/Duyệt 1 món đã chọn/.test(await pg.locator('#kk-okp').innerText()), 'KK-3: "Duyệt 1 món đã chọn"');
  await pg.click('#kk-okp'); await w(600); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(1500);
  const d1 = await call('GET', 'stock/audits/' + no), k1 = d1.lines.find((x) => x.pid === 'keo');
  ok(d1.st === 'cho' && /^ĐC/.test(k1.dn ?? '') && /còn 1 món/.test(await toast()), `KK-3: duyệt 1 món → ${k1.dn}, đợt vẫn Chờ duyệt · ${await toast()}`);
  ok(/đã duyệt · ĐC/.test(await pg.locator('[data-testid=kk-diff] tr[data-done]').innerText()) && /Duyệt phần còn lại/.test(await pg.locator('#kk-ok').innerText()) && /Đã duyệt 1 \/ 2 món/.test(await pg.getByTestId('kk-ndone').innerText()), 'KK-3: dòng khoá "đã duyệt · ĐC…", "Đã duyệt 1 / 2 món", nút "Duyệt phần còn lại"');
  await call('POST', `stock/audits/${no}/act`, { a: 'lai' }); /* Đếm tiếp */
  const bad = await L.call('POST', `stock/audits/${no}/count`, { pid: 'keo', q: 1 }).then(() => '', (e) => String(e));
  ok(/400/.test(bad) && /đã duyệt/.test(bad), 'KK-3: Đếm tiếp: món đã duyệt không đếm lại được (máy chủ chặn) · ' + bad.slice(0, 90));
  await L.call('POST', `stock/audits/${no}/count`, { pid: p2.id, q: 1 }); await L.call('POST', `stock/audits/${no}/done`);
  await pg.reload(); await w(1500); if (!(await pg.locator('#kk-ok').count())) { if (await pg.locator('[data-tab=kk]').count()) { await pg.click('[data-tab=kk]'); await w(600); } await pg.locator(`[data-testid=kk-list] [data-no="${no}"] button`, { hasText: 'Mở' }).click(); await w(1000); }
  ok(await pg.locator('[data-testid=kk-diff] tr[data-done] [data-testid=kk-dn]').count() === 1, 'KK-3: mở lại sau khi đếm tiếp: món đã duyệt vẫn khoá');
  await pg.click('#kk-ok'); await w(600); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(1500);
  ok((await call('GET', 'stock/audits/' + no)).st === 'duyet', 'KK-3: Duyệt phần còn lại → Đã duyệt');
} catch (e) { ok(false, 'lỗi: ' + e.message); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await call('PUT', 'purchase/board/need', need0);
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
