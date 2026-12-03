---
name: analyze-requirements
description: Phân tích tài liệu yêu cầu Markdown (user story, quy tắc nghiệp vụ, tiêu chí chấp nhận) thành danh sách yêu cầu kiểm thử được, có mã REQ, priority và điểm mơ hồ. Dùng khi đọc tài liệu trong docs/ để chuẩn bị thiết kế test, hoặc khi cần rà soát đặc tả trước khi viết test case, kể cả khi người dùng chỉ nói "phân tích tài liệu", "tách yêu cầu" hay "tìm chỗ mơ hồ".
---
# Analyze Requirements

## Mục tiêu
Biến tài liệu tự do thành danh sách yêu cầu **nguyên tử** (mỗi yêu cầu một hành vi), **kiểm chứng được** và **truy vết được**.
Mỗi REQ phải trả lời được ba câu: kích hoạt bằng hành động nào, quan sát kết quả ở đâu, kiểm bằng dữ liệu nào.

## Quy trình
1. **Giữ định danh feature** do workspace cung cấp. Dùng mô tả hệ thống để hiểu thuật ngữ, vai trò, hành trình chính và tác động khi có lỗi. Mọi yêu cầu và hành vi mong đợi cần có căn cứ trong đặc tả hoặc câu trả lời QC đã xác nhận.
2. **Quét tài liệu** theo thứ tự: bối cảnh → URL/màn hình → user story → quy tắc nghiệp vụ → tiêu chí chấp nhận → bảng thông báo/dữ liệu → ngoài phạm vi. Giữ mã điều khoản nguồn như AC-01 hoặc BR-02 trong nội dung để truy vết.
3. **Tách yêu cầu**:
   - Tách thành nhiều REQ khi các hành vi có điểm kích hoạt hoặc kết quả khác nhau và có thể lỗi độc lập. Giữ các thành phần của cùng một biểu mẫu hay cùng một kết quả trong một REQ nếu chúng được xác minh trong cùng tình huống.
   - Gộp các đoạn mô tả cùng điều kiện và kết quả, kể cả khi xuất hiện ở nhiều mục trong tài liệu.
   - Mỗi quy tắc nghiệp vụ tạo ra ít nhất một REQ.
   - Thông báo lỗi phải được chép **nguyên văn** vào tiêu chí chấp nhận.
   - Kết quả chỉ kiểm được ngoài UI/API (DB, log, email, dịch vụ ngoài) vẫn ghi thành REQ, nhưng tiêu chí chấp nhận nêu rõ cách quan sát để bước sau biết case nào phải kiểm thủ công.
4. **Viết tiêu chí chấp nhận** dạng Given/When/Then hoặc mô tả có kết quả quan sát được (URL, text, trạng thái):
   - Mỗi tiêu chí một kết quả quan sát được, nêu vị trí quan sát (URL, vùng thông báo, trạng thái phần tử).
   - Giữ nguyên mọi con số trong đặc tả (giới hạn độ dài, ngưỡng, định dạng, thời hạn). Thiết kế biên và assertion về sau dựa trên chính các giá trị này.
   - Quy tắc nhiều điều kiện: liệt kê từng nhánh (điều kiện → kết quả), không mô tả chung.
   - Khi đặc tả nêu lỗi hoặc từ chối, ghi thêm điều **không được xảy ra** (không chuyển trang, không tạo bản ghi, không trừ tiền).
5. **Gán priority**:
   - P1: luồng chính, bảo mật, tiền, mất dữ liệu.
   - P2: luồng phụ quan trọng, xử lý lỗi.
   - P3: hiển thị, tiện ích.
   - Xếp theo tác động khi lỗi và mức độ người dùng gặp. Không gán P1 cho phần lớn REQ, vì khi đó priority mất tác dụng chọn việc làm trước.
6. **Phi chức năng**: chỉ ghi khi tài liệu có nhắc (hiệu năng, bảo mật, accessibility...). Không có thì ghi `_Tài liệu không đề cập._`
7. **Điểm cần xác nhận**: hỏi QC trước khi sinh case nếu câu trả lời có thể đổi phạm vi, kết quả mong đợi, quy tắc quyền hoặc ngưỡng nghiệp vụ. Gộp câu hỏi trùng nhau. Ghi điều kiện môi trường vào tiêu chí áp dụng, giá trị QC cần cung cấp vào dữ liệu test. Ví dụ, quy tắc làm tròn tiền cần xác nhận nếu đặc tả mơ hồ. Một mã đơn hàng hoặc mật khẩu QA là dữ liệu chạy test. Khi chưa có cơ sở chọn một kết quả, nêu các khả năng để QC chốt.
   Bảng "Điểm mơ hồ" giữ nguyên các cột trong template; phân loại bằng tiền tố ở đầu ô "Điểm mơ hồ":
   - `[CẦN XÁC NHẬN]` câu trả lời đổi phạm vi, kết quả mong đợi, quyền hoặc ngưỡng. Cột "Giả định đang dùng" ghi `Chưa có` kèm các khả năng (a), (b). Chưa sinh case cho phần bị ảnh hưởng.
   - `[GIẢ ĐỊNH]` có thể tiếp tục với một giả định hợp lý. Ghi giả định cụ thể; case sinh từ đây gắn `[ASSUMPTION]`.
   - `[ĐÃ XÁC NHẬN]` QC đã trả lời. Ghi câu trả lời vào cột "Giả định đang dùng" và cập nhật REQ liên quan.
   - Không hỏi điều đặc tả đã nói rõ, và không hỏi về chi tiết triển khai giao diện.

## Không làm
- Không thêm hành vi từ kinh nghiệm chung khi tài liệu không nói.
- Không đưa locator, HTML hay chi tiết triển khai vào REQ.
- Không diễn đạt lại thông báo lỗi, tên nút, tên trường: chép nguyên văn.
- Không đổi heading hay thêm cột vào template, vì validator, reporter và QA Kit parse theo template.

## Checklist chất lượng (tự kiểm trước khi xong)
- [ ] Không có REQ nào mà tài liệu không nói tới.
- [ ] Mỗi REQ có một kết quả quan sát được và nêu chỗ quan sát.
- [ ] Mọi con số, thông báo lỗi, tên nút/trường khớp nguyên văn tài liệu.
- [ ] Mỗi quy tắc nghiệp vụ có ít nhất một REQ; mỗi REQ giữ mã điều khoản nguồn.
- [ ] Không có hai REQ cùng điều kiện và cùng kết quả.
- [ ] Priority phân bố hợp lý, không dồn hết vào P1.
- [ ] Mọi điểm mơ hồ có tiền tố phân loại; câu hỏi trùng đã gộp.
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
| A1 | [CẦN XÁC NHẬN] ... | Chưa có. Khả năng: (a) ... (b) ... |
| A2 | [GIẢ ĐỊNH] ... | ... |

## Ngoài phạm vi
- ...
```

Ví dụ hoàn chỉnh: `requirements/saucedemo-login.md`.
