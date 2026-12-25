/* IN-7 · IN-8 · KN-1 · ND-1 trên MÁY CHỦ THẬT ("đồng ý IN-7C1…C4, IN-8C1…C2, KN-1C1…C3, ND-1C1…C3"; wireframe in-7.html · t134, kn-1.html · t135):
   HOÀN TẤT chỉ lưu, hộp Hoàn tất hiện đúng bản sẽ in, Enter = in & bill mới, Esc = không in · Sổ HĐ "In bill" bản đầu rồi "BẢN IN LẠI" ·
   "Tiền mặt (đưa …)" + Thối lại, bản in lại không còn "Thanh toán" · khách lẻ "Kính gửi Quý Khách" + "Khách: Tên" + dòng SĐT riêng (BKH-1), Sổ HĐ tìm 4 số cuối ·
   tắt "Xem trước khi in" → in ngay · Chủ sửa tên người dùng (trùng báo lỗi, Esc trả lại). Đọc lệnh in gửi máy chủ. Tên / SĐT là ví dụ. 1440 + 390. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const br = await chromium.launch(), errs = [];
const strip = (h) => (h ?? '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

const mk = async (W, H) => {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage();
  pg.on('pageerror', (e) => errs.push(e.message));
  const jobs = [];
  pg.on('request', (r) => { if (r.method() === 'POST' && /print\/jobs$/.test(r.url())) { try { jobs.push(JSON.parse(r.postData() ?? '{}')); } catch { /* bỏ qua */ } } });
  return { ctx, pg, jobs, kb: pg.keyboard, w: (t = 300) => pg.waitForTimeout(t) };
};
const login = async (pg, who, pin = '204816') => {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).first().click(); await pg.keyboard.type(pin, { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(800);
  while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); }
};

for (const [W, H] of [[1440, 900], [390, 844]]) {
  const { ctx, pg, jobs, kb, w } = await mk(W, H);
  const NM = `Anh Hải ${W}`, PH = `0912 ${String(T).padStart(5, '0').slice(0, 3)} ${String(W).padStart(4, '0').slice(-3)}`, L4 = PH.replace(/\D/g, '').slice(-4);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const settle = async (n0) => { for (let i = 0; i < 25 && jobs.length <= n0; i++) await w(200); await w(400); };
  const addKeo = async () => { await pg.fill('#q', 'KEO-100'); await kb.press('Enter'); await w(600); await esc(); };
  const fit = () => pg.evaluate(() => { const m = document.querySelector('[data-modal]'); return document.documentElement.scrollWidth <= innerWidth + 1 && (!m || [...m.querySelectorAll('*')].every((x) => x.closest('[data-testid=receipt]') || x.getBoundingClientRect().right <= innerWidth + 1)); });
  const lastInv = async () => (await call('GET', 'sales/invoices')).invoices.at(-1);
  try {
    await login(pg, 'Lan');
    await pg.evaluate(() => { const k = 'spos.prt.v1', c = JSON.parse(localStorage.getItem(k) || '{}'); delete c['Bill khách']; localStorage.setItem(k, JSON.stringify(c)); });
    /* 1 · khách mua nhanh có tên + SĐT, khách đưa dư */
    await kb.press('F4'); await w(400);
    await pg.locator('[data-modal]').getByRole('button', { name: /tên, SĐT/ }).click(); await w(200);
    await pg.getByLabel('Tên khách mua nhanh').fill(NM); await pg.getByLabel('SĐT khách mua nhanh').fill(PH);
    await pg.locator('[data-modal]').getByRole('button', { name: 'XÁC NHẬN' }).click(); await w(300);
    await addKeo();
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.fill('#py-cash', '500000'); await w(300);
    let n0 = jobs.length; await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(1200);
    const hd1 = (await lastInv()).no;
    ok(jobs.length === n0 && /chưa in/.test(await pg.locator('[data-modal]').innerText()), `${W}: IN-7C1 HOÀN TẤT chỉ lưu HĐ ${hd1}, chưa gửi lệnh in`);
    let rc = (await pg.getByTestId('receipt').innerText()).replace(/[\s\u00a0]+/g, ' '); /* nbx: số giữ liền bằng khoảng trắng không ngắt */
    ok(/HOÁ ĐƠN BÁN HÀNG/.test(rc) && /Kính gửi Quý Khách/.test(rc) && new RegExp(`Khách:?\\s+${NM}`).test(rc) && !/Khách mua nhanh/.test(rc), `${W}: BKH-1 bản xem "Kính gửi Quý Khách" + "Khách: ${NM}" (không in chữ nội bộ "Khách mua nhanh")`);
    ok(new RegExp(`SĐT:?\\s+${PH}`).test(rc), `${W}: KN-1C1 SĐT dòng riêng`);
    ok(/Tiền mặt \(đưa 500\.000\)/.test(rc) && /Thối lại/.test(rc) && !/Khách đưa/.test(rc), `${W}: IN-8C1 "Tiền mặt (đưa 500.000)" + "Thối lại", không còn dòng "Khách đưa"`);
    ok(await fit(), `${W}: hộp Hoàn tất không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/in7-rcp-${W}.png` });
    await pg.getByTestId('rcp-ph').uncheck(); await w(200);
    ok(!(await pg.getByTestId('receipt').innerText()).replace(/\u00a0/g, ' ').includes(PH), `${W}: bỏ tick "SĐT khách" → bản xem đổi ngay`);
    await pg.getByTestId('rcp-ph').check(); await w(200);
    const tabs = await pg.getByTestId('rcp-tab').count();
    if (tabs > 1) {
      await pg.getByTestId('rcp-tab').first().focus(); await kb.press('ArrowRight'); await w(200);
      ok(await pg.getByTestId('receipt').getAttribute('data-doc') !== 'bill' && await pg.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'rcp-tab'), `${W}: ← → chuyển thẻ phiếu (${tabs} thẻ)`);
    }
    n0 = jobs.length; await kb.press('Enter'); await settle(n0);
    const bj = jobs.slice(n0).find((j) => j.ref === hd1);
    ok(!(await pg.locator('[data-modal]').count()) && bj && strip(bj.html).includes(PH) && /Tiền mặt \(đưa 500\.000\)/.test(strip(bj.html)) && !/BẢN IN LẠI/.test(strip(bj.html)),
      `${W}: IN-7C2 Enter = in (${jobs.length - n0} phiếu) & bill mới; bill có SĐT + dòng tiền gọn`);
    /* 2 · Esc = bill mới không in */
    await addKeo();
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(800);
    const hd2 = (await lastInv()).no; n0 = jobs.length;
    await kb.press('Escape'); await w(1200);
    ok(jobs.length === n0 && !(await pg.locator('[data-modal]').count()) && /chưa in/.test((await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ')), `${W}: Esc = bill mới, không in, báo "HĐ ${hd2} chưa in"`);
    /* 3 · Sổ HĐ: SĐT + tìm 4 số cuối · In bill (bản đầu) rồi In lại */
    await kb.press('Alt+o'); await pg.waitForSelector('[data-testid=h-list]'); await w(400);
    await pg.locator('[aria-label="Tìm hoá đơn"]').fill(L4); await w(400);
    const hl = await pg.getByTestId('h-list').innerText();
    ok(hl.includes('HĐ ' + hd1) && (await pg.getByTestId('h-ph').first().innerText()).includes(PH), `${W}: KN-1C2 tìm "${L4}" ra HĐ ${hd1}, dòng có SĐT đủ`);
    ok(await pg.getByTestId('h-ph').first().evaluate((e) => e.getBoundingClientRect().right <= e.closest('button').getBoundingClientRect().right + 1 && e.scrollWidth <= e.clientWidth + 1), `${W}: SĐT không bị cắt`);
    await pg.getByTestId('h-list').getByText('HĐ ' + hd1).click(); await w(300);
    ok((await pg.getByTestId('h-dph').innerText()).includes(PH), `${W}: KN-1C3 xem lại HĐ có SĐT`);
    n0 = jobs.length; await pg.getByTestId('h-reprint').click(); await pg.getByTestId('rp-go').click(); /* BHI-1 hộp In lại… */ await settle(n0);
    let t = strip(jobs.at(-1)?.html);
    ok(/BẢN IN LẠI/.test(t) && /Tiền mặt \(đưa 500\.000\)/.test(t) && !/Thanh toán/.test(t) && t.includes(PH), `${W}: IN-8C2 bản in lại như bill gốc (không dòng "Thanh toán"), có SĐT` + (/BẢN IN LẠI/.test(t) && !/Thanh toán/.test(t) && t.includes(PH) ? '' : ' · ' + t.slice(0, 600)));
    if (await pg.getByTestId('h-back').isVisible().catch(() => false)) { await pg.getByTestId('h-back').click(); await w(300); } /* HDX-1 điện thoại: về danh sách */
    await pg.locator('[aria-label="Tìm hoá đơn"]').fill(hd2); await w(400);
    if (!(await pg.getByTestId('h-reprint').isVisible().catch(() => false))) { await pg.locator('[data-testid=h-list] button').first().click(); await w(400); }
    ok(/In bill/.test(await pg.getByTestId('h-reprint').innerText()), `${W}: IN-7C4 HĐ chưa in → nút "In bill"`);
    n0 = jobs.length; await pg.getByTestId('h-reprint').click(); await pg.getByTestId('rp-go').click(); /* BHI-1 hộp In lại… */ await settle(n0);
    ok(!/BẢN IN LẠI/.test(strip(jobs.at(-1)?.html)) && jobs.at(-1)?.ref === hd2, `${W}: In bill lần đầu không ghi "BẢN IN LẠI"`);
    n0 = jobs.length; await pg.getByTestId('h-reprint').click(); await pg.getByTestId('rp-go').click(); /* BHI-1 hộp In lại… */ await settle(n0);
    ok(/BẢN IN LẠI/.test(strip(jobs.at(-1)?.html)), `${W}: in lần nữa → "BẢN IN LẠI"`);
    await esc();
    /* 4 · tắt "Xem trước khi in" → in ngay khi hoàn tất */
    await pg.evaluate(() => { const k = 'spos.prt.v1', c = JSON.parse(localStorage.getItem(k) || '{}'); c['Bill khách'] = { ...(c['Bill khách'] ?? {}), show: { ...(c['Bill khách']?.show ?? {}), pv: false } }; localStorage.setItem(k, JSON.stringify(c)); });
    await addKeo();
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    n0 = jobs.length; await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await settle(n0);
    ok(jobs.length > n0 && /đã gửi in/.test(await pg.locator('[data-modal]').innerText()) && await pg.getByRole('button', { name: 'BILL MỚI', exact: true }).count() === 1, `${W}: IN-7C3 tắt xem trước → in ngay, nút In lại + BILL MỚI`);
    await pg.getByRole('button', { name: 'BILL MỚI', exact: true }).click(); await w();
    await pg.evaluate(() => { const k = 'spos.prt.v1', c = JSON.parse(localStorage.getItem(k) || '{}'); delete c['Bill khách']; localStorage.setItem(k, JSON.stringify(c)); });
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/in7-err-${W}.png` }); }
  await ctx.close();
}

/* ND-1 · Chủ sửa tên người dùng (1440) */
{
  const { ctx, pg, kb, w } = await mk(1440, 900);
  try {
    const nm = `ND ${T}`, u = (await call('POST', 'auth/staff', { name: nm, role: 'nv' })).user;
    await login(pg, 'Chủ');
    await pg.click('button[aria-label="Mở menu chức năng"]'); await w(300); await pg.getByRole('button', { name: /Người dùng/ }).click(); await pg.waitForSelector(`[data-un="${u.id}"]`); await w(300);
    const f = pg.locator(`[data-un="${u.id}"]`);
    await f.fill('lan'); await f.press('Enter'); await w(600);
    ok(/Đã có người tên/.test(await pg.locator(`[data-ue="${u.id}"]`).innerText()) && await f.getAttribute('aria-invalid') === 'true', 'ND-1C2: trùng tên (không phân biệt hoa thường) → lỗi dưới ô');
    await f.press('Escape'); await w(200);
    ok(await f.inputValue() === nm && await pg.locator('[data-modal]').count() > 0 && !(await pg.locator(`[data-ue="${u.id}"]`).count()), 'ND-1C2: Esc trả tên cũ, hộp vẫn mở');
    await f.fill(nm + ' mới'); await f.press('Enter'); await w(800);
    ok((await call('GET', 'auth/users')).some((x) => x.id === u.id && x.name === nm + ' mới'), 'ND-1C1: máy chủ lưu tên mới, màn đăng nhập thấy tên mới');
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/nd1-1440.png` });
    await call('PATCH', 'auth/staff/' + u.id, { active: false });
  } catch (e) { ok(false, `ND-1: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
