/* ?-1 / ?-2 (DUYỆT MÔ TẢ Khai loại gộp + nút ?): nội dung nút ? của từng khối, gom một chỗ. F1 = trợ giúp của khối đang đứng (ui/Keys.tsx). */
export interface Help { t: string; lam: string; vd: string; phim: string; loi: string }
export const HELP = {
  khai: { t: 'Khai loại', lam: 'Khai các loại hàng thật sự có bán. Mỗi giá trị thuộc tính 1 là một nhánh; trong nhánh gõ thuộc tính 2 của riêng nhánh đó. Thuộc tính 3 dùng chung mọi nhánh, hoặc chọn "khai theo nhánh" khi mỗi nhánh có bộ khác nhau. Chỉ sinh đúng tổ hợp đã khai. Gợi ý: chữ đậm = giá trị hàng này đã dùng ở nhánh khác.',
    vd: 'Ống: Ø21 → 1.6 1.8 · Ø27 → Chép từ Ø21 rồi thêm 2.0. Bu lông: Chất liệu "khai theo nhánh" khi M6 · 20 chỉ có Inox, M8 · 30 có cả Thép.',
    phim: 'Enter thêm · ↓ vào gợi ý, ←→ đi giữa gợi ý, Esc đóng gợi ý · Alt+A thêm thuộc tính · Alt+X xổ / thu gọn tất cả nhánh · Chép nhánh… chép cha / con sang nhiều nhánh', loi: 'Bỏ chip của loại còn tồn: bị chặn (Tách ra hàng riêng hoặc ngừng bán). Tối đa 3 thuộc tính. Đang dùng chung mà bỏ một chip con: tự chuyển sang khai theo nhánh.' },
  khung: { t: 'Khung & giá', lam: 'Hàng có thuộc tính kiểu Số: khai dải số của từng nhánh và cách tính giá. Giá sợi = cả dải một giá; Theo số = số × đơn giá rồi làm tròn lên. Mỗi số trong dải là một loại.',
    vd: 'Răng B 20–29 giá sợi 40.000 · Trơn A 31–120 900/số (A52 = 46.800 → 47.000).',
    phim: 'Alt+P dán bảng giá NCC · Alt+G xem trước & áp', loi: 'Dải chồng nhau hoặc bỏ trống số: báo đỏ, khoá nút áp. Giá sửa tay (● riêng) không bị đè trừ khi tick "Áp cả giá riêng". Bỏ số khỏi khung không xoá loại.' },
  list: { t: 'Bảng loại', lam: 'Xem, lọc, sửa nhanh giá từng loại. Chip lọc theo thuộc tính; ô Tìm loại hiểu phi 21, 5 tấn, b52. Ô mờ = theo chung; gõ vào = riêng loại này ●; ↺ = trả về chung.',
    vd: 'Lọc Ø21 → Điền 5 loại: Giá lẻ 41000. Gõ "-" = bỏ qua: đơn vị không dùng, nhóm giá không áp (mua giá lẻ), không bậc, không cảnh báo tối thiểu, chữ để trống.',
    phim: 'Enter xuống loại dưới · Alt+→ / Alt+← mở / đóng chi tiết · Alt+B bỏ lọc · Esc ở ô Tìm loại bỏ lọc', loi: 'Ô vàng = vừa sửa, chưa lưu. Loại chưa có giá lẻ hiện viền đỏ, POS không bán được.' },
  tt: { t: 'Thuộc tính dùng chung', lam: 'Khai một lần, mọi hàng chọn từ đây. Tiền tố / hậu tố quyết định cách hiện tên loại; tên gọi khác của ký hiệu giúp gõ tìm.',
    vd: 'Ø + tên gọi khác "phi, D" → gõ "phi 21" ra Ø21 · hậu tố Tấn, tick cách một khoảng → 5 Tấn.',
    phim: '↑↓ ở ô Tìm mở dòng · sửa tại ô, rời ô là lưu', loi: 'Thuộc tính đang có hàng dùng: không đổi kiểu Chữ / Số được. Đang dùng thì chỉ Lưu trữ, không xoá.' },
  pur: { t: 'Nhập hàng', lam: 'Lập phiếu nhập: chọn NCC (để trống = mua lẻ), thêm hàng, sửa SL / giá / chiết khấu, rồi trả tiền hoặc ghi nợ NCC. Giá gợi ý = giá nhập lần trước của NCC đó.',
    vd: '5*ong 21 = thêm Ống Ø21 SL 5. Đổi NCC: giá đã gõ tay giữ nguyên, dòng chưa sửa lấy giá lần trước của NCC mới.',
    phim: 'NCC → Enter → ô thêm hàng → Enter → SL → Enter → giá → Enter · Ctrl+Enter nhập kho · Ctrl+S lưu tạm', loi: 'Giá vốn lệch hơn 5%: hiện gợi ý giá bán mới để duyệt. NCC khác từng bán rẻ hơn: ghi chú vàng dưới dòng.' },
  pay: { t: 'Trả nợ NCC', lam: 'Trả nợ theo tổng tiền, hoặc tick từng phiếu nhập còn nợ để gạch nợ đúng phiếu. Trả một phần được, không trả quá số còn nợ của phiếu.',
    vd: 'Tick PN000012 (còn 3.000.000) rồi sửa thành 1.000.000 → phiếu chi ghi "Trả nợ NCC theo phiếu: PN000012 1.000.000".',
    phim: 'Space tick phiếu · Tab sang ô tiền · Ctrl+Enter xác nhận', loi: 'Gõ quá số còn nợ của phiếu: tự hạ về đúng số còn nợ.' },
  ghim: { t: 'Bộ ghim', lam: 'Bộ ghim là tab hàng hay bán trên POS. Bật / tắt một chạm, bật nhiều bộ cùng lúc; không bộ nào hiện thì POS ẩn thanh tab. Hàng nhiều loại: ghim tất cả loại (tự thêm loại mới) hoặc chọn từng loại — trên POS mỗi loại đã chọn là một ô, bấm vào giỏ luôn. Chỉ đổi hiển thị, không đổi giá / tồn.',
    vd: 'Ghim Ống PVC: Chọn loại → chip Ø21 → Chọn cả loại đang lọc. Lịch Tết: 20/12 → 10/1 âm lịch: tự hiện từ 20 tháng Chạp tới mùng 10, ngoài lịch tự ẩn.',
    phim: 'Ô thêm: ↑↓ chọn, Enter thêm · hộp chọn loại: Space tick, ↑↓ đi, Enter lưu, Esc đóng · ◀ ▶ đổi thứ tự (hoặc kéo thả)', loi: 'Ngày lịch gõ dạng dd/mm (20/1); gõ sai: viền đỏ, chưa lưu. Mục ngừng bán / lưu trữ / đã xoá / loại đã bỏ không hiện trên POS: bấm Dọn để bỏ.' },
} satisfies Record<string, Help>;
export type HelpId = keyof typeof HELP;
