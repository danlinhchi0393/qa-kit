---
name: design-test-cases
description: Thiết kế test case thủ công từ danh sách yêu cầu bằng kỹ thuật Equivalence Partitioning, Boundary Value Analysis, Decision Table, State Transition và Error Guessing; output có ID, priority, type và ma trận truy vết, viết sao cho tự động hóa được bằng Playwright. Dùng khi chuyển requirements/ thành test-cases/, hoặc khi cần thêm, bổ sung, rà soát test case cho một feature, kể cả khi người dùng chỉ nói "viết test case" hay "thêm case biên".
---
# Design Test Cases

## Chọn kỹ thuật theo loại yêu cầu

| Loại yêu cầu | Kỹ thuật | Ví dụ |
|---|---|---|
| Trường nhập có miền giá trị | **EP** + **BVA** | độ dài 6–20 → test 5, 6, 20, 21; rỗng |
| Nhiều điều kiện kết hợp | **Decision table** | username đúng/sai × password đúng/sai |
| Trạng thái thay đổi theo hành động | **State transition** | chưa đăng nhập → đã đăng nhập → đăng xuất |
| Luồng nghiệp vụ nhiều bước | **Use case / scenario** | thêm giỏ → checkout → thanh toán |
| Kinh nghiệm | **Error guessing** | khoảng trắng đầu/cuối, ký tự đặc biệt, double click, back button |

Từ ba tham số trở lên, không liệt kê hết tổ hợp: chọn tổ hợp đại diện, mỗi giá trị xuất hiện ít nhất một lần và giữ các tổ hợp có rủi ro cao. Trường `Technique` ghi đúng kỹ thuật đã dùng; kết hợp bằng dấu `+` (ví dụ `EP+BVA`).

## Quy tắc thiết kế
- Bao phủ mỗi REQ thuộc phạm vi bằng ít nhất một tình huống xác minh hành vi quy định. Thêm case lỗi, biên hoặc chuyển trạng thái khi có quy tắc tương ứng và tình huống mới giúp phát hiện loại lỗi khác.
- Một TC kiểm **một mục tiêu**. Nếu cùng điều kiện, thao tác, dữ liệu và kết quả xác minh được nhiều REQ, dùng một TC và liệt kê đủ mã REQ. Tách case khi thay đổi dữ liệu làm đổi nhánh nghiệp vụ hoặc kết quả mong đợi.
- **Priority** thừa hưởng từ REQ (có thể hạ một bậc với case biên ít rủi ro).
- **Type**: `smoke` cho hành trình quan trọng nhất và có thể kiểm tra nhanh, còn lại là `regression`. Smoke chiếm khoảng 10–20% số case, mỗi case độc lập và chạy nhanh.
- TC dựa trên giả định ở mục "Điểm mơ hồ" (`[GIẢ ĐỊNH]`) thì thêm `[ASSUMPTION]` vào cuối tiêu đề. Không sinh case cho phần còn `[CẦN XÁC NHẬN]`.
- Dùng mô tả hệ thống để xếp ưu tiên trong phạm vi đặc tả. Với bán hàng, ưu tiên số tiền, tồn kho và trạng thái đơn. Với học tiếng Anh, ưu tiên kết quả đánh giá và tiến độ học. Với logistics, ưu tiên điều kiện chuyển trạng thái và tính nhất quán giữa mốc theo dõi. Chỉ tạo những tình huống có căn cứ trong đặc tả hoặc xác nhận của QC.
- ID: `TC-<CODE>-NNN`, dùng cùng `<CODE>` với REQ.

## Viết để tự động hóa được
Test case này sẽ được chuyển thành script Playwright. Viết sao cho người khác (hoặc agent) dịch được sang code mà không phải đoán.

### Tiêu đề
Động từ + đối tượng + điều kiện phân biệt, duy nhất, tối đa khoảng 100 ký tự, không dùng dấu nháy hay backtick (tiêu đề đi vào tên test). Ví dụ `Đăng nhập thất bại khi mật khẩu sai`, không phải `Test login`.

### Precondition
- Mô tả trạng thái cần có trước khi chạy, mỗi ý một nhãn:
  - `[SESSION]` đã đăng nhập vai trò nào, hoặc chưa đăng nhập.
  - `[STATE]` dữ liệu hoặc trạng thái phải có (giỏ hàng có 1 sản phẩm, tài khoản bị khóa).
  - `[ENV]` điều kiện môi trường hoặc triển khai (cấu hình, cờ tính năng, giờ hệ thống). Điều kiện cần thay đổi cấu hình triển khai thì ghi ở đây, không đưa vào Data.
- Nếu vai trò có mã tương ứng trong cấu hình QA Kit, dùng [SESSION: mã-vai-trò] trên một dòng riêng để gắn fixture phiên. Case kiểm tra chức năng đăng nhập bắt đầu với phiên trống.
- Mỗi case **độc lập**: không dựa vào kết quả hay dữ liệu do case khác tạo ra, chạy đúng khi đứng một mình và khi chạy song song. Case làm thay đổi dữ liệu dùng dữ liệu riêng. Nếu đặc tả hoặc QC đã chốt thao tác khôi phục, ghi trong Precondition bằng nhãn [TEARDOWN] và nêu rõ cách xác định tài nguyên do chính case tạo. Nếu chưa có cách khôi phục, nêu ràng buộc dữ liệu hoặc điều kiện môi trường để QC quyết định.
- Không có điều kiện thì ghi `Không có`.

### Data
- Dạng `tên=giá_trị`, các mục cách nhau bằng `; ` trên một dòng. Ví dụ: `username=standard_user; password=STANDARD_PASSWORD`.
- Giá trị QC cần cung cấp (tài khoản riêng, mật khẩu, mã đơn, URL môi trường): viết bằng tên `UPPER_SNAKE_CASE` đặt theo ý nghĩa nghiệp vụ (`LOCKED_USER`, `STANDARD_PASSWORD`), dùng nhất quán trong mọi case. Tên chứa `PASSWORD`, `TOKEN` hoặc `SECRET` là bí mật.
- Giá trị công khai trong đặc tả (tài khoản demo, chuỗi cần nhập): ghi literal, không viết toàn chữ hoa kèm gạch dưới để khỏi nhầm với tên tham chiếu.
- Giá trị phải duy nhất mỗi lần chạy (email đăng ký, tên bản ghi): thêm `(duy nhất mỗi lần chạy)`.
- Case biên ghi giá trị biên cụ thể, ví dụ `password=chuỗi 20 ký tự "aaaaaaaaaaaaaaaaaaaa"`. Không ghi `dữ liệu hợp lệ`.
- Tách điều kiện triển khai ra khỏi dữ liệu có thể nhập trên UI và ghi rõ ở Precondition.

### Steps
- Mỗi bước **một hành động người dùng**, bắt đầu bằng động từ (Mở, Nhập, Chọn, Nhấn).
- Gọi phần tử bằng đúng tên hiển thị trong đặc tả, đặt trong ngoặc kép: nhấn nút "Login", nhập vào ô "Username". Tên này là căn cứ để chọn locator, nên không đoán và không đổi tên.
- Không có bước kiểm tra trong Steps: mọi kiểm tra nằm ở Expected.
- Không mô tả locator, HTML hay CSS. Tối đa khoảng 10 bước; dài hơn thì tách case hoặc chuyển phần chuẩn bị sang Precondition.

### Expected
- Liệt kê từng kết quả quan sát được, cách nhau bằng `; `, mỗi mệnh đề thuộc một loại: **URL** (`URL chứa /inventory`), **text** nguyên văn trong ngoặc kép, **trạng thái phần tử** (hiển thị, ẩn, bật, tắt, giá trị), **số lượng**. Mỗi mệnh đề sẽ thành một assertion.
- Không dùng `hiển thị đúng`, `hoạt động bình thường`, `thành công` mà không nói quan sát được gì.
- Case lỗi hoặc từ chối: ghi thêm điều **không xảy ra** (vẫn ở trang đăng nhập; giỏ hàng không đổi).

## Template
Dùng `templates/test-case.md` trong skill này. Mọi trường `REQ`, `Priority`, `Type`, `Technique`, `Precondition`, `Data`, `Steps`, `Expected` là **bắt buộc**, vì validator và reporter parse các trường này. Không thêm, đổi tên hay đổi thứ tự trường.

## Checklist
- [ ] Mọi REQ xuất hiện trong ma trận truy vết.
- [ ] Không có TC nào thiếu Expected; mọi mệnh đề trong Expected quan sát được.
- [ ] Mỗi case biên hoặc case lỗi có điều kiện và kết quả riêng cần kiểm.
- [ ] Các case cùng mục tiêu, điều kiện và kết quả đã được gộp, kể cả khi truy vết nhiều REQ.
- [ ] Mỗi case chạy được độc lập, không phụ thuộc thứ tự.
- [ ] Mọi giá trị QC cần cung cấp dùng tên `UPPER_SNAKE_CASE` nhất quán; không còn `dữ liệu hợp lệ`.
- [ ] Steps chỉ có hành động, gọi phần tử bằng tên hiển thị; không có bước kiểm tra.
- [ ] Không có case cho điểm còn `[CẦN XÁC NHẬN]`; case dựa trên giả định có `[ASSUMPTION]`.
- [ ] Smoke trong khoảng 10–20%, tiêu đề duy nhất và cụ thể.

Ví dụ hoàn chỉnh: `test-cases/saucedemo-login.md`.
