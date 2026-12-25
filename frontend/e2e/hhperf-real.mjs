/* Đo màn Hàng hoá 20.000 mã: vào màn · cuộn tới chân (vẽ thêm) nhiều lần · rời màn. Chạy SAU perf20k-real (cần 20.000 mã trong CSDL tạm). */
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
/* giống dữ liệu thật hơn (KiotViet ~13.000 mã): nhóm 3 cấp ~400 nhóm lá, mọi mã có tồn tối thiểu, 2 mã vạch cũ / hàng, cả danh mục trong "Cần in lại tem" (sau nhập file đổi giá) */
const py = `
from catalog.models import Product, Category, Barcode, Setting
if not Category.objects.filter(id='pz0').exists():
    leaf = []
    for a in range(20):
        A = Category.objects.create(id=f'pz{a}', name=f'Thiết bị vệ sinh nhóm {a}')
        for b in range(5):
            B = Category.objects.create(id=f'pz{a}_{b}', name=f'Vòi sen và phụ kiện {a}.{b}', parent=A)
            for c in range(4): leaf.append(Category.objects.create(id=f'pz{a}_{b}_{c}', name=f'Ống mềm inox dài tên {a}.{b}.{c}', parent=B).id)
    ps = list(Product.objects.filter(id__startswith='z'))
    for i, p in enumerate(ps): p.cat_id = leaf[i % len(leaf)]; p.min = 5
    Product.objects.bulk_update(ps, ['cat', 'min'], batch_size=2000)
    Barcode.objects.bulk_create([Barcode(code=f'SPZ{i:06d}{j}', product_id=p.id, unit='lon', src='hang') for i, p in enumerate(ps) for j in 'ab'], batch_size=2000)
    Setting.objects.update_or_create(key='reprint', defaults={'value': sorted(f'{p.id}|' for p in ps)})
Setting.objects.update_or_create(key='pinned', defaults={'value': [{'id': 'pz', 'name': 'Ghim đo', 'enabled': True, 'from': '', 'to': '', 'lunar': False, 'items': [f'p:z{i * 13}' for i in range(40)] + ['v:z7|21', 'v:z7|27', 'c:pz0_0_0']}]})
print('ok', Category.objects.count())
`;
const r = spawnSync(process.env.PYTHON || 'python3', ['-W', 'ignore', 'manage.py', 'shell'], { cwd: new URL('../../backend/', import.meta.url).pathname, input: py, encoding: 'utf8', env: process.env });
ok(/^ok \d+/m.test(r.stdout), `dữ liệu giống thật · ${(r.stdout || r.stderr).trim().split('\n').pop()}`);
const br = await chromium.launch(), errs = [];
const LIM = +(process.env.HH_LIM || 400);
for (const [W, H, cpu] of [[1440, 900, 1], [1440, 900, 4]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  pg.on('pageerror', (e) => errs.push(e.message));
  const cdp = await ctx.newCDPSession(pg);
  const tag = `${W}${cpu > 1 ? ' · CPU chậm ' + cpu : ''}`;
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(500);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816');
    await pg.waitForSelector('[data-pid]', { timeout: 60000 }); await pg.waitForTimeout(2000);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await pg.evaluate(() => { window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ type: 'longtask' }); });
    const lt = async (ms = 600) => { await pg.waitForTimeout(ms); return pg.evaluate(() => { const x = window.__lt; window.__lt = []; return x; }); };
    const big = (a) => Math.max(0, ...a);
    await lt();
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('#sp-t tbody tr[data-id]', { timeout: 60000 });
    const a = await lt(); console.log(`${tag} vào Hàng hoá: ${JSON.stringify(a)}`);
    const sc = [];
    for (let i = 0; i < 6; i++) {
      await pg.evaluate(() => { const m = document.querySelector('main') || document.scrollingElement; const all = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)); for (const e of [...all, document.scrollingElement]) e.scrollTop = e.scrollHeight; void m; });
      const x = await lt(); sc.push(big(x)); console.log(`${tag} cuộn chân lần ${i + 1}: ${JSON.stringify(x)} · dòng ${await pg.locator('#sp-t tbody tr[data-id]').count()}`);
    }
    await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForSelector('[data-pid]', { timeout: 60000 });
    const b = await lt(); console.log(`${tag} rời Hàng hoá → POS: ${JSON.stringify(b)}`);
    /* tab Nhóm hàng vào / ra (người dùng 2026-11-19: trễ ~3 s) */
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('[role=tab]'); await lt();
    await (await pg.getByTestId('tab-dm').isVisible() ? pg.getByTestId('tab-dm') : pg.getByTestId('tab-ph')).click(); await pg.getByTestId('tab-nhom').click(); await pg.waitForSelector('[data-testid=cat-t]', { timeout: 60000 });
    const c1 = await lt(); console.log(`${tag} vào tab Nhóm hàng: ${JSON.stringify(c1)}`);
    await pg.getByRole('tab', { name: /Sản phẩm/ }).click(); await pg.waitForSelector('#sp-t tbody tr[data-id]', { timeout: 60000 });
    const c2 = await lt(); console.log(`${tag} rời tab Nhóm hàng: ${JSON.stringify(c2)}`);
    ok(big(c1) < LIM * cpu * 3 && big(c2) < LIM * cpu * 3, `${tag}: tab Nhóm hàng vào ${big(c1)} ms / ra ${big(c2)} ms`);
    /* tab Bộ ghim vào / ra (người dùng 2026-11-21 "từ bộ ghim qua sản phẩm (và ngược lại) rất lâu"): bảng Sản phẩm ẩn không dựng lại */
    await (await pg.getByTestId('tab-dm').isVisible() ? pg.getByTestId('tab-dm') : pg.getByTestId('tab-ph')).click(); await pg.getByTestId('tab-ghim').click(); await pg.waitForSelector('#g-add, [data-testid=g-sets]', { state: 'attached', timeout: 60000 });
    const g1 = await lt(); console.log(`${tag} vào tab Bộ ghim: ${JSON.stringify(g1)}`);
    await pg.getByRole('tab', { name: /Sản phẩm/ }).click(); await pg.waitForSelector('#sp-t tbody tr[data-id]', { state: 'visible', timeout: 60000 });
    const g2 = await lt(); console.log(`${tag} rời tab Bộ ghim: ${JSON.stringify(g2)}`);
    ok(big(g1) < LIM * cpu && big(g2) < LIM * cpu, `${tag}: tab Bộ ghim vào ${big(g1)} ms / ra ${big(g2)} ms`);
    /* BG-1: ô thêm tìm như POS (20.000 mã + loại): lượt treo khi mở lần đầu / mỗi chữ */
    await (await pg.getByTestId('tab-dm').isVisible() ? pg.getByTestId('tab-dm') : pg.getByTestId('tab-ph')).click(); await pg.getByTestId('tab-ghim').click(); await pg.waitForSelector('#g-add'); await lt();
    await pg.locator('#g-add').click(); const o1 = await lt(); const gp = [];
    for (const ch of 'ong 21') { await kb.type(ch); gp.push(big(await lt(250))); }
    console.log(`${tag} ô thêm bộ ghim: mở ${JSON.stringify(o1)} · từng chữ ${JSON.stringify(gp)}`);
    ok(big(o1) < LIM * cpu * 3 && big(gp) < LIM * cpu, `${tag}: ô thêm bộ ghim mở ${big(o1)} ms / gõ ${big(gp)} ms`);
    await kb.press('Escape');
    await pg.getByRole('tab', { name: /Sản phẩm/ }).click(); await pg.waitForSelector('#sp-t tbody tr[data-id]', { state: 'visible' }); await lt();
    /* POS: bấm vào một nhóm rồi bấm lại ra (người dùng 2026-11-21: ra / vào nhóm hàng vẫn chậm) */
    await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForSelector('aside[aria-label="Nhóm hàng"] button[aria-pressed]'); await lt();
    const g = pg.locator('aside[aria-label="Nhóm hàng"] button[aria-pressed]').nth(1);
    /* BG-1: tab bộ ghim POS (40 hàng + 2 ô loại + cả nhóm) */
    await pg.getByRole('tab', { name: 'Ghim đo' }).click(); await pg.waitForSelector('[data-testid=kid][data-pid=z7]');
    const pp = await lt(); console.log(`${tag} POS tab bộ ghim: ${JSON.stringify(pp)} · ô loại ${await pg.locator('[data-testid=kid][data-pid=z7]').count()}`);
    ok(big(pp) < LIM * cpu && await pg.locator('[data-testid=kid][data-pid=z7]').count() === 2, `${tag}: POS tab bộ ghim ${big(pp)} ms, 2 ô loại đã ghim`);
    await pg.getByRole('tab', { name: /Tất cả hàng/ }).click(); await lt();
    const t0 = Date.now(); await g.click(); await pg.waitForFunction(() => document.querySelector('aside[aria-label="Nhóm hàng"] button[aria-pressed=true]'));
    const p1 = await lt(), d1 = Date.now() - t0 - 600; console.log(`${tag} POS vào nhóm: ${JSON.stringify(p1)} · ${d1} ms`);
    const t1 = Date.now(); await g.click(); await pg.waitForTimeout(0);
    const p2 = await lt(), d2 = Date.now() - t1 - 600; console.log(`${tag} POS ra nhóm: ${JSON.stringify(p2)} · ${d2} ms`);
    ok(big(p1) < LIM * cpu && big(p2) < LIM * cpu, `${tag}: POS vào nhóm treo ${big(p1)} ms / ra ${big(p2)} ms`);
    if (cpu === 1) { /* cột nhóm POS: chỉ cấp 1, tên dài không chồng chữ */
      for (const [w2, h2] of [[1440, 900], [1100, 800]]) {
        await pg.setViewportSize({ width: w2, height: h2 }); await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForTimeout(600); if (await pg.getByTestId('cat-slim').isVisible().catch(() => false)) { await pg.getByTestId('cat-slim').click(); await pg.waitForTimeout(200); } /* PSX-1 đợt 2: màn < 1366 cột nhóm thu gọn → mở */ await pg.waitForSelector('aside[aria-label="Nhóm hàng"]'); await pg.waitForTimeout(800);
        const a = pg.locator('aside[aria-label="Nhóm hàng"]'), n1 = await a.locator('button[aria-pressed]').count();
        await a.getByRole('button', { name: 'Mở nhóm con' }).first().click(); await pg.waitForTimeout(300);
        await a.getByRole('button', { name: 'Mở nhóm con' }).first().click(); await pg.waitForTimeout(300);
        const ov = await a.evaluate((el) => [...el.querySelectorAll('button[aria-pressed]')].some((b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1));
        ok(n1 < 60 && !ov, `${w2}: cột nhóm POS chỉ hiện cấp 1 (${n1} dòng), mở 2 cấp tên dài không tràn / chồng chữ`);
        await a.screenshot({ path: (process.env.SHOT || '/tmp') + `/poscat-${w2}.png` }).catch(() => {});
      }
      await pg.setViewportSize({ width: W, height: H });
    }
    /* người dùng 2026-11-23 "màn hàng hoá gõ tìm hơi chậm, giật": gõ từng phím vào ô tìm Hàng hoá, đo lượt treo + độ trễ phím (Event Timing) */
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('#sp-t tbody tr[data-id]', { timeout: 60000 }); await lt();
    await pg.evaluate(() => { window.__ev = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (/key|input/.test(e.name)) window.__ev.push(Math.round(e.duration)); }).observe({ type: 'event', durationThreshold: 16, buffered: false }); });
    await pg.locator('#q').click();
    for (const ch of 'ong pvc 12') { await kb.type(ch); await pg.waitForTimeout(90); }
    const ty = await lt(800), ev = await pg.evaluate(() => window.__ev);
    const qok = await pg.locator('#sp-t tbody tr[data-id]').first().evaluate((r) => { const n = (r.textContent + ' ' + [...r.querySelectorAll('input,textarea')].map((e) => e.value).join(' ')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return n.includes('ong') && n.includes('pvc') && n.includes('12'); }).catch(() => false);
    console.log(`${tag} gõ tìm Hàng hoá: treo ${JSON.stringify(ty)} · phím ${JSON.stringify(ev)}`);
    ok(big(ev) < 200 * cpu && big(ty) < LIM * cpu && qok, `${tag}: gõ tìm Hàng hoá phím chậm nhất ${big(ev)} ms, treo lớn nhất ${big(ty)} ms, bảng theo chữ`);
    await kb.press('Escape');
    /* HHM-1 A: lưu hàng mới → về danh sách. Mặc định xếp Mới tạo: hàng mới ở dòng đầu · xếp Tên: hàng ở xa chỉ vẽ một khúc quanh nó */
    const sv = [];
    for (const so of ['tao', 'ten']) {
      await pg.evaluate((x) => { localStorage.setItem('spos.hh.srt2', JSON.stringify(x)); location.hash = '#/'; }, so); await pg.reload(); await pg.waitForSelector('[data-pid]', { timeout: 60000 });
      while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
      await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('#sp-t tbody tr[data-id]', { timeout: 60000 }); await lt(1500);
      const nm = (so === 'ten' ? 'Zzz đo lưu ' : 'Đo lưu ') + cpu + Date.now() % 10000;
      await kb.press('Alt+a'); await pg.waitForSelector('#e-name'); await pg.fill('#e-name', nm); await pg.fill('#e-base', '15000'); await lt(400);
      /* viền vàng chỉ 2 giây: ghi nhận lúc nó bật, không đọc sau khi đo treo (máy chậm → đã tắt) */
      await pg.evaluate((n) => { window.__fl = false; new MutationObserver((ms, o) => { if (ms.some((m) => m.target.hasAttribute?.('data-flash') && m.target.textContent?.includes(n) || m.target.hasAttribute?.('data-flash') && [...m.target.querySelectorAll('input')].some((e) => e.value === n))) { window.__fl = true; o.disconnect(); } }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-flash'] }); }, nm);
      await kb.press('Control+Enter'); await pg.waitForSelector('#sp-t tbody tr[data-id]', { timeout: 60000 });
      const t = await lt(1500), rows = await pg.locator('#sp-t tbody tr[data-id]').count(), first = await pg.locator('#sp-t tbody tr[data-id]').first().evaluate((r) => r.textContent + ' ' + [...r.querySelectorAll('input')].map((e) => e.value).join(' '));
      const on = await pg.evaluate(() => { const r = document.activeElement?.closest('tr[data-id]'); return r ? r.textContent + ' ' + [...r.querySelectorAll('input')].map((e) => e.value).join(' ') + (r.hasAttribute('data-flash') || window.__fl ? ' [flash]' : '') : (window.__fl ? '[flash]' : ''); });
      if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hhm-save-${cpu}-${so}.png` });
      console.log(`${tag} lưu hàng mới (xếp ${so}): treo ${JSON.stringify(t)} · ${rows} dòng vẽ`);
      sv.push(big(t));
      ok(big(t) < 300 * cpu && rows <= 400 && on.includes(nm) && on.includes('[flash]') && (so === 'ten' || first.includes(nm)), `${tag}: lưu hàng mới xếp ${so === 'tao' ? 'Mới tạo (dòng đầu)' : 'Tên (khúc quanh hàng)'}: treo lớn nhất ${big(t)} ms, ${rows} dòng vẽ, con trỏ ở hàng mới, viền vàng${on.includes(nm) && on.includes('[flash]') ? '' : ' · con trỏ: ' + on.slice(0, 80)}`);
    }
    await pg.evaluate(() => localStorage.setItem('spos.hh.srt2', JSON.stringify('tao')));
    /* A2 (người dùng 2026-12-05): mở Hàng mới / Tạo bản sao chậm — đo từ phím đến khi ô Tên hiện + treo lớn nhất */
    const opn = [];
    for (const [nm, act] of [['Hàng mới (Alt+A)', async () => kb.press('Alt+a')], ['Tạo bản sao (Alt+C)', async () => { await pg.locator('#sp-t tbody tr[data-id] input').first().focus(); await kb.press('Alt+c'); }]]) {
      while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(250); }
      await lt(800); const t0 = Date.now(); await act(); await pg.waitForSelector('#e-name', { timeout: 60000 }); const ms = Date.now() - t0, x = await lt(800);
      console.log(`${tag} mở ${nm}: ${ms} ms · treo ${JSON.stringify(x)}`); opn.push([nm, ms, big(x)]);
      await kb.press('Escape'); await pg.waitForTimeout(300); if (await pg.locator('[data-modal]').count()) { await pg.getByRole('button', { name: /Bỏ thay đổi|Đóng không lưu|Không lưu/ }).first().click().catch(() => {}); await pg.waitForTimeout(300); }
    }
    { /* Lưu & bản sao (Ctrl+Shift+Enter): từ phím đến hồ sơ bản sao mới mở (trước: chờ dò cả danh mục + khách mới đóng) */
      await kb.press('Alt+a'); await pg.waitForSelector('#e-name'); await pg.fill('#e-name', 'Đo bản sao ' + cpu + Date.now() % 10000); await pg.fill('#e-base', '12000'); await lt(600);
      const t0 = Date.now(); await kb.press('Control+Shift+Enter');
      await pg.waitForFunction(() => { const e = document.getElementById('e-name'); return e && e.value === '' && !document.getElementById('e-err')?.textContent?.includes('Đang lưu'); }, null, { timeout: 60000 });
      const ms = Date.now() - t0, x = await lt(800); console.log(`${tag} Lưu & bản sao: ${ms} ms · treo ${JSON.stringify(x)}`); opn.push(['Lưu & bản sao → hồ sơ mới', ms, big(x)]);
      await kb.press('Escape'); await pg.waitForTimeout(300); if (await pg.locator('[data-modal]').count()) { await pg.getByRole('button', { name: /Bỏ thay đổi|Đóng không lưu|Không lưu/ }).first().click().catch(() => {}); await pg.waitForTimeout(300); }
    }
    for (const [nm, ms, t] of opn) ok(ms < 700 * cpu && t < LIM * cpu, `${tag}: mở ${nm} ${ms} ms, treo lớn nhất ${t} ms`);
    const L = LIM * cpu;
    ok(big(a) < L * 3, `${tag}: vào Hàng hoá lượt treo lớn nhất ${big(a)} ms`);
    ok(big(sc) < L, `${tag}: cuộn chân lượt treo lớn nhất ${big(sc)} ms (${sc.join(', ')})`);
    ok(big(b) < L * 3, `${tag}: rời Hàng hoá lượt treo lớn nhất ${big(b)} ms`);
  } catch (e) { ok(false, `${tag}: lỗi ${e.message.split("\n")[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hhperf-err-${cpu}.png` }).catch(() => {}); }
  await ctx.close();
}
await (await asUser('Chủ')).call('PUT', 'catalog/settings/pinned', []); /* bộ ghim đo không ảnh hưởng các bộ chạy sau (lưới POS mặc định) */
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
