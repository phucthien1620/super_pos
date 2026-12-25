/* NV-5 nhân viên kỹ thuật trên MÁY CHỦ THẬT ("DUYỆT WIREFRAME NV-5" + "đồng ý", wireframe nv-5.html). Chạy qua e2e/real.sh.
   Chủ tạo nhân viên kiểu Kỹ thuật → đăng nhập vào thẳng màn kỹ thuật (Món của tôi · Sửa chữa / BH · Soạn đơn), máy chủ chặn danh mục có giá / bán / phiếu.
   Điện thoại 360: tiếp nhận → Kiểm tra → đề nghị linh kiện → (Chủ báo giá, khách đồng ý) → Sửa xong → "Chờ quầy thu tiền", không có nút trả ·
   món thứ hai: Đề nghị gửi ngoài → Không sửa được → Trả khách (quét tem) · không thấy số tiền · 1440 / 320 không tràn.
   Chủ thấy đề nghị gửi ngoài trên phiếu (Bỏ đề nghị) · Lan (nhân viên thường) không thấy nơi gửi, không có nút gửi ngoài, có "Đề nghị gửi ngoài". Người / hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), T = Date.now() % 100000, NM = 'Minh KT ' + T, KH = 'Chị Năm ' + T, PH = '0915' + String(T).padStart(6, '0');
const tmp = (await call('POST', 'auth/staff', { name: NM, role: 'nv', kt: true })).pin;
await (await asUser(NM, tmp)).call('POST', 'auth/pin/change', { old: tmp, new: '204816' });
const K = await asUser(NM);
let blocked = 0;
for (const p of ['catalog', 'sales/invoices', 'docs', 'svc/ext']) await K.call('GET', p).catch((e) => { if (/→ 403/.test(e.message)) blocked++; });
ok(blocked === 4 && K.me.kt === true, 'máy chủ chặn kỹ thuật: danh mục có giá, HĐ, phiếu, nơi gửi ngoài → 403');

const br = await chromium.launch(), errs = [];
const login = async (name, vp) => {
  const ctx = await br.newContext({ viewport: vp }), pg = await ctx.newPage();
  pg.on('pageerror', (e) => errs.push(name + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(300);
  await pg.locator('[role=option]', { hasText: name }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
  return { ctx, pg, kb, w };
};
const flat = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const money = (t) => /\d[\d.,]*\s*đ\b/.test(t);
const card = (pg, nm) => pg.locator('[data-testid=kt-card]', { hasText: nm });
let no1 = '', no2 = '';
try {
  /* 1 · kỹ thuật trên điện thoại 360 */
  const M = await login(NM, { width: 360, height: 780 }), pg = M.pg, w = M.w;
  await pg.waitForSelector('[data-testid=kt]');
  ok(await pg.getByTestId('kt-t-mine').getAttribute('aria-selected') === 'true', '360: đăng nhập vào thẳng màn kỹ thuật, thẻ Món của tôi');
  const add = async (item) => {
    await pg.getByTestId('kt-t-sc').click(); await w(); await pg.click('#kt-new'); await w();
    await pg.fill('#kn-ph', PH); await pg.fill('#kn-nm', KH); await pg.fill('#kn-it', item); await pg.fill('#kn-tt', 'Trầy nắp'); await pg.click('#kn-ok'); await w(1200);
  };
  await add('Máy khoan ' + T);
  ok(await card(pg, 'Máy khoan ' + T).count() === 1, '360: tiếp nhận xong → món vào Món của tôi (người làm là mình)');
  no1 = (await card(pg, 'Máy khoan ' + T).getAttribute('data-c')).replace(/-\d+$/, '');
  const c1 = () => card(pg, 'Máy khoan ' + T);
  await c1().getByRole('button', { name: 'Kiểm tra' }).click(); await w(800);
  await c1().getByTestId('kt-de').click(); await w(500);
  await pg.fill('#de-q', 'keo'); await pg.press('#de-q', 'Enter'); await w(300);
  ok(await pg.getByTestId('de-row').count() === 1 && !money(await pg.getByTestId('kt-debox').innerText()), '360: hộp đề nghị linh kiện: thêm linh kiện bằng Enter, không có giá');
  ok(await flat(pg), '360: hộp đề nghị linh kiện không tràn');
  await pg.click('#de-ok'); await w(1000);
  ok(/Chờ quầy báo giá/.test(await c1().getByTestId('kt-st').innerText()), '360: gửi đề nghị → "Chờ quầy báo giá"');
  await call('POST', `svc/sc/${no1}/step`, { i: 0, a: 'bg', cong: 150000, lk: [{ pid: 'keo', unit: 'lon', q: 1 }], amts: [24000] });
  await call('POST', `svc/sc/${no1}/step`, { i: 0, a: 'dong' });
  await pg.reload(); await pg.waitForSelector('[data-testid=kt]'); await w(800);
  ok(/Đang sửa/.test(await c1().getByTestId('kt-st').innerText()) && !money(await pg.getByTestId('kt').innerText()), '360: quầy báo giá + khách đồng ý → Đang sửa, không thấy số tiền');
  await c1().getByTestId('kt-xong').click(); await w(800);
  ok(await c1().getByTestId('kt-pay').count() === 1 && !(await c1().getByTestId('kt-tra').count()), '360: sửa xong, còn tiền → "Chờ quầy thu tiền", không có nút Trả khách');
  await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/nv5-360.png' }).catch(() => {});
  /* món 2: đề nghị gửi ngoài → không sửa được → trả khách */
  await add('Quạt bàn ' + T);
  const c2 = () => card(pg, 'Quạt bàn ' + T);
  no2 = (await c2().getAttribute('data-c')).replace(/-\d+$/, '');
  await c2().getByRole('button', { name: 'Kiểm tra' }).click(); await w(800);
  await c2().getByTestId('kt-dng').click(); await w(400); await pg.fill('#dng-why', 'Không có linh kiện, cần gửi hãng'); await pg.click('#dng-ok'); await w(900);
  ok(/đã đề nghị gửi ngoài/.test(await c2().getByTestId('kt-st').innerText()) && !(await c2().getByTestId('kt-dng').count()), '360: Đề nghị gửi ngoài → thẻ ghi "đã đề nghị gửi ngoài, chờ Chủ"');
  await c2().getByRole('button', { name: 'Không sửa được' }).click(); await pg.getByTestId('sure-y').click(); await w(900);
  await c2().getByTestId('kt-tra').click(); await w(400);
  await pg.fill('#tr-scan', no2 + '-1'); await pg.click('#tr-ok'); await w(1000);
  const s2 = (await call('GET', 'svc/sc?q=' + no2))[0];
  ok(s2?.items[0].st === 'tra' && !(await c2().count()), `360: món không còn tiền → Trả khách (quét tem) → ${no2} đã trả, hết khỏi Món của tôi`);
  await pg.getByTestId('kt-t-sd').click(); await w(800);
  ok(await pg.getByTestId('sd').count() === 1 && await pg.getByTestId('kt-top').count() === 1, '360: thẻ Soạn đơn mở màn soạn đơn, còn thanh thẻ kỹ thuật');
  await pg.getByTestId('kt-t-mine').click(); await w(500);
  await M.ctx.close();
  /* 2 · 1440 / 320 không tràn */
  for (const W of [1440, 320]) {
    const X = await login(NM, { width: W, height: 800 });
    await X.pg.waitForSelector('[data-testid=kt-card]');
    ok(await flat(X.pg) && await X.pg.locator('[data-testid=kt-card]').evaluateAll((l) => l.every((e) => e.scrollWidth <= e.clientWidth + 1)), `${W}: màn kỹ thuật không tràn`);
    await X.pg.getByTestId('kt-t-sc').click(); await X.w(); await X.pg.click('#kt-new'); await X.w();
    ok(await flat(X.pg), `${W}: hộp Tiếp nhận không tràn`);
    await X.pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/nv5-${W}.png` }).catch(() => {});
    await X.ctx.close();
  }
  /* 3 · Chủ: đề nghị gửi ngoài trên phiếu (món 2 đã trả → tạo món 3 có đề nghị) */
  const s3 = await K.call('POST', 'svc/sc', { name: KH, phone: PH, hen: '', items: [{ name: 'Nồi cơm ' + T, kind: 'sc', tt: 'Cũ' }] });
  await K.call('POST', `svc/sc/${s3.no}/step`, { i: 0, a: 'kiem' }); await K.call('POST', `svc/sc/${s3.no}/step`, { i: 0, a: 'dng', why: 'Cần gửi hãng' });
  const C = await login('Chủ', { width: 1440, height: 900 });
  await C.pg.waitForSelector('[data-pid]'); await C.w(500); while (await C.pg.locator('[data-modal]').count()) { await C.kb.press('Escape'); await C.w(200); }
  await C.pg.evaluate((n) => { location.hash = '#/dich-vu?sc=' + n; }, s3.no); await C.w(1500);
  ok(/Cần gửi hãng/.test(await C.pg.getByTestId('it-dng').innerText().catch(() => '')) && await C.pg.locator('[data-go=bdng]').count() === 1 && await C.pg.locator('[data-go=ngoai]').count() === 1,
    'Chủ: phiếu có dòng đề nghị gửi ngoài + Bỏ đề nghị, vẫn có nút gửi ra ngoài');
  await C.ctx.close();
  /* 4 · Lan (nhân viên thường): Chủ đã gửi món 1 ra hãng → không thấy tên nơi gửi, không có nút gửi / nhận ngoài */
  await call('POST', `svc/sc/${s3.no}/step`, { i: 0, a: 'ngoai', to: 'Hãng Zeta ' + T, xeAmt: 0 });
  const s4 = await K.call('POST', 'svc/sc', { name: KH, phone: PH, hen: '', items: [{ name: 'Bàn ủi ' + T, kind: 'sc', tt: 'Cũ' }] });
  await call('POST', `svc/sc/${s4.no}/step`, { i: 0, a: 'kiem' });
  const L = await login('Lan', { width: 1440, height: 900 });
  await L.pg.waitForSelector('[data-pid]'); await L.w(500); while (await L.pg.locator('[data-modal]').count()) { await L.kb.press('Escape'); await L.w(200); }
  await L.pg.evaluate((n) => { location.hash = '#/dich-vu?sc=' + n; }, s3.no); await L.w(1500);
  const lt = await L.pg.getByTestId('sc-det').innerText().catch(() => '');
  ok(lt.length > 0 && !lt.includes('Zeta') && !(await L.pg.locator('[data-go=ve], [data-go=ngbg], [data-go=pg]').count()), 'Lan: phiếu ở ngoài không có tên nơi gửi, không có nút nhận về / ghi giá ngoài');
  await L.pg.evaluate(() => { location.hash = '#/'; }); await L.w(600);
  await L.pg.evaluate((n) => { location.hash = '#/dich-vu?sc=' + n; }, s4.no); await L.w(1500);
  if (process.env.SHOT) await L.pg.screenshot({ path: process.env.SHOT + '/nv5-lan.png' });
  ok(!(await L.pg.locator('[data-go=ngoai], [data-go=gui]').count()) && await L.pg.locator('[data-go=dng]').count() === 1, 'Lan: món Kiểm tra: không nút gửi ra ngoài, có "Đề nghị gửi ngoài"');
  await L.ctx.close();
} catch (e) { ok(false, 'lỗi ' + e.message.split('\n')[0]); }
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
