/* IMP-P1 trên MÁY CHỦ THẬT ("đồng ý IMP-P1" 2026-11-16), 1440 / 390 / 320: file CSV khác mẫu (như file xuất từ phần mềm khác) có nhóm mới →
   bước Kiểm tra: bấm nhanh nhiều lựa chọn nhóm mới khi máy chủ còn đang kiểm (phản hồi làm chậm 4 giây) → mỗi lúc chỉ MỘT lệnh kiểm tra,
   lựa chọn gom lại kiểm một lần theo lựa chọn mới nhất · ô đang kiểm hiện thời gian đã chạy, không tràn. Tên hàng / nhóm là ví dụ. */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const dir = mkdtempSync(join(tmpdir(), 'impp1-')), { call } = await asUser('Chủ');
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844], [320, 700]]) {
  const T = `${W}${Date.now() % 10000}`, f = join(dir, `hang-${T}.csv`);
  const cats = ['Gối', 'Nệm', 'Chăn'].map((x) => `${x} P1 ${T}`);
  writeFileSync(f, ['Mã hàng,Tên hàng,Nhóm,ĐVT,Giá bán', ...cats.flatMap((c, i) => [1, 2].map((j) => `P1${T}${i}${j},${c} mẫu ${j},${c},cái,${(i + 1) * 10000 + j * 1000}`))].join('\n'));
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  try {
    await pg.goto(BASE + '#/nhap-xuat'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('#t-dm'); await pg.click('#go2'); await w();
    await pg.setInputFiles('#file', f); await pg.waitForSelector('#mp-go', { timeout: 30000 }); await w();
    await pg.click('#mp-go'); await pg.waitForSelector('[data-testid=newcat]', { timeout: 30000 }); await w(600);
    /* máy chủ chậm (file lớn): mỗi lệnh kiểm tra trả sau 4 giây */
    let fly = 0, peak = 0, n = 0;
    await pg.route('**/api/v1/imports/*/check', async (r) => { n++; fly++; peak = Math.max(peak, fly); await new Promise((x) => setTimeout(x, 4000)); await r.continue().catch(() => {}); });
    pg.on('requestfinished', (q) => { if (/imports\/\d+\/check/.test(q.url())) fly--; });
    pg.on('requestfailed', (q) => { if (/imports\/\d+\/check/.test(q.url())) fly--; });
    const pick = (c, t) => pg.locator(`[data-path="${c}"] label`, { hasText: t }).click();
    await pick(cats[0], 'Bỏ'); await w(150); await pick(cats[1], 'Bỏ'); await w(150); await pick(cats[0], 'Tạo mới'); await w(150); await pick(cats[2], 'Bỏ');
    await pg.waitForSelector('[data-testid=took]', { timeout: 8000 }).catch(() => {});
    const took = await pg.getByTestId('took').innerText().catch(() => '');
    ok(/0:0\d/.test(took) && /đừng bấm lại/.test(took) && await noH(), `${W}: đang kiểm hiện thời gian đã chạy, không tràn ngang — ${took}`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/impp1-${W}.png` }).catch(() => {});
    await pg.waitForFunction(() => !document.querySelector('[data-testid=busy]'), null, { timeout: 30000 }); await w(400);
    ok(peak === 1 && n === 2, `${W}: bấm 4 lựa chọn khi đang kiểm → mỗi lúc 1 lệnh (cao nhất ${peak}), gom còn ${n} lệnh (trước: 4 lệnh chồng nhau)`);
    const sum = await pg.getByTestId('sum').innerText();
    ok(/6 dòng/.test(sum) && /2 mới/.test(sum) && /4 lỗi/.test(sum), `${W}: kết quả theo lựa chọn mới nhất (Gối tạo, Nệm + Chăn bỏ → 2 mới, 4 lỗi) — ${sum}`);
    /* 2 · sự cố 2026-11-16: file TRỐNG Mã SP (máy cấp mã) có 2 dòng nghi trùng → mỗi dòng một ô chọn (trước: dồn về một ô, máy chủ chặn "còn dòng nghi trùng") */
    if (W === 1440) {
      await pg.unroute('**/api/v1/imports/*/check');
      const ps = (await call('GET', 'catalog')).products.filter((p) => !p.svc).slice(0, 2), f2 = join(dir, `trung-${T}.csv`);
      writeFileSync(f2, ['Mã hàng,Tên hàng,Nhóm,ĐVT,Giá bán', ...ps.map((p, i) => `,${p.name},${cats[0]},cái,${20000 + i}`), `,Hàng mới P1 ${T},${cats[0]},cái,30000`].join('\n'));
      await pg.click('#st-2'); await w(); await pg.setInputFiles('#file', f2); await pg.waitForSelector('#mp-go', { timeout: 30000 }); await w();
      await pg.click('#mp-go'); await pg.waitForSelector('[data-testid=sum]', { timeout: 30000 }); await w(600);
      const sels = pg.locator('select[id^=dp-]');
      ok(await sels.count() === 2, `${W}: Mã SP trống, 2 dòng nghi trùng → 2 ô chọn riêng (${await sels.count()})`);
      const ids = await sels.evaluateAll((xs) => xs.map((x) => '#' + x.id)); /* chọn xong dòng rời bộ lọc Nghi trùng → tìm theo id */
      await pg.selectOption(ids[0], 'skip'); await w(200); if (await pg.locator(ids[1]).count()) await pg.selectOption(ids[1], 'new'); else { await pg.getByRole('button', { name: /Tất cả/ }).first().click(); await w(); await pg.selectOption(ids[1], 'new'); } await w(200);
      await pg.click('#go4'); await w(600); await pg.click('#o-ok'); await w();
      /* máy chủ từ chối → lý do hiện cố định ở bước Xác nhận, không tự tắt */
      await pg.route('**/api/v1/imports/*/commit', (r) => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'blocked', message: 'Lý do thử từ máy chủ' }) }));
      await pg.click('#b-go'); await pg.waitForSelector('[data-testid=cerr]', { timeout: 8000 }).catch(() => {}); await w(5000);
      ok(/Lý do thử từ máy chủ/.test(await pg.getByTestId('cerr').innerText().catch(() => '')), `${W}: máy chủ từ chối → khung lỗi đứng yên sau 5 giây`);
      await pg.unroute('**/api/v1/imports/*/commit');
      await pg.click('#b-go'); await pg.waitForSelector('[data-testid=done]', { timeout: 60000 }).catch(() => {});
      const done = await pg.getByTestId('done').innerText().catch(() => '');
      ok(/2 mới/.test(done) && !(await pg.getByTestId('cerr').count()), `${W}: chọn từng dòng → nhập được (bỏ 1, thêm 2 mới) — ${done.replace(/\s+/g, ' ').slice(0, 80)}`);
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/impp1-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
