---
name: write-playwright-test
description: Lập kế hoạch Playwright JSON cho một test case đã duyệt trong QA Kit. Chuyển Steps, Expected và tham chiếu dữ liệu thành thao tác và assertion mà runner hỗ trợ, theo quy ước trong conventions.md. Dùng bất cứ khi nào cần biến test case đã duyệt thành script tự động, hoặc khi cần quyết định case nào tự động hóa được và case nào phải kiểm thủ công.
---
# Lập kế hoạch Playwright cho QA Kit

QA Kit cung cấp một case đã duyệt, URL mặc định và mô tả hệ thống nếu có. Trả một kế hoạch JSON theo hợp đồng runner. QA Kit kiểm tra kế hoạch và sinh spec TypeScript theo [quy ước Playwright](references/conventions.md).

**Hợp đồng runner** (danh sách hành động, kiểu locator, kiểu assertion, các trường được phép) do QA Kit cung cấp cùng yêu cầu. Chỉ dùng các giá trị trong hợp đồng; không tự thêm trường hay kiểu mới. Cần thứ hợp đồng không có thì chuyển case thành manual và nêu lý do.

## Tổ chức Page Object và fixture

- Mỗi màn hình dùng một Page Object theo đường dẫn. Kiểm tra kho locator được cung cấp và dùng lại bộ locator đang có trước khi đề xuất thêm. Nếu luồng chuyển màn hình bằng click và chưa có bước xác minh URL, chỉ rõ màn hình cho các bước tiếp theo.
- Page Object chịu trách nhiệm định vị và thao tác. Spec giữ trình tự riêng của case và tất cả assertion. QA Kit tạo fixture có kiểu cho Page Object, một file spec cho mỗi TC-ID và lớp dữ liệu dùng chung.
- Đưa việc dựng trạng thái ban đầu có thể thực hiện qua UI vào setup. Dùng teardown khi Precondition đã duyệt có nhãn [TEARDOWN]. Chỉ khôi phục tài nguyên thuộc case hiện tại với dữ liệu và locator xác định. Fixture gọi teardown khi bài test kết thúc, kể cả khi assertion lỗi.
- Khi case đã duyệt gắn [SESSION: mã-vai-trò], QA Kit cấp storageState bằng fixture theo vai trò. Bắt đầu kế hoạch từ màn hình nghiệp vụ. Case kiểm tra chức năng đăng nhập dùng phiên trống. API, DB hoặc thay đổi môi trường vẫn cần được hợp đồng hỗ trợ, nếu chưa có thì ghi lý do manual.

## Quy trình
1. **Đọc và phân loại.** Đọc Precondition, Data, Steps và Expected. Nếu case cần thay đổi cấu hình triển khai, tạo dữ liệu ngoài UI, xem xét trực quan hoặc thao tác runner chưa hỗ trợ, nêu lý do trong trường manual. Ví dụ, mở form thành công không chứng minh môi trường đã cấu hình đúng 50 tài khoản. Nếu runner chỉ kiểm được một phần Expected, trả lý do manual cho case đó và giữ nguyên tiêu chí đã duyệt.
   Ghi lý do manual bằng một nhóm cố định rồi mô tả ngắn: `ENV_CONFIG` (cần đổi cấu hình/môi trường), `EXTERNAL_DATA` (cần dữ liệu tạo ngoài UI), `VISUAL` (cần mắt người), `TIME_DEPENDENT` (phụ thuộc giờ hệ thống), `UNSUPPORTED_ACTION` (runner chưa hỗ trợ), `INSUFFICIENT_SPEC` (đặc tả thiếu để viết assertion).
2. **Dựng điều kiện đầu.** Ánh xạ Precondition: `[SESSION]` dùng trạng thái đăng nhập có sẵn nếu hợp đồng hỗ trợ, không đăng nhập lại bằng UI trừ khi case chính là đăng nhập; `[STATE]` thiết lập bằng cách nhanh và ổn định nhất hợp đồng cho phép, tránh dựng bằng chuỗi thao tác UI dài; `[ENV]` thường làm case thành manual (xem bước 1).
3. **Chọn locator.** Theo thứ tự trong `conventions.md`: vai trò, rồi nhãn/placeholder/text, rồi test ID, cuối cùng CSS ngắn ổn định. Chọn locator rõ nhất cho hành vi, ví dụ xác minh kiểu trường bằng thao tác type khi Expected yêu cầu input văn bản hoặc Password được che.
   - Căn cứ locator chỉ gồm: tên hiển thị trong Steps/Expected/đặc tả, và ảnh chụp cấu trúc trang (accessibility snapshot) nếu QA Kit cung cấp. **Không bịa** test ID, class hay cấu trúc HTML.
   - Một locator phải trỏ tới đúng một phần tử. Nếu tên có thể trùng (nhiều nút "Remove"), thu hẹp bằng chuỗi locator theo ngữ cảnh, không dùng thứ tự `nth`.
   - Không đủ căn cứ để chọn locator chắc chắn thì đánh dấu cần xem lại (trường ghi chú trong hợp đồng) hoặc chuyển manual với `INSUFFICIENT_SPEC`. Không đoán.
4. **Viết assertion.** Mỗi kết quả quan sát được trong Expected phải có assertion tương ứng, và chỉ dùng assertion tự chờ (web-first) của hợp đồng. Đặt assertion sau thao tác tạo ra kết quả. Ví dụ, đăng nhập thành công và chuyển đến /library cần gửi form rồi kiểm tra URL. Hiển thị lỗi yêu cầu kiểm thông báo đúng và cả URL nếu Expected nêu hai điều kiện.

   | Mệnh đề trong Expected | Loại assertion |
   |---|---|
   | URL chứa / bằng ... | kiểm URL (chuỗi hoặc mẫu) |
   | Text nguyên văn "..." | khớp đầy đủ; chỉ dùng "chứa" khi đặc tả chỉ nêu một phần |
   | Hiển thị / ẩn | visible / hidden |
   | Bật / tắt | enabled / disabled |
   | Giá trị ô nhập | value |
   | Số lượng | count |
   | Không xảy ra (không chuyển trang, giỏ không đổi) | kiểm phủ định tương ứng (URL vẫn như cũ, phần tử không xuất hiện) |

   Mỗi assertion ghi rõ mệnh đề Expected mà nó phủ, để đối chiếu đủ số lượng. Không gộp hai kết quả vào một assertion, không bỏ mệnh đề nào.
5. **Chờ.** Không dùng sleep hay timeout cố định. Chỉ dựa vào chờ tự động và assertion. Cần chờ phản hồi mạng thì nêu điều kiện cụ thể (URL, phương thức, trạng thái).
6. **Dữ liệu và bí mật.** Dùng tên tham chiếu đã khai báo trong Data cho giá trị QC cần nhập. Giá trị ví dụ công khai có thể dùng literal. Mật khẩu và token chỉ dùng khi nhập liệu: không đưa vào assertion, tên test, ghi chú hay log. Tên tham chiếu không có giá trị trong môi trường thì kế hoạch phải thất bại rõ ràng, không bỏ qua im lặng.
7. **Độc lập.** Kế hoạch của một case không dựa vào case khác, không dùng chung trạng thái, chạy song song được. Dữ liệu ghi mới dùng giá trị duy nhất mỗi lần chạy.
8. **Không làm yếu tiêu chí.** Không sửa Expected, không nới assertion, không thêm điều kiện để test dễ qua. Nếu hành vi đặc tả và Expected mâu thuẫn nhau hoặc không thể kiểm được, nêu trong ghi chú thay vì đổi tiêu chí.

## Checklist trước khi trả kế hoạch
- [ ] Mọi mệnh đề Expected có đúng một assertion tương ứng, đặt sau thao tác tạo ra kết quả.
- [ ] Mọi thao tác và locator thuộc danh sách hợp đồng runner; không có locator bịa.
- [ ] Không có sleep, không có thao tác ép (force), không có assertion đọc giá trị rồi so sánh thủ công.
- [ ] Giá trị QC cung cấp dùng đúng tên tham chiếu; không có bí mật xuất hiện ngoài bước nhập liệu.
- [ ] Case không phụ thuộc case khác; dữ liệu ghi mới có tính duy nhất.
- [ ] Case manual có mã lý do và mô tả ngắn; phần tự động hóa được của case manual không bị bỏ sót nếu hợp đồng cho phép tách.
- [ ] Tên test và tag đúng `conventions.md` (`<TC-ID> <Tiêu đề>`, giữ `[ASSUMPTION]` nếu có).
