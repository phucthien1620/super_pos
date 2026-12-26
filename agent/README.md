# Print Agent (máy chính · Windows)

Chương trình nhỏ chạy trên **máy chính** (máy cắm máy in bill ZY307 và máy in tem). Mọi máy trong tiệm bấm **In**, máy chủ xếp lệnh, Agent lấy lệnh và in ra máy in.
Agent tự hỏi máy chủ khoảng mỗi giây, nên **không cần mở cổng** trên máy chính.

> **Tiệm dùng bộ cài Windows (`SuperPOS-Setup-….exe`, WIN-1):** không cần làm các bước dưới đây.
> - Chạy bộ cài, chọn **"Máy chủ + Print Agent"** (máy chủ cắm máy in) hoặc **"Chỉ Print Agent"** (máy quầy cắm máy in: dán địa chỉ máy chủ + khoá).
> - Bộ cài kèm sẵn Python + Chromium, tự chạy Agent mỗi khi đăng nhập Windows. Cài đặt + nhật ký ở `C:\ProgramData\SuperPOS\agent\`.
> - Đổi máy chủ / khoá: menu Start › Quản lý Super POS › Print Agent trên máy này.

## Cài một lần
1. Cài **Python 3.12** từ python.org. Khi cài, tích **Add python.exe to PATH**.
2. Chép thư mục `agent` này vào máy chính, ví dụ `C:\SuperPOS\agent`.
3. Bấm đúp `cai-dat.bat`. Bước này tải thư viện và Chromium (~150 MB), chờ tới khi báo "Da cai xong".
4. Trên **máy chủ**, Chủ tạo khoá cho Agent (khoá chỉ hiện một lần; tạo lại thì khoá cũ hết hiệu lực):
   `docker compose exec backend python manage.py agentkey`
5. Trên máy chính, mở **Command Prompt** và đặt 2 biến. Khoá không ghi vào file nào.
   ```
   setx SPOS_SERVER https://<địa chỉ máy chủ, VD 192.168.1.10>
   setx SPOS_AGENT_KEY <khoá vừa tạo>
   ```
   Nếu Windows báo chứng chỉ không tin cậy, chép chứng chỉ gốc của Caddy (`root.crt`) vào máy rồi đặt thêm `setx SPOS_CA C:\SuperPOS\root.crt`.
6. Tự chạy khi mở máy: nhấn `Win+R`, gõ `shell:startup`, rồi tạo lối tắt tới `chay-agent.bat` trong thư mục vừa mở.
7. Bấm đúp `chay-agent.bat`. Nhật ký ghi ở `agent.log`.

## Chọn máy in
Chủ hoặc Người nhà vào **Hệ thống › Mẫu in › Máy in** (trên bất kỳ máy nào):
- khung trên cùng phải ghi "● Print Agent đang chạy trên máy chính <tên máy>";
- mỗi loại (Bill K80 / Chứng từ / Tem) chọn một máy in trong danh sách (Agent đọc từ Windows, cập nhật mỗi 30 giây), rồi bấm **In thử**;
- bảng "20 lệnh in gần nhất" cho biết lệnh nào lỗi, sửa máy in xong bấm **In lại**.

Loại nào chưa chọn ở màn này thì Agent dùng biến môi trường trên máy chính (tên đúng như trong Windows › Printers), nếu có đặt:
```
setx SPOS_PRINTER_K80 "ZY307"
setx SPOS_PRINTER_TEM "Xprinter XP-350B"
setx SPOS_PRINTER_A4 "Canon LBP2900"
```
Các loại máy in:
- **Bill K80:** ZY307. Agent gửi thẳng lệnh ESC/POS, tự cắt giấy.
- **Chứng từ A5 / A4:** máy in giấy, nếu tiệm có.
- **Tem:** Xprinter / KPOS. Trong driver Windows của máy in tem, đặt **khổ giấy đúng khổ tem** (35×22, 72×22, 50×30 hoặc 60×40 mm).

## Thử in tại tiệm (chưa thử được với máy thật khi làm bước 8)
1. Bill K80: bán thử 1 hoá đơn có tiếng Việt dài (VD "Ống nhựa PVC Bình Minh Ø21 dày 1.6"). Kiểm: đủ dấu, không tràn mép, tự cắt giấy, không thừa giấy trắng.
2. In lại hoá đơn đó: có dòng "BẢN IN LẠI lần 2".
3. Rút cáp ZY307 rồi in: máy quầy báo lỗi kèm nút In lại. Cắm lại rồi bấm In lại.
4. Tắt `chay-agent.bat` rồi in: sau 1 phút máy quầy báo "Máy in chính chưa nhận lệnh".
5. In tem SP 35×22 và tem kệ 50×30: mã vạch quét được bằng máy quét ở quầy, chữ không bị cắt.
6. Phiếu A4 (báo giá dài): sang trang đúng, chữ không bị nhỏ đi.

## In khi mất máy chủ (OFF-1 Đợt 3)

Agent mở thêm cổng `127.0.0.1:17180` (chỉ nghe trên chính máy này). Trang POS trên **chính máy cắm máy in** gửi lệnh thẳng tới đây khi máy chủ tắt.

1. Chép `spos_agent.py` mới, đóng cửa sổ `chay-agent.bat` rồi mở lại. Cửa sổ ghi `In khi mat may chu: cong 127.0.0.1:17180`.
2. Trên máy đó mở Hệ thống › Bán khi mất kết nối › **Máy in trên máy này** › Ghép. Máy hiện hộp thông báo "Mã ghép đôi: 123 456" (nổi trên cùng; cửa sổ đen của `chay-agent.bat` không hiện chữ vì nhật ký ghi vào `agent.log`): gõ 6 số vào trang. Chrome hỏi "truy cập thiết bị trong mạng" thì bấm Cho phép.
3. Bấm In thử. Tên máy in theo loại giấy Agent nhớ từ lệnh in máy chủ gửi: mỗi loại (bill K80, A4, tem) in một phiếu lúc có mạng là đủ.

File `spos_local.json` cạnh `spos_agent.py` giữ băm khoá ghép đôi và tên máy in, không giữ khoá Agent. Kiểm Agent đã chạy bản mới: mở `agent.log` bằng Notepad, cuối file có dòng `In khi mat may chu: cong 127.0.0.1:17180`. Tự kiểm: `py -3 test_local.py`.

## Giấy không ra
Agent chờ lệnh rời hàng in của Windows mới báo xong. Kẹt quá 20 giây (có lỗi rõ: 6 giây) thì gỡ lệnh đó và báo máy quầy "In lỗi … mất kết nối / hết giấy / ngoại tuyến" kèm nút In lại.
1. Kiểm máy in: nguồn, giấy, nắp, dây USB.
2. Windows › Printers › bấm máy in › Open queue: bỏ tick **Pause Printing** và **Use Printer Offline**; xoá lệnh cũ bị kẹt.
3. Bấm In lại ở máy quầy.
Cập nhật Agent: chép đè `spos_agent.py`, đóng cửa sổ `chay-agent.bat` rồi mở lại. Tự kiểm phần hàng in: `py -3 test_agent.py`.

Nếu bill bị lệch / thừa mép: đặt `setx SPOS_K80_DOTS 576` (giấy 80 mm). Máy in giấy 58 mm thì đặt `384`.

## Thử khi chưa có máy in (máy in ảo)
`setx SPOS_OUT C:\SuperPOS\in-thu`: Agent lưu ảnh từng trang (và lệnh ESC/POS của bill) vào thư mục này thay vì in.
