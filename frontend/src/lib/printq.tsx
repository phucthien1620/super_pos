/* Bước 8 · in thật (L1–L7): dựng phiếu đúng mẫu đã duyệt (ui/Print.tsx Sheet + ui/print.css) thành HTML, gửi hàng đợi in máy chủ;
   Print Agent trên máy chính lấy lệnh và in. Máy quầy theo dõi: lỗi máy in → báo + In lại (L4); chờ quá 1 phút → "Máy in chính chưa nhận lệnh" (L7).
   Bản dữ liệu giả: chỉ báo đã gửi như trước. */
import { renderToStaticMarkup } from 'react-dom/server';
import { Sheet, type Opt, type PrintDoc, type Size } from '../ui/Print';
import PRT from '../ui/print.css?raw';
import { api, MOCK } from './api';
import { shop } from '../data/mock';
import lexLat from '@fontsource-variable/lexend/files/lexend-latin-wght-normal.woff2?url';
import lexVi from '@fontsource-variable/lexend/files/lexend-vietnamese-wght-normal.woff2?url';
import bvp4 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-400-normal.woff2?url';
import bvp4v from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-400-normal.woff2?url';
import bvp8 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-800-normal.woff2?url';
import bvp8v from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-800-normal.woff2?url';
import { fontOf } from '../ui/Print';
import { isOff } from './off';
import { offPrint } from './offprint';

type Toast = (t: string, act?: { label: string; ms?: number; fn: () => void }) => void;
interface Job { id: number; st: 'cho' | 'in' | 'xong' | 'loi'; err: string; stale: boolean; n: number }
export const devOf = (size: Size | 'tem') => (size === 'K80' ? 'k80' : size === 'tem' ? 'tem' : 'a4');

/* ⟦n⟧ = lần in thứ mấy của chứng từ, máy chủ điền (BẢN IN LẠI lần n · L5) */
/* Print Agent chỉ chụp [data-page] / .prt: mẫu quên khai báo (phiếu việc K80, phiếu ra lẻ — "In lỗi … thiếu data-page", 2026-12-07)
   → bọc một khung co theo bề rộng phiếu (inline-block: K80 72mm vẫn đúng tỉ lệ) */
const pg1 = (b: string) => (/data-page|class="prt/.test(b) ? b : `<div data-page style="display:inline-block">${b}</div>`);
export const page = (body: string) => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>${PRT}
html,body{margin:0;background:#fff}.prt{border:0;margin:0}</style></head><body>${pg1(body)}</body></html>`;
export const sheetHtml = (d: PrintDoc, size: Size, opt: Partial<Record<Opt, boolean>> = {}) => page(renderToStaticMarkup(<Sheet d={d} size={size} opt={opt} />));

/* IN-C4: Print Agent dựng phiếu từ HTML trên máy chính (không có Lexend / Be Vietnam Pro) → gửi kèm phông trong lệnh in (data URL, ~55–90KB).
   [file, độ đậm, dải ký tự]; tải một lần rồi nhớ. Arial / Tahoma có sẵn trên Windows: không gửi. */
const VI = 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB';
const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2190-2199,U+2212,U+2215,U+FEFF,U+FFFD';
const FILES: Record<string, [string, string, string][]> = {
  Lexend: [[lexLat, '100 900', LAT], [lexVi, '100 900', VI]],
  'Be Vietnam Pro': [[bvp4, '400', LAT], [bvp4v, '400', VI], [bvp8, '700 900', LAT], [bvp8v, '700 900', VI]],
};
const cache: Record<string, Promise<string>> = {};
const b64 = async (u: string) => { const b = new Uint8Array(await (await fetch(u)).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
export const fontCss = (f: string) => (cache[f] ??= Promise.all((FILES[f] ?? []).map(async ([u, w, r]) => `@font-face{font-family:'${f}';font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${await b64(u)}) format('woff2');unicode-range:${r}}`)).then((x) => x.join('')));
const withFont = async (html: string) => { const css = await fontCss(fontOf(shop.store)).catch(() => ''); return css ? html.replace('<style>', '<style>' + css) : html; };

/* gửi một lệnh in; trả câu báo ngay. ref = số chứng từ (máy chủ đếm lần in) */
export async function sendPrint(o: { html: string; dev: string; title: string; ref?: string; copies?: number; temDone?: string[]; temKm?: Record<string, boolean> /* TKM-1 K5 */ }, toast: Toast): Promise<string> {
  const msg = `Đã gửi lệnh in ${o.title}${(o.copies ?? 1) > 1 ? ` × ${o.copies} bản` : ''}`;
  if (MOCK) return msg;
  if (isOff()) return offPrint(o, withFont); /* OFF-1 Đợt 3: mất máy chủ → Agent trên máy này / hộp in trình duyệt / In khi có mạng */
  const j = await api.post<Job>('print/jobs', { ...o, html: await withFont(o.html), copies: o.copies ?? 1 });
  void watch(j.id, o, toast);
  return msg;
}

/* hỏi trạng thái tới khi in xong / lỗi (tối đa ~2 phút); không chặn quầy */
async function watch(id: number, o: Parameters<typeof sendPrint>[0], toast: Toast) {
  let warned = false;
  for (let i = 0; i < 80; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    let j: Job;
    try { j = await api.get<Job>('print/jobs/' + id); } catch { continue; }
    if (j.st === 'xong') return;
    if (j.st === 'loi') { toast(`In lỗi: ${o.title} · ${j.err}`, { label: 'In lại', ms: 15000, fn: () => void sendPrint(o, toast).then(toast) }); return; }
    if (j.stale && !warned) { warned = true; toast(`Máy in chính chưa nhận lệnh in ${o.title} (Print Agent trên máy chính đang tắt?) · lệnh vẫn chờ, bật lại là in`); }
  }
}
