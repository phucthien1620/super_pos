/* Lát C (DUYỆT WIREFRAME Mua hàng · Sổ chứng từ · Lát C, 2026-10-19; "đồng ý T-1…T-6"), dữ liệu giả.
   B7 nợ NCC theo ngày HĐ: tab Nhà cung cấp 2 cột cuộn riêng + thẻ tóm tắt + Công nợ · Sổ nợ · Hồ sơ; Nợ cũ · Phát sinh · Nợ sau HĐ; C-1 / C-2; ngày phiếu trả nợ.
   B8 Sổ chứng từ: Alt+Y, lọc ngày (lịch, đến trống = hôm nay) · loại · tìm không dấu, mở chứng từ, quyền nhân viên ngoài. NCC, hàng là ví dụ. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const D = W >= 640, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const txt = (s) => pg.locator(s).first().textContent().then((x) => (x ?? '').replace(/\s+/g, ' '));
  const noH = () => ev(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const modal = () => pg.locator('[data-modal]').last();
  await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '#/mua-hang'); await w(600);

  /* ---------- tab Nhà cung cấp ---------- */
  await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w();
  ok(await ev(() => { const l = document.querySelector('[data-testid=sup-list]'), q = l.querySelector('#sup-q'), t = l.querySelector('[data-testid=sup-tot]'); return !!q && !!l.querySelector('[data-testid=sup-new]') && t.getBoundingClientRect().bottom > innerHeight - 60; }), 'cột trái: ô tìm + lọc + NCC mới ở đầu, Tổng nợ ở chân');
  if (!D) { ok(!(await pg.getByTestId('pur-detail').isVisible()), 'điện thoại: màn đầu chỉ danh sách'); await pg.click('[data-sid=s1]'); await w(); ok(await pg.getByTestId('pur-detail').isVisible() && !(await pg.getByTestId('sup-list').isVisible()), 'chọn NCC → chi tiết toàn màn'); }
  ok(/Còn nợ/.test(await txt('[data-testid=sup-sum]')) && /Nhập hàng/.test(await txt('[data-testid=sup-sum]')) && /Đối chiếu/.test(await txt('[data-testid=sup-sum]')) && await ev(() => getComputedStyle(document.querySelector('[data-testid=sup-sum]')).position === 'sticky'), 'thẻ tóm tắt dính đầu: Còn nợ · Trả nợ · Nhập hàng · Đối chiếu');
  ok((await txt('[data-testid=sup-t]')).startsWith('Công nợPhiếu nhậpSổ nợHồ sơ') && await pg.locator('[data-nt=no]').getAttribute('aria-selected') === 'true', 'tab Công nợ · Phiếu nhập · Sổ nợ · Hồ sơ, mặc định Công nợ');
  ok(/PN-0010/.test(await txt('[data-testid=sup-owe]')) && new RegExp(await ev(() => { const d = new Date(); d.setDate(d.getDate() - 11); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); })).test(await txt('[data-testid=sup-owe]')), 'Công nợ: phiếu còn nợ ghi Ngày HĐ của NCC');
  await pg.locator('#sup-q').focus(); await kb.press('Control+ArrowRight'); await kb.press('Control+ArrowRight'); await w(400);
  ok(await pg.locator('[data-nt=so]').getAttribute('aria-selected') === 'true' && await ev(() => localStorage.getItem('spos.pur.nt') === 'so'), 'Ctrl+→ ×2 sang Sổ nợ, nhớ trên máy');
  ok(/9\.000\.000/.test(await txt('[data-testid=led] tr[data-lt=dau]')) && /nhập máy/.test(await txt('[data-testid=led] tr[data-ref="PN-0010"]')) && /11\.383\.800/.test(await txt('[data-testid=led-end]')), 'Sổ nợ: Nợ đầu kỳ · phiếu nhập theo ngày HĐ (ghi ngày nhập máy) · Nợ cuối kỳ');
  await pg.click('[data-lk=c]'); await w(); await pg.fill('#lk-f', iso(-10)); await w(400);
  ok(/12\.383\.800/.test(await txt('[data-testid=led-head]')) && !(await pg.locator('[data-testid=led] tr[data-ref="PN-0010"]').count()) && (await pg.locator('[data-testid=led] tr[data-ref="PC-0020"]').count()) === 1, 'kỳ Từ (lịch) … đến trống = hôm nay: nợ đầu kỳ đúng, chỉ chứng từ trong kỳ');
  await pg.click('[data-testid=led-print]'); await w(400);
  ok(/12\.383\.800/.test(await modal().textContent()) && /NỢ CUỐI KỲ/.test(await modal().textContent()), 'Đối chiếu công nợ in đúng kỳ đang xem');
  await kb.press('Escape'); await w();
  await pg.click('[data-nt=hs]'); await w();
  ok((await ev(() => [...document.querySelectorAll('[data-testid=sup-prof] legend')].map((x) => x.textContent).join('|'))) === 'Liên hệ|Thanh toán|Tài khoản ngân hàng|Ghi chú' && await pg.inputValue('#nf-contact') === 'Chị Thảo (kế toán)', 'Hồ sơ 3 nhóm + Ghi chú, có người liên hệ / địa chỉ / MST');
  if (D) ok(await ev(() => { const f = [...document.querySelectorAll('[data-testid=sup-prof] fieldset')].slice(0, 3).map((x) => Math.round(x.getBoundingClientRect().top)); return f[0] === f[1] && f[1] === f[2]; }), 'Hồ sơ: 3 nhóm cùng hàng');
  await pg.fill('#nf-bank3', 'MB · 0912 000 · BINH MINH'); await kb.press('Enter'); await w(400);
  ok(/Đã lưu tài khoản 3/.test(await ev(() => document.querySelector('[role=status], [data-testid=toast-err]')?.textContent ?? '')), 'sửa tại ô, Enter lưu');
  ok(await noH(), 'không cuộn ngang (Nhà cung cấp)');

  /* ---------- phiếu nhập: Nợ cũ · Phát sinh · Nợ sau HĐ, C-1 / C-2 ---------- */
  await pg.click('[data-testid=sup-sum] button:has-text("Nhập hàng")'); await w(500);
  if (await pg.getByTestId('pn-hd-sum').isVisible().catch(() => false)) { await pg.getByTestId('pn-hd-sum').click(); await w(300); } /* NH-3: điện thoại gói đầu phiếu */
  await pg.fill('#pn-invd', iso(-10)); await w(400);
  ok((await txt('[data-testid=pn-old]')) === '12.383.800' && (await pg.getByTestId('pn-late').count()) === 1 && /11\.383\.800/.test(await txt('[data-testid=pn-d1]')), 'Nợ cũ = nợ trước ngày HĐ (không gồm phiếu chi sau đó); báo có chứng từ sau ngày HĐ');
  ok(/30 ngày từ ngày HĐ/.test(await txt('[data-testid=pn-debt]')) || !(await pg.locator('#pn-q').count()), 'C-1: hạn trả từ ngày HĐ');
  await pg.fill('#pn-invd', iso(2)); await w();
  ok(/sau hôm nay/.test(await txt('[data-testid=pn-derr]')), 'C-2: ngày HĐ sau hôm nay → báo lỗi');
  await pg.fill('#pn-invd', iso(-30)); await w();
  ok(!(await pg.getByTestId('pn-dpin').count()), 'C-2: Chủ tự lập lùi 30 ngày không hỏi PIN');
  await kb.press('Escape'); await w(); if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }

  /* ---------- trả nợ có ngày phiếu ---------- */
  await pg.click('[data-testid=sup-sum] button:has-text("Trả nợ")'); await w(400);
  ok(await pg.inputValue('#pay-d') === iso(0), 'Trả nợ: ô Ngày phiếu mặc định hôm nay');
  await pg.fill('#pay-d', iso(-2)); await pg.locator('#pay-a').fill('500.000'); await w(); await pg.click('[data-testid=pay-ok]'); await w(500);
  if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  await pg.click('[data-nt=so]'); await w(); await pg.click('[data-lk=all]'); await w(400);
  ok(await ev((d) => [...document.querySelectorAll('[data-testid=led] tr[data-lt=tt]')].some((r) => r.textContent.includes(d) && r.textContent.includes('500.000')), (() => { const d = new Date(); d.setDate(d.getDate() - 2); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); })()), 'phiếu chi vào sổ đúng ngày trên phiếu');

  /* ---------- B8 Sổ chứng từ ---------- */
  await pg.goto(URL + '#/'); await w(600); await pg.locator('#q').click(); await kb.press('Escape'); await pg.locator('body').click({ position: { x: 2, y: H - 10 } });
  await kb.press('Alt+y'); await w(600);
  ok(/#\/so-chung-tu/.test(pg.url()) && await ev(() => document.activeElement?.id === 'sc-q'), 'Alt+Y ở POS → Sổ chứng từ, con trỏ ở ô tìm');
  /* dữ liệu giả ghi lùi tới 11 ngày: trước ngày 12 tháng này còn ít chứng từ → xem 40 ngày (vẫn kiểm mặc định là Tháng) */
  const early = new Date().getDate() < 12;
  ok(await pg.locator('[data-testid=sc-d] [data-dk=month]').getAttribute('aria-checked') === 'true', 'mặc định kỳ Tháng');
  if (early) {
    if (!D) { await pg.click('#sc-more'); await w(); }
    await pg.locator('[data-testid=sc-d] [data-dk=c]').dispatchEvent('click'); await w(); await pg.fill('#sc-f', iso(-40)); await w(400);
    if (!D) { await pg.click('#sc-more'); await w(); }
  }
  const n0 = await ev(() => document.querySelectorAll('[data-testid=sc-table] tbody tr').length);
  ok(n0 > 5 && await ev(() => new Set([...document.querySelectorAll('[data-testid=sc-table] tbody tr')].map((r) => r.dataset.ty)).size >= 4), `${early ? '40 ngày' : 'Tháng'}: nhiều loại chứng từ (${n0})`);
  /* PN-0010 ghi lùi 11 ngày: đầu tháng rơi sang tháng trước (đã xem 40 ngày ở trên), đầu tháng 1 rơi sang năm trước */
  if (!early) { await pg.locator('[data-testid=sc-d] [data-dk=year]').dispatchEvent('click'); await w(400); }
  const n1 = await ev(() => document.querySelectorAll('[data-testid=sc-table] tbody tr').length);
  await pg.fill('#sc-q', 'binh minh'); await w(400);
  ok(await ev((n) => { const r = [...document.querySelectorAll('[data-testid=sc-table] tbody tr')]; return r.length < n && r.some((x) => x.dataset.no === 'PN-0010') && r.some((x) => x.dataset.no === 'PC-0020'); }, n1), 'tìm không dấu "binh minh" → chứng từ của NCC / có hàng Bình Minh');
  await pg.fill('#sc-q', ''); await w();
  if (!D) { await pg.click('#sc-more'); await w(); }
  for (const t of ['tra', 'bg', 'dd', 'gh', 'pn', 'tn', 'tc', 'kho']) await pg.click(`[data-testid=sc-types] [data-ty=${t}]`);
  await w(400);
  ok(await ev(() => [...document.querySelectorAll('[data-testid=sc-table] tbody tr')].every((r) => r.dataset.ty === 'ban')), 'tắt các loại khác → chỉ HĐ bán');
  await pg.click('[data-testid=sc-all]'); await w();
  ok((await txt('[data-testid=sc-all]')) === 'Bỏ chọn tất cả', 'Loại: chọn đủ → nút "Bỏ chọn tất cả"');
  await pg.click('[data-testid=sc-all]'); await w();
  ok(await ev(() => !document.querySelector('[data-testid=sc-types] [data-ty][aria-pressed=true]')) && (await txt('[data-testid=sc-all]')) === 'Tất cả', 'bấm → bỏ chọn mọi loại, nút đổi thành "Tất cả"');
  await pg.click('[data-testid=sc-all]'); await w();
  await pg.click('[data-dk=c]'); await w(); await pg.fill('#sc-f', iso(-800)); await w(400);
  ok(/trống = hôm nay/.test(await txt('[data-testid=sc-d]')) && await ev(() => document.getElementById('sc-f').type === 'date'), 'Từ … đến …: ô lịch, ngày cuối trống = hôm nay');
  await pg.focus('#sc-q'); await kb.press('ArrowDown'); await kb.press('Enter'); await w(400);
  ok((await pg.getByTestId('sc-doc').count()) === 1 && /In lại/.test(await modal().textContent()), '↓ Enter mở chứng từ (có In lại)');
  await kb.press('Escape'); await w();
  ok(/chứng từ/.test(await txt('[data-testid=sc-sum]')) && /Nhập/.test(await txt('[data-testid=sc-sum]')), 'thanh tổng theo bộ lọc (Bán · Nhập · Thu · Chi)');
  await pg.locator('[data-testid=sc-table] tbody tr[data-ty=pn]').first().click(); await w(400);
  await kb.press('Alt+p'); await w(400);
  ok(/PHIẾU NHẬP/.test(await modal().textContent()), 'Phiếu nhập: In lại mở mẫu in phiếu nhập');
  await kb.press('Escape'); await w(); await kb.press('Escape'); await w();
  ok(await noH(), 'không cuộn ngang (Sổ chứng từ)');
  /* nhân viên ngoài */
  await pg.getByRole('button', { name: 'Mở menu chức năng' }).click(); await pg.locator('label:has-text("Vai trò") select').selectOption('nv'); await pg.getByRole('button', { name: 'Đóng menu' }).click(); await w(500);
  ok(await ev(() => ![...document.querySelectorAll('[data-testid=sc-table] tbody tr')].some((r) => /pn|tn|tc/.test(r.dataset.ty))) && !/Nhập/.test(await txt('[data-testid=sc-sum]')), 'Nhân viên ngoài: không phiếu nhập / trả NCC / thu-chi, tổng chỉ Bán');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
