/* HH-3 tìm một phần mã vạch · BH-2 Việc cần làm cận hạn · MH-3 lọc ngày Mua hàng (dữ liệu giả; "đồng ý HH-C3, KK-C2, BH-C2, MH-C3").
   KK-2 (Kiểm kho cần máy chủ) và bản thật: e2e/h3-real.mjs. */
import { chromium } from 'playwright';
import { bang, reveal, shut } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const w = (t = 300) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a), kb = pg.keyboard;
  const tiles = () => ev(() => [...new Set([...document.querySelectorAll('[data-pid]')].map((x) => x.dataset.pid))]);
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  /* HH-3 POS */
  await pg.fill('#q', '0004'); await w();
  const t1 = await tiles(), hit = await ev(() => document.querySelector('[data-pid=keo] [data-testid=bc-hit]')?.innerHTML ?? '');
  ok(t1.includes('keo') && /mã vạch 89310000<b[^>]*>0004<\/b>/.test(hit), `${W}: POS gõ "0004" → Keo dán ống, "mã vạch …" tô đậm phần khớp (${t1.join(',')})`);
  await pg.fill('#q', '893'); await w();
  ok(!(await tiles()).length, `${W}: POS "893" (dưới 4 chữ số) không dò mã vạch`);
  await pg.fill('#q', 'ống 0021'); await w();
  ok((await tiles()).join(',') === 'ongdeo', `${W}: POS "ống 0021" → chỉ ống có mã chứa 0021 (${(await tiles()).join(',')})`);
  await pg.fill('#q', 'keo'); await w();
  ok(!(await pg.locator('[data-testid=bc-hit]').count()), `${W}: gõ chữ thường: không hiện dòng mã`);
  await pg.fill('#q', ''); await w();
  /* BH-2 */
  await ev(() => document.activeElement?.blur()); await kb.press('Alt+j'); await w(500);
  const rm = await ev(() => [...document.querySelectorAll('[data-modal] [data-rid], [data-modal] [data-id]')].map((r) => ({ t: r.textContent, d: r.querySelector('[data-testid=rem-due]')?.textContent ?? '' })));
  const i7 = rm.findIndex((r) => /BG-0007/.test(r.t)), withD = rm.filter((r) => r.d);
  ok(i7 > -1 && rm[i7].d === 'Hết hạn 3 ngày', `${W}: Việc cần làm: BG-0007 "Hết hạn 3 ngày" (TRE)`);
  ok(rm.findIndex((r) => r.d) === 0 && rm.slice(withD.length).every((r) => !r.d), `${W}: việc quá hạn / cận hạn lên đầu (${withD.map((r) => r.d).join(', ')})`);
  ok(await ev(() => [...document.querySelectorAll('[data-testid=rem-due]')].every((x) => /^(Còn \d ngày|Hết hạn \d+ ngày|Trễ giao \d+ ngày|Hết hạn hôm nay|Giao hôm nay)$/.test(x.textContent))), `${W}: nhãn có chữ (không chỉ màu)`);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  /* HH-3 Hàng hoá */
  await pg.goto(URL + '#/hang-hoa'); await w(800);
  await pg.fill('#q', '0004'); await w(500);
  ok(await ev(() => [...document.querySelectorAll('td.nm')].some((x) => /KEO-PVC100/.test(x.textContent) && /mã vạch 893100000004/.test(x.querySelector('[data-testid=bc-hit]')?.textContent ?? ''))), `${W}: Hàng hoá gõ "0004" → Keo dán ống + dòng mã khớp`);
  /* MH-3 */
  await pg.goto(URL + '#/mua-hang'); await w(800);
  const nos = () => ev(() => [...document.querySelectorAll('body b')].map((x) => x.textContent).filter((x) => /^PN/.test(x)));
  await reveal(pg, '#mr-30');
  ok(await pg.locator('#mr-30').getAttribute('aria-checked') === 'true', `${W}: Phiếu nhập mặc định 30 ngày`);
  const n30 = await nos(); await pg.click('#mr-hn'); await w(); const nhn = await nos();
  ok(nhn.length <= n30.length && await ev(() => /→/.test(document.querySelector('[data-testid=mr-txt]').textContent)), `${W}: Hôm nay: ${nhn.length} / 30 ngày: ${n30.length} phiếu`);
  await pg.click('#mr-chon'); await w();
  ok(await pg.locator('#mr-a').isVisible() && await pg.locator('#mr-b').isVisible(), `${W}: Chọn… → 2 ô ngày`);
  await pg.reload(); await w(800); await reveal(pg, '#mr-chon');
  ok(await pg.locator('#mr-chon').getAttribute('aria-checked') === 'true', `${W}: tải lại vẫn nhớ lựa chọn`);
  await pg.click('#mr-30'); await w(); await shut(pg);
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
  ok(!errs.length, `${W}: không lỗi JS ` + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
