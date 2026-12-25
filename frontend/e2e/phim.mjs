/* PK Nút khách hỏi + bảng phím tắt ("đồng ý PK-1…PK-5", wireframe khach-hoi.html mục 1 + bảng phím tắt), dữ liệu giả, 1440 · 390:
   quét mọi màn / hộp: không có 2 nút cùng phím Alt trong hộp trên cùng (không hộp: cả trang), phím riêng của màn (useHardKeys) không trùng nút đang hiện
   · POS tìm có kết quả: "Ghi khách hỏi · Alt+C" (chữ gõ điền sẵn), Alt+H vẫn là Hàng khách từng mua, Ctrl+K "khach hoi"
   · bảng phím tắt: nút "Phím tắt ?" / ☰ / "?" trong hộp, 3 nhóm, tìm không dấu, Enter làm luôn. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
/* trong trang: nút data-k đang hiện của hộp trên cùng (không hộp: cả trang) → trùng */
const DUP = () => {
  const m = document.querySelectorAll('[data-modal]'), sc = m.length ? m[m.length - 1] : document, vis = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const bs = [...sc.querySelectorAll('[data-k]')].filter((b) => vis(b) && !b.disabled && !(b.dataset.testid === 'line')), by = {};
  for (const b of bs) (by[b.dataset.k] ??= []).push((b.textContent || b.title || '').trim().slice(0, 30));
  const hard = window.__sposKeys?.().hard ?? [];
  return [...Object.entries(by).filter(([, v]) => v.length > 1).map(([k, v]) => `Alt+${k}: ${v.join(' | ')}`),
    ...(m.length ? [] : hard.filter((k) => bs.some((b) => b.dataset.k === k && !b.hasAttribute('data-hard'))).map((k) => `phím riêng Alt+${k} trùng nút ${by[k][0]}`))];
};
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.dismiss());
  const w = (t = 300) => pg.waitForTimeout(t), kb = pg.keyboard, ev = (f, a) => pg.evaluate(f, a);
  const esc = async () => { for (let i = 0; i < 4 && (await pg.locator('[data-modal]').count()); i++) { await kb.press('Escape'); await w(200); } };
  const blur = () => ev(() => document.activeElement?.blur());
  const bad = [];
  const scan = async (name) => { const d = await ev(DUP); if (d.length) bad.push(name + ' → ' + d.join(' ; ')); return d.length; };
  try {
    await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]'); await w();
    /* ---- quét POS ---- */
    await scan('POS trống');
    await pg.fill('#q', 'ong'); await w(); await scan('POS tìm có kết quả');
    await pg.fill('#q', 'zzzz khong co'); await w(); await scan('POS tìm không ra');
    await pg.fill('#q', ''); await w();
    for (const k of ['o', 't', 'd', 'q', 'n', 'j', 'w', 'b', 'k']) { await blur(); await kb.press('Alt+' + k); await w(500); await scan('POS hộp Alt+' + k.toUpperCase()); await esc(); }
    await pg.locator('[data-pid=ong]').first().click(); await w(400); await scan('POS hộp chọn loại'); await esc();
    await pg.locator('[data-pid=keo]').first().click(); await w(200);
    await blur(); await kb.press('F4'); await w(400); await scan('POS hộp khách');
    await pg.locator('[data-modal] [role=option]').first().click().catch(() => {}); await w(500); await esc();
    await scan('POS có khách + giỏ');
    await blur(); await kb.press('F9'); await w(500); await scan('POS thanh toán'); await esc();
    /* ---- các màn khác ---- */
    for (const h of ['#/hang-hoa', '#/mua-hang', '#/kho', '#/bao-gia', '#/so-chung-tu', '#/so-quy', '#/nhap-xuat', '#/du-lieu', '#/mau-in', '#/soan-don']) {
      await ev((x) => { location.hash = x; }, h); await w(900); await esc(); await scan(h);
      if (h === '#/hang-hoa') {
        for (const t of ['2', '3', '4', '5', '1']) { await blur(); await kb.press('Alt+' + t); await w(400); await scan(h + ' tab ' + t); }
        await pg.locator('#sp-t tr[data-id] input[data-f=name]').first().focus(); await kb.press('Alt+e'); await w(800); await scan(h + ' hồ sơ'); await kb.press('Escape'); await w(500);
      }
      if (h === '#/mua-hang') for (const t of await pg.locator('[role=tab]').all()) { await t.click().catch(() => {}); await w(400); await scan(h + ' tab ' + (await t.innerText().catch(() => '')).slice(0, 20)); }
    }
    ok(!bad.length, 'quét mọi màn / hộp: không có phím Alt trùng ' + (bad.length ? bad.join(' || ') : ''));
    /* ---- PK-1 ---- */
    await ev(() => { location.hash = '#/'; }); await w(900); await esc();
    await pg.fill('#q', 'ong'); await w(400);
    ok(await pg.locator('#p-ask2').isVisible() && /Alt\+C/.test(await pg.locator('#p-ask2').innerText()), 'tìm có kết quả: nút "Không có món khách cần? Ghi khách hỏi «ong» · Alt+C"');
    await blur(); await kb.press('Alt+c'); await w(400);
    ok((await pg.inputValue('#ak-name')) === 'ong', 'Alt+C khi có kết quả → hộp khách hỏi, tên = chữ gõ');
    await esc();
    await pg.fill('#q', 'zzz khong co'); await w(400);
    ok(/Alt\+C/.test(await pg.locator('#p-ask').innerText()), 'tìm không ra: nút to "Ghi khách hỏi «…» · Alt+C"');
    await blur(); await kb.press('Alt+c'); await w(400);
    ok((await pg.inputValue('#ak-name')) === 'zzz khong co', 'Alt+C khi không ra → hộp, tên điền sẵn');
    await esc(); await pg.fill('#q', 'ong'); await w(300);
    await blur(); await kb.press('Alt+h'); await w(400);
    ok(!(await pg.locator('#ak-name').count()), 'Alt+H không mở hộp khách hỏi (vẫn là Hàng khách từng mua)');
    await esc(); await pg.fill('#q', 'ong'); await w(300);
    await kb.press('Control+k'); await w(300); await kb.type('khach hoi'); await w(200); await kb.press('Enter'); await w(500);
    ok((await pg.inputValue('#ak-name').catch(() => '')) === 'ong', 'Ctrl+K "khach hoi" → hộp khách hỏi (chữ ô tìm điền sẵn)');
    await esc(); await pg.fill('#q', ''); await w(200);
    /* ---- PK-3 ---- */
    if (W >= 640) { await pg.click('#keys-btn'); } else { await pg.locator('[aria-label="Mở menu chức năng"]').first().click(); await w(300); await pg.click('#dr-keys'); }
    await w(500);
    const hs = await ev(() => [...document.querySelectorAll('[data-testid=keys] h3')].map((h) => h.textContent));
    ok(hs[0] === 'Phím F' && hs.includes('Trên màn đang mở') && hs.at(-1) === 'Dùng chung mọi nghiệp vụ', (W >= 640 ? 'nút "Phím tắt ?"' : '☰ › Phím tắt') + ' → bảng chia nhóm, Phím F đầu (POS-19) ' + hs.join('|'));
    ok((await ev(() => document.activeElement?.id)) === 'keys-q', 'ô tìm trong bảng được chọn sẵn');
    await kb.type('khach hoi'); await w(200);
    ok(/Alt\+C/.test(await pg.getByTestId('keys').innerText()), 'gõ "khach hoi" (không dấu) → có Alt+C Ghi khách hỏi');
    await kb.press('Enter'); await w(500);
    ok((await pg.locator('#ak-name').count()) === 1 && !(await pg.getByTestId('keys').count()), 'Enter trên dòng → làm luôn: hộp khách hỏi mở, bảng đóng');
    await esc();
    await blur(); await kb.press('?'); await w(300); await kb.type('zzzq'); await w(200);
    ok(/Không có phím nào khớp/.test(await pg.getByTestId('keys').innerText()), 'tìm không ra: "Không có phím nào khớp"');
    ok(!(await pg.getByTestId('keys-dup').count()), 'POS: bảng không báo phím trùng');
    await esc();
    await pg.locator('[data-pid=ong]').first().click(); await w(400);
    await pg.getByTestId('m-keys').click(); await w(400);
    const t2 = await pg.getByTestId('keys').innerText();
    ok(/Trên hộp đang mở/.test(t2) && !/Trên màn đang mở/.test(t2), '"?" ở tiêu đề hộp chọn loại → bảng phím của riêng hộp');
    await esc();
    /* phím riêng trùng nút → bảng báo ⚠ */
    await ev(() => { const b = document.createElement('button'); b.id = 'tmp-g'; b.dataset.k = 'g'; b.textContent = 'Nút thử'; document.body.prepend(b); });
    await blur(); await kb.press('?'); await w(300);
    ok(/Alt\+G: phím riêng của màn trùng nút "Nút thử"/.test(await pg.getByTestId('keys-dup').innerText().catch(() => '')), 'phím riêng Alt+G (Vào giỏ) trùng nút mới → bảng báo ⚠ Phím trùng');
    await esc(); await ev(() => document.getElementById('tmp-g')?.remove());
  } catch (e) { ok(false, 'lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + `/phim-${W}.png` }).catch(() => {}); }
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
