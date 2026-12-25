/* Người dùng 2026-12-08 trên MÁY CHỦ THẬT: (1) yêu cầu đếm lại cũ không xử lý được → Chủ bỏ từng món (✕) / Bỏ hết, món đã đếm trong đợt kiểm tự hết;
   (2) nhập hàng NCC không qua Cần mua → dòng Cần mua có gợi ý "đã nhập … (chờ nhập giá)", máy mở trang cũ không làm sống lại dòng đã nhập.
   1280 / 390 / 320. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), lan = (await asUser('Lan')).call;
const br = await chromium.launch(), errs = [], SHOT = process.env.SHOT;
const D = (uid, sid, lines) => ({ uid, sid, lines, dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
for (const W of [1280, 390, 320]) {
  const T = Date.now() % 1e7, sid = (await call('POST', 'purchase/suppliers', { name: `NCC CMG ${W} ${T}`, phone: '028' + String(T).padStart(7, '0'), term: 30 })).id;
  /* (2) máy chủ: dòng đã nhập không sống lại khi máy cũ gửi lại cả danh sách */
  const old = await call('PUT', 'purchase/board/need', [{ pid: 'keo', vid: null, qty: 24, src: 'Sắp hết', asks: 0, by: 'Lan' }]);
  await call('POST', 'purchase/receipts', D(`cg${W}${T}`, sid, [{ pid: 'keo', vid: null, unit: 'lon', qty: 10, price: 17000, dT: '%', dV: 0, upd: false }]));
  const back = await call('PUT', 'purchase/board/need', old);
  ok(!back.some((x) => x.pid === 'keo'), `${W}: máy mở trang cũ gửi lại dòng keo đã nhập → máy chủ bỏ (không mua thêm nhầm)`);
  /* nhân viên nhập băng keo (chờ nhập giá) không qua Cần mua → dòng băng keo có gợi ý */
  await call('PUT', 'purchase/board/need', [{ pid: 'bang', vid: null, qty: 10, src: 'Hết hàng', asks: 0, by: 'Lan' }]);
  const pn = (await lan('POST', 'purchase/receipts', D(`cgb${W}${T}`, sid, [{ pid: 'bang', vid: null, unit: 'cuộn', qty: 7, price: 0, dT: '%', dV: 0, upd: false }]))).no;
  /* (1) yêu cầu đếm lại 2 món */
  const cs = (await lan('POST', 'purchase/counts', { items: [{ pid: 'keo', vid: null, cnt: 1, src: 'het' }, { pid: 'bang', vid: null, cnt: 2, src: 'het' }] })).pur.counts.slice(-2);
  await call('POST', 'purchase/counts/act', { a: 'lai', ids: cs.map((c) => c.id), why: 'đếm kỹ' });

  const ctx = await br.newContext({ viewport: { width: W, height: W < 640 ? 760 : 860 }, ...(W < 640 ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const wide = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  try {
    await pg.goto(BASE + '#/mua-hang'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[role=tab]'); await w(1200); await esc();
    await pg.getByRole('tab', { name: /^Cần mua/ }).first().click(); await w(800);
    const g = pg.locator('[data-testid=need-t] tr[data-i]').filter({ hasText: 'Băng keo non' }).locator('[data-testid^=n-got-]');
    const gt = await g.count() ? await g.first().innerText() : '';
    ok(new RegExp(`đã nhập 7 cuộn · ${pn} · \\d\\d/\\d\\d \\(chờ nhập giá\\)`).test(gt), `${W}: dòng Băng keo non có gợi ý "${gt}"`);
    ok(!(await wide()), `${W}: Cần mua không tràn ngang`);
    if (SHOT) await pg.screenshot({ path: `${SHOT}/cmgot-${W}-need.png` });
    await pg.locator('button', { hasText: 'Báo kho' }).first().click(); await w(800);
    const rc = pg.getByTestId('bk-recount');
    ok(/đếm lại \(2\)/.test(await rc.innerText()) && await pg.getByTestId('bk-rcx-0').isVisible(), `${W}: Báo kho: 2 yêu cầu đếm lại, Chủ có nút ✕ bỏ từng món`);
    const bx = await pg.getByTestId('bk-rcx-0').boundingBox();
    ok(W >= 640 || (bx.width >= 44 && bx.height >= 44), `${W}: nút ✕ đủ chạm (${Math.round(bx.width)}×${Math.round(bx.height)})`);
    await pg.getByTestId('bk-rc-0').focus(); await kb.press('Tab'); await w(150);
    ok(await pg.evaluate(() => { const e = document.activeElement, c = getComputedStyle(e); return e.dataset.testid === 'bk-rcx-0' && e.matches(':focus-visible') && (c.outlineStyle !== 'none' || c.boxShadow !== 'none'); }), `${W}: Tab từ tên món → ✕, có viền focus`);
    await kb.press('Enter'); await w(1500);
    ok((await call('GET', 'purchase')).recount.length === 1 && /đếm lại \(1\)/.test(await rc.innerText()), `${W}: Enter ở ✕ → còn 1 yêu cầu (máy chủ)`);
    ok(!(await wide()), `${W}: Báo kho không tràn ngang`);
    if (SHOT) await pg.screenshot({ path: `${SHOT}/cmgot-${W}-bk.png` });
    await pg.getByTestId('bk-rcx-0').click(); await w(1500);
    ok((await call('GET', 'purchase')).recount.length === 0 && !(await rc.count()), `${W}: bỏ yêu cầu cuối → hết khung "Chủ yêu cầu đếm lại"`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
/* Bỏ hết + đợt kiểm kho tự hết (một lần, 1280) */
{
  const cs = (await lan('POST', 'purchase/counts', { items: [{ pid: 'keo', vid: null, cnt: 3, src: 'het' }, { pid: 'bang', vid: null, cnt: 4, src: 'het' }] })).pur.counts.slice(-2);
  await call('POST', 'purchase/counts/act', { a: 'lai', ids: cs.map((c) => c.id), why: '' });
  const lid = (await call('GET', 'auth/users')).find((u) => u.name === 'Lan').id;
  const no = (await call('POST', 'stock/audits', { sc: { picks: [['keo', '']] }, who: [lid] })).no;
  await lan('POST', `stock/audits/${no}/count`, { pid: 'keo', q: 5 });
  const r = (await call('GET', 'purchase')).recount;
  ok(r.length === 1 && r[0].pid === 'bang', 'đợt kiểm kho đếm keo sau lần báo → keo tự hết yêu cầu, còn băng keo');
  await call('POST', 'purchase/counts/act', { a: 'rc_bo', keys: [{ pid: 'bang', vid: null }] });
  ok((await call('GET', 'purchase')).recount.length === 0, 'bỏ yêu cầu còn lại (API) → hết');
  await call('POST', `stock/audits/${no}/done`, {}).catch(() => {});
}
ok(!errs.length, 'không lỗi JS ' + errs.slice(0, 2).join(' | '));
await br.close();
console.log(fail ? `${fail} FAIL` : 'CMGOT: tất cả đạt');
process.exit(fail ? 1 : 0);
