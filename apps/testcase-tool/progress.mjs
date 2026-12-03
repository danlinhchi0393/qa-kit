import { readFile, readdir, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { fileURLToPath } from 'node:url';
import { readWorkspaceFile } from './workspace.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const displayPath = path => relative(root, path).replaceAll('\\', '/');
const isCaseTitle = title => typeof title === 'string' && /^TC-[A-Z0-9]+-\d{3}\s+\S/.test(title);
const outcomes = { expected: 'Pass', unexpected: 'Fail', flaky: 'Flaky', skipped: 'Skip' };
const severity = ['Fail', 'Flaky', 'Pass', 'Skip'];
const failedAttempts = new Set(['failed', 'timedOut', 'interrupted']);
const imageTypes = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };

function imageLocation(file) {
  if (typeof file !== 'string' || file.includes('\\') || file.split('/').some(part => part === '.' || part === '..')) return null;
  const match = /^(test-results|reports\/[^/]+\/artifacts)\/.+\.(png|jpe?g)$/i.exec(file);
  if (!match) return null;
  return { folder: match[1], contentType: imageTypes[match[2].toLowerCase()] };
}

export async function readFailureImage(file) {
  const location = imageLocation(file);
  if (!location) return null;
  try {
    const path = await realpath(join(root, file));
    const inside = relative(await realpath(root), path).replaceAll('\\', '/');
    if (!inside.startsWith(location.folder + '/')) return null;
    const info = await stat(path);
    if (!info.isFile() || info.size > 12 * 1024 * 1024) return null;
    const data = await readFile(path);
    const valid = location.contentType === 'image/png'
      ? data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
      : data[0] === 255 && data[1] === 216 && data[2] === 255;
    return valid ? { data, contentType: location.contentType } : null;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR' || error.code === 'EINVAL') return null;
    throw error;
  }
}

function failureDetails(test, file) {
  const attempt = test.results?.findLast(result => failedAttempts.has(result.status));
  const message = (attempt?.errors?.map(error => error?.message).filter(Boolean).join('\n') || attempt?.error?.message || '');
  const clean = stripVTControlCharacters(message).trim();
  const locator = /^Locator:\s*(.+)$/m.exec(clean)?.[1];
  const timeout = /^Timeout:\s*(.+)$/m.exec(clean)?.[1];
  const summary = /element\(s\) not found/i.test(clean) && locator
    ? 'Không tìm thấy phần tử ' + locator + (timeout ? ' trong ' + timeout : '') + '.'
    : clean.split(/\r?\n/).find(line => line.trim()) || 'Playwright đánh dấu Fail nhưng không ghi thông báo lỗi.';
  const space = file === 'test-results/results.json' ? 'test-results' : file.replace(/\/results\.json$/, '/artifacts');
  const screenshot = attempt?.attachments?.flatMap(attachment => {
    if (typeof attachment?.path !== 'string' || !['image/png', 'image/jpeg'].includes(attachment.contentType)) return [];
    const path = displayPath(isAbsolute(attachment.path) ? attachment.path : resolve(root, attachment.path));
    return imageLocation(path)?.folder === space ? ['/api/failure-image?file=' + encodeURIComponent(path)] : [];
  })[0];
  return { summary: summary.slice(0, 300), details: clean.slice(0, 1800), screenshot };
}

async function entries(directory, recursive = false) {
  try {
    return await readdir(directory, { withFileTypes: true, recursive });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function specTitles(ts, file, content) {
  const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true);
  const titles = new Set();
  function visit(node) {
    if (ts.isCallExpression(node)) {
      const call = node.expression.getText(source);
      const title = node.arguments[0];
      if (/^test(?:\.(?:only|skip|fixme|fail))?$/.test(call) && title && ts.isStringLiteralLike(title) && isCaseTitle(title.text)) {
        titles.add(title.text.trim());
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return titles;
}

function matchingResults(suites, report, results) {
  for (const suite of suites || []) {
    for (const spec of suite.specs || []) {
      if (!isCaseTitle(spec.title)) continue;
      const title = spec.title.trim();
      const current = results.get(title);
      if (current && current.time > report.time) continue;
      const status = severity.find(value => spec.tests.some(test => outcomes[test.status] === value));
      if (!status) continue;
      if (!current || current.file !== report.file ||
          severity.indexOf(status) < severity.indexOf(current.status)) {
        const failure = status === 'Fail' ? failureDetails(spec.tests.find(test => outcomes[test.status] === status), report.file) : undefined;
        results.set(title, { ...report, status, failure });
      }
    }
    matchingResults(suite.suites, report, results);
  }
}

export async function loadProgress() {
  const { default: ts } = await import('typescript');
  const scripts = new Map();
  const specFiles = (await entries(join(root, 'tests'), true)).filter(entry => entry.isFile() && /\.spec\.[cm]?[jt]s$/.test(entry.name));
  await Promise.all(specFiles.map(async entry => {
    const path = join(entry.parentPath, entry.name);
    for (const title of specTitles(ts, path, await readFile(path, 'utf8'))) {
      scripts.set(title, [...(scripts.get(title) || []), displayPath(path)].sort());
    }
  }));
  const reportRoot = join(root, 'reports');
  const reportFiles = [
    join(root, 'test-results', 'results.json'),
    ...(await entries(reportRoot)).filter(entry => entry.isDirectory()).map(entry => join(reportRoot, entry.name, 'results.json')),
  ];
  const results = new Map();
  for (const path of reportFiles) {
    let report;
    try {
      report = JSON.parse(await readFile(path, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT' || error instanceof SyntaxError) continue;
      throw error;
    }
    const time = Date.parse(report.stats?.startTime);
    if (Number.isFinite(time)) matchingResults(report.suites, { time, file: displayPath(path) }, results);
  }
  const plans = Object.values(await readWorkspaceFile('scripts.json', {}));
  return {
    scripts: Object.fromEntries(scripts),
    results: Object.fromEntries(results),
    requirements: Object.fromEntries(plans.map(plan => [plan.title, plan.keys])),
    signatures: Object.fromEntries(plans.map(plan => [plan.title, plan.signature])),
    authRoles: Object.fromEntries(plans.filter(plan => plan.role).map(plan => [plan.title, plan.role])),
  };
}
