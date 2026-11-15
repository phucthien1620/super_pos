/* DV-8 trên MÁY CHỦ THẬT ("đồng ý DV-8C1…C4"; wireframe dv-8.html · t137): Chủ: Đồng ý (hỏi cách khách báo, ↑↓ đổi) → Đang sửa →
   "Phát sinh · báo giá lại" (lý do bắt buộc, + linh kiện, đổi công, xem trước so sánh) → Chờ khách duyệt lần 2 + bảng lần 1 → lần 2 (Mới / Đổi / Bỏ, tổng tăng) →
   In phiếu báo giá (lệnh in K80 có lý do + tổng cũ → mới) → Từ chối → sửa theo báo giá cũ · phát sinh lần nữa → từ chối → dừng sửa (phần đã làm) →
   Khách đổi ý → Sửa (công mới) · món từ chối lần 1 rồi trả máy → hết nút đổi ý · nhân viên: "Đề nghị phát sinh" (lý do bắt buộc), không có ô phần đã làm.
   Lịch sử báo giá đủ các lần. Tên / giá là ví dụ. 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), { call: lan } = await asUser('Lan');
const T = Date.now() % 100000, hen = new Date(Date.now() + 3 * 864e5).toLocaleDateString('sv');
const mk = async (nm, ph) => { const s = await lan('POST', 'svc/sc', { name: nm, phone: ph, hen, items: [{ name: 'Máy bơm DV8 ' + T, kind: 'sc', tt: 'Kêu to', loi: 'rỉ nước' }] }); await lan('POST', `svc/sc/${s.no}/step`, { i: 0, a: 'kiem' }); return s.no; };
const st = (c, no, a, b = {}) => c('POST', `svc/sc/${no}/step`, { i: 0, a, ...b });
const item = async (no) => (await call('GET', 'svc/sc?q=' + no)).find((x) => x.no === no).items[0];
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const jobs = []; pg.on('request', (r) => { if (r.method() === 'POST' && /print\/jobs$/.test(r.url())) { try { jobs.push(JSON.parse(r.postData() ?? '{}')); } catch { /* bỏ qua */ } } });
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const login = async (who) => {
    await ctx.clearCookies(); await pg.goto(BASE + '#/'); await pg.reload(); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
  };
  const open = async (no) => {
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, no); await w(400); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${no}"]`); await w(); }
  };
  const card = (no) => pg.locator(`[data-it="${no}-1"]`), go = async (no, k) => { await card(no).locator(`[data-go=${k}]`).click(); await w(); };
  const who = async () => { await pg.waitForSelector('[data-modal]'); await kb.press('1'); await kb.press('Enter'); await w(1000); };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const PH = '0918 ' + String(T).slice(-3) + ' ' + String(W).slice(-3);
  try {
    const A = await mk(`Anh Tùng DV8 ${W} ${T}`, PH);
    await st(call, A, 'bg', { cong: 100000, lk: [{ pid: 'keo', unit: 'lon', q: 1 }], amts: [24000] });
    await login('Chủ'); await open(A);
    /* đồng ý: hỏi cách báo */
    await go(A, 'dong');
    ok(await card(A).getByTestId('sc-ask').isVisible() && await pg.evaluate(() => document.activeElement?.getAttribute('type') === 'radio'), `${W}: Đồng ý → hỏi khách báo bằng cách nào, focus lựa chọn`);
    await kb.press('ArrowRight'); await w(100);
    await go(A, 'ok2'); await who();
    let it = await item(A);
    ok(it.st === 'xl' && it.bgs[0].kq === 'dong' && it.bgs[0].how === 'Gọi điện', `${W}: C1 Đang sửa, lịch sử "khách đồng ý (Gọi điện)"`);
    /* phát sinh */
    await go(A, 'ps');
    ok(await card(A).getByTestId('ps-form').isVisible() && await pg.evaluate(() => document.activeElement?.id === 'bg-why'), `${W}: C2 "Phát sinh · báo giá lại" → form lần 2, focus ô lý do`);
    await card(A).locator('#bg-ok').click(); await w();
    ok(/Ghi lỗi phát sinh/.test(await card(A).getByRole('alert').innerText()) && (await item(A)).st === 'xl', `${W}: thiếu lý do → báo lỗi, không gửi`);
    await pg.fill('#bg-why', 'mở ra thấy cháy tụ'); await pg.fill('#bg-c', '150.000'); await kb.press('Tab'); await w();
    await pg.locator('#bg-l').fill('Băng keo'); await w(400); await kb.press('Enter'); await w();
    const cmp = (await card(A).getByTestId('bg-cmp').innerText()).replace(/ /g, ' ');
    ok(/Băng keo[\s\S]{0,80}?Mới/.test(cmp) && /Tiền công\s+100\.000\s+150\.000\s+Đổi/.test(cmp) && /Tổng tăng \+/.test(cmp), `${W}: xem trước so sánh: linh kiện Mới, công Đổi, Tổng tăng`);
    await card(A).locator('#bg-ok').click(); await w(1000);
    it = await item(A);
    ok(it.st === 'bg' && it.bgs.length === 2 && it.bgs[1].why === 'mở ra thấy cháy tụ', `${W}: C1 máy chủ: Chờ khách duyệt lần 2, lý do lưu`);
    ok(/Lỗi phát sinh lần 2: mở ra thấy cháy tụ/.test(await card(A).getByTestId('bg-why').innerText()) && await card(A).locator('[data-testid=bg-cmp] tr[data-ch=moi]').count() === 1, `${W}: C2 thẻ món: lý do + bảng lần 1 → lần 2`);
    ok(await fit(), `${W}: không tràn ngang`);
    /* in phiếu báo giá */
    jobs.length = 0; await go(A, 'pbg'); await w(1200);
    const ph = (jobs[0]?.html ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;| /g, ' ').replace(/\s+/g, ' ');
    ok(/PHIẾU BÁO GIÁ SỬA CHỮA · LẦN 2/.test(ph) && /Lỗi phát sinh lần 2: mở ra thấy cháy tụ/.test(ph) && /TỔNG 124\.000 →/.test(ph) && jobs[0]?.dev === 'k80', `${W}: C3 in phiếu báo giá K80: lần 2, lý do, tổng cũ → mới`);
    /* từ chối phát sinh → sửa theo cũ */
    await go(A, 'tu');
    ok(await card(A).locator('[data-go=cu]').isVisible() && await card(A).locator('[data-go=dung]').isVisible(), `${W}: từ chối lần 2 → 2 lựa chọn`);
    await go(A, 'cu'); await w(800);
    it = await item(A);
    ok(it.st === 'xl' && it.cong === 100000 && it.lk.length === 1 && it.bgs[1].kq === 'tu_cu', `${W}: sửa theo báo giá cũ → Đang sửa với lần 1 (công 100.000)`);
    /* phát sinh lần nữa → dừng sửa (phần đã làm) → đổi ý */
    await st(call, A, 'ps', { cong: 130000, lk: [{ pid: 'keo', unit: 'lon', q: 1 }], amts: [24000], why: 'thêm phao' }); await open(A);
    await go(A, 'tu'); await card(A).getByLabel('Phần đã làm').fill('60.000'); await kb.press('Tab'); await go(A, 'dung'); await w(800);
    it = await item(A);
    ok(it.st === 'tu' && it.cong === 60000 && it.bgs[2].kq === 'dung' && it.bgs[2].extra === 60000, `${W}: dừng sửa → chờ trả, phần đã làm 60.000 thu khi trả`);
    await go(A, 'doi');
    ok(/Khách đổi ý → sửa theo báo giá lần 3/.test(await card(A).getByTestId('sc-ask').innerText()), `${W}: Khách đổi ý → hiện báo giá cuối (lần 3)`);
    await card(A).getByLabel('Tiền công khi đổi ý').fill('120.000'); await kb.press('Tab'); await go(A, 'doi2'); await who();
    it = await item(A);
    ok(it.st === 'xl' && it.cong === 120000 && it.bgs[2].kq === 'dung' && it.bgs[2].doi?.cong2 === 120000, `${W}: đổi ý → Đang sửa, công mới 120.000`);
    const hist = await card(A).getByTestId('bg-hist').innerText();
    ok(/Lần 1[\s\S]*Lần 2[\s\S]*Lần 3/.test(hist) && /đổi ý/.test(hist) && /dừng sửa/.test(hist), `${W}: lịch sử báo giá đủ 3 lần + kết quả`);
    /* từ chối lần 1 → trả máy → hết đổi ý */
    const B = await mk(`Chị Hoa DV8 ${W} ${T}`, PH);
    await st(call, B, 'bg', { cong: 50000, lk: [] }); await open(B);
    await go(B, 'tu');
    ok(!(await card(B).locator('[data-go=cu]').count()) && await card(B).locator('[data-go=tu2]').isVisible(), `${W}: từ chối lần 1 → chỉ xác nhận (không hỏi sửa theo cũ)`);
    await go(B, 'tu2'); await w(800);
    ok(await card(B).locator('[data-go=doi]').isVisible(), `${W}: khách từ chối, máy chưa trả → có "Khách đổi ý → Sửa"`);
    await call('POST', `svc/sc/${B}/tra`, { items: [0], scans: { 0: 'q' }, recv: { k: 'co', scan: B } }); await open(B);
    ok(!(await card(B).locator('[data-go=doi]').count()), `${W}: máy đã trả → hết nút đổi ý`);
    /* nhân viên ngoài */
    const C = await mk(`Cô Ba DV8 ${W} ${T}`, PH);
    await st(call, C, 'bg', { cong: 50000, lk: [] }); await st(lan, C, 'dong', { who: '', how: 'Tại quầy' });
    await login('Lan'); await open(C);
    ok(/Đề nghị phát sinh/.test(await card(C).locator('[data-go=ps]').innerText()), `${W}: nhân viên: nút "Đề nghị phát sinh"`);
    await go(C, 'ps');
    ok(await pg.locator('#de-ok').isDisabled(), `${W}: nhân viên: đề nghị phát sinh thiếu lý do → không gửi được`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dv8-${W}.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
