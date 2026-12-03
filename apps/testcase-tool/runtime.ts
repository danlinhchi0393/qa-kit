import { expect, type Page } from '@playwright/test';

type Selector = { by: 'label' | 'role' | 'text' | 'testId'; name: string; role?: Parameters<Page['getByRole']>[0] };
type Value = { literal: string } | { data: string };
type Step =
  | { op: 'goto' | 'url'; path: string; match?: 'contains' }
  | { op: 'visible' | 'hidden' | 'click' | 'check' | 'uncheck' | 'enabled' | 'disabled'; selector: Selector }
  | { op: 'count'; selector: Selector; count: number }
  | { op: 'fill' | 'value' | 'text' | 'containsText' | 'type'; selector: Selector; value: Value };

function locate(page: Page, selector: Selector) {
  switch (selector.by) {
    case 'label': return page.getByLabel(selector.name, { exact: true });
    case 'role': return page.getByRole(selector.role!, { name: selector.name, exact: true });
    case 'text': return page.getByText(selector.name, { exact: true });
    case 'testId': return page.getByTestId(selector.name);
  }
}

export async function runCase(page: Page, steps: Step[]) {
  const startingUrl = new URL(process.env.QA_KIT_TARGET_URL || process.env.BASE_URL || '');
  const data: Record<string, string> = JSON.parse(process.env.QA_KIT_INPUTS || '{}');
  for (const step of steps) {
    if (step.op === 'goto' || step.op === 'url') {
      const destination = new URL(step.path, startingUrl);
      if (destination.origin !== startingUrl.origin) throw new Error('URL nằm ngoài môi trường đã chọn.');
      if (step.op === 'goto') await page.goto(destination.href);
      else await expect(page).toHaveURL(url => url.origin === destination.origin && (step.match === 'contains'
        ? (url.pathname + url.search + url.hash).includes(step.path)
        : url.pathname === destination.pathname && (!destination.search || url.search === destination.search) &&
          (!destination.hash || url.hash === destination.hash)));
      continue;
    }
    if (!('selector' in step)) throw new Error('Bước test không hợp lệ.');
    if (new URL(page.url()).origin !== startingUrl.origin) throw new Error('Trang đã chuyển ra ngoài môi trường đã chọn.');
    const locator = locate(page, step.selector);
    if (step.op === 'visible') await expect(locator).toBeVisible();
    else if (step.op === 'hidden') await expect(locator).toBeHidden();
    else if (step.op === 'count') await expect(locator).toHaveCount(step.count);
    else if (step.op === 'enabled') await expect(locator).toBeEnabled();
    else if (step.op === 'disabled') await expect(locator).toBeDisabled();
    else if (step.op === 'click') await locator.click();
    else if (step.op === 'check') await locator.check();
    else if (step.op === 'uncheck') await locator.uncheck();
    else if ('value' in step) {
      const value = 'literal' in step.value ? step.value.literal : data[step.value.data];
      if (value === undefined) throw new Error('Thiếu dữ liệu kiểm thử.');
      if (step.op === 'fill') await locator.fill(value);
      else if (step.op === 'value') await expect(locator).toHaveValue(value);
      else if (step.op === 'text') await expect(locator).toHaveText(value);
      else if (step.op === 'containsText') await expect(locator).toContainText(value);
      else await expect(locator).toHaveJSProperty('type', value);
    }
  }
}
