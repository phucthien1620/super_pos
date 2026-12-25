/* Hệ thống › Nhập / xuất dữ liệu (brd.md IMP-01..12, wireframe he-thong-nhap-xuat.html đã duyệt 2026-10-08).
   4 bước: tải mẫu / xuất cùng mẫu → tải file → kiểm tra (máy chủ chạy thử, chưa ghi gì) → xác nhận (tất cả hoặc không / chỉ dòng đúng); lịch sử lô + hoàn tác.
   I1 (bước 7b): khách / NCC + nợ đầu kỳ, khớp theo SĐT, nợ đầu kỳ vào sổ công nợ bằng phiếu NĐ-…. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileSpreadsheet } from 'lucide-react';
import { SysShell } from './SysShell';
import { useState } from 'react';
import { api, ApiErr, MOCK } from '../lib/api';
import { GR } from '../lib/items';
import { fmt } from '../lib/pricing';
import { usePos } from '../pos/usePos';
import { Modal } from '../ui/Modal';
import { ImportFlow, KIND, msgOf, PEOPLE, type Kind, type Lot } from './ImportFlow';
import { XlExport, type XlCfg } from './XlMenu';

/* IMP-13: mỗi cột trong file một dòng (không gộp bằng dấu ·) */
const COLS_DM: [string, string, string, string][] = [
  ['Mã SP', 'Chữ', 'PVC-BM', 'Khoá để cập nhật. Hàng nhiều loại: các dòng dùng chung Mã SP. Trống = máy tự tạo (chỉ khi thêm mới)'],
  ['Tên hàng *', 'Chữ', 'Ống PVC Bình Minh', 'Cột bắt buộc duy nhất. Lấy ở dòng đầu của Mã SP; các dòng loại sau để trống'],
  ['Nhóm hàng', 'Ô xổ hoặc gõ', 'Điện nước > Ống nhựa > PPR', 'Đường dẫn đầy đủ, tối đa 3 cấp, hàng gắn nhóm cuối. Nhóm chưa có: máy tạo khi nhập (xem ở bước Kiểm tra). Trống = máy gợi ý theo hàng tên giống; không đoán được → Chưa phân nhóm'],
  ['Thương hiệu', 'Chữ', 'Bình Minh', 'Không bắt buộc'],
  ['Dòng hàng', 'Chữ', 'Ống nước PVC', 'Không bắt buộc. Gom các hãng cùng loại hàng để so giá'],
  ['Quy cách', 'Chữ', 'dài 4 m', 'Không bắt buộc'],
  ['Tên lóng', 'Chữ', 'ống bm', 'Không bắt buộc. Tên gọi trong tiệm, gõ tìm được, không in cho khách'],
  ['Thuộc tính 1', 'Ô xổ', 'Đường kính (Ø)', 'Chỉ hàng có loại. Lấy từ thuộc tính dùng chung. Mã loại máy tự tạo'],
  ['Giá trị 1', 'Chữ', '21', 'Giá trị của Thuộc tính 1; giá trị mới tự thêm'],
  ['Thuộc tính 2', 'Ô xổ', 'Độ dày (mm)', 'Như Thuộc tính 1, khi hàng có từ 2 thuộc tính'],
  ['Giá trị 2', 'Chữ', '1.6', 'Giá trị của Thuộc tính 2'],
  ['Thuộc tính 3', 'Ô xổ', '', 'Như Thuộc tính 1, khi hàng có 3 thuộc tính'],
  ['Giá trị 3', 'Chữ', '', 'Giá trị của Thuộc tính 3'],
  ['Mã vạch', 'Chữ', '0893100000001', 'Giữ số 0 đầu (cột đã định dạng Chữ). Không trùng hàng khác'],
  ['Đơn vị chính', 'Chữ', 'cây', 'Đơn vị nhỏ nhất, tồn tính theo đơn vị này. Trống = máy đoán từ tên ("thùng 24 cuộn" → cuộn + thùng 24), không được thì cái'],
  ['ĐV 2', 'Chữ', 'bó', 'Đơn vị phụ. Không bắt buộc'],
  ['Hệ số 2', 'Số', '10', 'Số ĐV gốc trong 1 ĐV 2, lớn hơn 0'],
  ['Giá ĐV 2', 'Tiền', '340.000', 'Trống = tự tính theo hệ số'],
  ['ĐV 3', 'Chữ', 'thùng', 'Như ĐV 2'],
  ['Hệ số 3', 'Số', '100', 'Như Hệ số 2'],
  ['Giá ĐV 3', 'Tiền', '', 'Như Giá ĐV 2'],
  ['Quy đổi riêng', 'Chữ', 'hộp=20', 'Chỉ dòng loại: hệ số riêng của loại (kg=4,8 · hộp=- = không dùng). Trống = theo Hệ số 2 / 3'],
  ['Giá nhóm riêng', 'Chữ', 'Thợ=17000', 'Chỉ dòng loại: giá nhóm riêng · Thợ=- = loại này không áp giá Thợ. Trống = theo % ở cột giá nhóm'],
  ['Nhóm riêng', 'Chữ', 'Công trình', 'Chỉ dòng loại: nhóm giá chỉ loại này có (giá ghi ở Giá nhóm riêng). Trống = không có'],
  ['Bậc thang riêng', 'Chữ', 'Thợ/bó:5:330000', 'Chỉ dòng loại: mỗi bậc Nhóm/ĐV:từ SL:giá hoặc %, VD Lẻ/cây:20:-5%; nhiều bậc cách nhau dấu ;. - = không bậc. Trống = theo bậc chung'],
  ['Tên phụ riêng', 'Chữ', 'mũi 1 ly', 'Chỉ dòng loại: tên phụ riêng của loại. - = để trống. Trống = theo tên phụ của hàng'],
  ['Thông số riêng', 'Chữ', 'PN12.5', 'Chỉ dòng loại: thông số riêng của loại. - = để trống. Trống = theo thông số của hàng'],
  ['Kệ riêng', 'Chữ', 'Kệ B1', 'Chỉ dòng loại: kệ riêng của loại. - = để trống. Trống = theo kệ của hàng'],
  ['ĐV bán', 'Chữ', 'cây', 'Một đơn vị đã khai ở dòng này (ĐV gốc, ĐV 2 hoặc ĐV 3). Trống = ĐV gốc. Gõ sai tên thì báo lỗi'],
  ['ĐV nhập', 'Chữ', 'bó', 'Như ĐV bán'],
  ['Giá lẻ', 'Tiền', '38.000', 'Theo ĐV gốc. Trống = chưa có giá (vẫn bán được, quầy gõ giá)'],
  ['Giá sàn', 'Tiền', '35.000', 'Không bắt buộc. Theo ĐV gốc'],
  ['Giá <tên nhóm giá>', 'Tiền hoặc %', '36.100 hoặc 5%', 'Mỗi nhóm giá một cột. Hàng nhiều loại ghi % giảm. Trống = nhóm đó mua giá lẻ'],
  ['Cách tính vốn', 'Ô xổ', 'BQ', 'BQ (bình quân) hoặc CĐ (cố định). Trống = theo nhóm hàng'],
  ['Vốn', 'Tiền', '26.600', 'Theo ĐV gốc. Chỉ có trong file của Chủ / Người nhà'],
  ['Tồn đầu', 'Số', '64', 'Chỉ dùng cho hàng mới, vào sổ kho bằng phiếu TĐ-…'],
  ['Tồn tối thiểu', 'Số', '20', 'Không bắt buộc. Dưới mức này hàng vào danh sách Cần mua'],
  ['Kệ', 'Chữ', 'Kệ A2', 'Không bắt buộc'],
  ['Bảo hành', 'Chữ', '12 tháng', 'Gõ như ở Hàng hoá: 7 ngày, 6 tháng, Không'],
];
const COLS_TON: [string, string, string, string][] = [
  ['Mã SP *', 'Chữ', 'PVC-BM', 'Hàng đã có, chưa có giao dịch (đã có thì dùng Kiểm kho)'],
  ['Giá trị loại', 'Chữ', '21-1.6', 'Hàng có loại: giá trị theo thứ tự thuộc tính, cách nhau dấu gạch ngang. Hàng một loại: để trống'],
  ['Số lượng *', 'Số', '64', '2,5 hoặc 2.5 đều là hai phẩy năm'],
  ['Đơn vị *', 'Chữ', 'cây', 'Một đơn vị của hàng; máy đổi về ĐV gốc'],
  ['Vốn đầu kỳ *', 'Tiền', '26.600', 'Theo đơn vị ở cột trước'],
  ['Kệ', 'Chữ', 'Kệ A2', 'Không bắt buộc'],
];
/* I1: khớp theo SĐT; nợ đầu kỳ chỉ cho người chưa có giao dịch → phiếu NĐ-… vào sổ công nợ */
const COLS_KH: [string, string, string, string][] = [
  ['Tên khách *', 'Chữ', 'Anh Tùng – thợ điện', 'Tên gọi trong tiệm. Dòng không có SĐT: máy so tên với khách đã có (nghi trùng)'],
  ['SĐT', 'Chữ', '0903 123 412', 'Khoá để cập nhật. Giữ số 0 đầu (cột đã định dạng Chữ). Nhiều số: cách nhau dấu /, máy lấy số đầu'],
  ['Nhóm giá', 'Ô xổ', 'Thợ', 'Lẻ hoặc nhóm giá đã có. Trống = Lẻ'],
  ['Loại khách', 'Ô xổ', 'Thân thiết', 'Thân thiết (hoặc để trống). File cũ ghi "Mua nhanh" vẫn nhận, thành thân thiết'],
  ['Địa chỉ', 'Chữ', '12 Lê Lợi, P.3', 'Địa chỉ giao mặc định. Không bắt buộc'],
  ['Hạn mức nợ', 'Tiền', '10.000.000', 'Trống = 0 (không cho ghi nợ)'],
  ['Nợ đầu kỳ', 'Tiền', '3.800.000', 'Khách còn nợ tiệm tới ngày bắt đầu dùng. Chỉ khách chưa có giao dịch; vào sổ công nợ bằng phiếu NĐ-…'],
  ['Điểm đầu kỳ', 'Số', '340', 'Không bắt buộc. Có điểm thì khách thành thành viên'],
  ['Ghi chú', 'Chữ', 'Chủ thầu, hay lấy ống BM', 'Không bắt buộc. Không in cho khách'],
  ['Tên gợi nhớ', 'Chữ', 'Tùng xe ben', 'KHG-1. Tối đa 40 ký tự. Chỉ tiệm thấy, tìm được, không in / không gửi khách'],
  ['Cá nhân / Tổ chức', 'Ô xổ', 'Tổ chức', 'Trống = Cá nhân'],
  ['MST', 'Chữ', '0312345678', 'Khách tổ chức. Không bắt buộc; có thì in trên bill'],
  ['Tên đơn vị', 'Chữ', 'CÔNG TY TNHH XÂY DỰNG HOÀ PHÁT', 'Khách tổ chức: tên in trên bill / báo giá / phiếu giao'],
  ['Địa chỉ đơn vị', 'Chữ', '45 Lê Văn Lương, Q.7', 'Khách tổ chức: địa chỉ in trên bill'],
];
const COLS_NCC: [string, string, string, string][] = [
  ['Tên NCC *', 'Chữ', 'Hoa Sen NPP', 'Tên gọi trong tiệm'],
  ['SĐT', 'Chữ', '0283 812 345', 'Khoá để cập nhật. Giữ số 0 đầu'],
  ['Mã số thuế', 'Chữ', '0301234567', 'Không bắt buộc'],
  ['Địa chỉ', 'Chữ', 'KCN Sóng Thần, Dĩ An', 'Không bắt buộc'],
  ['Người liên hệ', 'Chữ', 'Chị Mai', 'Không bắt buộc'],
  ['Chiết khấu mặc định', '%', '3', 'Tự áp khi lập phiếu nhập từ NCC này (PUR-23). Không bắt buộc'],
  ['Nợ phải trả đầu kỳ', 'Tiền', '12.500.000', 'Tiệm còn nợ NCC tới ngày bắt đầu dùng. Chỉ NCC chưa có phiếu nhập; phiếu NĐ-…'],
];
const at = (s: string | null) => (s ? new Date(s).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

const COLS_TT: [string, string, string, string][] = [
  ['Thuộc tính *', 'Chữ', 'Đường kính (Ø)', 'Mỗi giá trị một dòng, lặp lại tên thuộc tính. Chưa có thì máy tạo'],
  ['Tiền tố', 'Chữ', 'Ø', 'Ký hiệu đứng trước giá trị trong tên loại. Trống = giữ nguyên'],
  ['Hậu tố', 'Chữ', 'Tấn', 'Ký hiệu đứng sau giá trị (mm, Tấn). Trống = giữ nguyên · "-" = bỏ'], ['Hậu tố cách khoảng', 'Có / Không', 'Có', 'Có = 5 Tấn · Không = 4mm'],
  ['Tên gọi khác ký hiệu', 'Chữ', 'phi, D', 'Gõ tìm được (phi 21 = Ø21; 5t = 5 Tấn). "-" = bỏ'], ['Kiểu', 'Chữ / Số', 'Chữ', 'Số: không khai từng giá trị (dải ở Khung & giá). Thuộc tính đang dùng không đổi kiểu'],
  ['Giá trị', 'Chữ', '21', 'Giá trị chưa có thì máy thêm. Không xoá giá trị qua file (xoá ở màn Thuộc tính)'],
  ['Mã giá trị (SKU)', 'Chữ', 'IN', 'Chữ / số không dấu ≤ 8 ký tự; trùng mã với giá trị khác cùng thuộc tính thì báo lỗi'],
  ['Tên gọi khác', 'Chữ', 'DN15', 'Gõ tìm được. "-" = bỏ'], ['Lưu trữ', 'Có / Không', 'Có', 'Có = ẩn khi chọn cho hàng mới. Trống = giữ nguyên'],
];
const COLS_NHOM: [string, string, string, string][] = [
  ['Đường dẫn nhóm *', 'Chữ', 'Điện nước > Ống nhựa > PPR', 'Tối đa 3 cấp. Chưa có thì máy tạo. Đổi tên: sửa chữ cuối, giữ Mã nhóm'],
  ['Mã nhóm', 'Chữ', 'dn-ong', 'Máy cấp, khoá để sửa. Nhóm mới: để trống. Đổi nhóm cha làm ở màn Nhóm hàng'],
  ['Cách tính vốn', 'BQ / CĐ', 'BQ', 'Trống = giữ nguyên · "-" = theo nhóm cha'], ['Bảo hành', 'Chữ', '12', '12 (tháng), 7n (ngày), 1 năm, Không · "-" = theo nhóm cha'],
  ['Bộ mẫu hàng mới', 'Chữ', 'Cỡ ren: Bu lông thông dụng', 'Bộ giá trị gợi ý khi thêm hàng vào nhóm · "-" = bỏ'], ['Số hàng (chỉ xem)', 'Số', '12', 'Máy không đọc cột này'],
];

/* HT-2 C8: #/nhap-xuat = Nhập Excel (mỗi loại một dòng, hướng dẫn gập) · #/xuat-excel = Xuất Excel (một chỗ) */
export function ImportPage({ xuat = false }: { xuat?: boolean }) {
  const pos = usePos(), qc = useQueryClient();
  const [step, setStep] = useState(1), [undo, setUndo] = useState<Lot | null>(null), [xl, setXl] = useState<XlCfg | null>(null), [fkey, setFkey] = useState(0);
  const [mapSt, setMapSt] = useState<'need' | 'skip' | null>(null);  // NX-2: file khác mẫu → có bước Ghép cột; đúng mẫu → "không cần"
  const mgr = pos.role !== 'nv';
  const lots = useQuery({ queryKey: ['lots'], queryFn: () => api.get<Lot[]>('imports'), enabled: !MOCK && mgr });
  const dl = (p: string, n: string) => api.download(p, n).then((f) => pos.toast('Đã tải ' + f)).catch((e) => pos.toast(msgOf(e)));
  /* Excel từng danh mục (T-1): xuất qua hộp Xuất (quyền C: Người nhà cần PIN Chủ), không còn tải thẳng */
  const XN: Record<Kind, string> = { dm: 'Xuất danh mục hiện tại', ton: 'Xuất tồn hiện tại', kh: 'Xuất khách hiện tại', ncc: 'Xuất NCC hiện tại', tt: 'Xuất thuộc tính hiện tại', nhom: 'Xuất nhóm hiện tại' };
  const card = (k: Kind, d: string) => (
    <tr className="border-b border-line align-top" data-testid={'card-' + k}>
      <td className="py-1.5 pr-2 min-w-0"><b className="text-[13px]">{KIND[k]}</b><span className="block text-[11.5px] text-muted">{d}</span></td>
      <td className="py-1.5"><span className="flex gap-1 flex-wrap justify-end">{xuat
        ? <button className="btn max-sm:min-h-11" id={'x-' + k} data-k={k === 'dm' ? 'x' : undefined} onClick={() => setXl({ kind: k, title: KIND[k], unit: 'dòng', all: -1 })}><FileSpreadsheet />{XN[k]}</button>
        : <><button className="btn pri max-sm:min-h-11" id={'t-' + k} data-k={k === 'dm' ? 't' : undefined} onClick={() => dl('imports/template/' + k, 'mau.xlsx')}><Download />Mẫu .xlsx</button>
          <button className="btn max-sm:min-h-11" onClick={() => dl(`imports/template/${k}?fmt=csv`, 'mau.csv')}>Mẫu .csv</button></>}</span></td>
    </tr>
  );
  const guide = (cs: [string, string, string, string][]) => (
    <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse"><thead><tr className="bg-surface-2 text-left">{['Cột', 'Kiểu', 'Ví dụ', 'Ghi chú'].map((h) => <th key={h} className="border border-line px-2 py-1">{h}</th>)}</tr></thead>
      <tbody>{cs.flatMap((r) => (r[0].startsWith('Giá <') && GR().length ? GR().map((g) => ['Giá ' + g, r[1], r[2], r[3]]) : [r])).map((r) => <tr key={r[0]}>{r.map((x, i) => <td key={i} className={`border border-line px-2 py-1 ${i ? '' : 'font-semibold whitespace-nowrap'}`}>{x}</td>)}</tr>)}</tbody></table></div>
  );
  const stepBtn = (n: number, t: string) => (
    <button key={n} role="tab" id={'st-' + n} aria-selected={step === n} disabled={n === 3 ? mapSt !== 'need' || step < 3 : n >= 4 && step < 4} onClick={() => setStep(n)}
      className={`text-left rounded-lg px-3 py-1.5 min-h-12 border-2 cursor-pointer disabled:cursor-not-allowed disabled:border-dashed disabled:text-muted ${step === n ? 'border-primary bg-surface-2 font-semibold' : step > n ? 'border-text' : 'border-line'}`}>
      <b className="block text-[11.5px]">Bước {n}{step > n && ' ✓'}</b>{t}</button>);

  return (
    <SysShell title={xuat ? 'Xuất Excel' : 'Nhập Excel'}>
      <div className="flex-1 min-h-0 overflow-auto">
        <div className="max-w-[1280px] mx-auto p-3 flex flex-col gap-2">
          {MOCK ? <div className="border-2 border-line rounded-lg p-3">Bản dữ liệu giả: nhập / xuất Excel cần máy chủ (chạy bản thật).</div>
            : !mgr ? <div className="border-2 border-line rounded-lg p-3" data-testid="noperm"><b>Không có quyền.</b> Nhập / xuất dữ liệu chỉ dành cho Chủ và Người nhà (file có giá vốn).</div>
            : xuat ? <>
              <h1 className="text-[16px] font-bold m-0">Xuất Excel</h1>
              <p className="m-0 text-[12.5px] text-muted" data-testid="xx-desc">Xuất ra cùng mẫu với file nhập (sửa hàng loạt rồi nhập lại ở Nhập Excel). Người nhà xuất file cần PIN Chủ; mỗi lần xuất ghi nhật ký. Trên từng màn danh mục có nút Excel ▾ (Alt+X) để xuất đang lọc / đã chọn.</p>
              <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse" data-testid="xx-t"><tbody>
                {card('dm', 'Nhóm, hàng, loại, đơn vị, giá, vốn, tồn (kèm trang Thuộc tính).')}{card('ton', 'Tồn hiện tại theo hàng / loại.')}{card('kh', 'Khách hàng, nhóm giá, hạn mức, nợ.')}
                {card('ncc', 'Nhà cung cấp, MST, chiết khấu, nợ.')}{card('tt', 'Thuộc tính dùng chung.')}{card('nhom', 'Cây nhóm hàng.')}
                <tr className="align-top" data-testid="card-pn"><td className="py-1.5 pr-2"><b className="text-[13px]">Phiếu nhập · Đơn mua NCC</b><span className="block text-[11.5px] text-muted">Ở Mua hàng › Phiếu nhập / Đơn mua NCC, nút Excel ▾.</span></td>
                  <td className="py-1.5 text-right"><a className="btn max-sm:min-h-11" href="#/mua-hang">Mở Mua hàng →</a></td></tr></tbody></table></div>
            </> : <>
              <h1 className="text-[16px] font-bold m-0">Nhập Excel</h1>
              <div className="grid grid-cols-5 max-md:grid-cols-3 max-sm:grid-cols-2 gap-1.5" role="tablist" aria-label="Các bước">{[[1, 'Chọn loại · tải mẫu'], [2, 'Tải file lên'], [3, mapSt === 'skip' ? 'Ghép cột · không cần' : 'Ghép cột'], [4, 'Kiểm tra'], [5, 'Xác nhận']].map(([n, t]) => stepBtn(n as number, t as string))}</div>

              {step === 1 && <>
                <p className="m-0 text-[12.5px]" data-testid="xl-here"><b>Nhanh hơn:</b> mỗi màn danh mục có nút <b>Excel ▾</b> (Alt+X) để xuất tất cả / đang lọc / đã chọn và nhập ngay tại chỗ. Người nhà xuất file cần <b>PIN Chủ</b>; mỗi lần xuất ghi nhật ký.</p>
                <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse" data-testid="nx-t"><tbody>
                  {card('dm', 'Nhóm, hàng, loại, đơn vị quy đổi, giá lẻ + giá nhóm, vốn, tồn đầu cho hàng mới. File có trang tính Thuộc tính: xuất → xoá sạch → nhập lại không mất thuộc tính. Xuất ra cùng mẫu để sửa hàng loạt rồi nhập lại.')}
                  {card('ton', 'Tồn đầu kỳ cho hàng đã có nhưng chưa có giao dịch. Vào sổ kho bằng phiếu TĐ-… kèm vốn đầu kỳ, không ghi đè tồn.')}
                  {card('kh', 'Khách hàng, nhóm giá, địa chỉ, hạn mức + nợ đầu kỳ (khách còn nợ tiệm). Khớp khách theo SĐT. Nợ vào sổ công nợ bằng phiếu NĐ-…, chỉ cho khách chưa có giao dịch.')}
                  {card('ncc', 'Nhà cung cấp, MST, chiết khấu mặc định + nợ phải trả đầu kỳ (tiệm còn nợ NCC). Khớp theo SĐT; chỉ NCC chưa có phiếu nhập.')}
                  {card('tt', 'Thuộc tính dùng chung: mỗi giá trị một dòng (tiền tố, mã trong SKU, tên gọi khác). Chỉ thêm + sửa, không xoá qua file.')}
                  {card('nhom', 'Cây nhóm hàng 3 cấp + cách tính vốn, bảo hành, bộ mẫu hàng mới. Chỉ thêm + sửa (đổi tên theo Mã nhóm), không xoá, không đổi nhóm cha qua file.')}
                </tbody></table></div>
                <p className="text-[12.5px] m-0" data-testid="min-file"><b>Chép từ sổ tay?</b> File danh mục tối thiểu chỉ cần cột <b>Tên hàng</b> (thêm Giá lẻ, Tồn đầu nếu có). Nhóm, đơn vị, thương hiệu, hàng nhiều loại: máy gợi ý ở bước Kiểm tra, anh/chị duyệt từng gợi ý.</p>
                <details data-testid="nx-guide"><summary className="font-semibold cursor-pointer min-h-11 flex items-center">Hướng dẫn điền file (số tiền, số lượng, 3 trang danh mục, file không theo mẫu, cột từng mẫu)…</summary>
                <ul className="text-[12.5px] text-muted pl-5 my-1 space-y-0.5">
                  <li>File mẫu có sheet <b>Hướng dẫn</b>, sheet <b>Danh sách</b> cho ô xổ (nhóm, thuộc tính, cách tính vốn); dòng 2 là ví dụ (dòng bắt đầu bằng # được bỏ qua). File Danh mục hàng có thêm sheet <b>Thuộc tính</b>.</li>
                  <li><b>Số tiền</b>: 38.000 · 38,000 · 38000 đều là 38.000đ. <b>Số lượng, hệ số</b>: 2,5 hoặc 2.5 đều là hai phẩy năm.</li>
                  <li>Chế độ <b>Thêm + cập nhật</b>: ô để trống = giữ nguyên giá trị cũ. Không xoá được hàng bằng file (ngừng bán ở Hàng hoá).</li>
                  <li>Không dùng ô gộp, công thức. Mẫu có số phiên bản; file mẫu cũ sẽ bị báo.</li>
                  <li data-testid="nx2-pages"><b>File Danh mục hàng chia 3 trang</b>: <b>Cơ bản</b> (mỗi hàng một dòng: mã, tên, nhóm, thương hiệu, đơn vị chính, giá lẻ, vốn, tồn đầu, mã vạch; điền mỗi trang này là bán được) · <b>Loại</b> (hàng nhiều loại, mỗi loại một dòng) · <b>Bổ sung</b> (thông tin thêm). Loại / Bổ sung nối với Cơ bản bằng Mã SP; hàng mới chưa có mã thì gõ <b>mã tạm bắt đầu bằng _</b> (VD _1) ở cả các trang, máy cấp mã thật khi nhập. Cột "chỉ xem" bị khoá; cuộn ngang vẫn thấy mã + tên. File mẫu cũ một trang vẫn nhập được.</li>
                  <li><b>File không theo mẫu</b> (bảng giá cũ, file xuất từ phần mềm khác): máy chuyển sang bước <b>Ghép cột</b>, đoán sẵn cột và nhớ cách ghép cho lần sau.</li>
                </ul>
                <p className="text-[12.5px] text-muted" data-testid="guide-cap">Mỗi dòng dưới đây là <b>một cột riêng</b> trong file. Cột không bắt buộc thì <b>để trống ô</b>, không gõ dấu ngăn cách.</p>
                <details open><summary className="font-semibold cursor-pointer min-h-8">Cột mẫu Danh mục hàng (* bắt buộc) · 3 trang: Cơ bản / Loại / Bổ sung</summary>{guide(COLS_DM)}</details>
                <details><summary className="font-semibold cursor-pointer min-h-8">Cột mẫu Tồn đầu kỳ</summary>{guide(COLS_TON)}</details>
                <details><summary className="font-semibold cursor-pointer min-h-8">Cột mẫu Khách hàng + nợ đầu kỳ</summary>{guide(COLS_KH)}</details>
                <details><summary className="font-semibold cursor-pointer min-h-8">Cột mẫu Nhà cung cấp + nợ đầu kỳ</summary>{guide(COLS_NCC)}</details>
                <details><summary className="font-semibold cursor-pointer min-h-8">Cột mẫu Thuộc tính dùng chung (cũng là sheet Thuộc tính của file danh mục)</summary>{guide(COLS_TT)}</details>
                <details><summary className="font-semibold cursor-pointer min-h-8">Cột mẫu Nhóm hàng</summary>{guide(COLS_NHOM)}</details>
                </details>
                <div className="flex justify-end"><button className="btn pri" id="go2" onClick={() => setStep(2)}>Tiếp: tải file lên →</button></div>
              </>}

              {<ImportFlow key={fkey} kinds={['dm', 'ton', 'kh', 'ncc', 'tt', 'nhom']} step={step} setStep={setStep} onMap={setMapSt} onLot={() => lots.refetch()} />}

              <h2 className="text-[15px] font-bold mt-4 mb-0 border-b border-line pb-1">Lịch sử lô nhập</h2>
              {lots.isPending ? <div className="h-16 rounded-lg bg-surface-2 animate-pulse" /> : lots.isError ? <p className="text-danger">{msgOf(lots.error)}</p>
                : !lots.data?.length ? <p className="text-muted m-0">Chưa có lô nhập nào.</p> : (
                  <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse" data-testid="hist">
                    <thead><tr className="bg-surface-2 text-left">{['Lô', 'Loại', 'Người', 'Lúc', 'File gốc', 'Kết quả', ''].map((h) => <th key={h} className="border border-line px-2 py-1">{h}</th>)}</tr></thead>
                    <tbody>{lots.data.map((l) => (
                      <tr key={l.id}><td className="border border-line px-2 py-1 font-bold">{l.no}</td><td className="border border-line px-2 py-1">{KIND[l.kind]}</td><td className="border border-line px-2 py-1">{l.by}</td>
                        <td className="border border-line px-2 py-1 whitespace-nowrap">{at(l.at)}</td>
                        <td className="border border-line px-2 py-1"><button className="btn sm" onClick={() => dl(`imports/${l.id}/file`, l.file)}>{l.file}</button></td>
                        <td className="border border-line px-2 py-1">{fmt(l.counts?.new ?? 0)} {l.kind === 'ton' ? 'dòng tồn đầu' : 'mới'} · {fmt(l.counts?.upd ?? 0)} cập nhật{l.doc && ` · ${l.doc}`}{!!l.ncats && ` · ${l.ncats} nhóm mới`}</td>
                        <td className="border border-line px-2 py-1">{l.st === 'undone' ? <span className="chip border-dashed">Đã hoàn tác · {l.undone_by} · {at(l.undone_at)}</span>
                          : l.kind === 'tt' || l.kind === 'nhom' ? <span className="text-[11.5px] text-muted">chưa hoàn tác được</span>
                          : <button className="btn sm" id={'u-' + l.no} onClick={() => setUndo(l)}>Hoàn tác lô</button>}</td></tr>))}</tbody></table></div>)}
            </>}
        </div>
      </div>
      {undo && <UndoModal lot={undo} onClose={() => setUndo(null)} onDone={(m) => { setUndo(null); pos.toast(m); lots.refetch(); qc.invalidateQueries({ queryKey: ['catalog'] }); setFkey((n) => n + 1); }} />}
      {xl && <XlExport cfg={xl} sc="all" onClose={() => setXl(null)} />}
    </SysShell>
  );
}

/* IMP-08: hỏi trước, nói rõ sẽ làm gì; máy chủ chặn khi đã có giao dịch / đã sửa sau lô */
function UndoModal({ lot, onClose, onDone }: { lot: Lot; onClose: () => void; onDone: (m: string) => void }) {
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await api.post(`imports/${lot.id}/undo`); onDone('Đã hoàn tác lô ' + lot.no); } catch (e) { setErr(e instanceof ApiErr ? e.message : String(e)); } finally { setBusy(false); }
  };
  return (
    <Modal fit size="sm" title={'Hoàn tác lô ' + lot.no} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="u-ok" disabled={busy || !!err} onClick={go}>Hoàn tác lô {lot.no}</button></>}>
      <div data-testid="undo">
        <p className="mt-0">{lot.file} · {fmt(lot.counts?.new ?? 0)} mới · {fmt(lot.counts?.upd ?? 0)} cập nhật</p>
        <ul className="pl-5">{lot.kind === 'ton' ? <li>Ghi phiếu đảo cho phiếu tồn đầu (sổ kho không xoá dòng)</li> : PEOPLE(lot.kind)
          ? <><li>{lot.kind === 'kh' ? 'Khách' : 'NCC'} mới trong lô: chuyển vào lưu trữ</li><li>Thông tin được cập nhật: trả lại giá trị trước lô</li><li>Phiếu nợ đầu kỳ NĐ-…: ghi phiếu đảo (sổ công nợ không xoá dòng)</li></>
          : <><li>Hàng mới trong lô: chuyển vào lưu trữ, không còn ở POS</li><li>Hàng được cập nhật: trả lại giá trị trước lô</li><li>Tồn đầu của hàng mới: ghi phiếu đảo</li>
            {!!lot.ncats && <li>Nhóm mới tạo trong lô ({lot.ncats}): xoá nếu chưa có hàng khác</li>}</>}</ul>
        <p className="text-[12px] text-muted">Chỉ làm được khi chưa có giao dịch (bán, nhập, điều chỉnh) dùng tới hàng trong lô và chưa ai sửa tay hàng đó sau lô. Ghi nhật ký.</p>
        {err && <div className="border-2 border-danger rounded-lg p-2" role="alert" id="u-err">{err}</div>}
      </div>
    </Modal>
  );
}
