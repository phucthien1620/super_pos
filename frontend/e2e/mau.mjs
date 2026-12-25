/* Màu sắc giao diện ("đồng ý MS-1…MS-4", wireframe mau-sac.html), dữ liệu giả, 1440 · 390, sáng + tối:
   đo tương phản thật mọi nút / nhãn / chip, tab, công tắc đang chọn / khung báo trên POS, Hàng hoá (+ hồ sơ, Gợi ý), Nhập hàng, Sổ quỹ ≥ 4,5:1 (chữ lớn 3:1);
   nút chính có màu xanh; công tắc đang chọn nền xanh nhạt (không xanh đặc); bản in (Mẫu in) không có màu. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
const audit = () => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (s) => { const m = /rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)/.exec(s); if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 255 : Math.round(+m[4] * 255)]; cv.clearRect(0, 0, 1, 1); cv.fillStyle = 'rgba(0,0,0,0)'; cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; }; /* color(srgb …) / oklab của color-mix: đọc qua canvas */
  const L = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  /* nền thật: trộn các lớp nền trong suốt (bg-primary/10…) với nền bên dưới cho tới lớp đặc */
  const bgOf = (el) => { const ls = []; for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3]) { ls.push(c); if (c[3] === 255) break; } }
    let o = ls.length && ls[ls.length - 1][3] === 255 ? ls.pop().slice(0, 3) : rgb(getComputedStyle(document.body).backgroundColor).slice(0, 3);
    while (ls.length) { const c = ls.pop(), a = c[3] / 255; o = o.map((v, i) => c[i] * a + v * (1 - a)); }
    return o; };
  const faded = (el) => { for (let e = el; e; e = e.parentElement) if (+getComputedStyle(e).opacity < 1) return true; return false; };
  const out = [];
  for (const el of document.querySelectorAll('.btn:not([disabled]), .tag, [aria-pressed=true], [aria-selected=true], [aria-checked=true], .alert, [role=tab]')) {
    const r0 = el.getBoundingClientRect(), tx = (el.innerText || '').trim();
    if (!r0.width || !r0.height || !tx || faded(el) || el.closest('.prt')) continue;
    const st = getComputedStyle(el), big = parseFloat(st.fontSize) >= 18.66 && +st.fontWeight >= 700 || parseFloat(st.fontSize) >= 24;
    const a = L(rgb(st.color)), b = L(bgOf(el)), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (r < (big ? 3 : 4.5)) out.push(`"${tx.slice(0, 22).replace(/\s+/g, ' ')}" ${r.toFixed(2)}`);
  }
  return [...new Set(out)].slice(0, 12);
};
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const w = (t = 400) => pg.waitForTimeout(t), kb = pg.keyboard, ev = (f, a) => pg.evaluate(f, a);
  const esc = async () => { for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(200); } };
  try {
    await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
    for (const mode of ['light', 'dark']) {
      await ev((m) => { localStorage.setItem('spos.theme', m); location.hash = '#/'; }, mode); await w(300); await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(300); /* cài đặt của phần mềm (TopBar đặt data-theme theo đó) */
      const scr = async (name, go) => { await go(); await w(500); const bad = await ev(audit); ok(!bad.length, `${mode} · ${name}: chữ ≥ 4,5:1 ${bad.join(' | ')}`); };
      await scr('POS', async () => { await ev(() => { location.hash = '#/'; }); await w(600); await pg.locator('[data-pid]').first().click(); });
      {
        const pri = await ev(() => getComputedStyle([...document.querySelectorAll('.btn.pri')].find((b) => b.offsetParent && !b.matches('[aria-pressed=true],[aria-selected=true]'))).backgroundColor);
        ok(pri === (mode === 'light' ? 'rgb(37, 99, 235)' : 'rgb(96, 165, 250)'), `${mode} · nút chính màu xanh (${mode === 'light' ? '#2563EB' : '#60A5FA'}) · ` + pri);
      }
      await scr('POS · thanh toán', async () => { await kb.press('F9'); await w(600); });
      await esc();
      await scr('Hàng hoá', async () => { await ev(() => { location.hash = '#/hang-hoa'; }); await w(800); });
      await pg.click('#b-more'); await w(200);
      const seg = await ev(() => { const b = document.querySelector('#dens [aria-pressed=true]'); return b && getComputedStyle(b).backgroundColor; });
      ok(seg === (mode === 'light' ? 'rgb(239, 246, 255)' : 'rgb(23, 37, 84)'), `${mode} · công tắc đang chọn (Mật độ bảng) nền xanh nhạt, không xanh đặc · ${seg}`);
      await pg.click('#b-more'); await w(150);
      const tab = await ev(() => { const b = [...document.querySelectorAll('[data-testid=sp-st] button[aria-pressed=true]')][0]; return b && [getComputedStyle(b).borderBottomColor, getComputedStyle(b).color]; });
      ok(tab && tab[0] === (mode === 'light' ? 'rgb(37, 99, 235)' : 'rgb(96, 165, 250)'), `${mode} · lọc trạng thái đang chọn gạch xanh · ${tab}`);
      await scr('Hàng hoá · Gợi ý sắp xếp', async () => { await (async () => { if (!(await pg.locator('#b-sug').isVisible())) await pg.click('#b-more'); await pg.click('#b-sug'); })(); });
      await (async () => { if (!(await pg.locator('#b-sug').isVisible())) await pg.click('#b-more'); await pg.click('#b-sug'); })(); await w(200);
      await scr('Hàng hoá · hồ sơ', async () => { await ev(() => document.activeElement?.blur()); await kb.press('Alt+a'); });
      await kb.press('Escape'); await w(400); await esc();
      await scr('Nhập hàng', async () => { await ev(() => { location.hash = '#/mua-hang'; }); await w(600); await ev(() => document.activeElement?.blur()); await kb.press('n'); });
      await esc();
      await scr('Sổ quỹ', async () => { await ev(() => { location.hash = '#/so-quy'; }); });
      await ev(() => { location.hash = '#/mau-in'; }); await w(800);
      const col = await ev(() => { const cv = document.createElement('canvas').getContext('2d'); const sat = (s) => { cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); const [r, g, b, a] = cv.getImageData(0, 0, 1, 1).data; return a ? Math.max(r, g, b) - Math.min(r, g, b) : 0; };
        const ps = document.querySelectorAll('.prt, .prt *'); let m = 0; for (const e of ps) { const s = getComputedStyle(e); m = Math.max(m, sat(s.color), sat(s.backgroundColor), sat(s.borderTopColor)); } return [ps.length, m]; });
      ok(col[0] > 0 && col[1] <= 10, `${mode} · bản in (Mẫu in, ${col[0]} phần tử) không có màu (độ lệch màu ${col[1]})`);
    }
    ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  } catch (e) { ok(false, 'lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + `/mau-${W}.png` }).catch(() => {}); }
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
