/* HEN-1 trên MÁY CHỦ THẬT (DUYỆT WIREFRAME hen-pg.html W1 · W2) · 1280 / 390 / 320. Tên, số là ví dụ.
   W1 Tiếp nhận món Thay vật tư: hàng nút Hẹn trả (mặc định Mai, ←/→ đổi, nút ≥ 44px trên điện thoại), lẫn món Sửa chữa thêm "Sau khi kiểm tra",
   chọn "Khách chờ lấy ngay" → máy chủ hẹn hôm nay + cờ chờ · W2 Việc cần làm: "Khách đang chờ" đứng đầu · Thay vật tư chưa hẹn nhắc ngay ·
   Sửa chữa đã kiểm (chờ duyệt) chưa hẹn nhắc ngay · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = String(Date.now() % 100000).padStart(5, '0');
const plus = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv');
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const s3 = String(W).slice(-3), tel = (k) => `09${k}${T.slice(-3)} ${s3}`;
  const ctx = await br.newContext({ viewport: { width: W, height: W < 640 ? 760 : 860 }, ...(W < 640 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const wide = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/hen1-${W}-${n}.png`, fullPage: true }).catch(() => {}) : null);
  let s = '';
  try {
    /* B: Thay vật tư chưa hẹn (phiếu cũ trước HEN-1) · C: Sửa chữa đã báo giá (chờ khách duyệt) chưa hẹn */
    const B = await call('POST', 'svc/sc', { name: 'Anh Đen HEN1 ' + W, phone: tel('16'), hen: '', items: [{ name: 'Cối xay HEN1 ' + T, kind: 'tv', tt: 'Cũ', lk: [], amts: [], cong: 50000 }] });
    const C = await call('POST', 'svc/sc', { name: 'Anh Tư HEN1 ' + W, phone: tel('15'), hen: '', items: [{ name: 'Máy mài HEN1 ' + T, kind: 'sc', tt: 'Cũ', loi: 'không chạy' }] });
    await call('POST', `svc/sc/${C.no}/step`, { i: 0, a: 'kiem' });
    await call('POST', `svc/sc/${C.no}/step`, { i: 0, a: 'bg', cong: 100000, lk: [], amts: [] });

    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();

    s = 'W1 tiếp nhận';
    await pg.evaluate(() => { location.hash = '#/?sc=new'; }); await w(900);
    await pg.fill('#sn-name', 'Chị Lan HEN1 ' + W); await pg.fill('#sn-ph', tel('14'));
    await pg.click('#sn-free'); await w(200); await pg.fill('#sn-n-0', 'Máy bơm HEN1 ' + T); await pg.fill('#sn-t-0', 'Trầy nhẹ');
    ok(!(await pg.getByTestId('hen-chips').count()) && await pg.locator('[id^=sn-hens]').count() === 1, `${W}: món Sửa chữa: giữ ô chọn "Hẹn sau khi kiểm tra" như cũ`);
    await pg.click('[data-ti="0"] [data-k=tv]'); await w(300);
    const hk = pg.locator('#sn-hk [role=radio]');
    ok(await hk.count() === 4 && await pg.locator('#sn-hk [aria-checked=true]').getAttribute('data-hk') === 'mai', `${W}: Thay vật tư → hàng nút Khách chờ lấy ngay · Hôm nay · Mai · Chọn ngày…, mặc định Mai`);
    ok(new RegExp(`Hẹn ${plus(1).slice(8, 10)}/${plus(1).slice(5, 7)}`).test(await pg.getByTestId('hen-hint').innerText()), `${W}: dòng gợi ý ghi ngày mai`);
    const hs = await hk.evaluateAll((a) => a.map((b) => b.getBoundingClientRect().height));
    ok(W >= 640 || hs.every((h) => h >= 44), `${W}: nút hẹn cao ${hs.map(Math.round).join('/')}px`);
    await pg.locator('#sn-hk [data-hk=mai]').focus(); await kb.press('ArrowRight'); await w(200);
    ok(await pg.locator('#sn-hk [aria-checked=true]').getAttribute('data-hk') === 'day' && await pg.locator('#sn-hk-d').isVisible()
      && await pg.evaluate(() => document.activeElement?.dataset.hk) === 'day', `${W}: → chọn "Chọn ngày…" (hiện ô ngày, giữ tiêu điểm)`);
    await kb.press('ArrowLeft'); await kb.press('ArrowLeft'); await kb.press('ArrowLeft'); await w(200);
    ok(await pg.locator('#sn-hk [aria-checked=true]').getAttribute('data-hk') === 'now' && /khách đang chờ/.test(await pg.getByTestId('hen-hint').innerText()), `${W}: ← ← ← về "Khách chờ lấy ngay"`);
    ok(await pg.evaluate(() => { const e = document.activeElement; return getComputedStyle(e).outlineStyle !== 'none' || getComputedStyle(e).boxShadow !== 'none'; }), `${W}: nút đang chọn có viền tiêu điểm`);
    /* lẫn món Sửa chữa → thêm "Sau khi kiểm tra" */
    await pg.click('#sn-free'); await w(200); await pg.fill('#sn-n-1', 'Quạt HEN1 ' + T); await pg.fill('#sn-t-1', 'Cũ');
    ok(await pg.locator('#sn-hk [data-hk=later]').count() === 1, `${W}: phiếu lẫn món Sửa chữa: thêm nút "Sau khi kiểm tra"`);
    ok(!(await wide()), `${W}: tiếp nhận không tràn ngang`);
    await shot('tn');
    await pg.fill('#sn-tvl-0', 'Keo dán ống'); await w(500); await kb.press('Enter'); await w(300);
    await pg.fill('#sn-tvc-0', '30000'); await pg.locator('#sn-tvc-0').press('Tab'); await w(200);
    await pg.focus('#sn-t-0'); await kb.press('Control+Enter'); await w(1800);
    const A = (await call('GET', 'svc/sc?q=' + encodeURIComponent('Chị Lan HEN1 ' + W)))[0];
    ok(A?.cho === true && A.hen === plus(0), `${W}: lưu ${A?.no}: khách đang chờ · hẹn hôm nay (${A?.hen})`);
    await esc();

    s = 'W2 Việc cần làm';
    await pg.evaluate(() => { location.hash = '#/'; }); await pg.reload(); await w(1800); await esc();
    await kb.press('Alt+j'); await w(1200);
    const row = (no) => pg.locator(`[data-rid="sc${no}"], [data-rid^="g${no}|"]`).first();
    const due0 = (await pg.locator('[data-rid]').first().locator('[data-testid=rem-due]:visible').innerText().catch(() => '')).trim();
    ok(due0 === 'Khách đang chờ' && await row(A.no).count() === 1 && /Khách đang chờ/.test(await row(A.no).innerText()), `${W}: "Khách đang chờ" đứng đầu (${A.no})`);
    ok(/Chưa hẹn trả · báo khách ngày lấy/.test(await row(B.no).innerText().catch(() => '')), `${W}: Thay vật tư chưa hẹn (${B.no}) nhắc ngay`);
    ok(/Kiểm tra xong, chưa hẹn/.test(await row(C.no).innerText().catch(() => '')), `${W}: Sửa chữa chờ khách duyệt chưa hẹn (${C.no}) nhắc ngay`);
    ok(!(await wide()), `${W}: Việc cần làm không tràn ngang`);
    await shot('rem');
    /* đổi hẹn → hết "khách đang chờ" */
    await call('POST', `svc/sc/${A.no}/step`, { i: 0, a: 'hen', hen: plus(2) });
    ok((await call('GET', 'svc/sc?q=' + A.no))[0].cho === false, `${W}: đổi hẹn → bỏ cờ khách đang chờ`);
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hen1-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `HEN-1: ${fail} FAIL` : 'HEN-1: tất cả đạt'); process.exit(fail ? 1 : 0);
