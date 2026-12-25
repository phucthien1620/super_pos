/* HT-2: danh sách mục Hệ thống (không import gì: dùng chung khung Hệ thống + Ctrl+K, tránh vòng import). kw: từ khoá không dấu cho ô lọc */
export type It = { k: string; t: string; to: string; kw: string; nv?: boolean };
export const SYS_GR: [string, It[]][] = [
  ['Cửa hàng', [{ k: 'shop', t: 'Thông tin cửa hàng', to: '#/cai-dat?m=shop', kw: 'ten dia chi sdt so dien thoai dong cuoi phieu' },
    { k: 'pay', t: 'Thanh toán (tài khoản QR)', to: '#/cai-dat?m=pay', kw: 'tai khoan qr ngan hang chuyen khoan' },
    { k: 'rule', t: 'Quy định bán hàng', to: '#/cai-dat?m=rule', kw: 'bot so le hoa hong von go tay cach tinh von chip hang ma chu gia von doi tra han luu nhap' }]],
  ['Khuyến mãi', [{ k: 'ud', t: 'Ưu đãi theo đơn', to: '#/cai-dat?m=ud', kw: 'uu dai ho tro giao mien phi van chuyen phieu mua hang voucher khuyen mai lai' }]],
  ['In ấn', [{ k: 'prn', t: 'Máy in', to: '#/cai-dat?m=prn', kw: 'may in agent k80 a4 tem' },
    { k: 'look', t: 'Giao diện phiếu', to: '#/cai-dat?m=look', kw: 'logo phong chu co chu font' },
    { k: 'mau', t: 'Mẫu phiếu', to: '#/mau-in', kw: 'mau in bill phieu kho hien thi' }]],
  ['Sửa chữa / BH', [{ k: 'svc', t: 'Quy định BH & phí', to: '#/cai-dat?m=svc', kw: 'bao hanh phi kiem tra sua chua', nv: true },
    { k: 'hold', t: 'Giữ hàng & hỏi hãng', to: '#/cai-dat?m=hold', kw: 'giu hang nhac lay thong bao cuoi khach bo hoi hang han kiem tra', nv: true },
    { k: 'anh', t: 'Ảnh sửa chữa', to: '#/cai-dat?m=anh', kw: 'anh tu xoa dung luong' }]],
  ['Dữ liệu', [{ k: 'off', t: 'Bán khi mất kết nối', to: '#/cai-dat?m=off', kw: 'mat mang offline mat ket noi may chu tat ma mat ket noi go may' }, { k: 'du', t: 'Sao lưu & khôi phục', to: '#/du-lieu', kw: 'sao luu khoi phuc backup xoa lam lai' },
    { k: 'nx', t: 'Nhập Excel', to: '#/nhap-xuat', kw: 'excel nhap mau csv lo hoan tac' },
    { k: 'xx', t: 'Xuất Excel', to: '#/xuat-excel', kw: 'excel xuat danh muc khach ncc ton' }]],
];
