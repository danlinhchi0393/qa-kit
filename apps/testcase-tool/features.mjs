import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseMarkdown } from './markdown.mjs';
import { root } from './workspace.mjs';

const directory = join(root, '.qa-kit', 'features');
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const codePattern = /^[A-Z0-9]{2,10}$/;
const statuses = new Set(['DRAFT', 'ACCEPTED', 'REJECTED', 'APPROVED']);
const documents = new Map([
  ['source.md', 'Đặc tả hiện tại'],
  ['requirements.md', 'Yêu cầu đã phân tích'],
  ['requirements-confirmed.md', 'Yêu cầu gửi để sinh case'],
  ['confirmations.md', 'Câu trả lời xác nhận'],
  ['test-cases-draft.md', 'Test case do agent sinh'],
]);
let pending = Promise.resolve();
const folder = slug => join(directory, slug);
const shortHash = value => createHash('sha256').update(value).digest('hex').slice(0, 12);

function validSlug(slug) {
  return typeof slug === 'string' && slug.length <= 80 && slugPattern.test(slug);
}

function documentLabel(name) {
  if (documents.has(name)) return documents.get(name);
  if (/^source\.[a-f0-9]{12}\.md$/.test(name)) return 'Phiên bản đặc tả ' + name.split('.')[1];
  const approval = /^approved\.v(\d+)\.[a-f0-9]{12}\.(md|json)$/.exec(name);
  return approval ? 'Bản duyệt v' + approval[1] + ' · ' + approval[2].toUpperCase() : null;
}

async function read(path) {
  try { return await readFile(path, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

async function json(path) {
  const content = await read(path);
  return content === null ? null : JSON.parse(content);
}

async function featureDocuments(slug, code) {
  try {
    const files = await readdir(folder(slug), { withFileTypes: true });
    return [...new Set([...files.filter(file => file.isFile()).map(file => file.name), ...await previousApprovals(code)])]
      .map(name => ({ name, label: documentLabel(name) }))
      .filter(file => file.label)
      .sort((a, b) => {
        const order = name => [...documents.keys()].indexOf(name);
        const position = name => order(name) < 0 ? documents.size : order(name);
        return position(a.name) - position(b.name) || a.name.localeCompare(b.name, 'vi', { numeric: true });
      });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function previousApprovals(code) {
  if (!code || !codePattern.test(code)) return [];
  const prefix = code.toLowerCase() + '.';
  try {
    const files = await readdir(join(root, '.qa-kit', 'approved'));
    return files.filter(name => name.startsWith(prefix) && /^v\d+\.[a-f0-9]{12}\.md$/.test(name.slice(prefix.length)))
      .map(name => 'approved.' + name.slice(prefix.length));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function atomic(slug, name, value) {
  await mkdir(folder(slug), { recursive: true, mode: 0o700 });
  const temporary = join(folder(slug), randomUUID() + '.tmp');
  await writeFile(temporary, value, { mode: 0o600 });
  await rename(temporary, join(folder(slug), name));
}

function serialize(operation) {
  const result = pending.then(operation);
  pending = result.catch(() => {});
  return result;
}

function emptyState(code, slug) {
  return { code, name: slug, header: '# Test cases — ' + slug, cases: [], next: 1, version: 1, approved: null };
}

export async function getFeature(slug) {
  if (!validSlug(slug)) return null;
  const stored = await json(join(folder(slug), 'review.json'));
  const metadata = await json(join(folder(slug), 'feature.json'));
  let state = stored?.state;
  if (!state?.cases.length) {
    const raw = await read(join(folder(slug), 'test-cases-draft.md'));
    if (raw) {
      const draft = parseMarkdown(raw);
      if (!metadata || draft.code === metadata.code) state = { ...draft, name: slug };
    }
  }
  const requirements = !metadata && !state ? await read(join(folder(slug), 'requirements.md')) : null;
  const code = metadata?.code || state?.code || (/^-\s*Feature code:\s*\x60([A-Z0-9]{2,10})\x60/m.exec(requirements || '') || [])[1];
  if (!code) return null;
  return {
    slug, code, state: state || emptyState(code, slug), stamp: stored?.stamp || 0,
    documents: await featureDocuments(slug, code),
    analysis: await json(join(folder(slug), 'analysis.json')),
  };
}

export async function listFeatures() {
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  const features = await Promise.all(entries.filter(item => item.isDirectory() && validSlug(item.name)).map(item => getFeature(item.name)));
  return features.filter(Boolean).map(({ slug, code, state, documents: files, stamp }) => ({
    slug, code, total: state.cases.length, approved: state.cases.filter(item => item.status === 'APPROVED').length,
    documents: files.length, stamp,
  })).sort((a, b) => b.stamp - a.stamp || a.slug.localeCompare(b.slug));
}

async function reserve(slug, code) {
  if (!validSlug(slug) || typeof code !== 'string' || !codePattern.test(code)) throw new Error('Slug hoặc mã tính năng không hợp lệ.');
  const metadata = await json(join(folder(slug), 'feature.json'));
  if (metadata) {
    if (metadata.code !== code) throw new Error('Slug này đang dùng mã ' + metadata.code + '.');
    return;
  }
  const features = await listFeatures();
  const previous = features.find(feature => feature.slug === slug);
  if (previous && previous.code !== code) throw new Error('Slug này đang dùng mã ' + previous.code + '.');
  const conflict = features.find(feature => feature.slug !== slug && feature.code === code);
  if (conflict) throw new Error('Mã ' + code + ' đã thuộc tính năng ' + conflict.slug + '. Chọn mã khác để tách script và báo cáo.');
  await atomic(slug, 'feature.json', JSON.stringify({ slug, code }) + '\n');
}

export function reserveFeature(slug, code) {
  return serialize(async () => {
    await reserve(slug, code);
    return getFeature(slug);
  });
}

export function saveReview(slug, input) {
  return serialize(async () => {
    const state = input?.state;
    if (!state || typeof state !== 'object' || !Number.isSafeInteger(input.stamp) || input.stamp < 1 ||
        !Number.isSafeInteger(state.version) || state.version < 1 || !Number.isSafeInteger(state.next) ||
        state.next < 1 || state.next > 1000 || typeof state.header !== 'string' ||
        !Array.isArray(state.cases) || state.cases.length > 999) throw new Error('Bản review không hợp lệ.');
    await reserve(slug, state.code);
    const idPattern = new RegExp('^TC-' + state.code + '-\\d{3}$');
    const ids = new Set();
    for (const item of state.cases) {
      if (!item || typeof item.id !== 'string' || !idPattern.test(item.id) || ids.has(item.id) ||
          typeof item.title !== 'string' || !statuses.has(item.status) || !item.values || !Array.isArray(item.extras)) {
        throw new Error('Bản review có case sai định dạng hoặc trùng mã.');
      }
      ids.add(item.id);
    }
    const previous = await json(join(folder(slug), 'review.json'));
    if (previous && previous.stamp > input.stamp) throw new Error('Bản review trên workspace mới hơn. Mở lại tính năng trước khi tiếp tục.');
    if (state.approved) {
      const { md, json: approved } = state.approved;
      if (typeof md !== 'string' || !Array.isArray(approved?.testcases) || approved.document?.code !== state.code ||
          approved.document?.version !== state.version) {
        throw new Error('Bản duyệt không khớp tính năng hoặc phiên bản.');
      }
      const parsed = parseMarkdown(md);
      const expected = JSON.stringify(state.cases.filter(item => item.status === 'APPROVED').map(item => [item.id, item.title]));
      if (parsed.code !== state.code || JSON.stringify(parsed.cases.map(item => [item.id, item.title])) !== expected ||
          JSON.stringify(approved.testcases.map(item => [item.id, item.title])) !== expected) {
        throw new Error('Bản duyệt không khớp các case đã duyệt trong hồ sơ.');
      }
      const name = 'approved.v' + state.version + '.' + shortHash(md);
      if (!(await read(join(folder(slug), name + '.md')))) await atomic(slug, name + '.md', md);
      if (!(await read(join(folder(slug), name + '.json')))) await atomic(slug, name + '.json', JSON.stringify(approved, null, 2) + '\n');
    }
    const next = Math.max(state.next || 1, ...[...ids].map(id => Number(id.slice(-3)) + 1));
    await atomic(slug, 'review.json', JSON.stringify({ stamp: input.stamp, state: { ...state, name: slug, next } }, null, 2) + '\n');
    return { stamp: input.stamp, documents: await featureDocuments(slug, state.code) };
  });
}

export async function archiveSource(slug, content) {
  if (!validSlug(slug)) throw new Error('Slug không hợp lệ.');
  const name = 'source.' + shortHash(content) + '.md';
  if (!(await read(join(folder(slug), name)))) await atomic(slug, name, content);
}

export async function getFeatureDocument(slug, name) {
  if (!validSlug(slug) || !documentLabel(name)) return null;
  const content = await read(join(folder(slug), name));
  if (content !== null || !/^approved\.v\d+\.[a-f0-9]{12}\.md$/.test(name)) return content;
  const feature = await getFeature(slug);
  if (!feature || !codePattern.test(feature.code)) return null;
  return read(join(root, '.qa-kit', 'approved', feature.code.toLowerCase() + '.' + name.slice('approved.'.length)));
}
