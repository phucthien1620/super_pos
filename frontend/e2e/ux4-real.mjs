/* UX-4 ("tiếp UX-4" 2026-11-18): máy cảm ứng (pointer: coarse) — mọi thứ bấm được trên các màn chính cao / rộng ≥ 44px
   (vùng chạm; chữ trong dòng văn bản được trừ) · không tràn ngang · 390 / 320. In danh sách vi phạm (AUDIT=1 in hết). */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
const PAGES = ['#/', '#/hang-hoa', '#/mua-hang', '#/bao-gia', '#/doi-tac', '#/giao-nhan', '#/dich-vu', '#/kho', '#/so-quy', '#/bao-cao', '#/du-lieu'];
const MIN = 44;
for (const [W, H] of [[390, 844], [320, 640]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w();
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1000);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    ok(await pg.evaluate(() => matchMedia('(pointer: coarse)').matches), `${W}: máy cảm ứng (pointer: coarse)`);
    for (const h of PAGES) {
      await pg.evaluate((x) => { location.hash = x; }, h); await w(1200);
      const bad = await pg.evaluate((M) => {
        const out = [];
        for (const el of document.querySelectorAll('button, a[href], [role=button], [role=tab], [role=option], [role=radio], [role=checkbox], [role=switch], input:not([type=hidden]), select, summary, label:has(> input[type=checkbox]), label:has(> input[type=radio])')) {
          const r = el.getBoundingClientRect(), s = getComputedStyle(el);
          if (!r.width || !r.height || s.visibility === 'hidden' || r.bottom < 0 || r.top > innerHeight || el.closest('[aria-hidden=true], [inert]')) continue;
          if ((el.matches('input[type=checkbox], input[type=radio]') && el.closest('label')) || el.disabled) continue; /* ô tích trong nhãn: nhãn là vùng chạm */
          if (s.display === 'inline' && el.closest('p, li, td')?.textContent.trim().length > (el.textContent ?? '').trim().length + 20) continue; /* liên kết trong câu chữ */
          const af = getComputedStyle(el, '::after'), lb = el.matches('input, select') ? el.closest('label')?.getBoundingClientRect() : null; /* vùng chạm vô hình (.hit) · ô nhập trong khung nhãn */
          const ew = Math.max(r.width, af.content !== 'none' && af.position === 'absolute' ? parseFloat(af.width) || 0 : 0, lb?.width ?? 0);
          const eh = Math.max(r.height, af.content !== 'none' && af.position === 'absolute' ? parseFloat(af.height) || 0 : 0, lb?.height ?? 0);
          if (eh < M - 0.5 || ew < M - 0.5) out.push(`${Math.round(r.width)}×${Math.round(r.height)} ${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 4).join('.') : ''} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}"`);
        }
        return out;
      }, MIN);
      if (h === '#/' || h === '#/hang-hoa') await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/ux4-${W}${h.replace(/[#/]/g, '') || '-pos'}.png` }).catch(() => {});
      const noH = await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
      ok(!bad.length && noH, `${W} ${h}: ${bad.length} chỗ chạm < ${MIN}px${noH ? '' : ' · TRÀN NGANG'}${bad.length ? ' — ' + bad.slice(0, process.env.AUDIT ? 99 : 6).join(' | ') : ''}`);
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
