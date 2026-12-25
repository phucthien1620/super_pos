/* OFF-1 Đợt 3 (docs/OFF-1.md mục 9, "đồng ý đợt 3" 2026-12-21): in khi mất máy chủ.
   PC đã ghép đôi → gửi thẳng Print Agent trên chính máy này (http://127.0.0.1:17180, khoá ghép đôi) · PC chưa ghép → hộp in của trình duyệt
   · điện thoại / không in được → "In khi có mạng" (xếp trên máy, có máy chủ lại thì gửi lệnh in như thường). Lần đã in gửi kèm bill khi gửi bù (3E). */
import { api } from './api';

export const LPORT = 17180;
const PK = 'spos.pair', QK = 'spos.prq', NK = 'spos.prn';
export interface PJob { html: string; dev: string; title: string; ref?: string; copies?: number }
type Pair = { key: string; host: string };
const rd = <T>(k: string, d: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? 'null') as T) ?? d; } catch { return d; } };
const wr = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* đầy / riêng tư */ } };

export const pairGet = () => rd<Pair | null>(PK, null);
/* gọi Agent trên máy này; ms = thời gian chờ */
async function ag<T>(path: string, body?: unknown, ms = 4000): Promise<T & { err?: string }> {
  const r = await fetch(`http://127.0.0.1:${LPORT}/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', 'x-pair': pairGet()?.key ?? '' },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await r.json().catch(() => ({})) as T & { err?: string };
  if (!r.ok) throw new Error(j.err || 'Print Agent trả lỗi ' + r.status);
  return j;
}
export interface Ping { ok: boolean; host: string; paired: boolean; map: Record<string, string>; printers: string[] }
export const agPing = () => ag<Ping>('ping', undefined, 1500);
export const pairStart = () => ag('pair/start', {});
export async function pairDone(code: string) { const r = await ag<{ key: string; host: string }>('pair', { code }); wr(PK, { key: r.key, host: r.host }); return r.host; }
export async function unpair() { await ag('unpair', {}).catch(() => {}); localStorage.removeItem(PK); }
export const agPrint = (j: PJob) => ag<{ ok: boolean }>('print', { html: j.html, dev: j.dev, title: j.title, copies: j.copies ?? 1 }, 130_000).then((r) => { if (!r.ok) throw new Error(r.err || 'Lỗi máy in'); });

/* 3E: lần đã in theo số chứng từ (số tạm) → gửi kèm bill khi gửi bù; ⟦n⟧ = lần in thứ mấy */
type Prn = { dev: string; title: string; at: number };
export const prnOf = (ref: string) => rd<Record<string, Prn[]>>(NK, {})[ref] ?? [];
function prnAdd(j: PJob) {
  if (!j.ref) return;
  const m = rd<Record<string, Prn[]>>(NK, {}), cut = Date.now() - 31 * 864e5;
  for (const k of Object.keys(m)) if ((m[k].at(-1)?.at ?? 0) < cut) delete m[k];
  m[j.ref] = [...(m[j.ref] ?? []), { dev: j.dev, title: j.title, at: Date.now() }]; wr(NK, m);
}
const nOf = (j: PJob) => String(j.ref ? prnOf(j.ref).length + 1 : 1);

/* hộp in của trình duyệt (PC chưa ghép đôi): khung ẩn, in xong bỏ */
export function browserPrint(html: string) {
  const f = document.createElement('iframe');
  f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  f.srcdoc = html.replace('<style>', '<style>@page{margin:4mm}');
  f.onload = () => { const w = f.contentWindow!; w.addEventListener('afterprint', () => setTimeout(() => f.remove(), 500)); setTimeout(() => w.print(), 50); };
  document.body.appendChild(f);
}

/* "In khi có mạng" */
export const laterN = () => rd<PJob[]>(QK, []).length;
const laterAdd = (j: PJob) => wr(QK, [...rd<PJob[]>(QK, []), j].slice(-40));
export async function laterSend() {
  const q = rd<PJob[]>(QK, []); if (!q.length) return 0;
  let n = 0;
  for (const j of q) { try { await api.post('print/jobs', { ...j, copies: j.copies ?? 1 }); n++; } catch { break; } }
  wr(QK, q.slice(n)); return n;
}

export const touchOnly = () => matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
/* in khi mất máy chủ: trả câu báo. withFont: gắn phông như lệnh in máy chủ */
export async function offPrint(j: PJob, withFont: (h: string) => Promise<string>): Promise<string> {
  const html = j.html.replace('⟦n⟧', nOf(j));
  if (pairGet()) {
    try { await agPrint({ ...j, html: await withFont(html) }); prnAdd(j); return `Đã in ${j.title} (máy in trên máy này)`; }
    catch (e) { if (!(e instanceof TypeError || (e instanceof DOMException && e.name === 'TimeoutError'))) throw e; } /* Agent báo lỗi máy in → báo lên; không thấy Agent → cách khác */
  }
  if (!touchOnly()) { browserPrint(html); prnAdd(j); return `Mở hộp in ${j.title}${pairGet() ? ' (không thấy Print Agent trên máy này)' : ''}`; }
  laterAdd(j); return `Đã xếp "In khi có mạng": ${j.title} · có máy chủ lại tự gửi lệnh in`;
}

/* 3D: ảnh bill (điện thoại gửi khách): dựng phiếu → SVG foreignObject → PNG, rồi mở chia sẻ; không chia sẻ được thì tải về */
export async function billPng(html: string, scale = 2): Promise<Blob> {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:-10000px;top:0;width:420px;height:10px;border:0';
  document.body.appendChild(f);
  try {
    await new Promise<void>((ok) => { f.onload = () => ok(); f.srcdoc = html; });
    const d = f.contentDocument!; await d.fonts?.ready;
    const el = d.querySelector<HTMLElement>('[data-page], .prt') ?? d.body, w = Math.ceil(el.scrollWidth), h = Math.ceil(el.scrollHeight);
    const css = [...d.querySelectorAll('style')].map((x) => x.textContent).join('\n');
    const xml = new XMLSerializer().serializeToString(el);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="background:#fff"><style>${css.replace(/]]>/g, '')}</style>${xml}</div></foreignObject></svg>`;
    const img = new Image(); img.decoding = 'sync';
    await new Promise<void>((ok, no) => { img.onload = () => ok(); img.onerror = () => no(new Error('Không dựng được ảnh bill')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
    const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale;
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.scale(scale, scale); g.drawImage(img, 0, 0);
    return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Không dựng được ảnh bill'))), 'image/png'));
  } finally { f.remove(); }
}
export async function shareBill(html: string, name: string): Promise<string> {
  const f = new File([await billPng(html)], name.replace(/[^\w.-]+/g, '-') + '.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f], title: name }); return 'Đã mở chia sẻ ảnh bill'; } catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return ''; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'Đã tải ảnh bill ' + f.name;
}
