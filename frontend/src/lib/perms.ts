/* QNV ("đồng ý QNV-C1…C5", wireframe quyen-nv.html · t131): quyền Chủ tick cho từng nhân viên — trùng core/perm.PERMS ở máy chủ.
   Tick = làm thẳng không PIN (hoặc được làm việc trước chỉ Chủ / Người nhà). Không quyền nào mở vốn / giá nhập / lãi. */
export const PG = [
  ['ban', 'Bán hàng', [['gia_san', 'Bán dưới giá sàn', 'sửa giá dòng thấp hơn giá sàn (gồm giảm giá)'], ['goi', 'Áp giá gói / đơn vị cân', 'ô "Được áp giá gói" cũ'],
    ['tra_han', 'Đổi / trả quá hạn đổi trả', 'HĐ quá số ngày đổi trả'], ['huy_don', 'Huỷ đơn giao', 'kèm lý do, ghi nhật ký'], ['hoan_thieu', 'Hoàn tiền giao thiếu', ''],
    ['km', 'Tặng / giảm KM', 'KM tay trên dòng · Giảm giá bill vượt bớt lẻ (KM-1)']]],
  ['no', 'Công nợ · tiền', [['no_vuot', 'Ghi nợ vượt hạn mức', 'gồm khách mua nhanh ghi nợ'], ['thu_thieu', 'Thu thiếu khi giao', ''], ['giam_no', 'Giảm / xoá nợ khách', ''],
    ['chi', 'Lập phiếu chi', 'không thấy số dư quỹ'], ['ck_ok', 'Xác nhận tiền chuyển khoản', 'Đã nhận tiền của người giao']]],
  ['kho', 'Kho · hàng hoá', [['hang_moi', 'Tạo hàng mới bán ngay', 'không qua Hàng chờ duyệt · vốn để trống, Chủ điền sau'], ['doan_do', 'Tạo đoạn dở (cộng tồn)', ''],
    ['sx', 'Trộn / chia gói / đóng bộ', 'làm hàng trộn sẵn, gói chia sẵn từ thành phần (không hồi về)'],
    ['xe_tho', 'Sửa xe / nhà xe / thợ', 'sửa, lưu trữ, xoá danh bạ']]],
  ['sc', 'Sửa chữa / BH', [['bg_sc', 'Báo giá sửa chữa · Trả lại đề nghị', 'thấy giá bán linh kiện, không thấy vốn'], ['bot_phi', 'Bớt / miễn phí kiểm tra, BH', ''],
    ['tra_ko_phieu', 'Trả món khi khách không mang phiếu', ''], ['doi_bh', 'Đổi mới bảo hành', ''], ['doi_loai', 'Đổi loại tiếp nhận khác gợi ý', 'sửa ↔ bảo hành']]],
  ['dh', 'Đặt hàng · báo giá', [['coc', 'Chốt thiếu / huỷ đơn còn cọc', 'cọc dư, hoàn cọc']]],
] as const;
export type Perm = (typeof PG)[number][2][number][0];
export const PERMS = PG.flatMap((g) => g[2].map((x) => x[0])) as Perm[];
export const PNAME = Object.fromEntries(PG.flatMap((g) => g[2].map((x) => [x[0], x[1]]))) as Record<Perm, string>;
export const TIN: Perm[] = PG.filter((g) => g[0] === 'ban' || g[0] === 'sc').flatMap((g) => g[2].map((x) => x[0]));
export const LOCK = [['Xem vốn, giá nhập, lãi, báo cáo', 'chỉ Chủ / Người nhà'], ['Nhập / xuất file Excel', 'Chủ; Người nhà cần PIN Chủ'], ['Sổ quỹ, số dư', 'chỉ Chủ / Người nhà'],
  ['Ghi tiền hãng · trả công thợ', 'lộ giá vốn'], ['Điều chỉnh nợ · cấn trừ · chốt đối chiếu · chương trình CK NCC', 'chỉ Chủ'],
  ['Duyệt kiểm kho · huỷ phiếu xuất · gộp hàng · khách bỏ', 'luôn PIN Chủ'], ['Người dùng · sao lưu · xoá dữ liệu · cài đặt cửa hàng', 'chỉ Chủ']] as const;
/* tóm tắt ở bảng Người dùng */
export const permSum = (p: string[]) => (p.length ? `${p.length} quyền · ${p.slice(0, 2).map((k) => PNAME[k as Perm] ?? k).join(', ')}${p.length > 2 ? '…' : ''}` : 'chỉ quyền nhân viên (việc khác cần PIN)');
