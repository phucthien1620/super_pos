/* DV-15 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-06, wireframe dv-15.html): phiếu sửa / BH nhiều SĐT · 1280 / 390 / 320. Tên, số là ví dụ.
   W1 Tiếp nhận "+ SĐT khác" (focus ô mới, báo lỗi số sai / trùng, ✕ bỏ, tối đa 2 số phụ) · W2 khách hồ sơ 3 số: chọn số trong hồ sơ ·
   W4 "+n số", Sửa SĐT (nhật ký), Ghi liên hệ chọn số đã gọi · tìm phiếu theo số phụ · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = String(Date.now() % 100000).padStart(5, '0');
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const s3 = String(W).slice(-3), P0 = `0915 ${T.slice(-3)} ${s3}`, P1 = `0936 ${T.slice(-3)} ${s3}`, P2 = `0978 ${T.slice(-3)} ${s3}`;
  const ctx = await br.newContext({ viewport: { width: W, height: W < 640 ? 760 : 860 }, ...(W < 640 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const act = () => pg.evaluate(() => document.activeElement?.id || '');
  const noX = (root) => pg.evaluate((root) => [...document.querySelectorAll(root + ' *')].filter((e) => e.offsetParent && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName))
    .filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === 'visible').map((e) => e.tagName + ':' + (e.innerText || '').slice(0, 30))
    .concat(document.documentElement.scrollWidth <= innerWidth + 1 ? [] : ['PAGE']), root).then((a) => { if (a.length) console.log('  tràn:', JSON.stringify(a.slice(0, 4))); return !a.length; });
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dv15-${W}-${n}.png` }).catch(() => {}) : null);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();

    s = 'W1 tiếp nhận';
    await pg.evaluate(() => { location.hash = '#/?sc=new'; }); await w(800);
    await pg.fill('#sn-name', `Chị Mười ${W} ${T}`); await pg.fill('#sn-ph', P0);
    await pg.click('#sn-padd'); await w(200);
    ok(await act() === 'sn-px-0', `${W}: + SĐT khác → con trỏ vào ô số mới`);
    await pg.fill('#sn-px-0', '0936 11'); await w(150);
    ok(/9–11/.test(await pg.locator('#sn-pe-0').innerText().catch(() => '')), `${W}: số thiếu chữ số → báo đỏ dưới ô`);
    await pg.fill('#sn-px-0', P1); await pg.fill('#sn-pl-0', 'vợ');
    await pg.click('#sn-padd'); await w(200); await pg.fill('#sn-px-1', P0); await w(150);
    ok(/Trùng/.test(await pg.locator('#sn-pe-1').innerText().catch(() => '')) && !(await pg.locator('#sn-padd').count()), `${W}: số trùng số chính → báo "Trùng", đủ 2 số phụ thì ẩn nút thêm`);
    await pg.getByLabel(`Bỏ số ${P0}`).click(); await w(200);
    ok(/còn 1/.test(await pg.locator('#sn-padd').innerText()), `${W}: ✕ bỏ số → nút "+ SĐT khác (còn 1)"`);
    ok(await noX('[data-testid=sc-new]'), `${W}: hộp Tiếp nhận không tràn`);
    await shot('tn');
    await pg.click('#sn-free'); await w(200); await pg.fill('#sn-n-0', 'Máy bơm DV15'); await pg.fill('#sn-t-0', 'Cũ');
    await pg.locator('[data-pt="0"]').click(); await pg.locator('[data-pm="0"]').click();
    await pg.focus('#sn-t-0'); await kb.press('Control+Enter'); await w(1800);
    const sc = (await call('GET', 'svc/sc?q=' + encodeURIComponent(P1.replace(/\s/g, ''))))[0];
    ok(sc?.phone === P0 && JSON.stringify(sc.phones) === JSON.stringify([{ n: P1, lb: 'vợ' }]), `${W}: lưu phiếu ${sc?.no}: số chính + 1 số phụ "vợ", tìm ra theo số phụ`);
    const no = sc.no;

    s = 'W4 phiếu đã lập';
    await esc(); await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, no); await w(400); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${no}"]`); await w(); }
    ok(/\+1 số/.test(await pg.getByTestId('sc-tels').innerText()), `${W}: đầu phiếu có "+1 số"`);
    await pg.getByTestId('sc-tels').click(); await w(200);
    ok((await pg.getByTestId('sc-tels-l').innerText()).includes(P1 + ' (vợ)'), `${W}: bấm "+1 số" → hiện các số (gọi được)`);
    await pg.click('#sc-sdt'); await w(400);
    ok(await act() === 'sd-ph', `${W}: Sửa SĐT → con trỏ ở SĐT chính`);
    await pg.click('#sn-padd-sd'); await w(150); await pg.fill('#sn-px-sd-1', P2); await pg.fill('#sn-pl-sd-1', 'nơi làm');
    ok(await noX('[data-testid=sd-box]'), `${W}: hộp Sửa SĐT không tràn`);
    await shot('sd');
    await pg.focus('#sn-pl-sd-1'); await kb.press('Control+Enter'); await w(1200);
    const s2 = (await call('GET', 'svc/sc?q=' + no))[0];
    ok(s2.phones.length === 2 && s2.phones[1].n === P2 && s2.logs.some((l) => l.ev === 'sdt' && l.txt.includes(P2)), `${W}: lưu số thứ 3, nhật ký "SĐT: … → …"`);
    await pg.click('#lh-add'); await w(300);
    const rs = pg.locator('[data-testid=l-tels] input[type=radio]');
    ok(await rs.count() === 4 && await rs.nth(0).isChecked(), `${W}: Ghi liên hệ: 3 số + Số khác, mặc định số chính`);
    await rs.nth(2).check(); await pg.click('#l-ok'); await w(1200);
    ok((await call('GET', 'svc/sc?q=' + no))[0].logs.some((l) => l.ev === 'lh' && l.txt.includes(P2)), `${W}: nhật ký liên hệ ghi đúng số đã gọi (${P2})`);
    ok(await noX('[data-testid=sc-det]'), `${W}: phiếu không tràn`);
    await shot('det');

    s = 'W2 khách hồ sơ';
    const cid = `dv15c${W}${T}`;
    await call('POST', 'sales/customers', { id: cid, name: `Anh Mười Một ${W} ${T}`, type: 'than', member: false, group: 'Lẻ', limit: 0,
      phones: [{ n: `0911 ${T.slice(-3)} ${s3}`, lb: 'Chính' }, { n: `0922 ${T.slice(-3)} ${s3}`, lb: 'Nhà' }, { n: `0933 ${T.slice(-3)} ${s3}`, lb: 'Cửa hàng' }] });
    const hd = (await call('POST', 'sales/invoices', { uid: `dv15-${W}-${T}`, cid, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { cash: 24000 }, discount: { type: 'vnd', val: 0 } })).no;
    await pg.evaluate(() => { location.hash = '#/'; }); await w(300); await pg.reload(); await w(1800); await esc(); /* tải lại: máy nhận hồ sơ khách vừa tạo */
    await pg.evaluate(() => { location.hash = '#/?sc=new'; }); await w(800);
    await pg.fill('#sn-q', hd); await w(1200); await pg.locator(`[data-add="${hd}-0"]`).click(); await w(400);
    const hs = pg.getByTestId('sn-hs');
    ok(await hs.isVisible() && await hs.locator('input[type=checkbox]:checked').count() === 3 && await hs.locator('input[type=radio]').nth(0).isChecked(), `${W}: khách hồ sơ 3 số: chọn số chính + tick sẵn 2 số còn lại`);
    await hs.locator('input[type=checkbox]').nth(2).uncheck(); await w(150);
    ok(/Số khác chỉ cho phiếu này \(còn 1\)/.test(await pg.locator('#sn-padd').innerText()), `${W}: bỏ tick 1 số → "+ Số khác chỉ cho phiếu này (còn 1)"`);
    ok(await noX('[data-testid=sc-new]'), `${W}: khối số hồ sơ không tràn`);
    await shot('hs');
    await esc();
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n')[0]}`); await shot('err'); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `DV-15: ${fail} FAIL` : 'DV-15: tất cả đạt'); process.exit(fail ? 1 : 0);
