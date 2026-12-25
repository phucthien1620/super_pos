/* DV-C1 in: tem (mỗi tem / phiếu là một [data-page]: Print Agent chụp đúng phần tử này để in — thiếu thì không in gì, lỗi trước 2026-11-04)
   · tem (nội bộ / gửi ngoài tối giản + PK; máy in tem 50×30 hoặc K80 cắt rời), phiếu tiếp nhận, phiếu trả (K80). Tách khỏi lib/sc (tránh vòng import với usePos). */
import { shop, svcp } from '../data/mock';
import { barSvg } from '../lib/code128';
import { page } from '../lib/printq';
import { fmt } from '../lib/pricing';
import { lkN, stTxt, bgDiff, CH, code, ddm, henT, HOW, itName, SHUT, type Kiem, type Sc, type ScItem, type ScPart } from '../lib/sc';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const last4 = (p: string) => '…' + p.replace(/\D/g, '').slice(-4);
export type Mau = 'noi' | 'ngoai';
export type May = 'tem' | 'k80';
/* DV-4 máy này nhớ (dùng chung hộp In tem và "In khi lưu" ở Tiếp nhận): tem 'tem' | 'k80' | '0' (không in tem) · phiếu tiếp nhận 'k80' | '0' */
const MAY = 'spos.sc.may', PT = 'spos.sc.pt';
const ls = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* bỏ qua: máy chặn lưu */ } };
export const temMay = (): May | '0' => { const v = ls(MAY); return v === 'k80' || v === '0' ? v : 'tem'; };
export const setTemMay = (v: May | '0') => lsSet(MAY, v);
export const tnMay = (): 'k80' | '0' => (ls(PT) === '0' ? '0' : 'k80');
export const setTnMay = (v: 'k80' | '0') => lsSet(PT, v);
/* DV-6C4 phiếu gửi sửa: máy này nhớ riêng */
const PG = 'spos.sc.pg';
export type PgMay = 'k80' | 'a4' | '0';
export const pgMay = (): PgMay => { const v = ls(PG); return v === 'a4' || v === '0' ? v : 'k80'; };
export const setPgMay = (v: PgMay) => lsSet(PG, v);
/* tem nội bộ: khách (4 số cuối SĐT, Chủ bật đủ số), nhận / hẹn / kệ · gửi ngoài: tối giản, không khách / cửa hàng / NCC / HĐ trừ khi tick thêm lần này */
export function temBody(s: Sc, its: ScItem[], o: { mau: Mau; pk: boolean; full?: boolean; sdt?: boolean; hd?: boolean }) {
  const t1 = (x: string, a = '') => `<div class="t1"${a}>${x}</div>`;
  return its.flatMap((it) => {
    const c = code(s.no, it.i), bar = `<div class="bc">${barSvg(c, 30)}</div>`;
    const a = `<div class="tm" data-page data-tem="${c}"><div class="hd"><b class="big">${c}</b><span class="kd">${it.kind === 'bh' ? (o.mau === 'noi' && it.lan ? 'BH lần ' + it.lan : 'BH') : 'SC'}</span></div>${bar}${t1(esc(itName(it)))}${t1('Lỗi: ' + esc(it.loi || '—'))}`
      + (o.mau === 'noi' ? t1(esc(s.name) + ' · ' + (o.full ? esc(s.phone) : last4(s.phone)), ' data-kh="1"') + t1(`Nhận ${ddm(s.at)} · hẹn ${henT(s.hen)}${it.ke ? ' · kệ ' + esc(it.ke) : ''}`)
        : t1('Gửi ' + ddm(new Date().toISOString())) + (o.hd && it.kind === 'bh' && it.hd ? t1(it.hd) : '') + (o.sdt && shop.store.phone ? t1(`<b>${esc(shop.store.phone)}</b>`) : '')) + '</div>';
    return o.pk && it.pk ? [a, `<div class="tm" data-page data-tem="PK-${c}"><b class="big">PK · ${c}</b><div class="bc">${barSvg(c, 30)}</div>${t1('Phụ kiện: ' + esc(it.pk))}</div>`] : [a];
  });
}
const TCSS = `.tm{box-sizing:border-box;font:11px/1.3 Arial,sans-serif;color:#000;overflow:hidden;display:flex;flex-direction:column;gap:1px}
.tm .hd{display:flex;gap:4px;align-items:center;white-space:nowrap}.tm .big{font-size:15px}.tm .kd{background:#000;color:#fff;padding:0 4px;font-weight:700}
.tm .bc{height:30px}.tm .t1{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tm .qm{font-size:12px;letter-spacing:-.2px;line-height:1.15;font-weight:900;text-align:center;border:1.5px solid #000;white-space:nowrap;overflow:hidden}`; /* LS-1: dòng to "QUÉT MÃ TRƯỚC KHI GIAO" */
/* máy in tem: mỗi tem một trang 50×30 · K80: tem xếp dọc, có đường cắt */
export const temHtml = (tems: string[], may: May) => page(`<style>${TCSS}${may === 'tem' ? '@page{size:50mm 30mm;margin:0}.tm{width:50mm;height:30mm;padding:1.5mm;page-break-after:always}'
  : '.tm{width:72mm;padding:2mm 1mm;border-bottom:1px dashed #000;margin-bottom:2mm}'}</style>${tems.join('')}`);

export const RULE_TXT = (r: number[]) => `Quá ${r[0]} ngày kể từ ngày báo xong, cửa hàng nhắc khách nhận hàng. Quá ${r[1]} ngày, cửa hàng gửi thông báo cuối; sau thông báo cuối ${r[2]} ngày, cửa hàng được xử lý hàng theo quy định này.`;
const K80 = `<style>.k8{width:272px;box-sizing:border-box;padding:6px 6px;font:12px/1.45 Arial,sans-serif;color:#000}.k8 h3{text-align:center;margin:0 0 4px;font-size:14px}.k8 .ln{display:flex;justify-content:space-between;gap:6px}
.k8 .bc{height:34px;margin:4px 0}.k8 hr{border:0;border-top:1px dashed #000}</style>`;
/* DV-4: điều kiện BH riêng dưới tên món · quy định chung một lần cuối phiếu (Mẫu in › Dịch vụ) */
const wnTxt = (it: ScItem) => (it.wn ? `<i>BH: ${esc(it.wn)}</i><br>` : '');
const CHUNG = () => `<b>Quy định bảo hành:</b> ${esc(svcp.war)}`;
const feeLn = (it: ScItem) => (it.kind === 'bh' ? (it.fee ? `Phí BH ${fmt(it.fee)}đ` : 'miễn phí BH') : it.fee ? `Phí kiểm tra ${fmt(it.fee)}đ` : '');
/* phiếu tiếp nhận: khách cầm — mã vạch số phiếu, phí từng món, quy định BH + giữ hàng khách đã ký, chỗ ký */
/* DV-16 D7 món Thay vật tư: vật tư + công khách đã đồng ý lúc nhận (lần báo giá 1) */
const tvTxt = (it: ScItem) => { const b = it.tv ? it.bgs?.[0] : undefined; return b ? b.lk.map((x, j) => `<div class="ln"><span>${esc(lkN(x))} × ${x.q} ${esc(x.unit)}</span><span>${fmt(b.amts[j] ?? 0)}</span></div>`).join('')
  + (b.cong ? `<div class="ln"><span>Tiền công</span><span>${fmt(b.cong)}</span></div>` : '') + `<div class="ln"><b>Khách trả khi lấy</b><b>${fmt(b.tot ?? b.cong)}</b></div>` : ''; };
export const tnHtml = (s: Sc) => page(`${K80}<div class="k8" data-page><h3>PHIẾU TIẾP NHẬN ${s.no}</h3>${shop.store.name ? esc(shop.store.name) + '<br>' : ''}Khách: ${esc(s.name)} · ${esc(s.phone)}${(s.phones ?? []).map((p) => `<br>&nbsp;&nbsp;ĐT khác: ${esc(p.n)}${p.lb ? ' (' + esc(p.lb) + ')' : ''}`).join('')}<br>Nhận ${ddm(s.at)} · ${s.cho ? '<b>KHÁCH ĐANG CHỜ · trả ngay</b>' : s.hen ? 'hẹn trả ' + ddm(s.hen) : '<b>hẹn trả: cửa hàng sẽ báo lại sau khi kiểm tra</b>'}<hr>`
  + s.items.map((it) => `<div class="ln"><b>${code(s.no, it.i)} ${esc(itName(it))}</b><span>${it.tv ? 'THAY VẬT TƯ' : it.kind === 'bh' ? (it.lan ? 'BH lần ' + it.lan : 'BH') : 'SC'}</span></div>${tvTxt(it)}${it.own ? `<i>HĐ của ${esc(it.own)}</i><br>` : ''}${wnTxt(it)}Lỗi: ${esc(it.loi || '—')} · Nhận: ${esc(it.tt)}${it.pk ? ' · kèm ' + esc(it.pk) : ''}${feeLn(it) ? ' · ' + feeLn(it) : ''}${it.xp?.d || it.xp?.s ? `<br>Nếu gửi NCC: phí xe NCC đổi ${fmt(it.xp.d ?? 0)} · NCC sửa ${fmt(it.xp.s ?? 0)} (khách chịu)` : ''}`).join('<br>')
  + `<hr>${(n => (n ? `Đã chụp ${n} ảnh tình trạng lúc nhận.<br>` : ''))((s.photos ?? []).filter((p) => p.kind === 'tt').length)}${CHUNG()}<br>`
  + (s.items.some((it) => it.kind === 'sc' && it.fee) ? (svcp.how === 'mien' ? 'Phí kiểm tra: miễn nếu khách đồng ý sửa / thay linh kiện; khách không sửa thì thu phí này.<br>' : 'Phí kiểm tra thu thêm ngoài tiền sửa.<br>')
    : s.fee ? 'Có thu phí kiểm tra.<br>' : '') /* phiếu trước DV-4: chỉ ghi "có thu" */
  + `${RULE_TXT(s.rule)}<div class="bc">${barSvg(s.no, 34)}</div><br>Khách ký: ..........&nbsp;&nbsp; NV nhận: ${esc(s.by)}</div>`);
/* DV-8 phiếu báo giá sửa chữa lần N (K80): lần ≥ 2 có lý do phát sinh + bảng lần trước → lần này + tổng chênh; khách ký đồng ý */
export const bgHtml = (s: Sc, it: ScItem, nm: (x: ScPart) => string) => {
  const bs = it.bgs ?? [], b = bs[bs.length - 1], a = bs[bs.length - 2];
  if (!b) return '';
  const f = (v: number | null) => (v == null ? '—' : fmt(v));
  const body = a ? (({ rows, ta, tb, d }) => rows.map((r) => `<div class="ln"><span>${esc(r.n)}${r.ch ? ' (' + CH[r.ch] + ')' : ''}</span><span>${f(r.a)} → ${f(r.b)}</span></div>`).join('')
    + `<hr><div class="ln"><b>TỔNG</b><b>${fmt(ta)} → ${fmt(tb)}</b></div><div class="ln"><span>${d >= 0 ? 'Tăng' : 'Giảm'}</span><b>${d >= 0 ? '+' : '−'}${fmt(Math.abs(d))}</b></div>`)(bgDiff(a, b, nm))
    : b.lk.map((x, j) => `<div class="ln"><span>${esc(nm(x))} × ${x.q} ${esc(x.unit)}</span><span>${fmt(b.amts[j] ?? 0)}</span></div>`).join('')
      + `<div class="ln"><span>Tiền công</span><span>${fmt(b.cong)}</span></div><hr><div class="ln"><b>TỔNG</b><b>${fmt(b.cong + b.amts.reduce((t, x) => t + x, 0))}</b></div>`;
  return page(`${K80}<div class="k8" data-page><h3>PHIẾU BÁO GIÁ SỬA CHỮA · LẦN ${b.n}</h3>${shop.store.name ? esc(shop.store.name) + '<br>' : ''}${code(s.no, it.i)} · ${esc(itName(it))}<br>Khách: ${esc(s.name)} · SĐT: ${esc(s.phone)}<hr>`
    + (a && b.why ? `<b>Lỗi phát sinh lần ${b.n}:</b> ${esc(b.why)}<hr>` : !a && it.kt ? `<b>Lỗi kiểm tra được:</b> ${esc(it.kt)}<hr>` : '') + body /* DV-9C7 */
    + `<br>Giá linh kiện theo bảng giá lúc báo; tiền thật tính khi lập hoá đơn.<br><br>Khách đồng ý: ký ..........</div>`);
};
/* DV-6C2 trả từng phần: món còn lại tại tiệm; khách có phiếu thì nhắc giữ phiếu */
const leftTxt = (s: Sc, its: ScItem[], keep: boolean) => { const l = s.items.filter((x) => !SHUT.includes(x.st) && !its.some((y) => y.i === x.i));
  return l.length ? `<hr><b>Còn lại tại tiệm: ${l.length} món</b><br>${l.map((x) => `${code(s.no, x.i)} ${esc(itName(x))}`).join('<br>')}${keep ? '<br><i>Giữ phiếu tiếp nhận để nhận phần còn lại</i>' : ''}` : ''; };
/* phiếu trả (không tính tiền): khách ký nhận; điều kiện riêng của món đã sửa / BH + quy định chung (DV-4, thay câu "30 ngày" cố định) */
export const traHtml = (s: Sc, its: ScItem[], recv = '') => page(`${K80}<div class="k8" data-page><h3>PHIẾU TRẢ HÀNG ${s.no}</h3>Khách: ${esc(s.name)} · ${esc(s.phone)}<hr>`
  + its.map((it) => `<div class="ln"><span>${code(s.no, it.i)} ${esc(itName(it))}</span><span>${it.doi?.doc ? 'Đã đổi mới' : stTxt(it)}</span></div>${it.st === 'tu' || it.st === 'kh' || it.st === 'lv' ? '' : wnTxt(it)}${doiTxt(it)}`).join('')
  + leftTxt(s, its, /^(Có phiếu|Nhận hộ)/.test(recv)) + `<hr>${recv ? `<b>${esc(recv)}</b><br>` : ''}Không tính tiền.<br>${CHUNG()}<br><br>${recv ? 'Người nhận' : 'Khách'} ký nhận: ..........</div>`);

/* DV-C2: đổi mới — BH món mới tính tiếp hạn HĐ cũ */
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const doiTxt = (it: ScItem) => (it.doi?.doc ? `<i>Đổi mới${it.doi.end ? ` · BH tính tiếp đến ${dmy(it.doi.end)}${it.hd ? ` (HĐ ${esc(it.hd)})` : ''}` : ''}</i><br>` : '');
/* DV-C2 phiếu gửi sửa (K80, đi cùng hàng tới NCC / hãng / thợ): không SĐT khách; số HĐ + ngày mua cho hãng xét BH */
export const guiHtml = (s: Sc, it: ScItem, a4 = false) => { const e = it.ext ?? {};
  return page(`${K80}<div class="${a4 ? '' : 'k8'}" data-page style="${a4 ? 'font:14px/1.6 Arial,sans-serif;color:#000;padding:10mm;max-width:190mm;box-sizing:border-box' : ''}"><h3>PHIẾU GỬI SỬA</h3>Gửi: <b>${esc(e.to ?? '')}</b><br>Ngày gửi ${e.d ? dmy(e.d) : ''} · ${HOW[e.how ?? 'tay']}${e.xe ? ' ' + esc(e.xe) : ''}<hr>`
    + `<b>${code(s.no, it.i)} ${esc(itName(it))}</b> · ${it.kind === 'bh' ? 'Bảo hành' : 'Sửa chữa'}<br>Lỗi: ${esc(it.loi || '—')}${it.pk ? ' · kèm: ' + esc(it.pk) : ''}<br>`
    + (it.kind === 'bh' && it.hd ? `Theo HĐ ${esc(it.hd)}<br>` : '') + (e.note ? `Ghi chú: ${esc(e.note)}<br>` : '')
    + `<div class="bc">${barSvg(code(s.no, it.i), 34)}</div><hr>${esc(shop.store.name || '')}${shop.store.phone ? ' · ' + esc(shop.store.phone) : ''}<br>Người nhận ký: ..........</div>`); };
/* DV-C2 kiểm kệ: danh sách tick tay (K80 / A4), xếp theo kệ */
export const kiemHtml = (k: Kiem, a4: boolean) => page(`${K80}<style>.kk td{padding:2px 4px;border-bottom:1px dotted #000;vertical-align:top}.kk{border-collapse:collapse;width:100%}</style>`
  + `<div class="${a4 ? '' : 'k8'}" data-page style="${a4 ? 'font:13px/1.5 Arial,sans-serif;color:#000;padding:8mm' : ''}"><h3>KIỂM HÀNG KHÁCH GỬI · ${new Date().toLocaleDateString('vi-VN')}</h3>`
  + `<table class="kk">${k.items.map((x) => `<tr><td>☐</td><td>${esc(x.ke || '—')}</td><td><b>${x.c}</b> ${esc(x.name)}</td></tr>`).join('')}</table><br>${k.items.length} món · Người kiểm ký: ..........</div>`);
/* DV-5C1 giấy xác nhận khi khách không mang phiếu: người lấy ký, nhân viên chụp lại (lưu + gửi Zalo chủ phiếu) */
export const xnHtml = (s: Sc, its: ScItem[], name: string, by: string) => page(`${K80}<div class="k8" data-page><h3>GIẤY XÁC NHẬN NHẬN HÀNG</h3>Phiếu ${s.no} · ${esc(s.name)} · ${esc(s.phone)}<hr>`
  + its.map((it) => `${code(s.no, it.i)} ${esc(itName(it))}`).join('<br>')
  + `<hr>Tôi: <b>${esc(name)}</b><br>đã nhận đủ hàng trên, không có phiếu tiếp nhận.<br>Ngày giờ: ${new Date().toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })} · NV: ${esc(by)}<br><br>Người nhận ký, ghi rõ họ tên:<br><br><br>..........................</div>`);
