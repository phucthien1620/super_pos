/* H2 In tem (DUYỆT WIREFRAME Hàng hoá · In tem 2026-10-12: hang-hoa.html temOpen, TK1–TK7): Tem SP 35×22 (cuộn 1 hàng) / 72×22 (2 tem một hàng) · Tem kệ 50×30 / 60×40.
   Mở từ: thanh chọn nhiều · hồ sơ hàng · lọc "Cần in lại tem kệ" · sau Nhập hàng / hộp thông tin POS (#/hang-hoa?tem=pid:loại*SL,…&kind=sp).
   TK1 tem kệ hàng nhiều loại: mỗi loại một tem (mặc định) / gộp 1 tem bảng giá · TK2 mở với loại cụ thể → chỉ chọn sẵn loại đó · TK3 tem kệ in giá hay không
   · TK4 tên cửa hàng (mỗi mẫu nhớ riêng, mặc định tắt) · TK6 bàn phím · TK7 lọc / chọn / SL cho cả Tem SP. Tem kệ không bao giờ in giá nhóm / vốn.
   H8 (hang-hoa.html temBar): Mã vạch Tự động (mã hãng đơn vị chính nếu có, không thì tự sinh) · Luôn tự sinh · Luôn mã hãng (loại chưa có mã hãng → in tự sinh, báo số tem).
   Chưa có mã nào (hàng vừa tạo, máy chủ chưa cấp) → in Mã SP (Code128) như trước. */
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { byId, kmSets, reprint, rpWhy, shop } from '../data/mock';
import { api, MOCK } from '../lib/api';
import { barSvg } from '../lib/code128';
import { barsOf, noOf, SRCN } from '../lib/bars';
import { priced, vkeys, vnE } from '../lib/items';
import { baseOf, calc, fmt, skuOf, specV, stockOf, unitOf, unitsOf } from '../lib/pricing';
import { page, sendPrint } from '../lib/printq';
import { fresh } from '../lib/sync';
import { kmTem, setsOf, type KmO } from '../lib/kmset';
import { norm } from '../lib/search';
import type { Product } from '../lib/types';
import { vparts } from '../lib/variant';
import { kgOf, kgTxt } from '../lib/kg';
import { dmOf, dmTxt, rlSrc } from '../lib/rl';
import { famOf, qtyTxt } from '../lib/small';
import { usePos } from '../pos/usePos';
import { K as Kb, Modal } from '../ui/Modal';
import { BIG, bigLabel, DECALS, fitHtml, grid, PAGE, pages, parsePages, pnPos, SCSS, sheet, type Dc, type Fs, type Fz, type Out, type Paper } from './temSheet';

export interface TemRow { pid: string; k?: string | null; n?: number; u?: string /* TEM-2: đơn vị tem (đơn vị đã nhập) */ }
/* TEM-5 ("đồng ý" 2026-12-06, tem-5.html): 4 mẫu theo việc dùng — Tem dán hàng (sp) · Tem kệ trưng bày (ke) · Tem kệ kho (kho, không giá) · Bảng giá lớn (big, giấy A4 / A5). Mỗi mẫu nhớ riêng ô in */
type Kind = 'sp' | 'ke' | 'kho' | 'big';
const KEY = 'spos.hh.tem.v1';
type BarM = 'auto' | 'gen' | 'hang';
const KM0 = { km: 1, qua: 1, giam: 1, han: 1, gtq: 0, more: 1, blk: 1, hb: 1, gia: 1, du: 0 /* TEM-3 Dòng KM: 0 Gọn · 1 Đủ hết */ };
type KmOpts = typeof KM0;
/* người dùng 2026-12-14 (log Agent: driver khổ 75,1 mm; Agent đặt khổ = ảnh 70,1 → máy in đổi khổ, lề cứng ~1,25 mm mỗi bên cắt mép phải):
   cuộn 2 tem / hàng = khổ cuộn R (người dùng đo cuộn 72 mm, tem liền) · khe g → mỗi tem (R − g) / 2; ảnh gửi máy in luôn rộng đúng R; lệch ngang dịch nội dung bên trong khổ đó */
export const TWO = ['72x22'];
const two = (o: Pick<Opts, 'kind' | 'ssp'>) => o.kind === 'sp' && TWO.includes(o.ssp);
const gapOf = (o: Opts) => (two(o) ? Math.max(0, Math.min(10, +o.gx2 || 0)) : 0);
const spW = (o: Opts): [number, number] => (TWO.includes(o.ssp) ? [(+o.ssp.split('x')[0] - Math.max(0, Math.min(10, +o.gx2 || 0))) / 2, 22] : o.ssp.split('x').map(Number) as [number, number]);
const O0 = { v: 5, kind: 'sp' as Kind, ssp: '72x22', ske: '50x30', keMode: 'each' as 'each' | 'gop', bar: 'auto' as BarM,
  out: 'tem' as Out, paper: 'thuong' as Exclude<Paper, 'big'>, dk: '24', dc: DECALS[0].d as Dc, big: 4, cut: 1, /* TKA-1: in ra máy in thường A4 / A5 (máy này nhớ) */
  /* TEM-5 mặc định: dán hàng = tên · mã vạch · Mã số · trưng bày = + giá · kho = không giá · bảng giá lớn = tên · Mã số · giá · mã vạch (· KM khi có) */
  sp: { store: 0, name: 1, vn: 1, code: 0, no: 1, price: 0, lot: 0 /* NG-1 mã lô */, kl: 0 /* CN-1 KL tịnh / Thể tích thực */ },
  ke: { store: 0, price: 1, u2: 0, code: 0, no: 1, shelf: 0, day: 0, bar: 1, spec: 0 /* TEM-3 quy cách (Tem SP không có) */ },
  kho: { store: 0, price: 0, u2: 0, code: 0, no: 1, shelf: 0, day: 0, bar: 1, spec: 0 },
  bl: { store: 0, price: 1, code: 0, no: 1, shelf: 0, bar: 1, spec: 0 },
  km: KM0, kmb: KM0, fs: {} as Record<string, Fs> /* TEM-4 cỡ chữ theo mẫu (tkey) */,
  gx2: 0 /* người dùng 2026-12-14: cuộn 72×22 (2 tem / hàng) không có khe hở giữa 2 tem → mặc định 0 mm (trước cố định 2 mm); cuộn có khe thì gõ, máy nhớ */,
  tx: 0 /* người dùng 2026-12-14 (tem 72×22, cuộn đo 72 mm: trái thừa 4 mm, phải mất): chỉnh lệch ngang máy in tem, mm (âm = sang trái), máy nhớ */ }; /* TKM-1: công tắc KM — tem kệ (km) và bảng giá lớn (kmb) nhớ riêng */
type Opts = typeof O0;
type G = Record<string, number>;
/* ô in của mẫu đang chọn */
const gOf = (o: Opts): G => (o.kind === 'big' ? o.bl : o[o.kind]);
const isKe = (o: Opts) => o.kind === 'ke' || o.kind === 'kho';
/* TEM-6 ("đồng ý" 2026-12-07, wireframe tem-6.html): tem kệ / kho in giấy thường A4 / A5 → nhiều khổ + Tự chỉnh + khổ riêng từng dòng (máy nhớ theo hàng).
   Máy in tem cuộn / decal giữ 50×30 · 60×40 */
export const SKE = ['40x25', '50x30', '60x40', '70x50', '100x70'], ROLL = ['50x30', '60x40'];
export const free = (o: Pick<Opts, 'kind' | 'out' | 'paper'>) => isKe(o as Opts) && o.out !== 'tem' && o.paper === 'thuong';
/* khổ hợp lệ: rộng 25–200, cao 15–280 mm, vừa giấy trừ lề 5 mm */
export const szOk = (sz: string, out: Out) => { const m = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/.exec(sz); if (!m) return false; const [w, h] = [+m[1], +m[2]], [pw, ph] = PAGE[out === 'a5' ? 'a5' : 'a4'];
  return w >= 25 && w <= 200 && h >= 15 && h <= 280 && w <= pw - 10 && h <= ph - 10; };
export const skeOf = (o: Pick<Opts, 'kind' | 'out' | 'paper' | 'ske'>) => (free(o) ? (szOk(o.ske, o.out) ? o.ske : '50x30') : ROLL.includes(o.ske) ? o.ske : '50x30');
/* khổ kế tiếp lớn hơn (theo diện tích) để đổi nhanh dòng tràn */
export const nextSz = (sz: string) => { const a = sz.split('x').map(Number), ar = a[0] * a[1]; return SKE.find((x) => { const b = x.split('x').map(Number); return b[0] * b[1] > ar && b[0] >= a[0] && b[1] >= a[1]; }); };
const SZK = 'spos.hh.tem.sz';
export const load = (): Opts => { try {
  const x = JSON.parse(localStorage.getItem(KEY) || '{}');
  const o: Opts = { ...O0, ...x, sp: { ...O0.sp, ...x.sp }, ke: { ...O0.ke, ...x.ke }, kho: { ...O0.kho, ...x.kho }, bl: { ...O0.bl, ...x.bl }, km: { ...KM0, ...x.km }, kmb: { ...KM0, ...x.kmb }, dc: { ...O0.dc, ...x.dc }, fs: { ...x.fs }, v: 5 };
  if (x.kind && !x.v) { /* TEM-5: máy đã lưu bản cũ → bật Mã số một lần, bảng giá lớn / tem kệ tắt giá thành mẫu riêng; còn lại giữ */
    o.sp.no = 1; o.ke.no = 1;
    o.bl = { ...O0.bl, code: x.bg?.code ? 1 : 0, spec: x.ke?.spec ? 1 : 0, store: x[x.kind]?.store ? 1 : 0 };
    if (x.out !== 'tem' && x.paper === 'big') o.kind = 'big';
    else if (x.kind === 'ke' && x.ke && !x.ke.price) { o.kind = 'kho'; o.kho = { ...O0.kho, ...x.ke, price: 0, no: 1 }; o.ke.price = 1; }
  }
  if ((o.paper as Paper) === 'big') o.paper = 'thuong';
  if (o.kind === 'big' && o.out === 'tem') o.out = 'a4';
  delete (o as Partial<Opts> & { bg?: unknown }).bg;
  return o;
} catch { return O0; } };
/* TK1 / TK3: tem kệ tắt giá thì chỉ còn mỗi loại một tem, liệt kê cả loại chưa có giá */
/* TKM-1: nhóm KM đang dùng — bảng giá lớn (giấy A4 / A5) · tem kệ · tem SP không in KM */
export const kmOf = (o: Opts): KmOpts | null => (o.kind === 'big' ? o.kmb : o.kind === 'ke' ? o.km : null); /* tem kệ kho: không KM */
const kmCap = (o: Opts) => (o.kind === 'big' ? ({ a4: { 2: 99, 4: 3, 8: 1 }, a5: { 1: 99, 2: 3, 4: 1 } } as Record<string, Record<number, number>>)[o.out === 'a5' ? 'a5' : 'a4'][o.big] ?? 3 : ((h) => (h >= 60 ? 3 : h >= 40 ? 2 : 1))(+skeOf(o).split('x')[1]));
const kmLs = (p: Product, o: Opts, price: number | undefined, unit: string) => {
  const K = kmOf(o); if (!K?.km) return null;
  const cap = K.du ? 99 : kmCap(o), r = kmTem(p.id, K, { price, unit, full: cap >= 99, hanLine: o.kind === 'big' });
  if (!r.ls.length) return null;
  const sh = r.ls.slice(0, r.ls.length > cap ? Math.max(1, cap - (K.more ? 1 : 0)) : cap);
  return { ls: sh, more: r.ls.length - sh.length, K, du: !!K.du };
};
const each = (o: Opts) => o.kind === 'sp' || o.keMode === 'each' || !gOf(o).price;
const ksOf = (p: Product, o: Opts) => (o.kind !== 'sp' && !gOf(o).price ? vkeys(p) : priced(p));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/* mã in dưới vạch (fb = muốn mã hãng nhưng loại chưa có → in tự sinh) */
export function barOf(p: Product, k: string | null, m: BarM = 'auto', u?: string) {
  const bs = barsOf(p, k), main = !u || u === p.units[0].n;
  if (!main) { const x = bs.find((b) => b.u === u && b.src === (m === 'gen' ? 'auto' : 'hang')) ?? bs.find((b) => b.u === u && b.src !== 'cu'); if (x) return { c: x.c, src: SRCN[x.src], fb: false, nu: false }; } /* TEM-2: tem đơn vị phụ = mã vạch của đơn vị đó */
  const h = bs.find((b) => b.src === 'hang' && b.u === p.units[0].n), a = bs.find((b) => b.src === 'auto');
  const b = m === 'gen' ? a ?? h : h ?? a;
  return b ? { c: b.c, src: SRCN[b.src], fb: m === 'hang' && !h, nu: !main } : { c: skuOf(p, k), src: 'Mã SP', fb: false, nu: !main }; /* nu: đơn vị phụ chưa có mã riêng → in mã đơn vị chính */
}
const bar = (c: string, h: number) => { try { return `<div class="tm-b" style="height:${h}mm">${barSvg(c)}</div><div class="tm-bn">${esc(c)}</div>`; } catch { return `<div class="tm-bn">${esc(c)}</div>`; } };

/* CSS tem theo mm (Print Agent in đúng kích thước thật theo DPI máy in tem) */
const CSS = `.tm{box-sizing:border-box;background:#fff;color:#000;padding:1mm 1.5mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.3mm;font:7.5pt/1.15 Arial,sans-serif;text-align:center;overflow:hidden}
.tm-n{font-weight:700;font-size:8pt;max-width:100%;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}.tm-n.n2{font-size:7pt;line-height:1.1}.tm-b{width:100%}.tm-b svg{display:block}.tm-bn{font-size:6.5pt;letter-spacing:.4px}.tm-l{font-size:6.5pt}.tm-st{font-size:6pt;letter-spacing:.2px}
.tm.ke{align-items:flex-start;text-align:left;justify-content:flex-start;font-size:8pt;padding:1.5mm 2mm}.tm.ke .tm-n{font-size:10pt}
.tm-pr{font-size:20pt;font-weight:700;line-height:1.05}.tm-pr small{font-size:8pt;font-weight:400}.tm-pl{font-size:7.5pt}
.tp{display:flex;width:max-content;background:#fff}[data-cl]>.tm:first-child{transform:scaleX(var(--cs));transform-origin:right}[data-cr]>.tm:last-child{transform:scaleX(var(--cs));transform-origin:left}
.tm-km{display:flex;gap:.8mm;align-items:flex-start;width:100%;font-size:6.5pt;line-height:1.15;text-align:left}.tm-km i{font-style:normal;font-weight:700;border:.3mm solid #000;padding:0 .5mm;flex:none}.tm-km i.b{background:#000;color:#fff}
.tm-km span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.tm-km.du span{display:block}
.tm-no{display:inline-block;border:.3mm solid #000;padding:0 .6mm;font-weight:800;font-size:8pt;line-height:1.15;letter-spacing:.2px;white-space:nowrap}
.tm-r{display:flex;gap:1mm;align-items:center;justify-content:center;max-width:100%;flex-wrap:wrap}.tm.ke .tm-r{justify-content:space-between;align-items:flex-end;width:100%;flex-wrap:nowrap}.tm.kho .tm-no{font-size:12pt}.tm.kho .tm-n{font-size:11pt}
.tm-qc{font-size:6.5pt;line-height:1.1;max-width:100%;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}.tm-mo{font-size:6pt;font-weight:700;align-self:flex-end}`;

/* TEM-2: giá của đơn vị tem (đơn vị chính = giá niêm yết) */
const puOf = (p: Product, k: string | null, u?: string) => (!u || u === p.units[0].n ? baseOf(p, k) || 0 : calc({ pid: p.id, vid: k, unit: u, qty: 1, override: null }, 'Lẻ').unitPrice);
type TL = { p: Product; k: string | null; lot?: string; u?: string };
/* CN-1 W5: KL tịnh của đơn vị tem (cỡ ra lẻ = định mức nguồn); hàng / nguồn tính bằng lít → "Thể tích thực"; chưa có cân nặng → không in */
const klOf = (p: Product, k: string | null, u?: string) => {
  const f = unitsOf(p, k).find((x) => x.n === (u || p.units[0].n))?.f ?? 1, src = rlSrc(p);
  if (src && famOf(src) === 'l') return 'Thể tích thực ' + dmTxt(src, dmOf(p) * f);
  if (!src && famOf(p) === 'l') return 'Thể tích thực ' + qtyTxt(p.units[0].n, f);
  const x = kgOf(p, k); return x ? 'KL tịnh ' + kgTxt(x * f) : '';
};
function label0(l: TL, o: Opts) {
  const { p, k } = l, b = barOf(p, k, o.bar, l.u), uu = l.u && l.u !== p.units[0].n ? l.u : '', sn = shop.store?.name ?? '';
  const st = gOf(o).store && sn ? `<div class="tm-st">${esc(sn.slice(0, 26))}</div>` : '';
  if (o.kind === 'sp') {
    /* A2: tên đủ, tối đa 2 dòng (tên dài thu chữ 7pt, mã vạch thấp lại 1mm), không cắt cứng 22 ký tự */
    const s = o.sp, [w, h] = spW(o), n2 = s.name && p.name.length > 24;
    /* NG-1: mã lô (L + số phiếu nhập + yymmdd) — tem chật (tên 2 dòng / có loại / tên cửa hàng) ghép vào dòng cuối, không thì một dòng riêng (mã vạch thấp 1mm) */
    const lt = s.lot && l.lot ? `<b>${esc(l.lot)}</b>` : '', tight = n2 || (s.vn && k) || !!st, own = lt && !tight;
    const ln = [s.code && b.src !== 'Mã SP' ? esc(skuOf(p, k)) : '', s.price ? fmt(puOf(p, k, l.u)) + 'đ' + (uu ? '/' + esc(uu) : '') : uu ? esc(uu) : '', s.kl ? esc(klOf(p, k, l.u)) : '', lt && !own ? lt : ''].filter(Boolean).join(' · ');
    return `<div class="tm" style="width:${w}mm;height:${h}mm">${st}${s.name ? `<div class="tm-n${n2 ? ' n2' : ''}" data-f="n">${esc(p.name)}</div>` : ''}${s.vn && k ? `<div>${esc(vnE(p, k))}</div>` : ''}${bar(b.c, (st ? 6 : 7) - (n2 ? 1 : 0) - (n2 && s.vn && k ? 1 : 0) - (own ? 1 : 0))}`
      + `${s.no || ln ? `<div class="tm-r">${s.no ? `<b class="tm-no" data-f="m">${esc(noOf(p, k))}</b>` : ''}${ln ? `<span class="tm-l" data-f="l">${ln}</span>` : ''}</div>` : ''}${own ? `<div class="tm-l" data-lot>${lt}</div>` : ''}</div>`; /* TEM-5: Mã số đóng khung dưới mã vạch */
  }
  const s = gOf(o), [w, h] = skeOf(o).split('x').map(Number), multi = !!p.variants && !k, u2 = multi || uu ? undefined : unitsOf(p, k)[1]; /* Lát V: đơn vị phụ CỦA LOẠI (hộp 20 / 10…; loại không có thì không in) */
  const body = multi
    ? `<div class="tm-pl">${priced(p).slice(0, 6).map((x) => `${esc(vnE(p, x))} <b>${fmt(p.variants!.price[x])}</b>`).join('<br>')}${priced(p).length > 6 ? `<br>… ${priced(p).length} loại` : ''}</div>`
    : s.price ? `<div class="tm-pr" style="white-space:nowrap">${fmt(puOf(p, k, l.u))}<small>đ/${esc(uu || p.units[0].n)}</small></div>${s.u2 && u2 ? `<div>${esc(u2.n)} ${String(u2.f).replace('.', ',')}: ${fmt(calc({ pid: p.id, vid: k, unit: u2.n, qty: 1, override: null }, 'Lẻ').unitPrice)}đ</div>` : ''}` : '';
  const tl = [s.code ? skuOf(p, k) : '', s.shelf && p.shelf ? p.shelf : '', s.day ? new Date().toLocaleDateString('vi-VN') : ''].filter(Boolean).map(esc).join(' · ');
  /* TKM-1: dòng KM (K9 bảng giá nhiều loại: không giá sau giảm) · 50×30 có KM ẩn mã vạch nhỏ (công tắc) */
  const km = kmLs(p, o, multi ? undefined : puOf(p, k, l.u), uu || p.units[0].n);
  /* TEM-3: Đủ hết — mọi dòng, không cắt 2 hàng chữ; quá 2 dòng chữ nhỏ dần, thấp nhất 5pt */
  const kz = km?.du && km.ls.length > 2 ? ` style="font-size:${Math.max(5, 6.5 - (km.ls.length - 2) * 0.5)}pt"` : '';
  const qc = s.spec ? specV(p, k) : '';
  const kmH = km ? km.ls.map((t, i) => `<div class="tm-km${km.du ? ' du' : ''}"${kz}>${i ? '<i style="visibility:hidden">KM</i>' : `<i${km.K.blk ? ' class="b"' : ''}>KM</i>`}<span>${esc(t)}</span></div>`).join('') + (km.more && km.K.more ? `<div class="tm-mo">+${km.more} KM khác</div>` : '') : '';
  const bh = s.bar && !multi && !(km && km.K.hb && h < 40); /* tem thấp (50×30, 40×25) có KM: ẩn mã vạch nhỏ */
  /* TEM-5: Mã số đóng khung — cùng hàng với giá (một giá) hoặc một dòng riêng */
  const noH = s.no ? `<b class="tm-no" data-f="m">${esc(noOf(p, k))}</b>` : '', pb = body ? `<div data-f="p" style="max-width:100%">${body}</div>` : '';
  return `<div class="tm ke${o.kind === 'kho' ? ' kho' : ''}" style="width:${w}mm;height:${h}mm">${st}<div class="tm-n" data-f="n">${esc(p.name)}${k ? ' ' + esc(vnE(p, k)) : ''}</div>${qc ? `<div class="tm-qc" data-qc data-f="q">${esc(qc)}</div>` : ''}`
    + (noH && pb && !multi ? `<div class="tm-r">${noH}${pb}</div>` : (noH ? `<div class="tm-r">${noH}</div>` : '') + pb)
    + `${kmH ? `<div data-f="k" style="width:100%">${kmH}</div>` : ''}${tl ? `<div class="tm-l" data-f="l">${tl}</div>` : ''}${bh ? bar(b.c, s.price ? 4 : 7) : ''}</div>`;
}
/* TKA-1: tem bảng giá lớn — giá lẻ đơn vị chính; giá đang tính thấp hơn giá niêm yết → gạch giá cũ */
function big0(l: { p: Product; k: string | null }, o: Opts, w: number, h: number) {
  const { p, k } = l, g = o.bl, b = barOf(p, k, o.bar), multi = !!p.variants && !k;
  const bu = baseOf(p, k) || !p.units.some((x) => x.n === p.saleUnit) ? p.units[0].n : p.saleUnit; /* HHD-1: đơn vị chính chưa có giá → bảng giá theo đơn vị bán */
  const now = multi ? 0 : calc({ pid: p.id, vid: k, unit: bu, qty: 1, override: null }, 'Lẻ').unitPrice, base = multi ? 0 : bu === p.units[0].n ? baseOf(p, k) || 0 : now;
  let bs = ''; try { bs = barSvg(b.c); } catch { /* mã không in được */ }
  const km = kmLs(p, o, multi ? undefined : now || base, bu); /* TKM-1 K10: có khối KM thì không gạch giá cũ */
  return bigLabel({ name: esc(p.name + (k ? ' ' + vnE(p, k) : '')), unit: esc(bu), ...(g.price && !multi ? { price: now || base, ...(now && now < base && !km ? { old: base } : {}) } : {}),
    ...(km ? { km: { ls: km.ls.map(esc), more: km.K.more ? km.more : 0, blk: !!km.K.blk, du: km.du } } : {}), ...(g.spec && specV(p, k) ? { spec: esc(specV(p, k)) } : {}),
    ...(g.no ? { no: esc(noOf(p, k)) } : {}), ...(g.code ? { codes: esc(skuOf(p, k)) } : {}),
    ...(g.bar && !multi ? { bar: bs } : {}), ...(g.shelf && p.shelf ? { shelf: esc('Kệ ' + p.shelf) } : {}), ...(g.store && shop.store?.name ? { store: esc(shop.store.name.slice(0, 40)) } : {}) }, w, h);
}
/* TEM-4 W1: cỡ chữ nhớ theo mẫu tem (Tem SP 35×22 / 72×22 · Tem kệ 50×30 / 60×40 · Bảng giá lớn) · tem in = tem đã tự co chữ */
export const tkey = (o: Opts) => (o.kind === 'big' ? 'big' : o.kind === 'sp' ? 'sp' + o.ssp : o.kind + skeOf(o));
const fsOf = (o: Opts): Fs => o.fs?.[tkey(o)] ?? {};
const CSSP = (o: Opts) => CSS + SCSS(o.out === 'a5' ? 'a5' : 'a4').replace(/@page[^}]*}/, '');
const wrap = (h: string, w: number, ht: number) => `<div class="tc" style="position:relative;width:${w}mm;height:${ht}mm">${h}</div>`;
function label(l: TL, o: Opts) {
  const h = label0(l, o);
  if (o.out === 'tem') return fitHtml(h, fsOf(o), CSS);
  const g = gridOf(o); return fitHtml(wrap(h, g.w, g.h), fsOf(o), CSSP(o), true);
}
const big = (l: { p: Product; k: string | null }, o: Opts, w: number, h: number) => fitHtml(wrap(big0(l, o, w, h), w, h), fsOf(o), CSSP(o), true);
const tsz = (o: Opts): [number, number] => (o.kind === 'sp' ? spW(o) : skeOf(o).split('x').map(Number) as [number, number]);
export const gridOf = (o: Opts) => { const [tw, th] = tsz(o); return grid(o.out === 'a5' ? 'a5' : 'a4', o.kind === 'big' ? 'big' : o.paper, { tw, th, dc: o.dc, big: o.big }); };
/* TKA-1: các tờ A4 / A5 (mỗi [data-page] một tờ) */
/* TEM-6 W2: dòng có khổ riêng (sz) → gom theo khổ (thứ tự xuất hiện), mỗi khổ bắt đầu trang mới; "Bắt đầu từ ô số" chỉ áp nhóm đầu. ks = dòng của từng ô (bấm ô → xem tem đó) */
export const oOf = (o: Opts, l: { sz?: string }) => (l.sz && free(o) ? { ...o, ske: l.sz } : o);
export function sheets(ls: (TL & { n: number; sz?: string; key?: string })[], o: Opts, start = 1) {
  const gs = new Map<string, typeof ls>();
  for (const l of ls) { const z = skeOf(oOf(o, l)); gs.set(z, [...(gs.get(z) ?? []), l]); }
  const all: { cs: (string | null)[]; ks: (string | null)[]; g: Dc; sz: string }[] = [];
  let first = true;
  for (const [sz, gl] of gs) {
    const oo = free(o) ? { ...o, ske: sz } : o, g = gridOf(oo), st = o.kind === 'big' || !first ? 1 : start;
    const cells = gl.flatMap((l) => Array.from({ length: l.n }, () => (o.kind === 'big' ? big(l, oo, g.w, g.h) : label(l, oo)))), keys = gl.flatMap((l) => Array.from({ length: l.n }, () => l.key ?? null));
    const kp = pages(keys, g, st);
    pages(cells, g, st).forEach((cs, i) => all.push({ cs, ks: kp[i], g, sz }));
    first = false;
  }
  return all.map((x, i) => ({ h: sheet(x.cs, x.g, o.out === 'a5' ? 'a5' : 'a4', o.paper !== 'decal' && !!o.cut, [i + 1, all.length]) /* TEM-4 W3: Trang n/N */, ks: x.ks, sz: x.sz, n: x.cs.filter((c) => c != null).length }));
}
export const sheetHtml = (ss: string[], o: Opts) => page(`<style>${CSS}${SCSS(o.out === 'a5' ? 'a5' : 'a4')}</style>${ss.join('')}`);
/* một lần in của máy in tem: khung rộng đúng khổ cuộn (2 tem / hàng: R; 1 tem: rộng tem), nội dung dịch tx mm (âm = sang trái).
   người dùng 2026-12-14 (−4: tem phải vừa, tem trái mất chữ — máy không in tới mép trái cuộn): tem đầu (âm) / tem cuối (dương) nén ngang (tw − |tx|) / tw, giữ bố cục như tem kia — thu hẹp bằng lề làm tên / mã lô xuống dòng, tràn cao 22 mm, mất chữ */
const tpage = (h: string, o: Opts) => { const tw = tsz(o)[0], W = two(o) ? +o.ssp.split('x')[0] : tw, tx = Math.max(-8, Math.min(8, +o.tx || 0)), g = gapOf(o);
  return `<div class="tp" data-page style="width:${W}mm;overflow:hidden"><div style="display:flex;flex:none${g ? `;gap:${g}mm` : ''}${tx ? `;margin-left:${tx}mm;--cs:${+((tw - Math.abs(tx)) / tw).toFixed(4)}" data-c${tx < 0 ? 'l' : 'r'}="` : ''}">${h}</div></div>`; };
/* thước căn lề: vạch mỗi 1 mm, số mỗi 5 mm, vạch dày ở mép tem dự định (0 · giữa 2 tem · cuối) — in ra, xem đường cắt thật rơi vào số mấy */
export function rulerHtml(o: Opts) {
  const W = two(o) ? +o.ssp.split('x')[0] : tsz(o)[0], tw = tsz(o)[0], g = gapOf(o), cut = two(o) ? [0, tw, tw + g, W] : [0, W];
  const t = Array.from({ length: Math.floor(W) + 1 }, (_, i) => `<line x1="${i}" x2="${i}" y1="0" y2="${i % 5 ? 3 : i % 10 ? 5 : 7}" stroke="#000" stroke-width=".25"/>${i % 5 ? '' : `<text x="${i}" y="10.5" font-size="3" text-anchor="middle">${i}</text>`}`).join('');
  const c = cut.map((x) => `<line x1="${x}" x2="${x}" y1="0" y2="22" stroke="#000" stroke-width=".8"/>`).join('');
  return page(`<style>${CSS}</style>${tpage(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="22mm" viewBox="0 0 ${W} 22" style="display:block;flex:none">${t}${c}<text x="${W / 2}" y="17" font-size="3" text-anchor="middle">thước căn lề · lệch ngang ${+o.tx || 0} mm</text></svg>`, o)}`);
}
/* mỗi [data-page] = một lần in của máy in tem (2 tem một hàng: khổ cuộn 72) */
export function temHtml(ls: (TL & { n: number })[], o: Opts) {
  const all = ls.flatMap((l) => Array.from({ length: l.n }, () => label(l, o)));
  const per = two(o) ? 2 : 1, pages: string[] = [];
  for (let i = 0; i < all.length; i += per) pages.push(tpage(all.slice(i, i + per).join(''), o));
  return page(`<style>${CSS}</style>${pages.join('')}`);
}

interface Line { p: Product; k: string | null; key: string; n: number; sel: boolean; vis: boolean; lot?: string; u: string; f: number; u0: string; sz?: string /* TEM-6 khổ riêng (đã nhớ) */ }
/* mọi dòng có thể in (cả dòng chưa chọn / bị lọc ẩn). TK2: mở với loại cụ thể → liệt kê đủ loại, chỉ chọn sẵn loại đó */
function build(rows: TemRow[], o: Opts, n: Record<string, number>, sel: Record<string, boolean>, us: Record<string, string>): Omit<Line, 'vis'>[] {
  const g = new Map<string, { p: Product; all: boolean; pre: Record<string, number>; n: number; u?: string; pu: Record<string, string> }>();
  for (const r of rows) {
    const p = byId(r.pid); if (!p) continue;
    const x = g.get(p.id) ?? { p, all: false, pre: {}, n: 1, pu: {} }; g.set(p.id, x);
    if (r.k) { x.pre[r.k] = r.n ?? 1; if (r.u) x.pu[r.k] = r.u; } else { x.all = true; x.n = r.n ?? 1; x.u = r.u; }
  }
  return [...g.values()].flatMap((x) => {
    const p = x.p, pre = Object.keys(x.pre);
    const ks = !p.variants ? [''] : each(o) ? [...new Set([...ksOf(p, o), ...pre])] : [...(x.all ? [''] : []), ...pre];
    return ks.map((k) => {
      const key = p.id + '|' + k, ok = (v?: string) => (v && unitsOf(p, k || null).some((y) => y.n === v) ? v : undefined);
      const u0 = ok(x.pu[k]) ?? ok(x.u) ?? (baseOf(p, k || null) || !ok(p.saleUnit) ? p.units[0].n : p.saleUnit) /* HHD-1: đơn vị chính chưa có giá → đơn vị bán */, u = ok(us[key]) ?? u0;
      return { p, k: k || null, key, n: n[key] ?? x.pre[k] ?? x.n, sel: sel[key] ?? (!k || x.all || x.pre[k] != null), u, u0, f: unitOf(p, u, k || null).f };
    });
  });
}
/* mỗi từ gõ phải khớp ĐẦU một từ / giá trị: "21" = Ø21, không khớp dày 2.1 (ô tìm chung khớp chữ số ở bất kỳ đâu) */
function visible(l: Omit<Line, 'vis'>, q: string, ch: string[]) {
  const p = l.p;
  let ws = norm(`${p.name} ${p.alias} ${p.code}`).split(/[\s/]+/);
  if (l.k) ws = ws.concat(vparts(l.k).map(norm), norm(vnE(p, l.k)).split('/'));
  if (!norm(q).trim().split(/\s+/).filter(Boolean).every((t) => ws.some((w) => w.startsWith(t)))) return false;
  if (!ch.length) return true;
  if (!l.k) return false;
  const by: Record<string, string[]> = {};
  for (const c of ch) { const j = c.indexOf(':'); (by[c.slice(0, j)] ??= []).push(c.slice(j + 1)); }
  const A = p.variants!.attrs, ps = vparts(l.k); /* cùng thuộc tính: HOẶC · khác thuộc tính: VÀ */
  return Object.entries(by).every(([key, vs]) => { const i = A.findIndex((a) => (a.key ?? a.label) === key); return i >= 0 && vs.includes(ps[i]); });
}

export function TemModal({ rows, kind, lot, from, km, onClose }: { rows: TemRow[]; kind?: Kind; lot?: string; from?: string; km?: boolean /* TKM-1 In tem KM từ Bộ KM */; onClose: () => void }) {
  const pos = usePos();
  const [o, setO] = useState<Opts>(() => { const x = load(); return { ...x, ...(kind && !(kind === 'ke' && x.kind === 'big') ? { kind } : {}) /* mở "tem kệ": máy đang dùng Bảng giá lớn thì giữ */, ...(lot ? { sp: { ...x.sp, lot: 1 } } : {}), ...(km ? { kind: 'ke' as Kind, km: { ...x.km, km: 1 }, kmb: { ...x.kmb, km: 1 } } : {}) }; });
  /* NG-1: mã lô — mở từ phiếu nhập → mã của phiếu đó cho mọi tem; không thì phiếu nhập gần nhất của từng hàng (máy chủ) */
  const [lot0, setLot0] = useState(lot ?? ''), [lots, setLots] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    if (!o.sp.lot || lots || MOCK) return;
    const ks = [...new Set(rows.flatMap((r) => { const p = byId(r.pid); return p?.variants && !r.k ? Object.keys(p.variants.price).map((k) => r.pid + '|' + k) : [r.pid + '|' + (r.k ?? '')]; }))];
    api.get<Record<string, string>>('purchase/src/last?ids=' + encodeURIComponent(ks.join(','))).then(setLots, () => setLots({}));
  }, [o.sp.lot]); // eslint-disable-line react-hooks/exhaustive-deps
  const [n, setN] = useState<Record<string, number>>({}), [sel, setSel] = useState<Record<string, boolean>>({});
  const [us, setUs] = useState<Record<string, string>>({}), [slm, setSlm] = useState<'nhap' | 'ton' | 'tay'>(from ? 'nhap' : 'tay'); /* TEM-2: đơn vị tem từng dòng · nguồn SL */
  const [q, setQ] = useState(''), [ch, setCh] = useState<Record<string, boolean>>({}), [cur, setCur] = useState('');
  /* lấy giá mới nhất trước khi in (máy khác có thể vừa đổi giá: tem kệ không được in giá cũ) */
  const [ready, setReady] = useState(false);
  useEffect(() => {
    /* TKM-1 K7: cả bộ KM mới nhất (máy khác vừa sửa bộ) */
    Promise.all([fresh([...new Set(rows.map((r) => r.pid))]), MOCK ? null : api.get<{ kmSets: typeof kmSets; reprint: string[]; rpWhy: Record<string, string> }>('catalog/kmsets').then((r) => {
      kmSets.splice(0, kmSets.length, ...r.kmSets); reprint.splice(0, reprint.length, ...r.reprint); for (const k of Object.keys(rpWhy)) delete rpWhy[k]; Object.assign(rpWhy, r.rpWhy);
    })]).catch((e) => pos.toast('Không lấy được giá mới nhất từ máy chủ, tem in theo giá trên máy này: ' + (e instanceof Error ? e.message : String(e)))).finally(() => setReady(true));
  }, []);
  const put = (x: Partial<Opts>) => setO({ ...o, ...x });
  const chOn = Object.keys(ch).filter((c) => ch[c]);
  const lotOf = (l: { p: Product; k: string | null }) => lot0.trim() || lots?.[l.p.id + '|' + (l.k ?? '')] || '';
  /* TEM-6: khổ riêng từng hàng (máy nhớ) — chỉ khi giấy thường A4 / A5 */
  const [szm, setSzm0] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem(SZK) || '{}'); } catch { return {}; } });
  const setSzm = (x: Record<string, string>) => { setSzm0(x); try { localStorage.setItem(SZK, JSON.stringify(x)); } catch { /* riêng tư */ } };
  const fr = free(o), szOf = (key: string) => (fr && szm[key] && szOk(szm[key], o.out) ? szm[key] : undefined);
  const lines: Line[] = build(rows, o, n, sel, us).map((l) => ({ ...l, lot: lotOf(l), vis: visible(l, q, chOn), sz: szOf(l.key) }));
  const vis = lines.filter((l) => l.vis), chosen = lines.filter((l) => l.sel && l.n > 0), tot = chosen.reduce((a, l) => a + l.n, 0);
  const fbN = chosen.filter((l) => (!l.p.variants || l.k) && barOf(l.p, l.k, o.bar).fb).reduce((a, l) => a + l.n, 0);
  const nuN = chosen.filter((l) => (!l.p.variants || l.k) && barOf(l.p, l.k, o.bar, l.u).nu).length;
  /* TEM-2: đổi đơn vị tem → SL tự quy đổi (2 thùng → 48 lon) */
  const setU = (l: Line, u: string) => { const f = unitOf(l.p, u, l.k).f; setUs({ ...us, [l.key]: u }); if (l.n) setN({ ...n, [l.key]: Math.max(1, Math.round((l.n * l.f) / f)) }); };
  const hid = chosen.filter((l) => !l.vis).length, sp = o.kind === 'sp', multi = rows.some((r) => byId(r.pid)?.variants), sn = shop.store?.name ?? '';
  const curL = lines.find((l) => l.key === cur) ?? vis.find((l) => l.sel) ?? lines[0];
  /* chip giá trị thuộc tính, gom theo thuộc tính */
  const chips = new Map<string, { t: string; pre: string; vs: string[] }>();
  for (const l of lines) if (l.k) l.p.variants!.attrs.forEach((a, i) => { const v = vparts(l.k)[i] ?? ''; if (!v) return; const ak = a.key ?? a.label, c = chips.get(ak) ?? { t: a.label, pre: a.pre ?? '', vs: [] }; chips.set(ak, c); if (!c.vs.includes(v)) c.vs.push(v); });
  const setVis = (f: (l: Line) => boolean) => { const s = { ...sel }; vis.forEach((l) => { s[l.key] = f(l); }); setSel(s); };
  const [all, setAll] = useState(''), [start, setStart] = useState(1), [pi, setPi] = useState(0); /* TKA-1 */
  const [cu, setCu] = useState<{ w: string; h: string } | null>(null), [asz, setAsz] = useState(''); /* TEM-6: ô Tự chỉnh đang gõ · khổ áp cho dòng đang hiện */
  const paper = o.out !== 'tem', sm = paper && tot ? sheets(chosen, o, start) : [], ss = sm.map((x) => x.h), g = paper ? gridOf(o) : null;
  const szs = [...new Set(sm.map((x) => x.sz))], szTxt = szs.length > 1 ? szs.map((x) => x.replace('x', '×')).join(' + ') : skeOf(o).replace('x', '×');
  /* TEM-4 W3: In trang "1,3,5-7" (trống = tất cả) */
  const [pgs, setPgs] = useState(''), pp = parsePages(paper ? pgs : '', ss.length), sub1 = paper && !!pgs.trim() && !pp.err, ssP = sub1 ? pp.ps.map((i) => ss[i - 1]) : ss;
  const pgBad = paper && (!!pp.err || (sub1 && !pp.ps.length));
  const apply = () => { const v = +all.replace(/\D/g, '') || 1, m = { ...n }, s = { ...sel }; vis.forEach((l) => { m[l.key] = v; s[l.key] = true; }); setN(m); setSel(s); pos.toast(`SL ${v} tem cho mọi dòng đang hiện`); };
  /* người dùng 2026-11-28: SL tem theo tồn (dòng đang hiện) — làm tròn xuống theo đơn vị chính; tồn ≤ 0 bỏ chọn */
  const byStock = () => { setSlm('ton'); const m = { ...n }, s = { ...sel }; let z = 0; vis.forEach((l) => { const v = Math.floor(stockOf(l.p, l.k) / l.f + 1e-9); if (v > 0) { m[l.key] = v; s[l.key] = true; } else { s[l.key] = false; z++; } }); setN(m); setSel(s); pos.toast(`SL tem = tồn cho ${vis.length - z} dòng${z ? ` · ${z} dòng hết hàng bỏ chọn` : ''}`); };
  /* TKM-1: nhóm KM đang dùng · hàng có KM · lưu ý trước khi in (K3 nhiều bộ giảm, K4 quà hết tồn) · dấu "có in KM" gửi máy chủ (K5) */
  const K = kmOf(o), kmPs = [...new Set(chosen.map((l) => l.p))], kmN = kmPs.filter((p) => setsOf(p.id).length).length;
  const kmW = K?.km ? [...new Set(kmPs.flatMap((p) => kmTem(p.id, K as KmO, { price: 1, unit: '' }).warn))] : [];
  const temKm = () => { if (!K) return undefined; const m: Record<string, boolean> = {}; for (const p of kmPs) m[p.id] = !!K.km && kmTem(p.id, K as KmO, { price: 1, unit: '' }).ls.length > 0; return m; };
  const kput = (x: Partial<KmOpts>) => put(o.kind === 'big' ? { kmb: { ...o.kmb, ...x } } : { km: { ...o.km, ...x } });
  const go = (force = false) => {
    if (!tot || !ready || pgBad || (fr && cuBad)) return;
    if (ovN && !force) { setAsk(true); setTimeout(() => document.getElementById('tm-ov-go')?.focus(), 30); return; } /* TEM-3: tem không đủ chỗ → hỏi một lần */
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* riêng tư */ }
    const ls = chosen;
    /* in đủ mọi loại của hàng → bỏ cả dòng "đổi giá cả hàng" (pid|) */
    const full = [...new Set(ls.map((l) => l.p))].filter((p) => p.variants && ksOf(p, o).every((k) => ls.some((l) => l.p === p && l.k === k))).map((p) => p.id + '|');
    const done = sp || sub1 || !gOf(o).price ? [] /* tem kho không giá: không thay tem giá */ /* in vài trang: chưa chắc in đủ → giữ "Cần in lại tem kệ" */ : [...ls.map((l) => (l.k ? l.key : l.p.id + '|*')), ...full], size = sp ? (TWO.includes(o.ssp) ? o.ssp.replace('x', '×') + ' (2 tem / hàng)' : '35×22') : szTxt;
    const where = paper ? `giấy ${o.out.toUpperCase()} (${sub1 ? 'trang ' + pp.ps.join(', ') : ss.length + ' tờ'})` : 'máy in tem';
    void sendPrint(paper ? { html: sheetHtml(ssP, o), dev: 'a4', title: `${tot} tem ${sp ? 'SP' : 'kệ'} · ${o.out.toUpperCase()} · ${sub1 ? 'trang ' + pp.ps.join(', ') : ss.length + ' tờ'}`, temDone: done, temKm: temKm() }
      : { html: temHtml(ls, o), dev: 'tem', title: `${tot} tem ${sp ? 'SP' : 'kệ'} ${size}`, temDone: done, temKm: temKm() }, pos.toast).then(() => {
      const cl = reprint.filter((x) => done.includes(x) || done.includes(x.split('|')[0] + '|*'));
      cl.forEach((x) => reprint.splice(reprint.indexOf(x), 1));
      pos.toast(`Đã gửi ${sub1 ? `trang ${pp.ps.join(', ')} · ` : ''}${tot} tem ${sp ? 'SP' : 'kệ'} ${o.kind === 'big' ? 'bảng giá lớn' : size} tới ${where}${cl.length ? ` · bỏ ${cl.length} dòng khỏi "Cần in lại tem kệ"` : ''}`);
    }, (e) => pos.toast('Chưa gửi được lệnh in: ' + (e instanceof Error ? e.message : String(e))));
    onClose();
  };
  /* TK6: Enter / ↓ ↑ sang ô SL khác, Space bật / tắt chọn dòng */
  const move = (from: HTMLElement | null, d: number) => {
    const v = [...document.querySelectorAll<HTMLInputElement>('.tem-n')], x = v[from ? v.indexOf(from as HTMLInputElement) + d : 0];
    if (x) { x.focus(); x.select(); }
  };
  const slKey = (e: React.KeyboardEvent<HTMLInputElement>, l: Line) => {
    if (e.key === ' ') { e.preventDefault(); setSel({ ...sel, [l.key]: !l.sel }); return; }
    if (['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); move(e.currentTarget, e.key === 'ArrowUp' ? -1 : 1); }
  };
  const seg = (k: 'ssp' | 'ske' | 'keMode' | 'bar' | 'out' | 'paper' | 'big', xs: [string | number, string][], label: string) => (
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={label}>{xs.map(([v, t]) => <button key={v} role="radio" data-v={v} aria-checked={o[k] === v} className={`btn sm max-sm:min-h-11 ${o[k] === v ? 'pri' : ''}`} onClick={() => { put({ [k]: v } as Partial<Opts>); setPi(0); }}>{t}</button>)}</div>);
  const test = () => { if (ss[0]) void sendPrint({ html: sheetHtml([ss[0]], o), dev: 'a4', title: `In thử 1 trang tem · ${o.out.toUpperCase()}` }, pos.toast).then(() => pos.toast('Đã gửi in thử 1 trang (canh vỉ decal trên giấy thường)'), (e) => pos.toast('Chưa gửi được lệnh in: ' + (e instanceof Error ? e.message : String(e)))); };
  const dcF = (k: keyof Dc, lb: string) => <label key={k} className="flex flex-col text-[11px] text-muted gap-0.5">{lb}<input className="fld !h-8 !w-[60px] text-right num text-fg" inputMode="decimal" id={'tm-dc-' + k} defaultValue={String(o.dc[k]).replace('.', ',')}
    onBlur={(e) => { const v = +e.target.value.replace(',', '.'); if (v >= 0 && Number.isFinite(v)) put({ dk: 'tu', dc: { ...o.dc, [k]: k === 'c' || k === 'r' ? Math.max(1, Math.round(v)) : v } }); }} /></label>;
  const pw = o.out === 'a5' ? PAGE.a5[0] : PAGE.a4[0];
  /* TEM-5: 4 mẫu — một bấm, ← → đổi mẫu; bảng giá lớn chỉ in giấy A4 / A5 */
  const setKind = (v: Kind) => { put({ kind: v, ...(v === 'big' && o.out === 'tem' ? { out: 'a4' as Out } : {}) }); setPi(0); };
  const MAU: [Kind, string, string][] = [['sp', 'Tem dán hàng', 'Tên · Mã số · Mã vạch'], ['ke', 'Tem kệ trưng bày', 'Tên · Mã số · Giá · Mã vạch'], ['kho', 'Tem kệ kho', 'Tên · Mã số · Mã vạch · không giá'], ['big', 'Bảng giá lớn', 'Tên · Mã số · Giá · Mã vạch · KM']];
  const mauKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); const j = (MAU.findIndex((m) => m[0] === o.kind) + (e.key === 'ArrowLeft' ? 3 : 1)) % 4;
    setKind(MAU[j][0]); document.querySelector<HTMLElement>(`[data-mau="${MAU[j][0]}"]`)?.focus();
  };
  const gk = o.kind === 'big' ? 'bl' : o.kind, gg = gOf(o);
  const chk = (key: string, lb: string, dis = false) => <label key={key} className={`flex items-center gap-1.5 ${dis ? 'opacity-50' : ''}`}><input type="checkbox" id={'tm-o-' + key} disabled={dis} checked={!!gg[key] && !dis} onChange={(e) => put({ [gk]: { ...gg, [key]: e.target.checked ? 1 : 0 } } as Partial<Opts>)} />{lb}</label>;
  /* ô in: chính (theo mẫu) · Thêm (mặc định tắt) */
  const ON: Record<Kind, [string, string][][]> = {
    sp: [[['name', 'Tên hàng'], ['no', 'Mã số']], [['vn', 'Loại'], ['kl', 'KL tịnh'], ['lot', 'Mã lô'], ['code', 'Mã SP'], ['price', 'Giá'], ['store', 'Tên cửa hàng']]],
    ke: [[['no', 'Mã số'], ['price', 'Giá'], ['bar', 'Mã vạch']], [['u2', 'Giá đơn vị phụ'], ['spec', 'Quy cách'], ['shelf', 'Kệ'], ['day', 'Ngày in'], ['code', 'Mã SP'], ['store', 'Tên cửa hàng']]],
    kho: [[['no', 'Mã số'], ['bar', 'Mã vạch']], [['spec', 'Quy cách'], ['shelf', 'Kệ'], ['day', 'Ngày in'], ['code', 'Mã SP'], ['store', 'Tên cửa hàng']]],
    big: [[['no', 'Mã số'], ['price', 'Giá'], ['bar', 'Mã vạch']], [['spec', 'Quy cách'], ['shelf', 'Kệ'], ['code', 'Mã SP'], ['store', 'Tên cửa hàng']]],
  };
  const onSum = ['Tên', ...ON[o.kind].flat().filter(([k]) => k !== 'name' && gg[k]).map(([, t]) => t), ...(o.kind === 'sp' ? ['Mã vạch'] : [])].join(' · ');
  const seen = new Set<string>();
  /* TEM-3 W2: giấy A4 / A5 xem 1 tem lớn (mặc định) hoặc cả tờ (bấm ô → xem ô đó) · máy nhớ */
  const [pv, setPv0] = useState<string>(() => { try { return localStorage.getItem('spos.hh.tem.pv') ?? '1'; } catch { return '1'; } });
  const setPv = (v: string) => { setPv0(v); try { localStorage.setItem('spos.hh.tem.pv', v); } catch { /* riêng tư */ } };
  /* TEM-5: mục tuỳ chọn gập / mở (máy nhớ) · mặc định chỉ mở "Trên tem" */
  const [opn, setOpn0] = useState<Record<string, boolean>>(() => { try { return { tren: true, km: true, ...JSON.parse(localStorage.getItem('spos.hh.tem.open') || '{}') }; } catch { return { tren: true, km: true }; } });
  const setOpn = (k: string, v: boolean) => { if (opn[k] === v) return; const x = { ...opn, [k]: v }; setOpn0(x); try { localStorage.setItem('spos.hh.tem.open', JSON.stringify(x)); } catch { /* riêng tư */ } };
  /* gọi như hàm (không phải component): tránh dựng lại ô nhập mỗi lần gõ */
  const sec = (id: string, t: string, sum: string, children: React.ReactNode) => (
    <details className="border border-line rounded-lg px-2" open={!!opn[id]} onToggle={(e) => setOpn(id, (e.currentTarget as HTMLDetailsElement).open)} data-testid={'tm-sec-' + id}>
      <summary className="cursor-pointer min-h-10 max-sm:min-h-11 flex flex-wrap items-center gap-x-2 py-1"><b className="min-w-[84px]" id={'tm-sec-t-' + id}>{t}</b><span className="text-[12px] text-muted flex-1 min-w-0" data-testid={'tm-sum-' + id}>{sum}</span></summary>
      <div className="flex flex-col gap-1.5 pb-2" role="group" aria-labelledby={'tm-sec-t-' + id}>{children}</div></details>);
  const bigP = o.kind === 'big';
  const cellOf = (l: TL & { sz?: string }) => { const oo = oOf(o, l), gl = paper ? gridOf(oo) : null; return gl ? `<div class="tc" style="position:relative;width:${gl.w}mm;height:${gl.h}mm">${bigP ? big(l, oo, gl.w, gl.h) : label(l, oo)}</div>` : label(l, o); };
  /* TEM-3 W3 / W4: đo tem tràn (KM Đủ hết) · quy cách bị cắt — mỗi dòng đã chọn một tem, đo ngoài màn hình */
  const [ask, setAsk] = useState(false), [ms, setMs] = useState<{ ov: string[]; qc: string[] }>({ ov: [], qc: [] }), mref = useRef<HTMLDivElement>(null);
  const meas = K?.du || (!sp && gg.spec) ? chosen.slice(0, 300).map((l) => `<div data-mk="${esc(l.key)}">${cellOf(l)}</div>`).join('') : ''; /* ponytail: đo tối đa 300 dòng, nhiều hơn thì dòng sau không cảnh báo */
  useEffect(() => {
    const el = mref.current; if (!el) { setMs({ ov: [], qc: [] }); return; }
    const ov: string[] = [], qc: string[] = [];
    el.querySelectorAll<HTMLElement>('[data-mk]').forEach((d) => { const t = d.firstElementChild as HTMLElement | null, q = d.querySelector<HTMLElement>('[data-qc]'), k = d.dataset.mk!;
      if (t && t.scrollHeight > t.clientHeight + 1) ov.push(k); if (q && q.scrollHeight > q.clientHeight + 1) qc.push(k); });
    setMs((x) => (x.ov.join() === ov.join() && x.qc.join() === qc.join() ? x : { ov, qc }));
  }, [meas]);
  const nOf = (ks: string[]) => chosen.filter((l) => ks.includes(l.key)).reduce((a, l) => a + l.n, 0), ovN = meas ? nOf(ms.ov) : 0, qcN = meas ? nOf(ms.qc) : 0;
  useEffect(() => { if (!ovN) setAsk(false); }, [ovN]);
  const smaller = bigP ? BIG[o.out === 'a5' ? 'a5' : 'a4'].filter((x) => x < o.big).pop() : undefined;
  const ovLs = chosen.filter((l) => ms.ov.includes(l.key)).map((l) => ({ l, nx: nextSz(skeOf(oOf(o, l))) })).filter((x) => x.nx);
  /* TEM-6 W2: giấy thường → đổi riêng dòng tràn sang khổ kế tiếp lớn hơn (máy nhớ) */
  const fix = fr && ovLs.length ? { t: ovLs.length === 1 ? `Đổi dòng này sang ${ovLs[0].nx!.replace('x', '×')}` : `Đổi ${ovLs.length} dòng tràn sang khổ lớn hơn`, f: () => setSzm({ ...szm, ...Object.fromEntries(ovLs.map((x) => [x.l.key, x.nx!])) }) }
    : isKe(o) && !paper && o.ske !== '60x40' ? { t: 'Đổi 60×40', f: () => put({ ske: '60x40' }) } : smaller ? { t: `Đổi ${smaller} tem / tờ`, f: () => put({ big: smaller }) } : null;
  /* ‹ › đổi dòng xem trước (dòng đã chọn) · Cả tờ: ô → dòng */
  const pvLs = chosen.length ? chosen : lines, pvI = Math.max(0, pvLs.findIndex((l) => l.key === curL?.key));
  const step = (d: number) => { const x = pvLs[(pvI + d + pvLs.length) % pvLs.length]; if (x) setCur(x.key); };
  const shRef = useRef<HTMLDivElement>(null), one = !paper || pv === '1';
  const pg0 = Math.min(pi, Math.max(0, ss.length - 1));
  const cellKey = (i: number) => sm[pg0]?.ks[i] ?? null;
  const pick = (t: EventTarget | null) => { const c = (t as HTMLElement | null)?.closest<HTMLElement>('.tc[data-i]'); const k = c && cellKey(+c.dataset.i!); if (k) { setCur(k); setPv('1'); } };
  useEffect(() => { shRef.current?.querySelectorAll<HTMLElement>('.tc[data-i]').forEach((c) => { c.tabIndex = 0; c.setAttribute('role', 'button'); c.setAttribute('aria-label', 'Ô ' + (+c.dataset.i! + 1) + ': xem tem này lớn'); c.style.cursor = 'pointer'; }); });
  /* TEM-5: xem trước to nhất vừa khung (đo bề ngang cột xem trước) · Phóng to = xem toàn màn */
  const pvRef = useRef<HTMLDivElement>(null), [pvW, setPvW] = useState(0), [zoom, setZoom] = useState(false);
  useEffect(() => { const el = pvRef.current; if (!el || typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(() => setPvW(el.clientWidth)); ro.observe(el); return () => ro.disconnect(); }, []);
  const gC = paper && curL ? gridOf(oOf(o, curL)) : g, tw = (paper && gC ? gC.w : tsz(o)[0]) * 3.78, th = (paper && gC ? gC.h : tsz(o)[1]) * 3.78, aw = Math.max(120, (pvW || (innerWidth < 768 ? innerWidth - 48 : 520)) - 24);
  const zm = Math.min(3, aw / tw, (innerWidth < 768 ? 340 : Math.min(460, innerHeight * 0.55)) / th), zf = Math.min(4, (innerWidth - 48) / tw, (innerHeight - 170) / th);
  const kmSum = !K ? '' : !K.km ? 'tắt' : ['bật', K.qua ? 'quà' : '', K.giam ? 'giảm theo SL' : '', K.han ? 'hạn' : '', K.du ? 'Đủ hết' : 'Gọn'].filter(Boolean).join(' · ');
  const OUTN: Record<Out, string> = { tem: 'Máy in tem', a4: 'Giấy A4', a5: 'Giấy A5' }, khoTxt = sp ? o.ssp.replace('x', '×') : skeOf(o).replace('x', '×');
  const giaySum = bigP ? `${o.out.toUpperCase()} · ${o.big} tem / tờ${g ? ` · ô ${Math.round(g.w)}×${Math.round(g.h)} mm` : ''}` : !paper ? `Máy in tem · ${khoTxt}` : `${o.out.toUpperCase()} · ${o.paper === 'decal' ? 'decal có ô' : 'giấy thường · ' + khoTxt}${g ? ` · ${g.c * g.r} tem / tờ` : ''}`;
  const FZN: Record<Fz, string> = { s: 'Nhỏ', m: 'Vừa', l: 'Lớn', a: 'Tự động' };
  const ks: [keyof Fs, string][] = [...(sp && !o.sp.name ? [] : [['n', 'Tên'] as [keyof Fs, string]]), ...(gg.no ? [['m', 'Mã số'] as [keyof Fs, string]] : []), ...(!sp && gg.price ? [['p', 'Giá'] as [keyof Fs, string]] : []),
    ...(!sp && gg.spec ? [['q', 'Quy cách'] as [keyof Fs, string]] : []), ...(K?.km ? [['k', 'KM'] as [keyof Fs, string]] : []), ...(!bigP ? [['l', sp ? 'Dòng mã / giá' : 'Dòng mã / ngày'] as [keyof Fs, string]] : [])];
  const fs = fsOf(o), setF = (k: keyof Fs, z: Fz) => put({ fs: { ...o.fs, [tkey(o)]: { ...fs, [k]: z } } });
  const fzSum = ks.filter(([k]) => (fs[k] ?? 'a') !== 'a').map(([k, t]) => `${t} ${FZN[fs[k]!]}`).join(' · ') || 'Tự động';
  const barN = { auto: 'Tự động (hãng nếu có)', gen: 'Luôn tự sinh', hang: 'Luôn mã hãng' }[o.bar];
  const pvBox = (zz: number) => <div className={`block w-fit mx-auto bg-white border border-dashed border-black`} style={{ zoom: zz }} dangerouslySetInnerHTML={{ __html: curL ? cellOf(curL) : '' }} />;
  const nmOf = (l: { p: Product; k: string | null }) => l.p.name + (l.k ? ' ' + vnE(l.p, l.k) : '');
  /* TEM-6 W1: khổ chung giấy thường — 5 khổ + Tự chỉnh (←/→ trong hàng) · W2: ô khổ từng dòng */
  const cuOn = fr && !SKE.includes(skeOf(o)) || cu != null, cuBad = cu != null && !szOk(`${+cu.w.replace(',', '.')}x${+cu.h.replace(',', '.')}`, o.out);
  const skePick = (v: string) => { if (v === 'tu') { const [w, h] = skeOf(o).split('x'); setCu({ w, h }); } else { setCu(null); put({ ske: v }); } setPi(0); };
  const cuSet = (x: { w: string; h: string }) => { setCu(x); const z = `${+x.w.replace(',', '.')}x${+x.h.replace(',', '.')}`; if (szOk(z, o.out)) put({ ske: z }); };
  const SKV = [...SKE, 'tu'], skeCur = cuOn ? 'tu' : skeOf(o);
  const skeSeg = <div className="flex flex-col gap-1" data-testid="tm-ske">
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Khổ tem chung" onKeyDown={(e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault();
      const v = SKV[(SKV.indexOf(skeCur) + (e.key === 'ArrowLeft' ? SKV.length - 1 : 1)) % SKV.length]; skePick(v); setTimeout(() => document.querySelector<HTMLElement>(`[data-testid=tm-ske] [data-v="${v}"]`)?.focus(), 0); }}>
      {SKV.map((v) => <button key={v} type="button" role="radio" data-v={v} aria-checked={skeCur === v} tabIndex={skeCur === v ? 0 : -1} className={`btn sm max-sm:min-h-11 ${skeCur === v ? 'pri' : ''}`} onClick={() => skePick(v)}>{v === 'tu' ? 'Tự chỉnh…' : v.replace('x', '×')}</button>)}</div>
    {cuOn && <div className="flex flex-wrap items-center gap-1.5 text-[12px]" data-testid="tm-cu"><span className="text-muted">Tự chỉnh</span>
      <input className={`fld !h-8 max-sm:!h-11 !w-16 text-right num ${cuBad ? '!border-danger' : ''}`} id="tm-cu-w" inputMode="decimal" aria-label="Rộng tem (mm)" aria-invalid={cuBad || undefined} aria-describedby="tm-cu-h" value={(cu ?? { w: skeOf(o).split('x')[0] }).w} onChange={(e) => cuSet({ w: e.target.value, h: (cu ?? { h: skeOf(o).split('x')[1] }).h })} />×
      <input className={`fld !h-8 max-sm:!h-11 !w-16 text-right num ${cuBad ? '!border-danger' : ''}`} id="tm-cu-ht" inputMode="decimal" aria-label="Cao tem (mm)" aria-invalid={cuBad || undefined} aria-describedby="tm-cu-h" value={(cu ?? { h: skeOf(o).split('x')[1] }).h} onChange={(e) => cuSet({ w: (cu ?? { w: skeOf(o).split('x')[0] }).w, h: e.target.value })} />mm
      <span id="tm-cu-h" className={cuBad ? 'text-danger' : 'text-muted'} role={cuBad ? 'alert' : undefined}>{cuBad ? `Rộng 25–${PAGE[o.out === 'a5' ? 'a5' : 'a4'][0] - 10}, cao 15–${PAGE[o.out === 'a5' ? 'a5' : 'a4'][1] - 10} mm (vừa ${o.out.toUpperCase()}) — đang in khổ ${skeOf(o).replace('x', '×')}` : 'máy nhớ'}</span></div>}
    {skeOf(o) === '70x50' && o.out === 'a4' && !cuOn && <span className="text-[11px] text-muted" data-testid="tm-70">70×50 trên A4 chỉ 2 cột: muốn 3 cột dùng Tự chỉnh 66×50.</span>}</div>;
  const szList = (l: Line) => [...new Set([...SKE, ...(SKE.includes(skeOf(o)) ? [] : [skeOf(o)]), ...(l.sz && !SKE.includes(l.sz) ? [l.sz] : [])])];
  const szSel = (l: Line, cls: string) => <span className={cls}><select className="fld !h-8 max-sm:!h-11 !w-auto max-sm:!w-full max-sm:min-w-0 tem-sz" data-testid="tem-sz" aria-label={'Khổ tem ' + nmOf(l)} value={l.sz ?? ''}
    onChange={(e) => { const x = { ...szm }; if (e.target.value) x[l.key] = e.target.value; else delete x[l.key]; setSzm(x); setPi(0); }}>
    <option value="">chung ({skeOf(o).replace('x', '×')})</option>{szList(l).map((z) => <option key={z} value={z}>{z.replace('x', '×')}</option>)}</select>{l.sz && <span className="tag ml-1" title="Máy nhớ khổ này cho hàng; chọn &quot;chung&quot; để bỏ">nhớ</span>}</span>;
  const applySz = () => { const x = { ...szm }; vis.forEach((l) => { if (asz) x[l.key] = asz; else delete x[l.key]; }); setSzm(x); setPi(0); pos.toast(`Khổ ${asz ? asz.replace('x', '×') : 'chung'} cho ${vis.length} dòng đang hiện`); };
  return (
    <Modal size="xl" title={`In tem · ${from ? 'từ ' + from + ' · ' : ''}${lines.length} dòng`} onClose={onClose}
      footer={<><span className="flex-1 text-[12px] text-muted min-w-0" id="tem-tot">{tot} tem · {chosen.length} dòng đã chọn{hid > 0 && <b data-testid="tem-hid"> ({hid} dòng đã chọn đang bị bộ lọc ẩn, vẫn in)</b>}</span><button className="btn max-sm:min-h-11" onClick={onClose}>Huỷ</button>
        {paper && <button className="btn max-sm:min-h-11" id="tem-test" disabled={!tot || !ready} onClick={test}>In thử 1 trang</button>}
        <button className="btn pri max-sm:min-h-11" id="tem-go" disabled={!tot || !ready || pgBad || (fr && cuBad)} onClick={() => go()}>{!ready ? 'Đang lấy giá mới nhất…' : sub1 ? `IN ${pp.ps.length} TRANG · ${o.out.toUpperCase()}` : `IN ${tot} TEM${paper ? ' · ' + o.out.toUpperCase() : ''}`}<kbd className="max-sm:hidden"> · Ctrl+Enter</kbd></button></>}>
      <div className="flex flex-col gap-2.5" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); go(); } }}>
        {/* TEM-5 W1: 4 mẫu ở đầu + In ra */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2" role="radiogroup" aria-label="Mẫu tem" data-testid="tm-mau" onKeyDown={mauKey}>
          {MAU.map(([v, t, d]) => <button key={v} type="button" role="radio" data-v={v} data-mau={v} aria-checked={o.kind === v} tabIndex={o.kind === v ? 0 : -1}
            className={`text-left rounded-lg border-2 px-2.5 py-1.5 min-h-14 min-w-0 cursor-pointer transition-colors ${o.kind === v ? 'border-fg bg-fg text-surface' : 'border-line hover:border-fg bg-surface'}`} onClick={() => setKind(v)}>
            <b className="block text-[14px] leading-tight">{t}</b><span className={`block text-[11.5px] leading-tight mt-0.5 ${o.kind === v ? 'opacity-85' : 'text-muted'}`}>{d}</span></button>)}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]" data-testid="tm-out"><b>In ra</b>
          {seg('out', (bigP ? [['a4', 'Giấy A4'], ['a5', 'Giấy A5']] : [['tem', 'Máy in tem'], ['a4', 'Giấy A4'], ['a5', 'Giấy A5']]) as [Out, string][], 'In ra')}
          {bigP && <><b className="ml-1">Mỗi tờ</b>{seg('big', BIG[o.out === 'a5' ? 'a5' : 'a4'].map((n) => [n, `${n} tem`] as [number, string]), 'Số tem bảng giá mỗi tờ')}</>}
          {!paper && <span className="text-muted">· {OUTN.tem} {khoTxt}</span>}</div>
        <div className="grid gap-3 grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start">
          <div className="flex flex-col gap-1.5 min-w-0 max-md:order-2 text-[12.5px]">
          {(multi || lines.length > 8) && <>
            <input className="fld" id="tem-q" autoFocus autoComplete="off" aria-label="Lọc dòng in tem" placeholder="Lọc: gõ tên / thông số / mã · Enter xuống SL" value={q}
              onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); move(null, 0); } }} />
            {chips.size > 0 && <div className="flex flex-wrap gap-x-3 gap-y-1" data-testid="tem-chips">{[...chips].map(([key, c]) => (
              <span key={key} className="flex flex-wrap items-center gap-1"><span className="text-[11.5px] text-muted">{c.t}:</span>{c.vs.map((v) => { const id = key + ':' + v; return (
                <button key={v} className={`btn sm !h-6 !px-2 max-sm:!h-11 ${ch[id] ? 'pri' : ''}`} aria-pressed={!!ch[id]} data-chip={id} onClick={() => setCh({ ...ch, [id]: !ch[id] })}>{c.pre + v}</button>); })}</span>))}</div>}</>}
          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]" data-testid="tem-tools">
            {q || chOn.length ? <span>Đang lọc <b>{vis.length}/{lines.length}</b></span> : <span><b>{lines.length}</b> dòng</span>}
            <button className="btn sm max-sm:min-h-11" id="tem-all" onClick={() => setVis(() => true)}>Chọn hết</button><button className="btn sm max-sm:min-h-11" id="tem-none" onClick={() => setVis(() => false)}>Bỏ hết</button>
            <span className="text-muted">· SL</span><input className="fld !w-14 !h-8 max-sm:!h-11 text-right" id="tem-set" inputMode="numeric" placeholder="1" aria-label="SL tem cho mọi dòng đang hiện" value={all}
              onChange={(e) => setAll(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); apply(); } }} />
            <button className="btn sm max-sm:min-h-11" id="tem-apply" onClick={apply}>Áp cho dòng đang hiện</button>
            {fr && <span className="flex flex-wrap items-center gap-1.5" data-testid="tem-asz"><span className="text-muted">· Khổ</span><select className="fld !h-8 max-sm:!h-11 !w-auto" id="tem-asz" aria-label="Khổ tem cho mọi dòng đang hiện" value={asz} onChange={(e) => setAsz(e.target.value)}>
              <option value="">chung</option>{[...new Set([...SKE, skeOf(o)])].map((z) => <option key={z} value={z}>{z.replace('x', '×')}</option>)}</select>
              <button className="btn sm max-sm:min-h-11" id="tem-asz-go" onClick={applySz}>Áp khổ cho dòng đang hiện</button></span>}
            </div>
          {sp && <div className="flex flex-wrap items-center gap-1 text-[12.5px]" role="radiogroup" aria-label="Nguồn SL tem" data-testid="tem-slm"><span className="text-muted">SL tem:</span>
            {from && <button type="button" role="radio" aria-checked={slm === 'nhap'} id="tem-nhap" className={`btn sm max-sm:min-h-11 ${slm === 'nhap' ? 'pri' : ''}`} title={'SL và đơn vị theo ' + from}
              onClick={() => { setSlm('nhap'); setN({}); setUs({}); pos.toast('SL tem theo ' + from); }}>Theo nhập</button>}
            <button type="button" role="radio" aria-checked={slm === 'ton'} id="tem-stock" className={`btn sm max-sm:min-h-11 ${slm === 'ton' ? 'pri' : ''}`} onClick={byStock} title="SL tem = tồn hiện tại theo đơn vị tem; tồn 0 / âm thì bỏ chọn">SL = tồn</button>
            <button type="button" role="radio" aria-checked={slm === 'tay'} id="tem-tay" className={`btn sm max-sm:min-h-11 ${slm === 'tay' ? 'pri' : ''}`} onClick={() => { setSlm('tay'); move(null, 0); }}>Gõ tay</button>
          </div>}
          <div className="overflow-auto max-h-[60dvh] max-md:max-h-[50dvh]">
            <table className="w-full text-[14px]" data-testid="tem-rows"><thead><tr className="text-left text-muted text-[12px]"><th className="w-7" /><th className="font-medium">Hàng · loại</th><th className="font-medium">Mã số</th><th className="font-medium max-sm:hidden">Mã vạch in</th><th className="font-medium">Đơn vị</th>{fr && <th className="font-medium max-sm:hidden">Khổ tem</th>}<th className="font-medium text-right">SL tem</th></tr></thead>
              <tbody>{vis.length ? vis.flatMap((l, i) => {
                const p = l.p, grp = lines.filter((x) => x.p === p && x.k), out = [], sub = !!l.k && grp.length > 1, nm = nmOf(l);
                if (sub && !seen.has(p.id)) {
                  seen.add(p.id);
                  const gv = grp.filter((x) => x.vis), on = gv.every((x) => x.sel);
                  out.push(<tr key={'g' + p.id} className="border-t border-line bg-surface-2" data-g={p.id}>
                    <td className="py-1.5"><input type="checkbox" id={'tg-' + p.id} aria-label={'Chọn mọi loại đang hiện của ' + p.name} checked={on} onChange={(e) => { const s = { ...sel }; gv.forEach((x) => { s[x.key] = e.target.checked; }); setSel(s); }} /></td>
                    <td colSpan={fr ? 6 : 5}><label htmlFor={'tg-' + p.id}><b>{p.name}</b> · <span data-testid="tg-n">{grp.filter((x) => x.sel).length}/{grp.length} loại đã chọn</span></label></td></tr>);
                }
                const b = barOf(p, l.k, o.bar, l.u), gop = !!p.variants && !l.k, uo = gop ? [] : unitsOf(p, l.k);
                out.push(<tr key={l.key} data-key={l.key} className={`border-t border-line ${l.sel ? '' : 'opacity-55'} ${curL?.key === l.key ? 'bg-primary/8' : ''}`} onClick={() => setCur(l.key)}>
                  <td className="py-1.5"><input type="checkbox" className="tem-c" aria-label={'Chọn ' + nm} checked={l.sel} onChange={(e) => setSel({ ...sel, [l.key]: e.target.checked })} /></td>
                  <td className={`min-w-0 ${sub ? 'pl-4' : ''}`}>{sub ? <b>{vnE(p, l.k!)}</b> : <>{p.name}{l.k ? <b> {vnE(p, l.k)}</b> : gop ? <span className="text-[11.5px] text-muted"> (bảng giá {priced(p).length} loại)</span> : null}</>}{fr && szSel(l, 'sm:hidden flex items-center gap-1 mt-1 min-w-0')}</td>
                  <td className="font-mono font-bold whitespace-nowrap text-[13px]" data-testid="tem-no">{gop ? '' : noOf(p, l.k)}</td>
                  <td className="text-[12px] max-sm:hidden">{gop ? 'không in mã (bảng giá)' : <>{b.c} <span className="tag">{b.src}</span>{b.nu && <span className="text-warning" data-testid="tem-nu"> · {l.u} chưa có mã riêng</span>}</>}</td>
                  <td className="text-[12px]">{uo.length > 1 ? <><select className="fld !h-8 max-sm:!h-11 !w-auto tem-u" aria-label={'Đơn vị tem ' + nm} value={l.u} onChange={(e) => setU(l, e.target.value)}>{uo.map((u) => <option key={u.n} value={u.n}>{u.n}</option>)}</select>
                    {l.u !== l.u0 ? <span className="block text-muted" data-testid="tem-cv">đổi từ {l.u0}</span> : from && <span className="block text-muted">nhập theo {l.u}</span>}</> : gop ? '' : l.u}</td>
                  {fr && <td className="max-sm:hidden">{szSel(l, 'flex items-center')}</td>}
                  <td className="text-right"><input className="fld !w-[64px] !h-9 max-sm:!h-11 text-right tem-n" inputMode="numeric" autoFocus={!multi && lines.length <= 8 && i === 0} aria-label={'SL tem ' + nm} value={l.n}
                    onFocus={() => setCur(l.key)} onKeyDown={(e) => slKey(e, l)}
                    onChange={(e) => { const v = +e.target.value.replace(/\D/g, '') || 0; setN({ ...n, [l.key]: v }); setSlm('tay'); if (v && !l.sel) setSel({ ...sel, [l.key]: true }); }} /></td>
                </tr>);
                return out;
              }) : <tr><td colSpan={fr ? 7 : 6} className="py-2 text-muted">Không dòng nào khớp bộ lọc</td></tr>}</tbody></table>
          </div>
          <p className="text-[11.5px] text-muted m-0">Bỏ chọn = không in (chọn lại được). Space trên ô SL: bật / tắt chọn dòng · Enter / ↓ ↑: sang dòng khác.</p>
          {/* TEM-5: tuỳ chọn gập dưới danh sách (cột phải = xem trước dính đầu) */}
          {sec("tren", "Trên tem", onSum, <>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-x-3 gap-y-0.5 [&_label]:min-h-8 max-sm:[&_label]:min-h-11" data-testid="tm-on">
              {ON[o.kind][0].map(([k, t]) => chk(k, t))}
              <span className="col-span-full text-[11px] text-muted mt-0.5">Thêm</span>
              {ON[o.kind][1].map(([k, t]) => chk(k, t, (k === 'store' && !sn) || (k === 'u2' && !gg.price)))}
            </div>
            {sp && !!o.sp.lot && <div className="flex flex-wrap items-center gap-1.5 text-[12px]" data-testid="tm-lot-w">
              <input id="tm-lot" className="fld !h-8 max-sm:!h-11 !w-40" aria-label="Mã lô in trên tem" value={lot0} placeholder="phiếu gần nhất từng hàng" onChange={(e) => setLot0(e.target.value.slice(0, 20))} />
              <span className="text-muted">{lot0.trim() ? 'một mã cho mọi tem' : `L + số phiếu nhập + ngày yymmdd${lots ? ` · ${chosen.filter((l) => !lotOf(l)).length ? chosen.filter((l) => !lotOf(l)).length + ' dòng chưa có phiếu nhập (không in mã lô)' : ''}` : ' · đang lấy…'}`}</span></div>}
            {!sn && <p className="text-[11.5px] text-muted m-0" data-testid="tm-nostore">Chưa nhập tên cửa hàng: Chủ nhập ở <a className="underline" href="#/mau-in">Mẫu in › Thông tin cửa hàng</a>.</p>}
          </>)}
          {sec("giay", "Khổ & giấy", giaySum, <>
            {paper && !bigP && seg('paper', [['thuong', 'Giấy thường · cắt tay'], ['decal', 'Decal có ô']], 'Kiểu giấy')}
            {paper && o.paper === 'decal' && !bigP && <div className="flex flex-col gap-1" data-testid="tm-decal"><select className="fld !w-auto" id="tm-dk" aria-label="Mẫu vỉ decal" value={o.out === 'a4' ? o.dk : 'tu'}
              onChange={(e) => { const d = DECALS.find((x) => x.k === e.target.value); put(d ? { dk: d.k, dc: d.d } : { dk: 'tu' }); }}>{o.out === 'a4' && DECALS.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}<option value="tu">Tự chỉnh…</option></select>
              {(o.dk === 'tu' || o.out !== 'a4') && <div className="flex flex-wrap gap-1.5" key={o.dk + o.out}>{dcF('c', 'Cột')}{dcF('r', 'Hàng')}{dcF('w', 'Ô rộng mm')}{dcF('h', 'Ô cao mm')}{dcF('t', 'Lề trên')}{dcF('l', 'Lề trái')}{dcF('gx', 'Cách ngang')}{dcF('gy', 'Cách dọc')}</div>}
              <span className="text-[11px] text-muted">Số ô / khổ là gợi ý: kiểm theo vỉ thật, lệch thì Tự chỉnh (máy nhớ). In thử 1 trang trên giấy thường để canh.</span></div>}
            {bigP && o.big > 1 && <label className="flex items-center gap-1.5 min-h-8 max-sm:min-h-11"><input type="checkbox" id="tm-cut2" checked={!!o.cut} onChange={(e) => put({ cut: e.target.checked ? 1 : 0 })} />Đường cắt</label>}
            {paper && !bigP && <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><label className="flex items-center gap-1.5">Bắt đầu từ ô số<input className="fld !h-8 max-sm:!h-11 !w-14 text-right num" id="tm-start" inputMode="numeric" value={start}
              onChange={(e) => { setStart(Math.max(1, +e.target.value.replace(/\D/g, '') || 1)); setPi(0); }} /></label>
              {o.paper === 'thuong' && <label className="flex items-center gap-1.5 min-h-8 max-sm:min-h-11"><input type="checkbox" id="tm-cut" checked={!!o.cut} onChange={(e) => put({ cut: e.target.checked ? 1 : 0 })} />Đường cắt</label>}</div>}
            {!bigP && (!paper || o.paper === 'thuong') && <><span className="text-[11.5px] text-muted">Khổ tem{g && <span data-testid="tm-per"> → {g.c * g.r} tem / tờ {o.out.toUpperCase()} ({g.c} × {g.r})</span>}</span>{sp ? seg('ssp', [['35x22', '35×22 · cuộn 1 hàng'], ['72x22', '72×22 · 2 tem / hàng']], 'Khổ tem SP') : fr ? skeSeg : seg('ske', [['50x30', '50×30'], ['60x40', '60×40']], 'Khổ tem kệ')}</>}
            {o.out === 'tem' && !bigP && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]" data-testid="tm-txl">
              <span className="flex items-center gap-1.5"><label htmlFor="tm-tx">Chỉnh lệch ngang</label>
                <input type="number" step={0.5} min={-8} max={8} id="tm-tx" className="fld !h-8 max-sm:!h-11 !w-20 text-right num" value={o.tx} onChange={(e) => put({ tx: Math.max(-8, Math.min(8, +e.target.value || 0)) })} />mm</span>
              {sp && TWO.includes(o.ssp) && <span className="flex items-center gap-1.5" data-testid="tm-gxl"><label htmlFor="tm-gx">Khe giữa 2 tem</label>
                <input type="number" step={0.5} min={0} max={10} id="tm-gx" className="fld !h-8 max-sm:!h-11 !w-20 text-right num" value={o.gx2} onChange={(e) => put({ gx2: Math.max(0, Math.min(10, +e.target.value || 0)) })} />mm</span>}
              <button type="button" className="btn sm max-sm:min-h-11" id="tm-ruler" onClick={() => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* riêng tư */ }
                void sendPrint({ html: rulerHtml(o), dev: 'tem', title: 'thước căn lề ' + (sp ? o.ssp : skeOf(o)).replace('x', '×') }, pos.toast).then(() => pos.toast('Đã gửi thước căn lề tới máy in tem'), (e) => pos.toast('Chưa gửi được: ' + (e instanceof Error ? e.message : String(e)))); }}>In thước căn lề</button>
              <span className="basis-full text-[11px] text-muted">{sp && TWO.includes(o.ssp) && 'Khe giữa 2 tem: đo trên cuộn (cuộn liền = 0). '}In thước căn lề: vạch dày là mép tem phần mềm dự định. Đường cắt thật giữa 2 tem rơi vào vạch số mấy → lệch ngang = số đó − vạch dày (VD vạch dày 36, đường cắt ở 32 → gõ −4). Số dương dịch sang phải, số âm sang trái. Máy này nhớ.</span></div>}
            {(o.kind === 'ke' || bigP) && multi && <><span className="text-[11.5px] text-muted">Hàng nhiều loại</span>{gg.price ? seg('keMode', [['each', 'Mỗi loại một tem'], ['gop', 'Gộp 1 tem bảng giá']], 'Hàng nhiều loại')
              : <span className="text-[11.5px] text-muted" data-testid="tm-kem-off">Mỗi loại một tem (tắt Giá thì không gộp bảng giá được)</span>}</>}
            {bigP && <span className="text-[11px] text-muted">Bảng giá lớn in bằng máy in thường A4 / A5.</span>}
          </>)}
          {sec("co", "Cỡ chữ", fzSum, <>
            <div className="flex flex-col gap-1" data-testid="tm-fs">{ks.map(([k, t]) => <div key={k} className="flex flex-wrap items-center gap-1.5"><span className="w-28 text-muted">{t}</span>
              <span className="flex flex-wrap gap-1" role="radiogroup" aria-label={'Cỡ chữ ' + t}>{([['s', 'Nhỏ'], ['m', 'Vừa'], ['l', 'Lớn'], ['a', 'Tự động']] as [Fz, string][]).map(([z, zt]) =>
                <button key={z} type="button" role="radio" id={`tm-fz-${k}-${z}`} aria-checked={(fs[k] ?? 'a') === z} className={`btn sm max-sm:min-h-11 ${(fs[k] ?? 'a') === z ? 'pri' : ''}`} onClick={() => setF(k, z)}>{zt}</button>)}</span></div>)}
              <span className="text-[11px] text-muted">Tự động: chữ to nhất vừa khổ tem, không tràn / không cắt (tên dài xuống 2 dòng trước). Chỉnh tay một thông tin thì các thông tin Tự động co theo chỗ còn lại. Máy nhớ theo mẫu tem.</span></div>
          </>)}
          {sec("ma", "Mã vạch", barN + (fbN || nuN ? ' · có lưu ý' : ''), <>
            {seg('bar', [['auto', 'Tự động (hãng nếu có)'], ['gen', 'Luôn tự sinh'], ['hang', 'Luôn mã hãng']], 'Mã vạch')}
            {nuN > 0 && <span className="text-[11.5px] text-muted" data-testid="tm-nu">{nuN} dòng in đơn vị phụ chưa có mã vạch riêng → in mã đơn vị chính (quét ra 1 {'đơn vị chính'}): tạo mã ở hồ sơ hàng</span>}
            {fbN > 0 && <span className="text-[11.5px] text-muted" data-testid="tm-fb">{fbN} tem chưa có mã hãng (đơn vị chính) → in mã tự sinh</span>}
          </>)}
          {K && <details className="border border-line rounded-lg px-2" open={!!opn.km} onToggle={(e) => setOpn('km', (e.currentTarget as HTMLDetailsElement).open)} data-testid="tm-km">
            <summary className="cursor-pointer min-h-10 max-sm:min-h-11 flex flex-wrap items-center gap-x-2 py-1"><b className="min-w-[84px]" id="tm-km-t">Khuyến mãi</b><span className="text-[12px] text-muted flex-1 min-w-0" data-testid="tm-km-sum">{kmSum} · {kmN} hàng có KM{bigP ? ' · bảng giá lớn nhớ riêng' : ''}</span></summary>
            <div className="flex flex-col gap-1.5 pb-2" role="group" aria-labelledby="tm-km-t">
              <span className="flex flex-wrap items-center gap-1.5 text-[12px]"><span className="text-muted">Dòng KM</span><span className="flex flex-wrap gap-1" role="radiogroup" aria-label="Dòng KM">{([[0, 'Gọn'], [1, 'Đủ hết']] as const).map(([v, t]) =>
                <button key={v} type="button" role="radio" aria-checked={K.du === v} disabled={!K.km} data-kdu={v} className={`btn sm max-sm:min-h-11 ${K.du === v ? 'pri' : ''}`} onClick={() => kput({ du: v })}>{t}</button>)}</span>
                <span className="text-[11px] text-muted">{K.du ? 'in mọi dòng KM, quà "chọn 1 trong" mỗi quà một dòng, chữ tự nhỏ' : 'theo khổ tem, dài thì cắt + "+N KM khác"'}</span></span>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-3 gap-y-0.5">{([['km', 'In KM'], ['qua', 'Quà tặng'], ['giam', 'Giảm theo SL'], ['han', 'Hạn (đến dd/mm)'], ['gtq', 'Giá trị quà'], ...(K.du ? [] : [['more', '"+N KM khác"']]), ['blk', 'Nhãn KM nền đen'],
                ...(!bigP ? [['hb', 'Có KM thì ẩn mã vạch nhỏ (50×30)']] : [])] as [keyof KmOpts, string][]).map(([k, t]) => { const dis = k !== 'km' && !K.km; return (
                <label key={k} className={`flex items-center gap-1.5 min-h-8 max-sm:min-h-11 ${dis ? 'opacity-50' : ''}`}><input type="checkbox" id={'tm-k-' + k} disabled={dis} checked={!!K[k]} onChange={(e) => kput({ [k]: e.target.checked ? 1 : 0 })} />{t}</label>); })}</div>
              <span className="flex flex-wrap items-center gap-1.5 text-[12px]"><span className="text-muted">Bộ giảm % in</span><span className="flex flex-wrap gap-1" role="radiogroup" aria-label="Bộ giảm % in">{([[1, 'Giá sau giảm'], [0, '% giảm']] as const).map(([v, t]) =>
                <button key={v} type="button" role="radio" aria-checked={K.gia === v} disabled={!K.km} data-kgia={v} className={`btn sm max-sm:min-h-11 ${K.gia === v ? 'pri' : ''}`} onClick={() => kput({ gia: v })}>{t}</button>)}</span></span>
              <span className="text-[11px] text-muted">Bộ giảm đ là giảm cả dòng → in "giảm …đ". Mức "Từ N" theo đơn vị chính. Chỉ in bộ đang chạy hôm nay.</span>
              {kmW.length > 0 && <div className="text-[12px] border-l-4 border-warning pl-2" data-testid="tm-km-warn"><b>Lưu ý trước khi in</b> (vẫn in được):<ul className="m-0 pl-4">{kmW.map((x) => <li key={x}>{x}</li>)}</ul></div>}
            </div>
          </details>}
          <p className="text-[11.5px] text-muted m-0">{sp ? 'Tem dán hàng mặc định không in giá (giá đổi thì tem cũ không sai).' : 'Tem kệ / bảng giá không bao giờ in giá nhóm, vốn.'}{paper ? ' Giấy A4 / A5 in bằng máy in thường.' : ''}</p>
          {meas && <div ref={mref} aria-hidden="true" className="fixed -left-[10000px] top-0 invisible pointer-events-none"><style>{CSS + SCSS(o.out === 'a5' ? 'a5' : 'a4').replace(/@page[^}]*}/, '')}</style><div dangerouslySetInnerHTML={{ __html: meas }} /></div>}
        </div>
        <div className="flex flex-col gap-2 text-[12.5px] min-w-0 max-md:order-1 md:sticky md:-top-3 md:z-[2]">
          {/* TEM-5 W1: xem trước lớn, dính đầu khi cuộn tuỳ chọn (máy tính) */}
          <div ref={pvRef} className="md:-mt-3 md:pt-3 bg-surface pb-1 flex flex-col gap-1.5" data-testid="tem-pv">
            <div className="flex flex-wrap items-center gap-1.5"><span className="lbl flex-1 min-w-[140px]">Xem trước · <span data-testid="tem-pv-n">{curL ? nmOf(curL) : ''}</span></span>
              {paper && <span className="flex gap-1" role="radiogroup" aria-label="Kiểu xem trước">{([['1', '1 tem'], ['to', 'Cả tờ']] as const).map(([v, t]) =>
                <button key={v} type="button" role="radio" aria-checked={pv === v} data-pv={v} className={`btn sm max-sm:min-h-11 ${pv === v ? 'pri' : ''}`} onClick={() => setPv(v)}>{t}</button>)}</span>}
              {curL && <button type="button" className="btn sm max-sm:min-h-11" id="tem-zoom" onClick={() => setZoom(true)}>Phóng to</button>}</div>
            {paper && pv === 'to' && ss.length > 0 ? <div className="bg-surface-2 border border-line rounded-lg p-2 overflow-hidden" data-testid="tem-sheet"><style>{CSS + SCSS(o.out === 'a5' ? 'a5' : 'a4').replace(/@page[^}]*}/, '')}</style>
              <div className="flex flex-wrap items-center gap-1.5 mb-1 text-[11.5px]"><span data-testid="tem-pages">Trang {pg0 + 1} / {ss.length}{szs.length > 1 && sm[pg0] ? ` · ${sm[pg0].sz.replace('x', '×')}` : ''}</span>
                <button className="btn sm !h-7 max-sm:!h-11" aria-label="Trang trước" disabled={pi <= 0} onClick={() => setPi(pi - 1)}>‹</button><button className="btn sm !h-7 max-sm:!h-11" aria-label="Trang sau" disabled={pi >= ss.length - 1} onClick={() => setPi(pi + 1)}>›</button>
                <span className="text-muted">· bấm một ô để xem lớn · ← → lật trang</span></div>
              <div ref={shRef} className="border border-black bg-white w-fit max-w-full mx-auto" style={{ zoom: Math.min(1, aw / (pw * 3.78)) }} onClick={(e) => pick(e.target)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e.target); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setPi(Math.max(0, Math.min(ss.length - 1, pg0 + (e.key === 'ArrowLeft' ? -1 : 1)))); } }}
                dangerouslySetInnerHTML={{ __html: ss[pg0] }} /></div>
            : curL ? <div className={`bg-surface-2 border border-line rounded-lg p-2 overflow-auto ${ms.ov.includes(curL.key) && meas ? '!border-danger border-2' : ''}`} data-testid={paper ? 'tem-one' : 'tem-prev'} data-ov={(meas && ms.ov.includes(curL.key)) || undefined}>
              <style>{CSS + (paper ? SCSS(o.out === 'a5' ? 'a5' : 'a4').replace(/@page[^}]*}/, '') : '')}</style>{pvBox(zm)}</div> : <p className="text-muted">Chưa có dòng nào</p>}
            {one && pvLs.length > 1 && <div className="flex items-center gap-1.5 text-[11.5px]"><button className="btn sm ib max-sm:min-h-11 max-sm:min-w-11" aria-label="Dòng trước" data-testid="pv-prev" onClick={() => step(-1)}><ChevronLeft /></button>
              <span className="flex-1 text-center text-muted" data-testid="pv-i">tem {pvI + 1} / {pvLs.length}{paper && gC ? ` · ô ${Math.round(gC.w)}×${Math.round(gC.h)} mm` : ` · ${khoTxt} mm`}</span>
              <button className="btn sm ib max-sm:min-h-11 max-sm:min-w-11" aria-label="Dòng sau" data-testid="pv-next" onClick={() => step(1)}><ChevronRight /></button></div>}
            {paper && ss.length > 1 && <div className="flex flex-col gap-1 text-[12px]" data-testid="tm-pgs">
              <div className="flex flex-wrap items-center gap-1.5"><b data-testid="tm-pgs-n">Khổ {o.out.toUpperCase()} · {tot} tem · {ss.length} trang</b>{szs.length > 1 && <span className="basis-full text-muted" data-testid="tm-szg">{szs.map((z) => { const ix = sm.map((x, i) => (x.sz === z ? i + 1 : 0)).filter(Boolean); return `${z.replace('x', '×')}: ${sm.filter((x) => x.sz === z).reduce((a, x) => a + x.n, 0)} tem · trang ${ix.length > 1 ? ix[0] + '–' + ix[ix.length - 1] : ix[0]}`; }).join(' | ')}</span>}
                <label className="flex items-center gap-1.5">In trang<input className={`fld !h-8 !w-[110px] max-sm:!h-11 ${pp.err ? '!border-danger' : ''}`} id="tm-pages" inputMode="numeric" placeholder="tất cả" aria-invalid={!!pp.err || undefined} aria-describedby="tm-pages-h" value={pgs} onChange={(e) => setPgs(e.target.value.slice(0, 60))} /></label>
                <button type="button" className={`btn sm max-sm:min-h-11 ${pgs.trim() ? '' : 'pri'}`} id="tm-pages-all" aria-pressed={!pgs.trim()} onClick={() => setPgs('')}>Tất cả</button></div>
              <span id="tm-pages-h" className={pp.err || (sub1 && !pp.ps.length) ? 'text-danger' : 'text-muted'} role={pp.err ? 'alert' : undefined} data-testid="tm-pages-h">{pp.err || (sub1 ? (pp.miss.length ? `Trang ${pp.miss.join(', ')} không có (chỉ ${ss.length} trang) → ` : '') + (pp.ps.length ? `in trang ${pp.ps.join(', ')}.` : 'không còn trang nào để in.') : 'gõ "1,3" hoặc "2-4"; trống = in tất cả')}
                {g && !pnPos(g, o.out === 'a5' ? 'a5' : 'a4') ? ' · Khổ này kín giấy: không in số trang.' : ''}</span></div>}
            {ovN > 0 && <div className={`text-[12px] rounded-lg p-2 border-2 ${ask ? 'border-danger bg-danger/10' : 'border-warning'}`} role={ask ? 'alert' : 'status'} data-testid="tm-ov">
              <b>{ovN} tem không đủ chỗ in hết</b>{K?.du ? ' (chữ KM đã nhỏ tới 5pt)' : ''}. Nên dùng {bigP ? 'ít tem mỗi tờ hơn / Bảng giá lớn A5' : fr ? 'khổ lớn hơn cho dòng đó' : '60×40 hoặc Bảng giá lớn A5'}.
              {(fix || ask) && <span className="flex flex-wrap gap-1.5 mt-1">{fix && <button type="button" className="btn sm pri max-sm:min-h-11" id="tm-ov-fix" onClick={() => { fix.f(); setAsk(false); }}>{fix.t}</button>}
                {ask && <button type="button" className="btn sm max-sm:min-h-11" id="tm-ov-go" onClick={() => go(true)}>Vẫn in</button>}</span>}</div>}
            {qcN > 0 && <p className="text-[11.5px] text-muted m-0" data-testid="tm-qc">{qcN} tem bị cắt bớt quy cách (dài quá 2 dòng, in "…")</p>}
          </div>
        </div>
        </div>
      </div>
      {zoom && curL && <Modal size="xxl" title={`Xem tem · ${nmOf(curL)}`} onClose={() => setZoom(false)}
        footer={<><button className="btn max-sm:min-h-11 max-sm:min-w-11" aria-label="Tem trước" disabled={pvLs.length < 2} onClick={() => step(-1)}><ChevronLeft /></button><span className="flex-1 text-center text-[12.5px]" data-testid="tem-zoom-i">tem {pvI + 1} / {pvLs.length} · ← →</span>
          <button className="btn max-sm:min-h-11 max-sm:min-w-11" aria-label="Tem sau" disabled={pvLs.length < 2} onClick={() => step(1)}><ChevronRight /></button><button className="btn pri max-sm:min-h-11" id="tem-zoom-x" autoFocus onClick={() => setZoom(false)}>Đóng<Kb>Esc</Kb></button></>}>
        <div className="flex-1 grid place-items-center overflow-auto bg-surface-2 p-3 min-h-full" data-testid="tem-zoom" tabIndex={-1}
          onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); } }}>
          <style>{CSS + (paper ? SCSS(o.out === 'a5' ? 'a5' : 'a4').replace(/@page[^}]*}/, '') : '')}</style>{pvBox(zf)}</div>
      </Modal>}
    </Modal>
  );
}
