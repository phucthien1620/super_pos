/* TOIUU-1 đi qua mọi màn trên MÁY CHỦ THẬT, 1280 / 390 / 320: không tràn ngang, không emoji làm biểu tượng, tab gạch chân chung một kiểu (cao ≥ 44px khi chạm),
   không lỗi JS · Hệ thống: rời trang khi chưa lưu hỏi bằng hộp của app · Bán hàng: đổi nhãn bill bằng ô hỏi của app. SHOT=… chụp từng màn. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const R = [['pos', '#/'], ['bg', '#/bao-gia'], ['mh', '#/mua-hang'], ['need', '#/mua-hang?need=1'], ['gn', '#/giao-nhan'], ['dv', '#/dich-vu'], ['kho', '#/kho'], ['dt', '#/doi-tac'], ['sq', '#/so-quy'], ['sct', '#/so-chung-tu'], ['bc', '#/bao-cao'],
  ['cd', '#/cai-dat'], ['mi', '#/mau-in'], ['nx', '#/nhap-xuat'], ['dl', '#/du-lieu'], ['hh', '#/hang-hoa']];
const br = await chromium.launch(), errs = [], nat = [];
for (const W of [1280, 390, 320]) {
  const ph = W <= 760, ctx = await br.newContext({ viewport: { width: W, height: ph ? 760 : 860 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => { nat.push(W + ': ' + d.message()); void d.accept(); });
  const esc = async () => { for (let i = 0; i < 5 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/tu-${W}-${n}.png` }).catch(() => {}) : null);
  let s = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    for (const [n, h] of R) {
      s = n; await pg.evaluate((x) => { location.hash = x; }, h); await w(1500); await esc();
      const r = await pg.evaluate(() => {
        const vis = (e) => e.offsetParent && e.getBoundingClientRect().width > 0;
        return { x: document.documentElement.scrollWidth <= innerWidth + 1, hd: [...document.querySelectorAll('header')].filter(vis).filter((e) => e.scrollWidth > e.clientWidth + 1).length,
          emo: (document.body.innerText.match(/[\u{1F300}-\u{1FAFF}]/gu) ?? []).join(''),
          tabs: [...document.querySelectorAll('header [role=tab]')].filter(vis).map((e) => [e.className.includes('border-b-2'), Math.round(Math.max(e.getBoundingClientRect().height, parseFloat(getComputedStyle(e, '::after').height) || 0))]) };
      });
      ok(r.x && !r.hd, `${W} ${n}: không tràn ngang`); if (r.emo) ok(false, `${W} ${n}: còn emoji ${r.emo}`);
      if (r.tabs.length && n !== 'pos') ok(r.tabs.every((t) => t[0] && (!ph || t[1] >= 43)), `${W} ${n}: tab gạch chân${ph ? ', chạm ≥ 44px' : ''} ${JSON.stringify(r.tabs)}`);
      if (n === 'need') ok(/Cần mua/.test(await pg.locator('[role=tab][aria-selected=true]').filter({ visible: true }).first().getAttribute('aria-label') ?? ''), `${W}: đang ở Mua hàng, ?need=1 vẫn mở tab Cần mua`);
      if (n === 'sq' && ph) {
        const f = pg.getByTestId('sq-flts'); ok(!(await f.isVisible()) && await pg.getByTestId('sq-now').isVisible(), `${W}: Sổ quỹ gập bộ lọc, ghi đang xem kỳ nào`);
        await pg.click('#sq-flt'); ok(await f.isVisible(), `${W}: bấm Lọc mở đủ bộ lọc`); await pg.click('#sq-flt');
      }
      if (ph) { const al = await pg.evaluate(() => [...document.querySelectorAll('button')].filter((e) => e.offsetParent && /Alt\+|Ctrl\+/.test(e.innerText)).map((e) => e.innerText).join(' | ')); ok(!al, `${W} ${n}: nút không còn chữ phím tắt ${al}`); }
      await shot(n);
    }
    if (!ph) {
      s = 'nhãn bill'; await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
      const tab = pg.locator('[role=tab]', { hasText: /^B\d/ }).first();
      if (await tab.count()) { await tab.dblclick(); await w(300); await pg.getByTestId('sure-i').fill('áo xanh'); await kb.press('Enter'); await w(400);
        ok(/áo xanh/.test(await tab.innerText()), `${W}: nhấp đúp bill → đặt nhãn bằng ô hỏi của app`); }
      else console.log('  (không thấy tab bill để thử nhãn)');
    }
  } catch (e) { ok(false, `${W} ${s}: lỗi ${e.message.split('\n').slice(0, 3).join(' ')}`); await shot('loi'); }
  await ctx.close();
}
ok(!nat.length, 'không còn hộp hỏi của trình duyệt ' + nat.join(' | '));
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `toiuu-real: ${fail} FAIL` : 'toiuu-real: ALL PASS');
process.exit(fail ? 1 : 0);
