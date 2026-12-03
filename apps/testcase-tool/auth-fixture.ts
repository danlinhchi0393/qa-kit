import type { Browser, BrowserContext } from '@playwright/test';

type State = Awaited<ReturnType<BrowserContext['storageState']>>;
type Profile = {
  loginPath: string;
  successPath: string;
  usernameLabel: string;
  passwordLabel: string;
  submitName: string;
};
export type SessionLoader = (role: string) => Promise<State>;

export function createSessionLoader(browser: Browser): SessionLoader {
  const profiles: Record<string, Profile> = JSON.parse(process.env.QA_KIT_AUTH || '{}');
  const data: Record<string, string> = JSON.parse(process.env.QA_KIT_INPUTS || '{}');
  const sessions = new Map<string, Promise<State>>();

  async function login(role: string, profile: Profile): Promise<State> {
    const prefix = 'AUTH_' + role.toUpperCase().replaceAll('-', '_') + '_';
    const username = data[prefix + 'USERNAME'];
    const password = data[prefix + 'PASSWORD'];
    if (!username || !password) throw new Error('Thiếu tài khoản QA cho vai trò ' + role + '.');
    const target = new URL(process.env.QA_KIT_TARGET_URL || process.env.BASE_URL || '');
    const at = (url: URL, path: string) => url.origin === target.origin && url.pathname === path;
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto(new URL(profile.loginPath, target.origin).href);
      if (!at(new URL(page.url()), profile.loginPath)) throw new Error('Unexpected login origin or path');
      await page.getByLabel(profile.usernameLabel, { exact: true }).fill(username);
      await page.getByLabel(profile.passwordLabel, { exact: true }).fill(password);
      await Promise.all([
        page.waitForURL(url => at(url, profile.successPath), { timeout: 15_000 }),
        page.getByRole('button', { name: profile.submitName, exact: true }).click(),
      ]);
      return await context.storageState();
    } catch {
      throw new Error('Không tạo được phiên QA cho vai trò ' + role + '. Kiểm tra trang, locator và tài khoản đã cấu hình.');
    } finally {
      await context.close();
    }
  }

  return role => {
    if (!Object.hasOwn(profiles, role)) throw new Error('Chưa cấu hình phiên QA cho vai trò ' + role + '.');
    if (!sessions.has(role)) sessions.set(role, login(role, profiles[role]));
    return sessions.get(role)!;
  };
}
