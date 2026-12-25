/* DV-3 trên MÁY CHỦ THẬT ("đồng ý DV-3C1…C4", wireframe sua-chua-3.html): thẻ món tải ảnh thật (hiện ảnh qua API cần đăng nhập) · xem lớn ← → Esc ·
   Chủ ẩn ảnh / Giữ ảnh · tiếp nhận kèm ảnh (Alt+Z trên POS) · trả khách không mang phiếu (SĐT sai chặn, ảnh người nhận, nhật ký) · Dữ liệu & sao lưu: thời hạn + dung lượng ·
   nhân viên: không thấy ảnh ẩn, không có Giữ ảnh · chống tràn 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
/* ảnh thử: PNG 1×1 (máy chủ đổi sang JPEG) */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const files = (n) => Array.from({ length: n }, (_, i) => ({ name: `a${i}.png`, mimeType: 'image/png', buffer: PNG }));
const scOf = async (no) => (await call('GET', 'svc/sc?q=' + no)).find((x) => x.no === no);
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const PH = `0913 ${String(T).padStart(5, '0').slice(0, 3)} ${String(W).padStart(3, '0').slice(-3)}`;
  const s = await call('POST', 'svc/sc', { name: 'Chị Mai DV3', phone: PH, hen: new Date(Date.now() + 864e5).toLocaleDateString('sv'), items: [{ name: 'Máy khoan DV3 ' + W, kind: 'sc', tt: 'Trầy' }, { name: 'Quạt DV3', kind: 'sc', tt: 'Cũ' }] });
  for (const a of ['kiem', 'kh']) await call('POST', `svc/sc/${s.no}/step`, { i: 0, a });
  let ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = (root) => pg.evaluate((root) => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(root + ' *')].filter((e) => e.offsetParent && e.tagName !== 'INPUT' && !e.closest('.overflow-x-auto,[role=tablist]'))
    .every((e) => e.scrollWidth <= e.clientWidth + 2 || getComputedStyle(e).overflowX !== 'visible'), root);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dv3-${W}-${n}.png` }) : null);
  const txt = (sel) => pg.locator(sel).first().innerText().catch(() => '');
  const login = async (who) => {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
  };
  const open = async () => { await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, s.no); await w(1500); if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${s.no}"]`); await w(); } };
  const card = `[data-it="${s.no}-1"]`;
  const loaded = (sel) => pg.evaluate((sel) => [...document.querySelectorAll(sel + ' img')].filter((i) => i.complete && i.naturalWidth > 0).length, sel);
  try {
    await login('Chủ');
    await open();
    /* C2 · thẻ món: tải 2 ảnh */
    await pg.setInputFiles(`[data-testid=it-ph-0-file]`, files(2)); await w(2000);
    const sv = await scOf(s.no);
    ok(sv.photos.filter((p) => p.i === 0).length === 2 && await loaded(`[data-testid=it-ph-0]`) === 2, `${W}: thẻ món tải 2 ảnh → máy chủ lưu, hiện ảnh (tải qua API cần đăng nhập)`);
    ok(/\d\d\/\d\d \d\d:\d\d/.test(await txt(`[data-testid=it-ph-0] [data-ph] span`)) && /Ảnh tự xoá ngày \d\d\/\d\d\/\d{4}/.test(await txt(`${card} [data-testid=it-due]`)), `${W}: dưới ảnh ghi ngày giờ; món chờ trả có ngày tự xoá`);
    ok(await noX('[data-testid=sc-det]'), `${W}: thẻ món có ảnh không tràn`);
    await shot('card');
    await pg.locator(`[data-testid=it-ph-0] [data-ph] button`).first().click(); await w(600);
    ok(/ảnh 1 \/ 2/.test(await txt('[data-modal]')) && /lúc (nhận|sửa) · .* · \d\d\/\d\d/.test(await txt('[data-testid=ph-cap]')) && await loaded('[data-testid=ph-view]') === 1, `${W}: bấm ảnh → xem lớn 1 / 2, ghi bước · người · giờ`);
    await kb.press('ArrowRight'); await w(300);
    ok(/ảnh 2 \/ 2/.test(await txt('[data-modal]')), `${W}: → ảnh 2`);
    await pg.getByTestId('ph-hide').click(); await w(1200); await esc();
    ok(/đã ẩn/.test(await txt(`[data-testid=it-ph-0]`)) && (await scOf(s.no)).photos.some((p) => p.hid), `${W}: Chủ ẩn ảnh → "đã ẩn" (máy chủ ghi)`);
    await pg.locator(`${card} [data-testid=it-keep]`).click(); await w(1000);
    ok(/Đang giữ ảnh/.test(await txt(`${card} [data-testid=it-due]`)), `${W}: Giữ ảnh → không tự xoá`);
    await pg.locator(`${card} [data-testid=it-keep]`).click(); await w(1000);
    /* C3 · trả khách: không mang phiếu */
    await pg.getByTestId('sc-tra').click(); await w(500);
    await pg.click('[data-rk=khong]'); await w(200);
    await pg.fill('#tr-q', `${s.no}-1`); await kb.press('Enter'); await w(300);
    await pg.fill('#tr-rp', '0900000000'); await pg.click('#tr-ok'); await w(300);
    ok(/SĐT không khớp/.test(await txt('[data-testid=tr-msg]')), `${W}: không mang phiếu: SĐT sai → chặn`);
    await pg.fill('#tr-rp', PH.replace(/\s/g, '')); await pg.fill('#tr-rn', 'Chị Mai'); await pg.click('#tr-ok'); await w(300);
    ok(/Chụp giấy xác nhận/.test(await txt('[data-testid=tr-msg]')), `${W}: thiếu ảnh giấy xác nhận → chặn`);
    await pg.setInputFiles('[data-testid=tr-nn-file]', files(1)); await w(1800);
    ok(await loaded('[data-testid=tr-nn]') === 1, `${W}: ảnh người nhận đã gửi, hiện trong hộp`);
    ok(await noX('[data-modal]'), `${W}: hộp Trả khách không tràn`);
    await shot('tra');
    await pg.click('#tr-ok'); await w(2000);
    const lg = (await scOf(s.no)).logs.filter((l) => l.ev === 'tra').map((l) => l.txt).join(' | ');
    ok(/không có phiếu tiếp nhận: Chị Mai · đã đối chiếu SĐT · giấy xác nhận đã ký \(1 ảnh\)/.test(lg), `${W}: trả xong · nhật ký ghi không mang phiếu`);
    /* C2 · tiếp nhận kèm ảnh (POS Alt+Z) */
    if (W === 1440) {
      await pg.evaluate(() => { location.hash = '#/'; }); await w(1500); await esc();
      await kb.press('Alt+z'); await w(800); await kb.press('Alt+z'); await w(800); /* DV-7B: Alt+Z mở Món đang giữ, lần nữa = tiếp nhận */
      await pg.click('#sn-free'); await w(200); await pg.fill('#sn-n-0', 'Máy mài tiếp nhận ' + T); await pg.fill('#sn-t-0', 'Nứt vỏ');
      await pg.fill('#sn-name', 'Anh Ba DV3'); await pg.fill('#sn-ph', '0988 111 ' + String(T).slice(-3));
      await pg.setInputFiles('[data-testid=sn-ph-0-file]', files(2)); await w(800);
      ok(await pg.locator('[data-testid=sn-ph-0] [data-ph]').count() === 2, `${W}: tiếp nhận: 2 ảnh xem trước (chưa lưu)`);
      await pg.locator('[data-testid=sn-ph-0] [aria-label="Bỏ ảnh 1"]').click(); await w(200);
      ok(await pg.locator('[data-testid=sn-ph-0] [data-ph]').count() === 1, `${W}: ✕ bỏ 1 ảnh trước khi lưu`);
      await kb.press('Control+Enter'); await w(2500);
      const ns = (await call('GET', 'svc/sc?q=' + encodeURIComponent('Máy mài tiếp nhận ' + T)))[0];
      ok(ns && ns.photos.length === 1 && ns.photos[0].st === 'nhan', `${W}: lưu tiếp nhận → máy chủ có 1 ảnh "lúc nhận" (${ns?.no})`);
    }
    /* C4 · Dữ liệu & sao lưu */
    await pg.evaluate(() => { location.hash = '#/cai-dat?m=anh'; }); await w(1500); /* HT-2: Cài đặt › Ảnh sửa chữa */
    ok(/Đang dùng .* ảnh\) · ổ còn trống/.test(await txt('[data-testid=ph-disk]')), `${W}: Dữ liệu & sao lưu: dung lượng ảnh + ổ còn trống`);
    await pg.selectOption('#ph-tt', '180'); await pg.click('#ph-save'); await w(1000);
    ok((await call('GET', 'svc/photo-cfg')).cfg.tt === 180, `${W}: đổi ảnh tình trạng 180 ngày → máy chủ lưu`);
    await call('PUT', 'svc/photo-cfg', { tt: 90, nn: 30 });
    ok(await noX('main'), `${W}: Dữ liệu & sao lưu không tràn`);
    /* nhân viên */
    if (W === 1440) {
      await ctx.close(); ctx = await br.newContext({ viewport: { width: W, height: H } }); pg = await ctx.newPage(); kb = pg.keyboard; pg.on('pageerror', (e) => errs.push(e.message));
      await login('Lan'); await open();
      ok(await pg.locator('[data-testid=it-ph-0] [data-ph]').count() === 1 && /1 ảnh đã ẩn/.test(await txt('[data-testid=it-ph-0] [data-testid=ph-hid]')), `${W}: nhân viên: ảnh ẩn không hiện, có "1 ảnh đã ẩn"`);
      ok(!(await pg.locator('[data-testid=it-keep]').count()), `${W}: nhân viên: không có Giữ ảnh`);
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n').slice(0, 6).join(' | ')}`); await shot('err'); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `dv3-real: ${fail} FAIL` : 'dv3-real: ALL PASS');
process.exit(fail ? 1 : 0);
