/* QM-1 trên MÁY CHỦ THẬT ("đồng ý QM-1" 2026-11-16), điện thoại 390 / 360 / 320: camera GIẢ (Chromium phát file video có mã vạch Code128, như tem in từ phần mềm).
   Không có BarcodeDetector trên Linux → đi đúng đường của iPhone (bộ đọc zxing-wasm kèm phần mềm).
   POS: nút camera → đọc mã → hàng vào giỏ, cùng mã còn trước camera không cộng lần nữa, đưa ra rồi đưa lại thì cộng · Esc đóng khung không đóng gì khác
   · mã lạ: báo đỏ + "Tạo hàng với mã này" → hộp Hàng mới điền sẵn ô Mã vạch · Nhập hàng: quét lại món đã có = cộng 1 · máy quầy (chuột) không hiện nút. */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { widths } from '../src/lib/code128.ts';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const dir = mkdtempSync(join(tmpdir(), 'qm1-'));
/* video y4m 640×480 10 khung/giây: mã 1 giây rồi trống 1,5 giây (lặp) → mỗi vòng = một lần đưa mã vào */
function y4m(code) {
  const W = 640, H = 480, Y = Buffer.alloc(W * H, 235), mods = [...widths(code)].flatMap((d, i) => Array(+d).fill(i % 2 ? 235 : 16));
  const m = 3, x0 = Math.floor((W - mods.length * m) / 2);
  for (let y = 160; y < 320; y++) for (let i = 0; i < mods.length; i++) Y.fill(mods[i], y * W + x0 + i * m, y * W + x0 + (i + 1) * m);
  const blank = Buffer.alloc(W * H, 235), uv = Buffer.alloc(W * H / 2, 128), fr = (y) => Buffer.concat([Buffer.from('FRAME\n'), y, uv]);
  const f = join(dir, code + '.y4m');
  writeFileSync(f, Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`), ...Array(10).fill(fr(Y)), ...Array(15).fill(fr(blank))]));
  return f;
}
const KEO = '0893100000001', LA = '8930000099991', GIONG = '5550100000001', MASP = 'KEO-100'; /* Keo dán ống (dữ liệu mẫu) · mã không có trong danh mục */
const errs = [];
async function phone(code, W, H, run) {
  const br = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + y4m(code)] });
  const ctx = await br.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, permissions: ['camera'] }), pg = await ctx.newPage();
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const w = (t = 400) => pg.waitForTimeout(t), noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForSelector('#q'); await w(1000);
    while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await w(200); }
    await run(pg, w, noH);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/qm1-${W}-err.png` }).catch(() => {}); }
  await br.close();
}
const lastN = async (pg) => +((await pg.getByTestId('scan-last').innerText().catch(() => '')).match(/× (\d+)/)?.[1] ?? 0);

for (const [W, H] of [[390, 844], [360, 740], [320, 640]]) {
  await phone(KEO, W, H, async (pg, w, noH) => {
    await pg.getByTestId('scan-btn').first().click();
    await pg.waitForSelector('[data-testid=scan-last]', { timeout: 20000 });
    const t0 = await pg.getByTestId('scan-last').innerText();
    ok(/Keo dán ống/.test(t0) && await lastN(pg) === 1, `${W}: camera đọc mã → "Keo dán ống × 1" — ${t0.replace(/\s+/g, ' ')}`);
    ok(await noH(), `${W}: khung quét không tràn ngang`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/qm1-${W}.png` }).catch(() => {});
    await w(900); /* mã còn trước camera (1 giây) → không cộng */
    const n1 = await lastN(pg);
    await pg.waitForFunction(() => /× [2-9]/.test(document.querySelector('[data-testid=scan-last]')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => {});
    ok(n1 === 1 && await lastN(pg) >= 2, `${W}: cùng mã còn trước camera không cộng (${n1}), đưa ra rồi đưa lại thì cộng (${await lastN(pg)})`);
    const n = await lastN(pg);
    await pg.keyboard.press('Escape'); await w(500);
    ok(!(await pg.getByTestId('scan').count()) && !(await pg.locator('[data-modal]').count()), `${W}: Esc đóng khung quét`);
    /* giỏ: một dòng Keo dán ống, số lượng = số lần đọc */
    const foot = (await pg.getByTestId('m-bar').textContent()).match(/Giỏ (\d+)/)?.[1]; /* POS-18: thanh dưới "Giỏ n" */
    await pg.getByRole('button', { name: /Xem giỏ/ }).click().catch(() => {}); await w(500);
    const ln = pg.locator('[data-testid=line]', { hasText: 'Keo dán ống' }), qv = await ln.locator('input[aria-label="Số lượng"]').first().inputValue().catch(() => '?');
    ok(foot === '1' && await ln.count() === 1 && +qv === n, `${W}: giỏ 1 dòng Keo dán ống, SL ${qv} = số lần đọc ${n} (chân giỏ: ${foot} dòng)`);
  });
}

/* QM-1b: mã lạ → báo đỏ, camera tạm dừng · gõ tên trong khung → chọn → vào giỏ · Tạo hàng với mã này → hộp Hàng mới điền sẵn Mã vạch */
await phone(LA, 390, 844, async (pg, w, noH) => {
  await pg.getByTestId('scan-btn').first().click();
  await pg.waitForSelector('[data-testid=scan-miss]', { timeout: 20000 });
  const m = await pg.getByTestId('scan-miss').innerText();
  ok(m.includes(LA) && /Không có mã/.test(m) && !(await pg.getByTestId('scan-sim').count()), `mã lạ, không có gì giống: báo đỏ, không gợi ý bừa — ${m.split('\n')[0]}`);
  await w(3000);
  ok(await pg.getByTestId('scan-miss').count() === 1 && !(await pg.getByTestId('scan-last').count()), 'đang chọn: camera tạm dừng (mã vẫn trước camera nhưng không đọc tiếp)');
  await pg.getByTestId('scan-q').fill('băng keo'); await w(300);
  ok(await noH(), 'khung gõ tên không tràn ngang');
  await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/qm1b-ten.png' }).catch(() => {});
  const fl = await pg.getByTestId('scan-found').innerText().catch(() => '');
  await pg.getByTestId('scan-found').getByTestId('scan-pick').filter({ hasText: 'Băng keo non' }).first().click(); await w(800);
  ok(/Băng keo non/.test(await pg.getByTestId('scan-last').innerText().catch(() => '')), `gõ "băng keo" → chọn → Băng keo non vào (× 1) · danh sách: ${fl.replace(/\s+/g, ' ').slice(0, 80)}`);
  await pg.waitForSelector('[data-testid=scan-miss]', { timeout: 8000 }); /* quét tiếp: mã lạ vẫn trước camera → hỏi lại */
  await pg.getByRole('button', { name: 'Tạo hàng với mã này' }).click(); await w(800);
  const bc = await pg.locator('[data-modal] input').evaluateAll((xs) => xs.map((x) => x.value));
  ok(!(await pg.getByTestId('scan').count()) && bc.includes(LA), `Tạo hàng với mã này → hộp Hàng mới, ô Mã vạch = ${LA}`);
  await pg.keyboard.press('Escape'); await w(400);
  await pg.getByRole('button', { name: /Xem giỏ/ }).click().catch(() => {}); await w(500);
  ok(await pg.locator('[data-testid=line]', { hasText: 'Băng keo non' }).count() === 1, 'giỏ có Băng keo non (chọn bằng tên)');
});

/* QM-1b: mã không khớp hẳn nhưng trùng 8 số cuối mã Keo → "Có thể là: Keo dán ống" → chọn → vào giỏ */
await phone(GIONG, 360, 740, async (pg, w) => {
  await pg.getByTestId('scan-btn').first().click();
  await pg.waitForSelector('[data-testid=scan-sim]', { timeout: 20000 });
  const t = await pg.getByTestId('scan-sim').innerText();
  ok(/Keo dán ống/.test(t) && /số cuối/.test(t), `mã gần giống → gợi ý "${t.replace(/\s+/g, ' ').slice(0, 70)}"`);
  await pg.getByTestId('scan-sim').getByTestId('scan-pick').first().click(); await w(800);
  ok(/Keo dán ống/.test(await pg.getByTestId('scan-last').innerText().catch(() => '')), 'chọn gợi ý → Keo dán ống vào');
  await pg.keyboard.press('Escape'); await w(400);
  await pg.getByRole('button', { name: /Xem giỏ/ }).click().catch(() => {}); await w(500);
  ok(await pg.locator('[data-testid=line]', { hasText: 'Keo dán ống' }).count() === 1, 'giỏ có Keo dán ống (chọn từ gợi ý)');
});

/* QM-1b: tem in Mã SP (KEO-100, không có trong danh sách mã vạch) → camera tìm như súng quét, vào giỏ ngay */
await phone(MASP, 320, 640, async (pg) => {
  await pg.getByTestId('scan-btn').first().click();
  await pg.waitForSelector('[data-testid=scan-last], [data-testid=scan-miss]', { timeout: 20000 });
  ok(/Keo dán ống/.test(await pg.getByTestId('scan-last').innerText().catch(() => '')) && !(await pg.getByTestId('scan-miss').count()), 'quét Mã SP KEO-100 → Keo dán ống (trước: báo không có)');
});

/* Nhập hàng: quét lại món đã có = cộng 1 (không mở ô số lượng mỗi lần) · Esc đóng khung, phiếu vẫn mở */
await phone(KEO, 390, 844, async (pg, w) => {
  await pg.goto(BASE + '#/mua-hang'); await w(1200);
  while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await w(200); }
  await pg.keyboard.press('n'); await w(800);
  if (!(await pg.locator('#pn-f').count())) await pg.keyboard.press('Escape'); /* còn phiếu nháp (bộ khác để lại): Esc = lập mới */
  await pg.waitForSelector('#pn-f', { timeout: 10000 });
  if (await pg.locator('#pn-sup').count()) { await pg.focus('#pn-sup'); await pg.keyboard.press('Enter'); await w(500); } /* chọn NCC (Enter) cho danh sách NCC đóng lại */
  await pg.getByTestId('scan-btn').first().click();
  await pg.waitForFunction(() => /× [2-9]/.test(document.querySelector('[data-testid=scan-last]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
  const n = await lastN(pg);
  await pg.keyboard.press('Escape'); await w(500);
  const q = await pg.locator('#pn-q-0').inputValue().catch(() => '');
  ok(!(await pg.getByTestId('scan').count()) && await pg.locator('#pn-f').count() === 1, 'Nhập hàng: Esc đóng khung quét, phiếu nhập vẫn mở');
  ok(n >= 2 && +q.replace(',', '.') === n && !(await pg.locator('#pn-q-1').count()), `Nhập hàng: quét ${n} lần → 1 dòng, số lượng ${q}`);
});

/* máy quầy (chuột): không có nút camera (dùng súng quét USB) */
{
  const br = await chromium.launch(), pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForSelector('#q'); await pg.waitForTimeout(800);
  ok(!(await pg.getByTestId('scan-btn').count()), 'máy quầy dùng chuột: không hiện nút camera');
  await br.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
