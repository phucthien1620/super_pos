/* Lát P2 · POS (DUYỆT WIREFRAME Bán hàng · Lát P2, 2026-10-19; "đồng ý T-1…T-6"), dữ liệu giả.
   Bảng giá: nguồn > 6 vào "▾ Khác" (gõ tìm, Alt+N; điện thoại luôn hộp chọn) · thuộc tính 3 nằm trong hàng ("Tất cả") · ⫼ Tách cột ≤ 8 cột, 1 hãng tự tách,
   điện thoại / bản in không tách · dòng giỏ [đơn giá] /[ĐVT] × [SL] = thành tiền · "⇄ n hãng" cuối ô + Shift+Enter.
   Hàng là ví dụ (bu lông 3 thuộc tính × 2 hãng, sơn 1 hãng); cách làm dùng cho mọi dòng hàng. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const D = W >= 640, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 200) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const modal = () => pg.locator('[data-modal]').last();
  const noH = () => ev(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.getBoundingClientRect().right <= innerWidth + 1));
  const nrows = () => ev(() => document.querySelectorAll('[data-testid=pr-table] tbody tr').length);
  const pp = () => ev(() => [...document.querySelectorAll('[data-testid=pr-table] thead th.pp')].map((x) => x.textContent).join('|'));
  const altB = async () => { await pg.locator('#q').click(); await kb.press('Escape'); await pg.locator('body').click({ position: { x: 2, y: H - 80 } }); await kb.press('Alt+b'); await w(); };
  const goSrc = async (q) => { if (D) { await pg.focus('#pr-f'); await kb.press('Alt+n'); } else await pg.click('#pr-more'); await w(); await kb.type(q); await w(); await kb.press('Enter'); await w(); };
  await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* ---------- thanh nguồn ---------- */
  await altB();
  ok(/Bảng giá/.test(await modal().textContent()), 'Alt+B mở bảng giá');
  if (D) {
    ok(/Tìm nguồn/.test(await pg.locator('#pr-more').textContent()), '≤ 6 nguồn: đủ chip, vẫn có nút 🔍 Tìm nguồn (C13)');
    await pg.click('#pr-newset'); await w();
    await pg.fill('#ps-n', 'Phụ kiện PVC');
    for (const l of ['Co PVC', 'Tê PVC']) await pg.getByTestId('ps-lines').getByText(l, { exact: true }).click();
    await pg.click('#ps-save'); await w(400);
    ok(/Khác \(\d+\) · tìm/.test(await pg.locator('#pr-more').textContent()) && (await pg.locator('[data-testid=pr-src] [data-src]').count()) < 7, '> 6 nguồn: chip = đang mở + bộ so giá + vừa dùng, còn lại "▾ Khác (n)"');
    ok(await pg.locator('[data-testid=pr-src] [data-src="set:Phụ kiện PVC"]').count() === 1, 'bộ so giá luôn là chip');
    await pg.focus('#pr-f'); await kb.press('Alt+n'); await w();
  } else {
    ok(!(await pg.locator('[data-testid=pr-src] [data-src]').count()) && /nguồn/.test(await pg.locator('#pr-more').textContent()), 'điện thoại: thanh nguồn là một nút hộp chọn');
    await pg.click('#pr-more'); await w();
  }
  ok(await ev(() => document.activeElement?.id === 'pr-sq'), 'hộp chọn nguồn mở, con trỏ ở ô gõ tìm');
  await kb.type('bu long'); await w();
  ok((await ev(() => [...document.querySelectorAll('[data-testid=pr-pick] [data-src]')].map((x) => x.dataset.src).join())) === 'line:Bu lông lục giác', 'gõ không dấu "bu long" → chỉ Bu lông lục giác');
  await kb.press('Escape'); await w();
  ok(!(await pg.getByTestId('pr-pick').count()) && (await pg.locator('[data-modal]').count()) === 1, 'Esc chỉ đóng hộp chọn, bảng giá vẫn mở');
  await goSrc('bu long');
  ok(/Bu lông lục giác/.test(await modal().textContent()) && !(await pg.getByTestId('pr-pick').count()), 'Enter chọn nguồn');
  if (D) ok(await pg.locator('[data-testid=pr-src] [data-src="line:Bu lông lục giác"]').count() === 1, 'nguồn vừa dùng thành chip');
  await pg.focus('#pr-f'); await kb.press('Alt+n'); await w();
  ok(/^Dùng gần đây/.test(await pg.getByTestId('pr-pick').locator('div').first().innerText()) && (await ev(() => document.querySelector('[data-testid=pr-pick] [data-src]').dataset.src)) === 'line:Bu lông lục giác', 'hộp tìm nguồn: "Dùng gần đây" lên đầu (C13)');
  await kb.press('Escape'); await w();

  /* ---------- thuộc tính 3 ---------- */
  ok(await pg.locator('[data-testid=pr-f3] [data-f3=""]').evaluate((x) => x.classList.contains('pri')) && (await nrows()) === 16, 'chip thuộc tính 3 mặc định "Tất cả", đủ 16 loại');
  ok((await pp()) === 'Cỡ ren|Dài (mm)|Chất liệu', '3 cột nhãn bên trái');
  await pg.fill('#pr-f', 'inox'); await w();
  ok(await ev(() => [...document.querySelectorAll('[data-testid=pr-table] tbody tr')].every((r) => /Inox/.test(r.textContent))) && (await nrows()) < 16, 'ô tìm "inox" lọc theo Chất liệu, không đổi chip');
  await pg.fill('#pr-f', ''); await w();
  await pg.click('[data-testid=pr-f3] [data-f3="Thép mạ"]'); await w();
  ok((await pp()) === 'Cỡ ren|Dài (mm)' && (await nrows()) < 16, 'chọn Thép mạ = lọc, còn 2 cột nhãn');
  await pg.click('[data-testid=pr-f3] [data-f3=""]'); await w();
  if (D) {
    await pg.selectOption('#pr-sp', 'cl'); await w();
    ok(await pg.getByTestId('pr-sub').count() === 1 && (await ev(() => document.querySelectorAll('[data-testid=pr-table] thead th.pb[colspan="2"]').length)) === 2, '⫼ Tách cột Chất liệu: hãng gộp 2 cột con');
    ok(/Inox.*Thép mạ.*Inox.*Thép mạ/.test(await pg.getByTestId('pr-sub').textContent()) && (await nrows()) === 9 && !(await pg.getByTestId('pr-f3').count()), 'hàng = Cỡ ren × Dài (9), tiêu đề hàng 2 = giá trị');
    ok(/Bu lông lục giác.*cl/.test(await ev(() => localStorage.getItem('spos.prl.sp'))), 'nhớ tách cột theo dòng hàng');
    ok(await noH(), 'không cuộn ngang khi tách cột');
    await kb.press('Alt+p'); await w(300);
    ok((await ev(() => [...document.querySelectorAll('.prt-pl thead th')].map((x) => x.textContent).join('|'))) === 'Cỡ ren|Dài (mm)|Chất liệu|Inox Việt|Thép Nam', 'bản in không tách cột: 3 cột nhãn + mỗi hãng một cột');
    await kb.press('Escape'); await w();
    await goSrc('ong nuoc');
    ok(await ev(() => { const o = document.querySelector('#pr-sp option[value=phi]'); return o?.disabled && /quá 8 cột \(4 hãng × \d+\)/.test(o.textContent); }), 'quá 8 cột: lựa chọn mờ, ghi lý do');
  }
  await goSrc('son nuoc');
  if (D) ok(await pg.getByTestId('pr-sub').count() === 1 && (await pg.inputValue('#pr-sp')) === 'co' && (await nrows()) === 3, 'dòng 1 hãng: tự tách cột (Màu × Cỡ lon)');
  else ok(!(await pg.getByTestId('pr-sub').count()) && !(await pg.locator('#pr-sp').count()), 'điện thoại: không tách cột');
  ok(await noH(), 'không cuộn ngang');
  await kb.press('Escape'); await w();

  /* ---------- dòng giỏ ---------- */
  for (const q of ['keo', 'ong deo']) { await pg.locator('#q').click(); await pg.fill('#q', q); await kb.press('Enter'); await w(300); }
  if (!D) { await pg.locator('#q').focus(); await kb.press('Escape'); await kb.press('Alt+g'); await w(300); }
  const geo = await ev(() => [...document.querySelectorAll('[data-testid=line]')].map((ln) => { const r = (s) => ln.querySelector(s).getBoundingClientRect(); return { n: r('[data-testid=ln-name]'), p: r('[aria-label="Đơn giá"]'), u: r('[data-testid=ln-per]'), q: r('[data-testid=qbox]'), t: r('[data-testid=ln-tot]') }; }));
  ok(geo.length === 2 && geo.every((g) => g.p.right <= g.u.left + 1 && g.u.right <= g.q.left + 1 && g.q.right <= g.t.left + 1 && Math.abs(g.p.top + g.p.height / 2 - (g.q.top + g.q.height / 2)) < 6 && g.n.bottom <= g.q.top + 1), 'hàng 2: đơn giá → ĐVT → SL → thành tiền, dưới tên');
  ok(Math.abs(geo[0].p.left - geo[1].p.left) < 1 && Math.abs(geo[0].q.left - geo[1].q.left) < 1 && Math.abs(geo[0].t.right - geo[1].t.right) < 1, 'các cột thẳng hàng giữa các dòng');
  ok(await ev(() => [...document.querySelectorAll('[data-testid=ln-per]')].every((x) => x.textContent.trim().startsWith('/'))), 'ĐVT ghi kiểu "/lon"');
  ok(await ev(() => { const ln = document.querySelector('[data-testid=line]'), f = [...ln.querySelectorAll('input,select')].map((x) => x.getAttribute('aria-label')); return f.indexOf('Đơn giá') < f.indexOf('Số lượng'); }), 'Tab: đơn giá trước SL');
  ok(!/Nhóm giá/.test(await ev(() => [...document.querySelectorAll('[data-testid=ln-r3]')].map((x) => x.textContent).join('|'))), 'giá thường của nhóm bill không ghi lại');
  ok(/—/.test(await pg.locator('[data-testid=ln-spec]').first().textContent()), 'quy cách nằm cuối tên');
  const pi = pg.locator('[data-testid=line] [aria-label="Đơn giá"]').first(); await pi.fill('23000'); await pi.press('Enter'); await w(300);
  if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  { const sub = (await pg.locator('[data-testid=line]').first().getByTestId('ln-r3').textContent().catch(() => '')) ?? ''; ok(!/sửa tay|Luật/.test(sub) && await pg.locator('[data-testid=line]').first().getByTestId('ln-back').count() === 1, 'GG-1: giá sửa tay không ghi chữ, có ↺ trong ô giá: ' + sub); }
  ok(await noH(), 'không cuộn ngang (giỏ)');
  if (!D) { await pg.mouse.click(W / 2, 20); await w(300); } /* chạm nền mờ phía trên để đóng ngăn giỏ */

  /* ---------- ô hàng ---------- */
  await pg.locator('#q').click(); await pg.fill('#q', 'pvc'); await w(400);
  ok(await ev(() => { const xs = [...document.querySelectorAll('[data-testid=t-hx]')]; return xs.length > 0 && xs.every((x) => { const s = x.previousElementSibling.getBoundingClientRect(), b = x.getBoundingClientRect(); return b.left >= s.right - 1 && Math.abs(s.bottom - b.bottom) < 8; }); }), '"⇄ n hãng" cuối hàng tồn / số loại, bên phải');
  await ev(() => localStorage.setItem('spos.grid.v1', 'gon')); await pg.reload(); await pg.waitForSelector('[data-pid]'); await pg.locator('#q').click(); await pg.fill('#q', 'pvc'); await w(400);
  ok(/^\d$/.test((await pg.locator('[data-testid=t-hx]').first().innerText()).trim()), 'mật độ Gọn: nhãn rút còn "⇄n"');
  await pg.fill('#q', 'co pvc'); await w(300); await kb.press('Shift+Enter'); await w(400);
  ok(/Co PVC · 2 hãng/.test(await modal().textContent()), 'Shift+Enter: mở thẳng Cả dòng hàng');
  await kb.press('Escape'); await w();
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
