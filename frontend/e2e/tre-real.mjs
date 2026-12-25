/* TRE trên MÁY CHỦ THẬT ("đồng ý TRE-C1…C4", wireframe viec-tre.html · t130): việc trễ hẹn → nhãn đỏ đặc có chữ + vạch trái, sắp trễ → vàng,
   việc không hẹn không nhãn · trễ lên đầu · tab Đã trễ · nút Việc chấm đỏ có viền + đọc màn hình số trễ · màn hẹp nhãn xuống dòng 2, mã phiếu không bị cắt. 1440 + 390 */
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const PY = process.env.PYTHON || 'python3', BE = new URL('../../backend', import.meta.url).pathname;
const { call: lan } = await asUser('Lan');
const T = Date.now() % 100000, day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv', { timeZone: 'Asia/Ho_Chi_Minh' }); // ngày theo giờ VN như máy chủ
const mk = async (nm, hen) => (await lan('POST', 'svc/sc', { name: nm, phone: '0917 ' + String(T).slice(-3) + ' ' + String(Math.random()).slice(2, 5), hen, items: [{ name: 'Máy khoan TRE ' + T, kind: 'sc', tt: 'Cũ', loi: 'kêu' }] })).no;
const A = await mk('Trễ TRE ' + T, day(3)), C = await mk('Hôm nay TRE ' + T, day(0)), B = await mk('Đề nghị TRE ' + T, day(5));
execFileSync(PY, ['manage.py', 'shell', '-c', `import datetime; from django.utils import timezone; from svc.models import Sc; Sc.objects.filter(no='${A}').update(hen=timezone.localdate() - datetime.timedelta(days=2))`], { cwd: BE, env: process.env });
for (const a of ['kiem', 'de']) await lan('POST', `svc/sc/${B}/step`, { i: 0, a, ...(a === 'de' ? { lk: [{ pid: 'keo', unit: 'lon', q: 1 }] } : {}) });
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  try {
    await pg.goto(BASE + '#/'); await pg.reload(); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(1500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    const bd = pg.getByTestId('viec-n');
    ok(await bd.getAttribute('data-late') !== null && /\d+ đã trễ/.test(await pg.locator('[data-testid=topbar] [data-k=j]').getAttribute('aria-label')), `${W}: nút Việc: chấm đỏ có viền, đọc màn hình có số việc trễ`);
    await kb.press('Alt+j'); await w(900);
    const row = (id) => pg.locator(`[data-rid="${id}"], [data-rid^="g${id.replace(/^sc/, '')}|"]`).first() /* DV-18: việc Sửa chữa cùng phiếu gộp một dòng (g<số phiếu>|…) */, vis = (id) => row(id).locator('[data-testid=rem-due]:visible');
    ok(await row('sc' + A).getAttribute('data-late') === '1' && await vis('sc' + A).innerText() === 'Trễ hẹn 2 ngày' && /\blate\b/.test(await vis('sc' + A).getAttribute('class')),
      `${W}: Sửa chữa trễ hẹn → nhãn đỏ đặc "Trễ hẹn 2 ngày"`);
    ok(await vis('sc' + A).evaluate((e) => getComputedStyle(e).backgroundColor !== getComputedStyle(e.closest('[data-modal]')).backgroundColor), `${W}: nhãn đỏ có nền (không chỉ màu chữ)`);
    ok(!/Trễ hẹn/.test(await row('sc' + A).locator('.text-\\[12px\\]').innerText().then((t) => t.replace('Trễ hẹn 2 ngày', ''))), `${W}: dòng mô tả không lặp chữ trễ hẹn`);
    ok(await row('sc' + C).getAttribute('data-late') === '0' && await vis('sc' + C).innerText() === 'Hẹn hôm nay', `${W}: hẹn hôm nay → nhãn vàng`);
    ok(await row(`cb${B}-1`).count() === 1 && !(await vis(`cb${B}-1`).count()), `${W}: Chờ báo giá (không hẹn) không nhãn trễ`);
    const ids = await pg.locator('[data-rid]').evaluateAll((xs) => xs.map((x) => x.dataset.rid + ':' + (x.dataset.late ?? '')));
    const iL = ids.map((x) => x.endsWith(':1')), last1 = iL.lastIndexOf(true), first0 = ids.findIndex((x) => x.endsWith(':0')), firstN = ids.findIndex((x) => x.endsWith(':') && !x.startsWith('ck'));
    ok(last1 < first0 && first0 < firstN, `${W}: thứ tự đã trễ → sắp trễ → còn lại (${ids.length} việc)`);
    ok(await row('sc' + A).evaluate((e) => /inset/.test(getComputedStyle(e).boxShadow)), `${W}: dòng trễ có vạch trái`);
    const bad = await pg.locator('[data-rid] b').evaluateAll((bs) => bs.filter((b) => !(b.getBoundingClientRect().right <= b.parentElement.getBoundingClientRect().right + 1 && (innerWidth < 640 || b.parentElement.getBoundingClientRect().height < 30)))
      .map((b) => b.closest('[data-rid]').dataset.rid + ' ' + b.parentElement.innerText.slice(0, 80) + ' h=' + Math.round(b.parentElement.getBoundingClientRect().height)));
    if (bad.length) console.log('  cắt/xuống dòng:', bad.join(' | '));
    const fits = !bad.length;
    const tagLine2 = await vis('sc' + A).evaluate((e) => !!e.closest('.text-\\[12px\\]'));
    ok(fits && (W < 640 ? tagLine2 : !tagLine2) && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: ${W < 640 ? 'nhãn xuống dòng 2, ' : ''}${W < 640 ? 'tên dài xuống dòng (VC-1)' : 'dòng 1 một hàng'}, mã phiếu không bị cắt, không tràn`);
    await pg.getByRole('tab', { name: /^Đã trễ/ }).click(); await w(400);
    const lt = await pg.locator('[data-rid]').evaluateAll((xs) => xs.map((x) => x.dataset.late));
    ok(lt.length > 0 && lt.every((x) => x === '1') && await row('sc' + A).count() === 1, `${W}: tab Đã trễ chỉ còn việc đỏ (${lt.length})`);
    await kb.press('Enter'); await w(1500);
    ok(/dich-vu|giao-nhan|mua-hang|#\//.test(await pg.evaluate(() => location.hash)), `${W}: Enter mở việc đầu tab Đã trễ`);
    if (process.env.SHOT) { await pg.evaluate(() => { location.hash = '#/'; }); await w(800); await kb.press('Alt+j'); await w(800); await pg.screenshot({ path: `${process.env.SHOT}/tre-${W}.png` }); }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
