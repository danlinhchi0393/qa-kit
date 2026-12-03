---
name: write-playwright-test
description: Viết Playwright test bằng TypeScript từ test case Markdown theo Page Object Model, fixture, locator ưu tiên role/label/test-id và web-first assertion; xác minh locator trên site thật và chạy thử. Dùng khi chuyển test-cases/ thành tests/*.spec.ts.
---
# Write Playwright Test

Đọc thêm: `references/conventions.md` (bắt buộc).

## Quy trình
1. **Đọc test case** `test-cases/<feature>.md`. Mỗi `### TC-...` tương ứng một `test()`.
2. **Khảo sát code sẵn có**: `src/pages/`, `src/fixtures/index.ts`, `src/utils/test-data.ts`. Ưu tiên dùng lại.
3. **Xác minh locator trên site thật**, dùng một trong các cách sau, xếp theo thứ tự ưu tiên:
   - Nếu tool có Playwright MCP / browser: mở trang và đọc accessibility snapshot.
   - Viết một test nháp tạm `tests/_probe.spec.ts` gọi `await page.goto(...)` rồi chạy `npx playwright test tests/_probe.spec.ts`. Khi test fail, Playwright sinh `error-context.md` chứa ARIA snapshot của trang trong `test-results/artifacts/`. Đọc file đó để lấy role và name chính xác. **Xóa file probe khi xong.**
   - `npx playwright codegen <url>` chỉ dùng khi chạy tương tác.
4. **Viết/mở rộng Page Object** trong `src/pages/<Name>Page.ts` (kế thừa `BasePage`), export qua `src/pages/index.ts`, đăng ký fixture trong `src/fixtures/index.ts`.
5. **Viết spec** `tests/<feature>.spec.ts`.
6. **Kiểm tra**: `npx tsc --noEmit`, rồi `npx playwright test tests/<feature>.spec.ts`.
7. **Phân tích fail**:
   - Do script (locator sai, thiếu chờ, data sai) thì sửa và chạy lại, tối đa 3 vòng.
   - Do sản phẩm (hành vi khác tài liệu) thì giữ assertion theo tài liệu, bọc bằng `test.fail()` và thêm comment `// PRODUCT-BUG?: ...`.

## Khung spec

```ts
import { test, expect } from '../src/fixtures';
import { users } from '../src/utils/test-data';

test.describe('<feature>', () => {
  test.beforeEach(async ({ loginPage }) => {
    await loginPage.goto();
  });

  test('TC-XXX-001 <Tiêu đề>', { tag: ['@P1', '@smoke'] }, async ({ page, loginPage }) => {
    // Arrange – Act – Assert
  });
});
```

Ví dụ hoàn chỉnh: `tests/saucedemo-login.spec.ts`, `src/pages/LoginPage.ts`.
