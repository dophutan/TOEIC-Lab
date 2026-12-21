# TOEIC Lab v5.0 RC4 — Exercise Practice & Lesson Mastery (pilot)

Bản nâng cấp cục bộ từ v4.2. **Chưa deploy, chưa chạy CI thực tế.** Tối ưu trước hết cho iPhone/iPad; cần hoàn thành kiểm thử Safari và Playwright trước khi phát hành.

## Tính năng RC4 (pilot, không phải Stable)

- 60 câu MCQ đã đối chiếu khóa đáp án nguồn, 20 câu mỗi bài: hiện tại đơn/tiếp diễn, hòa hợp chủ–vị và vị trí từ loại. Nguồn, trang, số câu, giải thích và dịch tiếng Việt.
- Exercise Practice: lọc bài/nguồn, 10/20/50/toàn bộ (tối đa pool), xáo trộn câu và đáp án, chấm ngay hoặc nộp cuối, tiếp tục phiên.
- Lesson Test: 10 câu, từ pool 20 câu theo nhóm 2/5/3; đạt 8/10 xác minh Mastery. Phân nhóm độ khó pilot tạm thời, chưa biên tập độc lập. Tiến độ hoàn thành RC3 được giữ nhưng không tự cấp Mastery.
- Lesson Review 5 câu, đạt từ 4/5; ôn theo mốc 1/3/7/14 ngày trong trường hợp ôn đúng hạn; trượt được ôn lại. Sổ lỗi sai và thống kê tách điểm luyện với Mastery.
- 22 bài còn lại chưa mở Test do thiếu pool đã kiểm định. Chưa có luồng Part 6 theo passage, Part 5 chuyên biệt, viết/sắp xếp câu. Không dùng nút publish của CI trước khi hoàn thành Master Plan, kiểm thử thiết bị thật và được duyệt phạm vi. Xem docs/source-audit.md.
- Không chứa PDF gốc hoặc tiến độ người dùng; chỉ chứa ngân hàng pilot. Nội dung chỉ dành cho việc học từ nguồn người dùng cung cấp; kiểm tra quyền sử dụng trước khi công khai.

## Học tập

- 25 bài học (18 ngữ pháp, 7 từ loại) và 1.804 từ vựng giữ nguyên ID; 39 câu Part 5 vẫn ẩn, dữ liệu lưu tiến độ cũ vẫn giữ.
- Focus Mode: chạm lật thẻ, vuốt trái/chưa nhớ, phải/đã nhớ; có nút thay thế, rất dễ, hoàn tác lần đánh giá gần nhất nếu chưa có giao dịch khác; iPad ngang có danh sách phiên.
- Vocabulary Recall: chỉ lấy từ đã nhớ, nghĩa Việt → nhập Anh; đúng xanh/sai đỏ, gợi ý, bỏ qua, đáp án và phản hồi chính tả, ôn lại từ sai, thống kê tách biệt. Có các phiên 5/10/20/50/toàn bộ và lọc nhóm.
- Chuẩn hóa khoảng trắng, hoa/thường, dấu câu cuối, dấu nháy/gạch nối; chỉ chấp nhận biến thể được khai báo có chủ đích. Không chấp nhận tự động mọi từ gần nghĩa. Với nghĩa trùng hoàn toàn có thể cung cấp chữ đầu/độ dài để xác định từ mục tiêu.
- Recall đúng không có gợi ý củng cố lịch ôn nếu đã đến hạn. Đúng có gợi ý đặt hạn không muộn hơn ngày mai; sai/bỏ qua đặt hạn hôm nay, vẫn giữ lịch sử đã học và cờ đã nhớ để có thể ôn lại. Không ghi thêm chỉ tiêu từ mới.
- Library: list/flashcard, tra cứu tiếng Việt không dấu, lọc, chọn nhiều từ, ẩn/hiện nghĩa, học nhanh, học ngược, luyện nghe, ôn từ khó.
- Tùy chọn tự phát âm, tự lật sau 4 giây, tự chuyển khi Recall đúng. Hành vi phát âm và tự focus bàn phím phụ thuộc Safari/thiết bị.
- Daily Learning giữ mục tiêu số từ thành thạo lần đầu; một lần học nhanh/tùy chỉnh hoặc đánh dấu thủ công là lựa chọn chủ động học thêm. Từ chưa thành thạo ngày trước được trừ khỏi chỉ tiêu còn lại.

## Chạy cục bộ (không deploy)

Giải nén, mở thư mục chứa dist, chạy:
```bash
python3 -m http.server 8000 --directory dist
```
Mở http://localhost:8000. Không mở index.html trực tiếp bằng file://: app cần secure context/Web Locks để bảo vệ tiến độ. GitHub Pages HTTPS hoặc localhost hỗ trợ khi trình duyệt có Web Locks. Nếu thiếu Web Locks, bản này từ chối ghi thay vì ghi đè tiến độ không an toàn.

Để thử bằng iPhone/iPad, dùng môi trường **HTTPS được tin cậy** hoặc trình duyệt chạy localhost trên thiết bị; không mặc định coi truy cập IP LAN HTTP là secure context. Không deploy chỉ để test nếu chưa được phép.

## Kiểm thử

Node 22+ (Mac/Windows/Linux, không cần deploy):
```bash
npm install --ignore-scripts --no-package-lock
npm run qa:install
npm run qa:release
```
Linux có thể cần `npx playwright install --with-deps chromium webkit`.
Bộ QA tự kiểm syntax, unit, VM, data, browser executable, secure loopback/Web Locks, broad responsive (13 profile), mobile touch (28 profile), Exercise Practice (8 profile), và hai tab. Kết quả/ảnh/trace lỗi tại `qa-results/<thời-gian>/`; `summary.json` chứa mã băm source, version Playwright/browser, trạng thái PASS/FAIL/BLOCKED. **Thiếu browser hoặc thiếu profile đã chạy luôn exit khác 0.** Không có bước deploy. Gửi lại thư mục kết quả mới nhất để sửa lỗi và chạy lại.
- `npm run qa:logic` chỉ chạy logic, không chứng minh responsive.
- mobile-qa.cjs: 14 profile touch cho mỗi engine, xoay ngang/dọc, độ cao ngắn mô phỏng bàn phím, swipe, Recall giữ DOM/focus, dark mode, hai tab. TOEIC_PROFILE=iphone-390 để chạy riêng. WebKit gesture chỉ là PointerEvent tổng hợp; kích thước viewport không phải bàn phím iOS thật.
- integration.cjs sử dụng VM, localStorage và Web Lock giả lập; **không** phải trình duyệt.
- responsive.cjs cần Chromium/WebKit thực. TOEIC_ENGINE=chromium hoặc webkit để chạy riêng. TOEIC_SCREENSHOTS=/tmp/toeic-ui-check lưu ảnh dữ liệu giả. TOEIC_CHROMIUM_PATH=/path/to/binary tùy môi trường cục bộ.
- scripts/identity-v4.2.json là danh sách ID gốc để kiểm thử bảo toàn dữ liệu.
- docs/content-backlog.json liệt kê mục còn thiếu IPA, ví dụ, POS/meaning cần rà soát. Không chứa tiến độ cá nhân.

## Dữ liệu, riêng tư, phục hồi

LocalStorage key toeic-lab-v1 được giữ nguyên, schema 4. Giao dịch app dùng Web Locks + đọc lại dữ liệu mới nhất, revision, epoch bảo vệ reset/replace; event storage đồng bộ view. Thời điểm từng từ/bài học giữ trạng thái bỏ đánh dấu khi merge. Backup cũ thiếu metadata được hợp nhất bảo thủ; không thể biết chính xác thứ tự của mọi thay đổi cũ.

Nếu dữ liệu lỗi hoặc schema tương lai, app khóa ghi; vào Cài đặt để tải dữ liệu thô/quarantine, khôi phục backup hoặc xác nhận khởi tạo. Khi thiếu dung lượng lưu không tự ghi đè. Xuất JSON trước khi nâng cấp hoặc thử nghiệm. Tiến độ không tự đồng bộ giữa các thiết bị.

Undo chỉ hỗ trợ lần đánh giá gần nhất của phiên hiện tại và khi revision chưa đổi; không phục hồi toàn bộ phiên sau reset/import. Phiên Daily qua ngày không tiếp tục ghi đánh giá ngày cũ; kết quả đã lưu còn nguyên. RC3 (schema 3) không đọc được schema 4: trước khi thử RC4, xuất JSON RC3; khi rollback, xuất JSON RC4, sau đó khôi phục bản sao RC3 và dữ liệu schema 3 đã lưu trước nâng cấp. Không nhập trực tiếp schema 4 vào RC3; kết quả bài tập mới không được chuyển ngược. v4.2 cũng cần bản backup tương ứng.

## Cấu trúc

- dist/core.js: model, migration, ghi/đọc, merge, lịch ôn, Recall.
- dist/study-core.js, exercise-bank.js, exercises.js: engine, ngân hàng và giao diện pilot.
- dist/app.js: khóa giao dịch, router, dashboard, analytics, cài đặt.
- dist/vocab.js: Swipe, thư viện và các phiên học.
- dist/recall.js: giao diện Recall, phản hồi, gợi ý và báo cáo.
- dist/lessons.js: 25 bài học với ví dụ song ngữ bổ sung.
- dist/data.js: nội dung (không kèm file tài liệu nguồn).
- dist/part5.js: module ẩn, lazy-load chỉ khi feature flag part5=true trong tương lai; chưa kiểm thử bật lại.
- dist/style.css, dist/study.css: giao diện hiện có + responsive v5.
- scripts: kiểm thử dữ liệu, unit, VM, Playwright, audit content.

## Phát hành

CI cấu hình kiểm tra khi push main, release/** hoặc PR; job deploy chỉ chạy trên main khi workflow_dispatch có publish=true và mọi kiểm tra đã qua. **Không tự triển khai khi push main.** Không bật publish trước khi hoàn tất QA thực tế và được phê duyệt.

Xem docs/QA-RC4.md (kết quả pilot), docs/QA-RC3.md (lịch sử), docs/QA-RC2.md (lịch sử), docs/QA-RC1.md (lịch sử) và docs/DEVICE-CHECKLIST.md (kiểm thử iPhone/iPad thật). Không coi RC2 đã qua kiểm tra Safari khi chưa chạy hai browser gate và checklist thiết bị.
