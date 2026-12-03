# Hướng dẫn lấy QA Kit từ GitHub và chạy workspace

QA Kit tạo một project Playwright cục bộ cho từng workspace. QC có thể tải đặc tả, xác nhận yêu cầu, duyệt test case theo đợt, sinh script, nhập dữ liệu kiểm thử và xem báo cáo trên cùng giao diện. Các bước dưới đây dùng PowerShell trên Windows.

## 1. Chuẩn bị

- Có Git và quyền truy cập repo `danlinhchi0393/qa-kit` trên GitHub.
- Có Node.js 22 trở lên, npm, và Codex CLI đã đăng nhập trên máy chạy kit. Kiểm tra xem PowerShell tìm thấy các lệnh chưa.
- Chuẩn bị URL môi trường cần test và tài liệu yêu cầu dạng `.md` hoặc `.txt` tối đa 2 MB. Bạn có thể nhập dữ liệu kiểm thử sau khi kit sinh danh sách case.

```powershell
git --version
node --version
npm --version
codex --version
```

Cần kết nối mạng khi cài dependency, tải Chromium và gọi agent. Trình duyệt kiểm thử cũng cần truy cập được URL môi trường bạn chọn.

### Tìm QA Kit trên GitHub

Mở [repo qa-kit](https://github.com/danlinhchi0393/qa-kit) bằng tài khoản GitHub đã được cấp quyền. Mã nguồn kit nằm trong `apps/testcase-tool/` trên nhánh `main`.

### Clone về máy

Mở PowerShell tại thư mục bạn muốn chứa repo. Dùng URL HTTPS và đăng nhập GitHub khi Git yêu cầu.

```powershell
git clone https://github.com/danlinhchi0393/qa-kit.git
Set-Location qa-kit
git branch --show-current
```

Lệnh cuối cần in `main`. Nếu máy đã cấu hình SSH cho GitHub, có thể dùng địa chỉ `git@github.com:danlinhchi0393/qa-kit.git` thay cho URL HTTPS.

## 2. Tạo workspace mới

Mở PowerShell tại thư mục gốc repo `qa-kit`. Lệnh dưới đây tạo thư mục `qa-workspace` cùng cấp với repo, cài npm dependency, tải Chromium headless rồi chạy máy chủ QA Kit.

```powershell
npm run init -- ../qa-workspace --start
```

Workspace đích cần là thư mục trống hoặc chưa tồn tại. Khi terminal in `http://127.0.0.1:4173`, mở địa chỉ đó trên trình duyệt và giữ PowerShell mở. Nếu cổng `4173` đang được dùng, đặt cổng khác trước khi chạy. Ví dụ sau tạo một workspace riêng tên `qa-workspace-heyword`.

```powershell
$env:PORT = '4322'
npm run init -- ../qa-workspace-heyword --start
```

Mở URL mà terminal in ra. Khi làm tiếp, khởi động QA Kit từ đúng thư mục workspace. Test case và bản duyệt được lưu trong workspace, nên bạn có thể mở lại chúng qua trình duyệt khác trên cùng máy.

### Tạo workspace trước và khởi động sau

Bỏ `--start` nếu muốn tạo và cài workspace trước, rồi mở UI sau.

```powershell
npm run init -- ../qa-workspace
Set-Location ../qa-workspace
npm run qa
```

Chọn **một** trong hai cách tạo cho cùng một thư mục. Khi workspace đã có, mở lại bằng `npm run qa` trong thư mục đó. Dùng `Ctrl+C` ở cửa sổ PowerShell để tắt máy chủ.

### Lấy bản cập nhật của kit

Trong thư mục repo đã clone, kiểm tra mình đang đứng ở nhánh `main`, rồi chạy `git pull --ff-only origin main`. Lệnh này cập nhật bộ khởi tạo trong repo. Workspace cũ là một bản sao riêng, nên bản mới sẽ được dùng khi bạn khởi tạo một workspace mới.

## 3. Lưu môi trường và tải tài liệu

1. Mở tab **Cấu hình chung**, nhập URL đầy đủ của màn hình cần test, thêm **Mô tả hệ thống** nếu có rồi bấm **Lưu cấu hình**. Với đặc tả đăng nhập Heyword, URL ví dụ là `https://heywordvocab.com/test-login`. Chọn URL QA được cấp nếu bạn định chạy case có gửi form hoặc thay đổi dữ liệu.
2. Trong tab **Yêu cầu & tài liệu**, bấm **Tạo tính năng**. Với Heyword, có thể đặt slug `login` và mã `HWL`. Slug dùng chữ thường, số và dấu gạch ngang. Mỗi tính năng dùng một mã riêng gồm 2–10 chữ hoa hoặc số. Mở tính năng rồi chọn file `HEYWORD-TEST-LOGIN-BUSINESS-SPEC.md` trong **Tải yêu cầu và xác nhận**.
3. Bấm **Phân tích tài liệu**. Nếu agent tìm thấy điểm ảnh hưởng đến kết quả mong đợi, nhập câu trả lời cho từng câu. Bạn có thể mở **Yêu cầu đã chuẩn hóa** để kiểm tra hoặc chỉnh nội dung trước khi bấm **Xác nhận và sinh test case**. Khi agent trả về danh sách câu hỏi trống, kit tự chuyển sang bước sinh case.
4. Khi UI báo **Sẵn sàng review**, bấm **Mở danh sách test case** để sang tab **Test case & duyệt**. Tài liệu đầu vào có thể dùng bố cục hiện có. Các thông tin hữu ích nhất là hành vi, điều kiện, thông báo lỗi và kết quả mong đợi.

Dùng ô **Tính năng đang mở** để chuyển tính năng. Lựa chọn này áp dụng khi bạn chuyển giữa các tab tài liệu, test case và báo cáo. Mỗi tính năng có tài liệu, trạng thái review và lịch sử chạy riêng. Nếu tải đặc tả mới vào cùng tính năng, kit giữ phiên bản đặc tả cũ và thêm các case mới vào review.

### Viết mô tả hệ thống

Vài dòng về loại ứng dụng, vai trò, luồng chính và điều quan trọng nhất với người dùng là đủ. Kit lưu mô tả theo workspace và dùng khi phân tích tài liệu, sinh case và lập kế hoạch Playwright. Mọi hành vi mong đợi vẫn cần căn cứ trong đặc tả hoặc xác nhận của QC.

| Hệ thống | Ví dụ thông tin hữu ích |
| --- | --- |
| Web bán hàng | Người mua đặt hàng, nhân viên xử lý đơn. Tổng tiền và trạng thái thanh toán là các điểm quan trọng. |
| Web học tiếng Anh | Học viên làm bài và theo dõi tiến độ. Giáo viên chỉ xem kết quả lớp mình phụ trách. |
| Web logistics | Điều phối viên cập nhật trạng thái kiện hàng. Khách hàng theo dõi tiến độ giao và thời điểm cập nhật. |

Đưa mật khẩu, token và giá trị test vào **Dữ liệu kiểm thử**. Sau khi sinh, dòng tóm tắt cho biết số case có nội dung giống nhau đã được gộp và các mã REQ chưa có case để QC xem lại.

## 4. Review và duyệt từng đợt

1. Trong tab **Test case & duyệt**, bấm tên một case để mở **Chi tiết test case**. Đối chiếu yêu cầu liên kết, điều kiện trước, các bước và kết quả mong đợi. Sửa trực tiếp nếu cần. Bấm **Đóng** hoặc phím Esc để trở về danh sách.
2. Bấm **Chấp nhận case** hoặc tick nhiều dòng rồi bấm **Chấp nhận đã chọn**. Ví dụ, chọn trước hai case kiểm tra ô Username và che ký tự Password.
3. Bấm **Duyệt 2 case** và xác nhận. Nút hiển thị theo số case đã chấp nhận ở thời điểm đó. Hai case chuyển sang **Đã duyệt**. Các case **Chờ review** có thể được xử lý sau.
4. Dùng **Tải Markdown** để lấy bản đã duyệt hoặc **Tải JSON** để xem dữ liệu cấu trúc. Nếu duyệt thêm case ở đợt sau, kit tạo phiên bản mới gồm cả case đã duyệt trước và case vừa duyệt.

Để sửa một case đã duyệt, mở chi tiết case đó rồi bấm **Mở lại case này**. Các case khác vẫn giữ trạng thái hiện tại. Sau khi sửa, bấm **Chấp nhận case**, **Duyệt case này** và **Sinh script case này** ngay trong chi tiết. QA Kit cập nhật spec do kit quản lý cho case đó. Nếu case gắn với spec viết tay, sửa spec đó trực tiếp.

## 5. Sinh script và nhập dữ liệu QC

1. Trong tab **Test case & duyệt**, bấm **Sinh script** ở thanh bản đã duyệt. Kit lập kế hoạch theo từng case và tạo spec TypeScript tại `tests/qa-kit/`. Xem đường dẫn spec trong cột **Script Playwright**. Case cần thao tác ngoài khả năng hiện tại sẽ hiện lý do để bạn xem lại.
2. Trong tab **Chạy test & báo cáo**, mở **Dữ liệu kiểm thử**. Mục này xuất hiện khi case sinh ra cần biến dữ liệu hoặc script yêu cầu thêm giá trị. Bạn có thể xem riêng dữ liệu cho **Case đã duyệt** hoặc chuyển sang **Tất cả case**.
3. Nhập các giá trị yêu cầu. Kit tự lưu khi bạn rời ô, hoặc bạn có thể bấm **Lưu dữ liệu**. Chờ trạng thái **Đã lưu dữ liệu cho môi trường này** trước khi chạy. Các trường như `QA_LOGIN_PASSWORD` dùng ô nhập kiểu mật khẩu.
4. Sau khi lưu, ô có thể trở về trống và hiện gợi ý **Đã lưu**. Kit lưu theo URL môi trường. Nếu đổi URL, kiểm tra lại dữ liệu cho môi trường mới.

Ví dụ, case kiểm tra ô Username có thể dùng dữ liệu mẫu ghi ngay trong case. Case đăng nhập thành công có thể yêu cầu cả `QA_LOGIN_USERNAME` và `QA_LOGIN_PASSWORD`. Với case chỉ kiểm tra việc che ký tự, dùng giá trị mẫu theo phạm vi test đã duyệt.

Dữ liệu nhập trên UI lưu trong file cục bộ `.qa-kit/data.json`, bên ngoài Git. Agent sinh script nhận tên tham chiếu dữ liệu, còn runner nhận giá trị khi chạy. Giữ thư mục `.qa-kit/` trong phạm vi người được phép dùng dữ liệu QA.

### Dùng phiên đăng nhập cho các case bên trong

1. Lưu URL môi trường rồi mở **Phiên đăng nhập theo vai trò**. Thêm một mã như `hoc-vien`. Điền đường dẫn đăng nhập, đường dẫn xác nhận đăng nhập thành công và đúng tên hiển thị của hai trường cùng nút gửi. Với Heyword, có thể dùng `/test-login` và `/library`.
2. Trong **Chi tiết test case**, chọn `hoc-vien` ở **Phiên đăng nhập** rồi duyệt case. Markdown lưu điều kiện dưới dạng `[SESSION: hoc-vien]`. Case kiểm tra chính thao tác đăng nhập dùng **Phiên trống**.
3. Bấm **Sinh script**, sau đó điền `AUTH_HOC_VIEN_USERNAME` và `AUTH_HOC_VIEN_PASSWORD` trong **Dữ liệu kiểm thử**. QA Kit dùng tài khoản đó cho đúng vai trò và môi trường đã chọn.
4. Khi chạy, fixture đăng nhập một lần cho mỗi vai trò trong mỗi Playwright worker. Từng case nhận một browser context mới với bản sao phiên. **Chạy đã chọn** và **Chạy lại case Fail** cũng tự chuẩn bị phiên khi cần.

Phiên chỉ giữ trong bộ nhớ của worker trong lượt chạy. Hỗ trợ hiện tại dành cho form Username/Password có đường dẫn đích xác định. Luồng OAuth, OTP hoặc MFA cần cách thiết lập riêng.

## 6. Chạy và xem báo cáo

Trong tab **Chạy test & báo cáo**, bảng **Kết quả kiểm thử** cho biết kết quả chạy gần nhất và lý do nếu case chưa sẵn sàng chạy. Xem trạng thái duyệt và đường dẫn script ở tab **Test case & duyệt**.

Với case **Fail**, bảng hiển thị tóm tắt lỗi và ảnh Playwright nếu lượt chạy ghi được ảnh. Bấm ảnh để xem kích thước đầy đủ hoặc mở **Chi tiết lỗi Playwright** để xem thêm. Để bật ảnh cho script cũ do kit sinh, bấm **Sinh script** một lần rồi chạy lại. Với script viết tay, cấu hình Playwright dùng `screenshot: 'only-on-failure'`. Các lượt chạy cũ chỉ hiển thị ảnh nếu report đã lưu ảnh khi chạy.

| Thao tác | Phạm vi chạy |
| --- | --- |
| **Chạy tất cả** | Các case đã duyệt, có script và đủ dữ liệu |
| **Chạy đã chọn** | Các case đủ điều kiện mà bạn tick trong bảng |
| **Chạy lại lượt trước** | Cùng danh sách case và URL của lượt trước, nếu case vẫn khớp bản duyệt hiện tại |
| **Chạy lại case Fail** | Các case đủ điều kiện có kết quả gần nhất là **Fail** |

Kiểm tra **URL môi trường** trong **Quản lý chạy test**, bấm thao tác cần dùng và xác nhận số case cùng URL. Chờ lượt chạy kết thúc rồi mở **Lịch sử chạy** để xem phiên bản duyệt, môi trường, số lượng kết quả và nút **Tải báo cáo HTML**. Nút **Làm mới** ở đầu bảng đọc lại kết quả Playwright đã được ghi.

| Kết quả | Ý nghĩa |
| --- | --- |
| **Chưa chạy** | Kit chưa có kết quả Playwright khớp với case |
| **Pass** | Các assertion đạt |
| **Fail** | Playwright ghi nhận lỗi trong lượt chạy |
| **Flaky** | Case lỗi ở một lần chạy và đạt khi thử lại trong cùng lượt |
| **Skip** | Playwright gặp điều kiện bỏ qua case. Mở báo cáo để xem lý do |

## 7. Tìm file và mở lại workspace

| Vị trí trong workspace | Nội dung |
| --- | --- |
| `playwright.config.ts` và `src/fixtures/` | Cấu hình Playwright và fixture dùng chung |
| `src/pages/qa-kit/` | BasePage và Page Object theo màn hình, chứa locator và thao tác dùng chung |
| `src/fixtures/qa-kit.ts` và `src/utils/qa-kit-test-data.ts` | Fixture Page Object có kiểu và lớp đọc dữ liệu theo tên tham chiếu |
| `tests/qa-kit/*.spec.ts` | Một spec cho mỗi case đã duyệt, chứa luồng, assertion và fixture setup/teardown riêng nếu cần |
| `.qa-kit/features/<slug>/` | Các phiên bản đặc tả, yêu cầu, câu trả lời xác nhận, trạng thái review và các bản duyệt của tính năng |
| `.qa-kit/approved/` | Bản Markdown mà kit đã dùng để sinh script |
| `.qa-kit/environment.json` và `.qa-kit/data.json` | URL và dữ liệu QC của workspace |
| `reports/ui-run-<id>/` | Bản duyệt dùng trong lượt chạy, kết quả JSON và `html/index.html` |

Để tiếp tục, khởi động lại cùng workspace và mở tính năng cần dùng. Trình duyệt nhớ tính năng mở gần nhất. Khi cần mang case sang một workspace khác, dùng bản Markdown tải xuống và nút **Nhập Markdown**. Case mới nhập vào **Chờ review**.

Khi case được duyệt có mục `[TEARDOWN]` trong Precondition, kit chỉ sinh cleanup nếu agent lập được kế hoạch để khôi phục đúng phần dữ liệu của case. Các bước setup và teardown chạy qua cùng fixture Playwright. Nếu một file do kit quản lý đã được sửa tay và lần sinh mới cần sửa file đó, kit báo xung đột để QC rà soát. Bấm **Sinh script** với bản đã duyệt để cập nhật spec sinh theo mẫu cũ sang POM. Spec viết tay nằm ngoài các file do kit quản lý vẫn có thể dùng riêng.

Trong workspace, có thể kiểm tra nhanh TypeScript và danh sách spec từ PowerShell:

```powershell
npm run typecheck
npx --no-install playwright test --list
```

Dùng giao diện để chạy với URL và dữ liệu QC đã lưu. Lệnh Playwright trực tiếp cần được cấp riêng các biến môi trường dành cho lượt chạy.

## 8. Xử lý lỗi thường gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| Khởi tạo báo thư mục chưa trống | Đặt tên workspace mới. Nếu thư mục đã có project và đã cài xong, dùng `npm run qa` từ thư mục đó |
| GitHub báo `Repository not found` khi mở hoặc clone | Kiểm tra URL repo, tài khoản đăng nhập và quyền truy cập do chủ repo cấp |
| Clone xong chưa thấy `apps/testcase-tool/` | Kiểm tra `git remote -v` trỏ đến `danlinhchi0393/qa-kit` và `git branch --show-current` in `main` |
| UI không mở hoặc báo cổng đã dùng | Kiểm tra máy chủ còn chạy và mở đúng URL được in. Nếu cần, đặt `$env:PORT = '4322'` rồi chạy lại `npm run qa` |
| Agent không chạy | Kiểm tra `codex --version`, phiên đăng nhập và kết nối mạng. Nếu PowerShell chưa tìm thấy CLI, đặt `CODEX_EXECUTABLE` tới file thực thi trước khi mở QA Kit |
| Cài đặt bị ngắt sau khi workspace đã được tạo | Mở PowerShell trong workspace và chạy các lệnh khôi phục bên dưới |
| **Sinh script** bị khóa | Lưu URL, chấp nhận các case cần làm rồi bấm **Duyệt N case** |
| Case báo **Thiếu dữ liệu** | Nhập đúng trường còn thiếu cho URL đang chạy, lưu và chọn lại case |
| Case báo **Script cần cập nhật** | Duyệt bản chỉnh sửa rồi bấm **Sinh script** để tạo spec tương ứng |
| Case báo **Fail** hoặc **Skip** | Xem lý do trong báo cáo HTML. Sau khi sửa lỗi, dùng **Chạy lại case Fail** cho nhóm Fail hoặc **Chạy đã chọn** cho một case cụ thể |

Để hoàn tất cài đặt dở, chạy các lệnh sau trong workspace đã tạo:

```powershell
npm install
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) 'node_modules/.cache/ms-playwright'
npx --no-install playwright install chromium --only-shell
npm run qa
```
