import type { Cut, Rem } from './cut';

/* fixed = giá đơn vị phụ (luật 1, Lẻ); ITM-18: gp = giá đơn vị phụ theo nhóm (hàng một loại), disc / gd = % giảm so với giá lẻ từng loại × hệ số (hàng nhiều loại, Lẻ / theo nhóm) */
/* no = ô giá "—" (bước 5 bổ sung): nhóm giá ('Lẻ' | tên nhóm) chưa có giá ở đơn vị này → không lên bảng giá / tem; vẫn bán theo giá lẻ của đơn vị, giỏ ghi chú */
/* f = hệ số về đơn vị chính; Lát V: hàng nhiều loại f = 0 = mỗi loại tự đặt (variants.ov[k].u) */
export interface Unit { n: string; f: number; kg?: number /* CN-1 đơn vị chính: tịnh / 1 đơn vị */; kgb?: number /* CN-1 đơn vị phụ: cân cả bì (chỉ để chở) */; w?: boolean /* POS-5b đơn vị "Cân" (kg): áp giá thì đổi cả dòng, gõ số cân thật */; mul?: boolean /* HHM-1 B1: = giá chính × hệ số (đơn vị phụ trống giá = chưa có giá) */; rv?: boolean /* QD-1: hiện quy đổi ngược theo đơn vị phụ này (1 kg ≈ 0,6 m), một đơn vị / hàng */; nkg?: boolean /* NKG-1 (chỉ ở đơn vị chính): NCC tính tiền theo kg */; fixed?: number; gp?: Record<string, number>; disc?: number; gd?: Record<string, number>; no?: string[] }
/* CAT-05 cấu hình kế thừa: cách tính vốn, bảo hành, bộ giá trị mẫu cho hàng mới (ITM-20: 'key|tên bộ') */
/* UOM-16 mốc DƯỚI bán lượng nhỏ: từ lượng at (đơn vị gốc, < 1) tính giá gốc +pct% (không làm tròn); g = % riêng theo nhóm giá */
export interface Anchor { at: number; pct: number; g?: Record<string, number> }
/* VAR-10 đong lẻ: key = thuộc tính cỡ lon, size = lít mỗi cỡ, on = cỡ dùng để đong, open = lít còn ở lon đang khui (theo mã loại) */
export interface Pour { key: string; size: Record<string, number>; on: string[]; open?: Record<string, number> }
/* BH-5 phí xe gửi NCC khi còn hạn BH (khách chịu): d = NCC đổi, s = NCC sửa / không sửa được; thiếu / 0 = không thu */
export type Xe = { d?: number; s?: number };
/* QC-1 một bậc quy cách: q (bậc dưới) / n — VD [{q: 20, n: 'hộp'}, {q: 20, n: 'thùng'}] = 20 cái/hộp · 20 hộp/thùng */
export type Qc = { q: number; n: string };
export interface Category { id: string; name: string; children?: Category[]; cfg?: { cost?: 'bq' | 'cd'; war?: string; warN?: string /* DV-4 điều kiện BH riêng của nhóm */; pre?: string; small?: Anchor[]; xe?: Xe /* BH-5 phí xe gửi NCC còn hạn BH */; sz?: { k: string[]; need: number; u: string }; ts?: TsF[] /* TS-1 mẫu thông số */ } } /* sz: khuôn kích thước (lib/size.ts) */
/* ITM-10: mục ghim 'p:mã hàng' | 'v:mã hàng|mã loại' | 'c:mã nhóm lá' (cả nhóm, tự cập nhật); thứ tự = thứ tự trên POS */
export interface PinnedSet { id: string; name: string; enabled: boolean; items: string[]; from: string; to: string; lunar: boolean }
/* INV-14 thuộc tính dùng chung; alias = tên gọi khác của giá trị (Ø21 = DN15), presets = bộ giá trị mẫu (ITM-20) */
/* Hồ sơ v4 · T-1: suf = hậu tố (mm, Tấn), sp = hậu tố cách một khoảng (5 Tấn), syn = tên gọi khác của ký hiệu (phi, D = Ø; t = Tấn),
   kind 'so' = thuộc tính kiểu Số (không chip giá trị, khai dải ở Khung & giá), unit / step của kiểu Số */
/* TS-1 ("đồng ý" 2026-11-29, ts-1.html): trường thông số = thuộc tính dùng chung; good = Tốt khi (hi cao hơn · lo thấp hơn · ord theo thứ tự giá trị chọn sẵn · '' không so);
   main = trường Chính (giá / 1 đơn vị, hàng tương tự); al = tên khác khi Dán thông số (dấu phẩy). Giá trị: {khoá: số | chữ, '+Nhãn': dòng ngoài mẫu} */
export interface TsF { k: string; good?: '' | 'hi' | 'lo' | 'ord'; main?: boolean; al?: string; o?: string[] /* ord: thứ tự tốt → kém */ }
export type TsV = Record<string, number | string>;
export interface AttrDef { key: string; label: string; pre?: string; suf?: string; sp?: boolean; syn?: string[]; kind?: 'so'; unit?: string; step?: number; values: string[]; codes?: Record<string, string>; alias?: Record<string, string>; names?: Record<string, string> /* TT-1 tên hiển thị */; presets?: { n: string; vals: string[] }[]; arch?: boolean }

/* VAR-05 / INV-14: thuộc tính của hàng nhiều loại; key = thuộc tính dùng chung (cùng key ở nhiều hàng là một, vd 'phi'),
   pre = tiền tố tên ngắn ('Ø'), codes = mã giá trị trong SKU ('Inox' → 'IN'). Mã loại (vid) = các giá trị nối bằng '-' */
/* Hồ sơ v4 · T-3: khung giá theo dải của thuộc tính kiểu Số (lib/khung.ts) */
export interface KRow { b: string; f: number; t: number; how: 'soi' | 'so'; amt: number; cv?: number } /* O-2: cv = vốn theo dải, cùng cách tính với giá (chỉ Chủ / Người nhà) */
export interface Attr { key?: string; label: string; pre?: string; suf?: string; sp?: boolean; kind?: 'so'; values: string[]; codes?: Record<string, string>; kh?: { rnd: number; rows: KRow[]; pend?: boolean } } /* O-2: pend = chỉ lưu khung, chưa áp (máy chủ không tự áp) */

/* Hồ sơ v3: bậc thang theo nhóm giá × đơn vị: từ min (tính theo ĐƠN VỊ ĐÓ) → t 'đ' = giá 1 đơn vị | '%' = giảm trên giá nhóm của đơn vị đó.
   Tiers = {nhóm ('Lẻ' | tên nhóm): {tên đơn vị: [bậc]}}; {} = không bậc */
export interface TStep { min: number; v: number; t: 'đ' | '%' }
export type Tiers = Record<string, Record<string, TStep[]>>;
/* Phần riêng của một loại (Lát V + Hồ sơ v3): u {ĐV: hệ số | 0 = không dùng}, gp {nhóm: giá | 0 = không áp nhóm chung}, gx nhóm riêng chỉ loại này có,
   ugp {ĐV: {nhóm | 'Lẻ': giá | 0 = không bán giá này}}, tiers (có khoá = riêng; {} = không bậc), alias / spec / shelf, cm, img (cờ ảnh riêng) */
export interface VOv {
  u?: Record<string, number>; gp?: Record<string, number>; gx?: string[]; ugp?: Record<string, Record<string, number>>; tiers?: Tiers;
  sz?: number[]; /* Kích thước riêng của loại; thiếu = theo hàng */
  alias?: string; spec?: string; shelf?: string; cm?: 'bq' | 'cd'; img?: boolean; po?: boolean; st?: 'ngung' | 'ncc' /* HHG-1 W3: trạng thái riêng của loại (trống = Đang bán) */; /* po: giá lẻ sửa tay, Khung & giá không đè (T-3) */
  /* Hồ sơ v3 U-1…U-4: bỏ tick chung đơn vị → đơn vị phụ riêng của loại (đơn vị chính vẫn chung) + bán / mua mặc định riêng */
  kg?: number; /* CN-1 tịnh riêng của loại */
  us?: { n: string; f: number; disc?: number; mul?: boolean; kgb?: number }[]; su?: string; bu?: string; qc?: Qc[] /* QC-1 riêng loại ([] = không có) */; ts?: TsV /* TS-1 thông số riêng loại (khoá có = ghi đè chung) */;
}
/* Hồ sơ v3: trường chung / riêng của hàng nhiều loại; false = bỏ tick (mỗi loại tự điền, để trống được), thiếu = dùng chung */
export type ChF = 'alias' | 'spec' | 'u' | 'gp' | 'tier' | 'cm' | 'min' | 'shelf' | 'img' | 'sz' | 'kg'; /* kg: CN-1 cân nặng tịnh riêng loại (trống = theo hàng) */ /* sz: HH-1 cột Kích thước (luôn riêng từng loại, trống = theo hàng) */
/* H8 mã vạch: k = loại ('' = cả hàng), u = đơn vị quét ra; src hang = mã hãng · auto = tự sinh từ Mã số */
export interface Bar { c: string; u: string; k: string; src: 'hang' | 'cu' | 'auto' } /* MV cu = mã phần mềm cũ (nhập file): quét / tìm ra, không in tem */
/* UT-1: vs = chỉ các loại này (thiếu = cả hàng) · why = lời gợi ý cho người bán · until = ngày tự gỡ YYYY-MM-DD */
export interface Prio { vs?: string[]; why?: string; until?: string; by?: string; at?: string }
export interface Product {
  id: string; code: string; /* mã SP (GRD-08); hàng ma trận: mã gốc, mã từng loại = skuOf */
  no?: string; /* H7 Mã số HH00001: máy cấp khi lưu, không sửa */
  bars?: Bar[]; /* H8 danh sách mã vạch (hàng + từng loại); barcode = mã chính (lib/bars.headOf) */
  name: string; alias: string; spec: string; cat: string; barcode: string;
  brand: string; /* thương hiệu: trường của hàng, không phải thuộc tính */
  line?: string; /* INV-14: dòng hàng (vd "Ống nước PVC") gom hàng nhiều thương hiệu để so giá (PRL) */
  /* hàng ma trận: base/floor/stock lấy theo từng loại trong variants */
  base: number; floor: number; stock: number;
  units: Unit[]; saleUnit: string; buyUnit: string; /* UOM-04: đơn vị bán / mua mặc định */ warranty: string;
  tiers?: Tiers;
  ch?: Partial<Record<ChF, boolean>>;
  variants?: {
    attrs: Attr[];
    price: Record<string, number>;
    stock: Record<string, number>; /* VAR-08: khoá có mặt = loại đã khai (tồn 0 vẫn là loại có thật) */
    cost?: Record<string, number>; /* ITM-19: vốn cố định từng loại */
    min?: Record<string, number>; /* VAR-09: tối thiểu riêng từng loại; thiếu khoá = mức chung của hàng (min) */
    ov?: Record<string, VOv>; /* Lát V: phần riêng từng loại; thiếu = theo hàng cha */
    no?: Record<string, number>; /* H7 số thứ tự loại theo thứ tự khai (Mã số loại = Mã số hàng + -01) */
  };
  remnants?: Rem[]; /* đoạn dở ban đầu của hàng cắt lẻ (dữ liệu giả) */
  /* tỷ lệ so với giá bán lẻ để giả lập vốn, giá nhập gần nhất, giá báo NCC */
  costR: number; lastR: number; quoteR: number; quoteNcc: string; costAt: string; lastAt: string; lastNcc: string;
  /* Hàng hoá (ITM): trạng thái, người tạo (A7), tồn tối thiểu, kệ, cách tính vốn (rỗng = theo nhóm) + vốn cố định, bảo hành riêng, ảnh, serial, cắt lẻ */
  ask?: string; /* KH: hàng mới tạo từ món khách hỏi (mã món) → máy chủ nối + Cần mua */
  merged?: { pid: string; k: string; no: string }; /* Gộp hàng: hàng này đã gộp vào (hàng, loại) đích, đang Lưu trữ (lib/merge.ts) */
  sz?: number[] | null; /* Kích thước (dãy số, hiện trên ô, không in; lib/size.ts) */
  st?: 'ban' | 'cho' | 'ngung' | 'luu' | 'tam' /* BH-4 mua ngoài (tạm): ẩn khỏi POS */ | 'ncc' /* HHD-1 đợt 2: NCC có, chưa bán */; by?: string; min?: number; shelf?: string; costMode?: '' | 'bq' | 'cd'; costFix?: number | null; cost0?: number | null; /* vốn đầu (hàng mới, vốn bình quân): chỉ gửi kèm dòng tồn khi tạo */
  xe?: Xe | null; /* BH-5: null / thiếu = theo nhóm */
  qc?: Qc[] | null; /* QC-1 quy cách đóng gói NCC (chỉ mua hàng) */
  ts?: TsV; /* TS-1 thông số kỹ thuật */ tso?: string[] | null; /* TS-1 thứ tự dòng riêng hàng (null = theo mẫu nhóm) */
  warrantyOwn?: boolean; warNote?: string; warNoteOwn?: boolean; /* DV-4 điều kiện BH riêng (ghi riêng / theo nhóm cfg.warN) */ imgs?: Img[]; /* HH-7: ảnh do máy chủ ghi (catalog/pics.py), mỗi nhóm (hàng: v '' · từng loại: v = khoá) tối đa 3, đầu nhóm = ảnh chính */ ser?: boolean; cut?: { roll: number; keep: number; rem?: Rem[]; rolls?: number; init?: number[]; rolls0?: number /* CL-2: tạo hàng khai cuộn nguyên + đoạn dở (máy chủ cấp mã đoạn) */ } | null; /* 7d: máy chủ gửi đoạn dở + số cuộn nguyên */
  /* ITM-17 giá theo nhóm của từng hàng: {p} giá (hàng một loại) | {pct} % giảm so với lẻ (nhiều loại) | {} = hệ số gợi ý; thiếu nhóm = khách nhóm đó mua giá lẻ */
  gp?: Record<string, { p?: number; pct?: number }>;
  small?: Anchor[] | null; /* UOM-16: riêng hàng ([] = tắt); không có = theo nhóm hàng */
  pour?: Pour | null; /* VAR-10 */
  cb?: Cb; /* HH-5a hàng combo (lib/combo.ts) */
  sv?: Sv;
  svc?: boolean; /* HH-5b hàng Dịch vụ: không tồn; vốn (costFix) = trả đối tác ngoài mặc định; giá lẻ 0 = gõ giá ở POS */
  sug?: string; /* HH-5b dịch vụ gợi ý: POS hiện nút ＋ Công trên dòng hàng này */
  /* HH-6: không bán ở POS (vật tư đóng gói, hàng chỉ để gộp combo) · mốc do máy chủ gửi (ISO): pAt đổi giá bán (loại cũ nhất; chỉ Chủ / Người nhà), inAt phiếu nhập NCC gần nhất,
     made ngày tạo · hàng tạm: sold số HĐ bán, lastSold lần bán gần nhất */
  prio?: Prio; /* UT-1 cờ ưu tiên bán (kín): máy chủ ghi (catalog/prio), quá ngày tự gỡ thì máy chủ không gửi */
  nopos?: boolean; pAt?: string; inAt?: string; tA?: Record<string, [string, string, string?]> /* HHG-1: [2] = ngày Đã duyệt giá */ /* TGC-1 [giá lẻ đổi, giá bán đổi] theo loại ('' = hàng) */; cA?: Record<string, [string, string]> /* TGC-1 [vốn đổi, nguồn] */; made?: string; sold?: number; lastSold?: string;
}
/* HH-5a combo: pack = có tồn riêng (đóng sẵn); items = thành phần (hàng / loại, đơn vị, SL / bộ). Không có cb = hàng thường */
/* HH-5a bản chụp thành phần lúc bán (dòng HĐ): base = đơn vị nhỏ nhất / bộ, le = giá lẻ phần đó */
export interface Kid { pid: string; vid: string; unit: string; q: number; base: number; le: number; name: string; svc?: number }
/* HH-5b người làm của một dòng công: w = 'u:<id>' nhân viên | 'x:<id>' đối tác ngoài; n = tên (hiện / in); pay = trả đối tác / 1 đơn vị (Chủ / Người nhà sửa) */
/* DV-12: tm = phút làm / lần (thiếu = thời gian chuẩn) · v = vốn công / lần Chủ / Người nhà gõ (null = để Chủ chốt sau ở Bổ sung vốn) */
export interface Who { w: string; n: string; pay?: number; tm?: number | null; v?: number | null }
/* DV-12C1 dịch vụ: pm fix định giá sẵn | go gõ giá lúc bán · t phút chuẩn · vm (chỉ Chủ / Người nhà nhận) tg theo thời gian | cd cố định | ng thợ ngoài */
export interface Sv { pm: 'fix' | 'go'; t: number; vm?: 'tg' | 'cd' | 'ng' }
export interface Cb { pack: boolean; items: { pid: string; vid: string; unit: string; q: number; j?: number /* W4: vị trí thật khi nhân viên + Ẩn */ }[]; nk?: number;
  /* SX-1: tên việc · hồi về được (false: không rã) · hiện thành phần (thiếu = hien) · n: nhân viên + Ẩn → máy chủ bỏ items, gửi số bộ làm được */
  job?: 'db' | 'tron' | 'chia' | 'lap'; back?: boolean; show?: 'hien' | 'noi' | 'an'; n?: number;
  rl?: number; rln?: string; rls?: string; rlv?: string; /* RL-1 cỡ ra lẻ: vị trí thành phần nguồn · nhãn cỡ (chai 600g) · nguồn / loại nguồn (máy chủ ghi) */
lit?: number; lu?: 'lít' | 'kg' /* CB-2: công thức làm khi bán · 1 bộ = lit lít / kg (nguồn chai / can sẵn) */;
    mb?: number /* SX-2 mỗi mẻ (đơn vị combo) */; nr?: number /* SX-2 nhân viên + Ẩn: số bộ sẵn (không tính trộn thêm) */ }

/* ghi chú đặc thù khách × hàng. CNT-13 phạm vi: vid = chỉ loại này; at = mọi loại có thuộc tính i = v; không có = mọi loại */
export interface Note { pid: string; vid?: string; at?: { i: number; v: string }; level: 'warn' | 'normal'; text: string; by: string }

export type CustType = 'than' | 'nv' | 'walk'; /* B5: walk = khách mua nhanh (không lưu); thành viên = thân thiết + member */
export interface Customer {
  id: string; name: string; alias?: string /* BDH-1 C4: tên gọi khác / tên cũ (tìm được) */;
  nick?: string; kind?: 'tc'; mst?: string; orgName?: string; orgAddr?: string; /* KHG-1: tên gợi nhớ (chỉ màn hình, không in) · Tổ chức + tên đơn vị / MST / địa chỉ in */
  type: CustType; member: boolean; group: string; phone: string; phoneLabel?: string;
  phones?: { n: string; lb: string; nm?: string }[]; /* Lát D: tối đa 3 số (nhãn + tên người); số 1 = phone */
  pick?: import('./pick').CustPick; /* NL-1 người được lấy hàng */
  adjs?: { no: string; d: string | null; amt: number; why: string; by: string }[]; /* Lát D: 3 phiếu điều chỉnh nợ gần nhất */
  debt: number; limit: number; points: number;
  notes: Note[];
  /* giá cũ theo khách: khoá = mã hàng|loại|đơn vị, mới nhất trước */
  pm?: Record<string, Pm[]>;
  billOpts: Record<'oldDebt' | 'newDebt' | 'curDebt' | 'earn' | 'curPts', boolean>;
  lastPay?: 'cash' | 'ck' | 'card' | 'salary' | 'debt'; /* P13: hình thức lần trước (khách mua nhanh: theo quầy) */
  addrs?: Addr[]; /* bước 7a: địa chỉ giao đã nhớ lưu cùng hồ sơ khách ở máy chủ (DLV-09) */
  debtInv?: number; debtAge?: number; /* máy chủ: số HĐ còn nợ, tuổi HĐ nợ cũ nhất (ngày) — danh sách Thu nợ */
  memo?: string; sup?: string; arch?: boolean; last?: string; /* DT-1: ghi chú chung · NCC liên kết · lưu trữ · ngày mua gần nhất (yyyy-mm-dd) */
  dupOk?: boolean; /* POS "VẪN TẠO": khách khác dùng chung SĐT */
}

/* BGL-1: no số BG · i dòng của BG · p giá báo (đơn vị dòng) · q SL báo · w "BG ĐT Tuấn 9:15" | "BG000012" · n ghi chú (khách nói giá khác)
   exp BG hết hạn (chưa áp; giữ giá báo cần Chủ / Người nhà: keep) · ref khác ĐVT / loại (chỉ tham khảo) */
export interface Bq { no: string; i: number; p: number; q: number; w: string; n?: string; exp?: boolean; keep?: boolean; ref?: boolean }
/* KM-1: k all = tặng cả dòng · n = tặng x cái · vnd = giảm x đ · pct = giảm x % · w lý do · n ghi chú · ap mã duyệt PIN (nhân viên chưa có quyền KM) */
export interface Km { k: 'all' | 'n' | 'vnd' | 'pct'; x: number; w: string; n?: string; ap?: string; by?: string; set?: string; par?: number; gi?: number } /* KM-1 đợt 2: set bộ KM · par key dòng hàng (quà) · gi ưu đãi thứ mấy */
/* KM-1 đợt 2 bộ KM (máy chủ catalog/_km_sets) */
export interface KmSet { id: string; n: string; on: boolean; auto: boolean; from: string; to: string; min: number; per: 'moi' | 'lan'; gifts: { opts: { pid: string; vid: string | null; unit: string; q: number }[] }[]; giam: { k: 'vnd' | 'pct'; x: number } | null; pids: string[] }
export interface Line {
  key: number; pid: string; vid: string | null; unit: string; qty: number;
  gk?: { v?: number; n: string }; /* DV-19 dòng gửi ngoài chưa có giá khách: gõ lúc trả (v gợi ý = vốn, chỉ Chủ / Người nhà) */
  bh?: { m?: string; sn?: string[] }; /* BH-5 model / serial (không bắt buộc) */ bhn?: string; /* BHI-1 ghi chú BH dòng (lưu kèm HĐ, in phiếu BH) */
  soan?: string; /* PS-1 người soạn dòng này (nội bộ) */
  bq?: Bq; /* BGL-1 giá theo báo giá (một dòng, không nạp cả phiếu) */
  bqx?: boolean | 'no'; /* BGL-1 có báo giá ĐT nhưng chưa xác nhận (Esc ở hộp hỏi) · 'no' = đã chọn giá thường / bỏ giá báo, vẫn bấm mở lại được */
  override: number | null; /* giá sửa tay theo ĐƠN VỊ ĐANG CHỌN */
  approved: boolean; note: string;
  np?: string; /* GC-1: ghi chú dòng in lên phiếu nào: b = Bill khách, p = Phiếu soạn, s = Phiếu giao; thiếu = 'p' (như trước) */
  feeMin?: number; wn?: string; /* DV-4 dòng phí trả sửa: mức phải thu (thấp hơn cần PIN) · điều kiện BH riêng của món (in dưới dòng) */
  wty?: string; /* GY-C3: bảo hành riêng dòng này, chỉ bill này ('Không' | 'N tháng' | 'N ngày'); thiếu = theo hàng */
  hhp?: number; /* MHH-1 B2 % hưởng người mua hộ quầy sửa (Chủ / Người nhà); thiếu = theo mức đặt */
  gc?: number; /* LV-2: vốn hàng gõ tay / đơn vị Chủ / Người nhà gõ (máy chủ bỏ qua nếu nhân viên gửi); thiếu = % giá bán */
  appr?: string; /* S1 (bước 7a): mã duyệt PIN dùng một lần cho dòng dưới giá sàn, gửi kèm hoá đơn để máy chủ kiểm */
  cut?: Cut; /* hàng cắt lẻ: đoạn được chọn để cắt */
  di?: number; /* dòng lập từ báo giá/đơn đặt: vị trí dòng trong phiếu */
  oi?: number; dq?: number; /* E1 (bước 7c): giỏ đang sửa phiếu có sẵn — vị trí dòng cũ, SL đã giao (đơn đặt) */
  as?: string | null; /* UOM-09: lượng như quầy gõ (1 xị, 200 g) để hiện / in */
  step?: { q: number; as: string | null }; /* ＋ / − trên dòng lượng nhỏ bước theo lượng ban đầu */
  pk?: boolean; /* POS-5: người bán đã bấm áp giá gói (không tự áp) */
  pka?: string; pkBy?: string; /* POS-5b: mã duyệt PIN (nhân viên chưa có quyền áp giá gói / đơn vị cân) + người duyệt */
  wu?: { unit: string; qty: number }; wm?: number; /* POS-5b dòng đã đổi sang đơn vị cân: đơn vị / SL cũ (Về giá …) · số mét đã cắt (kho trừ theo đây) */
  mp?: boolean; /* POS-3: dòng mốc lượng nhỏ tính theo giá đơn vị chính (giá đơn vị chính × lượng mốc, làm tròn lên 1.000đ) */
  pour?: { size: number }; /* VAR-10 dòng đong lẻ: qty là lít, size = lít mỗi lon */
  req?: { id: number; to: string; exp: number; v: number; old: number | null }; /* P19: giá dòng đang chờ duyệt từ xa (chặn thanh toán, vẫn bán dòng khác) */
  rej?: { v: number; why?: string; who?: string; het?: boolean }; /* P19: bị từ chối / hết hạn → Gửi lại */
  mk?: number; /* HH-5a bộ đóng sẵn: đóng thêm mk bộ từ hàng lẻ khi lập HĐ (POS đã hỏi) */
  rb?: { id: string; n: number }; /* HH-5a hàng lẻ: rã n bộ đóng sẵn id để lấy (POS đã hỏi) */
  mkk?: { id: string; n: number }; /* SX-1 W3 dòng bán kèm: làm thêm n (đơn vị hàng trộn sẵn) hàng trộn sẵn id kèm HĐ (POS đã hỏi) */
  kq?: (number | null)[];
  kc?: Record<number, Cut>; /* SX-1 W4: cách cắt thành phần cắt lẻ (theo vị trí thật trong công thức) */ /* SX-1 Q2 SL từng thành phần / 1 bộ đã sửa trên giỏ (null = theo công thức) */
  cbNo?: string; /* HH-5a đã bấm Không ở câu hỏi đóng / rã với SL này → không hỏi lại */
  ad?: boolean; /* LT-1C3 Công ngoài danh mục (dịch vụ gõ giá; tên ở ghi chú dòng) — thiếu vốn công → Bổ sung vốn */
  who?: Record<string, Who>; /* HH-5b người làm: khoá '' = dòng dịch vụ, mã hàng = công trong combo bán kèm; thiếu = để sau */
  kmEd?: boolean; /* KM-1 đợt 2: người bán đã sửa SL quà → không tự tính lại */
  km?: Km; /* KM-1 khuyến mãi tay trên dòng (giá dòng vẫn là giá bán; tiền gửi máy chủ = sau KM) */
  apv?: number; apvBy?: string; /* T5 · POS-10: mức đơn giá đã duyệt (đơn vị đang chọn) + người duyệt; giữ ≥ mức không hỏi lại, hạ thấp hơn hỏi PIN lại */
}

export interface Bill {
  id: number; lines: Line[]; cust: Customer; group: string | null; held: boolean;
  no: number; label?: string; heldAt?: string; /* P17: số bill cố định trong ngày (B3), nhãn gợi nhớ ("áo xanh"), giờ giữ */
  walkName: string; walkPhone: string;
  given0?: { cash: number; notes: Record<number, number> }; /* PKH-1 tiền khách đã đưa, chưa thối (khách mua thêm) — chưa vào sổ quỹ */
  buyer?: Customer | null; ref?: Customer | null; /* KH-1 người mua hộ · người giới thiệu (mỗi người một vai) */
  payer?: 'cust' | 'buyer'; ptsTo?: 'payer' | 'other'; /* KH-1C2 bên chịu nợ · C3 bên nhận điểm */
  nl?: import('./pick').NlPick; /* NL-1C2 người lấy hàng thay khách */
  bqS?: string[]; bqH?: boolean; /* BGL-1 món đã hỏi báo giá (pid|vid|unit, không hỏi lại) · ẩn dải báo giá của giỏ này */
  po?: string; /* NL-1C4 Số đơn khách (undefined = chưa mở ô) */
  discount: { type: 'vnd' | 'pct'; val: number };
  dap?: { v: number; tok?: string };
  kmOn?: string[]; /* KM-1: bộ không tự áp, người bán bấm "+ KM" ('dòng|bộ') */
  kmx?: string[]; /* KM-1 đợt 2: quà / giảm của bộ đã bỏ ('dòng|bộ|ưu đãi') */ /* KM-1: mức Giảm giá bill đã duyệt (vượt bớt lẻ, nhân viên chưa có quyền KM) + mã duyệt gửi máy chủ */
  delivery: { on: boolean; name: string; phone: string; addr: string; note: string; driver: string; fee: number; feeBy: 'Khách' | 'Cửa hàng'; cod: boolean; xfee?: number | null /* HH-5b trả xe ngoài; thiếu = bằng phí thu khách */; when?: string /* GH-1 lib/when.ts */; drvName?: string /* IN-2 in phiếu giao: tên · SĐT người giao đã chọn */; ud?: { id: string; n: string; v: number; ed?: boolean; tok?: string } /* UD-1 cửa hàng hỗ trợ (fee = phần khách trả) */ };
  udq?: import('./ud').UdQ | null; /* UD-1 mức máy chủ báo cho giỏ hiện tại */
  pmh?: { code: string; v: number }; /* UD-1 đợt 2 phiếu mua hàng dùng ở bill này */
  udPh?: false; /* UD-1 đợt 2: bỏ tick Tặng phiếu */
  usePoints: boolean; note: string; noteOpts: { bill: boolean; pick: boolean; ship?: boolean /* GC-1C3 ghi chú HĐ in phiếu giao */ };
  read: Record<string, boolean>; /* cảnh báo ghi chú khách × hàng đã đọc */
  /* bill lập từ phiếu (POS-06): dep = cọc còn lại có thể trừ (ORD-09); exp = báo giá hết hạn, giá tính lại (POS-07) */
  src?: { no: string; kind: 'quote' | 'order'; batch?: number; dep: number; exp: boolean };
  ret?: Ret; /* P22: bill đổi hàng mang theo hàng khách trả (ngăn kéo cạnh giỏ) */
  sc?: { no: string; items: number[]; scans: Record<string, string>; recv?: import('./sc').Recv /* DV-3C3 */; mien?: { c: string; v: number }[] /* DV-4 phí kiểm tra đã miễn (in trên HĐ) */; left?: string[] /* DV-6 món còn lại tại tiệm */; appr?: string /* DV-4 mã duyệt bớt phí */ }; /* DV-C1 bill trả khách hàng sửa: máy chủ đóng các món cùng HĐ */
  pgo?: import('./ret').Cho; /* DTR-1: phiếu chờ lấy / chờ giao của HĐ gốc + số chưa thu lúc mở đổi (máy chủ tính lại khi lưu) */
  pg?: string; /* GN2-4 Sửa đơn: bill đổi / thêm hàng gắn vào phiếu giao đang Chờ giao (máy chủ cộng / trừ COD trên phiếu cũ) */
  mk?: { kind: 'quote' | 'order'; no?: string }; /* E1 (bước 7c): giỏ đang lập phiếu mới (?new=) hoặc đang sửa phiếu có sẵn (no) */
  /* In soạn trước thanh toán: snap = SL theo hàng|loại|đơn vị lúc in (biết giỏ đổi → in bổ sung), at = giờ in, n = số lần · tmpN = số lần in bill tạm */
  pick?: { snap: Record<string, number>; at: string; n: number; cuts?: Record<string, string> }; tmpN?: number; pkH?: string[] /* PS-1 lịch sử đổi người soạn */; /* cuts: IN-6 cách cắt đã in theo khoá */
  psn?: string; chk?: import('./chk').Chk; /* PSD-1: mã phiếu soạn (quét ở POS) · kết quả đối chiếu soạn */
  sd?: { id: number; user: string; quay: string; msg: string }; /* P20 bill nhận từ đơn soạn: thanh toán xong người soạn thấy "Đã thanh toán HĐ …" */
}

/* P10 hoá đơn đã bán (sổ trong phiên; lưu máy chủ ở bước 7). P21: tiền khách đưa + mệnh giá + tiền thối */
export interface Invoice {
  tam?: string; gui?: string; /* OFF-1 số tạm · giờ gửi lên (bán lúc mất kết nối) */
  no: string; day: number; d?: string /* BHI-1 ngày bán yyyy-mm-dd */; pg?: string /* BHI-1 phiếu giao mới nhất (in lại) */; time: string; cid: string; name: string; group: string; by: string; pay: string; note?: string; ret?: string;
  wnm?: string; wph?: string; /* DT-1: khách lẻ có ghi SĐT (tạo hồ sơ từ SĐT này) */
  cx?: { from: string; to: string; why: string; by: string; ok?: string; at: string }[]; /* HD-DK1 đổi khách sau bán (vết) */
  lines: { pid: string; vid: string | null; unit: string; qty: number; as?: string /* UOM-09 chữ lượng như quầy gõ */; total: number /* sau KM */; km?: Km & { v: number } /* KM-1 */; kids?: Kid[]; note?: string; bh?: { m?: string; sn?: string[]; xd?: number; xs?: number; n?: string /* BHI-1 ghi chú BH */; log?: { by: string; at: string; t: string }[] }; wty?: string /* BH-5 */; np?: string /* GC-1 */; c?: number | null /* POS-2 C4: vốn cả dòng lúc bán (chỉ Chủ / Người nhà; null = chưa có) */ }[];
  roles?: { khach?: string; buyer?: string; ref?: string; payer: 'cust' | 'buyer' }; /* KH-1: in lại ghi đủ vai trò */
  pick?: import('./pick').InvPick; /* NL-1C3 người lấy */
  po?: string; /* NL-1C4 */
  soan?: { who: { n: string; c: number }[]; hist?: string[] }; /* PS-1 người soạn (nội bộ) */
  xf?: number; /* POS-2 C4: phí trả xe ngoài (phiếu giao) */
  given?: { cash: number; notes: Record<number, number>; change: number } | null;
  pays?: Partial<Record<string, number>>; /* IN-8C2: tiền từng cách trả (cash = khách đưa) */ pr?: boolean; /* IN-7C4: đã gửi in bill lần nào chưa */
  /* in lại HĐ đủ dòng như bill gốc: tạm tính, giảm, đổi điểm, phí giao (khách chịu), cọc, trả hàng, bớt lẻ, tổng */
  phs?: { code: string; v: number; st: string; ret?: string }[]; /* UD-1 đợt 3: phiếu mua hàng HĐ này đã phát (v: tiền đã trừ ở HĐ dùng) — trả hàng huỷ / trừ */
  t?: { sub: number; km?: number /* KM-1 */; disc: number; pts: number; fee: number; dep: number; depNo?: string; ret: number; bot: number; total: number; feeOff?: number /* GY-C4 khách tự lấy: phí giao đã bỏ */; ud?: { id: string; n: string; giao: number } /* UD-1 */; pmh?: { code: string; v: number } /* UD-1 đợt 2 */ };
}
/* P22 phiếu trả: rq = SL trả theo dòng HĐ; back = hàng về kho bán / hàng lỗi chờ xử lý; min = ngăn kéo đang thu vào */
export interface Ret {
  hd: string; rq: number[]; reason: string; back: 'kho' | 'loi'; total: number /* đã trừ cut */; min?: boolean;
  giam?: number; /* DTR-2: phần không hoàn vì bill gốc có giảm giá (khách đã trả ít hơn giá dòng) */
  cut?: import('./ud').RetCut; /* UD-1 đợt 3: phiếu / hỗ trợ giao trừ vào tiền hoàn */
  appr?: string; /* bước 7a: mã duyệt khi HĐ quá hạn đổi / trả (máy chủ kiểm) */
  rows: { pid: string; vid: string | null; unit: string; qty: number; refund: number }[];
}
/* P11 phiếu thu / chi ngoài bill */
export interface CashDoc { no: string; kind: 'thu' | 'chi'; cat: string; amt: number; how: string; note: string; by: string; at: string; who?: string }

/* địa chỉ giao nhớ theo khách (DLV-09) */
export interface Addr { addr: string; recv: string; phone: string; fee: number; last: string }

export type Role = 'nv' | 'nha' | 'chu';

/* Hỗ trợ giá v2 (HG-1): khung giá lúc bán — nhom: giá nhóm · bac: bậc thang ≥ min · tay: sửa tay (lp = niêm yết lúc đó) · bg: giá theo báo giá / đơn đặt (no).
   POS gửi t / min / lp; máy chủ kiểm, nhóm g lấy từ HĐ, bg do máy chủ tự ghi. null = chưa rõ khung (hoá đơn cũ) */
export interface Kh { t: 'nhom' | 'bac' | 'tay' | 'bg'; g?: string; min?: number; lp?: number; no?: string }
/* PMM-05 một lần mua: giá / đơn vị, ngày dd/mm (at = ngày đủ năm), SL, vốn lúc bán (chỉ Chủ / Người nhà), số HĐ, nhóm giá HĐ, khung, % giảm cả bill */
export interface Pm { p: number; d: string; q: number; c?: number; at?: string; hd?: string; g?: string; k?: Kh | null; bd?: number; b?: string /* GMH-1 người mua hộ lần đó */; cho?: string; ch?: string /* GMH-1 khoá h|…: mua hộ cho ai */ }

/* HH-7 ảnh hàng: k = mã file máy chủ (catalog/img/<k>?s=200|800), v = khoá loại ('' = ảnh của hàng), u = URL tạm trên máy (bản dữ liệu giả) */
export interface Img { k: string; v: string; u?: string; c?: Fit /* ANH-3 cách căn */ }
/* ANH-3: tâm x, y (0–100 %) · phóng z (1–3) · t = hiện trọn ảnh (nền trắng) */
export interface Fit { x: number; y: number; z: number; t?: 1 }
/* HH-7 hàng đi kèm: một cặp hai chiều; av / bv khoá loại ('' = cả hàng); la = nhãn thấy ở a, lb = nhãn thấy ở b */
export interface Link { id: number; a: string; av: string; b: string; bv: string; la: string; lb: string }
