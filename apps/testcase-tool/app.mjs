import { authKeys, caseSignature, fields, inputKeys, parseMarkdown, serializeApproved, sessionRole, validate } from './markdown.mjs';

const $ = id => document.getElementById(id);
const labels = { DRAFT: 'Chờ review', ACCEPTED: 'Chấp nhận', REJECTED: 'Từ chối', APPROVED: 'Đã duyệt' };
const categoryLabels = { UI: 'Giao diện', LOGIC: 'Logic nghiệp vụ', INTEGRATION: 'Tích hợp', OTHER: 'Khác' };
const storageKey = 'heyword-qa-review-v1';
const activeKey = 'qa-kit-active-feature';
const editor = $('editor');
let state;
let activeSlug = '';
let features = [];
let featureStamp = 0;
let saveTimer;
let queuedReview;
let saveQueue = Promise.resolve();
let switchingFeature = false;
let documentRequest = 0;
let selected;
const checkedIds = new Set();
let visibleIds = [];
let progressData;
let environment = { url: '', context: '', configured: [], auth: {} };
let dataSignature = '';
let writingScripts = false;
let dataSaveTimer;
let runHistory = [];
let running = false;
const runSelection = new Set();
const current = () => state.cases.find(item => item.id === selected);
const notice = message => { $('notice').textContent = message; };

function categoryOf(item) {
  if (Object.hasOwn(categoryLabels, item.category)) return item.category;
  const title = item.title.toLowerCase();
  if (/kết nối|phiên|google|tạo user|(?:id|dữ liệu) (?:user|học)|lỗi mạng/.test(title)) return 'INTEGRATION';
  if (/form|giao diện|hiển thị|thông báo|bàn phím|enter|nút|trường|ký tự.*che/.test(title)) return 'UI';
  if (/đăng nhập|xác thực|username|password|mật khẩu|tài khoản|độ dài|giới hạn|quyền/.test(title)) return 'LOGIC';
  return 'OTHER';
}

const featurePath = slug => '/api/features/' + encodeURIComponent(slug);
const mirrorKey = slug => 'qa-kit-review-pending/' + slug;

function localRead(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

function localWrite(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* The workspace remains the primary storage. */ }
}

const featureNote = message => { $('feature-note').textContent = message; };

function save() {
  if (!activeSlug) return false;
  featureStamp = Math.max(Date.now(), featureStamp + 1);
  queuedReview = { slug: activeSlug, stamp: featureStamp, state: structuredClone(state) };
  localWrite(mirrorKey(activeSlug), queuedReview);
  clearTimeout(saveTimer);
  featureNote('Đang lưu review vào workspace…');
  saveTimer = setTimeout(() => void flushReview().catch(() => {}), 250);
  return true;
}

function flushReview() {
  clearTimeout(saveTimer);
  if (!queuedReview) return saveQueue;
  const job = queuedReview;
  queuedReview = null;
  saveQueue = saveQueue.catch(() => {}).then(async () => {
    try {
      const result = await fetchRun(featurePath(job.slug), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stamp: job.stamp, state: job.state }),
      });
      if (localRead(mirrorKey(job.slug))?.stamp === job.stamp) localWrite(mirrorKey(job.slug), null);
      features = features.filter(feature => feature.slug !== job.slug);
      features.unshift({
        slug: job.slug, code: job.state.code, total: job.state.cases.length,
        approved: job.state.cases.filter(item => item.status === 'APPROVED').length,
        documents: result.documents.length, stamp: job.stamp,
      });
      if (activeSlug === job.slug) {
        renderDocuments(result.documents);
        if (featureStamp === job.stamp) featureNote('Đã lưu review trong workspace.');
      }
      renderFeatures();
    } catch (error) {
      if (!queuedReview && activeSlug === job.slug) queuedReview = job;
      featureNote('Lưu review chưa hoàn tất. ' + error.message);
      throw error;
    }
  });
  return saveQueue;
}

function blankState(code = 'QA', title = '') {
  return { code, name: title, header: '# Test cases' + (title ? ' — ' + title : ''), cases: [], next: 1, version: 1, approved: null };
}

function renderFeatures() {
  const rows = $('feature-list');
  rows.replaceChildren();
  $('new-feature').disabled = switchingFeature || busy || writingScripts;
  $('feature-work').inert = switchingFeature;
  $('feature-header').inert = switchingFeature;
  for (const feature of features) {
    const row = document.createElement('li');
    const button = document.createElement('button');
    button.setAttribute('aria-current', String(feature.slug === activeSlug));
    button.disabled = switchingFeature || busy || writingScripts;
    button.textContent = feature.slug + ' · ' + feature.code;
    const details = document.createElement('small');
    details.textContent = feature.total + ' case · ' + feature.approved + ' đã duyệt · ' + feature.documents + ' tài liệu';
    button.append(details);
    button.onclick = () => void selectFeature(feature.slug);
    row.append(button);
    rows.append(row);
  }
  if (!rows.children.length) {
    const row = document.createElement('li');
    row.textContent = 'Chưa có tính năng. Tạo tính năng để tải đặc tả hoặc nhập một bộ case Markdown.';
    rows.append(row);
  }
}

function renderDocuments(files) {
  const list = $('document-list');
  list.replaceChildren();
  $('document-count').textContent = files.length + ' tài liệu';
  for (const file of files) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.textContent = file.label;
    button.setAttribute('aria-pressed', String($('document-view').dataset.name === file.name));
    button.dataset.document = file.name;
    button.onclick = () => void openDocument(file);
    item.append(button);
    list.append(item);
  }
  if (!files.length) {
    const item = document.createElement('li');
    item.textContent = 'Đặc tả, xác nhận và các bản đã duyệt sẽ xuất hiện tại đây.';
    list.append(item);
  }
}

async function openDocument(file) {
  const marker = ++documentRequest;
  const url = featurePath(activeSlug) + '/documents/' + encodeURIComponent(file.name);
  $('document-view').hidden = false;
  $('document-view').dataset.name = file.name;
  $('document-title').textContent = file.label;
  $('document-download').href = url;
  $('document-download').download = file.name;
  $('document-body').textContent = 'Đang mở tài liệu…';
  for (const button of $('document-list').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.document === file.name));
  }
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Không mở được tài liệu.');
    const content = await response.text();
    if (marker === documentRequest) $('document-body').textContent = content;
  } catch (error) {
    if (marker === documentRequest) $('document-body').textContent = error.message;
  }
}

function activateFeature(feature) {
  documentRequest++;
  $('document-view').hidden = true;
  delete $('document-view').dataset.name;
  activeSlug = feature?.slug || '';
  const mirror = activeSlug ? localRead(mirrorKey(activeSlug)) : null;
  const restore = mirror && mirror.stamp > (feature?.stamp || 0);
  state = restore ? mirror.state : feature?.state || blankState();
  featureStamp = restore ? mirror.stamp : feature?.stamp || 0;
  localWrite(activeKey, activeSlug || null);
  for (const id of ['feature-breadcrumb', 'feature-header', 'feature-work']) $(id).hidden = !activeSlug;
  $('feature-slug').textContent = activeSlug;
  $('source').value = '';
  for (const id of ['search', 'filter', 'category-filter']) $(id).value = '';
  $('script-note').textContent = '';
  $('data-note').textContent = '';
  $('run-message').textContent = '';
  dataSignature = '';
  checkedIds.clear();
  runSelection.clear();
  pendingAnalysis = state.pendingAnalysis || (feature?.analysis?.completed === false ? feature.analysis : null);
  $('confirm-form').hidden = true;
  if (pendingAnalysis) {
    showAnalysis(pendingAnalysis);
    intakeStatus('Chờ xác nhận', 'Tiếp tục xác nhận yêu cầu của tính năng này.');
  } else {
    intakeStatus(state.cases.length ? 'Sẵn sàng review' : 'Chờ tài liệu', '');
  }
  notice('');
  renderDocuments(feature?.documents || []);
  select(state.cases[0]?.id);
  renderRunHistory();
  renderFeatures();
  if (restore) save();
}

async function selectFeature(slug) {
  if (busy || writingScripts || switchingFeature || activeSlug === slug) return;
  switchingFeature = true;
  renderFeatures();
  try {
    await flushReview();
    activateFeature(await fetchRun(featurePath(slug)));
    featureNote('');
  } catch (error) { featureNote(error.message); }
  finally {
    switchingFeature = false;
    renderFeatures();
  }
}

$('new-feature').onclick = () => {
  const form = $('feature-form');
  form.hidden = !form.hidden;
  if (!form.hidden) form.elements.slug.focus();
};

$('feature-form').onsubmit = async event => {
  event.preventDefault();
  if (busy || writingScripts || switchingFeature) return;
  const form = event.target;
  switchingFeature = true;
  renderFeatures();
  try {
    await flushReview();
    const values = Object.fromEntries(new FormData(form));
    const feature = await fetchRun('/api/features', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values),
    });
    features = await fetchRun('/api/features');
    activateFeature(feature);
    form.reset();
    form.hidden = true;
    featureNote('Đang mở ' + feature.slug + '.');
  } catch (error) { featureNote(error.message); }
  finally {
    switchingFeature = false;
    renderFeatures();
  }
};

function renderList() {
  $('feature-code').textContent = state.code;
  $('feature-name').textContent = state.name || (state.code === 'HWL' ? 'Đăng nhập tài khoản test' : state.code);
  const counts = Object.fromEntries(Object.keys(labels).map(status => [status, state.cases.filter(item => item.status === status).length]));
  $('summary').replaceChildren(...Object.entries({ TOTAL: state.cases.length, ...counts }).map(([status, count]) => {
    const card = document.createElement('div');
    card.className = 'stat ' + status.toLowerCase();
    const title = document.createElement('span');
    title.textContent = labels[status] || 'Tổng test case';
    const value = document.createElement('strong');
    value.textContent = count;
    card.append(title, value);
    return card;
  }));
  $('approve').disabled = counts.ACCEPTED === 0;
  $('approve').textContent = counts.ACCEPTED ? 'Duyệt ' + counts.ACCEPTED + ' case' : 'Duyệt case đã chấp nhận';
  $('exports').hidden = !state.approved;
  $('version').textContent = 'Đã duyệt · v' + state.version + ' · ' + (state.approved?.json.testcases.length || 0) + ' case';
  const quality = state.quality;
  $('quality-note').textContent = quality
    ? 'Đã gộp ' + quality.duplicates + ' case có cùng điều kiện và kết quả. ' +
      (quality.uncovered.length ? 'REQ chưa có case trong lượt sinh: ' + quality.uncovered.join(', ') + '.'
        : quality.checked ? 'Đủ case truy vết cho ' + quality.checked + ' REQ trong bảng.' : 'Chưa có bảng REQ để kiểm tra độ phủ.')
    : '';
  const query = $('search').value.trim().toLowerCase();
  const status = $('filter').value;
  const category = $('category-filter').value;
  const groups = Object.keys(categoryLabels);
  const rows = state.cases.filter(item => (!status || item.status === status) && (!category || categoryOf(item) === category) &&
    [item.id, item.title, item.values.REQ].some(value => value?.toLowerCase().includes(query)));
  rows.sort((left, right) => groups.indexOf(categoryOf(left)) - groups.indexOf(categoryOf(right)));
  visibleIds = rows.filter(item => item.status !== 'APPROVED').map(item => item.id);
  $('rows').replaceChildren();
  for (const item of rows) {
    const row = $('rows').insertRow();
    row.classList.toggle('selected', item.id === selected);
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = item.id;
    checkbox.setAttribute('aria-label', 'Chọn ' + item.id);
    checkbox.onchange = () => {
      if (checkbox.checked) checkedIds.add(item.id);
      else checkedIds.delete(item.id);
      updateSelection();
    };
    row.insertCell().append(checkbox);
    const button = document.createElement('button');
    button.className = 'case-link';
    button.setAttribute('aria-pressed', String(item.id === selected));
    const id = document.createElement('span');
    id.textContent = item.id;
    const title = document.createElement('strong');
    title.textContent = item.title || 'Case chưa có tiêu đề';
    button.append(id, title);
    button.onclick = () => select(item.id);
    row.insertCell().append(button);
    row.insertCell().textContent = categoryLabels[categoryOf(item)];
    row.insertCell().textContent = item.values.Priority || '—';
    const badge = document.createElement('span');
    badge.className = 'badge ' + item.status.toLowerCase();
    badge.textContent = labels[item.status];
    row.insertCell().append(badge);
  }
  if (!rows.length) {
    const cell = $('rows').insertRow().insertCell();
    cell.colSpan = 5;
    cell.textContent = 'Không có case khớp bộ lọc.';
  }
  updateSelection();
  renderProgress();
  renderSetup();
}

function missingInputs(title) {
  const role = progressData?.authRoles?.[title];
  const keys = new Set([...(progressData?.requirements?.[title] || []), ...(role ? authKeys(role) : [])]);
  const configured = $('run-url').value.trim() === environment.url ? environment.configured : [];
  return [...keys].filter(key => !configured.includes(key));
}

function missingSession(title) {
  const role = progressData?.authRoles?.[title];
  return role && ($('run-url').value.trim() !== environment.url || !Object.hasOwn(environment.auth || {}, role)) ? role : '';
}

function staleScript(item) {
  const title = item.id + ' ' + item.title;
  const signature = progressData?.signatures?.[title];
  return Boolean(signature && signature !== caseSignature(item)) || (progressData?.authRoles?.[title] || '') !== sessionRole(item);
}

function renderRoles() {
  const roles = Object.keys(environment.auth || {});
  $('save-auth').disabled = !environment.url;
  $('auth-roles').replaceChildren(...roles.map(role => new Option(role, role)));
  const selectedRole = current() ? sessionRole(current()) : '';
  const options = [...new Set([...roles, ...(selectedRole ? [selectedRole] : [])])];
  $('case-session').replaceChildren(new Option('Phiên trống', ''), ...options.map(role => new Option(role, role)));
  $('case-session').value = selectedRole;
}

function renderSetup() {
  if (!state) return;
  renderRoles();
  $('write-scripts').disabled = writingScripts || !state.approved || !environment.url;
  const references = new Map();
  const hasApproval = Boolean(state.approved);
  $('data-scope').disabled = !hasApproval;
  const allReferences = state.cases.filter(item => item.status !== 'REJECTED');
  const approvedOnly = hasApproval && $('data-scope').value === 'approved';
  for (const item of allReferences) {
    if (approvedOnly && item.status !== 'APPROVED') continue;
    const title = item.id + ' ' + item.title;
    const role = sessionRole(item);
    for (const key of new Set([...inputKeys(item), ...(progressData?.requirements?.[title] || []), ...(role ? authKeys(role) : [])])) {
      references.set(key, [...(references.get(key) || []), item.id]);
    }
  }
  $('setup-data').hidden = !references.size && !allReferences.some(item => inputKeys(item).length || sessionRole(item));
  $('save-data').disabled = !environment.url || !references.size;
  const signature = JSON.stringify([environment, [...references]]);
  if (signature === dataSignature) return;
  dataSignature = signature;
  const fieldsRoot = $('data-fields');
  fieldsRoot.replaceChildren();
  if (!references.size) fieldsRoot.textContent = 'Các case trong phạm vi này không cần nhập thêm dữ liệu.';
  for (const [key, ids] of references) {
    const label = document.createElement('label');
    label.append(document.createTextNode(key));
    const field = document.createElement('input');
    field.name = key;
    field.type = /PASSWORD|SECRET|TOKEN|API_KEY|PIN/.test(key) ? 'password' : 'text';
    field.maxLength = 8000;
    field.autocomplete = field.type === 'password' ? 'new-password' : 'off';
    field.placeholder = environment.configured.includes(key) ? 'Đã lưu' : 'Chưa nhập';
    const help = document.createElement('small');
    help.textContent = ids.slice(0, 5).join(', ') + (ids.length > 5 ? ' và ' + (ids.length - 5) + ' case khác' : '');
    label.append(field, help);
    fieldsRoot.append(label);
  }
}

$('data-scope').onchange = renderSetup;

$('auth-form').elements.role.onchange = event => {
  const profile = environment.auth?.[event.target.value.trim()];
  if (profile && Object.hasOwn(environment.auth, event.target.value.trim())) {
    for (const [name, value] of Object.entries(profile)) $('auth-form').elements[name].value = value;
  }
};

$('auth-form').onsubmit = async event => {
  event.preventDefault();
  if (!environment.url) return;
  const url = environment.url;
  const auth = Object.fromEntries([...new FormData(event.target)].map(([name, value]) => [name, value.trim()]));
  $('save-auth').disabled = true;
  try {
    const result = await fetchRun('/api/environment', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, auth }),
    });
    if (environment.url !== url) return;
    environment = result;
    $('auth-note').textContent = 'Đã lưu vai trò ' + auth.role + '. Chọn vai trò trong Tiền điều kiện của case và nhập tài khoản QA trong Dữ liệu kiểm thử.';
    renderSetup();
    renderProgress();
  } catch (error) { $('auth-note').textContent = error.message; }
  finally { $('save-auth').disabled = !environment.url; }
};

$('case-session').onchange = event => {
  const item = current();
  if (!item || item.status === 'APPROVED') return;
  const role = event.target.value;
  const field = editor.elements.Precondition;
  const lines = field.value.split('\n').map(line => line.replace(/^\s*\[SESSION:\s*[a-z][a-z0-9-]{0,31}\s*\]\s*/i, '')).filter(Boolean);
  if (role) lines.unshift('[SESSION: ' + role + ']');
  field.value = lines.join('\n').trim() || 'Không có.';
  field.dispatchEvent(new Event('input', { bubbles: true }));
};

async function saveEnvironment(url, context) {
  environment = await fetchRun('/api/environment', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, context }),
  });
  $('environment-url').value = environment.url;
  $('system-context').value = environment.context;
  $('run-url').value = environment.url;
  dataSignature = '';
  renderSetup();
  renderProgress();
}

$('environment-form').onsubmit = async event => {
  event.preventDefault();
  $('save-environment').disabled = true;
  try {
    await saveEnvironment($('environment-url').value.trim(), $('system-context').value);
    $('environment-note').textContent = 'Đã lưu cấu hình cho workspace.';
  } catch (error) { $('environment-note').textContent = error.message; }
  finally { $('save-environment').disabled = false; }
};

async function saveData() {
  clearTimeout(dataSaveTimer);
  const url = environment.url;
  const form = $('data-form');
  const changed = [...form.querySelectorAll('input[data-dirty]')].filter(field => field.value);
  if (!url || !changed.length) return;
  const values = Object.fromEntries(changed.map(field => [field.name, field.value]));
  $('save-data').disabled = true;
  try {
    const result = await fetchRun('/api/environment', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, values }),
    });
    if (environment.url === url) {
      environment = result;
      for (const field of changed) {
        if (field.value !== values[field.name]) continue;
        delete field.dataset.dirty;
        field.value = '';
        field.placeholder = 'Đã lưu';
      }
      $('data-note').textContent = 'Đã lưu dữ liệu cho môi trường này.';
      renderProgress();
    }
  } catch (error) { $('data-note').textContent = error.message; }
  finally { $('save-data').disabled = !environment.url; }
}

$('data-form').onsubmit = event => { event.preventDefault(); void saveData(); };
$('data-form').oninput = event => {
  if (!(event.target instanceof HTMLInputElement)) return;
  event.target.dataset.dirty = '';
};
$('data-form').addEventListener('focusout', event => {
  if (!(event.target instanceof HTMLInputElement) || !Object.hasOwn(event.target.dataset, 'dirty')) return;
  clearTimeout(dataSaveTimer);
  dataSaveTimer = setTimeout(() => void saveData(), 150);
});

$('write-scripts').onclick = async () => {
  if (writingScripts || !state.approved || !environment.url) return;
  const approved = state.approved;
  writingScripts = true;
  renderSetup();
  renderFeatures();
  $('script-note').textContent = 'Agent đang lập kế hoạch từ bản đã duyệt và tạo spec Playwright…';
  try {
    await flushReview();
    const result = await agentRequest('scripts', {
      markdown: approved.md, version: approved.json.document.version,
    });
    const messages = [result.generated.length ? 'Đã tạo ' + result.generated.length + ' script.' : 'Không có script mới.'];
    for (const item of result.manual) messages.push(item.id + ' · ' + item.reason);
    $('script-note').textContent = messages.join(' ');
    await refreshProgress();
  } catch (error) { $('script-note').textContent = error.message; }
  finally { writingScripts = false; renderSetup(); renderFeatures(); }
};

function renderProgress() {
  const rows = $('progress-rows');
  rows.replaceChildren();
  if (!progressData) {
    updateRunControls();
    return;
  }
  const filter = $('progress-filter').value;
  const cases = state.cases.filter(item => !filter || item.status === filter);
  let scripted = 0;
  let passed = 0;
  let executed = 0;
  for (const item of cases) {
    const title = item.id + ' ' + item.title;
    const scripts = progressData.scripts[title] || [];
    const result = progressData.results[title];
    if (scripts.length) scripted++;
    if (result && result.status !== 'Skip') executed++;
    if (result?.status === 'Pass') passed++;
    const row = rows.insertRow();
    const choice = document.createElement('input');
    choice.type = 'checkbox';
    choice.value = title;
    choice.dataset.runCase = '';
    choice.setAttribute('aria-label', 'Chọn chạy ' + item.id);
    choice.disabled = item.status !== 'APPROVED' || scripts.length !== 1;
    choice.onchange = () => {
      if (choice.checked) runSelection.add(title);
      else runSelection.delete(title);
      updateRunControls();
    };
    row.insertCell().append(choice);
    row.insertCell().textContent = title;
    row.insertCell().textContent = labels[item.status];
    const script = row.insertCell();
    script.textContent = scripts.length ? (staleScript(item) ? 'Script cần cập nhật' : 'Đã có script') : 'Chưa có script';
    if (scripts.length) {
      const files = document.createElement('small');
      files.textContent = scripts.join(', ');
      script.append(files);
    }
    const missing = missingInputs(title);
    const role = missingSession(title);
    if (missing.length || role) {
      const warning = document.createElement('small');
      warning.textContent = role ? 'Chưa cấu hình phiên cho vai trò ' + role : 'Thiếu dữ liệu: ' + missing.join(', ');
      script.append(warning);
    }
    const outcome = row.insertCell();
    if (result) {
      const badge = document.createElement('span');
      badge.className = 'badge ' + result.status.toLowerCase();
      badge.textContent = result.status;
      const evidence = document.createElement('small');
      evidence.textContent = new Date(result.time).toLocaleString('vi-VN') + ' · ' + result.file;
      outcome.append(badge, evidence);
    } else outcome.textContent = 'Chưa chạy';
  }
  $('progress-note').textContent = cases.length
    ? cases.length + ' case · ' + scripted + ' có script · ' + executed + ' đã chạy · ' + passed + ' Pass'
    : 'Chưa có case trong phạm vi báo cáo.';
  updateRunControls();
}

function runnableTitles() {
  return state.cases.filter(item => item.status === 'APPROVED' && !staleScript(item))
    .map(item => item.id + ' ' + item.title)
    .filter(title => progressData?.scripts[title]?.length === 1 && !missingSession(title) && missingInputs(title).length === 0);
}

function latestRun() {
  return runHistory.find(run => run.code === state.code && run.status !== 'running');
}

function updateRunControls() {
  const titles = runnableTitles();
  const allowed = new Set(titles);
  for (const title of runSelection) if (!allowed.has(title)) runSelection.delete(title);
  const visible = [...$('progress-rows').querySelectorAll('[data-run-case]')];
  for (const checkbox of visible) {
    checkbox.checked = runSelection.has(checkbox.value);
    checkbox.disabled = running || !allowed.has(checkbox.value);
  }
  const visibleEligible = visible.filter(checkbox => allowed.has(checkbox.value));
  const checked = visibleEligible.filter(checkbox => checkbox.checked).length;
  $('run-select-visible').disabled = running || !visibleEligible.length;
  $('run-select-visible').checked = visibleEligible.length > 0 && checked === visibleEligible.length;
  $('run-select-visible').indeterminate = checked > 0 && checked < visibleEligible.length;
  const failed = titles.filter(title => progressData.results[title]?.status === 'Fail').length;
  const previous = latestRun();
  $('run-all').disabled = running || !titles.length;
  $('run-selected').disabled = running || !runSelection.size;
  $('run-failed').disabled = running || failed === 0;
  $('run-repeat').disabled = running || !previous || !previous.titles.every(title => allowed.has(title));
  $('run-url').disabled = running;
  $('run-eligibility').textContent = titles.length + ' case đủ điều kiện · ' + runSelection.size + ' đã chọn · ' + failed + ' Fail';
  for (const button of $('run-history-rows').querySelectorAll('button[data-repeat]')) {
    const run = runHistory.find(item => item.id === button.dataset.repeat);
    button.disabled = running || run?.status === 'running' || !run?.titles.every(title => allowed.has(title));
  }
}

function runSummary(run) {
  if (run.status === 'running') return 'Đang chạy ' + run.titles.length + ' case';
  const counts = run.counts;
  const summary = counts ? counts.pass + ' Pass · ' + counts.fail + ' Fail · ' + counts.flaky + ' Flaky · ' + counts.skip + ' Skip' : '';
  const blocked = run.blocked ? ' · ' + run.blocked + ' thiếu dữ liệu' : '';
  return (run.status === 'error' ? [run.error, summary].filter(Boolean).join(' ') : summary) + blocked;
}

function renderRunHistory() {
  const rows = $('run-history-rows');
  rows.replaceChildren();
  for (const run of runHistory.filter(item => item.code === state.code)) {
    const row = rows.insertRow();
    row.insertCell().textContent = new Date(run.startedAt).toLocaleString('vi-VN');
    row.insertCell().textContent = run.url + ' · v' + run.version;
    row.insertCell().textContent = runSummary(run);
    const actions = row.insertCell();
    if (run.hasReport) {
      const link = document.createElement('a');
      link.href = '/api/runs/' + encodeURIComponent(run.id) + '/report';
      link.textContent = 'Tải báo cáo HTML';
      actions.append(link);
    }
    const button = document.createElement('button');
    button.textContent = 'Chạy lại';
    button.dataset.repeat = run.id;
    button.onclick = () => void launchRun('repeat', run);
    actions.append(button);
  }
  if (!rows.rows.length) {
    const empty = rows.insertRow().insertCell();
    empty.colSpan = 4;
    empty.textContent = 'Chưa có lượt chạy từ màn hình quản lý.';
  }
  updateRunControls();
}

async function fetchRun(path, options) {
  const response = await fetch(path, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Không đọc được thông tin lượt chạy.');
  return result;
}

async function refreshHistory() {
  runHistory = await fetchRun('/api/runs');
  const previous = latestRun();
  if (previous && !$('run-url').value) $('run-url').value = previous.url;
  renderRunHistory();
}

async function watchRun(id) {
  try {
    while (true) {
      const current = await fetchRun('/api/runs/' + encodeURIComponent(id));
      if (current.code === state.code) $('run-message').textContent = runSummary(current);
      if (current.status !== 'running') break;
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
    await Promise.all([refreshHistory(), refreshProgress()]);
  } catch (error) {
    $('run-message').textContent = error.message;
  } finally {
    running = false;
    updateRunControls();
  }
}

async function launchRun(mode, previous) {
  if (running || !state.approved) return;
  const approved = state.approved;
  const choices = [...runSelection];
  const url = previous?.url || $('run-url').value.trim();
  if (!url || (!previous && !$('run-url').reportValidity())) {
    $('run-message').textContent = 'Nhập URL môi trường trước khi chạy.';
    $('run-url').focus();
    return;
  }
  const titles = runnableTitles();
  const count = previous?.titles.length ?? (mode === 'selected' ? runSelection.size
    : mode === 'failed' ? titles.filter(title => progressData.results[title]?.status === 'Fail').length : titles.length);
  if (!count || !window.confirm('Chạy ' + count + ' case trên ' + url + '?')) return;
  running = true;
  updateRunControls();
  $('run-message').textContent = 'Đang khởi động Playwright…';
  try {
    await flushReview();
    const run = await fetchRun('/api/runs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode, url, version: approved.json.document.version, markdown: approved.md,
        previousId: previous?.id, titles: choices,
      }),
    });
    runHistory.unshift(run);
    renderRunHistory();
    await watchRun(run.id);
  } catch (error) {
    $('run-message').textContent = error.message;
    running = false;
    updateRunControls();
  }
}

$('run-select-visible').onchange = event => {
  for (const checkbox of $('progress-rows').querySelectorAll('[data-run-case]:enabled')) {
    if (event.target.checked) runSelection.add(checkbox.value);
    else runSelection.delete(checkbox.value);
  }
  updateRunControls();
};
$('run-all').onclick = () => void launchRun('all');
$('run-selected').onclick = () => void launchRun('selected');
$('run-repeat').onclick = () => void launchRun('repeat', latestRun());
$('run-failed').onclick = () => void launchRun('failed');
$('run-url').onchange = renderProgress;

async function refreshProgress() {
  $('refresh-progress').disabled = true;
  $('progress-note').textContent = 'Đang đọc kết quả Playwright…';
  try {
    const response = await fetch('/api/progress');
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    progressData = result;
    renderProgress();
    renderSetup();
  } catch (error) {
    $('progress-note').textContent = 'Không tải được báo cáo. ' + (error.message || 'Vui lòng thử lại.');
  } finally {
    $('refresh-progress').disabled = false;
  }
}

$('progress-filter').onchange = renderProgress;
$('refresh-progress').onclick = refreshProgress;

function updateSelection() {
  const visibleCount = visibleIds.filter(id => checkedIds.has(id)).length;
  $('selection-count').textContent = 'Đã chọn ' + checkedIds.size + ' case';
  $('select-visible').checked = visibleIds.length > 0 && visibleCount === visibleIds.length;
  $('select-visible').indeterminate = visibleCount > 0 && visibleCount < visibleIds.length;
  $('select-visible').disabled = visibleIds.length === 0;
  for (const checkbox of $('rows').querySelectorAll('input[type="checkbox"]')) {
    checkbox.checked = checkedIds.has(checkbox.value);
    checkbox.disabled = !visibleIds.includes(checkbox.value);
  }
  for (const id of ['bulk-clear', 'bulk-accept', 'bulk-reject']) {
    $(id).disabled = checkedIds.size === 0;
  }
}

function select(id) {
  selected = id;
  const item = current();
  $('case-id').textContent = item?.id || '';
  $('empty').hidden = Boolean(item);
  editor.hidden = !item;
  $('fields').disabled = item?.status === 'APPROVED';
  $('review-actions').hidden = item?.status === 'APPROVED';
  if (item) {
    editor.elements.title.value = item.title;
    editor.elements.category.value = categoryOf(item);
    for (const field of fields) editor.elements[field].value = item.values[field] || '';
  }
  renderList();
}

function review(status) {
  const item = current();
  if (!item || item.status === 'APPROVED') return;
  const problem = status === 'ACCEPTED' ? validate(item) : '';
  if (problem) {
    notice(item.id + ' · ' + problem);
    return;
  }
  item.status = status;
  if (save()) notice(labels[status] + ' · ' + item.id);
  renderList();
}

function reviewChecked(status) {
  if (!checkedIds.size) return;
  const cases = state.cases.filter(item => checkedIds.has(item.id));
  if (status === 'ACCEPTED') {
    const invalid = cases.find(item => validate(item));
    if (invalid) {
      select(invalid.id);
      notice('Cần sửa ' + invalid.id + ' trước khi chấp nhận nhóm. ' + validate(invalid));
      return;
    }
  } else if (!window.confirm('Từ chối ' + cases.length + ' test case đã chọn?')) {
    return;
  }
  for (const item of cases) item.status = status;
  checkedIds.clear();
  if (save()) notice(labels[status] + ' · ' + cases.length + ' test case.');
  renderList();
}

$('select-visible').onchange = event => {
  for (const id of visibleIds) {
    if (event.target.checked) checkedIds.add(id);
    else checkedIds.delete(id);
  }
  updateSelection();
};
$('bulk-clear').onclick = () => {
  checkedIds.clear();
  updateSelection();
};
$('bulk-accept').onclick = () => reviewChecked('ACCEPTED');
$('bulk-reject').onclick = () => reviewChecked('REJECTED');

editor.addEventListener('submit', event => event.preventDefault());
editor.addEventListener('input', event => {
  const item = current();
  if (!item || item.status === 'APPROVED') return;
  const { name, value } = event.target;
  if (name === 'title') item.title = value.trim();
  else if (name === 'category') item.category = value;
  else if (fields.includes(name)) item.values[name] = value;
  else return;
  item.status = 'DRAFT';
  if (save()) notice('Bản nháp đã được cập nhật.');
  renderList();
});
$('accept').onclick = () => review('ACCEPTED');
$('reject').onclick = () => review('REJECTED');
$('search').oninput = renderList;
$('filter').onchange = renderList;
$('category-filter').onchange = renderList;
$('add').onclick = () => {
  if (state.next > 999) return notice('Đã hết ID ba chữ số cho feature này.');
  const id = 'TC-' + state.code + '-' + String(state.next++).padStart(3, '0');
  state.cases.push({ id, title: '', values: { Priority: 'P2', Type: 'regression' }, extras: [], status: 'DRAFT' });
  save();
  select(id);
  editor.elements.title.focus();
};

$('import').onchange = async event => {
  const input = event.target;
  try {
    const file = input.files[0];
    if (!file || busy || writingScripts || switchingFeature) return;
    if (!file.name.toLowerCase().endsWith('.md') || file.size > 2 * 1024 * 1024) throw new Error('Chọn file .md tối đa 2 MB.');
    const next = parseMarkdown(await file.text());
    const target = features.find(feature => feature.code === next.code);
    const slug = target?.slug || slugFromState(next);
    await flushReview();
    if (slug !== activeSlug) {
      const feature = await fetchRun('/api/features', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug, code: next.code }),
      });
      features = await fetchRun('/api/features');
      activateFeature(feature);
    }
    const added = mergeCases(next);
    checkedIds.clear();
    if (save()) notice('Đã thêm ' + added + ' case từ ' + file.name + '.');
    select(state.cases[0].id);
  } catch (error) {
    notice(error.message);
  } finally {
    input.value = '';
  }
};

function slugFromState(model) {
  const value = model.name || model.header.match(/^# Test cases\s+[—–-]\s+([a-z0-9]+(?:-[a-z0-9]+)*)\s*$/m)?.[1] || model.code.toLowerCase();
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 80 ? value : model.code.toLowerCase();
}

function mergeCases(incoming) {
  if (incoming.code !== state.code) throw new Error('Mã case không thuộc tính năng đang mở.');
  const ids = new Set(state.cases.map(item => item.id));
  const signature = item => item.title + '\n' + caseSignature(item);
  const existing = new Set(state.cases.map(signature));
  const additions = [];
  let next = Math.max(state.next, incoming.next);
  for (const item of incoming.cases) {
    const key = signature(item);
    if (existing.has(key)) continue;
    const id = ids.has(item.id) ? 'TC-' + state.code + '-' + String(next++).padStart(3, '0') : item.id;
    if (!/^TC-[A-Z0-9]+-\d{3}$/.test(id)) throw new Error('Đã hết ID ba chữ số cho tính năng này.');
    ids.add(id);
    existing.add(key);
    additions.push({ ...item, id, status: 'DRAFT' });
  }
  state.cases.push(...additions);
  state.next = next;
  return additions.length;
}

$('approve').onclick = () => {
  if ($('approve').disabled) return;
  const accepted = state.cases.filter(item => item.status === 'ACCEPTED');
  const invalid = accepted.find(item => validate(item));
  if (invalid) {
    select(invalid.id);
    return notice(validate(invalid));
  }
  if (!window.confirm('Duyệt ' + accepted.length + ' test case đã chấp nhận? Các case còn lại giữ nguyên trạng thái.')) return;
  if (state.approved) state.version++;
  const { md, cases, traceability } = serializeApproved(state);
  state.approved = {
    md,
    json: {
      schema_version: 'review-preview-1',
      document: { code: state.code, version: state.version, approved_at: new Date().toISOString() },
    testcases: cases.map(item => {
      const { id, title, values } = item;
      return {
        id, title, req_refs: values.REQ.split(/[,;]/).map(ref => ref.trim()),
        category: categoryOf(item),
        priority: values.Priority, type: values.Type, technique: values.Technique,
        precondition: values.Precondition, data: values.Data,
        steps: values.Steps.split('\n').map(step => step.trim()).filter(Boolean), expected: values.Expected,
      };
    }),
      traceability,
    },
  };
  for (const item of accepted) item.status = 'APPROVED';
  checkedIds.clear();
  if (save()) notice('Đã duyệt. Có thể tải bản Markdown và JSON.');
  select(selected);
};

$('reopen').onclick = () => {
  if (!state.approved) return;
  state.approved = null;
  state.version++;
  for (const item of state.cases) if (item.status === 'APPROVED') item.status = 'DRAFT';
  if (save()) notice('Đã mở bản nháp v' + state.version + '.');
  select(selected);
};

function download(content, extension, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = state.code.toLowerCase() + '.v' + state.version + '.' + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('download-md').onclick = () => download(state.approved.md, 'md', 'text/markdown');
$('download-json').onclick = () => download(JSON.stringify(state.approved.json, null, 2), 'json', 'application/json');

const intake = $('intake-form');
let pendingAnalysis;
let busy = false;
const intakeStatus = (status, message) => {
  $('intake-state').textContent = status;
  $('intake-notice').textContent = message;
};

async function agentRequest(endpoint, payload) {
  const response = await fetch('/api/' + endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok || result.error) throw new Error(result.error || 'Không gọi được agent.');
  const deadline = Date.now() + (endpoint === 'analyze' ? 190000 : 12 * 60 * 1000);
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 1500));
    const poll = await fetch('/api/jobs/' + encodeURIComponent(result.id), { cache: 'no-store' });
    const job = await poll.json();
    if (!poll.ok || job.status === 'failed') throw new Error(job.error || 'Agent chạy lỗi.');
    if (job.status === 'completed') return job.result;
  }
  throw new Error('Chờ agent quá thời gian. Vui lòng thử lại.');
}

async function createCases(answers) {
  intakeStatus('Đang sinh test case', 'Agent đang thiết kế test case từ yêu cầu đã xác nhận.');
  const { markdown, categories, quality } = await agentRequest('generate', {
    slug: activeSlug, code: state.code, requirements: $('requirements').value, answers,
  });
  const next = parseMarkdown(markdown);
  for (const item of next.cases) item.category = categories?.[item.id] || categoryOf(item);
  const added = mergeCases(next);
  state.quality = quality;
  state.pendingAnalysis = null;
  pendingAnalysis = null;
  checkedIds.clear();
  save();
  $('search').value = '';
  $('filter').value = '';
  $('category-filter').value = '';
  select(state.cases[0].id);
  $('confirm-form').hidden = true;
  intakeStatus('Sẵn sàng review', 'Đã thêm ' + added + ' case chờ review vào ' + activeSlug + '.');
}

function showAnalysis(analysis) {
  $('requirements').value = analysis.requirements;
  $('question-title').textContent = analysis.questions.length
    ? analysis.questions.length + ' điểm cần xác nhận'
    : 'Yêu cầu đã phân tích';
  $('questions').replaceChildren(...analysis.questions.map(question => {
    const label = document.createElement('label');
    const issue = document.createElement('span');
    issue.textContent = question.issue;
    const suggestion = document.createElement('small');
    suggestion.textContent = question.assumption ? 'Giả định đề xuất: ' + question.assumption : '';
    const answer = document.createElement('textarea');
    answer.rows = 2;
    answer.required = true;
    answer.value = question.answer || '';
    answer.placeholder = 'Nhập câu trả lời hoặc ghi rõ giả định bạn đồng ý dùng';
    label.append(issue, suggestion, answer);
    return label;
  }));
  $('confirm-form').hidden = false;
}

function setBusy(value) {
  busy = value;
  for (const element of intake.elements) element.disabled = value;
  for (const element of $('confirm-form').elements) element.disabled = value;
  renderFeatures();
}

intake.onsubmit = async event => {
  event.preventDefault();
  if (busy) return;
  const file = $('source').files[0];
  if (!file || !/\.(md|txt)$/i.test(file.name) || file.size > 2 * 1024 * 1024) {
    return intakeStatus('Tệp không hợp lệ', 'Chọn tệp .md hoặc .txt tối đa 2 MB.');
  }
  const slug = activeSlug;
  const code = state.code;
  if (!slug) return;
  pendingAnalysis = undefined;
  $('confirm-form').hidden = true;
  setBusy(true);
  try {
    intakeStatus('Đang phân tích', 'Agent đang đọc ' + file.name + ' và xác định các điểm cần xác nhận.');
    const source = await file.text();
    const result = await agentRequest('analyze', { source, slug, code });
    pendingAnalysis = { ...result, slug, code };
    showAnalysis(pendingAnalysis);
    state.pendingAnalysis = pendingAnalysis;
    save();
    if (result.questions.length) {
      intakeStatus('Chờ xác nhận', 'Trả lời các câu hỏi bên dưới để agent sinh test case.');
    } else {
      await createCases([]);
    }
  } catch (error) {
    intakeStatus('Xử lý thất bại', error.message);
  } finally {
    setBusy(false);
  }
};

$('confirm-form').onsubmit = async event => {
  event.preventDefault();
  if (busy || !pendingAnalysis) return;
  const responses = [...$('questions').querySelectorAll('textarea')].map(input => input.value.trim());
  if (responses.some(answer => !answer)) return intakeStatus('Chờ xác nhận', 'Vui lòng trả lời tất cả các câu hỏi.');
  const answers = pendingAnalysis.questions.map(({ issue }, index) => ({ issue, answer: responses[index] }));
  setBusy(true);
  try {
    await createCases(answers);
  } catch (error) {
    intakeStatus('Sinh test case thất bại', error.message);
  } finally {
    setBusy(false);
  }
};

$('confirm-form').oninput = () => {
  if (!pendingAnalysis || busy) return;
  const values = [...$('questions').querySelectorAll('textarea')].map(input => input.value);
  state.pendingAnalysis = {
    ...pendingAnalysis, requirements: $('requirements').value,
    questions: pendingAnalysis.questions.map((question, index) => ({ ...question, answer: values[index] })),
  };
  save();
};

try {
  features = await fetchRun('/api/features');
  let legacy = localRead(storageKey);
  if (!legacy && !features.length) {
    const sample = await fetch('/login.md');
    if (sample.ok) legacy = parseMarkdown(await sample.text());
  }
  if (legacy?.cases?.length) {
    const slug = features.find(feature => feature.code === legacy.code)?.slug || slugFromState(legacy);
    const stored = features.find(feature => feature.slug === slug);
    if ((!stored || !stored.stamp) && (!stored || stored.code === legacy.code)) {
      if (legacy.approved) {
        const ids = new Set(legacy.approved.json.testcases.map(item => item.id));
        for (const item of legacy.cases) if (ids.has(item.id)) item.status = 'APPROVED';
      }
      await fetchRun(featurePath(slug), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stamp: Date.now(), state: legacy }),
      });
      features = await fetchRun('/api/features');
    }
  }
  const choice = features.find(feature => feature.slug === localRead(activeKey)) || features[0];
  activateFeature(choice ? await fetchRun(featurePath(choice.slug)) : null);
} catch (error) {
  activateFeature(null);
  featureNote(error.message);
}
void refreshProgress();
void fetchRun('/api/environment').then(result => {
  environment = result;
  $('system-context').value = result.context || '';
  if (result.url) {
    $('environment-url').value = result.url;
    $('run-url').value = result.url;
  }
  renderProgress();
  renderSetup();
}).catch(error => { $('environment-note').textContent = error.message; });
void refreshHistory().then(() => {
  const pending = runHistory.find(run => run.status === 'running');
  if (pending) {
    running = true;
    updateRunControls();
    return watchRun(pending.id);
  }
}).catch(error => { $('run-message').textContent = error.message; });
