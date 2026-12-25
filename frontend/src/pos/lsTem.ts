/* LS-1 ("đồng ý" 2026-11-23, wireframe ls-1.html W2): tem gói hàng khách lấy sau — mã vạch số PG · dòng to QUÉT MÃ TRƯỚC KHI GIAO · tên / SĐT …4 số · Kiện n/N ·
   ĐÃ THANH TOÁN hoặc CHƯA TT (+ số tiền khi bật) · ngày · người soạn · để ở. Không in tên hàng / giá từng món (tem dán ngoài gói).
   In bằng máy in tem 50×30 (mỗi kiện một tem) hoặc K80 (mỗi kiện một đoạn cắt rời) — dùng chung khung tem Dịch vụ (svc/scPrint temHtml); máy in tem / K80 chọn chung mọi máy ở Cài đặt › Máy in (shop.lsMay). */
import { barSvg } from '../lib/code128';
import { sendPrint } from '../lib/printq';
import { fmt } from '../lib/pricing';
import { temHtml } from '../svc/scPrint';
import { shop } from '../data/mock';
import { api } from '../lib/api';
import type { Invoice } from '../lib/types';
import type { Ship } from '../ship/ShipPage';
import { invDoc, printDoc } from './prdocs';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const AMT = 'spos.lay.amt';
/* số tiền chưa TT trên tem: bật / tắt (máy này nhớ, mặc định bật) */
export const lsAmt = () => { try { return localStorage.getItem(AMT) !== '0'; } catch { return true; } };
export const setLsAmt = (v: boolean) => { try { localStorage.setItem(AMT, v ? '1' : '0'); } catch { /* máy chặn lưu */ } };
/* người dùng 2026-11-30: dòng "ĐÃ THANH TOÁN / CHƯA TT" trên tem bật / tắt (máy này nhớ, mặc định bật); tắt thì không in cả số tiền */
const ST = 'spos.lay.st';
export const lsSt = () => { try { return localStorage.getItem(ST) !== '0'; } catch { return true; } };
export const setLsSt = (v: boolean) => { try { localStorage.setItem(ST, v ? '1' : '0'); } catch { /* máy chặn lưu */ } };

/* đơn đặt › Giao / lấy lần này › "Soạn sẵn · in tem chờ lấy": bill nạp từ đơn này mở Thanh toán với Khách lấy sau bật sẵn (ponytail: một biến, một máy một quầy) */
export const layNext = { no: '', now: false }; /* now: PKH-1 nút "Lấy sau" (Shift+F9) mở Thanh toán bật sẵn Khách lấy sau */
export type LsTem = { no: string; name: string; phone: string; k: number; left: number; slot?: string; by: string; at?: string };
export function lsTems(x: LsTem, amt: boolean, tt = true) {
  const ph = x.phone.replace(/\D/g, ''), d = new Date(x.at ?? Date.now()), dm = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  const who = x.name.trim() ? `<b>${esc(x.name.trim().toUpperCase())}</b>${ph ? ' · …' + ph.slice(-4) : ''}` : `<b>SĐT …${ph.slice(-4)}</b>`;
  const st = x.left > 0 ? `<span class="kd">CHƯA TT${amt ? ' ' + fmt(x.left) + 'đ' : ''}</span>` : '<b>ĐÃ THANH TOÁN</b>';
  return Array.from({ length: Math.max(1, x.k) }, (_, i) => `<div class="tm" data-page data-tem="${esc(x.no)}-${i + 1}"><div class="hd"><b class="big">${esc(x.no)}</b><span class="kd">Kiện ${i + 1}/${x.k}</span></div>`
    + `<div class="bc">${barSvg(x.no, 30)}</div><div class="qm" data-qm>QUÉT MÃ TRƯỚC KHI GIAO</div><div class="t1">${who}</div>${tt ? `<div class="t1">${st}</div>` : ''}<div class="t1">${dm} · ${esc(x.by)}${x.slot ? ' · ' + esc(x.slot) : ''}</div></div>`); /* người dùng 2026-11-30: dòng to nhắc quét tem trước khi giao */
}
export const lsPrint = (x: LsTem, amt: boolean, toast: (t: string) => void, tt = lsSt()) => {
  const may = shop.lsMay === 'k80' ? 'k80' : 'tem'; /* chung mọi máy (không theo lựa chọn tem Dịch vụ của từng máy) */
  return sendPrint({ html: temHtml(lsTems(x, amt, tt), may), dev: may, title: `Tem ${x.no} · ${x.k} kiện`, ref: x.no }, toast);
};

/* HĐ-LS ("DUYỆT MÔ TẢ" 2026-11-29): in HĐ của gói khách lấy — dòng "Thu hộ (COD)" ghi rõ: đã giao → "Đã thu khi lấy · cách trả" (theo nhật ký phiếu),
   chưa giao → "Còn thu khi lấy". Mẫu Bill khách, khổ mặc định của Bill khách; HĐ chưa in lần nào thì in bản đầu (invDoc). */
const PN: Record<string, string> = { cash: 'Tiền mặt', ck: 'Chuyển khoản' };
export async function lsHd(s: Pick<Ship, 'hd' | 'need' | 'cod' | 'log'>, toast: (t: string) => void) {
  const h = (await api.get<{ invoices: Invoice[] }>('sales/invoices?no=' + encodeURIComponent(s.hd))).invoices.find((x) => x.no === s.hd);
  if (!h) { toast('Không thấy HĐ ' + s.hd); return ''; }
  const d = invDoc(h), e = [...s.log].reverse().find((x) => x.do === 'tl'), rest = s.need ?? s.cod;
  const row: [string, number] | null = e ? ((e.left ?? 0) > 0 ? [e.pay === 'debt' ? 'Ghi nợ (khi lấy)' : `Đã thu khi lấy · ${PN[e.pay ?? 'cash'] ?? e.pay}`, e.left!] : null)
    : rest > 0 ? ['Còn thu khi lấy', rest] : null;
  d.totals = (d.totals ?? []).flatMap((t) => (t[0] === 'Thu hộ (COD)' ? (row ? [row] : []) : [t]));
  return printDoc(d, toast, { ref: h.no });
}
const HDK = 'spos.ly.hd';
export const lyHd = () => { try { return localStorage.getItem(HDK) === '1'; } catch { return false; } };
export const setLyHd = (v: boolean) => { try { localStorage.setItem(HDK, v ? '1' : '0'); } catch { /* máy chặn lưu */ } };
