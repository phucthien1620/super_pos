/* Hồ sơ v3 (DUYỆT WIREFRAME Hàng hoá · Hồ sơ v3, 2026-10-18), dữ liệu giả. Thay e2e/loai.mjs (Lát V v2).
   2 cột cho mọi hàng (trái mô tả · phải Giá · kho) · ảnh chính + 2 ảnh nhỏ · dòng Chung + hộp 5 tick · bỏ tick = cột "(mỗi loại)", để trống được
   · chip thuộc tính / giá trị (lọc, ✕ chặn khi còn tồn) · Điền n loại theo lọc · tiêu đề bảng loại đứng yên · chi tiết ▸ = khối Giá · kho
   · ô giá gõ tiền / % , gõ theo đơn vị chính, hiện % · hệ số riêng từng loại (- = không dùng; thiếu hệ số đơn vị mua chặn lưu) · không áp nhóm chung
   · bậc thang mỗi nhóm một tab, theo đơn vị · Xem thay đổi · POS dùng đúng đơn vị của loại. Hàng là ví dụ; cách làm dùng cho mọi hàng. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const D = W > 760, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 200) => pg.waitForTimeout(t);
  const act = () => pg.evaluate(() => document.activeElement?.id ?? '');
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=c-left], [data-testid=c-right]')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1));
  const tab2 = async () => { if (!D) { await pg.click('#tab-loai'); await w(); } };
  const open = async (q) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(); await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(400); await pg.fill('#q', q); await w(); await pg.press('#q', 'Enter'); await w(500); };
  /* số thứ tự loại (theo nút ▸ / Chi tiết của đúng dòng) */
  const ki = (k) => pg.evaluate(([k, d]) => +(document.querySelector(d ? `[data-testid=v-t] tr[data-k="${k}"] [id^=ex-]` : `[data-testid=v-cards] [data-k="${k}"] [id^=cx-]`)?.id.split('-')[1] ?? -1), [k, D]);
  const det = async (k) => { const i = await ki(k); await pg.click((D ? '#ex-' : '#cx-') + i); await w(); return (D ? 'd' : 'm') + i + '-'; };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* ---------- hàng thường: Keo dán ống ---------- */
  await open('keo dan');
  if (D) ok(await pg.evaluate(() => { const l = document.querySelector('[data-testid=c-left]').getBoundingClientRect(), r = document.querySelector('[data-testid=c-right]').getBoundingClientRect(); return r.left >= l.right - 1 && Math.abs(r.top - l.top) < 30; }), '2 cột: trái Hàng, phải Giá · kho (cạnh nhau)');
  else ok(await pg.locator('#tab-hang').isVisible() && /Giá · kho/.test(await txt('#tab-loai')), '390: 2 tab Hàng | Giá · kho');
  ok(!(await pg.locator('#g-main').count()) && await pg.locator('#img-add').count() === 1, 'ảnh trên tên hàng: chưa có ảnh → chỉ ô "+ Ảnh"');
  { /* HH-7: ảnh thật (chế độ giả giữ ảnh trong trình duyệt) */
    const png = (c) => pg.evaluate((col) => { const cv = document.createElement('canvas'); cv.width = 300; cv.height = 200; const x = cv.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 300, 200); return cv.toDataURL('image/png').split(',')[1]; }, c);
    const f = async (n, c) => ({ name: n, mimeType: 'image/png', buffer: Buffer.from(await png(c), 'base64') });
    await pg.setInputFiles('[data-testid=img-file]', [await f('a.png', '#c03030'), await f('b.png', '#3050c0'), await f('c.png', '#30a050')]); await w(800);
    const src = (s) => pg.locator(s + ' img').getAttribute('src'), m0 = await src('#g-main'), t2 = await src('#g-t2');
    await pg.click('#g-t2'); await w();
    ok((await src('#g-main')) === t2 && (await src('#g-t1')) === m0, 'bấm ảnh nhỏ → thành ảnh chính, ảnh chính cũ xuống ảnh nhỏ'); }
  await tab2();
  ok(await pg.locator('[data-testid=pt]').count() === 1 && await pg.locator('#e-addv').count() === 1 && !(await pg.locator('[data-testid=pospv]').count()), 'cột phải hàng thường: bảng giá + kho + "+ Thêm loại", không có khung Trên POS');
  await pg.fill('#gp-0', '8%'); await kb.press('Tab'); await w();
  ok(await pg.inputValue('#gp-0') === '22.100' && /−8%/.test(await txt('#gp-0-s')), 'gõ "8%" ở Thợ → 24.000 −8% = 22.100 (quy đổi hiện ngay)');
  await pg.fill('#gp-0', '22.800'); await kb.press('Tab'); await w();
  ok(/−5%/.test(await txt('#gp-0-s')), 'gõ tiền 22.800 → hiện −5%');
  await pg.click('#sh-p'); await w();
  ok(await pg.inputValue('#gp-0') === '5%', 'Hiện %: ô Thợ = 5%');
  await pg.click('#sh-d'); await w();
  await pg.click('#tier'); await w(300);
  ok(await pg.locator('[role=tab][id^=tt-]').count() >= 2, 'hộp bậc thang: mỗi nhóm giá một tab (Lẻ, Thợ…)');
  await kb.press('Alt+2'); await w();
  ok(await pg.getAttribute('#tt-1', 'aria-selected') === 'true', 'Alt+2 → tab Thợ');
  await pg.click('#tr-add-0'); await w(); await pg.fill('#tr-v-0-0', '21.000'); await kb.press('Tab'); await w();
  ok(/= −7,9%/.test(await txt('#tr-c-0-0')), 'bậc Thợ / lon gõ 21.000 → = −7,9%');
  await kb.press('Control+Enter'); await w();
  ok(/Thợ 1 bậc/.test(await txt('[data-testid=tt]')), 'lưu bậc → "Thợ 1 bậc"');
  ok(await noH(), 'không tràn ngang (hàng thường)');
  await kb.press('Escape'); await w(); await kb.press('Escape'); await w(300);

  /* ---------- hàng nhiều loại: Ống PVC Bình Minh ---------- */
  await open('ong pvc binh minh');
  ok((await Promise.all(['ch-alias', 'ch-spec', 'ch-shelf', 'ch-img'].map((x) => pg.locator('#' + x).count()))).every((n) => n === 1), 'cột trái: tick chung tên phụ, thông số, kệ, ảnh');
  await tab2();
  ok(/tối thiểu 10/.test(await txt('#chung-t')), 'dòng Chung: tóm tắt giá · kho dùng chung');
  await pg.click('#b-chung'); await w(300);
  ok(await pg.locator('[data-testid=chung-box] input[type=checkbox]').count() === 5, 'Sửa dòng Chung → hộp 5 tick (đơn vị, giá nhóm, bậc thang, tối thiểu, vốn)');
  await pg.uncheck('#ch-tier'); await w();
  await kb.press('Control+Enter'); await w();
  if (D) ok(/Bậc thang \(mỗi loại\)/.test(await txt('[data-testid=v-t] thead')), 'bỏ tick Bậc thang → bảng loại thêm cột "Bậc thang (mỗi loại)"');
  ok(/bậc: mỗi loại/.test(await txt('#chung-t')), 'dòng Chung ghi "bậc: mỗi loại"');
  await pg.click('#b-chung'); await w(300); await pg.check('#ch-tier'); await w(); await kb.press('Control+Enter'); await w();
  if (D) {
    /* tiêu đề bảng đứng yên khi cuộn cột phải */
    ok(await pg.evaluate(() => { const c = document.querySelector('[data-col=right]'); c.scrollTop = 900; const r = c.getBoundingClientRect(), h = document.querySelector('[data-testid=v-t] thead th').getBoundingClientRect(); const x = c.scrollTop > 0 && h.top >= r.top - 1 && h.top - r.top < 12; c.scrollTop = 0; return x; }), 'cuộn danh sách loại: hàng tiêu đề bảng vẫn ở đầu cột');
  }
  /* chip giá trị: lọc + Điền n loại; ✕ chặn khi còn tồn */
  const n0 = +(/(\d+)(?:\/\d+)? loại/.exec(await txt('#f-cnt')) ?? [])[1];
  await pg.click('#vv-0-0'); await w();
  const n1 = +(/(\d+)(?:\/\d+)? loại/.exec(await txt('#f-cnt')) ?? [])[1];
  ok(/^\d+\/\d+ loại$/.test(await txt('#f-cnt')) && n1 < n0, `bấm chip giá trị → lọc ${n1}/${n0} loại`);
  await pg.selectOption('#fill-f', 'shelf'); await pg.fill('#fill-v', 'Kệ Z9'); await pg.click('#fill-b'); await w();
  ok(new RegExp(`Đã điền Kệ cho ${n1} loại đang lọc`).test(await toast()), 'Điền Kệ cho các loại đang lọc');
  await pg.click('#vv-0-0'); await w();
  const blocked = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=khai] [data-testid=br-row] button[aria-label^="Xoá giá trị"]')].map((b) => b.getAttribute('aria-label'))[1]);
  await pg.click(`[aria-label="${blocked}"]`); await w();
  ok(/Không xoá được .* loại còn tồn/.test(await toast()), '✕ giá trị còn tồn → chặn, báo số loại');
  /* chi tiết ▸: khối Giá · kho của loại */
  const pf = await det('9-1.6');
  ok(await pg.locator(`[data-testid=${pf}pt]`).count() === 1 && await pg.locator('#' + pf + 'split').count() === 1, 'chi tiết Ø9/1.6 = bảng giá + kho + mô tả riêng + Tách ra hàng riêng');
  await pg.fill('#' + pf + 'cu1-' + await ki('9-1.6'), '20'); await w();
  ok(/= 22\.000\/cây|−10,5%/.test(await txt('#' + pf + 'u-p-1-s')) && /bó \(20\)|20/.test(await pg.inputValue('#' + pf + 'cu1-' + await ki('9-1.6'))), 'bó Ø9/1.6 = 20 cây (riêng ●)');
  /* hệ số thập phân < 1 của loại: gõ từng phím + giá gõ tay giữ nguyên (trước đây ép về giá loại × hệ số) */
  const cu = '#' + pf + 'cu1-' + await ki('9-1.6');
  await pg.click(cu); await kb.press('Control+a'); await kb.type('0,5', { delay: 40 }); await w();
  ok(await pg.inputValue(cu) === '0,5', 'hệ số riêng của loại gõ từng phím 0,5: giữ "0,5"');
  await pg.fill('#' + pf + 'u-p-1', '99.000'); await kb.press('Tab'); await w();
  ok(await pg.inputValue('#' + pf + 'u-p-1') === '99.000' && !/−-/.test(await txt('#' + pf + 'u-p-1-s')), 'loại có bó hệ số 0,5: giá gõ 99.000 giữ nguyên (không ép về giá loại × 0,5), không hiện "−-"');
  await pg.fill('#' + pf + 'u-p-1', ''); await kb.press('Tab'); await w();
  await pg.fill(cu, '20'); await w();
  await pg.fill('#' + pf + 'gp-0', '5%'); await kb.press('Tab'); await w();
  ok(await pg.inputValue('#' + pf + 'gp-0') === '' && /20\.900/.test(await pg.getAttribute('#' + pf + 'gp-0', 'placeholder')), 'gõ 5% đúng bằng giá chung → vẫn theo chung (ô mờ 20.900)');
  await pg.fill('#' + pf + 'gp-0', '20.000'); await kb.press('Tab'); await w();
  ok(await pg.inputValue('#' + pf + 'gp-0') === '20.000', 'giá Thợ riêng Ø9/1.6 = 20.000 ●');
  await pg.click(`[data-testid=${pf}pt] [aria-label="Không áp nhóm Đại lý cho loại này"]`); await w();
  ok(/không áp/.test(await txt(`[data-testid=${pf}pt] thead`)), 'Đại lý: loại này không áp (khách Đại lý mua giá Lẻ)');
  await pg.click(`[data-testid=${pf}pt] [aria-label="Áp lại nhóm Đại lý cho loại này"]`); await w();
  await pg.click('#' + pf + 'tier'); await w(300);
  ok(/đang theo chung/.test(await txt('[data-modal]')), 'bậc thang Ø9/1.6: đang theo chung');
  await pg.click('#tr-add-1'); await w(); await pg.fill('#tr-v-1-0', '10%'); await kb.press('Tab'); await w(); await kb.press('Control+Enter'); await w();
  ok(/Lẻ 1 bậc/.test(await txt(`[data-testid=${pf}tt]`)), 'bậc thang riêng Ø9/1.6: Lẻ / bó −10%');
  /* thùng là đơn vị mua: "-" ở một loại → chặn lưu */
  const pf2 = await det('10-1.6'), i2 = await ki('10-1.6');
  await pg.fill('#' + pf2 + 'cu2-' + i2, '-'); await w();
  await kb.press('Control+Enter'); await w();
  ok(/chưa có hệ số đơn vị mua "thùng": Ø10\/1\.6/.test(await txt('#e-err')), 'thùng (đơn vị mua) "-" ở Ø10/1.6 → chặn lưu, báo tên loại');
  await pg.fill('#' + pf2 + 'cu2-' + i2, ''); await w();
  /* Xem thay đổi → lưu */
  await pg.click('#e-chg'); await w(300);
  const cl = await txt('[data-testid=chg-l]');
  ok(/Ø9\/1\.6 · bó: chung → = 20 cây/.test(cl) && /Ø9\/1\.6 · giá Thợ: chung → 20\.000/.test(cl) && /Ø9\/1\.6 · bậc thang: chung → Lẻ 1 bậc/.test(cl), 'Xem thay đổi: cũ → mới');
  await pg.locator('[data-modal]').last().getByRole('button', { name: /^LƯU \d+ THAY ĐỔI/ }).click(); await w(400);
  ok(/Đã lưu Ống PVC Bình Minh/.test(await toast()), 'lưu hồ sơ');
  await open('ong pvc binh minh'); await tab2();
  const pf3 = await det('9-1.6');
  ok(await pg.inputValue('#' + pf3 + 'cu1-' + await ki('9-1.6')) === '20' && await pg.inputValue('#' + pf3 + 'gp-0') === '20.000', 'mở lại: phần riêng còn nguyên');
  ok(await noH(), 'không tràn ngang (hàng nhiều loại)');
  await kb.press('Escape'); await w(300);

  /* ---------- POS: hộp chọn loại dùng đơn vị của loại ---------- */
  await pg.evaluate(() => { location.hash = '#/'; }); await w(400);
  await pg.fill('#q', 'ong pvc binh minh'); await w(); await kb.press('Enter'); await w(400);
  const opts = await pg.evaluate(() => { const m = [...document.querySelectorAll('[data-modal]')].pop(); const s = [...m.querySelectorAll('select[aria-label^="Đơn vị"]')]; return s.slice(0, 2).map((x) => [...x.options].map((o) => o.textContent).join('|')); });
  ok(/bó \(20\)/.test(opts[0] ?? '') && /bó \(10\)/.test(opts[1] ?? ''), 'POS hộp chọn loại: Ø9/1.6 bó (20), Ø10/1.6 bó (10): ' + opts.join(' / '));
  /* DUYỆT WIREFRAME POS · Hộp chọn loại · dòng bậc thang: dấu "bậc" chỉ ở loại có bậc thang riêng; ô lọc không mở dòng phụ; đứng dòng mới mở */
  const bac = await pg.evaluate(() => [...document.querySelectorAll('[data-modal] tr.vtr')].filter((t) => t.querySelector('[data-testid=v-bac]')).map((t) => t.dataset.vid));
  ok(bac.join() === '9-1.6' && /bậc thang từ/.test(await pg.getAttribute('[data-modal] tr[data-vid="9-1.6"] [data-testid=v-bac]', 'title')), 'dấu "bậc" chỉ ở Ø9/1.6 (bậc thang riêng), rê xem đủ bậc: ' + bac.join());
  ok(await pg.evaluate(() => document.activeElement.id === 'v-f') && !(await pg.getByTestId('v-sub').count()), 'con trỏ ở ô lọc: không dòng nào mở dòng phụ');
  await pg.locator('[data-modal] tr[data-vid="9-1.6"] input[aria-label^="SL"]').focus(); await w();
  ok(/bậc thang từ/.test(await pg.getByTestId('v-sub').textContent()), 'đứng Ø9/1.6: dòng phụ có bậc thang');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  /* ---------- (1) chi tiết loại 4 hàng ngay ngắn · (2) đơn vị riêng từng loại U-1…U-4 · (3) nút /đơn vị cạnh ô ---------- */
  await open('bu long luc giac'); await tab2();
  const k1 = await pg.evaluate((d) => document.querySelector(d ? '[data-testid=v-t] tr[data-k]' : '[data-testid=v-cards] [data-k]').dataset.k, D);
  const pm = await det(k1);
  ok(await pg.evaluate((pf) => { const d = document.querySelector(`[data-testid=${pf}r-gia]`).parentElement, l = [...d.querySelectorAll(':scope > [data-row] > [data-lb]')]; return l.map((e) => e.textContent).join(',') === 'Bảng giá,Kho,Riêng,Mã' && new Set(l.map((e) => Math.round(e.getBoundingClientRect().left))).size === 1; }, pm),
    'chi tiết loại 4 hàng: Bảng giá · Kho · Riêng · Mã, nhãn cùng cột');
  ok(await pg.locator('#' + pm + 'u-p-1-m').count() === 1 && /^\/bịch$/.test((await txt('#' + pm + 'u-p-1-m')).trim()), 'ô đơn vị phụ của loại có nút /bịch ⇄ /con');
  await pg.click('#b-chung'); await w(300); await pg.uncheck('#ch-u'); await w(); await kb.press('Control+Enter'); await w();
  ok(/đã chép đơn vị chung vào từng loại/.test(await toast()) && /đơn vị: mỗi loại/.test(await txt('#chung-t')), 'bỏ tick chung đơn vị → chép đơn vị vào từng loại (U-3)');
  const pm2 = pm; /* chi tiết vẫn đang mở */
  ok(await pg.inputValue('#' + pm2 + 'un1') === 'bịch' && await pg.inputValue('#' + pm2 + 'uf1') === '50' && await pg.getAttribute('#' + pm2 + 'ubu1', 'aria-pressed') === 'true', 'chi tiết loại: đơn vị riêng "bịch = 50", mua mặc định bịch (chép từ chung)');
  await pg.click('#' + pm2 + 'uadd'); await w();
  /* chỉ bàn phím, như quầy: con trỏ vào ô tên mới → gõ có gợi ý đơn vị → Tab sang hệ số → Tab sang % giảm (trước đây Tab mất con trỏ, ô tên không gợi ý) */
  ok(await act() === pm2 + 'un2', 'bấm + Đơn vị: con trỏ vào ô tên đơn vị mới');
  await kb.type('hộ', { delay: 40 }); await w();
  ok(await pg.locator('#' + pm2 + 'un2-l [role=option]').count() > 0 && /hộp/.test(await txt('#' + pm2 + 'un2-l')), 'ô tên đơn vị riêng có gợi ý đơn vị (gõ "hộ" → hộp)');
  await kb.press('Tab'); await w();
  ok(await pg.inputValue('#' + pm2 + 'un2') === 'hộp' && await act() === pm2 + 'uf2', 'Tab: lấy "hộp", con trỏ sang ô hệ số (không mất con trỏ)');
  await kb.type('100'); await kb.press('Tab'); await w();
  ok(await act() === pm2 + 'ud2' && await pg.inputValue('#' + pm2 + 'uf2') === '100', 'gõ 100 · Tab: con trỏ sang ô % giảm, hệ số giữ 100');
  await pg.click('#' + pm2 + 'ubu2'); await w();
  if (D) ok(/bịch=50 · hộp=100/.test(await txt(`[data-testid=v-t] tr[data-k="${k1}"] [id^=cs-u-]`)), 'thêm đơn vị riêng "hộp = 100 con" chỉ cho loại này; bảng loại cột Đơn vị (mỗi loại) chỉ xem');
  ok(await pg.getAttribute('#' + pm2 + 'ubu2', 'aria-pressed') === 'true' && await pg.getAttribute('#' + pm2 + 'ubu1', 'aria-pressed') === 'false', 'hộp là đơn vị mua mặc định riêng của loại này (U-2)');
  await pg.click('#b-chung'); await w(300); await pg.check('#ch-u'); await w(); await kb.press('Control+Enter'); await w();
  ok(/loại không có đơn vị ghi "-"/.test(await toast()) && /bịch=50.*hộp=100/.test(await txt('#chung-t')), 'tick lại chung: gom tên bịch · hộp (U-3), loại không có hộp ghi "-"');
  await kb.press('Escape'); await w(); await kb.press('Escape'); await w(300);

  /* ---------- GĐ4: Tách ra hàng riêng (+ Hoàn tác) · Rã thành hàng thường · Chuyển thành nhiều loại ---------- */
  const cnt = async () => +(/(\d+)(?:\/\d+)? loại/.exec(await txt('#f-cnt')) ?? [])[1];
  await open('ong pvc binh minh'); await tab2();
  const c0 = await cnt(), pf4 = await det('9-1.6');
  await pg.click('#' + pf4 + 'split'); await w(400);
  ok(/Ống PVC Bình Minh Ø9\/1\.6/.test(await txt('[data-testid=split-box]')) && /1 loại → 1 hàng mới/.test(await txt('[data-testid=split-box]')), 'Tách Ø9/1.6: xem trước hàng mới (tên, mã, tồn chuyển, giá lẻ)');
  await pg.focus('[data-testid=split-box]'); await kb.press('Control+Enter'); await w(500);
  ok(/Đã tách Ống PVC Bình Minh → 1 hàng thường · phiếu RH-\d{4}/.test(await toast()) && !(await pg.locator('[data-testid=ed]').count()), 'Ctrl+Enter tách → về danh sách, báo phiếu Rã hàng + Hoàn tác');
  await pg.fill('#q', 'ong pvc binh minh'); await w(300);
  ok(await pg.evaluate(() => [...document.querySelectorAll('#sp-t tbody tr[data-id^="p"]')].some((r) => /PVC-BM-9-16/.test(r.textContent))), 'hàng mới mã PVC-BM-9-16 (Ống PVC Bình Minh Ø9/1.6) có trong danh sách');
  await pg.getByRole('button', { name: 'Hoàn tác' }).click(); await w(400);
  await open('ong pvc binh minh'); await tab2();
  ok(await cnt() === c0, 'Hoàn tác tách → hàng nhiều loại đủ ' + c0 + ' loại như cũ');
  await kb.press('Escape'); await w(300);
  await open('bu long luc giac'); await tab2();
  const nb = await cnt();
  await pg.click('#e-unvar'); await w(400);
  ok(new RegExp(`${nb} loại → ${nb} hàng mới`).test(await txt('[data-testid=split-box]')), `nút "Rã thành hàng thường…" → hộp Rã: ${nb} loại → ${nb} hàng mới`);
  await pg.focus('[data-testid=split-box]'); await kb.press('Control+Enter'); await w(500);
  ok(new RegExp(`Đã rã Bu lông lục giác.* → ${nb} hàng thường`).test(await toast()), 'rã → ' + nb + ' hàng thường, hàng cũ Lưu trữ');
  await pg.getByRole('button', { name: 'Hoàn tác' }).click(); await w(400);
  await open('keo dan');
  await pg.evaluate(() => document.getElementById('e-addv').click()); await w(400);
  ok(/Tồn 36 lon/.test(await txt('[data-testid=on-box]')), 'hàng thường + Thêm loại → hộp Chuyển: tồn vào loại đầu tiên');
  await pg.click('#on-a'); await w(150); await kb.press('ArrowDown'); await kb.press('Enter'); await w();
  await pg.fill('#on-v', '100g'); await kb.press('Control+Enter'); await w(600);
  await tab2();
  ok(/Đã chuyển Keo dán ống PVC thành hàng nhiều loại/.test(await toast()) && /^1\/1 loại/.test(await txt('#f-cnt')), 'Chuyển xong: hồ sơ mở lại là hàng nhiều loại, 1 loại 100g');
  await kb.press('Escape'); await w(300);

  /* ---------- hàng mới nhiều loại — gợi ý thuộc tính / giá trị, 1 thuộc tính: gõ giá trị = có loại (Khai loại gộp) ---------- */
  await kb.press('Alt+a'); await w(300);
  await pg.fill('#e-name', 'Hàng thử lưới'); await pg.evaluate(() => document.getElementById('e-addv').click()); await w(); await tab2();
  ok(await pg.locator('[data-testid=v-guide]').isVisible() && /Chọn thuộc tính/.test(await txt('[data-testid=v-guide]')) && await pg.locator('[data-testid=v-guide] [id^=sa-]').count() > 0, '(D4) chưa có thuộc tính: gợi ý thuộc tính');
  await pg.click('[data-testid=v-guide] [id^=sa-]:not(#sa-pre)'); await w(300);
  ok((await act()) === 'v1-add' && !(await pg.locator('[data-testid=sug]').count()), 'bấm gợi ý thuộc tính → con trỏ ở ô giá trị; gợi ý chưa bung khi chỉ đặt con trỏ (?-3 / G-2)');
  await pg.click('#v1-add'); await w();
  ok(await pg.locator('[data-testid=sug] [id^=sg-]').count() > 0 && !/Danh mục:/.test(await txt('[data-testid=sug]')), 'bấm ô → gợi ý một hàng chip (không nhãn)');
  await pg.click('#sg-0'); await w(); await pg.click('#sg-0'); await w();
  ok(/^2\/2 loại/.test(await txt('#f-cnt')) && await pg.locator('[data-testid=v1-vals] [id^=v1-]').count() === 2 && (await act()) === 'v1-add', '1 thuộc tính: bấm 2 gợi ý → 2 loại (khai = có bán), con trỏ vẫn ở ô');
  ok(!(await pg.locator('#k-mx').count()), '1 thuộc tính: không có nút Ma trận');
  await kb.press('Escape'); await w();
  ok(!(await pg.locator('[data-testid=sug]').count()) && await pg.locator('[data-testid=ed]').isVisible(), 'Esc lần 1: chỉ đóng gợi ý, hồ sơ vẫn mở');
  ok(await noH(), 'không tràn ngang (khối Khai loại)');
  await kb.press('Escape'); await w(); await kb.press('Escape'); await w(300);
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
