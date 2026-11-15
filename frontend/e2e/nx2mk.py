"""NX-2 e2e (nx2-real.mjs): tạo file Excel thử (Node không có thư viện xlsx; real.sh đã có openpyxl).
  fill <mẫu.xlsx> <ra.xlsx> <hậu tố>  : điền trang Cơ bản / Loại / Bổ sung của mẫu tải từ máy chủ
  foreign <ra.xlsx> <hậu tố> [n]      : bảng giá "khác mẫu" (2 dòng tên cửa hàng trên tiêu đề, trang thứ 2 Ghi chú)"""
import sys

from openpyxl import Workbook, load_workbook


def fill(src, out, s):
    wb = load_workbook(src)

    def put(sheet, rows, start=4):
        ws = wb[sheet]
        h = [c.value for c in ws[1]]
        for i, r in enumerate(rows):
            for k, v in r.items():
                ws.cell(start + i, h.index(k) + 1).value = v
    put('Cơ bản', [{'Mã SP': 'NXA' + s, 'Tên hàng': 'Băng keo NX2 ' + s, 'Nhóm hàng': 'Sơn', 'Thương hiệu': 'Hãng NX', 'Đơn vị chính': 'cuộn', 'Giá lẻ': 5000, 'Tồn đầu': 40},
                   {'Mã SP': 'NXB' + s, 'Tên hàng': 'Co nối NX2 ' + s, 'Nhóm hàng': 'Điện nước > Ống nhựa', 'Đơn vị chính': 'cái'},
                   {'Mã SP': '_t', 'Tên hàng': 'Tê tạm NX2 ' + s, 'Nhóm hàng': 'Điện nước > Ống nhựa', 'Đơn vị chính': 'cái'}])  # mã tạm: máy cấp mã thật
    put('Loại', [{'Mã SP': 'NXB' + s, 'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '21', 'Giá lẻ': 3000, 'Tồn đầu': 10},
                 {'Mã SP': 'NXB' + s, 'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '27', 'Giá lẻ': 4500},
                 {'Mã SP': 'NXZ' + s, 'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '21', 'Giá lẻ': 1},
                 {'Mã SP': '_t', 'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '21', 'Giá lẻ': 2000},
                 {'Mã SP': '_t', 'Thuộc tính 1': 'Đường kính (Ø)', 'Giá trị 1': '27', 'Giá lẻ': 2500}])
    put('Bổ sung', [{'Mã SP': 'NXA' + s, 'Tên lóng': 'keo nx ' + s, 'Kệ': 'Kệ NX'}], start=3)
    wb.save(out)


def foreign(out, s, n=2):
    wb = Workbook()
    ws = wb.active
    ws.title = 'Bảng giá'
    ws.append(['CỬA HÀNG VẬT TƯ (tên giả)'])
    ws.append(['Bảng giá tháng 10'])
    ws.append(['STT', 'Mã hàng', 'Tên hàng hoá', 'ĐVT', 'Hãng', 'Đơn giá', 'Giá nhập', 'SL tồn', 'Ghi chú'])
    for i in range(int(n)):
        ws.append([i + 1, f'NXF{i}{s}', f'Vật tư NX2 {i} {s}', 'cái', 'Hãng NX', 12000 + i * 1000, 9000, 5, 'hàng về thứ 2'])
    wb.create_sheet('Ghi chú').append(['Giá chưa gồm VAT'])
    wb.save(out)


if __name__ == '__main__':
    {'fill': fill, 'foreign': foreign}[sys.argv[1]](*sys.argv[2:])
