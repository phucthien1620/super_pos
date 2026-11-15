/* PERF-1 ("đồng ý PERF-1" 2026-11-15) · 20.000 mã hàng trên MÁY CHỦ THẬT. Chạy CUỐI bộ real.sh (thêm 20.000 mã vào CSDL tạm).
   Đo: máy chủ trả danh mục · mở POS sau PIN · phím gõ phản hồi (Event Timing, như chỉ số INP) · lưới theo kịp chữ gõ · Enter thêm đúng hàng theo chữ mới nhất
   · mở Hàng hoá · ↓ đi quá 120 ô vẫn tới (vẽ dần) · máy yếu (CPU chậm 4 lần) không treo. Ngưỡng rộng để máy chạy test chậm không báo oan. */
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const N = 20000;
const py = `
import random
from django.db import transaction
from catalog.models import Product, Variant, Barcode, StockDoc, StockMove
from core.models import User
if not Product.objects.filter(id='z0').exists():
    random.seed(1)
    W1 = ['Ống','Co','Tê','Van','Keo','Băng keo','Ốc vít','Bulong','Đinh','Dây điện','Ổ cắm','Công tắc','Bóng đèn','Cọ','Kìm','Búa','Khoá','Bản lề','Vòi']
    W2 = ['PVC','inox','đồng','nhựa','thép','sắt','nhôm','kẽm','gang','sứ']
    W3 = ['Bình Minh','Tiền Phong','Đệ Nhất','Sino','Cadivi','Rạng Đông','Kova','Việt Tiệp','Hoa Sen','Tolsen','Inax','Caesar']
    keo, ong = Product.objects.get(id='keo'), Product.objects.get(id='ong')
    with transaction.atomic():
        ps = []
        for i in range(${N}):
            p = Product.objects.get(id=(ong if i % 7 == 0 else keo).id); p.id = f'z{i}'; p.code = f'Z{i:05d}'; p.no = None
            p.name = f'{random.choice(W1)} {random.choice(W2)} {random.choice(W3)} {random.randint(1, 999)}'
            ps.append(p)
        Product.objects.bulk_create(ps, batch_size=1000)
        Variant.objects.bulk_create([Variant(product_id=f'z{i}', key=k, price=30000 + int(k) * 500, cost=20000) for i in range(0, ${N}, 7) for k in ['21', '27', '34', '42']], batch_size=2000)
        Barcode.objects.bulk_create([Barcode(code=f'29{i:010d}', product_id=f'z{i}', unit='lon' if i % 7 else 'cây') for i in range(${N})], batch_size=2000)
        d = StockDoc.objects.create(no='PERF20K', kind='dau', why='PERF-1 e2e', by=User.objects.get(name='Chủ'))
        StockMove.objects.bulk_create([StockMove(doc=d, product_id=f'z{i}', qty=random.randint(1, 200)) for i in range(${N}) if i % 7], batch_size=2000)
    Product.objects.filter(id='z12345').update(name='Tê thép PERF độc nhất 777')
print('ok', Product.objects.count())
`;
const r = spawnSync(process.env.PYTHON || 'python3', ['-W', 'ignore', 'manage.py', 'shell'], { cwd: new URL('../../backend/', import.meta.url).pathname, input: py, encoding: 'utf8', env: process.env });
ok(/^ok \d+/m.test(r.stdout), `nạp ${N} mã hàng vào CSDL tạm · ${(r.stdout || r.stderr).trim().split('\n').pop()}`);

const { call } = await asUser('Chủ');
let t = Date.now(); const cat = await call('GET', 'catalog');
const tSrv = Date.now() - t;
ok(cat.products.length >= N && tSrv < 8000, `máy chủ trả danh mục ${cat.products.length} mã sau ${tSrv} ms (< 8 s; trước PERF-1 ~4,2 s chưa kể gửi)`);

const br = await chromium.launch(), errs = [];
for (const [W, H, cpu] of [[1440, 900, 1], [390, 844, 4]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const cdp = await ctx.newCDPSession(pg); await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  const tag = `${W}${cpu > 1 ? ` · CPU chậm ${cpu} lần` : ''}`;
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(500);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click();
    t = Date.now(); await kb.type('204816'); await pg.waitForSelector('[data-pid]', { timeout: 60000 }); const tOpen = Date.now() - t;
    await pg.waitForTimeout(1500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
    const tiles = await pg.locator('[data-pid]').count();
    ok(tOpen < (cpu > 1 ? 20000 : 10000) && tiles <= 300, `${tag}: mở POS sau PIN ${tOpen} ms, lưới chỉ vẽ ${tiles} ô (trước PERF-1: 21 s, 20.004 ô)`);
    await pg.locator('#q').click(); await pg.waitForTimeout(1000);
    await pg.evaluate(() => { window.__ev = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (/^key/.test(e.name)) window.__ev.push(e.duration); }).observe({ type: 'event', durationThreshold: 16 }); });
    for (const q of ['ong pvc', 'van inox sino']) { await pg.fill('#q', ''); await kb.type(q, { delay: 150 }); await pg.waitForTimeout(400); }
    const ev = (await pg.evaluate(() => window.__ev)).sort((a, b) => a - b), med = ev.length ? ev[ev.length >> 1] : 0;
    ok(med < (cpu > 1 ? 250 : 100), `${tag}: phím gõ phản hồi trung vị ${Math.round(med)} ms (${ev.length} lần > 16 ms; trước PERF-1 có lúc 14 s)`);
    /* gõ nhanh như máy quét rồi Enter ngay: thêm đúng hàng theo chữ mới nhất, không lấy kết quả cũ */
    await pg.fill('#q', ''); t = await pg.evaluate(() => performance.now());
    await kb.type('perf độc nhất 777', { delay: 5 }); await kb.press('Enter'); await pg.waitForTimeout(800);
    const line = await pg.locator('[data-testid=line]').last().innerText().catch(() => '');
    ok(/Tê thép PERF độc nhất 777/.test(line), `${tag}: gõ nhanh + Enter ngay → giỏ thêm đúng "Tê thép PERF độc nhất 777"`);
    await pg.fill('#q', 'o'); t = Date.now();
    await pg.waitForFunction(() => !!document.querySelector('[data-hl]'), null, { timeout: 20000 }).catch(() => {}); /* lưới đã theo chữ "o" (ô đầu sáng) */
    const tg = Date.now() - t;
    for (let i = 0; i < 130; i++) await kb.press('ArrowDown');
    await pg.waitForFunction(() => document.querySelectorAll('[data-pid]').length > 120, null, { timeout: cpu > 1 ? 15000 : 3000 }).catch(() => {}); await pg.waitForTimeout(300);
    const hl = await pg.locator('[data-hl]').count(), n2 = await pg.locator('[data-pid]').count();
    ok(tg < (cpu > 1 ? 15000 : 5000) && hl === 1 && n2 > 120, `${tag}: gõ "o" (gần hết danh mục) → lưới sau ${tg} ms; ↓ 130 lần vẫn tới ô sáng (đã vẽ thêm ${n2} ô)`);
    if (W >= 1024) {
      await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); t = Date.now();
      await pg.waitForSelector('#sp-t tbody tr[data-id]', { timeout: 30000 }); const ti = Date.now() - t;
      const rows = await pg.locator('#sp-t tbody tr[data-id]').count();
      await pg.getByTestId('grow-more').scrollIntoViewIfNeeded(); await pg.waitForTimeout(800);
      const rows2 = await pg.locator('#sp-t tbody tr[data-id]').count();
      ok(ti < 5000 && rows <= 300 && rows2 > rows, `${tag}: Hàng hoá mở sau ${ti} ms, vẽ ${rows} dòng, cuộn xuống vẽ thêm → ${rows2} (trước PERF-1: 18 s, 20.005 dòng)`);
    }
  } catch (e) { ok(false, `${tag}: lỗi ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
