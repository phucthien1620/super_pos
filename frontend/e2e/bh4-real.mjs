/* BH-4 hàng tự do trong đơn đặt + BH-3 in tổng hợp trên MÁY CHỦ THẬT ("đồng ý BH-C3, BH-C4"): giỏ → Lưu thành Đơn đặt + ＋ Hàng tự do (giá mua, nơi mua)
   → mã hàng tạm TMP… (ẩn khỏi POS) → Việc "Chạy hàng" → nhập mua lẻ → "đã mua về" → giao đợt → In tổng hợp (không tràn, 1440 + 390). Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
await call('POST', 'sales/customers', { id: 'cb4' + T, name: 'Anh Bốn ' + T, type: 'than', member: false, group: 'Lẻ', phone: '0903 44' + String(T).padStart(5, '0').slice(-4), limit: 0 });
const br = await chromium.launch(), errs = [];
const pg = await edPg(await br.newContext({ viewport: { width: 1440, height: 900 } })), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
const fits = (sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].every((e) => e.scrollWidth <= e.clientWidth + 1) && document.documentElement.scrollWidth <= innerWidth + 1, sel);
const oneLine = (sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].every((e) => e.getClientRects().length <= 1 && e.getBoundingClientRect().height < 28), sel);
try {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
  await kb.press('F4'); await w(); await kb.type('Anh Bốn ' + T); await w(); await pg.locator('[data-testid=cust-list] button').first().click(); await w();
  await pg.fill('#q', 'BKN-10'); await kb.press('Enter'); await w(600); /* thêm bằng mã (lưới có thể đang lọc khác khi chạy chung các bộ) */
  await (async () => { if (await pg.locator('#b-conv').count()) return pg.click('#b-conv'); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); })(); await w(400);
  await pg.click('#qe-k-order'); await w(200);
  await pg.click('#qe-free-add'); await w(200);
  ok(await pg.locator('#fr-b-0').count() === 1 && await pg.locator('#fr-at-0').count() === 1, 'BH-4: đơn đặt mới có ＋ Hàng tự do; Chủ thấy giá mua dự kiến + nơi mua');
  await pg.fill('#fr-n-0', 'Máy bơm Panasonic 200W ' + T); await pg.fill('#fr-p-0', '1500000'); await pg.press('#fr-p-0', 'Tab');
  await pg.fill('#fr-b-0', '1300000'); await pg.press('#fr-b-0', 'Tab'); await pg.fill('#fr-at-0', 'chợ Kim Biên');
  await pg.click('#qe-s-none').catch(() => {}); await pg.click('#qe-save'); await w(1500); await esc();
  const d = (await call('GET', 'docs')).filter((x) => x.kind === 'order' && x.cid === 'cb4' + T).pop();
  const ln = d?.lines.find((l) => l.tmp);
  ok(!!ln && /^TMP\d+$/.test(ln.tmp) && ln.at === 'chợ Kim Biên', `BH-4: lưu đơn → máy chủ tạo mã hàng tạm ${ln?.tmp} (${d?.no})`);
  const cat = await call('GET', 'catalog'), p = cat.products.find((x) => x.id === ln.pid);
  ok(p?.st === 'tam' && p.costFix === 1300000, 'BH-4: mã tạm trạng thái Mua ngoài (tạm), vốn = giá mua dự kiến');
  await pg.evaluate(() => { location.hash = '#/'; }); await w(800); await esc();
  await pg.fill('#q', 'Máy bơm Panasonic'); await w(600);
  ok(!(await pg.locator(`[data-pid="${ln.pid}"]`).count()), 'BH-4: mã tạm không hiện ở lưới / tìm của POS');
  await pg.fill('#q', ''); await kb.press('Escape'); await w(200);
  await kb.press('Alt+j'); await w(800);
  const run = pg.locator(`[data-rid="run${d.no}${ln.pid}"]`);
  ok(await run.count() === 1 && /Chạy hàng/.test(await run.innerText()) && /chợ Kim Biên/.test(await run.innerText()), 'BH-4: Việc cần làm có "Chạy hàng" (mua ngoài, nơi mua)');
  await run.getByTestId('rem-go').click(); await w(800);
  ok(/Máy bơm Panasonic/.test(await pg.locator('[data-modal]').last().innerText()), 'BH-4: Chạy hàng → hộp Nhập hàng điền sẵn hàng mua ngoài');
  await esc();
  /* nhập mua lẻ (API) → trang đơn: "đã mua về"; giao đợt 1 → bill */
  await call('POST', 'purchase/receipts', { uid: 'b4p' + T, sid: null, noSup: true, place: 'chợ Kim Biên', lines: [{ pid: ln.pid, vid: null, unit: 'cái', qty: 1, price: 1250000, dT: '%', dV: 0 }],
    dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 1250000, payM: 'Tiền mặt' });
  await pg.reload(); await w(1800);
  await pg.evaluate(() => { location.hash = '#/bao-gia'; }); await pg.waitForSelector('[aria-label="Danh sách phiếu"]');
  await pg.getByRole('tab', { name: /Đơn đặt/ }).click(); await pg.locator('[aria-label="Danh sách phiếu"] > button', { hasText: d.no }).click(); await w(600);
  const row = await pg.getByTestId('o-free').innerText();
  ok(new RegExp(`mua ngoài · ${ln.tmp}`).test(row) && /đã mua về/.test(row), 'BH-4: dòng đơn ghi "mua ngoài · TMP…" + "đã mua về" · ' + row.replace(/\s+/g, ' ').slice(0, 90));
  ok(await oneLine('[data-testid=o-free] .tag'), 'chống tràn: nhãn "mua ngoài · TMP…" nằm trên một dòng');
  /* BH-3 in tổng hợp */
  await pg.click('#o-more'); await pg.getByRole('menuitem', { name: 'In tổng hợp' }).click(); await w(600);
  const sh = await pg.locator('.prt').first().innerText();
  ok(/BẢNG TỔNG HỢP ĐƠN ĐẶT HÀNG/.test(sh) && /Đặt/.test(sh) && /Đã giao/.test(sh) && /Còn lại/.test(sh) && /(CÒN PHẢI THU|CỌC DƯ|PHẢI HOÀN KHÁCH)/.test(sh) && /Đang giao · 0 (đợt|lần)/.test(sh), 'BH-3: In tổng hợp: bảng Đặt / Đã giao / Còn lại + tiền + trạng thái');
  ok(await fits('.prt, .prt-tb'), 'BH-3 chống tràn: bảng in không tràn khổ A5');
  await esc();
  /* 390px */
  await pg.setViewportSize({ width: 390, height: 844 }); await w(600);
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '390: trang đơn không cuộn ngang');
} catch (e) { ok(false, 'lỗi: ' + e.message); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
