/* NX-2 trên MÁY CHỦ THẬT ("đồng ý NX-2C1…C5", wireframe nhap-xuat-2.html · t115):
   tải mẫu chia trang → điền Cơ bản / Loại / Bổ sung → nhập (không qua Ghép cột, số dòng theo trang) · file khác mẫu → bước Ghép cột
   (dòng tiêu đề tự tìm, máy đoán, trùng → báo + con trỏ tới ô, ↑↓, Ctrl+Enter) → Kiểm tra → Sửa ghép cột → Nhập · file cùng tiêu đề lần sau: "Đã nhớ" ·
   hộp Nhập ở Hàng hoá cũng có bước Ghép cột · thanh 5 bước · 1440 + 390. Chạy qua e2e/real.sh */
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const dir = mkdtempSync(join(tmpdir(), 'nx2-')), here = dirname(fileURLToPath(import.meta.url));
const py = (...a) => { const r = spawnSync(process.env.PYTHON || 'python3', [join(here, 'nx2mk.py'), ...a], { env: process.env, encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); };
const prods = async () => Object.fromEntries((await call('GET', 'catalog')).products.map((p) => [p.code, p]));

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const S = String(W) + (Date.now() % 10000), ctx = await br.newContext({ viewport: { width: W, height: H }, acceptDownloads: true }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const txt = (s) => pg.locator(s).first().innerText().catch(() => '');
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const mi = () => pg.evaluate(() => document.activeElement?.dataset.mi);
  const hows = () => pg.locator('[data-testid=mp-how]').allInnerTexts();
  const sel = (i) => pg.locator(`#mp select[data-mi="${i}"]`);
  try {
    await pg.goto(BASE + '#/nhap-xuat'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('#t-dm');
    ok(await pg.locator('[role=tablist][aria-label="Các bước"] [role=tab]').count() === 5 && /Ghép cột/.test(await txt('#st-3')) && await pg.locator('#st-3').isDisabled(), `${W}: thanh 5 bước, Ghép cột khoá khi chưa có file`);
    ok(/chia 3 trang/.test(await pg.locator('[data-testid=nx2-pages]').textContent().catch(() => '')), /* nằm trong Hướng dẫn gập sẵn → đọc textContent */ `${W}: trang Nhập / xuất ghi file Danh mục chia 3 trang`);
    /* 1 · mẫu chia trang → điền → nhập (không cần ghép cột) */
    const [d] = await Promise.all([pg.waitForEvent('download'), pg.click('#t-dm')]);
    const tpl = join(dir, 'mau-' + S + '.xlsx'), filled = join(dir, 'dien-' + S + '.xlsx');
    await d.saveAs(tpl); py('fill', tpl, filled, S);
    await pg.click('#go2'); await w();
    await pg.setInputFiles('#file', filled); await pg.waitForSelector('[data-testid=sum]', { timeout: 60000 }); await w();
    ok(/không cần/.test(await txt('#st-3')) && await pg.locator('#st-3').isDisabled() && await pg.getAttribute('#st-4', 'aria-selected') === 'true', `${W}: file đúng mẫu → thẳng Kiểm tra, Ghép cột "không cần"`);
    await pg.click('#f-all'); await w();
    const at = await pg.locator('[data-testid=prev] tbody tr td:first-child').allInnerTexts();
    ok(at.includes('Cơ bản 4') && at.includes('Loại 5') && at.includes('Loại 6'), `${W}: số dòng ghi theo trang (Cơ bản 4 · Loại 5 …): ` + at.join(','));
    ok(/không có ở trang Cơ bản/.test(await txt('[data-testid=prev] tr[data-k=err]')), `${W}: dòng Loại có Mã SP không ở Cơ bản → lỗi rõ`);
    ok(await noH(), `${W}: bước Kiểm tra không tràn ngang`);
    const dupNew = async () => { if (await pg.locator('#b-dupnew').isVisible()) { await pg.click('#b-dupnew'); await w(); } };  // tên giống hàng của lượt trước → nghi trùng: chọn hàng mới
    await dupNew(); await pg.click('#go4'); await pg.waitForSelector('#b-go'); await pg.check('#o-ok'); await w(); await pg.click('#b-go'); await pg.waitForSelector('[data-testid=done]', { timeout: 60000 });
    let ps = await prods();
    ok(ps['NXA' + S]?.alias === 'keo nx ' + S && ps['NXA' + S]?.shelf === 'Kệ NX' && ps['NXA' + S]?.brand === 'Hãng NX' && ps['NXA' + S]?.stock === 40
      && JSON.stringify(ps['NXB' + S]?.variants?.price) === '{"21":3000,"27":4500}' && !ps['NXZ' + S], `${W}: ghi đúng: Cơ bản + Bổ sung (tên lóng, kệ) + Loại (2 loại), dòng lỗi bỏ`);
    const te = Object.values(ps).find((p) => p.name === 'Tê tạm NX2 ' + S);
    ok(te && !te.code.startsWith('_') && JSON.stringify(te.variants?.price) === '{"21":2000,"27":2500}', `${W}: mã tạm _t nối Cơ bản + Loại, máy cấp mã thật: ` + te?.code);
    /* 2 · file khác mẫu → Ghép cột */
    await pg.click('[data-testid=done] button:has-text("Nhập file khác")'); await w();
    const fx = join(dir, 'bang-gia-' + S + '.xlsx'); py('foreign', fx, S, '2');
    await pg.setInputFiles('#file', fx); await pg.waitForSelector('[data-testid=map]', { timeout: 60000 }); await w();
    ok(await pg.getAttribute('#st-3', 'aria-selected') === 'true' && await pg.locator('#st-3').isEnabled(), `${W}: file khác mẫu → bước 3 Ghép cột`);
    ok(await pg.locator('#mp-hr').inputValue() === '2' && await mi() === '0', `${W}: tự tìm dòng tiêu đề (dòng 3), con trỏ ở cột đầu`);
    const v = await pg.locator('#mp select').evaluateAll((s) => s.map((x) => x.value));
    ok(v.join() === ',code,name,u1,brand,base,cost,stock,', `${W}: máy đoán Mã hàng / Tên hàng hoá / ĐVT / Hãng / Đơn giá / Giá nhập / SL tồn; STT, Ghi chú bỏ qua: ` + v.join());
    await kb.press('ArrowDown'); await w(100);
    ok(await mi() === '1' && (await pg.locator('#mp select').evaluateAll((s) => s.map((x) => x.value))).join() === v.join(), `${W}: ↓ sang cột sau, không đổi lựa chọn`);
    await sel(8).selectOption('base'); await w();
    ok(/Giá lẻ đang ghép từ 2 cột: Đơn giá, Ghi chú/.test(await txt('#mp-msg')) && (await hows()).filter((x) => x === 'Trùng').length === 2, `${W}: ghép trùng → báo ngay, 2 dòng Trùng`);
    if (process.env.NX2_SHOT) { await pg.screenshot({ path: join(process.env.NX2_SHOT, 'map-' + W + '.png'), fullPage: true }); }
    await sel(1).focus(); await kb.press('Control+Enter'); await w();
    ok(await mi() === '8' && await pg.locator('[data-testid=map]').isVisible(), `${W}: còn lỗi: Ctrl+Enter đưa con trỏ tới ô trùng, chưa đi tiếp`);
    await sel(8).selectOption(''); await w();
    ok(await noH() && await pg.evaluate(() => [...document.querySelectorAll('#mp [role=row]')].every((r) => r.scrollWidth <= r.clientWidth + 1)), `${W}: bảng ghép cột không tràn`);
    if (W < 800) ok(await pg.evaluate(() => { const r = document.querySelector('#mp [role=row][data-i="2"]'), s = r.querySelector('select'); return s.getBoundingClientRect().width > r.getBoundingClientRect().width * 0.8; }), `${W}: điện thoại: mỗi cột một thẻ, ô chọn rộng hết thẻ`);
    await kb.press('Control+Enter'); await pg.waitForSelector('[data-testid=sum]', { timeout: 60000 }); await w();
    ok(/2 (mới|nghi trùng)|1 mới · 1 nghi trùng/.test(await txt('[data-testid=sum]')) && (await pg.locator('[data-testid=prev] tbody tr td:first-child').allInnerTexts()).join() === '4,5', `${W}: Kiểm tra theo cách ghép: 2 mới, số dòng = dòng Excel (4, 5)`);
    await pg.click('#ck-remap'); await w();
    ok(await pg.locator('[data-testid=map]').isVisible() && (await pg.locator('#mp select').evaluateAll((s) => s.map((x) => x.value)))[5] === 'base', `${W}: Sửa ghép cột → quay lại, giữ cách ghép`);
    await pg.click('#mp-go'); await pg.waitForSelector('[data-testid=sum]', { timeout: 60000 }); await dupNew();
    await pg.click('#go4'); await pg.waitForSelector('#b-go'); await kb.press('Control+Enter'); await pg.waitForSelector('[data-testid=done]', { timeout: 60000 });
    ps = await prods();
    ok(ps['NXF0' + S]?.base === 12000 && ps['NXF1' + S]?.costFix === 9000 && ps['NXF0' + S]?.brand === 'Hãng NX' && ps['NXF0' + S]?.units[0].n === 'cái', `${W}: nhập theo cách ghép: giá, vốn, thương hiệu, đơn vị`);
    /* 3 · cùng bộ tiêu đề lần sau: máy ghép theo lần trước · hộp Nhập ở Hàng hoá */
    const fx2 = join(dir, 'bang-gia2-' + S + '.xlsx'); py('foreign', fx2, S + 'b', '1');
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    if (!(await pg.locator('[data-testid=xl-btn]').first().isVisible())) { for (const b of ['#b-more', '#b-tools', '#b-lo']) if (await pg.locator(b).isVisible()) { await pg.click(b); await w(250); break; } }
    await pg.locator('[data-testid=xl-btn]:visible').first().click(); await w(300);
    await pg.click('[data-testid=xl-imp]'); await pg.waitForSelector('[data-testid=xl-impbox]'); await w();
    await pg.setInputFiles('[data-testid=xl-impbox] #file', fx2); await pg.waitForSelector('[data-testid=xl-impbox] [data-testid=map]', { timeout: 60000 }); await w();
    const hw = await hows();
    ok(hw.filter((x) => /^Đã nhớ/.test(x)).length === 7 && /đã ghép ngày/.test(await txt('#mp-info')), `${W}: hộp Nhập ở Hàng hoá: file cùng tiêu đề → "Đã nhớ" (7 cột) · ` + hw.join('|'));
    ok(/Ghép cột/.test(await txt('[data-testid=xl-impbox] [aria-label="Các bước"]')), `${W}: hộp Nhập có bước Ghép cột`);
    await pg.click('#mp-go'); await pg.waitForSelector('[data-testid=xl-impbox] [data-testid=sum]', { timeout: 60000 });
    ok(/1 dòng/.test(await txt('[data-testid=xl-impbox] [data-testid=sum]')), `${W}: hộp Nhập: Tiếp → Kiểm tra (1 dòng) · ` + await txt('[data-testid=xl-impbox] [data-testid=sum]'));
    ok(await noH(), `${W}: không tràn ngang`);
  } catch (e) { ok(false, `${W}: lỗi: ` + e.message.split('\n').slice(0, 6).join(' / ')); await pg.screenshot({ path: join(dir, 'loi-' + W + '.png') }).catch(() => {}); console.log('ảnh lỗi: ' + join(dir, 'loi-' + W + '.png')); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `nx2-real: ${fail} FAIL` : 'nx2-real: ALL PASS');
process.exit(fail ? 1 : 0);
