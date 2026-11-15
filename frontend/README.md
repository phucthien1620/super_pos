# Super POS · frontend

React + TypeScript + Vite + Tailwind v4. Font Be Vietnam Pro tự host (`@fontsource`), biểu tượng `lucide-react`. Hai bản build:
- **Bản thật** (mặc định, Docker dùng bản này): đăng nhập PIN, danh mục + tồn đọc / ghi qua API `/api/v1` (`src/lib/api.ts`, `src/lib/sync.ts`, TanStack Query). Bán hàng, mua hàng, báo giá, khách vẫn ở bộ nhớ (bước 3b).
- **Bản dữ liệu giả** `VITE_MOCK=1`: không cần máy chủ, dữ liệu ở `src/data/mock.ts`, PIN duyệt demo 1234 (chỉ bản này), đổi vai trò ở menu. Các bộ e2e cũ chạy trên bản này.

```bash
npm i
npm run dev          # http://localhost:5173
npm test             # Vitest: pipeline giá, tìm kiếm, loại hàng / bảng giá
npm run build        # kiểm kiểu + build bản thật ra dist/
npm run dev          # bản thật cần backend ở :8000 (vite chuyển /api; đổi bằng API_URL=…) — chạy cả hai: ../dev.sh
npm run dev:mock     # bản dữ liệu giả, không cần máy chủ: http://localhost:5174
VITE_MOCK=1 npx vite build && npx vite preview --port 4173 & for t in sale3a pos3b pos docs modals link pur kbd quote var prl items need small items5 items5b; do node e2e/$t.mjs; done   # bản dữ liệu giả
bash e2e/real.sh     # máy chủ thật (SQLite tạm + dữ liệu mẫu): e2e/auth.mjs, persist.mjs, import.mjs, import6.mjs, sale3a-real.mjs, pos3b-real.mjs, items5-real.mjs
```
Chromium thiếu thư viện hệ thống: xem cách xử lý ở `docs/wireframes/_tests/README.md`.

## Cấu trúc
| Đường dẫn | Nội dung |
|---|---|
| `src/index.css` | Token màu sáng/tối (MASTER.md mục 2) map sang Tailwind (`bg-surface`, `text-muted`, `border-line`…) + lớp `.btn`, `.tag`, `.fld`, `.alert`, `.costbox` |
| `src/lib/pricing.ts` | Pipeline giá giả lập (Luật 1, Luật 2, giá nhóm, giá sỉ theo gói, giá sàn, tổng, làm tròn). Giá thật sẽ do backend tính |
| `src/lib/search.ts` | `match` (không dấu, đảo từ, SĐT theo chữ số), `inOrder`, `qtyQ` (gõ nhanh `SL*tên`, SCH-02), `rank`/`byRank` (thứ tự kết quả, SCH-03) |
| `src/lib/variant.ts` | Hàng 1–4 thuộc tính: tên loại dùng chung (`Ø21/1.6`), gõ thông số, phạm vi ghi chú đặc thù (CNT-13), bảng giá theo dòng hàng (PRL) |
| `src/lib/drafts.ts` | Kho nháp dùng chung (DRF): giả lập máy chủ bằng localStorage, hạn nháp |
| `src/pos/usePos.ts` | Trạng thái bill/giỏ, vai trò, vốn/lãi |
| `src/App.tsx` | Trạng thái dùng chung + điều hướng hash: `#/` Bán hàng · `#/bao-gia` Báo giá · Đặt hàng · `#/mua-hang` Mua hàng · `#/hang-hoa` Hàng hoá · `#/mau-in` Mẫu in |
| `src/pos/*.tsx` | Màn POS: `TopBar` (+ ngăn kéo), `ProductPanel` (gõ nhanh, tab khách từng mua), `Cart`, `SupModal` (bảng hỗ trợ giá), `VariantModal` (chọn loại dạng dòng + Ma trận), `PriceListModal` (bảng giá chia theo hãng), popup thanh toán/cắt lẻ/thương lượng/giao hàng |
| `src/lib/docs.ts`, `src/docs/*` | Báo giá · Đặt hàng: logic (giữ chỗ tính ra từ đơn, sửa đơn, cách nhận) + trang |
| `src/lib/items.ts`, `src/items/*` | Hàng hoá (ITM-01..22): bảng sửa tại chỗ + sửa tồn có phiếu điều chỉnh, hồ sơ trang riêng (lưới loại có/không, dán bảng giá, bảng giá đơn vị × nhóm, vốn BQ/CĐ), thuộc tính dùng chung, dòng hàng, nhóm hàng, bộ ghim. Sửa thẳng vào kho hàng dùng chung (`data/mock.ts`) nên POS thấy ngay |
| `src/ui/Combo.tsx`, `src/lib/war.ts` | Ô chọn gõ tìm dùng chung (UX-06) + nút bấm ≤ 5 lựa chọn; bộ đọc bảo hành ngày/tháng (ITM-14, WAR-02) |
| `src/lib/pur.ts`, `src/pur/*` | Mua hàng: tính phiếu nhập (CK dòng, CK tổng, phí phân bổ, vốn cố định/bình quân), công nợ NCC, trả NCC; hộp Nhập hàng (popup POS Alt+N) + trang `#/mua-hang` |
| `src/sys/PrintPage.tsx` | Hệ thống › Mẫu in (`#/mau-in`): mọi mẫu × K80/A5/A4 |
| `src/ui/` | `Keys` (bàn phím thống nhất KBD: Ctrl+Enter, Alt+chữ `data-k`, Ctrl+S `data-save`, F1), `Modal` (Esc, bẫy focus, toàn màn ≤ 640px, cỡ cố định UI-07), `NumInput` (tiền phân cách nghìn, giữ con trỏ), `Print` (bộ dựng in 3 khổ + hộp in), `Toast` |
