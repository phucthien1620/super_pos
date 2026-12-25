/* O-1…O-5 (dữ liệu giả, "đồng ý O-1…O-6", 2026-10-26; DUYỆT WIREFRAME Hàng hoá · O-1…O-5) · 1440 · 390:
   O-1 Tìm loại / hộp chọn loại / bán theo dải: "b 5" khớp đầu số (mờ, xếp dưới), "b 52" đúng số · O-3 bấm chip lọc không làm cột / chip nhảy
   · O-2 Khung & giá: Vốn, Đã áp?, thanh nhắc, "≠ khung", áp vốn · O-4 ✎ sửa thuộc tính tại Khai loại, thuộc tính mới đủ trường
   · O-5 Bộ so giá: gợi ý bộ, tạo từ gợi ý, chặn trùng tập dòng, tên tự gợi ý, tìm nguồn theo tên dòng. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const D = W > 760, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const hash = async (h) => { await ev(() => { location.hash = '#/'; }); await w(); await ev((h) => { location.hash = h; }, h); await w(400); };
  const open = async (q) => { await hash('#/hang-hoa'); await pg.fill('#q', q); await w(); await pg.press('#q', 'Enter'); await w(500); if (!D) { await pg.click('#tab-loai'); await w(); } };
  const noH = () => ev(() => document.documentElement.scrollWidth <= innerWidth + 1);
  await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* ---------- O-1 POS: bán theo dải + hộp chọn loại ---------- */
  await pg.locator('#q').click(); await pg.fill('#q', 'b 5'); await w(); await kb.press('Enter'); await w(400);
  ok((await pg.getByTestId('band-pre').count()) === 1, 'O-1 POS "b 5" Enter: hộp chọn loại báo "Chưa có số đúng" (khớp đầu số)');
  await kb.press('Escape'); await w();
  /* O-1 sửa 2026-10-26: thuộc tính số thường (không phải kiểu Số) — ô tìm POS → hộp chọn loại giữ từ số gõ dở */
  await pg.locator('#q').click(); await pg.fill('#q', 'bu long m8 3'); await w(); await kb.press('Enter'); await w(400);
  ok(/3/.test(await pg.inputValue('#v-f').catch(() => '')) && await ev(() => document.querySelectorAll('tr[data-pre]').length > 0), 'O-1 ô tìm "bu long m8 3" → hộp chọn loại: ô lọc giữ "3", loại M8 dài 3x khớp đầu số');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  await pg.locator('#q').click(); await pg.fill('#q', 'day cuaro'); await w(); await kb.press('Enter'); await w(400);
  if (await pg.locator('#v-f').count()) {
    await pg.fill('#v-f', 'b 5'); await w(300);
    const r = await ev(() => ({ pre: document.querySelectorAll('tr[data-pre]').length, all: document.querySelectorAll('tr.vtr').length, note: !!document.querySelector('[data-testid=v-pre]') }));
    ok(r.pre > 0 && r.note, 'O-1 hộp chọn loại lọc "b 5": loại khớp đầu số mờ + ghi chú ' + JSON.stringify(r));
    await pg.fill('#v-f', 'b 52'); await w(300);
    ok(await ev(() => !document.querySelector('tr[data-pre]') && document.querySelectorAll('tr.vtr').length > 0), 'O-1 "b 52": chỉ loại đúng số, không mờ');
  } else ok(false, 'O-1 không mở được hộp chọn loại (#v-f)');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }

  /* ---------- Hàng hoá: Dây cuaro ---------- */
  await open('day cuaro bando');
  await pg.fill('#v-q', 'b 5'); await w(300);
  ok((await pg.getByTestId('v-pre').count()) === 1 && /^\d+\/\d+ loại$/.test((await pg.getByTestId('v-n').textContent()).trim()), 'O-1 Tìm loại "b 5": dòng mờ khớp đầu số + ghi chú; O-3 chữ đếm "n/N loại"');
  await pg.fill('#v-q', 'b 52'); await w(300);
  ok(!(await pg.getByTestId('v-pre').count()), 'O-1 Tìm loại "b 52": không còn dòng khớp đầu số');
  await pg.fill('#v-q', ''); await w(300);
  if (D) {
    const geo = () => ev(() => { const b = document.querySelector('[data-testid=f-bar]').getBoundingClientRect(); return { c: [...document.querySelectorAll('[data-testid=v-t] thead th')].map((x) => Math.round(x.getBoundingClientRect().width)).join(','),
      ch: [...document.querySelectorAll('[data-testid=f-bar] button[aria-pressed]')].slice(0, 4).map((x) => { const r = x.getBoundingClientRect(); return Math.round(r.left - b.left) + ':' + Math.round(r.top - b.top); }).join(','), n: Math.round(document.querySelector('[data-testid=v-n]').getBoundingClientRect().width) }; });
    const g0 = await geo(); await pg.locator('[data-testid=f-bar] button[aria-pressed]').nth(1).click(); await w(300); const g1 = await geo();
    ok(g0.c === g1.c && g0.ch === g1.ch && g0.n === g1.n, 'O-3 bấm chip lọc: độ rộng cột, vị trí chip, chữ đếm giữ nguyên ' + JSON.stringify([g0, g1]));
    await pg.click('#v-clr'); await w();
  }
  /* O-2 */
  if (!D) { await pg.click('#tab-hang').catch(() => {}); await w(); await pg.click('#tab-loai').catch(() => {}); await w(); }
  ok(!(await pg.getByTestId('kh-off').count()) && await ev(() => [...document.querySelectorAll('[data-testid=kh-st]')].every((x) => /đã áp/.test(x.textContent))), 'O-2 khung khớp bảng loại: mọi dải "✔ đã áp", không thanh nhắc');
  await pg.fill('#kh-a-0', '27.000'); await w(300);
  if (D) { await pg.fill('#v-q', 'a 25'); await w(300); } /* bảng loại hiện 40 dòng đầu: lọc đúng loại thuộc dải vừa sửa */
  ok((await pg.getByTestId('kh-off').count()) === 1 && /● \d+ chưa áp/.test(await pg.getByTestId('kh-st').first().innerText()) && (!D || (await pg.getByTestId('v-off').count()) > 0), 'O-2 sửa giá dải: "● n chưa áp", thanh nhắc' + (D ? ', bảng loại "≠ khung"' : ''));
  await pg.fill('#kh-c-0', '15.000'); await w(200);
  await pg.click('#kh-pv'); await w();
  ok(/vốn: \d+ loại/.test(await pg.getByTestId('kh-sum').innerText()), 'O-2 xem trước áp: có số loại được điền vốn');
  await pg.click('#ap-ok'); await w(300);
  if (D) { await pg.fill('#v-q', 'a 25'); await w(300); }
  ok(!(await pg.getByTestId('kh-off').count()) && (!D || !(await pg.getByTestId('v-off').count())), 'O-2 áp xong: hết thanh nhắc, hết "≠ khung"');
  ok(await noH(), 'Hàng hoá: không tràn ngang');
  /* O-4: ✎ sửa thuộc tính tại Khai loại · thuộc tính mới đủ trường */
  await open('ong pvc binh minh');
  await pg.getByTestId('a-ed').first().click(); await w();
  ok(/Sửa thuộc tính/.test(await pg.locator('[data-modal]').last().textContent()) && (await pg.getByTestId('na-use-n').count()) === 1 && (await pg.locator('#na-suf').count()) === 1 && (await pg.locator('#na-syn').count()) === 1, 'O-4 ✎: form sửa tại chỗ (hậu tố, tên gọi khác…), báo đang dùng ở n hàng');
  await kb.press('Escape'); await w();
  await pg.click('[data-testid=e-newattr]'); await w();
  ok(/Thuộc tính dùng chung mới/.test(await pg.locator('[data-modal]').last().textContent()) && (await pg.locator('#na-kind-so').count()) === 1 && (await pg.locator('#na-sp').count()) === 1 && (await pg.locator('#na-set').count()) === 1, 'O-4 thuộc tính mới: đủ trường (kiểu, hậu tố, cách khoảng, bộ giá trị)');
  await pg.fill('#na-lb', 'Công suất O4'); await pg.fill('#na-suf', 'W'); await pg.fill('#na-v', '5, 8'); await w();
  ok(/Ví dụ tên loại: 5W/.test(await pg.getByTestId('na-ex').innerText()) && (await pg.getByTestId('na-more').count()) === 1, 'O-4 xem trước "5W" + phần Nâng cao (mã SKU, tên gọi khác)');
  await pg.click('#na-ok'); await w(300);
  ok(/Đã thêm thuộc tính Công suất O4/.test(await toast()), 'O-4 tạo xong thuộc tính');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }

  /* ---------- O-5 Bộ so giá (POS, Chủ) ---------- */
  await hash('#/'); await pg.locator('#q').click(); await kb.press('Escape'); await pg.locator('body').click({ position: { x: 2, y: H - 80 } }); await kb.press('Alt+b'); await w(400);
  if (!D) { await pg.click('#pr-more'); await w(); }
  await pg.click('#pr-newset'); await w();
  ok((await pg.getByTestId('pr-sug').count()) === 1 && /Co PVC/.test(await pg.getByTestId('pr-sug').innerText()), 'O-5 hộp tạo bộ: có "Gợi ý bộ so giá" (dòng chung thuộc tính, cùng nhóm)');
  await pg.getByTestId('ps-lines').getByText('Co PVC', { exact: true }).click(); await w();
  const dis = await ev(() => document.querySelectorAll('[data-testid=ps-lines] input[disabled]').length);
  await pg.getByTestId('ps-lines').getByText('Tê PVC', { exact: true }).click(); await w();
  ok(/PVC/.test(await pg.inputValue('#ps-n')) && dis > 0, 'O-5 chọn dòng: tên tự gợi ý "' + (await pg.inputValue('#ps-n')) + '", ' + dis + ' dòng không ghép được bị khoá');
  await pg.click('#ps-save'); await w(500);
  if (!D) { await pg.click('#pr-more'); await w(); }
  await pg.click('#pr-newset'); await w();
  for (const l of ['Tê PVC', 'Co PVC']) await pg.getByTestId('ps-lines').getByText(l, { exact: true }).click();
  await w();
  ok((await pg.getByTestId('ps-dup').count()) === 1 && await pg.locator('#ps-save').isDisabled(), 'O-5 cùng tập dòng với bộ vừa lưu: "Đã có bộ …", khoá LƯU');
  await kb.press('Escape'); await w();
  if (D) { await pg.focus('#pr-f'); await kb.press('Alt+n'); } else await pg.click('#pr-more');
  await w(); await kb.type('te pvc'); await w();
  ok(await ev(() => [...document.querySelectorAll('[data-testid=pr-pick] [data-src]')].some((x) => x.dataset.src.startsWith('set:'))), 'O-5 tìm nguồn "te pvc" ra cả bộ so giá chứa dòng Tê PVC');
  ok(await noH(), 'POS: không tràn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
