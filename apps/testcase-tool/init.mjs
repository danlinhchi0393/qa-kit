import { spawnSync } from 'node:child_process';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { basePage, dataSource } from './pom-writer.mjs';

const [directory, ...flags] = process.argv.slice(2);
if (!directory || flags.some(flag => !['--start', '--no-install'].includes(flag)) ||
    (flags.includes('--start') && flags.includes('--no-install'))) {
  console.error('Cách dùng: node apps/testcase-tool/init.mjs <thư-mục-trống> [--start | --no-install]');
  process.exit(1);
}

const source = fileURLToPath(new URL('../../', import.meta.url));
const destination = resolve(directory);
const kit = join(destination, 'apps', 'testcase-tool');
await mkdir(destination, { recursive: true });
if ((await readdir(destination)).length) throw new Error('Chọn thư mục trống để khởi tạo QA kit.');

const lockPath = join(source, 'package-lock.json');
const lock = JSON.parse(await readFile(lockPath, 'utf8'));
const dependencies = ['@playwright/test', '@types/node', 'dotenv', 'typescript'];
const manifest = {
  name: 'qa-kit-workspace', version: '1.0.0', private: true, type: 'module',
  engines: { node: '>=22' },
  scripts: { qa: 'node apps/testcase-tool/server.mjs', test: 'playwright test', typecheck: 'tsc --noEmit', report: 'playwright show-report' },
  devDependencies: Object.fromEntries(dependencies.map(name => [name, lock.packages['node_modules/' + name].version])),
};

await mkdir(join(destination, 'src'), { recursive: true });
await Promise.all([
  mkdir(kit, { recursive: true }),
  mkdir(join(destination, 'src', 'fixtures'), { recursive: true }),
  mkdir(join(destination, 'src', 'pages', 'qa-kit'), { recursive: true }),
  mkdir(join(destination, 'src', 'utils'), { recursive: true }),
  ...['docs', 'requirements', 'test-cases', 'tests', 'reports', '.qa-kit'].map(name => mkdir(join(destination, name), { recursive: true })),
]);
const assets = ['agent.mjs', 'app.mjs', 'index.html', 'markdown.mjs', 'progress.mjs', 'runs.mjs',
  'server.mjs', 'style.css', 'script-writer.mjs', 'workspace.mjs', 'features.mjs', 'runtime.ts', 'auth-fixture.ts', 'pom-writer.mjs', 'init.mjs'];
await Promise.all([
  ...assets.map(name => cp(join(source, 'apps', 'testcase-tool', name), join(kit, name))),
  ...['analyze-requirements', 'design-test-cases', 'write-playwright-test'].map(name =>
    cp(join(source, '.agents', 'skills', name), join(destination, '.agents', 'skills', name), { recursive: true })),
  writeFile(join(destination, 'package.json'), JSON.stringify(manifest, null, 2) + '\n'),
  writeFile(join(destination, '.gitignore'), [
    '/.qa-kit/', '/.env', '/.env.*', '/node_modules/', '/reports/', '/playwright-report/', '/test-results/', '',
  ].join('\n')),
  writeFile(join(destination, '.qa-kit', 'environment.json'), '{"url":""}\n'),
  writeFile(join(destination, 'src', 'fixtures', 'index.ts'), "export { test, expect } from '@playwright/test';\n"),
  writeFile(join(destination, 'src', 'pages', 'qa-kit', 'BasePage.ts'), basePage),
  writeFile(join(destination, 'src', 'utils', 'qa-kit-test-data.ts'), dataSource),
  writeFile(join(destination, 'tsconfig.json'), JSON.stringify({
    compilerOptions: {
      target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', strict: true,
      types: ['node'], skipLibCheck: true, noEmit: true,
    },
    include: ['playwright.config.ts', 'tests', 'src', 'apps/testcase-tool/*.ts'],
  }, null, 2) + '\n'),
  writeFile(join(destination, 'playwright.config.ts'), [
    "import { defineConfig, devices } from '@playwright/test';",
    '',
    'export default defineConfig({',
    "  testDir: './tests',",
    '  forbidOnly: Boolean(process.env.CI),',
    "  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/results.json' }]],",
    "  use: { baseURL: process.env.BASE_URL, testIdAttribute: 'data-testid', screenshot: 'only-on-failure' },",
    "  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],",
    '});',
    '',
  ].join('\n')),
]);

function run(command, args, env) {
  const child = spawnSync(command, args, { cwd: destination, env, stdio: 'inherit', shell: command === 'npm' && process.platform === 'win32' });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status || 1);
}

if (!flags.includes('--no-install')) {
  run('npm', ['install', '--no-audit', '--no-fund'], process.env);
  run(process.execPath, ['node_modules/@playwright/test/cli.js', 'install', 'chromium', '--only-shell'], {
    ...process.env, PLAYWRIGHT_BROWSERS_PATH: join(destination, 'node_modules', '.cache', 'ms-playwright'),
  });
}
console.log('Đã khởi tạo QA kit tại ' + destination);
if (flags.includes('--start')) run(process.execPath, ['apps/testcase-tool/server.mjs'], process.env);
else console.log('Mở thư mục đó và chạy npm run qa.');
