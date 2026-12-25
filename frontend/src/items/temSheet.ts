/* TKA-1 ("đồng ý" 2026-11-23, wireframe tka-1.html): in tem ra máy in thường A4 / A5 — giấy thường cắt tay (lưới theo khổ tem, lề 5 mm, đường cắt
   gạch mờ) · decal có ô (3 mẫu A4 + Tự chỉnh) · tem bảng giá lớn (A5: 1 / 2 / 4 · A4: 2 / 4 / 8). "Bắt đầu từ ô số" bỏ qua các ô đầu tờ đầu (vỉ dở). */
export type Out = 'tem' | 'a4' | 'a5';
export type Paper = 'thuong' | 'decal' | 'big';
export type Dc = { c: number; r: number; w: number; h: number; t: number; l: number; gx: number; gy: number };
export const PAGE: Record<'a4' | 'a5', [number, number]> = { a4: [210, 297], a5: [148, 210] };
/* mẫu vỉ decal A4 thông dụng — số liệu gợi ý, kiểm lại theo vỉ thật (lệch thì Tự chỉnh) */
export const DECALS: { k: string; t: string; d: Dc }[] = [
  { k: '24', t: 'A4 · 24 ô 70×37 (3 × 8)', d: { c: 3, r: 8, w: 70, h: 37, t: 0.5, l: 0, gx: 0, gy: 0 } },
  { k: '21', t: 'A4 · 21 ô 70×42,4 (3 × 7)', d: { c: 3, r: 7, w: 70, h: 42.4, t: 0.2, l: 0, gx: 0, gy: 0 } },
  { k: '65', t: 'A4 · 65 ô 38,1×21,2 (5 × 13)', d: { c: 5, r: 13, w: 38.1, h: 21.2, t: 10.7, l: 4.7, gx: 2.5, gy: 0 } },
];
export const BIG: Record<'a4' | 'a5', number[]> = { a4: [2, 4, 8], a5: [1, 2, 4] };
const M = 5; /* lề giấy thường (máy in thường không in sát mép) */

/* lưới một tờ: cột, hàng, cỡ ô, lề trên / trái, khoảng cách — tw / th = khổ tem đang chọn (giấy thường) */
export function grid(out: 'a4' | 'a5', paper: Paper, o: { tw: number; th: number; dc: Dc; big: number }): Dc {
  const [pw, ph] = PAGE[out];
  if (paper === 'decal') return o.dc;
  if (paper === 'big') { const n = BIG[out].includes(o.big) ? o.big : BIG[out][0], c = n >= 4 ? 2 : 1, r = n / c; return { c, r, w: pw / c, h: ph / r, t: 0, l: 0, gx: 0, gy: 0 }; }
  const c = Math.max(1, Math.floor((pw - 2 * M) / o.tw)), r = Math.max(1, Math.floor((ph - 2 * M) / o.th));
  return { c, r, w: o.tw, h: o.th, t: (ph - r * o.th) / 2, l: (pw - c * o.tw) / 2, gx: 0, gy: 0 };
}
/* xếp tem vào các tờ; start = ô bắt đầu ở tờ đầu (1 = ô đầu) */
export function pages<T = string>(cells: T[], g: Dc, start = 1) {
  const per = g.c * g.r, skip = Math.max(0, Math.min(per - 1, Math.round(start) - 1)), all = [...Array<T | null>(skip).fill(null), ...cells], out: (T | null)[][] = [];
  for (let i = 0; i < all.length; i += per) out.push(all.slice(i, i + per));
  return out;
}
const f = (n: number) => Math.round(n * 100) / 100;
/* một tờ: ô định vị tuyệt đối theo mm; cut = đường cắt gạch mờ */
/* TEM-4 W3: chỗ in "Trang n/N" ngoài vùng tem — lề dưới (hoặc lề trên) ≥ 4 mm; khổ kín giấy (decal sát mép, bảng giá lớn) → không in */
export function pnPos(g: Dc, out: 'a4' | 'a5'): 'b' | 't' | null {
  const ph = PAGE[out][1], free = ph - (g.t + g.r * g.h + (g.r - 1) * g.gy);
  return free >= 4 ? 'b' : g.t >= 4 ? 't' : null;
}
export const sheet = (cs: (string | null)[], g: Dc, out: 'a4' | 'a5', cut: boolean, pn?: [number, number]) => {
  const [pw, ph] = PAGE[out], at = pn && pn[1] > 1 ? pnPos(g, out) : null;
  return `<div class="ts" data-page style="width:${pw}mm;height:${ph}mm">${cs.map((x, i) => x == null ? '' : `<div class="tc${cut ? ' cut' : ''}" data-i="${i}" style="left:${f(g.l + (i % g.c) * (g.w + g.gx))}mm;top:${f(g.t + Math.floor(i / g.c) * (g.h + g.gy))}mm;width:${f(g.w)}mm;height:${f(g.h)}mm">${x}</div>`).join('')}`
    + (at && pn ? `<div class="tpn" style="${at === 'b' ? 'bottom' : 'top'}:1.2mm">Trang ${pn[0]}/${pn[1]}</div>` : '') + '</div>';
};
/* TEM-4 W3: ô "In trang" — "1,3,5-7" (trống = tất cả). Trả trang có thật (tăng dần), trang không có, lỗi gõ */
export function parsePages(s: string, n: number): { ps: number[]; miss: number[]; err: string } {
  const t = s.replace(/\s+/g, '');
  if (!t) return { ps: Array.from({ length: n }, (_, i) => i + 1), miss: [], err: '' };
  const all = new Set<number>();
  for (const x of t.split(/[,;]/).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(x);
    if (!m) return { ps: [], miss: [], err: `"${x}" không hiểu — gõ như 1,3 hoặc 2-4` };
    const a = +m[1], b = m[2] ? +m[2] : a;
    if (!a || b < a) return { ps: [], miss: [], err: `"${x}" sai — trang bắt đầu từ 1, khoảng phải tăng dần` };
    if (b - a > 999) return { ps: [], miss: [], err: `"${x}" quá dài` };
    for (let i = a; i <= b; i++) all.add(i);
  }
  const v = [...all].sort((a, b) => a - b);
  return { ps: v.filter((x) => x <= n), miss: v.filter((x) => x > n), err: '' };
}
/* TEM-4 W1: cỡ chữ từng thông tin — s Nhỏ · m Vừa · l Lớn · a Tự động (mặc định). Thông tin đánh dấu data-f = n tên · p giá · q quy cách · k KM · l dòng mã · m Mã số */
export type Fz = 's' | 'm' | 'l' | 'a';
export type Fs = Partial<Record<'n' | 'p' | 'q' | 'k' | 'l' | 'm' /* TEM-5 Mã số */, Fz>>;
const MUL: Record<Exclude<Fz, 'a'>, number> = { s: 0.8, m: 1, l: 1.25 };
const fitC = new Map<string, string>(), MINPX = 5 * 96 / 72;
let host: HTMLDivElement | null = null;
/* Tự động: đo trên trang thật (ngoài màn hình) — mọi thông tin Tự động nhân chung một hệ số, lớn nhất mà tem không tràn / không cắt
   (tên dài xuống 2 dòng trước, vẫn cắt thì mới nhỏ chữ). box = phần tử có khổ cố định (.tm tem cuộn · .tc ô trên giấy). Không có bố cục (vitest) → giữ nguyên */
export function fitHtml(html: string, fs: Fs, css: string, inner = false /* html = ô bọc .tc → trả phần trong ô */): string {
  if (typeof document === 'undefined') return html;
  const key = JSON.stringify(fs) + (inner ? '\u0002' : '\u0001') + html, hit = fitC.get(key);
  if (hit != null) return hit;
  if (!host) { host = document.createElement('div'); host.setAttribute('aria-hidden', 'true'); host.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none'; document.body.appendChild(host); }
  host.innerHTML = `<style>${css}</style>${html}`;
  const box = host.lastElementChild as HTMLElement | null, els = box ? [...box.querySelectorAll<HTMLElement>('[data-f]')] : [];
  let out = inner ? (box?.firstElementChild?.outerHTML ?? html) : html;
  if (box && els.length && box.clientHeight) {
    const ns: [HTMLElement, number, Fz][] = [];
    for (const e of els) { const z = fs[e.dataset.f as keyof Fs] ?? 'a'; for (const x of [e, ...e.querySelectorAll<HTMLElement>('*')]) ns.push([x, parseFloat(getComputedStyle(x).fontSize) || 10, z]); }
    /* sàn 5pt (TEM-3): co tới đó vẫn tràn → tem báo "không đủ chỗ" như cũ, không in chữ li ti */
    const set = (k: number, g = 1) => { for (const [x, b, z] of ns) { const v = b * (z === 'a' ? k : MUL[z]) * g; x.style.fontSize = f(v < MINPX ? Math.min(b, MINPX) : v) + 'px'; } };
    /* người dùng 2026-12-07 (tem kệ A4 tràn giá "1.650.0…"): ô bọc .tc → tem .tm bên trong có overflow:hidden cắt phần tràn, đo cả nó */
    const bx = inner && box.firstElementChild ? [box, box.firstElementChild as HTMLElement] : [box];
    const over = () => bx.some((b) => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1) || els.some((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1);
    let k = 1;
    if (ns.some((x) => x[2] === 'a')) {
      let lo = 0.4, hi = 2.5;
      set(1); if (over()) hi = 1; else lo = 1;
      for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; set(m); if (over()) hi = m; else lo = m; }
      k = lo * 0.97; /* chừa 3%: xem trước có zoom, máy in khác DPI → chữ rộng hơn chút (người dùng 2026-12-07 tem kệ tràn giá) */
    }
    set(k);
    if (over()) { /* cỡ chọn tay (Vừa / Lớn) không đủ chỗ → coi là cỡ tối đa, co chung tới khi vừa (không in giá bị cắt) */
      let lo = 0.3, hi = 1;
      for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; set(k, m); if (over()) hi = m; else lo = m; }
      set(k, lo * 0.97);
    }
    out = inner ? box.firstElementChild!.outerHTML : box.outerHTML;
  }
  if (fitC.size > 3000) fitC.clear(); /* ponytail: xoá cả bộ nhớ đệm khi đầy, đủ cho một lần in vài nghìn tem khác nhau */
  fitC.set(key, out);
  return out;
}
export const SCSS = (out: 'a4' | 'a5') => `@page{size:${out.toUpperCase()};margin:0}.ts{position:relative;overflow:hidden;background:#fff;page-break-after:always;box-sizing:border-box}
.tpn{position:absolute;right:6mm;font:8pt Arial,sans-serif;color:#000}.tc{position:absolute;box-sizing:border-box;display:flex;overflow:hidden}.tc>*{flex:1;min-width:0;width:auto!important;height:auto!important}.tc.cut{outline:0.2mm dashed #999;outline-offset:-0.1mm}`;
/* tem bảng giá lớn — TEM-5 ("đồng ý" 2026-12-06, tem-5.html W2): tên to (~25% cao ô, tối đa 2 dòng) · giá giữa · dải đáy [Mã số] đóng khung + mã vạch để đối chiếu.
   Cỡ chữ ở đây là tỉ lệ khởi đầu; Tự động (fitHtml) phóng / co cả tem cho vừa ô. no = Mã số · codes = Mã SP */
export function bigLabel(x: { name: string; price?: number; old?: number; unit: string; bar?: string; shelf?: string; store?: string; spec?: string /* TEM-3 quy cách */; no?: string; codes?: string; km?: { ls: string[]; more: number; blk: boolean; du?: boolean /* TEM-3 Đủ hết */ } /* TKM-1 */ }, w: number, h: number) {
  const vn = (n: number) => n.toLocaleString('vi-VN'), pt = 2.835, p = x.price != null ? vn(x.price) : '', H = h * pt, W = (w - 12) * pt;
  const L = x.name.replace(/&[a-z]+;/g, '_').length; /* tên 1 dòng vừa bề ngang, hoặc 2 dòng chữ to hơn */
  const nPt = Math.max(Math.min(H * 0.11, W / (Math.max(6, L) * 0.55)), Math.min(H * 0.095, W / (Math.max(6, Math.ceil(L / 2) + 2) * 0.55)));
  /* TEM-3: KM Đủ hết — quá 3 dòng thì chữ KM nhỏ dần theo số dòng, thấp nhất 5pt */
  const kPt = x.km ? Math.max(5, nPt * 0.7 /* TEM-6 W4: KM to hơn (trước 0,5) */ * (x.km.du && x.km.ls.length > 3 ? Math.max(0.5, 3 / x.km.ls.length) : 1)) : 0;
  const pPt = p ? Math.min(H * (x.old || x.km ? 0.17 : 0.24), W / (p.length * 0.62)) : 0, foot = x.no || x.codes || x.shelf || x.bar;
  return `<div class="tb" style="padding:${f(Math.min(6, h * 0.05))}mm;display:flex;flex-direction:column;align-items:center;text-align:center;gap:1.5mm;font-family:Arial,sans-serif;color:#000">`
    + (x.store ? `<div style="font-size:${f(nPt * 0.4)}pt">${x.store}</div>` : '')
    + `<div data-f="n" style="font-weight:800;font-size:${f(nPt)}pt;line-height:1.12;max-width:100%;overflow:hidden;overflow-wrap:break-word;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2">${x.name}</div>`
    + (x.spec ? `<div data-qc data-f="q" style="font-size:${f(nPt * 0.45)}pt;line-height:1.2;max-width:100%;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2">${x.spec}</div>` : '')
    + `<div style="flex:1 1 auto;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1mm">`
    + (x.old || p ? `<div data-f="p" style="display:flex;flex-direction:column;align-items:center;max-width:100%">` : '')
    + (x.old ? `<div style="font-size:${f(pPt * 0.3)}pt;text-decoration:line-through">${vn(x.old)}</div>` : '')
    + (p ? `<div style="font-weight:900;font-size:${f(pPt)}pt;line-height:1;white-space:nowrap">${p}</div><div style="font-size:${f(nPt * 0.45)}pt">đ / ${x.unit}</div>` : '')
    + (x.old || p ? '</div>' : '')
    + (x.km ? `<div data-f="k" style="border-top:.5mm solid #000;padding-top:1mm;width:100%;font-size:${f(kPt)}pt;line-height:1.25"><div style="display:inline-block;font-weight:900;padding:0 2mm;border:.5mm solid #000${x.km.blk ? ';background:#000;color:#fff' : ''}">KHUYẾN MÃI</div>${x.km.ls.map((t) => `<div style="overflow-wrap:anywhere">${t}</div>`).join('')}${x.km.more ? `<div style="font-weight:700">+${x.km.more} KM khác</div>` : ''}</div>` : '')
    + '</div>'
    + (foot ? `<div data-foot style="border-top:.6mm solid #000;width:100%;padding-top:1.5mm;display:flex;align-items:center;justify-content:space-between;gap:3mm">`
      + `<div data-f="m" style="display:flex;flex-direction:column;align-items:flex-start;gap:.5mm;min-width:0;font-size:${f(nPt * 0.55)}pt;line-height:1.1;text-align:left">`
      + (x.no ? `<b data-no style="border:.5mm solid #000;padding:0 1.5mm;font-weight:800;white-space:nowrap;letter-spacing:.3px">${x.no}</b>` : '')
      + (x.codes || x.shelf ? `<div data-codes style="font-size:${f(nPt * 0.3)}pt;overflow-wrap:anywhere">${[x.codes, x.shelf].filter(Boolean).join(' · ')}</div>` : '') + '</div>'
      + (x.bar ? `<div style="flex:0 1 48%;height:${f(Math.min(16, h * 0.11))}mm">${x.bar}</div>` : '') + '</div>' : '')
    + '</div>';
}
