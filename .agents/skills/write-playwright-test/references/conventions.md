# Quy ước code Playwright của project

## Locator (theo thứ tự ưu tiên)
1. `getByRole('button', { name: 'Login' })`: gần với người dùng nhất và có lợi cho accessibility.
2. `getByLabel`, `getByPlaceholder`, `getByText` (cho nội dung tĩnh).
3. `getByTestId('...')`: project cấu hình `testIdAttribute: 'data-test'`.
4. CSS ngắn, ổn định. **Không** dùng XPath, `nth-child`, class sinh tự động.
- Thu hẹp bằng chuỗi locator: `items.filter({ hasText: 'Backpack' }).getByRole('button')`.
- Locator khai báo trong constructor của Page Object dưới dạng `readonly`. Spec không gọi `page.locator(...)` trực tiếp, trừ assertion URL/title.

## Chờ và assertion
- Chỉ dùng **web-first assertion**: `await expect(locator).toHaveText(...)`, `toBeVisible()`, `toHaveURL(...)`.
- **Cấm** `page.waitForTimeout`, `force: true`, `expect(await locator.textContent())`.
- Cần chờ network thì dùng `page.waitForResponse(...)` có điều kiện cụ thể.

## Cấu trúc
- Page Object: một class mỗi trang/thành phần lớn. Method là hành động nghiệp vụ (`login`, `addToCart`) và **không chứa assertion**.
- Fixture: mọi Page Object được inject qua `src/fixtures/index.ts`. Spec import `test, expect` từ đó.
- Test data: `src/utils/test-data.ts`. Thông tin đăng nhập lấy từ `env` (`.env`), không hard-code mật khẩu thật.
- Mỗi test độc lập, không phụ thuộc thứ tự, không chia sẻ state. Chạy được song song.

## Đặt tên
- File: `tests/<feature>.spec.ts`, `src/pages/<Name>Page.ts`.
- Test: `'<TC-ID> <Tiêu đề trong test case>'`, kèm `{ tag: ['@P1'|'@P2'|'@P3', '@smoke'|'@regression'] }`.
- Giữ `[ASSUMPTION]` trong tên nếu TC có nhãn đó.

## Bug sản phẩm
```ts
test('TC-CART-004 ...', { tag: ['@P1', '@regression'] }, async ({ ... }) => {
  // PRODUCT-BUG?: Badge không giảm khi Remove trong trang giỏ (tài liệu: quy tắc 3)
  test.fail();
  ...
});
```
