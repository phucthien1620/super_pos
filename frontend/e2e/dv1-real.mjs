/* DV-C1 sửa chữa / bảo hành trên MÁY CHỦ THẬT ("đồng ý DV-C1", wireframe sua-chua.html): tra BH theo SĐT khách lẻ trên HĐ (hạn chốt lúc bán) → tiếp nhận
   (BH + món nơi khác, bắt tình trạng) → Dịch vụ › Phiếu sửa / BH: kiểm tra, sửa tại tiệm (người sửa), báo giá công + linh kiện, khách đồng ý, xong → tem nội bộ / gửi ngoài
   (ẩn khách) → trả khách bắt quét (nhầm mã chặn, gõ tay + lý do) → giỏ POS 1 HĐ (đóng món, trừ kho linh kiện) · Việc cần làm "Sửa chữa" · chống tràn 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PH = `0915 ${String(T).padStart(5, '0').slice(0, 3)} ${String(T).padStart(5, '0').slice(3)}7`, NM = 'Chị Sửa ' + T;
const keo = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
await call('PUT', 'catalog/products/keo', { ...keo, warranty: '6 tháng', warrantyOwn: true });
const need = 24000, hd = (await call('POST', 'sales/invoices', { uid: 'dv1-' + T, cid: 'walk', walk: { name: NM, phone: PH }, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }],
  need, pay: { cash: need }, discount: { type: 'vnd', val: 0 } })).no;
await call('PUT', 'catalog/products/keo', { ...keo }); /* đổi lại cấu hình hàng: HĐ đã chốt 6 tháng */
const stockOf = async (pid) => (await call('GET', 'catalog')).products.find((p) => p.id === pid).stock;
const scOf = async (q) => (await call('GET', 'svc/sc?q=' + encodeURIComponent(q)));
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = (sel) => pg.evaluate((s) => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(s)].every((e) => e.scrollWidth <= e.clientWidth + 1), sel);
  const oneLine = (sel) => pg.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent).every((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size <= 1), sel);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dv1-${W}-${n}.png` }) : null);
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    /* 1 · tiếp nhận trên POS */
    await pg.evaluate(() => { location.hash = '#/?sc=new'; }); await w(800);
    ok(await pg.getByTestId('sc-new').isVisible() && await pg.evaluate(() => document.activeElement.id === 'sn-q'), `${W}: menu Tiếp nhận → hộp nổi trên POS, con trỏ ở ô tra`);
    await pg.fill('#sn-q', PH.replace(/\s/g, '')); await w(1200);
    const r0 = pg.locator(`[data-res="${hd}-0"]`);
    ok(/Còn BH đến/.test(await r0.innerText().catch(() => '')) && new RegExp(NM).test(await r0.innerText()), `${W}: tra SĐT khách lẻ (gõ liền) → HĐ ${hd}, còn BH (chốt lúc bán)`);
    await r0.getByRole('button', { name: 'Thêm' }).click(); await w();
    ok(await pg.locator('[data-ti="0"] [data-k=bh][aria-checked=true]').count() === 1 && (await pg.inputValue('#sn-name')) === NM, `${W}: còn hạn → Bảo hành, tên + SĐT điền từ HĐ`);
    await pg.click('[data-ti="0"] [data-k=sc]'); await w(200);
    ok(await pg.getByTestId('sn-pin').isVisible(), `${W}: đổi loại khác gợi ý → báo cần PIN`);
    await pg.click('[data-ti="0"] [data-k=bh]'); await w(200);
    await pg.click('#sn-free'); await w(200); await pg.fill('#sn-n-1', 'Quạt đứng mua nơi khác ' + T);
    ok(await pg.locator('[data-ti="1"] [data-k=bh]').isDisabled(), `${W}: món nơi khác không chọn được Bảo hành`);
    await kb.press('Control+Enter'); await w(600);
    ok(/Món 1: ghi tình trạng/.test(await pg.locator('[data-testid=sc-new] [role=alert]').innerText().catch(() => '')), `${W}: bắt tình trạng khi nhận`);
    await pg.fill('#sn-t-0', 'Lon móp nhẹ'); await pg.fill('#sn-t-1', 'Gãy 1 cánh');
    await pg.getByLabel('Phụ kiện kèm món 1').fill('Nắp'); await pg.getByLabel('Vị trí kệ món 1').fill('K2-03');
    ok(await noX('[data-modal]') && await oneLine('[data-testid=sc-new] .whitespace-nowrap'), `${W}: hộp tiếp nhận không tràn`);
    await shot('new');
    await kb.press('Control+Enter'); await w(1800);
    const s = (await scOf(NM)).find((x) => x.items.length === 2 && x.items[0].st === 'nhan');
    ok(s && s.items[0].kind === 'bh' && s.items[1].kind === 'sc' && s.items[0].hd === hd && s.rule.join() === '30,90,15', `${W}: máy chủ lưu ${s?.no}: BH theo ${hd} + SC, quy định 30/90/15`);
    if (!s) throw new Error('chưa tạo phiếu');
    const C1 = s.no + '-1', C2 = s.no + '-2';
    /* 2 · Dịch vụ › Phiếu sửa / BH */
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, s.no); await w(1500);
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${s.no}"]`); await w(); }
    ok(await pg.getByTestId('sc-det').isVisible() && /sửa \/ BH/i.test(await pg.locator('[data-pg=sc][aria-selected=true]').innerText()), `${W}: menu Dịch vụ mở tab Phiếu sửa / BH đúng phiếu`);
    const card = (c) => pg.locator(`[data-it="${c}"]`);
    if (W === 1440) {
      await card(C1).locator('[data-go=kiem]').click(); await w(800);
      await card(C1).locator('[data-go=sua]').click(); await w(600); await kb.press('1'); await kb.press('Enter'); await w(1000);
      ok(/Đang sửa/.test(await card(C1).getByTestId('it-st').innerText()) && /Người sửa/.test(await card(C1).innerText()), 'BH: kiểm tra → sửa tại tiệm (người sửa)');
      await card(C1).locator('[data-go=xong]').click(); await w(800);
      await card(C2).locator('[data-go=kiem]').click(); await w(800);
      await card(C2).locator('[data-go=bg]').click(); await w(300);
      await pg.fill('#bg-kt', 'phốt mòn'); await pg.fill('#bg-c', '150000'); await pg.fill('#bg-l', 'bang keo non'); await w(400); await kb.press('Enter'); await w(300);
      ok(await pg.locator('[data-lk="bang"]').count() === 1, 'báo giá: công + linh kiện chọn từ kho');
      await pg.click('#bg-ok'); await w(900);
      ok(/Chờ khách duyệt/.test(await card(C2).getByTestId('it-st').innerText()) && /Tiền công\s+150\.000/.test(await card(C2).innerText()), 'SC: Báo giá → Chờ khách duyệt (công 150.000 + Băng keo non)');
      await card(C2).locator('[data-go=dong]').click(); await w(300); await card(C2).locator('[data-go=ok2]').click(); await w(600); /* DV-8: hỏi cách khách báo trước */ await kb.press('1'); await kb.press('Enter'); await w(1000);
      await card(C2).locator('[data-go=xong]').click(); await w(900);
      ok(/Đã xong/.test(await card(C1).getByTestId('it-st').innerText()) && /Đã xong/.test(await card(C2).getByTestId('it-st').innerText()), 'cả 2 món Đã xong → hiện TRẢ KHÁCH');
      /* 3 · tem */
      await pg.getByTestId('sc-in').click(); await pg.getByTestId('sc-tem').click(); await w(500);
      const tn = await pg.getByTestId('tem-prev').innerText();
      ok(new RegExp(C1).test(tn) && /…\d{4}/.test(tn) && !tn.includes(PH) && /PK · /.test(tn), 'tem nội bộ: mã món, 4 số cuối SĐT, tem PK');
      await pg.click('[data-mau=ngoai]'); await w(200);
      const tg = await pg.getByTestId('tem-prev').innerText();
      ok(!tg.includes(NM) && !/…\d{4}/.test(tg) && !tg.includes(hd), 'tem gửi ngoài: không khách, không HĐ (mặc định)');
      ok(await noX('[data-modal]'), 'hộp in tem không tràn');
      await kb.press('Control+Enter'); await w(1200);
      ok((await scOf(s.no))[0].logs.some((l) => l.ev === 'tem'), 'in tem ghi nhật ký phiếu');
      /* 4 · trả khách: bắt quét */
      await pg.getByTestId('sc-tra').click(); await w(400);
      await pg.fill('#tr-sc', s.no); /* DV-3C3 bước Người nhận: có phiếu (quét mã phiếu tiếp nhận) */
      await pg.fill('#tr-q', 'SC999999-1'); await kb.press('Enter'); await w(200);
      ok(/KHÔNG thuộc/.test(await pg.getByTestId('tr-msg').innerText()), 'quét nhầm món phiếu khác → báo, không nhận');
      await kb.press('Control+Enter'); await w(200);
      ok(/Quét ít nhất 1 món/.test(await pg.getByTestId('tr-msg').innerText()), 'chưa quét món nào → chặn');
      await pg.fill('#tr-q', C1.toLowerCase()); await kb.press('Enter'); await w(200);
      await pg.fill('#tr-q', C2); await pg.click('#tr-tay'); await w(200); await pg.fill('#tr-why', 'tem rách'); await kb.press('Enter'); await w(200);
      ok(/trả 2 \/ 2/.test(await pg.getByTestId('tr-n').innerText()) && /✓ gõ tay/.test(await pg.locator(`[data-tr="${C2}"]`).innerText()), 'quét tem + gõ tay kèm lý do → đủ 2/2');
      const b0 = await stockOf('bang');
      await kb.press('Control+Enter'); await w(1500);
      const cart = await pg.locator('#cart-lines').innerText().catch(() => '');
      ok(/Công lắp \/ sửa/.test(cart) && /Băng keo non/.test(cart), 'có tiền → giỏ POS: dòng công + linh kiện');
      await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(800);
      const s2 = (await scOf(s.no))[0];
      ok(s2.items.every((x) => x.st === 'tra' && x.inv) && (await stockOf('bang')) === b0 - 1, `HĐ ${s2.items[0].inv} đóng 2 món, trừ kho linh kiện`);
      ok(s2.logs.filter((l) => l.ev === 'tra').some((l) => /gõ tay: tem rách/.test(l.txt)), 'nhật ký ghi cách đối chiếu (gõ tay + lý do)');
      await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w();
    }
    /* 5 · Việc cần làm "Sửa chữa" (hẹn ngày mai) */
    const s3 = await call('POST', 'svc/sc', { name: NM, phone: PH, hen: new Date(Date.now() + 864e5).toLocaleDateString('sv'), items: [{ name: 'Máy mài ' + W, kind: 'sc', tt: 'Nứt vỏ' }] });
    await pg.evaluate(() => { location.hash = '#/'; }); await pg.reload(); await w(1500); await esc();
    await kb.press('Alt+J'); await w(1000); await shot('rem');
    const rr = pg.locator(`[data-rid="sc${s3.no}"], [data-rid^="g${s3.no}|"]`);
    ok(/Hẹn ngày mai/.test(await rr.innerText().catch(() => '')), `${W}: Việc cần làm "Sửa chữa" · hẹn trả ngày mai (${s3.no})`);
    await esc();
    /* 6 · chống tràn danh sách + chi tiết */
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, s3.no); await w(1500);
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${s3.no}"]`); await w(); }
    ok(await noX('[data-testid=sc-tab]') && await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && await oneLine('[data-testid=sc-det] .whitespace-nowrap'), `${W}: Phiếu sửa / BH không tràn, số / mã không ngắt dòng`);
    await shot('det');
  } catch (e) { ok(false, W + ' lỗi: ' + e.message); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
