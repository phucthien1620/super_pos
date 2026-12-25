/* NX-3 trên MÁY CHỦ THẬT ("đồng ý NX-3" 2026-11-16): Hàng hoá › Excel ▾ › Xuất → Kiểu file "Một trang, mỗi loại một dòng":
   xem trước một trang (Mã số · Mã SP · Tên hàng · Mã SP chung …, mỗi loại một dòng) → tải file → nhập lại ở Nhập / xuất: không lỗi, không thêm hàng mới
   · lựa chọn nhớ theo máy · 390 / 320 không tràn ngang. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const dir = mkdtempSync(join(tmpdir(), 'nx3-')), br = await chromium.launch(), errs = [];
async function login(W, H) {
  const ctx = await br.newContext({ viewport: { width: W, height: H }, acceptDownloads: true }), pg = await ctx.newPage();
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await pg.keyboard.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200);
  while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); }
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForTimeout(900);
  return { pg, ctx, w: (t = 400) => pg.waitForTimeout(t), noH: () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) };
}
const openExp = async (pg, w) => { if (!(await pg.locator('#xl-b-dm').isVisible())) { await pg.click(await pg.locator('#b-more').isVisible() ? '#b-more' : '#b-tools'); await w(); } /* điện thoại: Excel nằm trong ⋯ */ await pg.click('#xl-b-dm'); await w(); await pg.click('[data-testid=xl-all]'); await pg.waitForSelector('[data-testid=xl-cnt]'); await w(500); };

{ /* 1440: xuất một trang → nhập lại */
  const { pg, w } = await login(1440, 900);
  try {
    await openExp(pg, w);
    ok(await pg.getAttribute('#xl-flat-0', 'aria-checked') === 'true', 'mặc định: Như mẫu nhập (3 trang)');
    await pg.click('#xl-flat-1'); await pg.waitForFunction(() => /Mỗi loại một dòng/.test(document.querySelector('[data-testid=xl-tab]')?.textContent ?? ''), null, { timeout: 10000 }).catch(() => {});
    await pg.keyboard.press('Escape'); await w(); /* xem trước chỉ 6 dòng đầu: lọc Ống PVC (bộ khác có thể đã thêm nhiều hàng) */
    await pg.fill('#q', 'Bình Minh'); await w(600); await pg.click('#xl-b-dm'); await w(); await pg.click('[data-testid=xl-filt]'); await pg.waitForSelector('[data-testid=xl-cnt]'); await w(800);
    const tabs = await pg.locator('[data-testid=xl-tab]').allTextContents();
    const head = await pg.locator('[data-testid=xl-pv] thead th').allTextContents();
    ok(/Mỗi loại một dòng/.test(tabs[0]) && !tabs.some((t) => /Cơ bản|Bổ sung/.test(t)), 'Một trang: trang tính "Mỗi loại một dòng" (không còn Cơ bản / Loại / Bổ sung) · ' + tabs.join(' | '));
    ok(head.slice(0, 5).join('|') === 'Mã số|Mã SP|Tên hàng|Mã SP chung|Tên hàng gốc', 'cột đầu: Mã số · Mã SP · Tên hàng · Mã SP chung · Tên hàng gốc');
    const body = await pg.locator('[data-testid=xl-pv] tbody').innerText();
    ok(/PVC-BM-21/.test(body) && /Ống PVC Bình Minh Ø?21/.test(body), 'hàng nhiều loại: mỗi loại một dòng có Mã SP riêng + tên đầy đủ (Ống PVC … 21)');
    const [d] = await Promise.all([pg.waitForEvent('download'), pg.click('#xl-go')]);
    const f = join(dir, 'mot-trang.xlsx'); await d.saveAs(f); await w(500);
    /* nhớ lựa chọn */
    await pg.fill('#q', ''); await w(400);
    await openExp(pg, w);
    ok(await pg.getAttribute('#xl-flat-1', 'aria-checked') === 'true', 'mở lại hộp Xuất: vẫn chọn "Một trang" (nhớ theo máy)');
    await pg.keyboard.press('Escape'); await w();
    /* nhập lại ở Nhập / xuất */
    await pg.evaluate(() => { location.hash = '#/nhap-xuat'; }); await pg.waitForSelector('#t-dm'); await w();
    await pg.click('#go2'); await w(); await pg.setInputFiles('#file', f);
    await pg.waitForSelector('[data-testid=sum], #mp-go', { timeout: 60000 }); await w(600);
    ok(!(await pg.locator('#mp-go').count()), 'file một trang: máy nhận ra, không phải Ghép cột');
    const sum = (await pg.getByTestId('sum').innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(!/\b[1-9]\d* (mới|lỗi)/.test(sum), `nhập lại file vừa xuất: không hàng mới, không lỗi — ${sum.slice(0, 120)}`);
  } catch (e) { ok(false, '1440: lỗi ' + e.message.split('\n')[0]); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + '/nx3-1440-err.png', fullPage: true }).catch(() => {}); }
}

for (const [W, H] of [[390, 844], [320, 640]]) {
  const { pg, w, noH } = await login(W, H);
  try {
    await openExp(pg, w);
    await pg.click('#xl-flat-1'); await w(800);
    ok(await noH() && await pg.locator('[data-testid=xl-flatnote]').isVisible(), `${W}: hộp Xuất có Kiểu file, không tràn ngang`);
    await pg.locator('#xl-flat-0').focus(); await pg.keyboard.press('Tab'); await w(200); /* đi bằng bàn phím */
    ok(await pg.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a); return a.id === 'xl-flat-1' && a.matches(':focus-visible') && (s.outlineStyle !== 'none' || s.boxShadow !== 'none'); }), `${W}: Tab tới nút Kiểu file, có viền focus`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/nx3-${W}.png` }).catch(() => {});
  } catch (e) { ok(false, `${W}: lỗi ` + e.message.split('\n')[0].slice(0, 200)); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/nx3-${W}-err.png` }).catch(() => {}); }
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
