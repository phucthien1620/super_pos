/* IN-6 trên MÁY CHỦ THẬT ("đồng ý IN-6C1…C4", wireframe in-6.html · t133): phiếu soạn có dòng con cách cắt dưới dòng cắt lẻ, mỗi đoạn một ô tick ·
   in trước thanh toán · phiếu bổ sung in cách cắt mới + "(bỏ cách cắt lần trước: …)" · in kèm sau thanh toán (A5) theo cách cắt lúc chốt, không theo đoạn đã trừ ·
   Mẫu in › Phiếu soạn tắt "Cách cắt" → phiếu như cũ. Đọc nội dung lệnh in gửi máy chủ. Hàng / đoạn là ví dụ. 1440 + 390. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const cutOf = async (pid) => (await call('GET', 'catalog')).products.find((p) => p.id === pid).cut;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\#]/g, '\\$&');

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const A = `i6${W}${T}`, NA = `Dây soạn IN6 ${W} ${T}`;
  await call('POST', 'catalog/products', { id: A, code: 'I6' + W + T, name: NA, alias: '', spec: '', brand: '', cat: 'dn-ong', floor: 0, costFix: 5000, gp: {}, warranty: 'Không',
    base: 10000, units: [{ n: 'm', f: 1 }], saleUnit: 'm', buyUnit: 'm', cut: { roll: 50, keep: 1, init: [25, 22, 8] } });
  await call('POST', 'inventory/adjust', { why: 'Tồn khi tạo hàng', lines: [{ pid: A, v: 105 }] });
  const [ra, rb, rc] = (await cutOf(A)).rem.map((x) => x.id);
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const jobs = []; /* lệnh in gửi máy chủ */
  pg.on('request', (r) => { if (r.method() === 'POST' && /print\/jobs$/.test(r.url())) { try { jobs.push(JSON.parse(r.postData() ?? '{}')); } catch { /* bỏ qua */ } } });
  const M = () => pg.locator('[data-modal]').last(), add = () => M().getByRole('button', { name: /THÊM VÀO GIỎ/ });
  const open = async (q) => {
    if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); }
    await pg.fill('#q', NA); await w(700); await pg.locator(`[data-pid="${A}"]`).first().click({ position: { x: 20, y: 20 } }); await pg.waitForSelector('[data-how]'); await w();
    await M().getByLabel('Số mét khách cần').fill(q); await M().getByLabel('Số mét khách cần').press('Enter'); await w();
  };
  const addCut = async (q) => { await open(q); if (await pg.locator('[data-modal]').count()) { await add().click(); await w(600); } };
  const lastJob = async (n0) => { for (let i = 0; i < 30 && jobs.length <= n0; i++) await w(200); return jobs.at(-1) ?? {}; };
  const pickOpen = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } await pg.locator('body').click({ position: { x: 2, y: H - 10 } }); await kb.press('Alt+Shift+P'); await pg.waitForSelector('[data-testid=pick-slip]'); await w(); };
  const slip = () => pg.getByTestId('pick-slip').innerText();
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    /* dòng 1: 5 m một đoạn · dòng 2: 40 m lấy từ nhiều đoạn (điền sẵn đoạn dài trước 25 + 15) */
    await addCut('5');
    await open('40'); await M().locator('[data-how=many]').click(); await w(); await M().locator(`[data-r="${ra}"]`).focus(); await kb.press('Enter'); await w(600);
    /* 1 · in trước thanh toán */
    await pickOpen();
    const s1 = await slip();
    ok(new RegExp(`☐ Cắt 5 m từ đoạn ${esc(rc)} \\(đoạn 8 m\\) → dư 3 m`).test(s1), `${W}: in trước: "☐ Cắt 5 m từ đoạn ${rc} (đoạn 8 m) → dư 3 m"`);
    ok(new RegExp(`☐ Lấy đoạn ${esc(ra)}: 25 m \\(hết đoạn\\)`).test(s1) && new RegExp(`☐ Lấy đoạn ${esc(rb)}: 15 m \\(còn 7 m\\)`).test(s1) && await pg.getByTestId('pick-slip').locator('[data-cut]').count() === 3,
      `${W}: nhiều đoạn: mỗi đoạn một dòng có ô tick (3 dòng cách cắt)`);
    ok(await pg.getByTestId('pick-slip').locator('[data-cut]').evaluateAll((cs) => cs.every((c) => c.getBoundingClientRect().right <= c.closest('.prt').getBoundingClientRect().right + 1)), `${W}: dòng cách cắt không tràn khổ K80`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/in6-pick-${W}.png` });
    let n0 = jobs.length; await pg.click('#pk-ok'); let j = await lastJob(n0);
    ok(/Phiếu soạn/.test(j.title ?? '') && /data-cut/.test(j.html ?? '') && /Lấy đoạn/.test(j.html ?? ''), `${W}: lệnh in gửi máy chủ có dòng cách cắt`);
    /* 2 · thêm 2 m cùng hàng → phiếu bổ sung: cách cắt mới + bỏ cách cũ */
    await addCut('2');
    await pickOpen();
    const s2 = await slip();
    ok(/BỔ SUNG/.test(s2) && new RegExp(`☐ Cắt 2 m từ đoạn ${esc(rc)} \\(đoạn 3 m\\) → dư 1 m`).test(s2) && /\(bỏ cách cắt lần trước: Cắt 5 m từ đoạn/.test(s2),
      `${W}: bổ sung: cách cắt mới "Cắt 2 m từ đoạn ${rc} (đoạn 3 m)" + "(bỏ cách cắt lần trước: …)"`);
    ok(!/☐ \(bỏ/.test(s2), `${W}: dòng "(bỏ cách cắt…)" không có ô tick`);
    n0 = jobs.length; await pg.click('#pk-ok'); await lastJob(n0);
    /* 3 · thanh toán, in kèm phiếu soạn A5: cách cắt lúc chốt (trước khi máy chủ trừ đoạn) */
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    /* PSD-1 (6a): bill đã in phiếu soạn → đối chiếu soạn trước Thanh toán (Khớp hết) */
    await pg.evaluate(() => dispatchEvent(new Event('psd-chk'))); await pg.waitForSelector('#ck-all'); await pg.click('#ck-all'); await pg.click('#ck-go'); await pg.waitForSelector('#py-ok'); await w();
    await M().getByTestId('pay-print').click(); await w(); /* tab In bill */
    const pk = M().locator('label', { hasText: 'Phiếu soạn hàng (nội bộ)' }).locator('input[type=checkbox]');
    if (!(await pk.isChecked())) await pk.check();
    await M().getByLabel('Khổ Phiếu soạn hàng (nội bộ)', { exact: true }).selectOption('A5'); await w();
    n0 = jobs.length; await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await pg.getByTestId('rcp-go').click(); /* IN-7: xem trước rồi IN & BILL MỚI */
    for (let i = 0; i < 30 && !jobs.slice(n0).some((x) => /^pick-/.test(x.ref ?? '')); i++) await w(200);
    j = jobs.slice(n0).find((x) => /^pick-/.test(x.ref ?? '')) ?? {};
    const h = (j.html ?? '').replace(/<[^>]+>/g, ' ');
    ok(/prt-A5/.test(j.html ?? '') && new RegExp(`Cắt 5 m từ đoạn ${esc(rc)} \\(đoạn 8 m\\)`).test(h) && new RegExp(`Lấy đoạn ${esc(ra)}: 25 m`).test(h) && new RegExp(`Cắt 2 m từ đoạn ${esc(rc)}`).test(h),
      `${W}: sau thanh toán: phiếu soạn A5 in đúng cách cắt lúc chốt`);
    const c = await cutOf(A);
    ok(c.rem.some((x) => x.id === rc && +x.len === 1), `${W}: máy chủ đã trừ đoạn (${rc} còn 1 m), phiếu vẫn ghi theo lúc chốt`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w();
    /* 4 · Mẫu in › Phiếu soạn tắt "Cách cắt" → lệnh in không có dòng cách cắt */
    await pg.evaluate(() => { const k = 'spos.prt.v1', c = JSON.parse(localStorage.getItem(k) || '{}'); c['Phiếu soạn'] = { ...(c['Phiếu soạn'] ?? {}), show: { ...(c['Phiếu soạn']?.show ?? {}), cut: false } }; localStorage.setItem(k, JSON.stringify(c)); });
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await addCut('3');
    await pickOpen(); n0 = jobs.length; await pg.click('#pk-ok'); j = await lastJob(n0);
    ok(/Phiếu soạn/.test(j.title ?? '') && !/data-cut/.test(j.html ?? '') && /Dây soạn IN6/.test(j.html ?? ''), `${W}: tắt "Cách cắt" ở Mẫu in → phiếu như cũ`);
    await pg.evaluate(() => { const k = 'spos.prt.v1', c = JSON.parse(localStorage.getItem(k) || '{}'); delete c['Phiếu soạn']; localStorage.setItem(k, JSON.stringify(c)); });
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/in6-' + W + '.png' }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
