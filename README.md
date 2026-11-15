# Super POS

Phần mềm bán hàng cho cửa hàng vật tư, điện nước, kim khí… chạy **trong mạng nội bộ của cửa hàng**: một máy tính làm máy chủ, các máy quầy và điện thoại mở bằng trình duyệt.

- Bán hàng (POS) bằng bàn phím, tách bill, giữ bill, nhiều máy cùng bán
- Hàng hoá nhiều loại (kích thước, độ dày…), đơn vị quy đổi, cắt lẻ theo mét, bán lượng nhỏ, combo, dịch vụ / công thợ
- Báo giá, đơn đặt, giao hàng, COD
- Mua hàng, nhà cung cấp, công nợ NCC, trả hàng NCC
- Khách hàng, công nợ, người được lấy hàng, đối chiếu và chốt công nợ
- Sửa chữa và bảo hành (ảnh, gửi hãng, linh kiện)
- Kho (kiểm kho, thẻ kho), Sổ quỹ, Sổ chứng từ, Báo cáo
- In K80, A5, A4, tem mã vạch (qua Print Agent trên máy Windows)
- Nhập / xuất Excel; sao lưu hằng đêm, có thể đẩy lên Google Drive (mã hoá)
- 3 vai trò: **Chủ**, **Người nhà**, **Nhân viên**. Nhân viên không thấy giá vốn, lãi. Đăng nhập bằng tên + PIN 6 số.

Giao diện tiếng Việt. Cách dùng hằng ngày: [HUONG-DAN.md](HUONG-DAN.md).

> **Chỉ dùng trong mạng nội bộ.** Không mở cổng phần mềm ra Internet (không "port forward" trên modem). Muốn xem từ xa thì dùng VPN như Tailscale.

## Cần có

| Thứ | Ghi chú |
|---|---|
| 1 máy tính làm máy chủ, bật suốt giờ bán | Linux (Ubuntu 22.04+) hoặc **Raspberry Pi 4 / 5** (xem [Cài trên Raspberry Pi](#cài-trên-raspberry-pi)); Windows qua Docker Desktop (WSL2) về nguyên tắc chạy được nhưng chưa thử. RAM 4 GB+, ổ SSD |
| Docker + Docker Compose | <https://docs.docker.com/engine/install/> |
| Máy quầy / điện thoại | Trình duyệt Chrome / Edge / Safari, cùng mạng wifi / LAN với máy chủ |
| Máy in (tuỳ chọn) | K80 (VD Xprinter, ZY307), máy in tem; cần 1 máy Windows chạy Print Agent ([agent/README.md](agent/README.md)) |
| UPS nhỏ cho máy chủ | Nên có: mất điện đột ngột dễ hỏng dữ liệu |

## Cài đặt

Trên máy chủ, mở cửa sổ lệnh:

```sh
git clone <địa chỉ kho này> super_pos
cd super_pos
sh deploy/cai-dat.sh
```

Lệnh cài sẽ:

1. hỏi địa chỉ IP của máy chủ trong mạng cửa hàng (VD `192.168.1.10`) và cổng;
2. tạo file `.env` với khoá bí mật ngẫu nhiên (chỉ máy chủ đọc được). **Không chia sẻ file này**;
3. dựng và chạy phần mềm (`docker compose up -d --build`, lần đầu mất 5–15 phút);
4. tạo tài khoản **Chủ** (hỏi tên thật của chủ cửa hàng): bạn tự gõ PIN 6 số (không dùng dãy dễ đoán như 123456, 111111);
5. xuất chứng chỉ `chung-chi-tiem.crt` để cài lên máy quầy / điện thoại.

Xong, mở trình duyệt trên máy quầy: `https://<IP máy chủ>` (hoặc `https://<IP>:8443` nếu chọn cổng 8443).

### Cài trên Raspberry Pi

Chưa thử trên Pi thật; các thành phần đều có bản 64-bit cho Pi.

- **Pi 4 / Pi 5, RAM 4 GB trở lên**, **Raspberry Pi OS Lite (64-bit)** (ghi bằng Raspberry Pi Imager: đặt user, bật SSH, múi giờ Asia/Ho_Chi_Minh).
- Nên chạy từ **ổ SSD gắn USB** (thẻ nhớ ghi liên tục nhanh hỏng), cắm dây LAN, giữ **IP cố định** cho Pi trên modem (DHCP reservation).
- Pi 4 không có pin giữ giờ: khi bật cần có Internet để lấy giờ đúng.

```sh
sudo apt update && sudo apt full-upgrade -y && sudo apt install -y git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER     # rồi thoát ra, đăng nhập lại
```

Sau đó làm như phần Cài đặt ở trên (`git clone …`, `sh deploy/cai-dat.sh`). Lần dựng đầu trên Pi mất khoảng 15–40 phút.

### Cài chứng chỉ (một lần mỗi máy)

Phần mềm dùng HTTPS với chứng chỉ riêng của cửa hàng. Chưa cài thì trình duyệt báo "Không an toàn" và điện thoại không chụp ảnh được.

- **Windows:** nháy đúp `chung-chi-tiem.crt` → Cài đặt chứng chỉ → Máy cục bộ → "Đặt tất cả vào kho sau" → **Trusted Root Certification Authorities** → Xong. Mở lại trình duyệt.
- **Android:** chép file sang điện thoại → Cài đặt → Bảo mật → Mã hoá và thông tin xác thực → Cài chứng chỉ → **Chứng chỉ CA** → chọn file.
- **iPhone / iPad:** gửi file sang máy (AirDrop / Zalo "Lưu về Tệp") → mở file → Cài đặt → **Đã tải về hồ sơ** → Cài đặt. Sau đó: Cài đặt → Cài đặt chung → Giới thiệu → **Cài đặt tin cậy chứng nhận** → bật cho chứng chỉ này.
- **macOS:** mở file → Keychain Access → nháy đúp chứng chỉ → Tin cậy → **Luôn tin cậy**.

Xuất lại chứng chỉ bất cứ lúc nào: `sh deploy/chung-chi.sh`.

### Thêm người dùng

Đăng nhập bằng Chủ → ☰ menu → **Người dùng…** (chỉ Chủ). Hoặc trên máy chủ (gõ **tên thật**, VD "Chú Tư", không gõ chữ "Chủ"):

```sh
docker compose exec backend python manage.py adduser "Tên" --role nha   # nha = Người nhà, nv = Nhân viên, chu = Chủ
```

Lệnh này cũng dùng để **đặt lại PIN** khi quên (người đó phải đổi PIN ở lần đăng nhập kế).

## Sao lưu và khôi phục

- Máy tự sao lưu mỗi đêm từ 02:00 vào thư mục `backups/` (giữ 14 bản). Máy tắt lúc đó thì sao lưu ngay khi bật lại.
- Màn **Hệ thống › Dữ liệu & sao lưu**: xem lần sao lưu gần nhất, Sao lưu ngay, Chủ tải bản sao lưu về. Quá 24 giờ chưa sao lưu thì POS hiện cảnh báo đỏ.
- **Google Drive (nên làm):** bản sao lưu chỉ nằm trên máy chủ thì hỏng ổ là mất cả. Cài đẩy lên Drive (mã hoá trước khi gửi):

  ```sh
  sh deploy/drive.sh cai
  ```

  Lệnh in mật khẩu mã hoá: **chép ra giấy, cất riêng**. Mất mật khẩu thì bản trên Drive không mở được. Nên dùng một tài khoản Google riêng cho cửa hàng. Các lệnh khác: `drive.sh thu` (đẩy ngay), `drive.sh ds` (liệt kê), `drive.sh tai <tên file>` (tải về), `drive.sh anh` (tải ảnh về).
- **Khôi phục** (ghi đè toàn bộ dữ liệu, báo các quầy ngừng bán trước):

  ```sh
  sh deploy/khoi-phuc.sh backups/<tên file>
  ```

  Diễn tập không đụng dữ liệu thật: `sh deploy/kiem-khoi-phuc.sh`. Ảnh: chép `backups/media` trở lại.

## Cập nhật phiên bản

```sh
cd super_pos
sh deploy/cap-nhat.sh
```

Lệnh tự sao lưu trước (`backups/truoc-capnhat-…`), tải bản mới, dựng lại và chờ máy chủ lên; sao lưu hỏng thì dừng, không cập nhật. Máy tự nâng cấp cơ sở dữ liệu khi khởi động. Lỗi sau khi cập nhật: lệnh in cách quay lại bản cũ.

## In

Máy in cắm vào một máy Windows trong cửa hàng (thường là máy quầy chính). Cài Print Agent trên máy đó theo [agent/README.md](agent/README.md), rồi chọn máy in ở **Hệ thống › Mẫu in › Máy in**. Các máy khác gửi lệnh in qua mạng.

## Bảo mật

- PIN lưu bằng Argon2id + khoá riêng (`PIN_PEPPER` trong `.env`); sai 5 lần khoá 15 phút.
- Mọi quyền kiểm ở máy chủ. Nhân viên không nhận được giá vốn, giá nhập, lãi.
- `.env`, `backups/`, `rclone/` chứa dữ liệu nhạy cảm: không đưa lên mạng, không gửi qua Zalo.
- Đặt `SPOS_PROD=1` trong `.env` (lệnh cài tự đặt) để lệnh xoá dữ liệu bắt buộc sao lưu trước.
- Phát hiện lỗ hổng bảo mật: báo riêng cho người giữ kho, đừng mở issue công khai.

## Dành cho người phát triển

- Máy chủ: Django 5 + Django REST Framework + PostgreSQL 16 (`backend/`). Giao diện: React + TypeScript + Tailwind (`frontend/`).
- Chạy thử không cần Docker: `bash dev.sh` (SQLite + Vite).
- Kiểm thử: `cd backend && DJANGO_DEBUG=1 python -m pytest` · `cd frontend && npx tsc --noEmit -p . && npx vitest run` · e2e: `frontend/e2e/real.sh`.

## Giấy phép

[PolyForm Shield 1.0.0](LICENSE): **dùng miễn phí**, kể cả để bán hàng ở cửa hàng của bạn, được sửa theo nhu cầu. **Không được** đem phần mềm (hoặc bản sửa) đi bán hay cung cấp như một sản phẩm cạnh tranh. Phần mềm cung cấp "nguyên trạng", không bảo hành.
