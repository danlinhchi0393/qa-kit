import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  return { url: config.url, configured: Object.keys(values[config.url] || {}) };
}

let pending = Promise.resolve();
export function updateEnvironment(input) {
  const next = pending.then(async () => {
    const url = targetUrl(input?.url);
    const updates = input.values || {};
    if (Object.entries(updates).some(([key, value]) => !dataKey.test(key) || typeof value !== 'string' || value.length > 8000)) {
      throw new Error('Dữ liệu kiểm thử không hợp lệ.');
    }
    const saved = await readWorkspaceFile('data.json', {});
    const existing = { ...saved[url] };
    for (const [key, value] of Object.entries(updates)) {
      if (value) existing[key] = value;
      else delete existing[key];
    }
    saved[url] = existing;
    await saveWorkspaceFile('data.json', saved);
    await saveWorkspaceFile('environment.json', { url });
    return { url, configured: Object.keys(existing) };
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
