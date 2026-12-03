---
name: analyze-requirements
description: Phân tích tài liệu yêu cầu Markdown (user story, quy tắc nghiệp vụ, tiêu chí chấp nhận) thành danh sách yêu cầu kiểm thử được, có mã REQ, priority và điểm mơ hồ. Dùng khi đọc tài liệu trong docs/ để chuẩn bị thiết kế test.
---
# Analyze Requirements

## Mục tiêu
Biến tài liệu tự do thành danh sách yêu cầu **nguyên tử** (mỗi yêu cầu một hành vi), **kiểm chứng được** và **truy vết được**.

## Quy trình
1. **Xác định feature code**: viết hoa, ngắn gọn, lấy từ tên file. Ví dụ `saucedemo-login` thành `LOGIN`, `checkout-payment` thành `CHECKOUT`.
2. **Quét tài liệu** theo thứ tự: bối cảnh → URL/màn hình → user story → quy tắc nghiệp vụ → tiêu chí chấp nhận → bảng thông báo/dữ liệu → ngoài phạm vi.
3. **Tách yêu cầu**:
   - Một câu chứa "và"/"hoặc" mô tả hai hành vi khác nhau thì tách làm hai REQ.
   - Mỗi quy tắc nghiệp vụ tạo ra ít nhất một REQ.
   - Thông báo lỗi phải được chép **nguyên văn** vào tiêu chí chấp nhận.
4. **Viết tiêu chí chấp nhận** dạng Given/When/Then hoặc mô tả có kết quả quan sát được (URL, text, trạng thái).
5. **Gán priority**:
   - P1: luồng chính, bảo mật, tiền, mất dữ liệu.
   - P2: luồng phụ quan trọng, xử lý lỗi.
   - P3: hiển thị, tiện ích.
6. **Phi chức năng**: chỉ ghi khi tài liệu có nhắc (hiệu năng, bảo mật, accessibility...). Không có thì ghi `_Tài liệu không đề cập._`
7. **Điểm mơ hồ**: mọi chỗ thiếu thông tin, mâu thuẫn hoặc diễn đạt chung chung ("nhanh", "hợp lệ") đều phải ghi, kèm **giả định đang dùng** để các bước sau không bị chặn.

## Checklist chất lượng (tự kiểm trước khi xong)
- [ ] Không có REQ nào mà tài liệu không nói tới.
- [ ] Mỗi REQ có một kết quả quan sát được.
- [ ] Thông báo lỗi khớp nguyên văn tài liệu.
- [ ] ID liên tục, không trùng: `REQ-<CODE>-001`, `002`...

## Template output (giữ nguyên heading)

```markdown
# Requirements — <feature>

- Nguồn: `docs/<feature>.md`
- Sinh bởi: doc-analyst
- Feature code: `<CODE>`

## Yêu cầu chức năng

| ID | Yêu cầu | Tiêu chí chấp nhận | Priority |
|---|---|---|---|
| REQ-<CODE>-001 | ... | ... | P1 |

## Yêu cầu phi chức năng

| ID | Yêu cầu | Tiêu chí chấp nhận | Priority |
|---|---|---|---|

## Điểm mơ hồ / câu hỏi cho BA

| # | Điểm mơ hồ | Giả định đang dùng |
|---|---|---|
| A1 | ... | ... |

## Ngoài phạm vi
- ...
```

Ví dụ hoàn chỉnh: `requirements/saucedemo-login.md`.
