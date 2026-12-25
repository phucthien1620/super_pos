/* Dòng hàng ("đồng ý DH-1…DH-4", wireframe dong-hang.html), dữ liệu giả, 1440 · 390:
   danh sách dòng + ô tìm (/ ↑↓ Enter) · chi tiết: tiêu đề + Đổi tên · Alt+A dòng mới → gợi ý theo tên dòng · thêm (Enter) → gợi ý cùng tên bỏ hãng
   · trùng hãng chỉ cảnh báo · khác thuộc tính không thêm được · đang ở dòng khác = chuyển · Bỏ khỏi dòng · điện thoại danh sách → chi tiết ‹ quay lại. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const w = (t = 300) => pg.waitForTimeout(t), kb = pg.keyboard, ev = (f, a) => pg.evaluate(f, a), txt = (s) => pg.locator(s).first().innerText(), vis = (s) => pg.locator(s).first().isVisible();
  const line = (id) => ev((i) => window.__spos.products.find((p) => p.id === i)?.line ?? '', id);
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const blur = () => ev(() => document.activeElement?.blur());
  try {
    await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
    await ev(() => { const ps = window.__spos.products, b = ps.find((p) => p.id === 'co-bm');
      const mk = (id, name, brand, attrs) => { const x = JSON.parse(JSON.stringify(b)); Object.assign(x, { id, code: id.toUpperCase(), name, brand, line: undefined, barcode: '', bars: [] }); if (attrs) x.variants = { attrs, price: { '25-20': 7000 }, stock: { '25-20': 3 } }; ps.push(x); };
      mk('pp1', 'Co PPR Bình Minh', 'Bình Minh'); mk('pp2', 'Co PPR Stoman', 'Stoman'); mk('pp3', 'Co PPR Bình Minh loại dày', 'Bình Minh');
      mk('pg1', 'Co giảm PPR Bình Minh', 'Bình Minh', [{ key: 'lon', label: 'Ø lớn', values: ['25'] }, { key: 'nho', label: 'Ø nhỏ', values: ['20'] }]); });
    await ev(() => { location.hash = '#/hang-hoa'; }); await w(800); await blur(); await kb.press('Alt+3'); await w(500);
    if (W > 1000) ok(await vis('#ln-list') && await vis('#ln-title'), 'Alt+3 Dòng hàng: 2 cột (danh sách + chi tiết)');
    else ok(await vis('#ln-list') && !(await vis('[data-testid=ln-det]')), 'điện thoại: mở tab chỉ thấy danh sách dòng');
    ok(/Co PVC\s+2 hàng/.test(await txt('[data-line="Co PVC"]')), 'danh sách dòng: tên · số hàng · hãng');
    await blur(); await kb.press('/'); await w(); await kb.type('noi pvc'); await w();
    ok((await pg.locator('#ln-list [data-line]').count()) === 1 && /Nối PVC/.test(await txt('#ln-list')), '/ → ô Tìm dòng hàng; gõ "noi pvc" (không dấu) lọc còn Nối PVC');
    await kb.press('Enter'); await w();
    ok((await txt('#ln-title')) === 'Nối PVC' && await vis('#ln-renb'), 'Enter → chi tiết Nối PVC: tên là tiêu đề + nút Đổi tên');
    if (W < 1000) { ok(!(await vis('#ln-list')) && await vis('#ln-back'), 'điện thoại: chi tiết thay danh sách'); await pg.click('#ln-back'); await w(); ok(await vis('#ln-list'), '‹ Dòng hàng → về danh sách'); }
    /* dòng mới + gợi ý */
    await blur(); await kb.press('Alt+a'); await w(300); await pg.fill('#nl-n', 'Co PPR'); await kb.press('Enter'); await w(500);
    const dd = await txt('#ln-dd');
    ok((await txt('#ln-title')) === 'Co PPR' && await ev(() => document.activeElement?.id === 'ln-add') && /Gợi ý/.test(dd) && (await pg.locator('#ln-dd [data-cand]').count()) === 3,
      'Alt+A dòng mới "Co PPR" → chi tiết, con trỏ ở ô thêm, dòng trống gợi ý theo tên (3 hàng Co PPR)');
    await kb.press('Enter'); await w();
    ok((await line('pp1')) === 'Co PPR' && /Đã thêm Co PPR Bình Minh vào Co PPR/.test(await toast()), 'Enter → thêm Co PPR Bình Minh');
    ok((await pg.locator('#ln-dd [data-cand]').count()) === 1 && (await pg.locator('#ln-dd [data-cand=pp2]').count()) === 1, 'gợi ý sau đó: cùng tên bỏ hãng → Co PPR Stoman (không gợi ý "loại dày")');
    await pg.locator('#ln-add').press('Enter'); await w();
    ok((await line('pp2')) === 'Co PPR' && (await pg.locator('[data-testid=l-cov] tbody tr').count()) === 2, 'Enter → thêm Co PPR Stoman, bảng so 2 hãng');
    await pg.fill('#ln-add', 'dày'); await w();
    ok(/⚠ dòng đã có hãng Bình Minh/.test(await txt('#ln-dd [data-cand=pp3]')) && (await pg.locator('#ln-dd [data-cand=pp3]').getAttribute('aria-disabled')) === 'false', 'trùng hãng: chỉ cảnh báo "dòng đã có hãng Bình Minh", vẫn thêm được');
    await pg.fill('#ln-add', 'giảm'); await w();
    ok(/không thêm được: khác thuộc tính \(Ø lớn × Ø nhỏ\)/.test(await txt('#ln-dd [data-cand=pg1]')) && (await pg.locator('#ln-dd [data-cand=pg1]').getAttribute('aria-disabled')) === 'true', 'khác thuộc tính: mờ + lý do, không thêm được');
    await pg.locator('#ln-add').press('Enter'); await w();
    ok(!(await line('pg1')) && /Không thêm được/.test(await toast()), 'Enter trên hàng khác thuộc tính → báo, không thêm');
    await pg.fill('#ln-add', 'ống pvc hoa'); await w();
    ok((await pg.locator('#ln-dd [data-cand=ong-hs]').getAttribute('aria-disabled')) === 'true', 'Ø × Độ dày không thêm vào dòng chỉ có Ø (trước đây lọt: chỉ so phần đầu thuộc tính)');
    await pg.fill('#ln-add', 'co pvc stoman'); await w();
    ok(/đang ở dòng Co PVC \(thêm = chuyển\)/.test(await txt('#ln-dd')), 'hàng đang ở dòng khác: "đang ở dòng Co PVC (thêm = chuyển)"');
    await pg.locator('#ln-add').press('Enter'); await w();
    ok((await line('co-st')) === 'Co PPR' && /chuyển từ Co PVC/.test(await toast()), 'Enter → chuyển sang dòng Co PPR');
    await pg.locator('[data-testid=l-cov] tr[data-p=co-st] button', { hasText: 'Bỏ khỏi dòng' }).click(); await w();
    ok(!(await line('co-st')) && (await pg.locator('[data-testid=l-cov] tbody tr').count()) === 2, 'Bỏ khỏi dòng');
    /* đổi tên */
    await pg.click('#ln-renb'); await w(); await kb.press('Control+a'); await kb.type('Co PPR (20–32)'); await kb.press('Enter'); await w();
    ok((await txt('#ln-title')) === 'Co PPR (20–32)' && (await line('pp1')) === 'Co PPR (20–32)' && (await line('pp2')) === 'Co PPR (20–32)', 'Đổi tên → tiêu đề + mọi hàng trong dòng theo tên mới');
    ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  } catch (e) { ok(false, 'lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + `/dong-${W}.png` }).catch(() => {}); }
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
