import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { analyze, confirmRequirements, generate } from './agent.mjs';
import { archiveSource, getFeature, getFeatureDocument, listFeatures, reserveFeature, saveReview } from './features.mjs';
import { parseMarkdown, requirementIds, serializeApproved, validate } from './markdown.mjs';
import { loadProgress, readFailureImage } from './progress.mjs';
import { getRun, listRuns, readHtmlReport, startRun } from './runs.mjs';
import { readEnvironment, readWorkspaceFile, saveFeatureFile, updateEnvironment } from './workspace.mjs';
import { writeApprovedScripts } from './script-writer.mjs';

const routes = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.mjs', ['app.mjs', 'text/javascript']],
  ['/markdown.mjs', ['markdown.mjs', 'text/javascript']],
  ['/login.md', ['../../test-cases/login.md', 'text/plain']],
]);
const port = Number(process.env.PORT || 4173);
const origin = 'http://127.0.0.1:' + port;
let active = false;
const jobs = new Map();
const byRequest = new Map();

function json(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(payload));
}

async function requestBody(req, limit) {
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length > limit) throw new Error('Nội dung vượt giới hạn.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function agentRequest(req, res) {
  if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') {
    return json(res, 403, { error: 'Mở UI bằng ' + origin + ' để dùng agent.' });
  }
  let job;
  try {
    const input = await requestBody(req, 14 * 1024 * 1024);
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Dữ liệu yêu cầu không hợp lệ.');
    const isScripts = req.url === '/api/scripts';
    if (!isScripts && (typeof input?.slug !== 'string' || typeof input.code !== 'string' ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug) || !/^[A-Z0-9]{2,10}$/.test(input.code))) {
      throw new Error('Slug hoặc feature code không hợp lệ.');
    }
    const isAnalysis = req.url === '/api/analyze';
    if (isAnalysis && (typeof input.source !== 'string' || !input.source.trim() || Buffer.byteLength(input.source) > 2 * 1024 * 1024)) {
      throw new Error('Tài liệu phải có nội dung và tối đa 2 MB.');
    }
    if (!isAnalysis && !isScripts && (typeof input.requirements !== 'string' || !input.requirements.trim() || !Array.isArray(input.answers) ||
        input.answers.some(answer => typeof answer?.issue !== 'string' || typeof answer.answer !== 'string' || !answer.answer.trim()))) {
      throw new Error('Thiếu yêu cầu đã xác nhận.');
    }
    const environment = await readWorkspaceFile('environment.json', {});
    input.context = environment.context || '';
    input.availableRoles = Object.keys(environment.auth?.[environment.url] || {});
    const requestKey = createHash('sha256').update(req.url + JSON.stringify(input)).digest('hex');
    const previousId = byRequest.get(requestKey);
    if (previousId && (!isScripts || jobs.get(previousId)?.status === 'running') && jobs.get(previousId)?.status !== 'failed') {
      return json(res, 202, { id: previousId });
    }
    if (active) return json(res, 409, { error: 'Agent đang xử lý một yêu cầu. Vui lòng chờ.' });
    if (!isScripts) await reserveFeature(input.slug, input.code);
    if (active) return json(res, 409, { error: 'Agent đang xử lý một yêu cầu. Vui lòng chờ.' });
    active = true;
    const id = randomUUID();
    job = { status: 'running' };
    jobs.set(id, job);
    byRequest.set(requestKey, id);
    json(res, 202, { id });
    try {
      if (isScripts) {
        job.result = await writeApprovedScripts(input);
      } else if (isAnalysis) {
        await archiveSource(input.slug, input.source);
        await saveFeatureFile(input.slug, 'source.md', input.source);
        job.result = await analyze(input);
        await saveFeatureFile(input.slug, 'requirements.md', job.result.requirements);
        await saveFeatureFile(input.slug, 'analysis.json', JSON.stringify({ ...job.result, completed: false }));
      } else {
        const confirmations = input.answers.map(({ issue, answer }) => '## ' + issue + '\n\n' + answer).join('\n\n');
        await saveFeatureFile(input.slug, 'confirmations.md', '# Xác nhận yêu cầu\n\n' + confirmations + '\n');
        const source = input.answers.length ? await getFeatureDocument(input.slug, 'source.md') : null;
        const confirmed = await confirmRequirements({ ...input, source });
        await saveFeatureFile(input.slug, 'requirements-confirmed.md', confirmed);
        const { markdown, quality } = await generate({ ...input, requirements: confirmed });
        const result = parseMarkdown(markdown);
        const ids = requirementIds(confirmed);
        const requirements = new Set(ids.length ? ids : confirmed.match(/REQ-[A-Z0-9]+-\d{3}/g) || []);
        const categories = {};
        for (const item of result.cases) {
          const problem = validate(item);
          if (problem) throw new Error(item.id + ' · ' + problem);
          if (result.code !== input.code || item.values.REQ.split(/[,;]/).some(ref => !requirements.has(ref.trim()))) {
            throw new Error(item.id + ' tham chiếu feature code hoặc REQ không hợp lệ.');
          }
          item.extras = item.extras.filter(line => {
            const category = /^- Category:\s*(UI|LOGIC|INTEGRATION|OTHER)\s*$/i.exec(line);
            if (category) categories[item.id] = category[1].toUpperCase();
            return !category;
          });
          item.status = 'ACCEPTED';
        }
        job.result = { markdown: serializeApproved(result).md, categories, quality };
        await saveFeatureFile(input.slug, 'test-cases-draft.md', job.result.markdown);
        await saveFeatureFile(input.slug, 'analysis.json', JSON.stringify({ completed: true }));
      }
      job.status = 'completed';
    } finally {
      setTimeout(() => {
        jobs.delete(id);
        if (byRequest.get(requestKey) === id) byRequest.delete(requestKey);
      }, 15 * 60 * 1000).unref();
    }
  } catch (error) {
    const message = error instanceof SyntaxError ? 'Dữ liệu JSON không hợp lệ.' : error.message;
    if (job) {
      job.status = 'failed';
      job.error = message;
    } else json(res, 400, { error: message });
  } finally {
    if (job) active = false;
  }
}

async function runRequest(req, res) {
  try {
    if (req.url === '/api/runs' && req.method === 'POST') {
      if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') {
        return json(res, 403, { error: 'Yêu cầu phải đến từ Heyword QA cục bộ.' });
      }
      return json(res, 202, await startRun(await requestBody(req, 4 * 1024 * 1024)));
    }
    if (req.method !== 'GET') return json(res, 405, { error: 'Thao tác không được hỗ trợ.' });
    if (req.url === '/api/runs') return json(res, 200, await listRuns());
    const [, , , id, action, ...rest] = req.url.split('/');
    if (rest.length) return json(res, 404, { error: 'Không tìm thấy lượt chạy.' });
    if (action === 'report') {
      const html = await readHtmlReport(id);
      if (!html) return json(res, 404, { error: 'Chưa có báo cáo HTML.' });
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
        'Content-Disposition': 'attachment; filename="playwright-' + id + '.html"',
        'Content-Security-Policy': 'sandbox allow-scripts',
      }).end(html);
      return;
    }
    const run = !action && await getRun(id);
    return run ? json(res, 200, run) : json(res, 404, { error: 'Không tìm thấy lượt chạy.' });
  } catch (error) {
    return json(res, 400, { error: error instanceof SyntaxError ? 'Dữ liệu lượt chạy không hợp lệ.' : error.message });
  }
}

async function featureRequest(req, res) {
  try {
    const [, , , slug, action, name, ...rest] = req.url.split('/');
    if (req.method === 'GET' && !rest.length) {
      if (!slug && req.url === '/api/features') return json(res, 200, await listFeatures());
      if (slug && !action) {
        const feature = await getFeature(slug);
        return feature ? json(res, 200, feature) : json(res, 404, { error: 'Không tìm thấy tính năng.' });
      }
      if (slug && action === 'documents' && name) {
        const content = await getFeatureDocument(slug, name);
        if (content === null) return json(res, 404, { error: 'Không tìm thấy tài liệu.' });
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }).end(content);
        return;
      }
      return json(res, 404, { error: 'Không tìm thấy hồ sơ.' });
    }
    if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') {
      return json(res, 403, { error: 'Yêu cầu phải đến từ QA Kit cục bộ.' });
    }
    if (req.method === 'POST' && req.url === '/api/features') {
      const input = await requestBody(req, 4096);
      return json(res, 201, await reserveFeature(input?.slug, input?.code));
    }
    if (req.method === 'PUT' && slug && !action) return json(res, 200, await saveReview(slug, await requestBody(req, 8 * 1024 * 1024)));
    return json(res, 405, { error: 'Thao tác không được hỗ trợ.' });
  } catch (error) {
    return json(res, 400, { error: error instanceof SyntaxError ? 'Hồ sơ tính năng không hợp lệ.' : error.message });
  }
}

createServer(async (req, res) => {
  if (req.url === '/api/features' || req.url.startsWith('/api/features/')) {
    await featureRequest(req, res);
    return;
  }
  if (req.url === '/api/environment') {
    try {
      if (req.method === 'GET') return json(res, 200, await readEnvironment());
      if (req.method === 'POST' && req.headers.origin === origin && req.headers['content-type'] === 'application/json') {
        return json(res, 200, await updateEnvironment(await requestBody(req, 128 * 1024)));
      }
      return json(res, 403, { error: 'Yêu cầu cấu hình phải đến từ QA kit cục bộ.' });
    } catch (error) {
      return json(res, 400, { error: error.message });
    }
  }
  if (req.url === '/api/runs' || req.url.startsWith('/api/runs/')) {
    await runRequest(req, res);
    return;
  }
  if (req.method === 'GET' && req.url === '/api/progress') {
    try {
      return json(res, 200, await loadProgress());
    } catch {
      return json(res, 500, { error: 'Không đọc được script hoặc kết quả Playwright. Kiểm tra dependency và thử lại.' });
    }
  }
  if (req.method === 'GET' && req.url.startsWith('/api/failure-image?')) {
    try {
      const image = await readFailureImage(new URLSearchParams(req.url.split('?')[1]).get('file'));
      if (!image) return res.writeHead(404).end();
      return res.writeHead(200, {
        'Content-Type': image.contentType, 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
      }).end(image.data);
    } catch {
      return res.writeHead(404).end();
    }
  }
  if (req.method === 'GET' && req.url.startsWith('/api/jobs/')) {
    const job = jobs.get(req.url.slice('/api/jobs/'.length));
    if (!job) return json(res, 404, { error: 'Không tìm thấy lượt chạy. Vui lòng thử lại.' });
    return json(res, 200, job);
  }
  if (req.method === 'POST' && ['/api/analyze', '/api/generate', '/api/scripts'].includes(req.url)) {
    await agentRequest(req, res);
    return;
  }
  const asset = routes.get(req.url);
  if (req.method !== 'GET' || !asset) {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(new URL(asset[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': asset[1] + '; charset=utf-8', 'Cache-Control': 'no-store' }).end(body);
  } catch (error) {
    if (error.code === 'ENOENT' && req.url === '/login.md') return res.writeHead(404).end();
    res.writeHead(500).end('Không đọc được tệp.');
  }
}).listen(port, '127.0.0.1', () => console.log(origin));
