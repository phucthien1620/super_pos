/* DV-C1 sửa chữa / bảo hành ("đồng ý DV-C1", wireframe sua-chua.html): kiểu dữ liệu, API, tem (nội bộ / gửi ngoài tối giản + PK), phiếu tiếp nhận / trả (K80),
   luật nhắc (Việc cần làm "Sửa chữa"). Máy chủ: backend/svc. */
import { api } from './api';
import { nameOf } from './pur';
import { lateD, nearD, type Due } from './due';
import { svcp } from '../data/mock';

export type ScSt = 'nhan' | 'kiem' | 'cho' | 'bg' | 'xl' | 'lk' | 'hang' | 'xong' | 'tu' | 'kh' | 'lv' | 'bo' | 'tra' | 'kho' | 'huy';
export interface ScPart { pid: string /* '' = linh kiện mua ngoài */; vid: string | null; unit: string; q: number; name?: string; gia?: number; von?: number; sv?: boolean; saved?: string /* DV-10C5 linh kiện mua ngoài (pid trống, không trừ tồn) */;
  g0?: number /* DV-13C3 giá bán lúc báo (gia khác g0 = đã sửa đơn giá) */; m?: 'mien' | 'tinh' /* DV-13C2 linh kiện bảo hành */; cv?: number /* vốn đã trừ kho (BH miễn) */ }
/* DV-7 đề nghị linh kiện của nhân viên ngoài (không giá) · ret = lý do Chủ / Người nhà trả lại */
export interface ScDe { uid?: number; by?: string; at?: string; loi?: string; note?: string; lk?: ScPart[]; ret?: string; rby?: string }
export interface ScItem { tv?: boolean /* DV-16 D7 Thay vật tư (kind sc): vật tư + công chốt lúc nhận → Đang thay → Xong → Trả */; ng?: { how: 'lot' | 'hd' | 'tay'; no?: string; lot?: string; sup?: string; sid?: string | null } | null /* NG-1 nguồn hàng */; dng?: { uid?: number; by?: string; at?: string; why?: string } /* NV-5 đề nghị gửi ngoài */; pay?: boolean | null /* NV-5 món chờ trả còn tiền → chỉ quầy trả */; i: number; kind: 'bh' | 'sc'; pid: string | null; vid: string | null; name: string; hd: string; hdi: number | null; loi: string; tt: string; pk: string; ke: string;
  st: ScSt; who: string; tm?: number /* DV-12C6 phút sửa */; cong: number | null; lk: ScPart[]; inv: string; stAt: string; keep?: boolean /* DV-3 Giữ ảnh */;
  fee?: number /* DV-4 phí kiểm tra / phí BH ghi lúc nhận */; xp?: { d?: number; s?: number } /* BH-5 phí xe gửi NCC lúc nhận (theo HĐ) */; wn?: string /* DV-4 điều kiện BH riêng (máy chủ tính theo hàng / nhóm) */;
  ext?: ScExt; doi?: ScDoi; bo?: ScBo /* DV-C2 */; lot?: number; rv?: string /* DV-6 lần trả, người nhận */; own?: string /* DV-5 "HĐ của …" */; lan?: number /* DV-5 BH lần n (0 = món Sửa chữa) */; prev?: ScRef[] /* các lần BH trước */; de?: ScDe; bgk?: boolean /* DV-19 đã có báo giá khách có tiền */; kt?: string /* DV-9C7 lỗi kiểm tra được */; bgs?: ScBg[] /* DV-8 */; goi?: string | null /* DV-7 đã gọi khách báo xong */; calls?: ScCall[] /* DV-10C3 */ }
export interface ScCall { kq: 'hen' | 'ch' | 'kn' | 'tn'; d?: string; nhac?: string; note: string; by: string; at: string }
export const CALL: Record<ScCall['kq'], string> = { hen: 'Đã báo · khách hẹn lấy ngày', ch: 'Đã báo · khách chưa hẹn ngày', kn: 'Không nghe máy / chưa liên lạc được', tn: 'Đã nhắn tin, chờ trả lời' };
export const NHAC: Record<ScCall['kq'], number> = { hen: 0, ch: 3, kn: 1, tn: 2 }; /* ngày nhắc lại mặc định */
export interface ScRef { no: string; d: string }
/* DV-8: lịch sử báo giá món Sửa chữa (máy chủ giữ, không xoá khi từ chối). amts = tiền từng linh kiện lúc báo (chỉ để so sánh) */
export interface ScBg { n: number; cong: number; lk: ScPart[]; amts: number[]; tot: number | null; why: string; by: string; at: string;
  est?: boolean /* DV-9C1: lưu thiếu tiền linh kiện → máy tính theo giá hiện tại */; kq?: 'dong' | 'tu' | 'tu_cu' | 'dung'; how?: string; kby?: string; kat?: string; extra?: number; doi?: { how: string; kby: string; kat: string; cong2?: number } /* khách đổi ý → sửa */ }
export const BAO = ['Tại quầy', 'Gọi điện', 'Nhắn tin'] as const;
export const KQ: Record<NonNullable<ScBg['kq']>, string> = { dong: 'khách đồng ý', tu: 'khách từ chối', tu_cu: 'khách từ chối phát sinh → sửa theo lần trước', dung: 'khách từ chối → dừng sửa' };
export type BgRow = { n: string; a: number | null; b: number | null; ch: '' | 'moi' | 'doi' | 'bo'; nm?: string; u?: string; qa?: number | null; qb?: number | null /* DV-9C5 cột SL / ĐVT */ };
/* bảng lần trước (a) → lần này (b): linh kiện theo hàng + tiền công; ch Mới / Đổi / Bỏ */
export function bgDiff(a: Pick<ScBg, 'cong' | 'lk' | 'amts'>, b: Pick<ScBg, 'cong' | 'lk' | 'amts'>, nm: (x: ScPart) => string) {
  const k = (x: ScPart) => x.pid + '|' + (x.vid ?? ''), am = (g: typeof a, x: ScPart) => g.amts[g.lk.findIndex((y) => k(y) === k(x))] ?? null;
  const rows: BgRow[] = [...a.lk, ...b.lk.filter((x) => !a.lk.some((y) => k(y) === k(x)))].map((x) => {
    const xa = a.lk.find((y) => k(y) === k(x)), xb = b.lk.find((y) => k(y) === k(x)), va = xa ? am(a, xa) : null, vb = xb ? am(b, xb) : null;
    return { n: `${nm(x)} × ${(xb ?? xa)!.q} ${x.unit}`, nm: nm(x), u: x.unit, qa: xa?.q ?? null, qb: xb?.q ?? null, a: va, b: vb, ch: !xa ? 'moi' : !xb ? 'bo' : va !== vb || xa.q !== xb.q ? 'doi' : '' };
  });
  rows.push({ n: 'Tiền công', a: a.cong, b: b.cong, ch: a.cong !== b.cong ? 'doi' : '' });
  const ta = a.cong + a.amts.reduce((t, x) => t + x, 0), tb = b.cong + b.amts.reduce((t, x) => t + x, 0);
  return { rows, ta, tb, d: tb - ta };
}
/* DV-9C1: lần báo giá lưu thiếu tiền linh kiện (trang cũ / trước DV-8: 0 hoặc thiếu) → tính theo giá hiện tại (amt), tổng tính lại, est = ≈ */
export function fixBg(b: ScBg, amt: (x: ScPart) => number): ScBg {
  if (!b.lk.some((_, j) => !b.amts[j])) return b;
  const amts = b.lk.map((x, j) => b.amts[j] || amt(x));
  return { ...b, amts, tot: b.cong + amts.reduce((t, x) => t + x, 0), est: true };
}
/* DV-9C6 tin gửi khách (dán Zalo / SMS): lần báo giá cuối, lần ≥ 2 kèm lỗi phát sinh + chênh so với lần trước. Không SĐT cửa hàng. */
export function bgTxt(s: Sc, it: ScItem, nm: (x: ScPart) => string) {
  const bs = it.bgs ?? [], b = bs[bs.length - 1], a = bs[bs.length - 2], f = (v: number) => v.toLocaleString('vi-VN');
  if (!b) return '';
  const t = (x: ScBg) => x.cong + x.amts.reduce((u, v) => u + v, 0), k = (x: ScPart) => x.pid + '|' + (x.vid ?? '');
  const ln = b.lk.map((x, j) => { const o = a?.lk.find((y) => k(y) === k(x)); return `- ${nm(x)}: ${x.q} ${x.unit} = ${f(b.amts[j] ?? 0)}${a && !o ? ' (mới)' : o && o.q !== x.q ? ` (lần ${a!.n}: ${o.q})` : ''}`; });
  const loi = b.n > 1 ? (b.why && `Lỗi phát sinh: ${b.why}`) : it.kt ? `Lỗi kiểm tra được: ${it.kt}` : it.loi && `Lỗi: ${it.loi}`, d = a ? t(b) - t(a) : 0;
  return [`BÁO GIÁ SỬA CHỮA${b.n > 1 ? ' · LẦN ' + b.n : ''}`, `${itName(it)} (${code(s.no, it.i)})`, loi, ...ln, `- Tiền công: ${f(b.cong)}`,
    `TỔNG: ${f(t(b))}đ` + (a ? ` (lần ${a.n}: ${f(t(a))}đ, ${d >= 0 ? 'tăng +' : 'giảm −'}${f(Math.abs(d))}đ)` : ''), `Hẹn trả: ${henT(s.hen)}`,
    'Anh/chị trả lời "Đồng ý" hoặc "Không sửa" giúp cửa hàng.'].filter(Boolean).join('\n');
}
export const CH = { moi: 'Mới', doi: 'Đổi', bo: 'Bỏ', '': '' } as const;
/* DV-C2: gửi NCC / hãng / thợ ngoài (cost: chỉ Chủ / Người nhà nhận) · đổi mới · khách bỏ */
export interface ScExt { nhen?: string /* GN-10 C4 NCC hẹn trả (ISO) */; to?: string; ref?: string; how?: 'tay' | 'xe' | 'bd'; xe?: string; note?: string; d?: string; back?: string; kq?: 'sua' | 'doi' | 'kh'; cost?: number; wait?: boolean /* DV-5 nhân viên nhận về, chờ Chủ / Người nhà ghi tiền */;
  ph?: 'gia' | 'bao' | 'sua' /* DV-10C2 ở ngoài: chờ báo giá · đã báo giá (chờ báo khách) · đang sửa */; xeAmt?: number; xeBy?: 'kh' | 'ch'; xk?: number /* BH-5 phí xe đặt sẵn khách trả theo kết quả */; bao?: string; ngbg?: string;
  /* DV-10C6 các bước gửi: c6 bước hiện tại, c6d ngày vào bước · đóng gói (kien, pk2, ke2) · chiều đi (how / nx / nxp / mvd / xe1) · NCC nhận (nnd, pn) · chiều về (*2) · lô */
  c6?: C6St; c6d?: string; kien?: number; pk2?: string; ke2?: string; nx?: string; nxp?: string; mvd?: string; xe1?: Xe; nnd?: string; pn?: string;
  how2?: 'tay' | 'xe' | 'bd'; nx2?: string; nxp2?: string; mvd2?: string; xe2?: Xe; lo?: string[];
  /* SN-1: v 2 = tiền xe kiểu mới (fx phí xe thu khách một số) · pay nơi ghi tiền hãng · dc phiếu nợ · bkn số phiếu NCC · cl lịch sử sửa tiền hãng */
  v?: number; fx?: number; pay?: 'no' | 'tm' | 'ck'; dc?: string; bkn?: string; cl?: { a: number; b: number; why: string; by: string; at: string; dc?: string }[];
  ct?: Ct[] /* DV-19 công + vật tư NCC (nhân viên: không vốn v) */ }
/* DV-19 dòng công (c) / vật tư NCC (v): v vốn (chỉ Chủ / Người nhà) · k tính khách (thiếu = chưa gõ) */
export interface Ct { t: 'c' | 'v'; n: string; q: number; v?: number; k?: number | null }
export type C6St = 'cg' | 'dg' | 'di' | 'ncc' | 've';
export interface Xe { a: number; by: 'kh' | 'ch' | 'ncc' }
export const C6: Record<C6St, string> = { cg: 'Chờ đóng gói', dg: 'Đã đóng gói · chờ gửi', di: 'Đang chuyển đi', ncc: 'Ở NCC · chờ báo', ve: 'Đang chuyển về' };
/* GN-1: quyết định gửi nhưng món còn ở tiệm (chờ đóng gói / đã đóng gói chưa gửi) → nhãn theo bước gửi, không "Đang ở hãng" */
export const atShop = (it: ScItem) => it.st === 'hang' && (it.ext?.c6 === 'cg' || it.ext?.c6 === 'dg');
/* nơi món đang ở khi gửi ngoài · ở NCC ghi đang chờ gì (người dùng 2026-12-07: chưa báo giá mà ghi như đã báo) */
export const C6Lb = (it: ScItem) => (it.ext?.c6 === 'ncc' ? (it.ext.ph === 'sua' ? 'Ở NCC · đang sửa' : it.ext.ph === 'gia' ? 'Ở NCC · chờ kiểm & báo giá' : it.ext.ph === 'bao' ? 'Ở NCC · đã báo giá, chờ khách duyệt' : C6.ncc) : C6[it.ext!.c6!]);
export const stTxt = (it: ScItem) => (it.tv && it.st === 'xl' ? 'Đang thay' : it.st === 'hang' && it.ext?.c6 ? C6Lb(it) : it.st === 'kiem' && it.ext?.ph === 'bao' ? 'Bên ngoài đã báo · lập báo giá khách' : ST[it.st]);
export const C6_PRE: Record<Exclude<C6St, 'cg'>, C6St[]> = { dg: ['cg'], di: ['dg'], ncc: ['di'], ve: ['ncc'] };
export const XE_BY = { kh: 'Khách', ch: 'Cửa hàng', ncc: 'NCC / hãng' } as const;
export const XE_BY2 = { ch: 'Cửa hàng', ncc: 'NCC hoàn', kh: 'Khách' } as const; /* SN-1: cửa hàng trả trước, ai chịu */
/* DV-10C6 nhắc: đang chuyển quá 3 ngày → gọi nhà xe / NCC hỏi (ở NCC quá hạn dùng "Hỏi hãng" sẵn có) */
export const c6Late = (it: ScItem) => (it.st === 'hang' && (it.ext?.c6 === 'di' || it.ext?.c6 === 've') && it.ext.c6d && day(it.ext.c6d) > 3 ? day(it.ext.c6d) : 0);
export interface ScDoi { pid?: string; vid?: string | null; q?: number; doc?: string; cost?: number; old?: 'ncc' | 'huy'; end?: string | null; ncc?: string;
  kq?: { k: 'moi' | 'tru' | 'khong'; doc?: string; amt?: number; dc?: string; why?: string; at: string; by: string } /* SN-1 NCC xử lý món cũ */ }
export interface ScBo { why?: string; by?: string; d?: string; x?: 'kho' | 'huy'; pid?: string; code?: string; doc?: string }
export interface Kiem { items: { c: string; name: string; ke: string; st: ScSt }[]; last: { at: string; by: string; n: number; ok: number; miss: { c: string; name: string; ke: string }[] } | null }
export interface ExtTo { ncc: { id: string; name: string }[]; dt: { id: string; name: string }[]; xe: { id: string; name: string; phone: string }[] }
/* DV-3 ảnh: kind tt tình trạng (i = món, st = bước lúc chụp) · nn người nhận / giấy tờ · gone = ngày đã tự xoá */
export interface ScPhoto { id: number; i: number | null; kind: 'tt' | 'nn' | 'xn'; st: string; by: string; at: string; hid: boolean; gone: string | null; lot?: number /* DV-6 lần trả */ }
export interface Sc { no: string; cid: string; name: string; phone: string; phones?: { n: string; lb: string }[] /* DV-15 số phụ */; hen: string; cho?: boolean /* HEN-1 khách đang chờ lấy ngay */; rule: number[]; fee: boolean; at: string; by: string; byId?: number /* DV-7 người nhận */; items: ScItem[];
  logs: { i: number | null; ev: string; txt: string; by: string; at: string }[]; photos?: ScPhoto[]; due?: Record<string, string | null> /* ngày ảnh món tự xoá */ }
export interface Look { hd: string; hdi: number; d: string; who: string; ph: string; cid: string; pid: string; vid: string | null; name: string; wty: string; end: string | null; ok: boolean;
  qty: number; via: string /* sc = tìm ra qua phiếu sửa cũ */; bhN: number; last: ScRef | null; open: string[]; doi?: ScRef /* DV-5C3 */ ; m?: string; sn?: string[]; snHit?: boolean; xp?: { d?: number; s?: number }; xo?: boolean /* BH-5 */ }

/* DV-3C3 bước Người nhận khi trả khách (máy chủ svc._recv kiểm lại): co có phiếu (quét mã) · ho nhận hộ · khong không mang phiếu */
export interface Recv { k: 'co' | 'ho' | 'khong'; scan?: string; name?: string; phone?: string; photos?: number[]; call?: boolean; zalo?: boolean; appr?: string }
export const recvTxt = (r: Recv) => (r.k === 'co' ? 'Có phiếu tiếp nhận' : r.k === 'ho' ? `Nhận hộ (có phiếu): ${r.name} · ${r.phone}`
  : `Không có phiếu tiếp nhận · người nhận: ${r.name}${r.call ? ' (đã gọi xác nhận chủ phiếu)' : ''} · đã đối chiếu SĐT · có giấy xác nhận đã ký`);
export const ST: Record<ScSt, string> = { nhan: 'Đã tiếp nhận', kiem: 'Kiểm tra', cho: 'Chờ báo giá', bg: 'Chờ khách duyệt', xl: 'Đang sửa', lk: 'Chờ mua linh kiện', hang: 'Đang ở hãng / thợ ngoài', xong: 'Đã xong', tu: 'Khách từ chối sửa',
  kh: 'Không sửa được', lv: 'Khách lấy về, chưa sửa', bo: 'Khách bỏ · chờ xử lý', tra: 'Đã trả khách', kho: 'Đã nhập kho (khách bỏ)', huy: 'Đã huỷ (khách bỏ)' };
export const SHUT: ScSt[] = ['tra', 'kho', 'huy']; /* DV-C2 món đã đóng */
/* DV-6C2 nhãn phiếu trả dở: "Đã trả 2 / 4"; chưa trả món nào hoặc đã đóng hết thì trống */
export const partLbl = (s: Sc) => { const n = s.items.filter((x) => SHUT.includes(x.st)).length; return n && n < s.items.length ? `Đã trả ${n} / ${s.items.length}` : ''; };
export const HOW = { tay: 'Tự mang', xe: 'Nhà xe', bd: 'Bưu điện' } as const;
export const DONE: ScSt[] = ['xong', 'tu', 'kh', 'lv']; /* chờ trả lại khách */
/* lọc chip: Đang xử lý · Chờ khách duyệt · Xong chờ trả · Đã trả */
export const GRP: [string, string][] = [['xl', 'Đang xử lý'], ['bg', 'Chờ khách duyệt'], ['xong', 'Xong chờ trả'], ['tra', 'Đã trả']];
export const grp = (it: ScItem) => (SHUT.includes(it.st) ? 'tra' : DONE.includes(it.st) || it.st === 'bo' ? 'xong' : it.st === 'bg' ? 'bg' : 'xl');
export const code = (no: string, i: number) => `${no}-${i + 1}`;
export const kindTxt = (it: Pick<ScItem, 'kind' | 'tv'>) => (it.tv ? 'Thay vật tư' : it.kind === 'bh' ? 'Bảo hành' : 'Sửa chữa'); /* DV-16 D7 */
/* DV-4 phí phải thu khi trả (giống máy chủ svc.fee_due): không sửa được → theo "vẫn thu" · Sửa chữa đồng ý sửa → miễn / thu thêm · từ chối, Bảo hành → thu */
export const feeDue = (it: ScItem) => (!it.fee ? 0 : it.st === 'kh' ? (svcp.kh ? it.fee : 0) : it.kind === 'sc' && it.st !== 'tu' && it.st !== 'lv' && svcp.how === 'mien' ? 0 : it.fee);
export const feeMien = (it: ScItem) => !!it.fee && it.kind === 'sc' && it.st !== 'tu' && it.st !== 'kh' && it.st !== 'lv' && svcp.how === 'mien'; /* HĐ ghi "Đã miễn" */
/* DV-10C3 bổ sung: hẹn lấy hiện tại (lần báo cuối là hẹn / chưa hẹn quyết định; gọi không được giữ hẹn cũ) · số lần dời · ngày nhắc · số lần gọi không được ·
   quá hẹn (ngày) · báo xong bao lâu · last = gợi ý "Nhắc lấy lần cuối" · bo = gợi ý hỏi khách bỏ (mốc Mẫu in › Dịch vụ) */
export function lay(it: ScItem) {
  const cs = it.calls ?? [], hc = [...cs].reverse().find((c) => c.kq === 'hen' || c.kq === 'ch'), hen = hc?.kq === 'hen' ? hc.d ?? null : null;
  const doi = Math.max(0, cs.filter((c) => c.kq === 'hen').length - 1) + (hc?.kq === 'ch' && cs.some((c) => c.kq === 'hen') ? 1 : 0);
  const lc = cs[cs.length - 1], nhac = !hen && lc?.nhac ? lc.nhac : null, kn = cs.filter((c) => c.kq === 'kn').length;
  const qh = hen && day(hen) > 0 ? day(hen) : 0, xong = DONE.includes(it.st) ? day(it.stAt) : 0;
  return { hen, doi, nhac, kn, qh, xong, last: DONE.includes(it.st) && (xong >= (svcp.last ?? 15) || kn >= 3), bo: DONE.includes(it.st) && xong >= (svcp.bo ?? 30),
    call: DONE.includes(it.st) && (it.goi === null || qh > 0 || (!!nhac && day(nhac) >= 0)) };
}
export const layTxt = (it: ScItem) => { const l = lay(it); return l.hen ? `hẹn lấy ${ddm(l.hen)}${l.doi ? ` (dời ${l.doi} lần)` : ''}` : l.nhac ? `chưa hẹn · nhắc ${ddm(l.nhac)}` : ''; };
export const lastMsg = (s: Sc, it: ScItem) => `Cửa hàng báo: ${itName(it)} (phiếu ${code(s.no, it.i)}) đã ${it.st === 'xong' ? 'sửa xong' : 'sẵn sàng trả'} từ ${ddm(it.stAt)}. Mời anh/chị ghé lấy sớm; cần hẹn ngày khác xin gọi lại cửa hàng.`;
export const xeDue = (it: ScItem) => it.ext?.v === 2 ? it.ext.fx ?? 0 : (it.ext?.xk ?? 0) + (it.ext?.xeBy === 'kh' ? it.ext.xeAmt ?? 0 : 0) + [it.ext?.xe1, it.ext?.xe2].reduce((t, x) => t + (x?.by === 'kh' ? x.a : 0), 0); /* DV-10C2 tiền xe khách đã đồng ý (thu khi trả, kể cả không sửa) */
/* DV-19 dòng công / vật tư ngoài lên HĐ khi trả (chưa gõ giá khách hoặc > 0) · chưa gõ (món Sửa chữa) · vốn tiền xe cửa hàng đã trả */
export const gkDue = (it: ScItem) => (it.bgk || !it.ext?.back ? [] : (it.ext.ct ?? []).filter((x) => x.k == null || x.k > 0));
export const gkMiss = (it: ScItem) => (SHUT.includes(it.st) ? [] : gkDue(it).filter((x) => x.k == null));
export const xeVon = (it: ScItem) => [it.ext?.xe1, it.ext?.xe2].reduce((t, x) => t + (x && x.by !== 'ncc' ? x.a : 0), 0);
export const hasMoney = (it: ScItem) => (it.kind === 'sc' && (!!it.cong || it.lk.length > 0)) || it.lk.some((x) => x.m === 'tinh') /* DV-13 */ || feeDue(it) > 0 || xeDue(it) > 0 || gkDue(it).length > 0;
/* DV-13: linh kiện lên HĐ khi trả: Sửa chữa = mọi linh kiện · Bảo hành = dòng tính tiền khách (dòng miễn máy chủ trừ kho riêng) */
export const billLk = (it: ScItem) => (it.kind === 'sc' ? it.lk : it.lk.filter((x) => x.m === 'tinh'));

export const scApi = {
  list: (q = '') => api.get<Sc[]>('svc/sc' + (q ? '?q=' + encodeURIComponent(q) : '')),
  look: (q: string) => api.get<Look[]>('svc/look?q=' + encodeURIComponent(q)),
  add: (b: unknown) => api.post<Sc>('svc/sc', b),
  step: (no: string, b: unknown) => api.post<Sc>(`svc/sc/${no}/step`, b),
  tra: (no: string, b: unknown) => api.post<Sc>(`svc/sc/${no}/tra`, b),
  tem: (no: string, b: unknown) => api.post<Sc>(`svc/sc/${no}/tem`, b),
  photo: (no: string, i: number | null, files: Blob[]) => { const f = new FormData(); f.set('kind', i == null ? 'xn' : 'tt'); if (i != null) f.set('i', String(i)); files.forEach((b, k) => f.append('files', b, `anh${k + 1}.jpg`)); return api.post<ScPhoto[]>(`svc/sc/${no}/photo`, f); },
  hide: (id: number, hid: boolean) => api.post<Sc>(`svc/photo/${id}`, { hid }),
  keep: (no: string, i: number, keep: boolean) => api.post<Sc>(`svc/sc/${no}/keep`, { i, keep }),
  ext: () => api.get<ExtTo>('svc/ext'),
  doiCho: () => api.get<{ pid: string; vid: string | null; c: string }[]>('svc/doi-cho'), /* SN-1 món cũ đổi BH chờ NCC xử lý */
  c6: (b: unknown) => api.post<{ scs: Sc[] }>('svc/c6', b), /* DV-10C6 */
  doi: (no: string, b: unknown) => api.post<Sc>(`svc/sc/${no}/doi`, b),
  lh: (no: string, b: unknown) => api.post<Sc>(`svc/sc/${no}/lh`, b),
  sdt: (no: string, b: { phone: string; phones: { n: string; lb: string }[] }) => api.post<Sc>(`svc/sc/${no}/sdt`, b), /* DV-15 */
  bo: (no: string, b: unknown) => api.post<Sc>(`svc/sc/${no}/bo`, b),
  xl: (no: string, b: unknown) => api.post<Sc>(`svc/sc/${no}/xl`, b),
  kiem: () => api.get<Kiem>('svc/kiem'),
  kiemSet: (seen: string[]) => api.post<Kiem>('svc/kiem', { seen }),
};

export const day = (iso: string) => Math.round((Date.parse(new Date().toLocaleDateString('sv')) - Date.parse(iso.slice(0, 10))) / 864e5);
/* GN-10 C4: số ngày còn tới lúc gọi hỏi nơi gửi — NCC hẹn trả (nếu có) hoặc ngày gửi + số ngày Hỏi hãng (Cài đặt › Dịch vụ); âm = trễ */
export const askLeft = (x: ScItem) => (x.ext?.nhen ? -day(x.ext.nhen) : (svcp.ask ?? 7) - day(x.ext?.d ?? new Date().toLocaleDateString('sv')));
const askLate = (x: ScItem) => x.st === 'hang' && !atShop(x) && !!x.ext?.d && askLeft(x) < 0;
const askTxt = (x: ScItem) => (x.ext?.nhen ? `trễ hẹn ${-askLeft(x)} ngày` : `${day(x.ext!.d!)} ngày chưa về`);
/* SCX-1 C1: món chờ kiểm tra — tuổi (giờ) tính từ lúc vào bước · xám → vàng quá hạn kiểm tra (Cài đặt › Dịch vụ, giờ) → đỏ qua ngày · Đang kiểm tra: chỉ xám */
export const ageH = (it: ScItem) => (Date.now() - Date.parse(it.stAt)) / 36e5;
export const ktLv = (it: ScItem): '' | 'g' | 'y' | 'r' => (it.st === 'kiem' ? 'g' : it.st !== 'nhan' ? '' : day(it.stAt) >= 1 ? 'r' : ageH(it) >= (svcp.kt || 4) ? 'y' : 'g');
export const agoT = (it: ScItem) => { const h = ageH(it), d = day(it.stAt); return d >= 1 ? `${d} ngày` : h >= 1 ? `${Math.floor(h)} giờ` : `${Math.max(1, Math.round(h * 60))} phút`; };
export const ktDue = (it: ScItem): Due | undefined => { const l = ktLv(it); return it.st !== 'nhan' ? undefined : l === 'r' ? lateD(`Chờ kiểm ${agoT(it)}`, day(it.stAt)) : l === 'y' ? { late: false, txt: `Quá hạn kiểm tra · ${agoT(it)}`, m: Math.round(ageH(it) * 60) } : undefined; };
export const ddm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const henT = (h: string) => (h ? ddm(h) : 'chưa hẹn'); /* DV-10C1 hẹn sau khi kiểm tra */
/* nhãn cảnh báo của phiếu: trễ hẹn · xong chưa lấy quá số ngày nhắc (theo quy định khách đã ký) */
export function warn(s: Sc): string {
  const open = s.items.filter((x) => !SHUT.includes(x.st));
  const tr = open.find((x) => c6Late(x) > 0); /* DV-10C6 */
  if (tr) return `Đang chuyển ${c6Late(tr)} ngày: gọi nhà xe / NCC hỏi`;
  const late = open.find(askLate); /* DV-C2 Hỏi hãng · GN-10 C4 theo ngày NCC hẹn trả nếu có */
  if (late) return `Hỏi hãng: ${late.ext!.to} ${askTxt(late)}`;
  const old = open.filter((x) => DONE.includes(x.st)).map((x) => day(x.stAt)).reduce((a, b) => Math.max(a, b), -1);
  if (old >= (s.rule[0] ?? 30)) return `Xong, chưa lấy ${old} ngày`;
  if (open.some((x) => x.st === 'bo')) return 'Khách bỏ · chờ xử lý';
  if (s.hen && open.some((x) => !DONE.includes(x.st)) && day(s.hen) > 0) return `Trễ hẹn ${day(s.hen)} ngày`;
  return '';
}
/* HEN-1: khách đứng chờ lấy ngay — còn món chưa xong */
export const waitOf = (s: Sc) => !!s.cho && s.items.some((x) => !SHUT.includes(x.st) && !DONE.includes(x.st) && x.st !== 'bo');
/* Việc cần làm: sắp tới / quá hẹn, chờ khách duyệt quá 2 ngày, xong chưa lấy quá số ngày nhắc */
export function remOf(s: Sc): string | null {
  const open = s.items.filter((x) => !SHUT.includes(x.st));
  const ncc = s.items.find((x) => x.doi?.old === 'ncc' && !x.doi.ncc); /* DV-C2 món cũ đổi BH */
  if (!open.length) return ncc ? `Món cũ đổi BH chờ trả NCC: ${code(s.no, ncc.i)}` : null;
  if (waitOf(s)) return 'Khách đang chờ'; /* HEN-1: lên đầu, hết khi thay xong / trả khách */
  const w = warn(s);
  if (w) return w;
  const bg = open.filter((x) => x.st === 'bg' && day(x.stAt) >= 2);
  if (bg.length) return `Chờ khách duyệt báo giá ${day(bg[0].stAt)} ngày`;
  const lk = open.find((x) => x.tv && x.st === 'lk' && day(x.stAt) >= 2); /* DV-17 W3: Thay vật tư chờ mua linh kiện ≥ 2 ngày; tên vật tư từ nhật ký lúc nhận */
  if (lk) { const ns = (s.logs.find((l) => l.i === lk.i && l.ev === 'lk')?.txt.split('thiếu: ')[1] ?? '').split('; ').map((z) => z.replace(/ \(cần .*$/, '')).filter(Boolean);
    return `Chờ mua linh kiện ${day(lk.stAt)} ngày${ns.length ? ': ' + ns[0] + (ns.length > 1 ? ` +${ns.length - 1}` : '') : ''}`; }
  if (s.hen && open.some((x) => !DONE.includes(x.st)) && day(s.hen) >= -1) return day(s.hen) === 0 ? 'Hẹn trả hôm nay' : 'Hẹn trả ngày mai';
  const nh = s.hen ? [] : open.filter((x) => !DONE.includes(x.st) && x.st !== 'bo');
  if (nh.some((x) => x.tv)) return 'Chưa hẹn trả · báo khách ngày lấy'; /* HEN-1 1a: Thay vật tư nhắc ngay */
  if (nh.some((x) => x.st !== 'nhan' && x.st !== 'kiem')) return 'Kiểm tra xong, chưa hẹn · báo khách giá + ngày lấy'; /* HEN-1 1b */
  if (nh.length && day(s.at) >= 2) return `Chưa hẹn trả · chưa báo khách ${day(s.at)} ngày`; /* DV-10C1 */
  const qh = open.find((x) => lay(x).qh > 0); /* DV-10C3 bổ sung */
  if (qh) return `Quá hẹn lấy ${lay(qh).qh} ngày: gọi lại khách`;
  const ll = open.find((x) => lay(x).last);
  if (ll) return `Nhắc lấy lần cuối: ${itName(ll)}`;
  const cl = open.map((x) => ({ x, c: x.calls?.[x.calls.length - 1] })).find(({ x, c }) => DONE.includes(x.st) && c?.nhac && day(c.nhac) >= 0 && (c.kq !== 'kn' || day(c.at) >= 1));
  if (cl) return `Gọi lại khách: ${CALL[cl.c!.kq].split(' · ')[0].toLowerCase()} (${henT(cl.c!.at.slice(0, 10))})`; /* DV-10C3 */
  return null;
}

/* TRE: hạn của việc Sửa chữa / Hỏi hãng — cùng nhánh với warn / remOf (Chờ khách duyệt, món cũ đổi BH: không hẹn → không nhãn) */
export function scDue(s: Sc): Due | undefined {
  const open = s.items.filter((x) => !SHUT.includes(x.st));
  if (!open.length) return undefined;
  const ask = open.find(askLate);
  if (ask) return lateD(ask.ext!.nhen ? `NCC trễ hẹn ${-askLeft(ask)} ngày` : `Quá ${day(ask.ext!.d!)} ngày chưa về`, ask.ext!.nhen ? -askLeft(ask) : day(ask.ext!.d!));
  const old = open.filter((x) => DONE.includes(x.st)).map((x) => day(x.stAt)).reduce((a, b) => Math.max(a, b), -1);
  if (old >= (s.rule[0] ?? 30)) return lateD(`Quá ${old} ngày chưa lấy`, old);
  if (open.some((x) => x.st === 'bo') || !open.some((x) => !DONE.includes(x.st))) return undefined;
  if (!s.hen) return undefined;
  const n = day(s.hen);
  return n > 0 ? lateD(`Trễ hẹn ${n} ngày`, n) : n === 0 ? nearD('Hẹn hôm nay', 0) : n === -1 ? nearD('Hẹn ngày mai', 1) : undefined;
}

export const lkN = (x: ScPart) => (x.pid ? nameOf(x) : `${x.name ?? ''} (mua ngoài)`); /* DV-10C5 */
export const itName = (it: ScItem) => (it.pid ? nameOf({ pid: it.pid, vid: it.vid }) : it.name);

/* DV-7B hộp "Món đang giữ" trên POS: nhóm theo bước (cần làm lên đầu) · món cần người làm (số trên nút Sửa / BH) · Của tôi (người nhận / người đề nghị) */
export const HOLD_G = ['Xong · chờ gọi khách lấy', 'Chờ báo giá', 'Chờ khách duyệt', 'Mới nhận · đang kiểm tra', 'Đang sửa · gửi hãng'];
export const holdG = (it: ScItem, mgr: boolean): number | null => (SHUT.includes(it.st) ? null : DONE.includes(it.st) || it.st === 'bo' ? 0
  : it.st === 'cho' ? (mgr ? 1 : 3) : it.st === 'bg' ? 2 : it.st === 'nhan' || it.st === 'kiem' ? 3 : 4);
export const holdNeed = (it: ScItem, mgr: boolean) => (DONE.includes(it.st) && it.goi === null) || (it.st === 'cho' && mgr) || it.st === 'bg' || (it.st === 'nhan' && day(it.stAt) >= 1);
export const holdN = (scs: Sc[], mgr: boolean) => scs.reduce((n, s) => n + s.items.filter((it) => holdNeed(it, mgr)).length, 0);
export const holdMine = (s: Sc, it: ScItem, me: string) => s.by === me || it.de?.by === me;

/* DV-15 mọi SĐT của phiếu: [số, ghi chú] — số chính trước */
export const telsOf = (s: Pick<Sc, 'phone' | 'phones'>): [string, string][] => [...(s.phone ? [[s.phone, 'chính'] as [string, string]] : []), ...(s.phones ?? []).map((p): [string, string] => [p.n, p.lb])];
