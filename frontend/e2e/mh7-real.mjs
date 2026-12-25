/* MH-7 nhận hàng NCC gửi qua nhà xe trên MÁY CHỦ THẬT ("đồng ý MH-C7", wireframe nhan-xe.html): Đơn mua › NCC đã gửi xe (nhà xe mới tại chỗ, kiện,
   cước, ngày gửi hôm qua) → chip "Hàng ở nhà xe" · Việc cần làm "Nhà xe" + Giao nhận "Ghé lấy ở nhà xe" · Đã lấy → Nhận hàng điền sẵn cước → nhập kho,
   phiếu chi cước, đơn Hoàn tất · + Hàng về nhà xe (không theo đơn, NCC trả cước) · nhân viên không thấy cước · chống tràn 1440 + 390. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { reveal, shut } from './bang.mjs';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), lan = (await asUser('Lan')).call;
const T = Date.now() % 100000, NX = 'Chành MH7 ' + T;
const sid = (await call('POST', 'purchase/suppliers', { name: 'NCC MH-7 ' + T, phone: '0281' + String(T).padStart(6, '0'), term: 30 })).id;
const no = (await call('POST', 'purchase/orders', { orders: [{ sid, lines: [{ pid: 'keo', vid: null, unit: 'thùng', qty: 1, price: 400000 }] }] })).nos[0];
const po = async (n) => (await call('GET', 'purchase')).po.find((x) => x.no === n);
let cur = no, XID = 0;
const yday = new Date(Date.now() - 864e5).toLocaleDateString('sv');
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/mh7-${W}-${n}.png` }) : null);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = (sel) => pg.evaluate((s) => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(s)].every((e) => e.scrollWidth <= e.clientWidth + 1), sel);
  const oneLine = (sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent).every((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size <= 1), sel);
  const dmTab = async (n) => { await pg.evaluate((x) => { location.hash = '#/mua-hang?no=' + x; }, n); await w(1200); if (W < 1024 && !(await pg.locator('[data-testid=po-xe-det], [data-testid=po-recv]').first().isVisible().catch(() => false))) await pg.getByText(n).first().click(); await w(); };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    if (W === 1440) {
      /* 1 · NCC đã gửi xe (nhà xe mới, ngày gửi hôm qua) */
      await dmTab(no);
      await pg.getByTestId('po-more').click(); await pg.getByTestId('po-xe-btn').click(); await w();
      await pg.selectOption('#px-xe', 'new'); await w(); await kb.press('Control+Enter'); await w();
      ok(/Nhập tên nhà xe mới/.test(await pg.locator('[data-modal] [role=alert]').innerText().catch(() => '')), 'nhà xe mới chưa có tên → báo lỗi, không lưu');
      await pg.fill('#px-nx', NX); await pg.fill('#px-np', '0907112233'); await pg.fill('#px-d', yday); await pg.fill('#px-k', '3'); await pg.fill('#px-c', '80.000'); await w();
      ok(await noX('[data-modal]'), 'hộp NCC đã gửi xe không tràn');
      await kb.press('Control+Enter'); await w(1500);
      const o = await po(no); XID = o.xe.xe;
      ok(o.st === 'Hàng ở nhà xe' && o.xe.xeName === NX && o.xe.k === 3 && o.xe.cuoc === 80000 && o.xe.d === yday, 'máy chủ: Hàng ở nhà xe, 3 kiện, cước 80.000, gửi hôm qua');
      await shot('dm');
      const ch = await pg.getByTestId('po-xe').first().innerText(), dt = await pg.getByTestId('po-xe-det').innerText();
      ok(/chờ lấy 1\s?ngày · 3\s?kiện/.test(ch) && /80\.000đ \(cửa hàng trả khi lấy\)/.test(dt), `chip + chi tiết đơn có nhà xe, kiện, cước [${ch} | ${dt}]`);
      const s = (await lan('GET', 'purchase')).po.find((x) => x.no === no);
      ok(s.xe.k === 3 && !('cuoc' in s.xe), 'nhân viên: thấy kiện, không thấy cước');
      /* 2 · Việc cần làm */
      await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
      await kb.press('Alt+J'); await w(800);
      const rr = pg.locator(`[data-rid="xe${no}"]`);
      ok(new RegExp(NX).test(await rr.innerText()) && /3 kiện .* 1 ngày chưa lấy/.test(await rr.innerText()), 'Việc cần làm: "Nhà xe" · 3 kiện · 1 ngày chưa lấy');
      await esc();
    }
    /* 3 · Giao nhận: dải Ghé lấy ở nhà xe (390: đơn của 1440 đã nhận → ghi gửi xe một đơn rỗng qua API, tải lại cho POS thấy) */
    if (W < 1024) { cur = (await call('POST', 'purchase/orders/moi/xe', { sid, xe: XID, k: 2 })).no; await pg.reload(); await w(1500); await esc(); }
    await pg.evaluate(() => { location.hash = '#/giao-nhan'; }); await w(1500);
    const g = pg.locator(`[data-xe="${cur}"]`);
    ok(await g.count() === 1 && new RegExp(NX).test(await g.innerText()), `${W}: Giao nhận có dải "Ghé lấy ở nhà xe"`);
    ok(await noX('[data-testid=gn-xe]') && await oneLine('[data-testid=gn-xe] .whitespace-nowrap, [data-testid=gn-xe] .btn'), `${W}: dải nhà xe không tràn, số / nút không ngắt dòng`);
    if (W === 1440) {
      /* 4 · Đã lấy → Nhận hàng điền sẵn cước → nhập kho */
      await g.getByTestId('gn-xe-lay').click(); await w(1500);
      if (await pg.locator('[data-modal] [data-testid=pn-pick]').count()) { await kb.press('Escape'); await w(400); }
      await shot('pn');
      ok(/80\.000đ điền sẵn/.test(await pg.getByTestId('pn-xe').innerText().catch(() => '')) && /80\.000/.test(await pg.inputValue('#pn-fee')), 'Nhận hàng: phí vận chuyển điền sẵn 80.000 (xe/người khác)');
      if (await pg.getByTestId('pn-du-all').count()) { await pg.getByTestId('pn-du-all').click(); await w(300); } /* NHK-1: đếm từ 0 */ 
      await kb.press('Control+Enter'); await w(2500);
      const o = await po(no);
      ok(o.st === 'Hoàn tất' && !o.xe, 'nhập kho xong: đơn Hoàn tất, hết "ở nhà xe"');
      const pn = o.recs?.at(-1), cs = (await call('GET', 'cash/book')).rows;
      ok(cs.some((x) => x.cat === 'Phí vận chuyển nhập' && x.amt === -80000 && x.note === pn), `phiếu chi cước 80.000 theo ${pn}`);
      await esc();
    }
    /* 5 · + Hàng về nhà xe (không theo đơn) */
    await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(1000); await pg.getByRole('tab', { name: /Đơn mua/ }).click(); await w();
    await reveal(pg, '[data-testid=po-xe-new]'); await pg.getByTestId('po-xe-new').click(); await w();
    await kb.press('Control+Enter'); await w();
    ok(/Chọn NCC/.test(await pg.locator('[data-modal] [role=alert]').innerText().catch(() => '')), `${W}: không theo đơn: chưa chọn NCC → báo lỗi`);
    await pg.fill('#px-sid', 'NCC MH-7 ' + T); await w(200); await pg.click(`[data-sid="${sid}"]`); await w(200); /* MH-15: ô NCC gõ tìm */ await pg.selectOption('#px-xe', await pg.locator('#px-xe option', { hasText: NX }).first().getAttribute('value'));
    await pg.click('[data-cb=ncc]'); await w();
    ok(await noX('[data-modal]') && await pg.evaluate(() => { const b = document.querySelector('[data-modal] .overflow-auto, [data-modal] [class*=overflow-y]'); return !b || b.scrollHeight <= b.clientHeight + 1; }), `${W}: hộp Hàng về nhà xe không tràn, không cuộn`);
    await kb.press('Control+Enter'); await w(1500);
    const n2 = (await call('GET', 'purchase')).po.find((x) => x.sid === sid && !x.lines.length && x.xe && !x.xe.lay);
    ok(n2 && n2.st === 'Hàng ở nhà xe' && n2.xe.cuocBy === 'ncc', `${W}: tạo đơn rỗng "Hàng ở nhà xe", NCC trả cước`);
    await shot('dm2');
    if (W < 1024) { await pg.getByText('Danh sách').first().click(); await w(); }
    ok(await noX('main') && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && await pg.getByTestId('po-xe').first().isVisible() && await oneLine('[data-testid=po-xe]'), `${W}: Đơn mua có chip nhà xe không tràn`);
    await shot('list');
    if (n2) await call('POST', `purchase/orders/${n2.no}/xe`, { off: 1 });
  } catch (e) { ok(false, W + ' lỗi: ' + e.message); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
