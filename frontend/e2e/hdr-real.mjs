/* Người dùng 2026-11-20: điện thoại — đầu trang Hàng hoá các nút Sản phẩm, Thuộc tính dùng chung… chồng lên nhau; xem các màn khác.
   Mọi màn ở 360 / 320 (Chủ): trong đầu trang (header + hàng thẻ ngay dưới) không có nút / thẻ nào đè lên nhau, không lòi ra ngoài màn,
   chữ trong nút không bị cắt ngang. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const PAGES = ['#/', '#/bao-gia', '#/mua-hang', '#/hang-hoa', '#/hang-hoa/anh', '#/kho', '#/giao-nhan', '#/dich-vu', '#/doi-tac', '#/bao-cao', '#/so-quy', '#/so-chung-tu', '#/mau-in', '#/nhap-xuat', '#/du-lieu'];
const br = await chromium.launch(), errs = [];
for (const W of (process.env.HDR_W || '360,320').split(',').map(Number)) {
  const ctx = await br.newContext({ viewport: { width: W, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(300);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
  for (const h of PAGES) {
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(150); }
    await pg.evaluate((x) => { location.hash = x; }, h); await w(1500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(150); }
    const r = await pg.evaluate(() => {
      const hd = document.querySelector('header'); if (!hd) return { none: true };
      const zone = hd.getBoundingClientRect(), lim = zone.bottom + 110; /* đầu trang + hàng thẻ / lọc ngay dưới */
      const vis = (e) => { const s = getComputedStyle(e), b = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && b.width > 4 && b.height > 4 && b.top < lim && b.bottom > 0 && b.right > 0; }; /* ngăn menu đang đóng nằm ngoài mép trái: bỏ qua */
      /* phần thật sự thấy: cắt theo các khung cha có overflow (dải thẻ cuộn ngang) */
      const clip = (e) => { let r = e.getBoundingClientRect(), x = { l: r.left, t: r.top, r: r.right, b: r.bottom }; for (let p = e.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowX !== 'visible' || s.overflowY !== 'visible') { const q = p.getBoundingClientRect(); x = { l: Math.max(x.l, q.left), t: Math.max(x.t, q.top), r: Math.min(x.r, q.right), b: Math.min(x.b, q.bottom) }; } } return x; };
      const els = [...document.querySelectorAll('button, a.btn, [role=tab], input, select')].filter((e) => { if (!vis(e) || e.closest('[data-modal]') || e.closest('[role=listbox]') || e.closest('[data-testid=hgrid],[data-testid=grid]')) return false; const c = clip(e); return (c.r - c.l > 4 && c.b - c.t > 4) || e.getBoundingClientRect().left >= innerWidth - 4; });
      const nm = (e) => (e.getAttribute('aria-label') || e.innerText || e.id || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 28);
      const bad = [], out = [], cut = [];
      for (let i = 0; i < els.length; i++) {
        const a0 = clip(els[i]), a = { left: a0.l, right: a0.r, top: a0.t, bottom: a0.b }, full = els[i].getBoundingClientRect();
        let sc = els[i].parentElement; while (sc && !(sc.scrollWidth > sc.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(sc).overflowX))) sc = sc.parentElement;
        if (!sc && (full.right > innerWidth + 1 || full.left < -1)) out.push(nm(els[i]));
        if (sc && sc.clientWidth < 110) cut.push(nm(els[i]) + ' (dải cuộn bị bóp còn ' + sc.clientWidth + 'px)');
        if (els[i].matches('button, a.btn, [role=tab]') && !els[i].matches('.hit') && !els[i].querySelector('.hit') && els[i].scrollWidth > els[i].clientWidth + 2 && getComputedStyle(els[i]).textOverflow !== 'ellipsis') cut.push(nm(els[i]));
        for (let j = i + 1; j < els.length; j++) {
          if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
          const b0 = clip(els[j]), b = { left: b0.l, right: b0.r, top: b0.t, bottom: b0.b }, x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (x > 2 && y > 2) bad.push(nm(els[i]) + ' ⟂ ' + nm(els[j]));
        }
      }
      const wide = innerWidth > screen.width + 1 ? [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > screen.width + 1 && e.getBoundingClientRect().width > 0 && ![...e.children].some((c) => c.getBoundingClientRect().right > screen.width + 1)).slice(0, 3).map((e) => e.tagName + '.' + String(e.className).slice(0, 60)) : [];
      return { bad, out, cut, flat: innerWidth <= screen.width + 1 && document.documentElement.scrollWidth <= innerWidth + 1, wide, iw: innerWidth };
    });
    if (r.none) { console.log(`${W} ${h}: không có <header>`); continue; }
    const tag = h.replace(/\W+/g, '_') || 'pos';
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hdr-${W}${tag}.png`, clip: { x: 0, y: 0, width: W, height: 220 } }).catch(() => {});
    ok(!r.bad.length && !r.out.length && !r.cut.length && r.flat, `${W} ${h}: đầu trang không chồng / lòi / cắt chữ${r.bad.length ? ' · chồng: ' + r.bad.slice(0, 4).join(' | ') : ''}${r.out.length ? ' · lòi: ' + r.out.slice(0, 4).join(', ') : ''}${r.cut.length ? ' · cắt: ' + r.cut.slice(0, 4).join(', ') : ''}${r.flat ? '' : ` · trang rộng ${r.iw}px > màn (điện thoại thu nhỏ cả trang): ${r.wide.join(' | ')}`}`);
  }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
