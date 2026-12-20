# TOEIC Lab

Web app tự học TOEIC, ưu tiên điện thoại và tablet. Bản 4 gồm 25 bài (18 ngữ pháp, 7 từ loại), 1.804 mục từ vựng đã chuẩn hóa và phiên học theo ngày. Không cần backend, API key hay tài khoản. **Part 5 đang ẩn**; dữ liệu 39 câu hỏi tự biên soạn và tiến độ luyện cũ vẫn được giữ để có thể bật lại sau.

## Học tập

- Tìm bài và từ vựng tiếng Anh/Việt (không dấu), lọc cấp độ + tiến độ, đánh dấu hoàn thành riêng với điều hướng bài.
- Thư viện từ vựng theo nhóm, loại từ, tiến độ. Flashcard, lật/vuốt, phát âm Anh-Mỹ/Anh-Anh tùy thiết bị.
- Phiên học gồm số từ mới còn lại theo mục tiêu và tối đa 20 từ đến hạn ôn; đánh giá Chưa nhớ / Đã nhớ / Rất dễ, lưu thời điểm ôn lại. Có thể thoát và tiếp tục phiên trong cùng ngày.
- 17 mục ghép được tách hoặc hợp nhất thành mục độc lập; ID cũ được ánh xạ về mục chính khi nhập/lưu tiến độ. Không tự đánh dấu mục đồng nghĩa còn lại đã nhớ. 1.124 mục có ví dụ, 495 mục có IPA; các trường thiếu được hiển thị trung thực.
- Chỉ tiêu "từ mới/bài mới" chỉ ghi lần học đầu tiên; bỏ đánh dấu và đánh dấu lại không tăng chỉ tiêu. Ôn bài đã hoàn thành và ôn từ được thống kê riêng.

## Chạy cục bộ

```bash
python3 -m http.server 8000 --directory dist
```

Mở http://localhost:8000. Dùng Node 22+ để chạy kiểm thử:

```bash
node scripts/validate.cjs
node scripts/unit.cjs
npm install --no-save --no-package-lock playwright@1.56.1
npx playwright install --with-deps chromium webkit
node scripts/responsive.cjs
```

Biến `TOEIC_ENGINE=chromium` hoặc `webkit` chạy một engine; `TOEIC_SCREENSHOTS=/tmp/toeic-ui-check` lưu ảnh kiểm thử (dữ liệu giả lập). Không phải kiểm thử thiết bị vật lý.

## Cấu trúc

- `dist/index.html`: app shell và asset version.
- `dist/core.js`: mô hình dữ liệu, migration, lưu trữ, ID, lịch ôn, merge.
- `dist/data.js`: ngân hàng bài học / từ vựng / câu luyện tự biên soạn.
- `dist/lessons.js`: ngữ pháp và từ loại.
- `dist/vocab.js`: thư viện, tìm kiếm, phiên học, phát âm.
- `dist/part5.js`: module luyện tập đang tắt; flag `part5:false` trong app.js.
- `dist/app.js`: điều hướng, dashboard, thống kê, cài đặt.
- `dist/style.css`, `dist/study.css`: UI và chế độ học tập trung.
- `scripts/validate.cjs`, `scripts/unit.cjs`, `scripts/responsive.cjs`: kiểm tra dữ liệu, nghiệp vụ, Chromium/WebKit.

## Tiến độ và riêng tư

LocalStorage key `toeic-lab-v1` giữ nguyên để đọc tiến độ từ phiên bản trước; payload có schemaVersion 2. Khi nâng cấp dữ liệu cũ hoặc trước khi nhập/xóa, app lưu bản sao tại `toeic-lab-v1-backup`. Nhập JSON có xem trước, hợp nhất hoặc thay thế; nếu không thể ghi/bảo toàn bản sao thì thay đổi không được áp dụng. Hợp nhất lịch sử cũ lấy giá trị cao hơn khi không có ID chi tiết để tránh đếm trùng. Lịch sử cũ đã tính sai không thể tái dựng chính xác nếu không có thông tin từng mục.

Tiến độ không đồng bộ tự động giữa thiết bị. Xuất JSON để chuyển máy; tải bản sao trong Cài đặt. Giữ file xuất riêng tư, không commit tài liệu PDF, DOCX, file tiến độ hoặc tài khoản. Bộ từ vựng và bài học tóm tắt được xuất bản công khai, không kèm tài liệu gốc. Giọng nói phụ thuộc trình duyệt, IPA theo tài liệu. Mục tiêu TOEIC chỉ là mục tiêu tự đặt, không phải điểm quy đổi chính thức.

## Triển khai

Website: https://dophutan.github.io/TOEIC-Lab/

GitHub Actions kiểm tra asset, dữ liệu, unit test, responsive và thao tác học trên Chromium/WebKit. Nhánh `release/**` chạy validate mà không deploy; PR vào `main` cũng chạy validate. Chỉ push lên main sau khi kiểm thử thành công mới triển khai thư mục `dist` lên GitHub Pages. Khi cập nhật asset, đổi phiên bản trong index.html để tránh cache cũ.

Part 5 bị chặn ở menu và hash route, không phải cơ chế bảo mật: dữ liệu câu hỏi công khai vẫn nằm trong data.js. Chỉ bật lại sau khi thực hiện kiểm thử riêng.
