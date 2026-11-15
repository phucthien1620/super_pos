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
export interface ScItem { i: number; kind: 'bh' | 'sc'; pid: string | null; vid: string | null; name: string; hd: string; hdi: number | null; loi: string; tt: string; pk: string; ke: string;
  st: ScSt; who: string; tm?: number /* DV-12C6 phút sửa */; cong: number | null; lk: ScPart[]; inv: string; stAt: string; keep?: boolean /* DV-3 Giữ ảnh */;
  fee?: number /* DV-4 phí kiểm tra / phí BH ghi lúc nhận */; wn?: string /* DV-4 điều kiện BH riêng (máy chủ tính theo hàng / nhóm) */;
  ext?: ScExt; doi?: ScDoi; bo?: ScBo /* DV-C2 */; lot?: number; rv?: string /* DV-6 lần trả, người nhận */; own?: string /* DV-5 "HĐ của …" */; lan?: number /* DV-5 BH lần n (0 = món Sửa chữa) */; prev?: ScRef[] /* các lần BH trước */; de?: ScDe; kt?: string /* DV-9C7 lỗi kiểm tra được */; bgs?: ScBg[] /* DV-8 */; goi?: string | null /* DV-7 đã gọi khách báo xong */; calls?: ScCall[] /* DV-10C3 */ }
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
export interface ScExt { to?: string; ref?: string; how?: 'tay' | 'xe' | 'bd'; xe?: string; note?: string; d?: string; back?: string; kq?: 'sua' | 'doi' | 'kh'; cost?: number; wait?: boolean /* DV-5 nhân viên nhận về, chờ Chủ / Người nhà ghi tiền */;
  ph?: 'gia' | 'bao' | 'sua' /* DV-10C2 ở ngoài: chờ báo giá · đã báo giá (chờ báo khách) · đang sửa */; xeAmt?: number; xeBy?: 'kh' | 'ch'; bao?: string; ngbg?: string;
  /* DV-10C6 các bước gửi: c6 bước hiện tại, c6d ngày vào bước · đóng gói (kien, pk2, ke2) · chiều đi (how / nx / nxp / mvd / xe1) · NCC nhận (nnd, pn) · chiều về (*2) · lô */
  c6?: C6St; c6d?: string; kien?: number; pk2?: string; ke2?: string; nx?: string; nxp?: string; mvd?: string; xe1?: Xe; nnd?: string; pn?: string;
  how2?: 'tay' | 'xe' | 'bd'; nx2?: string; nxp2?: string; mvd2?: string; xe2?: Xe; lo?: string[] }
export type C6St = 'cg' | 'dg' | 'di' | 'ncc' | 've';
export interface Xe { a: number; by: 'kh' | 'ch' | 'ncc' }
export const C6: Record<C6St, string> = { cg: 'Chờ đóng gói', dg: 'Đã đóng gói · chờ gửi', di: 'Đang chuyển đi', ncc: 'Ở NCC · chờ báo', ve: 'Đang chuyển về' };
export const C6_PRE: Record<Exclude<C6St, 'cg'>, C6St[]> = { dg: ['cg'], di: ['dg'], ncc: ['di'], ve: ['ncc'] };
export const XE_BY = { kh: 'Khách', ch: 'Cửa hàng', ncc: 'NCC / hãng' } as const;
/* DV-10C6 nhắc: đang chuyển quá 3 ngày → gọi nhà xe / NCC hỏi (ở NCC quá hạn dùng "Hỏi hãng" sẵn có) */
export const c6Late = (it: ScItem) => (it.st === 'hang' && (it.ext?.c6 === 'di' || it.ext?.c6 === 've') && it.ext.c6d && day(it.ext.c6d) > 3 ? day(it.ext.c6d) : 0);
export interface ScDoi { pid?: string; vid?: string | null; q?: number; doc?: string; cost?: number; old?: 'ncc' | 'huy'; end?: string | null; ncc?: string }
export interface ScBo { why?: string; by?: string; d?: string; x?: 'kho' | 'huy'; pid?: string; code?: string; doc?: string }
export interface Kiem { items: { c: string; name: string; ke: string; st: ScSt }[]; last: { at: string; by: string; n: number; ok: number; miss: { c: string; name: string; ke: string }[] } | null }
export interface ExtTo { ncc: { id: string; name: string }[]; dt: { id: string; name: string }[]; xe: { id: string; name: string; phone: string }[] }
/* DV-3 ảnh: kind tt tình trạng (i = món, st = bước lúc chụp) · nn người nhận / giấy tờ · gone = ngày đã tự xoá */
export interface ScPhoto { id: number; i: number | null; kind: 'tt' | 'nn' | 'xn'; st: string; by: string; at: string; hid: boolean; gone: string | null; lot?: number /* DV-6 lần trả */ }
export interface Sc { no: string; cid: string; name: string; phone: string; hen: string; rule: number[]; fee: boolean; at: string; by: string; byId?: number /* DV-7 người nhận */; items: ScItem[];
  logs: { i: number | null; ev: string; txt: string; by: string; at: string }[]; photos?: ScPhoto[]; due?: Record<string, string | null> /* ngày ảnh món tự xoá */ }
export interface Look { hd: string; hdi: number; d: string; who: string; ph: string; cid: string; pid: string; vid: string | null; name: string; wty: string; end: string | null; ok: boolean;
  qty: number; via: string /* sc = tìm ra qua phiếu sửa cũ */; bhN: number; last: ScRef | null; open: string[]; doi?: ScRef /* DV-5C3 */ }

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
export const xeDue = (it: ScItem) => (it.ext?.xeBy === 'kh' ? it.ext.xeAmt ?? 0 : 0) + [it.ext?.xe1, it.ext?.xe2].reduce((t, x) => t + (x?.by === 'kh' ? x.a : 0), 0); /* DV-10C2 tiền xe khách đã đồng ý (thu khi trả, kể cả không sửa) */
export const hasMoney = (it: ScItem) => (it.kind === 'sc' && (!!it.cong || it.lk.length > 0)) || it.lk.some((x) => x.m === 'tinh') /* DV-13 */ || feeDue(it) > 0 || xeDue(it) > 0;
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
  c6: (b: unknown) => api.post<{ scs: Sc[] }>('svc/c6', b), /* DV-10C6 */
  doi: (no: string, b: unknown) => api.post<Sc>(`svc/sc/${no}/doi`, b),
  lh: (no: string, b: unknown) => api.post<Sc>(`svc/sc/${no}/lh`, b),
  bo: (no: string, b: unknown) => api.post<Sc>(`svc/sc/${no}/bo`, b),
  xl: (no: string, b: unknown) => api.post<Sc>(`svc/sc/${no}/xl`, b),
  kiem: () => api.get<Kiem>('svc/kiem'),
  kiemSet: (seen: string[]) => api.post<Kiem>('svc/kiem', { seen }),
};

export const day = (iso: string) => Math.round((Date.parse(new Date().toLocaleDateString('sv')) - Date.parse(iso.slice(0, 10))) / 864e5);
export const ddm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const henT = (h: string) => (h ? ddm(h) : 'chưa hẹn'); /* DV-10C1 hẹn sau khi kiểm tra */
/* nhãn cảnh báo của phiếu: trễ hẹn · xong chưa lấy quá số ngày nhắc (theo quy định khách đã ký) */
export function warn(s: Sc): string {
  const open = s.items.filter((x) => !SHUT.includes(x.st));
  const tr = open.find((x) => c6Late(x) > 0); /* DV-10C6 */
  if (tr) return `Đang chuyển ${c6Late(tr)} ngày: gọi nhà xe / NCC hỏi`;
  const late = open.find((x) => x.st === 'hang' && x.ext?.d && day(x.ext.d) > (svcp.ask ?? 7)); /* DV-C2 Hỏi hãng */
  if (late) return `Hỏi hãng: ${late.ext!.to} ${day(late.ext!.d!)} ngày chưa về`;
  const old = open.filter((x) => DONE.includes(x.st)).map((x) => day(x.stAt)).reduce((a, b) => Math.max(a, b), -1);
  if (old >= (s.rule[0] ?? 30)) return `Xong, chưa lấy ${old} ngày`;
  if (open.some((x) => x.st === 'bo')) return 'Khách bỏ · chờ xử lý';
  if (s.hen && open.some((x) => !DONE.includes(x.st)) && day(s.hen) > 0) return `Trễ hẹn ${day(s.hen)} ngày`;
  return '';
}
/* Việc cần làm: sắp tới / quá hẹn, chờ khách duyệt quá 2 ngày, xong chưa lấy quá số ngày nhắc */
export function remOf(s: Sc): string | null {
  const open = s.items.filter((x) => !SHUT.includes(x.st));
  const ncc = s.items.find((x) => x.doi?.old === 'ncc' && !x.doi.ncc); /* DV-C2 món cũ đổi BH */
  if (!open.length) return ncc ? `Món cũ đổi BH chờ trả NCC: ${code(s.no, ncc.i)}` : null;
  const w = warn(s);
  if (w) return w;
  const bg = open.filter((x) => x.st === 'bg' && day(x.stAt) >= 2);
  if (bg.length) return `Chờ khách duyệt báo giá ${day(bg[0].stAt)} ngày`;
  if (s.hen && open.some((x) => !DONE.includes(x.st)) && day(s.hen) >= -1) return day(s.hen) === 0 ? 'Hẹn trả hôm nay' : 'Hẹn trả ngày mai';
  if (!s.hen && open.some((x) => !DONE.includes(x.st) && x.st !== 'bo') && day(s.at) >= 2) return `Chưa hẹn trả · chưa báo khách ${day(s.at)} ngày`; /* DV-10C1 */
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
  const ask = open.find((x) => x.st === 'hang' && x.ext?.d && day(x.ext.d) > (svcp.ask ?? 7));
  if (ask) return lateD(`Quá ${day(ask.ext!.d!)} ngày chưa về`, day(ask.ext!.d!));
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
