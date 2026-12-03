# Quy ước code Playwright của project

Các quy ước TypeScript dưới đây áp dụng khi viết hoặc sửa spec thủ công. Khi lập kế hoạch JSON cho QA Kit, dùng đúng thao tác, locator và assertion được liệt kê trong hợp đồng runner. Hành vi cần setup project, API, iframe, tab mới hoặc dialog chỉ đưa vào kế hoạch khi hợp đồng hỗ trợ.

## Locator (theo thứ tự ưu tiên)
1. `getByRole('button', { name: 'Login' })`: gần với người dùng nhất và có lợi cho accessibility.
2. `getByLabel`, `getByPlaceholder`, `getByText` (cho nội dung tĩnh).
3. `getByTestId('...')`: dùng thuộc tính được đặt trong `playwright.config.ts`. Workspace QA Kit mặc định dùng `data-testid`.
4. CSS ngắn, ổn định. **Không** dùng XPath, `nth-child`, class sinh tự động.
- Thu hẹp bằng chuỗi locator: `items.filter({ hasText: 'Backpack' }).getByRole('button')`.
- Không dùng `.first()`, `.last()`, `.nth()` để "cho qua" strict mode. Chỉ dùng khi thứ tự chính là điều cần kiểm và có comment nêu lý do.
- Locator khai báo trong constructor của Page Object dưới dạng `readonly`. Spec không gọi `page.locator(...)` trực tiếp, trừ assertion URL/title.
- Iframe dùng `frameLocator`. Tab mới: bắt bằng `context.waitForEvent('page')` đặt **trước** thao tác mở tab. Dialog: đăng ký `page.once('dialog', ...)` trước thao tác gây ra dialog. Upload dùng `setInputFiles`.

## Chờ và assertion
- Chỉ dùng **web-first assertion**: `await expect(locator).toHaveText(...)`, `toBeVisible()`, `toHaveURL(...)`.
- **Cấm** `page.waitForTimeout`, `force: true`, `expect(await locator.textContent())`.
- Cần chờ network thì dùng `page.waitForResponse(...)` có điều kiện cụ thể. Kết quả đến muộn có chủ đích thì dùng `expect.poll` hoặc `toPass` với timeout nêu rõ, không dùng sleep.
- Thông báo lỗi và nhãn: `toHaveText` với **nguyên văn** trong test case. `toContainText` chỉ khi test case chỉ nêu một phần.
- Test case có nhiều kết quả độc lập thì mỗi kết quả một assertion. Dùng `expect.soft` chỉ khi muốn thấy hết các sai lệch trong một lần chạy; không dùng để che lỗi.
- Case lỗi kiểm cả điều không được xảy ra (URL vẫn ở trang cũ, phần tử không xuất hiện).

## Cấu trúc
- Page Object: một class mỗi trang/thành phần lớn. Method là hành động nghiệp vụ (`login`, `addToCart`) và **không chứa assertion**.
- Fixture: mọi Page Object được inject qua `src/fixtures/index.ts`. Spec import `test, expect` từ đó.
- Test data: `src/utils/test-data.ts`. Thông tin đăng nhập lấy từ `env` (`.env`), không hard-code mật khẩu thật.
- Mỗi test độc lập, không phụ thuộc thứ tự, không chia sẻ state. Chạy được song song.

## Dữ liệu và bí mật
- Tên tham chiếu trong `Data` của test case (`UPPER_SNAKE_CASE`) trùng tên biến trong `.env` và đọc qua `test-data.ts`. Ví dụ `STANDARD_PASSWORD` ↔ `process.env.STANDARD_PASSWORD`.
- Thiếu biến môi trường bắt buộc thì test **thất bại ngay với thông báo nêu tên biến thiếu**, không skip im lặng.
- Bí mật (tên chứa `PASSWORD`, `TOKEN`, `SECRET`) chỉ dùng ở bước nhập liệu; không đưa vào tên test, assertion, `console`, annotation. Không commit `.env`; có `.env.example` chỉ liệt kê tên biến.
- Dữ liệu ghi mới (email, tên bản ghi) sinh duy nhất mỗi lần chạy, ví dụ thêm hậu tố thời gian hoặc mã ngẫu nhiên, để chạy song song và chạy lại không đụng nhau. Dọn dữ liệu đã tạo khi ứng dụng cho phép.

## Đăng nhập và trạng thái
- Đăng nhập một lần bằng project `setup`, lưu `storageState` và tái sử dụng. Spec **không** đăng nhập lại bằng UI, trừ test của chính chức năng đăng nhập.
- Thiết lập dữ liệu đầu vào cho test (giỏ hàng, tài khoản, bản ghi) bằng API hoặc fixture khi ứng dụng cho phép, không dựng bằng chuỗi thao tác UI dài.

## Cấu hình
- `baseURL`, `testIdAttribute`, timeout, `retries`, `workers` đặt trong `playwright.config.ts`, không đặt trong từng test. Không hard-code URL trong spec.
- `retries` chỉ bật ở CI. `trace: 'on-first-retry'`, ảnh chụp và video khi lỗi. Test dùng bí mật cần kiểm tra trace/video trước khi chia sẻ.

## Đặt tên
- File: `tests/<feature>.spec.ts`, `src/pages/<Name>Page.ts`.
- Test: `'<TC-ID> <Tiêu đề trong test case>'`, kèm `{ tag: ['@P1'|'@P2'|'@P3', '@smoke'|'@regression'] }`.
- Giữ `[ASSUMPTION]` trong tên nếu TC có nhãn đó.

## Cấm khác
- `test.only`, `test.skip` hoặc `test.fixme` không có lý do và mã TC kèm theo, `page.pause`, `console.log`, kiểu `any`.
- Điều kiện `if`/`try-catch` trong test để che lỗi hoặc rẽ nhánh theo kết quả. Một test, một đường đi.
- Ánh xạ ngược: mỗi test truy về đúng một TC-ID; spec không thêm kiểm tra ngoài Expected đã duyệt.

## Bug sản phẩm
```ts
test('TC-CART-004 ...', { tag: ['@P1', '@regression'] }, async ({ ... }) => {
  // PRODUCT-BUG?: Badge không giảm khi Remove trong trang giỏ (tài liệu: quy tắc 3)
  test.fail();
  ...
});
```
- **Không bao giờ** sửa Expected hay nới assertion để test qua. Giữ nguyên tiêu chí đã duyệt, đánh dấu `test.fail()` và ghi `PRODUCT-BUG?` kèm căn cứ trong đặc tả.
- Trước khi kết luận lỗi sản phẩm, chạy lại để loại trừ test không ổn định. Phân loại mỗi lần fail vào một nhóm: `PRODUCT-BUG` (hành vi sai so với đặc tả), `SCRIPT` (locator/assertion sai), `DATA-ENV` (dữ liệu, tài khoản, môi trường), `FLAKY` (lúc qua lúc fail với cùng điều kiện).

## Kiểm tra tự động (nên bật)
Quy ước dễ bị vi phạm khi sinh code hàng loạt, nên ép bằng công cụ thay vì chỉ ghi chú:
- `eslint-plugin-playwright` với các luật: `no-wait-for-timeout`, `no-force-option`, `no-element-handle`, `no-conditional-in-test`, `no-skipped-test`, `no-focused-test`, `missing-playwright-await`, `expect-expect`, `prefer-web-first-assertions`, `no-nth-methods`.
- `tsc --noEmit` ở chế độ `strict`.
- Kiểm tra tĩnh: spec không chứa `page.locator(` (trừ ngoại lệ đã nêu), không chứa mật khẩu dạng literal.
