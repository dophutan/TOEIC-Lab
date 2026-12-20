# TOEIC Lab — GitHub Pages Edition

Web app tự học TOEIC với 25 bài học, 39 câu luyện Part 5 tự biên soạn và 18 flashcard từ vựng. Không cần cài thư viện, database hay API key.

## Chạy trên máy tính (VS Code)

Giải nén, mở chính thư mục TOEIC-Lab trong VS Code. Mở `dist/index.html` trực tiếp hoặc sử dụng Live Server. Nếu đã cài Python, có thể chạy:

```bash
python3 -m http.server 8000 --directory dist
```

Mở http://localhost:8000.

## Đưa lên GitHub Pages

1. Tạo một repository mới, ví dụ `TOEIC-Lab` trên GitHub. Để dùng trang public, hãy chọn Public nếu bạn đồng ý công khai mã nguồn. Không thêm README lần đầu để tránh xung đột Git.
2. Tại terminal trong thư mục TOEIC-Lab chạy:

```bash
git init
git add .
git commit -m "Initial TOEIC Lab"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/TOEIC-Lab.git
git push -u origin main
```

Thay YOUR_USERNAME bằng tài khoản GitHub của bạn. Nếu VS Code yêu cầu đăng nhập GitHub, hãy thực hiện đăng nhập theo hướng dẫn của GitHub.

3. Trên repository GitHub, vào **Settings → Pages**.
4. Tại **Build and deployment → Source**, chọn **GitHub Actions**.
5. Vào tab **Actions**, chọn workflow **Deploy TOEIC Lab to GitHub Pages**, rồi chọn **Run workflow** nếu cần chạy lại sau khi vừa bật Pages.
6. Kiểm tra job validate và deploy đều thành công. Mở URL được GitHub hiển thị ở Settings → Pages hoặc link trong deployment workflow. Với tên repo ở ví dụ, URL mặc định có dạng `https://YOUR_USERNAME.github.io/TOEIC-Lab/`.

Mỗi lần chỉnh sửa xong:

```bash
git add .
git commit -m "Update TOEIC Lab"
git push
```

Workflow kiểm tra cấu trúc bài học, đáp án và tài sản static rồi tự triển khai thư mục dist.

Tài liệu chính thức: https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages

## Cấu trúc dự án

```text
TOEIC-Lab/
├── .github/workflows/deploy.yml
├── .gitignore
├── dist/
│   ├── .nojekyll
│   ├── index.html
│   ├── style.css
│   ├── data.js
│   └── app.js
├── scripts/validate.cjs
└── README.md
```

- data.js: nội dung học tập, câu hỏi và flashcard.
- app.js: điều hướng, luyện tập, chấm điểm, sổ tay lỗi sai, thống kê, tùy chọn.
- style.css: thiết kế desktop/mobile và chế độ tối.
- deploy.yml: workflow kiểm tra và triển khai Pages.
- validate.cjs: kiểm tra tự động không cần npm.

Kiểm tra cục bộ (đã cài Node.js):

```bash
node --check dist/app.js
node --check dist/data.js
node scripts/validate.cjs
```

Nếu thêm câu hỏi hoặc bài học, cập nhật số lượng dự kiến trong scripts/validate.cjs hoặc thay đổi phép kiểm tra cho phù hợp. Mọi đường dẫn trang đều dùng hash route và tài sản relative để hỗ trợ URL dưới tên repository.

## Quyền riêng tư và tài liệu học

GitHub Pages công khai có thể được truy cập bởi người khác. Vì vậy, phiên bản này không chứa 25 file PDF gốc, ảnh mind map gốc, thông tin cá nhân hay tiến độ học. Nội dung bài học tóm tắt và câu hỏi tự biên soạn vẫn được giữ nguyên; phần mind map được thay thế bằng sơ đồ HTML về vị trí từ loại.

File ZIP TOEIC Lab bản gốc của bạn vẫn giữ tài liệu riêng. Chỉ đăng tài liệu gốc lên repository nếu bạn có quyền chia sẻ công khai. .gitignore giúp tránh commit file PDF, DOCX, tài liệu riêng và file tiến độ; kiểm tra thủ công trước mỗi lần công khai mã nguồn.

Tiến độ được lưu trong trình duyệt bằng localStorage, không đồng bộ giữa các thiết bị và không phải dữ liệu tài khoản. Có thể xuất/nhập dữ liệu ở Cài đặt. Tiến độ từ app local không tự động chuyển sang GitHub Pages, hãy xuất rồi nhập file JSON.

Câu luyện là nội dung tự biên soạn, không phải đề ETS chính thức. Điểm mục tiêu và tỷ lệ đúng bài luyện không phải điểm TOEIC quy đổi chuẩn.
