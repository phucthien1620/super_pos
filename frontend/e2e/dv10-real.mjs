/* DV-10 trên MÁY CHỦ THẬT ("đồng ý DV-10" C1–C5), Chủ · 1440 / 390 (+ đo tràn 320): C1 tiếp nhận mặc định "Hẹn sau khi kiểm tra" (phiếu in "sẽ báo lại") · Đổi hẹn ·
   C2 Gửi ra ngoài (tiền xe khách chịu) → chờ báo giá → ghi báo giá bên ngoài → báo giá khách → đồng ý (hỏi hẹn trả) → ngoài sửa → nhận về · trả khách: HĐ có dòng tiền xe
   · C3 hộp ghi gọi khách (nhắc tự điền) · C4 chip có đếm, ← →, Mới cập nhật trước · C5 linh kiện mua ngoài (không trừ tồn) → Chờ mua linh kiện. Tên / số là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, d = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv'), dm = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const get = async (no) => (await call('GET', 'svc/sc?q=' + no)).find((x) => x.no === no);
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844], [320, 700]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (x) => x.accept());
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const open = async (no) => { await pg.evaluate((n) => { location.hash = '#/dich-vu?sc=' + n; }, no); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${no}"]`); await w(); } };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
    /* C1 tiếp nhận */
    await pg.evaluate(() => { location.hash = '#/dich-vu'; }); await w(1500); await esc();
    await pg.click('#sc-new'); await w(500);
    ok(await pg.inputValue('[id^=sn-hens]') === '' && /sẽ báo lại sau khi kiểm tra/.test(await pg.getByTestId('sn-henx').innerText()), `${W}: C1 tiếp nhận mặc định "Hẹn sau khi kiểm tra"`);
    await esc();
    const s = await call('POST', 'svc/sc', { name: `Chị Mai DV10 ${W} ${T}`, phone: '0912 ' + String(T).slice(-3) + ' ' + String(W).slice(-3), hen: '', items: [{ name: 'Máy khoan DV10', kind: 'sc', tt: 'Không chạy' }, { name: 'Máy mài DV10', kind: 'sc', tt: 'Kêu' }] });
    const card = pg.locator(`[data-it="${s.no}-1"]`), card2 = pg.locator(`[data-it="${s.no}-2"]`);
    await call('POST', `svc/sc/${s.no}/step`, { i: 0, a: 'kiem' }); await call('POST', `svc/sc/${s.no}/step`, { i: 1, a: 'kiem' });
    await open(s.no);
    ok(/hẹn sau khi kiểm tra/.test(await pg.getByTestId('sc-hen').innerText()), `${W}: C1 phiếu ghi "hẹn sau khi kiểm tra"`);
    /* C2 gửi ra ngoài */
    await card.locator('[data-go=ngoai]').click(); await w();
    ok(await pg.getByTestId('g-form').isVisible() && await pg.locator('#g-xa').count() === 1, `${W}: C2 "Gửi ra ngoài" có ô tiền xe dự kiến, ai chịu, cách báo`);
    await pg.selectOption('#g-to', 'new'); await pg.fill('#g-new', 'Thợ Bảy DV10'); await pg.click('[data-c6=cg]'); await pg.fill('#g-xa', '50000'); await pg.locator('#g-xa').press('Tab'); await w(200);
    ok(/thu 50\.000đ tiền xe khi trả máy/.test(await pg.getByTestId('g-xedue').innerText()), `${W}: C2 khách chịu → báo "thu 50.000đ tiền xe khi trả máy, kể cả khi không sửa"`);
    ok(await fit(), `${W}: hộp Gửi ra ngoài không tràn`);
    await pg.click('[data-gt="0"]').catch(() => {}); await pg.click('[data-gp="0"]').catch(() => {});
    await pg.click('#g-ok'); await w(1200);
    ok(/Chờ đóng gói/.test(await card.getByTestId('it-ngoai').innerText()) && /chưa có tiền công[\s\S]*Bên ngoài báo giá/.test(await card.getByTestId('it-out').innerText()) /* DV-16 D1 khối "Ở ngoài" */ && /tiền xe 50\.000đ/.test(await card.getByTestId('it-xe').innerText()), `${W}: C2 → Đang ở ngoài · chờ báo giá; phải thu tiền xe 50.000đ`);
    await card.locator('[data-go=ngbg]').click(); await w(); await kb.press('Enter'); await w(200);
    ok(/Ghi bên ngoài báo gì/.test(await pg.getByTestId('ng-form').innerText()) && await pg.evaluate(() => document.activeElement?.id === 'ng-t'), `${W}: C2 thiếu nội dung → báo lỗi, focus ô`);
    await kb.type('Thay cuộn dây, công 250.000'); await kb.press('Enter'); await w(1200);
    ok(/Thay cuộn dây/.test(await card.getByTestId('it-ngbg').innerText()) && (await get(s.no)).items[0].st === 'kiem', `${W}: C2 ghi báo giá bên ngoài → về bước lập báo giá khách`);
    /* C5 linh kiện mua ngoài trong báo giá (món 2) */
    await card2.locator('[data-go=bg]').click(); await w();
    await pg.fill('#bg-kt', 'Mòn chổi than'); await pg.fill('#bg-c', '100000'); await pg.click('#bg-ad'); await w(200);
    ok(await pg.evaluate(() => document.activeElement?.id === 'ad-n-0'), `${W}: C5 "+ Linh kiện ngoài danh mục" → focus ô tên`);
    await pg.click('#bg-ok'); await w(200);
    ok(/cần tên và giá/.test(await pg.getByTestId('bg-form').innerText()), `${W}: C5 thiếu tên / giá → báo lỗi`);
    await pg.fill('#ad-n-0', 'Chổi than Makita CB-325'); await pg.fill('#ad-g-0', '60000'); await pg.locator('#ad-g-0').press('Tab'); await pg.fill('#ad-v-0', '35000'); await pg.locator('#ad-v-0').press('Tab'); await w(200);
    ok(/160\.000đ/.test(await pg.getByTestId('bg-sum').innerText()), `${W}: C5 tổng khách trả có linh kiện mua ngoài (160.000đ)`);
    ok(await fit(), `${W}: hộp báo giá không tràn`);
    await pg.click('#bg-ok'); await w(1200);
    const it2 = (await get(s.no)).items[1];
    ok(it2.st === 'bg' && it2.lk[0].pid === '' && it2.lk[0].von === 35000, `${W}: C5 lưu linh kiện mua ngoài (không mã hàng), có vốn`);
    await card2.locator('[data-go=dong]').click(); await w(); await pg.click('[data-go=ok2]'); await w(500);
    if (await pg.locator('[data-modal]').count()) { await kb.press('Enter'); await w(1200); }
    ok((await get(s.no)).items[1].st === 'lk' && await card2.locator('[data-go=colk]').count() === 1, `${W}: C5 khách đồng ý → Chờ mua linh kiện, có nút "Đã có linh kiện"`);
    /* C2 tiếp: báo giá khách → đồng ý + hỏi hẹn trả → ngoài sửa → nhận về */
    await call('POST', `svc/sc/${s.no}/step`, { i: 0, a: 'bg', cong: 300000, lk: [], amts: [], kt: 'Cháy cuộn dây' }); await open(s.no);
    await card.locator('[data-go=dong]').click(); await w();
    ok(await pg.inputValue('#ask-hen') === d(3), `${W}: C1 khách đồng ý → hỏi hẹn trả (mặc định +3 ngày)`);
    await pg.fill('#ask-hen', d(4)); await pg.click('[data-go=ok2]'); await w(500); if (await pg.locator('[data-modal]').count()) { await kb.press('Enter'); await w(1200); }
    const s2 = await get(s.no);
    ok(s2.hen === d(4) && s2.items[0].st === 'hang' && s2.items[0].ext.ph === 'sua', `${W}: C2 đồng ý → hẹn trả ${dm(d(4))}, món về "Đang ở ngoài · đang sửa"`);
    await call('POST', `svc/sc/${s.no}/step`, { i: 0, a: 've', kq: 'sua', scan: 'q' }); await open(s.no);
    /* C3 ghi gọi khách */
    await card.locator('[data-go=goi]').click(); await w();
    await pg.check(`input[name=kq-0][value=kn]`); await w(100);
    ok(await pg.inputValue('#call-n') === d(1), `${W}: C3 "Không nghe máy" → nhắc lại tự điền ngày mai`);
    await pg.fill('#call-note', 'lần 1'); await kb.press('Enter'); await w(1200);
    ok(/1 lần · lần cuối: Không nghe máy/.test(await card.getByTestId('it-calls').innerText()), `${W}: C3 Enter lưu, món ghi "1 lần · lần cuối: Không nghe máy"`);
    /* C1 đổi hẹn */
    await pg.click('#sc-hen-e'); await w(); await pg.fill('#sc-hen-d', d(5)); await kb.press('Enter'); await w(1200);
    ok((await get(s.no)).hen === d(5), `${W}: C1 Đổi hẹn → ${dm(d(5))}`);
    /* C3 bổ sung: hẹn lấy → Dời hẹn (đếm lần dời) · 3 lần gọi không được → Nhắc lấy lần cuối + tin mẫu · chip Có hẹn */
    await call('POST', `svc/sc/${s.no}/step`, { i: 0, a: 'goi', kq: 'hen', d: d(2) }); await open(s.no);
    ok(new RegExp(`hẹn lấy ${dm(d(2)).replace('/', '\\/')}`).test(await card.getByTestId('it-lay').innerText()), `${W}: C3bs đã báo · hẹn lấy ${dm(d(2))}`);
    await card.locator('[data-go=doih]').click(); await w();
    ok(/Dời hẹn \(đang hẹn/.test(await pg.getByTestId('call-form').innerText()) && await pg.inputValue('#call-d') !== '', `${W}: C3bs "Dời hẹn" mở hộp chọn ngày mới`);
    await pg.fill('#call-d', d(4)); await kb.press('Enter'); await w(1200);
    ok(/\(dời 1 lần\)/.test(await card.getByTestId('it-lay').innerText()), `${W}: C3bs dời → "hẹn lấy ${dm(d(4))} (dời 1 lần)", nhật ký giữ lần cũ`);
    for (let k = 0; k < 2; k++) await call('POST', `svc/sc/${s.no}/step`, { i: 0, a: 'goi', kq: 'kn' });
    await open(s.no);
    ok(await card.getByTestId('it-last').isVisible() && /đã sửa xong/.test(await card.locator('[data-last]').inputValue()), `${W}: C3bs gọi 3 lần không được → gợi ý "Nhắc lấy lần cuối" + tin mẫu`);
    ok(await card.getByTestId('it-bohint').count() === 0 && (await get(s.no)).items[0].st === 'xong', `${W}: C3bs chưa tới 30 ngày: không gợi ý khách bỏ, không tự đổi trạng thái`);
    /* C4 chip + sắp xếp */
    const chips = pg.getByTestId('sc-chips');
    ok(/Tất cả\s+\d+/.test(await chips.innerText()) && /Đang sửa\s+[1-9]/.test(await chips.innerText()) && /Cần làm trước/.test(await pg.getByTestId('sc-so').innerText()), `${W}: C4 · SCX-1 5 chip có đếm (chờ linh kiện thuộc Đang sửa), mặc định "Cần làm trước"`);
    if (W >= 1024) {
      await pg.getByTestId('sc-so').click(); await pg.click('[data-so=up]'); await w(300);
      ok((await pg.locator('[data-sc]').first().getAttribute('data-sc')) === s.no && /cập nhật .* · Chủ/.test(await pg.locator('[data-sc]').first().innerText()), `${W}: C4 phiếu vừa sửa lên đầu, ghi "cập nhật … · Chủ"`);
      await pg.focus('[data-g=all]'); await kb.press('ArrowRight'); await w(300);
      ok(await pg.evaluate(() => document.activeElement?.dataset.g === 'nhan'), `${W}: C4 → sang chip kế, focus theo`);
      await pg.getByTestId('sc-gx').click(); await pg.click('[data-g=lk]'); await w(300);
      ok(await pg.locator(`[data-sc="${s.no}"]`).count() === 1, `${W}: C4 chip "Chờ linh kiện" có phiếu này`);
      await pg.getByTestId('sc-gx').click(); await pg.click('[data-g=co]'); await w(300);
      ok(await pg.locator(`[data-sc="${s.no}"]`).count() === 1 && /hẹn lấy/.test(await pg.locator(`[data-sc="${s.no}"]`).innerText()), `${W}: C3bs chip "Có hẹn" có phiếu, dòng ghi hẹn lấy`);
      await pg.click('[data-g=all]'); await pg.getByTestId('sc-so').click(); await pg.click('[data-so=call]'); await w(300);
      ok(/Cần gọi hôm nay/.test(await pg.getByTestId('sc-so').innerText()), `${W}: C3bs sắp xếp "Cần gọi hôm nay"`);
      await pg.getByTestId('sc-so').click(); await pg.click('[data-so=can]'); await w(200);
    }
    /* trả khách món 1: HĐ có tiền xe */
    await pg.getByTestId('sc-tra').click(); await w(400);
    await pg.fill('#tr-sc', s.no); await pg.fill('#tr-q', `${s.no}-1`); await kb.press('Enter'); await w(200);
    await pg.click('#tr-ok'); await w(1500);
    const vg = pg.getByRole('button', { name: /Xem giỏ/ });
    if (W < 1024 && await vg.count() && await vg.first().isVisible()) { await vg.first().click(); await w(500); }
    const cart = await pg.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('[data-testid=line] input')].map((e) => e.value).join(' ')); /* TTN-1: thành tiền dòng giỏ là ô nhập */
    ok(/Tiền xe gửi sửa ngoài/.test(cart) && /50\.000/.test(cart) && /300\.000/.test(cart), `${W}: C2 trả khách → giỏ POS có công 300.000 + tiền xe 50.000`);
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-go]'); await pg.click('[data-testid=rcp-go]'); await w(1500); await esc();
    ok((await get(s.no)).items[0].st === 'tra', `${W}: lập HĐ → món đã trả`);
    /* C6 gửi NCC: 2 món cùng NCC, đóng gói (cần ảnh) → gửi theo lô (mã vận đơn, cửa hàng chịu tiền xe) → NCC đã nhận → NCC gửi về (khách chịu) → nhận về */
    const g = await call('POST', 'svc/sc', { name: `Anh Lộc DV10 ${W} ${T}`, phone: '0903 ' + String(T).slice(-3) + ' ' + String(W + 7).slice(-3), hen: '', items: [{ name: 'Máy cắt C6', kind: 'sc', tt: 'Cũ' }, { name: 'Máy mài C6', kind: 'sc', tt: 'Cũ' }] });
    for (const i of [0, 1]) for (const [a, b] of [['kiem', {}], ['bg', { cong: 100000, lk: [], amts: [], kt: 'Hỏng' }], ['dong', { who: '' }], ['gui', { to: 'NCC C6 ' + T, c6: 'cg' }]]) await call('POST', `svc/sc/${g.no}/step`, { i, a, ...b });
    await open(g.no);
    const g1 = pg.locator(`[data-it="${g.no}-1"]`);
    ok(/Chờ đóng gói/.test(await g1.getByTestId('it-c6').innerText()) && await pg.click('[data-g=out]').then(() => pg.locator('[data-testid=sc-out] [data-g=cg]').innerText()).then(async (t) => { await pg.click('[data-g=all]'); return /[1-9]/.test(t); }) /* DV-16 D4 hàng con Ở ngoài */, `${W}: C6 món chờ đóng gói, chip "Chờ gửi" có đếm`);
    { const t = await g1.getByTestId('it-st').innerText(); ok(t === 'Chờ đóng gói', `${W}: GN-1 nhãn món còn ở tiệm "${t}" (trước: Đang ở hãng / thợ ngoài)`); }
    await g1.locator('[data-go=c6-dg]').click(); await w(); await pg.check('[data-lo]'); await pg.click('#c6-ok'); await w(1000);
    ok(/ảnh tình trạng/.test(await pg.locator('[role=status], [data-testid=toast-err]').allTextContents().then((x) => x.join(' '))), `${W}: C6 chưa có ảnh → máy chủ chặn đóng gói`);
    await pg.setInputFiles(`[data-it="${g.no}-1"] [data-testid=it-ph-0-file]`, [{ name: 'a.png', mimeType: 'image/png', buffer: PNG }]).catch(() => {});
    await pg.setInputFiles(`[data-it="${g.no}-2"] [data-testid=it-ph-1-file]`, [{ name: 'a.png', mimeType: 'image/png', buffer: PNG }]).catch(() => {}); await w(2000);
    await esc(); await open(g.no);
    await g1.locator('[data-go=c6-dg]').click(); await w(); await pg.check('[data-lo]'); await pg.click('#c6-ok'); await w(1200);
    ok((await get(g.no)).items.every((x) => x.ext.c6 === 'dg'), `${W}: C6 đóng gói cả lô 2 món`);
    await g1.locator('[data-go=c6-di]').click(); await w(); await pg.click('#c6-ok'); await w(200);
    ok(/mã vận đơn hoặc SĐT/.test(await pg.getByTestId('c6-form').innerText()) && await pg.evaluate(() => document.activeElement?.id === 'c6-mvd'), `${W}: C6 gửi thiếu mã vận đơn / SĐT → báo lỗi, focus ô`);
    await pg.fill('#c6-nx', 'Xe Phương Trang'); await pg.fill('#c6-mvd', 'PT-' + T); await pg.fill('#c6-xa', '40000'); await pg.locator('#c6-xa').press('Tab'); await pg.click('[data-xby=ch]'); await pg.check('[data-lo]'); await w(200);
    ok(/phiếu chi Sổ quỹ 40\.000đ/.test(await pg.getByTestId('c6-xenote').innerText()), `${W}: C6 cửa hàng chịu tiền xe → báo lập phiếu chi`);
    ok(await fit(), `${W}: hộp gửi đi không tràn`);
    await kb.press('Control+Enter'); await w(1200);
    const gg = await get(g.no);
    ok(gg.items.every((x) => x.ext.c6 === 'di' && x.ext.mvd === 'PT-' + T) && gg.items[1].ext.lo?.length === 2, `${W}: C6 gửi theo lô: 2 món Đang chuyển đi, chung mã vận đơn`);
    await g1.locator('[data-go=c6-ncc]').click(); await w(); await pg.fill('#c6-pn', 'TN-' + T); await kb.press('Control+Enter'); await w(1200);
    await g1.locator('[data-go=c6-ve]').click(); await w(); await pg.fill('#c6-mvd', 'PV-' + T); await pg.fill('#c6-xa', '30000'); await pg.locator('#c6-xa').press('Tab'); await pg.click('[data-xby=kh]'); /* SN-1: mặc định Cửa hàng chịu */ await pg.focus('#c6-xa'); await kb.press('Control+Enter'); await w(1200);
    ok(/Đang chuyển về/.test(await g1.getByTestId('it-c6').innerText()) && /tiền xe 30\.000đ/.test(await g1.getByTestId('it-xe').innerText()), `${W}: C6 NCC gửi về, khách chịu tiền xe về → phải thu 30.000đ khi trả`);
    await g1.locator('[data-go=ve]').click(); await w(); await pg.fill('#v-q', `${g.no}-1`); await pg.press('#v-q', 'Enter'); await w(200);
    await pg.click('[data-kq=sua]').catch(() => {}); await pg.click('#v-ok'); await w(1200);
    ok((await get(g.no)).items[0].st === 'xong', `${W}: C6 nhận về (quét tem) → Xong`);
    ok(await fit(), `${W}: không tràn ngang`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dv10-${W}.png` }).catch(() => {});
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/dv10-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
