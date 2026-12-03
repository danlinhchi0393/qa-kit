import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readWorkspaceFile } from './workspace.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const displayPath = path => relative(root, path).replaceAll('\\', '/');
const isCaseTitle = title => typeof title === 'string' && /^TC-[A-Z0-9]+-\d{3}\s+\S/.test(title);
const outcomes = { expected: 'Pass', unexpected: 'Fail', flaky: 'Flaky', skipped: 'Skip' };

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
      const statuses = spec.tests.map(test => outcomes[test.status]).filter(Boolean);
      if (!statuses.length) continue;
      const status = ['Fail', 'Flaky', 'Pass', 'Skip'].find(value => statuses.includes(value));
      if (!current || current.file !== report.file ||
          ['Fail', 'Flaky', 'Pass', 'Skip'].indexOf(status) < ['Fail', 'Flaky', 'Pass', 'Skip'].indexOf(current.status)) {
        results.set(title, { ...report, status });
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
