---
name: design-test-cases
description: Thiết kế test case thủ công từ danh sách yêu cầu bằng kỹ thuật Equivalence Partitioning, Boundary Value Analysis, Decision Table, State Transition và Error Guessing; output có ID, priority, type và ma trận truy vết. Dùng khi chuyển requirements/ thành test-cases/.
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

## Quy tắc
- Mỗi REQ có ít nhất 1 TC positive. REQ có điều kiện/lỗi thì thêm TC negative.
- Một TC kiểm **một mục tiêu**. Không gộp nhiều kết quả không liên quan vào một case.
- **Priority** thừa hưởng từ REQ (có thể hạ một bậc với case biên ít rủi ro).
- **Type**: `smoke` cho luồng chính tối thiểu (khoảng 20% số case), còn lại là `regression`.
- TC dựa trên giả định ở mục "Điểm mơ hồ" thì thêm `[ASSUMPTION]` vào cuối tiêu đề.
- Steps mô tả hành vi người dùng. Expected phải quan sát được (text nguyên văn, URL, trạng thái phần tử).
- Data ghi cụ thể giá trị, không ghi chung chung "dữ liệu hợp lệ".
- ID: `TC-<CODE>-NNN`, dùng cùng `<CODE>` với REQ.

## Template
Dùng `templates/test-case.md` trong skill này. Mọi trường `REQ`, `Priority`, `Type`, `Technique`, `Precondition`, `Data`, `Steps`, `Expected` là **bắt buộc**, vì validator và reporter parse các trường này.

## Checklist
- [ ] Mọi REQ xuất hiện trong ma trận truy vết.
- [ ] Không có TC nào thiếu Expected.
- [ ] Có case biên và case negative cho mọi trường nhập.

Ví dụ hoàn chỉnh: `test-cases/saucedemo-login.md`.
