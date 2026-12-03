import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { roleKey } from './markdown.mjs';

export const root = fileURLToPath(new URL('../../', import.meta.url));
const directory = join(root, '.qa-kit');
export const dataKey = /^[A-Z][A-Z0-9_]{2,63}$/;

export async function readWorkspaceFile(name, fallback) {
  try { return JSON.parse(await readFile(join(directory, name), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}

export async function saveWorkspaceFile(name, value) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const temporary = join(directory, randomUUID() + '.tmp');
  await writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  await rename(temporary, join(directory, name));
}

export function targetUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Nhập URL đầy đủ của môi trường.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Dùng URL HTTP hoặc HTTPS không chứa thông tin đăng nhập, tham số hay fragment.');
  }
  return url.href;
}

export async function readEnvironment() {
  const config = await readWorkspaceFile('environment.json', { url: '' });
  const values = await readWorkspaceFile('data.json', {});
  return {
    url: config.url, context: config.context || '', configured: Object.keys(values[config.url] || {}),
    auth: config.auth?.[config.url] || {},
  };
}

function authProfile(input) {
  if (typeof input?.role !== 'string' || !roleKey.test(input.role)) throw new Error('Mã vai trò dùng chữ thường, số và dấu gạch ngang.');
  const fields = ['loginPath', 'successPath', 'usernameLabel', 'passwordLabel', 'submitName'];
  const profile = Object.fromEntries(fields.map(key => {
    if (typeof input[key] !== 'string' || !input[key].trim() || input[key].length > 200) {
      throw new Error('Điền hai đường dẫn và tên hiển thị của các trường đăng nhập.');
    }
    return [key, input[key].trim()];
  }));
  for (const path of [profile.loginPath, profile.successPath]) {
    if (!/^\/(?!\/)[^\s\\?#]*$/.test(path) || new URL(path, 'https://qa-kit.invalid').pathname !== path) {
      throw new Error('Đường dẫn đăng nhập và đích thành công phải là pathname, ví dụ /test-login và /library.');
    }
  }
  if (profile.loginPath === profile.successPath) throw new Error('Đường dẫn sau đăng nhập phải khác trang đăng nhập.');
  return profile;
}

let pending = Promise.resolve();
export function updateEnvironment(input) {
  const next = pending.then(async () => {
    const url = targetUrl(input?.url);
    const current = await readWorkspaceFile('environment.json', {});
    const context = input.context ?? current.context ?? '';
    if (typeof context !== 'string' || context.length > 2500) throw new Error('Mô tả hệ thống tối đa 2.500 ký tự.');
    const updates = input.values || {};
    if (Object.entries(updates).some(([key, value]) => !dataKey.test(key) || typeof value !== 'string' || value.length > 8000)) {
      throw new Error('Dữ liệu kiểm thử không hợp lệ.');
    }
    const saved = await readWorkspaceFile('data.json', {});
    const auth = { ...current.auth };
    if (input.auth !== undefined) {
      const profile = authProfile(input.auth);
      auth[url] = { ...auth[url], [input.auth.role]: profile };
    }
    const existing = { ...saved[url] };
    for (const [key, value] of Object.entries(updates)) {
      if (value) existing[key] = value;
      else delete existing[key];
    }
    saved[url] = existing;
    await saveWorkspaceFile('data.json', saved);
    await saveWorkspaceFile('environment.json', { url, context: context.trim(), auth });
    return { url, context: context.trim(), configured: Object.keys(existing), auth: auth[url] || {} };
  });
  pending = next.catch(() => {});
  return next;
}

export async function readInputs(url, keys) {
  const values = (await readWorkspaceFile('data.json', {}))[url] || {};
  return Object.fromEntries(keys.filter(key => Object.hasOwn(values, key)).map(key => [key, values[key]]));
}

export async function saveFeatureFile(slug, name, content) {
  const feature = join(directory, 'features', slug);
  await mkdir(feature, { recursive: true, mode: 0o700 });
  await writeFile(join(feature, name), content, { mode: 0o600 });
}
