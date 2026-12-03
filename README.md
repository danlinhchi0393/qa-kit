# QA Kit

QA Kit tạo một workspace Playwright cục bộ để QC tải đặc tả, duyệt test case, sinh script, nhập dữ liệu và xem báo cáo từng lượt chạy.

## Cài và chạy

Máy chạy cần Git, Node.js 22 trở lên và Codex CLI đã đăng nhập. Mở PowerShell và chạy:

```powershell
git clone https://github.com/danlinhchi0393/qa-kit.git
cd qa-kit
npm run init -- ../qa-workspace --start
```

Mở URL được in trong terminal, mặc định là `http://127.0.0.1:4173`. Bộ khởi tạo tạo workspace trong thư mục mới hoặc trống và tự cài dependency cùng Chromium. Khi muốn mở lại, chạy `npm run qa` trong thư mục `qa-workspace`.

[Hướng dẫn đầy đủ](docs/qa-kit-workspace-guide.md) trình bày cách cấu hình URL, tải tài liệu, duyệt case, sinh script, nhập dữ liệu QA và đọc kết quả.

Mỗi máy chạy một workspace riêng. Dữ liệu kiểm thử, trạng thái review và kết quả lượt chạy được lưu cục bộ.
