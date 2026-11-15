# Super POS · backend (Django 5 + DRF)

Bước 3 (brd.md, kế hoạch đã duyệt 2026-10-08): đăng nhập PIN + 3 vai trò, danh mục + sổ kho. Bán hàng / mua hàng / báo giá lưu thật ở bước 3b.

## Chạy thật (máy mini PC)
```bash
cp .env.example .env   # CHỈ MỘT LẦN (chạy lại sẽ ghi đè .env đã điền). Điền DJANGO_SECRET_KEY, PIN_PEPPER, POSTGRES_PASSWORD, SITE_ADDRESS
                       # Docker rootless: thêm HTTP_PORT=8080 HTTPS_PORT=8443 và vào https://<địa chỉ>:8443
docker compose up -d --build
docker compose exec backend python manage.py adduser "Chú Tư" --role chu   # gõ TÊN THẬT của chủ (không gõ "Chủ": đó là vai trò) · nhập PIN 6 số (ẩn)
# Đổi tên sau này: Chủ vào ☰ › Người dùng, sửa ngay ô Tên (ND-1)
```

## Sao lưu và khôi phục (bước 10)
- **Tự động (B1 / B2):** service `backup` trong `docker-compose.yml` sao lưu PostgreSQL mỗi đêm từ 02:00 (giờ VN; máy tắt lúc đó thì sao lưu ngay khi bật lại) ra `backups/dem-<ngày>-<giờ>.sql.gz`, giữ `BACKUP_KEEP` bản (mặc định 14), bản cũ hơn tự xoá. Bản `truoc-…` (trước nhập lớn, trước reset / khôi phục) không tự xoá.
- **Trước lô nhập Excel ≥ 500 dòng (B6):** backend gửi yêu cầu qua ổ chung `/bkreq` (`backupreq.py`, `BACKUP_CMD`), container `backup` sao lưu rồi mới cho ghi. Lý do không để backend tự dump: Docker rootless, tài khoản `app` không ghi được `backups/`.
- **Diễn tập khôi phục, không phá dữ liệu (B4):** `bash deploy/kiem-khoi-phuc.sh [file]` nạp bản sao lưu mới nhất vào database tạm, so số dòng từng bảng, rồi xoá database tạm. Nên chạy mỗi tuần.
- **Khôi phục thật:** `bash deploy/khoi-phuc.sh backups/<file>.sql.gz`: tự sao lưu bản hiện tại trước, phải gõ `KHOI PHUC`, dừng backend, nạp lại, bật lên.
- **Trạng thái cho POS (B5):** `GET system/backup` (Chủ / Người nhà): `{ok, ageH, last, file, size, err}`; `ok = false` khi quá 36 giờ chưa có bản mới. Chưa cấu hình (chạy thử SQLite) thì không báo động.
- **Chưa làm (B3):** chép ra ổ ngoài / máy khác. Hiện bản sao lưu nằm cùng ổ đĩa với dữ liệu: ổ hỏng là mất cả hai.

## Đưa dữ liệu về như mới (chỉ khi chưa bán thật)
Chạy trên máy chủ, trong thư mục dự án. Không có nút trong phần mềm.
```bash
bash deploy/resetdata.sh        # xoá giao dịch (hoá đơn, phiếu, sổ kho / quỹ / nợ, nhật ký, nháp, lệnh in); GIỮ hàng, nhóm, khách, NCC
bash deploy/resetdata.sh all    # xoá cả danh mục (hàng, nhóm, thuộc tính, khách, NCC)
```
- Script `pg_dump` ra `backups/truoc-reset-<giờ>.sql` rồi mới gọi `manage.py resetdata` / `resetall`; cách khôi phục ghi cuối script.
- Phải gõ đúng `XOA TAT CA`. Từ chối khi `.env` có `SPOS_PROD=1` (đặt khi chính thức bán thật).
- Giữ cả hai lệnh: tài khoản, thông tin cửa hàng, máy in, khoá Print Agent. Vốn bị phiếu nhập thử đổi thì hoàn về trước phiếu nhập đầu tiên.
- Sau khi xoá: các máy quầy tải lại trang và xoá dữ liệu trang web (nháp lưu thêm trong trình duyệt).

## Chạy thử / kiểm thử không cần Docker (SQLite)
```bash
pip install -r requirements-dev.txt
DJANGO_DEBUG=1 python manage.py migrate && DJANGO_DEBUG=1 python manage.py runserver 8000
pytest            # config/settings_test.py: SQLite trong bộ nhớ
ruff check .
```

## API `/api/v1/` (lỗi luôn dạng `{code, message, details}`)
| Đường dẫn | Ai | Việc |
|---|---|---|
| `GET auth/users` | ai cũng được | tên + vai trò cho màn chọn người dùng |
| `POST auth/pin` `{user, pin}` | ai cũng được | access JWT 15 phút + refresh cookie HttpOnly; sai 5 lần khoá 15 phút (luỹ tiến), 10 lần chờ Chủ mở |
| `POST auth/refresh`, `auth/logout`, `GET auth/me`, `POST auth/pin/change` | | |
| `POST auth/unlock` `{owner, pin, user}` | ai cũng được (cần PIN Chủ) | mở khoá / đặt lại PIN → PIN tạm hiện một lần, người đó phải đặt PIN mới (AUTH-03) |
| `POST auth/approve` `{user, pin, why}` | đã đăng nhập | PIN duyệt của Chủ / Người nhà cho thao tác ở quầy (AUTH-08); trả `tok` = mã duyệt ký, hết hạn 10 phút, **dùng một lần** (S1, gửi kèm hoá đơn / phiếu trả / thu nợ) |
| `GET/POST auth/staff`, `PATCH auth/staff/<id>` | Chủ | danh sách người dùng, thêm người (PIN tạm), đổi vai trò, ngừng dùng (AUTH-06) |
| `GET catalog` | đã đăng nhập | nhóm, cấu hình, thuộc tính, bộ ghim, toàn bộ hàng (nhân viên ngoài không nhận vốn) |
| `GET catalog/products?ids=a,b` | đã đăng nhập | hàng mới nhất theo mã (In tem lấy giá trước khi in; nhân viên ngoài không nhận vốn) |
| `POST catalog/products` | đã đăng nhập | thêm hàng (nhân viên ngoài → chờ duyệt) |
| `PUT catalog/products/<id>` | Chủ, Người nhà | sửa hàng (ghi nhật ký vốn, nhật ký thao tác) |
| `PUT catalog/cats` | Chủ, Người nhà | thay cây nhóm (≤ 3 cấp, hàng chỉ ở nhóm lá) |
| `PUT catalog/settings/<shop\|attrDefs\|pinned\|groups>` | Chủ, Người nhà (groups: chỉ Chủ) | |
| `POST inventory/adjust` `{why, lines:[{pid, vid, v}]}` | Chủ, Người nhà | phiếu điều chỉnh: ghi biến động vào sổ kho chỉ ghi thêm |
| `GET sales/customers` · `POST` · `PUT sales/customers/<id>` | đã đăng nhập | khách + nợ / điểm (tính từ sổ khách chỉ ghi thêm) + giá cũ theo khách; nhân viên ngoài: không nhận vốn, tạo khách nhóm Lẻ / hạn mức 0, không đổi loại / nhóm giá / hạn mức (bước 7a) |
| `GET sales/customers/<id>/owed` | đã đăng nhập | HĐ còn nợ, cũ trước (Thu nợ) |
| `GET sales/invoices?days=` · `POST sales/invoices` | đã đăng nhập | sổ HĐ + phiếu trả · lưu bill: kiểm giá sàn / vượt hạn mức (cần `appr` / `debtAppr`), tổng tiền khớp dòng, tiền trả khớp tổng; `uid` chống gửi trùng; trừ tồn (sổ kho `bh`), ghi nợ, điểm; đổi hàng kèm `ret` |
| `POST sales/returns` `{hd, rows:[{i, qty, refund}], how, back, reason, appr}` | đã đăng nhập | phiếu trả: về kho bán / hàng lỗi, hoàn tiền hoặc trừ nợ; quá hạn đổi trả (shop.retDays) cần mã duyệt |
| `POST sales/receipts` `{cid, pay, disc, discAppr, alloc?, over}` | đã đăng nhập | thu nợ: gạch HĐ cũ trước hoặc chọn tay; giảm / xoá nợ cần mã duyệt; tiền thừa ghi trả trước hoặc trả lại |
| `GET purchase` | đã đăng nhập | trạng thái mua hàng dạng `lib/pur.ts` (NCC, phiếu nhập, đơn mua, Cần mua, nợ đầu kỳ, trả hàng trừ nợ, phiếu chi, báo giá NCC, giá nhập gần nhất); nhân viên ngoài: chỉ phiếu chờ nhập giá, không giá / nợ / tài khoản NCC (bước 7b) |
| `POST purchase/suppliers` · `PUT purchase/suppliers/<id>` | đã đăng nhập · sửa: Chủ / Người nhà | NCC (nhân viên ngoài tạo chỉ tên + SĐT) |
| `POST purchase/receipts` (Draft + `uid`, `no` = phiếu chờ) | đã đăng nhập | phiếu nhập: máy chủ tính giá nhập thực + vốn BQ / CĐ, cộng tồn (sổ kho `nh`), nhật ký vốn, phiếu chi, sổ nợ NCC, nhận đơn mua; nhân viên ngoài: phiếu Chờ nhập giá (chỉ SL) |
| `POST purchase/pays` `{sid, amt, m}` · `POST purchase/returns` `{no, qtys, how, why}` · `PUT purchase/receipts/<no>/sup` | Chủ / Người nhà | trả nợ NCC (nợ đầu kỳ rồi phiếu cũ trước) · trả hàng NCC (giá nhập thực, trừ nợ / NCC hoàn tiền, sổ kho `tn`) · gán NCC cho phiếu mua lẻ |
| `POST purchase/orders` `{orders, need}` · `PUT purchase/orders/<no>` `{st}` | Chủ / Người nhà | lập đơn mua từ Cần mua · NCC xác nhận / huỷ |
| `PUT purchase/board/need` · `PUT purchase/board/quotes` | đã đăng nhập · báo giá: Chủ / Người nhà | danh sách Cần mua / báo giá NCC dùng chung |
| `GET docs` · `POST docs` `{uid, kind, cid, lines, free, disc, recv, note, days \| dep, depM, hold, remind, b1, from, appr}` | đã đăng nhập | báo giá / đơn đặt (bước 7c): dòng dưới sàn cần mã duyệt (nhân viên ngoài), cọc vào sổ cọc (phiếu TC), đơn thiếu tồn → Cần mua |
| `POST docs/<no>/version` · `POST docs/<no>/edit` · `POST docs/<no>/act` `{a: follow\|extend\|sent\|result\|recv\|hold\|snooze\|batch\|batchDel\|dep\|close, …}` | đã đăng nhập · huỷ còn cọc: nhân viên ngoài cần mã duyệt | phiên bản báo giá · khách sửa đơn (kiểm dòng đã giao / đợt chờ) · thao tác phiếu; HĐ có `src` cập nhật phiếu cùng lần lưu (SL chốt, đã giao, trừ cọc ≤ cọc còn) |
| `GET cash` · `POST cash` `{uid, kind: thu\|chi, cat, amt, how, note, appr}` | đã đăng nhập · phiếu chi của nhân viên ngoài cần mã duyệt | bước 7d sổ quỹ: phiếu thu / chi ngoài bill hôm nay (số PT / PC chung dãy với thu nợ / trả NCC, G1); Chủ / Người nhà thêm số dư két / ngân hàng + CK chờ đối soát. Sổ `cash.Cash` chỉ ghi thêm, tự ghi từ bán / trả / thu nợ / cọc / NCC |
| `POST cash/ck/<HĐ>` `{ok}` | Chủ / Người nhà | P12 đối soát: tiền về → ngân hàng · không về → nợ khách (khách lẻ: từ chối) |
| `POST inventory/rem` `{pid, len, appr}` | đã đăng nhập · nhân viên ngoài cần mã duyệt | đoạn dở tìm thấy trên kệ: cộng tồn (phiếu điều chỉnh) + đoạn mới. Bán hàng cắt lẻ gửi `lines[].cut {mode, q, src, use, n, extra}`: máy chủ áp đúng kế hoạch, đoạn đã đổi → 409 `cut_changed` kèm danh sách mới (G4) |
| `POST purchase/counts` `{shelf, items}` · `POST purchase/counts/act` `{a: duyet\|bo\|lai\|sua, ids, why, cnt}` | gửi: đã đăng nhập · xử lý: Chủ / Người nhà (lệch ≥ 200.000đ theo vốn: Chủ) | phiếu báo kho BK000001 + duyệt lệch (G6): tồn mới = số đếm + biến động từ lúc đếm |
| `GET drafts` · `PUT drafts/<id>` `{kind, title, data, quay}` · `DELETE drafts/<id>` | đã đăng nhập | kho nháp dùng chung (G7); nhân viên ngoài không nhận nháp Chủ / Người nhà lập, chỉ sửa nháp của mình + bill đang mở; hết hạn theo `shop.drfDays` |
| `POST print/jobs` `{dev: k80\|a4\|tem, title, ref, html, copies, temDone}` · `GET print/jobs/<id>` | đã đăng nhập | bước 8 hàng đợi in: `ref` = chứng từ → máy chủ đếm lần in, thay `⟦n⟧` trong HTML (BẢN IN LẠI lần n); `stale` sau 60 giây chưa nhận (L7); `temDone` bỏ dòng "Cần in lại tem kệ" |
| `GET print/jobs` | Chủ / Người nhà | Agent (đang chạy / lần cuối thấy, tên máy chính, máy in Windows), số lệnh đang chờ, máy in theo loại (`catalog/settings/printers`), 20 lệnh gần nhất |
| `POST print/jobs/<id>` | Chủ / Người nhà | In lại lệnh **lỗi**: lệnh mới cùng nội dung, giữ lần in n (Mẫu in › Máy in) |
| `POST print/agent/next` `{printers, host}` · `POST print/agent/<id>` `{ok, err}` | `Authorization: Agent <khoá>` (không JWT) | Print Agent trên máy chính (thư mục `agent/`). Khoá tạo bằng `python manage.py agentkey` (lưu dạng băm, tạo lại thì khoá cũ hết hiệu lực) |
| `imports` kind `kh` · `ncc` | Chủ / Người nhà | I1 khách / NCC + nợ đầu kỳ: khớp SĐT, nợ đầu kỳ chỉ cho người chưa có giao dịch (phiếu NĐ-…), hoàn tác lô |

| `GET imports/template/<dm\|ton>[?fmt=csv]` | Chủ, Người nhà | mẫu Excel (Hướng dẫn, Danh sách cho ô xổ, cột mã vạch dạng Chữ) / CSV UTF-8 có BOM |
| `GET imports/export/<dm\|ton>` | Chủ, Người nhà | xuất cùng mẫu (có vốn), ghi nhật ký |
| `POST imports` (multipart `file, kind, mode`) | Chủ, Người nhà | tải lên + kiểm tra: chạy đúng đường ghi thật rồi hoàn tác, trả từng dòng Mới / Cập nhật / Không đổi / Bỏ qua / Lỗi / Nghi trùng |
| `POST imports/<id>/commit` `{all, picks}` | Chủ, Người nhà | ghi (kiểm tra lại từ file gốc); ≥ 500 dòng chạy `BACKUP_CMD` trước |
| `POST imports/<id>/undo`, `GET imports`, `GET imports/<id>/file`, `GET imports/<id>/errors` | Chủ, Người nhà | hoàn tác lô, lịch sử, file gốc, file lỗi |

Mở khoá / đặt lại PIN: Chủ làm ở màn đăng nhập / ☰ › Người dùng; mất tài khoản Chủ thì chạy `adduser "Tên"` trên máy chủ.
**Sao lưu:** xem mục "Sao lưu và khôi phục"; chạy ngoài Docker (SQLite) thì `BACKUP_CMD` trống, nhập lô ≥ 500 dòng không sao lưu.
