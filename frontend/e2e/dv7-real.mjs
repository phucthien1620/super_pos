/* DV-7 trên MÁY CHỦ THẬT ("đồng ý DV-7C1…C5", wireframe dich-vu-7.html · t129): nhân viên ngoài đề nghị linh kiện (không giá, không công) →
   Chờ báo giá → Việc cần làm của Chủ mở sẵn khung báo giá (linh kiện điền sẵn) · Trả lại đề nghị kèm lý do · máy chủ chặn nhân viên báo giá ·
   B: nút Sửa / BH có số + hộp Món đang giữ (Alt+Z, Của tôi, ↑↓ Enter mở phiếu, Alt+Z lần nữa = tiếp nhận) · Việc "Xong · gọi khách" → Đã gọi khách. 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), { call: lan } = await asUser('Lan');
const T = Date.now() % 100000, hen = new Date(Date.now() + 3 * 864e5).toLocaleDateString('sv');
const mk = async (nm, ph) => { const s = await lan('POST', 'svc/sc', { name: nm, phone: ph, hen, items: [{ name: 'Máy bơm DV7 ' + T, kind: 'sc', tt: 'Kêu to', loi: 'rỉ nước' }] }); await lan('POST', `svc/sc/${s.no}/step`, { i: 0, a: 'kiem' }); return s.no; };
const st = (c, no, a, b = {}) => c('POST', `svc/sc/${no}/step`, { i: 0, a, ...b });
const code403 = (p) => p.then(() => 200, (e) => (/403|Chủ \/ Người nhà báo giá/.test(String(e)) ? 403 : String(e)));
{ /* máy chủ chặn */
  const no = await mk('Chặn DV7 ' + T, '0918 000 ' + String(T).slice(-3));
  ok(await code403(st(lan, no, 'bg', { cong: 100000, lk: [] })) === 403, 'máy chủ: nhân viên gọi báo giá → 403');
  await st(lan, no, 'de', { lk: [{ pid: 'keo', unit: 'lon', q: 1 }] });
  ok(await code403(st(lan, no, 'tl', { why: 'x' })) === 403, 'máy chủ: nhân viên trả lại đề nghị → 403');
}
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const txt = (sel) => pg.locator(sel).first().innerText().catch(() => '');
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dv7-${W}-${n}.png`, fullPage: true }) : null);
  const login = async (who) => {
    await ctx.clearCookies(); await pg.goto(BASE + '#/'); await pg.reload(); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
  };
  const open = async (no) => {
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, no); await w(400); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${no}"]`); await w(); }
  };
  const card = (no) => pg.locator(`[data-it="${no}-1"]`);
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const PH = '0919 ' + String(T).slice(-3) + ' ' + String(W).slice(-3);
  try {
    const A = await mk(`Chú Bảy ${W} ${T}`, PH), B = await mk(`Anh Tâm ${W} ${T}`, PH);
    await st(lan, B, 'de', { lk: [{ pid: 'keo', unit: 'lon', q: 1 }], note: 'tụ yếu' });
    const C = await mk(`Cô Lan ${W} ${T}`, PH); await st(lan, C, 'kh');
    /* 1 · nhân viên đề nghị */
    await login('Lan'); await open(A);
    ok(await card(A).locator('[data-go=de]').count() === 1 && !(await card(A).locator('[data-go=bg]').count()), `${W}: nhân viên: nút ĐỀ NGHỊ LINH KIỆN, không có Báo giá`);
    await card(A).locator('[data-go=de]').click(); await w(400);
    ok(!(await pg.locator('#bg-c').count()) && await pg.getByTestId('de-form').isVisible(), `${W}: khung đề nghị không có ô tiền công`);
    await pg.fill('#de-loi', 'kẹt cánh quạt'); await pg.click('#de-l'); await kb.type('keo'); await w(500); /* DV-9C7 lỗi kiểm tra được bắt buộc */
    const opt = await txt('#de-l-l [role=option]');
    ok(/còn|hết/.test(opt) && !/\dđ/.test(opt), `${W}: gợi ý linh kiện có còn / hết, không có giá · ${opt.replace(/\s+/g, ' ').slice(0, 60)}`);
    await kb.press('Enter'); await w(300);
    await pg.fill('#de-note', 'nên thay cả bộ'); await kb.press('Control+Enter'); await w(1000);
    ok(/Chờ báo giá/.test(await card(A).getByTestId('it-st').innerText()) && /Lan.*nên thay cả bộ/.test(await txt(`[data-it="${A}-1"] [data-testid=it-de]`)), `${W}: Ctrl+Enter → Chờ báo giá, hiện đề nghị của Lan`);
    ok(await noX(), `${W}: phiếu không tràn`);
    /* 2 · hộp Món đang giữ */
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    await kb.press('Alt+z'); await w(900);
    const hl = await txt('[data-testid=hold-list]');
    ok(/Món đang giữ/.test(await txt('[data-modal]')) && await pg.isChecked('#hold-mine') && hl.includes(`${A}-1`) && hl.includes(`${C}-1`), `${W}: Alt+Z → Món đang giữ, Của tôi bật, có món của Lan`);
    ok(/^Xong/.test(await txt('[data-testid=hold-list] [data-hg]')), `${W}: nhóm Xong · chờ gọi khách lên đầu`);
    ok(await pg.evaluate(() => [...document.querySelectorAll('[data-hold]')].every((x) => x.scrollWidth <= x.clientWidth + 1)) && await noX(), `${W}: dòng món không tràn`);
    await shot('hold');
    await kb.press('Alt+z'); await w(800);
    ok(/Tiếp nhận/.test(await txt('[data-modal]')) && !/Món đang giữ/.test(await txt('[data-modal]')), `${W}: Alt+Z lần nữa → hộp tiếp nhận`);
    await esc(); await kb.press('Alt+z'); await w(800);
    const idx = await pg.locator('[data-hold]').evaluateAll((xs, c) => xs.findIndex((x) => x.dataset.hold === c), `${A}-1`);
    for (let k = 0; k < idx; k++) await kb.press('ArrowDown');
    await kb.press('Enter'); await w(1800);
    ok(/dich-vu\?sc=/.test(await pg.evaluate(() => location.hash)) && await card(A).isVisible(), `${W}: ↓ Enter mở đúng phiếu ${A} ở Dịch vụ`);
    /* 3 · Chủ báo giá từ Việc cần làm */
    await login('Chủ');
    const nb = +(await pg.locator('[data-testid=topbar] [data-testid=tb-tra] .badge-dot').innerText().catch(() => '0')); /* PSX-1: số gộp trên Tra cứu ▾ */
    if (W >= 640) ok(nb >= 3, `${W}: nút Sửa / BH có số món cần làm (${nb})`);
    await kb.press('Alt+j'); await w(900);
    const row = pg.locator(`[data-rid="cb${A}-1"]`);
    ok(/Chờ báo giá/.test(await row.innerText().catch(() => '')) && /nên thay cả bộ/.test(await row.innerText().catch(() => '')), `${W}: Việc cần làm: Chờ báo giá ${A}-1 (người đề nghị + ghi chú)`);
    ok(await pg.locator(`[data-rid="gk${C}-1"]`).count() === 1, `${W}: Việc cần làm: Xong · gọi khách ${C}-1`);
    await row.getByTestId('rem-go').click(); await w(2200);
    if (W < 1024 && !(await pg.getByTestId('bg-form').count())) { await pg.click(`[data-sc="${A}"]`); await w(); }
    ok(await pg.locator('[data-testid=bg-form] [data-lk=keo]').count() === 1, `${W}: mở sẵn khung báo giá, linh kiện điền sẵn`);
    if (W >= 1024) ok(await pg.evaluate(() => document.activeElement?.id === 'bg-c'), `${W}: con trỏ ở Tiền công`);
    await pg.fill('#bg-c', '150000'); await pg.click('#bg-ok'); await w(1200);
    ok(/Chờ khách duyệt/.test(await card(A).getByTestId('it-st').innerText()), `${W}: Chủ lưu báo giá → Chờ khách duyệt`);
    /* 4 · trả lại */
    await open(B);
    await card(B).locator('[data-go=tl]').click(); await w(400);
    await kb.type('kiểm lại tụ đề'); await kb.press('Enter'); await w(1200);
    ok(/Kiểm tra/.test(await card(B).getByTestId('it-st').innerText()) && /kiểm lại tụ đề/.test(await txt(`[data-it="${B}-1"] [data-testid=it-ret]`)), `${W}: Trả lại đề nghị → Kiểm tra, hiện lý do`);
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc(); await kb.press('Alt+z'); await w(900);
    ok(!(await pg.isChecked('#hold-mine')), `${W}: Chủ: Của tôi mặc định tắt`); await esc();
    /* 5 · Đã gọi khách */
    await kb.press('Alt+j'); await w(900);
    await pg.locator(`[data-rid="gk${C}-1"]`).getByTestId('rem-goi').click(); await w(1500);
    ok(!(await pg.locator(`[data-rid="gk${C}-1"]`).count()) && (await call('GET', 'svc/sc?q=' + C))[0].items[0].goi, `${W}: Đã gọi khách → ghi máy chủ, ẩn nhắc`);
    await esc();
    /* 6 · nhân viên chỉ thấy tổng */
    await login('Lan'); await open(A);
    const bgT = await txt(`[data-it="${A}-1"] [data-testid=it-bg]`);
    ok(/khách trả/.test(bgT) && (bgT.match(/\dđ/g) ?? []).length === 1, `${W}: nhân viên thấy tổng khách trả, không thấy tiền từng linh kiện · ${bgT.slice(0, 70)}`);
    await shot('nv');
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await shot('err'); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
