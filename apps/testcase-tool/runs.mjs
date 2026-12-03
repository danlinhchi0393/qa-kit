import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { authKeys, caseSignature, parseMarkdown, sessionRole, validate } from './markdown.mjs';
import { loadProgress } from './progress.mjs';
import { readInputs, readWorkspaceFile, targetUrl } from './workspace.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
dotenv.config({ path: join(root, '.env') });
const reports = join(root, 'reports');
const require = createRequire(import.meta.url);
const modes = new Set(['all', 'selected', 'repeat', 'failed']);
const active = new Map();
let starting = false;
const escapeRegex = value => value.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&');
const runId = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
const folder = id => join(reports, 'ui-run-' + id);
const loadJson = async path => JSON.parse(await readFile(path, 'utf8'));

export async function getRun(id) {
  if (!runId(id)) return null;
  if (active.has(id)) return active.get(id);
  try {
    const run = await loadJson(join(folder(id), 'run.json'));
    if (run.status === 'running') return { ...run, status: 'error', error: 'Lượt chạy bị gián đoạn khi máy chủ dừng.' };
    return run;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function listRuns() {
  const entries = await readdir(reports);
  const runs = await Promise.all(entries.filter(name => name.startsWith('ui-run-')).map(name => getRun(name.slice(7))));
  return runs.filter(Boolean).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 25);
}

async function runPlaywright(run, files, inputs, auth) {
  const directory = folder(run.id);
  const browserCache = join(root, 'node_modules', '.cache', 'ms-playwright');
  const env = {
    ...process.env,
    HEYWORD_QA_LOGIN_ONE_ACCOUNT_URL: run.url,
    BASE_URL: new URL(run.url).origin,
    QA_KIT_TARGET_URL: run.url,
    QA_KIT_INPUTS: JSON.stringify(inputs),
    QA_KIT_AUTH: JSON.stringify(auth),
    PLAYWRIGHT_HTML_OUTPUT_DIR: join(directory, 'html'),
    PLAYWRIGHT_HTML_OPEN: 'never',
    PLAYWRIGHT_JSON_OUTPUT_FILE: join(directory, 'results.json'),
  };
  if (run.url !== 'https://heywordvocab.com/test-login' && run.url !== process.env.HEYWORD_QA_LOGIN_ONE_ACCOUNT_URL) {
    env.HEYWORD_TEST_PASSWORD = '';
  }
  if (inputs.QA_LOGIN_USERNAME) env.HEYWORD_TEST_USER = inputs.QA_LOGIN_USERNAME;
  if (inputs.QA_LOGIN_PASSWORD) env.HEYWORD_TEST_PASSWORD = inputs.QA_LOGIN_PASSWORD;
  if (!env.PLAYWRIGHT_BROWSERS_PATH && existsSync(browserCache)) env.PLAYWRIGHT_BROWSERS_PATH = browserCache;
  const grep = '(?:^|\\s)(?:' + run.titles.map(escapeRegex).join('|') + ')(?= @|$)';
  const patterns = files.map(file => file.split('/').map(escapeRegex).join('[\\\\/]') + '$');
  const args = [
    require.resolve('@playwright/test/cli'), 'test', ...patterns, '--grep', grep, '--project=chromium',
    '--workers=1', '--global-timeout=600000', '--reporter=list,html,json', '--output', join(directory, 'artifacts'),
  ];
  const exitCode = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: root, env, stdio: 'ignore', windowsHide: true });
    child.once('error', reject);
    child.once('close', resolve);
  });
  const { stats, errors } = await loadJson(join(directory, 'results.json'));
  const { expected, unexpected, flaky, skipped, duration } = stats;
  run.counts = { pass: expected, fail: unexpected, flaky, skip: skipped };
  run.duration = duration;
  run.hasReport = existsSync(join(directory, 'html', 'index.html'));
  if (expected + unexpected + flaky + skipped !== run.titles.length || errors?.length || (exitCode !== 0 && !unexpected)) {
    throw new Error('Playwright không hoàn thành đúng danh sách đã chọn. Xem báo cáo của lượt chạy.');
  }
  run.status = 'complete';
}

export async function startRun(input) {
  if (starting || active.size) throw new Error('Đang có lượt chạy. Hãy đợi lượt đó hoàn tất.');
  if (!modes.has(input?.mode) || typeof input.markdown !== 'string' || !Number.isSafeInteger(input.version) || input.version < 1) {
    throw new Error('Thiếu bản Markdown đã duyệt.');
  }
  starting = true;
  try {
    const parsed = parseMarkdown(input.markdown);
    if (parsed.cases.some(validate)) throw new Error('Bản đã duyệt có test case không hợp lệ.');
    const { scripts, results, signatures, authRoles, requirements } = await loadProgress();
    const stale = new Set(parsed.cases.filter(item => {
      const title = item.id + ' ' + item.title;
      const previous = signatures[title];
      return (previous && previous !== caseSignature(item)) || (authRoles[title] || '') !== sessionRole(item);
    }).map(item => item.id + ' ' + item.title));
    const approved = new Set(parsed.cases.map(item => item.id + ' ' + item.title));
    let titles = [...approved];
    let url;
    if (input.mode === 'repeat') {
      const previous = await getRun(input.previousId);
      if (!previous || previous.code !== parsed.code || previous.status === 'running') throw new Error('Không tìm thấy lượt chạy trước của bộ này.');
      if (previous.titles.some(title => !approved.has(title) || !scripts[title]?.length || stale.has(title))) {
        throw new Error('Lượt trước có case đã thay đổi hoặc thiếu script. Hãy chọn lại từ bản duyệt hiện tại.');
      }
      titles = previous.titles;
      url = targetUrl(previous.url);
    } else {
      url = targetUrl(input.url);
      if (input.mode === 'selected') {
        if (!Array.isArray(input.titles) || input.titles.some(title => !approved.has(title) || !scripts[title]?.length || stale.has(title))) {
          throw new Error('Danh sách chọn chứa case chưa duyệt hoặc thiếu script.');
        }
        titles = [...new Set(input.titles)];
      } else if (input.mode === 'failed') {
        titles = titles.filter(title => results[title]?.status === 'Fail');
      }
    }
    titles = titles.filter(title => scripts[title]?.length && !stale.has(title));
    const profiles = (await readWorkspaceFile('environment.json', {})).auth?.[url] || {};
    const casePlan = title => authRoles[title];
    const needed = title => [...(requirements[title] || []), ...(casePlan(title) ? authKeys(casePlan(title)) : [])];
    const inputs = await readInputs(url, [...new Set(titles.flatMap(needed))]);
    const missing = titles.flatMap(title => needed(title)
      .filter(key => !Object.hasOwn(inputs, key)).map(key => ({ title, key })));
    const noProfile = titles.filter(title => casePlan(title) && !Object.hasOwn(profiles, casePlan(title)));
    if (noProfile.length && (input.mode === 'repeat' || input.mode === 'selected')) {
      throw new Error('Chưa cấu hình vai trò đăng nhập: ' + [...new Set(noProfile.map(casePlan))].join(', ') + '.');
    }
    if (missing.length && (input.mode === 'repeat' || input.mode === 'selected')) {
      throw new Error('Thiếu dữ liệu: ' + [...new Set(missing.map(item => item.key))].join(', ') + '.');
    }
    const blocked = new Set([...missing.map(item => item.title), ...noProfile]);
    titles = titles.filter(title => !blocked.has(title));
    if (!titles.length) throw new Error('Không có case đủ điều kiện cho thao tác này.');
    if (titles.some(title => scripts[title].length !== 1)) throw new Error('Có case trùng tên ở nhiều spec. Cần giữ một script cho mỗi case trước khi chạy.');
    const files = [...new Set(titles.flatMap(title => scripts[title]))];
    const run = {
      id: randomUUID(), code: parsed.code, version: input.version, mode: input.mode,
      startedAt: new Date().toISOString(), status: 'running', url, titles, blocked: blocked.size,
    };
    await mkdir(folder(run.id), { recursive: true });
    await Promise.all([
      writeFile(join(folder(run.id), 'approved.md'), input.markdown),
      writeFile(join(folder(run.id), 'run.json'), JSON.stringify(run)),
    ]);
    active.set(run.id, run);
    const selectedInputs = Object.fromEntries([...new Set(titles.flatMap(needed))].map(key => [key, inputs[key]]));
    const selectedAuth = Object.fromEntries([...new Set(titles.map(casePlan).filter(Boolean))].map(role => [role, profiles[role]]));
    void runPlaywright(run, files, selectedInputs, selectedAuth).catch(error => {
      run.status = 'error';
      run.error = error.code === 'ENOENT' ? 'Playwright không ghi kết quả. Kiểm tra cấu hình và Chromium.' : error.message;
    }).finally(async () => {
      run.finishedAt = new Date().toISOString();
      try { await writeFile(join(folder(run.id), 'run.json'), JSON.stringify(run)); }
      finally { active.delete(run.id); }
    }).catch(error => console.error('Không lưu được lượt chạy:', error.code || 'unknown'));
    return run;
  } finally {
    starting = false;
  }
}

export async function readHtmlReport(id) {
  if (!runId(id)) return null;
  try { return await readFile(join(folder(id), 'html', 'index.html')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
