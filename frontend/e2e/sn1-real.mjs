/* SN-1 đợt 1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-30, sn-1.html W3–W5), Chủ · 1280 / 390 / 320. Tên, số là ví dụ.
   W3 Nhận về: tiền hãng Không / Có / Chưa biết · nơi gửi chưa là NCC: không có "Ghi nợ" (chỉ tiền mặt / CK) → phiếu chi · NCC: ngày bảng kê + số phiếu NCC → nợ NCC
   · W4 Sửa tiền hãng: thiếu lý do báo lỗi, có lý do → phiếu chênh · W2 tiền xe: nhà xe chọn từ danh sách, ai chịu Cửa hàng / NCC hoàn / Khách
   · W5 món cũ đổi BH: gửi trả → NCC gửi hàng mới → nhập kho, không nợ · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const sup = await call('POST', 'purchase/suppliers', { name: 'Hãng SN1 ' + T });
const debt = async () => (await call('GET', `purchase/suppliers/${sup.id}/ledger`)).end;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const s = await call('POST', 'svc/sc', { name: 'Khách SN1 ' + T, phone: '0908' + String(T + W).padStart(6, '0'), hen: '2099-01-01',
    items: [0, 1, 2, 3].map((i) => ({ name: `Máy bơm SN1 ${i}`, kind: 'sc', tt: 'Cũ' })) });
  const st = (i, a, b = {}) => call('POST', `svc/sc/${s.no}/step`, { i, a, ...b });
  for (const i of [0, 1, 2, 3]) { await st(i, 'kiem'); await st(i, 'bg', { cong: 100000, lk: [] }); await st(i, 'dong', { who: '' }); }
  await st(0, 'gui', { to: `Tiệm lạ SN1 ${W} ${T}` }); await st(1, 'gui', { ref: 's:' + sup.id }); await st(2, 'gui', { ref: 's:' + sup.id, how: 'xe' });
  await call('POST', 'svc/c6', { items: [{ no: s.no, i: 2 }], to: 'ncc' });
  const C = (i) => `${s.no}-${i + 1}`, it = (i, sel) => pg.locator(`[data-it="${C(i)}"] ${sel}`);
  const item = async (i) => (await call('GET', `svc/sc?q=${s.no}`))[0].items[i];
  let x = '';
  try {
    x = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, s.no); await w(400); await pg.reload(); await w(1800); await esc();
    x = 'W3 nơi gửi chưa là NCC';
    await it(0, '[data-go=ve]').click(); await w(400);
    await pg.fill('#v-q', C(0)); await kb.press('Enter'); await w(200);
    ok(await pg.getAttribute('[data-ck=khong]', 'aria-checked') === 'true' && !(await pg.locator('#v-cost').count()), `${W}: Nhận về: mặc định "Không (sửa miễn)", ẩn ô tiền`);
    await pg.click('[data-ck=co]'); await w(150);
    ok(!(await pg.locator('[data-hp=no]').count()) && await pg.locator('#v-mkncc').count() === 1, `${W}: nơi gửi chưa là NCC: không có "Ghi nợ", có nút Tạo NCC`);
    await pg.fill('#v-cost', '80000'); await pg.click('#v-ok'); await w(300);
    ok(/Chọn ghi tiền hãng/.test(await pg.getByTestId('v-msg').innerText()), `${W}: chưa chọn nơi ghi → báo, không lưu`);
    ok(await fit(), `${W}: hộp Nhận về không tràn`);
    await pg.click('[data-hp=tm]'); await pg.click('#v-ok'); await w(1500);
    let e = (await item(0)).ext;
    ok(e.cost === 80000 && e.pay === 'tm', `${W}: Đã trả tiền mặt → tiền hãng vào Sổ quỹ (pay ${e.pay})`);
    x = 'W3 NCC + bảng kê';
    const d0 = await debt();
    await it(1, '[data-go=ve]').click(); await w(400);
    await pg.fill('#v-q', C(1)); await kb.press('Enter'); await w(200);
    await pg.click('[data-ck=co]'); await w(150); await pg.fill('#v-cost', '250000'); await pg.fill('#v-bkn', 'BK-' + W);
    ok(await pg.getAttribute('[data-hp=no]', 'aria-checked') === 'true', `${W}: NCC có hồ sơ: mặc định Ghi nợ NCC`);
    await pg.click('#v-ok'); await w(1500);
    ok(await debt() - d0 === 250000, `${W}: tiền hãng 250.000 vào nợ NCC`);
    x = 'W4 sửa tiền hãng';
    await it(1, '[data-testid=it-more-1]').click(); await w(200); /* DV-16 D2: Sửa tiền hãng trong ⋯ */
    await pg.locator('[role=menu] [data-go=cost2]').click(); await w(300);
    await pg.fill('#cf-v', '220000'); await pg.click('#cf-ok'); await w(300);
    ok(/lý do/.test(await pg.getByTestId('cf-form').innerText()) && /−30\.000/.test(await pg.getByTestId('cf-sum').innerText()), `${W}: Sửa tiền hãng: thiếu lý do báo lỗi, tóm tắt phiếu −30.000`);
    await pg.fill('#cf-why', 'bảng kê ghi 220.000'); await pg.click('#cf-ok'); await w(1500);
    ok(await debt() - d0 === 220000 && (await item(1)).ext.cost === 220000, `${W}: Lưu → nợ NCC còn 220.000, món ghi 220.000`);
    x = 'W2 tiền xe về';
    await it(2, '[data-go="c6-ve"]').click(); await w(400);
    await pg.fill('#c6-nx', `Xe SN1 ${W} ${T}`); await pg.fill('#c6-nxp', '0909 000 111'); await pg.fill('#c6-mvd', 'PT-' + W); await pg.fill('#c6-xa', '40000'); await kb.press('Tab'); await w(150);
    ok(await pg.getAttribute('[data-xby=ch]', 'aria-checked') === 'true' && await pg.locator('#c6-nxs').isChecked(), `${W}: tiền xe: mặc định Cửa hàng chịu, nhà xe mới tích "Lưu nhà xe"`);
    await pg.click('[data-xby=ncc]'); await w(150);
    ok(/phiếu chi Sổ quỹ 40\.000đ · trừ nợ NCC/.test(await pg.getByTestId('c6-xenote').innerText()), `${W}: NCC hoàn → ghi rõ phiếu chi + trừ nợ NCC`);
    ok(await fit(), `${W}: hộp tiền xe không tràn`);
    await pg.click('#c6-ok'); await w(1500);
    const ex = await call('GET', 'svc/ext');
    ok(await debt() - d0 === 180000 && ex.xe.some((y) => y.name === `Xe SN1 ${W} ${T}`), `${W}: lưu → nợ NCC giảm 40.000, nhà xe đã lưu vào danh sách`);
    x = 'đợt 2 Gửi ngoài';
    ok(await it(3, '[data-go=gui]').innerText() === 'Gửi ngoài' && !(await pg.locator(`[data-it="${C(3)}"] [data-go=ngoai]`).count()), `${W}: một nút "Gửi ngoài"`);
    await it(3, '[data-go=gui]').click(); await w(400);
    ok(await pg.getByTestId('g-ship').isVisible() && await pg.getAttribute('[data-c6=gui]', 'aria-checked') === 'true', `${W}: mặc định Gửi ngay, phần Gửi đi ngay trong form`);
    await pg.selectOption('#g-to', 's:' + sup.id); await pg.fill('#c6-nx', `Xe SN1 ${W} ${T}`); await w(200);
    ok((await pg.inputValue('#c6-nxp')).replace(/\D/g, '') === '0909000111' && !(await pg.locator('#c6-nxs').count()), `${W}: chọn nhà xe đã lưu → SĐT tự điền, không hỏi lưu lại`);
    await pg.fill('#g-xa', '15000'); await pg.click('[data-gt="0"]'); await pg.click('[data-gp="0"]'); await pg.click('#g-ok'); await w(1200);
    ok(/ảnh/.test(await pg.getByTestId('sc-det').innerText()) && (await item(3)).st !== 'hang', `${W}: chưa có ảnh → máy chủ chặn gửi, báo rõ`);
    ok(await fit(), `${W}: form Gửi ngoài không tràn`);
    await pg.setInputFiles(`[data-it="${C(3)}"] [data-testid=it-ph-3-file]`, [{ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') }]).catch(() => {}); await w(1500);
    await pg.click('#g-ok'); await w(1500);
    e = (await item(3)).ext;
    ok(e?.c6 === 'di' && e.fx === 15000 && e.nx === `Xe SN1 ${W} ${T}`, `${W}: Gửi ngay → Đang chuyển đi, phí xe thu khách 15.000, nhà xe ghi vào món`);
    ok(await it(3, '[data-go=ve]').count() === 1 && await it(3, '[data-go=c6-ncc]').count() === 1, `${W}: bước kế: Nhận về (chính) + NCC đã nhận (ghi thêm)`);
    await it(3, '[data-go=ve]').click(); await w(400);
    ok(await pg.getByTestId('v-ship').isVisible() && await pg.getAttribute('[data-c6how=tay]', 'aria-checked') === 'true', `${W}: Nhận về có phần Chiều về (mặc định tự đi lấy)`);
    await pg.fill('#v-q', C(3)); await kb.press('Enter'); await w(200); await pg.click('#v-ok'); await w(1500);
    ok((await item(3)).st === 'xong', `${W}: Nhận về thẳng (không qua NCC gửi về) → Xong`);
  } catch (er) { ok(false, `${W}: lỗi ở ${x}: ${er.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/sn1-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
/* W5 món cũ đổi BH (API + một lần trên giao diện 1280) */
{
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push('W5: ' + e.message));
  try {
    const p = (await call('GET', 'catalog')).products.find((y) => y.id === 'keo'), NM = 'Khách SN1 đổi ' + T, PH = '0907' + String(T).padStart(6, '0');
    const hd = (await call('POST', 'sales/invoices', { uid: `sn1-${T}`, cid: 'walk', walk: { name: NM, phone: PH }, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }],
      need: 24000, pay: { cash: 24000 }, discount: { type: 'vnd', val: 0 } })).no;
    const s = await call('POST', 'svc/sc', { name: NM, phone: PH, hen: '2099-01-01', items: [{ hd, hdi: 0, kind: 'bh', tt: 'Hỏng' }] });
    await call('POST', `svc/sc/${s.no}/step`, { i: 0, a: 'kiem' }); await call('POST', `svc/sc/${s.no}/doi`, { i: 0, pid: p.id, vid: null, q: 1, old: 'ncc' });
    await call('POST', `svc/sc/${s.no}/step`, { i: 0, a: 'tncc' });
    const k0 = (await call('GET', 'catalog')).products.find((y) => y.id === p.id).stock;
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, s.no); await w(400); await pg.reload(); await w(1800);
    await pg.locator('[data-go=nccd]').click(); await w(300);
    ok(/không tạo nợ/.test(await pg.getByTestId('nd-note').innerText()), 'W5: NCC xử lý món cũ: mặc định "Gửi hàng mới", ghi rõ không tạo nợ');
    await pg.click('#nd-ok'); await w(1500);
    const k1 = (await call('GET', 'catalog')).products.find((y) => y.id === p.id).stock;
    ok(k1 - k0 === 1 && /NCC gửi hàng mới/.test(await pg.getByTestId('it-doi').innerText()), `W5: lưu → tồn +1 (${k0} → ${k1}), thẻ món ghi "NCC gửi hàng mới"`);
  } catch (er) { ok(false, `W5: lỗi ${er.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
